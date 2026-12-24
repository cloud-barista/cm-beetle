'use client';

import React from 'react';
import { Activity, AlertTriangle, Loader2, RefreshCw, Trash2, X, Zap } from 'lucide-react';
import type { CheckSSHReadyResponse } from '../../../types/migration';
import type { LiveNlbItem } from './overviewTypes';

export interface DeleteInfraModalProps {
  isOpen: boolean;
  infraId: string;
  detectedNlbs: LiveNlbItem[];
  deleteConfirmText: string;
  deleteDataDisks: boolean;
  isDeleting: boolean;
  deleteStage: 'idle' | 'deleting-nlb' | 'deleting-infra';
  deleteError: string;
  onChangeConfirmText: (text: string) => void;
  onChangeDeleteDataDisks: (checked: boolean) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export const DeleteInfraModal: React.FC<DeleteInfraModalProps> = ({
  isOpen,
  infraId,
  detectedNlbs,
  deleteConfirmText,
  deleteDataDisks,
  isDeleting,
  deleteStage,
  deleteError,
  onChangeConfirmText,
  onChangeDeleteDataDisks,
  onConfirm,
  onClose,
}) => {
  if (!isOpen || !infraId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass-panel p-6 rounded-2xl w-full max-w-md border border-border-main animate-scale-up space-y-4">
        <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
          <h3 className="text-base font-bold text-text-main flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-red-500" />
            Delete Migrated Infrastructure
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="text-text-muted hover:text-text-main transition p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-text-muted leading-relaxed">
          Are you sure you want to delete{' '}
          <strong className="text-text-main">&quot;{infraId}&quot;</strong>? This will release all cloud VMs, subnets, and VPC network allocations.
        </p>

        {detectedNlbs.length > 0 && (
          <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl space-y-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-amber-500">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Attached Managed NLB Detected (
                {detectedNlbs.map((n) => n.name || n.id).join(', ')})
              </span>
            </div>
            <p className="text-text-muted leading-relaxed">
              To prevent cloud dependency locks (ENI release), Beetle UX Lab will orchestrate teardown in 2 sequential stages:
            </p>
            <div className="space-y-1 font-mono text-xs text-text-main">
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold shrink-0">
                  Stage 1
                </span>
                <span>
                  Terminate &amp; Detach Managed NLB (
                  {detectedNlbs.map((n) => n.name || n.id).join(', ')})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold shrink-0">
                  Stage 2
                </span>
                <span>Terminate Compute Nodes, Security Groups &amp; VNet</span>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-start gap-2.5 p-3 bg-bg-panel/60 border border-border-main/50 rounded-xl">
          <input
            id="delete-attached-data-disks"
            type="checkbox"
            checked={deleteDataDisks}
            onChange={(e) => onChangeDeleteDataDisks(e.target.checked)}
            disabled={isDeleting}
            className="mt-0.5 rounded border-border-main text-emerald-500 focus:ring-emerald-500 cursor-pointer"
          />
          <label
            htmlFor="delete-attached-data-disks"
            className="text-sm text-text-main cursor-pointer leading-snug"
          >
            <span className="font-bold block">Delete attached Data Disks</span>
            <span className="text-xs font-normal text-text-muted">
              Leave unchecked (default) to preserve and detach Data Disks after VM teardown.
            </span>
          </label>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-text-muted">
            To confirm, type{' '}
            <span className="font-mono bg-bg-panel px-1 py-0.5 rounded text-text-main">
              {infraId}
            </span>{' '}
            in the box below:
          </label>
          <input
            type="text"
            value={deleteConfirmText}
            onChange={(e) => onChangeConfirmText(e.target.value)}
            placeholder="Type the infra name to delete"
            className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-sm font-bold font-mono focus:outline-none focus:ring-1 focus:ring-red-500"
            disabled={isDeleting}
          />
        </div>

        {deleteError && (
          <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-semibold rounded-xl">
            {deleteError}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2 bg-bg-panel border border-border-main text-text-main rounded-xl text-sm font-semibold hover:bg-bg-input transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting || deleteConfirmText !== infraId}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 transition ${
              isDeleting || deleteConfirmText !== infraId
                ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed'
                : 'bg-red-500 hover:bg-red-600 text-white cursor-pointer shadow-lg shadow-red-500/20'
            }`}
          >
            {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
            {deleteStage === 'deleting-nlb'
              ? 'Step 1/2: Detaching NLB...'
              : deleteStage === 'deleting-infra'
                ? 'Step 2/2: Terminating Infra...'
                : 'Confirm Delete'}
          </button>
        </div>
      </div>
    </div>
  );
};

export interface DeleteStorageModalProps {
  isOpen: boolean;
  storageName: string;
  confirmText: string;
  forceDelete: boolean;
  preferAsync: boolean;
  isDeleting: boolean;
  error: string;
  onChangeConfirmText: (text: string) => void;
  onChangeForceDelete: (checked: boolean) => void;
  onChangePreferAsync: (checked: boolean) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export const DeleteStorageModal: React.FC<DeleteStorageModalProps> = ({
  isOpen,
  storageName,
  confirmText,
  forceDelete,
  preferAsync,
  isDeleting,
  error,
  onChangeConfirmText,
  onChangeForceDelete,
  onChangePreferAsync,
  onConfirm,
  onClose,
}) => {
  if (!isOpen || !storageName) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass-panel p-6 rounded-2xl w-full max-w-3xl border border-border-main animate-scale-up space-y-5 font-sans shadow-2xl">
        <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
          <h3 className="text-base font-extrabold text-text-main flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-red-500" />
            Delete Object Storage
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="text-text-muted hover:text-text-main transition p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-text-muted leading-relaxed">
          Are you sure you want to delete Object Storage{' '}
          <strong className="text-text-main font-mono">&quot;{storageName}&quot;</strong>? This will permanently release the bucket resource and its metadata.
        </p>

        <div className="space-y-1.5 p-4 bg-bg-panel/50 border border-border-main/40 rounded-xl">
          <label className="block text-xs font-bold text-text-muted">
            To confirm deletion, type{' '}
            <span className="font-mono bg-bg-input px-1.5 py-0.5 rounded text-emerald-600 dark:text-emerald-400 font-extrabold">
              {storageName}
            </span>{' '}
            in the box below:
          </label>
          <input
            type="text"
            value={confirmText}
            onChange={(e) => onChangeConfirmText(e.target.value)}
            placeholder="Type the object storage name to delete"
            className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-sm font-bold font-mono focus:outline-none focus:ring-1 focus:ring-red-500"
            disabled={isDeleting}
          />
        </div>

        <div className="p-4 bg-bg-panel/50 border border-border-main/40 rounded-xl">
          <label className="flex items-start gap-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={forceDelete}
              onChange={(e) => onChangeForceDelete(e.target.checked)}
              className="w-4.5 h-4.5 accent-red-500 cursor-pointer rounded shrink-0 mt-0.5"
            />
            <div className="text-xs font-mono">
              <span className="font-extrabold text-text-main block">Force Delete (option=force)</span>
              <span className="text-text-muted font-sans text-xs block mt-0.5">
                Forcefully delete bucket along with all stored objects. (Uncheck for standard empty bucket deletion)
              </span>
            </div>
          </label>
        </div>

        {error && (
          <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-semibold rounded-xl">
            {error}
          </div>
        )}

        <div className="border-t border-border-main/40 pt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 font-sans">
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

          <div className="flex items-center justify-end space-x-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isDeleting}
              className="px-5 py-2.5 bg-bg-input hover:bg-bg-main border border-border-main text-text-main font-bold text-sm rounded-xl transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isDeleting || confirmText !== storageName}
              className={`px-6 py-2.5 rounded-xl text-sm font-extrabold flex items-center gap-2 transition ${
                isDeleting || confirmText !== storageName
                  ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed'
                  : 'bg-red-500 hover:bg-red-600 text-white cursor-pointer shadow-lg shadow-red-500/20'
              }`}
            >
              {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
              Confirm Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export interface DeleteNlbConfirmModalProps {
  nlbName: string | null;
  isDeleting: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export const DeleteNlbConfirmModal: React.FC<DeleteNlbConfirmModalProps> = ({
  nlbName,
  isDeleting,
  onConfirm,
  onClose,
}) => {
  if (!nlbName) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass-panel p-6 rounded-2xl w-full max-w-md border border-border-main animate-scale-up space-y-4">
        <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
          <h3 className="text-base font-bold text-text-main flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-red-500" />
            <span>Delete Managed NLB</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="text-text-muted hover:text-text-main transition p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-text-muted leading-relaxed">
          Are you sure you want to delete Managed NLB{' '}
          <strong className="text-text-main font-mono">&quot;{nlbName}&quot;</strong>?
          Compute nodes and network resources will remain intact.
        </p>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2 bg-bg-panel border border-border-main text-text-main rounded-xl text-sm font-semibold hover:bg-bg-input transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 transition bg-red-500 hover:bg-red-600 text-white cursor-pointer shadow-lg shadow-red-500/20 disabled:opacity-50"
          >
            {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Confirm Delete</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export interface InfraSshReadyModalProps {
  isOpen: boolean;
  selectedInfraId: string;
  isChecking: boolean;
  sshError: string;
  sshCooldownSec: number;
  sshReadyData: CheckSSHReadyResponse | null;
  onRecheck: () => void;
  onClose: () => void;
}

export const InfraSshReadyModal: React.FC<InfraSshReadyModalProps> = ({
  isOpen,
  selectedInfraId,
  isChecking,
  sshError,
  sshCooldownSec,
  sshReadyData,
  onRecheck,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass-panel p-6 rounded-2xl w-full max-w-3xl border border-border-main animate-scale-up space-y-4 max-h-[85vh] overflow-y-auto">
        <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
          <h3 className="text-base font-extrabold text-text-main flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-500" />
            <span>CM-Beetle SSH Readiness Verification ({selectedInfraId})</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-text-muted hover:text-text-main transition p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isChecking ? (
          <div className="p-8 text-center space-y-3 bg-bg-input rounded-xl border border-border-main/30">
            <RefreshCw className="w-6 h-6 animate-spin text-emerald-500 mx-auto" />
            <p className="text-sm font-mono text-text-muted">
              Checking SSH readiness across provisioned Nodes...
            </p>
          </div>
        ) : sshError ? (
          <div className="p-5 rounded-xl border bg-amber-500/10 border-amber-500/30 space-y-2 text-center">
            <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
            <h4 className="text-sm font-extrabold font-mono text-amber-500">{sshError}</h4>
            {sshCooldownSec > 0 && (
              <p className="text-xs font-mono text-text-muted">
                Cooldown active: {sshCooldownSec}s remaining (30s interval enforced by CM-Beetle).
              </p>
            )}
          </div>
        ) : sshReadyData ? (
          <div className="space-y-4">
            <div
              className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                sshReadyData.ready
                  ? 'bg-emerald-500/10 border-emerald-500/30'
                  : 'bg-amber-500/10 border-amber-500/30'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                      sshReadyData.ready
                        ? 'bg-emerald-500/20 text-emerald-500'
                        : 'bg-amber-500/20 text-amber-500'
                    }`}
                  >
                    {sshReadyData.ready ? 'ALL NODES SSH READY' : 'PARTIAL OR PENDING SSH'}
                  </span>
                  <span className="text-sm font-extrabold text-text-main font-mono">
                    {sshReadyData.readyNodes} / {sshReadyData.totalNodes} Nodes Ready
                  </span>
                </div>
                <p className="text-xs font-mono text-text-muted">{sshReadyData.message}</p>
              </div>
              <div className="text-xs font-mono text-text-muted text-right">
                <div>Checked At:</div>
                <div className="font-extrabold text-text-main">{sshReadyData.checkedAt}</div>
              </div>
            </div>

            {sshReadyData.nodeStatus && sshReadyData.nodeStatus.length > 0 && (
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
                    {sshReadyData.nodeStatus.map((ns, i) => (
                      <tr key={i} className="hover:bg-bg-input/40">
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
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}

        <div className="flex items-center justify-between pt-2 border-t border-border-main/20">
          <span className="text-xs font-mono text-text-muted">
            {sshCooldownSec > 0 ? `Next check available in ${sshCooldownSec}s` : 'Ready to re-check'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRecheck}
              disabled={sshCooldownSec > 0 || isChecking}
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
