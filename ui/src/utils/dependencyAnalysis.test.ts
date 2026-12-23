import { describe, expect, it } from 'vitest';
import { analyzeSourceDependenciesLocal } from './dependencyAnalysis';
import type { OnpremInfra, OnpremNode } from '../types/migration';

function makeTestNode(overrides: Partial<OnpremNode> & Pick<OnpremNode, 'machineId' | 'hostname'>): OnpremNode {
  return {
    cpu: { architecture: 'x86_64', cores: 2, cpus: 1, maxSpeed: 2.5, model: 'test', threads: 4, vendor: 'test' },
    memory: { available: 4, totalSize: 8, type: 'DDR4' },
    rootDisk: { label: '', totalSize: 30, type: 'SSD' },
    interfaces: [],
    routingTable: [],
    firewallTable: [],
    os: { id: 'ubuntu', idLike: 'debian', name: 'Ubuntu', prettyName: 'Ubuntu 22.04', version: '22.04', versionCodename: 'jammy', versionId: '22.04' },
    ...overrides,
  };
}

describe('analyzeSourceDependenciesLocal', () => {
  it('returns empty results for null or empty infra', () => {
    expect(analyzeSourceDependenciesLocal(null)).toEqual({
      internalEdges: [],
      externalDependencies: [],
      unresolvedCount: 0,
    });
  });

  it('classifies internal edges, matches listening processes, ignores loopback/self, and tracks external peers', () => {
    const infra: OnpremInfra = {
      network: { ipv4Networks: {}, ipv6Networks: {} },
      nodes: [
        makeTestNode({
          machineId: 'm-web',
          hostname: 'web-01',
          interfaces: [{ name: 'eth0', state: 'up', mtu: 1500, ipv4CidrBlocks: ['10.0.1.10/24'], ipv6CidrBlocks: [] }],
          outboundPeers: [
            { protocol: 'TCP', processName: 'nginx', dstIP: '10.0.1.20', dstPort: 5432, connectionCount: 12 },
            { protocol: 'tcp', processName: 'nginx', dstIP: '127.0.0.1', dstPort: 8080, connectionCount: 4 },
            { protocol: 'tcp', processName: 'nginx', dstIP: '10.0.1.10', dstPort: 80, connectionCount: 1 },
            { protocol: 'tcp', processName: 'curl', dstIP: '8.8.8.8', dstPort: 443, connectionCount: 2 },
          ],
        }),
        makeTestNode({
          machineId: 'm-db',
          hostname: 'db-01',
          interfaces: [{ name: 'eth0', state: 'up', mtu: 1500, ipv4CidrBlocks: ['10.0.1.20/24'], ipv6CidrBlocks: [] }],
          listeningPorts: [{ protocol: 'tcp', port: 5432, processName: 'postgres' }],
        }),
      ],
    };

    const result = analyzeSourceDependenciesLocal(infra);
    expect(result.internalEdges).toEqual([
      {
        sourceMachineId: 'm-web',
        sourceHostname: 'web-01',
        targetMachineId: 'm-db',
        targetHostname: 'db-01',
        protocol: 'tcp',
        processName: 'nginx',
        dstIP: '10.0.1.20',
        dstPort: 5432,
        targetProcessName: 'postgres',
        connectionCount: 12,
      },
    ]);
    expect(result.externalDependencies).toEqual([
      {
        sourceMachineId: 'm-web',
        sourceHostname: 'web-01',
        protocol: 'tcp',
        processName: 'curl',
        dstIP: '8.8.8.8',
        dstPort: 443,
        connectionCount: 2,
      },
    ]);
    expect(result.unresolvedCount).toBe(1);
  });
});
