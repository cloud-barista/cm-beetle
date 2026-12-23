import type { MigrationJob } from '../../../store/migrationStore';
import type { JsonRecord } from '../../../types/beetleApi';
import type {
  CloudModelEnvelope,
  OnpremInfra,
  OnpremModelEnvelope,
  OnpremNode,
  RecommendedInfra,
  TargetNlb,
} from '../../../types/migration';
import { buildDefaultModelName, isBuiltInSampleModel } from '../../../utils/modelFormat';

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(record: JsonRecord, ...keys: string[]): string {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

function readNumber(record: JsonRecord, ...keys: string[]): number {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

// Format a single upstream progress entry (string or structured object).
export function formatProgressEntry(entry: unknown): string | null {
  if (!entry) return null;
  if (typeof entry === 'string') {
    const trimmed = entry.trim();
    return trimmed || null;
  }
  if (typeof entry === 'object') {
    const obj = entry as JsonRecord;
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    const infoText =
      typeof obj.info === 'string'
        ? obj.info.trim()
        : typeof obj.message === 'string'
          ? obj.message.trim()
          : obj.info !== undefined && obj.info !== null && typeof obj.info !== 'object'
            ? String(obj.info).trim()
            : '';
    if (title && infoText && infoText !== title) return `${title}: ${infoText}`;
    if (title) return title;
    if (infoText) return infoText;
  }
  return null;
}

// Return the most recent non-empty upstream progress message.
export function extractLatestUpstreamProgress(progress: unknown): string | null {
  if (!progress) return null;
  if (Array.isArray(progress)) {
    for (let i = progress.length - 1; i >= 0; i--) {
      const formatted = formatProgressEntry(progress[i]);
      if (formatted) return formatted;
    }
    return null;
  }
  return formatProgressEntry(progress);
}

// Prefix a resource name with a NameSeed when both are non-empty.
export function composeSeededName(baseName: string, seed: string): string {
  const trimmedBase = (baseName || '').trim();
  const trimmedSeed = (seed || '').trim();
  if (!trimmedBase || !trimmedSeed) {
    return trimmedBase;
  }
  return `${trimmedSeed}-${trimmedBase}`;
}

// Override targetInfra.name with customInfraId when provided.
export function buildEffectiveCloudModel(
  baseModel: RecommendedInfra,
  customInfraId: string
): RecommendedInfra {
  const trimmedInfraName = customInfraId.trim();
  if (!trimmedInfraName) {
    return baseModel;
  }
  return {
    ...baseModel,
    targetInfra: {
      ...baseModel.targetInfra,
      name: trimmedInfraName,
    },
  };
}

// Apply NameSeed prefix to each NLB targetGroup.nodeGroupId immutably.
export function buildSeededNlbList(
  nlbList: TargetNlb[] | undefined,
  seed: string
): TargetNlb[] {
  return (nlbList || []).map((nlb) => ({
    ...nlb,
    targetGroup: nlb.targetGroup
      ? {
          ...nlb.targetGroup,
          nodeGroupId: composeSeededName(nlb.targetGroup.nodeGroupId || '', seed),
        }
      : nlb.targetGroup,
  }));
}

// Detect whether a provisioned node spec represents GPU hardware.
export function isGpuSpecId(
  specId: string,
  cloudInfraModel?: RecommendedInfra | null
): boolean {
  const lowerSpec = (specId || '').toLowerCase();
  const specFromModel = cloudInfraModel?.targetSpecList?.find((s) => {
    const id = typeof s.id === 'string' ? s.id.toLowerCase() : '';
    const cspSpecName = typeof s.cspSpecName === 'string' ? s.cspSpecName.toLowerCase() : '';
    return (
      id === lowerSpec ||
      cspSpecName === lowerSpec ||
      (cspSpecName !== '' && lowerSpec.endsWith(cspSpecName))
    );
  });

  if (specFromModel) {
    const accelCount = readNumber(
      specFromModel,
      'acceleratorCount',
      'AcceleratorCount',
      'gpuCount',
      'GpuCount'
    );
    const accelModel = readString(
      specFromModel,
      'acceleratorModel',
      'AcceleratorModel',
      'gpuModel',
      'GpuModel'
    );
    if (accelCount > 0 || accelModel !== '') return true;
  }

  return (
    lowerSpec.includes('g4dn.') ||
    lowerSpec.includes('g5.') ||
    lowerSpec.includes('g5g.') ||
    lowerSpec.includes('g6.') ||
    lowerSpec.includes('g2-') ||
    lowerSpec.includes('p3.') ||
    lowerSpec.includes('p4d') ||
    lowerSpec.includes('a2-') ||
    lowerSpec.includes('a3-') ||
    lowerSpec.includes('p5.') ||
    lowerSpec.includes('standard_nc') ||
    lowerSpec.includes('standard_nd') ||
    lowerSpec.includes('standard_nv')
  );
}

// Parse provisioned VM entries from a live infra detail response payload.
export function parseProvisionedVmsFromDetail(
  detail: unknown
): NonNullable<MigrationJob['vms']> {
  if (!isJsonRecord(detail)) return [];

  const directNodes = detail.node;
  const nestedInfra = isJsonRecord(detail.infraInfo) ? detail.infraInfo.node : undefined;
  const rawNodes = Array.isArray(directNodes)
    ? directNodes
    : Array.isArray(nestedInfra)
      ? nestedInfra
      : [];

  return rawNodes.filter(isJsonRecord).map((n) => {
    const publicIp = readString(n, 'publicIP', 'publicIp') || 'N/A';
    const privateIp = readString(n, 'privateIP', 'privateIp') || 'N/A';
    const hasIp = publicIp !== 'N/A' || privateIp !== 'N/A';
    return {
      name: readString(n, 'name', 'id') || 'node',
      specId: readString(n, 'specId', 'spec') || 'c5.large',
      publicIp,
      privateIp,
      status: readString(n, 'status') || (hasIp ? 'Running' : 'Failed'),
      systemMessage: readString(n, 'systemMessage'),
    };
  });
}

// Resolve source model nodes and display name for the 16:9 Live Topology Split View.
export function resolveEffectiveSourceInfo(params: {
  selectedCloudModel: CloudModelEnvelope | null;
  savedSourceModels: OnpremModelEnvelope[];
  selectedSourceModel: OnpremModelEnvelope | null;
  refinedSourceInfra: OnpremInfra | null;
  activeJob?: MigrationJob;
}): { nodes: OnpremNode[]; modelName: string } {
  const {
    selectedCloudModel,
    savedSourceModels,
    selectedSourceModel,
    refinedSourceInfra,
    activeJob,
  } = params;

  const lineage = selectedCloudModel?.lineage;
  const lineageModel = lineage
    ? savedSourceModels.find(
        (m) => m.id === lineage.planningModelId || m.id === lineage.sourceModelId
      )
    : undefined;

  if (lineageModel?.onpremiseInfraModel?.nodes?.length) {
    return {
      nodes: lineageModel.onpremiseInfraModel.nodes,
      modelName: lineageModel.name,
    };
  }

  const selNodes = selectedSourceModel?.onpremiseInfraModel?.nodes || [];
  const refNodes = refinedSourceInfra?.nodes || [];
  const isRefFallback3Node = refNodes.length === 3 && refNodes[0]?.hostname === 'ip-10-0-1-30';
  const isSelFallback3Node =
    selectedSourceModel?.id === 'demo-model-1' ||
    (selNodes.length === 3 && selNodes[0]?.hostname === 'ip-10-0-1-30');

  if (selNodes.length > 0 && (!isSelFallback3Node || isRefFallback3Node)) {
    if (!isSelFallback3Node || selNodes.length >= refNodes.length) {
      return {
        nodes: selNodes,
        modelName: selectedSourceModel?.name || 'Active Source Infra',
      };
    }
  }

  if (refNodes.length > 0 && !isRefFallback3Node) {
    return {
      nodes: refNodes,
      modelName: selectedSourceModel?.name || 'Active Source Infra',
    };
  }

  const targetNodeCount =
    activeJob?.totalVms ||
    selectedCloudModel?.cloudInfraModel?.targetInfra?.nodeGroups?.reduce(
      (acc, ng) => acc + Math.max(1, Number(ng.nodeGroupSize || 1)),
      0
    ) ||
    0;

  const userSavedModels = savedSourceModels.filter(
    (m) => !isBuiltInSampleModel(m) && Boolean(m.onpremiseInfraModel?.nodes?.length)
  );
  const countMatchedModel =
    userSavedModels.find((m) => m.onpremiseInfraModel.nodes.length === targetNodeCount) ||
    savedSourceModels.find((m) => m.onpremiseInfraModel?.nodes?.length === targetNodeCount);

  if (countMatchedModel?.onpremiseInfraModel?.nodes?.length) {
    return {
      nodes: countMatchedModel.onpremiseInfraModel.nodes,
      modelName: countMatchedModel.name,
    };
  }
  if (userSavedModels.length > 0) {
    const latestUserModel = userSavedModels[userSavedModels.length - 1];
    return {
      nodes: latestUserModel.onpremiseInfraModel.nodes,
      modelName: latestUserModel.name,
    };
  }

  return {
    nodes: selNodes.length >= refNodes.length ? selNodes : refNodes,
    modelName: selectedSourceModel?.name || 'Active Source Infra',
  };
}

// Build a synthetic draft CloudModelEnvelope when unsaved optimizer edits exist.
export function resolveDraftCloudModel(params: {
  hasUnsavedCloudDraft: boolean;
  editedCandidate: RecommendedInfra | null;
  selectedCloudModel: CloudModelEnvelope | null;
  selectedSourceModelName?: string;
}): CloudModelEnvelope | null {
  const { hasUnsavedCloudDraft, editedCandidate, selectedCloudModel, selectedSourceModelName } =
    params;
  if (!hasUnsavedCloudDraft || !editedCandidate) {
    return null;
  }

  const csp = editedCandidate.targetCloud?.csp;
  const region = editedCandidate.targetCloud?.region || '';
  const isCurrentDraft = Boolean(
    selectedCloudModel && String(selectedCloudModel.id).startsWith('candidate-')
  );
  const matchingCustomSaved =
    selectedCloudModel &&
    !isCurrentDraft &&
    !isBuiltInSampleModel(selectedCloudModel) &&
    (selectedCloudModel.cloudInfraModel?.targetCloud?.csp || '').toLowerCase() ===
      (csp || '').toLowerCase()
      ? selectedCloudModel
      : null;

  return {
    id: isCurrentDraft && selectedCloudModel ? selectedCloudModel.id : 'candidate-draft',
    name:
      isCurrentDraft && selectedCloudModel
        ? selectedCloudModel.name
        : matchingCustomSaved
          ? matchingCustomSaved.name
          : buildDefaultModelName(
              'target',
              selectedSourceModelName || editedCandidate.targetInfra?.name,
              csp
            ),
    description:
      editedCandidate.description ||
      `Optimized target cloud model for ${csp?.toUpperCase() || 'Cloud'} (${region})`,
    cloudInfraModel: editedCandidate,
    version:
      isCurrentDraft && selectedCloudModel
        ? selectedCloudModel.version
        : matchingCustomSaved?.version || '1.0.0',
    stage: 'target',
    updatedTime: selectedCloudModel?.updatedTime,
  };
}
