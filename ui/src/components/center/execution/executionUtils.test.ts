import { describe, expect, it } from 'vitest';
import type { CloudModelEnvelope, OnpremInfra, OnpremModelEnvelope, RecommendedInfra, TargetNlb } from '../../../types/migration';
import {
  buildEffectiveCloudModel,
  buildSeededNlbList,
  composeSeededName,
  extractLatestUpstreamProgress,
  formatProgressEntry,
  isGpuSpecId,
  parseProvisionedVmsFromDetail,
  resolveDraftCloudModel,
  resolveEffectiveSourceInfo,
} from './executionUtils';

function makeRecommendedInfra(): RecommendedInfra {
  return {
    status: 'highly-matched',
    description: 'test infra',
    targetCloud: { csp: 'aws', region: 'ap-northeast-2' },
    targetInfra: {
      name: 'mig-infra',
      description: 'desc',
      nodeGroups: [
        {
          name: 'ng-web',
          nodeGroupSize: 2,
          label: {},
          description: '',
          connectionName: 'aws-ap-northeast-2',
          specId: 'aws+ap-northeast-2+t3.medium',
          imageId: 'aws+ap-northeast-2+ami-001',
          vNetId: 'vnet-01',
          subnetId: 'subnet-01',
          securityGroupIds: ['sg-01'],
          sshKeyId: 'key-01',
          rootDiskSize: 30,
        },
      ],
    },
    targetVNet: {
      name: 'vnet-01',
      connectionName: 'aws-ap-northeast-2',
      cidrBlock: '10.0.0.0/16',
      subnetInfoList: [{ name: 'subnet-01', ipv4_CIDR: '10.0.1.0/24', description: '' }],
      description: '',
    },
    targetSshKey: {
      name: 'key-01',
      connectionName: 'aws-ap-northeast-2',
      description: '',
    },
    targetSecurityGroupList: [],
    targetSpecList: [
      {
        id: 'aws+ap-northeast-2+custom-accel',
        cspSpecName: 'custom-accel',
        acceleratorCount: 2,
        acceleratorModel: 'L40S',
      },
      {
        id: 'aws+ap-northeast-2+t3.medium',
        cspSpecName: 't3.medium',
      },
    ],
  };
}

function makeSourceModel(id: string, name: string, count: number): OnpremModelEnvelope {
  const infra: OnpremInfra = {
    network: { ipv4Networks: {}, ipv6Networks: {} },
    nodes: Array.from({ length: count }).map((_, i) => ({
      machineId: `${id}-m${i}`,
      hostname: `host-${i}`,
      cpu: { architecture: 'x86_64', cores: 2, cpus: 1, maxSpeed: 2.5, model: 'Xeon', threads: 4, vendor: 'Intel' },
      memory: { available: 4, totalSize: 8, type: 'DDR4' },
      rootDisk: { label: '', totalSize: 30, type: 'SSD' },
      interfaces: [],
      routingTable: [],
      firewallTable: [],
      os: { id: 'ubuntu', idLike: 'debian', name: 'Ubuntu', prettyName: 'Ubuntu 22.04', version: '22.04', versionCodename: 'jammy', versionId: '22.04' },
    })),
  };
  return { id, name, onpremiseInfraModel: infra };
}

describe('executionUtils', () => {
  it('formats progress entries and picks the latest non-empty upstream progress', () => {
    expect(formatProgressEntry(null)).toBeNull();
    expect(formatProgressEntry('  Provisioning  ')).toBe('Provisioning');
    expect(formatProgressEntry({ title: 'VM Create', info: '2/3 ready' })).toBe('VM Create: 2/3 ready');
    expect(formatProgressEntry({ title: 'Init', message: 'Init' })).toBe('Init');
    expect(extractLatestUpstreamProgress(['step 1', { title: 'step 2', info: 'running' }, '   '])).toBe(
      'step 2: running'
    );
    expect(extractLatestUpstreamProgress([])).toBeNull();
  });

  it('composes seeded names, overrides infra name, and seeds NLB target groups immutably', () => {
    expect(composeSeededName('mig-infra', 'prod')).toBe('prod-mig-infra');
    expect(composeSeededName('mig-infra', '   ')).toBe('mig-infra');
    expect(composeSeededName('', 'prod')).toBe('');

    const base = makeRecommendedInfra();
    const effective = buildEffectiveCloudModel(base, ' custom-infra ');
    expect(base.targetInfra.name).toBe('mig-infra');
    expect(effective.targetInfra.name).toBe('custom-infra');

    const nlbs: TargetNlb[] = [
      {
        description: 'nlb',
        type: 'PUBLIC',
        scope: 'REGION',
        listener: { protocol: 'TCP', port: '80' },
        targetGroup: { protocol: 'TCP', port: '8080', nodeGroupId: 'ng-web' },
        healthChecker: { interval: 10, timeout: 10, threshold: 3 },
      },
    ];
    const seeded = buildSeededNlbList(nlbs, 'stg');
    expect(nlbs[0].targetGroup.nodeGroupId).toBe('ng-web');
    expect(seeded[0].targetGroup.nodeGroupId).toBe('stg-ng-web');
  });

  it('detects GPU specs from model metadata and instance naming patterns', () => {
    const model = makeRecommendedInfra();
    expect(isGpuSpecId('aws+ap-northeast-2+custom-accel', model)).toBe(true);
    expect(isGpuSpecId('aws+ap-northeast-2+g4dn.xlarge', model)).toBe(true);
    expect(isGpuSpecId('azure+koreacentral+Standard_NC6s_v3', null)).toBe(true);
    expect(isGpuSpecId('aws+ap-northeast-2+t3.medium', model)).toBe(false);
  });

  it('parses provisioned VMs from direct and nested detail payloads', () => {
    expect(parseProvisionedVmsFromDetail(null)).toEqual([]);
    expect(
      parseProvisionedVmsFromDetail({
        node: [
          {
            name: 'vm-1',
            specId: 't3.medium',
            publicIP: '1.2.3.4',
            privateIP: '10.0.1.5',
          },
        ],
      })
    ).toEqual([
      {
        name: 'vm-1',
        specId: 't3.medium',
        publicIp: '1.2.3.4',
        privateIp: '10.0.1.5',
        status: 'Running',
        systemMessage: '',
      },
    ]);

    expect(
      parseProvisionedVmsFromDetail({
        infraInfo: {
          node: [
            {
              id: 'vm-2',
              spec: 'g4dn.xlarge',
              systemMessage: 'quota exceeded',
            },
          ],
        },
      })
    ).toEqual([
      {
        name: 'vm-2',
        specId: 'g4dn.xlarge',
        publicIp: 'N/A',
        privateIp: 'N/A',
        status: 'Failed',
        systemMessage: 'quota exceeded',
      },
    ]);
  });

  it('resolves effective source info by lineage first and count match fallback second', () => {
    const srcA = makeSourceModel('src-1', 'Lineage Source', 4);
    const srcB = makeSourceModel('src-2', 'Count Matched', 2);
    const cloudWithLineage: CloudModelEnvelope = {
      id: 'tgt-1',
      name: 'Target',
      cloudInfraModel: makeRecommendedInfra(),
      lineage: { sourceModelId: 'src-1' },
    };

    expect(
      resolveEffectiveSourceInfo({
        selectedCloudModel: cloudWithLineage,
        savedSourceModels: [srcA, srcB],
        selectedSourceModel: srcB,
        refinedSourceInfra: null,
      }).modelName
    ).toBe('Lineage Source');

    expect(
      resolveEffectiveSourceInfo({
        selectedCloudModel: {
          id: 'tgt-2',
          name: 'Target 2',
          cloudInfraModel: makeRecommendedInfra(),
        },
        savedSourceModels: [srcA, srcB],
        selectedSourceModel: null,
        refinedSourceInfra: null,
      }).modelName
    ).toBe('Count Matched');
  });

  it('creates draft cloud model envelope only when unsaved draft exists', () => {
    const candidate = makeRecommendedInfra();
    expect(
      resolveDraftCloudModel({
        hasUnsavedCloudDraft: false,
        editedCandidate: candidate,
        selectedCloudModel: null,
      })
    ).toBeNull();

    const draft = resolveDraftCloudModel({
      hasUnsavedCloudDraft: true,
      editedCandidate: candidate,
      selectedCloudModel: null,
      selectedSourceModelName: 'My Source',
    });
    expect(draft?.id).toBe('candidate-draft');
    expect(draft?.stage).toBe('target');
    expect(draft?.cloudInfraModel.targetCloud.csp).toBe('aws');
  });
});
