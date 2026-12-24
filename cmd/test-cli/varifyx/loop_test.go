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
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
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
						ReplayCommand: "go run ./cmd/test-cli/varifyx -modes vertical -seed 20261210 -replay run-20261210-010000/case-001",
					},
				},
			}))
		case r.Method == http.MethodPatch && r.URL.Path == "/beetle/testing/issues/sha256:abc123":
			patchCalled = true
			if err := json.NewDecoder(r.Body).Decode(&capturedTriage); err != nil {
				t.Fatalf("decode triage failed: %v", err)
			}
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
	if err != nil {
		t.Fatalf("NewBeetleClient failed: %v", err)
	}

	baseCfg := diversity.Config{
		Beetle: diversity.BeetleConfig{Endpoint: srv.URL, NamespaceID: "mig01"},
		Execution: diversity.ExecutionConfig{
			Tier:                diversity.TierDryRun,
			PollIntervalSeconds: 10,
			Budget:              diversity.BudgetConfig{MaxTotalCases: 5, MaxTotalVcpuPerCase: 16},
		},
		Scenarios: diversity.ScenariosConfig{
			Seed:  1,
			Modes: []string{"vertical"},
			Ranges: diversity.RangesConfig{
				Nodes:      diversity.RangeBound{Min: 1, Max: 2},
				VCPU:       diversity.RangeBound{Min: 1, Max: 4},
				MemoryGB:   diversity.RangeBound{Min: 2, Max: 8},
				RootDiskGB: diversity.RangeBound{Min: 20, Max: 50},
			},
		},
		Targets: []diversity.TargetConfig{
			{CSP: "aws", Regions: []string{"ap-northeast-2"}, Enabled: true},
		},
	}

	_, cases, err := BuildVerifyIssueCases(context.Background(), client, "sha256:abc123", baseCfg, nil)
	if err != nil {
		t.Fatalf("BuildVerifyIssueCases failed: %v", err)
	}
	if len(cases) != 1 {
		t.Fatalf("expected 1 case, got %d", len(cases))
	}
	if cases[0].CaseID != "case-001" {
		t.Errorf("expected CaseID case-001, got %q", cases[0].CaseID)
	}

	// Partial fail must not call PATCH.
	resolved, err := FinalizeVerifyIssue(context.Background(), client, "sha256:abc123", "verify-1", "v0.6.8", []CaseExecutionResult{
		{CaseID: "case-001", Status: "fail", OrphanCount: 0},
	})
	if err != nil {
		t.Fatalf("FinalizeVerifyIssue partial fail error: %v", err)
	}
	if resolved {
		t.Errorf("expected resolved=false on partial fail")
	}
	if patchCalled {
		t.Errorf("expected patchCalled=false on partial fail")
	}

	// All pass with zero orphans must mark resolved.
	resolved, err = FinalizeVerifyIssue(context.Background(), client, "sha256:abc123", "verify-2", "v0.6.8", []CaseExecutionResult{
		{CaseID: "case-001", Status: "pass", OrphanCount: 0},
	})
	if err != nil {
		t.Fatalf("FinalizeVerifyIssue all pass error: %v", err)
	}
	if !resolved {
		t.Errorf("expected resolved=true on all pass")
	}
	if !patchCalled {
		t.Errorf("expected patchCalled=true on all pass")
	}
	if capturedTriage.TriageStatus != "resolved" {
		t.Errorf("expected TriageStatus resolved, got %q", capturedTriage.TriageStatus)
	}
	if capturedTriage.ResolvedInVersion == nil {
		t.Fatalf("expected non-nil ResolvedInVersion")
	}
	if *capturedTriage.ResolvedInVersion != "v0.6.8" {
		t.Errorf("expected ResolvedInVersion v0.6.8, got %q", *capturedTriage.ResolvedInVersion)
	}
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
	if len(diff.NewFailures) != 1 {
		t.Fatalf("expected 1 NewFailure, got %d", len(diff.NewFailures))
	}
	if diff.NewFailures[0].CSP != "aws" {
		t.Errorf("expected NewFailures[0].CSP aws, got %q", diff.NewFailures[0].CSP)
	}
	if len(diff.FixedCases) != 1 {
		t.Fatalf("expected 1 FixedCase, got %d", len(diff.FixedCases))
	}
	if diff.FixedCases[0].CSP != "gcp" {
		t.Errorf("expected FixedCases[0].CSP gcp, got %q", diff.FixedCases[0].CSP)
	}
	if len(diff.PersistentFailures) != 1 {
		t.Fatalf("expected 1 PersistentFailure, got %d", len(diff.PersistentFailures))
	}
	if diff.PersistentFailures[0].CSP != "azure" {
		t.Errorf("expected PersistentFailures[0].CSP azure, got %q", diff.PersistentFailures[0].CSP)
	}
	if diff.PrevOrphans != 1 {
		t.Errorf("expected PrevOrphans 1, got %d", diff.PrevOrphans)
	}
	if diff.CurrOrphans != 2 {
		t.Errorf("expected CurrOrphans 2, got %d", diff.CurrOrphans)
	}
	if diff.OrphanDelta != 1 {
		t.Errorf("expected OrphanDelta 1, got %d", diff.OrphanDelta)
	}

	tmpDir := t.TempDir()
	reportPath, err := WriteRunDiffReport(tmpDir, diff)
	if err != nil {
		t.Fatalf("WriteRunDiffReport failed: %v", err)
	}
	if want := filepath.Join(tmpDir, "run-diff.md"); reportPath != want {
		t.Errorf("expected reportPath %q, got %q", want, reportPath)
	}

	raw, err := os.ReadFile(reportPath)
	if err != nil {
		t.Fatalf("ReadFile failed: %v", err)
	}
	content := string(raw)
	if !strings.Contains(content, "## New Failures (1)") {
		t.Errorf("expected report to contain New Failures header")
	}
	if !strings.Contains(content, "## Fixed Cases (1)") {
		t.Errorf("expected report to contain Fixed Cases header")
	}
	if !strings.Contains(content, "## Persistent Failures (1)") {
		t.Errorf("expected report to contain Persistent Failures header")
	}
	if !strings.Contains(content, "+1") {
		t.Errorf("expected report to contain +1")
	}
}
