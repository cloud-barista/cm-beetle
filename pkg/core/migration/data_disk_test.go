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
	"reflect"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
	"github.com/cloud-barista/cm-beetle/pkg/disk"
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

	if !reflect.DeepEqual(mapping["ng-1"], []string{"ng-1-dd-1", "ng-1-dd-2"}) {
		t.Errorf("got mapping %v, want %v", mapping["ng-1"], []string{"ng-1-dd-1", "ng-1-dd-2"})
	}
	if !reflect.DeepEqual(req.NodeGroups[0].DataDiskIds, []string{"ext-existing-01"}) {
		t.Errorf("got DataDiskIds %v, want %v", req.NodeGroups[0].DataDiskIds, []string{"ext-existing-01"})
	}
	if len(origSlice) != 3 {
		t.Errorf("got len(origSlice)=%d, want 3", len(origSlice))
	}
}

func TestProvisionTargetDataDisks_MultiNodeAndKTZone(t *testing.T) {
	ctx := context.Background()

	t.Run("multi-node NodeGroup provisions 1:1 uniquely named disks with runtime zone", func(t *testing.T) {
		var mu sync.Mutex
		var created []tbmodel.DataDiskNodeReq
		var paths []string

		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodPost {
				t.Errorf("got method %q, want %q", r.Method, http.MethodPost)
			}
			var body tbmodel.DataDiskNodeReq
			if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
				t.Fatalf("Decode body failed: %v", err)
			}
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
		if err != nil {
			t.Fatalf("provisionTargetDataDisks failed: %v", err)
		}
		if len(created) != 2 {
			t.Fatalf("got %d created disks, want 2", len(created))
		}
		if paths[0] != "/ns/mig01/infra/infra-01/node/ng-cluster-1/dataDisk" {
			t.Errorf("got path[0] %q, want %q", paths[0], "/ns/mig01/infra/infra-01/node/ng-cluster-1/dataDisk")
		}
		if created[0].Name != "ng-cluster-dd-1-1" {
			t.Errorf("got created[0].Name %q, want %q", created[0].Name, "ng-cluster-dd-1-1")
		}
		if created[0].Zone != "ap-northeast-2a" {
			t.Errorf("got created[0].Zone %q, want %q", created[0].Zone, "ap-northeast-2a")
		}
		if paths[1] != "/ns/mig01/infra/infra-01/node/ng-cluster-2/dataDisk" {
			t.Errorf("got path[1] %q, want %q", paths[1], "/ns/mig01/infra/infra-01/node/ng-cluster-2/dataDisk")
		}
		if created[1].Name != "ng-cluster-dd-1-2" {
			t.Errorf("got created[1].Name %q, want %q", created[1].Name, "ng-cluster-dd-1-2")
		}
		if created[1].Zone != "ap-northeast-2c" {
			t.Errorf("got created[1].Zone %q, want %q", created[1].Zone, "ap-northeast-2c")
		}
	})

	t.Run("KT Cloud clears explicit zone", func(t *testing.T) {
		var got tbmodel.DataDiskNodeReq
		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			if err := json.NewDecoder(r.Body).Decode(&got); err != nil {
				t.Fatalf("Decode body failed: %v", err)
			}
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
		if err != nil {
			t.Fatalf("provisionTargetDataDisks KT failed: %v", err)
		}
		if got.Zone != "" {
			t.Errorf("expected empty Zone, got %q", got.Zone)
		}
		if got.Name != "ng-kt-dd-1" {
			t.Errorf("got Name %q, want %q", got.Name, "ng-kt-dd-1")
		}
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
		if err == nil {
			t.Fatalf("expected error on partial failure")
		}
		if !strings.Contains(err.Error(), "ng-a-2") {
			t.Errorf("got error %q, want substring %q", err.Error(), "ng-a-2")
		}
		if !strings.Contains(err.Error(), "ng-a-dd-1-2") {
			t.Errorf("got error %q, want substring %q", err.Error(), "ng-a-dd-1-2")
		}
		if deleteCalled {
			t.Errorf("expected deleteCalled to be false")
		}
	})
}

func withFastMigrationDelays(t *testing.T) {
	t.Helper()
	origInfraSettle := infraDeleteSettleTime
	origSGRetry := sgDeleteRetryInterval
	origVNetRetry := vNetDeleteRetryInterval
	origDDRetry := ddDeleteRetryInterval
	origK8sRetry := k8sRollbackRetryInterval
	infraDeleteSettleTime = time.Millisecond
	sgDeleteRetryInterval = time.Millisecond
	vNetDeleteRetryInterval = time.Millisecond
	ddDeleteRetryInterval = time.Millisecond
	k8sRollbackRetryInterval = time.Millisecond
	t.Cleanup(func() {
		infraDeleteSettleTime = origInfraSettle
		sgDeleteRetryInterval = origSGRetry
		vNetDeleteRetryInterval = origVNetRetry
		ddDeleteRetryInterval = origDDRetry
		k8sRollbackRetryInterval = origK8sRetry
	})
}

func TestDeleteInfra_DataDiskPolicy(t *testing.T) {
	withFastMigrationDelays(t)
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
		if err != nil {
			t.Fatalf("DeleteInfra failed: %v", err)
		}
		return deletedDiskPaths
	}

	t.Run("deleteDataDisks=false preserves disks", func(t *testing.T) {
		deleted := runCase(t, false)
		if len(deleted) != 0 {
			t.Errorf("expected no deleted disks, got %v", deleted)
		}
	})

	t.Run("deleteDataDisks=true deletes unique attached disks", func(t *testing.T) {
		deleted := slices.Clone(runCase(t, true))
		slices.Sort(deleted)
		want := []string{
			"/ns/mig01/resources/dataDisk/dd-1",
			"/ns/mig01/resources/dataDisk/dd-2",
		}
		if !slices.Equal(deleted, want) {
			t.Errorf("got deleted=%v, want %v", deleted, want)
		}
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
		if err == nil {
			t.Fatalf("expected error for equal disk size")
		}
		if !strings.Contains(err.Error(), "strictly greater") {
			t.Errorf("got error %q, want substring %q", err.Error(), "strictly greater")
		}

		_, err = UpsizeDataDisk(ctx, "mig01", "dd-kt", cloudmodel.DataDiskUpsizeReq{DiskSize: 200})
		if err == nil {
			t.Fatalf("expected error for unsupported CSP")
		}
		if !strings.Contains(err.Error(), "does not support data disk resize/upsize") {
			t.Errorf("got error %q, want substring %q", err.Error(), "does not support data disk resize/upsize")
		}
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
				if gotOpt := r.URL.Query().Get("option"); gotOpt != "detach" {
					t.Errorf("got option %q, want %q", gotOpt, "detach")
				}
				if gotForce := r.URL.Query().Get("force"); gotForce != "true" {
					t.Errorf("got force %q, want %q", gotForce, "true")
				}
				detached = true
				_ = json.NewEncoder(w).Encode(tbmodel.NodeInfo{Id: "node-1"})
			case r.Method == http.MethodDelete && r.URL.Path == "/ns/mig01/resources/dataDisk/dd-att":
				deleted = true
				_ = json.NewEncoder(w).Encode(tbmodel.SimpleMsg{Message: "deleted"})
			}
		})

		_, err := DeleteDataDisk(ctx, "mig01", "dd-att", false)
		if err == nil {
			t.Fatalf("expected error deleting attached disk without force")
		}
		if !strings.Contains(err.Error(), "force=true") {
			t.Errorf("got error %q, want substring %q", err.Error(), "force=true")
		}
		if detached {
			t.Errorf("expected detached to be false")
		}
		if deleted {
			t.Errorf("expected deleted to be false")
		}

		msg, err := DeleteDataDisk(ctx, "mig01", "dd-att", true)
		if err != nil {
			t.Fatalf("DeleteDataDisk force=true failed: %v", err)
		}
		if msg.Message != "deleted" {
			t.Errorf("got Message %q, want %q", msg.Message, "deleted")
		}
		if !detached {
			t.Errorf("expected detached to be true")
		}
		if !deleted {
			t.Errorf("expected deleted to be true")
		}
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
	if err != nil {
		t.Fatalf("ListAvailableNodeDataDisks failed: %v", err)
	}
	if len(avail) != 2 {
		t.Fatalf("got %d available disks, want 2", len(avail))
	}
	if avail[0].Id != "dd-match-zone" {
		t.Errorf("got avail[0].Id %q, want %q", avail[0].Id, "dd-match-zone")
	}
	if avail[1].Id != "dd-empty-zone" {
		t.Errorf("got avail[1].Id %q, want %q", avail[1].Id, "dd-empty-zone")
	}

	_, err = ListAvailableNodeDataDisks(ctx, "mig01", "infra01", "node-missing")
	if err == nil {
		t.Fatalf("expected error for missing node")
	}
	if !strings.Contains(err.Error(), "not found") {
		t.Errorf("got error %q, want substring %q", err.Error(), "not found")
	}
}
