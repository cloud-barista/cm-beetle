'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Cpu,
  DollarSign,
  Layers,
  Loader2,
  Network,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { NodeGroupDiskEditor } from '../NodeGroupDiskEditor';
import type {
  CloudModelEnvelope,
  OnpremInfra,
  RecommendedInfra,
} from '../../../types/migration';
import { estimateCandidateMonthlyCost } from '../../../utils/costEstimate';
import {
  addNodeGroupSecurityGroup,
  addPostScriptPhase,
  addTargetFirewallRule,
  addTargetSecurityGroup,
  addTargetSubnet,
  deleteTargetFirewallRule,
  deleteTargetSecurityGroup,
  deleteTargetSubnet,
  normalizePostScriptCommands,
  removeNodeGroupSecurityGroup,
  removePostScriptPhase,
  tuneTargetNlbProperty,
  tuneTargetNodeProperty,
  tuneTargetSecurityGroupProperty,
  tuneTargetSshKeyProperty,
  tuneTargetSubnetProperty,
  tuneTargetVNetProperty,
  updateNodeGroupDataDisks,
  updateNodeGroupRootDisk,
  updatePostScriptPhase,
} from './candidateMutations';
import {
  type CandidateGpuSummary,
  extractInstanceType,
  formatMemory,
  formatOsName,
  getGpuInfo,
  getImageInfo,
  getSpecInfo,
} from './candidateUtils';

export interface NamingValidationState {
  loading?: boolean;
  valid?: boolean;
  message?: string;
}

export interface TargetResourceEditorProps {
  editedCandidate: RecommendedInfra;
  candidateGpuSummary: CandidateGpuSummary;
  sourceInfra?: OnpremInfra | null;
  selectedCloudModel: CloudModelEnvelope | null;
  recommendationCandidates: RecommendedInfra[];
  selectedCandidateIndex: number;
  namingValidation: NamingValidationState;
  isValidatingDryRun: boolean;
  onUpdateCandidate: (updated: RecommendedInfra) => void;
  onSelectCandidate: (index: number) => void;
  onOpenCompareModal: () => void;
  onValidateNaming: () => void;
  onAlignResourceNameOnBlur: (
    resourceType: 'vNet' | 'subnet' | 'sshKey' | 'securityGroup' | 'infra',
    oldName: string,
    newName: string
  ) => void;
  onDryRunValidate: () => void;
  onOpenSaveModal: () => void;
  onBack?: () => void;
  onProceedToMigration?: () => void;
}

type TargetEditorTab = 'network' | 'sshkey' | 'security' | 'compute' | 'storage' | 'nlb';

export const TargetResourceEditor: React.FC<TargetResourceEditorProps> = ({
  editedCandidate,
  candidateGpuSummary,
  sourceInfra,
  selectedCloudModel,
  recommendationCandidates,
  selectedCandidateIndex,
  namingValidation,
  isValidatingDryRun,
  onUpdateCandidate,
  onSelectCandidate,
  onOpenCompareModal,
  onValidateNaming,
  onAlignResourceNameOnBlur,
  onDryRunValidate,
  onOpenSaveModal,
  onBack,
  onProceedToMigration,
}) => {
  const [targetActiveTab, setTargetActiveTab] = useState<TargetEditorTab>('network');
  const [tgtRuleDir, setTgtRuleDir] = useState('inbound');
  const [tgtRuleProto, setTgtRuleProto] = useState('tcp');
  const [tgtRulePort, setTgtRulePort] = useState('');
  const [tgtRuleCidr, setTgtRuleCidr] = useState('0.0.0.0/0');
  const [namingFocusOldName, setNamingFocusOldName] = useState('');

  const hasNlbs = (editedCandidate.targetNlbList || []).length > 0;
  const effectiveTab: TargetEditorTab =
    targetActiveTab === 'nlb' && !hasNlbs ? 'compute' : targetActiveTab;

  const estimatedMonthlyCost = estimateCandidateMonthlyCost(editedCandidate, sourceInfra).total.toFixed(2);

  const srcNodes = Array.isArray(sourceInfra?.nodes) ? sourceInfra.nodes : [];
  const srcGpuCards = srcNodes.flatMap((n) => n.gpuCards || []);
  const srcCudas = Array.from(new Set(srcGpuCards.map((g) => g.cudaVersion).filter(Boolean)));
  const srcDrivers = Array.from(new Set(srcGpuCards.map((g) => g.driverVersion).filter(Boolean)));
  const srcNlbs = Array.isArray(sourceInfra?.nlbs) ? sourceInfra.nlbs : [];
  const tgtNgs = editedCandidate.targetInfra?.nodeGroups || [];
  const tgtNlbs = editedCandidate.targetNlbList || [];
  const hasGpuWorkload = srcGpuCards.length > 0 || candidateGpuSummary.hasGpu;
  const hasN1Grouping = srcNodes.length > tgtNgs.length && tgtNgs.length > 0;
  const hasNlbWorkload = tgtNlbs.length > 0 || srcNlbs.length > 0;
  const hasMultiTierInsight = hasGpuWorkload && (tgtNgs.length >= 2 || hasNlbWorkload);

  return (
    <div className="mt-5 border-t border-border-main/30 pt-4 space-y-4">
      <div className="flex flex-col space-y-4">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 pb-2 border-b border-border-main/20">
          <div>
            <span className="block text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono">
              Review and Editing
            </span>
            <span className="text-sm text-text-muted italic block mt-0.5">
              * Modifying resource values dynamically updates the topology diagram in real-time
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <button
              type="button"
              onClick={onValidateNaming}
              disabled={namingValidation.loading}
              className="px-2.5 py-1.5 bg-bg-panel border border-border-main hover:border-emerald-500/40 text-text-main hover:text-emerald-500 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5"
              title="Validate referential integrity of resource names across VNet, Subnets, SSH Key, and Security Groups"
            >
              {namingValidation.loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              )}
              <span>Validate Naming</span>
            </button>
            {namingValidation.message && (
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border flex items-center gap-1 ${
                  namingValidation.valid === false
                    ? 'bg-red-500/10 border-red-500/30 text-red-500'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                <span>{namingValidation.message}</span>
              </span>
            )}
            <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 font-mono bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 rounded-lg flex items-center gap-1 shadow-sm">
              <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
              <span>Cost: ${estimatedMonthlyCost}/month</span>
            </span>
            {selectedCloudModel ? (
              <span className="px-3.5 py-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-extrabold font-mono">
                Loaded Design: {selectedCloudModel.name} (v{selectedCloudModel.version})
              </span>
            ) : (
              <>
                <span className="text-xs font-normal text-text-muted">Candidates:</span>
                {recommendationCandidates.map((c, idx) => {
                  const isActive = selectedCandidateIndex === idx;
                  const cspName = c.targetCloud?.csp ? c.targetCloud.csp.toUpperCase() : '';
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSelectCandidate(idx)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                        isActive
                          ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 font-extrabold shadow-sm'
                          : 'bg-bg-panel border-border-main text-text-muted hover:text-text-main'
                      }`}
                    >
                      <span>c {idx + 1}</span>
                      {cspName && (
                        <span
                          className={`text-xs px-1.5 py-0.5 rounded font-mono font-extrabold ${
                            isActive
                              ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                              : 'bg-bg-input text-text-muted'
                          }`}
                        >
                          {cspName}
                        </span>
                      )}
                    </button>
                  );
                })}
                {recommendationCandidates.length > 1 && (
                  <button
                    type="button"
                    onClick={onOpenCompareModal}
                    className="px-3 py-1.5 bg-bg-panel border border-border-main hover:bg-emerald-500/10 hover:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 rounded-lg text-xs font-bold transition cursor-pointer"
                  >
                    Compare
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Applied Optimization Strategy Insights Banner */}
        {(hasGpuWorkload || hasN1Grouping || hasNlbWorkload) && (
          <div className="bg-emerald-500/5 border border-emerald-500/25 rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-text-main flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-500" />
                Applied Target Cloud Optimization Strategies
              </span>
              <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                {editedCandidate.targetCloud?.csp?.toUpperCase()} ({editedCandidate.targetCloud?.region})
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-sm">
              {hasGpuWorkload && (
                <div className="bg-bg-panel/80 border border-border-main/50 rounded-lg px-3 py-2 flex flex-col gap-0.5">
                  <span className="font-normal text-text-muted text-xs flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-emerald-500" />
                    GPU Accelerator Strategy
                  </span>
                  <span className="font-extrabold text-text-main text-sm">
                    6-Stage GPU Hierarchical Matching ({candidateGpuSummary.gpuNodeCount || srcGpuCards.length} GPU Nodes)
                  </span>
                  {(srcCudas.length > 0 || srcDrivers.length > 0) && (
                    <span className="text-xs font-mono text-teal-600 dark:text-teal-400 font-bold">
                      Source Runtime:{' '}
                      {[
                        srcDrivers.length > 0 ? `Driver ${srcDrivers.join(', ')}` : '',
                        srcCudas.length > 0 ? `CUDA ${srcCudas.join(', ')} (Target >= ${srcCudas[0]})` : '',
                      ]
                        .filter(Boolean)
                        .join(' / ')}
                    </span>
                  )}
                </div>
              )}
              {hasN1Grouping && (
                <div className="bg-bg-panel/80 border border-border-main/50 rounded-lg px-3 py-2 flex flex-col gap-0.5">
                  <span className="font-normal text-text-muted text-xs flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-teal-500" />
                    Node Group Consolidation
                  </span>
                  <span className="font-extrabold text-text-main text-sm">
                    {srcNodes.length} Source Nodes -&gt; {tgtNgs.length} Node Groups
                  </span>
                  <span className="text-xs text-text-muted">
                    Preserves source machine lineage via cm-source-machine-ids
                  </span>
                </div>
              )}
              {hasNlbWorkload && (
                <div className="bg-bg-panel/80 border border-border-main/50 rounded-lg px-3 py-2 flex flex-col gap-0.5">
                  <span className="font-normal text-text-muted text-xs flex items-center gap-1.5">
                    <Network className="w-3.5 h-3.5 text-emerald-500" />
                    Load Balancer Modernization
                  </span>
                  <span className="font-extrabold text-text-main text-sm">
                    On-Premise Balancer -&gt; {tgtNlbs.length || srcNlbs.length} Managed Cloud NLB
                  </span>
                  <span className="text-xs text-text-muted">
                    Maps backend server pools directly to target Node Groups
                  </span>
                </div>
              )}
              {hasMultiTierInsight && (
                <div className="bg-bg-panel/80 border border-border-main/50 rounded-lg px-3 py-2 flex flex-col gap-0.5">
                  <span className="font-normal text-text-muted text-xs flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-teal-500" />
                    Multi-Tier Sizing Policy (Strategy Insight)
                  </span>
                  <span className="font-extrabold text-text-main text-sm">
                    Tier Isolation (rightSizeUp / dividing)
                  </span>
                  <span className="text-xs text-text-muted">
                    Separates GPU inference and general compute tiers without spec inflation
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Resource Oriented Tuning Tabs Header */}
        <div className="flex flex-wrap gap-1.5 border-b border-border-main/10 pb-2">
          <button
            type="button"
            onClick={() => setTargetActiveTab('network')}
            className={`px-3 py-1.5 rounded-lg text-sm font-bold border transition cursor-pointer ${
              effectiveTab === 'network'
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 font-extrabold'
                : 'bg-bg-panel/40 border-border-main/30 text-text-muted hover:text-text-main'
            }`}
          >
            Network (VNet & Subnets)
          </button>
          <button
            type="button"
            onClick={() => setTargetActiveTab('compute')}
            className={`px-3 py-1.5 rounded-lg text-sm font-bold border transition cursor-pointer ${
              effectiveTab === 'compute'
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 font-extrabold'
                : 'bg-bg-panel/40 border-border-main/30 text-text-muted hover:text-text-main'
            }`}
          >
            Compute (Nodes)
          </button>
          <button
            type="button"
            disabled
            className="px-3 py-1.5 rounded-lg text-sm font-bold border border-border-main/10 bg-bg-panel/10 text-text-muted/40 cursor-not-allowed opacity-50 flex items-center space-x-1"
            title="Storage Tuning is coming soon in next version"
          >
            <span>Disk (Soon)</span>
          </button>
          <button
            type="button"
            onClick={() => setTargetActiveTab('security')}
            className={`px-3 py-1.5 rounded-lg text-sm font-bold border transition cursor-pointer ${
              effectiveTab === 'security'
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 font-extrabold'
                : 'bg-bg-panel/40 border-border-main/30 text-text-muted hover:text-text-main'
            }`}
          >
            Security Groups & Rules
          </button>
          <button
            type="button"
            onClick={() => setTargetActiveTab('sshkey')}
            className={`px-3 py-1.5 rounded-lg text-sm font-bold border transition cursor-pointer ${
              effectiveTab === 'sshkey'
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 font-extrabold'
                : 'bg-bg-panel/40 border-border-main/30 text-text-muted hover:text-text-main'
            }`}
          >
            SSH Auth Key
          </button>
          {hasNlbs && (
            <button
              type="button"
              onClick={() => setTargetActiveTab('nlb')}
              className={`px-3 py-1.5 rounded-lg text-sm font-bold border transition cursor-pointer ${
                effectiveTab === 'nlb'
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 font-extrabold'
                  : 'bg-bg-panel/40 border-border-main/30 text-text-muted hover:text-text-main'
              }`}
            >
              NLB - Network Load Balancer
            </button>
          )}
        </div>

        {/* Tabs Content */}
        <div className="space-y-3">
          {/* TAB 1: Compute Resources (Node Groups) */}
          {effectiveTab === 'compute' && (
            <div className="space-y-3.5">
              {editedCandidate.targetInfra.nodeGroups.map((ng, ngIdx) => {
                const specInfo = getSpecInfo(editedCandidate, ng.specId);
                const imgInfo = getImageInfo(editedCandidate, ng.imageId);
                const osName = formatOsName(imgInfo, ng.imageId);
                const vcpu = typeof specInfo?.vCPU === 'number' ? specInfo.vCPU : undefined;
                const memGiB =
                  typeof specInfo?.memoryGiB === 'number' ? specInfo.memoryGiB : undefined;
                const step3Gpu = getGpuInfo(specInfo, ng.specId, ng);
                const sourceMachineIds =
                  ng.label?.['cm-source-machine-ids'] || ng.label?.sourceMachineIds || '';

                return (
                  <div
                    key={ngIdx}
                    className="bg-bg-panel/40 p-4 rounded-xl border border-border-main/30 space-y-3"
                  >
                    <div className="flex flex-wrap justify-between items-center gap-2 text-sm font-bold text-text-main border-b border-border-main/10 pb-1.5 font-mono">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span>
                          Node Group #{ngIdx + 1} - {extractInstanceType(ng.specId)}
                        </span>
                        {sourceMachineIds && (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold">
                            Source: {sourceMachineIds}
                          </span>
                        )}
                      </div>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Spec Match Type: Balanced
                      </span>
                    </div>

                    {/* Spec & Image summary badges */}
                    <div className="flex flex-wrap gap-3 p-3 bg-bg-input/20 rounded-lg border border-border-main/10">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-bold text-text-muted">Node Spec</span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {vcpu !== undefined && (
                            <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold px-2 py-0.5 rounded">
                              {vcpu} vCPU
                            </span>
                          )}
                          {memGiB !== undefined && (
                            <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold px-2 py-0.5 rounded">
                              {formatMemory(memGiB)}
                            </span>
                          )}
                          {step3Gpu && (
                            <span
                              className="bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-bold px-2 py-0.5 rounded font-mono"
                              title={`Target Cloud GPU: ${step3Gpu.label}`}
                            >
                              {step3Gpu.label !== 'GPU' ? `GPU: ${step3Gpu.label}` : 'GPU'}
                            </span>
                          )}
                          <span className="text-xs text-text-muted font-mono" title={ng.specId}>
                            {extractInstanceType(ng.specId)}
                          </span>
                        </div>
                      </div>
                      <div className="w-px bg-border-main/30 self-stretch mx-1 hidden sm:block" />
                      <div className="flex flex-col gap-1 flex-1 min-w-[180px]">
                        <span className="text-xs font-bold text-text-muted">OS Image</span>
                        <div className="flex flex-wrap gap-1.5 items-start">
                          {osName && (
                            <span className="bg-teal-500/10 border border-teal-500/20 text-teal-600 dark:text-teal-400 text-xs font-extrabold px-2 py-0.5 rounded break-words">
                              {osName}
                            </span>
                          )}
                          <span
                            className="text-xs text-text-muted font-mono break-all"
                            title={ng.imageId}
                          >
                            {ng.imageId.split('/').pop() || ng.imageId}
                          </span>
                          {ng.cspImageName && (
                            <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 break-all">
                              (CSP Image: {ng.cspImageName})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
                      <div>
                        <label className="block text-sm font-bold text-text-muted mb-1 font-sans">
                          Name
                        </label>
                        <input
                          type="text"
                          value={ng.name}
                          onChange={(e) =>
                            onUpdateCandidate(
                              tuneTargetNodeProperty(editedCandidate, ngIdx, 'name', e.target.value)
                            )
                          }
                          className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-text-muted mb-1 font-sans">
                          Spec ID
                        </label>
                        <input
                          type="text"
                          value={ng.specId}
                          onChange={(e) =>
                            onUpdateCandidate(
                              tuneTargetNodeProperty(editedCandidate, ngIdx, 'specId', e.target.value)
                            )
                          }
                          className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-text-muted mb-1 font-sans">
                          Image ID
                        </label>
                        <input
                          type="text"
                          value={ng.imageId}
                          onChange={(e) =>
                            onUpdateCandidate(
                              tuneTargetNodeProperty(
                                editedCandidate,
                                ngIdx,
                                'imageId',
                                e.target.value
                              )
                            )
                          }
                          className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-text-muted mb-1 font-sans">
                          Subnet
                        </label>
                        <select
                          value={ng.subnetId}
                          onChange={(e) =>
                            onUpdateCandidate(
                              tuneTargetNodeProperty(
                                editedCandidate,
                                ngIdx,
                                'subnetId',
                                e.target.value
                              )
                            )
                          }
                          className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40 cursor-pointer"
                        >
                          {(editedCandidate.targetVNet.subnetInfoList || []).map((sub, sIdx) => (
                            <option key={sIdx} value={sub.name}>
                              {sub.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-text-muted mb-1 font-sans">
                          Node Count
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={ng.nodeGroupSize}
                          onChange={(e) =>
                            onUpdateCandidate(
                              tuneTargetNodeProperty(
                                editedCandidate,
                                ngIdx,
                                'nodeGroupSize',
                                e.target.value
                              )
                            )
                          }
                          className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                        />
                      </div>
                    </div>

                    <NodeGroupDiskEditor
                      ng={ng}
                      ngIdx={ngIdx}
                      targetDataDiskList={editedCandidate.targetDataDiskList || []}
                      onUpdateRootDisk={(idx, updates) =>
                        onUpdateCandidate(updateNodeGroupRootDisk(editedCandidate, idx, updates))
                      }
                      onUpdateDataDisks={(idx, nextIds, nextList) =>
                        onUpdateCandidate(
                          updateNodeGroupDataDisks(editedCandidate, idx, nextIds, nextList)
                        )
                      }
                    />

                    {/* Security Group assignment */}
                    <div className="border-t border-border-main/20 pt-3 space-y-2">
                      <label className="block text-sm font-bold text-text-muted font-sans">
                        Security Groups
                      </label>
                      <div className="flex flex-wrap gap-2 items-center min-h-[32px]">
                        {(ng.securityGroupIds || []).map((sgId, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/30 text-orange-600 dark:text-orange-400 text-xs px-2 py-1 rounded-lg font-mono"
                          >
                            {sgId}
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateCandidate(
                                  removeNodeGroupSecurityGroup(editedCandidate, ngIdx, sgId)
                                )
                              }
                              className="ml-0.5 text-orange-400 hover:text-red-400 transition cursor-pointer leading-none"
                              title={`Remove ${sgId}`}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                        {(editedCandidate.targetSecurityGroupList || []).filter(
                          (sg) => !(ng.securityGroupIds || []).includes(sg.name)
                        ).length > 0 && (
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              if (e.target.value) {
                                onUpdateCandidate(
                                  addNodeGroupSecurityGroup(editedCandidate, ngIdx, e.target.value)
                                );
                                e.target.value = '';
                              }
                            }}
                            className="bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2 py-1 text-xs font-mono focus:outline-none focus:border-emerald-500/40 cursor-pointer"
                          >
                            <option value="">+ Add SG</option>
                            {(editedCandidate.targetSecurityGroupList || [])
                              .filter((sg) => !(ng.securityGroupIds || []).includes(sg.name))
                              .map((sg, i) => (
                                <option key={i} value={sg.name}>
                                  {sg.name}
                                </option>
                              ))}
                          </select>
                        )}
                        {(ng.securityGroupIds || []).length === 0 &&
                          (editedCandidate.targetSecurityGroupList || []).length === 0 && (
                            <span className="text-xs text-text-muted italic">
                              No security groups defined - add one in the Security Groups tab
                            </span>
                          )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Post-Deployment Script (targetInfra.postScript.phases) */}
              <div className="bg-bg-panel/40 p-4 rounded-xl border border-border-main/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-main/10 pb-2">
                  <div>
                    <span className="text-sm font-extrabold text-text-main block">
                      Post-Deployment Script (postScript)
                    </span>
                    <span className="text-sm font-normal text-text-muted">
                      Configure sequential SSH script phases executed on target nodes after provisioning
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onUpdateCandidate(addPostScriptPhase(editedCandidate))}
                      className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 rounded-lg text-sm font-extrabold transition cursor-pointer"
                    >
                      + Add Script Phase
                    </button>
                  </div>
                </div>

                {(editedCandidate.targetInfra.postScript?.phases || []).length === 0 ? (
                  <p className="text-sm font-normal text-text-muted italic">
                    No post-deployment script phases configured. Click &quot;+ Add Script Phase&quot; to attach bootstrap commands to all Nodes, a Node Group, or a specific Node.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {(editedCandidate.targetInfra.postScript?.phases || []).map((phase, phaseIdx) => (
                      <div
                        key={phaseIdx}
                        className="bg-bg-input/20 border border-border-main/20 p-3 rounded-lg space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-extrabold text-text-main font-mono">
                            Phase #{phaseIdx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCandidate(removePostScriptPhase(editedCandidate, phaseIdx))
                            }
                            className="px-2 py-1 text-sm font-bold text-red-400 hover:bg-red-500/10 rounded transition cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-sm font-normal text-text-muted mb-1">
                              Target Node Group ID (optional)
                            </label>
                            <input
                              type="text"
                              placeholder="Leave empty for all Node Groups"
                              value={phase.nodeGroupId || ''}
                              onChange={(e) =>
                                onUpdateCandidate(
                                  updatePostScriptPhase(
                                    editedCandidate,
                                    phaseIdx,
                                    'nodeGroupId',
                                    e.target.value
                                  )
                                )
                              }
                              className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-normal text-text-muted mb-1">
                              Target Node ID (optional)
                            </label>
                            <input
                              type="text"
                              placeholder="Leave empty for all Nodes in group"
                              value={phase.nodeId || ''}
                              onChange={(e) =>
                                onUpdateCandidate(
                                  updatePostScriptPhase(
                                    editedCandidate,
                                    phaseIdx,
                                    'nodeId',
                                    e.target.value
                                  )
                                )
                              }
                              className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-normal text-text-muted mb-1">
                              Label Selector (optional)
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. role=worker"
                              value={phase.labelSelector || ''}
                              onChange={(e) =>
                                onUpdateCandidate(
                                  updatePostScriptPhase(
                                    editedCandidate,
                                    phaseIdx,
                                    'labelSelector',
                                    e.target.value
                                  )
                                )
                              }
                              className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-normal text-text-muted mb-1">
                              SSH Username (optional)
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. cb-user"
                              value={phase.userName || ''}
                              onChange={(e) =>
                                onUpdateCandidate(
                                  updatePostScriptPhase(
                                    editedCandidate,
                                    phaseIdx,
                                    'userName',
                                    e.target.value
                                  )
                                )
                              }
                              className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                            />
                          </div>
                        </div>
                        <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(phase.continueOnError)}
                            onChange={(e) =>
                              onUpdateCandidate(
                                updatePostScriptPhase(
                                  editedCandidate,
                                  phaseIdx,
                                  'continueOnError',
                                  e.target.checked
                                )
                              )
                            }
                            className="rounded border-border-main text-emerald-500 focus:ring-emerald-500"
                          />
                          <span className="font-normal text-text-muted">Continue On Error</span>
                        </label>
                        <div>
                          <label className="block text-sm font-normal text-text-muted mb-1">
                            Shell Commands (one command per line)
                          </label>
                          <textarea
                            rows={3}
                            value={(phase.command || []).join('\n')}
                            onChange={(e) =>
                              onUpdateCandidate(
                                updatePostScriptPhase(
                                  editedCandidate,
                                  phaseIdx,
                                  'commandsText',
                                  e.target.value
                                )
                              )
                            }
                            onBlur={() =>
                              onUpdateCandidate(
                                normalizePostScriptCommands(editedCandidate, phaseIdx)
                              )
                            }
                            className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                            placeholder="sudo apt-get update -y"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Network Resources (VNet & Subnets) */}
          {effectiveTab === 'network' && (
            <div className="bg-bg-panel/40 p-4 rounded-xl border border-border-main/30 space-y-4">
              <div className="text-sm font-bold text-text-main border-b border-border-main/10 pb-1.5 font-mono">
                <span>VNet (Virtual Private Cloud) Configuration</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-text-muted mb-1">
                    VNet Resource Name
                  </label>
                  <input
                    type="text"
                    value={editedCandidate.targetVNet.name}
                    onFocus={(e) => setNamingFocusOldName(e.target.value)}
                    onChange={(e) =>
                      onUpdateCandidate(
                        tuneTargetVNetProperty(editedCandidate, 'name', e.target.value)
                      )
                    }
                    onBlur={(e) =>
                      onAlignResourceNameOnBlur('vNet', namingFocusOldName, e.target.value)
                    }
                    className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-text-muted mb-1">
                    VNet CIDR Address Block
                  </label>
                  <input
                    type="text"
                    value={editedCandidate.targetVNet.cidrBlock}
                    onChange={(e) =>
                      onUpdateCandidate(
                        tuneTargetVNetProperty(editedCandidate, 'cidrBlock', e.target.value)
                      )
                    }
                    className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                  />
                </div>
              </div>

              <div className="space-y-3 mt-4">
                <div className="flex items-center justify-between">
                  <span className="block text-sm font-bold text-text-muted font-mono">
                    Subnet Resource Blocks
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateCandidate(addTargetSubnet(editedCandidate))}
                    className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 rounded-lg text-xs font-bold transition cursor-pointer"
                  >
                    + Add Subnet
                  </button>
                </div>
                {editedCandidate.targetVNet.subnetInfoList &&
                  editedCandidate.targetVNet.subnetInfoList.map((sub, subIdx) => (
                    <div
                      key={subIdx}
                      className="bg-bg-input/20 border border-border-main/20 p-3 rounded-lg space-y-2.5"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-text-muted">
                          Subnet #{subIdx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateCandidate(deleteTargetSubnet(editedCandidate, subIdx))
                          }
                          disabled={editedCandidate.targetVNet.subnetInfoList.length <= 1}
                          className="px-2 py-1 text-xs font-bold text-red-400 hover:bg-red-500/10 rounded disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                          title={
                            editedCandidate.targetVNet.subnetInfoList.length <= 1
                              ? 'At least 1 subnet required'
                              : 'Delete subnet'
                          }
                        >
                          Delete
                        </button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-text-muted mb-1">
                            Name
                          </label>
                          <input
                            type="text"
                            value={sub.name}
                            onFocus={(e) => setNamingFocusOldName(e.target.value)}
                            onChange={(e) =>
                              onUpdateCandidate(
                                tuneTargetSubnetProperty(
                                  editedCandidate,
                                  subIdx,
                                  'name',
                                  e.target.value
                                )
                              )
                            }
                            onBlur={(e) =>
                              onAlignResourceNameOnBlur('subnet', namingFocusOldName, e.target.value)
                            }
                            className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-text-muted mb-1">
                            CIDR Block
                          </label>
                          <input
                            type="text"
                            value={sub.ipv4_CIDR}
                            onChange={(e) =>
                              onUpdateCandidate(
                                tuneTargetSubnetProperty(
                                  editedCandidate,
                                  subIdx,
                                  'ipv4_CIDR',
                                  e.target.value
                                )
                              )
                            }
                            className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-text-muted mb-1">
                            Zone{' '}
                            <span className="text-text-muted font-normal normal-case">
                              (optional)
                            </span>
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. ap-northeast-2a"
                            value={sub.zone || ''}
                            onChange={(e) =>
                              onUpdateCandidate(
                                tuneTargetSubnetProperty(
                                  editedCandidate,
                                  subIdx,
                                  'zone',
                                  e.target.value
                                )
                              )
                            }
                            className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* TAB 3: SSH Authentication Key */}
          {effectiveTab === 'sshkey' && (
            <div className="bg-bg-panel/40 p-4 rounded-xl border border-border-main/30 space-y-4">
              <div className="text-sm font-bold text-text-main border-b border-border-main/10 pb-1.5 font-mono">
                <span>SSH Credentials Resource Settings</span>
              </div>
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="block text-sm font-bold text-text-muted mb-1">
                    SSH Key Pair Name ID
                  </label>
                  <input
                    type="text"
                    value={editedCandidate.targetSshKey.name}
                    onFocus={(e) => setNamingFocusOldName(e.target.value)}
                    onChange={(e) =>
                      onUpdateCandidate(
                        tuneTargetSshKeyProperty(editedCandidate, 'name', e.target.value)
                      )
                    }
                    onBlur={(e) =>
                      onAlignResourceNameOnBlur('sshKey', namingFocusOldName, e.target.value)
                    }
                    className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-text-muted mb-1">
                    Description / Scope Tag
                  </label>
                  <input
                    type="text"
                    value={editedCandidate.targetSshKey.description || ''}
                    onChange={(e) =>
                      onUpdateCandidate(
                        tuneTargetSshKeyProperty(editedCandidate, 'description', e.target.value)
                      )
                    }
                    className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                    placeholder="e.g., Key pair created for cluster authentication"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Security Groups & Rules */}
          {effectiveTab === 'security' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-border-main/20">
                <span className="text-sm font-semibold text-text-muted">
                  {(editedCandidate.targetSecurityGroupList || []).length} Security Group(s)
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateCandidate(addTargetSecurityGroup(editedCandidate))}
                  className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  + Add Security Group
                </button>
              </div>

              {editedCandidate.targetSecurityGroupList &&
                editedCandidate.targetSecurityGroupList.map((sg, sgIdx) => (
                  <div
                    key={sgIdx}
                    className="bg-bg-panel/40 p-4 rounded-xl border border-border-main/30 space-y-4"
                  >
                    <div className="flex flex-col md:flex-row justify-between md:items-center gap-3 border-b border-border-main/10 pb-2">
                      <div className="flex-1">
                        <label className="block text-sm font-bold text-text-muted mb-1 font-sans">
                          Security Group Name
                        </label>
                        <input
                          type="text"
                          value={sg.name}
                          onFocus={(e) => setNamingFocusOldName(e.target.value)}
                          onChange={(e) =>
                            onUpdateCandidate(
                              tuneTargetSecurityGroupProperty(
                                editedCandidate,
                                sgIdx,
                                'name',
                                e.target.value
                              )
                            )
                          }
                          onBlur={(e) =>
                            onAlignResourceNameOnBlur(
                              'securityGroup',
                              namingFocusOldName,
                              e.target.value
                            )
                          }
                          className="bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1 text-sm font-mono w-full max-w-sm focus:outline-none focus:border-emerald-500/40 font-extrabold"
                        />
                      </div>
                      <div className="flex items-center gap-2 self-start">
                        <span className="text-sm text-text-muted font-semibold bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded font-mono">
                          {(sg.firewallRules || []).length} rules
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateCandidate(deleteTargetSecurityGroup(editedCandidate, sgIdx))
                          }
                          className="px-2.5 py-1 text-xs font-bold text-red-400 hover:bg-red-500/10 border border-red-400/30 hover:border-red-400/60 rounded-lg transition cursor-pointer"
                          title="Delete this Security Group"
                        >
                          Delete SG
                        </button>
                      </div>
                    </div>

                    {(sg.firewallRules || []).length > 0 && (
                      <div className="rounded-lg border border-border-main/30 overflow-hidden">
                        <div className="grid grid-cols-[1fr_1fr_1fr_2.5fr_80px] bg-bg-input/40 px-5 py-2.5 text-xs font-bold text-text-muted border-b border-border-main/20 gap-6">
                          <span>Direction</span>
                          <span>Protocol</span>
                          <span>Port Range</span>
                          <span>CIDR (Source / Destination)</span>
                          <span />
                        </div>
                        <div className="divide-y divide-border-main/15">
                          {(sg.firewallRules || []).map((rule, ruleIdx) => {
                            if (!rule) return null;
                            const dir = (rule.Direction || rule.direction || 'inbound').toLowerCase();
                            const isInbound = dir === 'inbound';
                            const proto = (rule.Protocol || rule.protocol || 'tcp').toLowerCase();
                            const protocol = proto.toUpperCase();
                            const port = rule.Ports || rule.dstPorts || rule.srcPorts || '*';
                            const cidr = rule.CIDR
                              ? rule.CIDR
                              : isInbound
                                ? rule.srcCIDR || rule.dstCIDR || '0.0.0.0/0'
                                : rule.dstCIDR || rule.srcCIDR || '0.0.0.0/0';

                            return (
                              <div
                                key={ruleIdx}
                                className="grid grid-cols-[1fr_1fr_1fr_2.5fr_80px] items-center px-5 py-3 gap-6 hover:bg-bg-input/10 transition text-sm font-mono"
                              >
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-extrabold w-fit ${
                                    isInbound
                                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                      : 'bg-yellow-500/10 text-yellow-600 dark:text-yellow-400'
                                  }`}
                                >
                                  {dir.toUpperCase()}
                                </span>
                                <span className="text-text-muted">{protocol}</span>
                                <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                                  {port}
                                </span>
                                <span className="text-text-muted truncate" title={cidr}>
                                  <span className="text-text-muted/50 text-xs mr-1">
                                    {isInbound ? 'Source:' : 'Destination:'}
                                  </span>
                                  {cidr}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateCandidate(
                                      deleteTargetFirewallRule(editedCandidate, sgIdx, ruleIdx)
                                    )
                                  }
                                  className="text-xs font-bold text-red-400 hover:text-red-300 hover:bg-red-500/10 px-2 py-1 rounded transition cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Add Target Firewall Rule form */}
                    <div className="bg-bg-input/20 border border-border-main/20 p-3.5 rounded-lg space-y-3">
                      <span className="block text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                        Add Firewall Access Rule
                      </span>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-sm font-bold text-text-muted mb-1">
                            Direction
                          </label>
                          <select
                            value={tgtRuleDir}
                            onChange={(e) => setTgtRuleDir(e.target.value)}
                            className="w-full bg-bg-input border border-border-main/40 text-text-main rounded-md px-2 py-1 text-sm focus:outline-none focus:border-emerald-500/40 cursor-pointer"
                          >
                            <option value="inbound">Inbound</option>
                            <option value="outbound">Outbound</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-bold text-text-muted mb-1">
                            Protocol
                          </label>
                          <select
                            value={tgtRuleProto}
                            onChange={(e) => setTgtRuleProto(e.target.value)}
                            className="w-full bg-bg-input border border-border-main/40 text-text-main rounded-md px-2 py-1 text-sm focus:outline-none focus:border-emerald-500/40 cursor-pointer"
                          >
                            <option value="tcp">TCP</option>
                            <option value="udp">UDP</option>
                            <option value="icmp">ICMP</option>
                            <option value="all">ALL</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-bold text-text-muted mb-1">
                            Ports
                          </label>
                          <input
                            type="text"
                            value={tgtRulePort}
                            onChange={(e) => setTgtRulePort(e.target.value)}
                            className="w-full bg-bg-input border border-border-main/40 text-text-main rounded-md px-2 py-1 text-sm focus:outline-none focus:border-emerald-500/40 font-mono"
                            placeholder="e.g., 80, 443, 22"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-bold text-text-muted mb-1">
                            Source CIDR
                          </label>
                          <input
                            type="text"
                            value={tgtRuleCidr}
                            onChange={(e) => setTgtRuleCidr(e.target.value)}
                            className="w-full bg-bg-input border border-border-main/40 text-text-main rounded-md px-2 py-1 text-sm focus:outline-none focus:border-emerald-500/40 font-mono"
                            placeholder="e.g., 0.0.0.0/0"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (!tgtRulePort) return;
                          onUpdateCandidate(
                            addTargetFirewallRule(editedCandidate, sgIdx, {
                              direction: tgtRuleDir,
                              protocol: tgtRuleProto,
                              cidr: tgtRuleCidr,
                              ports: tgtRulePort,
                            })
                          );
                          setTgtRulePort('');
                        }}
                        className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 rounded-lg text-sm font-bold transition cursor-pointer"
                      >
                        + Add Rule to SG
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}

          {/* TAB 5: NLB */}
          {effectiveTab === 'nlb' && (
            <div className="space-y-3.5">
              {(editedCandidate.targetNlbList || []).length === 0 ? (
                <div className="py-6 text-center text-text-muted text-sm italic">
                  No NLBs in this candidate.
                </div>
              ) : (
                (editedCandidate.targetNlbList || []).map((nlb, nlbIdx) => (
                  <div
                    key={nlbIdx}
                    className="bg-bg-panel/40 p-4 rounded-xl border border-border-main/30 space-y-3"
                  >
                    <div className="flex justify-between items-center text-sm font-bold text-text-main border-b border-border-main/10 pb-1.5 font-mono">
                      <span>NLB #{nlbIdx + 1}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-text-muted mb-1">Type</label>
                        <select
                          value={nlb.type || 'PUBLIC'}
                          onChange={(e) =>
                            onUpdateCandidate(
                              tuneTargetNlbProperty(editedCandidate, nlbIdx, 'type', e.target.value)
                            )
                          }
                          className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40 cursor-pointer"
                        >
                          <option value="PUBLIC">PUBLIC</option>
                          <option value="INTERNAL">INTERNAL</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-text-muted mb-1">
                          Scope
                        </label>
                        <select
                          value={nlb.scope || 'REGION'}
                          onChange={(e) =>
                            onUpdateCandidate(
                              tuneTargetNlbProperty(
                                editedCandidate,
                                nlbIdx,
                                'scope',
                                e.target.value
                              )
                            )
                          }
                          className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40 cursor-pointer"
                        >
                          <option value="REGION">REGION</option>
                          <option value="GLOBAL">GLOBAL</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-text-muted mb-1">
                          Description
                        </label>
                        <input
                          type="text"
                          value={nlb.description || ''}
                          onChange={(e) =>
                            onUpdateCandidate(
                              tuneTargetNlbProperty(
                                editedCandidate,
                                nlbIdx,
                                'description',
                                e.target.value
                              )
                            )
                          }
                          className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                        />
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-bold text-text-muted mb-2">Listener</span>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-text-muted mb-1">Protocol</label>
                          <select
                            value={nlb.listener?.protocol || 'TCP'}
                            onChange={(e) =>
                              onUpdateCandidate(
                                tuneTargetNlbProperty(
                                  editedCandidate,
                                  nlbIdx,
                                  'listener.protocol',
                                  e.target.value
                                )
                              )
                            }
                            className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40 cursor-pointer"
                          >
                            <option value="TCP">TCP</option>
                            <option value="UDP">UDP</option>
                            <option value="HTTP">HTTP</option>
                            <option value="HTTPS">HTTPS</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-text-muted mb-1">Port</label>
                          <input
                            type="text"
                            value={nlb.listener?.port || ''}
                            onChange={(e) =>
                              onUpdateCandidate(
                                tuneTargetNlbProperty(
                                  editedCandidate,
                                  nlbIdx,
                                  'listener.port',
                                  e.target.value
                                )
                              )
                            }
                            placeholder="e.g. 80"
                            className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-bold text-text-muted mb-2">
                        Target Group
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs text-text-muted mb-1">Node Group</label>
                          <select
                            value={nlb.targetGroup?.nodeGroupId || ''}
                            onChange={(e) =>
                              onUpdateCandidate(
                                tuneTargetNlbProperty(
                                  editedCandidate,
                                  nlbIdx,
                                  'targetGroup.nodeGroupId',
                                  e.target.value
                                )
                              )
                            }
                            className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40 cursor-pointer"
                          >
                            {editedCandidate.targetInfra.nodeGroups.map((ng, i) => (
                              <option key={i} value={ng.name}>
                                {ng.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-text-muted mb-1">Protocol</label>
                          <select
                            value={nlb.targetGroup?.protocol || 'TCP'}
                            onChange={(e) =>
                              onUpdateCandidate(
                                tuneTargetNlbProperty(
                                  editedCandidate,
                                  nlbIdx,
                                  'targetGroup.protocol',
                                  e.target.value
                                )
                              )
                            }
                            className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40 cursor-pointer"
                          >
                            <option value="TCP">TCP</option>
                            <option value="UDP">UDP</option>
                            <option value="HTTP">HTTP</option>
                            <option value="HTTPS">HTTPS</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-text-muted mb-1">Port</label>
                          <input
                            type="text"
                            value={nlb.targetGroup?.port || ''}
                            onChange={(e) =>
                              onUpdateCandidate(
                                tuneTargetNlbProperty(
                                  editedCandidate,
                                  nlbIdx,
                                  'targetGroup.port',
                                  e.target.value
                                )
                              )
                            }
                            placeholder="e.g. 8080"
                            className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-bold text-text-muted mb-2">
                        Health Checker
                      </span>
                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs text-text-muted mb-1">Interval (s)</label>
                          <input
                            type="number"
                            min={1}
                            value={nlb.healthChecker?.interval ?? 10}
                            onChange={(e) =>
                              onUpdateCandidate(
                                tuneTargetNlbProperty(
                                  editedCandidate,
                                  nlbIdx,
                                  'healthChecker.interval',
                                  e.target.value
                                )
                              )
                            }
                            className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-text-muted mb-1">Timeout (s)</label>
                          <input
                            type="number"
                            min={1}
                            value={nlb.healthChecker?.timeout ?? 10}
                            onChange={(e) =>
                              onUpdateCandidate(
                                tuneTargetNlbProperty(
                                  editedCandidate,
                                  nlbIdx,
                                  'healthChecker.timeout',
                                  e.target.value
                                )
                              )
                            }
                            className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-text-muted mb-1">Threshold</label>
                          <input
                            type="number"
                            min={1}
                            value={nlb.healthChecker?.threshold ?? 3}
                            onChange={(e) =>
                              onUpdateCandidate(
                                tuneTargetNlbProperty(
                                  editedCandidate,
                                  nlbIdx,
                                  'healthChecker.threshold',
                                  e.target.value
                                )
                              )
                            }
                            className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Full-width CSP Quota & Deployment Warning Banner */}
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs">
          <span className="font-bold shrink-0">⚠️ Note:</span>
          <span>
            Resource creation may fail due to account-level CSP quota limits, regional availability, or insufficient instance stock. Verify your account quotas before deployment.
          </span>
        </div>

        {/* Unified Bottom Action & Navigation Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-border-main/20 mt-4">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="w-full sm:w-auto px-4 py-2.5 bg-bg-input border border-border-main hover:bg-bg-main text-text-main font-extrabold text-xs rounded-xl transition cursor-pointer flex items-center justify-center space-x-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to 2. Migration Planning</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onDryRunValidate}
              disabled={isValidatingDryRun}
              className="w-full sm:w-auto px-4 py-2.5 bg-bg-panel border border-emerald-500/40 hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-extrabold flex items-center justify-center space-x-1.5 transition cursor-pointer shadow-sm disabled:opacity-50"
            >
              {isValidatingDryRun ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-500" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              )}
              <span>
                {isValidatingDryRun ? 'Checking Consistency...' : 'Pre-Flight Validation (Dry-Run)'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenSaveModal}
              className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-emerald-400 via-teal-400 to-teal-500 hover:from-emerald-500 hover:to-teal-600 text-slate-950 rounded-xl text-xs font-extrabold flex items-center justify-center space-x-1.5 transition cursor-pointer shadow-md shadow-emerald-500/20"
            >
              <Save className="w-3.5 h-3.5 text-slate-950" />
              <span>Save Target Cloud Model</span>
            </button>

            {onProceedToMigration && (
              <button
                type="button"
                onClick={onProceedToMigration}
                className="w-full sm:w-auto px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <span>Next: Proceed to 4. Migration Execution</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
