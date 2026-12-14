package modelconv

import (
	"slices"
	"strings"
	"testing"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	"github.com/cloud-barista/cm-beetle/imdl/lineage"
	onpremisemodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	rdbmsmodel "github.com/cloud-barista/cm-beetle/imdl/rdbms-model"
	storagemodel "github.com/cloud-barista/cm-beetle/imdl/storage-model"
	"github.com/cloud-barista/cm-beetle/transx"
)

func TestUpcastTo_LegacyRecommendedInfra(t *testing.T) {
	legacyJSON := []byte(`{
		"status": "recommended",
		"description": "Legacy cloud recommendation payload",
		"legacyMetaFlag": "should-be-dropped",
		"targetCloud": {
			"csp": "aws",
			"region": "ap-northeast-2"
		},
		"targetVmInfra": {
			"name": "mig-infra-01",
			"label": {
				"sourceMachineId": "machine-01,machine-02",
				"sourceGroupId": "sg-prod-01"
			},
			"subGroups": [
				{
					"name": "web-group",
					"subGroupSize": "3",
					"specId": "aws+ap-northeast-2+t3.medium",
					"imageId": "ami-12345678",
					"imageType": "PublicImage",
					"vmUserName": "ubuntu",
					"rootDiskSize": "50",
					"label": {
						"sourceMachineId": "machine-01"
					}
				}
			]
		},
		"targetVmSpecList": [
			{
				"id": "aws+ap-northeast-2+t3.medium",
				"cspSpecName": "t3.medium",
				"vCPU": 2,
				"memoryGiB": 4,
				"availabilityStatus": "Available",
				"availabilityCheckedAt": "2026-11-04T07:06:45.385496937Z",
				"availabilityRefreshAfter": "2026-11-04T08:06:45.385496937Z"
			}
		],
		"targetVmOsImageList": [
			{
				"id": "ami-12345678",
				"cspImageName": "ubuntu-22.04"
			}
		]
	}`)

	upcasted, report, err := UpcastTo[cloudmodel.RecommendedInfra](legacyJSON)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if report == nil {
		t.Fatalf("expected non-nil report")
	}

	if !report.Upcasted {
		t.Errorf("expected report.Upcasted to be true")
	}
	if report.TargetSchemaType != "RecommendedInfra" {
		t.Errorf("got TargetSchemaType %q, want %q", report.TargetSchemaType, "RecommendedInfra")
	}
	if upcasted.TargetInfra.Name != "mig-infra-01" {
		t.Errorf("got TargetInfra.Name %q, want %q", upcasted.TargetInfra.Name, "mig-infra-01")
	}
	if got := upcasted.TargetInfra.Label[lineage.LabelSourceMachineIds]; got != "machine-01,machine-02" {
		t.Errorf("got LabelSourceMachineIds %q, want %q", got, "machine-01,machine-02")
	}
	if got := upcasted.TargetInfra.Label[lineage.LabelSourceGroupId]; got != "sg-prod-01" {
		t.Errorf("got LabelSourceGroupId %q, want %q", got, "sg-prod-01")
	}

	if len(upcasted.TargetInfra.NodeGroups) != 1 {
		t.Fatalf("got len(NodeGroups) = %d, want 1", len(upcasted.TargetInfra.NodeGroups))
	}
	ng := upcasted.TargetInfra.NodeGroups[0]
	if ng.Name != "web-group" {
		t.Errorf("got ng.Name %q, want %q", ng.Name, "web-group")
	}
	if ng.NodeGroupSize != 3 {
		t.Errorf("got ng.NodeGroupSize %d, want 3", ng.NodeGroupSize)
	}
	if ng.NodeUserName != "ubuntu" {
		t.Errorf("got ng.NodeUserName %q, want %q", ng.NodeUserName, "ubuntu")
	}
	if ng.RootDiskSize != 50 {
		t.Errorf("got ng.RootDiskSize %d, want 50", ng.RootDiskSize)
	}
	if got := ng.Label[lineage.LabelSourceMachineIds]; got != "machine-01" {
		t.Errorf("got ng LabelSourceMachineIds %q, want %q", got, "machine-01")
	}

	if len(upcasted.TargetSpecList) != 1 {
		t.Fatalf("got len(TargetSpecList) = %d, want 1", len(upcasted.TargetSpecList))
	}
	if upcasted.TargetSpecList[0].CspSpecName != "t3.medium" {
		t.Errorf("got CspSpecName %q, want %q", upcasted.TargetSpecList[0].CspSpecName, "t3.medium")
	}

	if len(upcasted.TargetOsImageList) != 1 {
		t.Fatalf("got len(TargetOsImageList) = %d, want 1", len(upcasted.TargetOsImageList))
	}
	if upcasted.TargetOsImageList[0].CspImageName != "ubuntu-22.04" {
		t.Errorf("got CspImageName %q, want %q", upcasted.TargetOsImageList[0].CspImageName, "ubuntu-22.04")
	}

	if !slices.Contains(report.DroppedFields, "legacyMetaFlag") {
		t.Errorf("expected DroppedFields %v to contain %q", report.DroppedFields, "legacyMetaFlag")
	}
	if !slices.Contains(report.DroppedFields, "targetInfra.nodeGroups[0].imageType") {
		t.Errorf("expected DroppedFields %v to contain %q", report.DroppedFields, "targetInfra.nodeGroups[0].imageType")
	}
}

func TestUpcastTo_LegacyWrappedOnpremInfra(t *testing.T) {
	legacyJSON := []byte(`{
		"onpremiseInfraModel": {
			"servers": [
				{
					"hostname": "web-01",
					"machineId": "m-001",
					"cpu": {
						"architecture": "x86_64",
						"cpus": 1,
						"cores": 4,
						"threads": 8
					},
					"memory": {
						"totalSize": 16
					}
				}
			],
			"obsoleteField": true
		}
	}`)

	infra, report, err := UpcastTo[onpremisemodel.OnpremInfra](legacyJSON)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if report == nil {
		t.Fatalf("expected non-nil report")
	}

	if !report.Upcasted {
		t.Errorf("expected report.Upcasted to be true")
	}
	if len(infra.Nodes) != 1 {
		t.Fatalf("got len(infra.Nodes) = %d, want 1", len(infra.Nodes))
	}
	if infra.Nodes[0].Hostname != "web-01" {
		t.Errorf("got Hostname %q, want %q", infra.Nodes[0].Hostname, "web-01")
	}
	if infra.Nodes[0].CPU.Cores != uint32(4) {
		t.Errorf("got CPU.Cores %d, want 4", infra.Nodes[0].CPU.Cores)
	}
	if !slices.Contains(report.DroppedFields, "obsoleteField") {
		t.Errorf("expected DroppedFields %v to contain %q", report.DroppedFields, "obsoleteField")
	}
}

func TestUpcastTo_StorageAndRDBMSAndDataModels(t *testing.T) {
	storageJSON := []byte(`{
		"sourceObjectStorageModel": {
			"description": "Legacy bucket list",
			"buckets": [
				{
					"bucketName": "media-assets-prod"
				}
			]
		}
	}`)
	storageModel, report, err := UpcastTo[storagemodel.SourceObjectStorage](storageJSON)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !report.Upcasted {
		t.Errorf("expected report.Upcasted to be true")
	}
	if len(storageModel.SourceObjectStorages) != 1 {
		t.Fatalf("got len(SourceObjectStorages) = %d, want 1", len(storageModel.SourceObjectStorages))
	}
	if storageModel.SourceObjectStorages[0].BucketName != "media-assets-prod" {
		t.Errorf("got BucketName %q, want %q", storageModel.SourceObjectStorages[0].BucketName, "media-assets-prod")
	}

	rdbmsJSON := []byte(`{
		"description": "Legacy RDBMS list",
		"rdbmsList": [
			{
				"displayName": "orders-db",
				"dbNode": {
					"hostname": "db-01"
				},
				"dbEngine": {
					"engine": "mysql",
					"engineVersion": "8.0"
				}
			}
		]
	}`)
	rdbmsModel, report, err := UpcastTo[rdbmsmodel.SourceRDBMS](rdbmsJSON)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !report.Upcasted {
		t.Errorf("expected report.Upcasted to be true")
	}
	if len(rdbmsModel.SourceRDBMSInstances) != 1 {
		t.Fatalf("got len(SourceRDBMSInstances) = %d, want 1", len(rdbmsModel.SourceRDBMSInstances))
	}
	if rdbmsModel.SourceRDBMSInstances[0].DisplayName != "orders-db" {
		t.Errorf("got DisplayName %q, want %q", rdbmsModel.SourceRDBMSInstances[0].DisplayName, "orders-db")
	}

	dataJSON := []byte(`{
		"strategy": "auto",
		"source": {
			"storageType": "filesystem",
			"path": "/data/src",
			"filesystem": {
				"accessType": "local"
			}
		},
		"destination": {
			"storageType": "filesystem",
			"path": "/data/dst",
			"filesystem": {
				"accessType": "local"
			}
		}
	}`)
	dataModel, report, err := UpcastTo[transx.DataMigrationModel](dataJSON)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if report.Upcasted {
		t.Errorf("expected report.Upcasted to be false")
	}
	if dataModel.Strategy != "auto" {
		t.Errorf("got Strategy %q, want %q", dataModel.Strategy, "auto")
	}
}

func TestUpcastTo_FailFastOnInvalidType(t *testing.T) {
	invalidJSON := []byte(`{
		"targetInfra": {
			"name": "bad-infra",
			"nodeGroups": [
				{
					"name": "ng-1",
					"nodeGroupSize": "not-a-number"
				}
			]
		}
	}`)

	_, _, err := UpcastTo[cloudmodel.RecommendedInfra](invalidJSON)
	if err == nil {
		t.Fatalf("expected error, got nil")
	}
	if !strings.Contains(err.Error(), "expected integer") {
		t.Errorf("expected error to contain %q, got %q", "expected integer", err.Error())
	}
}
