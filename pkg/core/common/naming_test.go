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

package common

import (
	"fmt"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
)

func sampleRecommendedInfra() cloudmodel.RecommendedInfra {
	return cloudmodel.RecommendedInfra{
		TargetVNet: cloudmodel.VNetReq{
			Name: "mig-vnet-01",
			SubnetInfoList: []cloudmodel.SubnetReq{
				{Name: "mig-subnet-01"},
			},
		},
		TargetSshKey: cloudmodel.SshKeyReq{
			Name: "mig-sshkey-01",
		},
		TargetSecurityGroupList: []cloudmodel.SecurityGroupReq{
			{Name: "mig-sg-01", VNetId: "mig-vnet-01"},
		},
		TargetInfra: cloudmodel.InfraReq{
			Name: "infra101",
			NodeGroups: []cloudmodel.CreateNodeGroupReq{
				{
					Name:             "ng-influxdb-back",
					VNetId:           "mig-vnet-01",
					SubnetId:         "mig-subnet-01",
					SshKeyId:         "mig-sshkey-01",
					SecurityGroupIds: []string{"mig-sg-01"},
				},
			},
		},
	}
}

func TestApplyNameSeedDoesNotMutateInput(t *testing.T) {
	orig := sampleRecommendedInfra()

	// Apply seed once as in pre-flight validation, then again as in migration.
	first := ApplyNameSeed(orig, "my01")
	second := ApplyNameSeed(orig, "my01")

	// Verify original base names remain intact.
	if orig.TargetVNet.Name != "mig-vnet-01" {
		t.Errorf("got %q, want %q", orig.TargetVNet.Name, "mig-vnet-01")
	}
	if orig.TargetVNet.SubnetInfoList[0].Name != "mig-subnet-01" {
		t.Errorf("got %q, want %q", orig.TargetVNet.SubnetInfoList[0].Name, "mig-subnet-01")
	}
	if orig.TargetSshKey.Name != "mig-sshkey-01" {
		t.Errorf("got %q, want %q", orig.TargetSshKey.Name, "mig-sshkey-01")
	}
	if orig.TargetSecurityGroupList[0].Name != "mig-sg-01" {
		t.Errorf("got %q, want %q", orig.TargetSecurityGroupList[0].Name, "mig-sg-01")
	}
	if orig.TargetSecurityGroupList[0].VNetId != "mig-vnet-01" {
		t.Errorf("got %q, want %q", orig.TargetSecurityGroupList[0].VNetId, "mig-vnet-01")
	}
	if orig.TargetInfra.Name != "infra101" {
		t.Errorf("got %q, want %q", orig.TargetInfra.Name, "infra101")
	}
	if orig.TargetInfra.NodeGroups[0].Name != "ng-influxdb-back" {
		t.Errorf("got %q, want %q", orig.TargetInfra.NodeGroups[0].Name, "ng-influxdb-back")
	}
	if orig.TargetInfra.NodeGroups[0].VNetId != "mig-vnet-01" {
		t.Errorf("got %q, want %q", orig.TargetInfra.NodeGroups[0].VNetId, "mig-vnet-01")
	}
	if orig.TargetInfra.NodeGroups[0].SubnetId != "mig-subnet-01" {
		t.Errorf("got %q, want %q", orig.TargetInfra.NodeGroups[0].SubnetId, "mig-subnet-01")
	}
	if orig.TargetInfra.NodeGroups[0].SshKeyId != "mig-sshkey-01" {
		t.Errorf("got %q, want %q", orig.TargetInfra.NodeGroups[0].SshKeyId, "mig-sshkey-01")
	}
	if !reflect.DeepEqual(orig.TargetInfra.NodeGroups[0].SecurityGroupIds, []string{"mig-sg-01"}) {
		t.Errorf("got %v, want %v", orig.TargetInfra.NodeGroups[0].SecurityGroupIds, []string{"mig-sg-01"})
	}

	// Verify both seeded copies match and pass composed name validation.
	if !reflect.DeepEqual(first, second) {
		t.Errorf("seeded copies differ: first=%+v second=%+v", first, second)
	}
	ok, detail := ValidateComposedNames(second)
	if !ok {
		t.Fatalf("expected valid composed names, got: %s", detail)
	}
}

func TestPropagateNameChangeDoesNotMutateInput(t *testing.T) {
	orig := sampleRecommendedInfra()

	updated := PropagateNameChange(orig, ResourceTypeVNet, "mig-vnet-01", "custom-vnet")
	updated = PropagateNameChange(updated, ResourceTypeSecurityGroup, "mig-sg-01", "custom-sg")

	// Verify original model slices were not mutated.
	if orig.TargetSecurityGroupList[0].VNetId != "mig-vnet-01" {
		t.Errorf("got %q, want %q", orig.TargetSecurityGroupList[0].VNetId, "mig-vnet-01")
	}
	if orig.TargetSecurityGroupList[0].Name != "mig-sg-01" {
		t.Errorf("got %q, want %q", orig.TargetSecurityGroupList[0].Name, "mig-sg-01")
	}
	if orig.TargetInfra.NodeGroups[0].VNetId != "mig-vnet-01" {
		t.Errorf("got %q, want %q", orig.TargetInfra.NodeGroups[0].VNetId, "mig-vnet-01")
	}
	if !reflect.DeepEqual(orig.TargetInfra.NodeGroups[0].SecurityGroupIds, []string{"mig-sg-01"}) {
		t.Errorf("got %v, want %v", orig.TargetInfra.NodeGroups[0].SecurityGroupIds, []string{"mig-sg-01"})
	}

	// Verify updated model passes referential integrity.
	ok, detail := ValidateReferentialIntegrity(updated)
	if !ok {
		t.Fatalf("expected valid referential integrity, got: %s", detail)
	}
}

func TestApplyNameSeedConcurrentSafety(t *testing.T) {
	shared := sampleRecommendedInfra()
	shared.TargetK8sCluster = cloudmodel.K8sClusterReq{
		Name:             "k8s-cluster-01",
		VNetId:           "mig-vnet-01",
		SubnetIds:        []string{"mig-subnet-01"},
		SecurityGroupIds: []string{"mig-sg-01"},
		K8sNodeGroupList: []cloudmodel.K8sNodeGroupReq{
			{Name: "workers1", SshKeyId: "mig-sshkey-01"},
		},
	}

	const workers = 32
	var wg sync.WaitGroup
	wg.Add(workers)
	for i := 0; i < workers; i++ {
		go func(idx int) {
			defer wg.Done()
			seed := fmt.Sprintf("user%02d", idx)
			seeded := ApplyNameSeed(shared, seed)
			ok, detail := ValidateComposedNames(seeded)
			if !ok {
				t.Errorf("ValidateComposedNames failed: %s", detail)
			}
			if seeded.TargetInfra.Name != seed+"-infra101" {
				t.Errorf("got %q, want %q", seeded.TargetInfra.Name, seed+"-infra101")
			}
			if seeded.TargetInfra.NodeGroups[0].Name != seed+"-ng-influxdb-back" {
				t.Errorf("got %q, want %q", seeded.TargetInfra.NodeGroups[0].Name, seed+"-ng-influxdb-back")
			}
			if seeded.TargetK8sCluster.Name != seed+"-k8s-cluster-01" {
				t.Errorf("got %q, want %q", seeded.TargetK8sCluster.Name, seed+"-k8s-cluster-01")
			}

			renamed := PropagateNameChange(shared, ResourceTypeVNet, "mig-vnet-01", seed+"-vnet")
			ok, detail = ValidateReferentialIntegrity(renamed)
			if !ok {
				t.Errorf("ValidateReferentialIntegrity failed: %s", detail)
			}
		}(i)
	}
	wg.Wait()

	// Ensure shared model remains untouched after concurrent calls.
	if shared.TargetVNet.Name != "mig-vnet-01" {
		t.Errorf("got %q, want %q", shared.TargetVNet.Name, "mig-vnet-01")
	}
	if shared.TargetInfra.NodeGroups[0].Name != "ng-influxdb-back" {
		t.Errorf("got %q, want %q", shared.TargetInfra.NodeGroups[0].Name, "ng-influxdb-back")
	}
	if shared.TargetK8sCluster.K8sNodeGroupList[0].SshKeyId != "mig-sshkey-01" {
		t.Errorf("got %q, want %q", shared.TargetK8sCluster.K8sNodeGroupList[0].SshKeyId, "mig-sshkey-01")
	}
}

func TestDeepCopyRecommendedInfra(t *testing.T) {
	checkedAt := time.Date(2026, 10, 30, 12, 0, 0, 0, time.UTC)
	rules := []cloudmodel.FirewallRuleReq{
		{Ports: "22", Protocol: "TCP", Direction: "inbound", CIDR: "0.0.0.0/0"},
	}
	orig := sampleRecommendedInfra()
	orig.TargetInfra.Label = map[string]string{"env": "prod"}
	orig.TargetInfra.NodeGroups[0].Label = map[string]string{"role": "db"}
	orig.TargetInfra.NodeGroups[0].SubnetIds = []string{"mig-subnet-01"}
	orig.TargetInfra.NodeGroups[0].DataDiskIds = []string{"disk-01"}
	orig.TargetInfra.PostScript = &cloudmodel.PostScriptReq{
		Phases: []cloudmodel.PostScriptPhase{
			{InfraCmdReq: cloudmodel.InfraCmdReq{Command: []string{"echo ok"}}},
		},
	}
	orig.TargetSecurityGroupList[0].FirewallRules = &rules
	orig.TargetSpecList = []cloudmodel.SpecInfo{
		{
			Id:                    "spec-01",
			AssociatedObjectList:  []string{"obj-01"},
			Details:               []cloudmodel.KeyValue{{Key: "k", Value: "v"}},
			AvailableZones:        []string{"zone-a"},
			AvailabilityCheckedAt: &checkedAt,
		},
	}
	orig.TargetOsImageList = []cloudmodel.ImageInfo{
		{
			Id:             "img-01",
			RegionList:     []string{"ap-northeast-2"},
			Details:        []cloudmodel.KeyValue{{Key: "os", Value: "ubuntu"}},
			CommandHistory: []cloudmodel.ImageSourceCommandHistory{{Index: 1, CommandExecuted: "uname -a"}},
		},
	}
	orig.TargetNlbList = []cloudmodel.NlbReq{
		{Type: "PUBLIC", TargetGroup: cloudmodel.NlbTargetGroupReq{NodeGroupId: "ng-influxdb-back"}},
	}
	orig.TargetK8sCluster = cloudmodel.K8sClusterReq{
		Name:             "k8s-01",
		SubnetIds:        []string{"mig-subnet-01"},
		SecurityGroupIds: []string{"mig-sg-01"},
		Label:            map[string]string{"cluster": "main"},
		K8sNodeGroupList: []cloudmodel.K8sNodeGroupReq{
			{Name: "workers1", Label: map[string]string{"tier": "worker"}},
		},
		Storage: &cloudmodel.K8sClusterStorageReq{StorageTypes: []string{"ssd-general"}},
	}

	copied := DeepCopyRecommendedInfra(orig)
	if !reflect.DeepEqual(orig, copied) {
		t.Errorf("DeepCopyRecommendedInfra mismatch: orig=%+v copied=%+v", orig, copied)
	}

	// Mutate nested slices, maps, and pointers in copied and verify orig stays untouched.
	copied.TargetInfra.Label["env"] = "dev"
	copied.TargetInfra.NodeGroups[0].Label["role"] = "web"
	copied.TargetInfra.NodeGroups[0].SubnetIds[0] = "mutated"
	copied.TargetInfra.NodeGroups[0].DataDiskIds[0] = "mutated"
	copied.TargetInfra.PostScript.Phases[0].Command[0] = "mutated"
	(*copied.TargetSecurityGroupList[0].FirewallRules)[0].Ports = "8080"
	copied.TargetSpecList[0].AvailableZones[0] = "zone-b"
	*copied.TargetSpecList[0].AvailabilityCheckedAt = checkedAt.Add(time.Hour)
	copied.TargetOsImageList[0].RegionList[0] = "us-east-1"
	copied.TargetOsImageList[0].CommandHistory[0].CommandExecuted = "whoami"
	copied.TargetNlbList[0].Type = "INTERNAL"
	copied.TargetK8sCluster.Label["cluster"] = "mutated"
	copied.TargetK8sCluster.K8sNodeGroupList[0].Label["tier"] = "mutated"
	copied.TargetK8sCluster.Storage.StorageTypes[0] = "hdd"

	if orig.TargetInfra.Label["env"] != "prod" {
		t.Errorf("got %q, want %q", orig.TargetInfra.Label["env"], "prod")
	}
	if orig.TargetInfra.NodeGroups[0].Label["role"] != "db" {
		t.Errorf("got %q, want %q", orig.TargetInfra.NodeGroups[0].Label["role"], "db")
	}
	if orig.TargetInfra.NodeGroups[0].SubnetIds[0] != "mig-subnet-01" {
		t.Errorf("got %q, want %q", orig.TargetInfra.NodeGroups[0].SubnetIds[0], "mig-subnet-01")
	}
	if orig.TargetInfra.NodeGroups[0].DataDiskIds[0] != "disk-01" {
		t.Errorf("got %q, want %q", orig.TargetInfra.NodeGroups[0].DataDiskIds[0], "disk-01")
	}
	if orig.TargetInfra.PostScript.Phases[0].Command[0] != "echo ok" {
		t.Errorf("got %q, want %q", orig.TargetInfra.PostScript.Phases[0].Command[0], "echo ok")
	}
	if (*orig.TargetSecurityGroupList[0].FirewallRules)[0].Ports != "22" {
		t.Errorf("got %q, want %q", (*orig.TargetSecurityGroupList[0].FirewallRules)[0].Ports, "22")
	}
	if orig.TargetSpecList[0].AvailableZones[0] != "zone-a" {
		t.Errorf("got %q, want %q", orig.TargetSpecList[0].AvailableZones[0], "zone-a")
	}
	if !orig.TargetSpecList[0].AvailabilityCheckedAt.Equal(checkedAt) {
		t.Errorf("got %v, want %v", *orig.TargetSpecList[0].AvailabilityCheckedAt, checkedAt)
	}
	if orig.TargetOsImageList[0].RegionList[0] != "ap-northeast-2" {
		t.Errorf("got %q, want %q", orig.TargetOsImageList[0].RegionList[0], "ap-northeast-2")
	}
	if orig.TargetOsImageList[0].CommandHistory[0].CommandExecuted != "uname -a" {
		t.Errorf("got %q, want %q", orig.TargetOsImageList[0].CommandHistory[0].CommandExecuted, "uname -a")
	}
	if orig.TargetNlbList[0].Type != "PUBLIC" {
		t.Errorf("got %q, want %q", orig.TargetNlbList[0].Type, "PUBLIC")
	}
	if orig.TargetK8sCluster.Label["cluster"] != "main" {
		t.Errorf("got %q, want %q", orig.TargetK8sCluster.Label["cluster"], "main")
	}
	if orig.TargetK8sCluster.K8sNodeGroupList[0].Label["tier"] != "worker" {
		t.Errorf("got %q, want %q", orig.TargetK8sCluster.K8sNodeGroupList[0].Label["tier"], "worker")
	}
	if orig.TargetK8sCluster.Storage.StorageTypes[0] != "ssd-general" {
		t.Errorf("got %q, want %q", orig.TargetK8sCluster.Storage.StorageTypes[0], "ssd-general")
	}

	// Empty seed should also return an isolated deep copy.
	emptySeedCopy := ApplyNameSeed(orig, "")
	emptySeedCopy.TargetVNet.SubnetInfoList[0].Name = "mutated-subnet"
	if orig.TargetVNet.SubnetInfoList[0].Name != "mig-subnet-01" {
		t.Errorf("got %q, want %q", orig.TargetVNet.SubnetInfoList[0].Name, "mig-subnet-01")
	}
}

func TestComposeNameAndEmptyFieldsPreserved(t *testing.T) {
	if got := ComposeName("", "blue"); got != "" {
		t.Errorf("got %q, want %q", got, "")
	}
	if got := ComposeName("infra101", ""); got != "infra101" {
		t.Errorf("got %q, want %q", got, "infra101")
	}
	if got := ComposeName("infra101", "blue"); got != "blue-infra101" {
		t.Errorf("got %q, want %q", got, "blue-infra101")
	}

	// K8s recommendation model leaves TargetInfra.Name, cluster VNetId, SG VNetId, and NG SshKeyId empty.
	k8sModel := cloudmodel.RecommendedInfra{
		TargetVNet: cloudmodel.VNetReq{
			Name:           "k8s-vpc",
			SubnetInfoList: []cloudmodel.SubnetReq{{Name: "k8s-subnet-01"}},
		},
		TargetSshKey: cloudmodel.SshKeyReq{Name: "k8s-sshkey"},
		TargetSecurityGroupList: []cloudmodel.SecurityGroupReq{
			{Name: "k8s-sg-01", VNetId: ""},
		},
		TargetK8sCluster: cloudmodel.K8sClusterReq{
			Name:   "on-prem-k8s-cluster",
			VNetId: "",
			K8sNodeGroupList: []cloudmodel.K8sNodeGroupReq{
				{Name: "workers1", SshKeyId: ""},
			},
		},
	}

	seeded := ApplyNameSeed(k8sModel, "blue")
	if seeded.TargetVNet.Name != "blue-k8s-vpc" {
		t.Errorf("got %q, want %q", seeded.TargetVNet.Name, "blue-k8s-vpc")
	}
	if seeded.TargetVNet.SubnetInfoList[0].Name != "blue-k8s-subnet-01" {
		t.Errorf("got %q, want %q", seeded.TargetVNet.SubnetInfoList[0].Name, "blue-k8s-subnet-01")
	}
	if seeded.TargetSshKey.Name != "blue-k8s-sshkey" {
		t.Errorf("got %q, want %q", seeded.TargetSshKey.Name, "blue-k8s-sshkey")
	}
	if seeded.TargetSecurityGroupList[0].Name != "blue-k8s-sg-01" {
		t.Errorf("got %q, want %q", seeded.TargetSecurityGroupList[0].Name, "blue-k8s-sg-01")
	}
	if seeded.TargetSecurityGroupList[0].VNetId != "" {
		t.Errorf("got %q, want %q", seeded.TargetSecurityGroupList[0].VNetId, "")
	}
	if seeded.TargetInfra.Name != "" {
		t.Errorf("got %q, want %q", seeded.TargetInfra.Name, "")
	}
	if seeded.TargetK8sCluster.Name != "blue-on-prem-k8s-cluster" {
		t.Errorf("got %q, want %q", seeded.TargetK8sCluster.Name, "blue-on-prem-k8s-cluster")
	}
	if seeded.TargetK8sCluster.VNetId != "" {
		t.Errorf("got %q, want %q", seeded.TargetK8sCluster.VNetId, "")
	}
	if seeded.TargetK8sCluster.K8sNodeGroupList[0].SshKeyId != "" {
		t.Errorf("got %q, want %q", seeded.TargetK8sCluster.K8sNodeGroupList[0].SshKeyId, "")
	}
}

func TestOptionalReferencesSeededAndPropagated(t *testing.T) {
	infra := sampleRecommendedInfra()
	infra.TargetVNet.SubnetInfoList = append(infra.TargetVNet.SubnetInfoList, cloudmodel.SubnetReq{Name: "mig-subnet-02"})
	infra.TargetInfra.NodeGroups[0].SubnetIds = []string{"mig-subnet-01", "mig-subnet-02"}
	infra.TargetInfra.PostScript = &cloudmodel.PostScriptReq{
		Phases: []cloudmodel.PostScriptPhase{
			{NodeGroupId: "ng-influxdb-back", InfraCmdReq: cloudmodel.InfraCmdReq{Command: []string{"echo targeted"}}},
			{NodeGroupId: "", InfraCmdReq: cloudmodel.InfraCmdReq{Command: []string{"echo all"}}},
		},
	}
	infra.TargetNlbList = []cloudmodel.NlbReq{
		{Type: "PUBLIC", TargetGroup: cloudmodel.NlbTargetGroupReq{NodeGroupId: "ng-influxdb-back"}},
	}

	seeded := ApplyNameSeed(infra, "prod")
	if !reflect.DeepEqual(seeded.TargetInfra.NodeGroups[0].SubnetIds, []string{"prod-mig-subnet-01", "prod-mig-subnet-02"}) {
		t.Errorf("got %v, want %v", seeded.TargetInfra.NodeGroups[0].SubnetIds, []string{"prod-mig-subnet-01", "prod-mig-subnet-02"})
	}
	if seeded.TargetInfra.PostScript.Phases[0].NodeGroupId != "prod-ng-influxdb-back" {
		t.Errorf("got %q, want %q", seeded.TargetInfra.PostScript.Phases[0].NodeGroupId, "prod-ng-influxdb-back")
	}
	if seeded.TargetInfra.PostScript.Phases[1].NodeGroupId != "" {
		t.Errorf("got %q, want %q", seeded.TargetInfra.PostScript.Phases[1].NodeGroupId, "")
	}
	if seeded.TargetNlbList[0].TargetGroup.NodeGroupId != "prod-ng-influxdb-back" {
		t.Errorf("got %q, want %q", seeded.TargetNlbList[0].TargetGroup.NodeGroupId, "prod-ng-influxdb-back")
	}
	ok, detail := ValidateComposedNames(seeded)
	if !ok {
		t.Fatalf("ValidateComposedNames failed: %s", detail)
	}

	renamed := PropagateNameChange(infra, ResourceTypeSubnet, "mig-subnet-02", "custom-subnet-02")
	if !reflect.DeepEqual(renamed.TargetInfra.NodeGroups[0].SubnetIds, []string{"mig-subnet-01", "custom-subnet-02"}) {
		t.Errorf("got %v, want %v", renamed.TargetInfra.NodeGroups[0].SubnetIds, []string{"mig-subnet-01", "custom-subnet-02"})
	}
	ok, detail = ValidateReferentialIntegrity(renamed)
	if !ok {
		t.Fatalf("ValidateReferentialIntegrity failed: %s", detail)
	}

	// Broken optional references must be rejected by referential integrity check.
	brokenNlb := DeepCopyRecommendedInfra(infra)
	brokenNlb.TargetNlbList[0].TargetGroup.NodeGroupId = "missing-ng"
	ok, _ = ValidateReferentialIntegrity(brokenNlb)
	if ok {
		t.Errorf("expected ValidateReferentialIntegrity to fail for broken NLB reference")
	}

	brokenPostScript := DeepCopyRecommendedInfra(infra)
	brokenPostScript.TargetInfra.PostScript.Phases[0].NodeGroupId = "missing-ng"
	ok, _ = ValidateReferentialIntegrity(brokenPostScript)
	if ok {
		t.Errorf("expected ValidateReferentialIntegrity to fail for broken PostScript reference")
	}
}

func TestDataDiskNamingSeedPropagateAndValidate(t *testing.T) {
	infra := sampleRecommendedInfra()
	infra.TargetDataDiskList = []cloudmodel.DataDiskReq{
		{Name: "ng-influxdb-back-dd-1", ConnectionName: "aws-ap-northeast-2", DiskType: "gp3", DiskSize: 200},
	}
	infra.TargetInfra.NodeGroups[0].DataDiskIds = []string{"ng-influxdb-back-dd-1", "existing-ext-disk-01"}

	seeded := ApplyNameSeed(infra, "blue")
	if seeded.TargetDataDiskList[0].Name != "blue-ng-influxdb-back-dd-1" {
		t.Errorf("got %q, want %q", seeded.TargetDataDiskList[0].Name, "blue-ng-influxdb-back-dd-1")
	}
	// Managed TargetDataDiskList entry gets seeded; pre-existing external disk ID stays unchanged.
	if !reflect.DeepEqual(seeded.TargetInfra.NodeGroups[0].DataDiskIds, []string{"blue-ng-influxdb-back-dd-1", "existing-ext-disk-01"}) {
		t.Errorf("got %v, want %v", seeded.TargetInfra.NodeGroups[0].DataDiskIds, []string{"blue-ng-influxdb-back-dd-1", "existing-ext-disk-01"})
	}
	if infra.TargetDataDiskList[0].Name != "ng-influxdb-back-dd-1" {
		t.Errorf("got %q, want %q", infra.TargetDataDiskList[0].Name, "ng-influxdb-back-dd-1")
	}

	ok, detail := ValidateComposedNames(seeded)
	if !ok {
		t.Fatalf("ValidateComposedNames failed: %s", detail)
	}

	renamed := PropagateNameChange(infra, ResourceTypeDataDisk, "ng-influxdb-back-dd-1", "custom-disk-01")
	if renamed.TargetDataDiskList[0].Name != "custom-disk-01" {
		t.Errorf("got %q, want %q", renamed.TargetDataDiskList[0].Name, "custom-disk-01")
	}
	if !reflect.DeepEqual(renamed.TargetInfra.NodeGroups[0].DataDiskIds, []string{"custom-disk-01", "existing-ext-disk-01"}) {
		t.Errorf("got %v, want %v", renamed.TargetInfra.NodeGroups[0].DataDiskIds, []string{"custom-disk-01", "existing-ext-disk-01"})
	}

	dup := DeepCopyRecommendedInfra(infra)
	dup.TargetDataDiskList = append(dup.TargetDataDiskList, cloudmodel.DataDiskReq{
		Name: "ng-influxdb-back-dd-1", ConnectionName: "aws-ap-northeast-2", DiskType: "gp3", DiskSize: 100,
	})
	ok, detail = ValidateComposedNames(dup)
	if ok {
		t.Errorf("expected ValidateComposedNames to fail for duplicate DataDisk name")
	}
	if !strings.Contains(detail, "duplicate DataDisk name") {
		t.Errorf("got detail %q, want substring %q", detail, "duplicate DataDisk name")
	}
}
