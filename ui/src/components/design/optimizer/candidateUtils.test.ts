import { describe, expect, it } from 'vitest';
import type { CloudModelEnvelope, NodeGroup, RecommendedInfra } from '../../../types/migration';
import {
  extractCloudInfraPayload,
  extractInstanceType,
  formatMemory,
  formatOsName,
  formatPrettyCspName,
  formatRecommendPhase,
  getGpuInfo,
  getImageInfo,
  getSpecInfo,
  normalizeCandidateForExport,
  resolveNodeGroupSecurityGroups,
  summarizeCandidateGpu,
} from './candidateUtils';

function makeCandidate(): RecommendedInfra {
  return {
    status: 'highly-matched',
    description: 'sample',
    targetCloud: { csp: 'aws', region: 'ap-northeast-2' },
    targetInfra: {
      name: 'mig-infra',
      description: 'desc',
      nodeGroups: [
        {
          name: 'ng-gpu',
          nodeGroupSize: 2,
          label: {},
          description: '',
          connectionName: 'aws-ap-northeast-2',
          specId: 'aws+ap-northeast-2+g4dn.xlarge',
          imageId: 'aws+ap-northeast-2+ami-001',
          vNetId: 'vnet-01',
          subnetId: 'subnet-01',
          securityGroupIds: ['sg-gpu'],
          sshKeyId: 'key-01',
          rootDiskSize: 50,
        },
        {
          name: 'ng-web',
          nodeGroupSize: 3,
          label: {},
          description: '',
          connectionName: 'aws-ap-northeast-2',
          specId: 'aws+ap-northeast-2+t3.medium',
          imageId: 'aws+ap-northeast-2+ami-002',
          vNetId: 'vnet-01',
          subnetId: 'subnet-01',
          securityGroupIds: [],
          sshKeyId: 'key-01',
          rootDiskSize: 30,
        },
      ],
    },
    targetVNet: {
      name: 'vnet-01',
      connectionName: 'aws-ap-northeast-2',
      cidrBlock: '10.0.0.0/16',
      subnetInfoList: [
        { name: 'subnet-01', ipv4_CIDR: '10.0.1.0/24', description: '' },
      ],
      description: '',
    },
    targetSshKey: {
      name: 'key-01',
      connectionName: 'aws-ap-northeast-2',
      description: '',
    },
    targetSecurityGroupList: [
      {
        name: 'sg-gpu',
        connectionName: 'aws-ap-northeast-2',
        vNetId: 'vnet-01',
        description: '',
        firewallRules: [],
      },
      {
        name: 'sg-common',
        connectionName: 'aws-ap-northeast-2',
        vNetId: 'vnet-01',
        description: '',
        firewallRules: [],
      },
    ],
    targetNlbList: [],
    targetSpecList: [
      {
        id: 'aws+ap-northeast-2+g4dn.xlarge',
        cspSpecName: 'g4dn.xlarge',
        vCPU: 4,
        memoryGiB: 16,
        acceleratorCount: 1,
        acceleratorModel: 'T4',
        acceleratorMemoryGB: 16,
      },
      {
        id: 'aws+ap-northeast-2+t3.medium',
        cspSpecName: 't3.medium',
        vCPU: 2,
        memoryGiB: 4,
      },
    ],
    targetOsImageList: [
      {
        id: 'aws+ap-northeast-2+ami-001',
        osDistribution: 'Ubuntu 22.04',
        osType: 'ubuntu',
      },
    ],
  };
}

describe('candidateUtils', () => {
  it('extracts instance type from full specId', () => {
    expect(extractInstanceType('aws+ap-northeast-2+g4dn.xlarge')).toBe('g4dn.xlarge');
    expect(extractInstanceType('plain-spec')).toBe('plain-spec');
  });

  it('finds spec and image info case-insensitively with single-item fallback', () => {
    const candidate = makeCandidate();
    expect(getSpecInfo(candidate, 'AWS+AP-NORTHEAST-2+G4DN.XLARGE')?.vCPU).toBe(4);
    expect(getSpecInfo(candidate, 'g4dn.xlarge')?.memoryGiB).toBe(16);
    expect(getImageInfo(candidate, 'aws+ap-northeast-2+ami-001')?.osDistribution).toBe('Ubuntu 22.04');
    // Single-item fallback returns the only image when no exact match exists.
    expect(getImageInfo(candidate, 'unknown-ami')?.osDistribution).toBe('Ubuntu 22.04');
  });

  it('detects GPU metadata, details array, instance name heuristics, and summarizes counts', () => {
    const candidate = makeCandidate();
    expect(getGpuInfo(candidate.targetSpecList?.[0], 'g4dn.xlarge')).toEqual({
      hasGpu: true,
      label: 'T4 (16GB)',
    });
    expect(
      getGpuInfo({ details: [{ key: 'GpuInfo', value: 'A100 80GB' }] }, 'custom')
    ).toEqual({
      hasGpu: true,
      label: 'A100 80GB',
    });
    expect(getGpuInfo(null, 'aws+ap-northeast-2+p5.48xlarge')).toEqual({
      hasGpu: true,
      label: 'H100',
    });
    expect(getGpuInfo(null, undefined, { name: 'worker-gpu-pool' })).toEqual({
      hasGpu: true,
      label: 'GPU',
    });
    expect(summarizeCandidateGpu(candidate)).toEqual({
      hasGpu: true,
      gpuNgCount: 1,
      gpuNodeCount: 2,
    });
  });

  it('formats OS, memory, recommendation phases, and CSP labels', () => {
    expect(formatOsName({ osDistribution: 'Ubuntu 22.04' }, 'a/b')).toBe('Ubuntu 22.04');
    expect(formatOsName(null, 'projects/ubuntu/images/ubuntu-2204')).toBe('ubuntu-2204');
    expect(formatMemory(0.5)).toBe('512 MiB');
    expect(formatMemory(15.756)).toBe('15.76 GiB');
    expect(formatMemory(undefined)).toBe('-');
    expect(formatRecommendPhase('recommendSpec')).toBe('Phase A: Node Spec and OS Image Discovery');
    expect(formatRecommendPhase('specImagePairReview')).toBe(
      'Phase B: Provisioning Compatibility Verification'
    );
    expect(formatRecommendPhase(undefined)).toContain('Preparing');
    expect(formatPrettyCspName('ncp')).toBe('Naver Cloud Platform (NCP)');
    expect(formatPrettyCspName('customcsp')).toBe('CUSTOMCSP');
  });

  it('resolves security groups by explicit IDs first and name heuristic second', () => {
    const candidate = makeCandidate();
    const explicitNg: NodeGroup = candidate.targetInfra.nodeGroups[0];
    const heuristicNg: NodeGroup = candidate.targetInfra.nodeGroups[1];
    expect(resolveNodeGroupSecurityGroups(candidate, explicitNg).map((sg) => sg.name)).toEqual([
      'sg-gpu',
    ]);
    expect(resolveNodeGroupSecurityGroups(candidate, heuristicNg).map((sg) => sg.name)).toEqual([
      'sg-common',
    ]);
  });

  it('extracts cloud infra payload from direct, stringified, and legacy envelopes', () => {
    const candidate = makeCandidate();
    const direct: CloudModelEnvelope = {
      id: 'm-1',
      name: 'Direct',
      cloudInfraModel: candidate,
    };
    const res1 = extractCloudInfraPayload(direct);
    expect(res1.infra?.targetCloud.csp).toBe('aws');
    expect(res1.fallbackCsp).toBe('aws');
    expect(res1.fallbackRegion).toBe('ap-northeast-2');

    const stringified = {
      id: 'm-2',
      name: 'Legacy',
      cloud_infra_model: JSON.stringify({ csp: 'gcp', region: 'asia-northeast3' }),
    } as unknown as CloudModelEnvelope;
    const res2 = extractCloudInfraPayload(stringified);
    expect(res2.fallbackCsp).toBe('gcp');
    expect(res2.fallbackRegion).toBe('asia-northeast3');

    const invalid = {
      id: 'm-3',
      name: 'Broken',
      cloud_infra_model: '{bad-json',
    } as unknown as CloudModelEnvelope;
    expect(extractCloudInfraPayload(invalid).infra).toBeNull();
  });

  it('normalizes empty targetNlbList to undefined on export', () => {
    const candidate = makeCandidate();
    expect(normalizeCandidateForExport(candidate).targetNlbList).toBeUndefined();
  });
});
