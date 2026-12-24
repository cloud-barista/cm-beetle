import {
  StorageSourceModelEnvelope,
  StorageTargetModelEnvelope,
} from '@/api/client';
import { ObjectStorageJobCard } from '@/store/migrationStore';
import sampleStorageRequest from '../../../data/sampleSourceObjectStorage.json';
import sampleTargetObjectStorage from '../../../data/sampleTargetObjectStorage.json';
import {
  AccessFrequency,
  ArtifactSourceBucket,
  CorsRuleItem,
  CspOption,
  CspSupportEntry,
  MigrationTargetBucketPayload,
  ScannedBucketRecord,
  SourceBucket,
  StorageObjectItem,
  TargetStorageItem,
  TumblebugRegionCandidate,
} from './storageTypes';

export const ALL_SUPPORTED_CSPS: CspOption[] = [
  { id: 'aws', name: 'AWS (Amazon Web Services)' },
  { id: 'azure', name: 'Azure (Microsoft Azure)' },
  { id: 'gcp', name: 'GCP (Google Cloud Platform)' },
  { id: 'alibaba', name: 'Alibaba Cloud' },
  { id: 'tencent', name: 'Tencent Cloud' },
  { id: 'ibm', name: 'IBM Cloud' },
  { id: 'ncp', name: 'NCP (Naver Cloud Platform)' },
  { id: 'nhn', name: 'NHN Cloud' },
  { id: 'kt', name: 'KT Cloud' },
  { id: 'openstack', name: 'OpenStack' },
];

export const CSP_REGIONS_MAP: Record<string, CspOption[]> = {
  aws: [
    { id: 'ap-northeast-2', name: 'ap-northeast-2 (Seoul)' },
    { id: 'ap-northeast-1', name: 'ap-northeast-1 (Tokyo)' },
    { id: 'us-east-1', name: 'us-east-1 (N. Virginia)' },
    { id: 'us-west-2', name: 'us-west-2 (Oregon)' },
    { id: 'eu-west-1', name: 'eu-west-1 (Ireland)' },
  ],
  azure: [
    { id: 'koreacentral', name: 'koreacentral (Seoul)' },
    { id: 'eastus', name: 'eastus (East US)' },
    { id: 'westeurope', name: 'westeurope (West Europe)' },
  ],
  gcp: [
    { id: 'asia-northeast3', name: 'asia-northeast3 (Seoul)' },
    { id: 'us-central1', name: 'us-central1 (Iowa)' },
    { id: 'europe-west3', name: 'europe-west3 (Frankfurt)' },
  ],
  alibaba: [
    { id: 'ap-northeast-1', name: 'ap-northeast-1 (Tokyo)' },
    { id: 'ap-southeast-1', name: 'ap-southeast-1 (Singapore)' },
    { id: 'us-east-1', name: 'us-east-1 (Virginia)' },
  ],
  tencent: [
    { id: 'ap-seoul', name: 'ap-seoul (Seoul)' },
    { id: 'ap-guangzhou', name: 'ap-guangzhou (Guangzhou)' },
    { id: 'na-siliconvalley', name: 'na-siliconvalley (Silicon Valley)' },
  ],
  ibm: [
    { id: 'us-south-1', name: 'us-south-1 (Dallas)' },
    { id: 'us-east-1', name: 'us-east-1 (Washington DC)' },
  ],
  ncp: [
    { id: 'kr-1', name: 'kr-1 (Seoul)' },
    { id: 'kr-2', name: 'kr-2 (Cheongju)' },
    { id: 'sg-1', name: 'sg-1 (Singapore)' },
  ],
  nhn: [
    { id: 'kr1', name: 'kr1 (Pangyo)' },
    { id: 'kr2', name: 'kr2 (Gwangju)' },
  ],
  kt: [
    { id: 'kr-1', name: 'kr-1 (Seoul)' },
    { id: 'kr-2', name: 'kr-2 (Cheonan)' },
  ],
  openstack: [{ id: 'default', name: 'default (Default)' }],
};

export const HTTP_METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'HEAD', 'OPTIONS'];

export const DEFAULT_CSP_SUPPORT_MAP: Record<string, CspSupportEntry> = {
  aws: { cors: true, presignedUrl: true, versioning: true },
  gcp: { cors: true, presignedUrl: true, versioning: true },
  azure: { cors: true, presignedUrl: true, versioning: true },
  alibaba: { cors: true, presignedUrl: true, versioning: true },
  tencent: { cors: true, presignedUrl: true, versioning: true },
  ibm: { cors: true, presignedUrl: true, versioning: false },
  ncp: { cors: true, presignedUrl: false, versioning: false },
  nhn: { cors: true, presignedUrl: false, versioning: false },
  kt: { cors: false, presignedUrl: false, versioning: false },
  openstack: { cors: false, presignedUrl: true, versioning: false },
};

export const DEFAULT_SAMPLE_OBJECTS: StorageObjectItem[] = [
  { key: 'documents/2026/Q1_Report.pdf', sizeBytes: 2457600, lastModified: '2026-07-28 14:20:00' },
  { key: 'documents/2026/Q2_Draft.docx', sizeBytes: 1048576, lastModified: '2026-07-28 15:10:00' },
  { key: 'photos/uploads/banner_hero.png', sizeBytes: 4194304, lastModified: '2026-07-27 09:30:00' },
  { key: 'photos/uploads/logo_dark.svg', sizeBytes: 524288, lastModified: '2026-07-27 10:15:00' },
  { key: 'backup/db_dump_20260728.tar.gz', sizeBytes: 1073741824, lastModified: '2026-07-28 02:00:00' },
  { key: 'README.md', sizeBytes: 4096, lastModified: '2026-07-20 11:00:00' },
];

export const DRAFT_STORAGE_SOURCE_ID = '__draft_source_storage__';
export const DRAFT_STORAGE_PLANNING_ID = '__draft_planning_storage__';
export const DRAFT_STORAGE_TARGET_ID = '__draft_target_storage__';

export function normalizeAccessFrequency(val: unknown): AccessFrequency {
  if (val === 'infrequent' || val === 'archive') return val;
  return 'frequent';
}

function toStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is string => typeof item === 'string');
}

export function normalizeCorsRules(val: unknown): CorsRuleItem[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      allowedOrigin: toStringArray(item.allowedOrigin),
      allowedMethod: toStringArray(item.allowedMethod),
      allowedHeader: toStringArray(item.allowedHeader),
      exposeHeader: toStringArray(item.exposeHeader),
      maxAgeSeconds: Math.max(0, Math.round(Number(item.maxAgeSeconds) || 3600)),
    }));
}

export function normalizeStringRecord(val: unknown): Record<string, string> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return {};
  const result: Record<string, string> = {};
  Object.entries(val as Record<string, unknown>).forEach(([k, v]) => {
    if (typeof v === 'string') result[k] = v;
  });
  return result;
}

function normalizeStorageObjects(val: unknown): StorageObjectItem[] | undefined {
  if (!Array.isArray(val)) return undefined;
  return val
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && typeof item.key === 'string')
    .map((item) => ({
      key: String(item.key),
      sizeBytes: typeof item.sizeBytes === 'number' ? item.sizeBytes : undefined,
      lastModified: typeof item.lastModified === 'string' ? item.lastModified : undefined,
    }));
}

export function normalizeScannedBucket(val: unknown): ScannedBucketRecord {
  if (!val || typeof val !== 'object') return {};
  const raw = val as Record<string, unknown>;
  return {
    bucketName: typeof raw.bucketName === 'string' ? raw.bucketName : undefined,
    totalSizeBytes: typeof raw.totalSizeBytes === 'number' ? raw.totalSizeBytes : undefined,
    sizeBytes: typeof raw.sizeBytes === 'number' ? raw.sizeBytes : undefined,
    objectCount: typeof raw.objectCount === 'number' ? raw.objectCount : undefined,
    count: typeof raw.count === 'number' ? raw.count : undefined,
    accessFrequency: raw.accessFrequency ? normalizeAccessFrequency(raw.accessFrequency) : undefined,
    versioningEnabled: typeof raw.versioningEnabled === 'boolean' ? raw.versioningEnabled : undefined,
    encryptionEnabled: typeof raw.encryptionEnabled === 'boolean' ? raw.encryptionEnabled : undefined,
    corsEnabled: typeof raw.corsEnabled === 'boolean' ? raw.corsEnabled : undefined,
    corsRule: raw.corsRule ? normalizeCorsRules(raw.corsRule) : undefined,
    isPublic: typeof raw.isPublic === 'boolean' ? raw.isPublic : undefined,
    tags: normalizeStringRecord(raw.tags),
  };
}

export const SAMPLE_STORAGE_MODEL: StorageSourceModelEnvelope = {
  id: 'sample-source-storage-01',
  name: '[Sample] sampleSourceObjectStorage.json',
  version: '1.0.0',
  stage: 'source',
  category: 'infra',
  schemaType: 'SourceObjectStorage',
  description: 'Sample object storage model for quick demonstration',
  sourceCloud: { csp: 'aws', region: 'ap-northeast-2' },
  sourceObjectStorages: sampleStorageRequest.sourceObjectStorages.map((b) => ({
    ...b,
    accessFrequency: normalizeAccessFrequency(b.accessFrequency),
    corsRule: normalizeCorsRules(b.corsRule),
    tags: normalizeStringRecord(b.tags),
  })),
};

export const SAMPLE_TARGET_STORAGE_MODEL: StorageTargetModelEnvelope = {
  id: 'sample-target-storage-01',
  name: '[Sample] target-storage-v1',
  description: 'Default sample target object storage recommendation',
  version: '1.0.0',
  stage: 'target',
  category: 'infra',
  schemaType: 'RecommendedObjectStorage',
  csp: 'aws',
  region: 'ap-northeast-2',
  targetObjectStorages: [
    {
      bucketName: 'target-storage-01-x8f2',
      sourceBucketName: 'datamold-aws-test',
      versioningEnabled: true,
      corsEnabled: true,
      corsRule: [
        {
          allowedHeader: ['*'],
          allowedMethod: ['GET', 'POST', 'PUT', 'DELETE'],
          allowedOrigin: ['*'],
          exposeHeader: ['ETag'],
          maxAgeSeconds: 3600,
        },
      ],
    },
  ],
  raw: sampleTargetObjectStorage,
};

export const INITIAL_SOURCE_BUCKETS: SourceBucket[] = [
  {
    bucketName: 'source-bucket-01',
    targetBucketName: 'target-bucket-01',
    totalSizeBytes: 10737418240,
    objectCount: 1000,
    accessFrequency: 'frequent',
    versioningEnabled: false,
    encryptionEnabled: false,
    corsEnabled: true,
    corsRule: normalizeCorsRules(sampleStorageRequest.sourceObjectStorages[0].corsRule),
    isPublic: false,
    tags: { env: 'production', team: 'platform' },
  },
  {
    bucketName: 'source-bucket-02',
    targetBucketName: 'target-bucket-02',
    totalSizeBytes: 1073741824,
    objectCount: 100,
    accessFrequency: 'infrequent',
    versioningEnabled: true,
    encryptionEnabled: true,
    corsEnabled: true,
    corsRule: normalizeCorsRules(sampleStorageRequest.sourceObjectStorages[1].corsRule),
    isPublic: false,
    tags: { env: 'staging', team: 'data' },
  },
];

export function createDefaultSampleOsJob(): ObjectStorageJobCard {
  return {
    id: 'sample-os-job-01',
    reqId: 'req-20260723-001',
    name: 'mig01-aws-storage',
    csp: 'aws',
    region: 'ap-northeast-2',
    status: 'Success',
    startTime: new Date().toISOString(),
    elapsedSeconds: 15,
    buckets: [
      { name: 'target-bucket-01', targetClass: 'Standard (S3/Hot)', cors: 'ENABLED', versioning: 'DISABLED' },
      { name: 'target-bucket-02', targetClass: 'Standard-IA', cors: 'ENABLED', versioning: 'ENABLED' },
    ],
    logs: [
      'POST /beetle/migration/middleware/ns/mig01/objectStorage?nameSeed=mig01',
      'Header -> Prefer: respond-async',
      'HTTP 202 Accepted (ReqID: req-20260723-001, Status: Handling)',
      'GET /beetle/request/req-20260723-001 -> Status: Success (Duration: 15s)',
    ],
    isSample: true,
  };
}

export function createStorageJobTiming() {
  const now = Date.now();
  return {
    mockReqId: `req-${now.toString().slice(-6)}`,
    newJobId: `os-job-${now}`,
    startTime: new Date(now).toISOString(),
    createdAtMs: now,
  };
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function createDefaultCorsRule(): CorsRuleItem {
  return {
    allowedOrigin: ['*'],
    allowedMethod: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeader: ['*'],
    exposeHeader: ['ETag'],
    maxAgeSeconds: 3600,
  };
}

export function ensureCorsRuleExists(bucket: SourceBucket): CorsRuleItem {
  if (bucket.corsRule && bucket.corsRule.length > 0) return bucket.corsRule[0];
  return createDefaultCorsRule();
}

export function getCspSupport(
  cspSupportMap: Record<string, CspSupportEntry>,
  cspKey: string
): CspSupportEntry {
  const key = (cspKey || '').toLowerCase();
  return cspSupportMap[key] || { cors: true, presignedUrl: true, versioning: true };
}

export function buildCspList(tumblebugProviders?: string[]): CspOption[] {
  const map = new Map<string, string>();
  ALL_SUPPORTED_CSPS.forEach((c) => map.set(c.id, c.name));
  if (tumblebugProviders && tumblebugProviders.length > 0) {
    tumblebugProviders.forEach((p) => {
      const key = p.toLowerCase();
      if (!map.has(key)) map.set(key, `${p.toUpperCase()} (${p})`);
    });
  }
  return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
}

export function getRegionsForCsp(
  tumblebugRegions: TumblebugRegionCandidate[] | undefined,
  csp: string
): CspOption[] {
  const key = (csp || 'aws').toLowerCase();
  const tbRegions = (tumblebugRegions || [])
    .filter((r) => !r.providerName || r.providerName.toLowerCase() === key)
    .map((r) => {
      const id = r.id || r.regionName || '';
      const displayName = r.name || r.locationName || id;
      return {
        id,
        name: displayName.includes(id) ? displayName : `${id} (${displayName})`,
      };
    })
    .filter((r) => r.id.length > 0);

  if (tbRegions.length > 0) {
    return tbRegions;
  }

  return (
    CSP_REGIONS_MAP[key] || [
      { id: 'ap-northeast-2', name: 'ap-northeast-2 (Seoul)' },
      { id: 'us-east-1', name: 'us-east-1 (N. Virginia)' },
    ]
  );
}

export function mapEnvelopeToSourceBuckets(model: StorageSourceModelEnvelope): SourceBucket[] {
  const rawBuckets: unknown[] =
    model.sourceObjectStorages && model.sourceObjectStorages.length > 0
      ? model.sourceObjectStorages
      : sampleStorageRequest.sourceObjectStorages || [];
  return rawBuckets
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((b) => {
      const bucketName = typeof b.bucketName === 'string' && b.bucketName ? b.bucketName : 'sample-bucket-01';
      const targetBucketName =
        typeof b.targetBucketName === 'string' && b.targetBucketName ? b.targetBucketName : bucketName;
      return {
        bucketName,
        targetBucketName,
        totalSizeBytes: Number(b.totalSizeBytes ?? 0),
        objectCount: Number(b.objectCount ?? 0),
        accessFrequency: normalizeAccessFrequency(b.accessFrequency),
        versioningEnabled: Boolean(b.versioningEnabled),
        encryptionEnabled: Boolean(b.encryptionEnabled),
        corsEnabled: Boolean(b.corsEnabled),
        corsRule: normalizeCorsRules(b.corsRule),
        isPublic: Boolean(b.isPublic),
        creationDate: typeof b.creationDate === 'string' ? b.creationDate : undefined,
        tags: normalizeStringRecord(b.tags),
        objects: normalizeStorageObjects(b.objects),
      };
    });
}

export function mapTargetEnvelopeToSourceBuckets(model: StorageTargetModelEnvelope): SourceBucket[] {
  const rawTargets: unknown[] = model.targetObjectStorages || [];
  return rawTargets
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((tb, idx) => {
      const rawBucketName =
        typeof tb.bucketName === 'string' && tb.bucketName ? tb.bucketName : `target-storage-${idx + 1}`;
      const cleanTargetName =
        typeof tb.targetObjectStorageName === 'string' && tb.targetObjectStorageName
          ? tb.targetObjectStorageName
          : rawBucketName.replace(/-x8f2$/, '');
      const srcName =
        typeof tb.sourceBucketName === 'string' && tb.sourceBucketName
          ? tb.sourceBucketName
          : cleanTargetName;
      const freq: AccessFrequency =
        tb.storageClass === 'Standard-IA'
          ? 'infrequent'
          : tb.storageClass === 'Archive'
            ? 'archive'
            : 'frequent';
      return {
        bucketName: srcName,
        targetBucketName: cleanTargetName,
        totalSizeBytes: Number(tb.totalSizeBytes ?? 0),
        objectCount: Number(tb.objectCount ?? 0),
        accessFrequency: freq,
        versioningEnabled: Boolean(tb.versioningEnabled),
        encryptionEnabled: Boolean(tb.encryptionEnabled),
        corsEnabled: Boolean(tb.corsEnabled),
        corsRule: normalizeCorsRules(tb.corsRule),
        isPublic: Boolean(tb.isPublic),
        tags: normalizeStringRecord(tb.tags),
      };
    });
}

export function formatSourceBucketsForArtifact(buckets: SourceBucket[]): ArtifactSourceBucket[] {
  return buckets.map((b) => {
    const isCorsOn = Boolean(b.corsEnabled);
    const rawRules = b.corsRule && b.corsRule.length > 0 ? b.corsRule : [createDefaultCorsRule()];
    const validRules = rawRules.map((r) => ({
      ...r,
      maxAgeSeconds: Math.max(0, Math.round(Number(r.maxAgeSeconds) || 3600)),
    }));
    return {
      accessFrequency: b.accessFrequency || 'frequent',
      bucketName: b.bucketName,
      corsEnabled: isCorsOn,
      corsRule: isCorsOn ? validRules : [],
      creationDate: b.creationDate || '',
      encryptionEnabled: Boolean(b.encryptionEnabled),
      isPublic: Boolean(b.isPublic),
      objectCount: Math.max(0, Math.round(Number(b.objectCount) || 0)),
      tags: b.tags || {},
      totalSizeBytes: Math.max(0, Math.round(Number(b.totalSizeBytes) || 0)),
      versioningEnabled: Boolean(b.versioningEnabled),
    };
  });
}

export function buildActiveTargetStoragesPayload(
  buckets: SourceBucket[],
  excludedBucketNames: string[]
): TargetStorageItem[] {
  const activeBuckets = buckets.filter((b) => !excludedBucketNames.includes(b.bucketName));
  return activeBuckets.map((b) => {
    const isCorsOn = Boolean(b.corsEnabled);
    const validRules = b.corsRule && b.corsRule.length > 0 ? b.corsRule : [createDefaultCorsRule()];
    const cleanTargetName = b.targetBucketName || b.bucketName;
    return {
      bucketName: cleanTargetName,
      targetObjectStorageName: cleanTargetName,
      sourceBucketName: b.bucketName,
      storageClass:
        b.accessFrequency === 'frequent'
          ? 'Standard'
          : b.accessFrequency === 'infrequent'
            ? 'Standard-IA'
            : 'Archive',
      versioningEnabled: Boolean(b.versioningEnabled),
      encryptionEnabled: Boolean(b.encryptionEnabled),
      corsEnabled: isCorsOn,
      corsRule: isCorsOn ? validRules : [],
      isPublic: Boolean(b.isPublic),
    };
  });
}

export function buildMigrationTargetPayload(
  rawTargetStorages: unknown[]
): MigrationTargetBucketPayload[] {
  return rawTargetStorages
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((b) => {
      const isCorsOn = Boolean(b.corsEnabled);
      const parsedRules = normalizeCorsRules(b.corsRule);
      const validRules = parsedRules.length > 0 ? parsedRules : [createDefaultCorsRule()];
      const fallbackName = typeof b.bucketName === 'string' ? b.bucketName : 'target-bucket';
      const sourceBucketName =
        typeof b.sourceBucketName === 'string' && b.sourceBucketName ? b.sourceBucketName : fallbackName;
      const bucketName =
        typeof b.targetObjectStorageName === 'string' && b.targetObjectStorageName
          ? b.targetObjectStorageName
          : fallbackName;
      return {
        sourceBucketName,
        bucketName,
        versioningEnabled: Boolean(b.versioningEnabled),
        corsEnabled: isCorsOn,
        corsRule: isCorsOn ? validRules : [],
      };
    });
}

export function extractUnknownErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const obj = err as { response?: { data?: { error?: unknown } }; message?: unknown };
    if (typeof obj.response?.data?.error === 'string' && obj.response.data.error) {
      return obj.response.data.error;
    }
    if (typeof obj.message === 'string' && obj.message) {
      return obj.message;
    }
  }
  return fallback;
}
