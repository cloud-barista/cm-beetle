'use client';

import React from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Globe,
  Network,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { MigrationJob } from '../../../store/migrationStore';
import type { CheckSSHReadyResponse, CloudModelEnvelope } from '../../../types/migration';
import { extractLatestUpstreamProgress, isGpuSpecId } from './executionUtils';

export interface MigrationJobDetailPanelProps {
  activeJob: MigrationJob;
  selectedCloudModel: CloudModelEnvelope | null;
  elapsedSeconds: number;
  sshResponse?: CheckSSHReadyResponse;
  sshCooldownSec: number;
  sshLoading: boolean;
  probingNlb: boolean;
  onDeleteJob: (job: MigrationJob) => void;
  onCheckSshReady: (filterNodeName?: string) => void;
  onViewInOverview: (infraId: string) => void;
  onProbeNlbHealth: (job: MigrationJob) => void;
  onBack?: () => void;
}

export const MigrationJobDetailPanel: React.FC<MigrationJobDetailPanelProps> = ({
  activeJob,
  selectedCloudModel,
  elapsedSeconds,
  sshResponse,
  sshCooldownSec,
  sshLoading,
  probingNlb,
  onDeleteJob,
  onCheckSshReady,
  onViewInOverview,
  onProbeNlbHealth,
  onBack,
}) => {
  return (
    <div className="glass-panel p-6 rounded-2xl border border-border-main space-y-6 animate-fade-in">
      {/* Selected Job Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 border-b border-border-main/20 pb-4">
        <h3 className="text-base font-extrabold text-text-main flex items-center gap-2">
          <span className="text-lg">
            {activeJob.csp === 'AWS' ? '🌩️' : activeJob.csp === 'AZURE' ? '🔷' : '🟢'}
          </span>
          <span>
            Selected Job Detail:{' '}
            {activeJob.isSample && (
              <span className="text-amber-500 font-bold mr-1">[Sample]</span>
            )}
            [{activeJob.csp} ({activeJob.infraId})]
          </span>
        </h3>

        <div className="flex items-center gap-3 text-xs font-mono text-text-muted">
          <span>
            Namespace: <strong className="text-text-main">{activeJob.nsId}</strong>
          </span>
          <span>
            Req ID:{' '}
            <strong className="text-emerald-500">{activeJob.reqId || 'Pending...'}</strong>
          </span>
          <span>
            Elapsed: <strong className="text-teal-400">{elapsedSeconds}s</strong>
          </span>
          <button
            type="button"
            onClick={() => onDeleteJob(activeJob)}
            className="px-2.5 py-1 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 rounded-lg text-xs font-bold font-mono flex items-center gap-1 transition cursor-pointer ml-1"
            title="Remove request record from queue"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Record</span>
          </button>
        </div>
      </div>

      {/* Simplified 3-Stage API Status Flow */}
      <div className="bg-bg-panel/50 border border-border-main/40 p-5 rounded-xl space-y-3">
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase font-mono">
            API Migration Execution Status
          </span>
          <span className="text-xs font-bold text-text-muted font-mono">
            API Status:{' '}
            <strong
              className={
                activeJob.status === 'Success'
                  ? 'text-green-400'
                  : activeJob.status === 'Handling'
                    ? 'text-emerald-400'
                    : 'text-red-400'
              }
            >
              {activeJob.status}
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

          <div
            className={`p-3.5 rounded-xl border flex items-center space-x-3 ${
              activeJob.status === 'Handling'
                ? 'bg-emerald-500/10 border-emerald-500/40 animate-pulse'
                : 'bg-bg-input/60 border-emerald-500/30'
            }`}
          >
            <div
              className={`p-2 rounded-lg font-bold text-xs ${
                activeJob.status === 'Handling'
                  ? 'bg-emerald-500/30 text-emerald-300'
                  : 'bg-emerald-500/20 text-emerald-400'
              }`}
            >
              {activeJob.status === 'Handling' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                '✓'
              )}
            </div>
            <div>
              <h4 className="text-xs font-bold text-text-main">2. Migrating</h4>
              <p className="text-xs text-text-muted font-mono">
                {activeJob.status === 'Handling'
                  ? 'Processing (Handling)...'
                  : 'Finished Processing'}
              </p>
            </div>
          </div>

          <div
            className={`p-3.5 rounded-xl border flex items-center space-x-3 ${
              activeJob.status === 'Success'
                ? 'bg-green-500/10 border-green-500/40'
                : activeJob.status === 'Failed'
                  ? 'bg-red-500/10 border-red-500/40'
                  : 'bg-bg-panel/30 border-border-main/20 opacity-50'
            }`}
          >
            <div
              className={`p-2 rounded-lg font-bold text-xs ${
                activeJob.status === 'Success'
                  ? 'bg-green-500/20 text-green-400'
                  : activeJob.status === 'Failed'
                    ? 'bg-red-500/20 text-red-400'
                    : 'bg-bg-panel text-text-muted'
              }`}
            >
              {activeJob.status === 'Success'
                ? '✓'
                : activeJob.status === 'Failed'
                  ? '✕'
                  : '3'}
            </div>
            <div>
              <h4 className="text-xs font-bold text-text-main">
                {activeJob.status === 'Success'
                  ? '3. Completed'
                  : activeJob.status === 'Failed'
                    ? '3. Failed'
                    : '3. Final Result'}
              </h4>
              <p className="text-xs text-text-muted font-mono">
                {activeJob.status === 'Success'
                  ? 'Infra Active & Ready'
                  : activeJob.status === 'Failed'
                    ? 'Error Encountered'
                    : 'Awaiting completion'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Outbound CB-Tumblebug Sub-Request Trace Panel */}
      {activeJob.subRequests && activeJob.subRequests.length > 0 && (
        <div className="bg-bg-panel/50 border border-emerald-500/30 p-5 rounded-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-main/30 pb-2.5">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-500" />
              <h4 className="text-sm font-extrabold text-text-main">
                Outbound CB-Tumblebug Sub-Request Trace
              </h4>
              {activeJob.subRequestSummary && (
                <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-mono font-extrabold">
                  {activeJob.subRequestSummary.success}/{activeJob.subRequestSummary.total} Completed
                </span>
              )}
            </div>
            <span className="text-xs font-mono text-text-muted">
              Correlation Header:{' '}
              <strong className="font-extrabold text-teal-600 dark:text-teal-400">
                X-Request-Source:{' '}
                {activeJob.tumblebugSource ||
                  (activeJob.reqId ? `cm-beetle:${activeJob.reqId}` : 'Pending...')}
              </strong>
            </span>
          </div>

          {(() => {
            const activeHandlingSub = activeJob.subRequests.find((sr) => sr.status === 'Handling');
            const activeUpstreamProgress = activeHandlingSub
              ? extractLatestUpstreamProgress(activeHandlingSub.upstreamProgress)
              : null;
            if (!activeJob.subRequestSummary?.currentAction || activeJob.status !== 'Handling') {
              return null;
            }
            return (
              <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center gap-2 text-sm">
                <RefreshCw className="w-3.5 h-3.5 text-emerald-500 animate-spin shrink-0" />
                <span className="font-normal text-text-muted">Current Step:</span>
                <span className="font-extrabold text-text-main font-mono">
                  {activeJob.subRequestSummary.currentAction}
                </span>
                {activeUpstreamProgress && (
                  <span
                    className="font-normal text-teal-600 dark:text-teal-400 font-mono truncate"
                    title={activeUpstreamProgress}
                  >
                    ({activeUpstreamProgress})
                  </span>
                )}
              </div>
            );
          })()}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
            {activeJob.subRequests.map((sr) => {
              const isOk = sr.status === 'Success';
              const isErr = sr.status === 'Error';
              const latestUpstream =
                sr.status === 'Handling'
                  ? extractLatestUpstreamProgress(sr.upstreamProgress)
                  : null;
              return (
                <div
                  key={sr.subReqId || sr.seq}
                  className="px-3 py-2 rounded-lg bg-bg-input/70 border border-border-main/50 flex flex-col gap-1 text-xs font-mono"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="text-text-muted shrink-0">#{sr.seq}</span>
                      <span className="px-1.5 py-0.5 rounded bg-bg-panel border border-border-main text-text-main font-extrabold shrink-0">
                        {sr.method}
                      </span>
                      <span
                        className="font-extrabold text-text-main truncate"
                        title={`${sr.resourceType || 'api'}: ${sr.resourceHint || sr.targetPath}`}
                      >
                        {sr.resourceType || 'api'}
                        {sr.resourceHint ? ` (${sr.resourceHint})` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {typeof sr.durationMs === 'number' && (
                        <span className="text-text-muted">{sr.durationMs}ms</span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded font-extrabold uppercase ${
                          isOk
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : isErr
                              ? 'bg-red-500/15 text-red-500'
                              : 'bg-teal-500/15 text-teal-600 dark:text-teal-400'
                        }`}
                      >
                        {sr.status}
                      </span>
                    </div>
                  </div>
                  {latestUpstream && (
                    <div
                      className="text-xs font-mono text-teal-600 dark:text-teal-400 truncate pl-6"
                      title={latestUpstream}
                    >
                      Tumblebug: {latestUpstream}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Provisioned Node Access Points Table */}
      {(activeJob.status === 'Success' ||
        (activeJob.status === 'Handling' && activeJob.vms && activeJob.vms.length > 0)) &&
        activeJob.vms && (
          <div className="space-y-3 pt-2">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
              <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
                <Globe className="w-4 h-4 text-teal-400" />
                Provisioned Cloud Node Access Points &amp; SSH Readiness Verification
              </h4>

              <div className="flex items-center gap-2 flex-wrap">
                {sshResponse && (
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border ${
                      sshResponse.ready
                        ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-500 border-amber-500/30'
                    }`}
                  >
                    SSH Ready: {sshResponse.readyNodes} / {sshResponse.totalNodes} Nodes
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => onCheckSshReady()}
                  disabled={activeJob.status !== 'Success' || sshCooldownSec > 0 || sshLoading}
                  className="px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-50 border border-emerald-500/30 text-emerald-400 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    {sshCooldownSec > 0
                      ? `SSH Cooldown (${sshCooldownSec}s)`
                      : 'Check Infra SSH Readiness (GET /ssh-ready)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onViewInOverview(activeJob.infraId)}
                  className="px-3 py-1.5 bg-bg-panel hover:bg-bg-input border border-border-main text-text-muted hover:text-text-main rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                >
                  <span>View in Overview (Topology &amp; Report)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-border-main/50 rounded-xl">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border-main bg-bg-input/60 text-text-muted font-normal">
                    <th className="py-3 px-4">Node Name</th>
                    <th className="py-3 px-4">Node Spec</th>
                    <th className="py-3 px-4">Public IP</th>
                    <th className="py-3 px-4">Private IP</th>
                    <th className="py-3 px-4">Node Status</th>
                    <th className="py-3 px-4">SSH Readiness Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-main/40 text-text-main font-mono">
                  {activeJob.vms.map((vm, idx) => {
                    const matchedStatus = sshResponse?.nodeStatus?.find(
                      (n) =>
                        n.id === vm.name ||
                        n.name === vm.name ||
                        (vm.publicIp !== 'N/A' && n.publicIP === vm.publicIp)
                    );
                    const isNodeFailed =
                      vm.status?.toLowerCase() === 'failed' ||
                      vm.status?.toLowerCase() === 'error' ||
                      ((!vm.publicIp || vm.publicIp === 'N/A') &&
                        (!vm.privateIp || vm.privateIp === 'N/A'));
                    const isGpuSpec = isGpuSpecId(vm.specId, selectedCloudModel?.cloudInfraModel);

                    return (
                      <tr
                        key={idx}
                        className={`transition ${
                          isNodeFailed
                            ? 'bg-red-500/[0.04] hover:bg-red-500/[0.08]'
                            : 'hover:bg-emerald-500/[0.02]'
                        }`}
                      >
                        <td className="py-3.5 px-4 font-extrabold text-text-main font-sans">
                          {vm.name}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="text-emerald-400 font-extrabold">{vm.specId}</span>
                            {isGpuSpec && (
                              <span className="px-1.5 py-0.5 bg-emerald-500/20 text-emerald-500 border border-emerald-500/30 rounded text-xs font-extrabold font-mono">
                                GPU
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className={`py-3.5 px-4 select-all font-extrabold ${
                            isNodeFailed ? 'text-red-500' : 'text-text-main'
                          }`}
                        >
                          {vm.publicIp}
                        </td>
                        <td
                          className={`py-3.5 px-4 ${
                            isNodeFailed ? 'text-red-500/80' : 'text-text-muted'
                          }`}
                        >
                          {vm.privateIp}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-1">
                            <span
                              className={`inline-flex items-center w-fit px-2 py-0.5 rounded text-xs font-extrabold border ${
                                isNodeFailed
                                  ? 'bg-red-500/15 text-red-500 border-red-500/30'
                                  : 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border-teal-500/30'
                              }`}
                              title={vm.systemMessage || undefined}
                            >
                              {isNodeFailed ? vm.status || 'Failed' : vm.status || 'Running'}
                            </span>
                            {isNodeFailed && vm.systemMessage && (
                              <span
                                className="text-xs font-sans text-red-500 max-w-xs truncate"
                                title={vm.systemMessage}
                              >
                                {vm.systemMessage}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            {isNodeFailed ? (
                              <span className="px-2 py-0.5 rounded text-xs font-bold border bg-red-500/10 text-red-500 border-red-500/30">
                                Provisioning Failed (No IP)
                              </span>
                            ) : (
                              <>
                                {matchedStatus && (
                                  <span
                                    className={`px-2 py-0.5 rounded text-xs font-bold border ${
                                      matchedStatus.sshReady
                                        ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                                        : 'bg-red-500/15 text-red-500 border-red-500/30'
                                    }`}
                                  >
                                    {matchedStatus.sshReady
                                      ? `Ready (Port ${matchedStatus.sshPort || 22})`
                                      : 'Unreachable'}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onCheckSshReady(vm.name)}
                                  disabled={sshCooldownSec > 0 || sshLoading}
                                  className="px-3 py-1.5 bg-bg-panel border border-border-main hover:bg-emerald-500/10 hover:border-emerald-500/30 disabled:opacity-50 text-emerald-600 dark:text-emerald-400 text-xs font-bold rounded-lg transition cursor-pointer flex items-center gap-1.5"
                                >
                                  <Activity className="w-3.5 h-3.5 text-emerald-500" />
                                  <span>Inspect SSH Status</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

      {/* Stage 2 NLB Status Card */}
      {activeJob.targetNlbList && activeJob.targetNlbList.length > 0 && (
        <div className="p-4.5 bg-bg-panel/40 border border-border-main/50 rounded-2xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border-main/20 pb-2.5">
            <div className="flex items-center gap-2">
              <Network className="w-4 h-4 text-emerald-500" />
              <span className="text-sm font-extrabold text-text-main">
                Stage 2: Managed Network Load Balancer (NLB)
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                  activeJob.nlbStatus === 'Success'
                    ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                    : activeJob.nlbStatus === 'Provisioning'
                      ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/40 animate-pulse'
                      : activeJob.nlbStatus === 'Failed'
                        ? 'bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/40'
                        : 'bg-bg-input text-text-muted border border-border-main'
                }`}
              >
                {activeJob.nlbStatus || 'Pending Stage 1'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {activeJob.nlbHealth && (
                <span className="text-xs font-mono text-text-muted flex items-center gap-1">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      activeJob.nlbHealth.healthy ? 'bg-emerald-500' : 'bg-red-500'
                    }`}
                  />
                  Health: <strong className="text-text-main">{activeJob.nlbHealth.status}</strong> (
                  {activeJob.nlbHealth.checkedAt})
                </span>
              )}
              <button
                type="button"
                onClick={() => onProbeNlbHealth(activeJob)}
                disabled={probingNlb || activeJob.nlbStatus !== 'Success'}
                className="px-3 py-1 bg-bg-panel border border-border-main hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold rounded-lg transition cursor-pointer flex items-center gap-1 disabled:opacity-40"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${probingNlb ? 'animate-spin' : ''}`} />
                <span>Probe NLB Health</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
            {activeJob.targetNlbList.map((nlb, i) => (
              <div
                key={i}
                className="p-3 bg-bg-input/40 border border-border-main/30 rounded-xl space-y-1"
              >
                <div className="flex justify-between">
                  <span className="text-text-muted">Listener:</span>
                  <span className="font-extrabold text-text-main">
                    {nlb.listener?.protocol || 'TCP'}:{nlb.listener?.port || '80'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Target Group:</span>
                  <span className="font-extrabold text-teal-600 dark:text-teal-400">
                    {nlb.targetGroup?.nodeGroupId || 'All Nodes'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Scope / Type:</span>
                  <span className="text-text-main">
                    {nlb.scope || 'REGION'} ({nlb.type || 'PUBLIC'})
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Logs Console */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold text-text-muted font-mono">
          REST API Request &amp; Response Log
        </h4>
        <div className="bg-bg-input p-4 rounded-xl border border-border-main/40 font-mono text-xs text-text-muted space-y-1.5 max-h-48 overflow-y-auto">
          {activeJob.logs.map((log, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <span className="text-emerald-500">›</span>
              <span
                className={
                  log.includes('Success')
                    ? 'text-green-400 font-bold'
                    : log.includes('Error')
                      ? 'text-red-400 font-bold'
                      : ''
                }
              >
                {log}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Navigation Row */}
      {onBack && (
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
