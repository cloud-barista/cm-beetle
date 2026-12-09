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
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	"github.com/cloud-barista/cm-beetle/pkg/ratelimit"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDataDiskClientLifecycle(t *testing.T) {
	t.Run("CreateDataDisk forwards option query and body", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			assert.Equal(t, http.MethodPost, r.Method)
			assert.Equal(t, "/ns/mig01/resources/dataDisk", r.URL.Path)
			assert.Equal(t, "register", r.URL.Query().Get("option"))

			var got tbmodel.DataDiskReq
			require.NoError(t, json.NewDecoder(r.Body).Decode(&got))
			assert.Equal(t, "dd-01", got.Name)
			assert.Equal(t, 200, got.DiskSize)

			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbmodel.DataDiskInfo{Id: "dd-01", Name: "dd-01", DiskSize: 200})
		})

		info, err := cli.NewSession().CreateDataDisk("mig01", tbmodel.DataDiskReq{
			Name: "dd-01", ConnectionName: "aws-ap-northeast-2", DiskType: "gp3", DiskSize: 200,
		}, "register")
		require.NoError(t, err)
		assert.Equal(t, "dd-01", info.Id)
	})

	t.Run("ReadDataDisk and ReadAllDataDisk decode payloads", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			switch r.URL.Path {
			case "/ns/mig01/resources/dataDisk/dd-01":
				assert.Equal(t, http.MethodGet, r.Method)
				_ = json.NewEncoder(w).Encode(tbmodel.DataDiskInfo{Id: "dd-01", DiskSize: 100, Status: tbmodel.DiskAvailable})
			case "/ns/mig01/resources/dataDisk":
				assert.Equal(t, http.MethodGet, r.Method)
				_ = json.NewEncoder(w).Encode(dataDiskListResponse{
					DataDisk: []tbmodel.DataDiskInfo{{Id: "dd-01"}, {Id: "dd-02"}},
				})
			default:
				w.WriteHeader(http.StatusNotFound)
			}
		})

		one, err := cli.NewSession().ReadDataDisk("mig01", "dd-01")
		require.NoError(t, err)
		assert.Equal(t, tbmodel.DiskAvailable, one.Status)

		all, err := cli.NewSession().ReadAllDataDisk("mig01")
		require.NoError(t, err)
		assert.Len(t, all, 2)
	})

	t.Run("UpsizeDataDisk and DeleteDataDisk", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			switch r.Method {
			case http.MethodPut:
				assert.Equal(t, "/ns/mig01/resources/dataDisk/dd-01", r.URL.Path)
				var req tbmodel.DataDiskUpsizeReq
				require.NoError(t, json.NewDecoder(r.Body).Decode(&req))
				assert.Equal(t, 400, req.DiskSize)
				_ = json.NewEncoder(w).Encode(tbmodel.DataDiskInfo{Id: "dd-01", DiskSize: 400})
			case http.MethodDelete:
				assert.Equal(t, "/ns/mig01/resources/dataDisk/dd-01", r.URL.Path)
				_ = json.NewEncoder(w).Encode(tbmodel.SimpleMsg{Message: "deleted"})
			}
		})

		up, err := cli.NewSession().UpsizeDataDisk("mig01", "dd-01", tbmodel.DataDiskUpsizeReq{DiskSize: 400})
		require.NoError(t, err)
		assert.Equal(t, 400, up.DiskSize)

		msg, err := cli.NewSession().DeleteDataDisk("mig01", "dd-01")
		require.NoError(t, err)
		assert.Equal(t, "deleted", msg.Message)
	})

	t.Run("Node DataDisk endpoints (available, provision, attach/detach)", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			assert.Equal(t, "/ns/mig01/infra/infra01/node/node-1/dataDisk", r.URL.Path)
			w.Header().Set("Content-Type", "application/json")
			switch r.Method {
			case http.MethodGet:
				_ = json.NewEncoder(w).Encode(dataDiskListResponse{
					DataDisk: []tbmodel.DataDiskInfo{{Id: "dd-avail"}},
				})
			case http.MethodPost:
				var req tbmodel.DataDiskNodeReq
				require.NoError(t, json.NewDecoder(r.Body).Decode(&req))
				assert.Equal(t, "dd-node", req.Name)
				_ = json.NewEncoder(w).Encode(tbmodel.NodeInfo{Id: "node-1", DataDiskIds: []string{"dd-node"}})
			case http.MethodPut:
				assert.Equal(t, "detach", r.URL.Query().Get("option"))
				assert.Equal(t, "true", r.URL.Query().Get("force"))
				var req tbmodel.AttachDetachDataDiskReq
				require.NoError(t, json.NewDecoder(r.Body).Decode(&req))
				assert.Equal(t, "dd-node", req.DataDiskId)
				_ = json.NewEncoder(w).Encode(tbmodel.NodeInfo{Id: "node-1", DataDiskIds: []string{}})
			}
		})

		avail, err := cli.NewSession().ReadAvailableNodeDataDisks("mig01", "infra01", "node-1")
		require.NoError(t, err)
		require.Len(t, avail, 1)

		node, err := cli.NewSession().ProvisionNodeDataDisk("mig01", "infra01", "node-1", tbmodel.DataDiskNodeReq{
			Name: "dd-node", DiskType: "gp3", DiskSize: 100,
		})
		require.NoError(t, err)
		assert.Equal(t, []string{"dd-node"}, node.DataDiskIds)

		node, err = cli.NewSession().AttachDetachNodeDataDisk("mig01", "infra01", "node-1", "detach", true, "dd-node")
		require.NoError(t, err)
		assert.Empty(t, node.DataDiskIds)
	})

	t.Run("Error responses map 429 and APIError and reject invalid params", func(t *testing.T) {
		cli429 := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusTooManyRequests)
		})
		_, err := cli429.NewSession().ReadDataDisk("mig01", "dd-01")
		var limited *ratelimit.ErrLimited
		assert.True(t, errors.As(err, &limited))

		cli404 := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"message":"not found"}`))
		})
		_, err = cli404.NewSession().ReadDataDisk("mig01", "missing")
		var apiErr *APIError
		require.True(t, errors.As(err, &apiErr))
		assert.Equal(t, http.StatusNotFound, apiErr.StatusCode)

		_, err = cli404.NewSession().AttachDetachNodeDataDisk("mig01", "infra01", "node-1", "invalid", false, "dd-1")
		assert.Error(t, err)
		_, err = cli404.NewSession().ReadDataDisk("", "dd-1")
		assert.Error(t, err)
	})
}
