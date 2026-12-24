'use client';

import React from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Globe,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { ObjectStorageJobCard } from '@/store/migrationStore';

interface StorageMigrationExecutionStepProps {
  namespaceId: string;
  desiredCsp: string;
  isDeploying: boolean;
  objectStorageJobs: ObjectStorageJobCard[];
  selectedJobId: string;
  activeJob?: ObjectStorageJobCard;
  deploymentLog: string[];
  onOpenLaunchModal: () => void;
  onSelectJob: (jobId: string) => void;
  onRequestDeleteJob: (job: ObjectStorageJobCard) => void;
  onCheckStorageAccessPoints: () => void;
  onCheckBucketAccess: (bucketName: string, csp: string, region: string) => void;
  onBackToOptimize: () => void;
}

export const StorageMigrationExecutionStep: React.FC<StorageMigrationExecutionStepProps> = ({
  namespaceId,
  desiredCsp,
  isDeploying,
  objectStorageJobs,
  selectedJobId,
  activeJob,
  deploymentLog,
  onOpenLaunchModal,
  onSelectJob,
  onRequestDeleteJob,
  onCheckStorageAccessPoints,
  onCheckBucketAccess,
  onBackToOptimize,
}) => {
  return (
    <div className="space-y-6 font-sans animate-fade-in">
      <div className="glass-panel px-6 py-4.5 rounded-2xl border border-border-main flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-2 shrink-0">
          <Play className="w-5 h-5 text-emerald-500" />
          <h2 className="text-base font-extrabold text-text-main tracking-tight">
            Target Cloud Migration
          </h2>
        </div>
        <span className="text-sm text-text-muted">
          Execute target cloud object storage migrations, monitor real-time migration status, and inspect provisioned bucket access points.
        </span>
      </div>

      <div className="glass-panel p-4 rounded-2xl border border-border-main flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onOpenLaunchModal}
          disabled={isDeploying}
          className="px-5 py-2.5 bg-gradient-to-r from-emerald-400 via-teal-400 to-teal-500 hover:from-emerald-500 hover:to-teal-600 disabled:opacity-50 text-slate-950 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer shadow-lg shadow-emerald-500/20"
        >
          {isDeploying ? (
            <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
          ) : (
            <Plus className="w-4 h-4 text-slate-950" />
          )}
          <span>Launch New Migration</span>
        </button>

        <div className="px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-xs font-bold font-mono text-text-main flex items-center gap-2">
          <Zap className="w-4 h-4 text-emerald-500" />
          <span>
            Active Migration Jobs ({objectStorageJobs.filter((j) => j.status === 'Handling').length}{' '}
            Running / {objectStorageJobs.filter((j) => j.status === 'Success').length} Completed)
          </span>
        </div>
      </div>

      <div className="glass-panel p-6 rounded-2xl border border-border-main space-y-4 shadow-sm">
        <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
          <h3 className="text-sm font-extrabold text-text-main flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-500" />
            Migration Jobs Queue ({objectStorageJobs.length})
          </h3>
          <span className="text-xs text-text-muted font-mono bg-bg-panel px-3 py-1 rounded-full border border-border-main">
            Click card to view detailed progress &amp; results
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {objectStorageJobs.map((job) => {
            const isSelected = job.id === selectedJobId;
            return (
              <div
                key={job.id}
                onClick={() => onSelectJob(job.id)}
                className={`p-4 rounded-xl border text-left transition-all duration-200 cursor-pointer flex flex-col justify-between space-y-3 relative overflow-hidden ${
                  isSelected
                    ? 'bg-emerald-500/10 border-emerald-500/60 shadow-lg shadow-emerald-500/10 ring-1 ring-emerald-500/40'
                    : 'bg-bg-panel hover:bg-bg-input border-border-main/60'
                }`}
              >
                <div className="absolute top-0 left-0 w-full h-0.5 bg-gradient-to-r from-emerald-500 to-teal-500" />

                <div className="flex justify-between items-center gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-base shrink-0">
                      {job.csp.toLowerCase() === 'aws'
                        ? '🌩️'
                        : job.csp.toLowerCase() === 'azure'
                          ? '🔷'
                          : '🟢'}
                    </span>
                    <span
                      className="font-extrabold text-sm text-text-main font-mono truncate"
                      title={job.name}
                    >
                      {job.isSample && (
                        <span className="text-amber-500 font-bold mr-1">[Sample]</span>
                      )}
                      {job.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1 shrink-0 ${
                        job.status === 'Success'
                          ? 'bg-green-500/10 text-green-400 border border-green-500/20'
                          : job.status === 'Handling'
                            ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                            : 'bg-red-500/10 text-red-400 border border-red-500/20'
                      }`}
                    >
                      {job.status === 'Success' && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-green-400" />
                      )}
                      {job.status === 'Handling' && (
                        <RefreshCw className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                      )}
                      {job.status === 'Failed' && <X className="w-3.5 h-3.5 text-red-400" />}
                      <span>{job.status === 'Success' ? '✓ Success' : job.status}</span>
                    </span>

                    {!job.isSample && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRequestDeleteJob(job);
                        }}
                        className="p-1 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
                        title="Delete job from queue history"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex justify-between items-center text-xs font-mono text-text-muted pt-1 border-t border-border-main/20">
                  <span>Region: {job.region}</span>
                  <span className="flex items-center gap-1 font-bold text-text-main">
                    <Clock className="w-3.5 h-3.5 text-emerald-500" />
                    Time: {job.elapsedSeconds}s ({job.status === 'Handling' ? 'Running' : 'Done'})
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {activeJob && (
        <div className="glass-panel p-6 rounded-2xl border border-border-main space-y-6 animate-fade-in shadow-sm">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 border-b border-border-main/20 pb-4">
            <h3 className="text-base font-extrabold text-text-main flex items-center gap-2">
              <span className="text-lg">
                {(activeJob.csp || desiredCsp).toLowerCase() === 'aws'
                  ? '🌩️'
                  : (activeJob.csp || desiredCsp).toLowerCase() === 'azure'
                    ? '🔷'
                    : '🟢'}
              </span>
              <span>
                Selected Job Detail:{' '}
                {activeJob.isSample && (
                  <span className="text-amber-500 font-bold mr-1">[Sample]</span>
                )}
                [{activeJob.name}]
              </span>
            </h3>

            <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-text-muted">
              <span>
                Namespace: <strong className="text-text-main">{namespaceId || 'mig01'}</strong>
              </span>
              <span>
                Req ID:{' '}
                <strong className="text-emerald-500">{activeJob.reqId || 'req-20260723-001'}</strong>
              </span>
              <span>
                Elapsed: <strong className="text-teal-400">{activeJob.elapsedSeconds ?? 0}s</strong>
              </span>
              {!activeJob.isSample && (
                <button
                  type="button"
                  onClick={() => onRequestDeleteJob(activeJob)}
                  className="px-2.5 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                  title="Delete job history from queue"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete History</span>
                </button>
              )}
            </div>
          </div>

          <div className="bg-bg-panel/50 border border-border-main/40 p-5 rounded-xl space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase font-mono">
                API MIGRATION EXECUTION STATUS
              </span>
              <span className="text-xs font-bold text-text-muted font-mono">
                API Status:{' '}
                <strong
                  className={
                    activeJob.status === 'Success'
                      ? 'text-green-400'
                      : activeJob.status === 'Handling'
                        ? 'text-amber-400'
                        : 'text-red-400'
                  }
                >
                  {activeJob.status || 'Success'}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              <div className="bg-bg-input/60 border border-emerald-500/30 p-3.5 rounded-xl flex items-center space-x-3">
                <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg font-bold text-xs">
                  ✓
                </div>
                <div>
                  <h4 className="text-xs font-bold text-text-main">1. Request Accepted</h4>
                  <p className="text-xs text-text-muted font-mono">HTTP 202 (ReqID Issued)</p>
                </div>
              </div>

              <div className="bg-bg-input/60 border border-emerald-500/30 p-3.5 rounded-xl flex items-center space-x-3">
                <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg font-bold text-xs">
                  ✓
                </div>
                <div>
                  <h4 className="text-xs font-bold text-text-main">2. Migrating</h4>
                  <p className="text-xs text-text-muted font-mono">Finished Processing</p>
                </div>
              </div>

              <div
                className={`p-3.5 rounded-xl flex items-center space-x-3 ${
                  activeJob.status === 'Success'
                    ? 'bg-green-500/10 border border-green-500/40'
                    : 'bg-bg-input/60 border border-border-main/30'
                }`}
              >
                <div className="p-2 bg-green-500/20 text-green-400 rounded-lg font-bold text-xs">
                  ✓
                </div>
                <div>
                  <h4 className="text-xs font-bold text-text-main">3. Completed</h4>
                  <p className="text-xs text-text-muted font-mono">
                    Object Storage Active &amp; Ready
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-text-main flex items-center space-x-2">
                <Globe className="w-4 h-4 text-emerald-500" />
                <span>Provisioned Cloud Storage Buckets &amp; Connectivity Verification</span>
              </h4>
              <button
                type="button"
                onClick={onCheckStorageAccessPoints}
                className="px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                <span>Check Storage Access Points</span>
              </button>
            </div>

            <div className="bg-bg-panel border border-border-main/60 rounded-xl overflow-hidden shadow-sm">
              <table className="w-full text-xs text-left">
                <thead className="bg-bg-input/60 border-b border-border-main/40 text-text-muted uppercase font-mono">
                  <tr>
                    <th className="p-3.5 font-bold">Bucket Name</th>
                    <th className="p-3.5 font-bold">Target Storage Class</th>
                    <th className="p-3.5 font-bold">CORS Status</th>
                    <th className="p-3.5 font-bold">Versioning</th>
                    <th className="p-3.5 font-bold">Storage Access Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-main/30 font-mono">
                  {(activeJob.buckets || []).map((b, idx) => (
                    <tr key={idx} className="hover:bg-bg-main/30 transition">
                      <td className="p-3.5 font-extrabold text-text-main">{b.name}</td>
                      <td className="p-3.5 font-bold text-emerald-500">{b.targetClass}</td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            b.cors === 'ENABLED'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-slate-500/20 text-slate-400'
                          }`}
                        >
                          {b.cors}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            b.versioning === 'ENABLED'
                              ? 'bg-teal-500/20 text-teal-400'
                              : 'bg-slate-500/20 text-slate-400'
                          }`}
                        >
                          {b.versioning}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <button
                          type="button"
                          onClick={() =>
                            onCheckBucketAccess(
                              b.name,
                              (activeJob.csp || 'aws').toUpperCase(),
                              activeJob.region || 'ap-northeast-2'
                            )
                          }
                          className="px-3 py-1 bg-bg-input hover:bg-bg-main border border-border-main text-emerald-600 dark:text-emerald-400 rounded-lg font-bold transition flex items-center space-x-1.5 cursor-pointer text-xs"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Check Bucket Access</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-bold text-text-muted font-mono uppercase">
              REST API REQUEST &amp; RESPONSE LOG
            </h4>
            <div className="bg-bg-input p-4 rounded-xl border border-border-main/40 font-mono text-xs text-text-muted space-y-1.5 max-h-48 overflow-y-auto">
              {(activeJob.logs || deploymentLog).map((line, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="text-emerald-500">›</span>
                  <span
                    className={
                      line.includes('Error')
                        ? 'text-red-400 font-bold'
                        : line.includes('Success')
                          ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                          : ''
                    }
                  >
                    {line}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-4 border-t border-border-main/30 mt-4">
        <button
          type="button"
          onClick={onBackToOptimize}
          className="px-4 py-2 bg-bg-input border border-border-main hover:bg-bg-main text-text-main font-bold text-xs rounded-xl transition cursor-pointer flex items-center space-x-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to 3. Target Object Storage Optimizer</span>
        </button>

        <div className="flex items-center space-x-2 px-4 py-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-xl text-xs font-bold font-mono">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>Final Step: 4. Migration Execution &amp; Monitoring</span>
        </div>
      </div>
    </div>
  );
};
