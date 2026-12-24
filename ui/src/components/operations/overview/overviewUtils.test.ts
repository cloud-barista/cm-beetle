import { describe, expect, it } from 'vitest';
import type { CloudModelEnvelope } from '../../../types/migration';
import type { LiveNodeItem, NormalizedSecurityGroup } from './overviewTypes';
import {
  buildActiveNodes,
  buildOverviewCloudModel,
  extractCspAndRegionFromConnection,
  extractLiveSubnets,
  inferSubnetCidr,
  isGpuSpec,
  isValidEndpointHost,
  mergeMigratedStorages,
  resolveNodeServicePorts,
  resolveTargetSecurityGroups,
  SAMPLE_INFRA_DETAIL,
  SAMPLE_INFRA_ID,
  SAMPLE_STORAGE_ID,
} from './overviewUtils';

const sampleNodes: LiveNodeItem[] = [
  {
    id: 'vm-1',
    name: 'ng-web-1',
    nodeGroupId: 'ng-web',
    specId: 'aws+ap-northeast-2+t3.medium',
    publicIP: '54.180.1.10',
    privateIP: '10.20.30.40',
    subnetId: 'sub-web',
    vNetId: 'vnet-main',
    sshKeyId: 'key-main',
    securityGroupIds: ['sg-web'],
    region: { providerName: 'aws', regionName: 'ap-northeast-2', zone: 'ap-northeast-2a' },
  },
];

describe('overviewUtils', () => {
  it('extracts CSP and region from connection name', () => {
    expect(extractCspAndRegionFromConnection('gcp-asia-northeast3')).toEqual({
      csp: 'GCP',
      region: 'asia-northeast3',
    });
    expect(extractCspAndRegionFromConnection(undefined)).toEqual({
      csp: 'AWS',
      region: 'ap-northeast-2',
    });
  });

  it('detects GPU specs and validates endpoint hosts', () => {
    expect(
      isGpuSpec('aws+ap-northeast-2+custom-gpu', [
        { id: 'aws+ap-northeast-2+custom-gpu', acceleratorCount: 1, acceleratorModel: 'L4' },
      ])
    ).toBe(true);
    expect(isGpuSpec('aws+ap-northeast-2+g5.xlarge')).toBe(true);
    expect(isGpuSpec('aws+ap-northeast-2+t3.small')).toBe(false);

    expect(isValidEndpointHost('54.180.1.10')).toBe(true);
    expect(isValidEndpointHost('N/A')).toBe(false);
    expect(isValidEndpointHost('bad host!')).toBe(false);
  });

  it('infers subnet CIDR from saved model, private IP, and fallback', () => {
    const savedModel: CloudModelEnvelope = {
      id: 'm-1',
      name: 'saved',
      cloudInfraModel: {
        status: 'highly-matched',
        description: '',
        targetCloud: { csp: 'aws', region: 'ap-northeast-2' },
        targetInfra: { name: 'infra', description: '', nodeGroups: [] },
        targetVNet: {
          name: 'vnet-main',
          connectionName: '',
          cidrBlock: '10.20.0.0/16',
          description: '',
          subnetInfoList: [{ name: 'sub-saved', ipv4_CIDR: '10.20.99.0/24', description: '' }],
        },
        targetSshKey: { name: 'k', connectionName: '', description: '' },
        targetSecurityGroupList: [],
      },
    };

    expect(inferSubnetCidr('sub-saved', 0, sampleNodes, savedModel)).toBe('10.20.99.0/24');
    expect(inferSubnetCidr('sub-web', 0, sampleNodes)).toBe('10.20.30.0/24');
    expect(inferSubnetCidr('sub-unknown', 2, [])).toBe('10.0.3.0/24');

    const subnets = extractLiveSubnets(sampleNodes, 'sub-default');
    expect(subnets).toHaveLength(1);
    expect(subnets[0].ipv4_CIDR).toBe('10.20.30.0/24');
  });

  it('resolves security groups from live summary, model fallback, and default', () => {
    const liveResolved = resolveTargetSecurityGroups({
      extractedSgNames: ['sg-web'],
      liveSecurityGroups: [
        {
          name: 'sg-web',
          rules: [
            { direction: 'inbound', protocol: 'tcp', fromPort: '80', toPort: '80', cidr: '0.0.0.0/0' },
            { direction: 'outbound', protocol: 'all', fromPort: '1', toPort: '65535', cidr: '0.0.0.0/0' },
          ],
        },
      ],
      knownModelSecurityGroups: [],
      loadedInfraDetail: null,
      vNetId: 'vnet-main',
    });
    expect(liveResolved[0].isFallback).toBe(false);
    expect(liveResolved[0].firewallRules).toHaveLength(1);
    expect(liveResolved[0].firewallRules[0].dstPorts).toBe('80');

    const fallbackResolved = resolveTargetSecurityGroups({
      extractedSgNames: ['sg-unknown'],
      liveSecurityGroups: [],
      knownModelSecurityGroups: [],
      loadedInfraDetail: null,
      vNetId: 'vnet-main',
    });
    expect(fallbackResolved[0].isFallback).toBe(true);
  });

  it('builds strictly typed cloud model, active nodes, and service ports', () => {
    const sgs: NormalizedSecurityGroup[] = [
      {
        name: 'sg-web',
        connectionName: '',
        vNetId: 'vnet-main',
        description: '',
        isFallback: false,
        firewallRules: [{ direction: 'inbound', protocol: 'tcp', dstPorts: '80, 443' }],
      },
    ];
    const model = buildOverviewCloudModel({
      selectedInfraId: 'live-infra-1',
      loadedInfraDetail: { name: 'live-infra-1', node: sampleNodes },
      liveNodes: sampleNodes,
      liveNlbs: [],
      hasFetchedLiveNlbs: true,
      extractedVNetName: 'vnet-main',
      extractedSubnetName: 'sub-web',
      extractedSshKeyName: 'key-main',
      extractedSgNames: ['sg-web'],
      extractedSubnetsList: [{ name: 'sub-web', ipv4_CIDR: '10.20.30.0/24', description: '' }],
      targetSecurityGroupList: sgs,
    });
    expect(model.name).toBe('live-infra-1');
    expect(model.targetCloud.csp).toBe('AWS');
    expect(model.targetInfra.nodeGroups[0].name).toBe('ng-web');

    const nodes = buildActiveNodes({
      loadedInfraDetail: { name: 'live-infra-1', node: sampleNodes },
      currentCloudModel: model,
    });
    expect(nodes[0].publicIp).toBe('54.180.1.10');

    const ports = resolveNodeServicePorts({
      node: nodes[0],
      currentCloudModel: model,
      targetSecurityGroupList: sgs,
      lineagePorts: [8080],
    });
    expect(ports).toEqual([80, 443, 8080]);

    const sampleModel = buildOverviewCloudModel({
      selectedInfraId: SAMPLE_INFRA_ID,
      loadedInfraDetail: SAMPLE_INFRA_DETAIL,
      liveNodes: [],
      liveNlbs: [],
      hasFetchedLiveNlbs: false,
      extractedVNetName: 'sample-vnet-aws-01',
      extractedSubnetName: 'sample-subnet-aws-01',
      extractedSshKeyName: 'sample-key-aws-01',
      extractedSgNames: [],
      extractedSubnetsList: [],
      targetSecurityGroupList: sgs,
    });
    expect(sampleModel.targetNlbList).toHaveLength(1);
  });

  it('merges migrated object storages preserving the sample item and deduplicating keys', () => {
    const merged = mergeMigratedStorages([
      { id: SAMPLE_STORAGE_ID, name: 'ignored-override' },
      { id: 'bucket-1', name: 'bucket-1' },
      { id: 'bucket-1', name: 'bucket-1-dup' },
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[0].id).toBe(SAMPLE_STORAGE_ID);
    expect(merged[1].name).toBe('bucket-1-dup');
  });
});
