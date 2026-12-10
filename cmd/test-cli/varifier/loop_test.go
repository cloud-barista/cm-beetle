package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/cloud-barista/cm-beetle/cmd/test-cli/internal/diversity"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestBuildAndFinalizeVerifyIssue_AllPassAndPartialFail(t *testing.T) {
	var patchCalled bool
	var capturedTriage artifact.UpdateTestIssueTriageReq

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/beetle/testing/issues/sha256:abc123":
			_ = json.NewEncoder(w).Encode(model.SuccessResponse(artifact.TestIssueDetail{
				Issue: artifact.TestIssue{
					Fingerprint:  "sha256:abc123",
					Subsystem:    "cm-beetle",
					Category:     "code-bug",
					TriageStatus: "confirmed",
					Title:        "[Draft][cm-beetle] sample error",
				},
				Cases: []artifact.TestCase{
					{
						CaseId:        "run-20261210-010000-case-001",
						RunId:         "run-20261210-010000",
						CSP:           "aws",
						Region:        "ap-northeast-2",
						Status:        "fail",
						ReplayCommand: "go run ./cmd/test-cli/varifier -seed 20261210 -replay run-20261210-010000/case-001",
					},
				},
			}))
		case r.Method == http.MethodPatch && r.URL.Path == "/beetle/testing/issues/sha256:abc123":
			patchCalled = true
			require.NoError(t, json.NewDecoder(r.Body).Decode(&capturedTriage))
			_ = json.NewEncoder(w).Encode(model.SuccessResponse(artifact.TestIssue{
				Fingerprint:  "sha256:abc123",
				TriageStatus: capturedTriage.TriageStatus,
			}))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	client, err := NewBeetleClient(srv.URL, "", 10)
	require.NoError(t, err)

	baseCfg := diversity.Config{
		Beetle: diversity.BeetleConfig{Endpoint: srv.URL, NamespaceID: "mig01"},
		Execution: diversity.ExecutionConfig{
			Tier:                diversity.TierDryRun,
			PollIntervalSeconds: 10,
			Budget:              diversity.BudgetConfig{MaxTotalCases: 5, MaxTotalVcpuPerCase: 16},
		},
		Diversity: diversity.DiversityConfig{
			Enabled: true,
			Seed:    1,
			Modes:   []string{"vertical"},
			Bounds: diversity.BoundsConfig{
				Nodes:      diversity.RangeBound{Min: 1, Max: 2},
				VCPU:       diversity.RangeBound{Min: 1, Max: 4},
				MemoryGB:   diversity.RangeBound{Min: 2, Max: 8},
				RootDiskGB: diversity.RangeBound{Min: 20, Max: 50},
			},
		},
		Targets: []diversity.TargetConfig{
			{CSP: "aws", Regions: []string{"ap-northeast-2"}, Execute: true},
		},
	}

	_, cases, err := BuildVerifyIssueCases(context.Background(), client, "sha256:abc123", baseCfg, nil)
	require.NoError(t, err)
	require.Len(t, cases, 1)
	assert.Equal(t, "case-001", cases[0].CaseID)

	// Partial fail must not call PATCH.
	resolved, err := FinalizeVerifyIssue(context.Background(), client, "sha256:abc123", "verify-1", "v0.6.8", []CaseExecutionResult{
		{CaseID: "case-001", Status: "fail", OrphanCount: 0},
	})
	require.NoError(t, err)
	assert.False(t, resolved)
	assert.False(t, patchCalled)

	// All pass with zero orphans must mark resolved.
	resolved, err = FinalizeVerifyIssue(context.Background(), client, "sha256:abc123", "verify-2", "v0.6.8", []CaseExecutionResult{
		{CaseID: "case-001", Status: "pass", OrphanCount: 0},
	})
	require.NoError(t, err)
	assert.True(t, resolved)
	assert.True(t, patchCalled)
	assert.Equal(t, "resolved", capturedTriage.TriageStatus)
	require.NotNil(t, capturedTriage.ResolvedInVersion)
	assert.Equal(t, "v0.6.8", *capturedTriage.ResolvedInVersion)
}

func TestComputeRunDiffAndWriteReport(t *testing.T) {
	prev := []CaseDiffRecord{
		{CaseID: "case-001", CSP: "aws", Region: "ap-northeast-2", Axis: "vertical", Pipeline: "infra", Status: "pass", OrphanCount: 0},
		{CaseID: "case-002", CSP: "gcp", Region: "asia-northeast3", Axis: "horizontal", Pipeline: "infra", Status: "fail", OrphanCount: 1, ErrorMessage: "old bug"},
		{CaseID: "case-003", CSP: "azure", Region: "koreasouth", Axis: "random", Pipeline: "infra", Status: "fail", OrphanCount: 0, ErrorMessage: "still failing"},
	}
	curr := []CaseExecutionResult{
		{CaseID: "case-001", CSP: "aws", Region: "ap-northeast-2", Axis: "vertical", Pipeline: "infra", Status: "fail", OrphanCount: 2, ErrorMessage: "new regression"},
		{CaseID: "case-002", CSP: "gcp", Region: "asia-northeast3", Axis: "horizontal", Pipeline: "infra", Status: "pass", OrphanCount: 0},
		{CaseID: "case-003", CSP: "azure", Region: "koreasouth", Axis: "random", Pipeline: "infra", Status: "fail", OrphanCount: 0, ErrorMessage: "still failing", ExecutedAt: time.Now().UTC()},
	}

	diff := ComputeRunDiff("run-prev", "run-curr", prev, curr)
	require.Len(t, diff.NewFailures, 1)
	assert.Equal(t, "aws", diff.NewFailures[0].CSP)
	require.Len(t, diff.FixedCases, 1)
	assert.Equal(t, "gcp", diff.FixedCases[0].CSP)
	require.Len(t, diff.PersistentFailures, 1)
	assert.Equal(t, "azure", diff.PersistentFailures[0].CSP)
	assert.Equal(t, 1, diff.PrevOrphans)
	assert.Equal(t, 2, diff.CurrOrphans)
	assert.Equal(t, 1, diff.OrphanDelta)

	tmpDir := t.TempDir()
	reportPath, err := WriteRunDiffReport(tmpDir, diff)
	require.NoError(t, err)
	assert.Equal(t, filepath.Join(tmpDir, "run-diff.md"), reportPath)

	raw, err := os.ReadFile(reportPath)
	require.NoError(t, err)
	content := string(raw)
	assert.Contains(t, content, "## New Failures (1)")
	assert.Contains(t, content, "## Fixed Cases (1)")
	assert.Contains(t, content, "## Persistent Failures (1)")
	assert.Contains(t, content, "+1")
}
