'use client';

import React from 'react';
import { ArrowRight, CheckCircle2, FileText, Plus, Save, Server, Trash2, XCircle } from 'lucide-react';
import type { SourceGroupRecord } from './extractionTypes';
import { getGroupStatusCount } from './extractionUtils';

interface SourceGroupCatalogSectionProps {
  sourceGroups: SourceGroupRecord[];
  activeSgId: string;
  onLoadSampleInfra: () => void;
  onOpenCreateModal: () => void;
  onSelectGroup: (sgId: string) => void;
  onRequestDeleteGroup: (sgId: string) => void;
  onNext?: () => void;
}

export const SourceGroupCatalogSection: React.FC<SourceGroupCatalogSectionProps> = ({
  sourceGroups,
  activeSgId,
  onLoadSampleInfra,
  onOpenCreateModal,
  onSelectGroup,
  onRequestDeleteGroup,
  onNext,
}) => (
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
          type="button"
          onClick={onLoadSampleInfra}
          className="px-4 py-2.5 bg-bg-panel border border-teal-500/40 hover:bg-teal-500/10 text-teal-600 dark:text-teal-400 rounded-xl text-sm font-bold flex items-center gap-2 transition cursor-pointer"
          title="Load built-in 9-node AI Stack Testbed sample infrastructure data (no API call required)"
        >
          <FileText className="w-4 h-4" /> Load Sample Infra
        </button>
        <button
          type="button"
          onClick={onOpenCreateModal}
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
          Click <span className="font-bold text-teal-500">&quot;Load Sample Infra&quot;</span> above to inspect demo data, or{' '}
          <span className="font-bold text-emerald-500">&quot;+ New Source Group&quot;</span> to create one.
        </p>
      </div>
    ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {sourceGroups.map((group) => {
          const isActive = group.id === activeSgId;
          const sc = getGroupStatusCount(group);
          const total = sc?.connection_info_total ?? 0;
          const success = sc?.count_connection_success ?? 0;
          const failed = sc?.count_connection_failed ?? 0;
          const allOk = total > 0 && failed === 0;
          const anyFailed = failed > 0;

          return (
            <div
              key={group.id}
              onClick={() => onSelectGroup(group.id)}
              className={`relative rounded-xl p-5 border-2 cursor-pointer transition-all select-none ${
                isActive
                  ? 'border-emerald-500 bg-emerald-500/5 shadow-md shadow-emerald-500/10'
                  : 'border-border-main bg-bg-input/20 hover:border-emerald-500/40 hover:bg-emerald-500/[0.02]'
              }`}
            >
              {isActive && (
                <span className="absolute top-3 right-10 w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50" />
              )}

              <div className="mb-3 pr-8">
                <div className="font-bold text-text-main text-sm">{group.name}</div>
                {group.description && (
                  <div className="text-xs text-text-muted mt-0.5 truncate">{group.description}</div>
                )}
              </div>

              <div className="mb-4">
                {total > 0 ? (
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${
                      allOk
                        ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800/40'
                        : anyFailed
                          ? 'bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 border-red-300 dark:border-red-800/40'
                          : 'bg-bg-input text-text-muted border-border-main'
                    }`}
                  >
                    {allOk && <CheckCircle2 className="w-3 h-3" />}
                    {anyFailed && <XCircle className="w-3 h-3" />}
                    {success}/{total} Connected
                    {failed > 0 && <span className="opacity-70">/ {failed} failed</span>}
                  </span>
                ) : (
                  <span className="text-xs text-text-muted">No connections - click to add</span>
                )}
              </div>

              <div className="flex items-center" onClick={(e) => e.stopPropagation()}>
                {isActive && (
                  <span className="text-xs font-bold text-emerald-500 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Active
                  </span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRequestDeleteGroup(group.id);
                  }}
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
);
