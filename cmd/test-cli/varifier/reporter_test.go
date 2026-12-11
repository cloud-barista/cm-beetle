package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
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
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestVarifier_EndToEndMockServer(t *testing.T) {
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
	require.NoError(t, err)

	runID := "run-e2e-mock"
	cases, err := diversity.GenerateCases(runID, cfg, nil)
	require.NoError(t, err)
	require.NotEmpty(t, cases)

	results := RunSuite(context.Background(), cfg, client, cases)
	issues := DeduplicateIssues(runID, "v0.6.7", results)
	require.NotEmpty(t, issues)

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
	require.NoError(t, err)

	rawData, err := os.ReadFile(filepath.Join(runDir, "run-data.json"))
	require.NoError(t, err)
	assert.NotContains(t, string(rawData), "leakpw123")
	assert.NotContains(t, string(rawData), "203.0.113.99")
	assert.Contains(t, string(rawData), `"fingerprint": "sha256:`)

	summaryData, err := os.ReadFile(filepath.Join(runDir, "run-summary.md"))
	require.NoError(t, err)
	assert.Contains(t, string(summaryData), "# Varifier Run Summary")

	issueFiles, err := filepath.Glob(filepath.Join(runDir, "issues", "*.md"))
	require.NoError(t, err)
	require.NotEmpty(t, issueFiles)
	issueContent, err := os.ReadFile(issueFiles[0])
	require.NoError(t, err)
	assert.Contains(t, string(issueContent), "## 5W1H Summary")
	assert.NotContains(t, string(issueContent), "gh issue create")
	assert.NotContains(t, string(issueContent), "203.0.113.99")

	recResp, err := client.RecordTestRun(context.Background(), BuildRecordTestRunReq(dataset))
	require.NoError(t, err)
	assert.Equal(t, runID, recResp.RunId)
	assert.Equal(t, len(cases), recResp.CasesStored)

	// Verify GET /beetle/testing/issues returns the persisted deduplicated issue.
	status, body, _, err := client.DoJSON(context.Background(), http.MethodGet, "/beetle/testing/issues", nil)
	require.NoError(t, err)
	assert.Equal(t, http.StatusOK, status)
	var listResp struct {
		Data []artifact.TestIssue `json:"data"`
	}
	require.NoError(t, json.Unmarshal(body, &listResp))
	require.NotEmpty(t, listResp.Data)
	assert.True(t, strings.HasPrefix(listResp.Data[0].Fingerprint, "sha256:"))
}

func TestVarifier_LivePipelineDispatchAndCleanup(t *testing.T) {
	seedA := buildCaseNameSeed("run-20261210-100000", "case-001")
	seedB := buildCaseNameSeed("run-20261210-100001", "case-001")
	assert.NotEqual(t, seedA, seedB)
	assert.LessOrEqual(t, len(seedA), 12)
	assert.True(t, strings.HasPrefix(seedA, "vr"))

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
	require.NoError(t, err)

	cfg := diversity.Config{
		Beetle: diversity.BeetleConfig{Endpoint: srv.URL, NamespaceID: "mig01"},
		Execution: diversity.ExecutionConfig{
			Tier: diversity.TierLive, AllowExpensiveLive: true, PollIntervalSeconds: 10,
		},
	}

	k8sRes := executeCase(context.Background(), cfg, client, diversity.GeneratedCase{
		CaseID: "case-001", RunID: "run-live-1", CSP: "aws", Region: "ap-northeast-2", Pipeline: diversity.PipelineK8s,
	})
	assert.Equal(t, "pass", k8sRes.Status)
	assert.Equal(t, 0, k8sRes.OrphanCount)

	nlbRes := executeCase(context.Background(), cfg, client, diversity.GeneratedCase{
		CaseID: "case-002", RunID: "run-live-1", CSP: "aws", Region: "ap-northeast-2", Pipeline: diversity.PipelineNLB,
	})
	assert.Equal(t, "pass", nlbRes.Status)
	assert.Equal(t, 0, nlbRes.OrphanCount)

	expectedK8sName := buildCaseNameSeed("run-live-1", "case-001") + "-div-k8s"
	expectedInfraSeed := buildCaseNameSeed("run-live-1", "case-002")
	expectedInfraName := expectedInfraSeed + "-myinfra"
	assert.Equal(t, []string{
		"POST k8sCluster",
		"DELETE k8sCluster " + expectedK8sName,
		"POST infra",
		"POST nlb " + expectedInfraName,
		"DELETE nlb " + expectedInfraSeed + "-web",
		"DELETE infra " + expectedInfraName,
	}, calls)
}

func TestVarifier_DryRunValidationAndFailureArtifactLinkage(t *testing.T) {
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
	require.NoError(t, err)
	assert.Equal(t, "v0.6.8", client.FetchBeetleVersion(context.Background()))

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
	assert.Equal(t, "fail", res.Status)
	assert.Contains(t, res.ErrorMessage, "validation failed: insufficient subnet count")
	assert.NotEmpty(t, res.InputArtifactID)
	assert.NotEmpty(t, res.OutputArtifactID)

	issues := DeduplicateIssues("run-val-1", "v0.6.8", []CaseExecutionResult{res})
	dataset := RunReportDataset{
		SchemaVersion: "v1", RunID: "run-val-1", Tier: diversity.TierDryRun, Seed: 1,
		BeetleVersion: "v0.6.8", Config: cfg, Results: []CaseExecutionResult{res}, Issues: issues,
	}
	_, err = client.RecordTestRun(context.Background(), BuildRecordTestRunReq(dataset))
	require.NoError(t, err)

	status, body, _, err := client.DoJSON(context.Background(), http.MethodGet, "/beetle/testing/runs/run-val-1", nil)
	require.NoError(t, err)
	assert.Equal(t, http.StatusOK, status)
	var detailResp struct {
		Data artifact.TestRunDetail `json:"data"`
	}
	require.NoError(t, json.Unmarshal(body, &detailResp))
	require.Len(t, detailResp.Data.Cases, 1)
	assert.Equal(t, res.InputArtifactID, detailResp.Data.Cases[0].InputArtifactId)
	assert.Equal(t, res.OutputArtifactID, detailResp.Data.Cases[0].OutputArtifactId)
}

func TestVarifier_DryRunRDBMSAndObjectStoragePipelines(t *testing.T) {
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
	require.NoError(t, err)
	cfg := diversity.Config{
		Beetle:    diversity.BeetleConfig{Endpoint: srv.URL, NamespaceID: "mig01"},
		Execution: diversity.ExecutionConfig{Tier: diversity.TierDryRun, ValidateInDryRun: true, PollIntervalSeconds: 10},
	}

	rdbmsRes := executeCase(context.Background(), cfg, client, diversity.GeneratedCase{
		CaseID: "case-001", RunID: "run-mw-1", CSP: "aws", Region: "ap-northeast-2", Pipeline: diversity.PipelineRDBMS,
		RDBMS: &rdbmsmodel.SourceRDBMS{SourceRDBMSInstances: []rdbmsmodel.SourceRDBMSProperty{{DisplayName: "db1"}}},
	})
	assert.Equal(t, "pass", rdbmsRes.Status)

	objRes := executeCase(context.Background(), cfg, client, diversity.GeneratedCase{
		CaseID: "case-002", RunID: "run-mw-1", CSP: "aws", Region: "ap-northeast-2", Pipeline: diversity.PipelineObjectStorage,
		ObjectStorage: &storagemodel.SourceObjectStorage{SourceObjectStorages: []storagemodel.SourceObjectStorageProperty{{BucketName: "b1"}}},
	})
	assert.Equal(t, "pass", objRes.Status)
	assert.Equal(t, []string{"POST rdbms", "POST rdbms/validate", "POST objectStorage"}, calls)
}
