package controller

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
	"github.com/labstack/echo/v4"
)

func TestArtifactController_CRUDAndLineage(t *testing.T) {
	artifact.InitMemoryStore()

	e := echo.New()

	// 1. POST /beetle/artifacts (Source stage)
	createBody := `{
		"id": "art-http-src",
		"name": "http-source-infra",
		"category": "infra",
		"stage": "source",
		"sourceGroupId": "sg-http-test",
		"payload": {
			"servers": [
				{
					"hostname": "node-01",
					"machineId": "m-01",
					"cpu": {"cpus": 1, "cores": 2, "threads": 4},
					"memory": {"totalSize": 8}
				}
			]
		}
	}`
	req := httptest.NewRequest(http.MethodPost, "/beetle/artifacts", bytes.NewBufferString(createBody))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	rec := httptest.NewRecorder()
	c := e.NewContext(req, rec)

	if err := CreateArtifact(c); err != nil {
		t.Fatalf("CreateArtifact() error = %v", err)
	}
	if rec.Code != http.StatusCreated {
		t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusCreated)
	}

	var createResp model.ApiResponse[artifact.RawArtifact]
	if err := json.Unmarshal(rec.Body.Bytes(), &createResp); err != nil {
		t.Fatalf("json.Unmarshal() error = %v", err)
	}
	if !createResp.Success {
		t.Errorf("createResp.Success = false, want true")
	}
	if createResp.Data.SchemaType != "OnpremInfra" {
		t.Errorf("SchemaType = %q, want %q", createResp.Data.SchemaType, "OnpremInfra")
	}
	if createResp.Data.Lineage.SourceModelId != "art-http-src" {
		t.Errorf("SourceModelId = %q, want %q", createResp.Data.Lineage.SourceModelId, "art-http-src")
	}

	// 2. POST /beetle/artifacts (Planning stage derived from Source)
	planBody := `{
		"id": "art-http-plan",
		"name": "http-plan-infra",
		"category": "infra",
		"stage": "planning",
		"parentId": "art-http-src",
		"payload": {
			"nodes": [
				{
					"hostname": "node-01-plan",
					"machineId": "m-01",
					"cpu": {"cpus": 1, "cores": 4, "threads": 8},
					"memory": {"totalSize": 16}
				}
			]
		}
	}`
	reqPlan := httptest.NewRequest(http.MethodPost, "/beetle/artifacts", bytes.NewBufferString(planBody))
	reqPlan.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	recPlan := httptest.NewRecorder()
	cPlan := e.NewContext(reqPlan, recPlan)
	if err := CreateArtifact(cPlan); err != nil {
		t.Fatalf("CreateArtifact() error = %v", err)
	}
	if recPlan.Code != http.StatusCreated {
		t.Errorf("recPlan.Code = %d, want %d", recPlan.Code, http.StatusCreated)
	}

	// 3. GET /beetle/artifacts?category=infra&stage=planning
	reqList := httptest.NewRequest(http.MethodGet, "/beetle/artifacts?category=infra&stage=planning", nil)
	recList := httptest.NewRecorder()
	cList := e.NewContext(reqList, recList)
	if err := ListArtifacts(cList); err != nil {
		t.Fatalf("ListArtifacts() error = %v", err)
	}
	if recList.Code != http.StatusOK {
		t.Errorf("recList.Code = %d, want %d", recList.Code, http.StatusOK)
	}

	var listResp model.ApiResponse[[]artifact.RawArtifact]
	if err := json.Unmarshal(recList.Body.Bytes(), &listResp); err != nil {
		t.Fatalf("json.Unmarshal() error = %v", err)
	}
	if len(listResp.Data) != 1 {
		t.Fatalf("len(listResp.Data) = %d, want 1", len(listResp.Data))
	}
	if listResp.Data[0].Id != "art-http-plan" {
		t.Errorf("listResp.Data[0].Id = %q, want %q", listResp.Data[0].Id, "art-http-plan")
	}

	// 4. GET /beetle/artifacts/:id/lineage
	reqLin := httptest.NewRequest(http.MethodGet, "/beetle/artifacts/art-http-plan/lineage", nil)
	recLin := httptest.NewRecorder()
	cLin := e.NewContext(reqLin, recLin)
	cLin.SetParamNames("id")
	cLin.SetParamValues("art-http-plan")
	if err := GetArtifactLineage(cLin); err != nil {
		t.Fatalf("GetArtifactLineage() error = %v", err)
	}
	if recLin.Code != http.StatusOK {
		t.Errorf("recLin.Code = %d, want %d", recLin.Code, http.StatusOK)
	}

	var linResp model.ApiResponse[artifact.LineageGraph]
	if err := json.Unmarshal(recLin.Body.Bytes(), &linResp); err != nil {
		t.Fatalf("json.Unmarshal() error = %v", err)
	}
	if linResp.Data.Lineage.SourceModelId != "art-http-src" {
		t.Errorf("SourceModelId = %q, want %q", linResp.Data.Lineage.SourceModelId, "art-http-src")
	}
	if linResp.Data.Lineage.PlanningModelId != "art-http-plan" {
		t.Errorf("PlanningModelId = %q, want %q", linResp.Data.Lineage.PlanningModelId, "art-http-plan")
	}

	// 5. PUT /beetle/artifacts/:id
	updateBody := `{"name": "http-plan-infra-updated", "version": "1.2.0"}`
	reqPut := httptest.NewRequest(http.MethodPut, "/beetle/artifacts/art-http-plan", bytes.NewBufferString(updateBody))
	reqPut.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	recPut := httptest.NewRecorder()
	cPut := e.NewContext(reqPut, recPut)
	cPut.SetParamNames("id")
	cPut.SetParamValues("art-http-plan")
	if err := UpdateArtifact(cPut); err != nil {
		t.Fatalf("UpdateArtifact() error = %v", err)
	}
	if recPut.Code != http.StatusOK {
		t.Errorf("recPut.Code = %d, want %d", recPut.Code, http.StatusOK)
	}

	// 6. DELETE /beetle/artifacts/:id
	reqDel := httptest.NewRequest(http.MethodDelete, "/beetle/artifacts/art-http-plan", nil)
	recDel := httptest.NewRecorder()
	cDel := e.NewContext(reqDel, recDel)
	cDel.SetParamNames("id")
	cDel.SetParamValues("art-http-plan")
	if err := DeleteArtifact(cDel); err != nil {
		t.Fatalf("DeleteArtifact() error = %v", err)
	}
	if recDel.Code != http.StatusOK {
		t.Errorf("recDel.Code = %d, want %d", recDel.Code, http.StatusOK)
	}

	// 7. GET /beetle/artifacts/archives with MemoryRepository
	artifact.InitMemoryStore()
	srcReq := httptest.NewRequest(http.MethodPost, "/beetle/artifacts", bytes.NewBufferString(createBody))
	srcReq.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	srcRec := httptest.NewRecorder()
	if err := CreateArtifact(e.NewContext(srcReq, srcRec)); err != nil {
		t.Fatalf("CreateArtifact() error = %v", err)
	}
	if srcRec.Code != http.StatusCreated {
		t.Errorf("srcRec.Code = %d, want %d", srcRec.Code, http.StatusCreated)
	}

	delMemReq := httptest.NewRequest(http.MethodDelete, "/beetle/artifacts/art-http-src", nil)
	delMemRec := httptest.NewRecorder()
	cDelMem := e.NewContext(delMemReq, delMemRec)
	cDelMem.SetParamNames("id")
	cDelMem.SetParamValues("art-http-src")
	if err := DeleteArtifact(cDelMem); err != nil {
		t.Fatalf("DeleteArtifact() error = %v", err)
	}
	if delMemRec.Code != http.StatusOK {
		t.Errorf("delMemRec.Code = %d, want %d", delMemRec.Code, http.StatusOK)
	}

	arcReq := httptest.NewRequest(http.MethodGet, "/beetle/artifacts/archives?artifactId=art-http-src", nil)
	arcRec := httptest.NewRecorder()
	if err := ListArtifactArchives(e.NewContext(arcReq, arcRec)); err != nil {
		t.Fatalf("ListArtifactArchives() error = %v", err)
	}
	if arcRec.Code != http.StatusOK {
		t.Errorf("arcRec.Code = %d, want %d", arcRec.Code, http.StatusOK)
	}
	var arcResp model.ApiResponse[[]artifact.ArchivedArtifactRecord]
	if err := json.Unmarshal(arcRec.Body.Bytes(), &arcResp); err != nil {
		t.Fatalf("json.Unmarshal() error = %v", err)
	}
	if len(arcResp.Data) != 1 {
		t.Fatalf("len(arcResp.Data) = %d, want 1", len(arcResp.Data))
	}
	if arcResp.Data[0].ArtifactId != "art-http-src" {
		t.Errorf("ArtifactId = %q, want %q", arcResp.Data[0].ArtifactId, "art-http-src")
	}
}
