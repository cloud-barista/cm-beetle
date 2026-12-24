'use client';

import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Database,
  Folder,
  RefreshCw,
  Save,
  Sliders,
  Trash2,
} from 'lucide-react';
import { StorageSourceModelEnvelope } from '@/api/client';
import { ActiveModelBanner } from '../../common/ActiveModelBanner';
import { ObjectDirectoryTree } from '../ObjectDirectoryTree';
import {
  cleanModelDisplayName,
  formatSourceOptionText,
  getStageBadgeMeta,
  isBuiltInSampleModel,
  resolveModelStageKind,
} from '../../../utils/modelFormat';
import { CorsRuleEditorSection } from './CorsRuleEditorSection';
import { CorsRuleCallbacks, SourceBucket } from './storageTypes';
import { DEFAULT_SAMPLE_OBJECTS, ensureCorsRuleExists, formatBytes } from './storageUtils';

interface SourceStorageRefinementStepProps {
  scanCsp: string;
  scanRegion: string;
  activeRefineStep: number;
  isModelLoaded: boolean;
  isRefinePendingAlreadyLoaded: boolean;
  hasRefineUnsavedChanges: boolean;
  pendingSourceModelId: string;
  pendingSourceModel: StorageSourceModelEnvelope | null;
  loadedSourceModel: StorageSourceModelEnvelope | null;
  refineDraftModels: StorageSourceModelEnvelope[];
  userPlanningModels: StorageSourceModelEnvelope[];
  userSourceModels: StorageSourceModelEnvelope[];
  sampleSourceModels: StorageSourceModelEnvelope[];
  sourceBuckets: SourceBucket[];
  selectedBucketIndex: number;
  excludedBucketNames: string[];
  isRefineJsonOpen: boolean;
  corsCallbacks: CorsRuleCallbacks;
  onPendingSourceModelChange: (id: string) => void;
  onLoadRefineModel: () => void;
  onOpenDeleteSourceModal: (model: StorageSourceModelEnvelope) => void;
  onToggleRefineJson: () => void;
  onSelectBucketIndex: (idx: number) => void;
  onToggleExcludeBucket: (bucketName: string) => void;
  onUpdateBucketPolicy: (
    idx: number,
    patch: Partial<Pick<SourceBucket, 'versioningEnabled' | 'encryptionEnabled' | 'isPublic' | 'corsEnabled'>>
  ) => void;
  onCopyJson: (text: string) => void;
  onBackToSource: () => void;
  onOpenSavePlanningModal: () => void;
  onProceedToOptimize: () => void;
}

export const SourceStorageRefinementStep: React.FC<SourceStorageRefinementStepProps> = ({
  scanCsp,
  scanRegion,
  activeRefineStep,
  isModelLoaded,
  isRefinePendingAlreadyLoaded,
  hasRefineUnsavedChanges,
  pendingSourceModelId,
  pendingSourceModel,
  loadedSourceModel,
  refineDraftModels,
  userPlanningModels,
  userSourceModels,
  sampleSourceModels,
  sourceBuckets,
  selectedBucketIndex,
  excludedBucketNames,
  isRefineJsonOpen,
  corsCallbacks,
  onPendingSourceModelChange,
  onLoadRefineModel,
  onOpenDeleteSourceModal,
  onToggleRefineJson,
  onSelectBucketIndex,
  onToggleExcludeBucket,
  onUpdateBucketPolicy,
  onCopyJson,
  onBackToSource,
  onOpenSavePlanningModal,
  onProceedToOptimize,
}) => {
  const activeJsonText = JSON.stringify(
    {
      sourceCloud: loadedSourceModel?.sourceCloud || { csp: scanCsp, region: scanRegion },
      sourceObjectStorages: sourceBuckets.filter((b) => !excludedBucketNames.includes(b.bucketName)),
    },
    null,
    2
  );

  return (
    <div className="space-y-6">
      <div className="glass-panel px-6 py-4.5 rounded-2xl border border-border-main flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-2 shrink-0">
          <Sliders className="w-5 h-5 text-emerald-500" />
          <h2 className="text-base font-extrabold text-text-main tracking-tight">
            Source Object Storage Refinement
          </h2>
        </div>
        <span className="text-sm text-text-muted">
          Review &amp; refine extracted source metadata, adjust bucket specifications, configure CORS rules, and save planning models.
        </span>
      </div>

      <div
        className={`glass-panel p-6 rounded-2xl transition-all duration-300 ${
          activeRefineStep >= 1 ? 'opacity-100' : 'opacity-40 pointer-events-none'
        }`}
      >
        <div className="flex items-center space-x-3 mb-4 border-b border-border-main/40 pb-3">
          <span
            className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-extrabold ${
              isModelLoaded
                ? 'bg-green-500/20 text-green-600 dark:text-green-400 border border-green-500/30'
                : 'bg-emerald-500 text-slate-950'
            }`}
          >
            {isModelLoaded ? '✓' : '1'}
          </span>
          <h3 className="text-base font-extrabold text-text-main">
            Step 1: Source Object Storage Model Selection
          </h3>
        </div>
        <div className="space-y-3 max-w-xl">
          <label className="block text-sm font-normal text-text-muted">
            Choose Source or Planning Model
          </label>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={pendingSourceModelId}
              onChange={(e) => onPendingSourceModelChange(e.target.value)}
              className="flex-1 min-w-[260px] bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
            >
              {refineDraftModels.length > 0 && (
                <optgroup label="Draft Model">
                  {refineDraftModels.map((m) => (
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
            {pendingSourceModel && (() => {
              const badge = getStageBadgeMeta(resolveModelStageKind(pendingSourceModel, 'source'));
              return (
                <span className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border shrink-0 ${badge.className}`}>
                  {badge.label}
                </span>
              );
            })()}
          </div>

          {pendingSourceModel && (
            <div className="text-xs bg-bg-input/50 border border-border-main/50 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <span className="font-normal text-text-muted">Buckets: </span>
                <span className="font-extrabold text-text-main">
                  {pendingSourceModel.sourceObjectStorages?.length || 0}
                </span>
              </span>
              {pendingSourceModel.sourceCloud?.csp && (
                <span>
                  <span className="font-normal text-text-muted">CSP: </span>
                  <span className="font-extrabold text-text-main">
                    {pendingSourceModel.sourceCloud.csp.toUpperCase()} ({pendingSourceModel.sourceCloud.region})
                  </span>
                </span>
              )}
              {pendingSourceModel.description && (
                <span className="truncate max-w-md">
                  <span className="font-normal text-text-muted">Info: </span>
                  <span className="font-extrabold text-text-main">{pendingSourceModel.description}</span>
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onLoadRefineModel}
              disabled={!pendingSourceModel}
              className={`px-5 py-2.5 rounded-xl text-sm font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                !pendingSourceModel
                  ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed'
                  : isRefinePendingAlreadyLoaded
                    ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                    : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 shadow-md shadow-emerald-500/25'
              }`}
            >
              {isRefinePendingAlreadyLoaded ? (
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
            {pendingSourceModel &&
              !isBuiltInSampleModel(pendingSourceModel) &&
              !pendingSourceModel.isDraft && (
                <button
                  type="button"
                  onClick={() => onOpenDeleteSourceModal(pendingSourceModel)}
                  className="px-5 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 rounded-xl text-sm font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Model</span>
                </button>
              )}
          </div>
        </div>
      </div>

      <div
        className={`glass-panel p-6 rounded-2xl transition-all duration-300 ${
          isModelLoaded ? 'opacity-100' : 'opacity-40 pointer-events-none'
        }`}
      >
        <div className="flex items-center justify-between mb-4 border-b border-border-main/40 pb-3">
          <div className="flex items-center space-x-3">
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-extrabold ${
                activeRefineStep > 2
                  ? 'bg-green-500/20 text-green-600 dark:text-green-400 border border-green-500/30'
                  : 'bg-emerald-500 text-slate-950'
              }`}
            >
              {activeRefineStep > 2 ? '✓' : '2'}
            </span>
            <h3 className="text-base font-extrabold text-text-main">
              Step 2: Planning Object Storage Specification &amp; Refinement
            </h3>
          </div>
          {isModelLoaded && (
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onToggleRefineJson}
                className="px-3 py-1.5 bg-bg-panel border border-emerald-500/40 hover:bg-emerald-500/10 hover:border-emerald-500/30 rounded-lg text-sm font-bold transition cursor-pointer flex items-center text-emerald-600 dark:text-emerald-400"
              >
                <Copy className="w-3.5 h-3.5 mr-1" />
                <span>{isRefineJsonOpen ? 'Hide JSON' : 'JSON View'}</span>
              </button>
            </div>
          )}
        </div>

        {isModelLoaded && loadedSourceModel && (
          <div className="mb-4">
            <ActiveModelBanner
              mode={loadedSourceModel.isDraft ? 'draft' : 'loaded'}
              name={loadedSourceModel.name}
              version={loadedSourceModel.isDraft ? undefined : loadedSourceModel.version}
              stageKind={resolveModelStageKind(loadedSourceModel, 'source')}
              hasUnsavedChanges={hasRefineUnsavedChanges || Boolean(loadedSourceModel.isDraft)}
              updatedTime={loadedSourceModel.updatedTime}
              metrics={[
                {
                  label: 'Buckets',
                  value: String(
                    sourceBuckets.filter((b) => !excludedBucketNames.includes(b.bucketName)).length
                  ),
                },
                ...(excludedBucketNames.length > 0
                  ? [{ label: 'Excluded', value: String(excludedBucketNames.length) }]
                  : []),
              ]}
            />
          </div>
        )}

        {isModelLoaded && (
          <div className="space-y-6">
            {isRefineJsonOpen && (
              <div className="space-y-3 animate-fade-in">
                <div className="flex justify-between items-center bg-bg-input px-3.5 py-2 rounded-xl border border-border-main/50">
                  <span className="text-sm text-text-muted font-mono">
                    {cleanModelDisplayName(loadedSourceModel?.name, 'source-object-storage')}.json
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopyJson(activeJsonText)}
                    className="px-3 py-1 bg-bg-panel border border-emerald-500/40 hover:bg-emerald-500/10 hover:border-emerald-500/30 rounded-lg text-xs font-extrabold transition flex items-center cursor-pointer text-emerald-600 dark:text-emerald-400"
                  >
                    <Copy className="w-3.5 h-3.5 mr-1" /> Copy JSON
                  </button>
                </div>
                <pre className="text-xs font-mono text-slate-800 dark:text-emerald-400 bg-bg-panel p-3.5 rounded-xl border border-border-main overflow-y-auto max-h-[360px] select-text">
                  {activeJsonText}
                </pre>
              </div>
            )}

            <div className="space-y-6">
              <div className="bg-bg-panel/40 p-4 border border-border-main/50 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-emerald-600 dark:text-emerald-400 flex items-center">
                    <Sliders className="w-4 h-4 mr-1.5 text-emerald-600 dark:text-emerald-400" />
                    Source Storage Buckets List ({sourceBuckets.length} Buckets)
                  </h4>
                  <span className="text-xs text-text-muted">
                    Click a bucket card below to inspect and refine policies
                  </span>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {sourceBuckets.map((b, idx) => {
                    const isSelected = selectedBucketIndex === idx;
                    const isExcluded = excludedBucketNames.includes(b.bucketName);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onSelectBucketIndex(idx)}
                        className={`px-4 py-2.5 rounded-xl border text-sm font-extrabold flex items-center space-x-3 transition cursor-pointer ${
                          isExcluded
                            ? 'bg-bg-panel/40 border-border-main/40 text-text-muted opacity-60 line-through'
                            : isSelected
                              ? 'bg-emerald-500/15 border-emerald-500 text-emerald-600 dark:text-emerald-400 shadow-md ring-1 ring-emerald-500/40'
                              : 'bg-bg-panel hover:bg-bg-input border-border-main text-text-muted hover:text-text-main'
                        }`}
                      >
                        <Database
                          className={`w-4 h-4 ${
                            isExcluded
                              ? 'text-text-muted'
                              : isSelected
                                ? 'text-emerald-500'
                                : 'text-text-muted'
                          }`}
                        />
                        <span>{b.bucketName}</span>

                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleExcludeBucket(b.bucketName);
                          }}
                          className={`px-2.5 py-0.5 rounded-md text-xs font-extrabold transition cursor-pointer border no-underline ${
                            isExcluded
                              ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/30'
                              : 'bg-red-500/10 text-red-500 border-red-500/30 hover:bg-red-500/20'
                          }`}
                          title={
                            isExcluded
                              ? 'Re-include this bucket in migration'
                              : 'Exclude this bucket from migration'
                          }
                        >
                          {isExcluded ? 'Include' : 'Exclude'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {sourceBuckets[selectedBucketIndex] && (() => {
                const currentIdx = selectedBucketIndex;
                const b = sourceBuckets[currentIdx];
                const corsRule = ensureCorsRuleExists(b);
                const isExcluded = excludedBucketNames.includes(b.bucketName);

                return (
                  <div
                    className={`bg-bg-panel/60 border rounded-2xl p-5 space-y-6 animate-fade-in transition-all ${
                      isExcluded ? 'border-red-500/30 bg-red-500/5' : 'border-border-main/60'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border-main/40 pb-3 gap-2">
                      <div className="flex items-center space-x-3">
                        <Database
                          className={`w-4.5 h-4.5 ${isExcluded ? 'text-red-500' : 'text-emerald-500'}`}
                        />
                        <h4 className="text-sm font-extrabold text-text-main">
                          Bucket Details ({b.bucketName})
                        </h4>
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-xs font-mono font-extrabold uppercase ${
                            isExcluded
                              ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                              : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          }`}
                        >
                          {isExcluded ? 'EXCLUDED FROM MIGRATION' : 'INCLUDED IN MIGRATION'}
                        </span>
                      </div>

                      <div className="flex items-center space-x-3 text-sm font-mono">
                        <div>
                          <span className="text-text-muted font-normal mr-1">Total Size:</span>
                          <span className="font-extrabold text-text-main">
                            {formatBytes(b.totalSizeBytes)}
                          </span>
                        </div>
                        <div>
                          <span className="text-text-muted font-normal mr-1">Objects:</span>
                          <span className="font-extrabold text-text-main">
                            {(b.objectCount || 0).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                      <div className="bg-bg-input/60 p-3.5 rounded-xl border border-border-main/40 space-y-2">
                        <span className="text-text-muted font-normal block">Bucket Spec Overview</span>
                        <div className="space-y-1 font-mono">
                          <div className="flex justify-between">
                            <span className="text-text-muted font-normal">Name:</span>
                            <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                              {b.bucketName}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-text-muted font-normal">Access Class:</span>
                            <span className="font-extrabold text-text-main uppercase">
                              {b.accessFrequency}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="bg-bg-input/60 p-3.5 rounded-xl border border-border-main/40 space-y-2">
                        <span className="text-text-muted font-normal block">Storage Data Usage</span>
                        <div className="space-y-1 font-mono">
                          <div className="flex justify-between">
                            <span className="text-text-muted font-normal">Total Size:</span>
                            <span className="font-extrabold text-text-main">
                              {formatBytes(b.totalSizeBytes)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-text-muted font-normal">Object Count:</span>
                            <span className="font-extrabold text-text-main">
                              {(b.objectCount || 0).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="bg-bg-input/60 p-3.5 rounded-xl border border-border-main/40 space-y-2 col-span-1 lg:col-span-2">
                        <span className="text-text-muted font-normal block">Refinable Storage Policies</span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
                          <label className="flex items-center space-x-2 bg-bg-panel p-2 rounded-lg border border-border-main/40 cursor-pointer hover:border-emerald-500/50 transition">
                            <input
                              type="checkbox"
                              checked={b.versioningEnabled}
                              onChange={(e) =>
                                onUpdateBucketPolicy(currentIdx, {
                                  versioningEnabled: e.target.checked,
                                })
                              }
                              className="accent-emerald-500 cursor-pointer w-4 h-4"
                            />
                            <span className="font-extrabold text-text-main">Versioning</span>
                          </label>

                          <label className="flex items-center space-x-2 bg-bg-panel p-2 rounded-lg border border-border-main/40 cursor-pointer hover:border-emerald-500/50 transition">
                            <input
                              type="checkbox"
                              checked={b.encryptionEnabled}
                              onChange={(e) =>
                                onUpdateBucketPolicy(currentIdx, {
                                  encryptionEnabled: e.target.checked,
                                })
                              }
                              className="accent-emerald-500 cursor-pointer w-4 h-4"
                            />
                            <span className="font-extrabold text-text-main">Encryption</span>
                          </label>

                          <label className="flex items-center space-x-2 bg-bg-panel p-2 rounded-lg border border-border-main/40 cursor-pointer hover:border-emerald-500/50 transition">
                            <input
                              type="checkbox"
                              checked={b.isPublic}
                              onChange={(e) =>
                                onUpdateBucketPolicy(currentIdx, { isPublic: e.target.checked })
                              }
                              className="accent-emerald-500 cursor-pointer w-4 h-4"
                            />
                            <span className="font-extrabold text-text-main">Public Access</span>
                          </label>

                          <label className="flex items-center space-x-2 bg-bg-panel p-2 rounded-lg border border-border-main/40 cursor-pointer hover:border-emerald-500/50 transition">
                            <input
                              type="checkbox"
                              checked={b.corsEnabled}
                              onChange={(e) =>
                                onUpdateBucketPolicy(currentIdx, { corsEnabled: e.target.checked })
                              }
                              className="accent-emerald-500 cursor-pointer w-4 h-4"
                            />
                            <span className="font-extrabold text-text-main">CORS Rules</span>
                          </label>
                        </div>
                      </div>
                    </div>

                    {b.corsEnabled && (
                      <CorsRuleEditorSection
                        bucketIndex={currentIdx}
                        titleBucketName={b.bucketName}
                        corsRule={corsRule}
                        callbacks={corsCallbacks}
                      />
                    )}

                    <div className="pt-4 border-t border-border-main/40 space-y-2">
                      <div className="flex items-center space-x-2 pb-1">
                        <Folder className="w-4 h-4 text-emerald-500" />
                        <span className="font-extrabold text-sm text-text-main font-mono">
                          Bucket Directory &amp; Object Hierarchy Tree ({b.bucketName})
                        </span>
                      </div>
                      <ObjectDirectoryTree
                        bucketName={b.bucketName}
                        objects={
                          b.objects && b.objects.length > 0 ? b.objects : DEFAULT_SAMPLE_OBJECTS
                        }
                      />
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-border-main/20 mt-4">
              <button
                type="button"
                onClick={onBackToSource}
                className="w-full sm:w-auto px-4 py-2.5 bg-bg-input border border-border-main hover:bg-bg-main text-text-main font-extrabold text-xs rounded-xl transition cursor-pointer flex items-center justify-center space-x-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to 1. Source Storage</span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={onOpenSavePlanningModal}
                  className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-emerald-400 via-teal-400 to-teal-500 hover:from-emerald-500 hover:to-teal-600 text-slate-950 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-md shadow-emerald-500/20"
                >
                  <Save className="w-3.5 h-3.5 text-slate-950" />
                  <span>Save Planning Model</span>
                </button>
                <button
                  type="button"
                  onClick={onProceedToOptimize}
                  className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Next: Proceed to 3. Target Object Storage Optimizer</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
