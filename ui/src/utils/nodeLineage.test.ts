import { describe, expect, it } from 'vitest';
import { parseDiscreteTcpPorts, resolveTargetNodeLineage } from './nodeLineage';

describe('nodeLineage utilities', () => {
  it('parses discrete TCP ports while excluding SSH (22), wildcards, and ranges', () => {
    expect(parseDiscreteTcpPorts('22, 80, 443, 8080')).toEqual([80, 443, 8080]);
    expect(parseDiscreteTcpPorts('8000-8010')).toEqual([]);
    expect(parseDiscreteTcpPorts('8000', '8010')).toEqual([]);
    expect(parseDiscreteTcpPorts('8086', '8086')).toEqual([8086]);
    expect(parseDiscreteTcpPorts('*')).toEqual([]);
    expect(parseDiscreteTcpPorts('all')).toEqual([]);
    expect(parseDiscreteTcpPorts(-1)).toEqual([]);
    expect(parseDiscreteTcpPorts(undefined)).toEqual([]);
  });

  it('resolves lineage from direct node label and extracts sorted service ports', () => {
    const sourceInfra = {
      onpremiseInfraModel: {
        nodes: [
          {
            machineId: 'machine-alpha-001',
            hostname: 'app-node-1',
            serviceUrl: 'http://10.0.1.10:8080/health',
            firewallTable: [
              { direction: 'inbound', protocol: 'tcp', dstPorts: '22, 443, 80' },
              { direction: 'outbound', protocol: 'tcp', dstPorts: '9999' },
              { direction: 'inbound', protocol: 'udp', dstPorts: '53' },
            ],
          },
        ],
      },
    };

    const result = resolveTargetNodeLineage(
      {
        name: 'ng-app-1',
        label: { 'cm-source-machine-ids': 'machine-alpha-001' },
      },
      null,
      sourceInfra
    );

    expect(result).toEqual({
      sourceMachineId: 'machine-alpha-001',
      sourceHostname: 'app-node-1',
      serviceUrl: 'http://10.0.1.10:8080/health',
      servicePorts: [80, 443, 8080],
    });
  });

  it('resolves multi-VM nodeGroup lineage by ordinal suffix and strips legacy decomposed suffix', () => {
    const nodeGroups = [
      {
        name: 'ng-workers',
        label: { 'cm-source-machine-ids': 'host-a-primary-0, host-b-gpu-1' },
      },
    ];
    const sourceInfra = {
      nodes: [
        { machineId: 'host-a', hostname: 'worker-a' },
        { machineId: 'host-b', hostname: 'worker-b' },
      ],
    };

    const secondVm = resolveTargetNodeLineage(
      { name: 'ng-workers-2', subGroupId: 'ng-workers' },
      nodeGroups,
      sourceInfra
    );
    expect(secondVm?.sourceMachineId).toBe('host-b');
    expect(secondVm?.sourceHostname).toBe('worker-b');
  });

  it('falls back to matching short machineId token in node name when labels are absent', () => {
    const sourceInfra = {
      servers: [
        { machineId: 'ec268ed7-821e-9d73-e79f-961262161624', hostname: 'ip-10-0-1-30' },
      ],
    };

    const resolved = resolveTargetNodeLineage(
      { name: 'vm-62161624-1' },
      [],
      sourceInfra
    );
    expect(resolved?.sourceMachineId).toBe('ec268ed7-821e-9d73-e79f-961262161624');
    expect(resolved?.sourceHostname).toBe('ip-10-0-1-30');
    expect(resolveTargetNodeLineage(null)).toBeNull();
  });
});
