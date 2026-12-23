'use client';

import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { MigrationJob } from '../../../store/migrationStore';

export interface MigrationJobQueueProps {
  jobs: MigrationJob[];
  activeJob?: MigrationJob;
  getDisplayElapsedSeconds: (job: MigrationJob) => number;
  onSelectJob: (jobId: string) => void;
  onDeleteJob: (job: MigrationJob, e?: React.MouseEvent) => void;
  onBack?: () => void;
}

export const MigrationJobQueue: React.FC<MigrationJobQueueProps> = ({
  jobs,
  activeJob,
  getDisplayElapsedSeconds,
  onSelectJob,
  onDeleteJob,
  onBack,
}) => {
  return (
    <div className="glass-panel p-6 rounded-2xl border border-border-main space-y-4">
      <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
        <h3 className="text-sm font-extrabold text-text-main flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-500" />
          Migration Jobs Queue ({jobs.length})
        </h3>
        <span className="text-xs text-text-muted font-mono bg-bg-panel px-3 py-1 rounded-full border border-border-main">
          Click card to view detailed progress &amp; results
        </span>
      </div>

      {jobs.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {jobs.map((job) => {
            const isSelected = activeJob?.id === job.id;
            const isAws = job.csp === 'AWS';
            const isAzure = job.csp === 'AZURE';
            const isGcp = job.csp === 'GCP';

            return (
              <div
                key={job.id}
                onClick={() => onSelectJob(job.id)}
                role="button"
                tabIndex={0}
                className={`p-4 rounded-xl border text-left transition-all duration-200 cursor-pointer flex flex-col justify-between space-y-3 relative overflow-hidden ${
                  isSelected
                    ? 'bg-emerald-500/10 border-emerald-500/60 shadow-lg shadow-emerald-500/10 ring-1 ring-emerald-500/40'
                    : 'bg-bg-panel/40 border-border-main/50 hover:bg-bg-panel hover:border-border-main'
                }`}
              >
                {isSelected && (
                  <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-emerald-500 to-teal-500" />
                )}

                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <span className="text-base">
                      {isAws ? '🌩️' : isAzure ? '🔷' : isGcp ? '🟢' : '☁️'}
                    </span>
                    <span className="font-extrabold text-sm text-text-main font-mono">
                      {job.isSample && (
                        <span className="text-amber-500 font-bold mr-1">[Sample]</span>
                      )}
                      {job.csp} ({job.infraId})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {job.status === 'Handling' ? (
                      <span className="px-2.5 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full text-xs font-bold flex items-center gap-1.5">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                        <span>● Migrating Infra</span>
                      </span>
                    ) : job.nlbStatus === 'Provisioning' ? (
                      <span className="px-2.5 py-1 bg-amber-500/10 text-amber-500 border border-amber-500/30 rounded-full text-xs font-bold flex items-center gap-1.5">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-500" />
                        <span>● Migrating NLB</span>
                      </span>
                    ) : job.status === 'Success' ? (
                      <span className="px-2.5 py-1 bg-green-500/10 text-green-400 border border-green-500/20 rounded-full text-xs font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-green-400" />
                        <span>✓ Success</span>
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 bg-red-500/10 text-red-400 border border-red-500/20 rounded-full text-xs font-bold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                        <span>✕ Failed</span>
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={(e) => onDeleteJob(job, e)}
                      title="Remove request record from queue"
                      className="p-1 text-text-muted hover:text-red-400 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-center text-xs font-mono text-text-muted pt-1 border-t border-border-main/20">
                  <span>Region: {job.region}</span>
                  <span className="flex items-center gap-1 font-bold text-text-main">
                    <Clock className="w-3.5 h-3.5 text-emerald-500" />
                    {job.status === 'Success' && job.nlbStatus !== 'Provisioning'
                      ? `Time: ${getDisplayElapsedSeconds(job)}s (Done)`
                      : `Time: ${getDisplayElapsedSeconds(job)}s...`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-10 text-center text-text-muted text-sm italic border border-dashed border-border-main/40 rounded-xl">
          No active migration jobs launched yet. Click &quot;Launch New Infrastructure Migration&quot; above to start.
        </div>
      )}

      {onBack && !activeJob && (
        <div className="flex items-center justify-between pt-4 border-t border-border-main/40 mt-4">
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 bg-bg-input/60 hover:bg-bg-main border border-border-main text-text-main font-bold text-xs rounded-xl transition flex items-center space-x-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to 3. Target Cloud Optimizer</span>
          </button>

          <div className="flex items-center space-x-2 px-4 py-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-xl text-xs font-bold font-mono">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Final Step: 4. Migration Execution &amp; Monitoring</span>
          </div>
        </div>
      )}
    </div>
  );
};
