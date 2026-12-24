import {
  DependencyAnalysisResult,
  ExternalDependency,
  InternalDependencyEdge,
  OnpremInfra,
  OnpremNode
} from '../types/migration';

const stripCidrPrefix = (raw: string): string => {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'localhost') return '';
  const slashIdx = trimmed.indexOf('/');
  return (slashIdx >= 0 ? trimmed.slice(0, slashIdx) : trimmed).trim().toLowerCase();
};

const isLoopbackOrUnspecified = (ip: string): boolean => {
  if (!ip) return true;
  if (ip === '::' || ip === '::1' || ip === '0.0.0.0') return true;
  if (ip.startsWith('127.')) return true;
  return false;
};

const matchListeningProcess = (node: OnpremNode, protocol: string, port: number): string => {
  for (const lp of node.listeningPorts || []) {
    if (lp.port !== port) continue;
    const lpProto = String(lp.protocol || '').trim().toLowerCase();
    if (!lpProto || !protocol || lpProto === protocol) {
      return String(lp.processName || '').trim();
    }
  }
  return '';
};

export function analyzeSourceDependenciesLocal(infra?: OnpremInfra | null): DependencyAnalysisResult {
  const internalEdges: InternalDependencyEdge[] = [];
  const externalDependencies: ExternalDependency[] = [];

  if (!infra || !Array.isArray(infra.nodes) || infra.nodes.length === 0) {
    return { internalEdges, externalDependencies, unresolvedCount: 0 };
  }

  const ipToNode = new Map<string, OnpremNode>();
  for (const node of infra.nodes) {
    for (const nic of node.interfaces || []) {
      for (const cidr of [...(nic.ipv4CidrBlocks || []), ...(nic.ipv6CidrBlocks || [])]) {
        const ip = stripCidrPrefix(cidr);
        if (ip && !isLoopbackOrUnspecified(ip)) {
          ipToNode.set(ip, node);
        }
      }
    }
  }

  for (const src of infra.nodes) {
    for (const peer of src.outboundPeers || []) {
      const dstIp = stripCidrPrefix(peer.dstIP);
      if (!dstIp || isLoopbackOrUnspecified(dstIp)) continue;

      const proto = String(peer.protocol || '').trim().toLowerCase();
      const target = ipToNode.get(dstIp);
      if (target && target.machineId === src.machineId) {
        continue;
      }

      if (target) {
        internalEdges.push({
          sourceMachineId: src.machineId,
          sourceHostname: src.hostname,
          targetMachineId: target.machineId,
          targetHostname: target.hostname,
          protocol: proto,
          processName: peer.processName?.trim() || undefined,
          dstIP: dstIp,
          dstPort: peer.dstPort,
          targetProcessName: matchListeningProcess(target, proto, peer.dstPort) || undefined,
          connectionCount: peer.connectionCount || 0
        });
      } else {
        externalDependencies.push({
          sourceMachineId: src.machineId,
          sourceHostname: src.hostname,
          protocol: proto,
          processName: peer.processName?.trim() || undefined,
          dstIP: peer.dstIP?.trim() || dstIp,
          dstPort: peer.dstPort,
          connectionCount: peer.connectionCount || 0
        });
      }
    }
  }

  internalEdges.sort((a, b) =>
    a.sourceMachineId.localeCompare(b.sourceMachineId) ||
    a.targetMachineId.localeCompare(b.targetMachineId) ||
    a.dstPort - b.dstPort ||
    a.protocol.localeCompare(b.protocol) ||
    (a.processName || '').localeCompare(b.processName || '')
  );

  externalDependencies.sort((a, b) =>
    a.sourceMachineId.localeCompare(b.sourceMachineId) ||
    a.dstIP.localeCompare(b.dstIP) ||
    a.dstPort - b.dstPort ||
    a.protocol.localeCompare(b.protocol) ||
    (a.processName || '').localeCompare(b.processName || '')
  );

  return {
    internalEdges,
    externalDependencies,
    unresolvedCount: externalDependencies.length
  };
}
