'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import type { CloudModelEnvelope, RecommendedInfra } from '../../../types/migration';
import {
  formatTargetOptionText,
  getStageBadgeMeta,
  isBuiltInSampleModel,
  resolveModelStageKind,
} from '../../../utils/modelFormat';

export interface InfraValidationResult {
  checked: boolean;
  valid?: boolean;
  issues?: Array<{ code: string; severity: string; path: string; message: string }>;
  error?: string;
}

export interface LaunchMigrationModalProps {
  isOpen: boolean;
  selectedCloudModel: CloudModelEnvelope | null;
  draftCloudModel: CloudModelEnvelope | null;
  savedCloudModels: CloudModelEnvelope[];
  customNsId: string;
  customInfraId: string;
  customNameSeed: string;
  preferAsync: boolean;
  useExistingValidation: boolean;
  isValidating: boolean;
  validationResult: InfraValidationResult | null;
  isPreviewingNameSeed: boolean;
  nameSeedPreviewData: RecommendedInfra | null;
  nameSeedPreviewError: string | null;
  onSelectCloudModel: (model: CloudModelEnvelope | null) => void;
  onChangeNsId: (nsId: string) => void;
  onChangeInfraId: (infraId: string) => void;
  onChangeNameSeed: (seed: string) => void;
  onChangePreferAsync: (prefer: boolean) => void;
  onChangeUseExisting: (useExisting: boolean) => void;
  onPreviewNameSeed: () => void;
  onHideNameSeedPreview: () => void;
  onValidateInfra: () => void;
  onConfirmLaunch: () => void;
  onClose: () => void;
}

export const LaunchMigrationModal: React.FC<LaunchMigrationModalProps> = ({
  isOpen,
  selectedCloudModel,
  draftCloudModel,
  savedCloudModels,
  customNsId,
  customInfraId,
  customNameSeed,
  preferAsync,
  useExistingValidation,
  isValidating,
  validationResult,
  isPreviewingNameSeed,
  nameSeedPreviewData,
  nameSeedPreviewError,
  onSelectCloudModel,
  onChangeNsId,
  onChangeInfraId,
  onChangeNameSeed,
  onChangePreferAsync,
  onChangeUseExisting,
  onPreviewNameSeed,
  onHideNameSeedPreview,
  onValidateInfra,
  onConfirmLaunch,
  onClose,
}) => {
  if (!isOpen) return null;

  const isDraftSelected = Boolean(
    selectedCloudModel && String(selectedCloudModel.id).startsWith('candidate-')
  );
  const userTargetModels = savedCloudModels.filter((m) => !isBuiltInSampleModel(m));
  const sampleTargetModels = savedCloudModels.filter((m) => isBuiltInSampleModel(m));
  const allSelectableModels = draftCloudModel
    ? [draftCloudModel, ...savedCloudModels.filter((m) => m.id !== draftCloudModel.id)]
    : savedCloudModels;
  const badge = selectedCloudModel
    ? getStageBadgeMeta(
        isDraftSelected ? 'draft' : resolveModelStageKind(selectedCloudModel, 'target')
      )
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass-panel p-6 sm:p-8 rounded-2xl w-full max-w-4xl border border-border-main animate-scale-up space-y-6 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
          <h3 className="text-base font-extrabold text-text-main flex items-center gap-2">
            <Plus className="w-5 h-5 text-emerald-500" />
            Launch New Infrastructure Migration
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-text-muted hover:text-text-main transition p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Target Model Selector */}
          <div className="space-y-1.5">
            <label className="block text-sm font-extrabold text-teal-600 dark:text-teal-400 font-sans">
              1. Select Target Cloud Model
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedCloudModel?.id || ''}
                onChange={(e) => {
                  const model = allSelectableModels.find((m) => m.id === e.target.value) || null;
                  onSelectCloudModel(model);
                }}
                className="flex-1 min-w-[260px] bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="">-- Choose Target Cloud Model --</option>
                {draftCloudModel && (
                  <optgroup label="Draft Model">
                    <option value={draftCloudModel.id}>
                      {formatTargetOptionText(
                        draftCloudModel,
                        draftCloudModel.cloudInfraModel?.targetCloud?.csp,
                        true
                      )}
                    </option>
                  </optgroup>
                )}
                {userTargetModels.length > 0 && (
                  <optgroup label="Target Models">
                    {userTargetModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatTargetOptionText(m, m.cloudInfraModel?.targetCloud?.csp)}
                      </option>
                    ))}
                  </optgroup>
                )}
                {sampleTargetModels.length > 0 && (
                  <optgroup label="Sample Models">
                    {sampleTargetModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatTargetOptionText(m, m.cloudInfraModel?.targetCloud?.csp)}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              {badge && (
                <span
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border shrink-0 ${badge.className}`}
                >
                  {badge.label}
                </span>
              )}
            </div>
          </div>

          {/* Model Summary Badge */}
          {selectedCloudModel && (
            <div className="p-3 bg-bg-panel border border-border-main/60 rounded-xl text-xs space-y-1 font-mono">
              <div className="flex justify-between">
                <span className="text-text-muted">Model Infra Name (infraId):</span>
                <span className="font-bold text-teal-600 dark:text-teal-400">
                  {selectedCloudModel.cloudInfraModel.targetInfra.name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">Target CSP / Region:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {selectedCloudModel.cloudInfraModel.targetCloud.csp.toUpperCase()} (
                  {selectedCloudModel.cloudInfraModel.targetCloud.region})
                </span>
              </div>
            </div>
          )}

          {/* Identifiers Editing */}
          <div className="space-y-3 pt-2 border-t border-border-main/20">
            <span className="block text-sm font-extrabold text-teal-600 dark:text-teal-400 font-sans">
              2. Configure Deployment Identifiers
            </span>

            <div>
              <label className="block text-xs font-normal text-text-muted mb-1">
                Namespace ID (nsId)
              </label>
              <input
                type="text"
                value={customNsId}
                onChange={(e) => onChangeNsId(e.target.value)}
                className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
              />
            </div>

            <div>
              <label className="block text-xs font-normal text-text-muted mb-1">
                Target Infra ID (infraId)
              </label>
              <input
                type="text"
                value={customInfraId}
                onChange={(e) => onChangeInfraId(e.target.value)}
                placeholder="e.g. mig01-aws-infra"
                className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-normal text-text-muted mb-1">
                NameSeed Prefix (Late Binding via POST /naming/preview)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customNameSeed}
                  onChange={(e) => onChangeNameSeed(e.target.value)}
                  placeholder="e.g. prod"
                  className="flex-1 bg-bg-input border border-border-main/50 text-text-main rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                />
                <button
                  type="button"
                  onClick={onPreviewNameSeed}
                  disabled={!selectedCloudModel || !customNameSeed.trim() || isPreviewingNameSeed}
                  className="px-3.5 py-2 bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/30 text-teal-600 dark:text-teal-400 disabled:opacity-40 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                >
                  {isPreviewingNameSeed ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Previewing...</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview NameSeed</span>
                    </>
                  )}
                </button>
              </div>

              {nameSeedPreviewError && (
                <div className="p-2.5 bg-red-500/10 border border-red-500/30 rounded-lg text-xs font-mono text-red-500">
                  {nameSeedPreviewError}
                </div>
              )}

              {nameSeedPreviewData && selectedCloudModel?.cloudInfraModel && (
                <div className="p-3 bg-bg-panel/70 border border-teal-500/30 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-teal-600 dark:text-teal-400">
                      Late-Bound Resource Name Preview (nameSeed=&quot;{customNameSeed.trim()}&quot;)
                    </span>
                    <button
                      type="button"
                      onClick={onHideNameSeedPreview}
                      className="text-xs text-text-muted hover:text-text-main cursor-pointer"
                    >
                      Hide
                    </button>
                  </div>
                  <div className="overflow-x-auto max-h-40 border border-border-main/40 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs font-mono">
                      <thead>
                        <tr className="bg-bg-input/70 border-b border-border-main/40 text-text-muted font-normal">
                          <th className="py-1.5 px-3">Resource Type</th>
                          <th className="py-1.5 px-3">Current Name</th>
                          <th className="py-1.5 px-3">Previewed Name</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-main/30">
                        <tr>
                          <td className="py-1.5 px-3 text-text-muted">Target Infra</td>
                          <td className="py-1.5 px-3 text-text-main">
                            {selectedCloudModel.cloudInfraModel.targetInfra.name}
                          </td>
                          <td className="py-1.5 px-3 font-extrabold text-emerald-500">
                            {nameSeedPreviewData.targetInfra?.name}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-1.5 px-3 text-text-muted">VNet</td>
                          <td className="py-1.5 px-3 text-text-main">
                            {selectedCloudModel.cloudInfraModel.targetVNet.name}
                          </td>
                          <td className="py-1.5 px-3 font-extrabold text-emerald-500">
                            {nameSeedPreviewData.targetVNet?.name}
                          </td>
                        </tr>
                        {(nameSeedPreviewData.targetVNet?.subnetInfoList || []).map((sub, i) => (
                          <tr key={`sub-${i}`}>
                            <td className="py-1.5 px-3 text-text-muted">Subnet #{i + 1}</td>
                            <td className="py-1.5 px-3 text-text-main">
                              {selectedCloudModel.cloudInfraModel.targetVNet?.subnetInfoList?.[i]
                                ?.name || '-'}
                            </td>
                            <td className="py-1.5 px-3 font-extrabold text-emerald-500">
                              {sub.name}
                            </td>
                          </tr>
                        ))}
                        <tr>
                          <td className="py-1.5 px-3 text-text-muted">SSH Key</td>
                          <td className="py-1.5 px-3 text-text-main">
                            {selectedCloudModel.cloudInfraModel.targetSshKey.name}
                          </td>
                          <td className="py-1.5 px-3 font-extrabold text-emerald-500">
                            {nameSeedPreviewData.targetSshKey?.name}
                          </td>
                        </tr>
                        {(nameSeedPreviewData.targetSecurityGroupList || []).map((sg, i) => (
                          <tr key={`sg-${i}`}>
                            <td className="py-1.5 px-3 text-text-muted">Security Group #{i + 1}</td>
                            <td className="py-1.5 px-3 text-text-main">
                              {selectedCloudModel.cloudInfraModel.targetSecurityGroupList?.[i]
                                ?.name || '-'}
                            </td>
                            <td className="py-1.5 px-3 font-extrabold text-emerald-500">
                              {sg.name}
                            </td>
                          </tr>
                        ))}
                        {(nameSeedPreviewData.targetInfra?.nodeGroups || []).map((ng, i) => (
                          <tr key={`ng-${i}`}>
                            <td className="py-1.5 px-3 text-text-muted">Node Group #{i + 1}</td>
                            <td className="py-1.5 px-3 text-text-main">
                              {selectedCloudModel.cloudInfraModel.targetInfra.nodeGroups?.[i]
                                ?.name || '-'}
                            </td>
                            <td className="py-1.5 px-3 font-extrabold text-emerald-500">
                              {ng.name}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Pre-flight Infrastructure Validation Section */}
          <div className="space-y-3.5 pt-3 border-t border-border-main/20">
            <span className="block text-sm font-extrabold text-teal-600 dark:text-teal-400 font-sans">
              3. Target Infrastructure Model Validation
            </span>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-bg-panel/50 border border-border-main/40 rounded-xl">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-normal text-text-muted">
                <input
                  type="checkbox"
                  checked={useExistingValidation}
                  onChange={(e) => onChangeUseExisting(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 cursor-pointer rounded"
                />
                <span>Re-use Existing Resources (`useExisting`)</span>
              </label>

              <button
                type="button"
                onClick={onValidateInfra}
                disabled={!selectedCloudModel || isValidating}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-500/40 disabled:opacity-40 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 shadow-md shadow-emerald-500/20"
              >
                {isValidating ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-white" />
                    <span>Validating...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 text-white" />
                    <span>Validate Infrastructure</span>
                  </>
                )}
              </button>
            </div>

            {validationResult && (
              <div className="space-y-2 animate-fade-in">
                {validationResult.error ? (
                  <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-600 dark:text-red-400 font-mono space-y-1">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                      <span>Validation Request Error</span>
                    </div>
                    <p className="text-text-muted">{validationResult.error}</p>
                  </div>
                ) : validationResult.valid ? (
                  <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs space-y-1.5">
                    <div className="flex items-center gap-2 font-extrabold text-emerald-700 dark:text-emerald-400 font-sans text-sm">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>Validation Passed (Infrastructure Model Valid)</span>
                    </div>
                    <p className="text-text-muted text-xs">
                      Target cloud model, required fields, and referential integrity have been verified without errors.
                    </p>
                    {validationResult.issues && validationResult.issues.length > 0 && (
                      <div className="pt-1.5 border-t border-emerald-500/20 space-y-1 font-mono">
                        <span className="text-amber-600 dark:text-amber-400 font-bold text-xs">
                          Warnings ({validationResult.issues.length}):
                        </span>
                        {validationResult.issues.map((iss, i) => (
                          <div
                            key={i}
                            className="text-xs text-amber-700 dark:text-amber-300 flex items-start gap-1"
                          >
                            <span className="font-bold">- [{iss.code}]</span>
                            <span>
                              {iss.path ? `(${iss.path})` : ''} {iss.message}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-xs space-y-2">
                    <div className="flex items-center gap-2 font-extrabold text-red-600 dark:text-red-400 font-sans text-sm">
                      <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                      <span>
                        Validation Failed ({validationResult.issues?.length || 0} issue(s) detected)
                      </span>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1 font-mono">
                      {validationResult.issues?.map((iss, i) => (
                        <div
                          key={i}
                          className={`p-2 rounded-lg border text-xs space-y-0.5 ${
                            iss.severity === 'error'
                              ? 'bg-red-500/10 border-red-500/20 text-red-700 dark:text-red-300'
                              : 'bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          <div className="flex items-center justify-between font-bold">
                            <span>[{iss.code}]</span>
                            <span className="uppercase text-xs px-1.5 py-0.5 rounded font-sans bg-bg-panel font-extrabold">
                              {iss.severity}
                            </span>
                          </div>
                          {iss.path && <div className="text-xs opacity-80">Path: {iss.path}</div>}
                          <div className="font-sans font-normal text-text-main">{iss.message}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-border-main/20">
          <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-text-main p-2 px-3.5 bg-bg-panel/60 hover:bg-bg-input border border-border-main/40 rounded-xl shrink-0 transition">
            <Zap className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="font-mono">Prefer: respond-async</span>
            <input
              type="checkbox"
              checked={preferAsync}
              onChange={(e) => onChangePreferAsync(e.target.checked)}
              className="w-4 h-4 accent-emerald-500 cursor-pointer rounded ml-1"
            />
          </label>

          <div className="flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-bg-panel border border-border-main text-text-main rounded-xl text-sm font-bold hover:bg-bg-input transition cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirmLaunch}
              disabled={!selectedCloudModel}
              className="px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 disabled:opacity-40 text-slate-950 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-emerald-500/20 whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4" />
              <span>Launch Migration</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
