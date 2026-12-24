'use client';

import React from 'react';
import { CheckCircle2, RefreshCw, Trash2 } from 'lucide-react';
import { OnpremModelEnvelope } from '../../../types/migration';
import {
  formatSourceOptionText,
  getStageBadgeMeta,
  isBuiltInSampleModel,
  resolveModelStageKind,
} from '../../../utils/modelFormat';

interface ModelSelectionSectionProps {
  activeStep: number;
  isModelLoaded: boolean;
  pendingModelId: string;
  pendingModel: OnpremModelEnvelope | null;
  isPendingAlreadyLoaded: boolean;
  draftModels: OnpremModelEnvelope[];
  userPlanningModels: OnpremModelEnvelope[];
  userSourceModels: OnpremModelEnvelope[];
  sampleModels: OnpremModelEnvelope[];
  onPendingModelChange: (id: string) => void;
  onLoadModel: () => void;
  onDeleteModel: () => void;
}

export const ModelSelectionSection: React.FC<ModelSelectionSectionProps> = ({
  activeStep,
  isModelLoaded,
  pendingModelId,
  pendingModel,
  isPendingAlreadyLoaded,
  draftModels,
  userPlanningModels,
  userSourceModels,
  sampleModels,
  onPendingModelChange,
  onLoadModel,
  onDeleteModel,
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
            isModelLoaded
              ? 'bg-green-500/20 text-green-600 dark:text-green-400 border border-green-500/30'
              : 'bg-emerald-500 text-slate-950'
          }`}
        >
          {isModelLoaded ? '✓' : '1'}
        </span>
        <h3 className="text-base font-extrabold text-text-main">
          Step 1: Source / Planning Infrastructure Model Selection
        </h3>
      </div>
      <div className="space-y-4">
        <div className="max-w-2xl space-y-3">
          <label className="block text-sm font-normal text-text-muted">
            Source or Planning Infrastructure Model
          </label>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={pendingModelId}
              onChange={(e) => onPendingModelChange(e.target.value)}
              className="flex-1 min-w-[260px] bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-3 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="">-- Choose Infrastructure Model --</option>
              {draftModels.length > 0 && (
                <optgroup label="Draft Model">
                  {draftModels.map((m) => (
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
                {sampleModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {formatSourceOptionText(m)}
                  </option>
                ))}
              </optgroup>
            </select>
            {pendingModel && (() => {
              const badge = getStageBadgeMeta(resolveModelStageKind(pendingModel, 'source'));
              return (
                <span className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border shrink-0 ${badge.className}`}>
                  {badge.label}
                </span>
              );
            })()}
          </div>

          {pendingModel && (
            <div className="text-xs bg-bg-input/50 border border-border-main/50 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <span className="font-normal text-text-muted">Nodes: </span>
                <span className="font-extrabold text-text-main">
                  {pendingModel.onpremiseInfraModel?.nodes?.length || 0}
                </span>
              </span>
              {pendingModel.description && (
                <span className="truncate max-w-md">
                  <span className="font-normal text-text-muted">Info: </span>
                  <span className="font-extrabold text-text-main">{pendingModel.description}</span>
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onLoadModel}
              disabled={!pendingModel}
              className={`px-5 py-2.5 rounded-xl text-sm font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                !pendingModel
                  ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed'
                  : isPendingAlreadyLoaded
                    ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                    : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 shadow-md shadow-emerald-500/25'
              }`}
            >
              {isPendingAlreadyLoaded ? (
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
            {pendingModel && !isBuiltInSampleModel(pendingModel) && !pendingModel.isDraft && (
              <button
                type="button"
                onClick={onDeleteModel}
                className="px-5 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 rounded-xl text-sm font-extrabold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete Model</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
