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
	"strings"
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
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
	assert.Equal(t, "ng-web-01-dd-1", short)
	ok, reason := common.IsValidName(short)
	assert.True(t, ok, reason)

	longNg := strings.Repeat("abcdefghij", 8) // 80 chars
	truncated := buildDataDiskName(longNg, 11)
	assert.LessOrEqual(t, len(truncated), 63)
	assert.True(t, strings.HasSuffix(truncated, "-dd-12"))
	assert.LessOrEqual(t, len(strings.TrimSuffix(truncated, "-dd-12")), 58)
	ok, reason = common.IsValidName(truncated)
	assert.True(t, ok, reason)

	weird := buildDataDiskName("  ---@@@", 0)
	assert.Equal(t, "disk-dd-1", weird)
	ok, reason = common.IsValidName(weird)
	assert.True(t, ok, reason)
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
	require.NoError(t, err)
	require.Len(t, reqs, 3)
	require.Len(t, ng.DataDiskIds, 3)

	assert.Equal(t, "ng-db-cluster-dd-1", reqs[0].Name)
	assert.Equal(t, "gp3", reqs[0].DiskType)
	assert.Equal(t, 500, reqs[0].DiskSize)
	assert.Equal(t, "aws-ap-northeast-2", reqs[0].ConnectionName)
	assert.Empty(t, reqs[0].Zone)

	// Option 1: HDD maps to st1 when requested size >= st1 min (125 GB)
	assert.Equal(t, "st1", reqs[1].DiskType)
	assert.Equal(t, 1000, reqs[1].DiskSize)

	// Oversized disk clamps to 16384 GB and emits warning
	assert.Equal(t, "gp3", reqs[2].DiskType)
	assert.Equal(t, 16384, reqs[2].DiskSize)
	require.Len(t, warnings, 1)
	assert.Contains(t, warnings[0], "16384")
	assert.Equal(t, []string{"ng-db-cluster-dd-1", "ng-db-cluster-dd-2", "ng-db-cluster-dd-3"}, ng.DataDiskIds)

	// Empty DataDisks clears DataDiskIds
	ngEmpty := cloudmodel.CreateNodeGroupReq{Name: "ng-empty", DataDiskIds: []string{"old"}}
	reqsEmpty, wEmpty, err := resolveAndAttachNodeGroupDataDisks(context.Background(), cat, &ngEmpty, onpremmodel.NodeProperty{}, "spec", "linux")
	require.NoError(t, err)
	assert.Empty(t, reqsEmpty)
	assert.Empty(t, wEmpty)
	assert.Nil(t, ngEmpty.DataDiskIds)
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
	require.Len(t, rep.DataDisks, 2)
	assert.Equal(t, uint64(500), rep.DataDisks[0].TotalSize)
	assert.Equal(t, uint64(250), rep.DataDisks[1].TotalSize)
	assert.Len(t, nodes["m1"].DataDisks, 1)
}
