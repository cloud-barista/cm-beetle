import type {
  RecommendedInfra,
  TargetDataDiskReq,
  TargetNlb,
  TargetSecurityGroup,
} from '../../../types/migration';

export type EditableNodeGroupKey =
  | 'name'
  | 'specId'
  | 'imageId'
  | 'subnetId'
  | 'nodeGroupSize'
  | 'rootDiskSize'
  | 'rootDiskType';

export type EditableVNetKey = 'name' | 'cidrBlock' | 'description';
export type EditableSubnetKey = 'name' | 'ipv4_CIDR' | 'zone' | 'description';
export type EditableSshKeyField = 'name' | 'description';
export type EditableSecurityGroupField = 'name' | 'description';

export type EditableNlbField =
  | 'type'
  | 'scope'
  | 'description'
  | 'listener.protocol'
  | 'listener.port'
  | 'targetGroup.nodeGroupId'
  | 'targetGroup.protocol'
  | 'targetGroup.port'
  | 'healthChecker.interval'
  | 'healthChecker.timeout'
  | 'healthChecker.threshold';

export type EditablePostScriptField =
  | 'nodeGroupId'
  | 'nodeId'
  | 'labelSelector'
  | 'userName'
  | 'continueOnError'
  | 'commandsText';

export interface FirewallRuleInput {
  direction: string;
  protocol: string;
  cidr: string;
  ports: string;
}

function cloneCandidate(candidate: RecommendedInfra): RecommendedInfra {
  return JSON.parse(JSON.stringify(candidate)) as RecommendedInfra;
}

function toPositiveInt(value: string | number, fallback: number): number {
  const parsed = typeof value === 'number' ? value : parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.trunc(parsed) : fallback;
}

// Update a single editable field on a target node group.
export function tuneTargetNodeProperty(
  candidate: RecommendedInfra,
  ngIdx: number,
  key: EditableNodeGroupKey,
  value: string | number
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const ng = updated.targetInfra?.nodeGroups?.[ngIdx];
  if (!ng) return updated;

  switch (key) {
    case 'nodeGroupSize': {
      const parsed = typeof value === 'number' ? value : parseInt(value, 10);
      ng.nodeGroupSize = Number.isNaN(parsed) ? 1 : Math.max(1, parsed);
      break;
    }
    case 'rootDiskSize': {
      const parsed = typeof value === 'number' ? value : parseInt(value, 10);
      ng.rootDiskSize = Number.isNaN(parsed) ? 30 : Math.max(0, parsed);
      break;
    }
    case 'name':
      ng.name = String(value);
      break;
    case 'specId':
      ng.specId = String(value);
      break;
    case 'imageId':
      ng.imageId = String(value);
      break;
    case 'subnetId':
      ng.subnetId = String(value);
      break;
    case 'rootDiskType':
      ng.rootDiskType = String(value);
      break;
  }

  return updated;
}

// Update root disk type and/or size for a node group.
export function updateNodeGroupRootDisk(
  candidate: RecommendedInfra,
  ngIdx: number,
  updates: { rootDiskType?: string; rootDiskSize?: number }
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const ng = updated.targetInfra?.nodeGroups?.[ngIdx];
  if (!ng) return updated;
  if (updates.rootDiskType !== undefined) {
    ng.rootDiskType = updates.rootDiskType;
  }
  if (updates.rootDiskSize !== undefined) {
    ng.rootDiskSize = updates.rootDiskSize;
  }
  return updated;
}

// Update attached data disk IDs and the candidate targetDataDiskList.
export function updateNodeGroupDataDisks(
  candidate: RecommendedInfra,
  ngIdx: number,
  nextNgDiskIds: string[],
  nextTargetDataDiskList: TargetDataDiskReq[]
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const ng = updated.targetInfra?.nodeGroups?.[ngIdx];
  if (!ng) return updated;
  ng.dataDiskIds = nextNgDiskIds;
  updated.targetDataDiskList = nextTargetDataDiskList;
  return updated;
}

// Update VNet properties and synchronize vNetId references when renaming.
export function tuneTargetVNetProperty(
  candidate: RecommendedInfra,
  key: EditableVNetKey,
  value: string
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  if (key === 'name') {
    const oldVnetName = updated.targetVNet.name;
    updated.targetVNet.name = value;

    if (updated.targetSecurityGroupList) {
      updated.targetSecurityGroupList.forEach((sg) => {
        if (sg.vNetId === oldVnetName || !sg.vNetId) {
          sg.vNetId = value;
        }
      });
    }

    if (updated.targetInfra?.nodeGroups) {
      updated.targetInfra.nodeGroups.forEach((ng) => {
        if (ng.vNetId === oldVnetName || !ng.vNetId) {
          ng.vNetId = value;
        }
      });
    }
  } else {
    updated.targetVNet[key] = value;
  }
  return updated;
}

// Update subnet properties and synchronize node group subnetId references when renaming.
export function tuneTargetSubnetProperty(
  candidate: RecommendedInfra,
  subIdx: number,
  key: EditableSubnetKey,
  value: string
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const subnet = updated.targetVNet?.subnetInfoList?.[subIdx];
  if (!subnet) return updated;

  const oldSubnetName = subnet.name;
  subnet[key] = value;

  if (key === 'name' && updated.targetInfra?.nodeGroups) {
    updated.targetInfra.nodeGroups.forEach((ng) => {
      if (ng.subnetId === oldSubnetName) {
        ng.subnetId = value;
      }
    });
  }
  return updated;
}

// Append a new subnet while matching existing naming prefixes and avoiding CIDR collisions.
export function addTargetSubnet(candidate: RecommendedInfra): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const existingSubnets = updated.targetVNet.subnetInfoList || [];
  const existingNames = new Set(existingSubnets.map((s) => s.name));
  const existingCidrs = new Set(existingSubnets.map((s) => s.ipv4_CIDR));

  const firstSubnetName = existingSubnets[0]?.name || 'subnet-01';
  const prefixMatch = firstSubnetName.match(/^(.*?)(\d+)$/);
  const namePrefix = prefixMatch ? prefixMatch[1] : 'subnet-';
  const padWidth = prefixMatch ? Math.max(prefixMatch[2].length, 2) : 2;

  let n = existingSubnets.length + 1;
  let nextName = `${namePrefix}${String(n).padStart(padWidth, '0')}`;
  while (existingNames.has(nextName)) {
    n += 1;
    nextName = `${namePrefix}${String(n).padStart(padWidth, '0')}`;
  }

  const vnetCidrBase = (updated.targetVNet.cidrBlock || '10.0.0.0/16')
    .split('.')
    .slice(0, 2)
    .join('.');
  let cidrOctet = n;
  let nextCidr = `${vnetCidrBase}.${cidrOctet}.0/24`;
  while (existingCidrs.has(nextCidr) && cidrOctet < 255) {
    cidrOctet += 1;
    nextCidr = `${vnetCidrBase}.${cidrOctet}.0/24`;
  }

  updated.targetVNet.subnetInfoList = [
    ...existingSubnets,
    {
      name: nextName,
      ipv4_CIDR: nextCidr,
      description: 'a recommended subnet for migration',
      zone: '',
    },
  ];
  return updated;
}

// Delete a subnet (preserving at least 1) and reassign node groups referencing it.
export function deleteTargetSubnet(
  candidate: RecommendedInfra,
  subIdx: number
): RecommendedInfra {
  if ((candidate.targetVNet?.subnetInfoList?.length || 0) <= 1) {
    return candidate;
  }
  const updated = cloneCandidate(candidate);
  const deleted = updated.targetVNet.subnetInfoList[subIdx];
  if (!deleted) return updated;

  updated.targetVNet.subnetInfoList.splice(subIdx, 1);
  const fallback = updated.targetVNet.subnetInfoList[0];
  if (fallback && updated.targetInfra?.nodeGroups) {
    updated.targetInfra.nodeGroups.forEach((ng) => {
      if (ng.subnetId === deleted.name) {
        ng.subnetId = fallback.name;
      }
    });
  }
  return updated;
}

// Update SSH key fields and synchronize node group sshKeyId references on rename.
export function tuneTargetSshKeyProperty(
  candidate: RecommendedInfra,
  key: EditableSshKeyField,
  value: string
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  updated.targetSshKey[key] = value;

  if (key === 'name' && updated.targetInfra?.nodeGroups) {
    updated.targetInfra.nodeGroups.forEach((ng) => {
      ng.sshKeyId = value;
    });
  }
  return updated;
}

// Update security group fields and synchronize node group securityGroupIds on rename.
export function tuneTargetSecurityGroupProperty(
  candidate: RecommendedInfra,
  sgIdx: number,
  key: EditableSecurityGroupField,
  value: string
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const sg = updated.targetSecurityGroupList?.[sgIdx];
  if (!sg) return updated;

  const oldSgName = sg.name;
  sg[key] = value;

  if (key === 'name' && updated.targetInfra?.nodeGroups) {
    updated.targetInfra.nodeGroups.forEach((ng) => {
      if (ng.securityGroupIds) {
        ng.securityGroupIds = ng.securityGroupIds.map((sgId) =>
          sgId === oldSgName ? value : sgId
        );
      }
    });
  }
  return updated;
}

// Add a firewall rule to a security group.
export function addTargetFirewallRule(
  candidate: RecommendedInfra,
  sgIdx: number,
  input: FirewallRuleInput
): RecommendedInfra {
  if (!input.ports) return candidate;
  const updated = cloneCandidate(candidate);
  const sg = updated.targetSecurityGroupList?.[sgIdx];
  if (!sg) return updated;

  const rules = sg.firewallRules || [];
  sg.firewallRules = [
    ...rules,
    {
      Direction: input.direction,
      Protocol: input.protocol.toUpperCase(),
      CIDR: input.cidr,
      Ports: input.ports,
    },
  ];
  return updated;
}

// Delete a firewall rule from a security group.
export function deleteTargetFirewallRule(
  candidate: RecommendedInfra,
  sgIdx: number,
  ruleIdx: number
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const sg = updated.targetSecurityGroupList?.[sgIdx];
  if (!sg) return updated;

  sg.firewallRules = (sg.firewallRules || []).filter((_, idx) => idx !== ruleIdx);
  return updated;
}

// Add an empty security group linked to the current VNet and connectionName.
export function addTargetSecurityGroup(candidate: RecommendedInfra): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const existing = updated.targetSecurityGroupList || [];
  const n = existing.length + 1;
  const newSg: TargetSecurityGroup = {
    name: `${updated.targetVNet?.name || 'sg'}-sg-${n}`,
    connectionName: updated.targetVNet?.connectionName || '',
    vNetId: updated.targetVNet?.name || '',
    description: '',
    firewallRules: [],
  };
  updated.targetSecurityGroupList = [...existing, newSg];
  return updated;
}

// Delete a security group and remove references from all node groups.
export function deleteTargetSecurityGroup(
  candidate: RecommendedInfra,
  sgIdx: number
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const deleted = updated.targetSecurityGroupList?.[sgIdx];
  if (!deleted) return updated;

  updated.targetSecurityGroupList.splice(sgIdx, 1);
  if (updated.targetInfra?.nodeGroups) {
    updated.targetInfra.nodeGroups.forEach((ng) => {
      if (ng.securityGroupIds) {
        ng.securityGroupIds = ng.securityGroupIds.filter((id) => id !== deleted.name);
      }
    });
  }
  return updated;
}

// Attach a security group to a node group if not already present.
export function addNodeGroupSecurityGroup(
  candidate: RecommendedInfra,
  ngIdx: number,
  sgName: string
): RecommendedInfra {
  if (!sgName) return candidate;
  const updated = cloneCandidate(candidate);
  const ng = updated.targetInfra?.nodeGroups?.[ngIdx];
  if (!ng) return updated;

  if (!ng.securityGroupIds) ng.securityGroupIds = [];
  if (!ng.securityGroupIds.includes(sgName)) {
    ng.securityGroupIds.push(sgName);
  }
  return updated;
}

// Detach a security group from a node group.
export function removeNodeGroupSecurityGroup(
  candidate: RecommendedInfra,
  ngIdx: number,
  sgName: string
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const ng = updated.targetInfra?.nodeGroups?.[ngIdx];
  if (!ng?.securityGroupIds) return updated;

  ng.securityGroupIds = ng.securityGroupIds.filter((id) => id !== sgName);
  return updated;
}

function ensureTargetNlbNested(nlb: TargetNlb): void {
  if (!nlb.listener) {
    nlb.listener = { protocol: 'TCP', port: '' };
  }
  if (!nlb.targetGroup) {
    nlb.targetGroup = { protocol: 'TCP', port: '', nodeGroupId: '' };
  }
  if (!nlb.healthChecker) {
    nlb.healthChecker = { interval: 10, timeout: 10, threshold: 3 };
  }
}

// Update a typed field on an NLB entry using an exhaustive switch.
export function tuneTargetNlbProperty(
  candidate: RecommendedInfra,
  nlbIdx: number,
  field: EditableNlbField,
  value: string | number
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const nlb = updated.targetNlbList?.[nlbIdx];
  if (!nlb) return updated;

  ensureTargetNlbNested(nlb);

  switch (field) {
    case 'type':
      nlb.type = String(value);
      break;
    case 'scope':
      nlb.scope = String(value);
      break;
    case 'description':
      nlb.description = String(value);
      break;
    case 'listener.protocol':
      nlb.listener.protocol = String(value);
      break;
    case 'listener.port':
      nlb.listener.port = String(value);
      break;
    case 'targetGroup.nodeGroupId':
      nlb.targetGroup.nodeGroupId = String(value);
      break;
    case 'targetGroup.protocol':
      nlb.targetGroup.protocol = String(value);
      break;
    case 'targetGroup.port':
      nlb.targetGroup.port = String(value);
      break;
    case 'healthChecker.interval':
      nlb.healthChecker.interval = toPositiveInt(value, nlb.healthChecker.interval || 10);
      break;
    case 'healthChecker.timeout':
      nlb.healthChecker.timeout = toPositiveInt(value, nlb.healthChecker.timeout || 10);
      break;
    case 'healthChecker.threshold':
      nlb.healthChecker.threshold = toPositiveInt(value, nlb.healthChecker.threshold || 3);
      break;
  }

  return updated;
}

// Append a default post-deployment script phase.
export function addPostScriptPhase(candidate: RecommendedInfra): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  if (!updated.targetInfra) return updated;
  const existing = updated.targetInfra.postScript?.phases || [];
  updated.targetInfra.postScript = {
    phases: [
      ...existing,
      {
        command: ['sudo apt-get update -y'],
      },
    ],
  };
  return updated;
}

// Remove a post-deployment script phase and clear postScript if none remain.
export function removePostScriptPhase(
  candidate: RecommendedInfra,
  phaseIdx: number
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const phases = updated.targetInfra?.postScript?.phases;
  if (!phases) return updated;

  const nextPhases = phases.filter((_, idx) => idx !== phaseIdx);
  if (nextPhases.length === 0) {
    delete updated.targetInfra.postScript;
  } else {
    updated.targetInfra.postScript = { phases: nextPhases };
  }
  return updated;
}

// Update a single field on a post-deployment script phase.
export function updatePostScriptPhase(
  candidate: RecommendedInfra,
  phaseIdx: number,
  field: EditablePostScriptField,
  value: string | boolean
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const phase = updated.targetInfra?.postScript?.phases?.[phaseIdx];
  if (!phase) return updated;

  if (field === 'commandsText') {
    phase.command = String(value).split('\n');
  } else if (field === 'continueOnError') {
    if (value) {
      phase.continueOnError = true;
    } else {
      delete phase.continueOnError;
    }
  } else {
    const trimmed = String(value).trim();
    if (trimmed) {
      phase[field] = trimmed;
    } else {
      delete phase[field];
    }
  }
  return updated;
}

// Trim whitespace and drop blank lines from a post-deployment script phase command list.
export function normalizePostScriptCommands(
  candidate: RecommendedInfra,
  phaseIdx: number
): RecommendedInfra {
  const updated = cloneCandidate(candidate);
  const phase = updated.targetInfra?.postScript?.phases?.[phaseIdx];
  if (!phase || !Array.isArray(phase.command)) return updated;

  phase.command = phase.command.map((line) => line.trim()).filter(Boolean);
  return updated;
}
