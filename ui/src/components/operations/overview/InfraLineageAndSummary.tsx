'use client';

import React, { useState } from 'react';
import { ArrowRight, Cloud, Compass, GitBranch } from 'lucide-react';
import type { CloudModelEnvelope, OnpremModelEnvelope } from '../../../types/migration';
import type { ArtifactLineageGraph } from '../../../types/testing';
import { ArtifactLineageDAG } from '../../common/ArtifactLineageDAG';
import type { OverviewCloudModel } from './overviewTypes';

export interface InfraLineageAndSummaryProps {
  currentCloudModel: OverviewCloudModel;
  lineageGraph: ArtifactLineageGraph | null;
  resolvedSourceGroupId: string;
  resolvedSourceModelId: string;
  resolvedPlanningModelId: string;
  resolvedTargetModelId: string;
  savedSourceModels: OnpremModelEnvelope[];
  selectedSourceModel: OnpremModelEnvelope | null;
  activeSavedModel?: CloudModelEnvelope;
  extractedVNetName: string;
  extractedSubnetName: string;
  extractedSgNames: string[];
  extractedSshKeyName: string;
  isReTargeting: boolean;
  onReTargetToAnotherCloud: () => void;
}

export const InfraLineageAndSummary: React.FC<InfraLineageAndSummaryProps> = ({
  currentCloudModel,
  lineageGraph,
  resolvedSourceGroupId,
  resolvedSourceModelId,
  resolvedPlanningModelId,
  resolvedTargetModelId,
  savedSourceModels,
  selectedSourceModel,
  activeSavedModel,
  extractedVNetName,
  extractedSubnetName,
  extractedSgNames,
  extractedSshKeyName,
  isReTargeting,
  onReTargetToAnotherCloud,
}) => {
  const [showDagGraph, setShowDagGraph] = useState(false);

  const firstNlbName = currentCloudModel.targetNlbList?.[0]?.name;
  const hasNlbs = Boolean(currentCloudModel.targetNlbList && currentCloudModel.targetNlbList.length > 0);

  return (
    <>
      {/* End-to-End Migration Lineage Chain & Multi-Cloud Re-Targeting Bar */}
      <div className="glass-panel p-5 rounded-2xl border border-emerald-500/30 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <GitBranch className="w-5 h-5 text-emerald-500 shrink-0" />
            <div>
              <h3 className="text-base font-extrabold text-text-main">
                End-to-End Migration Artifact Lineage
              </h3>
              <p className="text-sm text-text-muted">
                Traces provisioned cloud infrastructure back to its canonical imdl Source, Planning, and Target artifacts for repeatable Multi-Cloud re-targeting.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onReTargetToAnotherCloud}
            disabled={isReTargeting}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-sm font-extrabold transition flex items-center gap-2 cursor-pointer shrink-0 shadow-sm"
            title="Load the linked Planning or Source artifact into 2. Target Cloud Optimizer to deploy onto another CSP"
          >
            <Compass className={`w-4 h-4 ${isReTargeting ? 'animate-spin' : ''}`} />
            <span>{isReTargeting ? 'Loading Artifact...' : 'Re-Target to Another Cloud'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-sm">
          <div className="p-3 rounded-xl bg-bg-input/60 border border-border-main/60 space-y-0.5">
            <span className="block text-xs font-normal text-text-muted">1. Source Group</span>
            <span
              className="block font-extrabold font-mono text-text-main truncate"
              title={resolvedSourceGroupId || 'On-Premise Group'}
            >
              {resolvedSourceGroupId || 'onprem-source-group'}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-bg-input/60 border border-border-main/60 space-y-0.5">
            <span className="block text-xs font-normal text-text-muted">2. Source Model (imdl)</span>
            <span
              className="block font-extrabold font-mono text-emerald-600 dark:text-emerald-400 truncate"
              title={
                lineageGraph?.sourceArtifact?.name ||
                resolvedSourceModelId ||
                selectedSourceModel?.name ||
                'Source Artifact'
              }
            >
              {lineageGraph?.sourceArtifact?.name ||
                savedSourceModels.find((m) => m.id === resolvedSourceModelId)?.name ||
                resolvedSourceModelId ||
                selectedSourceModel?.name ||
                'OnpremInfra (source)'}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-bg-input/60 border border-border-main/60 space-y-0.5">
            <span className="block text-xs font-normal text-text-muted">3. Planning Model</span>
            <span
              className="block font-extrabold font-mono text-teal-600 dark:text-teal-400 truncate"
              title={
                lineageGraph?.planningArtifact?.name ||
                resolvedPlanningModelId ||
                'Direct from Source'
              }
            >
              {lineageGraph?.planningArtifact?.name ||
                savedSourceModels.find((m) => m.id === resolvedPlanningModelId)?.name ||
                resolvedPlanningModelId ||
                'Direct Source Plan'}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-bg-input/60 border border-border-main/60 space-y-0.5">
            <span className="block text-xs font-normal text-text-muted">4. Target Cloud Model</span>
            <span
              className="block font-extrabold font-mono text-emerald-600 dark:text-emerald-400 truncate"
              title={
                lineageGraph?.targetArtifact?.name ||
                activeSavedModel?.name ||
                resolvedTargetModelId ||
                'RecommendedInfra'
              }
            >
              {lineageGraph?.targetArtifact?.name ||
                activeSavedModel?.name ||
                resolvedTargetModelId ||
                'RecommendedInfra'}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-0.5">
            <span className="block text-xs font-normal text-text-muted">
              5. Provisioned Cloud Infra
            </span>
            <span
              className="block font-extrabold font-mono text-text-main truncate"
              title={`${currentCloudModel.name} (${currentCloudModel.targetCloud?.csp?.toUpperCase()} / ${currentCloudModel.targetCloud?.region})`}
            >
              {currentCloudModel.name} ({currentCloudModel.targetCloud?.csp?.toUpperCase()})
            </span>
          </div>
        </div>

        {lineageGraph?.nodes && lineageGraph.nodes.length > 0 && (
          <div className="pt-2 border-t border-border-main/60 space-y-3">
            <button
              type="button"
              onClick={() => setShowDagGraph((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl border border-border-input bg-bg-input hover:border-emerald-500/50 text-xs font-extrabold text-text-main inline-flex items-center gap-2 cursor-pointer transition"
            >
              <GitBranch className="w-3.5 h-3.5 text-emerald-500" />
              <span>
                {showDagGraph ? 'Hide' : 'Show'} DAG Lineage Graph ({lineageGraph.nodes.length}{' '}
                nodes, {(lineageGraph.edges ?? []).length} edges)
              </span>
            </button>
            {showDagGraph && <ArtifactLineageDAG graph={lineageGraph} />}
          </div>
        )}
      </div>

      {/* Infrastructure Metrics & Resources Cards Bar (5 Resource Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
        <div className="glass-panel p-5 rounded-2xl border border-border-main/60 space-y-2 flex flex-col justify-center">
          <span className="text-xs font-bold text-text-muted font-mono block">
            Target CSP &amp; Region
          </span>
          <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-2 truncate">
            <Cloud className="w-4 h-4 shrink-0 text-emerald-500" />
            <span className="truncate">
              {currentCloudModel.targetCloud?.csp?.toUpperCase()} (
              {currentCloudModel.targetCloud?.region})
            </span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-border-main/60 space-y-2 flex flex-col justify-center">
          <span className="text-xs font-bold text-text-muted font-mono block">
            VNet &amp; Subnet
          </span>
          <div
            className="text-sm font-extrabold text-text-main font-mono truncate"
            title={`${extractedVNetName} (${currentCloudModel.targetVNet?.cidrBlock || '10.0.0.0/16'}) / ${extractedSubnetName}`}
          >
            {extractedVNetName} ({currentCloudModel.targetVNet?.cidrBlock || '10.0.0.0/16'})
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-border-main/60 space-y-2 flex flex-col justify-center">
          <span className="text-xs font-bold text-text-muted font-mono block">Security Group</span>
          <div
            className="text-sm font-extrabold text-amber-600 dark:text-amber-400 font-mono truncate"
            title={extractedSgNames.join(', ') || 'mig-sg-01'}
          >
            {extractedSgNames.length > 0
              ? extractedSgNames.join(', ')
              : currentCloudModel.targetSecurityGroupList?.[0]?.name || 'mig-sg-01'}
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-border-main/60 space-y-2 flex flex-col justify-center">
          <span className="text-xs font-bold text-text-muted font-mono block">SSH Access Key</span>
          <div
            className="text-sm font-extrabold text-teal-600 dark:text-teal-400 font-mono truncate"
            title={extractedSshKeyName}
          >
            {extractedSshKeyName || currentCloudModel.targetSshKey?.name || 'key-mig01'}
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-border-main/60 space-y-2 flex flex-col justify-center">
          <span className="text-xs font-bold text-text-muted font-mono block">Managed NLB</span>
          <div
            className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 font-mono truncate"
            title={firstNlbName || 'N/A'}
          >
            {hasNlbs ? firstNlbName || 'mig-nlb-01' : 'N/A (VM Direct)'}
          </div>
        </div>
      </div>
    </>
  );
};
