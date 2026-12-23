import type { OnpremInfra, RecommendedInfra } from '../types/migration';

// Standard average hours per calendar month (365 * 24 / 12).
export const HOURS_PER_MONTH = 730;

export interface CandidateMonthlyCostBreakdown {
  compute: number;
  disk: number;
  nlb: number;
  egress: number;
  total: number;
}

const isHddType = (diskType?: string): boolean => {
  const t = String(diskType || '').trim().toLowerCase();
  return [
    'standard',
    'st1',
    'sc1',
    'standard_lrs',
    'standardhdd',
    'pd-standard',
    'cloud',
    'general hdd',
    'general_hdd',
    'hdd',
  ].includes(t);
};

const getEgressRatePerGB = (csp?: string): number => {
  switch (String(csp || '').trim().toLowerCase()) {
    case 'aws':
      return 0.09;
    case 'gcp':
      return 0.12;
    case 'azure':
      return 0.087;
    default:
      return 0.08;
  }
};

export function sumSourceMonthlyEgressGB(sourceInfra?: OnpremInfra | null): number {
  if (!sourceInfra?.nodes) return 0;
  return sourceInfra.nodes.reduce(
    (sum, node) => sum + (Number(node.utilization?.netEgressGBPerMonth) || 0),
    0
  );
}

interface SpecCostLike {
  id?: string;
  name?: string;
  cspSpecName?: string;
  costPerHour?: number;
  vCPU?: number;
  memoryGiB?: number;
}

function findSpecForNodeGroup(specList: SpecCostLike[], specId: string): SpecCostLike | undefined {
  return (
    specList.find((s) => s.id === specId) ||
    specList.find((s) => s.cspSpecName === specId || s.name === specId)
  );
}

// Compute monthly cost breakdown using a single 730h/month model across cards and charts.
export function estimateCandidateMonthlyCost(
  candidate: RecommendedInfra | null | undefined,
  sourceInfra?: OnpremInfra | null
): CandidateMonthlyCostBreakdown {
  if (!candidate?.targetInfra?.nodeGroups) {
    return { compute: 0, disk: 0, nlb: 0, egress: 0, total: 0 };
  }

  const specList = (candidate.targetSpecList || []) as SpecCostLike[];
  const dataDiskMap = new Map(
    (candidate.targetDataDiskList || []).map((d) => [d.name, d])
  );

  let computeHourly = 0;
  let diskMonthly = 0;

  for (const ng of candidate.targetInfra.nodeGroups) {
    const count = ng.nodeGroupSize || 0;
    if (count <= 0) continue;

    const spec = findSpecForNodeGroup(specList, ng.specId);
    if (spec && typeof spec.costPerHour === 'number' && spec.costPerHour > 0) {
      computeHourly += spec.costPerHour * count;
    } else {
      const vcpu = spec?.vCPU || 4;
      const mem = spec?.memoryGiB || 16;
      computeHourly += (vcpu * 0.035 + mem * 0.004) * count;
    }

    const rootRate = isHddType(ng.rootDiskType) ? 0.045 : 0.08;
    diskMonthly += (Number(ng.rootDiskSize) || 50) * count * rootRate;

    for (const ddId of ng.dataDiskIds || []) {
      const dd = dataDiskMap.get(ddId);
      if (dd && dd.diskSize > 0) {
        const ddRate = isHddType(dd.diskType) ? 0.045 : 0.08;
        diskMonthly += dd.diskSize * count * ddRate;
      }
    }
  }

  const totalEgressGB = sumSourceMonthlyEgressGB(sourceInfra);
  const compute = Math.round(computeHourly * HOURS_PER_MONTH * 100) / 100;
  const disk = Math.round(diskMonthly * 100) / 100;
  const nlb = Math.round((candidate.targetNlbList?.length || 0) * 22 * 100) / 100;
  const egress =
    totalEgressGB > 0
      ? Math.round(totalEgressGB * getEgressRatePerGB(candidate.targetCloud?.csp) * 100) / 100
      : 0;
  const total = Math.round((compute + disk + nlb + egress) * 100) / 100;

  return { compute, disk, nlb, egress, total };
}
