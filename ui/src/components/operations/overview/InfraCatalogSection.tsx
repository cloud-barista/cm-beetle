'use client';

import React from 'react';
import { Eye, LayoutGrid, List, Loader2, RefreshCw, Server, Trash2 } from 'lucide-react';
import type { MigrationJob } from '../../../store/migrationStore';
import { SAMPLE_INFRA_ID } from './overviewUtils';

export interface InfraCatalogSectionProps {
  migratedInfraIds: string[];
  selectedInfraId: string;
  catalogViewMode: 'grid' | 'table';
  isLoadingIds: boolean;
  isLoadingDetail: boolean;
  deletingInfrasMap: Record<string, { reqId: string; [key: string]: unknown }>;
  jobs: MigrationJob[];
  completedJobs: MigrationJob[];
  onChangeViewMode: (mode: 'grid' | 'table') => void;
  onRefresh: () => void;
  onLoadDetail: (infraId: string) => void;
  onRequestDelete: (infraId: string) => void;
}

export const InfraCatalogSection: React.FC<InfraCatalogSectionProps> = ({
  migratedInfraIds,
  selectedInfraId,
  catalogViewMode,
  isLoadingIds,
  isLoadingDetail,
  deletingInfrasMap,
  jobs,
  completedJobs,
  onChangeViewMode,
  onRefresh,
  onLoadDetail,
  onRequestDelete,
}) => {
  const resolveInfraMeta = (infraId: string) => {
    const isSelected = selectedInfraId === infraId;
    const isTerminating = Boolean(deletingInfrasMap[infraId]);
    const matchingActiveJob = jobs.find(
      (j) =>
        (j.infraId === infraId || j.id === infraId || (j.reqId && j.reqId === infraId)) &&
        (j.status === 'Handling' || j.nlbStatus === 'Provisioning')
    );
    const isMigrating = Boolean(matchingActiveJob);
    const matchingJob =
      completedJobs.find((j) => j.infraId === infraId || j.id === infraId) ||
      jobs.find((j) => j.infraId === infraId || j.id === infraId);
    const csp =
      matchingJob?.csp ||
      (infraId.toLowerCase().includes('aws')
        ? 'AWS'
        : infraId.toLowerCase().includes('azure')
          ? 'AZURE'
          : 'GCP');
    const region = matchingJob?.region || 'ap-northeast-2';
    return { isSelected, isTerminating, isMigrating, matchingActiveJob, csp, region };
  };

  return (
    <div className="glass-panel p-6 rounded-2xl border border-border-main space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3 border-b border-border-main/20 pb-3">
        <h3 className="text-sm font-extrabold text-text-main flex items-center gap-2">
          <Server className="w-4 h-4 text-emerald-500" />
          Cloud Infrastructures ({migratedInfraIds.length})
        </h3>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-bg-panel/80 p-0.5 rounded-lg border border-border-main">
            <button
              type="button"
              onClick={() => onChangeViewMode('grid')}
              className={`p-1.5 px-2.5 rounded-md transition cursor-pointer text-xs flex items-center gap-1 font-bold font-mono ${
                catalogViewMode === 'grid'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-text-muted hover:text-text-main'
              }`}
              title="Cards Grid View"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('table')}
              className={`p-1.5 px-2.5 rounded-md transition cursor-pointer text-xs flex items-center gap-1 font-bold font-mono ${
                catalogViewMode === 'table'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-text-muted hover:text-text-main'
              }`}
              title="Compact Table Row View"
            >
              <List className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoadingIds}
            className="px-3 py-1.5 bg-bg-panel hover:bg-border-main/20 text-emerald-500 rounded-lg border border-border-main text-xs font-bold transition cursor-pointer flex items-center gap-1.5 font-mono"
            title="Refresh migrated infra list from API"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingIds ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {migratedInfraIds.length > 0 ? (
        catalogViewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {migratedInfraIds.map((infraId) => {
              const { isSelected, isTerminating, isMigrating, matchingActiveJob, csp, region } =
                resolveInfraMeta(infraId);

              return (
                <div
                  key={infraId}
                  className={`p-4 rounded-xl border text-left transition-all duration-200 flex flex-col justify-between space-y-3 relative overflow-hidden ${
                    isTerminating || isMigrating
                      ? 'bg-amber-500/5 border-amber-500/40'
                      : isSelected
                        ? 'bg-emerald-500/10 border-emerald-500/60 shadow-lg shadow-emerald-500/10 ring-1 ring-emerald-500/40'
                        : 'bg-bg-panel/40 border-border-main/40 hover:bg-bg-panel/80 hover:border-border-main'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {infraId === SAMPLE_INFRA_ID && (
                          <span className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/40 font-mono shadow-sm">
                            [Sample]
                          </span>
                        )}
                        <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-mono">
                          {csp}
                        </span>
                        <span className="text-xs font-bold text-text-muted font-mono truncate max-w-[120px]">
                          {region}
                        </span>
                      </div>
                      <h4
                        className="font-extrabold text-sm text-text-main truncate max-w-[200px]"
                        title={infraId}
                      >
                        {infraId}
                      </h4>
                    </div>

                    {isTerminating ? (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/30 flex items-center gap-1 font-mono shrink-0">
                        <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-ping" />
                        Terminating...
                      </span>
                    ) : isMigrating ? (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/30 flex items-center gap-1 font-mono shrink-0">
                        <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-ping" />
                        {matchingActiveJob?.nlbStatus === 'Provisioning'
                          ? 'NLB Migrating...'
                          : 'Migrating...'}
                      </span>
                    ) : (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800/40 flex items-center gap-1 font-mono shrink-0">
                        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                        Deployed
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-main/20">
                    <button
                      type="button"
                      onClick={() => onLoadDetail(infraId)}
                      disabled={
                        isTerminating ||
                        isMigrating ||
                        (isLoadingDetail && selectedInfraId === infraId)
                      }
                      className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer font-mono ${
                        isTerminating || isMigrating
                          ? 'bg-bg-input text-text-muted border border-border-main opacity-50 cursor-not-allowed'
                          : isSelected
                            ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                            : 'bg-bg-input hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-border-main'
                      }`}
                      title={
                        isTerminating
                          ? 'Infrastructure is currently terminating'
                          : isMigrating
                            ? 'Infrastructure migration in progress'
                            : `Load detail for ${infraId}`
                      }
                    >
                      {isTerminating ||
                      isMigrating ||
                      (isLoadingDetail && selectedInfraId === infraId) ? (
                        <Loader2
                          className={`w-3.5 h-3.5 animate-spin ${
                            isTerminating || isMigrating ? 'text-amber-500' : ''
                          }`}
                        />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isTerminating
                          ? 'Terminating...'
                          : isMigrating
                            ? 'Migrating...'
                            : isSelected
                              ? 'Loaded ✓'
                              : 'Load Detail'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRequestDelete(infraId)}
                      disabled={isTerminating || isMigrating || infraId === SAMPLE_INFRA_ID}
                      className="py-1.5 px-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer font-mono disabled:opacity-30 disabled:cursor-not-allowed"
                      title={
                        infraId === SAMPLE_INFRA_ID
                          ? 'Sample infrastructure cannot be deleted'
                          : isTerminating
                            ? 'Termination already in progress'
                            : isMigrating
                              ? 'Migration in progress'
                              : `Delete infrastructure ${infraId}`
                      }
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border-main/40 bg-bg-panel/20">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-border-main/40 bg-bg-panel/80 text-text-muted font-bold">
                  <th className="py-2.5 px-4 w-12 text-center">#</th>
                  <th className="py-2.5 px-4">Infrastructure ID</th>
                  <th className="py-2.5 px-4">CSP / Region</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-main/20">
                {migratedInfraIds.map((infraId, idx) => {
                  const { isSelected, isTerminating, isMigrating, matchingActiveJob, csp, region } =
                    resolveInfraMeta(infraId);

                  return (
                    <tr
                      key={infraId}
                      className={`transition hover:bg-bg-panel/60 ${
                        isSelected ? 'bg-emerald-500/10 font-bold' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 text-center text-text-muted">{idx + 1}</td>
                      <td className="py-2.5 px-4 font-bold text-text-main flex items-center gap-1.5">
                        {infraId === SAMPLE_INFRA_ID && (
                          <span className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/40 font-mono shadow-sm">
                            [Sample]
                          </span>
                        )}
                        <span>{infraId}</span>
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="text-emerald-600 dark:text-emerald-400 font-extrabold mr-2">
                          {csp}
                        </span>
                        <span className="text-text-muted">{region}</span>
                      </td>
                      <td className="py-2.5 px-4">
                        {isTerminating ? (
                          <span className="inline-flex items-center gap-1 text-amber-500 font-bold">
                            <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-ping" />
                            Terminating...
                          </span>
                        ) : isMigrating ? (
                          <span className="inline-flex items-center gap-1 text-amber-500 font-bold">
                            <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-ping" />
                            {matchingActiveJob?.nlbStatus === 'Provisioning'
                              ? 'NLB Migrating...'
                              : 'Migrating...'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                            Deployed
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onLoadDetail(infraId)}
                            disabled={
                              isTerminating ||
                              isMigrating ||
                              (isLoadingDetail && selectedInfraId === infraId)
                            }
                            className={`py-1 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                              isTerminating || isMigrating
                                ? 'bg-bg-input text-text-muted border border-border-main opacity-50 cursor-not-allowed'
                                : isSelected
                                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                                  : 'bg-bg-input hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-border-main'
                            }`}
                          >
                            {isTerminating ||
                            isMigrating ||
                            (isLoadingDetail && selectedInfraId === infraId) ? (
                              <Loader2
                                className={`w-3.5 h-3.5 animate-spin ${
                                  isTerminating || isMigrating ? 'text-amber-500' : ''
                                }`}
                              />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {isTerminating
                                ? 'Terminating...'
                                : isMigrating
                                  ? 'Migrating...'
                                  : isSelected
                                    ? 'Loaded ✓'
                                    : 'Load Detail'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onRequestDelete(infraId)}
                            disabled={isTerminating || isMigrating || infraId === SAMPLE_INFRA_ID}
                            className="py-1 px-3 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                            title={
                              infraId === SAMPLE_INFRA_ID
                                ? 'Sample infrastructure cannot be deleted'
                                : isTerminating
                                  ? 'Termination already in progress'
                                  : isMigrating
                                    ? 'Migration in progress'
                                    : `Delete infrastructure ${infraId}`
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="py-8 text-center text-text-muted text-xs font-mono italic">
          No deployed infrastructures found. Execute a migration in Tab 4 to deploy new infrastructure.
        </div>
      )}
    </div>
  );
};
