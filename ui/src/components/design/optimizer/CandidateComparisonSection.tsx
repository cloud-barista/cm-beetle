'use client';

import React from 'react';
import { CheckCircle2, Compass, Layers, Sparkles, Undo2 } from 'lucide-react';
import { CspCostComparisonChart } from '../CspCostComparisonChart';
import type { CloudProperty, OnpremInfra, RecommendedInfra } from '../../../types/migration';
import { estimateCandidateMonthlyCost } from '../../../utils/costEstimate';
import { type CandidateGpuSummary, getGpuInfo, getSpecInfo } from './candidateUtils';

export interface CandidateComparisonSectionProps {
  recommendationCandidates: RecommendedInfra[];
  selectedCandidateIndex: number;
  editedCandidate: RecommendedInfra;
  candidateGpuSummary: CandidateGpuSummary;
  sourceInfra?: OnpremInfra | null;
  recommendationMode: 'multi' | 'single';
  targetPairs: CloudProperty[];
  cachedMultiCandidates: RecommendedInfra[] | null;
  onSelectCandidate: (index: number) => void;
  onOpenCompareModal: () => void;
  onRestoreMultiCandidates: () => void;
  onDeepDiveWithCsp: (csp: string, region: string) => void;
}

export const CandidateComparisonSection: React.FC<CandidateComparisonSectionProps> = ({
  recommendationCandidates,
  selectedCandidateIndex,
  editedCandidate,
  candidateGpuSummary,
  sourceInfra,
  recommendationMode,
  targetPairs,
  cachedMultiCandidates,
  onSelectCandidate,
  onOpenCompareModal,
  onRestoreMultiCandidates,
  onDeepDiveWithCsp,
}) => {
  const getEstimatedMonthlyCost = (candidate: RecommendedInfra) =>
    estimateCandidateMonthlyCost(candidate, sourceInfra).total.toFixed(2);

  const isMultiCspResults =
    recommendationCandidates.length > 1 &&
    new Set(recommendationCandidates.map((c) => c.targetCloud?.csp?.toLowerCase())).size > 1;

  return (
    <>
      {/* Row 1: Recommended Target Cloud Candidates (Horizontal Scroll) */}
      <div className="bg-bg-panel/30 border border-border-main/50 rounded-2xl p-5 space-y-3 w-full">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 border-b border-border-main/30 pb-3 mb-2">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-500" />
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                Recommended Target Cloud Candidates
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-extrabold border border-emerald-500/20 font-mono">
                {recommendationCandidates.length} Candidate
                {recommendationCandidates.length > 1 ? 's' : ''}
              </span>
            </div>
            <span className="text-sm text-text-muted mt-0.5 block">
              Select a recommended candidate to examine its topology and customize infrastructure settings.
            </span>
          </div>

          {recommendationCandidates.length > 1 && (
            <button
              type="button"
              onClick={onOpenCompareModal}
              className="px-3.5 py-2 bg-emerald-500/10 border border-emerald-500/30 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl text-sm font-bold transition cursor-pointer flex items-center gap-2 shrink-0 self-start sm:self-auto shadow-sm"
            >
              <Layers className="w-4 h-4 text-emerald-500" />
              <span>Compare Matrix ({recommendationCandidates.length})</span>
            </button>
          )}
        </div>

        {/* Multi-CSP rollback banner if viewing single-CSP deep dive */}
        {cachedMultiCandidates && cachedMultiCandidates.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl mb-2">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                Currently viewing Single-CSP Deep Dive for {targetPairs[0]?.csp?.toUpperCase()}. Previous Multi-CSP comparison results are saved.
              </span>
            </div>
            <button
              type="button"
              onClick={onRestoreMultiCandidates}
              className="px-3.5 py-1.5 bg-bg-panel border border-border-main hover:border-emerald-500/40 text-text-main rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer shadow-sm hover:shadow"
            >
              <Undo2 className="w-3.5 h-3.5 text-emerald-500" />
              <span>Back to Multi-CSP Comparison ({cachedMultiCandidates.length} CSPs)</span>
            </button>
          </div>
        )}

        {/* Horizontal scrollable candidate cards */}
        <div className="overflow-x-auto pb-3 pt-1 flex items-stretch gap-4 scroll-smooth">
          {recommendationCandidates.map((c, idx) => {
            const isActive = selectedCandidateIndex === idx;
            const cspName = c.targetCloud?.csp ? c.targetCloud.csp.toUpperCase() : '';
            const regionName = c.targetCloud?.region || '-';
            const cost = getEstimatedMonthlyCost(c);
            const nodeGroups = c.targetInfra?.nodeGroups || [];
            const nodeCount = nodeGroups.reduce((acc, ng) => acc + (ng.nodeGroupSize || 0), 0);
            const nodeGroupCount = nodeGroups.length;
            const candNlbCount = (c.targetNlbList || []).length;
            const candGpuNodeCount = nodeGroups.reduce((acc, ng) => {
              const sInfo = getSpecInfo(c, ng.specId);
              return getGpuInfo(sInfo, ng.specId, ng) ? acc + (ng.nodeGroupSize || 0) : acc;
            }, 0);

            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectCandidate(idx)}
                className={`p-5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between space-y-3.5 relative shrink-0 w-[290px] min-w-[280px] ${
                  isActive
                    ? 'bg-emerald-500/10 border-emerald-500 text-text-main shadow-md shadow-emerald-500/10 ring-1 ring-emerald-500'
                    : 'bg-bg-panel/70 border-border-main text-text-muted hover:border-emerald-500/40 hover:bg-bg-panel hover:shadow-sm'
                }`}
              >
                {/* Card Header: Candidate Title & CSP Badge */}
                <div className="flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-extrabold shrink-0 ${
                        isActive
                          ? 'bg-emerald-500 text-slate-950 shadow-sm'
                          : 'bg-bg-input text-text-muted border border-border-main'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="text-sm font-extrabold text-text-main truncate">
                      Candidate {idx + 1}
                    </span>
                  </div>
                  {cspName && (
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded font-mono font-extrabold uppercase shrink-0 ${
                        isActive
                          ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                          : 'bg-bg-input text-text-muted border border-border-main'
                      }`}
                    >
                      {cspName}
                    </span>
                  )}
                </div>

                {/* Card Body: Values Only */}
                <div className="space-y-2 w-full pt-1.5 border-t border-border-main/15">
                  <div className="font-extrabold text-text-main text-sm truncate" title={regionName}>
                    {regionName}
                  </div>
                  <div className="font-extrabold text-text-main text-sm truncate">
                    {nodeGroupCount} Node Group(s), {nodeCount} Node(s)
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-block text-xs uppercase font-extrabold px-2.5 py-0.5 rounded ${
                        c.status === 'highly-matched'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                      }`}
                    >
                      {c.status || 'matched'}
                    </span>
                    {candGpuNodeCount > 0 && (
                      <span className="inline-block text-xs font-extrabold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                        GPU ({candGpuNodeCount})
                      </span>
                    )}
                    {candNlbCount > 0 && (
                      <span className="inline-block text-xs font-extrabold px-2 py-0.5 rounded bg-teal-500/15 text-teal-600 dark:text-teal-400 border border-teal-500/30">
                        NLB ({candNlbCount})
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Footer: Est. Cost & Select State */}
                <div className="pt-2.5 border-t border-border-main/20 flex items-center justify-between w-full">
                  <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    ${cost}/month
                  </span>

                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-lg transition ${
                      isActive
                        ? 'bg-emerald-500 text-slate-950 font-extrabold shadow-sm flex items-center gap-1'
                        : 'bg-bg-input text-text-muted border border-border-main hover:text-text-main'
                    }`}
                  >
                    {isActive && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {isActive ? 'Selected' : 'Select'}
                  </span>
                </div>

                {/* Deep Dive Action */}
                {(recommendationMode === 'multi' || isMultiCspResults) && c.targetCloud?.csp && (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeepDiveWithCsp(
                        c.targetCloud.csp,
                        c.targetCloud.region || 'ap-northeast-2'
                      );
                    }}
                    className="w-full pt-1"
                  >
                    <span className="w-full py-1.5 px-2.5 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 hover:border-emerald-500/50 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-sm">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Deep Dive with {cspName} (5 Candidates) ➔</span>
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {recommendationCandidates.length > 1 && (
          <CspCostComparisonChart
            candidates={recommendationCandidates}
            selectedIndex={selectedCandidateIndex}
            onSelectCandidate={onSelectCandidate}
            sourceInfra={sourceInfra}
          />
        )}
      </div>

      {/* Row 2: 2-Line Summary Bar */}
      <div className="bg-bg-panel/40 border border-border-main/50 rounded-xl p-4 sm:px-5 sm:py-3.5 w-full flex flex-col gap-2.5 text-sm shadow-sm">
        {/* Line 1: Summary, Candidate, Match, Cost */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="inline-flex items-center gap-2 shrink-0 pr-4 border-r border-border-main/30">
            <Compass className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="text-sm font-extrabold text-text-main">Summary</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-extrabold border border-emerald-500/20">
              Candidate {selectedCandidateIndex + 1}
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 shrink-0">
            <span className="text-sm font-normal text-text-muted leading-none">Match</span>
            <span className="text-xs uppercase font-extrabold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 leading-tight">
              {editedCandidate.status}
            </span>
          </div>

          <div className="h-4 w-px bg-border-main/30 shrink-0 hidden sm:block self-center" />

          <div className="inline-flex items-baseline gap-1.5 shrink-0">
            <span className="text-sm font-normal text-text-muted">Cost</span>
            <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
              ${getEstimatedMonthlyCost(editedCandidate)}/month
            </span>
          </div>
        </div>

        <div className="h-px w-full bg-border-main/20" />

        {/* Line 2: Network, Overall Compute, Accelerator, Security, SSH Key, NLB */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="inline-flex items-baseline gap-1.5 shrink-0">
            <span className="text-sm font-normal text-text-muted">Network</span>
            <span className="text-sm font-extrabold text-text-main tabular-nums">
              1 VNet, {editedCandidate.targetVNet?.subnetInfoList?.length || 0} Subnet(s)
            </span>
          </div>

          <div className="h-4 w-px bg-border-main/30 shrink-0 hidden sm:block self-center" />

          <div className="inline-flex items-baseline gap-1.5 shrink-0">
            <span className="text-sm font-normal text-text-muted">Overall Compute</span>
            <span className="text-sm font-extrabold text-text-main tabular-nums">
              {(editedCandidate.targetInfra?.nodeGroups || []).length} Node Group(s),{' '}
              {(editedCandidate.targetInfra?.nodeGroups || []).reduce(
                (acc, ng) => acc + (ng.nodeGroupSize || 0),
                0
              )}{' '}
              Node(s)
            </span>
          </div>

          <div className="h-4 w-px bg-border-main/30 shrink-0 hidden sm:block self-center" />

          <div className="inline-flex items-baseline gap-1.5 shrink-0">
            <span className="text-sm font-normal text-text-muted">Accelerator</span>
            {candidateGpuSummary.hasGpu && candidateGpuSummary.gpuNgCount > 0 ? (
              <span className="text-sm font-extrabold text-text-main tabular-nums">
                {candidateGpuSummary.gpuNgCount} Node Group(s), {candidateGpuSummary.gpuNodeCount}{' '}
                Node(s)
              </span>
            ) : (
              <span className="text-sm font-extrabold text-text-muted tabular-nums">0 Node(s)</span>
            )}
          </div>

          <div className="h-4 w-px bg-border-main/30 shrink-0 hidden sm:block self-center" />

          <div className="inline-flex items-baseline gap-1.5 shrink-0">
            <span className="text-sm font-normal text-text-muted">Security</span>
            <span className="text-sm font-extrabold text-text-main tabular-nums">
              {(editedCandidate.targetSecurityGroupList || []).length} SG(s),{' '}
              {(editedCandidate.targetSecurityGroupList || []).reduce(
                (acc, sg) => acc + (sg?.firewallRules || []).length,
                0
              )}{' '}
              Rule(s)
            </span>
          </div>

          <div className="h-4 w-px bg-border-main/30 shrink-0 hidden sm:block self-center" />

          <div className="inline-flex items-baseline gap-1.5 shrink-0">
            <span className="text-sm font-normal text-text-muted">SSH Key</span>
            <span className="text-sm font-extrabold text-text-main tabular-nums">
              {editedCandidate.targetSshKey ? 1 : 0} Key(s)
            </span>
          </div>

          <div className="h-4 w-px bg-border-main/30 shrink-0 hidden sm:block self-center" />

          <div className="inline-flex items-baseline gap-1.5 shrink-0">
            <span className="text-sm font-normal text-text-muted">NLB</span>
            <span className="text-sm font-extrabold text-text-main tabular-nums">
              {(editedCandidate.targetNlbList || []).length} NLB(s)
            </span>
          </div>
        </div>
      </div>
    </>
  );
};
