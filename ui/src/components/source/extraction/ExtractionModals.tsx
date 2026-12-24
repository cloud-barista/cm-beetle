'use client';

import React from 'react';
import { Download, Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import type { PendingConnectionDelete, ServerRow, SourceGroupRecord } from './extractionTypes';
import { SharedCredsPanel } from './SharedCredsPanel';
import { ServerConnectionsTable } from './ServerConnectionsTable';

interface CreateSourceGroupModalProps {
  isOpen: boolean;
  newGroupName: string;
  newGroupDesc: string;
  showModalCreds: boolean;
  useCommonCred: boolean;
  commonUser: string;
  commonPort: number;
  commonKey: string;
  commonPassword: string;
  modalRows: ServerRow[];
  modalCredError: string;
  isCreating: boolean;
  onClose: () => void;
  onGroupNameChange: (v: string) => void;
  onGroupDescChange: (v: string) => void;
  onToggleModalCreds: () => void;
  onToggleUseCommonCred: (v: boolean) => void;
  onCommonUserChange: (v: string) => void;
  onCommonPortChange: (v: number) => void;
  onCommonKeyChange: (v: string) => void;
  onCommonPasswordChange: (v: string) => void;
  onCommonKeyDrop: (e: React.DragEvent<HTMLElement>) => void;
  onCommonKeyFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDownloadTemplate: () => void;
  onImportFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onAddModalRow: () => void;
  onUpdateModalRow: (id: string, field: keyof ServerRow, v: string) => void;
  onDeleteModalRow: (id: string) => void;
  onKeyDropModal: (id: string, e: React.DragEvent) => void;
  onKeySelectModal: (id: string, e: React.ChangeEvent<HTMLInputElement>) => void;
  onCreateGroup: () => void;
}

export const CreateSourceGroupModal: React.FC<CreateSourceGroupModalProps> = ({
  isOpen,
  newGroupName,
  newGroupDesc,
  showModalCreds,
  useCommonCred,
  commonUser,
  commonPort,
  commonKey,
  commonPassword,
  modalRows,
  modalCredError,
  isCreating,
  onClose,
  onGroupNameChange,
  onGroupDescChange,
  onToggleModalCreds,
  onToggleUseCommonCred,
  onCommonUserChange,
  onCommonPortChange,
  onCommonKeyChange,
  onCommonPasswordChange,
  onCommonKeyDrop,
  onCommonKeyFileSelect,
  onDownloadTemplate,
  onImportFile,
  onAddModalRow,
  onUpdateModalRow,
  onDeleteModalRow,
  onKeyDropModal,
  onKeySelectModal,
  onCreateGroup,
}) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="glass-panel rounded-2xl w-full max-w-7xl max-h-[96vh] flex flex-col border border-border-main">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border-main flex-shrink-0">
          <h3 className="text-base font-bold text-text-main">New Source Group</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-bg-input text-text-muted hover:text-text-main transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-text-muted mb-1.5">
                Group Name <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. ai-stack-testbed"
                value={newGroupName}
                onChange={(e) => onGroupNameChange(e.target.value)}
                className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-text-muted mb-1.5">Description</label>
              <input
                type="text"
                placeholder="Optional description"
                value={newGroupDesc}
                onChange={(e) => onGroupDescChange(e.target.value)}
                className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <SharedCredsPanel
            show={showModalCreds}
            onToggle={onToggleModalCreds}
            enabled={useCommonCred}
            onToggleEnabled={onToggleUseCommonCred}
            user={commonUser}
            onUser={onCommonUserChange}
            port={commonPort}
            onPort={onCommonPortChange}
            pemKey={commonKey}
            onPemKey={onCommonKeyChange}
            password={commonPassword}
            onPassword={onCommonPasswordChange}
            onKeyDrop={onCommonKeyDrop}
            onKeyFileSelect={onCommonKeyFileSelect}
          />

          <div className="border border-border-main rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-bg-input/20 border-b border-border-main flex flex-wrap items-center gap-2 justify-between">
              <span className="text-sm font-semibold text-text-main">
                Server Connections{' '}
                <span className="text-xs font-normal text-text-muted">
                  (optional - can be added later)
                </span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onDownloadTemplate}
                  className="px-3 py-1.5 bg-bg-panel border border-border-main hover:bg-bg-input rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer text-text-muted"
                >
                  <Download className="w-3.5 h-3.5" /> Template (CSV)
                </button>
                <label className="px-3 py-1.5 bg-bg-panel border border-border-main hover:bg-bg-input rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer text-text-muted">
                  <Upload className="w-3.5 h-3.5" /> Import CSV / JSON / YAML
                  <input
                    type="file"
                    accept=".csv,.json,.yaml,.yml"
                    onChange={onImportFile}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={onAddModalRow}
                  className="px-3 py-1.5 bg-bg-panel border border-emerald-500/40 hover:bg-emerald-500/10 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer text-emerald-600 dark:text-emerald-400"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Server
                </button>
              </div>
            </div>
            <ServerConnectionsTable
              rows={modalRows}
              useCommonCred={useCommonCred}
              commonUser={commonUser}
              commonPort={commonPort}
              commonKey={commonKey}
              commonPassword={commonPassword}
              onUpdate={onUpdateModalRow}
              onDelete={onDeleteModalRow}
              onKeyDrop={onKeyDropModal}
              onKeyFileSelect={onKeySelectModal}
            />
          </div>
        </div>

        {modalCredError && (
          <div className="mx-6 mb-4 p-2.5 bg-red-100 dark:bg-red-950/40 border border-red-300 dark:border-red-800/40 text-red-600 dark:text-red-400 text-sm rounded-lg flex-shrink-0">
            {modalCredError}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border-main flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 bg-bg-input border border-border-main hover:bg-bg-panel rounded-xl text-sm font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!newGroupName.trim() || isCreating}
            onClick={onCreateGroup}
            className="px-4 py-2.5 bg-emerald-500 text-slate-950 hover:bg-emerald-600 rounded-xl text-sm font-bold cursor-pointer disabled:opacity-50 flex items-center gap-2"
          >
            {isCreating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Creating...
              </>
            ) : (
              'Create Source Group'
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

interface DeleteSourceGroupModalProps {
  group: SourceGroupRecord | null;
  confirmText: string;
  isDeleting: boolean;
  error: string;
  onConfirmTextChange: (v: string) => void;
  onClose: () => void;
  onConfirm: (sgId: string) => void;
}

export const DeleteSourceGroupModal: React.FC<DeleteSourceGroupModalProps> = ({
  group,
  confirmText,
  isDeleting,
  error,
  onConfirmTextChange,
  onClose,
  onConfirm,
}) => {
  if (!group) return null;
  const isMatched = confirmText === group.name;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass-panel p-6 rounded-2xl w-full max-w-md border border-border-main animate-scale-up">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-base font-bold text-text-main flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-red-500" /> Delete Source Group
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="text-text-muted hover:text-text-main transition p-1 hover:bg-bg-input rounded-lg cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <p className="text-sm text-text-muted leading-relaxed">
            Are you sure you want to delete the source group{' '}
            <strong className="text-text-main">&quot;{group.name}&quot;</strong>? This will
            permanently delete the group and all its registered server connection entries. This
            cannot be undone.
          </p>

          <div className="space-y-1.5 pt-1">
            <label className="block text-xs font-bold text-text-muted">
              To confirm, type{' '}
              <span className="font-mono bg-bg-panel px-1 py-0.5 rounded border border-border-main/60 text-text-main select-all">
                {group.name}
              </span>{' '}
              in the box below:
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => onConfirmTextChange(e.target.value)}
              placeholder="Type the source group name to delete"
              className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-red-500 font-bold font-mono"
              disabled={isDeleting}
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 bg-red-500/10 text-red-500 px-4 py-3 rounded-xl text-xs font-semibold border border-red-500/20">
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isDeleting}
              className="px-4 py-2 bg-bg-panel border border-border-main text-text-main rounded-xl text-sm font-semibold hover:bg-bg-input transition cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirm(group.id)}
              disabled={isDeleting || !isMatched}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition flex items-center gap-1.5 ${
                isDeleting || !isMatched
                  ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed'
                  : 'bg-red-500 hover:bg-red-600 text-white cursor-pointer shadow-md shadow-red-500/20'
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

interface DeleteConnectionModalProps {
  connection: PendingConnectionDelete | null;
  confirmText: string;
  isDeleting: boolean;
  error: string;
  onConfirmTextChange: (v: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export const DeleteConnectionModal: React.FC<DeleteConnectionModalProps> = ({
  connection,
  confirmText,
  isDeleting,
  error,
  onConfirmTextChange,
  onClose,
  onConfirm,
}) => {
  if (!connection) return null;
  const isMatched = confirmText === connection.name;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass-panel p-6 rounded-2xl w-full max-w-md border border-border-main animate-scale-up">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-base font-bold text-text-main flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-red-500" /> Delete Server Connection
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="text-text-muted hover:text-text-main transition p-1 hover:bg-bg-input rounded-lg cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <p className="text-sm text-text-muted leading-relaxed">
            Are you sure you want to delete the server connection{' '}
            <strong className="text-text-main">&quot;{connection.name}&quot;</strong>? This will
            permanently remove the server from this source group.
          </p>

          <div className="space-y-1.5 pt-1">
            <label className="block text-xs font-bold text-text-muted">
              To confirm, type{' '}
              <span className="font-mono bg-bg-panel px-1 py-0.5 rounded border border-border-main/60 text-text-main select-all">
                {connection.name}
              </span>{' '}
              in the box below:
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => onConfirmTextChange(e.target.value)}
              placeholder="Type the server name/IP to delete"
              className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-red-500 font-bold font-mono"
              disabled={isDeleting}
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 bg-red-500/10 text-red-500 px-4 py-3 rounded-xl text-xs font-semibold border border-red-500/20">
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isDeleting}
              className="px-4 py-2 bg-bg-panel border border-border-main text-text-main rounded-xl text-sm font-semibold hover:bg-bg-input transition cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isDeleting || !isMatched}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition flex items-center gap-1.5 ${
                isDeleting || !isMatched
                  ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed'
                  : 'bg-red-500 hover:bg-red-600 text-white cursor-pointer shadow-md shadow-red-500/20'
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
