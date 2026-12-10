package artifact

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/cloud-barista/cm-beetle/pkg/postgres"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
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
	require.NoError(t, err)

	_, err = Create(CreateReq{
		Id:       "art-tgt-aws",
		Name:     "target-aws",
		Category: CategoryInfra,
		Stage:    StageTarget,
		ParentId: "art-src-dag",
		Payload:  json.RawMessage(`{"status":"recommended","targetCloud":{"csp":"aws","region":"ap-northeast-2"},"targetInfra":{"name":"aws-inf","nodeGroups":[]}}`),
	})
	require.NoError(t, err)

	_, err = Create(CreateReq{
		Id:       "art-tgt-gcp",
		Name:     "target-gcp",
		Category: CategoryInfra,
		Stage:    StageTarget,
		ParentId: "art-src-dag",
		Payload:  json.RawMessage(`{"status":"recommended","targetCloud":{"csp":"gcp","region":"asia-northeast3"},"targetInfra":{"name":"gcp-inf","nodeGroups":[]}}`),
	})
	require.NoError(t, err)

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
	require.NoError(t, err)

	graph, err := GetLineageGraph("art-src-dag")
	require.NoError(t, err)
	assert.Len(t, graph.Nodes, 4)
	assert.Len(t, graph.Edges, 3)

	// 2. Delete with masked archive and recreate same ID without PK conflict.
	require.NoError(t, Delete("art-sw-web"))
	_, err = Get("art-sw-web")
	require.Error(t, err)
	archives, err := ListArchivesWithContext(ctx, ArchiveFilter{ArtifactId: "art-sw-web"})
	require.NoError(t, err)
	require.Len(t, archives, 1)
	assert.Equal(t, "art-sw-web", archives[0].ArtifactId)
	var snap ArchiveLineageSnapshot
	require.NoError(t, json.Unmarshal(archives[0].LineageSnapshot, &snap))
	require.Len(t, snap.Edges, 1)
	assert.Equal(t, "art-tgt-aws", snap.Edges[0].ParentId)

	// Dangling parent must be rejected with ErrInvalidInput.
	_, err = Create(CreateReq{
		Id:       "art-dangling",
		Name:     "dangling",
		Category: CategoryInfra,
		Stage:    StageTarget,
		ParentId: "art-does-not-exist",
		Payload:  json.RawMessage(`{"status":"recommended"}`),
	})
	require.Error(t, err)
	assert.True(t, errors.Is(err, ErrInvalidInput))

	// Update with explicit relations must replace existing edges.
	_, err = Update("art-tgt-gcp", UpdateReq{
		Relations: []ArtifactRelation{{ParentId: "art-tgt-aws", RelationType: RelationDependsOn}},
	})
	require.NoError(t, err)
	gcpGraph, err := GetLineageGraph("art-tgt-gcp")
	require.NoError(t, err)
	hasReplacedEdge := false
	for _, e := range gcpGraph.Edges {
		if e.ChildId == "art-tgt-gcp" {
			assert.Equal(t, "art-tgt-aws", e.ParentId)
			assert.Equal(t, RelationDependsOn, e.RelationType)
			hasReplacedEdge = true
		}
	}
	assert.True(t, hasReplacedEdge)

	_, err = Create(CreateReq{
		Id:       "art-sw-web",
		Name:     "nginx-sw-v2",
		Category: CategorySoftware,
		Stage:    StageTarget,
		Payload:  json.RawMessage(`{"service":"nginx","port":443}`),
	})
	require.NoError(t, err)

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
	require.NoError(t, err)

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
	require.NoError(t, err)

	issues, err := ListTestIssues(ctx, TestIssueFilter{CSP: "gcp"})
	require.NoError(t, err)
	require.Len(t, issues, 1)
	assert.Equal(t, 2, issues[0].OccurrenceCount)
	assert.Equal(t, []string{"aws", "gcp"}, issues[0].AffectedCSPs)
	assert.Equal(t, "# Consolidated Issue (AWS, GCP)", issues[0].IssueMarkdown)

	runs, err := ListTestRuns(ctx, TestRunFilter{Tier: "dry-run"})
	require.NoError(t, err)
	assert.Len(t, runs, 2)
	assert.NotContains(t, string(runs[0].ConfigSnapshot), "secret-run-pw")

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
	require.NoError(t, err)
	issuesAfterResubmit, err := ListTestIssues(ctx, TestIssueFilter{CSP: "gcp"})
	require.NoError(t, err)
	require.Len(t, issuesAfterResubmit, 1)
	assert.Equal(t, 2, issuesAfterResubmit[0].OccurrenceCount)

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
	require.NoError(t, err)
	issuesAfterTriage, err := ListTestIssues(ctx, TestIssueFilter{CSP: "azure"})
	require.NoError(t, err)
	require.Len(t, issuesAfterTriage, 1)
	assert.Equal(t, 3, issuesAfterTriage[0].OccurrenceCount)
	assert.Equal(t, "Confirmed Triaged Title", issuesAfterTriage[0].Title)
	assert.Equal(t, "# Confirmed Triaged Body", issuesAfterTriage[0].IssueMarkdown)

	// 4. TestRunDetail, TestIssueDetail, UpdateTestIssueTriage, and auto-reopen on recurrence.
	runDetail, err := GetTestRunDetail(ctx, "run-001")
	require.NoError(t, err)
	assert.Equal(t, 1, runDetail.Summary.Total)
	assert.Equal(t, 1, runDetail.Summary.Fail)

	note := "fixed in PR #615"
	resolvedVer := "v0.6.8"
	updatedIssue, err := UpdateTestIssueTriage(ctx, "fp-tb-404", UpdateTestIssueTriageReq{
		TriageStatus:      "resolved",
		TriageNote:        &note,
		ResolvedInVersion: &resolvedVer,
	})
	require.NoError(t, err)
	assert.Equal(t, "resolved", updatedIssue.TriageStatus)
	assert.Equal(t, "v0.6.8", updatedIssue.ResolvedInVersion)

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
	require.NoError(t, err)

	issueDetail, err := GetTestIssueDetail(ctx, "fp-tb-404")
	require.NoError(t, err)
	assert.Equal(t, "confirmed", issueDetail.Issue.TriageStatus)
	assert.Equal(t, 1, issueDetail.Issue.ReopenedCount)
	assert.Equal(t, "v0.6.9", issueDetail.Issue.LastSeenVersion)
	assert.Len(t, issueDetail.Cases, 4)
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
	require.NoError(t, os.WriteFile(filepath.Join(dir, "art-legacy-1.json"), []byte(sample), 0600))

	repo := InitMemoryStore()
	ctx := context.Background()

	n1, err := repo.ImportLegacyDir(ctx, dir)
	require.NoError(t, err)
	assert.Equal(t, 1, n1)

	n2, err := repo.ImportLegacyDir(ctx, dir)
	require.NoError(t, err)
	assert.Equal(t, 0, n2)
}

func TestPostgresRepository_Integration(t *testing.T) {
	dsn := os.Getenv("BEETLE_TEST_POSTGRES_DSN")
	if dsn == "" {
		t.Skip("BEETLE_TEST_POSTGRES_DSN is not set")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pool, err := postgres.ConnectDSNWithRetry(ctx, dsn, 5, time.Second)
	require.NoError(t, err)
	defer pool.Close()

	require.NoError(t, postgres.ApplyMigrations(ctx, pool))

	repo, err := InitPostgresStore(pool)
	require.NoError(t, err)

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
	require.NoError(t, err)

	_, err = Create(CreateReq{
		Id:       "it-art-tgt",
		Name:     "it-target",
		Category: CategoryInfra,
		Stage:    StageTarget,
		ParentId: "it-art-src",
		Payload:  json.RawMessage(`{"status":"recommended","targetCloud":{"csp":"aws","region":"ap-northeast-2"},"targetInfra":{"name":"it-aws","nodeGroups":[]}}`),
	})
	require.NoError(t, err)

	graph, err := GetLineageGraph("it-art-src")
	require.NoError(t, err)
	assert.Len(t, graph.Nodes, 2)
	assert.Len(t, graph.Edges, 1)

	require.NoError(t, Delete("it-art-tgt"))

	var arcCount int
	require.NoError(t, pool.QueryRow(ctx, `SELECT COUNT(*) FROM artifact_archives WHERE artifact_id = 'it-art-tgt'`).Scan(&arcCount))
	assert.Equal(t, 1, arcCount)

	_, err = repo.RecordTestRun(ctx, RecordTestRunReq{
		Run: TestRun{RunId: "it-run-1", Tier: "dry-run", Modes: "vertical", Seed: 1, Status: "completed"},
		Cases: []TestCase{
			{CaseId: "it-case-1", CSP: "aws", Region: "ap-northeast-2", DiversityAxis: "vertical", Status: "fail"},
		},
		Issues: []TestIssue{
			{Fingerprint: "it-fp-1", Subsystem: "cm-beetle", Category: "code-bug", Title: "it bug", IssueMarkdown: "# It Bug", AffectedCSPs: []string{"aws"}, CaseIds: []string{"it-case-1"}},
		},
	})
	require.NoError(t, err)

	issues, err := ListTestIssues(ctx, TestIssueFilter{CSP: "aws"})
	require.NoError(t, err)
	assert.NotEmpty(t, issues)
}
