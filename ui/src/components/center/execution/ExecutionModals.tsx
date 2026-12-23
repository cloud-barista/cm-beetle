'use client';

import React from 'react';
import { Activity, AlertTriangle, RefreshCw, Trash2, X } from 'lucide-react';
import type { MigrationJob } from '../../../store/migrationStore';
import type { CheckSSHReadyResponse } from '../../../types/migration';

export interface SshReadyModalState {
  open: boolean;
  infraId: string;
  filterNodeName?: string;
  loading: boolean;
  response?: CheckSSHReadyResponse;
  error?: string;
}

export interface SshReadyModalProps {
  state: SshReadyModalState;
  sshCooldownSec: number;
  onRecheck: (filterNodeName?: string) => void;
  onClose: () => void;
}

export const SshReadyModal: React.FC<SshReadyModalProps> = ({
  state,
  sshCooldownSec,
  onRecheck,
  onClose,
}) => {
  if (!state.open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass-panel p-6 rounded-2xl w-full max-w-3xl border border-border-main animate-scale-up space-y-4 max-h-[85vh] overflow-y-auto">
        <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
          <h3 className="text-base font-extrabold text-text-main flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-500" />
            <span>CM-Beetle SSH Readiness Verification (GET /ssh-ready?option=detail)</span>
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
          {state.loading ? (
            <div className="p-8 text-center space-y-3 bg-bg-input rounded-xl border border-border-main/30">
              <RefreshCw className="w-6 h-6 animate-spin text-emerald-500 mx-auto" />
              <p className="text-sm font-mono text-text-muted">
                Checking SSH readiness across provisioned Nodes via CM-Beetle...
              </p>
            </div>
          ) : state.error ? (
            <div className="p-5 rounded-xl border bg-amber-500/10 border-amber-500/30 space-y-2 text-center">
              <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
              <h4 className="text-sm font-extrabold font-mono text-amber-500">{state.error}</h4>
              {sshCooldownSec > 0 && (
                <p className="text-xs font-mono text-text-muted">
                  Rate-limit cooldown active: {sshCooldownSec}s remaining (30s interval enforced by backend).
                </p>
              )}
            </div>
          ) : state.response ? (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  state.response.ready
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-amber-500/10 border-amber-500/30'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                        state.response.ready
                          ? 'bg-emerald-500/20 text-emerald-500'
                          : 'bg-amber-500/20 text-amber-500'
                      }`}
                    >
                      {state.response.ready ? 'ALL NODES SSH READY' : 'PARTIAL OR PENDING SSH'}
                    </span>
                    <span className="text-sm font-extrabold text-text-main font-mono">
                      {state.response.readyNodes} / {state.response.totalNodes} Nodes Ready
                    </span>
                  </div>
                  <p className="text-xs font-mono text-text-muted">{state.response.message}</p>
                </div>
                <div className="text-xs font-mono text-text-muted text-right">
                  <div>Checked At:</div>
                  <div className="font-extrabold text-text-main">{state.response.checkedAt}</div>
                </div>
              </div>

              {state.response.nodeStatus && state.response.nodeStatus.length > 0 && (
                <div className="overflow-x-auto border border-border-main/50 rounded-xl">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-border-main bg-bg-input/60 text-text-muted font-normal">
                        <th className="py-2.5 px-3">Node Name</th>
                        <th className="py-2.5 px-3">Public IP</th>
                        <th className="py-2.5 px-3">Private IP</th>
                        <th className="py-2.5 px-3">SSH User / Port</th>
                        <th className="py-2.5 px-3">SSH Status</th>
                        <th className="py-2.5 px-3">Diagnostic Message</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-main/40 font-mono text-xs">
                      {state.response.nodeStatus.map((ns, i) => {
                        const isHighlighted =
                          state.filterNodeName &&
                          (ns.name === state.filterNodeName || ns.id === state.filterNodeName);
                        return (
                          <tr
                            key={i}
                            className={isHighlighted ? 'bg-emerald-500/10' : 'hover:bg-bg-input/40'}
                          >
                            <td className="py-2.5 px-3 font-extrabold text-text-main">
                              {ns.name || ns.id}
                            </td>
                            <td className="py-2.5 px-3 font-extrabold text-emerald-500">
                              {ns.publicIP || '-'}
                            </td>
                            <td className="py-2.5 px-3 text-text-muted">{ns.privateIP || '-'}</td>
                            <td className="py-2.5 px-3 text-text-main">
                              {ns.username || 'cb-user'}:{ns.sshPort || 22}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`px-2 py-0.5 rounded font-bold border ${
                                  ns.sshReady
                                    ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                                    : 'bg-red-500/15 text-red-500 border-red-500/30'
                                }`}
                              >
                                {ns.sshReady ? 'READY' : 'NOT READY'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-text-muted">
                              {ns.error || 'SSH handshake verified'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-border-main/20">
          <span className="text-xs font-mono text-text-muted">
            {sshCooldownSec > 0 ? `Next check available in ${sshCooldownSec}s` : 'Ready to re-check'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onRecheck(state.filterNodeName)}
              disabled={sshCooldownSec > 0 || state.loading}
              className="px-4 py-2 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 border border-emerald-500/30 text-emerald-500 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              {sshCooldownSec > 0 ? `Wait ${sshCooldownSec}s` : 'Re-Check SSH'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 bg-bg-panel border border-border-main text-text-main hover:bg-bg-input rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export interface DeleteJobRecordModalProps {
  job: MigrationJob | null;
  confirmText: string;
  onChangeConfirmText: (value: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export const DeleteJobRecordModal: React.FC<DeleteJobRecordModalProps> = ({
  job,
  confirmText,
  onChangeConfirmText,
  onConfirm,
  onClose,
}) => {
  if (!job) return null;

  const isConfirmed = confirmText === job.infraId;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass-panel p-6 rounded-2xl w-full max-w-md border border-border-main animate-scale-up space-y-4">
        <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
          <h3 className="text-base font-bold text-text-main flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-red-500" />
            <span>Delete Migration Request Record</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-text-muted hover:text-text-main transition p-1 hover:bg-bg-input rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <p className="text-xs text-text-muted leading-relaxed">
            Are you sure you want to remove the migration request record for target infra{' '}
            <strong className="text-text-main">&quot;{job.infraId}&quot;</strong> (
            <span className="font-mono text-emerald-400">{job.reqId || 'Pending'}</span>) from the Queue?
          </p>
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-400 font-mono">
            ⚠️ Note: This action only removes the UI queue request record. Physical cloud infrastructure resources will NOT be deleted.
          </div>

          <div className="space-y-1.5 pt-1">
            <label className="block text-xs font-bold text-text-muted">
              To confirm deletion, type{' '}
              <span className="font-mono bg-bg-panel px-1.5 py-0.5 rounded border border-border-main/60 text-emerald-400 select-all">
                {job.infraId}
              </span>{' '}
              below:
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => onChangeConfirmText(e.target.value)}
              placeholder={`Type "${job.infraId}" to confirm`}
              className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-red-500 font-bold font-mono"
              autoFocus
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-bg-panel border border-border-main text-text-main rounded-xl text-xs font-semibold hover:bg-bg-input transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={!isConfirmed}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                !isConfirmed
                  ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed'
                  : 'bg-red-500 hover:bg-red-600 text-white cursor-pointer shadow-md shadow-red-500/20'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Confirm Delete</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
