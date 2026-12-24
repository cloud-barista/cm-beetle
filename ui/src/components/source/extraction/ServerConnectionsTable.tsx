'use client';

import React from 'react';
import { CheckCircle2, Trash2, Upload, X, XCircle } from 'lucide-react';
import type { ServerRow } from './extractionTypes';
import {
  getPemByteSize,
  hasAuth,
  looksLikeSecret,
  tryDecodeBase64Username,
} from './extractionUtils';

interface StatusPillProps {
  status: string;
  failedMsg?: string;
  successLabel?: string;
  failLabel?: string;
}

export const StatusPill: React.FC<StatusPillProps> = ({
  status,
  failedMsg,
  successLabel = 'OK',
  failLabel = 'Failed',
}) => {
  if (!status) return <span className="text-text-muted text-xs">-</span>;
  if (status === 'success') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800/40 rounded-full text-xs font-semibold">
        <CheckCircle2 className="w-3 h-3" />
        {successLabel}
      </span>
    );
  }
  return (
    <span
      title={failedMsg}
      className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-300 dark:border-red-800/40 rounded-full text-xs font-semibold cursor-help"
    >
      <XCircle className="w-3 h-3" />
      {failLabel}
    </span>
  );
};

interface ServerTableRowProps {
  row: ServerRow;
  idx: number;
  useCommonCred: boolean;
  commonUser: string;
  commonPort: number;
  commonKey: string;
  commonPassword: string;
  onUpdate: (id: string, field: keyof ServerRow, v: string) => void;
  onDelete: (id: string) => void;
  onReset?: (id: string) => void;
  onKeyDrop: (id: string, e: React.DragEvent) => void;
  onKeyFileSelect: (id: string, e: React.ChangeEvent<HTMLInputElement>) => void;
}

const ServerTableRow: React.FC<ServerTableRowProps> = ({
  row,
  idx,
  useCommonCred,
  commonUser,
  commonPort,
  commonKey,
  commonPassword,
  onUpdate,
  onDelete,
  onReset,
  onKeyDrop,
  onKeyFileSelect,
}) => {
  const isRegistered = Boolean(row.connId);
  const isDraft = !isRegistered && Boolean(row.name || row.ip);
  const authOk = isRegistered || hasAuth(row, useCommonCred, commonKey, commonPassword);
  return (
    <tr className={`transition ${isRegistered ? 'bg-emerald-500/[0.015]' : 'hover:bg-bg-input/20'}`}>
      <td className="py-2.5 px-3 text-center text-text-muted text-xs">
        {idx + 1}
        {isDraft && (
          <div className="mt-1 text-xs font-extrabold text-amber-600 dark:text-amber-400">Draft</div>
        )}
      </td>

      <td className="py-2.5 px-3">
        {isRegistered ? (
          <div className="px-2">
            <span className="text-sm text-text-main font-extrabold block">{row.name || '-'}</span>
            {row.description && (
              <span
                className="text-xs text-text-muted block truncate max-w-[260px]"
                title={row.description}
              >
                {row.description}
              </span>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            <input
              type="text"
              value={row.name}
              onChange={(e) => onUpdate(row.localId, 'name', e.target.value)}
              placeholder="Server name"
              className="w-full bg-bg-input border border-border-main rounded-lg px-2 py-1.5 text-sm font-extrabold text-text-main focus:outline-none focus:border-emerald-500/50"
            />
            {row.description && (
              <div
                className="text-xs text-text-muted px-1 truncate max-w-[260px]"
                title={row.description}
              >
                {row.description}
              </div>
            )}
          </div>
        )}
      </td>

      <td className="py-2.5 px-3">
        {isRegistered ? (
          <span className="text-sm text-text-main font-extrabold font-mono px-2">{row.ip}</span>
        ) : (
          <input
            type="text"
            placeholder="10.0.1.x"
            value={row.ip}
            onChange={(e) => onUpdate(row.localId, 'ip', e.target.value)}
            className="w-full bg-bg-input border border-border-main rounded-lg px-2 py-1.5 text-sm font-extrabold font-mono text-text-main focus:outline-none focus:border-emerald-500/50"
          />
        )}
      </td>

      <td className="py-2.5 px-3">
        {isRegistered ? (
          <span className="text-sm text-text-main font-extrabold px-2">
            {row.port || commonPort}
          </span>
        ) : (
          <input
            type="number"
            placeholder={useCommonCred ? String(commonPort) : '22'}
            value={row.port}
            onChange={(e) => onUpdate(row.localId, 'port', e.target.value)}
            className="w-full bg-bg-input border border-border-main rounded-lg px-2 py-1.5 text-sm font-extrabold text-text-main focus:outline-none focus:border-emerald-500/50 placeholder-teal-500/40"
          />
        )}
      </td>

      <td className="py-2.5 px-3">
        {isRegistered ? (() => {
          const raw = row.user || commonUser;
          if (!looksLikeSecret(raw)) {
            return <span className="text-sm text-text-main font-extrabold px-2">{raw}</span>;
          }
          const decoded = tryDecodeBase64Username(raw);
          if (decoded) {
            return <span className="text-sm text-text-main font-extrabold px-2">{decoded}</span>;
          }
          return (
            <span
              className="text-xs text-text-muted px-2 italic whitespace-nowrap"
              title="Encrypted by Honeybee - cannot be decrypted by this UI"
            >
              Stored in Honeybee
            </span>
          );
        })() : (
          <input
            type="text"
            placeholder={useCommonCred ? commonUser : 'ubuntu'}
            value={row.user}
            onChange={(e) => onUpdate(row.localId, 'user', e.target.value)}
            className="w-full bg-bg-input border border-border-main rounded-lg px-2 py-1.5 text-sm font-extrabold text-text-main focus:outline-none focus:border-emerald-500/50 placeholder-teal-500/40"
          />
        )}
      </td>

      <td className="py-2.5 px-3">
        {isRegistered ? (
          <span className="text-xs text-text-muted px-2 italic">Stored in Honeybee</span>
        ) : (
          <div className="space-y-1">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => onUpdate(row.localId, 'authMode', 'key')}
                className={`px-2 py-0.5 rounded text-xs font-semibold border cursor-pointer transition ${
                  row.authMode !== 'password'
                    ? 'bg-emerald-100 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400'
                    : 'bg-bg-input border-border-main text-text-muted'
                }`}
              >
                Key
              </button>
              <button
                type="button"
                onClick={() => onUpdate(row.localId, 'authMode', 'password')}
                className={`px-2 py-0.5 rounded text-xs font-semibold border cursor-pointer transition ${
                  row.authMode === 'password'
                    ? 'bg-emerald-100 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400'
                    : 'bg-bg-input border-border-main text-text-muted'
                }`}
              >
                Password
              </button>
            </div>
            {row.authMode === 'password' ? (
              <input
                type="password"
                placeholder={
                  useCommonCred && commonPassword ? 'Inheriting shared password' : 'Enter password'
                }
                value={row.password}
                onChange={(e) => onUpdate(row.localId, 'password', e.target.value)}
                className={`w-full bg-bg-input border rounded-lg px-2 py-1.5 text-sm text-text-main focus:outline-none ${
                  !authOk ? 'border-red-400/60' : 'border-border-main focus:border-emerald-500/50'
                }`}
              />
            ) : row.privateKey ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => onKeyDrop(row.localId, e)}
                className="border border-emerald-500/40 bg-emerald-500/10 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2"
              >
                <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 truncate">
                  ✓ SSH Private Key Loaded ({getPemByteSize(row.privateKey)} bytes)
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <label
                    className="p-0.5 text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 cursor-pointer"
                    title="Replace .pem key file"
                  >
                    <Upload className="w-3 h-3" />
                    <input
                      type="file"
                      accept=".pem,.key,.txt"
                      onChange={(e) => onKeyFileSelect(row.localId, e)}
                      className="hidden"
                    />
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
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => onKeyDrop(row.localId, e)}
                className={`border border-dashed rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 bg-bg-input hover:bg-bg-panel cursor-pointer transition ${
                  !authOk
                    ? 'border-red-400/60'
                    : useCommonCred && commonKey
                      ? 'border-teal-500/40 bg-teal-500/5'
                      : 'border-border-main hover:border-emerald-500/50'
                }`}
              >
                <span
                  className={`text-xs font-bold truncate ${
                    useCommonCred && commonKey
                      ? 'text-teal-600 dark:text-teal-400'
                      : 'text-text-muted'
                  }`}
                >
                  {useCommonCred && commonKey
                    ? `✓ Shared Key (${getPemByteSize(commonKey)} bytes)`
                    : 'Drop .pem file here'}
                </span>
                <Upload className="w-3 h-3 text-emerald-500 shrink-0" />
                <input
                  type="file"
                  accept=".pem,.key,.txt"
                  onChange={(e) => onKeyFileSelect(row.localId, e)}
                  className="hidden"
                />
              </label>
            )}
            {!authOk && (
              <p className="text-xs text-red-500 dark:text-red-400">
                Password or Private Key required
              </p>
            )}
          </div>
        )}
      </td>

      <td className="py-2.5 px-3 text-center">
        <StatusPill
          status={row.connectionStatus}
          failedMsg={row.connectionFailedMsg}
          successLabel="Connected"
          failLabel="Failed"
        />
      </td>
      <td className="py-2.5 px-3 text-center">
        <StatusPill
          status={row.agentStatus}
          failedMsg={row.agentFailedMsg}
          successLabel="OK"
          failLabel="Failed"
        />
      </td>
      <td className="py-2.5 px-3 text-center">
        {isRegistered ? (
          <button
            type="button"
            onClick={() => onDelete(row.localId)}
            className="p-1.5 rounded-lg hover:bg-red-500/10 text-text-muted hover:text-red-400 transition cursor-pointer"
            title="Delete this connection"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => (onReset || onDelete)(row.localId)}
            className="p-1.5 rounded-lg hover:bg-bg-input text-text-muted hover:text-text-main transition cursor-pointer"
            title="Clear this row"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </td>
    </tr>
  );
};

interface ServerConnectionsTableProps {
  rows: ServerRow[];
  useCommonCred: boolean;
  commonUser: string;
  commonPort: number;
  commonKey: string;
  commonPassword: string;
  onUpdate: (id: string, field: keyof ServerRow, v: string) => void;
  onDelete: (id: string) => void;
  onReset?: (id: string) => void;
  onKeyDrop: (id: string, e: React.DragEvent) => void;
  onKeyFileSelect: (id: string, e: React.ChangeEvent<HTMLInputElement>) => void;
}

export const ServerConnectionsTable: React.FC<ServerConnectionsTableProps> = ({
  rows,
  useCommonCred,
  commonUser,
  commonPort,
  commonKey,
  commonPassword,
  onUpdate,
  onDelete,
  onReset,
  onKeyDrop,
  onKeyFileSelect,
}) => (
  <div className="overflow-x-auto">
    <table className="w-full text-left border-collapse text-sm">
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
      <tbody className="divide-y divide-border-main">
        {rows.map((row, idx) => (
          <ServerTableRow
            key={row.localId}
            row={row}
            idx={idx}
            useCommonCred={useCommonCred}
            commonUser={commonUser}
            commonPort={commonPort}
            commonKey={commonKey}
            commonPassword={commonPassword}
            onUpdate={onUpdate}
            onDelete={onDelete}
            onReset={onReset}
            onKeyDrop={onKeyDrop}
            onKeyFileSelect={onKeyFileSelect}
          />
        ))}
      </tbody>
    </table>
  </div>
);
