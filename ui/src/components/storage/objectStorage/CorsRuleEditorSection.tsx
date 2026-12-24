'use client';

import React from 'react';
import { AlertCircle, Globe } from 'lucide-react';
import { CorsRuleCallbacks, CorsRuleItem } from './storageTypes';
import { HTTP_METHODS } from './storageUtils';

interface CorsRuleEditorSectionProps {
  bucketIndex: number;
  titleBucketName: string;
  corsRule: CorsRuleItem;
  callbacks: CorsRuleCallbacks;
}

export const CorsRuleEditorSection: React.FC<CorsRuleEditorSectionProps> = ({
  bucketIndex,
  titleBucketName,
  corsRule,
  callbacks,
}) => {
  return (
    <div className="space-y-4 pt-4 border-t border-border-main/40">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center space-x-2">
          <Globe className="w-4 h-4 text-emerald-500" />
          <span className="font-extrabold text-sm text-text-main">
            CORS Detailed Configuration Rules ({titleBucketName})
          </span>
        </div>

        <div className="flex items-center space-x-3 text-xs shrink-0">
          <button
            type="button"
            onClick={callbacks.onOpenCorsGuide}
            className="px-3 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-bold rounded-lg transition cursor-pointer flex items-center space-x-1"
          >
            <AlertCircle className="w-3.5 h-3.5 text-emerald-500" />
            <span>CORS Rule Guide &amp; Examples</span>
          </button>
          <div className="flex items-center space-x-1.5 font-mono">
            <span className="text-text-muted font-normal">Status:</span>
            <span className="px-2 py-0.5 rounded font-bold bg-emerald-500/20 text-emerald-400">
              ENABLED
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-sm w-full">
        <div className="space-y-2 bg-bg-input/60 p-3.5 rounded-xl border border-border-main/40 min-w-0">
          <label className="font-normal text-sm text-text-muted block">Allowed Origins (allowedOrigin)</label>
          <div className="flex flex-wrap gap-1.5 min-h-[36px] items-center p-2 bg-bg-input rounded-lg border border-border-main/40">
            {corsRule.allowedOrigin.map((orig, oIdx) => (
              <span
                key={oIdx}
                className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 px-2.5 py-1 rounded-md font-mono text-sm font-bold flex items-center space-x-1"
              >
                <span>{orig}</span>
                <button
                  type="button"
                  onClick={() => callbacks.onRemoveCorsOrigin(bucketIndex, oIdx)}
                  className="hover:text-red-400 font-extrabold ml-1 cursor-pointer"
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
          <div className="flex items-center space-x-2 pt-1">
            <input
              type="text"
              value={callbacks.newOriginInputs[bucketIndex] || ''}
              onChange={(e) => callbacks.onOriginInputChange(bucketIndex, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  callbacks.onAddCorsOrigin(bucketIndex, callbacks.newOriginInputs[bucketIndex] || '');
                }
              }}
              placeholder="e.g. https://example.com or *"
              className="flex-1 min-w-0 px-3 py-2 bg-bg-input border border-border-main rounded-lg text-text-main font-mono text-sm focus:outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={() =>
                callbacks.onAddCorsOrigin(bucketIndex, callbacks.newOriginInputs[bucketIndex] || '')
              }
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer transition text-sm shrink-0"
            >
              Add Origin
            </button>
          </div>
        </div>

        <div className="space-y-2 bg-bg-input/60 p-3.5 rounded-xl border border-border-main/40">
          <label className="font-normal text-sm text-text-muted block">Allowed HTTP Methods (allowedMethod)</label>
          <div className="flex flex-wrap gap-1.5 p-2 bg-bg-input rounded-lg border border-border-main/40">
            {HTTP_METHODS.map((m) => {
              const isSelected = corsRule.allowedMethod.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => callbacks.onToggleCorsMethod(bucketIndex, m)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-mono font-bold transition cursor-pointer border ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950 border-emerald-500 shadow-sm'
                      : 'bg-bg-panel text-text-muted border-border-main hover:text-text-main'
                  }`}
                >
                  {isSelected ? `✓ ${m}` : m}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 bg-bg-input/60 p-3.5 rounded-xl border border-border-main/40">
          <label className="font-normal text-sm text-text-muted block">Allowed Headers (allowedHeader)</label>
          <div className="flex flex-wrap gap-1.5 min-h-[36px] items-center p-2 bg-bg-input rounded-lg border border-border-main/40">
            {corsRule.allowedHeader.map((h, hIdx) => (
              <span
                key={hIdx}
                className="bg-teal-500/15 border border-teal-500/30 text-teal-600 dark:text-teal-400 px-2.5 py-1 rounded-md font-mono text-sm font-bold flex items-center space-x-1"
              >
                <span>{h}</span>
                <button
                  type="button"
                  onClick={() => callbacks.onRemoveCorsHeader(bucketIndex, 'allowedHeader', hIdx)}
                  className="hover:text-red-400 font-extrabold ml-1 cursor-pointer"
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
          <div className="flex items-center space-x-2 pt-1">
            <input
              type="text"
              value={callbacks.newAllowedHeaderInputs[bucketIndex] || ''}
              onChange={(e) => callbacks.onAllowedHeaderInputChange(bucketIndex, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  callbacks.onAddCorsHeader(
                    bucketIndex,
                    'allowedHeader',
                    callbacks.newAllowedHeaderInputs[bucketIndex] || ''
                  );
                }
              }}
              placeholder="e.g. * or Content-Type"
              className="flex-1 min-w-0 px-3 py-2 bg-bg-input border border-border-main rounded-lg text-text-main font-mono text-sm focus:outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={() =>
                callbacks.onAddCorsHeader(
                  bucketIndex,
                  'allowedHeader',
                  callbacks.newAllowedHeaderInputs[bucketIndex] || ''
                )
              }
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer transition text-sm shrink-0"
            >
              Add Header
            </button>
          </div>
        </div>

        <div className="space-y-2 bg-bg-input/60 p-3.5 rounded-xl border border-border-main/40 min-w-0">
          <label className="font-normal text-sm text-text-muted block">
            Expose Headers &amp; Max Age (exposeHeader &amp; maxAgeSeconds)
          </label>
          <div className="flex flex-wrap gap-1.5 min-h-[36px] items-center p-2 bg-bg-input rounded-lg border border-border-main/40">
            {corsRule.exposeHeader.map((eh, ehIdx) => (
              <span
                key={ehIdx}
                className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 px-2.5 py-1 rounded-md font-mono text-sm font-bold flex items-center space-x-1"
              >
                <span>{eh}</span>
                <button
                  type="button"
                  onClick={() => callbacks.onRemoveCorsHeader(bucketIndex, 'exposeHeader', ehIdx)}
                  className="hover:text-red-400 font-extrabold ml-1 cursor-pointer"
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <input
              type="text"
              value={callbacks.newExposeHeaderInputs[bucketIndex] || ''}
              onChange={(e) => callbacks.onExposeHeaderInputChange(bucketIndex, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  callbacks.onAddCorsHeader(
                    bucketIndex,
                    'exposeHeader',
                    callbacks.newExposeHeaderInputs[bucketIndex] || ''
                  );
                }
              }}
              placeholder="e.g. ETag"
              className="flex-1 min-w-0 px-3 py-2 bg-bg-input border border-border-main rounded-lg text-text-main font-mono text-sm focus:outline-none focus:border-emerald-500"
            />
            <div className="flex items-center space-x-1.5">
              <span className="text-xs text-text-muted font-normal shrink-0">MaxAge(s):</span>
              <input
                type="number"
                value={corsRule.maxAgeSeconds}
                onChange={(e) =>
                  callbacks.onUpdateCorsMaxAge(bucketIndex, parseInt(e.target.value, 10) || 0)
                }
                className="w-full px-2 py-1.5 bg-bg-input border border-border-main rounded-lg text-text-main font-mono text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
