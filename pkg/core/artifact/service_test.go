package artifact

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremisemodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	storagemodel "github.com/cloud-barista/cm-beetle/imdl/storage-model"
)

func TestArtifact_ThreeStageLineageAndGenerics(t *testing.T) {
	repo := InitMemoryStore()
	if repo == nil {
		t.Fatalf("expected non-nil repository")
	}

	// 1. Create Source Infra Artifact using CreateAs[OnpremInfra]
	srcInfra := onpremisemodel.OnpremInfra{
		Nodes: []onpremisemodel.NodeProperty{
			{
				Hostname:  "centos-web-01",
				MachineId: "m-web-01",
				CPU: onpremisemodel.CpuProperty{
					Architecture: "x86_64",
					Cpus:         1,
					Cores:        4,
					Threads:      8,
				},
				Memory: onpremisemodel.MemoryProperty{
					TotalSize: 16,
				},
			},
		},
	}

	srcArt, err := CreateAs(CreateMetadata{
		Id:            "art-src-101",
		Name:          "ecommerce-source-v1",
		Description:   "Initial source snapshot",
		Category:      CategoryInfra,
		Stage:         StageSource,
		SourceGroupId: "sg-ecommerce-prod",
	}, srcInfra)
	if err != nil {
		t.Fatalf("CreateAs source failed: %v", err)
	}
	if srcArt.SchemaType != "OnpremInfra" {
		t.Errorf("got SchemaType %q, want %q", srcArt.SchemaType, "OnpremInfra")
	}
	if srcArt.Lineage.SourceGroupId != "sg-ecommerce-prod" {
		t.Errorf("got SourceGroupId %q, want %q", srcArt.Lineage.SourceGroupId, "sg-ecommerce-prod")
	}
	if srcArt.Lineage.SourceModelId != "art-src-101" {
		t.Errorf("got SourceModelId %q, want %q", srcArt.Lineage.SourceModelId, "art-src-101")
	}
	if srcArt.Lineage.PlanningModelId != "" {
		t.Errorf("expected empty PlanningModelId, got %q", srcArt.Lineage.PlanningModelId)
	}

	// 2. Derive Planning Infra Artifact from Source via ParentId
	planInfra := srcInfra
	planInfra.Nodes[0].Hostname = "ubuntu-web-01"
	planArt, err := CreateAs(CreateMetadata{
		Id:          "art-plan-102",
		Name:        "ecommerce-plan-ubuntu",
		Description: "Refined OS to Ubuntu 22.04",
		Category:    CategoryInfra,
		Stage:       StagePlanning,
		ParentId:    srcArt.Id,
	}, planInfra)
	if err != nil {
		t.Fatalf("CreateAs planning failed: %v", err)
	}
	if planArt.Lineage.SourceGroupId != "sg-ecommerce-prod" {
		t.Errorf("got SourceGroupId %q, want %q", planArt.Lineage.SourceGroupId, "sg-ecommerce-prod")
	}
	if planArt.Lineage.SourceModelId != "art-src-101" {
		t.Errorf("got SourceModelId %q, want %q", planArt.Lineage.SourceModelId, "art-src-101")
	}
	if planArt.Lineage.PlanningModelId != "art-plan-102" {
		t.Errorf("got PlanningModelId %q, want %q", planArt.Lineage.PlanningModelId, "art-plan-102")
	}

	// 3. Derive Target Infra Artifact using legacy JSON payload to test Upcast + Lineage together
	legacyTargetPayload := json.RawMessage(`{
		"status": "recommended",
		"description": "AWS target infra",
		"targetCloud": {"csp": "aws", "region": "ap-northeast-2"},
		"targetVmInfra": {
			"name": "aws-ecommerce-infra",
			"subGroups": [
				{
					"name": "web-ng",
					"subGroupSize": 2,
					"specId": "aws+ap-northeast-2+t3.large",
					"imageId": "ami-ubuntu-2204",
					"imageType": "PublicImage",
					"vmUserName": "ubuntu"
				}
			]
		}
	}`)

	rawTarget, err := Create(CreateReq{
		Id:       "art-tgt-103",
		Name:     "ecommerce-aws-target",
		Category: CategoryInfra,
		Stage:    StageTarget,
		ParentId: planArt.Id,
		Payload:  legacyTargetPayload,
	})
	if err != nil {
		t.Fatalf("Create target failed: %v", err)
	}
	if rawTarget.SchemaType != "RecommendedInfra" {
		t.Errorf("got SchemaType %q, want %q", rawTarget.SchemaType, "RecommendedInfra")
	}
	if rawTarget.Lineage.SourceGroupId != "sg-ecommerce-prod" {
		t.Errorf("got SourceGroupId %q, want %q", rawTarget.Lineage.SourceGroupId, "sg-ecommerce-prod")
	}
	if rawTarget.Lineage.SourceModelId != "art-src-101" {
		t.Errorf("got SourceModelId %q, want %q", rawTarget.Lineage.SourceModelId, "art-src-101")
	}
	if rawTarget.Lineage.PlanningModelId != "art-plan-102" {
		t.Errorf("got PlanningModelId %q, want %q", rawTarget.Lineage.PlanningModelId, "art-plan-102")
	}
	if rawTarget.Lineage.TargetModelId != "art-tgt-103" {
		t.Errorf("got TargetModelId %q, want %q", rawTarget.Lineage.TargetModelId, "art-tgt-103")
	}
	if rawTarget.ConversionReport == nil {
		t.Fatalf("expected non-nil ConversionReport")
	}
	if !rawTarget.ConversionReport.Upcasted {
		t.Errorf("expected ConversionReport.Upcasted to be true")
	}

	// 4. Cast and retrieve using GetAs[cloudmodel.RecommendedInfra]
	typedTarget, err := GetAs[cloudmodel.RecommendedInfra]("art-tgt-103")
	if err != nil {
		t.Fatalf("GetAs RecommendedInfra failed: %v", err)
	}
	if typedTarget.Payload.TargetInfra.Name != "aws-ecommerce-infra" {
		t.Errorf("got TargetInfra.Name %q, want %q", typedTarget.Payload.TargetInfra.Name, "aws-ecommerce-infra")
	}
	if len(typedTarget.Payload.TargetInfra.NodeGroups) != 1 {
		t.Fatalf("got %d NodeGroups, want 1", len(typedTarget.Payload.TargetInfra.NodeGroups))
	}
	if typedTarget.Payload.TargetInfra.NodeGroups[0].NodeGroupSize != 2 {
		t.Errorf("got NodeGroupSize %d, want 2", typedTarget.Payload.TargetInfra.NodeGroups[0].NodeGroupSize)
	}
	if typedTarget.Payload.TargetInfra.NodeGroups[0].NodeUserName != "ubuntu" {
		t.Errorf("got NodeUserName %q, want %q", typedTarget.Payload.TargetInfra.NodeGroups[0].NodeUserName, "ubuntu")
	}

	// 5. Verify Type Guard blocks casting RecommendedInfra to SourceObjectStorage
	if _, err = GetAs[storagemodel.SourceObjectStorage]("art-tgt-103"); err == nil {
		t.Fatalf("expected error casting RecommendedInfra to SourceObjectStorage")
	} else if !strings.Contains(err.Error(), "schemaType mismatch") {
		t.Errorf("got error %q, want substring %q", err.Error(), "schemaType mismatch")
	}

	// 6. Verify LineageGraph resolution
	graph, err := GetLineageGraph("art-tgt-103")
	if err != nil {
		t.Fatalf("GetLineageGraph failed: %v", err)
	}
	if graph.SourceArtifact == nil {
		t.Fatalf("expected non-nil graph.SourceArtifact")
	}
	if graph.PlanningArtifact == nil {
		t.Fatalf("expected non-nil graph.PlanningArtifact")
	}
	if graph.TargetArtifact == nil {
		t.Fatalf("expected non-nil graph.TargetArtifact")
	}
	if graph.SourceArtifact.Id != "art-src-101" {
		t.Errorf("got SourceArtifact.Id %q, want %q", graph.SourceArtifact.Id, "art-src-101")
	}
	if graph.PlanningArtifact.Id != "art-plan-102" {
		t.Errorf("got PlanningArtifact.Id %q, want %q", graph.PlanningArtifact.Id, "art-plan-102")
	}
	if graph.TargetArtifact.Id != "art-tgt-103" {
		t.Errorf("got TargetArtifact.Id %q, want %q", graph.TargetArtifact.Id, "art-tgt-103")
	}
	if len(graph.GroupArtifacts) != 3 {
		t.Errorf("got %d GroupArtifacts, want 3", len(graph.GroupArtifacts))
	}

	// 7. Verify PUT update persists in memory repository
	updatedPlan, err := Update("art-plan-102", UpdateReq{
		Name:    "ecommerce-plan-ubuntu-v2",
		Version: "2.0.0",
	})
	if err != nil {
		t.Fatalf("Update failed: %v", err)
	}
	if updatedPlan.Name != "ecommerce-plan-ubuntu-v2" {
		t.Errorf("got Name %q, want %q", updatedPlan.Name, "ecommerce-plan-ubuntu-v2")
	}
	if updatedPlan.Version != "2.0.0" {
		t.Errorf("got Version %q, want %q", updatedPlan.Version, "2.0.0")
	}

	reloadedItem, err := Get("art-plan-102")
	if err != nil {
		t.Fatalf("Get failed: %v", err)
	}
	if reloadedItem.Name != "ecommerce-plan-ubuntu-v2" {
		t.Errorf("got Name %q, want %q", reloadedItem.Name, "ecommerce-plan-ubuntu-v2")
	}

	// 8. Verify Delete archives and removes the target artifact
	if err := Delete("art-tgt-103"); err != nil {
		t.Fatalf("Delete failed: %v", err)
	}
	if _, err = Get("art-tgt-103"); err == nil {
		t.Fatalf("expected error getting deleted artifact")
	}
	archives, err := ListArchivesWithContext(context.Background(), ArchiveFilter{ArtifactId: "art-tgt-103"})
	if err != nil {
		t.Fatalf("ListArchivesWithContext failed: %v", err)
	}
	if len(archives) != 1 {
		t.Fatalf("got %d archives, want 1", len(archives))
	}

	// 9. Verify ImportLegacyDir imports legacy JSON files into the repository
	legacyDir := t.TempDir()
	legacyBytes, err := json.Marshal(srcArt)
	if err != nil {
		t.Fatalf("json.Marshal failed: %v", err)
	}
	if err := os.WriteFile(filepath.Join(legacyDir, "art-legacy-101.json"), legacyBytes, 0600); err != nil {
		t.Fatalf("os.WriteFile failed: %v", err)
	}
	importedRepo := NewMemoryRepository()
	imported, err := importedRepo.ImportLegacyDir(context.Background(), legacyDir)
	if err != nil {
		t.Fatalf("ImportLegacyDir failed: %v", err)
	}
	if imported != 1 {
		t.Errorf("got %d imported, want 1", imported)
	}
}
