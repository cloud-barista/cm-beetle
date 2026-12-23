import { describe, expect, it } from 'vitest';
import type { RecommendedInfra } from '../../../types/migration';
import {
  addNodeGroupSecurityGroup,
  addPostScriptPhase,
  addTargetFirewallRule,
  addTargetSecurityGroup,
  addTargetSubnet,
  deleteTargetFirewallRule,
  deleteTargetSecurityGroup,
  deleteTargetSubnet,
  normalizePostScriptCommands,
  removeNodeGroupSecurityGroup,
  removePostScriptPhase,
  tuneTargetNlbProperty,
  tuneTargetNodeProperty,
  tuneTargetSecurityGroupProperty,
  tuneTargetSshKeyProperty,
  tuneTargetSubnetProperty,
  tuneTargetVNetProperty,
  updateNodeGroupDataDisks,
  updateNodeGroupRootDisk,
  updatePostScriptPhase,
} from './candidateMutations';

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
          rootDiskType: 'gp3',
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
      description: 'initial key',
    },
    targetSecurityGroupList: [
      {
        name: 'sg-01',
        connectionName: 'aws-ap-northeast-2',
        vNetId: 'vnet-01',
        description: '',
        firewallRules: [
          { Direction: 'inbound', Protocol: 'TCP', CIDR: '0.0.0.0/0', Ports: '22' },
        ],
      },
    ],
    targetNlbList: [
      {
        description: 'front nlb',
        type: 'PUBLIC',
        scope: 'REGION',
        listener: { protocol: 'TCP', port: '80' },
        targetGroup: { protocol: 'TCP', port: '8080', nodeGroupId: 'ng-web' },
        healthChecker: { interval: 10, timeout: 10, threshold: 3 },
      },
    ],
  };
}

describe('candidateMutations', () => {
  it('synchronizes canonical vNetId on VNet rename without mutating the input', () => {
    const original = makeCandidate();
    const updated = tuneTargetVNetProperty(original, 'name', 'vnet-renamed');

    expect(original.targetVNet.name).toBe('vnet-01');
    expect(updated.targetVNet.name).toBe('vnet-renamed');
    expect(updated.targetSecurityGroupList[0].vNetId).toBe('vnet-renamed');
    expect(updated.targetInfra.nodeGroups[0].vNetId).toBe('vnet-renamed');
  });

  it('adds, renames, and safely deletes subnets with nodeGroup reassignment', () => {
    let candidate = makeCandidate();
    candidate = addTargetSubnet(candidate);
    expect(candidate.targetVNet.subnetInfoList).toHaveLength(2);
    expect(candidate.targetVNet.subnetInfoList[1].name).toBe('subnet-02');
    expect(candidate.targetVNet.subnetInfoList[1].ipv4_CIDR).toBe('10.0.2.0/24');

    candidate = tuneTargetSubnetProperty(candidate, 0, 'name', 'subnet-alpha');
    expect(candidate.targetInfra.nodeGroups[0].subnetId).toBe('subnet-alpha');

    candidate = deleteTargetSubnet(candidate, 0);
    expect(candidate.targetVNet.subnetInfoList).toHaveLength(1);
    expect(candidate.targetInfra.nodeGroups[0].subnetId).toBe('subnet-02');

    // Guard: cannot delete the last remaining subnet.
    const kept = deleteTargetSubnet(candidate, 0);
    expect(kept.targetVNet.subnetInfoList).toHaveLength(1);
  });

  it('clamps numeric node group fields and updates root/data disks', () => {
    let candidate = makeCandidate();
    candidate = tuneTargetNodeProperty(candidate, 0, 'nodeGroupSize', '0');
    expect(candidate.targetInfra.nodeGroups[0].nodeGroupSize).toBe(1);

    candidate = tuneTargetNodeProperty(candidate, 0, 'rootDiskSize', 'invalid');
    expect(candidate.targetInfra.nodeGroups[0].rootDiskSize).toBe(30);

    candidate = updateNodeGroupRootDisk(candidate, 0, { rootDiskType: 'io2', rootDiskSize: 100 });
    expect(candidate.targetInfra.nodeGroups[0].rootDiskType).toBe('io2');
    expect(candidate.targetInfra.nodeGroups[0].rootDiskSize).toBe(100);

    candidate = updateNodeGroupDataDisks(candidate, 0, ['disk-1'], [
      {
        name: 'disk-1',
        connectionName: 'aws-ap-northeast-2',
        diskType: 'gp3',
        diskSize: 50,
      },
    ]);
    expect(candidate.targetInfra.nodeGroups[0].dataDiskIds).toEqual(['disk-1']);
    expect(candidate.targetDataDiskList).toHaveLength(1);
  });

  it('updates SSH key and security group references including vNetId and connectionName', () => {
    let candidate = makeCandidate();
    candidate = tuneTargetSshKeyProperty(candidate, 'name', 'key-prod');
    expect(candidate.targetInfra.nodeGroups[0].sshKeyId).toBe('key-prod');

    candidate = addTargetSecurityGroup(candidate);
    const addedSg = candidate.targetSecurityGroupList[1];
    expect(addedSg.vNetId).toBe('vnet-01');
    expect(addedSg.connectionName).toBe('aws-ap-northeast-2');

    candidate = addNodeGroupSecurityGroup(candidate, 0, addedSg.name);
    expect(candidate.targetInfra.nodeGroups[0].securityGroupIds).toContain(addedSg.name);

    candidate = tuneTargetSecurityGroupProperty(candidate, 0, 'name', 'sg-renamed');
    expect(candidate.targetInfra.nodeGroups[0].securityGroupIds).toContain('sg-renamed');

    candidate = addTargetFirewallRule(candidate, 0, {
      direction: 'inbound',
      protocol: 'tcp',
      cidr: '10.0.0.0/16',
      ports: '443',
    });
    expect(candidate.targetSecurityGroupList[0].firewallRules).toHaveLength(2);
    expect(candidate.targetSecurityGroupList[0].firewallRules[1].Protocol).toBe('TCP');

    candidate = deleteTargetFirewallRule(candidate, 0, 0);
    expect(candidate.targetSecurityGroupList[0].firewallRules).toHaveLength(1);

    candidate = removeNodeGroupSecurityGroup(candidate, 0, addedSg.name);
    expect(candidate.targetInfra.nodeGroups[0].securityGroupIds).not.toContain(addedSg.name);

    candidate = deleteTargetSecurityGroup(candidate, 0);
    expect(candidate.targetInfra.nodeGroups[0].securityGroupIds).not.toContain('sg-renamed');
  });

  it('updates NLB fields with exhaustive switch and protects numeric NaN inputs', () => {
    let candidate = makeCandidate();
    candidate = tuneTargetNlbProperty(candidate, 0, 'type', 'INTERNAL');
    candidate = tuneTargetNlbProperty(candidate, 0, 'listener.port', '443');
    candidate = tuneTargetNlbProperty(candidate, 0, 'targetGroup.port', '8443');
    candidate = tuneTargetNlbProperty(candidate, 0, 'healthChecker.interval', 'not-a-number');
    candidate = tuneTargetNlbProperty(candidate, 0, 'healthChecker.timeout', '15');

    const nlb = candidate.targetNlbList?.[0];
    expect(nlb?.type).toBe('INTERNAL');
    expect(nlb?.listener.port).toBe('443');
    expect(nlb?.targetGroup.port).toBe('8443');
    expect(nlb?.healthChecker.interval).toBe(10);
    expect(nlb?.healthChecker.timeout).toBe(15);
  });

  it('manages postScript phases and cleans up postScript when last phase is removed', () => {
    let candidate = makeCandidate();
    candidate = addPostScriptPhase(candidate);
    expect(candidate.targetInfra.postScript?.phases).toHaveLength(1);

    candidate = updatePostScriptPhase(candidate, 0, 'nodeGroupId', ' ng-web ');
    candidate = updatePostScriptPhase(candidate, 0, 'continueOnError', true);
    candidate = updatePostScriptPhase(candidate, 0, 'commandsText', ' echo hi \n\n  ls -la ');
    candidate = normalizePostScriptCommands(candidate, 0);

    const phase = candidate.targetInfra.postScript?.phases[0];
    expect(phase?.nodeGroupId).toBe('ng-web');
    expect(phase?.continueOnError).toBe(true);
    expect(phase?.command).toEqual(['echo hi', 'ls -la']);

    candidate = removePostScriptPhase(candidate, 0);
    expect(candidate.targetInfra.postScript).toBeUndefined();
  });
});
