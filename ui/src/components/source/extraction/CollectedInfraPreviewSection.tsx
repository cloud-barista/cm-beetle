'use client';

import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Copy,
  Cpu,
  FileText,
  HardDrive,
  Loader2,
  Network,
  Play,
  Save,
  Server,
} from 'lucide-react';
import type { OnpremInfra, OnpremNlb } from '../../../types/migration';
import { ActiveModelBanner } from '../../common/ActiveModelBanner';
import { buildDefaultModelName } from '../../../utils/modelFormat';
import type { SavedSourceModelSnapshot, SourceGroupRecord } from './extractionTypes';
import { extractNodeGpus } from './extractionUtils';

interface CollectedInfraPreviewSectionProps {
  activeGroup?: SourceGroupRecord;
  registerStatus: 'idle' | 'registering' | 'done' | 'failed';
  importStatus: 'idle' | 'importing' | 'done' | 'failed';
  refinedSourceInfra: OnpremInfra | null;
  lastSavedSourceModel: SavedSourceModelSnapshot | null;
  hasUnsavedChanges: boolean;
  previewMode: 'summary' | 'json';
  isJsonCopied: boolean;
  onImportInfra: () => void;
  onPreviewModeChange: (mode: 'summary' | 'json') => void;
  onCopyJson: (text: string) => void;
  onOpenSaveModal: () => void;
  onProceedNext?: () => void;
}

export const CollectedInfraPreviewSection: React.FC<CollectedInfraPreviewSectionProps> = ({
  activeGroup,
  registerStatus,
  importStatus,
  refinedSourceInfra,
  lastSavedSourceModel,
  hasUnsavedChanges,
  previewMode,
  isJsonCopied,
  onImportInfra,
  onPreviewModeChange,
  onCopyJson,
  onOpenSaveModal,
  onProceedNext,
}) => {
  const nodes = refinedSourceInfra && Array.isArray(refinedSourceInfra.nodes)
    ? refinedSourceInfra.nodes
    : [];
  const totalVcpu = nodes.reduce(
    (sum, n) => sum + (n.cpu?.threads || n.cpu?.cores || 1) * (n.cpu?.cpus || 1),
    0
  );
  const totalRam = nodes.reduce((sum, n) => sum + (n.memory?.totalSize || 0), 0);
  const totalDisk = nodes.reduce((sum, n) => sum + (n.rootDisk?.totalSize || 0), 0);
  const gpuNodes = nodes.filter((n) => extractNodeGpus(n).length > 0);
  const gpuSummaryBadges = gpuNodes.flatMap((n) =>
    extractNodeGpus(n).map((g) =>
      `${g.vendor || 'GPU'} ${g.model || ''} ${g.memoryTotalGB ? `${g.memoryTotalGB}GB` : ''}`.trim()
    )
  );
  const gpuRuntimeBadges = Array.from(
    new Set(
      gpuNodes.flatMap((n) =>
        extractNodeGpus(n)
          .map((g) =>
            [
              g.driverVersion ? `Driver ${g.driverVersion}` : '',
              g.cudaVersion ? `CUDA ${g.cudaVersion}` : '',
            ]
              .filter(Boolean)
              .join(' / ')
          )
          .filter(Boolean)
      )
    )
  );
  const uniqueOsList = Array.from(
    new Set(
      nodes.map(
        (n) =>
          n.os?.prettyName ||
          (n.os?.name ? `${n.os.name} ${n.os.versionId || ''}`.trim() : 'Ubuntu 22.04 LTS')
      )
    )
  );
  const osDistributionLabel =
    uniqueOsList.length <= 1
      ? `OS: ${uniqueOsList[0] || 'Ubuntu 22.04 LTS'} (${nodes.length}/${nodes.length})`
      : `${uniqueOsList.length} OS Types: ${uniqueOsList.join(', ')}`;
  const cidrList = refinedSourceInfra?.network?.ipv4Networks?.cidrBlocks || [];
  const defaultGw =
    refinedSourceInfra?.network?.ipv4Networks?.defaultGateways?.[0]?.ip || '10.0.1.1';
  const networkHeadline = cidrList.length > 0 ? cidrList.join(', ') : `GW ${defaultGw}`;
  const detectedNlbs: OnpremNlb[] = Array.isArray(refinedSourceInfra?.nlbs)
    ? refinedSourceInfra.nlbs
    : [];
  const nlbSummaryBadges = detectedNlbs.map((nlb) => {
    const proto = (nlb.listener?.protocol || 'tcp').toUpperCase();
    const port = nlb.listener?.port || '-';
    const backend = nlb.backend?.name || nlb.software || 'nlb';
    return `${backend} (${proto}:${port})`;
  });

  return (
    <div className="glass-panel p-6 rounded-2xl">
      <h2 className="text-base font-bold text-text-main flex items-center gap-2 mb-5">
        <FileText className="w-5 h-5 text-emerald-400" />
        Collect &amp; Save Source Model
        {activeGroup && (
          <span className="text-sm font-normal text-text-muted">({activeGroup.name})</span>
        )}
      </h2>

      <div className="flex items-center gap-3 mb-6 flex-wrap">
        {[
          {
            n: 1,
            label: 'Connections Registered',
            done: registerStatus === 'done',
            active: registerStatus === 'registering',
          },
          {
            n: 2,
            label: 'Infra Collected',
            done: importStatus === 'done',
            active: importStatus === 'importing',
          },
          { n: 3, label: 'Model Saved', done: Boolean(lastSavedSourceModel), active: false },
        ].map((step, i) => (
          <React.Fragment key={step.n}>
            <div
              className={`flex items-center gap-2 text-sm ${
                step.done ? 'text-emerald-400' : step.active ? 'text-teal-400' : 'text-text-muted'
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold border-2 flex-shrink-0 ${
                  step.done
                    ? 'border-emerald-500 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                    : step.active
                      ? 'border-teal-500 bg-teal-100 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400'
                      : 'border-border-main text-text-muted'
                }`}
              >
                {step.done ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : step.active ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  step.n
                )}
              </div>
              <span className="whitespace-nowrap">{step.label}</span>
            </div>
            {i < 2 && <ChevronRight className="w-4 h-4 text-text-muted flex-shrink-0" />}
          </React.Fragment>
        ))}
      </div>

      <div className="max-w-xl">
        <button
          type="button"
          onClick={onImportInfra}
          disabled={importStatus === 'importing'}
          className="w-full py-3 bg-bg-panel border-2 border-emerald-500/40 hover:border-emerald-500/70 hover:bg-emerald-500/5 rounded-xl text-sm font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
        >
          {importStatus === 'importing' ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Collecting...
            </>
          ) : importStatus === 'done' ? (
            <>
              <CheckCircle2 className="w-4 h-4" /> Collected - Re-Import
            </>
          ) : importStatus === 'failed' ? (
            <>
              <AlertCircle className="w-4 h-4 text-red-400" /> Failed - Retry
            </>
          ) : (
            <>
              <Play className="w-4 h-4" /> Collect Infra from All Servers
            </>
          )}
        </button>
        <p className="text-xs text-text-muted mt-2 leading-relaxed">
          Triggers the Honeybee agent to collect infrastructure specs from all registered servers. Review the extracted model below and save it from the bottom action bar.
        </p>
      </div>

      {refinedSourceInfra && (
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
                onClick={() => onPreviewModeChange('summary')}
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
                onClick={() => onPreviewModeChange('json')}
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
                    {gpuNodes.length > 0
                      ? `${gpuSummaryBadges.length} GPU (${gpuNodes.length} Node)`
                      : 'None (CPU Only)'}
                  </div>
                  <div
                    className="text-xs text-emerald-600 dark:text-emerald-400 font-bold mt-0.5 truncate"
                    title={gpuSummaryBadges.join(', ')}
                  >
                    {gpuSummaryBadges.length > 0
                      ? gpuSummaryBadges.join(', ')
                      : 'Standard x86_64 Compute'}
                  </div>
                  {gpuRuntimeBadges.length > 0 && (
                    <div
                      className="text-xs text-teal-600 dark:text-teal-400 font-mono font-bold mt-0.5 truncate"
                      title={gpuRuntimeBadges.join(', ')}
                    >
                      {gpuRuntimeBadges.join(', ')}
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-bg-input/60 border border-border-main">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-normal text-text-muted">
                      Network Load Balancers
                    </span>
                    <Network className="w-4 h-4 text-teal-500" />
                  </div>
                  <div className="text-base font-extrabold text-text-main">
                    {detectedNlbs.length > 0
                      ? `${detectedNlbs.length} NLB Detected`
                      : 'None (Direct IP)'}
                  </div>
                  <div
                    className="text-xs text-teal-600 dark:text-teal-400 font-bold mt-0.5 truncate"
                    title={nlbSummaryBadges.join(', ')}
                  >
                    {nlbSummaryBadges.length > 0
                      ? nlbSummaryBadges.join(', ')
                      : 'No L4/L7 Balancer Configured'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-bg-input/60 border border-border-main">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-normal text-text-muted">Network Topology</span>
                    <Network className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div
                    className="text-base font-extrabold text-text-main font-mono truncate"
                    title={networkHeadline}
                  >
                    {networkHeadline}
                  </div>
                  <div className="text-xs text-text-muted mt-0.5 truncate">Gateway: {defaultGw}</div>
                </div>
              </div>

              <div className="overflow-x-auto border border-border-main rounded-xl">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border-main bg-bg-input/70">
                      <th className="py-2.5 px-3 font-normal text-text-muted">#</th>
                      <th className="py-2.5 px-3 font-normal text-text-muted">Hostname</th>
                      <th className="py-2.5 px-3 font-normal text-text-muted">Private IP</th>
                      <th className="py-2.5 px-3 font-normal text-text-muted">OS</th>
                      <th className="py-2.5 px-3 font-normal text-text-muted">
                        Node Spec (CPU / RAM / Disk)
                      </th>
                      <th className="py-2.5 px-3 font-normal text-text-muted">GPU Accelerator</th>
                      <th className="py-2.5 px-3 font-normal text-text-muted">Open Inbound Ports</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-main/50">
                    {nodes.map((node, idx) => {
                      const vcpu = (node.cpu?.threads || node.cpu?.cores || 1) * (node.cpu?.cpus || 1);
                      const ram = node.memory?.totalSize || 0;
                      const disk = node.rootDisk?.totalSize || 0;
                      const primaryIface = (node.interfaces || []).find(
                        (iface) =>
                          iface.name !== 'lo' &&
                          Array.isArray(iface.ipv4CidrBlocks) &&
                          iface.ipv4CidrBlocks.length > 0
                      );
                      const privateIp = primaryIface?.ipv4CidrBlocks?.[0]?.split('/')[0] || '-';
                      const nodeOs =
                        node.os?.prettyName ||
                        (node.os?.name ? `${node.os.name} ${node.os.versionId || ''}`.trim() : '-');
                      const gpus = extractNodeGpus(node);
                      const openPorts = Array.from(
                        new Set(
                          (node.firewallTable || [])
                            .filter(
                              (r) =>
                                r.direction === 'inbound' &&
                                r.action === 'allow' &&
                                r.dstPorts &&
                                r.dstPorts !== '*'
                            )
                            .map((r) => String(r.dstPorts))
                        )
                      );

                      return (
                        <tr key={node.machineId || idx} className="hover:bg-emerald-500/5 transition">
                          <td className="py-2.5 px-3 text-xs text-text-muted font-mono">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-extrabold text-text-main">
                              {node.hostname || node.machineId}
                            </span>
                            {node.workloadTag && (
                              <span className="block text-xs text-text-muted truncate max-w-[260px]">
                                {node.workloadTag}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-extrabold text-text-main">
                            {privateIp}
                          </td>
                          <td className="py-2.5 px-3 font-extrabold text-text-main">{nodeOs}</td>
                          <td className="py-2.5 px-3 font-extrabold text-text-main">
                            {vcpu} vCPU / {ram} GiB / {disk} GB {node.rootDisk?.type || 'SSD'}
                          </td>
                          <td className="py-2.5 px-3">
                            {gpus.length > 0 ? (
                              <div className="flex flex-col items-start gap-1">
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-extrabold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                  {gpus
                                    .map(
                                      (g) =>
                                        `${g.vendor || 'NVIDIA'} ${g.model || 'GPU'} (${g.memoryTotalGB || 16}GB)`
                                    )
                                    .join(', ')}
                                </span>
                                {gpus.some((g) => g.driverVersion || g.cudaVersion) && (
                                  <span className="text-xs font-mono font-bold text-teal-600 dark:text-teal-400">
                                    {Array.from(
                                      new Set(
                                        gpus
                                          .map((g) =>
                                            [
                                              g.driverVersion ? `Driver ${g.driverVersion}` : '',
                                              g.cudaVersion ? `CUDA ${g.cudaVersion}` : '',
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
                        <th className="py-2 px-3 font-normal text-text-muted">
                          Listener (Protocol / Port)
                        </th>
                        <th className="py-2 px-3 font-normal text-text-muted">Backend Pool</th>
                        <th className="py-2 px-3 font-normal text-text-muted">
                          Target Backend Servers
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-main/50">
                      {detectedNlbs.map((nlb, nlbIdx) => {
                        const software = nlb.software || 'haproxy';
                        const listenerProto = (nlb.listener?.protocol || 'tcp').toUpperCase();
                        const listenerBind = nlb.listener?.bindAddress || '*';
                        const listenerPort = nlb.listener?.port || '-';
                        const backendName = nlb.backend?.name || `backend-${nlbIdx + 1}`;
                        const backendBalance = nlb.backend?.balance || 'roundrobin';
                        const servers = Array.isArray(nlb.backend?.servers) ? nlb.backend.servers : [];

                        return (
                          <tr
                            key={`${backendName}-${nlbIdx}`}
                            className="hover:bg-teal-500/5 transition"
                          >
                            <td className="py-2 px-3 text-xs text-text-muted font-mono">
                              {nlbIdx + 1}
                            </td>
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
                                ? servers
                                    .map((s) => `${s.name || 'node'} (${s.ip}:${s.port})`)
                                    .join(', ')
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
                  onClick={() => onCopyJson(JSON.stringify(refinedSourceInfra, null, 2))}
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
      )}

      <div className="mt-5 pt-4 border-t border-border-main flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onOpenSaveModal}
          disabled={!refinedSourceInfra}
          className="px-5 py-2.5 bg-gradient-to-r from-emerald-400 via-teal-400 to-teal-500 hover:from-emerald-500 hover:to-teal-600 text-slate-950 font-extrabold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5 text-slate-950" />
          <span>Save Source Model</span>
        </button>
        {onProceedNext && (
          <button
            type="button"
            onClick={onProceedNext}
            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center gap-2 cursor-pointer"
          >
            <span>Next: Proceed to 2. Migration Planning</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
