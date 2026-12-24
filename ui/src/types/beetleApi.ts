import type { components, operations, paths } from './generated/beetle';

// Re-export generated OpenAPI contract types derived from api/swagger.yaml.
export type BeetlePaths = paths;
export type BeetleOperations = operations;
export type BeetleSchemas = components['schemas'];

// Commonly used schema aliases backed by the generated OpenAPI specification.
export type BeetleRawArtifact = BeetleSchemas['artifact.RawArtifact'];
export type BeetleCreateArtifactReq = BeetleSchemas['artifact.CreateReq'];
export type BeetleUpdateArtifactReq = BeetleSchemas['artifact.UpdateReq'];
export type BeetleArchivedArtifactRecord = BeetleSchemas['artifact.ArchivedArtifactRecord'];
export type BeetleLineageGraph = BeetleSchemas['artifact.LineageGraph'];
export type BeetleTestRun = BeetleSchemas['artifact.TestRun'];
export type BeetleTestRunDetail = BeetleSchemas['artifact.TestRunDetail'];
export type BeetleTestIssue = BeetleSchemas['artifact.TestIssue'];
export type BeetleTestIssueDetail = BeetleSchemas['artifact.TestIssueDetail'];
export type BeetleUpdateTestIssueTriageReq = BeetleSchemas['artifact.UpdateTestIssueTriageReq'];

export type BeetleCloudProperty = BeetleSchemas['cloudmodel.CloudProperty'];
export type BeetleRecommendedInfra = BeetleSchemas['cloudmodel.RecommendedInfra'];
export type BeetleCreateNodeGroupReq = BeetleSchemas['cloudmodel.CreateNodeGroupReq'];
export type BeetleInfraInfo = BeetleSchemas['cloudmodel.InfraInfo'];
export type BeetleNlbReq = BeetleSchemas['cloudmodel.NlbReq'];
export type BeetleNlbInfo = BeetleSchemas['cloudmodel.NLBInfo'];
export type BeetleDataDiskReq = BeetleSchemas['cloudmodel.DataDiskReq'];
export type BeetleDataDiskInfo = BeetleSchemas['cloudmodel.DataDiskInfo'];
export type BeetleDataDiskNodeReq = BeetleSchemas['cloudmodel.DataDiskNodeReq'];
export type BeetleDataDiskUpsizeReq = BeetleSchemas['cloudmodel.DataDiskUpsizeReq'];
export type BeetleSpecInfo = BeetleSchemas['cloudmodel.SpecInfo'];
export type BeetleImageInfo = BeetleSchemas['cloudmodel.ImageInfo'];

// Shared JSON object type for dynamic API envelopes and raw collector payloads.
export type JsonRecord = Record<string, unknown>;

// Extract a human-readable error message from Axios or standard Error values.
export function extractErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const rec = err as {
      message?: unknown;
      response?: { data?: { message?: unknown; error?: unknown } };
    };
    const respMsg = rec.response?.data?.message;
    if (typeof respMsg === 'string' && respMsg.trim()) return respMsg;
    const respErr = rec.response?.data?.error;
    if (typeof respErr === 'string' && respErr.trim()) return respErr;
    if (typeof rec.message === 'string' && rec.message.trim()) return rec.message;
  }
  return fallback;
}
