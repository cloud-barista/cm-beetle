'use client';

import React, { useEffect, useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { DependencyAnalysisResult, ExternalDependency, OnpremInfra, RecommendedInfra } from '../../types/migration';
import { analyzeSourceDependenciesLocal } from '../../utils/dependencyAnalysis';
import { HOURS_PER_MONTH } from '../../utils/costEstimate';
import { Network, Layers, Globe, Lock, Key, ShieldCheck, Cpu, HardDrive, AlertTriangle } from 'lucide-react';

interface TopologyFlowGraphProps {
  data: RecommendedInfra | null;
  sourceInfra?: OnpremInfra | null;
  dependencyResult?: DependencyAnalysisResult | null;
}

interface VpcNodeData extends Record<string, unknown> {
  name: string;
  cidrBlock: string;
  sshKeyName?: string;
  sgCount: number;
  csp?: string;
  region?: string;
}

interface SubnetNodeData extends Record<string, unknown> {
  name: string;
  cidrBlock: string;
  zone?: string;
  nodeGroupCount: number;
}

interface NlbNodeData extends Record<string, unknown> {
  mode: string;
  listenerPort: string;
  listenerProtocol: string;
  targetNodeGroup: string;
  targetPort: string;
}

interface NodeGroupNodeData extends Record<string, unknown> {
  name: string;
  specLabel: string;
  vcpu: number;
  memoryGiB: number;
  gpuLabel?: string | null;
  nodeCount: number;
  rootDiskSize: number;
  rootDiskType?: string;
  dataDiskCount: number;
  dataDiskTotalGB: number;
  monthlyCost: string;
}

type VpcFlowNode = Node<VpcNodeData, 'vpcGroup'>;
type SubnetFlowNode = Node<SubnetNodeData, 'subnetGroup'>;
type NlbFlowNode = Node<NlbNodeData, 'nlbNode'>;
type NgFlowNode = Node<NodeGroupNodeData, 'nodeGroupCard'>;
type TopologyNode = VpcFlowNode | SubnetFlowNode | NlbFlowNode | NgFlowNode;

const getSpecHourlyCost = (specId: string): number => {
  const lower = (specId || '').toLowerCase();
  if (lower.includes('nano')) return 0.0052;
  if (lower.includes('micro')) return 0.0104;
  if (lower.includes('small')) return 0.0208;
  if (lower.includes('medium')) return 0.0416;
  if (lower.includes('2xlarge')) return 0.3328;
  if (lower.includes('xlarge')) return 0.1664;
  if (lower.includes('large')) return 0.0832;
  return 0.0416;
};

const resolveGpuLabel = (specInfo: any, specId: string): string | null => {
  if (specInfo) {
    const count = Number(specInfo.acceleratorCount ?? specInfo.AcceleratorCount ?? specInfo.gpuCount ?? 0);
    const model = String(specInfo.acceleratorModel ?? specInfo.AcceleratorModel ?? specInfo.gpuModel ?? '').trim();
    const memGb = Number(specInfo.acceleratorMemoryGB ?? specInfo.AcceleratorMemoryGB ?? 0);
    if (count > 0 || model) {
      const prefix = count > 1 ? `${count}x ` : '';
      const memSuffix = memGb > 0 ? ` (${memGb}GB)` : '';
      return model ? `${prefix}${model}${memSuffix}` : `${count || 1}x GPU${memSuffix}`;
    }
  }
  const s = (specId || '').toLowerCase();
  if (s.includes('g4dn.') || (s.includes('standard_nc') && s.includes('t4'))) return 'Tesla T4';
  if (s.includes('g5.') || s.includes('g5g.') || (s.includes('standard_nv') && s.includes('a10'))) return 'A10G';
  if (s.includes('g6.') || s.includes('g2-')) return 'L4';
  if (s.includes('p3.') || s.includes('standard_nc6s_v3') || s.includes('standard_nc12s_v3') || s.includes('standard_nc24s_v3')) return 'V100';
  if (s.includes('p4d') || s.includes('a2-') || (s.includes('standard_nc') && s.includes('a100')) || (s.includes('standard_nd') && s.includes('a100'))) return 'A100';
  if (s.includes('p5.') || s.includes('a3-') || (s.includes('standard_nc') && s.includes('h100')) || (s.includes('standard_nd') && s.includes('h100'))) return 'H100';
  if (s.includes('standard_nc') || s.includes('standard_nd') || s.includes('standard_nv')) return 'GPU';
  return null;
};

const VpcGroupNode: React.FC<NodeProps<VpcFlowNode>> = ({ data }) => (
  <div className="w-full h-full rounded-2xl border-2 border-emerald-500/40 bg-emerald-500/5 p-4 flex flex-col">
    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-emerald-500/20">
      <div className="flex items-center gap-2 min-w-0">
        <Network className="w-4 h-4 text-emerald-500 shrink-0" />
        <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 font-mono truncate">
          VPC / VNet: {data.name} ({data.cidrBlock})
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {data.csp && (
          <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-mono uppercase">
            {data.csp} {data.region ? `(${data.region})` : ''}
          </span>
        )}
        {data.sshKeyName && (
          <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 font-mono flex items-center gap-1">
            <Key className="w-3 h-3" />
            <span>{data.sshKeyName}</span>
          </span>
        )}
        <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-teal-500/10 border border-teal-500/30 text-teal-600 dark:text-teal-400 font-mono flex items-center gap-1">
          <ShieldCheck className="w-3 h-3" />
          <span>{data.sgCount} SG(s)</span>
        </span>
      </div>
    </div>
  </div>
);

const SubnetGroupNode: React.FC<NodeProps<SubnetFlowNode>> = ({ data }) => (
  <div className="w-full h-full rounded-xl border border-dashed border-emerald-500/45 bg-bg-panel/60 p-3 flex flex-col">
    <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-main/60">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="text-xs font-normal text-text-muted">Subnet</span>
        <span className="text-sm font-extrabold text-text-main font-mono truncate">
          {data.name} ({data.cidrBlock})
        </span>
        {data.zone && (
          <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
            [{data.zone}]
          </span>
        )}
      </div>
      <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
        {data.nodeGroupCount} Node Group(s)
      </span>
    </div>
  </div>
);

const NlbNode: React.FC<NodeProps<NlbFlowNode>> = ({ data }) => (
  <div className="w-full h-full rounded-xl border border-teal-500/50 bg-bg-panel shadow-md p-3.5 flex flex-col justify-between">
    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border-main/50">
      <div className="flex items-center gap-1.5 min-w-0">
        {data.mode === 'INTERNAL' ? (
          <Lock className="w-4 h-4 text-teal-500 shrink-0" />
        ) : (
          <Globe className="w-4 h-4 text-teal-500 shrink-0" />
        )}
        <span className="text-sm font-extrabold text-text-main truncate">Managed NLB</span>
      </div>
      <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-teal-500/15 border border-teal-500/30 text-teal-600 dark:text-teal-400 uppercase shrink-0">
        {data.mode}
      </span>
    </div>
    <div className="space-y-1 text-xs font-mono">
      <div className="flex items-center justify-between gap-2">
        <span className="font-sans font-normal text-text-muted">Listener</span>
        <span className="font-extrabold text-text-main">
          {data.listenerProtocol}:{data.listenerPort}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="font-sans font-normal text-text-muted">Target Group</span>
        <span className="font-extrabold text-teal-600 dark:text-teal-400 truncate">
          {data.targetNodeGroup} ({data.targetPort})
        </span>
      </div>
    </div>
    <Handle
      id="out"
      type="source"
      position={Position.Bottom}
      className="w-2.5 h-2.5 bg-teal-500 border-2 border-bg-panel"
    />
  </div>
);

const NodeGroupCardNode: React.FC<NodeProps<NgFlowNode>> = ({ data }) => (
  <div className="w-full h-full rounded-xl border border-border-main bg-bg-panel shadow-sm hover:border-emerald-500/50 transition p-3.5 flex flex-col justify-between">
    <Handle
      id="in"
      type="target"
      position={Position.Top}
      className="w-2.5 h-2.5 bg-emerald-500 border-2 border-bg-panel"
    />
    <Handle
      id="dep-in"
      type="target"
      position={Position.Left}
      className="w-2 h-2 bg-teal-500 border border-bg-panel"
    />
    <Handle
      id="dep-out"
      type="source"
      position={Position.Right}
      className="w-2 h-2 bg-teal-500 border border-bg-panel"
    />
    <div className="flex items-start justify-between gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        <Layers className="w-4 h-4 text-emerald-500 shrink-0" />
        <div className="min-w-0">
          <div className="text-xs font-normal text-text-muted leading-none mb-0.5">Node Group</div>
          <div className="text-sm font-extrabold text-text-main truncate" title={data.name}>
            {data.name}
          </div>
        </div>
      </div>
      <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 shrink-0">
        x{data.nodeCount}
      </span>
    </div>

    <div className="flex flex-wrap items-center gap-1.5 font-mono">
      <span className="text-xs font-extrabold px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
        {data.vcpu} vCPU
      </span>
      <span className="text-xs font-extrabold px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
        {data.memoryGiB} GiB
      </span>
      {data.gpuLabel && (
        <span className="text-xs font-extrabold px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center gap-1">
          <Cpu className="w-3 h-3" />
          <span>{data.gpuLabel}</span>
        </span>
      )}
      {data.dataDiskCount > 0 && (
        <span className="text-xs font-extrabold px-1.5 py-0.5 rounded bg-teal-500/10 border border-teal-500/30 text-teal-600 dark:text-teal-400 flex items-center gap-1">
          <HardDrive className="w-3 h-3" />
          <span>+{data.dataDiskCount} Data / {data.dataDiskTotalGB} GB</span>
        </span>
      )}
    </div>

    <div className="pt-1.5 border-t border-border-main/50 flex items-center justify-between gap-2 text-xs font-mono">
      <span className="font-normal text-text-muted truncate" title={data.specLabel}>
        {data.specLabel} / {data.rootDiskType ? `${data.rootDiskType} ` : ''}{data.rootDiskSize}GB
      </span>
      <span className="font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0">
        ${data.monthlyCost}/mo
      </span>
    </div>
  </div>
);

// Declared at module scope so React Flow never re-creates node components across renders.
const nodeTypes = {
  vpcGroup: VpcGroupNode,
  subnetGroup: SubnetGroupNode,
  nlbNode: NlbNode,
  nodeGroupCard: NodeGroupCardNode,
};

export const TopologyFlowGraph: React.FC<TopologyFlowGraphProps> = ({
  data,
  sourceInfra,
  dependencyResult,
}) => {
  const resolvedDeps = useMemo(() => {
    if (dependencyResult) return dependencyResult;
    if (sourceInfra) return analyzeSourceDependenciesLocal(sourceInfra);
    return null;
  }, [dependencyResult, sourceInfra]);

  const { initialNodes, initialEdges, graphSignature, externalDeps } = useMemo(() => {
    if (!data) {
      return {
        initialNodes: [] as TopologyNode[],
        initialEdges: [] as Edge[],
        graphSignature: 'empty',
        externalDeps: [] as ExternalDependency[],
      };
    }

    const targetVNet = data.targetVNet || {
      name: 'vnet-migrated',
      cidrBlock: '10.0.0.0/16',
      subnetInfoList: [{ name: 'subnet-default', ipv4_CIDR: '10.0.1.0/24', description: '' }],
    };
    const targetInfra = data.targetInfra || { name: 'infra', nodeGroups: [] };
    const nodeGroups = Array.isArray(targetInfra.nodeGroups) ? targetInfra.nodeGroups : [];
    const subnets =
      targetVNet.subnetInfoList && targetVNet.subnetInfoList.length > 0
        ? targetVNet.subnetInfoList
        : [{ name: 'subnet-default', ipv4_CIDR: '10.0.1.0/24', description: '', zone: '' }];
    const nlbList = Array.isArray(data.targetNlbList) ? data.targetNlbList.filter(Boolean) : [];
    const targetSpecList: any[] = Array.isArray(data.targetSpecList) ? data.targetSpecList : [];
    const allSubnetNames = subnets.map((s) => s.name);

    const NG_W = 300;
    const NG_H = 152;
    const NG_GAP = 24;
    const SUB_PAD_X = 24;
    const SUB_TOP = 60;
    const SUB_PAD_BOTTOM = 24;
    const VPC_PAD_X = 28;
    const VPC_TOP = 98;
    const SUB_GAP = 28;
    const NLB_W = 340;
    const NLB_H = 122;
    const NLB_GAP = 28;

    const hasNlbs = nlbList.length > 0;
    const subnetStartY = hasNlbs ? VPC_TOP + NLB_H + 64 : VPC_TOP;

    const subnetLayouts = subnets.map((sub, subIdx) => {
      const assigned = nodeGroups.filter((ng) => ng.subnetId === sub.name);
      const unassigned =
        subIdx === 0
          ? nodeGroups.filter((ng) => !ng.subnetId || !allSubnetNames.includes(ng.subnetId))
          : [];
      const displayNgs = [...assigned, ...unassigned];
      const cols = displayNgs.length > 2 ? 2 : Math.max(1, displayNgs.length);
      const rows = Math.max(1, Math.ceil(displayNgs.length / cols));
      const width = Math.max(560, SUB_PAD_X * 2 + cols * NG_W + Math.max(0, cols - 1) * NG_GAP);
      const cardWidth = Math.floor((width - SUB_PAD_X * 2 - Math.max(0, cols - 1) * NG_GAP) / cols);
      const height =
        displayNgs.length === 0
          ? 130
          : SUB_TOP + rows * NG_H + Math.max(0, rows - 1) * NG_GAP + SUB_PAD_BOTTOM;

      return { sub, subIdx, displayNgs, cols, width, height, cardWidth };
    });

    const totalSubnetsWidth =
      subnetLayouts.reduce((sum, s) => sum + s.width, 0) +
      Math.max(0, subnetLayouts.length - 1) * SUB_GAP;
    const totalNlbsWidth = hasNlbs
      ? nlbList.length * NLB_W + Math.max(0, nlbList.length - 1) * NLB_GAP
      : 0;

    const maxSubnetHeight = subnetLayouts.reduce((max, s) => Math.max(max, s.height), 150);
    const vpcWidth = Math.max(860, VPC_PAD_X * 2 + Math.max(totalSubnetsWidth, totalNlbsWidth));
    const vpcHeight = subnetStartY + maxSubnetHeight + 32;

    const vpcNode: VpcFlowNode = {
      id: 'vpc-root',
      type: 'vpcGroup',
      position: { x: 0, y: 0 },
      style: { width: vpcWidth, height: vpcHeight },
      data: {
        name: targetVNet.name || 'vnet-migrated',
        cidrBlock: targetVNet.cidrBlock || '10.0.0.0/16',
        sshKeyName: data.targetSshKey?.name,
        sgCount: (data.targetSecurityGroupList || []).length,
        csp: data.targetCloud?.csp?.toUpperCase(),
        region: data.targetCloud?.region,
      },
    };

    const nlbNodes: NlbFlowNode[] = [];
    const nlbRowStartX = Math.max(VPC_PAD_X, Math.round((vpcWidth - totalNlbsWidth) / 2));
    nlbList.forEach((nlb, idx) => {
      const targetNg = (nlb.targetGroup as any)?.subGroupName || nlb.targetGroup?.nodeGroupId || 'All Node Groups';
      nlbNodes.push({
        id: `nlb-${idx}`,
        type: 'nlbNode',
        parentId: 'vpc-root',
        extent: 'parent',
        position: { x: nlbRowStartX + idx * (NLB_W + NLB_GAP), y: VPC_TOP },
        style: { width: NLB_W, height: NLB_H },
        data: {
          mode: (nlb.type || 'PUBLIC').toUpperCase(),
          listenerPort: nlb.listener?.port || 'ALL',
          listenerProtocol: (nlb.listener?.protocol || 'TCP').toUpperCase(),
          targetNodeGroup: targetNg,
          targetPort: nlb.targetGroup?.port || 'ALL',
        },
      });
    });

    const subnetNodes: SubnetFlowNode[] = [];
    const ngNodes: NgFlowNode[] = [];
    const ngIdByName = new Map<string, string>();
    let firstNgNodeId = '';

    let cursorX = Math.max(VPC_PAD_X, Math.round((vpcWidth - totalSubnetsWidth) / 2));
    subnetLayouts.forEach(({ sub, subIdx, displayNgs, cols, width, height, cardWidth }) => {
      const subnetNodeId = `subnet-${subIdx}`;
      subnetNodes.push({
        id: subnetNodeId,
        type: 'subnetGroup',
        parentId: 'vpc-root',
        extent: 'parent',
        position: { x: cursorX, y: subnetStartY },
        style: { width, height },
        data: {
          name: sub.name || `subnet-${subIdx + 1}`,
          cidrBlock: sub.ipv4_CIDR || '10.0.1.0/24',
          zone: sub.zone,
          nodeGroupCount: displayNgs.length,
        },
      });

      displayNgs.forEach((ng, ngIdx) => {
        const col = ngIdx % cols;
        const row = Math.floor(ngIdx / cols);
        const ngNodeId = `ng-${subIdx}-${ngIdx}`;
        if (!firstNgNodeId) firstNgNodeId = ngNodeId;
        if (ng.name && !ngIdByName.has(ng.name)) {
          ngIdByName.set(ng.name, ngNodeId);
        }

        const specId = ng.specId || 'custom-spec';
        const lowerSpecId = specId.toLowerCase();
        const matchedSpec = targetSpecList.find(
          (s: any) =>
            s?.id?.toLowerCase() === lowerSpecId ||
            s?.cspSpecName?.toLowerCase() === lowerSpecId ||
            (s?.cspSpecName && lowerSpecId.endsWith(String(s.cspSpecName).toLowerCase()))
        );
        const count = ng.nodeGroupSize || 1;
        const vcpu = Number((ng as any).vCPU || matchedSpec?.vCPU || (lowerSpecId.includes('xlarge') ? 4 : 2));
        const memoryGiB = Number((ng as any).memoryGiB || matchedSpec?.memoryGiB || (lowerSpecId.includes('xlarge') ? 16 : 4));
        const hourly = matchedSpec?.costPerHour > 0 ? matchedSpec.costPerHour : getSpecHourlyCost(specId);
        const monthlyCost = (hourly * count * HOURS_PER_MONTH).toFixed(2);
        const gpuLabel = resolveGpuLabel(matchedSpec, specId);
        const dataDiskMap = new Map(
          (data.targetDataDiskList || []).map((d) => [d.name, d])
        );
        const dataDiskIds = Array.isArray(ng.dataDiskIds) ? ng.dataDiskIds : [];
        const dataDiskCount = dataDiskIds.length;
        const dataDiskTotalGB = dataDiskIds.reduce(
          (sum, id) => sum + (dataDiskMap.get(id)?.diskSize || 0),
          0
        );

        ngNodes.push({
          id: ngNodeId,
          type: 'nodeGroupCard',
          parentId: subnetNodeId,
          extent: 'parent',
          position: {
            x: SUB_PAD_X + col * (cardWidth + NG_GAP),
            y: SUB_TOP + row * (NG_H + NG_GAP),
          },
          style: { width: cardWidth, height: NG_H },
          data: {
            name: ng.name || `nodegroup-${ngIdx + 1}`,
            specLabel: specId.split('-').pop() || specId,
            vcpu,
            memoryGiB: Number.isInteger(memoryGiB) ? memoryGiB : Math.round(memoryGiB * 100) / 100,
            gpuLabel,
            nodeCount: count,
            rootDiskSize: Number(ng.rootDiskSize) || 50,
            rootDiskType: ng.rootDiskType,
            dataDiskCount,
            dataDiskTotalGB,
            monthlyCost,
          },
        });
      });

      cursorX += width + SUB_GAP;
    });

    const edges: Edge[] = [];
    nlbList.forEach((nlb, idx) => {
      const requestedTarget = (nlb.targetGroup as any)?.subGroupName || nlb.targetGroup?.nodeGroupId || '';
      const targetId = ngIdByName.get(requestedTarget) || firstNgNodeId;
      if (!targetId) return;
      edges.push({
        id: `edge-nlb-${idx}-${targetId}`,
        source: `nlb-${idx}`,
        sourceHandle: 'out',
        target: targetId,
        targetHandle: 'in',
        animated: true,
        label: `Port ${nlb.targetGroup?.port || nlb.listener?.port || 'ALL'}`,
        labelStyle: { fill: '#10b981', fontWeight: 700, fontSize: 12 },
        labelBgStyle: { fill: 'var(--bg-panel)', fillOpacity: 0.9 },
        style: { stroke: '#10b981', strokeWidth: 2 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: '#10b981',
        },
      });
    });

    // #610 Directed service dependency edges between NodeGroups
    const machineToNgNodeId = new Map<string, string>();
    nodeGroups.forEach((ng) => {
      const ngNodeId = ngIdByName.get(ng.name);
      if (!ngNodeId) return;
      const rawIds = ng.label?.['cm-source-machine-ids'] || ng.label?.sourceMachineIds || '';
      rawIds
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
        .forEach((id) => machineToNgNodeId.set(id, ngNodeId));
    });

    const seenDepEdges = new Set<string>();
    (resolvedDeps?.internalEdges || []).forEach((dep) => {
      const srcNgId = machineToNgNodeId.get(dep.sourceMachineId);
      const dstNgId = machineToNgNodeId.get(dep.targetMachineId);
      if (!srcNgId || !dstNgId || srcNgId === dstNgId) return;
      const key = `${srcNgId}|${dstNgId}|${dep.dstPort}|${dep.protocol}`;
      if (seenDepEdges.has(key)) return;
      seenDepEdges.add(key);

      edges.push({
        id: `edge-dep-${seenDepEdges.size}`,
        source: srcNgId,
        sourceHandle: 'dep-out',
        target: dstNgId,
        targetHandle: 'dep-in',
        animated: false,
        label: `${dep.targetProcessName || dep.processName || dep.protocol}:${dep.dstPort}`,
        labelStyle: { fill: '#14b8a6', fontWeight: 700, fontSize: 12 },
        labelBgStyle: { fill: 'var(--bg-panel)', fillOpacity: 0.9 },
        style: { stroke: '#14b8a6', strokeWidth: 2, strokeDasharray: '5 3' },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: '#14b8a6',
        },
      });
    });

    // Parent nodes must precede child nodes in React Flow Sub Flows.
    const nodes: TopologyNode[] = [vpcNode, ...nlbNodes, ...subnetNodes, ...ngNodes];
    const sig = `v6-${targetVNet.name}-${subnets.length}-${nodeGroups.map((n) => `${n.name}:${n.specId}:${n.nodeGroupSize}:${n.rootDiskSize}:${(n.dataDiskIds || []).length}`).join(',')}-${nlbList.length}-${seenDepEdges.size}`;
    return {
      initialNodes: nodes,
      initialEdges: edges,
      graphSignature: sig,
      externalDeps: resolvedDeps?.externalDependencies || [],
    };
  }, [data, resolvedDeps]);

  const [nodes, setNodes, onNodesChange] = useNodesState<TopologyNode>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges);

  useEffect(() => {
    setNodes(initialNodes);
    setEdges(initialEdges);
  }, [initialNodes, initialEdges, setNodes, setEdges]);

  if (!data) {
    return (
      <div className="w-full h-[520px] bg-bg-main/40 border border-border-main rounded-xl flex items-center justify-center text-sm font-bold text-text-muted">
        No cloud architecture recommendation loaded.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {externalDeps.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-sm">
          <div className="flex items-center gap-2 font-bold text-amber-600 dark:text-amber-400">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {externalDeps.length} External Dependency Target(s) Detected
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 font-mono text-xs text-text-main">
            {externalDeps.slice(0, 4).map((ext, i) => (
              <span
                key={i}
                className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/25"
              >
                {ext.sourceHostname}: {ext.dstIP}:{ext.dstPort}
              </span>
            ))}
            {externalDeps.length > 4 && (
              <span className="text-text-muted px-1">+{externalDeps.length - 4} more</span>
            )}
          </div>
        </div>
      )}
      <div className="w-full h-[520px] bg-bg-main/40 border border-border-main rounded-xl overflow-hidden">
        <ReactFlow
          key={graphSignature}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          fitView
          fitViewOptions={{ padding: 0.14 }}
          nodesConnectable={false}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={20} size={1} color="rgba(16, 185, 129, 0.16)" />
          <Controls showInteractive={false} />
          <MiniMap
            pannable
            zoomable
            nodeColor={(n) => (n.type === 'nlbNode' ? '#14b8a6' : '#10b981')}
            maskColor="rgba(15, 23, 42, 0.2)"
          />
        </ReactFlow>
      </div>
    </div>
  );
};
