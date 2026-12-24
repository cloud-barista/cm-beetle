'use client';

import React from 'react';
import { ChevronDown, ChevronUp, Key, Upload, X } from 'lucide-react';
import { getPemByteSize } from './extractionUtils';

interface SharedCredsPanelProps {
  show: boolean;
  onToggle: () => void;
  enabled: boolean;
  onToggleEnabled: (v: boolean) => void;
  user: string;
  onUser: (v: string) => void;
  port: number;
  onPort: (v: number) => void;
  pemKey: string;
  onPemKey: (v: string) => void;
  password: string;
  onPassword: (v: string) => void;
  onKeyDrop: (e: React.DragEvent<HTMLElement>) => void;
  onKeyFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  locked?: boolean;
}

export const SharedCredsPanel: React.FC<SharedCredsPanelProps> = ({
  show,
  onToggle,
  enabled,
  onToggleEnabled,
  user,
  onUser,
  port,
  onPort,
  pemKey,
  onPemKey,
  password,
  onPassword,
  onKeyDrop,
  onKeyFileSelect,
  locked = false,
}) => (
  <div className="border border-border-main rounded-xl overflow-hidden">
    <button
      type="button"
      onClick={onToggle}
      className="w-full px-4 py-3 flex items-center justify-between text-sm font-semibold text-text-muted hover:text-text-main bg-bg-input/20 hover:bg-bg-input/40 transition cursor-pointer"
    >
      <span className="flex items-center gap-2">
        <Key className="w-4 h-4 text-teal-400" />
        Shared SSH Credentials
        {enabled && (
          <span className="text-xs text-teal-500 font-normal">
            (enabled - blank fields inherit these values)
          </span>
        )}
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
        <label
          className={`inline-flex items-center gap-2 mb-3 ${
            locked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
          }`}
        >
          <input
            type="checkbox"
            disabled={locked}
            checked={enabled}
            onChange={(e) => onToggleEnabled(e.target.checked)}
            className="sr-only peer"
          />
          <div className="relative w-9 h-5 bg-bg-input peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-slate-400 after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-teal-600" />
          <span className="text-sm text-text-muted">Enable Auto Inherit</span>
        </label>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-normal text-text-muted mb-1">SSH Username</label>
            <input
              type="text"
              disabled={!enabled || locked}
              value={user}
              onChange={(e) => onUser(e.target.value)}
              className="w-full bg-bg-input border border-border-main disabled:opacity-40 text-text-main rounded-lg px-3 py-2 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-xs font-normal text-text-muted mb-1">SSH Port</label>
            <input
              type="number"
              disabled={!enabled || locked}
              value={port}
              onChange={(e) => onPort(Number(e.target.value))}
              className="w-full bg-bg-input border border-border-main disabled:opacity-40 text-text-main rounded-lg px-3 py-2 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-xs font-normal text-text-muted mb-1">Password</label>
            <input
              type="password"
              disabled={!enabled || locked}
              placeholder="Optional if using key"
              value={password}
              onChange={(e) => onPassword(e.target.value)}
              className="w-full bg-bg-input border border-border-main disabled:opacity-40 text-text-main rounded-lg px-3 py-2 text-sm font-extrabold focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-xs font-normal text-text-muted mb-1">
              Private Key (PEM)
            </label>
            {pemKey ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={!locked && enabled ? onKeyDrop : undefined}
                className={`w-full bg-teal-500/10 border border-teal-500/40 rounded-lg px-3 py-2 flex items-center justify-between gap-2 ${
                  !enabled || locked ? 'opacity-40 pointer-events-none' : ''
                }`}
              >
                <span className="text-xs font-extrabold text-teal-600 dark:text-teal-400 truncate">
                  ✓ SSH Private Key Loaded ({getPemByteSize(pemKey)} bytes)
                </span>
                {!locked && enabled && (
                  <div className="flex items-center gap-1 shrink-0">
                    <label
                      className="p-1 rounded hover:bg-bg-panel text-teal-600 dark:text-teal-400 cursor-pointer"
                      title="Replace .pem file"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <input
                        type="file"
                        accept=".pem,.key,.txt"
                        onChange={onKeyFileSelect}
                        className="hidden"
                      />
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
                onDragOver={(e) => e.preventDefault()}
                onDrop={!locked && enabled ? onKeyDrop : undefined}
                className={`w-full bg-bg-input hover:bg-bg-panel border border-dashed border-border-main hover:border-teal-500/50 rounded-lg px-3 py-2 text-xs font-extrabold text-text-muted hover:text-text-main flex items-center justify-center gap-1.5 transition ${
                  !enabled || locked
                    ? 'opacity-40 pointer-events-none cursor-not-allowed'
                    : 'cursor-pointer'
                }`}
              >
                <Upload className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                <span>Drop .pem file here</span>
                <input
                  type="file"
                  disabled={!enabled || locked}
                  accept=".pem,.key,.txt"
                  onChange={onKeyFileSelect}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>
        {!locked && enabled && !password && !pemKey && (
          <p className="text-xs text-amber-600 dark:text-amber-400 mt-2">
            Provide a Password or Private Key (at least one is required to connect).
          </p>
        )}
      </div>
    )}
  </div>
);
