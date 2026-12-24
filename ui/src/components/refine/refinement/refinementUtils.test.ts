import { describe, expect, it } from 'vitest';
import { OnpremModelEnvelope, OnpremNode } from '../../../types/migration';
import {
  buildEffectivePlanningInfra,
  buildPlanningDraftEnvelope,
  collectNodeIps,
  computeNodeVcpus,
  inferNodeClusterGroup,
  sanitizeSummaryHtml,
  toGB,
  toGiB,
} from './refinementUtils';

const makeNode = (overrides: Partial<OnpremNode> = {}): OnpremNode => ({
  machineId: 'm-1',
  hostname: 'web-01',
  cpu: {
    architecture: 'x86_64',
    cores: 4,
    cpus: 2,
    maxSpeed: 3.0,
    model: 'Xeon',
    threads: 8,
    vendor: 'Intel',
  },
  memory: { available: 8, totalSize: 16, type: 'DDR4' },
  rootDisk: { label: '/dev/sda', totalSize: 100, type: 'SSD' },
  interfaces: [
    {
      name: 'lo',
      state: 'up',
      mtu: 65536,
      ipv4CidrBlocks: ['127.0.0.1/8'],
      ipv6CidrBlocks: [],
    },
    {
      name: 'eth0',
      state: 'up',
      mtu: 1500,
      ipv4CidrBlocks: ['10.0.1.10/24'],
      ipv6CidrBlocks: [],
    },
  ],
  routingTable: [],
  firewallTable: [],
  os: {
    id: 'ubuntu',
    idLike: 'debian',
    name: 'Ubuntu',
    prettyName: 'Ubuntu 22.04 LTS',
    version: '22.04',
    versionCodename: 'jammy',
    versionId: '22.04',
  },
  ...overrides,
});

describe('refinementUtils', () => {
  it('infers cluster group from explicit field, GPU cards, and hostname', () => {
    expect(inferNodeClusterGroup(makeNode({ clusterGroup: 'backend-db' }))).toBe('backend-db');
    expect(
      inferNodeClusterGroup(makeNode({ gpuCards: [{ vendor: 'NVIDIA', model: 'T4' }] }))
    ).toBe('ai-inference');
    expect(inferNodeClusterGroup(makeNode({ hostname: 'llm-server-01' }))).toBe('ai-inference');
    expect(inferNodeClusterGroup(makeNode({ hostname: 'spark-worker-1' }))).toBe(
      'analytics-compute'
    );
    expect(inferNodeClusterGroup(makeNode({ hostname: 'postgres-main' }))).toBe('backend-db');
    expect(inferNodeClusterGroup(makeNode({ hostname: 'misc-host' }))).toBeNull();
  });

  it('converts byte and unit sizes to GiB and GB', () => {
    expect(toGiB(0)).toBe(0);
    expect(toGiB(16)).toBe(16);
    expect(toGiB(16 * 1024 * 1024 * 1024)).toBe(16);

    expect(toGB(0)).toBe(0);
    expect(toGB(100)).toBe(100);
    expect(toGB(100 * 1024 * 1024 * 1024)).toBe(100);
  });

  it('computes vCPUs using threads or falling back to cores', () => {
    expect(computeNodeVcpus(makeNode())).toBe(16);
    expect(
      computeNodeVcpus(
        makeNode({
          cpu: {
            architecture: 'x86_64',
            cores: 4,
            cpus: 2,
            maxSpeed: 3.0,
            model: 'Xeon',
            threads: 0,
            vendor: 'Intel',
          },
        })
      )
    ).toBe(8);
  });

  it('builds effective planning infra and draft envelope', () => {
    const node = makeNode();
    const loaded: OnpremModelEnvelope = {
      id: 'src-1',
      name: 'prod-dc',
      stage: 'source',
      version: '1.2.0',
      lineage: { sourceGroupId: 'sg-1' },
      onpremiseInfraModel: {
        network: { ipv4Networks: { cidrBlocks: ['10.0.0.0/16'] }, ipv6Networks: {} },
        nodes: [node],
      },
    };
    expect(buildEffectivePlanningInfra(null, [node], null, [])).toBeNull();

    const effective = buildEffectivePlanningInfra(loaded, [node], loaded.onpremiseInfraModel.network, []);
    expect(effective).not.toBeNull();
    expect(effective?.nlbs).toBeUndefined();

    const draft = buildPlanningDraftEnvelope(loaded, effective!, 1);
    expect(draft.id).toBe('planning-draft');
    expect(draft.isDraft).toBe(true);
    expect(draft.lineage?.sourceModelId).toBe('src-1');
    expect(draft.lineage?.sourceGroupId).toBe('sg-1');
  });

  it('collects non-loopback IPv4 node options and sanitizes summary HTML', () => {
    expect(collectNodeIps([makeNode()])).toEqual([
      { machineId: 'm-1', hostname: 'web-01', ip: '10.0.1.10' },
    ]);
    expect(
      sanitizeSummaryHtml('<body style="background-color: #f5f5f5"><div style="background:#f5f5f5">')
    ).toBe('<body style="background-color: #ffffff"><div style="background: #ffffff">');
  });
});
