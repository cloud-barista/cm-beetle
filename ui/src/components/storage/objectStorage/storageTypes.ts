export type StorageSubTab = 'source' | 'refine' | 'optimize' | 'provision';

export type AccessFrequency = 'frequent' | 'infrequent' | 'archive';

export type CorsHeaderKind = 'allowedHeader' | 'exposeHeader';

export interface CorsRuleItem {
  allowedOrigin: string[];
  allowedMethod: string[];
  allowedHeader: string[];
  exposeHeader: string[];
  maxAgeSeconds: number;
}

export interface StorageObjectItem {
  key: string;
  sizeBytes?: number;
  lastModified?: string;
}

export interface SourceBucket {
  bucketName: string;
  targetBucketName?: string;
  totalSizeBytes: number;
  objectCount: number;
  accessFrequency: AccessFrequency;
  versioningEnabled: boolean;
  encryptionEnabled: boolean;
  corsEnabled: boolean;
  corsRule?: CorsRuleItem[];
  isPublic: boolean;
  creationDate?: string;
  tags?: Record<string, string>;
  objects?: StorageObjectItem[];
}

export interface ArtifactSourceBucket {
  accessFrequency: AccessFrequency;
  bucketName: string;
  corsEnabled: boolean;
  corsRule: CorsRuleItem[];
  creationDate: string;
  encryptionEnabled: boolean;
  isPublic: boolean;
  objectCount: number;
  tags: Record<string, string>;
  totalSizeBytes: number;
  versioningEnabled: boolean;
}

export interface TargetStorageItem {
  bucketName: string;
  targetObjectStorageName?: string;
  sourceBucketName?: string;
  storageClass?: string;
  totalSizeBytes?: number;
  objectCount?: number;
  versioningEnabled?: boolean;
  encryptionEnabled?: boolean;
  corsEnabled?: boolean;
  corsRule?: CorsRuleItem[];
  isPublic?: boolean;
  tags?: Record<string, string>;
}

export interface MigrationTargetBucketPayload {
  sourceBucketName: string;
  bucketName: string;
  versioningEnabled: boolean;
  corsEnabled: boolean;
  corsRule: CorsRuleItem[];
}

export interface ObjectStorageRecommendationResult {
  status?: string;
  description?: string;
  targetCloud?: { csp: string; region: string };
  targetObjectStorages?: TargetStorageItem[];
  [key: string]: unknown;
}

export interface ScannedBucketRecord {
  bucketName?: string;
  totalSizeBytes?: number;
  sizeBytes?: number;
  objectCount?: number;
  count?: number;
  accessFrequency?: AccessFrequency;
  versioningEnabled?: boolean;
  encryptionEnabled?: boolean;
  corsEnabled?: boolean;
  corsRule?: CorsRuleItem[];
  isPublic?: boolean;
  tags?: Record<string, string>;
}

export interface SavedCredProfile {
  id: string;
  name: string;
  csp: string;
  region: string;
  accessKey: string;
  secretKey: string;
}

export interface CspSupportEntry {
  cors: boolean;
  presignedUrl: boolean;
  versioning: boolean;
}

export interface CspOption {
  id: string;
  name: string;
}

export interface TumblebugRegionCandidate {
  id?: string;
  name?: string;
  providerName?: string;
  regionName?: string;
  locationName?: string;
}

export interface CorsRuleCallbacks {
  newOriginInputs: Record<number, string>;
  newAllowedHeaderInputs: Record<number, string>;
  newExposeHeaderInputs: Record<number, string>;
  onOriginInputChange: (bucketIdx: number, value: string) => void;
  onAllowedHeaderInputChange: (bucketIdx: number, value: string) => void;
  onExposeHeaderInputChange: (bucketIdx: number, value: string) => void;
  onToggleCorsMethod: (bucketIdx: number, method: string) => void;
  onAddCorsOrigin: (bucketIdx: number, originVal: string) => void;
  onRemoveCorsOrigin: (bucketIdx: number, originIdx: number) => void;
  onAddCorsHeader: (bucketIdx: number, headerType: CorsHeaderKind, headerVal: string) => void;
  onRemoveCorsHeader: (bucketIdx: number, headerType: CorsHeaderKind, headerIdx: number) => void;
  onUpdateCorsMaxAge: (bucketIdx: number, maxAge: number) => void;
  onOpenCorsGuide: () => void;
}
