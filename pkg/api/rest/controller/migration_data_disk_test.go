/*
Copyright 2024 The Cloud-Barista Authors.
Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at
    http://www.apache.org/licenses/LICENSE-2.0
Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

package controller

import (
	"crypto/tls"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
	"github.com/cloud-barista/cm-beetle/pkg/core/summary"
	"github.com/cloud-barista/cm-beetle/pkg/disk"
	"github.com/labstack/echo/v4"
)

func setTestTumblebugServer(t *testing.T, handler http.HandlerFunc) {
	t.Helper()
	srv := httptest.NewTLSServer(handler)
	t.Cleanup(srv.Close)

	restore := tbclient.SetClient(tbclient.NewClient(tbclient.ApiConfig{
		RestUrl:  srv.URL,
		Username: "test",
		Password: "test",
		HttpTransport: &http.Transport{
			TLSClientConfig: &tls.Config{InsecureSkipVerify: true}, //nolint:gosec
		},
	}))
	t.Cleanup(restore)
}

func TestDeleteInfra_QueryParamValidation(t *testing.T) {
	e := echo.New()
	req := httptest.NewRequest(http.MethodDelete, "/beetle/migration/ns/mig01/infra/infra01?deleteDataDisks=maybe", nil)
	rec := httptest.NewRecorder()
	c := e.NewContext(req, rec)
	c.SetParamNames("nsId", "infraId")
	c.SetParamValues("mig01", "infra01")

	if err := DeleteInfra(c); err != nil {
		t.Fatalf("DeleteInfra() error = %v", err)
	}
	if rec.Code != http.StatusBadRequest {
		t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusBadRequest)
	}
	if !strings.Contains(rec.Body.String(), "deleteDataDisks") {
		t.Errorf("rec.Body = %q, want substring %q", rec.Body.String(), "deleteDataDisks")
	}
}

func TestDeleteInfra_OptionRefineAcceptedAndInvalidRejected(t *testing.T) {
	e := echo.New()

	// Invalid option returns 400.
	reqBad := httptest.NewRequest(http.MethodDelete, "/beetle/migration/ns/mig01/infra/infra01?option=invalid", nil)
	recBad := httptest.NewRecorder()
	cBad := e.NewContext(reqBad, recBad)
	cBad.SetParamNames("nsId", "infraId")
	cBad.SetParamValues("mig01", "infra01")

	if err := DeleteInfra(cBad); err != nil {
		t.Fatalf("DeleteInfra() error = %v", err)
	}
	if recBad.Code != http.StatusBadRequest {
		t.Errorf("recBad.Code = %d, want %d", recBad.Code, http.StatusBadRequest)
	}
	if !strings.Contains(recBad.Body.String(), "option: invalid") {
		t.Errorf("recBad.Body = %q, want substring %q", recBad.Body.String(), "option: invalid")
	}

	// option=refine is accepted and forwarded to Tumblebug.
	setTestTumblebugServer(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/ns/mig01/infra/infra01":
			_ = json.NewEncoder(w).Encode(tbmodel.InfraInfo{Id: "infra01"})
		case r.Method == http.MethodDelete && r.URL.Path == "/ns/mig01/infra/infra01":
			if got := r.URL.Query().Get("option"); got != "refine" {
				t.Errorf("query option = %q, want %q", got, "refine")
			}
			_ = json.NewEncoder(w).Encode(tbmodel.IdList{IdList: []string{"ng-1-2"}})
		default:
			t.Fatalf("unexpected Tumblebug request: %s %s", r.Method, r.URL.RequestURI())
		}
	})

	reqRefine := httptest.NewRequest(http.MethodDelete, "/beetle/migration/ns/mig01/infra/infra01?option=refine", nil)
	recRefine := httptest.NewRecorder()
	cRefine := e.NewContext(reqRefine, recRefine)
	cRefine.SetParamNames("nsId", "infraId")
	cRefine.SetParamValues("mig01", "infra01")

	if err := DeleteInfra(cRefine); err != nil {
		t.Fatalf("DeleteInfra() error = %v", err)
	}
	if recRefine.Code != http.StatusOK {
		t.Errorf("recRefine.Code = %d, want %d", recRefine.Code, http.StatusOK)
	}
	if !strings.Contains(recRefine.Body.String(), "refined successfully") {
		t.Errorf("recRefine.Body = %q, want substring %q", recRefine.Body.String(), "refined successfully")
	}
}

func TestDataDiskControllers(t *testing.T) {
	e := echo.New()

	t.Run("DeleteDataDisk blocks attached without force and rejects invalid force query", func(t *testing.T) {
		setTestTumblebugServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbmodel.DataDiskInfo{
				Id:                   "dd-01",
				Status:               tbmodel.DiskAttached,
				AssociatedObjectList: []string{"/ns/mig01/infra/infra01/node/node-1"},
			})
		})

		// Invalid force query -> 400
		reqBad := httptest.NewRequest(http.MethodDelete, "/beetle/migration/ns/mig01/resources/dataDisk/dd-01?force=invalid", nil)
		recBad := httptest.NewRecorder()
		cBad := e.NewContext(reqBad, recBad)
		cBad.SetParamNames("nsId", "dataDiskId")
		cBad.SetParamValues("mig01", "dd-01")
		if err := DeleteDataDisk(cBad); err != nil {
			t.Fatalf("DeleteDataDisk() error = %v", err)
		}
		if recBad.Code != http.StatusBadRequest {
			t.Errorf("recBad.Code = %d, want %d", recBad.Code, http.StatusBadRequest)
		}

		// Attached disk with force=false -> 409 Conflict
		reqConf := httptest.NewRequest(http.MethodDelete, "/beetle/migration/ns/mig01/resources/dataDisk/dd-01", nil)
		recConf := httptest.NewRecorder()
		cConf := e.NewContext(reqConf, recConf)
		cConf.SetParamNames("nsId", "dataDiskId")
		cConf.SetParamValues("mig01", "dd-01")
		if err := DeleteDataDisk(cConf); err != nil {
			t.Fatalf("DeleteDataDisk() error = %v", err)
		}
		if recConf.Code != http.StatusConflict {
			t.Errorf("recConf.Code = %d, want %d", recConf.Code, http.StatusConflict)
		}
	})

	t.Run("AttachDetachNodeDataDisk validates option and forwards request", func(t *testing.T) {
		setTestTumblebugServer(t, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodPut {
				t.Errorf("r.Method = %q, want %q", r.Method, http.MethodPut)
			}
			if got := r.URL.Query().Get("option"); got != "attach" {
				t.Errorf("query option = %q, want %q", got, "attach")
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbmodel.NodeInfo{Id: "node-1", DataDiskIds: []string{"dd-01"}})
		})

		reqBad := httptest.NewRequest(http.MethodPut, "/beetle/migration/ns/mig01/infra/infra01/node/node-1/dataDisk?option=invalid", strings.NewReader(`{"dataDiskId":"dd-01"}`))
		reqBad.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
		recBad := httptest.NewRecorder()
		cBad := e.NewContext(reqBad, recBad)
		cBad.SetParamNames("nsId", "infraId", "nodeId")
		cBad.SetParamValues("mig01", "infra01", "node-1")
		if err := AttachDetachNodeDataDisk(cBad); err != nil {
			t.Fatalf("AttachDetachNodeDataDisk() error = %v", err)
		}
		if recBad.Code != http.StatusBadRequest {
			t.Errorf("recBad.Code = %d, want %d", recBad.Code, http.StatusBadRequest)
		}

		reqOk := httptest.NewRequest(http.MethodPut, "/beetle/migration/ns/mig01/infra/infra01/node/node-1/dataDisk?option=attach", strings.NewReader(`{"dataDiskId":"dd-01"}`))
		reqOk.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
		recOk := httptest.NewRecorder()
		cOk := e.NewContext(reqOk, recOk)
		cOk.SetParamNames("nsId", "infraId", "nodeId")
		cOk.SetParamValues("mig01", "infra01", "node-1")
		if err := AttachDetachNodeDataDisk(cOk); err != nil {
			t.Fatalf("AttachDetachNodeDataDisk() error = %v", err)
		}
		if recOk.Code != http.StatusOK {
			t.Errorf("recOk.Code = %d, want %d", recOk.Code, http.StatusOK)
		}
		if !strings.Contains(recOk.Body.String(), "dd-01") {
			t.Errorf("recOk.Body = %q, want substring %q", recOk.Body.String(), "dd-01")
		}
	})

	t.Run("GetSpecDiskOptions unescapes specId and returns cached response", func(t *testing.T) {
		disk.ClearDefaultCatalogCache()
		t.Cleanup(disk.ClearDefaultCatalogCache)

		setTestTumblebugServer(t, func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/ns/system/resources/spec/aws+t3.medium/diskOptions" {
				t.Errorf("r.URL.Path = %q, want %q", r.URL.Path, "/ns/system/resources/spec/aws+t3.medium/diskOptions")
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbmodel.SpecDiskOptionsResponse{
				SpecId:       "aws+t3.medium",
				ProviderName: "aws",
				DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
					Supported:           true,
					DefaultRootDiskType: "gp3",
				},
			})
		})

		req := httptest.NewRequest(http.MethodGet, "/beetle/recommendation/disk/specs/aws%2Bt3.medium/options", nil)
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)
		c.SetParamNames("specId")
		c.SetParamValues("aws%2Bt3.medium")
		if err := GetSpecDiskOptions(c); err != nil {
			t.Fatalf("GetSpecDiskOptions() error = %v", err)
		}
		if rec.Code != http.StatusOK {
			t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
		}
		if !strings.Contains(rec.Body.String(), `"defaultRootDiskType":"gp3"`) {
			t.Errorf("rec.Body = %q, want substring %q", rec.Body.String(), `"defaultRootDiskType":"gp3"`)
		}
	})

	t.Run("AnalyzeSourceDependencies accepts wrapped onpremiseInfraModel payload", func(t *testing.T) {
		body := `{
			"onpremiseInfraModel": {
				"nodes": [
					{
						"hostname": "web-1",
						"machineId": "m-web",
						"interfaces": [{"name": "eth0", "ipv4CidrBlocks": ["10.0.1.10/24"]}],
						"outboundPeers": [{"protocol": "tcp", "processName": "nginx", "dstIP": "10.0.1.20", "dstPort": 5432, "connectionCount": 7}]
					},
					{
						"hostname": "db-1",
						"machineId": "m-db",
						"interfaces": [{"name": "eth0", "ipv4CidrBlocks": ["10.0.1.20/24"]}],
						"listeningPorts": [{"protocol": "tcp", "port": 5432, "processName": "postgres"}]
					}
				]
			}
		}`
		req := httptest.NewRequest(http.MethodPost, "/beetle/summary/source/dependencies", strings.NewReader(body))
		req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
		rec := httptest.NewRecorder()
		if err := AnalyzeSourceDependencies(e.NewContext(req, rec)); err != nil {
			t.Fatalf("AnalyzeSourceDependencies() error = %v", err)
		}
		if rec.Code != http.StatusOK {
			t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
		}

		var wrapped struct {
			Success bool                             `json:"success"`
			Data    summary.DependencyAnalysisResult `json:"data"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &wrapped); err != nil {
			t.Fatalf("json.Unmarshal() error = %v", err)
		}
		if !wrapped.Success {
			t.Errorf("wrapped.Success = false, want true")
		}
		if len(wrapped.Data.InternalEdges) != 1 {
			t.Fatalf("len(InternalEdges) = %d, want 1", len(wrapped.Data.InternalEdges))
		}
		if wrapped.Data.InternalEdges[0].TargetProcessName != "postgres" {
			t.Errorf("TargetProcessName = %q, want %q", wrapped.Data.InternalEdges[0].TargetProcessName, "postgres")
		}
	})

	t.Run("GetDataDisk and DeleteDataDisk map Tumblebug 'Failed to find' 400 to 404", func(t *testing.T) {
		setTestTumblebugServer(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"message":"Failed to find dataDisk dd-missing"}`))
		})

		reqGet := httptest.NewRequest(http.MethodGet, "/beetle/migration/ns/mig01/resources/dataDisk/dd-missing", nil)
		recGet := httptest.NewRecorder()
		cGet := e.NewContext(reqGet, recGet)
		cGet.SetParamNames("nsId", "dataDiskId")
		cGet.SetParamValues("mig01", "dd-missing")
		if err := GetDataDisk(cGet); err != nil {
			t.Fatalf("GetDataDisk() error = %v", err)
		}
		if recGet.Code != http.StatusNotFound {
			t.Errorf("recGet.Code = %d, want %d", recGet.Code, http.StatusNotFound)
		}

		reqDel := httptest.NewRequest(http.MethodDelete, "/beetle/migration/ns/mig01/resources/dataDisk/dd-missing?force=true", nil)
		recDel := httptest.NewRecorder()
		cDel := e.NewContext(reqDel, recDel)
		cDel.SetParamNames("nsId", "dataDiskId")
		cDel.SetParamValues("mig01", "dd-missing")
		if err := DeleteDataDisk(cDel); err != nil {
			t.Fatalf("DeleteDataDisk() error = %v", err)
		}
		if recDel.Code != http.StatusNotFound {
			t.Errorf("recDel.Code = %d, want %d", recDel.Code, http.StatusNotFound)
		}
	})
}
