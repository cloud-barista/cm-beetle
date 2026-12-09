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
	"github.com/cloud-barista/cm-beetle/pkg/disk"
	"github.com/cloud-barista/cm-beetle/pkg/core/summary"
	"github.com/labstack/echo/v4"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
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

	require.NoError(t, DeleteInfra(c))
	assert.Equal(t, http.StatusBadRequest, rec.Code)
	assert.Contains(t, rec.Body.String(), "deleteDataDisks")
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
		require.NoError(t, DeleteDataDisk(cBad))
		assert.Equal(t, http.StatusBadRequest, recBad.Code)

		// Attached disk with force=false -> 409 Conflict
		reqConf := httptest.NewRequest(http.MethodDelete, "/beetle/migration/ns/mig01/resources/dataDisk/dd-01", nil)
		recConf := httptest.NewRecorder()
		cConf := e.NewContext(reqConf, recConf)
		cConf.SetParamNames("nsId", "dataDiskId")
		cConf.SetParamValues("mig01", "dd-01")
		require.NoError(t, DeleteDataDisk(cConf))
		assert.Equal(t, http.StatusConflict, recConf.Code)
	})

	t.Run("AttachDetachNodeDataDisk validates option and forwards request", func(t *testing.T) {
		setTestTumblebugServer(t, func(w http.ResponseWriter, r *http.Request) {
			assert.Equal(t, http.MethodPut, r.Method)
			assert.Equal(t, "attach", r.URL.Query().Get("option"))
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbmodel.NodeInfo{Id: "node-1", DataDiskIds: []string{"dd-01"}})
		})

		reqBad := httptest.NewRequest(http.MethodPut, "/beetle/migration/ns/mig01/infra/infra01/node/node-1/dataDisk?option=invalid", strings.NewReader(`{"dataDiskId":"dd-01"}`))
		reqBad.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
		recBad := httptest.NewRecorder()
		cBad := e.NewContext(reqBad, recBad)
		cBad.SetParamNames("nsId", "infraId", "nodeId")
		cBad.SetParamValues("mig01", "infra01", "node-1")
		require.NoError(t, AttachDetachNodeDataDisk(cBad))
		assert.Equal(t, http.StatusBadRequest, recBad.Code)

		reqOk := httptest.NewRequest(http.MethodPut, "/beetle/migration/ns/mig01/infra/infra01/node/node-1/dataDisk?option=attach", strings.NewReader(`{"dataDiskId":"dd-01"}`))
		reqOk.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
		recOk := httptest.NewRecorder()
		cOk := e.NewContext(reqOk, recOk)
		cOk.SetParamNames("nsId", "infraId", "nodeId")
		cOk.SetParamValues("mig01", "infra01", "node-1")
		require.NoError(t, AttachDetachNodeDataDisk(cOk))
		assert.Equal(t, http.StatusOK, recOk.Code)
		assert.Contains(t, recOk.Body.String(), "dd-01")
	})

	t.Run("GetSpecDiskOptions unescapes specId and returns cached response", func(t *testing.T) {
		disk.ClearDefaultCatalogCache()
		t.Cleanup(disk.ClearDefaultCatalogCache)

		setTestTumblebugServer(t, func(w http.ResponseWriter, r *http.Request) {
			assert.Equal(t, "/ns/system/resources/spec/aws+t3.medium/diskOptions", r.URL.Path)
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
		require.NoError(t, GetSpecDiskOptions(c))
		assert.Equal(t, http.StatusOK, rec.Code)
		assert.Contains(t, rec.Body.String(), `"defaultRootDiskType":"gp3"`)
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
		require.NoError(t, AnalyzeSourceDependencies(e.NewContext(req, rec)))
		assert.Equal(t, http.StatusOK, rec.Code)

		var wrapped struct {
			Success bool                             `json:"success"`
			Data    summary.DependencyAnalysisResult `json:"data"`
		}
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &wrapped))
		assert.True(t, wrapped.Success)
		require.Len(t, wrapped.Data.InternalEdges, 1)
		assert.Equal(t, "postgres", wrapped.Data.InternalEdges[0].TargetProcessName)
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
		require.NoError(t, GetDataDisk(cGet))
		assert.Equal(t, http.StatusNotFound, recGet.Code)

		reqDel := httptest.NewRequest(http.MethodDelete, "/beetle/migration/ns/mig01/resources/dataDisk/dd-missing?force=true", nil)
		recDel := httptest.NewRecorder()
		cDel := e.NewContext(reqDel, recDel)
		cDel.SetParamNames("nsId", "dataDiskId")
		cDel.SetParamValues("mig01", "dd-missing")
		require.NoError(t, DeleteDataDisk(cDel))
		assert.Equal(t, http.StatusNotFound, recDel.Code)
	})
}
