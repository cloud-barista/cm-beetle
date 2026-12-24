'use client';

import React from 'react';
import { ArrowRight, GitBranch, Layers } from 'lucide-react';
import { ArtifactLineageGraph, LineageNode } from '../../types/testing';

interface ArtifactLineageDAGProps {
  graph: ArtifactLineageGraph;
  onSelectNode?: (node: LineageNode) => void;
}

export const ArtifactLineageDAG: React.FC<ArtifactLineageDAGProps> = ({ graph, onSelectNode }) => {
  const nodes = graph.nodes ?? [];
  const edges = graph.edges ?? [];

  if (nodes.length === 0) {
    return (
      <div className="p-4 rounded-xl bg-bg-input/50 border border-border-main text-sm text-text-muted">
        No DAG nodes recorded for artifact <span className="font-mono font-extrabold text-text-main">{graph.artifactId}</span>.
      </div>
    );
  }

  const depthMap = new Map<number, LineageNode[]>();
  for (const node of nodes) {
    const existing = depthMap.get(node.depth) ?? [];
    existing.push(node);
    depthMap.set(node.depth, existing);
  }
  const sortedDepths = Array.from(depthMap.keys()).sort((a, b) => a - b);
  const nodeNameById = new Map(nodes.map((n) => [n.id, n.name || n.id]));

  const getStageBadgeClass = (stage: string) => {
    switch (stage.toLowerCase()) {
      case 'source':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
      case 'planning':
        return 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30';
      case 'target':
        return 'bg-emerald-600/20 text-emerald-800 dark:text-emerald-200 border-emerald-500/40';
      default:
        return 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30';
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-emerald-500" />
          <span className="font-normal text-text-muted">Artifact DAG Topology:</span>
          <span className="font-extrabold text-text-main">
            {nodes.length} Node(s), {edges.length} Edge(s)
          </span>
        </div>
        {graph.sourceGroupId && (
          <div className="flex items-center gap-1.5">
            <span className="font-normal text-text-muted">Source Group:</span>
            <span className="font-extrabold font-mono text-text-main">{graph.sourceGroupId}</span>
          </div>
        )}
      </div>

      {/* Layered DAG Columns (Ancestors -> Focus Depth 0 -> Descendants) */}
      <div className="flex items-stretch gap-3 overflow-x-auto pb-2">
        {sortedDepths.map((depth, colIdx) => {
          const colNodes = depthMap.get(depth) ?? [];
          const depthLabel =
            depth === 0 ? 'Focused Artifact (Depth 0)' : depth < 0 ? `Ancestor (Depth ${depth})` : `Descendant (Depth +${depth})`;
          return (
            <React.Fragment key={depth}>
              <div className="min-w-[230px] flex-1 rounded-xl border border-border-main bg-bg-main/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-border-main/60 pb-1.5">
                  <span className="text-xs font-normal text-text-muted flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-teal-500" />
                    <span>{depthLabel}</span>
                  </span>
                  <span className="text-xs font-extrabold text-text-main">{colNodes.length}</span>
                </div>

                <div className="space-y-2">
                  {colNodes.map((node) => {
                    const isFocus = node.id === graph.artifactId || node.depth === 0;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => onSelectNode?.(node)}
                        className={`w-full text-left p-3 rounded-xl border transition cursor-pointer space-y-1.5 ${
                          isFocus
                            ? 'border-emerald-500 bg-emerald-500/10 shadow-sm'
                            : 'border-border-main bg-bg-panel hover:border-teal-500/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-text-main truncate" title={node.name}>
                            {node.name || node.id}
                          </span>
                          <span className={`px-2 py-0.5 text-xs font-extrabold uppercase rounded-md border shrink-0 ${getStageBadgeClass(node.stage)}`}>
                            {node.stage}
                          </span>
                        </div>
                        <div className="text-xs font-mono text-text-muted truncate" title={node.id}>
                          {node.id}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-normal text-text-muted">Category:</span>
                          <span className="font-extrabold text-text-main">{node.category}</span>
                          {node.schemaType && (
                            <>
                              <span className="font-normal text-text-muted">Schema:</span>
                              <span className="font-extrabold text-teal-600 dark:text-teal-400">{node.schemaType}</span>
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {colIdx < sortedDepths.length - 1 && (
                <div className="flex items-center justify-center shrink-0 text-emerald-500">
                  <ArrowRight className="w-5 h-5" />
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {edges.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {edges.map((edge, idx) => (
            <div
              key={`${edge.parentId}-${edge.childId}-${idx}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-bg-input/60 border border-border-main text-xs"
            >
              <span className="font-extrabold text-text-main truncate max-w-[140px]" title={edge.parentId}>
                {nodeNameById.get(edge.parentId) ?? edge.parentId}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 font-mono font-extrabold">
                {edge.relationType}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className="font-extrabold text-text-main truncate max-w-[140px]" title={edge.childId}>
                {nodeNameById.get(edge.childId) ?? edge.childId}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
