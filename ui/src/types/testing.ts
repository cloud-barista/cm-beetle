export type TriageStatus = 'draft' | 'confirmed' | 'filed' | 'resolved' | 'dismissed';

export interface LineageNode {
  id: string;
  name: string;
  category: string;
  stage: string;
  schemaType?: string;
  schemaVersion?: string;
  sourceGroupId?: string;
  depth: number;
}

export interface LineageEdge {
  parentId: string;
  childId: string;
  relationType: string;
  metadata?: unknown;
}

export interface ArtifactLineageGraph {
  artifactId: string;
  sourceGroupId?: string;
  lineage?: {
    sourceGroupId?: string;
    sourceModelId?: string;
    planningModelId?: string;
    targetModelId?: string;
  };
  sourceArtifact?: { id: string; name: string } | null;
  planningArtifact?: { id: string; name: string } | null;
  targetArtifact?: { id: string; name: string } | null;
  groupArtifacts?: Array<{ id: string; name: string; stage?: string; category?: string }>;
  nodes?: LineageNode[];
  edges?: LineageEdge[];
}

export interface TestRun {
  runId: string;
  tier: string;
  modes: string;
  seed: number;
  beetleVersion?: string;
  status: string;
  configSnapshot?: unknown;
  startedAt: string;
  finishedAt?: string;
}

export interface TestCase {
  caseId: string;
  runId?: string;
  csp: string;
  region: string;
  zone?: string;
  diversityAxis: string;
  status: string;
  requestId?: string;
  inputArtifactId?: string;
  outputArtifactId?: string;
  subrequestSummary?: unknown;
  errorMessage?: string;
  replayCommand?: string;
  durationMs: number;
  orphanCount: number;
  createdAt?: string;
}

export interface TestRunCaseSummary {
  total: number;
  pass: number;
  fail: number;
  skipped: number;
  orphans: number;
}

export interface TestRunDetail {
  run: TestRun;
  cases: TestCase[];
  summary: TestRunCaseSummary;
}

export interface TestIssue {
  fingerprint: string;
  subsystem: string;
  category: string;
  triageStatus?: TriageStatus | string;
  title: string;
  issueMarkdown: string;
  affectedCsps?: string[];
  externalIssueUrl?: string;
  triageNote?: string;
  resolvedInVersion?: string;
  lastSeenVersion?: string;
  reopenedCount?: number;
  occurrenceCount?: number;
  caseIds?: string[];
  firstSeenAt?: string;
  lastSeenAt?: string;
}

export interface TestIssueDetail {
  issue: TestIssue;
  cases: TestCase[];
}

export interface UpdateTestIssueTriageReq {
  triageStatus: TriageStatus;
  externalIssueUrl?: string;
  triageNote?: string;
  resolvedInVersion?: string;
}

export interface ArchivedArtifactRecord {
  archiveId: string;
  artifactId: string;
  name: string;
  category: string;
  stage: string;
  schemaType?: string;
  schemaVersion?: string;
  maskingVersion: string;
  maskedPayload: unknown;
  lineageSnapshot?: {
    legacy?: Record<string, string>;
    edges?: LineageEdge[];
  };
  archivedAt: string;
}
