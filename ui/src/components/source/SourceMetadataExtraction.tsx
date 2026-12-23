'use client';

import React, { useState, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useMigrationStore, DEMO_SOURCE_INFRA } from '../../store/migrationStore';
import { SAMPLE_9_NODE_TESTBED_INFRA, SAMPLE_MIGRATION_TESTBED_INFRA } from '../../data/sample15NodeInfra';
import { honeybeeApi } from '../../api/client';
import { SaveRevisionModal } from '../common/SaveRevisionModal';
import { ActiveModelBanner } from '../common/ActiveModelBanner';
import { ModelToast } from '../common/ModelToast';
import { UnsavedConfirmModal } from '../common/UnsavedConfirmModal';
import { buildDefaultModelName, isBuiltInSampleModel } from '../../utils/modelFormat';
import {
  Plus, Server, Key, Upload, CheckCircle2, XCircle,
  RefreshCw, FileText, ChevronRight, Download, Trash2,
  AlertCircle, Loader2, ChevronDown, ChevronUp, Play, X, Save,
  Database, ArrowRight, Cpu, HardDrive, Network, Copy
} from 'lucide-react';

// Normalize PEM private key (handles both multiline .pem and _oneline.pem with literal \n)
const normalizePemKey = (raw: string): string =>
  String(raw || '').trim().replace(/\\n/g, '\n');

// Calculate UTF-8 byte length of a PEM key string for badge display
const getPemByteSize = (pem: string): string => {
  if (!pem) return '0';
  return new Blob([pem]).size.toLocaleString();
};

// A plain SSH username never looks like this — treat long base64-like
// strings as leaked secret material (e.g. a private key) rather than a
// real username, and avoid rendering it in full.
const looksLikeSecret = (value: string): boolean =>
  value.length > 32 && /^[A-Za-z0-9+/=]+$/.test(value);

// Some backends return the username base64-encoded rather than encrypted.
// If we can decode it into a short, printable string, show the decoded
// value in full instead of treating it as an opaque secret.
const tryDecodeBase64Username = (value: string): string | null => {
  try {
    const decoded = atob(value);
    if (decoded && decoded.length <= 64 && /^[\x20-\x7E]+$/.test(decoded)) {
      return decoded;
    }
  } catch {
    // not valid base64 — fall through
  }
  return null;
};

// ─────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────

interface ServerRow {
  localId: string;
  connId: string;         // empty = not yet registered
  name: string;
  description: string;
  ip: string;
  port: string;
  user: string;
  privateKey: string;
  password: string;
  authMode: 'key' | 'password';
  connectionStatus: string;
  agentStatus: string;
  connectionFailedMsg: string;
  agentFailedMsg: string;
}

// A connection needs at least one authentication method
const hasAuth = (row: ServerRow, useCommonCred: boolean, commonKey: string, commonPassword: string): boolean =>
  !!(row.privateKey || row.password || (useCommonCred && (commonKey || commonPassword)));

// ─────────────────────────────────────────────────────────
// StatusPill
// ─────────────────────────────────────────────────────────

const StatusPill = ({
  status, failedMsg, successLabel = 'OK', failLabel = 'Failed',
}: { status: string; failedMsg?: string; successLabel?: string; failLabel?: string }) => {
  if (!status) return <span className="text-text-muted text-xs">-</span>;
  if (status === 'success')
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800/40 rounded-full text-xs font-semibold">
        <CheckCircle2 className="w-3 h-3" />{successLabel}
      </span>
    );
  return (
    <span title={failedMsg} className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-300 dark:border-red-800/40 rounded-full text-xs font-semibold cursor-help">
      <XCircle className="w-3 h-3" />{failLabel}
    </span>
  );
};

// ─────────────────────────────────────────────────────────
// Shared Credentials panel (reused in both modal and inline)
// ─────────────────────────────────────────────────────────

interface SharedCredsProps {
  show: boolean; onToggle: () => void;
  enabled: boolean; onToggleEnabled: (v: boolean) => void;
  user: string; onUser: (v: string) => void;
  port: number; onPort: (v: number) => void;
  pemKey: string; onPemKey: (v: string) => void;
  password: string; onPassword: (v: string) => void;
  onKeyDrop: (e: React.DragEvent<HTMLElement>) => void;
  onKeyFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  locked?: boolean;
}

const SharedCredsPanel: React.FC<SharedCredsProps> = ({
  show, onToggle, enabled, onToggleEnabled, user, onUser, port, onPort, pemKey, onPemKey, password, onPassword, onKeyDrop, onKeyFileSelect, locked = false,
}) => (
  <div className="border border-border-main rounded-xl overflow-hidden">
    <button
      onClick={onToggle}
      className="w-full px-4 py-3 flex items-center justify-between text-sm font-semibold text-text-muted hover:text-text-main bg-bg-input/20 hover:bg-bg-input/40 transition cursor-pointer"
    >
      <span className="flex items-center gap-2">
        <Key className="w-4 h-4 text-teal-400" />
        Shared SSH Credentials
        {enabled && <span className="text-xs text-teal-500 font-normal">(enabled - blank fields inherit these values)</span>}
      </span>
      {show ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
    </button>
    {show && (
      <div className="px-4 py-4 bg-bg-input/5 border-t border-border-main">
        {locked && (
          <p className="text-xs text-text-muted mb-3 flex items-center gap-1.5">
            <Key className="w-3.5 h-3.5" /> Locked: this group already has registered connections, so shared credentials can no longer be edited.
          </p>
        )}
        <label className={`inline-flex items-center gap-2 mb-3 ${locked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
          <input type="checkbox" disabled={locked} checked={enabled} onChange={e => onToggleEnabled(e.target.checked)} className="sr-only peer" />
          <div className="relative w-9 h-5 bg-bg-input peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-slate-400 after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-teal-600" />
          <span className="text-sm text-text-muted">Enable Auto Inherit</span>
        </label>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-normal text-text-muted mb-1">SSH Username</label>
            <input type="text" disabled={!enabled || locked} value={user} onChange={e => onUser(e.target.value)} className="w-full bg-bg-input border border-border-main disabled:opacity-40 text-text-main rounded-lg px-3 py-2 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-teal-500" />
          </div>
          <div>
            <label className="block text-xs font-normal text-text-muted mb-1">SSH Port</label>
            <input type="number" disabled={!enabled || locked} value={port} onChange={e => onPort(Number(e.target.value))} className="w-full bg-bg-input border border-border-main disabled:opacity-40 text-text-main rounded-lg px-3 py-2 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-teal-500" />
          </div>
          <div>
            <label className="block text-xs font-normal text-text-muted mb-1">Password</label>
            <input type="password" disabled={!enabled || locked} placeholder="Optional if using key" value={password} onChange={e => onPassword(e.target.value)} className="w-full bg-bg-input border border-border-main disabled:opacity-40 text-text-main rounded-lg px-3 py-2 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-teal-500" />
          </div>
          <div>
            <label className="block text-xs font-normal text-text-muted mb-1">Private Key (PEM)</label>
            {pemKey ? (
              <div
                onDragOver={e => e.preventDefault()}
                onDrop={!locked && enabled ? onKeyDrop : undefined}
                className={`w-full bg-teal-500/10 border border-teal-500/40 rounded-lg px-3 py-2 flex items-center justify-between gap-2 ${(!enabled || locked) ? 'opacity-40 pointer-events-none' : ''}`}
              >
                <span className="text-xs font-extrabold text-teal-600 dark:text-teal-400 truncate">
                  ✓ SSH Private Key Loaded ({getPemByteSize(pemKey)} bytes)
                </span>
                {!locked && enabled && (
                  <div className="flex items-center gap-1 shrink-0">
                    <label className="p-1 rounded hover:bg-bg-panel text-teal-600 dark:text-teal-400 cursor-pointer" title="Replace .pem file">
                      <Upload className="w-3.5 h-3.5" />
                      <input type="file" accept=".pem,.key,.txt" onChange={onKeyFileSelect} className="hidden" />
                    </label>
                    <button
                      type="button"
                      onClick={() => onPemKey('')}
                      className="p-1 rounded hover:bg-red-500/15 text-text-muted hover:text-red-400 cursor-pointer"
                      title="Clear Private Key"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <label
                onDragOver={e => e.preventDefault()}
                onDrop={!locked && enabled ? onKeyDrop : undefined}
                className={`w-full bg-bg-input hover:bg-bg-panel border border-dashed border-border-main hover:border-teal-500/50 rounded-lg px-3 py-2 text-xs font-extrabold text-text-muted hover:text-text-main flex items-center justify-center gap-1.5 transition ${(!enabled || locked) ? 'opacity-40 pointer-events-none cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <Upload className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                <span>Drop .pem file here</span>
                <input type="file" disabled={!enabled || locked} accept=".pem,.key,.txt" onChange={onKeyFileSelect} className="hidden" />
              </label>
            )}
          </div>
        </div>
        {!locked && enabled && !password && !pemKey && (
          <p className="text-xs text-amber-600 dark:text-amber-400 mt-2">Provide a Password or Private Key (at least one is required to connect).</p>
        )}
      </div>
    )}
  </div>
);

// ─────────────────────────────────────────────────────────
// Server table row renderer
// ─────────────────────────────────────────────────────────

interface RowProps {
  row: ServerRow; idx: number;
  useCommonCred: boolean; commonUser: string; commonPort: number; commonKey: string; commonPassword: string;
  onUpdate: (id: string, field: keyof ServerRow, v: string) => void;
  onDelete: (id: string) => void;
  onReset?: (id: string) => void;
  onKeyDrop: (id: string, e: React.DragEvent) => void;
  onKeyFileSelect: (id: string, e: React.ChangeEvent<HTMLInputElement>) => void;
}

const ServerTableRow: React.FC<RowProps> = ({
  row, idx, useCommonCred, commonUser, commonPort, commonKey, commonPassword, onUpdate, onDelete, onReset, onKeyDrop, onKeyFileSelect,
}) => {
  const isRegistered = !!row.connId;
  const isDraft = !isRegistered && !!(row.name || row.ip);
  const authOk = isRegistered || hasAuth(row, useCommonCred, commonKey, commonPassword);
  return (
    <tr className={`transition ${isRegistered ? 'bg-emerald-500/[0.015]' : 'hover:bg-bg-input/20'}`}>
      <td className="py-2.5 px-3 text-center text-text-muted text-xs">
        {idx + 1}
        {isDraft && <div className="mt-1 text-xs font-extrabold text-amber-600 dark:text-amber-400">Draft</div>}
      </td>

      <td className="py-2.5 px-3">
        {isRegistered ? (
          <div className="px-2">
            <span className="text-sm text-text-main font-extrabold block">{row.name || '-'}</span>
            {row.description && <span className="text-xs text-text-muted block truncate max-w-[260px]" title={row.description}>{row.description}</span>}
          </div>
        ) : (
          <div className="space-y-1">
            <input type="text" value={row.name} onChange={e => onUpdate(row.localId, 'name', e.target.value)} placeholder="Server name"
              className="w-full bg-bg-input border border-border-main rounded-lg px-2 py-1.5 text-sm font-extrabold text-text-main focus:outline-none focus:border-emerald-500/50" />
            {row.description && (
              <div className="text-xs text-text-muted px-1 truncate max-w-[260px]" title={row.description}>
                {row.description}
              </div>
            )}
          </div>
        )}
      </td>

      <td className="py-2.5 px-3">
        {isRegistered
          ? <span className="text-sm text-text-main font-extrabold font-mono px-2">{row.ip}</span>
          : <input type="text" placeholder="10.0.1.x" value={row.ip} onChange={e => onUpdate(row.localId, 'ip', e.target.value)}
              className="w-full bg-bg-input border border-border-main rounded-lg px-2 py-1.5 text-sm font-extrabold font-mono text-text-main focus:outline-none focus:border-emerald-500/50" />}
      </td>

      <td className="py-2.5 px-3">
        {isRegistered
          ? <span className="text-sm text-text-main font-extrabold px-2">{row.port || commonPort}</span>
          : <input type="number" placeholder={useCommonCred ? String(commonPort) : '22'} value={row.port} onChange={e => onUpdate(row.localId, 'port', e.target.value)}
              className="w-full bg-bg-input border border-border-main rounded-lg px-2 py-1.5 text-sm font-extrabold text-text-main focus:outline-none focus:border-emerald-500/50 placeholder-teal-500/40" />}
      </td>

      <td className="py-2.5 px-3">
        {isRegistered ? (() => {
          const raw = row.user || commonUser;
          if (!looksLikeSecret(raw)) return <span className="text-sm text-text-main font-extrabold px-2">{raw}</span>;
          const decoded = tryDecodeBase64Username(raw);
          if (decoded) return <span className="text-sm text-text-main font-extrabold px-2">{decoded}</span>;
          // Honeybee encrypts the username with its own server-held RSA key before
          // returning it via the API, so it can never be decrypted by this UI.
          return <span className="text-xs text-text-muted px-2 italic whitespace-nowrap" title="Encrypted by Honeybee - cannot be decrypted by this UI">Stored in Honeybee</span>;
        })()
          : <input type="text" placeholder={useCommonCred ? commonUser : 'ubuntu'} value={row.user} onChange={e => onUpdate(row.localId, 'user', e.target.value)}
              className="w-full bg-bg-input border border-border-main rounded-lg px-2 py-1.5 text-sm font-extrabold text-text-main focus:outline-none focus:border-emerald-500/50 placeholder-teal-500/40" />}
      </td>

      <td className="py-2.5 px-3">
        {isRegistered
          ? <span className="text-xs text-text-muted px-2 italic">Stored in Honeybee</span>
          : (
            <div className="space-y-1">
              <div className="flex gap-1">
                <button type="button" onClick={() => onUpdate(row.localId, 'authMode', 'key')}
                  className={`px-2 py-0.5 rounded text-xs font-semibold border cursor-pointer transition ${row.authMode !== 'password' ? 'bg-emerald-100 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400' : 'bg-bg-input border-border-main text-text-muted'}`}>
                  Key
                </button>
                <button type="button" onClick={() => onUpdate(row.localId, 'authMode', 'password')}
                  className={`px-2 py-0.5 rounded text-xs font-semibold border cursor-pointer transition ${row.authMode === 'password' ? 'bg-emerald-100 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400' : 'bg-bg-input border-border-main text-text-muted'}`}>
                  Password
                </button>
              </div>
              {row.authMode === 'password' ? (
                <input type="password"
                  placeholder={useCommonCred && commonPassword ? 'Inheriting shared password' : 'Enter password'}
                  value={row.password} onChange={e => onUpdate(row.localId, 'password', e.target.value)}
                  className={`w-full bg-bg-input border rounded-lg px-2 py-1.5 text-sm text-text-main focus:outline-none ${!authOk ? 'border-red-400/60' : 'border-border-main focus:border-emerald-500/50'}`} />
              ) : row.privateKey ? (
                <div
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => onKeyDrop(row.localId, e)}
                  className="border border-emerald-500/40 bg-emerald-500/10 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 truncate">
                    ✓ SSH Private Key Loaded ({getPemByteSize(row.privateKey)} bytes)
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <label className="p-0.5 text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 cursor-pointer" title="Replace .pem key file">
                      <Upload className="w-3 h-3" />
                      <input type="file" accept=".pem,.key,.txt" onChange={e => onKeyFileSelect(row.localId, e)} className="hidden" />
                    </label>
                    <button
                      type="button"
                      onClick={() => onUpdate(row.localId, 'privateKey', '')}
                      className="p-0.5 text-text-muted hover:text-red-400 cursor-pointer"
                      title="Clear Private Key"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => onKeyDrop(row.localId, e)}
                  className={`border border-dashed rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 bg-bg-input hover:bg-bg-panel cursor-pointer transition ${!authOk ? 'border-red-400/60' : useCommonCred && commonKey ? 'border-teal-500/40 bg-teal-500/5' : 'border-border-main hover:border-emerald-500/50'}`}
                >
                  <span className={`text-xs font-bold truncate ${useCommonCred && commonKey ? 'text-teal-600 dark:text-teal-400' : 'text-text-muted'}`}>
                    {useCommonCred && commonKey
                      ? `✓ Shared Key (${getPemByteSize(commonKey)} bytes)`
                      : 'Drop .pem file here'}
                  </span>
                  <Upload className="w-3 h-3 text-emerald-500 shrink-0" />
                  <input type="file" accept=".pem,.key,.txt" onChange={e => onKeyFileSelect(row.localId, e)} className="hidden" />
                </label>
              )}
              {!authOk && <p className="text-xs text-red-500 dark:text-red-400">Password or Private Key required</p>}
            </div>
          )}
      </td>

      <td className="py-2.5 px-3 text-center">
        <StatusPill status={row.connectionStatus} failedMsg={row.connectionFailedMsg} successLabel="Connected" failLabel="Failed" />
      </td>
      <td className="py-2.5 px-3 text-center">
        <StatusPill status={row.agentStatus} failedMsg={row.agentFailedMsg} successLabel="OK" failLabel="Failed" />
      </td>
      <td className="py-2.5 px-3 text-center">
        {isRegistered ? (
          <button onClick={() => onDelete(row.localId)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-text-muted hover:text-red-400 transition cursor-pointer" title="Delete this connection">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button onClick={() => (onReset || onDelete)(row.localId)} className="p-1.5 rounded-lg hover:bg-bg-input text-text-muted hover:text-text-main transition cursor-pointer" title="Clear this row">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </td>
    </tr>
  );
};

const TABLE_HEADER = (
  <thead>
    <tr className="border-b border-border-main bg-bg-input/40 text-text-muted text-xs font-bold">
      <th className="py-3 px-3 w-10 text-center">#</th>
      <th className="py-3 px-3 min-w-[150px]">Name</th>
      <th className="py-3 px-3 min-w-[140px]">IP Address</th>
      <th className="py-3 px-3 w-20">Port</th>
      <th className="py-3 px-3 min-w-[140px]">Username</th>
      <th className="py-3 px-3 min-w-[220px]">Authentication (Password / Private Key)</th>
      <th className="py-3 px-3 text-center w-28">SSH Status</th>
      <th className="py-3 px-3 text-center w-24">Agent</th>
      <th className="py-3 px-3 text-center w-14">Actions</th>
    </tr>
  </thead>
);

// ─────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────

const SAMPLE_MIG_ID = 'sg-sample-mig-testbed';
const SAMPLE_AI_ID = 'sg-sample';

let rowSeqCounter = 0;
function createEmptyServerRow(): ServerRow {
  rowSeqCounter += 1;
  return {
    localId: `r-${Date.now()}-${rowSeqCounter}`,
    connId: '',
    name: '',
    description: '',
    ip: '',
    port: '',
    user: '',
    privateKey: '',
    password: '',
    authMode: 'key',
    connectionStatus: '',
    agentStatus: '',
    connectionFailedMsg: '',
    agentFailedMsg: '',
  };
}

function nextGeneratedGroupId(): string {
  return `sg-${Date.now()}`;
}

export const SourceMetadataExtraction: React.FC<{ onNext?: () => void }> = ({ onNext }) => {
  const {
    sourceGroups, activeSgId, connections, refinedSourceInfra,
    fetchSourceGroups, createSourceGroup, deleteSourceGroup, refreshSourceGroup,
    registerConnection, fetchRefinedInfraByGroup, fetchSavedSourceModels, savedSourceModels,
    selectSourceModel, saveSourceModel, updateSourceModel, setUnsavedSourceDraft,
  } = useMigrationStore(
    useShallow((s) => ({
      sourceGroups: s.sourceGroups,
      activeSgId: s.activeSgId,
      connections: s.connections,
      refinedSourceInfra: s.refinedSourceInfra,
      fetchSourceGroups: s.fetchSourceGroups,
      createSourceGroup: s.createSourceGroup,
      deleteSourceGroup: s.deleteSourceGroup,
      refreshSourceGroup: s.refreshSourceGroup,
      registerConnection: s.registerConnection,
      fetchRefinedInfraByGroup: s.fetchRefinedInfraByGroup,
      fetchSavedSourceModels: s.fetchSavedSourceModels,
      savedSourceModels: s.savedSourceModels,
      selectSourceModel: s.selectSourceModel,
      saveSourceModel: s.saveSourceModel,
      updateSourceModel: s.updateSourceModel,
      setUnsavedSourceDraft: s.setUnsavedSourceDraft,
    }))
  );

  // ── Shared credentials (used in both modal & inline section) ────
  const [showSharedCreds, setShowSharedCreds] = useState(true);
  const [useCommonCred,   setUseCommonCred]   = useState(true);
  const [commonUser,      setCommonUser]      = useState('ubuntu');
  const [commonPort,      setCommonPort]      = useState(22);
  const [commonKey,       setCommonKey]       = useState('');
  const [commonPassword,  setCommonPassword]  = useState('');

  // ── Inline Section 2 rows (existing group) ──────────────────────
  const [serverRows, setServerRows] = useState<ServerRow[]>([]);
  const [registerStatus, setRegisterStatus] = useState<'idle'|'registering'|'done'|'failed'>('idle');
  const [refreshStatus,  setRefreshStatus]  = useState<'idle'|'refreshing'|'done'>('idle');
  const [registerCredError, setRegisterCredError] = useState('');

  // ── New Source Group modal ───────────────────────────────────────
  const [showModal,    setShowModal]    = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [isCreating,   setIsCreating]   = useState(false);
  const [modalCredError, setModalCredError] = useState('');
  // Modal uses the same shared creds state, separate row list
  const [modalRows,       setModalRows]       = useState<ServerRow[]>(() => [createEmptyServerRow()]);
  const [showModalCreds,  setShowModalCreds]  = useState(true);

  // ── Delete confirm ───────────────────────────────────────────────
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingGroup, setIsDeletingGroup] = useState(false);
  const [groupDeleteError, setGroupDeleteError] = useState('');
  const [connectionToDelete, setConnectionToDelete] = useState<{ localId: string; connId: string; name: string } | null>(null);
  const [connDeleteConfirmText, setConnDeleteConfirmText] = useState('');
  const [isDeletingConn, setIsDeletingConn] = useState(false);
  const [connDeleteError, setConnDeleteError] = useState('');

  // ── Collect & Save ───────────────────────────────────────────────
  const [importStatus, setImportStatus] = useState<'idle'|'importing'|'done'|'failed'>('idle');
  const [lastSavedSourceModel, setLastSavedSourceModel] = useState<{
    id: string;
    name: string;
    description?: string;
    version: string;
    updatedTime?: string;
  } | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showUnsavedNextModal, setShowUnsavedNextModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<'success' | 'error'>('success');
  const [isJsonCopied, setIsJsonCopied] = useState(false);
  const [previewMode, setPreviewMode] = useState<'summary' | 'json'>('summary');

  // ─── Init ──────────────────────────────────────────────────────
  useEffect(() => {
    fetchSourceGroups();
    fetchSavedSourceModels();
  }, [fetchSourceGroups, fetchSavedSourceModels]);

  // Re-fetch refined infra automatically if loaded state lacks enriched disk/GPU fields
  useEffect(() => {
    if (activeSgId && activeSgId !== SAMPLE_AI_ID && activeSgId !== SAMPLE_MIG_ID && refinedSourceInfra) {
      const needsEnrichment = refinedSourceInfra.nodes?.some(n => !n.rootDisk?.totalSize);
      if (needsEnrichment) {
        fetchRefinedInfraByGroup(activeSgId);
      }
    }
  }, [activeSgId, refinedSourceInfra, fetchRefinedInfraByGroup]);

  if (lastSavedSourceModel && !savedSourceModels.some(m => m.id === lastSavedSourceModel.id)) {
    setLastSavedSourceModel(null);
    setHasUnsavedChanges(Boolean(refinedSourceInfra));
  }

  useEffect(() => {
    if (hasUnsavedChanges && refinedSourceInfra) {
      const grp = sourceGroups.find((g) => g.id === activeSgId);
      setUnsavedSourceDraft({
        id: 'source-draft',
        name: lastSavedSourceModel?.name || buildDefaultModelName('source', grp?.name),
        description:
          lastSavedSourceModel?.description ||
          grp?.description ||
          `Extracted source infrastructure model (${refinedSourceInfra.nodes?.length || 0} nodes)`,
        onpremiseInfraModel: JSON.parse(JSON.stringify(refinedSourceInfra)),
        version: lastSavedSourceModel?.version || '1.0.0',
        stage: 'source',
        category: 'infra',
        schemaType: 'OnpremInfra',
        lineage: { sourceGroupId: activeSgId || undefined },
        isDraft: true,
      });
    } else {
      setUnsavedSourceDraft(null);
    }
  }, [hasUnsavedChanges, refinedSourceInfra, activeSgId, sourceGroups, lastSavedSourceModel, setUnsavedSourceDraft]);

  // Sync inline rows from store connections (when group selected / refreshed).
  // A blank draft row is always kept at the end, ready for entering the next server.
  const [prevConnSync, setPrevConnSync] = useState<{ connections: typeof connections; activeSgId: string } | null>(null);
  if (!prevConnSync || prevConnSync.connections !== connections || prevConnSync.activeSgId !== activeSgId) {
    setPrevConnSync({ connections, activeSgId });
    if (connections && connections.length > 0) {
      const registeredRows: ServerRow[] = connections.map((c: any, i: number) => ({
        localId: `api-${c.id || i}`,
        connId: c.id || '',
        name: c.name || '',
        description: c.description || '',
        ip:   c.ip_address || c.ip || '',
        port: c.ssh_port ? String(c.ssh_port) : (c.port ? String(c.port) : ''),
        user: c.user || '',
        privateKey: '',
        password: '',
        authMode: 'key' as const,
        connectionStatus:    c.connection_status || '',
        agentStatus:         c.agent_status || '',
        connectionFailedMsg: c.connection_failed_message || '',
        agentFailedMsg:      c.agent_failed_message || '',
      }));
      setServerRows([...registeredRows, createEmptyServerRow()]);
      if (connections.some((c: any) => c.id)) setRegisterStatus('done');
    } else if (activeSgId) {
      setServerRows([createEmptyServerRow()]);
      setRegisterStatus('idle');
    }
  }

  // ─── Helpers ──────────────────────────────────────────────────
  const emptyRow = createEmptyServerRow;

  const resolveCredentials = (row: ServerRow) => ({
    user:       row.user       || (useCommonCred ? commonUser : 'ubuntu'),
    port:       row.port ? Number(row.port) : (useCommonCred ? commonPort : 22),
    privateKey: row.privateKey || (useCommonCred ? commonKey      : ''),
    password:   row.password   || (useCommonCred ? commonPassword : ''),
  });

  const makeUpdater = (setter: React.Dispatch<React.SetStateAction<ServerRow[]>>) =>
    (localId: string, field: keyof ServerRow, value: string) =>
      setter(prev => prev.map(r => r.localId === localId ? { ...r, [field]: value } : r));

  const makeAdder = (setter: React.Dispatch<React.SetStateAction<ServerRow[]>>) =>
    () => setter(prev => [...prev, emptyRow()]);

  const makeKeyDrop = (setter: React.Dispatch<React.SetStateAction<ServerRow[]>>) =>
    (localId: string, e: React.DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = ev => {
          const normalized = normalizePemKey(String(ev.target?.result ?? ''));
          makeUpdater(setter)(localId, 'privateKey', normalized);
        };
        reader.readAsText(file);
      }
    };

  const makeKeyFileSelect = (setter: React.Dispatch<React.SetStateAction<ServerRow[]>>) =>
    (localId: string, e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        const normalized = normalizePemKey(String(ev.target?.result ?? ''));
        makeUpdater(setter)(localId, 'privateKey', normalized);
        e.target.value = '';
      };
      reader.readAsText(file);
    };

  const handleCommonKeyDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = ev => {
        const normalized = normalizePemKey(String(ev.target?.result ?? ''));
        setCommonKey(normalized);
      };
      reader.readAsText(file);
    }
  };

  const handleCommonKeyFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const normalized = normalizePemKey(String(ev.target?.result ?? ''));
      setCommonKey(normalized);
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  // Parse RFC-4180 CSV text (supports UTF-8 BOM, quoted commas, and multiline private_key fields)
  const parseCsvToObjects = (rawText: string): Record<string, string>[] => {
    const text = rawText.replace(/^\uFEFF/, '');
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentField = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') {
          currentField += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          currentField += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          currentRow.push(currentField);
          currentField = '';
        } else if (ch === '\r' && next === '\n') {
          currentRow.push(currentField);
          rows.push(currentRow);
          currentRow = [];
          currentField = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          currentRow.push(currentField);
          rows.push(currentRow);
          currentRow = [];
          currentField = '';
        } else {
          currentField += ch;
        }
      }
    }
    if (currentField.length > 0 || currentRow.length > 0) {
      currentRow.push(currentField);
      rows.push(currentRow);
    }

    const nonEmptyRows = rows.filter(r => r.some(cell => cell.trim() !== ''));
    if (nonEmptyRows.length < 2) return [];
    const headers = nonEmptyRows[0].map(h => h.trim().toLowerCase());
    return nonEmptyRows.slice(1).map(cells => {
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = (cells[idx] ?? '').trim();
      });
      return obj;
    });
  };

  // Parse YAML list of connection objects (supports OpenTofu yamlencode block scalars and quoted strings)
  const parseYamlToObjects = (rawText: string): Record<string, string>[] => {
    const lines = rawText.replace(/^\uFEFF/, '').split(/\r?\n/);
    const items: Record<string, string>[] = [];
    let currentItem: Record<string, string> | null = null;
    let blockKey: string | null = null;
    let blockIndent = 0;
    let blockContentIndent = -1;
    let blockLines: string[] = [];

    const flushBlock = () => {
      if (currentItem && blockKey) {
        currentItem[blockKey] = blockLines.join('\n');
      }
      blockKey = null;
      blockIndent = 0;
      blockContentIndent = -1;
      blockLines = [];
    };

    const unquoteYamlValue = (val: string): string => {
      const trimmed = val.trim();
      if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
        return trimmed.slice(1, -1).replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
      }
      if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
        return trimmed.slice(1, -1).replace(/''/g, "'");
      }
      return trimmed;
    };

    const parseKeyValue = (lineContent: string, target: Record<string, string>, lineIndent: number) => {
      const colonIdx = lineContent.indexOf(':');
      if (colonIdx === -1) return;
      const key = unquoteYamlValue(lineContent.slice(0, colonIdx)).toLowerCase();
      const rawVal = lineContent.slice(colonIdx + 1).trim();
      if (/^[|>][-+]?$/.test(rawVal)) {
        blockKey = key;
        blockIndent = lineIndent;
        blockContentIndent = -1;
        blockLines = [];
      } else {
        target[key] = unquoteYamlValue(rawVal);
      }
    };

    for (const line of lines) {
      const trimmed = line.trim();
      const indent = line.search(/\S/);

      if (blockKey) {
        if (trimmed === '') {
          blockLines.push('');
          continue;
        }
        if (indent > blockIndent) {
          if (blockContentIndent === -1) blockContentIndent = indent;
          blockLines.push(line.slice(Math.min(blockContentIndent, indent)));
          continue;
        }
        flushBlock();
      }

      if (!trimmed || trimmed.startsWith('#') || trimmed === '---' || trimmed === '...') continue;

      if (trimmed.startsWith('- ') || trimmed === '-') {
        if (currentItem && Object.keys(currentItem).length > 0) {
          items.push(currentItem);
        }
        currentItem = {};
        const afterDash = trimmed.slice(1).trim();
        if (afterDash) {
          parseKeyValue(afterDash, currentItem, indent);
        }
      } else if (currentItem) {
        parseKeyValue(trimmed, currentItem, indent);
      }
    }

    flushBlock();
    if (currentItem && Object.keys(currentItem).length > 0) {
      items.push(currentItem);
    }
    return items;
  };

  const handleJsonImport = (setter: React.Dispatch<React.SetStateAction<ServerRow[]>>) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        try {
          const content = String(ev.target?.result ?? '');
          const lowerName = file.name.toLowerCase();
          const trimmed = content.trim();
          const isJson = lowerName.endsWith('.json') || trimmed.startsWith('[');
          const isYaml = lowerName.endsWith('.yaml') || lowerName.endsWith('.yml') || (!lowerName.endsWith('.csv') && !isJson && (trimmed.startsWith('-') || trimmed.startsWith('---')));
          const parsed = isJson
            ? JSON.parse(content)
            : isYaml
              ? parseYamlToObjects(content)
              : parseCsvToObjects(content);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const importedRows: ServerRow[] = parsed.map((item: any, idx: number) => {
              const rawKey = normalizePemKey(String(item.private_key || item.saved_private_key || item.privateKey || ''));
              const rawPort = item.ssh_port ?? item.port;
              return {
                localId: `import-${idx}-${Date.now()}`,
                connId: '',
                name: item.name || `Host ${idx + 1}`,
                description: String(item.description || ''),
                ip: item.ip_address || item.ip || '',
                port: rawPort ? String(rawPort) : '22',
                user: item.user || 'ubuntu',
                privateKey: rawKey,
                password: item.password || '',
                authMode: (item.password && !rawKey) ? 'password' : 'key',
                connectionStatus: '',
                agentStatus: '',
                connectionFailedMsg: '',
                agentFailedMsg: '',
              };
            });

            // Auto-sync imported SSH Private Key to local Shared Credentials only
            const firstImportedKey = importedRows.find(r => r.privateKey)?.privateKey || '';
            if (firstImportedKey && !commonKey) {
              setCommonKey(firstImportedKey);
            }

            setter(prev => {
              const existingRegistered = prev.filter(r => r.connId);
              return existingRegistered.length > 0
                ? [...existingRegistered, ...importedRows, emptyRow()]
                : importedRows;
            });
          } else {
            setToastTone('error');
            setToastMsg('File must contain at least one server row (CSV, JSON, or YAML).');
          }
        } catch {
          setToastTone('error');
          setToastMsg('Invalid CSV, JSON, or YAML format.');
        } finally {
          e.target.value = '';
        }
      };
      reader.readAsText(file);
    };

  const handleDownloadTemplate = () => {
    // Matches cm-butterfly & mc-terrarium source_connections_*.csv specification
    const headers = ['name', 'description', 'ip_address', 'ssh_port', 'user', 'password', 'private_key'];
    const sampleRows = [
      'ai-gpu-01,"AI Inference Primary - Ollama (:11434) + gemma4:e2b + bge-m3 + Kotaemon (:7860)",10.0.1.11,22,ubuntu,,',
      'data-master-01,"Analytics Compute Master - Spark / Airflow (:8080, :7077)",10.0.1.21,22,ubuntu,,',
      'db-primary-01,"Backend & DB - PostgreSQL Primary (:5432)",10.0.1.31,22,ubuntu,,',
    ];
    const csvContent = '\uFEFF' + [headers.join(','), ...sampleRows].join('\n') + '\n';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = 'source_connection_template.csv';
    document.body.appendChild(a); a.click();
    document.body.removeChild(a); URL.revokeObjectURL(url);
  };

  // ─── Inline Section 2 actions ─────────────────────────────────

  const sampleMigTestbedConnections = [
    { id: 'mig-c1', name: 'vm1', description: 'Web Server - Nginx HTTP/HTTPS (:80, :443, :8080)', ip_address: '10.0.1.11', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
    { id: 'mig-c2', name: 'vm2', description: 'File Server - NFS Storage (:2049, :111)', ip_address: '10.0.1.12', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
    { id: 'mig-c3', name: 'vm3', description: 'Database Server - MariaDB Primary (:3306)', ip_address: '10.0.1.13', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
    { id: 'mig-c4', name: 'vm4', description: 'Application Server - Apache Tomcat (:8080, :8443)', ip_address: '10.0.1.14', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
    { id: 'mig-c5', name: 'vm5', description: 'Load Balancer - HAProxy (:80, :443, :9999, :8404)', ip_address: '10.0.1.15', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  ];

  const sampleAiStackConnections = [
    { id: 'sample-c1', name: 'ai-gpu-01',          description: 'AI Inference Primary - Ollama (:11434) + gemma4:e2b + bge-m3 + Kotaemon (:7860)', ip_address: '10.0.1.11', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
    { id: 'sample-c2', name: 'ai-gpu-02',          description: 'AI Inference Worker 1 - Ollama Runtime (:11434)',                          ip_address: '10.0.1.12', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
    { id: 'sample-c3', name: 'ai-gpu-03',          description: 'AI Inference Worker 2 - vLLM / Vector Worker (:8000, :11434)',             ip_address: '10.0.1.13', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
    { id: 'sample-c4', name: 'data-master-01',     description: 'Analytics Compute Master - Spark / Airflow Coordinator (:8080, :7077)',    ip_address: '10.0.1.21', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
    { id: 'sample-c5', name: 'data-worker-01',     description: 'Analytics Compute Worker - PySpark Worker (:8081, :7077)',                 ip_address: '10.0.1.22', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
    { id: 'sample-c6', name: 'data-etl-01',        description: 'Analytics Compute ETL - Kafka / Batch ETL Preprocessing (:9092, :5044)',   ip_address: '10.0.1.23', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
    { id: 'sample-c7', name: 'db-primary-01',      description: 'Backend & DB - PostgreSQL Primary Database (:5432)',                       ip_address: '10.0.1.31', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
    { id: 'sample-c8', name: 'backend-api-01',     description: 'Backend & DB - FastAPI / Nginx Application Server (:80, :443, :8000)',     ip_address: '10.0.1.32', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
    { id: 'sample-c9', name: 'storage-gateway-01', description: 'Backend & DB - MinIO / NFS Storage Gateway (:9000, :9001, :2049)',         ip_address: '10.0.1.33', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  ];

  // Load built-in 5-node Migration Testbed & 9-node AI Stack Testbed sample infrastructure (no API call required)
  const handleLoadSampleInfra = () => {
    const sampleMigGroup = {
      id: SAMPLE_MIG_ID,
      name: '[Sample] migration-testbed',
      description: '5-Node AWS Migration Testbed (vm1 Nginx, vm2 NFS, vm3 MariaDB, vm4 Tomcat, vm5 HAProxy NLB)',
      connection_info_status_count: {
        connection_info_total: 5,
        count_connection_success: 5,
        count_connection_failed: 0,
        count_agent_success: 5,
        count_agent_failed: 0,
      },
    };
    const sampleAiGroup = {
      id: SAMPLE_AI_ID,
      name: '[Sample] ai-stack-testbed',
      description: '9-Node AWS AI Stack Testbed (3 AI Inference, 3 Analytics Compute, 3 Backend & DB on 10.0.1.x)',
      connection_info_status_count: {
        connection_info_total: 9,
        count_connection_success: 9,
        count_connection_failed: 0,
        count_agent_success: 9,
        count_agent_failed: 0,
      },
    };
    const current = useMigrationStore.getState().sourceGroups;
    const withoutSample = current.filter((g: any) => g.id !== SAMPLE_MIG_ID && g.id !== SAMPLE_AI_ID);
    useMigrationStore.setState({
      sourceGroups: [sampleMigGroup, sampleAiGroup, ...withoutSample],
      activeSgId: SAMPLE_MIG_ID,
      connections: sampleMigTestbedConnections,
      refinedSourceInfra: SAMPLE_MIGRATION_TESTBED_INFRA,
    });
    setRegisterStatus('done');
    setImportStatus('done');
    setRefreshStatus('idle');
    setLastSavedSourceModel(null);
    setHasUnsavedChanges(true);
  };

  const handleSelectGroup = (sgId: string) => {
    useMigrationStore.setState({ activeSgId: sgId });
    setRegisterStatus('idle');
    setImportStatus('idle');
    setRefreshStatus('idle');
    setLastSavedSourceModel(null);
    setHasUnsavedChanges(false);
    // Skip API call for the built-in sample groups - populate sample connections and infra directly
    if (sgId === SAMPLE_MIG_ID) {
      useMigrationStore.setState({
        connections: sampleMigTestbedConnections,
        refinedSourceInfra: SAMPLE_MIGRATION_TESTBED_INFRA,
      });
      setRegisterStatus('done');
      setImportStatus('done');
      setHasUnsavedChanges(true);
      return;
    }
    if (sgId === SAMPLE_AI_ID) {
      useMigrationStore.setState({
        connections: sampleAiStackConnections,
        refinedSourceInfra: SAMPLE_9_NODE_TESTBED_INFRA,
      });
      setRegisterStatus('done');
      setImportStatus('done');
      setHasUnsavedChanges(true);
      return;
    }
    // Set refinedSourceInfra to null first when switching groups so we don't show stale preview
    useMigrationStore.setState({ refinedSourceInfra: null });

    honeybeeApi.getConnectionInfoList(sgId)
      .then((data: any) => {
        const list: any[] = data?.connection_info || (Array.isArray(data) ? data : []);
        useMigrationStore.setState({ connections: list });
      })
      .catch(() => useMigrationStore.setState({ connections: [] }));

    // Fetch the previously refined infra for this group if it exists
    fetchRefinedInfraByGroup(sgId);
  };

  const handleDeleteInlineRow = (localId: string) => {
    const row = serverRows.find(r => r.localId === localId);
    if (!row) return;
    if (row.connId && activeSgId && activeSgId !== SAMPLE_AI_ID && activeSgId !== SAMPLE_MIG_ID) {
      setConnectionToDelete({ localId, connId: row.connId, name: row.name || row.ip || 'Unnamed Server' });
      setConnDeleteConfirmText('');
      setConnDeleteError('');
      setIsDeletingConn(false);
    } else {
      setServerRows(prev => prev.length > 1 ? prev.filter(r => r.localId !== localId) : [emptyRow()]);
    }
  };

  const handleConfirmDeleteConnection = async () => {
    if (!connectionToDelete || !activeSgId) return;
    setIsDeletingConn(true);
    setConnDeleteError('');
    try {
      await honeybeeApi.deleteConnectionInfo(activeSgId, connectionToDelete.connId);
      const data = await honeybeeApi.getConnectionInfoList(activeSgId);
      const list: any[] = data?.connection_info || (Array.isArray(data) ? data : []);
      useMigrationStore.setState({ connections: list });
      setConnectionToDelete(null);
    } catch (err: any) {
      console.error('Delete failed:', err);
      setConnDeleteError(err.message || 'Failed to delete connection');
    } finally {
      setIsDeletingConn(false);
    }
  };

  // Draft rows aren't "deleted" - their fields are just cleared back to blank
  const handleResetInlineRow = (localId: string) => {
    setServerRows(prev => prev.map(r => r.localId === localId ? { ...emptyRow(), localId } : r));
  };

  const handleRegisterConnections = async () => {
    if (!activeSgId || activeSgId === SAMPLE_AI_ID || activeSgId === SAMPLE_MIG_ID) return;
    const newRows = serverRows.filter(r => !r.connId && r.ip.trim());
    if (newRows.length === 0) return;
    const missing = newRows.filter(r => !hasAuth(r, useCommonCred, commonKey, commonPassword));
    if (missing.length > 0) {
      setRegisterCredError(`Provide a password or private key for: ${missing.map(r => r.name || r.ip).join(', ')}`);
      return;
    }
    setRegisterCredError('');
    setRegisterStatus('registering');
    try {
      for (const row of newRows) {
        const creds = resolveCredentials(row);
        await registerConnection({ name: row.name, ip: row.ip, port: creds.port, user: creds.user, privateKey: creds.privateKey, password: creds.password, description: row.description || '' });
      }
      const data = await honeybeeApi.getConnectionInfoList(activeSgId);
      const list: any[] = data?.connection_info || (Array.isArray(data) ? data : []);
      useMigrationStore.setState({ connections: list });
      setRegisterStatus('done');
    } catch (err: any) {
      console.error('Register failed:', err);
      const errMsg = err?.response?.data?.message || err?.response?.data?.error || err?.message || 'Failed to register server connections.';
      setRegisterCredError(errMsg);
      setRegisterStatus('failed');
    }
  };

  const handleRefreshAll = async () => {
    if (!activeSgId || activeSgId === SAMPLE_AI_ID || activeSgId === SAMPLE_MIG_ID) return;
    setRefreshStatus('refreshing');
    try {
      await refreshSourceGroup(activeSgId);
      const data = await honeybeeApi.getConnectionInfoList(activeSgId);
      const list: any[] = data?.connection_info || (Array.isArray(data) ? data : []);
      useMigrationStore.setState({ connections: list });
      setRefreshStatus('done');
      setTimeout(() => setRefreshStatus('idle'), 3000);
    } catch { setRefreshStatus('idle'); }
  };

  // ─── New Source Group modal actions ─────────────────────────────

  const openCreateModal = () => {
    setNewGroupName('');
    setNewGroupDesc('');
    setModalRows([emptyRow()]);
    setModalCredError('');
    setShowModal(true);
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) return;
    const rowsWithIp = modalRows.filter(r => r.ip.trim());
    const missing = rowsWithIp.filter(r => !hasAuth(r, useCommonCred, commonKey, commonPassword));
    if (missing.length > 0) {
      setModalCredError(`Provide a password or private key for: ${missing.map(r => r.name || r.ip).join(', ')}`);
      return;
    }
    setModalCredError('');
    setIsCreating(true);
    try {
      const connList = rowsWithIp
         .map(r => {
           const creds = resolveCredentials(r);
           return { name: r.name || 'Server', ip_address: r.ip.trim(), ssh_port: String(creds.port), user: creds.user, private_key: creds.privateKey, password: creds.password, description: r.description || '' };
         });

      if (connList.length > 0) {
        const result = await honeybeeApi.createSourceGroupWithConnections({ name: newGroupName.trim(), description: newGroupDesc.trim(), connection_info: connList });
        const newId = result?.id || nextGeneratedGroupId();
        await fetchSourceGroups();
        handleSelectGroup(newId);
      } else {
        await createSourceGroup(newGroupName.trim(), newGroupDesc.trim());
      }
      setShowModal(false);
    } catch (err: any) {
      console.error('Create group failed:', err);
      const errMsg = err?.response?.data?.message || err?.response?.data?.error || err?.message || 'Failed to create source group and register server connections.';
      setModalCredError(errMsg);
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteModalRow = (localId: string) => {
    setModalRows(prev => prev.length > 1 ? prev.filter(r => r.localId !== localId) : [emptyRow()]);
  };

  // ─── Group delete ────────────────────────────────────────────────
  const handleDeleteGroup = async (sgId: string) => {
    setIsDeletingGroup(true);
    setGroupDeleteError('');
    const wasActive = activeSgId === sgId;
    try {
      await deleteSourceGroup(sgId);
      const nextActiveId = useMigrationStore.getState().activeSgId;
      if (wasActive) {
        if (nextActiveId) {
          handleSelectGroup(nextActiveId);
        } else {
          useMigrationStore.setState({ connections: [], refinedSourceInfra: null });
          setRegisterStatus('idle');
          setImportStatus('idle');
          setRefreshStatus('idle');
          setLastSavedSourceModel(null);
          setHasUnsavedChanges(false);
        }
      }
      setDeleteConfirmId(null);
      setDeleteConfirmText('');
    } catch (err: any) {
      setGroupDeleteError(err.message || 'Failed to delete source group');
    } finally {
      setIsDeletingGroup(false);
    }
  };

  // ─── Collect & Save ──────────────────────────────────────────────
  const handleImportInfra = async () => {
    if (!activeSgId) return;
    if (activeSgId === SAMPLE_MIG_ID) {
      useMigrationStore.setState({ refinedSourceInfra: SAMPLE_MIGRATION_TESTBED_INFRA });
      setImportStatus('done');
      setHasUnsavedChanges(true);
      return;
    }
    if (activeSgId === SAMPLE_AI_ID) {
      useMigrationStore.setState({ refinedSourceInfra: SAMPLE_9_NODE_TESTBED_INFRA });
      setImportStatus('done');
      setHasUnsavedChanges(true);
      return;
    }
    setImportStatus('importing');
    try {
      await honeybeeApi.importInfraByGroup(activeSgId);
      await fetchRefinedInfraByGroup(activeSgId);
      setImportStatus('done');
      setHasUnsavedChanges(true);
    } catch (err) {
      console.warn('Honeybee import failed, falling back to demo data for testing:', err);
      useMigrationStore.setState({ refinedSourceInfra: DEMO_SOURCE_INFRA });
      setImportStatus('done');
      setHasUnsavedChanges(true);
    }
  };

  const handleSaveArtifact = async (result: { name: string; description: string; version: string; overwriteId: string | null }) => {
    if (!refinedSourceInfra) return;
    const saved = result.overwriteId
      ? await updateSourceModel(result.overwriteId, result.name, result.description, result.version, refinedSourceInfra, {
          stage: 'source',
          sourceGroupId: activeSgId || undefined
        })
      : await saveSourceModel(result.name, result.description, result.version, refinedSourceInfra, {
          stage: 'source',
          sourceGroupId: activeSgId || undefined
        });
    setLastSavedSourceModel({
      id: saved.id,
      name: saved.name,
      description: saved.description,
      version: saved.version || result.version || '1.0.0',
      updatedTime: saved.updatedTime || new Date().toISOString(),
    });
    setHasUnsavedChanges(false);
    setToastTone('success');
    setToastMsg(
      result.overwriteId
        ? `Source model "${saved.name}" (v${saved.version || result.version}) updated successfully.`
        : `Source model "${saved.name}" (v${saved.version || result.version}) saved successfully.`
    );
  };

  const handleProceedNext = () => {
    if (!onNext) return;
    if (hasUnsavedChanges && refinedSourceInfra) {
      setShowUnsavedNextModal(true);
      return;
    }
    onNext();
  };

  // ─── Derived ────────────────────────────────────────────────────
  const activeGroup = sourceGroups.find((g: any) => g.id === activeSgId);
  const hasNewRows  = serverRows.some(r => !r.connId && r.ip.trim());

  // Row operation factories for inline section
  const updateInlineRow = makeUpdater(setServerRows);
  const keyDropInline   = makeKeyDrop(setServerRows);
  const keySelectInline = makeKeyFileSelect(setServerRows);

  // Row operation factories for modal
  const updateModalRow  = makeUpdater(setModalRows);
  const addModalRow     = makeAdder(setModalRows);
  const keyDropModal    = makeKeyDrop(setModalRows);
  const keySelectModal  = makeKeyFileSelect(setModalRows);

  // ─── Render ──────────────────────────────────────────────────────
  return (
    <div className="space-y-6">

      {/* Top Banner Description Box */}
      <div className="glass-panel px-6 py-4.5 rounded-2xl border border-border-main flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-2 shrink-0">
          <Database className="w-5 h-5 text-emerald-500" />
          <h2 className="text-base font-extrabold text-text-main tracking-tight">
            Source Infra Analysis
          </h2>
        </div>
        <span className="text-sm text-text-muted">
          Register source hosts, extract system configurations, and analyze infrastructure specifications & network topology metadata.
        </span>
      </div>

      {/* ══════════════════════════════════════════════════
          SECTION 1 - Source Infrastructure Groups
      ══════════════════════════════════════════════════ */}
      <div className="glass-panel p-6 rounded-2xl">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-base font-bold text-text-main flex items-center gap-2">
              <Server className="w-5 h-5 text-emerald-400" />
              Source Infrastructure Groups
            </h2>
            <p className="text-sm text-text-muted mt-1">
              Click a group to manage its server connections below, or create a new group.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleLoadSampleInfra}
              className="px-4 py-2.5 bg-bg-panel border border-teal-500/40 hover:bg-teal-500/10 text-teal-600 dark:text-teal-400 rounded-xl text-sm font-bold flex items-center gap-2 transition cursor-pointer"
              title="Load built-in 9-node AI Stack Testbed sample infrastructure data (no API call required)"
            >
              <FileText className="w-4 h-4" /> Load Sample Infra
            </button>
            <button
              onClick={openCreateModal}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold flex items-center gap-2 transition cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" /> New Source Group
            </button>
          </div>
        </div>

        {sourceGroups.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-border-main rounded-xl bg-bg-main/30 space-y-2">
            <Server className="w-8 h-8 text-text-muted mx-auto" />
            <p className="text-sm font-bold text-text-main">No source groups created yet</p>
            <p className="text-xs text-text-muted">
              Click <span className="font-bold text-teal-500">&quot;Load Sample Infra&quot;</span> above to inspect demo data, or <span className="font-bold text-emerald-500">&quot;+ New Source Group&quot;</span> to create one.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sourceGroups.map((group: any) => {
              const isActive  = group.id === activeSgId;
              const sc        = group.connection_info_status_count;
              const total     = sc?.connection_info_total    ?? 0;
              const success   = sc?.count_connection_success ?? 0;
              const failed    = sc?.count_connection_failed  ?? 0;
              const allOk     = total > 0 && failed === 0;
              const anyFailed = failed > 0;

              return (
                <div
                  key={group.id}
                  onClick={() => handleSelectGroup(group.id)}
                  className={`relative rounded-xl p-5 border-2 cursor-pointer transition-all select-none ${
                    isActive
                      ? 'border-emerald-500 bg-emerald-500/5 shadow-md shadow-emerald-500/10'
                      : 'border-border-main bg-bg-input/20 hover:border-emerald-500/40 hover:bg-emerald-500/[0.02]'
                  }`}
                >
                  {isActive && <span className="absolute top-3 right-10 w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50" />}

                  <div className="mb-3 pr-8">
                    <div className="font-bold text-text-main text-sm">{group.name}</div>
                    {group.description && <div className="text-xs text-text-muted mt-0.5 truncate">{group.description}</div>}
                  </div>

                  <div className="mb-4">
                    {total > 0 ? (
                      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${
                        allOk     ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800/40'
                        : anyFailed ? 'bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 border-red-300 dark:border-red-800/40'
                        : 'bg-bg-input text-text-muted border-border-main'
                      }`}>
                        {allOk && <CheckCircle2 className="w-3 h-3" />}
                        {anyFailed && <XCircle className="w-3 h-3" />}
                        {success}/{total} Connected
                        {failed > 0 && <span className="opacity-70">/ {failed} failed</span>}
                      </span>
                    ) : (
                      <span className="text-xs text-text-muted">No connections - click to add</span>
                    )}
                  </div>

                  <div className="flex items-center" onClick={e => e.stopPropagation()}>
                    {isActive && <span className="text-xs font-bold text-emerald-500 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Active</span>}
                    <button
                      onClick={e => { e.stopPropagation(); setDeleteConfirmId(group.id); }}
                      className="ml-auto p-1.5 rounded-lg hover:bg-red-500/10 text-text-muted hover:text-red-400 transition cursor-pointer"
                      title="Delete group"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!activeSgId && (
          <div className="mt-5 pt-4 border-t border-border-main/50 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled
              className="px-5 py-2.5 bg-gradient-to-r from-emerald-400 via-teal-400 to-teal-500 text-slate-950 font-extrabold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition flex items-center gap-1.5 opacity-50 cursor-not-allowed"
            >
              <Save className="w-3.5 h-3.5 text-slate-950" />
              <span>Save Source Model</span>
            </button>
            {onNext && (
              <button
                type="button"
                onClick={onNext}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center gap-2 cursor-pointer"
              >
                <span>Next: Proceed to 2. Migration Planning</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════
          SECTION 2 - Server Connections (inline)
      ══════════════════════════════════════════════════ */}
      {activeSgId && (
        <div className="glass-panel rounded-2xl overflow-hidden">
          {/* Header */}
          <div className="px-6 py-4 border-b border-border-main flex flex-wrap gap-3 items-center justify-between bg-bg-input/20">
            <div>
              <h2 className="text-base font-bold text-text-main flex items-center gap-2">
                Server Connections
                {activeGroup && <span className="font-normal text-text-muted text-sm">({activeGroup.name})</span>}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={handleRefreshAll} disabled={refreshStatus === 'refreshing'}
                className="px-3 py-2 bg-bg-panel border border-border-main hover:bg-bg-input rounded-lg text-sm font-semibold flex items-center gap-1.5 transition cursor-pointer text-text-muted hover:text-text-main disabled:opacity-50">
                <RefreshCw className={`w-3.5 h-3.5 ${refreshStatus === 'refreshing' ? 'animate-spin' : ''}`} />
                {refreshStatus === 'refreshing' ? 'Refreshing...' : refreshStatus === 'done' ? 'Refreshed' : 'Refresh Status'}
              </button>
              <button onClick={handleDownloadTemplate}
                className="px-3 py-2 bg-bg-panel border border-border-main hover:bg-bg-input rounded-lg text-sm font-semibold flex items-center gap-1.5 transition cursor-pointer text-text-muted hover:text-text-main">
                <Download className="w-3.5 h-3.5" /> Template (CSV)
              </button>
              <label className="px-3 py-2 bg-bg-panel border border-border-main hover:bg-bg-input rounded-lg text-sm font-semibold flex items-center gap-1.5 transition cursor-pointer text-text-muted hover:text-text-main">
                <Upload className="w-3.5 h-3.5" /> Import CSV / JSON / YAML
                <input type="file" accept=".csv,.json,.yaml,.yml" onChange={handleJsonImport(setServerRows)} className="hidden" />
              </label>
            </div>
          </div>

          {/* Shared Credentials */}
          <SharedCredsPanel
            show={showSharedCreds} onToggle={() => setShowSharedCreds(v => !v)}
            enabled={useCommonCred} onToggleEnabled={setUseCommonCred}
            user={commonUser} onUser={setCommonUser}
            port={commonPort} onPort={setCommonPort}
            pemKey={commonKey} onPemKey={setCommonKey}
            password={commonPassword} onPassword={setCommonPassword}
            onKeyDrop={handleCommonKeyDrop}
            onKeyFileSelect={handleCommonKeyFileSelect}
            locked={connections && connections.length > 0}
          />

          {/* Server table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              {TABLE_HEADER}
              <tbody className="divide-y divide-border-main">
                {serverRows.map((row, idx) => (
                  <ServerTableRow
                    key={row.localId} row={row} idx={idx}
                    useCommonCred={useCommonCred} commonUser={commonUser} commonPort={commonPort} commonKey={commonKey} commonPassword={commonPassword}
                    onUpdate={updateInlineRow}
                    onDelete={handleDeleteInlineRow}
                    onReset={handleResetInlineRow}
                    onKeyDrop={keyDropInline}
                    onKeyFileSelect={keySelectInline}
                  />
                ))}
              </tbody>
            </table>
          </div>

          {registerCredError && (
            <div className="mx-6 mt-3 p-2.5 bg-red-100 dark:bg-red-950/40 border border-red-300 dark:border-red-800/40 text-red-600 dark:text-red-400 text-sm rounded-lg">
              {registerCredError}
            </div>
          )}

          <div className="px-6 pt-4 border-t border-border-main/60">
            <p className="text-sm text-text-muted mb-3">Fill in the row above with server details, then click <span className="font-semibold text-text-main">&quot;Add Server&quot;</span> to register it to this group. A new blank row appears automatically for the next server. Blank SSH fields inherit from Shared Credentials.</p>
            <div className="flex items-center gap-3 pb-4">
              <button onClick={handleRegisterConnections} disabled={!hasNewRows || registerStatus === 'registering'}
                className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-slate-950 rounded-lg text-sm font-extrabold flex items-center gap-2 transition cursor-pointer disabled:opacity-40 shadow-sm">
                {registerStatus === 'registering' ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Adding...</>
                  : <><Plus className="w-3.5 h-3.5" /> Add Server</>}
              </button>
              {registerStatus === 'done' && !hasNewRows && (
                <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> All Registered</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════
          SECTION 3 - Collect & Save Source Model
      ══════════════════════════════════════════════════ */}
      {activeSgId && (
        <div className="glass-panel p-6 rounded-2xl">
          <h2 className="text-base font-bold text-text-main flex items-center gap-2 mb-5">
            <FileText className="w-5 h-5 text-emerald-400" />
            Collect &amp; Save Source Model
            {activeGroup && <span className="text-sm font-normal text-text-muted">({activeGroup.name})</span>}
          </h2>

          {/* Step progress */}
          <div className="flex items-center gap-3 mb-6 flex-wrap">
            {[
              { n: 1, label: 'Connections Registered', done: registerStatus === 'done',        active: registerStatus === 'registering' },
              { n: 2, label: 'Infra Collected',        done: importStatus   === 'done',        active: importStatus   === 'importing'   },
              { n: 3, label: 'Model Saved',            done: Boolean(lastSavedSourceModel),    active: false },
            ].map((step, i) => (
              <React.Fragment key={step.n}>
                <div className={`flex items-center gap-2 text-sm ${step.done ? 'text-emerald-400' : step.active ? 'text-teal-400' : 'text-text-muted'}`}>
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold border-2 flex-shrink-0 ${
                    step.done ? 'border-emerald-500 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                    : step.active ? 'border-teal-500 bg-teal-100 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400'
                    : 'border-border-main text-text-muted'
                  }`}>
                    {step.done ? <CheckCircle2 className="w-3.5 h-3.5" /> : step.active ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : step.n}
                  </div>
                  <span className="whitespace-nowrap">{step.label}</span>
                </div>
                {i < 2 && <ChevronRight className="w-4 h-4 text-text-muted flex-shrink-0" />}
              </React.Fragment>
            ))}
          </div>

          <div className="max-w-xl">
            <button onClick={handleImportInfra} disabled={importStatus === 'importing'}
              className="w-full py-3 bg-bg-panel border-2 border-emerald-500/40 hover:border-emerald-500/70 hover:bg-emerald-500/5 rounded-xl text-sm font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50">
              {importStatus === 'importing' ? <><Loader2 className="w-4 h-4 animate-spin" /> Collecting...</>
                : importStatus === 'done'   ? <><CheckCircle2 className="w-4 h-4" /> Collected - Re-Import</>
                : importStatus === 'failed' ? <><AlertCircle className="w-4 h-4 text-red-400" /> Failed - Retry</>
                : <><Play className="w-4 h-4" /> Collect Infra from All Servers</>}
            </button>
            <p className="text-xs text-text-muted mt-2 leading-relaxed">
              Triggers the Honeybee agent to collect infrastructure specs from all registered servers. Review the extracted model below and save it from the bottom action bar.
            </p>
          </div>

          {refinedSourceInfra && (() => {
            const nodes = Array.isArray(refinedSourceInfra.nodes) ? refinedSourceInfra.nodes : [];
            const totalVcpu = nodes.reduce((sum, n) => sum + ((n.cpu?.threads || n.cpu?.cores || 1) * (n.cpu?.cpus || 1)), 0);
            const totalRam = nodes.reduce((sum, n) => sum + (n.memory?.totalSize || 0), 0);
            const totalDisk = nodes.reduce((sum, n) => sum + (n.rootDisk?.totalSize || 0), 0);
            const gpuNodes = nodes.filter((n: any) => Array.isArray(n.gpuCards || n.gpus) && (n.gpuCards || n.gpus).length > 0);
            const gpuSummaryBadges = gpuNodes.flatMap((n: any) => {
              const cards = n.gpuCards || n.gpus || [];
              return cards.map((g: any) => `${g.vendor || 'GPU'} ${g.model || ''} ${g.memoryTotalGB ? `${g.memoryTotalGB}GB` : ''}`.trim());
            });
            const gpuRuntimeBadges = Array.from(
              new Set(
                gpuNodes.flatMap((n: any) => {
                  const cards = n.gpuCards || n.gpus || [];
                  return cards
                    .map((g: any) => {
                      const parts = [
                        g.driverVersion ? `Driver ${g.driverVersion}` : '',
                        g.cudaVersion ? `CUDA ${g.cudaVersion}` : ''
                      ].filter(Boolean);
                      return parts.join(' / ');
                    })
                    .filter(Boolean);
                })
              )
            );
            const uniqueOsList = Array.from(
              new Set(
                nodes.map((n: any) => n.os?.prettyName || (n.os?.name ? `${n.os.name} ${n.os.versionId || ''}`.trim() : 'Ubuntu 22.04 LTS'))
              )
            );
            const osDistributionLabel = uniqueOsList.length <= 1
              ? `OS: ${uniqueOsList[0] || 'Ubuntu 22.04 LTS'} (${nodes.length}/${nodes.length})`
              : `${uniqueOsList.length} OS Types: ${uniqueOsList.join(', ')}`;
            const cidrList = refinedSourceInfra.network?.ipv4Networks?.cidrBlocks || [];
            const defaultGw = refinedSourceInfra.network?.ipv4Networks?.defaultGateways?.[0]?.ip || '10.0.1.1';
            const networkHeadline = cidrList.length > 0 ? cidrList.join(', ') : `GW ${defaultGw}`;
            const detectedNlbs: any[] = Array.isArray(refinedSourceInfra.nlbs) ? refinedSourceInfra.nlbs : [];
            const nlbSummaryBadges = detectedNlbs.map((nlb: any) => {
              const proto = (nlb.listener?.protocol || 'tcp').toUpperCase();
              const port = nlb.listener?.port || '-';
              const backend = nlb.backend?.name || nlb.software || 'nlb';
              return `${backend} (${proto}:${port})`;
            });

            return (
              <div className="mt-5 pt-5 border-t border-border-main space-y-4">
                <ActiveModelBanner
                  mode={lastSavedSourceModel ? 'loaded' : 'draft'}
                  name={lastSavedSourceModel?.name || buildDefaultModelName('source', activeGroup?.name)}
                  version={lastSavedSourceModel?.version}
                  stageKind={lastSavedSourceModel ? 'source' : 'draft'}
                  hasUnsavedChanges={hasUnsavedChanges}
                  updatedTime={lastSavedSourceModel?.updatedTime}
                  metrics={[
                    { label: 'Nodes', value: String(nodes.length) },
                    {
                      label: 'GPU',
                      value: gpuSummaryBadges.length > 0 ? `${gpuSummaryBadges.length} Card(s)` : 'CPU Only',
                      tone: gpuSummaryBadges.length > 0 ? 'emerald' : 'default',
                    },
                    {
                      label: 'NLB',
                      value: detectedNlbs.length > 0 ? `${detectedNlbs.length} Detected` : 'No NLB',
                      tone: detectedNlbs.length > 0 ? 'teal' : 'default',
                    },
                  ]}
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-text-main flex items-center gap-2">
                    <FileText className="w-4 h-4 text-emerald-500" />
                    Collected Infrastructure Model Preview (onpremiseInfraModel)
                  </h3>
                  <div className="inline-flex rounded-xl border border-border-main bg-bg-input p-1">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('summary')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        previewMode === 'summary'
                          ? 'bg-emerald-500 text-slate-950 shadow-sm'
                          : 'text-text-muted hover:text-text-main'
                      }`}
                    >
                      Summary View
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('json')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        previewMode === 'json'
                          ? 'bg-emerald-500 text-slate-950 shadow-sm'
                          : 'text-text-muted hover:text-text-main'
                      }`}
                    >
                      Raw JSON
                    </button>
                  </div>
                </div>

                {previewMode === 'summary' ? (
                  <div className="space-y-4">
                    {/* 5 Summary Metric Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      <div className="p-3.5 rounded-xl bg-bg-input/60 border border-border-main">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-normal text-text-muted">Collected Nodes</span>
                          <Server className="w-4 h-4 text-emerald-500" />
                        </div>
                        <div className="text-base font-extrabold text-text-main">{nodes.length} Nodes</div>
                        <div className="text-xs text-text-muted mt-0.5 truncate" title={osDistributionLabel}>
                          {osDistributionLabel}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-bg-input/60 border border-border-main">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-normal text-text-muted">Aggregate Compute</span>
                          <Cpu className="w-4 h-4 text-teal-500" />
                        </div>
                        <div className="text-base font-extrabold text-text-main">
                          {totalVcpu} vCPU / {totalRam} GiB RAM
                        </div>
                        <div className="text-xs text-text-muted mt-0.5">
                          Total Root Disk: {totalDisk} GB
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-bg-input/60 border border-border-main">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-normal text-text-muted">GPU Accelerators</span>
                          <HardDrive className="w-4 h-4 text-emerald-500" />
                        </div>
                        <div className="text-base font-extrabold text-text-main">
                          {gpuNodes.length > 0 ? `${gpuSummaryBadges.length} GPU (${gpuNodes.length} Node)` : 'None (CPU Only)'}
                        </div>
                        <div className="text-xs text-emerald-600 dark:text-emerald-400 font-bold mt-0.5 truncate" title={gpuSummaryBadges.join(', ')}>
                          {gpuSummaryBadges.length > 0 ? gpuSummaryBadges.join(', ') : 'Standard x86_64 Compute'}
                        </div>
                        {gpuRuntimeBadges.length > 0 && (
                          <div className="text-xs text-teal-600 dark:text-teal-400 font-mono font-bold mt-0.5 truncate" title={gpuRuntimeBadges.join(', ')}>
                            {gpuRuntimeBadges.join(', ')}
                          </div>
                        )}
                      </div>

                      <div className="p-3.5 rounded-xl bg-bg-input/60 border border-border-main">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-normal text-text-muted">Network Load Balancers</span>
                          <Network className="w-4 h-4 text-teal-500" />
                        </div>
                        <div className="text-base font-extrabold text-text-main">
                          {detectedNlbs.length > 0 ? `${detectedNlbs.length} NLB Detected` : 'None (Direct IP)'}
                        </div>
                        <div className="text-xs text-teal-600 dark:text-teal-400 font-bold mt-0.5 truncate" title={nlbSummaryBadges.join(', ')}>
                          {nlbSummaryBadges.length > 0 ? nlbSummaryBadges.join(', ') : 'No L4/L7 Balancer Configured'}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-bg-input/60 border border-border-main">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-normal text-text-muted">Network Topology</span>
                          <Network className="w-4 h-4 text-emerald-500" />
                        </div>
                        <div className="text-base font-extrabold text-text-main font-mono truncate" title={networkHeadline}>
                          {networkHeadline}
                        </div>
                        <div className="text-xs text-text-muted mt-0.5 truncate">
                          Gateway: {defaultGw}
                        </div>
                      </div>
                    </div>

                    {/* Per-Node Summary Table */}
                    <div className="overflow-x-auto border border-border-main rounded-xl">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-border-main bg-bg-input/70">
                            <th className="py-2.5 px-3 font-normal text-text-muted">#</th>
                            <th className="py-2.5 px-3 font-normal text-text-muted">Hostname</th>
                            <th className="py-2.5 px-3 font-normal text-text-muted">Private IP</th>
                            <th className="py-2.5 px-3 font-normal text-text-muted">OS</th>
                            <th className="py-2.5 px-3 font-normal text-text-muted">Node Spec (CPU / RAM / Disk)</th>
                            <th className="py-2.5 px-3 font-normal text-text-muted">GPU Accelerator</th>
                            <th className="py-2.5 px-3 font-normal text-text-muted">Open Inbound Ports</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-main/50">
                          {nodes.map((node: any, idx: number) => {
                            const vcpu = (node.cpu?.threads || node.cpu?.cores || 1) * (node.cpu?.cpus || 1);
                            const ram = node.memory?.totalSize || 0;
                            const disk = node.rootDisk?.totalSize || 0;
                            const primaryIface = (node.interfaces || []).find((iface: any) => iface.name !== 'lo' && Array.isArray(iface.ipv4CidrBlocks) && iface.ipv4CidrBlocks.length > 0);
                            const privateIp = primaryIface?.ipv4CidrBlocks?.[0]?.split('/')[0] || '-';
                            const nodeOs = node.os?.prettyName || (node.os?.name ? `${node.os.name} ${node.os.versionId || ''}`.trim() : '-');
                            const gpus = node.gpuCards || node.gpus || [];
                            const openPorts = Array.from(
                              new Set(
                                (node.firewallTable || [])
                                  .filter((r: any) => r.direction === 'inbound' && r.action === 'allow' && r.dstPorts && r.dstPorts !== '*')
                                  .map((r: any) => String(r.dstPorts))
                              )
                            );

                            return (
                              <tr key={node.machineId || idx} className="hover:bg-emerald-500/5 transition">
                                <td className="py-2.5 px-3 text-xs text-text-muted font-mono">{idx + 1}</td>
                                <td className="py-2.5 px-3">
                                  <span className="font-extrabold text-text-main">{node.hostname || node.machineId}</span>
                                  {node.workloadTag && (
                                    <span className="block text-xs text-text-muted truncate max-w-[260px]">{node.workloadTag}</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono font-extrabold text-text-main">{privateIp}</td>
                                <td className="py-2.5 px-3 font-extrabold text-text-main">{nodeOs}</td>
                                <td className="py-2.5 px-3 font-extrabold text-text-main">
                                  {vcpu} vCPU / {ram} GiB / {disk} GB {node.rootDisk?.type || 'SSD'}
                                </td>
                                <td className="py-2.5 px-3">
                                  {gpus.length > 0 ? (
                                    <div className="flex flex-col items-start gap-1">
                                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-extrabold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                        {gpus.map((g: any) => `${g.vendor || 'NVIDIA'} ${g.model || 'GPU'} (${g.memoryTotalGB || 16}GB)`).join(', ')}
                                      </span>
                                      {gpus.some((g: any) => g.driverVersion || g.cudaVersion) && (
                                        <span className="text-xs font-mono font-bold text-teal-600 dark:text-teal-400">
                                          {Array.from(
                                            new Set(
                                              gpus
                                                .map((g: any) =>
                                                  [
                                                    g.driverVersion ? `Driver ${g.driverVersion}` : '',
                                                    g.cudaVersion ? `CUDA ${g.cudaVersion}` : ''
                                                  ]
                                                    .filter(Boolean)
                                                    .join(' / ')
                                                )
                                                .filter(Boolean)
                                            )
                                          ).join(', ')}
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-xs text-text-muted">-</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-xs font-extrabold text-teal-600 dark:text-teal-400">
                                  {openPorts.length > 0 ? openPorts.join(', ') : '22'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Conditional Detected NLB Summary Table */}
                    {detectedNlbs.length > 0 && (
                      <div className="overflow-x-auto border border-border-main rounded-xl">
                        <div className="px-3.5 py-2.5 bg-bg-input/80 border-b border-border-main flex items-center justify-between">
                          <span className="text-sm font-extrabold text-text-main flex items-center gap-2">
                            <Network className="w-4 h-4 text-teal-500" />
                            Detected Network Load Balancers ({detectedNlbs.length})
                          </span>
                          <span className="text-xs text-text-muted">Source L4/L7 traffic routing rules</span>
                        </div>
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-border-main bg-bg-input/50">
                              <th className="py-2 px-3 font-normal text-text-muted">#</th>
                              <th className="py-2 px-3 font-normal text-text-muted">Software</th>
                              <th className="py-2 px-3 font-normal text-text-muted">Listener (Protocol / Port)</th>
                              <th className="py-2 px-3 font-normal text-text-muted">Backend Pool</th>
                              <th className="py-2 px-3 font-normal text-text-muted">Target Backend Servers</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border-main/50">
                            {detectedNlbs.map((nlb: any, nlbIdx: number) => {
                              const software = nlb.software || 'haproxy';
                              const listenerProto = (nlb.listener?.protocol || 'tcp').toUpperCase();
                              const listenerBind = nlb.listener?.bindAddress || '*';
                              const listenerPort = nlb.listener?.port || '-';
                              const backendName = nlb.backend?.name || `backend-${nlbIdx + 1}`;
                              const backendBalance = nlb.backend?.balance || 'roundrobin';
                              const servers = Array.isArray(nlb.backend?.servers) ? nlb.backend.servers : [];

                              return (
                                <tr key={`${backendName}-${nlbIdx}`} className="hover:bg-teal-500/5 transition">
                                  <td className="py-2 px-3 text-xs text-text-muted font-mono">{nlbIdx + 1}</td>
                                  <td className="py-2 px-3 font-extrabold text-text-main">{software}</td>
                                  <td className="py-2 px-3 font-mono font-extrabold text-teal-600 dark:text-teal-400">
                                    {listenerBind}:{listenerPort} ({listenerProto})
                                  </td>
                                  <td className="py-2 px-3">
                                    <span className="font-extrabold text-text-main">{backendName}</span>
                                    <span className="ml-2 text-xs text-text-muted">({backendBalance})</span>
                                  </td>
                                  <td className="py-2 px-3 font-mono text-xs font-extrabold text-text-main">
                                    {servers.length > 0
                                      ? servers.map((s: any) => `${s.name || 'node'} (${s.ip}:${s.port})`).join(', ')
                                      : '-'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex justify-between items-center bg-bg-input px-3.5 py-2 rounded-xl border border-border-main/50">
                      <span className="text-sm text-text-muted font-mono">onpremiseInfraModel</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(JSON.stringify(refinedSourceInfra, null, 2));
                          setIsJsonCopied(true);
                          setTimeout(() => setIsJsonCopied(false), 2000);
                        }}
                        className="px-3 py-1 bg-bg-panel border border-emerald-500/40 hover:bg-emerald-500/10 hover:border-emerald-500/30 rounded-lg text-xs font-extrabold transition flex items-center cursor-pointer text-emerald-600 dark:text-emerald-400"
                      >
                        <Copy className="w-3.5 h-3.5 mr-1" /> {isJsonCopied ? 'Copied!' : 'Copy JSON'}
                      </button>
                    </div>
                    <div className="bg-bg-input border border-border-main rounded-xl p-4 text-xs font-mono text-slate-800 dark:text-emerald-400 max-h-[60vh] overflow-y-auto">
                      <pre>{JSON.stringify(refinedSourceInfra, null, 2)}</pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          <div className="mt-5 pt-4 border-t border-border-main flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowSaveModal(true)}
              disabled={!refinedSourceInfra}
              className="px-5 py-2.5 bg-gradient-to-r from-emerald-400 via-teal-400 to-teal-500 hover:from-emerald-500 hover:to-teal-600 text-slate-950 font-extrabold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5 text-slate-950" />
              <span>Save Source Model</span>
            </button>
            {onNext && (
              <button
                type="button"
                onClick={handleProceedNext}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center gap-2 cursor-pointer"
              >
                <span>Next: Proceed to 2. Migration Planning</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════
          NEW SOURCE GROUP MODAL
      ══════════════════════════════════════════════════ */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="glass-panel rounded-2xl w-full max-w-7xl max-h-[96vh] flex flex-col border border-border-main">

            <div className="flex items-center justify-between px-6 py-4 border-b border-border-main flex-shrink-0">
              <h3 className="text-base font-bold text-text-main">New Source Group</h3>
              <button onClick={() => setShowModal(false)} className="p-1.5 rounded-lg hover:bg-bg-input text-text-muted hover:text-text-main transition cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">
              {/* Group name & description */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-text-muted mb-1.5">Group Name <span className="text-red-400">*</span></label>
                  <input type="text" placeholder="e.g. ai-stack-testbed" value={newGroupName} onChange={e => setNewGroupName(e.target.value)}
                    className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-emerald-500" />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-text-muted mb-1.5">Description</label>
                  <input type="text" placeholder="Optional description" value={newGroupDesc} onChange={e => setNewGroupDesc(e.target.value)}
                    className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-emerald-500" />
                </div>
              </div>

              {/* Shared credentials in modal */}
              <SharedCredsPanel
                show={showModalCreds} onToggle={() => setShowModalCreds(v => !v)}
                enabled={useCommonCred} onToggleEnabled={setUseCommonCred}
                user={commonUser} onUser={setCommonUser}
                port={commonPort} onPort={setCommonPort}
                pemKey={commonKey} onPemKey={setCommonKey}
                password={commonPassword} onPassword={setCommonPassword}
                onKeyDrop={handleCommonKeyDrop}
                onKeyFileSelect={handleCommonKeyFileSelect}
              />

              {/* Server table in modal */}
              <div className="border border-border-main rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-bg-input/20 border-b border-border-main flex flex-wrap items-center gap-2 justify-between">
                  <span className="text-sm font-semibold text-text-main">Server Connections <span className="text-xs font-normal text-text-muted">(optional - can be added later)</span></span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button onClick={handleDownloadTemplate} className="px-3 py-1.5 bg-bg-panel border border-border-main hover:bg-bg-input rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer text-text-muted">
                      <Download className="w-3.5 h-3.5" /> Template (CSV)
                    </button>
                    <label className="px-3 py-1.5 bg-bg-panel border border-border-main hover:bg-bg-input rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer text-text-muted">
                      <Upload className="w-3.5 h-3.5" /> Import CSV / JSON / YAML
                      <input type="file" accept=".csv,.json,.yaml,.yml" onChange={handleJsonImport(setModalRows)} className="hidden" />
                    </label>
                    <button onClick={addModalRow} className="px-3 py-1.5 bg-bg-panel border border-emerald-500/40 hover:bg-emerald-500/10 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer text-emerald-600 dark:text-emerald-400">
                      <Plus className="w-3.5 h-3.5" /> Add Server
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    {TABLE_HEADER}
                    <tbody className="divide-y divide-border-main">
                      {modalRows.map((row, idx) => (
                        <ServerTableRow
                          key={row.localId} row={row} idx={idx}
                          useCommonCred={useCommonCred} commonUser={commonUser} commonPort={commonPort} commonKey={commonKey} commonPassword={commonPassword}
                          onUpdate={updateModalRow}
                          onDelete={handleDeleteModalRow}
                          onKeyDrop={keyDropModal}
                          onKeyFileSelect={keySelectModal}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {modalCredError && (
              <div className="mx-6 mb-4 p-2.5 bg-red-100 dark:bg-red-950/40 border border-red-300 dark:border-red-800/40 text-red-600 dark:text-red-400 text-sm rounded-lg flex-shrink-0">
                {modalCredError}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border-main flex-shrink-0">
              <button onClick={() => setShowModal(false)} className="px-4 py-2.5 bg-bg-input border border-border-main hover:bg-bg-panel rounded-xl text-sm font-bold cursor-pointer">
                Cancel
              </button>
              <button
                disabled={!newGroupName.trim() || isCreating}
                onClick={handleCreateGroup}
                className="px-4 py-2.5 bg-emerald-500 text-slate-950 hover:bg-emerald-600 rounded-xl text-sm font-bold cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                {isCreating ? <><Loader2 className="w-4 h-4 animate-spin" /> Creating…</> : 'Create Source Group'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════
          Delete Source Group Confirm Dialog
      ══════════════════════════════════════════════════ */}
      {deleteConfirmId && (() => {
        const group = sourceGroups.find(g => g.id === deleteConfirmId);
        if (!group) return null;
        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
            <div className="glass-panel p-6 rounded-2xl w-full max-w-md border border-border-main animate-scale-up">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-base font-bold text-text-main flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-red-500" /> Delete Source Group
                </h3>
                <button
                  onClick={() => { setDeleteConfirmId(null); setDeleteConfirmText(''); setGroupDeleteError(''); }}
                  disabled={isDeletingGroup}
                  className="text-text-muted hover:text-text-main transition p-1 hover:bg-bg-input rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <p className="text-sm text-text-muted leading-relaxed">
                  Are you sure you want to delete the source group <strong className="text-text-main">"{group.name}"</strong>? This will permanently delete the group and all its registered server connection entries. This cannot be undone.
                </p>

                <div className="space-y-1.5 pt-1">
                  <label className="block text-xs font-bold text-text-muted">
                    To confirm, type <span className="font-mono bg-bg-panel px-1 py-0.5 rounded border border-border-main/60 text-text-main select-all">{group.name}</span> in the box below:
                  </label>
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="Type the source group name to delete"
                    className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-red-500 font-bold font-mono"
                    disabled={isDeletingGroup}
                  />
                </div>

                {groupDeleteError && (
                  <div className="flex items-center gap-2 bg-red-500/10 text-red-500 px-4 py-3 rounded-xl text-xs font-semibold border border-red-500/20">
                    <span>{groupDeleteError}</span>
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    onClick={() => { setDeleteConfirmId(null); setDeleteConfirmText(''); setGroupDeleteError(''); }}
                    disabled={isDeletingGroup}
                    className="px-4 py-2 bg-bg-panel border border-border-main text-text-main rounded-xl text-sm font-semibold hover:bg-bg-input transition cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleDeleteGroup(deleteConfirmId)}
                    disabled={isDeletingGroup || deleteConfirmText !== group.name}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold transition flex items-center gap-1.5 ${
                      isDeletingGroup || deleteConfirmText !== group.name
                        ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed'
                        : 'bg-red-500 hover:bg-red-600 text-white cursor-pointer shadow-md shadow-red-500/20'
                    }`}
                  >
                    {isDeletingGroup && <Loader2 className="w-4 h-4 animate-spin" />}
                    Confirm Delete
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ══════════════════════════════════════════════════
          Delete Server Connection Confirm Dialog
      ══════════════════════════════════════════════════ */}
      {connectionToDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
          <div className="glass-panel p-6 rounded-2xl w-full max-w-md border border-border-main animate-scale-up">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base font-bold text-text-main flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-500" /> Delete Server Connection
              </h3>
              <button
                onClick={() => { setConnectionToDelete(null); setConnDeleteConfirmText(''); setConnDeleteError(''); }}
                disabled={isDeletingConn}
                className="text-text-muted hover:text-text-main transition p-1 hover:bg-bg-input rounded-lg cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <p className="text-sm text-text-muted leading-relaxed">
                Are you sure you want to delete the server connection <strong className="text-text-main">"{connectionToDelete.name}"</strong>? This will permanently remove the server from this source group.
              </p>

              <div className="space-y-1.5 pt-1">
                <label className="block text-xs font-bold text-text-muted">
                  To confirm, type <span className="font-mono bg-bg-panel px-1 py-0.5 rounded border border-border-main/60 text-text-main select-all">{connectionToDelete.name}</span> in the box below:
                </label>
                <input
                  type="text"
                  value={connDeleteConfirmText}
                  onChange={(e) => setConnDeleteConfirmText(e.target.value)}
                  placeholder="Type the server name/IP to delete"
                  className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-red-500 font-bold font-mono"
                  disabled={isDeletingConn}
                />
              </div>

              {connDeleteError && (
                <div className="flex items-center gap-2 bg-red-500/10 text-red-500 px-4 py-3 rounded-xl text-xs font-semibold border border-red-500/20">
                  <span>{connDeleteError}</span>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  onClick={() => { setConnectionToDelete(null); setConnDeleteConfirmText(''); setConnDeleteError(''); }}
                  disabled={isDeletingConn}
                  className="px-4 py-2 bg-bg-panel border border-border-main text-text-main rounded-xl text-sm font-semibold hover:bg-bg-input transition cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmDeleteConnection}
                  disabled={isDeletingConn || connDeleteConfirmText !== connectionToDelete.name}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold transition flex items-center gap-1.5 ${
                    isDeletingConn || connDeleteConfirmText !== connectionToDelete.name
                      ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed'
                      : 'bg-red-500 hover:bg-red-600 text-white cursor-pointer shadow-md shadow-red-500/20'
                  }`}
                >
                  {isDeletingConn && <Loader2 className="w-4 h-4 animate-spin" />}
                  Confirm Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <SaveRevisionModal
        isOpen={showSaveModal}
        onClose={() => setShowSaveModal(false)}
        title="Save Source Model"
        stageKind="source"
        defaultName={lastSavedSourceModel?.name || buildDefaultModelName('source', activeGroup?.name)}
        defaultDescription={
          lastSavedSourceModel?.description ||
          activeGroup?.description ||
          (refinedSourceInfra?.nodes
            ? `Extracted source infrastructure model (${refinedSourceInfra.nodes.length} nodes)`
            : '')
        }
        defaultVersion={lastSavedSourceModel?.version || '1.0.0'}
        defaultOverwriteId={lastSavedSourceModel?.id || null}
        existingRevisions={savedSourceModels
          .filter(m => !isBuiltInSampleModel(m) && (m.stage || 'source') === 'source')
          .map(m => ({ id: m.id, name: m.name, description: m.description, version: m.version }))}
        onSave={handleSaveArtifact}
      />

      <UnsavedConfirmModal
        isOpen={showUnsavedNextModal}
        onStay={() => setShowUnsavedNextModal(false)}
        onProceed={() => {
          const currentDraft = useMigrationStore.getState().unsavedSourceDraft;
          if (currentDraft) {
            selectSourceModel(currentDraft);
          }
          if (onNext) onNext();
        }}
      />

      <ModelToast
        message={toastMsg}
        tone={toastTone}
        onClose={() => setToastMsg(null)}
      />
    </div>
  );
};
