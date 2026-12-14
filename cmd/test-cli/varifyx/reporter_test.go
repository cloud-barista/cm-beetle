package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/cloud-barista/cm-beetle/cmd/test-cli/internal/diversity"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	rdbmsmodel "github.com/cloud-barista/cm-beetle/imdl/rdbms-model"
	storagemodel "github.com/cloud-barista/cm-beetle/imdl/storage-model"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/controller"
	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
	"github.com/labstack/echo/v4"
)

func TestVarifyX_EndToEndMockServer(t *testing.T) {
	artifact.InitMemoryStore()

	e := echo.New()
	e.POST("/beetle/recommendation/infra", func(c echo.Context) error {
		return c.JSON(http.StatusInternalServerError, map[string]any{
			"error": "secret=leakpw123 from 203.0.113.99 failed on recommendation",
		})
	})
	e.POST("/beetle/recommendation/infraWithNlb", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]any{"status": "recommended"})
	})
	e.POST("/beetle/recommendation/k8sCluster", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]any{"status": "recommended"})
	})
	e.GET("/beetle/request/:reqId", func(c echo.Context) error {
		return c.JSON(http.StatusNotFound, map[string]any{"error": "not found"})
	})
	e.POST("/beetle/testing/runs", controller.RecordTestRun)
	e.GET("/beetle/testing/runs", controller.ListTestRuns)
	e.GET("/beetle/testing/issues", controller.ListTestIssues)

	srv := httptest.NewServer(e)
	defer srv.Close()

	cfg := diversity.Config{
		Beetle: diversity.BeetleConfig{
			Endpoint:    srv.URL,
			NamespaceID: "mig01",
		},
		Execution: diversity.ExecutionConfig{
			Tier:                   diversity.TierDryRun,
			AbortCspOnOrphan:       true,
			PollIntervalSeconds:    10,
			MaxConsecutiveFailures: 10,
			Budget: diversity.BudgetConfig{
				MaxTotalCases:       4,
				MaxTotalVcpuPerCase: 8,
			},
		},
		Targets: []diversity.TargetConfig{
			{CSP: "aws", Regions: []string{"ap-northeast-2"}, Enabled: true},
			{CSP: "azure", Regions: []string{"koreasouth"}, Enabled: true},
		},
		Scenarios: diversity.ScenariosConfig{
			Modes:       []string{diversity.ModeVertical, diversity.ModeRandom},
			Seed:        20261209,
			RandomCases: 2,
			Ranges: diversity.RangesConfig{
				Nodes:         diversity.RangeBound{Min: 1, Max: 2},
				VCPU:          diversity.RangeBound{Min: 1, Max: 4},
				MemoryGB:      diversity.RangeBound{Min: 2, Max: 8},
				RootDiskGB:    diversity.RangeBound{Min: 30, Max: 60},
				DataDiskCount: diversity.RangeBound{Min: 0, Max: 1},
				DataDiskGB:    diversity.RangeBound{Min: 10, Max: 20},
			},
		},
		Report: diversity.ReportConfig{
			OutputDir:           t.TempDir(),
			GenerateIssueDrafts: true,
			SaveToBeetleDb:      true,
		},
	}

	client, err := NewBeetleClient(srv.URL, "", cfg.Execution.PollIntervalSeconds)
	if err != nil {
		t.Fatalf("NewBeetleClient failed: %v", err)
	}

	runID := "run-e2e-mock"
	cases, err := diversity.GenerateCases(runID, cfg, nil)
	if err != nil {
		t.Fatalf("GenerateCases failed: %v", err)
	}
	if len(cases) == 0 {
		t.Fatalf("expected non-empty cases")
	}

	results := RunSuite(context.Background(), cfg, client, cases)
	issues := DeduplicateIssues(runID, "v0.6.7", results)
	if len(issues) == 0 {
		t.Fatalf("expected non-empty issues")
	}

	dataset := RunReportDataset{
		SchemaVersion: "v1",
		RunID:         runID,
		Tier:          cfg.Execution.Tier,
		Seed:          cfg.Scenarios.Seed,
		Modes:         cfg.Scenarios.Modes,
		StartedAt:     time.Now().UTC(),
		FinishedAt:    time.Now().UTC(),
		Config:        cfg,
		Results:       results,
		Issues:        issues,
	}

	runDir, err := WriteRunArtifacts(cfg.Report.OutputDir, dataset)
	if err != nil {
		t.Fatalf("WriteRunArtifacts failed: %v", err)
	}

	rawData, err := os.ReadFile(filepath.Join(runDir, "run-data.json"))
	if err != nil {
		t.Fatalf("ReadFile run-data.json failed: %v", err)
	}
	if strings.Contains(string(rawData), "leakpw123") {
		t.Errorf("expected run-data.json not to contain secret")
	}
	if strings.Contains(string(rawData), "203.0.113.99") {
		t.Errorf("expected run-data.json not to contain IP")
	}
	if !strings.Contains(string(rawData), `"fingerprint": "sha256:`) {
		t.Errorf("expected run-data.json to contain sha256 fingerprint")
	}

	summaryData, err := os.ReadFile(filepath.Join(runDir, "run-summary.md"))
	if err != nil {
		t.Fatalf("ReadFile run-summary.md failed: %v", err)
	}
	if !strings.Contains(string(summaryData), "# VarifyX Run Summary") {
		t.Errorf("expected run-summary.md to contain header")
	}

	issueFiles, err := filepath.Glob(filepath.Join(runDir, "issues", "*.md"))
	if err != nil {
		t.Fatalf("Glob issues failed: %v", err)
	}
	if len(issueFiles) == 0 {
		t.Fatalf("expected non-empty issueFiles")
	}
	issueContent, err := os.ReadFile(issueFiles[0])
	if err != nil {
		t.Fatalf("ReadFile issue failed: %v", err)
	}
	if !strings.Contains(string(issueContent), "## 5W1H Summary") {
		t.Errorf("expected issueContent to contain 5W1H Summary")
	}
	if strings.Contains(string(issueContent), "gh issue create") {
		t.Errorf("expected issueContent not to contain gh issue create")
	}
	if strings.Contains(string(issueContent), "203.0.113.99") {
		t.Errorf("expected issueContent not to contain 203.0.113.99")
	}

	recResp, err := client.RecordTestRun(context.Background(), BuildRecordTestRunReq(dataset))
	if err != nil {
		t.Fatalf("RecordTestRun failed: %v", err)
	}
	if recResp.RunId != runID {
		t.Errorf("expected RunId %q, got %q", runID, recResp.RunId)
	}
	if recResp.CasesStored != len(cases) {
		t.Errorf("expected CasesStored %d, got %d", len(cases), recResp.CasesStored)
	}

	// Verify GET /beetle/testing/issues returns the persisted deduplicated issue.
	status, body, _, err := client.DoJSON(context.Background(), http.MethodGet, "/beetle/testing/issues", nil)
	if err != nil {
		t.Fatalf("DoJSON GET issues failed: %v", err)
	}
	if status != http.StatusOK {
		t.Errorf("expected status %d, got %d", http.StatusOK, status)
	}
	var listResp struct {
		Data []artifact.TestIssue `json:"data"`
	}
	if err := json.Unmarshal(body, &listResp); err != nil {
		t.Fatalf("Unmarshal issues failed: %v", err)
	}
	if len(listResp.Data) == 0 {
		t.Fatalf("expected non-empty listResp.Data")
	}
	if !strings.HasPrefix(listResp.Data[0].Fingerprint, "sha256:") {
		t.Errorf("expected sha256: prefix, got %q", listResp.Data[0].Fingerprint)
	}
}

func TestVarifyX_LivePipelineDispatchAndCleanup(t *testing.T) {
	seedA := buildCaseNameSeed("run-20261210-100000", "case-001")
	seedB := buildCaseNameSeed("run-20261210-100001", "case-001")
	if seedA == seedB {
		t.Errorf("expected distinct seeds, both got %q", seedA)
	}
	if len(seedA) > 12 {
		t.Errorf("expected len(seedA) <= 12, got %d", len(seedA))
	}
	if !strings.HasPrefix(seedA, "vr") {
		t.Errorf("expected seedA to start with vr, got %q", seedA)
	}

	var calls []string
	e := echo.New()
	e.POST("/beetle/recommendation/k8sCluster", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]any{
			"data": cloudmodel.RecommendedInfra{
				TargetK8sCluster: cloudmodel.K8sClusterReq{Name: "div-k8s"},
			},
		})
	})
	e.POST("/beetle/migration/ns/mig01/k8sCluster", func(c echo.Context) error {
		calls = append(calls, "POST k8sCluster")
		return c.JSON(http.StatusCreated, map[string]any{"id": "k8s-1"})
	})
	e.DELETE("/beetle/migration/ns/mig01/k8sCluster/:id", func(c echo.Context) error {
		calls = append(calls, "DELETE k8sCluster "+c.Param("id"))
		return c.JSON(http.StatusOK, map[string]any{"status": "deleted"})
	})
	e.POST("/beetle/recommendation/infraWithNlb", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]any{
			"data": []cloudmodel.RecommendedInfra{{
				TargetInfra:   cloudmodel.InfraReq{Name: "myinfra"},
				TargetNlbList: []cloudmodel.NlbReq{{TargetGroup: cloudmodel.NlbTargetGroupReq{NodeGroupId: "web"}}},
			}},
		})
	})
	e.POST("/beetle/migration/ns/mig01/infra", func(c echo.Context) error {
		calls = append(calls, "POST infra")
		return c.JSON(http.StatusCreated, map[string]any{"id": "infra-1"})
	})
	e.POST("/beetle/migration/middleware/ns/mig01/infra/:infraId/nlb", func(c echo.Context) error {
		calls = append(calls, "POST nlb "+c.Param("infraId"))
		return c.JSON(http.StatusCreated, map[string]any{"status": "created"})
	})
	e.DELETE("/beetle/migration/middleware/ns/mig01/infra/:infraId/nlb/:nlbId", func(c echo.Context) error {
		calls = append(calls, "DELETE nlb "+c.Param("nlbId"))
		return c.JSON(http.StatusOK, map[string]any{"status": "deleted"})
	})
	e.DELETE("/beetle/migration/ns/mig01/infra/:infraId", func(c echo.Context) error {
		calls = append(calls, "DELETE infra "+c.Param("infraId"))
		return c.JSON(http.StatusOK, map[string]any{"status": "deleted"})
	})
	e.GET("/beetle/migration/ns/mig01/resources/dataDisk", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]any{"data": []any{}})
	})

	srv := httptest.NewServer(e)
	defer srv.Close()

	client, err := NewBeetleClient(srv.URL, "", 10)
	if err != nil {
		t.Fatalf("NewBeetleClient failed: %v", err)
	}

	cfg := diversity.Config{
		Beetle: diversity.BeetleConfig{Endpoint: srv.URL, NamespaceID: "mig01"},
		Execution: diversity.ExecutionConfig{
			Tier: diversity.TierLive, AllowExpensiveLive: true, PollIntervalSeconds: 10,
		},
	}

	k8sRes := executeCase(context.Background(), cfg, client, diversity.GeneratedCase{
		CaseID: "case-001", RunID: "run-live-1", CSP: "aws", Region: "ap-northeast-2", Pipeline: diversity.PipelineK8s,
	})
	if k8sRes.Status != "pass" {
		t.Errorf("expected k8sRes.Status pass, got %q", k8sRes.Status)
	}
	if k8sRes.OrphanCount != 0 {
		t.Errorf("expected k8sRes.OrphanCount 0, got %d", k8sRes.OrphanCount)
	}

	nlbRes := executeCase(context.Background(), cfg, client, diversity.GeneratedCase{
		CaseID: "case-002", RunID: "run-live-1", CSP: "aws", Region: "ap-northeast-2", Pipeline: diversity.PipelineNLB,
	})
	if nlbRes.Status != "pass" {
		t.Errorf("expected nlbRes.Status pass, got %q", nlbRes.Status)
	}
	if nlbRes.OrphanCount != 0 {
		t.Errorf("expected nlbRes.OrphanCount 0, got %d", nlbRes.OrphanCount)
	}

	expectedK8sName := buildCaseNameSeed("run-live-1", "case-001") + "-div-k8s"
	expectedInfraSeed := buildCaseNameSeed("run-live-1", "case-002")
	expectedInfraName := expectedInfraSeed + "-myinfra"
	wantCalls := []string{
		"POST k8sCluster",
		"DELETE k8sCluster " + expectedK8sName,
		"POST infra",
		"POST nlb " + expectedInfraName,
		"DELETE nlb " + expectedInfraSeed + "-web",
		"DELETE infra " + expectedInfraName,
	}
	if !reflect.DeepEqual(calls, wantCalls) {
		t.Errorf("calls mismatch: got %v, want %v", calls, wantCalls)
	}
}

func TestVarifyX_DryRunValidationAndFailureArtifactLinkage(t *testing.T) {
	artifact.InitMemoryStore()

	e := echo.New()
	e.GET("/beetle/readyz", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]any{"status": "ready", "version": "v0.6.8"})
	})
	e.POST("/beetle/recommendation/infra", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]any{
			"data": []cloudmodel.RecommendedInfra{{TargetInfra: cloudmodel.InfraReq{Name: "val-infra"}}},
		})
	})
	e.POST("/beetle/validation/ns/mig01/infra", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]any{
			"data": map[string]any{
				"valid":  false,
				"issues": []map[string]any{{"message": "insufficient subnet count"}},
			},
		})
	})
	e.POST("/beetle/artifacts", controller.CreateArtifact)
	e.POST("/beetle/testing/runs", controller.RecordTestRun)
	e.GET("/beetle/testing/runs/:runId", controller.GetTestRun)

	srv := httptest.NewServer(e)
	defer srv.Close()

	client, err := NewBeetleClient(srv.URL, "", 10)
	if err != nil {
		t.Fatalf("NewBeetleClient failed: %v", err)
	}
	if got := client.FetchBeetleVersion(context.Background()); got != "v0.6.8" {
		t.Errorf("expected version v0.6.8, got %q", got)
	}

	cfg := diversity.Config{
		Beetle: diversity.BeetleConfig{Endpoint: srv.URL, NamespaceID: "mig01"},
		Execution: diversity.ExecutionConfig{
			Tier: diversity.TierDryRun, ValidateInDryRun: true, PollIntervalSeconds: 10,
		},
		Report: diversity.ReportConfig{SaveArtifactsOnFail: true, SaveToBeetleDb: true},
	}

	res := executeCase(context.Background(), cfg, client, diversity.GeneratedCase{
		CaseID: "case-001", RunID: "run-val-1", CSP: "aws", Region: "ap-northeast-2", Pipeline: diversity.PipelineInfra,
	})
	if res.Status != "fail" {
		t.Errorf("expected Status fail, got %q", res.Status)
	}
	if !strings.Contains(res.ErrorMessage, "validation failed: insufficient subnet count") {
		t.Errorf("expected ErrorMessage to contain validation failure, got %q", res.ErrorMessage)
	}
	if res.InputArtifactID == "" {
		t.Errorf("expected non-empty InputArtifactID")
	}
	if res.OutputArtifactID == "" {
		t.Errorf("expected non-empty OutputArtifactID")
	}

	issues := DeduplicateIssues("run-val-1", "v0.6.8", []CaseExecutionResult{res})
	dataset := RunReportDataset{
		SchemaVersion: "v1", RunID: "run-val-1", Tier: diversity.TierDryRun, Seed: 1,
		BeetleVersion: "v0.6.8", Config: cfg, Results: []CaseExecutionResult{res}, Issues: issues,
	}
	_, err = client.RecordTestRun(context.Background(), BuildRecordTestRunReq(dataset))
	if err != nil {
		t.Fatalf("RecordTestRun failed: %v", err)
	}

	status, body, _, err := client.DoJSON(context.Background(), http.MethodGet, "/beetle/testing/runs/run-val-1", nil)
	if err != nil {
		t.Fatalf("DoJSON GET run failed: %v", err)
	}
	if status != http.StatusOK {
		t.Errorf("expected status %d, got %d", http.StatusOK, status)
	}
	var detailResp struct {
		Data artifact.TestRunDetail `json:"data"`
	}
	if err := json.Unmarshal(body, &detailResp); err != nil {
		t.Fatalf("Unmarshal detail failed: %v", err)
	}
	if len(detailResp.Data.Cases) != 1 {
		t.Fatalf("expected 1 case, got %d", len(detailResp.Data.Cases))
	}
	if detailResp.Data.Cases[0].InputArtifactId != res.InputArtifactID {
		t.Errorf("expected InputArtifactId %q, got %q", res.InputArtifactID, detailResp.Data.Cases[0].InputArtifactId)
	}
	if detailResp.Data.Cases[0].OutputArtifactId != res.OutputArtifactID {
		t.Errorf("expected OutputArtifactId %q, got %q", res.OutputArtifactID, detailResp.Data.Cases[0].OutputArtifactId)
	}
}

func TestVarifyX_DryRunRDBMSAndObjectStoragePipelines(t *testing.T) {
	var calls []string
	e := echo.New()
	e.POST("/beetle/recommendation/middleware/rdbms", func(c echo.Context) error {
		calls = append(calls, "POST rdbms")
		return c.JSON(http.StatusOK, map[string]any{
			"data": rdbmsmodel.RecommendedRDBMS{
				Status: "recommended",
				TargetRDBMSInstances: []rdbmsmodel.TargetRDBMSInstance{
					{RDBMSName: "mig-rdbms-01", VNetId: "vnet-01", DBEngine: "mysql", DBEngineVersion: "8.0", DBInstanceSpec: "db.t3.small", StorageSize: 20},
				},
			},
		})
	})
	e.POST("/beetle/recommendation/middleware/rdbms/validate", func(c echo.Context) error {
		calls = append(calls, "POST rdbms/validate")
		return c.JSON(http.StatusOK, map[string]any{"data": map[string]any{"name": "vr1-db"}})
	})
	e.POST("/beetle/recommendation/middleware/objectStorage", func(c echo.Context) error {
		calls = append(calls, "POST objectStorage")
		return c.JSON(http.StatusOK, map[string]any{
			"data": storagemodel.RecommendedObjectStorage{
				Status:               "recommended",
				TargetObjectStorages: []storagemodel.TargetObjectStorage{{BucketName: "os-01"}},
			},
		})
	})

	srv := httptest.NewServer(e)
	defer srv.Close()

	client, err := NewBeetleClient(srv.URL, "", 10)
	if err != nil {
		t.Fatalf("NewBeetleClient failed: %v", err)
	}
	cfg := diversity.Config{
		Beetle:    diversity.BeetleConfig{Endpoint: srv.URL, NamespaceID: "mig01"},
		Execution: diversity.ExecutionConfig{Tier: diversity.TierDryRun, ValidateInDryRun: true, PollIntervalSeconds: 10},
	}

	rdbmsRes := executeCase(context.Background(), cfg, client, diversity.GeneratedCase{
		CaseID: "case-001", RunID: "run-mw-1", CSP: "aws", Region: "ap-northeast-2", Pipeline: diversity.PipelineRDBMS,
		RDBMS: &rdbmsmodel.SourceRDBMS{SourceRDBMSInstances: []rdbmsmodel.SourceRDBMSProperty{{DisplayName: "db1"}}},
	})
	if rdbmsRes.Status != "pass" {
		t.Errorf("expected rdbmsRes.Status pass, got %q", rdbmsRes.Status)
	}

	objRes := executeCase(context.Background(), cfg, client, diversity.GeneratedCase{
		CaseID: "case-002", RunID: "run-mw-1", CSP: "aws", Region: "ap-northeast-2", Pipeline: diversity.PipelineObjectStorage,
		ObjectStorage: &storagemodel.SourceObjectStorage{SourceObjectStorages: []storagemodel.SourceObjectStorageProperty{{BucketName: "b1"}}},
	})
	if objRes.Status != "pass" {
		t.Errorf("expected objRes.Status pass, got %q", objRes.Status)
	}
	wantCalls := []string{"POST rdbms", "POST rdbms/validate", "POST objectStorage"}
	if !reflect.DeepEqual(calls, wantCalls) {
		t.Errorf("calls mismatch: got %v, want %v", calls, wantCalls)
	}
}
