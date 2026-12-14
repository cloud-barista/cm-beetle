package artifact

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/cloud-barista/cm-beetle/pkg/postgres"
)

func TestMemoryRepository_DAGArchiveAndTestingLoop(t *testing.T) {
	repo := InitMemoryStore()
	ctx := context.Background()

	// 1. Create source infra and branching targets + cross-domain software relation.
	_, err := Create(CreateReq{
		Id:            "art-src-dag",
		Name:          "source-infra",
		Category:      CategoryInfra,
		Stage:         StageSource,
		SourceGroupId: "sg-dag",
		Payload:       json.RawMessage(`{"nodes":[{"hostname":"n1","machineId":"m1"}]}`),
	})
	if err != nil {
		t.Fatalf("Create source failed: %v", err)
	}

	_, err = Create(CreateReq{
		Id:       "art-tgt-aws",
		Name:     "target-aws",
		Category: CategoryInfra,
		Stage:    StageTarget,
		ParentId: "art-src-dag",
		Payload:  json.RawMessage(`{"status":"recommended","targetCloud":{"csp":"aws","region":"ap-northeast-2"},"targetInfra":{"name":"aws-inf","nodeGroups":[]}}`),
	})
	if err != nil {
		t.Fatalf("Create aws target failed: %v", err)
	}

	_, err = Create(CreateReq{
		Id:       "art-tgt-gcp",
		Name:     "target-gcp",
		Category: CategoryInfra,
		Stage:    StageTarget,
		ParentId: "art-src-dag",
		Payload:  json.RawMessage(`{"status":"recommended","targetCloud":{"csp":"gcp","region":"asia-northeast3"},"targetInfra":{"name":"gcp-inf","nodeGroups":[]}}`),
	})
	if err != nil {
		t.Fatalf("Create gcp target failed: %v", err)
	}

	_, err = Create(CreateReq{
		Id:            "art-sw-web",
		Name:          "nginx-sw",
		Category:      CategorySoftware,
		Stage:         StageTarget,
		SourceGroupId: "sg-dag",
		Relations: []ArtifactRelation{
			{ParentId: "art-tgt-aws", RelationType: RelationHostedOn},
		},
		Payload: json.RawMessage(`{"service":"nginx","port":80}`),
	})
	if err != nil {
		t.Fatalf("Create software failed: %v", err)
	}

	graph, err := GetLineageGraph("art-src-dag")
	if err != nil {
		t.Fatalf("GetLineageGraph failed: %v", err)
	}
	if len(graph.Nodes) != 4 {
		t.Errorf("got %d graph nodes, want 4", len(graph.Nodes))
	}
	if len(graph.Edges) != 3 {
		t.Errorf("got %d graph edges, want 3", len(graph.Edges))
	}

	// 2. Delete with masked archive and recreate same ID without PK conflict.
	if err := Delete("art-sw-web"); err != nil {
		t.Fatalf("Delete failed: %v", err)
	}
	if _, err = Get("art-sw-web"); err == nil {
		t.Fatalf("expected error getting deleted artifact")
	}
	archives, err := ListArchivesWithContext(ctx, ArchiveFilter{ArtifactId: "art-sw-web"})
	if err != nil {
		t.Fatalf("ListArchivesWithContext failed: %v", err)
	}
	if len(archives) != 1 {
		t.Fatalf("got %d archives, want 1", len(archives))
	}
	if archives[0].ArtifactId != "art-sw-web" {
		t.Errorf("got ArtifactId %q, want %q", archives[0].ArtifactId, "art-sw-web")
	}
	var snap ArchiveLineageSnapshot
	if err := json.Unmarshal(archives[0].LineageSnapshot, &snap); err != nil {
		t.Fatalf("json.Unmarshal LineageSnapshot failed: %v", err)
	}
	if len(snap.Edges) != 1 {
		t.Fatalf("got %d snapshot edges, want 1", len(snap.Edges))
	}
	if snap.Edges[0].ParentId != "art-tgt-aws" {
		t.Errorf("got ParentId %q, want %q", snap.Edges[0].ParentId, "art-tgt-aws")
	}

	// Dangling parent must be rejected with ErrInvalidInput.
	_, err = Create(CreateReq{
		Id:       "art-dangling",
		Name:     "dangling",
		Category: CategoryInfra,
		Stage:    StageTarget,
		ParentId: "art-does-not-exist",
		Payload:  json.RawMessage(`{"status":"recommended"}`),
	})
	if err == nil {
		t.Fatalf("expected error for dangling parent")
	}
	if !errors.Is(err, ErrInvalidInput) {
		t.Errorf("got error %v, want ErrInvalidInput", err)
	}

	// Update with explicit relations must replace existing edges.
	_, err = Update("art-tgt-gcp", UpdateReq{
		Relations: []ArtifactRelation{{ParentId: "art-tgt-aws", RelationType: RelationDependsOn}},
	})
	if err != nil {
		t.Fatalf("Update failed: %v", err)
	}
	gcpGraph, err := GetLineageGraph("art-tgt-gcp")
	if err != nil {
		t.Fatalf("GetLineageGraph gcp failed: %v", err)
	}
	hasReplacedEdge := false
	for _, e := range gcpGraph.Edges {
		if e.ChildId == "art-tgt-gcp" {
			if e.ParentId != "art-tgt-aws" {
				t.Errorf("got ParentId %q, want %q", e.ParentId, "art-tgt-aws")
			}
			if e.RelationType != RelationDependsOn {
				t.Errorf("got RelationType %q, want %q", e.RelationType, RelationDependsOn)
			}
			hasReplacedEdge = true
		}
	}
	if !hasReplacedEdge {
		t.Errorf("expected replaced edge for art-tgt-gcp")
	}

	_, err = Create(CreateReq{
		Id:       "art-sw-web",
		Name:     "nginx-sw-v2",
		Category: CategorySoftware,
		Stage:    StageTarget,
		Payload:  json.RawMessage(`{"service":"nginx","port":443}`),
	})
	if err != nil {
		t.Fatalf("Create software v2 failed: %v", err)
	}

	// 3. TestRun + TestIssue UPSERT deduplication and masking.
	_, err = RecordTestRun(ctx, RecordTestRunReq{
		Run: TestRun{
			RunId:          "run-001",
			Tier:           "dry-run",
			Modes:          "vertical,horizontal",
			Seed:           42,
			Status:         "completed",
			ConfigSnapshot: json.RawMessage(`{"password":"secret-run-pw"}`),
		},
		Cases: []TestCase{
			{
				CaseId:            "case-aws-1",
				CSP:               "aws",
				Region:            "ap-northeast-2",
				DiversityAxis:     "vertical",
				Status:            "fail",
				SubrequestSummary: json.RawMessage(`{"publicIp":"198.51.100.7"}`),
				ErrorMessage:      "TB error with Bearer tok123",
			},
		},
		Issues: []TestIssue{
			{
				Fingerprint:   "fp-tb-404",
				Subsystem:     "cb-tumblebug",
				Category:      "code-bug",
				Title:         "404 on /spider/node",
				IssueMarkdown: "# Issue\nPublic IP 198.51.100.7",
				AffectedCSPs:  []string{"aws"},
				CaseIds:       []string{"case-aws-1"},
			},
		},
	})
	if err != nil {
		t.Fatalf("RecordTestRun run-001 failed: %v", err)
	}

	// Reoccurrence on GCP merges affected_csps and increments occurrence_count.
	_, err = RecordTestRun(ctx, RecordTestRunReq{
		Run: TestRun{
			RunId:  "run-002",
			Tier:   "dry-run",
			Modes:  "horizontal",
			Seed:   43,
			Status: "completed",
		},
		Cases: []TestCase{
			{CaseId: "case-gcp-1", CSP: "gcp", Region: "asia-northeast3", DiversityAxis: "horizontal", Status: "fail"},
		},
		Issues: []TestIssue{
			{
				Fingerprint:   "fp-tb-404",
				Subsystem:     "cb-tumblebug",
				Category:      "code-bug",
				Title:         "404 on /spider/node (updated)",
				IssueMarkdown: "# Consolidated Issue (AWS, GCP)",
				AffectedCSPs:  []string{"gcp"},
				CaseIds:       []string{"case-gcp-1"},
			},
		},
	})
	if err != nil {
		t.Fatalf("RecordTestRun run-002 failed: %v", err)
	}

	issues, err := ListTestIssues(ctx, TestIssueFilter{CSP: "gcp"})
	if err != nil {
		t.Fatalf("ListTestIssues failed: %v", err)
	}
	if len(issues) != 1 {
		t.Fatalf("got %d issues, want 1", len(issues))
	}
	if issues[0].OccurrenceCount != 2 {
		t.Errorf("got OccurrenceCount %d, want 2", issues[0].OccurrenceCount)
	}
	if !reflect.DeepEqual(issues[0].AffectedCSPs, []string{"aws", "gcp"}) {
		t.Errorf("got AffectedCSPs %v, want %v", issues[0].AffectedCSPs, []string{"aws", "gcp"})
	}
	if issues[0].IssueMarkdown != "# Consolidated Issue (AWS, GCP)" {
		t.Errorf("got IssueMarkdown %q, want %q", issues[0].IssueMarkdown, "# Consolidated Issue (AWS, GCP)")
	}

	runs, err := ListTestRuns(ctx, TestRunFilter{Tier: "dry-run"})
	if err != nil {
		t.Fatalf("ListTestRuns failed: %v", err)
	}
	if len(runs) != 2 {
		t.Errorf("got %d runs, want 2", len(runs))
	}
	if strings.Contains(string(runs[0].ConfigSnapshot), "secret-run-pw") {
		t.Errorf("ConfigSnapshot should not contain plaintext secret")
	}

	// Re-submitting the exact same run must keep occurrence_count idempotent.
	_, err = RecordTestRun(ctx, RecordTestRunReq{
		Run: TestRun{RunId: "run-002", Tier: "dry-run", Modes: "horizontal", Seed: 43, Status: "completed"},
		Cases: []TestCase{
			{CaseId: "case-gcp-1", CSP: "gcp", Region: "asia-northeast3", DiversityAxis: "horizontal", Status: "fail"},
		},
		Issues: []TestIssue{
			{
				Fingerprint:   "fp-tb-404",
				Subsystem:     "cb-tumblebug",
				Category:      "code-bug",
				Title:         "404 on /spider/node (updated)",
				IssueMarkdown: "# Consolidated Issue (AWS, GCP)",
				AffectedCSPs:  []string{"gcp"},
				CaseIds:       []string{"case-gcp-1"},
			},
		},
	})
	if err != nil {
		t.Fatalf("RecordTestRun resubmit failed: %v", err)
	}
	issuesAfterResubmit, err := ListTestIssues(ctx, TestIssueFilter{CSP: "gcp"})
	if err != nil {
		t.Fatalf("ListTestIssues after resubmit failed: %v", err)
	}
	if len(issuesAfterResubmit) != 1 {
		t.Fatalf("got %d issues, want 1", len(issuesAfterResubmit))
	}
	if issuesAfterResubmit[0].OccurrenceCount != 2 {
		t.Errorf("got OccurrenceCount %d, want 2", issuesAfterResubmit[0].OccurrenceCount)
	}

	// Triaged (confirmed) issue title and markdown must not be overwritten by new draft runs.
	repo.mu.Lock()
	triaged := repo.testIssues["fp-tb-404"]
	triaged.TriageStatus = "confirmed"
	triaged.Title = "Confirmed Triaged Title"
	triaged.IssueMarkdown = "# Confirmed Triaged Body"
	repo.testIssues["fp-tb-404"] = triaged
	repo.mu.Unlock()

	_, err = RecordTestRun(ctx, RecordTestRunReq{
		Run: TestRun{RunId: "run-003", Tier: "dry-run", Modes: "random", Seed: 44, Status: "completed"},
		Cases: []TestCase{
			{CaseId: "case-azure-1", CSP: "azure", Region: "koreasouth", DiversityAxis: "random", Status: "fail"},
		},
		Issues: []TestIssue{
			{
				Fingerprint:   "fp-tb-404",
				Subsystem:     "cb-tumblebug",
				Category:      "code-bug",
				Title:         "Draft Overwrite Attempt",
				IssueMarkdown: "# Draft Overwrite Body",
				AffectedCSPs:  []string{"azure"},
				CaseIds:       []string{"case-azure-1"},
			},
		},
	})
	if err != nil {
		t.Fatalf("RecordTestRun run-003 failed: %v", err)
	}
	issuesAfterTriage, err := ListTestIssues(ctx, TestIssueFilter{CSP: "azure"})
	if err != nil {
		t.Fatalf("ListTestIssues azure failed: %v", err)
	}
	if len(issuesAfterTriage) != 1 {
		t.Fatalf("got %d issues, want 1", len(issuesAfterTriage))
	}
	if issuesAfterTriage[0].OccurrenceCount != 3 {
		t.Errorf("got OccurrenceCount %d, want 3", issuesAfterTriage[0].OccurrenceCount)
	}
	if issuesAfterTriage[0].Title != "Confirmed Triaged Title" {
		t.Errorf("got Title %q, want %q", issuesAfterTriage[0].Title, "Confirmed Triaged Title")
	}
	if issuesAfterTriage[0].IssueMarkdown != "# Confirmed Triaged Body" {
		t.Errorf("got IssueMarkdown %q, want %q", issuesAfterTriage[0].IssueMarkdown, "# Confirmed Triaged Body")
	}

	// 4. TestRunDetail, TestIssueDetail, UpdateTestIssueTriage, and auto-reopen on recurrence.
	runDetail, err := GetTestRunDetail(ctx, "run-001")
	if err != nil {
		t.Fatalf("GetTestRunDetail failed: %v", err)
	}
	if runDetail.Summary.Total != 1 {
		t.Errorf("got Total %d, want 1", runDetail.Summary.Total)
	}
	if runDetail.Summary.Fail != 1 {
		t.Errorf("got Fail %d, want 1", runDetail.Summary.Fail)
	}

	note := "fixed in PR #615"
	resolvedVer := "v0.6.8"
	updatedIssue, err := UpdateTestIssueTriage(ctx, "fp-tb-404", UpdateTestIssueTriageReq{
		TriageStatus:      "resolved",
		TriageNote:        &note,
		ResolvedInVersion: &resolvedVer,
	})
	if err != nil {
		t.Fatalf("UpdateTestIssueTriage failed: %v", err)
	}
	if updatedIssue.TriageStatus != "resolved" {
		t.Errorf("got TriageStatus %q, want %q", updatedIssue.TriageStatus, "resolved")
	}
	if updatedIssue.ResolvedInVersion != "v0.6.8" {
		t.Errorf("got ResolvedInVersion %q, want %q", updatedIssue.ResolvedInVersion, "v0.6.8")
	}

	// Recurrence of a resolved issue must automatically reopen it to confirmed and increment ReopenedCount.
	_, err = RecordTestRun(ctx, RecordTestRunReq{
		Run: TestRun{RunId: "run-004", Tier: "dry-run", Modes: "vertical", Seed: 45, BeetleVersion: "v0.6.9", Status: "completed"},
		Cases: []TestCase{
			{CaseId: "case-nhn-1", CSP: "nhn", Region: "kr1", DiversityAxis: "vertical", Status: "fail"},
		},
		Issues: []TestIssue{
			{
				Fingerprint:   "fp-tb-404",
				Subsystem:     "cb-tumblebug",
				Category:      "code-bug",
				Title:         "Reopened Draft Title",
				IssueMarkdown: "# Reopened Draft",
				AffectedCSPs:  []string{"nhn"},
				CaseIds:       []string{"case-nhn-1"},
			},
		},
	})
	if err != nil {
		t.Fatalf("RecordTestRun run-004 failed: %v", err)
	}

	issueDetail, err := GetTestIssueDetail(ctx, "fp-tb-404")
	if err != nil {
		t.Fatalf("GetTestIssueDetail failed: %v", err)
	}
	if issueDetail.Issue.TriageStatus != "confirmed" {
		t.Errorf("got TriageStatus %q, want %q", issueDetail.Issue.TriageStatus, "confirmed")
	}
	if issueDetail.Issue.ReopenedCount != 1 {
		t.Errorf("got ReopenedCount %d, want 1", issueDetail.Issue.ReopenedCount)
	}
	if issueDetail.Issue.LastSeenVersion != "v0.6.9" {
		t.Errorf("got LastSeenVersion %q, want %q", issueDetail.Issue.LastSeenVersion, "v0.6.9")
	}
	if len(issueDetail.Cases) != 4 {
		t.Errorf("got %d cases, want 4", len(issueDetail.Cases))
	}
}

func TestMemoryRepository_ImportLegacyDirIdempotent(t *testing.T) {
	dir := t.TempDir()
	sample := `{
		"id": "art-legacy-1",
		"name": "legacy-node",
		"category": "infra",
		"stage": "source",
		"payload": {"nodes":[{"hostname":"h1","machineId":"m1"}]}
	}`
	if err := os.WriteFile(filepath.Join(dir, "art-legacy-1.json"), []byte(sample), 0600); err != nil {
		t.Fatalf("os.WriteFile failed: %v", err)
	}

	repo := InitMemoryStore()
	ctx := context.Background()

	n1, err := repo.ImportLegacyDir(ctx, dir)
	if err != nil {
		t.Fatalf("ImportLegacyDir 1 failed: %v", err)
	}
	if n1 != 1 {
		t.Errorf("got n1=%d, want 1", n1)
	}

	n2, err := repo.ImportLegacyDir(ctx, dir)
	if err != nil {
		t.Fatalf("ImportLegacyDir 2 failed: %v", err)
	}
	if n2 != 0 {
		t.Errorf("got n2=%d, want 0", n2)
	}
}

func TestPostgresRepository_Integration(t *testing.T) {
	dsn := os.Getenv("BEETLE_TEST_POSTGRES_DSN")
	if dsn == "" {
		t.Skip("BEETLE_TEST_POSTGRES_DSN is not set")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pool, err := postgres.ConnectDSNWithRetry(ctx, dsn, 5, time.Second)
	if err != nil {
		t.Fatalf("ConnectDSNWithRetry failed: %v", err)
	}
	defer pool.Close()

	if err := postgres.ApplyMigrations(ctx, pool); err != nil {
		t.Fatalf("ApplyMigrations failed: %v", err)
	}

	repo, err := InitPostgresStore(pool)
	if err != nil {
		t.Fatalf("InitPostgresStore failed: %v", err)
	}

	// Clean up test rows before/after test.
	_, _ = pool.Exec(ctx, `DELETE FROM test_runs WHERE run_id LIKE 'it-run-%'`)
	_, _ = pool.Exec(ctx, `DELETE FROM test_issues WHERE fingerprint = 'it-fp-1'`)
	_, _ = pool.Exec(ctx, `DELETE FROM artifact_archives WHERE artifact_id LIKE 'it-art-%'`)
	_, _ = pool.Exec(ctx, `DELETE FROM artifacts WHERE id LIKE 'it-art-%'`)

	_, err = Create(CreateReq{
		Id:            "it-art-src",
		Name:          "it-source",
		Category:      CategoryInfra,
		Stage:         StageSource,
		SourceGroupId: "it-sg",
		Payload:       json.RawMessage(`{"nodes":[{"hostname":"it-1","machineId":"it-m1"}]}`),
	})
	if err != nil {
		t.Fatalf("Create it-art-src failed: %v", err)
	}

	_, err = Create(CreateReq{
		Id:       "it-art-tgt",
		Name:     "it-target",
		Category: CategoryInfra,
		Stage:    StageTarget,
		ParentId: "it-art-src",
		Payload:  json.RawMessage(`{"status":"recommended","targetCloud":{"csp":"aws","region":"ap-northeast-2"},"targetInfra":{"name":"it-aws","nodeGroups":[]}}`),
	})
	if err != nil {
		t.Fatalf("Create it-art-tgt failed: %v", err)
	}

	graph, err := GetLineageGraph("it-art-src")
	if err != nil {
		t.Fatalf("GetLineageGraph failed: %v", err)
	}
	if len(graph.Nodes) != 2 {
		t.Errorf("got %d graph nodes, want 2", len(graph.Nodes))
	}
	if len(graph.Edges) != 1 {
		t.Errorf("got %d graph edges, want 1", len(graph.Edges))
	}

	if err := Delete("it-art-tgt"); err != nil {
		t.Fatalf("Delete it-art-tgt failed: %v", err)
	}

	var arcCount int
	if err := pool.QueryRow(ctx, `SELECT COUNT(*) FROM artifact_archives WHERE artifact_id = 'it-art-tgt'`).Scan(&arcCount); err != nil {
		t.Fatalf("QueryRow artifact_archives failed: %v", err)
	}
	if arcCount != 1 {
		t.Errorf("got arcCount=%d, want 1", arcCount)
	}

	_, err = repo.RecordTestRun(ctx, RecordTestRunReq{
		Run: TestRun{RunId: "it-run-1", Tier: "dry-run", Modes: "vertical", Seed: 1, Status: "completed"},
		Cases: []TestCase{
			{CaseId: "it-case-1", CSP: "aws", Region: "ap-northeast-2", DiversityAxis: "vertical", Status: "fail"},
		},
		Issues: []TestIssue{
			{Fingerprint: "it-fp-1", Subsystem: "cm-beetle", Category: "code-bug", Title: "it bug", IssueMarkdown: "# It Bug", AffectedCSPs: []string{"aws"}, CaseIds: []string{"it-case-1"}},
		},
	})
	if err != nil {
		t.Fatalf("RecordTestRun it-run-1 failed: %v", err)
	}

	issues, err := ListTestIssues(ctx, TestIssueFilter{CSP: "aws"})
	if err != nil {
		t.Fatalf("ListTestIssues failed: %v", err)
	}
	if len(issues) == 0 {
		t.Errorf("expected non-empty issues")
	}
}
