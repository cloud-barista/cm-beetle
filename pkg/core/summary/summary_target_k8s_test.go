/*
Copyright 2019 The Cloud-Barista Authors.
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

package summary

import (
	"reflect"
	"strings"
	"testing"
	"time"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
)

// TestGenerateMarkdownK8sInfraSummary verifies markdown rendering for K8s infrastructure summary.
func TestGenerateMarkdownK8sInfraSummary(t *testing.T) {
	summary := &TargetK8sInfraSummary{
		SummaryMetadata: TargetK8sSummaryMetadata{
			GeneratedAt:    time.Date(2026, 10, 7, 15, 0, 0, 0, time.UTC),
			Namespace:      "mig01",
			ClusterId:      "test-cluster",
			ClusterName:    "test-cluster",
			SummaryVersion: "1.0",
		},
		Overview: TargetK8sInfraOverview{
			ClusterName:          "test-cluster",
			Status:               "Active",
			TargetCloud:          "AWS",
			TargetRegion:         "ap-northeast-2",
			ConnectionName:       "aws-ap-northeast-2",
			K8sVersion:           "1.34",
			CspClusterId:         "arn:aws:eks:ap-northeast-2:1234567890:cluster/test-cluster",
			TotalNodeGroupCount:  1,
			TotalWorkerNodeCount: 2,
			ActiveNodeCount:      2,
		},
		ComputeOverview: K8sComputeOverview{
			TotalVcpus:     8,
			TotalMemoryGib: 16.0,
			TotalStorageGB: 100,
		},
		NodeGroupList: []SummaryNodeGroupInfo{
			{
				Name:            "workers1",
				Status:          "Active",
				SpecId:          "c5a.xlarge",
				Vcpu:            4,
				MemoryGib:       8.0,
				RootDiskType:    "gp3",
				RootDiskSizeGB:  50,
				OnAutoScaling:   "false",
				DesiredNodeSize: 2,
				MinNodeSize:     0,
				MaxNodeSize:     0,
				HourlyCostUSD:   0.308,
				MonthlyCostUSD:  221.76,
				Nodes: []SummaryK8sNodeInfo{
					{
						CspResourceName: "i-0123456789abcdef0",
						CspResourceId:   "csp-node-1",
					},
					{
						CspResourceName: "i-0123456789abcdef1",
						CspResourceId:   "csp-node-2",
					},
				},
			},
		},
		NetworkResources: SummaryNetworkResources{
			VNets: []SummaryVNetInfo{
				{
					Name:        "mig-vnet",
					CspVNetId:   "vpc-123456",
					CidrBlock:   "10.0.0.0/16",
					SubnetCount: 2,
				},
			},
		},
		SecurityResources: SummarySecurityResources{
			SecurityGroups: []SummarySecurityGroupInfo{
				{
					Name:               "mig-sg",
					CspSecurityGroupId: "sg-123456",
					RuleCount:          1,
				},
			},
		},
		CostEstimation: SummaryCostEstimation{
			Currency:          "USD",
			TotalCostPerHour:  0.308,
			TotalCostPerDay:   7.392,
			TotalCostPerMonth: 221.76,
		},
	}

	md := GenerateMarkdownK8sInfraSummary(summary)

	for _, expected := range []string{
		"# Target Cloud Kubernetes Infrastructure Summary",
		"test-cluster",
		"aws-ap-northeast-2",
		"1.34",
		"workers1",
		"c5a.xlarge",
		"i-0123456789abcdef0",
		"$221.76",
	} {
		if !strings.Contains(md, expected) {
			t.Errorf("markdown should contain %q", expected)
		}
	}
}

// TestBuildTargetK8sInfraOverview tests overview aggregation logic.
func TestBuildTargetK8sInfraOverview(t *testing.T) {
	clusterInfo := &tbmodel.K8sClusterInfo{
		Name:           "k8s-prod",
		Status:         "Active",
		ConnectionName: "gcp-asia-northeast3",
		Version:        "1.34",
		CspResourceId:  "gke-cluster-123",
		ConnectionConfig: tbmodel.ConnConfig{
			ProviderName: "gcp",
			RegionDetail: tbmodel.RegionDetail{
				RegionName: "asia-northeast3",
			},
		},
		K8sNodeGroupList: []tbmodel.K8sNodeGroupInfo{
			{
				Name:            "pool-1",
				DesiredNodeSize: 3,
			},
		},
	}

	nodeGroups := []SummaryNodeGroupInfo{
		{
			Name:            "pool-1",
			DesiredNodeSize: 3,
			Status:          "Active",
			Nodes: []SummaryK8sNodeInfo{
				{CspResourceName: "node-1"},
				{CspResourceName: "node-2"},
				{CspResourceName: "node-3"},
			},
		},
	}

	overview := buildTargetK8sInfraOverview(clusterInfo, nodeGroups)

	if overview.ClusterName != "k8s-prod" {
		t.Errorf("got ClusterName %q, want %q", overview.ClusterName, "k8s-prod")
	}
	if overview.TargetCloud != "GCP" {
		t.Errorf("got TargetCloud %q, want %q", overview.TargetCloud, "GCP")
	}
	if overview.TargetRegion != "asia-northeast3" {
		t.Errorf("got TargetRegion %q, want %q", overview.TargetRegion, "asia-northeast3")
	}
	if overview.K8sVersion != "1.34" {
		t.Errorf("got K8sVersion %q, want %q", overview.K8sVersion, "1.34")
	}
	if overview.TotalNodeGroupCount != 1 {
		t.Errorf("got TotalNodeGroupCount %d, want 1", overview.TotalNodeGroupCount)
	}
	if overview.TotalWorkerNodeCount != 3 {
		t.Errorf("got TotalWorkerNodeCount %d, want 3", overview.TotalWorkerNodeCount)
	}
	if overview.ActiveNodeCount != 3 {
		t.Errorf("got ActiveNodeCount %d, want 3", overview.ActiveNodeCount)
	}
}

// TestBuildK8sCostEstimation tests cost aggregation logic for node groups.
func TestBuildK8sCostEstimation(t *testing.T) {
	clusterInfo := &tbmodel.K8sClusterInfo{
		ConnectionName: "aws-ap-northeast-2",
	}

	nodeGroups := []SummaryNodeGroupInfo{
		{
			Name:            "workers",
			SpecId:          "c5a.xlarge",
			DesiredNodeSize: 2,
			HourlyCostUSD:   0.30,
			MonthlyCostUSD:  216.0,
		},
	}

	cost := buildK8sCostEstimation(clusterInfo, 0.30, nodeGroups)

	if cost.Currency != "USD" {
		t.Errorf("got Currency %q, want %q", cost.Currency, "USD")
	}
	if cost.TotalCostPerHour != float32(0.30) {
		t.Errorf("got TotalCostPerHour %v, want %v", cost.TotalCostPerHour, float32(0.30))
	}
	if cost.TotalCostPerMonth != float32(216.0) {
		t.Errorf("got TotalCostPerMonth %v, want %v", cost.TotalCostPerMonth, float32(216.0))
	}
	if len(cost.ByVm) != 1 {
		t.Errorf("got %d ByVm entries, want 1", len(cost.ByVm))
	} else if !strings.Contains(cost.ByVm[0].VmName, "nodegroup:workers") {
		t.Errorf("got VmName %q, want substring %q", cost.ByVm[0].VmName, "nodegroup:workers")
	}
}

// TestExtractUniqueK8sSshKeyIds verifies unique and sorted SSH Key extraction.
func TestExtractUniqueK8sSshKeyIds(t *testing.T) {
	nodeGroups := []tbmodel.K8sNodeGroupInfo{
		{Name: "ng1", SshKeyId: "key-b"},
		{Name: "ng2", SshKeyId: "key-a"},
		{Name: "ng3", SshKeyId: "key-b"},
		{Name: "ng4", SshKeyId: ""},
	}
	keys := extractUniqueK8sSshKeyIds(nodeGroups)
	if !reflect.DeepEqual(keys, []string{"key-a", "key-b"}) {
		t.Errorf("got %v, want %v", keys, []string{"key-a", "key-b"})
	}
}
