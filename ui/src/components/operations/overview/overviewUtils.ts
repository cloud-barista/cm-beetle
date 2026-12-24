import type { MigrationJob } from '../../../store/migrationStore';
import type { JsonRecord } from '../../../types/beetleApi';
import type { CloudModelEnvelope, RecommendedInfra, TargetNlb } from '../../../types/migration';
import { parseDiscreteTcpPorts } from '../../../utils/nodeLineage';
import type {
  ActiveNodeRow,
  LiveNlbItem,
  LiveNodeItem,
  LiveSecurityGroupSummary,
  LiveSpecSummary,
  LoadedInfraDetail,
  MigratedStorageItem,
  NormalizedSecurityGroup,
  OverviewCloudModel,
  OverviewFirewallRule,
  OverviewNodeGroup,
  OverviewSubnetItem,
} from './overviewTypes';

export const SAMPLE_INFRA_ID = 'sample-aws-infra-01';
export const SAMPLE_STORAGE_ID = 'sample-aws-object-storage-01';

export const SAMPLE_STORAGE_DETAIL: MigratedStorageItem = {
  resourceType: 'ObjectStorage',
  id: SAMPLE_STORAGE_ID,
  uid: 'sample-aws-object-storage-01-uid-001',
  name: SAMPLE_STORAGE_ID,
  connectionName: 'aws-ap-northeast-2',
  connectionConfig: {
    configName: 'aws-ap-northeast-2',
    providerName: 'AWS',
    driverName: 'aws-driver-v1.0',
    credentialName: 'aws-credential',
    credentialHolder: 'admin',
    regionZoneInfo: {
      assignedRegion: 'ap-northeast-2',
      assignedZone: 'ap-northeast-2a',
    },
  },
  description: 'Sample object storage for UI demo',
  status: 'Available',
  creationDate: '2026-07-23T10:00:00Z',
  contents: [
    {
      key: 'sample-data-01.csv',
      size: 1024500,
      sizeBytes: 1024500,
      storageClass: 'STANDARD',
      eTag: '9b2cf535f27731c974343645a3985328',
      lastModified: '2026-07-23T10:05:00Z',
    },
    {
      key: 'backup-config.json',
      size: 45200,
      sizeBytes: 45200,
      storageClass: 'STANDARD',
      eTag: '4a1bf535f27731c974343645a3989912',
      lastModified: '2026-07-23T10:10:00Z',
    },
  ],
};

export const SAMPLE_INFRA_DETAIL: LoadedInfraDetail = {
  name: SAMPLE_INFRA_ID,
  description: 'Sample AWS Multi-Cloud Migrated Infrastructure (Demo)',
  targetCloud: {
    csp: 'aws',
    region: 'ap-northeast-2',
  },
  targetVNet: {
    name: 'sample-vnet-aws-01',
    cidrBlock: '10.0.0.0/16',
    subnetInfoList: [
      { name: 'sample-subnet-aws-01', ipv4_CIDR: '10.0.1.0/24', cidrBlock: '10.0.1.0/24', description: '' },
      { name: 'sample-subnet-aws-02', ipv4_CIDR: '10.0.2.0/24', cidrBlock: '10.0.2.0/24', description: '' },
    ],
  },
  targetSecurityGroupList: [
    {
      name: 'sample-sg-aws-01',
      connectionName: 'aws-ap-northeast-2',
      vNetId: 'sample-vnet-aws-01',
      description: '',
      firewallRules: [
        { protocol: 'tcp', dstPorts: '22', cidr: '0.0.0.0/0', direction: 'inbound' },
        { protocol: 'tcp', dstPorts: '80, 443', cidr: '0.0.0.0/0', direction: 'inbound' },
        { protocol: 'tcp', dstPorts: '8080, 8056', cidr: '10.0.0.0/16', direction: 'inbound' },
      ],
    },
  ],
  targetSshKey: {
    name: 'sample-key-aws-01',
    fingerprint: 'SHA256:x9A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U',
  },
  targetNlbList: [
    {
      name: 'sample-nlb-aws-01',
      listenerPort: '80',
      targetPort: '8080',
      protocol: 'TCP',
      healthCheck: 'HTTP /healthz',
    },
  ],
  vms: [
    {
      name: 'sample-web-node-01',
      specId: 'aws+ap-northeast-2+t3.small',
      publicIp: '54.180.12.101',
      privateIp: '10.0.1.15',
    },
    {
      name: 'sample-app-node-01',
      specId: 'aws+ap-northeast-2+t3.medium',
      publicIp: '54.180.12.102',
      privateIp: '10.0.1.25',
    },
  ],
};

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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

export function nextStorageDeleteReqId(): string {
  return `req-del-storage-${Date.now()}`;
}

export function extractCspAndRegionFromConnection(connName?: string): {
  csp: string;
  region: string;
} {
  if (!connName) return { csp: 'AWS', region: 'ap-northeast-2' };
  const parts = connName.split('-');
  if (parts.length >= 2) {
    return {
      csp: parts[0].toUpperCase(),
      region: parts.slice(1).join('-'),
    };
  }
  return { csp: connName.toUpperCase(), region: 'ap-northeast-2' };
}

export function getStorageIdentifier(storage: MigratedStorageItem, fallbackIdx = 0): string {
  return storage.name || storage.bucketName || storage.id || `storage-${fallbackIdx + 1}`;
}

export function mergeMigratedStorages(rawList: unknown): MigratedStorageItem[] {
  const storageList = Array.isArray(rawList) ? rawList.filter(isJsonRecord) : [];
  const map = new Map<string, MigratedStorageItem>();
  map.set(SAMPLE_STORAGE_ID, SAMPLE_STORAGE_DETAIL);

  for (const raw of storageList) {
    const item = raw as unknown as MigratedStorageItem;
    const key = item.id || item.name || item.bucketName;
    if (key) {
      map.set(key, item);
    }
  }

  return Array.from(map.values());
}

export function isGpuSpec(specId: string, specList?: LiveSpecSummary[]): boolean {
  if (!specId) return false;
  const s = specId.toLowerCase();
  if (Array.isArray(specList)) {
    const matched = specList.find((sp) => {
      const id = typeof sp.id === 'string' ? sp.id.toLowerCase() : '';
      const cspSpecName = typeof sp.cspSpecName === 'string' ? sp.cspSpecName.toLowerCase() : '';
      return id === s || cspSpecName === s || (cspSpecName !== '' && s.endsWith(cspSpecName));
    });
    if (matched) {
      const accelCount = readNumber(matched, 'acceleratorCount', 'AcceleratorCount');
      const hasModel =
        typeof matched.acceleratorModel === 'string' && matched.acceleratorModel.trim() !== '';
      return accelCount > 0 || hasModel;
    }
  }
  return (
    s.includes('gpu') ||
    s.includes('g4dn.') ||
    s.includes('g5.') ||
    s.includes('g5g.') ||
    s.includes('g6.') ||
    s.includes('g2-') ||
    s.includes('p3.') ||
    s.includes('p4d') ||
    s.includes('p5.') ||
    s.includes('a2-') ||
    s.includes('a3-') ||
    s.includes('standard_nc') ||
    s.includes('standard_nd') ||
    s.includes('standard_nv') ||
    s.includes('tesla') ||
    s.includes('a100') ||
    s.includes('h100')
  );
}

export function isValidEndpointHost(host?: string): boolean {
  if (!host || host === 'N/A') return false;
  return /^[a-zA-Z0-9.-]+$/.test(host.trim());
}

function toTargetNlb(item: LiveNlbItem): TargetNlb {
  return {
    name: item.name || item.id,
    description: item.description || '',
    type: item.type || 'PUBLIC',
    scope: item.scope || 'REGION',
    listener: item.listener || {
      protocol: item.protocol || 'TCP',
      port: item.listenerPort || '80',
    },
    targetGroup: item.targetGroup || {
      protocol: item.protocol || 'TCP',
      port: item.targetPort || '8080',
      nodeGroupId: '',
    },
    healthChecker: item.healthChecker || {
      interval: 10,
      timeout: 10,
      threshold: 3,
    },
  };
}

export function inferSubnetCidr(
  subnetName: string,
  idx: number,
  liveNodes: LiveNodeItem[],
  activeSavedModel?: CloudModelEnvelope
): string {
  const savedSub = activeSavedModel?.cloudInfraModel?.targetVNet?.subnetInfoList?.find(
    (s) => s.name === subnetName
  ) as OverviewSubnetItem | undefined;
  const savedCidr = savedSub?.ipv4_CIDR || savedSub?.cidrBlock;
  if (savedCidr) {
    return savedCidr;
  }
  const nodeInSub = liveNodes.find((n) => {
    const priv = n.privateIP || n.privateIp;
    return n.subnetId === subnetName && priv && priv !== 'N/A';
  });
  const privIp = nodeInSub?.privateIP || nodeInSub?.privateIp || '';
  const octets = privIp.split('.');
  if (octets.length === 4) {
    return `${octets[0]}.${octets[1]}.${octets[2]}.0/24`;
  }
  return `10.0.${idx + 1}.0/24`;
}

export function extractLiveSubnets(
  liveNodes: LiveNodeItem[],
  extractedSubnetName: string,
  activeSavedModel?: CloudModelEnvelope
): OverviewSubnetItem[] {
  const uniqueLiveSubnets = Array.from(
    new Set(liveNodes.map((n) => n.subnetId).filter((id): id is string => Boolean(id)))
  );
  if (uniqueLiveSubnets.length === 0) {
    return [
      {
        name: extractedSubnetName,
        ipv4_CIDR: '10.0.1.0/24',
        cidrBlock: '10.0.1.0/24',
        description: '',
      },
    ];
  }
  return uniqueLiveSubnets.map((subName, idx) => {
    const cidr = inferSubnetCidr(subName, idx, liveNodes, activeSavedModel);
    return {
      name: subName,
      ipv4_CIDR: cidr,
      cidrBlock: cidr,
      description: '',
    };
  });
}

export function resolveTargetSecurityGroups(params: {
  extractedSgNames: string[];
  liveSecurityGroups: LiveSecurityGroupSummary[];
  knownModelSecurityGroups: NormalizedSecurityGroup[];
  loadedInfraDetail: LoadedInfraDetail | null;
  vNetId: string;
}): NormalizedSecurityGroup[] {
  const {
    extractedSgNames,
    liveSecurityGroups,
    knownModelSecurityGroups,
    loadedInfraDetail,
    vNetId,
  } = params;

  const resolveRules = (
    sgName: string
  ): { rules: OverviewFirewallRule[]; isFallback: boolean } => {
    const liveMatch = liveSecurityGroups.find(
      (sg) =>
        sg.name === sgName ||
        sg.cspSecurityGroupId === sgName ||
        (sg.name && (sgName.includes(sg.name) || sg.name.includes(sgName)))
    );
    if (liveMatch && Array.isArray(liveMatch.rules) && liveMatch.rules.length > 0) {
      const inboundRules: OverviewFirewallRule[] = liveMatch.rules
        .filter((r) => String(r.direction || 'inbound').toLowerCase() !== 'outbound')
        .map((r) => ({
          protocol: r.protocol || 'tcp',
          dstPorts:
            r.fromPort && r.toPort && r.fromPort !== r.toPort
              ? `${r.fromPort}-${r.toPort}`
              : String(r.fromPort || r.toPort || '22'),
          fromPort: r.fromPort,
          toPort: r.toPort,
          cidr: r.cidr || '0.0.0.0/0',
          direction: r.direction || 'inbound',
        }));
      if (inboundRules.length > 0) {
        return { rules: inboundRules, isFallback: false };
      }
    }

    const modelMatch = knownModelSecurityGroups.find(
      (sg) =>
        sg.name === sgName ||
        (sg.name && (sgName.includes(sg.name) || sg.name.includes(sgName)))
    );
    if (modelMatch && Array.isArray(modelMatch.firewallRules) && modelMatch.firewallRules.length > 0) {
      return { rules: modelMatch.firewallRules, isFallback: false };
    }

    return { rules: [{ protocol: 'tcp', dstPorts: '22, 80, 443' }], isFallback: true };
  };

  if (extractedSgNames.length > 0) {
    return extractedSgNames.map((sgName) => {
      const resolved = resolveRules(sgName);
      return {
        name: sgName,
        connectionName: '',
        vNetId,
        description: '',
        firewallRules: resolved.rules,
        isFallback: resolved.isFallback,
      };
    });
  }

  if (
    Array.isArray(loadedInfraDetail?.targetSecurityGroupList) &&
    loadedInfraDetail.targetSecurityGroupList.length > 0
  ) {
    return loadedInfraDetail.targetSecurityGroupList.map((sg) => ({
      ...sg,
      connectionName: sg.connectionName || '',
      vNetId: sg.vNetId || vNetId,
      description: sg.description || '',
      firewallRules: sg.firewallRules || [],
      isFallback: false,
    }));
  }

  return [
    {
      name: 'sg-default',
      connectionName: '',
      vNetId,
      description: '',
      firewallRules: [{ protocol: 'tcp', dstPorts: '22, 80, 443' }],
      isFallback: true,
    },
  ];
}

export function buildOverviewCloudModel(params: {
  selectedInfraId: string;
  loadedInfraDetail: LoadedInfraDetail | null;
  liveNodes: LiveNodeItem[];
  liveNlbs: LiveNlbItem[];
  hasFetchedLiveNlbs: boolean;
  activeSavedModel?: CloudModelEnvelope;
  activeJobInfra?: MigrationJob;
  extractedVNetName: string;
  extractedSubnetName: string;
  extractedSshKeyName: string;
  extractedSgNames: string[];
  extractedSubnetsList: OverviewSubnetItem[];
  targetSecurityGroupList: NormalizedSecurityGroup[];
}): OverviewCloudModel {
  const {
    selectedInfraId,
    loadedInfraDetail,
    liveNodes,
    liveNlbs,
    hasFetchedLiveNlbs,
    activeSavedModel,
    activeJobInfra,
    extractedVNetName,
    extractedSubnetName,
    extractedSshKeyName,
    extractedSgNames,
    extractedSubnetsList,
    targetSecurityGroupList,
  } = params;

  const firstNode = liveNodes[0];

  const liveDerivedNodeGroups: OverviewNodeGroup[] =
    liveNodes.length > 0
      ? Array.from(
          new Set(
            liveNodes.map(
              (n) => n.nodeGroupId || n.subGroupId || n.name?.replace(/-\d+$/, '') || 'default-group'
            )
          )
        ).map((ngId) => {
          const ngNodes = liveNodes.filter(
            (n) =>
              (n.nodeGroupId || n.subGroupId || n.name?.replace(/-\d+$/, '') || 'default-group') ===
              ngId
          );
          const firstNgNode = ngNodes[0] || {};
          const specObj =
            firstNgNode.spec && typeof firstNgNode.spec === 'object' ? firstNgNode.spec : undefined;
          const specName =
            (typeof specObj?.cspSpecName === 'string' && specObj.cspSpecName) ||
            firstNgNode.cspSpecName ||
            firstNgNode.specId ||
            'c5.large';
          const vcpu =
            (typeof specObj?.vCPU === 'number' ? specObj.vCPU : undefined) ||
            firstNgNode.vCPU ||
            (specName.includes('small') ? 2 : specName.includes('xlarge') ? 4 : 2);
          const memGiB =
            (typeof specObj?.memoryGiB === 'number' ? specObj.memoryGiB : undefined) ||
            firstNgNode.memoryGiB ||
            (specName.includes('xlarge') ? 16 : 4);
          const imageName = firstNgNode.cspImageName || firstNgNode.imageId || 'ubuntu-22.04';
          const diskSize = firstNgNode.rootDiskSize || 30;

          return {
            name: ngId,
            specId: specName,
            vCPU: vcpu,
            memoryGiB: memGiB,
            nodeGroupSize: ngNodes.length,
            imageId: imageName,
            rootDiskSize: diskSize,
            vNetId: extractedVNetName,
            subnetId: firstNgNode.subnetId || extractedSubnetName,
            securityGroupIds: firstNgNode.securityGroupIds || extractedSgNames,
            sshKeyId: extractedSshKeyName,
            connectionName: '',
            description: '',
            label: firstNgNode.label || {},
            deployedNodes: ngNodes,
          };
        })
      : [];

  const hasProvisionedJobNlb =
    activeJobInfra?.nlbStatus === 'Success' || activeJobInfra?.nlbStatus === 'Provisioning';

  const resolveActiveNlbList = (modelNlbs?: TargetNlb[]): TargetNlb[] | undefined => {
    if (selectedInfraId === SAMPLE_INFRA_ID) {
      if (modelNlbs && modelNlbs.length > 0) return modelNlbs;
      return (SAMPLE_INFRA_DETAIL.targetNlbList || []).map(toTargetNlb);
    }
    if (liveNlbs.length > 0) {
      return liveNlbs.map(toTargetNlb);
    }
    if (!hasFetchedLiveNlbs && hasProvisionedJobNlb && activeJobInfra?.targetNlbList?.length) {
      return activeJobInfra.targetNlbList;
    }
    return undefined;
  };

  if (activeSavedModel?.cloudInfraModel) {
    const base = activeSavedModel.cloudInfraModel;
    const baseSubnets: OverviewSubnetItem[] = (base.targetVNet?.subnetInfoList || []).map((s) => ({
      ...s,
    }));
    const mergedSubnets = [...baseSubnets];
    extractedSubnetsList.forEach((liveSub) => {
      if (!mergedSubnets.some((s) => s.name === liveSub.name)) {
        mergedSubnets.push(liveSub);
      }
    });

    const enrichedNodeGroups: OverviewNodeGroup[] = (base.targetInfra?.nodeGroups || []).map(
      (ng) => {
        const ngNodes = liveNodes.filter(
          (n) =>
            n.nodeGroupId === ng.name ||
            n.subGroupId === ng.name ||
            n.name === ng.name ||
            (typeof n.name === 'string' && n.name.startsWith(`${ng.name}-`))
        );
        const liveSubnetId = ngNodes[0]?.subnetId;
        return {
          ...ng,
          subnetId: liveSubnetId || ng.subnetId || mergedSubnets[0]?.name || extractedSubnetName,
          deployedNodes: ngNodes,
        };
      }
    );

    const matchedLiveNodesCount = enrichedNodeGroups.reduce(
      (sum, ng) => sum + (Array.isArray(ng.deployedNodes) ? ng.deployedNodes.length : 0),
      0
    );
    const finalNodeGroups =
      liveNodes.length > 0 && matchedLiveNodesCount === 0
        ? liveDerivedNodeGroups
        : enrichedNodeGroups;

    const normalizedSgs: NormalizedSecurityGroup[] = (
      base.targetSecurityGroupList || targetSecurityGroupList
    ).map((sg) => ({
      ...sg,
      connectionName: sg.connectionName || '',
      vNetId: sg.vNetId || extractedVNetName,
      description: sg.description || '',
      firewallRules: sg.firewallRules || [],
    }));

    return {
      ...base,
      name:
        loadedInfraDetail?.name ||
        base.targetInfra?.name ||
        activeSavedModel.name ||
        selectedInfraId ||
        'migrated-infra',
      targetNlbList: resolveActiveNlbList(base.targetNlbList),
      targetVNet: {
        ...base.targetVNet,
        subnetInfoList: mergedSubnets.length > 0 ? mergedSubnets : extractedSubnetsList,
      },
      targetSecurityGroupList: normalizedSgs,
      targetInfra: {
        ...base.targetInfra,
        nodeGroups: finalNodeGroups,
      },
    };
  }

  const infraName =
    loadedInfraDetail?.name ||
    loadedInfraDetail?.id ||
    activeJobInfra?.infraId ||
    selectedInfraId ||
    'migrated-infra';

  const fallbackNodeGroups: OverviewNodeGroup[] =
    liveDerivedNodeGroups.length > 0
      ? liveDerivedNodeGroups
      : activeJobInfra?.vms && activeJobInfra.vms.length > 0
        ? [
            {
              name: 'worker-group',
              specId: activeJobInfra.vms[0]?.specId || 'c5.large',
              vCPU: 2,
              memoryGiB: 4,
              nodeGroupSize: activeJobInfra.vms.length,
              imageId: 'ubuntu-22.04',
              rootDiskSize: 30,
              vNetId: extractedVNetName,
              subnetId: extractedSubnetName,
              securityGroupIds: [],
              sshKeyId: extractedSshKeyName,
              connectionName: '',
              description: '',
              label: {},
            },
          ]
        : [
            {
              name: 'default-group',
              specId: 'c5.large',
              vCPU: 2,
              memoryGiB: 4,
              nodeGroupSize: 2,
              imageId: 'ubuntu-22.04',
              rootDiskSize: 30,
              vNetId: extractedVNetName,
              subnetId: extractedSubnetName,
              securityGroupIds: [],
              sshKeyId: extractedSshKeyName,
              connectionName: '',
              description: '',
              label: {},
            },
          ];

  const liveSpecs = liveNodes
    .map((n) => n.spec)
    .filter((sp): sp is LiveSpecSummary => Boolean(sp) && typeof sp === 'object');

  return {
    name: infraName,
    status: 'Running',
    description: 'Migrated Infra',
    targetCloud: {
      csp: (
        firstNode?.region?.providerName ||
        loadedInfraDetail?.id?.split('-')?.[1] ||
        activeJobInfra?.csp ||
        'AWS'
      ).toUpperCase(),
      region: firstNode?.region?.regionName || activeJobInfra?.region || 'ap-northeast-2',
    },
    targetVNet: {
      name: extractedVNetName,
      connectionName: '',
      description: '',
      cidrBlock: loadedInfraDetail?.targetVNet?.cidrBlock || '10.0.0.0/16',
      subnetInfoList: extractedSubnetsList,
    },
    targetSshKey: {
      name: extractedSshKeyName,
      connectionName: '',
      description: '',
    },
    targetSecurityGroupList,
    targetSpecList: liveSpecs,
    targetNlbList: resolveActiveNlbList(activeJobInfra?.targetNlbList),
    targetInfra: {
      name: infraName,
      description: 'Migrated Infra',
      nodeGroups: fallbackNodeGroups,
    },
  };
}

export function buildActiveNodes(params: {
  loadedInfraDetail: LoadedInfraDetail | null;
  activeJobInfra?: MigrationJob;
  currentCloudModel: OverviewCloudModel;
}): ActiveNodeRow[] {
  const { loadedInfraDetail, activeJobInfra, currentCloudModel } = params;

  if (loadedInfraDetail?.node && loadedInfraDetail.node.length > 0) {
    return loadedInfraDetail.node.map((n) => {
      const specObj = n.spec && typeof n.spec === 'object' ? n.spec : undefined;
      const specStr = typeof n.spec === 'string' ? n.spec : '';
      const publicIp = n.publicIP || n.publicIp || 'N/A';
      const privateIp = n.privateIP || n.privateIp || 'N/A';
      const hasIp = publicIp !== 'N/A' || privateIp !== 'N/A';
      return {
        name: n.name || n.id || 'node',
        specId:
          n.specId ||
          n.cspSpecName ||
          (typeof specObj?.cspSpecName === 'string' ? specObj.cspSpecName : '') ||
          specStr ||
          'c5.large',
        publicIp,
        privateIp,
        subnetId: n.subnetId || '',
        status: n.status || (hasIp ? 'Running' : 'Failed'),
        systemMessage: n.systemMessage || '',
        label: n.label,
        subGroupId: n.subGroupId || n.nodeGroupId || '',
        securityGroupIds: Array.isArray(n.securityGroupIds) ? n.securityGroupIds : [],
        zone: n.region?.zone || '',
        dataDiskIds: Array.isArray(n.dataDiskIds) ? n.dataDiskIds : [],
      };
    });
  }

  if (activeJobInfra?.vms && activeJobInfra.vms.length > 0) {
    return activeJobInfra.vms;
  }

  return (currentCloudModel.targetInfra?.nodeGroups || []).map((ng, idx) => ({
    name: `${ng.name}-${idx + 1}`,
    specId: ng.specId,
    publicIp: `54.180.${10 + idx}.${25 + idx}`,
    privateIp: `10.0.1.${100 + idx}`,
    subnetId: ng.subnetId || '',
    status: 'Running',
    systemMessage: '',
    label: ng.label as Record<string, string>,
    subGroupId: ng.name,
    securityGroupIds: Array.isArray(ng.securityGroupIds) ? ng.securityGroupIds : [],
  }));
}

export function resolveNodeServicePorts(params: {
  node: ActiveNodeRow;
  currentCloudModel: OverviewCloudModel;
  targetSecurityGroupList: NormalizedSecurityGroup[];
  lineagePorts?: number[];
}): number[] {
  const { node, currentCloudModel, targetSecurityGroupList, lineagePorts } = params;
  const portSet = new Set<number>(lineagePorts || []);
  const nodeGroups = currentCloudModel.targetInfra?.nodeGroups || [];
  const matchedNg = nodeGroups.find(
    (ng) =>
      ng.name &&
      (ng.name === node.subGroupId ||
        ng.name === node.name ||
        node.name.startsWith(`${ng.name}-`))
  );

  const nodeSgIds: string[] =
    Array.isArray(node.securityGroupIds) && node.securityGroupIds.length > 0
      ? node.securityGroupIds
      : Array.isArray(matchedNg?.securityGroupIds) && matchedNg.securityGroupIds.length > 0
        ? matchedNg.securityGroupIds
        : [];

  const allSgs: NormalizedSecurityGroup[] = [
    ...targetSecurityGroupList,
    ...(currentCloudModel.targetSecurityGroupList || []),
  ];

  const matchedSgs =
    nodeSgIds.length > 0
      ? allSgs.filter((sg) =>
          nodeSgIds.some(
            (id) => sg.name === id || (sg.name && (id.includes(sg.name) || sg.name.includes(id)))
          )
        )
      : allSgs.length === 1
        ? allSgs
        : [];

  for (const sg of matchedSgs) {
    if (sg.isFallback) continue;
    for (const rule of sg.firewallRules || []) {
      const dir = String(rule.direction || 'inbound').toLowerCase();
      const proto = String(rule.protocol || 'tcp').toLowerCase();
      if (dir === 'outbound' || (proto !== 'tcp' && proto !== 'all' && proto !== '*')) continue;
      for (const p of parseDiscreteTcpPorts(rule.dstPorts ?? rule.fromPort, rule.toPort)) {
        portSet.add(p);
      }
    }
  }

  return Array.from(portSet).sort((a, b) => a - b);
}

// Re-export RecommendedInfra type check so buildOverviewCloudModel stays assignable to TopologyMap.
export type { RecommendedInfra };
