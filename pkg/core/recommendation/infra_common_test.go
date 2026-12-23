package recommendation

import (
	"context"
	"errors"
	"testing"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
)

func TestDetermineMaxCandidates(t *testing.T) {
	p1 := []CompatibleSpecImagePair{{}, {}}
	p2 := []CompatibleSpecImagePair{{}, {}, {}, {}}

	if got := determineMaxCandidates([][]CompatibleSpecImagePair{p1, p2}, 3); got != 3 {
		t.Fatalf("determineMaxCandidates capped = %d, want 3", got)
	}
	if got := determineMaxCandidates([][]CompatibleSpecImagePair{p1}, 5); got != 2 {
		t.Fatalf("determineMaxCandidates uncapped = %d, want 2", got)
	}
	if got := determineMaxCandidates(nil, 3); got != 0 {
		t.Fatalf("determineMaxCandidates empty = %d, want 0", got)
	}
}

func TestInitInfraSkeleton(t *testing.T) {
	sampleVNet := func(_ context.Context, _, _ string, _ onpremmodel.OnpremInfra) ([]cloudmodel.VNetReq, error) {
		return []cloudmodel.VNetReq{
			{
				SubnetInfoList: []cloudmodel.SubnetReq{{IPv4_CIDR: "10.0.1.0/24"}, {IPv4_CIDR: "10.0.2.0/24"}},
			},
		}, nil
	}

	skel, firstSubnet, err := initInfraSkeleton(context.Background(), "aws", "ap-northeast-2", onpremmodel.OnpremInfra{}, infraSkeletonSpec{
		InfraName:         "infra101",
		VNetName:          "mig-vnet-01",
		VNetDesc:          "vnet desc",
		SubnetPrefix:      "mig-subnet",
		SubnetDesc:        "subnet desc",
		SshKeyName:        "mig-sshkey-01",
		SshKeyDesc:        "ssh desc",
		AlwaysSetVNetMeta: true,
	}, sampleVNet)
	if err != nil {
		t.Fatalf("initInfraSkeleton error = %v", err)
	}
	if skel.TargetVNet.Name != "mig-vnet-01" || firstSubnet != "mig-subnet-01" || skel.TargetVNet.SubnetInfoList[1].Name != "mig-subnet-02" {
		t.Fatalf("unexpected vnet/subnet naming: %+v first=%q", skel.TargetVNet, firstSubnet)
	}
	if skel.TargetSshKey.Name != "mig-sshkey-01" || skel.TargetSshKey.ConnectionName != "aws-ap-northeast-2" {
		t.Fatalf("unexpected ssh key: %+v", skel.TargetSshKey)
	}

	// Empty VNet list with AlwaysSetVNetMeta false leaves VNet name empty.
	emptySkel, emptySubnet, err := initInfraSkeleton(context.Background(), "aws", "ap-northeast-2", onpremmodel.OnpremInfra{}, infraSkeletonSpec{
		VNetName:          "vnet-01",
		SubnetPrefix:      "subnet",
		AlwaysSetVNetMeta: false,
	}, func(_ context.Context, _, _ string, _ onpremmodel.OnpremInfra) ([]cloudmodel.VNetReq, error) {
		return nil, nil
	})
	if err != nil || emptySkel.TargetVNet.Name != "" || emptySubnet != "" {
		t.Fatalf("unexpected empty vnet result: name=%q subnet=%q err=%v", emptySkel.TargetVNet.Name, emptySubnet, err)
	}

	// ReturnCtxErr propagates canceled context error.
	canceled, cancel := context.WithCancel(context.Background())
	cancel()
	_, _, err = initInfraSkeleton(canceled, "aws", "ap-northeast-2", onpremmodel.OnpremInfra{}, infraSkeletonSpec{
		ReturnCtxErr: true,
	}, func(_ context.Context, _, _ string, _ onpremmodel.OnpremInfra) ([]cloudmodel.VNetReq, error) {
		return nil, errors.New("vnet failed")
	})
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("expected context.Canceled, got %v", err)
	}
}

func TestContainsSpecAndAssembleCandidateNodeGroups(t *testing.T) {
	specA := cloudmodel.SpecInfo{Id: "aws+sp1", CspSpecName: "m5.large", VCPU: 2, MemoryGiB: 8}
	specB := cloudmodel.SpecInfo{Id: "aws+sp2", CspSpecName: "m5.large", VCPU: 2, MemoryGiB: 8}
	specNoID := cloudmodel.SpecInfo{CspSpecName: "m5.xlarge", VCPU: 4, MemoryGiB: 16}

	// Distinct IDs stay distinct even with the same CspSpecName.
	if containsSpec([]cloudmodel.SpecInfo{specA}, specB) {
		t.Fatalf("expected distinct Spec.Id values not to match")
	}
	if !containsSpec([]cloudmodel.SpecInfo{specA}, specA) {
		t.Fatalf("expected matching Spec.Id to return true")
	}
	// Missing ID falls back to CspSpecName comparison.
	if !containsSpec([]cloudmodel.SpecInfo{specNoID}, cloudmodel.SpecInfo{CspSpecName: "m5.xlarge"}) {
		t.Fatalf("expected CspSpecName fallback to match when Id is empty")
	}

	img := cloudmodel.ImageInfo{Id: "aws+img1", CspImageName: "ubuntu-22.04", OSType: "ubuntu 22.04"}
	nodes := []onpremmodel.NodeProperty{
		{MachineId: "m1", CPU: onpremmodel.CpuProperty{Cpus: 2}, Memory: onpremmodel.MemoryProperty{TotalSize: 8}},
		{MachineId: "m2", CPU: onpremmodel.CpuProperty{Cpus: 2}, Memory: onpremmodel.MemoryProperty{TotalSize: 8}},
	}
	skelNGs := []cloudmodel.CreateNodeGroupReq{
		{Name: "ng-1", Description: "base-1"},
		{Name: "ng-2", Description: "base-2"},
	}
	pairs := [][]CompatibleSpecImagePair{
		{{Spec: specA, Image: img}, {Spec: specB, Image: img}},
		{{Spec: specA, Image: img}},
	}

	res, err := assembleCandidateNodeGroups(context.Background(), mockDiskCatalog{}, "aws", skelNGs, nodes, pairs, 1,
		func(base string, _ onpremmodel.NodeProperty, match string) string {
			return base + " | " + match
		},
	)
	if err != nil {
		t.Fatalf("assembleCandidateNodeGroups error = %v", err)
	}
	// Node 0 picks pair[1] (specB); node 1 wraps to pair[0] (specA).
	if res.NodeGroups[0].SpecId != "aws+sp2" || res.NodeGroups[1].SpecId != "aws+sp1" {
		t.Fatalf("unexpected spec assignments: %q, %q", res.NodeGroups[0].SpecId, res.NodeGroups[1].SpecId)
	}
	if len(res.Specs) != 2 || len(res.Images) != 1 {
		t.Fatalf("unexpected dedup counts: specs=%d images=%d", len(res.Specs), len(res.Images))
	}
}
