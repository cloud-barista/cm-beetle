package recommendation

import (
	"context"
	"strings"
	"testing"

	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
)

func TestRecommendVNet_EmptyNetworkInfo(t *testing.T) {
	srcInfra := onpremmodel.OnpremInfra{
		Nodes: []onpremmodel.NodeProperty{
			{MachineId: "node-01"},
		},
	}

	csps := []struct {
		csp    string
		region string
	}{
		{"aws", "ap-northeast-2"},
		{"gcp", "asia-northeast3"},
		{"azure", "koreacentral"},
		{"ncp", "kr"},
	}

	for _, tc := range csps {
		t.Run(tc.csp, func(t *testing.T) {
			vnets, err := RecommendVNet(context.Background(), tc.csp, tc.region, srcInfra)
			if err != nil && strings.Contains(err.Error(), "connection refused") {
				t.Skipf("Skipping live Tumblebug region check (daemon not reachable): %v", err)
				return
			}
			if err != nil {
				t.Errorf("RecommendVNet failed: %v", err)
			}
			if len(vnets) == 0 {
				t.Errorf("expected non-empty vnets")
			}
			if len(vnets) > 0 {
				if vnets[0].CidrBlock != DefaultTargetVNetCidr {
					t.Errorf("expected CidrBlock %q, got %q", DefaultTargetVNetCidr, vnets[0].CidrBlock)
				}
				if len(vnets[0].SubnetInfoList) == 0 {
					t.Errorf("expected non-empty SubnetInfoList")
				}
				if len(vnets[0].SubnetInfoList) > 0 && vnets[0].SubnetInfoList[0].IPv4_CIDR != DefaultTargetSubnetCidr {
					t.Errorf("expected IPv4_CIDR %q, got %q", DefaultTargetSubnetCidr, vnets[0].SubnetInfoList[0].IPv4_CIDR)
				}
				if !strings.Contains(vnets[0].Description, "Default target virtual network") {
					t.Errorf("expected Description to contain %q, got %q", "Default target virtual network", vnets[0].Description)
				}
			}
		})
	}
}

func TestRecommendInfraCandidates_NoPanicOnEmptyNetwork(t *testing.T) {
	srcInfra := onpremmodel.OnpremInfra{
		Nodes: []onpremmodel.NodeProperty{
			{
				Hostname:  "test-node",
				MachineId: "test-node-01",
				CPU: onpremmodel.CpuProperty{
					Cpus:    2,
					Cores:   2,
					Threads: 4,
				},
				Memory: onpremmodel.MemoryProperty{
					TotalSize: 8,
				},
				RootDisk: onpremmodel.DiskProperty{
					TotalSize: 50,
				},
			},
		},
	}

	defer func() {
		if r := recover(); r != nil {
			t.Fatalf("unexpected panic: %v", r)
		}
	}()
	_, _ = RecommendInfraCandidates(context.Background(), "aws", "ap-northeast-2", srcInfra, 1, 0.0)
}
