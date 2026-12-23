'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Sliders,
  Sparkles,
  Target,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { isKoreaRegion, PREFERRED_KOREA_REGIONS_BY_CSP } from '../../../api/client';
import type { RecommendationProgressState } from '../../../store/migrationStore';
import type {
  CloudModelEnvelope,
  CloudProperty,
  OnpremModelEnvelope,
  OnpremNode,
} from '../../../types/migration';
import {
  formatSourceOptionText,
  formatTargetOptionText,
  getStageBadgeMeta,
  isBuiltInSampleModel,
  resolveModelStageKind,
} from '../../../utils/modelFormat';
import { formatPrettyCspName } from './candidateUtils';

export interface Step1TargetSelectionProps {
  activeStep: number;
  recommendMode: 'new' | 'saved';
  onRecommendModeChange: (mode: 'new' | 'saved') => void;
  // Source model selection (new recommendation mode)
  pendingSourceModelId: string;
  pendingSourceModel: OnpremModelEnvelope | null;
  draftSourceModels: OnpremModelEnvelope[];
  userPlanningModels: OnpremModelEnvelope[];
  userSourceModels: OnpremModelEnvelope[];
  sampleSourceModels: OnpremModelEnvelope[];
  onSelectSourceModel: (nextId: string) => void;
  // Mode & target pairs
  recommendationMode: 'multi' | 'single';
  onSwitchMode: (mode: 'multi' | 'single') => void;
  targetPairs: CloudProperty[];
  pairRegionsMap: Record<string, { id: string; name: string }[]>;
  tumblebugProviders: string[];
  tumblebugRegions: { id: string; name: string }[];
  hasDuplicatePairs: boolean;
  onAddNextPair: () => void;
  onRemoveTargetPair: (index: number) => void;
  onPairCspChange: (index: number, newCsp: string) => void;
  onPairRegionChange: (index: number, csp: string, region: string) => void;
  onApplyGlobalBig3: () => void;
  onApplyDomesticBig2: () => void;
  onResetToDefaultMultiPairs: () => void;
  recommendationLimit: number;
  onRecommendationLimitChange: (limit: number) => void;
  minMatchRate: number;
  onMinMatchRateChange: (rate: number) => void;
  // Recommendation execution & status
  tunedNodes: OnpremNode[];
  isRecommending: boolean;
  recommendationProgress: RecommendationProgressState | null;
  recommendationError: string | null;
  recommendPhaseText: string;
  recommendElapsedSec: number;
  onRecommend: () => void;
  onClearRecommendationError: () => void;
  // Saved target model selection (saved mode)
  pendingCloudModelId: string;
  pendingCloudModel: CloudModelEnvelope | null;
  userTargetModels: CloudModelEnvelope[];
  sampleTargetModels: CloudModelEnvelope[];
  isTargetAlreadyLoaded: boolean;
  onSelectCloudModelId: (id: string) => void;
  onLoadDesign: () => void;
  onDeleteDesign: () => void;
  onClearAllCustomDesigns: () => void;
}

export const Step1TargetSelection: React.FC<Step1TargetSelectionProps> = ({
  activeStep,
  recommendMode,
  onRecommendModeChange,
  pendingSourceModelId,
  pendingSourceModel,
  draftSourceModels,
  userPlanningModels,
  userSourceModels,
  sampleSourceModels,
  onSelectSourceModel,
  recommendationMode,
  onSwitchMode,
  targetPairs,
  pairRegionsMap,
  tumblebugProviders,
  tumblebugRegions,
  hasDuplicatePairs,
  onAddNextPair,
  onRemoveTargetPair,
  onPairCspChange,
  onPairRegionChange,
  onApplyGlobalBig3,
  onApplyDomesticBig2,
  onResetToDefaultMultiPairs,
  recommendationLimit,
  onRecommendationLimitChange,
  minMatchRate,
  onMinMatchRateChange,
  tunedNodes,
  isRecommending,
  recommendationProgress,
  recommendationError,
  recommendPhaseText,
  recommendElapsedSec,
  onRecommend,
  onClearRecommendationError,
  pendingCloudModelId,
  pendingCloudModel,
  userTargetModels,
  sampleTargetModels,
  isTargetAlreadyLoaded,
  onSelectCloudModelId,
  onLoadDesign,
  onDeleteDesign,
  onClearAllCustomDesigns,
}) => {
  return (
    <div
      className={`glass-panel p-6 rounded-2xl transition-all duration-300 ${
        activeStep >= 1 ? 'opacity-100' : 'opacity-40 pointer-events-none'
      }`}
    >
      <div className="flex items-center space-x-3 mb-4 border-b border-border-main/40 pb-3">
        <span
          className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-extrabold ${
            activeStep > 1
              ? 'bg-green-500/20 text-green-600 dark:text-green-400 border border-green-500/30'
              : 'bg-emerald-500 text-slate-950'
          }`}
        >
          {activeStep > 1 ? '✓' : '1'}
        </span>
        <h3 className="text-base font-extrabold text-text-main">
          Step 1: Desired CSP and Region Selection
        </h3>
      </div>

      {/* Tab switch control */}
      <div className="flex border-b border-border-main/20 mb-6 max-w-4xl">
        <button
          type="button"
          onClick={() => onRecommendModeChange('new')}
          className={`flex-1 pb-3 text-sm font-extrabold text-center border-b-2 transition-all cursor-pointer ${
            recommendMode === 'new'
              ? 'border-emerald-500 text-emerald-500'
              : 'border-transparent text-text-muted hover:text-text-main'
          }`}
        >
          Generate New Recommendation
        </button>
        <button
          type="button"
          onClick={() => onRecommendModeChange('saved')}
          className={`flex-1 pb-3 text-sm font-extrabold text-center border-b-2 transition-all cursor-pointer ${
            recommendMode === 'saved'
              ? 'border-emerald-500 text-emerald-500'
              : 'border-transparent text-text-muted hover:text-text-main'
          }`}
        >
          Load Saved Target Cloud Model
        </button>
      </div>

      {recommendMode === 'new' ? (
        <>
          {/* Source Model selection */}
          <div className="mb-6 pb-6 border-b border-border-main/20">
            <label className="block text-sm font-normal text-text-muted mb-2">
              Source or Planning Infrastructure Model
            </label>
            <div className="flex flex-col gap-3 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={pendingSourceModelId}
                  onChange={(e) => onSelectSourceModel(e.target.value)}
                  className="flex-1 min-w-[260px] bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-3 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                >
                  <option value="">-- Choose Infrastructure Model --</option>
                  {draftSourceModels.length > 0 && (
                    <optgroup label="Draft Model">
                      {draftSourceModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {formatSourceOptionText(m, '1.0', true)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {userPlanningModels.length > 0 && (
                    <optgroup label="Planning Models">
                      {userPlanningModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {formatSourceOptionText(m)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {userSourceModels.length > 0 && (
                    <optgroup label="Source Models">
                      {userSourceModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {formatSourceOptionText(m)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Sample Models">
                    {sampleSourceModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatSourceOptionText(m)}
                      </option>
                    ))}
                  </optgroup>
                </select>
                {pendingSourceModel &&
                  (() => {
                    const badge = getStageBadgeMeta(
                      resolveModelStageKind(pendingSourceModel, 'source')
                    );
                    return (
                      <span
                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border shrink-0 ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    );
                  })()}
              </div>

              {pendingSourceModel && (
                <div className="text-xs bg-bg-input/50 border border-border-main/50 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    <span className="font-normal text-text-muted">Nodes: </span>
                    <span className="font-extrabold text-text-main">
                      {pendingSourceModel.onpremiseInfraModel?.nodes?.length || 0}
                    </span>
                  </span>
                  {pendingSourceModel.description && (
                    <span className="truncate max-w-md">
                      <span className="font-normal text-text-muted">Info: </span>
                      <span className="font-extrabold text-text-main">
                        {pendingSourceModel.description}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Target Cloud Pair(s) Selection Container */}
          <div className="max-w-4xl space-y-4">
            {/* Mode Selector Tab (Standalone row, fixed height to prevent UI shift) */}
            <div className="flex items-center gap-1.5 p-1 bg-bg-panel border border-border-main rounded-2xl w-fit">
              <button
                type="button"
                onClick={() => onSwitchMode('multi')}
                className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
                  recommendationMode === 'multi'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                <Globe className="w-4 h-4" />
                <span>Cross-CSP Exploration (Multi-Cloud)</span>
                {recommendationMode === 'multi' && (targetPairs || []).length > 1 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-slate-950/20 text-slate-950 text-xs font-mono">
                    {(targetPairs || []).length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onSwitchMode('single')}
                className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
                  recommendationMode === 'single'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                <Target className="w-4 h-4" />
                <span>Single-CSP Deep Dive (Architecture Options)</span>
                {recommendationMode === 'single' && (
                  <span className="px-1.5 py-0.5 rounded-full bg-slate-950/20 text-slate-950 text-xs font-mono">
                    {recommendationLimit}
                  </span>
                )}
              </button>
            </div>

            {/* Header Label and Add Pair Button */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div>
                <label className="block text-sm font-normal text-text-muted">
                  {recommendationMode === 'multi'
                    ? 'Target Cloud Pair(s)'
                    : 'Target Cloud Provider & Region'}
                </label>
                <span className="text-xs text-text-muted font-normal">
                  {recommendationMode === 'multi'
                    ? 'Select 2~10 distinct CSP and region pairs to compare top architectures across clouds'
                    : 'Select a target cloud provider and region to explore multiple alternative candidate specifications'}
                </span>
              </div>
              {recommendationMode === 'multi' && (
                <button
                  type="button"
                  onClick={onAddNextPair}
                  disabled={(targetPairs || []).length >= 10}
                  className="px-3.5 py-1.5 bg-emerald-500/10 border border-emerald-500/30 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 disabled:opacity-40 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Target Cloud Pair ({(targetPairs || []).length}/10)</span>
                </button>
              )}
            </div>

            {/* Mode-specific Toolbar Strip */}
            {recommendationMode === 'multi' ? (
              <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 bg-bg-panel/50 border border-border-main/50 rounded-xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-normal text-text-muted flex items-center gap-1 mr-1">
                    <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>Quick Presets:</span>
                  </span>
                  <button
                    type="button"
                    onClick={onApplyGlobalBig3}
                    className="px-2.5 py-1 bg-bg-panel hover:bg-emerald-500/10 border border-border-main hover:border-emerald-500/30 text-text-main hover:text-emerald-500 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 shadow-sm"
                    title="AWS (ap-northeast-2), GCP (asia-northeast3), Azure (koreacentral)"
                  >
                    <span>+ Global Big 3</span>
                    <span className="text-xs font-normal text-text-muted">(AWS, GCP, Azure)</span>
                  </button>
                  <button
                    type="button"
                    onClick={onApplyDomesticBig2}
                    className="px-2.5 py-1 bg-bg-panel hover:bg-emerald-500/10 border border-border-main hover:border-emerald-500/30 text-text-main hover:text-emerald-500 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 shadow-sm"
                    title="NCP (kr), NHN Cloud (kr1)"
                  >
                    <span>+ Domestic 2</span>
                    <span className="text-xs font-normal text-text-muted">(NCP, NHN)</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-normal text-text-muted">Min Match Rate (%):</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={minMatchRate}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        onMinMatchRateChange(isNaN(val) ? 85 : Math.min(100, Math.max(0, val)));
                      }}
                      className="w-16 bg-bg-input border border-border-main text-text-main rounded-lg px-2 py-1 text-xs font-extrabold font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      title="Minimum spec match rate threshold (0-100%, default 85%)"
                    />
                  </div>
                  {(targetPairs || []).length > 2 && (
                    <button
                      type="button"
                      onClick={onResetToDefaultMultiPairs}
                      className="px-2.5 py-1 text-text-muted hover:text-red-400 rounded-lg text-xs font-normal transition cursor-pointer"
                    >
                      Reset to 2 Pairs
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 bg-bg-panel/50 border border-border-main/50 rounded-xl">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-normal text-text-muted flex items-center gap-1.5 shrink-0">
                    <Sliders className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Recommendation Count:</span>
                  </span>
                  <select
                    value={recommendationLimit}
                    onChange={(e) => onRecommendationLimitChange(Number(e.target.value))}
                    className="bg-bg-input border border-border-main text-text-main rounded-lg px-3 py-1.5 text-xs font-extrabold focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                      <option key={num} value={num}>
                        {num} {num === 1 ? 'Candidate' : 'Candidates'} {num === 5 ? '(Default)' : ''}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs text-text-muted font-normal hidden sm:inline">
                    Generate {recommendationLimit} architecture candidate options for comparison
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-normal text-text-muted">Min Match Rate (%):</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={minMatchRate}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      onMinMatchRateChange(isNaN(val) ? 85 : Math.min(100, Math.max(0, val)));
                    }}
                    className="w-16 bg-bg-input border border-border-main text-text-main rounded-lg px-2 py-1 text-xs font-extrabold font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    title="Minimum spec match rate threshold (0-100%, default 85%)"
                  />
                </div>
              </div>
            )}

            {recommendationMode === 'multi' && (targetPairs || []).length < 2 && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 rounded-xl text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Cross-CSP Exploration requires at least 2 distinct target cloud pairs to compare architectures.
                </span>
              </div>
            )}

            {hasDuplicatePairs && (targetPairs || []).length > 1 && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 rounded-xl text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Duplicate target CSP & Region pair detected. Multi-CSP recommendation requires unique CSP/Region pairs.
                </span>
              </div>
            )}

            <div className="space-y-3">
              {(targetPairs || []).map((pair, idx) => {
                const cspKey = (pair.csp || '').toLowerCase();
                const availableRegions =
                  pairRegionsMap[pair.csp] || pairRegionsMap[cspKey] || tumblebugRegions;
                const prefs = (PREFERRED_KOREA_REGIONS_BY_CSP[cspKey] || []).map((p) =>
                  p.toLowerCase()
                );
                const sortedRegions = [...availableRegions].sort((a, b) => {
                  const aPref = prefs.indexOf(a.id.toLowerCase());
                  const bPref = prefs.indexOf(b.id.toLowerCase());
                  if (aPref !== -1 || bPref !== -1) {
                    if (aPref === -1) return 1;
                    if (bPref === -1) return -1;
                    return aPref - bPref;
                  }
                  const aKr = isKoreaRegion(a) ? 0 : 1;
                  const bKr = isKoreaRegion(b) ? 0 : 1;
                  if (aKr !== bKr) return aKr - bKr;
                  return a.id.localeCompare(b.id);
                });
                const selectedRegionValue =
                  sortedRegions.find((r) => r.id.toLowerCase() === (pair.region || '').toLowerCase())
                    ?.id || pair.region;

                return (
                  <div
                    key={idx}
                    className="bg-bg-panel/50 border border-border-main/50 p-4 rounded-xl flex flex-col md:flex-row items-stretch md:items-center gap-4 transition hover:border-emerald-500/30"
                  >
                    <div className="flex items-center gap-2 shrink-0 md:w-28">
                      <span className="w-6 h-6 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs font-extrabold">
                        {idx + 1}
                      </span>
                      <span className="text-sm font-normal text-text-muted">Target Pair</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                      <div>
                        <label className="block text-xs font-normal text-text-muted mb-1">
                          Provider (CSP)
                        </label>
                        <select
                          value={pair.csp}
                          onChange={(e) => onPairCspChange(idx, e.target.value)}
                          className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-3 py-2.5 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                        >
                          {tumblebugProviders.map((csp) => (
                            <option key={csp} value={csp}>
                              {formatPrettyCspName(csp)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-normal text-text-muted mb-1">
                          Region
                        </label>
                        <select
                          value={selectedRegionValue}
                          onChange={(e) => onPairRegionChange(idx, pair.csp, e.target.value)}
                          className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-3 py-2.5 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                        >
                          {sortedRegions.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name} ({r.id})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {recommendationMode === 'multi' && (targetPairs || []).length > 2 && (
                      <button
                        type="button"
                        onClick={() => onRemoveTargetPair(idx)}
                        className="p-2 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-xl transition cursor-pointer self-end md:self-center"
                        title="Remove target pair"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <div className="flex justify-start">
              <button
                type="button"
                onClick={onRecommend}
                disabled={
                  isRecommending ||
                  tunedNodes.length === 0 ||
                  (recommendationMode === 'multi' && (targetPairs || []).length < 2) ||
                  (hasDuplicatePairs && (targetPairs || []).length > 1)
                }
                className="px-6 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 disabled:opacity-50 text-slate-950 font-extrabold rounded-xl text-sm transition shadow-lg shadow-emerald-500/10 flex items-center justify-center space-x-2 cursor-pointer"
              >
                {isRecommending ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Recommending...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {recommendationMode === 'multi'
                        ? (targetPairs || []).length < 2
                          ? 'Select at least 2 Target Pairs to Compare'
                          : `Recommend Cross-CSP Target Infrastructure (${(targetPairs || []).length} Pairs)`
                        : `Recommend Target Cloud Infrastructure (${recommendationLimit} Candidates)`}
                    </span>
                  </>
                )}
              </button>
            </div>

            {isRecommending && recommendationProgress && (
              <div className="bg-bg-panel border border-emerald-500/30 rounded-2xl p-5 space-y-3 max-w-4xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Loader2 className="w-5 h-5 text-emerald-500 animate-spin shrink-0" />
                    <span className="text-sm font-extrabold text-text-main">
                      {recommendPhaseText}
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-sm font-extrabold text-emerald-600 dark:text-emerald-400 uppercase">
                    {recommendationProgress.status || 'Handling'}
                  </span>
                </div>

                <div className="w-full h-2 rounded-full bg-bg-input overflow-hidden border border-border-main/60">
                  <div className="h-full w-full bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 animate-pulse rounded-full" />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div>
                    <div className="text-sm font-normal text-text-muted">Nodes</div>
                    <div className="text-sm font-extrabold text-text-main">
                      {recommendationProgress.totalNodes.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm font-normal text-text-muted">API Calls Completed</div>
                    <div className="text-sm font-extrabold text-text-main">
                      {recommendationProgress.subRequestSummary?.success ?? 0}
                      {(recommendationProgress.subRequestSummary?.handling ?? 0) > 0
                        ? ` (+${recommendationProgress.subRequestSummary?.handling} active)`
                        : ''}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm font-normal text-text-muted">Elapsed Time</div>
                    <div className="text-sm font-extrabold text-text-main">
                      {recommendElapsedSec}s
                    </div>
                  </div>
                  <div>
                    <div className="text-sm font-normal text-text-muted">Request ID</div>
                    <div
                      className="text-sm font-extrabold text-text-main font-mono truncate"
                      title={recommendationProgress.reqId || 'Pending'}
                    >
                      {recommendationProgress.reqId || 'Pending...'}
                    </div>
                  </div>
                </div>

                {recommendationProgress.subRequestSummary?.currentAction && (
                  <div className="pt-2 border-t border-border-main/30 flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-normal text-text-muted">Active Call:</span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                      {recommendationProgress.subRequestSummary.currentAction}
                    </span>
                  </div>
                )}
              </div>
            )}

            {!isRecommending && recommendationError && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 flex items-start justify-between gap-3 max-w-4xl">
                <div className="flex items-start gap-2.5 text-sm">
                  <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-extrabold text-red-600 dark:text-red-400">
                      Recommendation Failed
                    </div>
                    <div className="font-normal text-text-main mt-0.5">{recommendationError}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClearRecommendationError}
                  className="p-1 text-text-muted hover:text-text-main rounded-lg transition cursor-pointer shrink-0"
                  title="Dismiss error"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="max-w-2xl space-y-3">
          <label className="block text-sm font-normal text-text-muted">
            Target Cloud Infrastructure Model
          </label>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={pendingCloudModelId}
              onChange={(e) => onSelectCloudModelId(e.target.value)}
              className="flex-1 min-w-[260px] bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-3 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="">-- Choose Target Cloud Model --</option>
              {userTargetModels.length > 0 && (
                <optgroup label="Target Models">
                  {userTargetModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {formatTargetOptionText(m, m.cloudInfraModel?.targetCloud?.csp)}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Sample Models">
                {sampleTargetModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {formatTargetOptionText(m, m.cloudInfraModel?.targetCloud?.csp)}
                  </option>
                ))}
              </optgroup>
            </select>
            {pendingCloudModel &&
              (() => {
                const badge = getStageBadgeMeta(
                  resolveModelStageKind(pendingCloudModel, 'target')
                );
                return (
                  <span
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border shrink-0 ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                );
              })()}
          </div>

          {pendingCloudModel && (
            <div className="text-xs bg-bg-input/50 border border-border-main/50 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <span className="font-normal text-text-muted">Cloud: </span>
                <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                  {(pendingCloudModel.cloudInfraModel?.targetCloud?.csp || 'CLOUD').toUpperCase()} (
                  {pendingCloudModel.cloudInfraModel?.targetCloud?.region || '-'})
                </span>
              </span>
              <span>
                <span className="font-normal text-text-muted">Node Groups: </span>
                <span className="font-extrabold text-text-main">
                  {pendingCloudModel.cloudInfraModel?.targetInfra?.nodeGroups?.length || 0}
                </span>
              </span>
              {pendingCloudModel.description && (
                <span className="truncate max-w-md">
                  <span className="font-normal text-text-muted">Info: </span>
                  <span className="font-extrabold text-text-main">
                    {pendingCloudModel.description}
                  </span>
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={onLoadDesign}
              disabled={!pendingCloudModel}
              className={`px-5 py-2.5 rounded-xl text-sm font-extrabold flex items-center gap-2 transition cursor-pointer ${
                !pendingCloudModel
                  ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed'
                  : isTargetAlreadyLoaded
                    ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                    : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 shadow-md shadow-emerald-500/25'
              }`}
            >
              {isTargetAlreadyLoaded ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Model Loaded</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>Load Model</span>
                </>
              )}
            </button>
            {pendingCloudModel && !isBuiltInSampleModel(pendingCloudModel) && (
              <button
                type="button"
                onClick={onDeleteDesign}
                className="px-5 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 rounded-xl text-sm font-extrabold flex items-center gap-2 transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete Model</span>
              </button>
            )}
            {userTargetModels.length > 0 && (
              <button
                type="button"
                onClick={onClearAllCustomDesigns}
                className="px-5 py-2.5 rounded-xl text-sm font-extrabold flex items-center gap-2 transition cursor-pointer bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete All Custom Models</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
