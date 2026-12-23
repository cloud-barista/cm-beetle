'use client';

import React, { useState } from 'react';
import { ChevronDown, HardDrive, Layers, Network, Server, Sliders } from 'lucide-react';
import type { RecommendedInfra } from '../../../types/migration';
import {
  extractInstanceType,
  formatMemory,
  formatOsName,
  getGpuInfo,
  getImageInfo,
  getSpecInfo,
  resolveNodeGroupSecurityGroups,
} from './candidateUtils';

export interface StructuredTopologyViewProps {
  candidate: RecommendedInfra;
}

export const StructuredTopologyView: React.FC<StructuredTopologyViewProps> = ({ candidate }) => {
  const [expandedNgCards, setExpandedNgCards] = useState<Record<string, boolean>>({});
  const toggleNgCard = (key: string) =>
    setExpandedNgCards((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="border border-emerald-400 dark:border-emerald-800/40 bg-emerald-500/5 rounded-2xl p-5 relative">
      <div className="flex flex-col md:flex-row justify-between md:items-center gap-3 mb-4 border-b border-emerald-200 dark:border-emerald-800/20 pb-3">
        <span className="font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center space-x-1.5 font-mono">
          <Network className="w-4 h-4 animate-pulse" />
          <span>
            VPC / VNet: {candidate.targetVNet?.name || 'vnet'} ({candidate.targetVNet?.cidrBlock || ''})
          </span>
        </span>

        {/* Associated SSH Key & Security Group */}
        <div className="flex flex-wrap gap-2">
          {candidate.targetSshKey && (
            <span className="bg-amber-100 dark:bg-yellow-950/40 border border-amber-300 dark:border-yellow-900/30 text-amber-600 dark:text-yellow-400 text-sm px-2 py-0.5 rounded font-extrabold flex items-center space-x-1 font-mono">
              <HardDrive className="w-3 h-3" />
              <span>Key: {candidate.targetSshKey.name || 'default-key'}</span>
            </span>
          )}
          {(candidate.targetSecurityGroupList || []).map((sg, sgIdx) => {
            if (!sg) return null;
            return (
              <span
                key={sgIdx}
                className="bg-orange-100 dark:bg-orange-950/40 border border-orange-300 dark:border-orange-900/30 text-orange-600 dark:text-orange-400 text-sm px-2 py-0.5 rounded font-extrabold flex items-center space-x-1 font-mono"
              >
                <Sliders className="w-3 h-3" />
                <span>
                  SG: {sg.name || 'default-sg'} ({(sg.firewallRules || []).length} Rule(s))
                </span>
              </span>
            );
          })}
        </div>
      </div>

      {/* NLB (If exists) - Located INSIDE the VPC container */}
      {candidate.targetNlbList && candidate.targetNlbList.length > 0 && (
        <div className="mb-4 relative z-10 flex flex-col items-center justify-center border-b border-border-main/20 pb-4">
          {candidate.targetNlbList.map((nlb, nlbIdx) => {
            if (!nlb) return null;

            const matchingNg =
              (candidate.targetInfra?.nodeGroups || []).find(
                (ng) => ng.name === nlb.targetGroup?.nodeGroupId
              ) || (candidate.targetInfra?.nodeGroups || [])[0];

            const namePrefix = matchingNg?.name || nlb.targetGroup?.nodeGroupId || 'target-node';
            const targetNodeCount = matchingNg?.nodeGroupSize || 1;
            const targetNodesArray = Array.from({ length: targetNodeCount });

            return (
              <div
                key={nlbIdx}
                className="w-full max-w-lg bg-bg-panel border border-teal-300 dark:border-teal-800/40 rounded-xl p-4.5 space-y-3.5 shadow-md"
              >
                <div className="flex justify-between items-center border-b border-border-main/40 pb-2">
                  <span className="font-extrabold text-teal-900 dark:text-teal-300 text-sm flex items-center">
                    <span className="w-2 h-2 bg-teal-500 rounded-full mr-2 animate-pulse" />
                    Target Managed NLB
                  </span>
                  <span className="text-xs font-bold px-2 py-0.5 bg-teal-100 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 rounded-full border border-teal-200 dark:border-teal-800/40 uppercase">
                    {nlb.type || 'PUBLIC'} Mode
                  </span>
                </div>

                <div className="space-y-3 font-mono text-sm text-text-muted font-normal text-left">
                  <div className="flex items-center space-x-2 text-text-muted">
                    <span className="font-sans font-normal shrink-0">Traffic Ingress ➔</span>
                    <span className="text-text-main font-bold">
                      Listener Port: {nlb.listener?.port || 'ALL'}
                    </span>
                  </div>

                  <div className="pl-3.5 border-l-2 border-teal-500/30 py-0.5 space-y-2">
                    <div className="text-sm text-teal-600 dark:text-teal-400 font-bold font-sans">
                      ▼ Target Routing Group
                    </div>
                    <div className="text-text-muted">
                      Target NodeGroup: <span className="text-text-main font-bold">{namePrefix}</span>
                    </div>
                    <div className="space-y-1.5 pl-3 mt-1 border-l border-border-main/50 text-sm">
                      {targetNodesArray.map((_, nodeIdx) => {
                        const suffix = String(nodeIdx + 1).padStart(2, '0');
                        const instanceName = `${namePrefix}-${suffix}`;
                        const isLast = nodeIdx === targetNodesArray.length - 1;
                        return (
                          <div key={nodeIdx} className="flex justify-between items-center">
                            <span>
                              {isLast ? '└─' : '├─'} {instanceName}
                            </span>
                            <span className="text-text-main font-bold">
                              Port: {nlb.targetGroup?.port || 'ALL'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {nlb.description && (
                    <div className="pt-2 border-t border-border-main/20 text-sm text-text-muted font-sans font-semibold">
                      Info: {nlb.description}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Dynamic Subnet Containers: one per subnet in targetVNet.subnetInfoList */}
      {(candidate.targetVNet.subnetInfoList?.length > 0
        ? candidate.targetVNet.subnetInfoList
        : [{ name: 'default-subnet', ipv4_CIDR: '10.0.1.0/24', description: '', zone: '' }]
      ).map((sub, subIdx) => {
        const assignedNgs = candidate.targetInfra.nodeGroups.filter(
          (ng) => ng.subnetId === sub.name
        );
        const allSubnetNames = candidate.targetVNet.subnetInfoList?.map((s) => s.name) || [];
        const unassignedNgs = candidate.targetInfra.nodeGroups.filter(
          (ng) => !ng.subnetId || !allSubnetNames.includes(ng.subnetId)
        );
        const displayNgs = subIdx === 0 ? [...assignedNgs, ...unassignedNgs] : assignedNgs;

        return (
          <div
            key={subIdx}
            className="border border-dashed border-emerald-400 dark:border-emerald-800/30 bg-bg-panel/40 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between text-sm text-text-muted font-mono pb-2 border-b border-border-main">
              <span>
                Subnet: {sub.name} ({sub.ipv4_CIDR})
                {sub.zone && (
                  <span className="ml-2 text-xs text-emerald-600 dark:text-emerald-400/70">
                    Zone: {sub.zone}
                  </span>
                )}
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold">
                {displayNgs.length} Node Group(s)
              </span>
            </div>

            {displayNgs.length === 0 ? (
              <div className="text-xs text-text-muted italic py-2 text-center">
                No nodes assigned to this subnet
              </div>
            ) : (
              <div className="divide-y divide-border-main/20 rounded-xl border border-border-main/30 overflow-hidden">
                {displayNgs.map((ng, idx) => {
                  const cardKey = `${subIdx}-${idx}`;
                  const isExpanded = Boolean(expandedNgCards[cardKey]);
                  const nodeCount = ng.nodeGroupSize || 1;
                  const nodesArray = Array.from({ length: nodeCount });

                  const specInfo = getSpecInfo(candidate, ng.specId);
                  const vcpu = typeof specInfo?.vCPU === 'number' ? specInfo.vCPU : undefined;
                  const memGiB =
                    typeof specInfo?.memoryGiB === 'number' ? specInfo.memoryGiB : undefined;
                  const gpuInfo = getGpuInfo(specInfo, ng.specId, ng);
                  const imgInfo = getImageInfo(candidate, ng.imageId);
                  const osName = formatOsName(imgInfo, ng.imageId);
                  const ngSgs = resolveNodeGroupSecurityGroups(candidate, ng);

                  return (
                    <div
                      key={idx}
                      className={
                        isExpanded ? 'bg-bg-input/10' : 'bg-bg-panel/30 hover:bg-bg-input/10 transition'
                      }
                    >
                      <button
                        type="button"
                        onClick={() => toggleNgCard(cardKey)}
                        className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left cursor-pointer"
                      >
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-text-muted flex-shrink-0 transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />

                        <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
                          <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                          <div className="min-w-0">
                            <span className="text-xs text-text-muted font-normal block leading-none mb-0.5">
                              Node Group
                            </span>
                            <span className="text-sm font-bold text-text-main block" title={ng.name}>
                              {ng.name}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 flex-shrink-0 flex-wrap">
                          {vcpu !== undefined && (
                            <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold px-1.5 py-0.5 rounded">
                              {vcpu} vCPU
                            </span>
                          )}
                          {memGiB !== undefined && (
                            <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold px-1.5 py-0.5 rounded">
                              {formatMemory(memGiB)}
                            </span>
                          )}
                          {gpuInfo && (
                            <span
                              className="bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-bold px-1.5 py-0.5 rounded font-mono flex items-center gap-1"
                              title={`Target Cloud GPU: ${gpuInfo.label}`}
                            >
                              <span>
                                {gpuInfo.label !== 'GPU' ? `GPU: ${gpuInfo.label}` : 'GPU'}
                              </span>
                            </span>
                          )}
                          <span className="text-xs font-mono text-text-muted">
                            {extractInstanceType(ng.specId)}
                          </span>
                        </div>

                        {osName && (
                          <span className="bg-teal-500/10 border border-teal-500/20 text-teal-600 dark:text-teal-400 text-xs font-extrabold px-1.5 py-0.5 rounded flex-shrink-0">
                            {osName}
                          </span>
                        )}

                        <span className="text-xs font-mono text-text-muted flex-shrink-0">
                          {ng.rootDiskType ? `${ng.rootDiskType} / ` : ''}
                          {ng.rootDiskSize} GB
                          {Array.isArray(ng.dataDiskIds) &&
                            ng.dataDiskIds.length > 0 &&
                            (() => {
                              const ddMap = new Map(
                                (candidate.targetDataDiskList || []).map((d) => [d.name, d])
                              );
                              const ddTotal = ng.dataDiskIds.reduce(
                                (sum, id) => sum + (ddMap.get(id)?.diskSize || 0),
                                0
                              );
                              return ` (+${ng.dataDiskIds.length} Data${
                                ddTotal > 0 ? ` / ${ddTotal} GB` : ''
                              })`;
                            })()}
                        </span>

                        {ngSgs.map((sg, sgIdx) => (
                          <span
                            key={sgIdx}
                            className="bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/30 text-orange-600 dark:text-orange-400 text-xs px-1.5 py-0.5 rounded font-mono flex-shrink-0"
                          >
                            {sg.name}
                          </span>
                        ))}

                        <span className="ml-auto flex-shrink-0 text-xs font-bold bg-emerald-100 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800/40 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5 rounded">
                          ×{nodeCount}
                        </span>
                      </button>

                      {isExpanded && (
                        <div className="border-t border-border-main/20 px-4 py-3 space-y-3 bg-bg-input/5">
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                            <div className="bg-bg-panel border border-border-main/30 rounded-lg px-3 py-2">
                              <span className="block text-xs font-bold text-text-muted mb-1">
                                Spec
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {vcpu !== undefined && (
                                  <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold px-1.5 py-0.5 rounded">
                                    {vcpu} vCPU
                                  </span>
                                )}
                                {memGiB !== undefined && (
                                  <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold px-1.5 py-0.5 rounded">
                                    {formatMemory(memGiB)}
                                  </span>
                                )}
                                {gpuInfo && (
                                  <span
                                    className="bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-bold px-1.5 py-0.5 rounded font-mono"
                                    title={`Target Cloud GPU: ${gpuInfo.label}`}
                                  >
                                    {gpuInfo.label !== 'GPU' ? `GPU: ${gpuInfo.label}` : 'GPU'}
                                  </span>
                                )}
                              </div>
                              <span
                                className="text-xs font-mono text-text-muted mt-1 block"
                                title={ng.specId}
                              >
                                {extractInstanceType(ng.specId)}
                              </span>
                            </div>

                            <div className="bg-bg-panel border border-border-main/30 rounded-lg px-3 py-2">
                              <span className="block text-xs font-bold text-text-muted mb-1">
                                Image
                              </span>
                              {osName ? (
                                <span className="bg-teal-500/10 border border-teal-500/20 text-teal-600 dark:text-teal-400 text-xs font-extrabold px-1.5 py-0.5 rounded inline-block">
                                  {osName}
                                </span>
                              ) : (
                                <span
                                  className="text-xs font-mono text-text-muted break-all"
                                  title={ng.imageId}
                                >
                                  {ng.imageId.split('/').pop() || ng.imageId}
                                </span>
                              )}
                              {ng.cspImageName && (
                                <span
                                  className="block text-xs font-mono text-text-muted mt-1 break-all"
                                  title={ng.cspImageName}
                                >
                                  CSP: {ng.cspImageName}
                                </span>
                              )}
                            </div>

                            <div className="bg-bg-panel border border-border-main/30 rounded-lg px-3 py-2">
                              <span className="block text-xs font-bold text-text-muted mb-1">
                                Storage
                              </span>
                              <span className="text-sm font-extrabold text-text-main">
                                {ng.rootDiskType ? `${ng.rootDiskType} / ` : ''}
                                {ng.rootDiskSize} GB
                              </span>
                              {Array.isArray(ng.dataDiskIds) &&
                                ng.dataDiskIds.length > 0 &&
                                (() => {
                                  const ddMap = new Map(
                                    (candidate.targetDataDiskList || []).map((d) => [d.name, d])
                                  );
                                  const ddTotal = ng.dataDiskIds.reduce(
                                    (sum, id) => sum + (ddMap.get(id)?.diskSize || 0),
                                    0
                                  );
                                  return (
                                    <span className="block text-xs font-mono text-teal-600 dark:text-teal-400 mt-0.5">
                                      +{ng.dataDiskIds.length} Data Disk(s)
                                      {ddTotal > 0 ? ` (${ddTotal} GB)` : ''}
                                    </span>
                                  );
                                })()}
                            </div>

                            <div className="bg-bg-panel border border-border-main/30 rounded-lg px-3 py-2">
                              <span className="block text-xs font-bold text-text-muted mb-1">
                                Security Group
                              </span>
                              <div className="flex flex-col gap-1">
                                {ngSgs.length > 0 ? (
                                  ngSgs.map((sg, i) => (
                                    <span
                                      key={i}
                                      className="bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/30 text-orange-600 dark:text-orange-400 text-xs px-1.5 py-0.5 rounded font-mono"
                                    >
                                      {sg.name}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-xs text-text-muted">-</span>
                                )}
                              </div>
                            </div>

                            <div className="bg-bg-panel border border-border-main/30 rounded-lg px-3 py-2">
                              <span className="block text-xs font-bold text-text-muted mb-1">
                                Size
                              </span>
                              <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                                {nodeCount}
                              </span>
                              <span className="text-xs text-text-muted ml-1">
                                node{nodeCount > 1 ? 's' : ''}
                              </span>
                              {(ng.label?.['cm-source-machine-ids'] ||
                                ng.label?.sourceMachineIds) && (
                                <span className="block text-xs font-mono text-emerald-600 dark:text-emerald-400 mt-1 break-all">
                                  Source:{' '}
                                  {ng.label?.['cm-source-machine-ids'] ||
                                    ng.label?.sourceMachineIds}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <span className="text-xs text-text-muted font-semibold">Nodes</span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto">
                              {nodesArray.map((_, nodeIdx) => {
                                const nodeName = `${ng.name}-${nodeIdx + 1}`;
                                return (
                                  <div
                                    key={nodeIdx}
                                    className="bg-bg-panel border border-emerald-500/10 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 font-mono text-xs"
                                  >
                                    <Server className="w-3 h-3 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                                    <span className="text-text-muted truncate">{nodeName}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
