'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { CspCostComparisonChart } from '../CspCostComparisonChart';
import { MatchRateRadarChart } from '../MatchRateRadarChart';
import type { OnpremInfra, RecommendedInfra } from '../../../types/migration';
import { estimateCandidateMonthlyCost } from '../../../utils/costEstimate';
import { getGpuInfo, getSpecInfo } from './candidateUtils';

export interface DryRunResultState {
  open: boolean;
  valid?: boolean;
  issues: Array<{ code: string; severity: string; path: string; message: string }>;
  error?: string;
}

export interface CompareCandidatesModalProps {
  isOpen: boolean;
  candidates: RecommendedInfra[];
  selectedCandidateIndex: number;
  sourceInfra?: OnpremInfra | null;
  onSelectCandidate: (index: number) => void;
  onClose: () => void;
}

export const CompareCandidatesModal: React.FC<CompareCandidatesModalProps> = ({
  isOpen,
  candidates,
  selectedCandidateIndex,
  sourceInfra,
  onSelectCandidate,
  onClose,
}) => {
  if (!isOpen) return null;

  const getEstimatedMonthlyCost = (candidate: RecommendedInfra) =>
    estimateCandidateMonthlyCost(candidate, sourceInfra).total.toFixed(2);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="glass-panel p-6 rounded-2xl w-full max-w-[92vw] border border-border-main animate-scale-up flex flex-col max-h-[85vh]">
        {/* Modal Header */}
        <div className="flex justify-between items-center mb-4 border-b border-border-main/30 pb-3">
          <h3 className="text-base font-extrabold text-text-main flex items-center">
            <Sparkles className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mr-2" />
            Side-by-Side Candidate Comparison Matrix
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-text-muted hover:text-text-main transition p-1 hover:bg-bg-input rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Area */}
        <div className="overflow-y-auto pr-1 flex-1 space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <MatchRateRadarChart candidates={candidates} sourceInfra={sourceInfra} />
            <CspCostComparisonChart
              candidates={candidates}
              selectedIndex={selectedCandidateIndex}
              onSelectCandidate={onSelectCandidate}
              sourceInfra={sourceInfra}
            />
          </div>
          <div className="overflow-x-auto border border-border-main/50 rounded-xl bg-bg-panel/40">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border-main bg-bg-input/60 text-text-muted font-normal">
                  <th className="py-3 px-4 min-w-[170px] whitespace-nowrap font-normal text-text-muted">
                    Metric
                  </th>
                  {candidates.map((c, idx) => (
                    <th
                      key={idx}
                      className="py-3 px-4 min-w-[320px] whitespace-nowrap font-extrabold text-text-main"
                    >
                      c {idx + 1} {c.targetCloud?.csp ? `(${c.targetCloud.csp.toUpperCase()})` : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-main/40">
                <tr>
                  <td className="py-3.5 px-4 align-top font-normal text-text-muted bg-bg-input/10 whitespace-nowrap">
                    Target Cloud
                  </td>
                  {candidates.map((c, idx) => (
                    <td
                      key={idx}
                      className="py-3.5 px-4 align-top text-emerald-600 dark:text-emerald-400 font-extrabold font-mono text-sm whitespace-nowrap"
                    >
                      {c.targetCloud?.csp ? c.targetCloud.csp.toUpperCase() : '-'} /{' '}
                      {c.targetCloud?.region || '-'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-4 align-top font-normal text-text-muted bg-bg-input/10 whitespace-nowrap">
                    Match Level
                  </td>
                  {candidates.map((c, idx) => (
                    <td key={idx} className="py-3.5 px-4 align-top whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-full text-sm font-extrabold uppercase ${
                          c.status === 'highly-matched'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                            : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-4 align-top font-normal text-text-muted bg-bg-input/10 whitespace-nowrap">
                    Node Spec Allocation
                  </td>
                  {candidates.map((c, idx) => (
                    <td key={idx} className="py-3.5 px-4 align-top text-text-main font-mono text-sm">
                      <div className="divide-y divide-border-main/15">
                        {c.targetInfra.nodeGroups.map((ng, i) => {
                          const matrixGpu = getGpuInfo(getSpecInfo(c, ng.specId), ng.specId, ng);
                          return (
                            <div
                              key={i}
                              className="flex items-center justify-between gap-4 py-1.5 min-h-[34px] first:pt-0 last:pb-0 whitespace-nowrap"
                            >
                              <span className="text-text-muted font-normal shrink-0">
                                {ng.name}:
                              </span>
                              <div className="flex items-center justify-end gap-1.5 shrink-0 text-right">
                                <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                                  {ng.specId} (x{ng.nodeGroupSize})
                                </span>
                                {matrixGpu && (
                                  <span
                                    className="bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-extrabold px-1.5 py-0.5 rounded font-mono shrink-0"
                                    title={`Target Cloud GPU: ${matrixGpu.label}`}
                                  >
                                    {matrixGpu.label !== 'GPU' ? `GPU: ${matrixGpu.label}` : 'GPU'}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-4 align-top font-normal text-text-muted bg-bg-input/10 whitespace-nowrap">
                    Estimated Cost
                  </td>
                  {candidates.map((c, idx) => (
                    <td
                      key={idx}
                      className="py-3.5 px-4 align-top text-emerald-600 dark:text-emerald-400 font-extrabold font-mono whitespace-nowrap"
                    >
                      <div className="flex items-center space-x-1">
                        <DollarSign className="w-3.5 h-3.5" />
                        <span>{getEstimatedMonthlyCost(c)}</span>
                        <span className="text-sm font-normal text-text-muted">/ month</span>
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-4 align-top font-normal text-text-muted bg-bg-input/10 whitespace-nowrap">
                    Description Summary
                  </td>
                  {candidates.map((c, idx) => (
                    <td
                      key={idx}
                      className="py-3.5 px-4 align-top text-text-main font-extrabold text-sm leading-relaxed"
                    >
                      {c.description}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="mt-4 flex justify-end border-t border-border-main/30 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-bg-panel border border-border-main hover:bg-emerald-500/10 hover:border-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl text-sm font-bold cursor-pointer transition"
          >
            Close Comparison
          </button>
        </div>
      </div>
    </div>
  );
};

export interface DryRunValidationModalProps {
  result: DryRunResultState;
  onClose: () => void;
}

export const DryRunValidationModal: React.FC<DryRunValidationModalProps> = ({
  result,
  onClose,
}) => {
  if (!result.open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass-panel p-6 rounded-2xl w-full max-w-2xl border border-border-main animate-scale-up space-y-4">
        <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
          <h3 className="text-base font-extrabold text-text-main flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-500" />
            Pre-Flight Infrastructure Validation (Dry-Run)
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-text-muted hover:text-text-main transition p-1 hover:bg-bg-input rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-text-muted leading-relaxed">
          CM-Beetle dry-run validation checks 12 core consistency rules (referential integrity, spec-image architecture matching, CSP connection names, and CIDR subnet collisions) before initiating cloud provisioning.
        </p>

        {result.error ? (
          <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-red-600 dark:text-red-400">
              <AlertTriangle className="w-4 h-4 text-red-500" />
              <span>Validation Request Error</span>
            </div>
            <p className="text-text-muted">{result.error}</p>
          </div>
        ) : result.valid ? (
          <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl space-y-2">
            <div className="flex items-center gap-2 font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              <span>All 12 Pre-Flight Consistency Checks Passed!</span>
            </div>
            <p className="text-xs text-text-muted leading-relaxed">
              Target cloud specifications, OS image configurations, VNet/Subnet address spaces, and security rules are verified and ready for deployment.
            </p>
            {result.issues && result.issues.length > 0 && (
              <div className="pt-2 border-t border-emerald-500/20 space-y-1 font-mono text-xs">
                <span className="text-amber-500 font-bold">
                  Advisory Warnings ({result.issues.length}):
                </span>
                {result.issues.map((iss, i) => (
                  <div key={i} className="text-amber-400 flex items-start gap-1">
                    <span>- [{iss.code}]</span>
                    <span>{iss.message}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl space-y-3">
            <div className="flex items-center gap-2 font-extrabold text-red-600 dark:text-red-400 text-sm">
              <AlertTriangle className="w-5 h-5 text-red-500 shrink-0" />
              <span>Validation Issues Detected ({result.issues.length} issue(s))</span>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-2 pr-1 font-mono text-xs">
              {result.issues.map((iss, i) => (
                <div
                  key={i}
                  className={`p-3 rounded-lg border space-y-1 ${
                    iss.severity === 'error'
                      ? 'bg-red-500/15 border-red-500/30 text-red-400'
                      : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>[{iss.code}]</span>
                    <span className="uppercase text-xs px-1.5 py-0.5 rounded font-sans bg-bg-panel text-text-main font-extrabold">
                      {iss.severity}
                    </span>
                  </div>
                  {iss.path && <div className="text-xs text-text-muted">Path: {iss.path}</div>}
                  <div className="font-sans font-normal text-text-main">{iss.message}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-bg-panel border border-border-main hover:bg-bg-input text-text-main rounded-xl text-xs font-bold transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
