import type { BeetleImageInfo, BeetleSpecInfo, JsonRecord } from '../../../types/beetleApi';
import type {
  CloudModelEnvelope,
  NodeGroup,
  OnpremModelEnvelope,
  RecommendedInfra,
  TargetSecurityGroup,
} from '../../../types/migration';

export type SpecInfoItem = Partial<BeetleSpecInfo> & JsonRecord;
export type ImageInfoItem = Partial<BeetleImageInfo> & JsonRecord;

export interface GpuInfo {
  hasGpu: boolean;
  label: string;
}

export interface CandidateGpuSummary {
  hasGpu: boolean;
  gpuNgCount: number;
  gpuNodeCount: number;
}

const PRETTY_CSP_NAMES: Record<string, string> = {
  aws: 'Amazon Web Services (AWS)',
  azure: 'Microsoft Azure (Azure)',
  gcp: 'Google Cloud Platform (GCP)',
  alibaba: 'Alibaba Cloud (Alibaba)',
  tencent: 'Tencent Cloud (Tencent)',
  ibm: 'IBM Cloud (IBM)',
  ncp: 'Naver Cloud Platform (NCP)',
  ncloud: 'Naver Cloud Platform (NCP)',
  nhn: 'NHN Cloud (NHN)',
  nhncloud: 'NHN Cloud (NHN)',
  kt: 'KT Cloud (KT)',
  openstack: 'OpenStack (OpenStack)',
  cloudit: 'Cloudit (Cloudit)',
  outscale: 'Outscale',
};

function readStringField(record: JsonRecord, ...keys: string[]): string {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

function readNumberField(record: JsonRecord, ...keys: string[]): number {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      return val;
    }
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Build a deterministic signature for detecting source model changes.
export function getSourceModelSig(model: OnpremModelEnvelope | null | undefined): string {
  return model
    ? `${model.id}:${model.updatedTime || ''}:${model.version || ''}:${model.onpremiseInfraModel?.nodes?.length || 0}`
    : '';
}

// Extract the instance type portion from a "csp+region+instanceType" specId.
export function extractInstanceType(specId: string): string {
  return specId.split('+').pop() || specId;
}

// Lookup SpecInfo from targetSpecList by id, name, or cspSpecName (case-insensitive).
export function getSpecInfo(
  candidate: RecommendedInfra | null | undefined,
  specId: string
): SpecInfoItem | null {
  if (!candidate?.targetSpecList || !specId) return null;
  const lowerId = specId.toLowerCase();
  const extractedLower = extractInstanceType(specId).toLowerCase();
  const found = candidate.targetSpecList.find((s) => {
    const id = typeof s.id === 'string' ? s.id.toLowerCase() : '';
    const name = typeof s.name === 'string' ? s.name.toLowerCase() : '';
    const cspSpecName = typeof s.cspSpecName === 'string' ? s.cspSpecName.toLowerCase() : '';
    return id === lowerId || name === lowerId || cspSpecName === extractedLower;
  });
  return found ?? (candidate.targetSpecList.length === 1 ? candidate.targetSpecList[0] : null);
}

// Lookup ImageInfo from targetOsImageList by id, cspImageId, cspImageName, or name.
export function getImageInfo(
  candidate: RecommendedInfra | null | undefined,
  imageId: string
): ImageInfoItem | null {
  if (!candidate?.targetOsImageList) return null;
  const found = candidate.targetOsImageList.find(
    (img) =>
      img.id === imageId ||
      img.cspImageId === imageId ||
      img.cspImageName === imageId ||
      img.name === imageId
  );
  return found ?? (candidate.targetOsImageList.length === 1 ? candidate.targetOsImageList[0] : null);
}

function matchGpuByInstanceName(rawName: string): GpuInfo | null {
  const s = rawName.toLowerCase();
  if (s.includes('g4dn.') || (s.includes('standard_nc') && s.includes('t4'))) {
    return { hasGpu: true, label: 'Tesla T4' };
  }
  if (s.includes('g5.') || s.includes('g5g.') || (s.includes('standard_nv') && s.includes('a10'))) {
    return { hasGpu: true, label: 'A10G' };
  }
  if (s.includes('g6.') || s.includes('g2-')) {
    return { hasGpu: true, label: 'L4' };
  }
  if (
    s.includes('p3.') ||
    s.includes('standard_nc6s_v3') ||
    s.includes('standard_nc12s_v3') ||
    s.includes('standard_nc24s_v3')
  ) {
    return { hasGpu: true, label: 'V100' };
  }
  if (
    s.includes('p4d') ||
    s.includes('a2-') ||
    (s.includes('standard_nc') && s.includes('a100')) ||
    (s.includes('standard_nd') && s.includes('a100'))
  ) {
    return { hasGpu: true, label: 'A100' };
  }
  if (
    s.includes('p5.') ||
    s.includes('a3-') ||
    (s.includes('standard_nc') && s.includes('h100')) ||
    (s.includes('standard_nd') && s.includes('h100'))
  ) {
    return { hasGpu: true, label: 'H100' };
  }
  if (s.includes('standard_nc') || s.includes('standard_nd') || s.includes('standard_nv')) {
    return { hasGpu: true, label: 'GPU' };
  }
  return null;
}

// Determine whether a target node group or spec includes GPU hardware.
export function getGpuInfo(
  specInfo: SpecInfoItem | null | undefined,
  specId?: string,
  ng?: Pick<NodeGroup, 'name'>
): GpuInfo | null {
  if (specInfo) {
    const count = readNumberField(
      specInfo,
      'acceleratorCount',
      'AcceleratorCount',
      'gpuCount',
      'GpuCount'
    );
    const model = readStringField(
      specInfo,
      'acceleratorModel',
      'AcceleratorModel',
      'gpuModel',
      'GpuModel'
    );
    const memGb = readNumberField(
      specInfo,
      'acceleratorMemoryGB',
      'AcceleratorMemoryGB',
      'gpuMemoryGiB'
    );

    if (count > 0 || model) {
      const prefix = count > 1 ? `${count}x ` : '';
      const memSuffix = memGb > 0 ? ` (${memGb}GB)` : '';
      const label = model ? `${prefix}${model}${memSuffix}` : `${count || 1}x GPU${memSuffix}`;
      return { hasGpu: true, label };
    }

    if (Array.isArray(specInfo.details)) {
      const gpuDetail = specInfo.details.find((d) => {
        if (!isJsonRecord(d)) return false;
        const key = typeof d.key === 'string' ? d.key : '';
        return key === 'GpuInfo' || key === 'AcceleratorInfo' || key === 'InferenceAcceleratorInfo';
      });
      if (gpuDetail && isJsonRecord(gpuDetail)) {
        const val = gpuDetail.value;
        return { hasGpu: true, label: typeof val === 'string' && val.trim() ? val : 'GPU' };
      }
    }

    const specName =
      readStringField(specInfo, 'cspSpecName', 'name') || specId || '';
    const bySpecName = matchGpuByInstanceName(specName);
    if (bySpecName) return bySpecName;
    return null;
  }

  if (specId) {
    return matchGpuByInstanceName(specId);
  }

  if (ng && (ng.name || '').toLowerCase().includes('gpu')) {
    return { hasGpu: true, label: 'GPU' };
  }

  return null;
}

// Summarize GPU node group and node counts across a recommended candidate.
export function summarizeCandidateGpu(
  candidate: RecommendedInfra | null | undefined
): CandidateGpuSummary {
  const nodeGroups = candidate?.targetInfra?.nodeGroups;
  if (!Array.isArray(nodeGroups) || nodeGroups.length === 0) {
    return { hasGpu: false, gpuNgCount: 0, gpuNodeCount: 0 };
  }

  const gpuNgs = nodeGroups.filter((ng) => {
    const specInfo = getSpecInfo(candidate, ng.specId);
    return Boolean(getGpuInfo(specInfo, ng.specId, ng));
  });

  return {
    hasGpu: gpuNgs.length > 0,
    gpuNgCount: gpuNgs.length,
    gpuNodeCount: gpuNgs.reduce((acc, ng) => acc + (ng.nodeGroupSize || 0), 0),
  };
}

// Resolve a human-readable OS name from ImageInfo metadata or imageId path.
export function formatOsName(
  imgInfo: ImageInfoItem | null | undefined,
  imageId?: string
): string {
  if (typeof imgInfo?.osDistribution === 'string' && imgInfo.osDistribution) {
    return imgInfo.osDistribution;
  }
  if (typeof imgInfo?.osType === 'string' && imgInfo.osType) {
    return imgInfo.osType;
  }
  if (imageId) {
    if (imageId.includes('/')) return imageId.split('/').pop() || imageId;
    return imageId;
  }
  return '';
}

// Format memory size in MiB (under 1 GiB) or rounded GiB.
export function formatMemory(gib: number | undefined): string {
  if (gib === undefined || gib === null || !Number.isFinite(gib)) return '-';
  if (gib < 1) {
    return `${Math.round(gib * 1024)} MiB`;
  }
  const rounded = Number.isInteger(gib) ? gib : Math.round(gib * 100) / 100;
  return `${rounded} GiB`;
}

// Convert a recommendation sub-request action name into a phase label.
export function formatRecommendPhase(action?: string): string {
  if (!action) {
    return 'Preparing target cloud validation and network topology';
  }
  const lower = action.toLowerCase();
  if (lower.includes('recommendspec') || lower.includes('searchimage')) {
    return 'Phase A: Node Spec and OS Image Discovery';
  }
  if (lower.includes('specimagepairreview') || lower.includes('specimagereview')) {
    return 'Phase B: Provisioning Compatibility Verification';
  }
  return `Processing: ${action}`;
}

// Format a CSP identifier into a display label.
export function formatPrettyCspName(csp: string): string {
  return PRETTY_CSP_NAMES[csp.toLowerCase()] || csp.toUpperCase();
}

// Resolve security groups attached to a node group using explicit IDs first, then name matching.
export function resolveNodeGroupSecurityGroups(
  candidate: RecommendedInfra,
  ng: NodeGroup
): TargetSecurityGroup[] {
  const sgList = candidate.targetSecurityGroupList || [];
  if (ng.securityGroupIds && ng.securityGroupIds.length > 0) {
    return sgList.filter((sg) => ng.securityGroupIds.includes(sg.name));
  }
  const ngName = ng.name.toLowerCase();
  return sgList.filter((sg) => {
    if (!sg?.name) return false;
    const s = sg.name.toLowerCase();
    return s.includes(ngName) || ngName.includes(s) || s.includes('default') || s.includes('common');
  });
}

// Safely extract RecommendedInfra and optional fallback CSP/region from a saved model envelope.
export function extractCloudInfraPayload(model: CloudModelEnvelope): {
  infra: RecommendedInfra | null;
  fallbackCsp?: string;
  fallbackRegion?: string;
} {
  const record = model as unknown as JsonRecord;
  let raw: unknown =
    model.cloudInfraModel ?? record.cloud_infra_model ?? record.recommendedInfra ?? null;

  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw) as unknown;
    } catch {
      return { infra: null };
    }
  }

  if (!isJsonRecord(raw)) {
    return { infra: null };
  }

  const infra = JSON.parse(JSON.stringify(raw)) as RecommendedInfra;
  const infraRecord = infra as unknown as JsonRecord;
  const fallbackCsp =
    infra.targetCloud?.csp ||
    (typeof infraRecord.csp === 'string' && infraRecord.csp ? infraRecord.csp : undefined);
  const fallbackRegion =
    infra.targetCloud?.region ||
    (typeof infraRecord.region === 'string' && infraRecord.region ? infraRecord.region : undefined);

  return { infra, fallbackCsp, fallbackRegion };
}

// Strip empty targetNlbList arrays before exporting or saving a candidate.
export function normalizeCandidateForExport(candidate: RecommendedInfra): RecommendedInfra {
  return {
    ...candidate,
    targetNlbList:
      candidate.targetNlbList && candidate.targetNlbList.length > 0
        ? candidate.targetNlbList
        : undefined,
  };
}
