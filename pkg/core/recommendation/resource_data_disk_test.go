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

package recommendation

import (
	"context"
	"reflect"
	"strings"
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"
)

type fakeDataDiskCatalog struct {
	opts tbmodel.SpecDiskOptionsResponse
}

func (f fakeDataDiskCatalog) GetDiskSupport(_ context.Context, _, _, _ string) (tbmodel.DiskSupportResponse, error) {
	return tbmodel.DiskSupportResponse{Supports: map[string]tbmodel.DiskCSPSupportInfo{}}, nil
}

func (f fakeDataDiskCatalog) GetSpecDiskOptions(_ context.Context, _, _, _, _ string) (tbmodel.SpecDiskOptionsResponse, error) {
	return f.opts, nil
}

func testAWSDiskOptions() tbmodel.SpecDiskOptionsResponse {
	return tbmodel.SpecDiskOptionsResponse{
		SpecId:       "aws+ap-northeast-2+t3.medium",
		ProviderName: "aws",
		DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
			Supported:           true,
			RootDiskSelectable:  true,
			DataDiskSelectable:  true,
			DefaultRootDiskType: "gp3",
			DefaultDataDiskType: "gp3",
			DiskTypes: []tbmodel.DiskTypeInfo{
				{
					DiskType:  "gp3",
					Available: true,
					DiskTypeRule: tbmodel.DiskTypeRule{
						RootDisk:       true,
						DataDisk:       true,
						RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 8, Max: 16384},
						DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 1, Max: 16384},
					},
				},
				{
					DiskType:  "st1",
					Available: true,
					DiskTypeRule: tbmodel.DiskTypeRule{
						RootDisk:       false,
						DataDisk:       true,
						DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 125, Max: 16384},
					},
				},
			},
		},
	}
}

func TestBuildDataDiskName(t *testing.T) {
	short := buildDataDiskName("ng-web-01", 0)
	if short != "ng-web-01-dd-1" {
		t.Errorf("got %q, want %q", short, "ng-web-01-dd-1")
	}
	ok, reason := common.IsValidName(short)
	if !ok {
		t.Errorf("expected valid name: %s", reason)
	}

	longNg := strings.Repeat("abcdefghij", 8) // 80 chars
	truncated := buildDataDiskName(longNg, 11)
	if len(truncated) > 63 {
		t.Errorf("expected len <= 63, got %d", len(truncated))
	}
	if !strings.HasSuffix(truncated, "-dd-12") {
		t.Errorf("expected %q to have suffix -dd-12", truncated)
	}
	if prefixLen := len(strings.TrimSuffix(truncated, "-dd-12")); prefixLen > 58 {
		t.Errorf("expected prefix len <= 58, got %d", prefixLen)
	}
	ok, reason = common.IsValidName(truncated)
	if !ok {
		t.Errorf("expected valid name: %s", reason)
	}

	weird := buildDataDiskName("  ---@@@", 0)
	if weird != "disk-dd-1" {
		t.Errorf("got %q, want %q", weird, "disk-dd-1")
	}
	ok, reason = common.IsValidName(weird)
	if !ok {
		t.Errorf("expected valid name: %s", reason)
	}
}

func TestResolveAndAttachNodeGroupDataDisks_SingleAndMultiNode(t *testing.T) {
	cat := fakeDataDiskCatalog{opts: testAWSDiskOptions()}
	ng := cloudmodel.CreateNodeGroupReq{
		Name:           "ng-db-cluster",
		ConnectionName: "aws-ap-northeast-2",
		NodeGroupSize:  3,
	}
	node := onpremmodel.NodeProperty{
		MachineId: "db-01",
		DataDisks: []onpremmodel.DiskProperty{
			{Label: "/ssd-data", Type: "SSD", TotalSize: 500},
			{Label: "/hdd-archive", Type: "HDD", TotalSize: 1000},
			{Label: "/oversize", Type: "SSD", TotalSize: 32768},
		},
	}

	reqs, warnings, err := resolveAndAttachNodeGroupDataDisks(context.Background(), cat, &ng, node, "aws+ap-northeast-2+t3.medium", "linux")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(reqs) != 3 {
		t.Fatalf("got %d reqs, want 3", len(reqs))
	}
	if len(ng.DataDiskIds) != 3 {
		t.Fatalf("got %d DataDiskIds, want 3", len(ng.DataDiskIds))
	}

	if reqs[0].Name != "ng-db-cluster-dd-1" {
		t.Errorf("got reqs[0].Name %q, want %q", reqs[0].Name, "ng-db-cluster-dd-1")
	}
	if reqs[0].DiskType != "gp3" {
		t.Errorf("got reqs[0].DiskType %q, want %q", reqs[0].DiskType, "gp3")
	}
	if reqs[0].DiskSize != 500 {
		t.Errorf("got reqs[0].DiskSize %d, want 500", reqs[0].DiskSize)
	}
	if reqs[0].ConnectionName != "aws-ap-northeast-2" {
		t.Errorf("got reqs[0].ConnectionName %q, want %q", reqs[0].ConnectionName, "aws-ap-northeast-2")
	}
	if reqs[0].Zone != "" {
		t.Errorf("expected empty reqs[0].Zone, got %q", reqs[0].Zone)
	}

	// Option 1: HDD maps to st1 when requested size >= st1 min (125 GB)
	if reqs[1].DiskType != "st1" {
		t.Errorf("got reqs[1].DiskType %q, want %q", reqs[1].DiskType, "st1")
	}
	if reqs[1].DiskSize != 1000 {
		t.Errorf("got reqs[1].DiskSize %d, want 1000", reqs[1].DiskSize)
	}

	// Oversized disk clamps to 16384 GB and emits warning
	if reqs[2].DiskType != "gp3" {
		t.Errorf("got reqs[2].DiskType %q, want %q", reqs[2].DiskType, "gp3")
	}
	if reqs[2].DiskSize != 16384 {
		t.Errorf("got reqs[2].DiskSize %d, want 16384", reqs[2].DiskSize)
	}
	if len(warnings) != 1 {
		t.Fatalf("got %d warnings, want 1", len(warnings))
	}
	if !strings.Contains(warnings[0], "16384") {
		t.Errorf("expected warning %q to contain %q", warnings[0], "16384")
	}
	wantDiskIds := []string{"ng-db-cluster-dd-1", "ng-db-cluster-dd-2", "ng-db-cluster-dd-3"}
	if !reflect.DeepEqual(ng.DataDiskIds, wantDiskIds) {
		t.Errorf("got DataDiskIds %v, want %v", ng.DataDiskIds, wantDiskIds)
	}

	// Empty DataDisks clears DataDiskIds
	ngEmpty := cloudmodel.CreateNodeGroupReq{Name: "ng-empty", DataDiskIds: []string{"old"}}
	reqsEmpty, wEmpty, err := resolveAndAttachNodeGroupDataDisks(context.Background(), cat, &ngEmpty, onpremmodel.NodeProperty{}, "spec", "linux")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(reqsEmpty) != 0 {
		t.Errorf("expected empty reqsEmpty, got %v", reqsEmpty)
	}
	if len(wEmpty) != 0 {
		t.Errorf("expected empty wEmpty, got %v", wEmpty)
	}
	if ngEmpty.DataDiskIds != nil {
		t.Errorf("expected nil DataDiskIds, got %v", ngEmpty.DataDiskIds)
	}
}

func TestSynthesizeGroupRepresentativeNode_MergesDataDisks(t *testing.T) {
	nodes := map[string]onpremmodel.NodeProperty{
		"m1": {
			MachineId: "m1",
			CPU:       onpremmodel.CpuProperty{Cpus: 4, Threads: 2},
			Memory:    onpremmodel.MemoryProperty{TotalSize: 16},
			DataDisks: []onpremmodel.DiskProperty{
				{Label: "/data1", Type: "SSD", TotalSize: 100},
			},
		},
		"m2": {
			MachineId: "m2",
			CPU:       onpremmodel.CpuProperty{Cpus: 4, Threads: 2},
			Memory:    onpremmodel.MemoryProperty{TotalSize: 16},
			DataDisks: []onpremmodel.DiskProperty{
				{Label: "/data1", Type: "HDD", TotalSize: 500},
				{Label: "/data2", Type: "SSD", TotalSize: 250},
			},
		},
	}

	rep := synthesizeGroupRepresentativeNode([]string{"m1", "m2"}, nodes)
	if len(rep.DataDisks) != 2 {
		t.Fatalf("got %d DataDisks, want 2", len(rep.DataDisks))
	}
	if rep.DataDisks[0].TotalSize != uint64(500) {
		t.Errorf("got DataDisks[0].TotalSize %d, want 500", rep.DataDisks[0].TotalSize)
	}
	if rep.DataDisks[1].TotalSize != uint64(250) {
		t.Errorf("got DataDisks[1].TotalSize %d, want 250", rep.DataDisks[1].TotalSize)
	}
	if len(nodes["m1"].DataDisks) != 1 {
		t.Errorf("got %d m1 DataDisks, want 1", len(nodes["m1"].DataDisks))
	}
}
