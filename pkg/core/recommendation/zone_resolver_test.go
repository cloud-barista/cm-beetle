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

package recommendation

import (
	"context"
	"reflect"
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"
)

func TestIsZonalAndRegionalSubnetCSP(t *testing.T) {
	zonalCSPs := []string{"aws", "AWS", "alibaba", "tencent", "ibm", "ncp", "ncpvpc", "kt", "ktvpc"}
	for _, provider := range zonalCSPs {
		if !IsZonalSubnetCSP(provider) {
			t.Errorf("expected %s to be classified as zonal-subnet CSP", provider)
		}
		if IsRegionalSubnetWarningCSP(provider) {
			t.Errorf("expected %s not to trigger regional subnet warning", provider)
		}
	}

	regionalCSPs := []string{"azure", "gcp", "nhn", "openstack", "ktclassic"}
	for _, provider := range regionalCSPs {
		if IsZonalSubnetCSP(provider) {
			t.Errorf("expected %s to be classified as regional-subnet CSP", provider)
		}
	}

	if !IsRegionalSubnetWarningCSP("azure") {
		t.Errorf("expected azure to trigger regional subnet warning")
	}
	if !IsRegionalSubnetWarningCSP("gcp") {
		t.Errorf("expected gcp to trigger regional subnet warning")
	}
	if IsRegionalSubnetWarningCSP("nhn") {
		t.Errorf("expected nhn not to trigger regional subnet warning")
	}
}

func TestFilterAvailableSpecsAndNoFallback(t *testing.T) {
	mixedSpecs := []cloudmodel.SpecInfo{
		{Id: "aws+g6.xlarge", AvailabilityStatus: cloudmodel.AvailabilityAvailable, AvailableZones: []string{"ap-northeast-2a"}},
		{Id: "aws+g5.xlarge", AvailabilityStatus: cloudmodel.AvailabilityUnsupported},
		{Id: "aws+p4d.24xlarge", AvailabilityStatus: cloudmodel.AvailabilityQuotaExceeded},
		{Id: "aws+g4dn.xlarge", AvailabilityStatus: cloudmodel.AvailabilitySoldOut},
		{Id: "aws+g6e.xlarge", AvailabilityStatus: cloudmodel.AvailabilityUnverified},
		{Id: "aws+broken.xlarge", AvailabilityStatus: cloudmodel.AvailabilityAvailable, UnavailableZones: []string{"ap-northeast-2a", "ap-northeast-2b"}},
	}

	filtered := filterAvailableSpecs("aws", mixedSpecs)
	if len(filtered) != 2 {
		t.Fatalf("got %d filtered specs, want 2", len(filtered))
	}
	if filtered[0].Id != "aws+g6.xlarge" {
		t.Errorf("got filtered[0].Id %q, want %q", filtered[0].Id, "aws+g6.xlarge")
	}
	if filtered[1].Id != "aws+g6e.xlarge" {
		t.Errorf("got filtered[1].Id %q, want %q", filtered[1].Id, "aws+g6e.xlarge")
	}

	// Verify No Fallback rule: when every candidate is SoldOut, return an empty slice.
	allSoldOutTb := []tbmodel.SpecInfo{
		{Id: "aws+g6.xlarge", AvailabilityStatus: tbmodel.AvailabilitySoldOut},
		{Id: "aws+g5.xlarge", AvailabilityStatus: tbmodel.AvailabilitySoldOut},
	}
	if got := filterAvailableTbSpecs("aws", allSoldOutTb); len(got) != 0 {
		t.Errorf("expected empty slice, got %v", got)
	}
}

func TestAvailabilityPriorityInCpuAndGpuSorting(t *testing.T) {
	cpuSpecs := []cloudmodel.SpecInfo{
		{
			Id: "aws+m6i.large-unverified", CspSpecName: "m6i.large",
			VCPU: 2, MemoryGiB: 8, CostPerHour: 0.08,
			AvailabilityStatus: cloudmodel.AvailabilityUnverified,
		},
		{
			Id: "aws+m6i.large-available", CspSpecName: "m6i.large",
			VCPU: 2, MemoryGiB: 8, CostPerHour: 0.10,
			AvailabilityStatus: cloudmodel.AvailabilityAvailable,
		},
	}
	sortByProximityWithCost(cpuSpecs, 2, 8, "aws", "intel")
	if cpuSpecs[0].Id != "aws+m6i.large-available" {
		t.Errorf("got cpuSpecs[0].Id %q, want %q", cpuSpecs[0].Id, "aws+m6i.large-available")
	}

	gpuNode := onpremmodel.NodeProperty{
		MachineId: "gpu-01",
		CPU:       onpremmodel.CpuProperty{Cpus: 1, Threads: 4},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 16},
		GPUCards: []onpremmodel.GpuCardProperty{
			{Vendor: "NVIDIA", Model: "NVIDIA L4", MemoryTotalGB: 24},
		},
	}
	gpuSpecs := []cloudmodel.SpecInfo{
		{
			Id: "aws+g6.xlarge-unverified", CspSpecName: "g6.xlarge",
			VCPU: 4, MemoryGiB: 16, AcceleratorCount: 1, AcceleratorMemoryGB: 24, AcceleratorModel: "NVIDIA L4",
			CostPerHour: 0.70, AvailabilityStatus: cloudmodel.AvailabilityUnverified,
		},
		{
			Id: "aws+g6.xlarge-available", CspSpecName: "g6.xlarge",
			VCPU: 4, MemoryGiB: 16, AcceleratorCount: 1, AcceleratorMemoryGB: 24, AcceleratorModel: "NVIDIA L4",
			CostPerHour: 0.80, AvailabilityStatus: cloudmodel.AvailabilityAvailable,
		},
	}
	sortGpuByProximityWithCost(gpuSpecs, gpuNode, "aws")
	if gpuSpecs[0].Id != "aws+g6.xlarge-available" {
		t.Errorf("got gpuSpecs[0].Id %q, want %q", gpuSpecs[0].Id, "aws+g6.xlarge-available")
	}
}

func TestAlignCandidateSubnetsWithSpecZones(t *testing.T) {
	// Case 1: Zonal CSP selects deterministic common AvailableZone without mutating shared skeleton slice.
	skeleton := cloudmodel.RecommendedInfra{
		TargetCloud: cloudmodel.CloudProperty{Csp: "aws", Region: "ap-northeast-2"},
		TargetInfra: cloudmodel.InfraReq{Name: "gpu-infra-01"},
		TargetVNet: cloudmodel.VNetReq{
			Name:           "vnet-01",
			ConnectionName: "aws-ap-northeast-2",
			CidrBlock:      "10.0.0.0/16",
			SubnetInfoList: []cloudmodel.SubnetReq{{Name: "subnet-01", IPv4_CIDR: "10.0.1.0/24"}},
		},
		TargetSshKey: cloudmodel.SshKeyReq{Name: "sshkey-01", ConnectionName: "aws-ap-northeast-2"},
		TargetSecurityGroupList: []cloudmodel.SecurityGroupReq{
			{Name: "sg-01", ConnectionName: "aws-ap-northeast-2", VNetId: "vnet-01"},
		},
	}

	cand1 := skeleton
	cand1.TargetInfra.NodeGroups = []cloudmodel.CreateNodeGroupReq{
		{
			Name: "ng-cpu", ConnectionName: "aws-ap-northeast-2", SpecId: "aws+t3.medium", ImageId: "ami-1",
			VNetId: "vnet-01", SubnetId: "subnet-01", SshKeyId: "sshkey-01", SecurityGroupIds: []string{"sg-01"},
		},
		{
			Name: "ng-gpu", ConnectionName: "aws-ap-northeast-2", SpecId: "aws+g6.xlarge", ImageId: "ami-2",
			VNetId: "vnet-01", SubnetId: "subnet-01", SshKeyId: "sshkey-01", SecurityGroupIds: []string{"sg-01"},
		},
	}
	cand1.TargetSpecList = []cloudmodel.SpecInfo{
		{Id: "aws+t3.medium", AvailableZones: []string{"ap-northeast-2b", "ap-northeast-2c", "ap-northeast-2a"}},
		{Id: "aws+g6.xlarge", AvailableZones: []string{"ap-northeast-2c", "ap-northeast-2a"}, UnavailableZones: []string{"ap-northeast-2b"}},
	}

	alignCandidateSubnetsWithSpecZones(&cand1)
	if len(cand1.TargetVNet.SubnetInfoList) != 1 {
		t.Fatalf("got %d subnets, want 1", len(cand1.TargetVNet.SubnetInfoList))
	}
	if cand1.TargetVNet.SubnetInfoList[0].Zone != "ap-northeast-2a" {
		t.Errorf("got zone %q, want %q", cand1.TargetVNet.SubnetInfoList[0].Zone, "ap-northeast-2a")
	}
	if skeleton.TargetVNet.SubnetInfoList[0].Zone != "" {
		t.Errorf("shared skeleton slice must remain unmodified, got %q", skeleton.TargetVNet.SubnetInfoList[0].Zone)
	}

	ok, detail := common.ValidateComposedNames(cand1)
	if !ok {
		t.Errorf("expected composed names to remain valid: %s", detail)
	}
	seeded := common.ApplyNameSeed(cand1, "demo")
	okSeeded, detailSeeded := common.ValidateComposedNames(seeded)
	if !okSeeded {
		t.Errorf("expected seeded names to remain valid: %s", detailSeeded)
	}
	if seeded.TargetVNet.SubnetInfoList[0].Zone != "ap-northeast-2a" {
		t.Errorf("got seeded zone %q, want %q", seeded.TargetVNet.SubnetInfoList[0].Zone, "ap-northeast-2a")
	}

	// Case 2: Disjoint AvailableZones across NodeGroups leave Zone unset (No Fallback).
	disjoint := skeleton
	disjoint.TargetInfra.NodeGroups = []cloudmodel.CreateNodeGroupReq{
		{
			Name: "ng-1", ConnectionName: "aws-ap-northeast-2", SpecId: "aws+spec-a", ImageId: "ami-1",
			VNetId: "vnet-01", SubnetId: "subnet-01", SshKeyId: "sshkey-01", SecurityGroupIds: []string{"sg-01"},
		},
		{
			Name: "ng-2", ConnectionName: "aws-ap-northeast-2", SpecId: "aws+spec-c", ImageId: "ami-2",
			VNetId: "vnet-01", SubnetId: "subnet-01", SshKeyId: "sshkey-01", SecurityGroupIds: []string{"sg-01"},
		},
	}
	disjoint.TargetSpecList = []cloudmodel.SpecInfo{
		{Id: "aws+spec-a", AvailableZones: []string{"ap-northeast-2a"}},
		{Id: "aws+spec-c", AvailableZones: []string{"ap-northeast-2c"}},
	}
	alignCandidateSubnetsWithSpecZones(&disjoint)
	if disjoint.TargetVNet.SubnetInfoList[0].Zone != "" {
		t.Errorf("expected empty zone, got %q", disjoint.TargetVNet.SubnetInfoList[0].Zone)
	}

	// Case 3: Regional CSPs (azure, gcp, nhn) always preserve empty Subnet.Zone.
	for _, regionalCSP := range []string{"azure", "gcp", "nhn"} {
		reg := skeleton
		reg.TargetCloud.Csp = regionalCSP
		reg.TargetVNet.SubnetInfoList = []cloudmodel.SubnetReq{
			{Name: "subnet-01", IPv4_CIDR: "10.0.1.0/24", Zone: "accidental-zone-1"},
		}
		reg.TargetInfra.NodeGroups = []cloudmodel.CreateNodeGroupReq{
			{Name: "ng-1", ConnectionName: regionalCSP + "-region1", SpecId: regionalCSP + "+spec-1"},
		}
		reg.TargetSpecList = []cloudmodel.SpecInfo{
			{Id: regionalCSP + "+spec-1", AvailableZones: []string{"zone-1", "zone-2"}},
		}
		alignCandidateSubnetsWithSpecZones(&reg)
		if reg.TargetVNet.SubnetInfoList[0].Zone != "" {
			t.Errorf("expected empty zone for %s, got %q", regionalCSP, reg.TargetVNet.SubnetInfoList[0].Zone)
		}
	}
}

func TestEnrichCandidateSpecZones(t *testing.T) {
	t.Run("enriches unverified zonal spec and assigns subnet zone", func(t *testing.T) {
		calls := 0
		cand := cloudmodel.RecommendedInfra{
			TargetCloud: cloudmodel.CloudProperty{Csp: "aws", Region: "ap-northeast-2"},
			TargetVNet: cloudmodel.VNetReq{
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "subnet-01", IPv4_CIDR: "10.0.1.0/24"}},
			},
			TargetInfra: cloudmodel.InfraReq{
				NodeGroups: []cloudmodel.CreateNodeGroupReq{
					{Name: "ng-1", ConnectionName: "aws-ap-northeast-2", SpecId: "aws+ap-northeast-2+t2.small"},
				},
			},
			TargetSpecList: []cloudmodel.SpecInfo{
				{Id: "aws+ap-northeast-2+t2.small", AvailabilityStatus: cloudmodel.AvailabilityUnverified},
			},
		}

		enrichCandidateSpecZones(context.Background(), &cand, func(_ context.Context, specId string) (tbmodel.SpecInfo, error) {
			calls++
			if specId != "aws+ap-northeast-2+t2.small" {
				t.Errorf("got specId %q, want %q", specId, "aws+ap-northeast-2+t2.small")
			}
			return tbmodel.SpecInfo{
				Id:                 specId,
				AvailabilityStatus: tbmodel.AvailabilityAvailable,
				AvailableZones:     []string{"ap-northeast-2a", "ap-northeast-2c"},
				UnavailableZones:   []string{"ap-northeast-2b", "ap-northeast-2d"},
			}, nil
		})
		alignCandidateSubnetsWithSpecZones(&cand)

		if calls != 1 {
			t.Errorf("got calls %d, want 1", calls)
		}
		if cand.TargetSpecList[0].AvailabilityStatus != cloudmodel.AvailabilityAvailable {
			t.Errorf("got AvailabilityStatus %v, want %v", cand.TargetSpecList[0].AvailabilityStatus, cloudmodel.AvailabilityAvailable)
		}
		wantZones := []string{"ap-northeast-2a", "ap-northeast-2c"}
		if !reflect.DeepEqual(cand.TargetSpecList[0].AvailableZones, wantZones) {
			t.Errorf("got AvailableZones %v, want %v", cand.TargetSpecList[0].AvailableZones, wantZones)
		}
		if cand.TargetVNet.SubnetInfoList[0].Zone != "ap-northeast-2a" {
			t.Errorf("got Zone %q, want %q", cand.TargetVNet.SubnetInfoList[0].Zone, "ap-northeast-2a")
		}
	})

	t.Run("skips lookup when zones already populated", func(t *testing.T) {
		calls := 0
		cand := cloudmodel.RecommendedInfra{
			TargetCloud: cloudmodel.CloudProperty{Csp: "aws", Region: "ap-northeast-2"},
			TargetSpecList: []cloudmodel.SpecInfo{
				{Id: "aws+ap-northeast-2+t3.small", AvailableZones: []string{"ap-northeast-2a"}},
			},
		}
		enrichCandidateSpecZones(context.Background(), &cand, func(_ context.Context, _ string) (tbmodel.SpecInfo, error) {
			calls++
			return tbmodel.SpecInfo{}, nil
		})
		if calls != 0 {
			t.Errorf("got calls %d, want 0", calls)
		}
	})

	t.Run("skips lookup on regional CSP", func(t *testing.T) {
		calls := 0
		cand := cloudmodel.RecommendedInfra{
			TargetCloud: cloudmodel.CloudProperty{Csp: "azure", Region: "koreasouth"},
			TargetSpecList: []cloudmodel.SpecInfo{
				{Id: "azure+koreasouth+standard_b1s", AvailabilityStatus: cloudmodel.AvailabilityUnverified},
			},
		}
		enrichCandidateSpecZones(context.Background(), &cand, func(_ context.Context, _ string) (tbmodel.SpecInfo, error) {
			calls++
			return tbmodel.SpecInfo{}, nil
		})
		if calls != 0 {
			t.Errorf("got calls %d, want 0", calls)
		}
	})
}
