'use client';

import React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Database,
  RefreshCw,
  Save,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  StorageSourceModelEnvelope,
  StorageTargetModelEnvelope,
} from '@/api/client';
import { ActiveModelBanner } from '../../common/ActiveModelBanner';
import {
  buildDefaultModelName,
  cleanModelDisplayName,
  formatSourceOptionText,
  formatTargetOptionText,
  getStageBadgeMeta,
  isBuiltInSampleModel,
  resolveModelStageKind,
} from '../../../utils/modelFormat';
import { CorsRuleEditorSection } from './CorsRuleEditorSection';
import {
  CorsRuleCallbacks,
  CspOption,
  CspSupportEntry,
  ObjectStorageRecommendationResult,
  SourceBucket,
  TargetStorageItem,
} from './storageTypes';
import { ensureCorsRuleExists, getCspSupport } from './storageUtils';

interface TargetStorageOptimizerStepProps {
  step1SubTab: 'generate' | 'load';
  pendingOptSourceModelId: string;
  pendingOptSourceModel: StorageSourceModelEnvelope | null;
  loadedOptSourceModel: StorageSourceModelEnvelope | null;
  loadedSourceModel: StorageSourceModelEnvelope | null;
  optDraftModels: StorageSourceModelEnvelope[];
  userPlanningModels: StorageSourceModelEnvelope[];
  userSourceModels: StorageSourceModelEnvelope[];
  sampleSourceModels: StorageSourceModelEnvelope[];
  pendingTargetModelId: string;
  pendingTargetModel: StorageTargetModelEnvelope | null;
  loadedTargetModel: StorageTargetModelEnvelope | null;
  userTargetModels: StorageTargetModelEnvelope[];
  sampleTargetModels: StorageTargetModelEnvelope[];
  isTargetPendingAlreadyLoaded: boolean;
  hasTargetUnsavedChanges: boolean;
  desiredCsp: string;
  desiredRegion: string;
  cspOptions: CspOption[];
  regionOptions: CspOption[];
  cspSupportMap: Record<string, CspSupportEntry>;
  isRecommending: boolean;
  recommendationResult: ObjectStorageRecommendationResult | null;
  isTargetJsonOpen: boolean;
  sourceBuckets: SourceBucket[];
  excludedBucketNames: string[];
  activeTargetStoragesPayload: TargetStorageItem[];
  corsCallbacks: CorsRuleCallbacks;
  onStep1SubTabChange: (tab: 'generate' | 'load') => void;
  onPendingOptSourceModelChange: (id: string) => void;
  onPendingTargetModelChange: (id: string) => void;
  onDesiredCspChange: (csp: string) => void;
  onDesiredRegionChange: (region: string) => void;
  onGenerateRecommendation: () => void;
  onLoadTargetModel: () => void;
  onOpenDeleteTargetModal: (model: StorageTargetModelEnvelope) => void;
  onToggleTargetJson: () => void;
  onCopyJson: (text: string) => void;
  onToggleExcludeBucket: (bucketName: string) => void;
  onUpdateTargetBucketName: (idx: number, value: string) => void;
  onUpdateTargetBucketPolicy: (
    idx: number,
    patch: Partial<Pick<SourceBucket, 'versioningEnabled' | 'corsEnabled'>>
  ) => void;
  onBackToRefine: () => void;
  onOpenSaveTargetModal: () => void;
  onProceedToProvision: () => void;
}

export const TargetStorageOptimizerStep: React.FC<TargetStorageOptimizerStepProps> = ({
  step1SubTab,
  pendingOptSourceModelId,
  pendingOptSourceModel,
  loadedOptSourceModel,
  loadedSourceModel,
  optDraftModels,
  userPlanningModels,
  userSourceModels,
  sampleSourceModels,
  pendingTargetModelId,
  pendingTargetModel,
  loadedTargetModel,
  userTargetModels,
  sampleTargetModels,
  isTargetPendingAlreadyLoaded,
  hasTargetUnsavedChanges,
  desiredCsp,
  desiredRegion,
  cspOptions,
  regionOptions,
  cspSupportMap,
  isRecommending,
  recommendationResult,
  isTargetJsonOpen,
  sourceBuckets,
  excludedBucketNames,
  activeTargetStoragesPayload,
  corsCallbacks,
  onStep1SubTabChange,
  onPendingOptSourceModelChange,
  onPendingTargetModelChange,
  onDesiredCspChange,
  onDesiredRegionChange,
  onGenerateRecommendation,
  onLoadTargetModel,
  onOpenDeleteTargetModal,
  onToggleTargetJson,
  onCopyJson,
  onToggleExcludeBucket,
  onUpdateTargetBucketName,
  onUpdateTargetBucketPolicy,
  onBackToRefine,
  onOpenSaveTargetModal,
  onProceedToProvision,
}) => {
  const cspSupport = getCspSupport(cspSupportMap, desiredCsp);
  const targetJsonText = recommendationResult
    ? JSON.stringify(
        {
          ...recommendationResult,
          targetCloud: { csp: desiredCsp, region: desiredRegion },
          targetObjectStorages: activeTargetStoragesPayload,
        },
        null,
        2
      )
    : '';

  return (
    <div className="space-y-6 font-sans">
      <div className="glass-panel px-6 py-4.5 rounded-2xl border border-border-main flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-2 shrink-0">
          <Compass className="w-5 h-5 text-emerald-500" />
          <h2 className="text-base font-extrabold text-text-main tracking-tight">
            Target Cloud Optimization
          </h2>
        </div>
        <span className="text-sm text-text-muted">
          Generate optimized target cloud recommendations, compare multi-CSP specs &amp; cost estimates, and customize target cloud models.
        </span>
      </div>

      <div className="glass-panel p-6 rounded-2xl space-y-6 border border-border-main/60 shadow-sm">
        <div className="flex items-center space-x-2.5 border-b border-border-main/40 pb-3">
          <div
            className={`w-6 h-6 rounded-full flex items-center justify-center font-extrabold text-xs shrink-0 ${
              (step1SubTab === 'generate' ? Boolean(pendingOptSourceModel) : Boolean(loadedTargetModel))
                ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/40'
                : 'bg-emerald-500 text-slate-950'
            }`}
          >
            {(step1SubTab === 'generate' ? Boolean(pendingOptSourceModel) : Boolean(loadedTargetModel)) ? (
              <Check className="w-3.5 h-3.5 text-emerald-500 font-bold" />
            ) : (
              '1'
            )}
          </div>
          <h3 className="text-base font-extrabold text-text-main">
            Step 1: Target Cloud &amp; Model Selection
          </h3>
        </div>

        <div className="flex items-center space-x-8 border-b border-border-main/40 text-sm font-extrabold pt-1">
          <button
            type="button"
            onClick={() => onStep1SubTabChange('generate')}
            className={`pb-3 transition relative cursor-pointer ${
              step1SubTab === 'generate'
                ? 'text-emerald-600 dark:text-emerald-400 border-b-2 border-emerald-500'
                : 'text-text-muted hover:text-text-main font-bold'
            }`}
          >
            Generate New Recommendation
          </button>

          <button
            type="button"
            onClick={() => onStep1SubTabChange('load')}
            className={`pb-3 transition relative cursor-pointer ${
              step1SubTab === 'load'
                ? 'text-emerald-600 dark:text-emerald-400 border-b-2 border-emerald-500'
                : 'text-text-muted hover:text-text-main font-bold'
            }`}
          >
            Load Saved Target Object Storage Model
          </button>
        </div>

        {step1SubTab === 'generate' && (
          <div className="space-y-5 pt-2 max-w-xl">
            <div className="space-y-2.5">
              <label className="text-sm font-normal text-text-muted block">
                Source or Planning Object Storage Model
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={pendingOptSourceModelId}
                  onChange={(e) => onPendingOptSourceModelChange(e.target.value)}
                  className="flex-1 min-w-[260px] px-4 py-2.5 bg-bg-input border border-border-main rounded-xl text-text-main font-extrabold text-sm focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                  {optDraftModels.length > 0 && (
                    <optgroup label="Draft Model">
                      {optDraftModels.map((m) => (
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
                {pendingOptSourceModel && (() => {
                  const badge = getStageBadgeMeta(
                    resolveModelStageKind(pendingOptSourceModel, 'source')
                  );
                  return (
                    <span className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border shrink-0 ${badge.className}`}>
                      {badge.label}
                    </span>
                  );
                })()}
              </div>

              {pendingOptSourceModel && (
                <div className="text-xs bg-bg-input/50 border border-border-main/50 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    <span className="font-normal text-text-muted">Buckets: </span>
                    <span className="font-extrabold text-text-main">
                      {pendingOptSourceModel.sourceObjectStorages?.length || 0}
                    </span>
                  </span>
                  {pendingOptSourceModel.description && (
                    <span className="truncate max-w-md">
                      <span className="font-normal text-text-muted">Info: </span>
                      <span className="font-extrabold text-text-main">
                        {pendingOptSourceModel.description}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="space-y-2">
                <label className="text-sm font-normal text-text-muted block">Desired CSP</label>
                <select
                  value={desiredCsp}
                  onChange={(e) => onDesiredCspChange(e.target.value)}
                  className="w-full px-4 py-2.5 bg-bg-input border border-border-main rounded-xl text-text-main font-extrabold text-sm focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                  {cspOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-normal text-text-muted block">Desired Region</label>
                <select
                  value={desiredRegion}
                  onChange={(e) => onDesiredRegionChange(e.target.value)}
                  className="w-full px-4 py-2.5 bg-bg-input border border-border-main rounded-xl text-text-main font-extrabold font-mono text-sm focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                  {regionOptions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onGenerateRecommendation}
                disabled={
                  isRecommending ||
                  !pendingOptSourceModel ||
                  (pendingOptSourceModel.sourceObjectStorages?.length || 0) === 0
                }
                className={`px-5 py-2.5 rounded-xl font-extrabold text-xs sm:text-sm flex items-center space-x-2 transition-all ${
                  !pendingOptSourceModel ||
                  (pendingOptSourceModel.sourceObjectStorages?.length || 0) === 0
                    ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed opacity-60'
                    : 'bg-gradient-to-r from-emerald-400 via-teal-400 to-teal-500 hover:from-emerald-500 hover:to-teal-600 text-slate-950 cursor-pointer shadow-lg shadow-emerald-500/20'
                }`}
              >
                {isRecommending ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles
                    className={`w-4 h-4 ${
                      !pendingOptSourceModel ||
                      (pendingOptSourceModel.sourceObjectStorages?.length || 0) === 0
                        ? 'text-text-muted'
                        : 'text-slate-950'
                    }`}
                  />
                )}
                <span>Recommend Target Cloud Object Storage</span>
              </button>
            </div>
          </div>
        )}

        {step1SubTab === 'load' && (
          <div className="space-y-4 pt-2 max-w-xl">
            <div className="space-y-2.5">
              <label className="text-sm font-normal text-text-muted block">
                Saved Target Object Storage Model
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={pendingTargetModelId}
                  onChange={(e) => onPendingTargetModelChange(e.target.value)}
                  className="flex-1 min-w-[260px] px-4 py-2.5 bg-bg-input border border-border-main rounded-xl text-text-main font-extrabold text-sm focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                  {userTargetModels.length > 0 && (
                    <optgroup label="Target Models">
                      {userTargetModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {formatTargetOptionText(m, m.csp)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Sample Models">
                    {sampleTargetModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatTargetOptionText(m, m.csp)}
                      </option>
                    ))}
                  </optgroup>
                </select>
                {pendingTargetModel && (() => {
                  const badge = getStageBadgeMeta(
                    resolveModelStageKind(pendingTargetModel, 'target')
                  );
                  return (
                    <span className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border shrink-0 ${badge.className}`}>
                      {badge.label}
                    </span>
                  );
                })()}
              </div>

              {pendingTargetModel && (
                <div className="text-xs bg-bg-input/50 border border-border-main/50 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    <span className="font-normal text-text-muted">CSP / Region: </span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                      {(pendingTargetModel.csp || 'aws').toUpperCase()} (
                      {pendingTargetModel.region || 'ap-northeast-2'})
                    </span>
                  </span>
                  <span>
                    <span className="font-normal text-text-muted">Buckets: </span>
                    <span className="font-extrabold text-text-main">
                      {pendingTargetModel.targetObjectStorages?.length || 0}
                    </span>
                  </span>
                  {pendingTargetModel.description && (
                    <span className="truncate max-w-md">
                      <span className="font-normal text-text-muted">Info: </span>
                      <span className="font-extrabold text-text-main">
                        {pendingTargetModel.description}
                      </span>
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onLoadTargetModel}
                  disabled={!pendingTargetModel}
                  className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                    !pendingTargetModel
                      ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed'
                      : isTargetPendingAlreadyLoaded
                        ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                        : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 shadow-md shadow-emerald-500/20'
                  }`}
                >
                  {isTargetPendingAlreadyLoaded ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Model Loaded</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Load Model</span>
                    </>
                  )}
                </button>

                {pendingTargetModel && !isBuiltInSampleModel(pendingTargetModel) && (
                  <button
                    type="button"
                    onClick={() => onOpenDeleteTargetModal(pendingTargetModel)}
                    className="px-4 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Model</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="glass-panel p-6 rounded-2xl space-y-6 border border-border-main/60 shadow-sm mt-6">
        <div className="flex items-center justify-between border-b border-border-main/40 pb-3 gap-2">
          <div className="flex items-center space-x-2.5">
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center font-extrabold text-xs shrink-0 ${
                recommendationResult
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'bg-emerald-500/20 text-emerald-500/60 border border-emerald-500/30'
              }`}
            >
              2
            </div>
            <h3
              className={`text-base font-extrabold ${
                recommendationResult ? 'text-text-main' : 'text-text-muted/70'
              }`}
            >
              Step 2: Recommended Target Object Storage Review and Editing
            </h3>
          </div>

          {recommendationResult && (
            <button
              type="button"
              onClick={onToggleTargetJson}
              className="px-3 py-1.5 bg-bg-panel border border-emerald-500/40 hover:bg-emerald-500/10 hover:border-emerald-500/30 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center text-emerald-600 dark:text-emerald-400 shrink-0"
            >
              <Copy className="w-3.5 h-3.5 mr-1" />
              <span>{isTargetJsonOpen ? 'Hide JSON' : 'JSON View'}</span>
            </button>
          )}
        </div>

        {!recommendationResult ? (
          <div className="py-12 text-center text-sm font-medium text-text-muted/60 italic">
            No target model loaded or generated yet. Load a source model and run recommendation, or load a saved target model above.
          </div>
        ) : (
          <div className="space-y-6 animate-fade-in">
            <ActiveModelBanner
              mode={loadedTargetModel ? 'loaded' : 'draft'}
              name={
                loadedTargetModel?.name ||
                buildDefaultModelName(
                  'target',
                  loadedOptSourceModel?.name || loadedSourceModel?.name || 'storage',
                  desiredCsp
                )
              }
              version={loadedTargetModel?.version}
              stageKind={
                loadedTargetModel ? resolveModelStageKind(loadedTargetModel, 'target') : 'draft'
              }
              hasUnsavedChanges={hasTargetUnsavedChanges}
              updatedTime={loadedTargetModel?.updatedTime}
              metrics={[
                { label: 'CSP', value: `${desiredCsp.toUpperCase()} (${desiredRegion})`, tone: 'emerald' },
                {
                  label: 'Buckets',
                  value: String(
                    sourceBuckets.filter((b) => !excludedBucketNames.includes(b.bucketName)).length
                  ),
                },
              ]}
            />

            {isTargetJsonOpen && (
              <div className="space-y-3 animate-fade-in">
                <div className="flex justify-between items-center bg-bg-input px-3.5 py-2 rounded-xl border border-border-main/50">
                  <span className="text-xs text-text-muted font-mono">
                    {cleanModelDisplayName(loadedTargetModel?.name, `${desiredCsp}-target-storage`)}.json
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopyJson(targetJsonText)}
                    className="px-3 py-1 bg-bg-panel border border-emerald-500/40 hover:bg-emerald-500/10 hover:border-emerald-500/30 rounded-lg text-xs font-extrabold transition flex items-center cursor-pointer text-emerald-600 dark:text-emerald-400"
                  >
                    <Copy className="w-3.5 h-3.5 mr-1" /> Copy JSON
                  </button>
                </div>
                <pre className="font-mono text-xs text-slate-800 dark:text-emerald-300 bg-bg-panel p-4 rounded-xl border border-border-main max-h-[360px] overflow-y-auto leading-relaxed select-text">
                  {targetJsonText}
                </pre>
              </div>
            )}

            <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl space-y-2 text-xs">
              <div className="font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>Target Object Storage Specification Ready</span>
              </div>
              <div className="text-xs text-text-muted">{recommendationResult.description}</div>
              <div className="pt-2 border-t border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 flex items-start space-x-1.5 font-medium">
                <AlertCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  <strong>CB-managed UID 안내:</strong> 클라우드 Bucket Name은 Cloud-Barista 내부에서 고유한 <strong>CB-managed UID</strong>로 자동 할당 및 관리됩니다. 사용자 지정 식별을 위해 UI에서는 <strong>Object Storage Name</strong>으로 표기합니다.
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                Recommended Target Object Storage Summary
              </h4>
              <div className="p-5 bg-bg-panel border border-border-main rounded-2xl grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                <div>
                  <span className="text-text-muted font-normal block mb-1">
                    Target CSP &amp; Region
                  </span>
                  <span className="font-extrabold text-sm text-emerald-600 dark:text-emerald-400 uppercase font-mono">
                    {desiredCsp.toUpperCase()} ({desiredRegion})
                  </span>
                </div>

                <div>
                  <span className="text-text-muted font-normal block mb-1">Storage Buckets</span>
                  <span className="font-extrabold text-sm text-text-main">
                    {sourceBuckets.filter((b) => !excludedBucketNames.includes(b.bucketName)).length}{' '}
                    Bucket(s)
                  </span>
                </div>

                <div>
                  <span className="text-text-muted font-normal block mb-1 text-xs">
                    Configured Policies
                  </span>
                  <span className="font-extrabold text-sm text-text-main">
                    Versioning / CORS Rules
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-5 pt-2 border-t border-border-main/40">
              <div>
                <h4 className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center space-x-2">
                  <Sliders className="w-4 h-4 text-emerald-500" />
                  <span>Review and Editing</span>
                </h4>
                <p className="text-xs text-text-muted italic pt-0.5">
                  * Modifying target resource values updates the target object storage model in real-time
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {sourceBuckets.map((b, i) => {
                  if (excludedBucketNames.includes(b.bucketName)) return null;
                  const corsRule = ensureCorsRuleExists(b);
                  const currentTargetName =
                    b.targetBucketName !== undefined ? b.targetBucketName : b.bucketName;

                  return (
                    <div
                      key={i}
                      className="p-5 bg-bg-panel border border-border-main/80 rounded-2xl space-y-4 hover:border-emerald-500/40 transition shadow-sm"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border-main/40 pb-3 gap-2">
                        <div className="flex items-center space-x-3">
                          <Database className="w-4.5 h-4.5 text-emerald-500" />
                          <span className="font-extrabold text-sm text-text-main">
                            Object Storage #{i + 1}
                          </span>
                          <span className="text-xs text-text-muted font-normal">
                            (Source:{' '}
                            <span className="font-extrabold text-text-main font-mono">
                              {b.bucketName}
                            </span>
                            )
                          </span>
                        </div>

                        <div className="flex items-center space-x-2">
                          <span className="px-2.5 py-0.5 rounded text-xs font-mono font-bold bg-emerald-500/20 text-emerald-400 uppercase shrink-0">
                            {desiredCsp.toUpperCase()} ({desiredRegion})
                          </span>

                          <button
                            type="button"
                            onClick={() => onToggleExcludeBucket(b.bucketName)}
                            className="px-2.5 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-500 dark:text-red-400 border border-red-500/30 rounded-lg text-xs font-extrabold transition flex items-center space-x-1 cursor-pointer"
                            title="Exclude this storage from Target Model"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Exclude</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                        <div className="space-y-1.5 md:col-span-1">
                          <label className="text-text-muted font-normal block text-sm">
                            Object Storage Name
                          </label>
                          <input
                            type="text"
                            value={currentTargetName}
                            onChange={(e) => onUpdateTargetBucketName(i, e.target.value)}
                            className="w-full px-3 py-2 bg-bg-input border border-border-main rounded-xl text-text-main font-extrabold font-mono text-xs focus:outline-none focus:border-emerald-500"
                            placeholder="e.g. target-storage-01"
                          />
                          <span className="text-xs text-text-muted font-normal block pt-0.5">
                            * Note: A unique{' '}
                            <span className="font-bold text-text-main">CB-managed UID</span> is
                            automatically assigned to the target bucket upon creation.
                          </span>
                        </div>

                        <div className="md:col-span-2 space-y-1.5">
                          <label className="text-text-muted font-normal block">
                            Target Bucket Policies
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-2 gap-3">
                            <label
                              title={
                                !cspSupport.versioning
                                  ? `Versioning is not supported by ${desiredCsp.toUpperCase()}`
                                  : ''
                              }
                              className={`flex items-center space-x-2 p-2.5 rounded-xl border transition ${
                                !cspSupport.versioning
                                  ? 'bg-bg-input/30 border-border-main/20 text-text-muted/50 cursor-not-allowed opacity-50'
                                  : 'bg-bg-input/60 border-border-main/40 cursor-pointer hover:border-emerald-500/50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={!cspSupport.versioning}
                                checked={cspSupport.versioning && b.versioningEnabled}
                                onChange={(e) => {
                                  if (!cspSupport.versioning) return;
                                  onUpdateTargetBucketPolicy(i, {
                                    versioningEnabled: e.target.checked,
                                  });
                                }}
                                className="accent-emerald-500 cursor-pointer w-4 h-4 disabled:cursor-not-allowed"
                              />
                              <div className="flex flex-col">
                                <span className="font-extrabold text-text-main">Versioning</span>
                                {!cspSupport.versioning && (
                                  <span className="text-xs font-bold text-red-500 dark:text-red-400">
                                    N/A ({desiredCsp.toUpperCase()})
                                  </span>
                                )}
                              </div>
                            </label>

                            <label
                              title={
                                !cspSupport.cors
                                  ? `CORS Rules are not supported by ${desiredCsp.toUpperCase()}`
                                  : ''
                              }
                              className={`flex items-center space-x-2 p-2.5 rounded-xl border transition ${
                                !cspSupport.cors
                                  ? 'bg-bg-input/30 border-border-main/20 text-text-muted/50 cursor-not-allowed opacity-50'
                                  : 'bg-bg-input/60 border-border-main/40 cursor-pointer hover:border-emerald-500/50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={!cspSupport.cors}
                                checked={cspSupport.cors && b.corsEnabled}
                                onChange={(e) => {
                                  if (!cspSupport.cors) return;
                                  onUpdateTargetBucketPolicy(i, {
                                    corsEnabled: e.target.checked,
                                  });
                                }}
                                className="accent-emerald-500 cursor-pointer w-4 h-4 disabled:cursor-not-allowed"
                              />
                              <div className="flex flex-col">
                                <span className="font-extrabold text-text-main">CORS Rules</span>
                                {!cspSupport.cors && (
                                  <span className="text-xs font-bold text-red-500 dark:text-red-400">
                                    N/A ({desiredCsp.toUpperCase()})
                                  </span>
                                )}
                              </div>
                            </label>
                          </div>
                        </div>
                      </div>

                      {b.corsEnabled && (
                        <CorsRuleEditorSection
                          bucketIndex={i}
                          titleBucketName={currentTargetName}
                          corsRule={corsRule}
                          callbacks={corsCallbacks}
                        />
                      )}

                      <div className="pt-2 border-t border-border-main/30 text-xs text-text-muted italic flex items-center justify-between">
                        <span>
                          * Note: Cloud-Barista generates a unique UID for each target bucket (e.g.,{' '}
                          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {currentTargetName}-uid-{i + 1}
                          </span>
                          ) to guarantee global cloud uniqueness across CSPs.
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {excludedBucketNames.length > 0 && (
                <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-red-400 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4" />
                      Excluded Object Storages ({excludedBucketNames.length})
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {excludedBucketNames.map((name) => (
                      <span
                        key={name}
                        className="inline-flex items-center gap-1.5 px-3 py-1 bg-bg-panel border border-red-500/40 rounded-xl text-xs font-mono text-text-main font-bold"
                      >
                        <span>{name}</span>
                        <button
                          type="button"
                          onClick={() => onToggleExcludeBucket(name)}
                          className="text-emerald-500 hover:text-emerald-400 font-extrabold cursor-pointer text-xs"
                          title="Restore to Target Model"
                        >
                          + Include Back
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-border-main/50">
          <button
            type="button"
            onClick={onBackToRefine}
            className="w-full sm:w-auto px-4 py-2.5 bg-bg-input hover:bg-bg-main border border-border-main text-text-main font-extrabold text-xs rounded-xl transition flex items-center justify-center space-x-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to 2. Refinement</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onOpenSaveTargetModal}
              disabled={!recommendationResult}
              className={`w-full sm:w-auto px-5 py-2.5 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all shrink-0 ${
                !recommendationResult
                  ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed opacity-60'
                  : 'bg-gradient-to-r from-emerald-400 via-teal-400 to-teal-500 hover:from-emerald-500 hover:to-teal-600 text-slate-950 cursor-pointer shadow-md shadow-emerald-500/20'
              }`}
            >
              <Save
                className={`w-3.5 h-3.5 ${!recommendationResult ? 'text-text-muted' : 'text-slate-950'}`}
              />
              <span>Save Target Model</span>
            </button>

            <button
              type="button"
              onClick={onProceedToProvision}
              disabled={!recommendationResult}
              className={`w-full sm:w-auto px-6 py-2.5 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 transition-all ${
                !recommendationResult
                  ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed opacity-60'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-lg shadow-emerald-500/20'
              }`}
            >
              <span>Next: Proceed to 4. Migration Execution</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
