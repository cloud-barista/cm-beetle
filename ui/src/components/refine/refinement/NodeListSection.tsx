'use client';

import React from 'react';
import { HardDrive, Sliders } from 'lucide-react';
import { OnpremNode } from '../../../types/migration';
import {
  ClusterGroupFilter,
  computeNodeVcpus,
  inferNodeClusterGroup,
  toGiB,
} from './refinementUtils';

interface NodeListSectionProps {
  tunedNodes: OnpremNode[];
  excludedNodeIds: string[];
  activeTunedNodeId: string;
  selectedClusterGroup: ClusterGroupFilter;
  onSelectClusterGroup: (group: ClusterGroupFilter, fallbackFirstNodeId?: string) => void;
  onIncludeAll: () => void;
  onSelectNode: (machineId: string) => void;
  onToggleNodeExclude: (machineId: string) => void;
}

export const NodeListSection: React.FC<NodeListSectionProps> = ({
  tunedNodes,
  excludedNodeIds,
  activeTunedNodeId,
  selectedClusterGroup,
  onSelectClusterGroup,
  onIncludeAll,
  onSelectNode,
  onToggleNodeExclude,
}) => {
  const hasClusterGroups = tunedNodes.some((n) => inferNodeClusterGroup(n) !== null);
  const aiNodes = tunedNodes.filter((n) => inferNodeClusterGroup(n) === 'ai-inference');
  const analyticsNodes = tunedNodes.filter((n) => inferNodeClusterGroup(n) === 'analytics-compute');
  const backendNodes = tunedNodes.filter((n) => inferNodeClusterGroup(n) === 'backend-db');

  const pills: Array<{
    id: ClusterGroupFilter;
    label: string;
    count: number;
    nodes: OnpremNode[];
  }> = [
    { id: 'all', label: 'All Nodes', count: tunedNodes.length, nodes: tunedNodes },
    { id: 'ai-inference', label: 'AI Inference', count: aiNodes.length, nodes: aiNodes },
    {
      id: 'analytics-compute',
      label: 'Analytics Compute',
      count: analyticsNodes.length,
      nodes: analyticsNodes,
    },
    { id: 'backend-db', label: 'Backend & DB', count: backendNodes.length, nodes: backendNodes },
  ];

  return (
    <div className="space-y-3 p-5 bg-bg-input/40 border border-border-main/50 rounded-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h4 className="text-sm font-bold text-emerald-600 dark:text-emerald-400 flex items-center">
            <Sliders className="w-4 h-4 mr-1.5 text-emerald-600 dark:text-emerald-400" />
            2. Node List ({tunedNodes.length} Nodes)
          </h4>
          <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
            Included: {tunedNodes.length - excludedNodeIds.length} / {tunedNodes.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasClusterGroups && (
            <div className="flex flex-wrap items-center gap-1.5">
              {pills
                .filter((p) => p.id === 'all' || p.count > 0)
                .map((pill) => {
                  const isSelected = selectedClusterGroup === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => {
                        const fallbackId =
                          pill.nodes.length > 0 &&
                          !pill.nodes.some((n) => n.machineId === activeTunedNodeId)
                            ? pill.nodes[0].machineId
                            : undefined;
                        onSelectClusterGroup(pill.id, fallbackId);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-sm font-bold transition cursor-pointer border ${
                        isSelected
                          ? 'bg-emerald-500 text-slate-950 border-emerald-500 shadow-sm shadow-emerald-500/20'
                          : 'bg-bg-panel border-border-main text-text-muted hover:text-text-main hover:border-emerald-500/40'
                      }`}
                    >
                      {pill.label} ({pill.count})
                    </button>
                  );
                })}
            </div>
          )}

          {excludedNodeIds.length > 0 && (
            <button
              type="button"
              onClick={onIncludeAll}
              className="px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer border bg-bg-panel hover:bg-bg-input border-border-main text-text-muted hover:text-text-main"
              title="Restore all excluded nodes"
            >
              Include All ({tunedNodes.length})
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2.5 max-h-44 overflow-y-auto p-2 bg-bg-panel/20 rounded-xl border border-border-main/20">
        {tunedNodes
          .filter(
            (n) => selectedClusterGroup === 'all' || inferNodeClusterGroup(n) === selectedClusterGroup
          )
          .map((n) => {
            const isExcluded = excludedNodeIds.includes(n.machineId);
            const isActive = n.machineId === activeTunedNodeId;
            const vcpus = computeNodeVcpus(n);
            return (
              <div
                key={n.machineId}
                className={`flex items-center space-x-2 px-3 py-1.5 rounded-lg text-sm font-bold transition border ${
                  isActive
                    ? 'bg-emerald-500/10 border-emerald-500 text-emerald-600 dark:text-emerald-400 shadow-md shadow-emerald-500/10'
                    : 'bg-bg-panel border-border-main text-text-muted hover:text-text-main'
                } ${isExcluded ? 'opacity-40' : ''}`}
              >
                <button
                  type="button"
                  onClick={() => onSelectNode(n.machineId)}
                  className="flex items-center space-x-1.5 cursor-pointer focus:outline-none"
                >
                  <HardDrive className="w-4 h-4" />
                  <span className={isExcluded ? 'line-through' : ''}>{n.hostname}</span>
                  <span className="text-xs font-mono text-text-muted">
                    ({vcpus}vCPU/{toGiB(n.memory?.totalSize || 0)}GiB)
                  </span>
                  {n.gpuCards && n.gpuCards.length > 0 && (
                    <span className="ml-1 px-1.5 py-0.5 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs rounded font-extrabold border border-emerald-500/30">
                      GPU
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleNodeExclude(n.machineId);
                  }}
                  className={`ml-1 px-1.5 py-0.5 rounded text-sm cursor-pointer transition ${
                    isExcluded
                      ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/30'
                      : 'bg-red-500/15 text-red-400 hover:bg-red-500/25'
                  }`}
                  title={
                    isExcluded
                      ? 'Include node in recommendation'
                      : 'Exclude node from recommendation'
                  }
                >
                  {isExcluded ? 'Include' : 'Exclude'}
                </button>
              </div>
            );
          })}
      </div>
    </div>
  );
};
