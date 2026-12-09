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
			{CSP: "aws", Regions: []string{"ap-northeast-2"}, Execute: true},
			{CSP: "azure", Regions: []string{"koreasouth"}, Execute: true},
		},
		Diversity: diversity.DiversityConfig{
			Enabled:     true,
			Modes:       []string{diversity.ModeVertical, diversity.ModeRandom},
			Seed:        20261209,
			RandomCases: 2,
			Bounds: diversity.BoundsConfig{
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
		Seed:          cfg.Diversity.Seed,
		Modes:         cfg.Diversity.Modes,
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

	summaryData, err := os.ReadFile(filepath.Join(runDir, "run-summary.md"))
	require.NoError(t, err)
	assert.Contains(t, string(summaryData), "# Varifier Run Summary")

	issueFiles, err := filepath.Glob(filepath.Join(runDir, "issues", "*.md"))
	require.NoError(t, err)
	require.NotEmpty(t, issueFiles)
	issueContent, err := os.ReadFile(issueFiles[0])
	require.NoError(t, err)
	assert.Contains(t, string(issueContent), "## 6W Summary")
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
