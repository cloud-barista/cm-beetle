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

package tbclient

import (
	"encoding/json"
	"errors"
	"net/http"
	"reflect"
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	"github.com/cloud-barista/cm-beetle/pkg/ratelimit"
)

func TestDataDiskClientLifecycle(t *testing.T) {
	t.Run("CreateDataDisk forwards option query and body", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodPost {
				t.Errorf("got method %q, want %q", r.Method, http.MethodPost)
			}
			if r.URL.Path != "/ns/mig01/resources/dataDisk" {
				t.Errorf("got path %q, want %q", r.URL.Path, "/ns/mig01/resources/dataDisk")
			}
			if gotOpt := r.URL.Query().Get("option"); gotOpt != "register" {
				t.Errorf("got option %q, want %q", gotOpt, "register")
			}

			var got tbmodel.DataDiskReq
			if err := json.NewDecoder(r.Body).Decode(&got); err != nil {
				t.Fatalf("unexpected decode error: %v", err)
			}
			if got.Name != "dd-01" {
				t.Errorf("got Name %q, want %q", got.Name, "dd-01")
			}
			if got.DiskSize != 200 {
				t.Errorf("got DiskSize %d, want %d", got.DiskSize, 200)
			}

			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbmodel.DataDiskInfo{Id: "dd-01", Name: "dd-01", DiskSize: 200})
		})

		info, err := cli.NewSession().CreateDataDisk("mig01", tbmodel.DataDiskReq{
			Name: "dd-01", ConnectionName: "aws-ap-northeast-2", DiskType: "gp3", DiskSize: 200,
		}, "register")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if info.Id != "dd-01" {
			t.Errorf("got Id %q, want %q", info.Id, "dd-01")
		}
	})

	t.Run("ReadDataDisk and ReadAllDataDisk decode payloads", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			switch r.URL.Path {
			case "/ns/mig01/resources/dataDisk/dd-01":
				if r.Method != http.MethodGet {
					t.Errorf("got method %q, want %q", r.Method, http.MethodGet)
				}
				_ = json.NewEncoder(w).Encode(tbmodel.DataDiskInfo{Id: "dd-01", DiskSize: 100, Status: tbmodel.DiskAvailable})
			case "/ns/mig01/resources/dataDisk":
				if r.Method != http.MethodGet {
					t.Errorf("got method %q, want %q", r.Method, http.MethodGet)
				}
				_ = json.NewEncoder(w).Encode(dataDiskListResponse{
					DataDisk: []tbmodel.DataDiskInfo{{Id: "dd-01"}, {Id: "dd-02"}},
				})
			default:
				w.WriteHeader(http.StatusNotFound)
			}
		})

		one, err := cli.NewSession().ReadDataDisk("mig01", "dd-01")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if one.Status != tbmodel.DiskAvailable {
			t.Errorf("got Status %q, want %q", one.Status, tbmodel.DiskAvailable)
		}

		all, err := cli.NewSession().ReadAllDataDisk("mig01")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if len(all) != 2 {
			t.Errorf("got len(all) = %d, want 2", len(all))
		}
	})

	t.Run("UpsizeDataDisk and DeleteDataDisk", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			switch r.Method {
			case http.MethodPut:
				if r.URL.Path != "/ns/mig01/resources/dataDisk/dd-01" {
					t.Errorf("got path %q, want %q", r.URL.Path, "/ns/mig01/resources/dataDisk/dd-01")
				}
				var req tbmodel.DataDiskUpsizeReq
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					t.Fatalf("unexpected decode error: %v", err)
				}
				if req.DiskSize != 400 {
					t.Errorf("got DiskSize %d, want 400", req.DiskSize)
				}
				_ = json.NewEncoder(w).Encode(tbmodel.DataDiskInfo{Id: "dd-01", DiskSize: 400})
			case http.MethodDelete:
				if r.URL.Path != "/ns/mig01/resources/dataDisk/dd-01" {
					t.Errorf("got path %q, want %q", r.URL.Path, "/ns/mig01/resources/dataDisk/dd-01")
				}
				_ = json.NewEncoder(w).Encode(tbmodel.SimpleMsg{Message: "deleted"})
			}
		})

		up, err := cli.NewSession().UpsizeDataDisk("mig01", "dd-01", tbmodel.DataDiskUpsizeReq{DiskSize: 400})
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if up.DiskSize != 400 {
			t.Errorf("got DiskSize %d, want 400", up.DiskSize)
		}

		msg, err := cli.NewSession().DeleteDataDisk("mig01", "dd-01")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if msg.Message != "deleted" {
			t.Errorf("got Message %q, want %q", msg.Message, "deleted")
		}
	})

	t.Run("Node DataDisk endpoints (available, provision, attach/detach)", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/ns/mig01/infra/infra01/node/node-1/dataDisk" {
				t.Errorf("got path %q, want %q", r.URL.Path, "/ns/mig01/infra/infra01/node/node-1/dataDisk")
			}
			w.Header().Set("Content-Type", "application/json")
			switch r.Method {
			case http.MethodGet:
				_ = json.NewEncoder(w).Encode(dataDiskListResponse{
					DataDisk: []tbmodel.DataDiskInfo{{Id: "dd-avail"}},
				})
			case http.MethodPost:
				var req tbmodel.DataDiskNodeReq
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					t.Fatalf("unexpected decode error: %v", err)
				}
				if req.Name != "dd-node" {
					t.Errorf("got Name %q, want %q", req.Name, "dd-node")
				}
				_ = json.NewEncoder(w).Encode(tbmodel.NodeInfo{Id: "node-1", DataDiskIds: []string{"dd-node"}})
			case http.MethodPut:
				if gotOpt := r.URL.Query().Get("option"); gotOpt != "detach" {
					t.Errorf("got option %q, want %q", gotOpt, "detach")
				}
				if gotForce := r.URL.Query().Get("force"); gotForce != "true" {
					t.Errorf("got force %q, want %q", gotForce, "true")
				}
				var req tbmodel.AttachDetachDataDiskReq
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					t.Fatalf("unexpected decode error: %v", err)
				}
				if req.DataDiskId != "dd-node" {
					t.Errorf("got DataDiskId %q, want %q", req.DataDiskId, "dd-node")
				}
				_ = json.NewEncoder(w).Encode(tbmodel.NodeInfo{Id: "node-1", DataDiskIds: []string{}})
			}
		})

		avail, err := cli.NewSession().ReadAvailableNodeDataDisks("mig01", "infra01", "node-1")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if len(avail) != 1 {
			t.Fatalf("got len(avail) = %d, want 1", len(avail))
		}

		node, err := cli.NewSession().ProvisionNodeDataDisk("mig01", "infra01", "node-1", tbmodel.DataDiskNodeReq{
			Name: "dd-node", DiskType: "gp3", DiskSize: 100,
		})
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if !reflect.DeepEqual(node.DataDiskIds, []string{"dd-node"}) {
			t.Errorf("got DataDiskIds %v, want %v", node.DataDiskIds, []string{"dd-node"})
		}

		node, err = cli.NewSession().AttachDetachNodeDataDisk("mig01", "infra01", "node-1", "detach", true, "dd-node")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if len(node.DataDiskIds) != 0 {
			t.Errorf("expected empty DataDiskIds, got %v", node.DataDiskIds)
		}
	})

	t.Run("Error responses map 429 and APIError and reject invalid params", func(t *testing.T) {
		cli429 := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusTooManyRequests)
		})
		_, err := cli429.NewSession().ReadDataDisk("mig01", "dd-01")
		var limited *ratelimit.ErrLimited
		if !errors.As(err, &limited) {
			t.Errorf("expected *ratelimit.ErrLimited, got %v", err)
		}

		cli404 := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"message":"not found"}`))
		})
		_, err = cli404.NewSession().ReadDataDisk("mig01", "missing")
		var apiErr *APIError
		if !errors.As(err, &apiErr) {
			t.Fatalf("expected *APIError, got %v", err)
		}
		if apiErr.StatusCode != http.StatusNotFound {
			t.Errorf("got StatusCode %d, want %d", apiErr.StatusCode, http.StatusNotFound)
		}

		_, err = cli404.NewSession().AttachDetachNodeDataDisk("mig01", "infra01", "node-1", "invalid", false, "dd-1")
		if err == nil {
			t.Errorf("expected error for invalid attach/detach option")
		}
		_, err = cli404.NewSession().ReadDataDisk("", "dd-1")
		if err == nil {
			t.Errorf("expected error for empty nsId")
		}
	})
}
