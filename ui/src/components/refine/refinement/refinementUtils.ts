import {
  OnpremInfra,
  OnpremModelEnvelope,
  OnpremNetwork,
  OnpremNlb,
  OnpremNode,
} from '../../../types/migration';
import {
  buildDefaultModelName,
  cleanModelDisplayName,
  isBuiltInSampleModel,
} from '../../../utils/modelFormat';

export type ClusterGroupFilter = 'all' | 'ai-inference' | 'analytics-compute' | 'backend-db';

export type SourceSummaryFormat = 'html' | 'md' | 'json';

export interface NodeIpOption {
  machineId: string;
  hostname: string;
  ip: string;
}

// Infer cluster group from explicit field or node hostname/GPU characteristics
export function inferNodeClusterGroup(
  node: OnpremNode
): 'ai-inference' | 'analytics-compute' | 'backend-db' | null {
  if (node.clusterGroup) return node.clusterGroup;
  const host = (node.hostname || '').toLowerCase();
  if ((node.gpuCards && node.gpuCards.length > 0) || /^(ai|gpu|llm|ollama|vllm)/.test(host)) {
    return 'ai-inference';
  }
  if (/^(data|analytics|spark|etl|airflow|worker)/.test(host)) {
    return 'analytics-compute';
  }
  if (
    /^(db|postgres|mysql|maria|backend|api|storage|minio|nfs|cache|redis|haproxy|nginx|tomcat)/.test(
      host
    )
  ) {
    return 'backend-db';
  }
  return null;
}

// Unit helper functions conforming to Cloud-Barista standards (Memory: GiB, Disk: GB)
export function toGiB(val: number): number {
  if (!val) return 0;
  const raw = val > 1000000 ? val / (1024 * 1024 * 1024) : val;
  return Math.round(raw * 100) / 100;
}

export function toGB(val: number): number {
  if (!val) return 0;
  return val > 1000000 ? Math.round(val / (1024 * 1024 * 1024)) : Math.round(val);
}

export function computeNodeVcpus(node: OnpremNode): number {
  return (node.cpu?.cpus || 1) * (node.cpu?.threads || node.cpu?.cores || 1);
}

export function buildEffectivePlanningInfra(
  loadedModel: OnpremModelEnvelope | null,
  filteredNodes: OnpremNode[],
  tunedNetwork: OnpremNetwork | null,
  tunedNlbs: OnpremNlb[]
): OnpremInfra | null {
  if (!loadedModel) return null;
  return {
    ...loadedModel.onpremiseInfraModel,
    nodes: filteredNodes,
    network: tunedNetwork || loadedModel.onpremiseInfraModel.network,
    nlbs: tunedNlbs.length > 0 ? tunedNlbs : undefined,
  };
}

export function buildPlanningDraftEnvelope(
  loadedModel: OnpremModelEnvelope,
  effectiveInfra: OnpremInfra,
  nodeCount: number
): OnpremModelEnvelope {
  const draftName =
    loadedModel.stage === 'planning' && !isBuiltInSampleModel(loadedModel) && !loadedModel.isDraft
      ? cleanModelDisplayName(loadedModel.name)
      : buildDefaultModelName('planning', loadedModel.name);
  return {
    id: 'planning-draft',
    name: draftName,
    description: `Refined planning infrastructure model (${nodeCount} nodes)`,
    onpremiseInfraModel: JSON.parse(JSON.stringify(effectiveInfra)) as OnpremInfra,
    version: loadedModel.version || '1.0.0',
    stage: 'planning',
    category: 'infra',
    schemaType: 'OnpremInfra',
    lineage: {
      sourceGroupId: loadedModel.lineage?.sourceGroupId,
      sourceModelId: loadedModel.isDraft
        ? undefined
        : loadedModel.lineage?.sourceModelId || loadedModel.id,
    },
    isDraft: true,
  };
}

export function collectNodeIps(nodes: OnpremNode[]): NodeIpOption[] {
  return nodes.flatMap((n) =>
    (n.interfaces || []).flatMap((iface) =>
      (iface.ipv4CidrBlocks || [])
        .map((cidr) => cidr.split('/')[0].trim())
        .filter((ip) => ip.length > 0 && !ip.startsWith('127.'))
        .map((ip) => ({
          machineId: n.machineId,
          hostname: n.hostname,
          ip,
        }))
    )
  );
}

export function sanitizeSummaryHtml(html: string): string {
  return html
    .replace(/background-color:\s*#f5f5f5/gi, 'background-color: #ffffff')
    .replace(/background:\s*#f5f5f5/gi, 'background: #ffffff');
}
