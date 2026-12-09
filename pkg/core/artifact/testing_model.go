package artifact

import (
	"encoding/json"
	"time"
)

// Standard DAG lineage edge relation types across Infra, Software, and Data models.
const (
	RelationDerivedFrom = "derived_from"
	RelationHostedOn    = "hosted_on"
	RelationDependsOn   = "depends_on"
)

// ArtifactRelation describes a directed edge from a parent artifact to the current artifact.
type ArtifactRelation struct {
	ParentId     string          `json:"parentId" example:"art-src-01"`
	RelationType string          `json:"relationType,omitempty" enums:"derived_from,hosted_on,depends_on" example:"derived_from"`
	Metadata     json.RawMessage `json:"metadata,omitempty"`
}

// LineageNode represents a single artifact vertex in the DAG lineage graph.
type LineageNode struct {
	Id            string   `json:"id"`
	Name          string   `json:"name"`
	Category      Category `json:"category"`
	Stage         Stage    `json:"stage"`
	SchemaType    string   `json:"schemaType,omitempty"`
	SchemaVersion string   `json:"schemaVersion,omitempty"`
	SourceGroupId string   `json:"sourceGroupId,omitempty"`
	Depth         int      `json:"depth"`
}

// LineageEdge represents a directed relationship between two artifacts in the DAG lineage graph.
type LineageEdge struct {
	ParentId     string          `json:"parentId"`
	ChildId      string          `json:"childId"`
	RelationType string          `json:"relationType"`
	Metadata     json.RawMessage `json:"metadata,omitempty"`
}

// ArchivedArtifactRecord represents a sanitized artifact snapshot persisted upon deletion.
type ArchivedArtifactRecord struct {
	ArchiveId       string          `json:"archiveId"`
	ArtifactId      string          `json:"artifactId"`
	Name            string          `json:"name"`
	Category        Category        `json:"category"`
	Stage           Stage           `json:"stage"`
	SchemaType      string          `json:"schemaType,omitempty"`
	SchemaVersion   string          `json:"schemaVersion,omitempty"`
	MaskingVersion  string          `json:"maskingVersion"`
	MaskedPayload   json.RawMessage `json:"maskedPayload"`
	LineageSnapshot json.RawMessage `json:"lineageSnapshot,omitempty"`
	ArchivedAt      time.Time       `json:"archivedAt"`
}

// TestRun records a single execution of the diversity test runner.
type TestRun struct {
	RunId          string          `json:"runId" validate:"required" example:"run-20261209-1410"`
	Tier           string          `json:"tier" validate:"required" enums:"dry-run,live" example:"dry-run"`
	Modes          string          `json:"modes" example:"vertical,horizontal,random"`
	Seed           int64           `json:"seed" example:"20261209"`
	BeetleVersion  string          `json:"beetleVersion,omitempty" example:"v0.6.7"`
	Status         string          `json:"status" validate:"required" enums:"running,completed,aborted" example:"completed"`
	ConfigSnapshot json.RawMessage `json:"configSnapshot"`
	StartedAt      time.Time       `json:"startedAt"`
	FinishedAt     *time.Time      `json:"finishedAt,omitempty"`
}

// TestCase records one mutated scenario execution within a TestRun.
type TestCase struct {
	CaseId            string          `json:"caseId" validate:"required" example:"case-001"`
	RunId             string          `json:"runId,omitempty"`
	CSP               string          `json:"csp" validate:"required" example:"aws"`
	Region            string          `json:"region" validate:"required" example:"ap-northeast-2"`
	Zone              string          `json:"zone,omitempty" example:"ap-northeast-2a"`
	DiversityAxis     string          `json:"diversityAxis" example:"vertical"`
	Status            string          `json:"status" validate:"required" enums:"pass,fail,skipped" example:"fail"`
	RequestId         string          `json:"requestId,omitempty" example:"1791433816128745437"`
	InputArtifactId   string          `json:"inputArtifactId,omitempty"`
	OutputArtifactId  string          `json:"outputArtifactId,omitempty"`
	SubrequestSummary json.RawMessage `json:"subrequestSummary,omitempty"`
	ErrorMessage      string          `json:"errorMessage,omitempty"`
	ReplayCommand     string          `json:"replayCommand,omitempty"`
	DurationMs        int             `json:"durationMs"`
	OrphanCount       int             `json:"orphanCount"`
	CreatedAt         time.Time       `json:"createdAt,omitempty"`
}

// TestIssue represents a deduplicated 6W issue candidate keyed by failure fingerprint.
type TestIssue struct {
	Fingerprint      string    `json:"fingerprint" validate:"required"`
	Subsystem        string    `json:"subsystem" validate:"required" example:"cb-tumblebug"`
	Category         string    `json:"category" validate:"required" example:"code-bug"`
	TriageStatus     string    `json:"triageStatus,omitempty" enums:"draft,confirmed,filed,dismissed" example:"draft"`
	Title            string    `json:"title" validate:"required"`
	IssueMarkdown    string    `json:"issueMarkdown" validate:"required"`
	AffectedCSPs     []string  `json:"affectedCsps,omitempty"`
	ExternalIssueURL string    `json:"externalIssueUrl,omitempty"`
	OccurrenceCount  int       `json:"occurrenceCount,omitempty"`
	CaseIds          []string  `json:"caseIds,omitempty"`
	FirstSeenAt      time.Time `json:"firstSeenAt,omitempty"`
	LastSeenAt       time.Time `json:"lastSeenAt,omitempty"`
}

// RecordTestRunReq submits a test run, its cases, and deduplicated 6W issue drafts for storage.
type RecordTestRunReq struct {
	Run    TestRun     `json:"run" validate:"required"`
	Cases  []TestCase  `json:"cases"`
	Issues []TestIssue `json:"issues,omitempty"`
}

// RecordTestRunResp summarizes the persisted test run and issue UPSERT counts.
type RecordTestRunResp struct {
	RunId         string `json:"runId"`
	CasesStored   int    `json:"casesStored"`
	IssuesUpserted int   `json:"issuesUpserted"`
}

// TestRunFilter filters GET /beetle/testing/runs queries.
type TestRunFilter struct {
	Tier   string `json:"tier,omitempty"`
	Status string `json:"status,omitempty"`
	Limit  int    `json:"limit,omitempty"`
}

// TestIssueFilter filters GET /beetle/testing/issues queries.
type TestIssueFilter struct {
	Subsystem    string `json:"subsystem,omitempty"`
	Category     string `json:"category,omitempty"`
	TriageStatus string `json:"triageStatus,omitempty"`
	CSP          string `json:"csp,omitempty"`
	Limit        int    `json:"limit,omitempty"`
}
