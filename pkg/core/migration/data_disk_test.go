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

package migration

import (
	"context"
	"crypto/tls"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
	"github.com/cloud-barista/cm-beetle/pkg/disk"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func withMockTumblebug(t *testing.T, handler http.HandlerFunc) {
	t.Helper()
	srv := httptest.NewTLSServer(handler)
	t.Cleanup(srv.Close)

	// Override globalClient with SetClient so earlier package init() calls do not stick.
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

func TestStripManagedDataDiskIdsForCreateInfra(t *testing.T) {
	req := cloudmodel.InfraReq{
		Name: "infra-01",
		NodeGroups: []cloudmodel.CreateNodeGroupReq{
			{
				Name:        "ng-1",
				DataDiskIds: []string{"ng-1-dd-1", "ext-existing-01", "ng-1-dd-2"},
			},
		},
	}
	managed := []cloudmodel.DataDiskReq{
		{Name: "ng-1-dd-1"},
		{Name: "ng-1-dd-2"},
	}

	origSlice := req.NodeGroups[0].DataDiskIds
	mapping := stripManagedDataDiskIdsForCreateInfra(&req, managed)

	assert.Equal(t, []string{"ng-1-dd-1", "ng-1-dd-2"}, mapping["ng-1"])
	assert.Equal(t, []string{"ext-existing-01"}, req.NodeGroups[0].DataDiskIds)
	assert.Len(t, origSlice, 3)
}

func TestProvisionTargetDataDisks_MultiNodeAndKTZone(t *testing.T) {
	ctx := context.Background()

	t.Run("multi-node NodeGroup provisions 1:1 uniquely named disks with runtime zone", func(t *testing.T) {
		var mu sync.Mutex
		var created []tbmodel.DataDiskNodeReq
		var paths []string

		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			assert.Equal(t, http.MethodPost, r.Method)
			var body tbmodel.DataDiskNodeReq
			require.NoError(t, json.NewDecoder(r.Body).Decode(&body))
			mu.Lock()
			created = append(created, body)
			paths = append(paths, r.URL.Path)
			mu.Unlock()
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbmodel.NodeInfo{Id: "ok"})
		})

		infraInfo := tbmodel.InfraInfo{
			Id: "infra-01",
			Node: []tbmodel.NodeInfo{
				{
					Id:               "ng-cluster-1",
					NodeGroupId:      "ng-cluster",
					ConnectionName:   "aws-ap-northeast-2",
					ConnectionConfig: tbmodel.ConnConfig{ProviderName: "aws"},
					Region:           tbmodel.RegionInfo{Zone: "ap-northeast-2a"},
				},
				{
					Id:               "ng-cluster-2",
					NodeGroupId:      "ng-cluster",
					ConnectionName:   "aws-ap-northeast-2",
					ConnectionConfig: tbmodel.ConnConfig{ProviderName: "aws"},
					Region:           tbmodel.RegionInfo{Zone: "ap-northeast-2c"},
				},
			},
		}
		targetDisks := []cloudmodel.DataDiskReq{
			{Name: "ng-cluster-dd-1", ConnectionName: "aws-ap-northeast-2", DiskType: "gp3", DiskSize: 200},
		}
		ngManaged := map[string][]string{"ng-cluster": {"ng-cluster-dd-1"}}

		err := provisionTargetDataDisks(ctx, "mig01", "infra-01", infraInfo, targetDisks, ngManaged)
		require.NoError(t, err)
		require.Len(t, created, 2)
		assert.Equal(t, "/ns/mig01/infra/infra-01/node/ng-cluster-1/dataDisk", paths[0])
		assert.Equal(t, "ng-cluster-dd-1-1", created[0].Name)
		assert.Equal(t, "ap-northeast-2a", created[0].Zone)
		assert.Equal(t, "/ns/mig01/infra/infra-01/node/ng-cluster-2/dataDisk", paths[1])
		assert.Equal(t, "ng-cluster-dd-1-2", created[1].Name)
		assert.Equal(t, "ap-northeast-2c", created[1].Zone)
	})

	t.Run("KT Cloud clears explicit zone", func(t *testing.T) {
		var got tbmodel.DataDiskNodeReq
		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			require.NoError(t, json.NewDecoder(r.Body).Decode(&got))
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbmodel.NodeInfo{Id: "kt-node-1"})
		})

		infraInfo := tbmodel.InfraInfo{
			Id: "infra-kt",
			Node: []tbmodel.NodeInfo{
				{
					Id:               "ng-kt-1",
					NodeGroupId:      "ng-kt",
					ConnectionName:   "kt-kr-md2",
					ConnectionConfig: tbmodel.ConnConfig{ProviderName: "kt"},
					Region:           tbmodel.RegionInfo{Zone: "kr-md2-zone-a"},
				},
			},
		}
		targetDisks := []cloudmodel.DataDiskReq{
			{Name: "ng-kt-dd-1", ConnectionName: "kt-kr-md2", DiskType: "HDD", DiskSize: 100, Zone: "kr-md2-zone-a"},
		}
		err := provisionTargetDataDisks(ctx, "mig01", "infra-kt", infraInfo, targetDisks, map[string][]string{"ng-kt": {"ng-kt-dd-1"}})
		require.NoError(t, err)
		assert.Empty(t, got.Zone)
		assert.Equal(t, "ng-kt-dd-1", got.Name)
	})

	t.Run("partial failure preserves created VM and does not invoke delete", func(t *testing.T) {
		deleteCalled := false
		calls := 0
		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			if r.Method == http.MethodDelete {
				deleteCalled = true
			}
			calls++
			if calls == 2 {
				w.WriteHeader(http.StatusInternalServerError)
				_, _ = w.Write([]byte(`{"message":"quota exceeded"}`))
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbmodel.NodeInfo{Id: "ok"})
		})

		infraInfo := tbmodel.InfraInfo{
			Id: "infra-partial",
			Node: []tbmodel.NodeInfo{
				{Id: "ng-a-1", NodeGroupId: "ng-a", ConnectionName: "aws-ap-northeast-2"},
				{Id: "ng-a-2", NodeGroupId: "ng-a", ConnectionName: "aws-ap-northeast-2"},
			},
		}
		targetDisks := []cloudmodel.DataDiskReq{
			{Name: "ng-a-dd-1", ConnectionName: "aws-ap-northeast-2", DiskType: "gp3", DiskSize: 100},
		}
		err := provisionTargetDataDisks(ctx, "mig01", "infra-partial", infraInfo, targetDisks, map[string][]string{"ng-a": {"ng-a-dd-1"}})
		require.Error(t, err)
		assert.Contains(t, err.Error(), "ng-a-2")
		assert.Contains(t, err.Error(), "ng-a-dd-1-2")
		assert.False(t, deleteCalled)
	})
}

func TestDeleteInfra_DataDiskPolicy(t *testing.T) {
	ctx := context.Background()

	runCase := func(t *testing.T, deleteDisks bool) []string {
		var mu sync.Mutex
		var deletedDiskPaths []string
		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			switch {
			case r.Method == http.MethodGet && r.URL.Path == "/ns/mig01/infra/infra-del":
				_ = json.NewEncoder(w).Encode(tbmodel.InfraInfo{
					Id: "infra-del",
					Node: []tbmodel.NodeInfo{
						{Id: "n1", DataDiskIds: []string{"dd-1", "dd-2"}},
						{Id: "n2", DataDiskIds: []string{"dd-2"}},
					},
				})
			case r.Method == http.MethodDelete && r.URL.Path == "/ns/mig01/infra/infra-del":
				_ = json.NewEncoder(w).Encode(tbmodel.IdList{IdList: []string{"n1", "n2"}})
			case r.Method == http.MethodDelete && (r.URL.Path == "/ns/mig01/resources/dataDisk/dd-1" || r.URL.Path == "/ns/mig01/resources/dataDisk/dd-2"):
				mu.Lock()
				deletedDiskPaths = append(deletedDiskPaths, r.URL.Path)
				mu.Unlock()
				_ = json.NewEncoder(w).Encode(tbmodel.SimpleMsg{Message: "deleted"})
			default:
				w.WriteHeader(http.StatusNotFound)
			}
		})

		_, err := DeleteInfra(ctx, "mig01", "infra-del", "terminate", deleteDisks)
		require.NoError(t, err)
		return deletedDiskPaths
	}

	t.Run("deleteDataDisks=false preserves disks", func(t *testing.T) {
		deleted := runCase(t, false)
		assert.Empty(t, deleted)
	})

	t.Run("deleteDataDisks=true deletes unique attached disks", func(t *testing.T) {
		deleted := runCase(t, true)
		assert.ElementsMatch(t, []string{
			"/ns/mig01/resources/dataDisk/dd-1",
			"/ns/mig01/resources/dataDisk/dd-2",
		}, deleted)
	})
}

func TestUpsizeAndDeleteDataDiskLifecycle(t *testing.T) {
	ctx := context.Background()
	disk.ClearDefaultCatalogCache()
	t.Cleanup(disk.ClearDefaultCatalogCache)

	t.Run("UpsizeDataDisk rejects shrink and unsupported CSP", func(t *testing.T) {
		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			switch r.URL.Path {
			case "/ns/mig01/resources/dataDisk/dd-aws":
				_ = json.NewEncoder(w).Encode(tbmodel.DataDiskInfo{
					Id:               "dd-aws",
					DiskType:         "gp3",
					DiskSize:         200,
					ConnectionName:   "aws-ap-northeast-2",
					ConnectionConfig: tbmodel.ConnConfig{ProviderName: "aws"},
				})
			case "/ns/mig01/resources/dataDisk/dd-kt":
				_ = json.NewEncoder(w).Encode(tbmodel.DataDiskInfo{
					Id:               "dd-kt",
					DiskType:         "HDD",
					DiskSize:         100,
					ConnectionName:   "kt-kr-md2",
					ConnectionConfig: tbmodel.ConnConfig{ProviderName: "kt"},
				})
			case "/disk/support":
				_ = json.NewEncoder(w).Encode(tbmodel.DiskSupportResponse{
					Supports: map[string]tbmodel.DiskCSPSupportInfo{
						"aws": {
							Supported: true,
							DiskTypes: []tbmodel.DiskTypeInfo{
								{
									DiskType:  "gp3",
									Available: true,
									DiskTypeRule: tbmodel.DiskTypeRule{
										DataDisk:       true,
										DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 1, Max: 16384},
									},
								},
							},
						},
					},
				})
			}
		})

		_, err := UpsizeDataDisk(ctx, "mig01", "dd-aws", cloudmodel.DataDiskUpsizeReq{DiskSize: 200})
		require.Error(t, err)
		assert.Contains(t, err.Error(), "strictly greater")

		_, err = UpsizeDataDisk(ctx, "mig01", "dd-kt", cloudmodel.DataDiskUpsizeReq{DiskSize: 200})
		require.Error(t, err)
		assert.Contains(t, err.Error(), "does not support data disk resize/upsize")
	})

	t.Run("DeleteDataDisk blocks attached unless force=true", func(t *testing.T) {
		var detached bool
		var deleted bool

		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			switch {
			case r.Method == http.MethodGet && r.URL.Path == "/ns/mig01/resources/dataDisk/dd-att":
				_ = json.NewEncoder(w).Encode(tbmodel.DataDiskInfo{
					Id:                   "dd-att",
					Status:               tbmodel.DiskAttached,
					AssociatedObjectList: []string{"/ns/mig01/infra/infra01/node/node-1"},
				})
			case r.Method == http.MethodPut && r.URL.Path == "/ns/mig01/infra/infra01/node/node-1/dataDisk":
				assert.Equal(t, "detach", r.URL.Query().Get("option"))
				assert.Equal(t, "true", r.URL.Query().Get("force"))
				detached = true
				_ = json.NewEncoder(w).Encode(tbmodel.NodeInfo{Id: "node-1"})
			case r.Method == http.MethodDelete && r.URL.Path == "/ns/mig01/resources/dataDisk/dd-att":
				deleted = true
				_ = json.NewEncoder(w).Encode(tbmodel.SimpleMsg{Message: "deleted"})
			}
		})

		_, err := DeleteDataDisk(ctx, "mig01", "dd-att", false)
		require.Error(t, err)
		assert.Contains(t, err.Error(), "force=true")
		assert.False(t, detached)
		assert.False(t, deleted)

		msg, err := DeleteDataDisk(ctx, "mig01", "dd-att", true)
		require.NoError(t, err)
		assert.Equal(t, "deleted", msg.Message)
		assert.True(t, detached)
		assert.True(t, deleted)
	})
}

func TestListAvailableNodeDataDisks(t *testing.T) {
	ctx := context.Background()

	withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/ns/mig01/infra/infra01":
			_ = json.NewEncoder(w).Encode(tbmodel.InfraInfo{
				Id: "infra01",
				Node: []tbmodel.NodeInfo{
					{
						Id:             "node-1",
						ConnectionName: "aws-ap-northeast-2",
						Region:         tbmodel.RegionInfo{Region: "ap-northeast-2", Zone: "ap-northeast-2a"},
					},
				},
			})
		case r.Method == http.MethodGet && r.URL.Path == "/ns/mig01/resources/dataDisk":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"dataDisk": []tbmodel.DataDiskInfo{
					{
						Id:             "dd-match-zone",
						Name:           "dd-match-zone",
						ConnectionName: "aws-ap-northeast-2",
						Zone:           "ap-northeast-2a",
						Status:         tbmodel.DiskAvailable,
					},
					{
						Id:             "dd-empty-zone",
						Name:           "dd-empty-zone",
						ConnectionName: "aws-ap-northeast-2",
						Zone:           "",
						Status:         tbmodel.DiskAvailable,
					},
					{
						Id:             "dd-other-zone",
						Name:           "dd-other-zone",
						ConnectionName: "aws-ap-northeast-2",
						Zone:           "ap-northeast-2c",
						Status:         tbmodel.DiskAvailable,
					},
					{
						Id:                   "dd-attached",
						Name:                 "dd-attached",
						ConnectionName:       "aws-ap-northeast-2",
						Zone:                 "ap-northeast-2a",
						Status:               tbmodel.DiskAttached,
						AssociatedObjectList: []string{"/ns/mig01/infra/infra01/node/node-1"},
					},
					{
						Id:             "dd-other-conn",
						Name:           "dd-other-conn",
						ConnectionName: "azure-koreasouth",
						Zone:           "ap-northeast-2a",
						Status:         tbmodel.DiskAvailable,
					},
				},
			})
		}
	})

	avail, err := ListAvailableNodeDataDisks(ctx, "mig01", "infra01", "node-1")
	require.NoError(t, err)
	require.Len(t, avail, 2)
	assert.Equal(t, "dd-match-zone", avail[0].Id)
	assert.Equal(t, "dd-empty-zone", avail[1].Id)

	_, err = ListAvailableNodeDataDisks(ctx, "mig01", "infra01", "node-missing")
	require.Error(t, err)
	assert.Contains(t, err.Error(), "not found")
}
