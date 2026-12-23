'use client';

import React, { useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  ExternalLink,
  Globe,
  HardDrive,
  Key,
  Loader2,
  Network,
  Radio,
  Server,
  Shield,
  Trash2,
} from 'lucide-react';
import type { CheckSSHReadyResponse, OnpremInfra, OnpremModelEnvelope } from '../../../types/migration';
import { resolveTargetNodeLineage } from '../../../utils/nodeLineage';
import { DataDiskManagerPanel } from '../DataDiskManagerPanel';
import type {
  ActiveNodeRow,
  LiveNlbItem,
  LoadedInfraDetail,
  NormalizedSecurityGroup,
  OverviewCloudModel,
} from './overviewTypes';
import {
  isGpuSpec,
  isValidEndpointHost,
  resolveNodeServicePorts,
  SAMPLE_INFRA_ID,
} from './overviewUtils';

export type InspectorSubTab = 'vms' | 'vnets' | 'sgs' | 'ssh' | 'nlb' | 'disks';

export interface InfraResourceInspectorProps {
  namespaceId: string;
  selectedInfraId: string;
  currentCloudModel: OverviewCloudModel;
  loadedInfraDetail: LoadedInfraDetail | null;
  activeNodes: ActiveNodeRow[];
  targetSecurityGroupList: NormalizedSecurityGroup[];
  liveNlbs: LiveNlbItem[];
  extractedVNetName: string;
  extractedSubnetName: string;
  extractedSshKeyName: string;
  selectedSourceModel: OnpremModelEnvelope | null;
  refinedSourceInfra: OnpremInfra | null;
  sshReadyData: CheckSSHReadyResponse | null;
  sshCooldownSec: number;
  isCheckingSsh: boolean;
  deletingNlbId: string | null;
  isDeletingInfra: boolean;
  onCheckSshReady: () => void;
  onRequestDeleteNlb: (nlbId: string) => void;
  onRefreshInfraDetail: (infraId: string) => void;
}

export const InfraResourceInspector: React.FC<InfraResourceInspectorProps> = ({
  namespaceId,
  selectedInfraId,
  currentCloudModel,
  loadedInfraDetail,
  activeNodes,
  targetSecurityGroupList,
  liveNlbs,
  extractedVNetName,
  extractedSubnetName,
  extractedSshKeyName,
  selectedSourceModel,
  refinedSourceInfra,
  sshReadyData,
  sshCooldownSec,
  isCheckingSsh,
  deletingNlbId,
  isDeletingInfra,
  onCheckSshReady,
  onRequestDeleteNlb,
  onRefreshInfraDetail,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<InspectorSubTab>('vms');
  const [copiedIp, setCopiedIp] = useState<string | null>(null);

  const handleCopySshCommand = (ip: string, keyName: string) => {
    if (!ip || ip === 'N/A') return;
    const cmd = `ssh -i ~/.ssh/${keyName}.pem cb-user@${ip}`;
    navigator.clipboard.writeText(cmd);
    setCopiedIp(ip);
    setTimeout(() => setCopiedIp(null), 2000);
  };

  const displayNlbs: LiveNlbItem[] =
    liveNlbs.length > 0 ? liveNlbs : currentCloudModel.targetNlbList || [];

  const diskNodes = (
    loadedInfraDetail?.node && loadedInfraDetail.node.length > 0
      ? loadedInfraDetail.node
      : activeNodes
  ).map((n) => {
    const id = 'id' in n && typeof n.id === 'string' && n.id ? n.id : n.name || 'node';
    const name = n.name || id;
    const zone =
      'region' in n && n.region && typeof n.region.zone === 'string'
        ? n.region.zone
        : 'zone' in n && typeof n.zone === 'string'
          ? n.zone
          : '';
    return {
      id,
      name,
      zone,
      dataDiskIds: Array.isArray(n.dataDiskIds) ? n.dataDiskIds : [],
    };
  });

  return (
    <div className="glass-panel p-6 rounded-2xl border border-border-main space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-main/20 pb-4">
        <div className="flex items-center gap-1.5 bg-bg-panel/80 p-1 rounded-xl border border-border-main overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab('vnets')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold font-mono transition flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'vnets'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-text-muted hover:text-text-main hover:bg-bg-panel'
            }`}
          >
            <Network className="w-4 h-4" />
            <span>1. VNet &amp; Subnets</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('sgs')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold font-mono transition flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'sgs'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-text-muted hover:text-text-main hover:bg-bg-panel'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>2. Security Groups ({targetSecurityGroupList.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('ssh')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold font-mono transition flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'ssh'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-text-muted hover:text-text-main hover:bg-bg-panel'
            }`}
          >
            <Key className="w-4 h-4" />
            <span>3. SSH Key</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('vms')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold font-mono transition flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'vms'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-text-muted hover:text-text-main hover:bg-bg-panel'
            }`}
          >
            <Server className="w-4 h-4" />
            <span>4. Nodes ({activeNodes.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('nlb')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold font-mono transition flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'nlb'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-text-muted hover:text-text-main hover:bg-bg-panel'
            }`}
          >
            <Radio className="w-4 h-4" />
            <span>5. Managed NLB</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('disks')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold font-mono transition flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'disks'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'text-text-muted hover:text-text-main hover:bg-bg-panel'
            }`}
          >
            <HardDrive className="w-4 h-4" />
            <span>6. Data Disks</span>
          </button>
        </div>

        <span className="text-xs text-emerald-500 font-bold bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20 uppercase font-mono shrink-0">
          Active Resource View
        </span>
      </div>

      {/* Sub-Tab 4: Nodes */}
      {activeSubTab === 'vms' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h4 className="text-sm font-extrabold text-text-main flex items-center gap-2">
              <Globe className="w-4 h-4 text-teal-400" />
              <span>Deployed Nodes &amp; SSH Readiness</span>
            </h4>

            <div className="flex items-center gap-2 flex-wrap">
              {sshReadyData && (
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border ${
                    sshReadyData.ready
                      ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-500 border-amber-500/30'
                  }`}
                >
                  SSH Ready: {sshReadyData.readyNodes} / {sshReadyData.totalNodes} Nodes
                </span>
              )}
              <button
                type="button"
                onClick={onCheckSshReady}
                disabled={selectedInfraId === SAMPLE_INFRA_ID || isCheckingSsh}
                className="px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-40 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer font-mono"
              >
                <Activity className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  {sshCooldownSec > 0
                    ? `SSH Cooldown (${sshCooldownSec}s)`
                    : 'Check SSH Readiness (GET /ssh-ready)'}
                </span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-border-main/50 rounded-xl">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-border-main bg-bg-input/60 text-text-muted font-normal">
                  <th className="py-2.5 px-4">Node Name</th>
                  <th className="py-2.5 px-4">Node Spec</th>
                  <th className="py-2.5 px-4">Public IP Address</th>
                  <th className="py-2.5 px-4">Private IP Address</th>
                  <th className="py-2.5 px-4">Node Status</th>
                  <th className="py-2.5 px-4">SSH Status</th>
                  <th className="py-2.5 px-4">SSH Command</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-main/40 text-text-main">
                {activeNodes.map((node, idx) => {
                  const isCopied = copiedIp === node.publicIp;
                  const matchedSsh = sshReadyData?.nodeStatus?.find(
                    (ns) =>
                      ns.name === node.name ||
                      ns.id === node.name ||
                      (node.publicIp !== 'N/A' && ns.publicIP === node.publicIp)
                  );
                  const isNodeFailed =
                    node.status?.toLowerCase() === 'failed' ||
                    node.status?.toLowerCase() === 'error' ||
                    ((!node.publicIp || node.publicIp === 'N/A') &&
                      (!node.privateIp || node.privateIp === 'N/A'));
                  const nodeLineage = resolveTargetNodeLineage(
                    node,
                    currentCloudModel.targetInfra?.nodeGroups,
                    selectedSourceModel?.onpremiseInfraModel || refinedSourceInfra
                  );
                  const nodeServicePorts =
                    !isNodeFailed && isValidEndpointHost(node.publicIp)
                      ? resolveNodeServicePorts({
                          node,
                          currentCloudModel,
                          targetSecurityGroupList,
                          lineagePorts: nodeLineage?.servicePorts,
                        })
                      : [];
                  return (
                    <tr
                      key={idx}
                      className={`transition ${
                        isNodeFailed
                          ? 'bg-red-500/[0.04] hover:bg-red-500/[0.08]'
                          : 'hover:bg-emerald-500/[0.02]'
                      }`}
                    >
                      <td className="py-3 px-4 font-extrabold text-text-main">
                        <div className="flex flex-col gap-0.5">
                          <span>{node.name}</span>
                          {nodeLineage?.sourceHostname && (
                            <span className="text-xs font-normal text-text-muted">
                              Source:{' '}
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                {nodeLineage.sourceHostname}
                              </span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-emerald-600 dark:text-emerald-400 font-extrabold">
                        <div className="flex items-center gap-1.5">
                          <span>{node.specId}</span>
                          {isGpuSpec(node.specId, currentCloudModel.targetSpecList) && (
                            <span className="px-1.5 py-0.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold rounded">
                              GPU
                            </span>
                          )}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 font-extrabold ${
                          isNodeFailed ? 'text-red-500' : 'text-text-main'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="select-all">{node.publicIp}</span>
                          {nodeServicePorts.map((port) => {
                            const scheme = port === 443 || port === 8443 ? 'https' : 'http';
                            const endpointUrl = `${scheme}://${node.publicIp.trim()}:${port}`;
                            return (
                              <a
                                key={port}
                                href={endpointUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`Open ${endpointUrl} in a new tab`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold font-mono transition cursor-pointer"
                              >
                                <span>:{port}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            );
                          })}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 ${
                          isNodeFailed ? 'text-red-500/80' : 'text-text-muted'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{node.privateIp}</span>
                          {node.subnetId && (
                            <span className="px-1.5 py-0.5 rounded bg-bg-panel border border-border-main text-text-muted text-xs font-mono">
                              {node.subnetId}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-1">
                          <span
                            className={`inline-flex items-center w-fit px-2 py-0.5 rounded font-bold border ${
                              isNodeFailed
                                ? 'bg-red-500/15 text-red-500 border-red-500/30'
                                : 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border-teal-500/30'
                            }`}
                            title={node.systemMessage || undefined}
                          >
                            {isNodeFailed ? node.status || 'Failed' : node.status || 'Running'}
                          </span>
                          {isNodeFailed && node.systemMessage && (
                            <span
                              className="text-xs font-sans text-red-500 max-w-xs truncate"
                              title={node.systemMessage}
                            >
                              {node.systemMessage}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {isNodeFailed ? (
                          <span className="px-2 py-0.5 rounded font-bold border bg-red-500/10 text-red-500 border-red-500/30">
                            N/A (Failed)
                          </span>
                        ) : matchedSsh ? (
                          <span
                            className={`px-2 py-0.5 rounded font-bold border ${
                              matchedSsh.sshReady
                                ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                                : 'bg-red-500/15 text-red-500 border-red-500/30'
                            }`}
                          >
                            {matchedSsh.sshReady
                              ? `READY (${matchedSsh.sshPort || 22})`
                              : 'UNREACHABLE'}
                          </span>
                        ) : (
                          <span className="text-text-muted">Not Checked</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopySshCommand(
                              node.publicIp,
                              currentCloudModel.targetSshKey?.name || 'key'
                            )
                          }
                          disabled={!node.publicIp || node.publicIp === 'N/A' || isNodeFailed}
                          className="px-3 py-1.5 bg-bg-panel border border-border-main hover:bg-emerald-500/10 hover:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold rounded-lg transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed font-mono"
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5 text-green-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{isCopied ? 'Copied SSH Command!' : 'Copy SSH Command'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-Tab 1: VNet & Subnets */}
      {activeSubTab === 'vnets' && (
        <div className="space-y-4">
          <h4 className="text-sm font-extrabold text-text-main flex items-center gap-2">
            <Network className="w-4 h-4 text-emerald-500" />
            VNet &amp; Subnet Configurations
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass-panel p-4 rounded-xl border border-border-main/60 space-y-3">
              <span className="text-xs font-bold text-text-muted font-mono block">
                Virtual Network (VNet)
              </span>
              <div className="space-y-1.5 text-xs font-mono">
                <div className="flex justify-between py-1 border-b border-border-main/20">
                  <span className="text-text-muted">VNet Name:</span>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                    {extractedVNetName}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-border-main/20">
                  <span className="text-text-muted">CIDR Block:</span>
                  <span className="font-bold text-text-main">
                    {currentCloudModel.targetVNet?.cidrBlock || '10.0.0.0/16'}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-text-muted">Target Region:</span>
                  <span className="font-bold text-text-main">
                    {currentCloudModel.targetCloud?.region || 'ap-northeast-2'}
                  </span>
                </div>
              </div>
            </div>

            <div className="glass-panel p-4 rounded-xl border border-border-main/60 space-y-3">
              <span className="text-xs font-bold text-text-muted font-mono block">
                Subnets Allocation
              </span>
              <div className="space-y-2 text-xs font-mono">
                {(currentCloudModel.targetVNet?.subnetInfoList || [
                  {
                    name: extractedSubnetName,
                    ipv4_CIDR: '10.0.1.0/24',
                    cidrBlock: '10.0.1.0/24',
                    description: '',
                  },
                ]).map((sub, idx) => {
                  const subCidr =
                    sub.ipv4_CIDR ||
                    ('cidrBlock' in sub && typeof sub.cidrBlock === 'string'
                      ? sub.cidrBlock
                      : '') ||
                    '10.0.1.0/24';
                  const subNgCount = (currentCloudModel.targetInfra?.nodeGroups || []).filter(
                    (ng) => ng.subnetId === sub.name
                  ).length;
                  return (
                    <div
                      key={idx}
                      className="p-2.5 bg-bg-panel/60 rounded-lg border border-border-main/40 flex justify-between items-center"
                    >
                      <div>
                        <span className="font-extrabold text-text-main block">{sub.name}</span>
                        <span className="text-text-muted text-xs">
                          Subnet ID: {sub.name} ({subNgCount} Node Group(s))
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-bold">
                        {subCidr}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Security Groups */}
      {activeSubTab === 'sgs' && (
        <div className="space-y-4">
          <h4 className="text-sm font-extrabold text-text-main flex items-center gap-2">
            <Shield className="w-4 h-4 text-amber-500" />
            Security Group Firewall Rules
          </h4>

          <div className="overflow-x-auto border border-border-main/50 rounded-xl">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-border-main bg-bg-input/60 text-text-muted font-bold">
                  <th className="py-2.5 px-4">Security Group Name</th>
                  <th className="py-2.5 px-4">Direction</th>
                  <th className="py-2.5 px-4">Protocol</th>
                  <th className="py-2.5 px-4">Port Range</th>
                  <th className="py-2.5 px-4">Source CIDR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-main/40 text-text-main">
                {targetSecurityGroupList.map((sg, idx) => (
                  <React.Fragment key={idx}>
                    {(sg.firewallRules || [{ protocol: 'tcp', dstPorts: '22, 80, 443' }]).map(
                      (rule, rIdx) => (
                        <tr key={rIdx} className="hover:bg-emerald-500/[0.02] transition">
                          <td className="py-2.5 px-4 font-bold text-amber-600 dark:text-amber-400">
                            {sg.name}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-extrabold">
                              INBOUND
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-bold uppercase">
                            {rule.protocol || 'tcp'}
                          </td>
                          <td className="py-2.5 px-4 font-extrabold text-emerald-600 dark:text-emerald-400">
                            {rule.dstPorts || rule.fromPort || '22, 80, 443'}
                          </td>
                          <td className="py-2.5 px-4 text-text-muted">
                            {rule.cidr || '0.0.0.0/0'}
                          </td>
                        </tr>
                      )
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-Tab 3: SSH Key */}
      {activeSubTab === 'ssh' && (
        <div className="space-y-4">
          <h4 className="text-sm font-extrabold text-text-main flex items-center gap-2">
            <Key className="w-4 h-4 text-teal-400" />
            SSH Access Key Credentials
          </h4>

          <div className="glass-panel p-5 rounded-xl border border-border-main/60 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-b border-border-main/20 pb-4 text-xs font-mono">
              <div>
                <span className="text-text-muted block font-bold">Key Pair Identifier</span>
                <span className="text-sm font-extrabold text-teal-600 dark:text-teal-400">
                  {extractedSshKeyName}
                </span>
              </div>
              <div>
                <span className="text-text-muted block font-bold">Key Algorithm</span>
                <span className="font-bold text-text-main">RSA 4096-bit</span>
              </div>
              <div>
                <span className="text-text-muted block font-bold">Default System User</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">cb-user</span>
              </div>
            </div>

            <div className="space-y-1 text-xs font-mono">
              <span className="text-text-muted font-bold block">SSH Private Key Local Path:</span>
              <code className="p-2.5 bg-bg-input rounded-lg border border-border-main block select-all text-emerald-600 dark:text-emerald-400">
                ~/.ssh/{extractedSshKeyName}.pem
              </code>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 5: Managed NLB */}
      {activeSubTab === 'nlb' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold text-text-main flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-500" />
              Managed Network Load Balancers (NLB)
            </h4>
            {displayNlbs.length > 0 && (
              <span className="text-xs font-mono text-text-muted">
                Total: <strong className="text-text-main">{displayNlbs.length}</strong> active NLB(s)
              </span>
            )}
          </div>

          {displayNlbs.length > 0 ? (
            <div className="overflow-x-auto border border-border-main/50 rounded-xl">
              <table className="w-full text-left border-collapse text-xs font-mono">
                <thead>
                  <tr className="border-b border-border-main bg-bg-input/60 text-text-muted font-bold">
                    <th className="py-2.5 px-4">NLB Name</th>
                    <th className="py-2.5 px-4">Listener Port</th>
                    <th className="py-2.5 px-4">Target Protocol</th>
                    <th className="py-2.5 px-4">Health Check</th>
                    <th className="py-2.5 px-4">Target Node Group</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-main/40 text-text-main">
                  {displayNlbs.map((nlb, idx) => {
                    const nlbName = nlb.name || nlb.id || `mig-nlb-${idx + 1}`;
                    const port = nlb.listener?.port
                      ? `Port ${nlb.listener.port}`
                      : 'Port 80 -> 8080';
                    const protocol = nlb.listener?.protocol || 'TCP / HTTP';
                    const targetGroup = nlb.targetGroup?.nodeGroupId || 'ng-web-01';
                    const isDeletingNlb = deletingNlbId === nlbName;

                    return (
                      <tr key={idx} className="hover:bg-emerald-500/[0.02] transition">
                        <td className="py-3 px-4 font-bold text-emerald-600 dark:text-emerald-400">
                          {nlbName}
                        </td>
                        <td className="py-3 px-4 font-bold">{port}</td>
                        <td className="py-3 px-4 text-emerald-500 font-extrabold">{protocol}</td>
                        <td className="py-3 px-4 text-text-muted">HTTP /healthz (Interval: 10s)</td>
                        <td className="py-3 px-4 font-bold text-text-main">{targetGroup}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onRequestDeleteNlb(nlbName)}
                            disabled={isDeletingNlb || isDeletingInfra}
                            className="px-2.5 py-1 text-red-500 hover:bg-red-500/10 border border-red-500/30 rounded-lg transition font-mono font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                            title="Delete this NLB individually"
                          >
                            {isDeletingNlb ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>Delete NLB</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6 bg-bg-panel/40 border border-border-main/40 rounded-xl text-center text-xs font-mono text-text-muted">
              No Dedicated Managed NLB configured for this infrastructure. Compute Nodes are configured with Direct Public IP access.
            </div>
          )}
        </div>
      )}

      {/* Sub-Tab 6: Data Disks */}
      {activeSubTab === 'disks' && (
        <DataDiskManagerPanel
          nsId={namespaceId || 'mig01'}
          infraId={selectedInfraId || ''}
          nodes={diskNodes}
          onDataChanged={() => onRefreshInfraDetail(selectedInfraId)}
        />
      )}
    </div>
  );
};
