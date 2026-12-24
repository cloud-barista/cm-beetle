'use client';

import React from 'react';
import { Activity, AlertTriangle, Network, Server, Sliders } from 'lucide-react';
import { CpuProperty, DiskProperty, OnpremNode, OsProperty } from '../../../types/migration';
import { analyzeSourceDependenciesLocal } from '../../../utils/dependencyAnalysis';
import { toGB, toGiB } from './refinementUtils';

interface NodeSpecDetailSectionProps {
  activeNode: OnpremNode;
  tunedNodes: OnpremNode[];
  isEditingActiveNode: boolean;
  newDataDiskLabel: string;
  newDataDiskSize: string;
  newDataDiskType: string;
  newGpuVendor: string;
  newGpuModel: string;
  newGpuVram: string;
  newGpuDriver: string;
  newGpuCuda: string;
  newIfaceName: string;
  newIfaceCidr: string;
  newIfaceState: string;
  newRuleDir: string;
  newRuleProto: string;
  newRulePort: string;
  newRuleCidr: string;
  onToggleEditActiveNode: () => void;
  onUpdateHostname: (machineId: string, hostname: string) => void;
  onUpdateNodeCpu: (machineId: string, key: keyof CpuProperty, value: string | number) => void;
  onUpdateNodeMemory: (machineId: string, sizeInGiB: number) => void;
  onUpdateNodeRootDisk: (machineId: string, key: keyof DiskProperty, value: string | number) => void;
  onUpdateNodeOs: (machineId: string, key: keyof OsProperty, value: string) => void;
  onNewDataDiskLabelChange: (value: string) => void;
  onNewDataDiskSizeChange: (value: string) => void;
  onNewDataDiskTypeChange: (value: string) => void;
  onAddDataDisk: (machineId: string) => void;
  onDeleteDataDisk: (machineId: string, diskIdx: number) => void;
  onNewGpuVendorChange: (value: string) => void;
  onNewGpuModelChange: (value: string) => void;
  onNewGpuVramChange: (value: string) => void;
  onNewGpuDriverChange: (value: string) => void;
  onNewGpuCudaChange: (value: string) => void;
  onAddGpuCard: (machineId: string) => void;
  onDeleteGpuCard: (machineId: string, idx: number) => void;
  onNewIfaceNameChange: (value: string) => void;
  onNewIfaceCidrChange: (value: string) => void;
  onNewIfaceStateChange: (value: string) => void;
  onAddNetworkInterface: (machineId: string) => void;
  onDeleteNetworkInterface: (machineId: string, ifaceIdx: number) => void;
  onNewRuleDirChange: (value: string) => void;
  onNewRuleProtoChange: (value: string) => void;
  onNewRulePortChange: (value: string) => void;
  onNewRuleCidrChange: (value: string) => void;
  onAddFirewallRule: (machineId: string) => void;
  onDeleteFirewallRule: (machineId: string, ruleIdx: number) => void;
}

export const NodeSpecDetailSection: React.FC<NodeSpecDetailSectionProps> = ({
  activeNode,
  tunedNodes,
  isEditingActiveNode,
  newDataDiskLabel,
  newDataDiskSize,
  newDataDiskType,
  newGpuVendor,
  newGpuModel,
  newGpuVram,
  newGpuDriver,
  newGpuCuda,
  newIfaceName,
  newIfaceCidr,
  newIfaceState,
  newRuleDir,
  newRuleProto,
  newRulePort,
  newRuleCidr,
  onToggleEditActiveNode,
  onUpdateHostname,
  onUpdateNodeCpu,
  onUpdateNodeMemory,
  onUpdateNodeRootDisk,
  onUpdateNodeOs,
  onNewDataDiskLabelChange,
  onNewDataDiskSizeChange,
  onNewDataDiskTypeChange,
  onAddDataDisk,
  onDeleteDataDisk,
  onNewGpuVendorChange,
  onNewGpuModelChange,
  onNewGpuVramChange,
  onNewGpuDriverChange,
  onNewGpuCudaChange,
  onAddGpuCard,
  onDeleteGpuCard,
  onNewIfaceNameChange,
  onNewIfaceCidrChange,
  onNewIfaceStateChange,
  onAddNetworkInterface,
  onDeleteNetworkInterface,
  onNewRuleDirChange,
  onNewRuleProtoChange,
  onNewRulePortChange,
  onNewRuleCidrChange,
  onAddFirewallRule,
  onDeleteFirewallRule,
}) => {
  return (
    <div className="space-y-3 p-5 bg-bg-input/40 border border-border-main/50 rounded-xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-border-main/20 pb-2.5 gap-2">
        <div className="flex items-center space-x-3">
          <h4 className="text-sm font-bold text-emerald-600 dark:text-emerald-400 flex items-center">
            <Server className="w-4 h-4 mr-1.5 text-emerald-500" />
            3. Server Details ({activeNode.hostname})
          </h4>
          <span className="text-xs text-text-muted font-mono bg-bg-panel px-2.5 py-0.5 rounded-md border border-border-main/30">
            Machine ID: <span className="text-text-main font-bold">{activeNode.machineId}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleEditActiveNode}
          className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 shadow-md shadow-emerald-500/20 ${
            isEditingActiveNode
              ? 'bg-emerald-700 hover:bg-emerald-800 text-white border border-emerald-500/40'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-500/40'
          }`}
        >
          <Sliders className="w-3.5 h-3.5 text-white" />
          <span>{isEditingActiveNode ? 'Done Editing Spec' : 'Edit Server Spec'}</span>
        </button>
      </div>

      <div className="space-y-5 mt-2">
        {isEditingActiveNode ? (
          <div className="space-y-5 animate-fade-in">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-bg-panel/50 border border-emerald-500/30 rounded-xl p-4 space-y-3 text-sm">
                <div className="flex justify-between items-center border-b border-border-main/20 pb-1.5">
                  <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                    Server Hardware Spec (Edit)
                  </span>
                  <span className="text-xs text-text-muted font-mono">Standard Units: GiB / GB</span>
                </div>
                <div className="space-y-2">
                  <div>
                    <label className="block text-xs font-normal text-text-muted mb-0.5">
                      Hostname
                    </label>
                    <input
                      type="text"
                      value={activeNode.hostname}
                      onChange={(e) => onUpdateHostname(activeNode.machineId, e.target.value)}
                      className="w-full bg-bg-panel border border-border-main/60 rounded-lg px-2.5 py-1 text-xs text-text-main font-extrabold focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-normal text-text-muted mb-0.5">
                      CPU Model String
                    </label>
                    <input
                      type="text"
                      value={activeNode.cpu.model || ''}
                      onChange={(e) =>
                        onUpdateNodeCpu(activeNode.machineId, 'model', e.target.value)
                      }
                      className="w-full bg-bg-panel border border-border-main/60 rounded-lg px-2.5 py-1 text-xs text-text-main font-bold font-sans focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-normal text-text-muted mb-0.5">
                        Architecture
                      </label>
                      <select
                        value={activeNode.cpu.architecture || 'x86_64'}
                        onChange={(e) =>
                          onUpdateNodeCpu(activeNode.machineId, 'architecture', e.target.value)
                        }
                        className="w-full bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main font-extrabold focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                      >
                        <option value="x86_64">x86_64</option>
                        <option value="arm64">arm64</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-normal text-text-muted mb-0.5">
                        CPUs (Sockets)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={activeNode.cpu.cpus}
                        onChange={(e) =>
                          onUpdateNodeCpu(activeNode.machineId, 'cpus', e.target.value)
                        }
                        className="w-full bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main font-extrabold focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-normal text-text-muted mb-0.5">
                        Cores per CPU
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={activeNode.cpu.cores}
                        onChange={(e) =>
                          onUpdateNodeCpu(activeNode.machineId, 'cores', e.target.value)
                        }
                        className="w-full bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main font-extrabold focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-normal text-text-muted mb-0.5">
                        Threads
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={activeNode.cpu.threads}
                        onChange={(e) =>
                          onUpdateNodeCpu(activeNode.machineId, 'threads', e.target.value)
                        }
                        className="w-full bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main font-extrabold focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-border-main/20">
                    <label className="block text-xs font-normal text-text-muted mb-0.5">
                      Memory RAM (GiB)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        value={toGiB(activeNode.memory.totalSize)}
                        onChange={(e) =>
                          onUpdateNodeMemory(activeNode.machineId, Number(e.target.value))
                        }
                        className="flex-1 bg-bg-panel border border-border-main/60 rounded-lg px-2.5 py-1 text-xs text-text-main font-extrabold focus:ring-1 focus:ring-emerald-500"
                      />
                      <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                        GiB
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-border-main/20 grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-normal text-text-muted mb-0.5">
                        Root Disk Size (GB)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="1"
                          value={toGB(activeNode.rootDisk.totalSize)}
                          onChange={(e) =>
                            onUpdateNodeRootDisk(activeNode.machineId, 'totalSize', e.target.value)
                          }
                          className="w-full bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main font-extrabold focus:ring-1 focus:ring-emerald-500"
                        />
                        <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                          GB
                        </span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-normal text-text-muted mb-0.5">
                        Root Disk Type
                      </label>
                      <select
                        value={activeNode.rootDisk.type || 'SSD'}
                        onChange={(e) =>
                          onUpdateNodeRootDisk(activeNode.machineId, 'type', e.target.value)
                        }
                        className="w-full bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main font-extrabold focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                      >
                        <option value="SSD">SSD</option>
                        <option value="HDD">HDD</option>
                        <option value="NVMe">NVMe</option>
                      </select>
                    </div>
                  </div>

                  <div className="bg-bg-panel/50 border border-emerald-500/30 rounded-xl p-4 space-y-2.5 text-sm">
                    <div className="flex justify-between items-center border-b border-border-main/20 pb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                          GPU Cards
                        </span>
                        <span className="text-xs text-text-muted">(Source Hardware Metadata)</span>
                      </div>
                      <span className="text-xs text-text-muted font-mono">Discrete VRAM (GB)</span>
                    </div>
                    {activeNode.gpuCards && activeNode.gpuCards.length > 0 ? (
                      <div className="space-y-1.5 max-h-32 overflow-y-auto">
                        {activeNode.gpuCards.map((g, idx) => (
                          <div
                            key={idx}
                            className="flex justify-between items-center bg-bg-panel px-3 py-1.5 rounded-lg border border-border-main/30 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-extrabold text-text-main">
                                {g.vendor} {g.model}
                              </span>
                              {g.driverVersion && (
                                <span className="text-teal-600 dark:text-teal-400 font-mono text-xs font-bold">
                                  Driver {g.driverVersion}
                                </span>
                              )}
                              {g.cudaVersion && (
                                <span className="text-text-muted font-mono text-xs">
                                  CUDA {g.cudaVersion}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                                {g.memoryTotalGB || 0} GB VRAM
                              </span>
                              <button
                                type="button"
                                onClick={() => onDeleteGpuCard(activeNode.machineId, idx)}
                                className="text-red-400 hover:text-red-300 font-bold cursor-pointer"
                                title="Remove GPU card"
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-text-muted italic">No GPU cards configured.</div>
                    )}

                    <div className="pt-2 border-t border-border-main/20 flex flex-wrap gap-2 items-center">
                      <select
                        value={newGpuVendor}
                        onChange={(e) => onNewGpuVendorChange(e.target.value)}
                        className="bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main cursor-pointer"
                      >
                        <option value="NVIDIA">NVIDIA</option>
                        <option value="AMD">AMD</option>
                        <option value="Intel">Intel</option>
                        <option value="Google">Google</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Model (e.g. Tesla T4, A100)"
                        value={newGpuModel}
                        onChange={(e) => onNewGpuModelChange(e.target.value)}
                        className="flex-1 min-w-[120px] bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main font-bold"
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="1"
                          placeholder="VRAM"
                          value={newGpuVram}
                          onChange={(e) => onNewGpuVramChange(e.target.value)}
                          className="w-16 bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main font-bold"
                        />
                        <span className="text-xs text-text-muted font-bold">GB</span>
                      </div>
                      <input
                        type="text"
                        placeholder="Driver (e.g. 535.183)"
                        value={newGpuDriver}
                        onChange={(e) => onNewGpuDriverChange(e.target.value)}
                        className="w-28 bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main font-mono"
                      />
                      <input
                        type="text"
                        placeholder="CUDA (e.g. 12.2)"
                        value={newGpuCuda}
                        onChange={(e) => onNewGpuCudaChange(e.target.value)}
                        className="w-24 bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => onAddGpuCard(activeNode.machineId)}
                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap"
                      >
                        Add GPU
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="bg-bg-panel/50 border border-emerald-500/30 rounded-xl p-4 space-y-2.5 text-sm">
                  <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 block border-b border-border-main/20 pb-1.5">
                    Operating System Info (Edit)
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-normal text-text-muted mb-0.5">
                        OS Name
                      </label>
                      <input
                        type="text"
                        value={activeNode.os.name || ''}
                        onChange={(e) =>
                          onUpdateNodeOs(activeNode.machineId, 'name', e.target.value)
                        }
                        className="w-full bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main font-extrabold focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-normal text-text-muted mb-0.5">
                        OS Version
                      </label>
                      <input
                        type="text"
                        value={activeNode.os.version || ''}
                        onChange={(e) =>
                          onUpdateNodeOs(activeNode.machineId, 'version', e.target.value)
                        }
                        className="w-full bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main font-extrabold focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-normal text-text-muted mb-0.5">
                        Version ID
                      </label>
                      <input
                        type="text"
                        value={activeNode.os.versionId || ''}
                        onChange={(e) =>
                          onUpdateNodeOs(activeNode.machineId, 'versionId', e.target.value)
                        }
                        className="w-full bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs font-mono text-text-main font-extrabold focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-normal text-text-muted mb-0.5">
                        Pretty Name
                      </label>
                      <input
                        type="text"
                        value={activeNode.os.prettyName || ''}
                        onChange={(e) =>
                          onUpdateNodeOs(activeNode.machineId, 'prettyName', e.target.value)
                        }
                        className="w-full bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main font-extrabold focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-bg-panel/50 border border-emerald-500/30 rounded-xl p-4 space-y-2.5 text-sm">
                  <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 block border-b border-border-main/20 pb-1.5">
                    Data Disks (GB)
                  </span>
                  {activeNode.dataDisks && activeNode.dataDisks.length > 0 ? (
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      {activeNode.dataDisks.map((d, idx) => (
                        <div
                          key={idx}
                          className="flex justify-between items-center bg-bg-panel px-3 py-1.5 rounded-lg border border-border-main/30 text-xs"
                        >
                          <span className="font-extrabold text-text-main">{d.label}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                              {toGB(d.totalSize)} GB ({d.type})
                            </span>
                            <button
                              type="button"
                              onClick={() => onDeleteDataDisk(activeNode.machineId, idx)}
                              className="text-red-400 hover:text-red-300 font-bold cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-text-muted italic">No data disks configured.</div>
                  )}

                  <div className="pt-2 border-t border-border-main/20 flex gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Disk Name"
                      value={newDataDiskLabel}
                      onChange={(e) => onNewDataDiskLabelChange(e.target.value)}
                      className="flex-1 min-w-0 bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main"
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Size (GB)"
                      value={newDataDiskSize}
                      onChange={(e) => onNewDataDiskSizeChange(e.target.value)}
                      className="w-20 bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main"
                    />
                    <select
                      value={newDataDiskType}
                      onChange={(e) => onNewDataDiskTypeChange(e.target.value)}
                      className="bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main cursor-pointer"
                    >
                      <option value="SSD">SSD</option>
                      <option value="HDD">HDD</option>
                      <option value="NVMe">NVMe</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => onAddDataDisk(activeNode.machineId)}
                      className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      Add Disk
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-bg-panel/30 border border-border-main/30 rounded-xl p-4 space-y-2.5 text-sm">
              <span className="text-sm font-bold text-text-muted block mb-1 border-b border-border-main/20 pb-1">
                Server HW Spec
              </span>
              <div className="flex justify-between items-center">
                <span className="text-text-muted font-normal shrink-0">CPU Model:</span>
                <span
                  className="text-text-main font-extrabold font-sans text-right text-sm"
                  title={`${activeNode.cpu.model} (${activeNode.cpu.vendor})`}
                >
                  {activeNode.cpu.model || 'Unknown'} ({activeNode.cpu.vendor || 'Generic'})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted font-normal">Architecture:</span>
                <span className="text-text-main font-extrabold font-mono">
                  {activeNode.cpu.architecture || 'x86_64'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted font-normal">CPUs (Sockets):</span>
                <span className="text-text-main font-extrabold">{activeNode.cpu.cpus} cpus</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted font-normal">Cores per CPU:</span>
                <span className="text-text-main font-extrabold">{activeNode.cpu.cores} cores</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted font-normal">Threads:</span>
                <span className="text-text-main font-extrabold">
                  {activeNode.cpu.threads} threads
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted font-normal">Memory RAM:</span>
                <span className="text-text-main font-extrabold text-emerald-600 dark:text-emerald-400">
                  {toGiB(activeNode.memory.totalSize)} GiB
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-border-main/20 mt-1">
                <span className="text-text-muted font-normal">Root Disk:</span>
                <span className="text-text-main font-extrabold">
                  {toGB(activeNode.rootDisk.totalSize)} GB ({activeNode.rootDisk.type || 'SSD'})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted font-normal">Data Disk:</span>
                {activeNode.dataDisks && activeNode.dataDisks.length > 0 ? (
                  <span className="text-text-main font-extrabold">
                    {activeNode.dataDisks.map((d) => `${toGB(d.totalSize)} GB`).join(', ')} (
                    {activeNode.dataDisks.length} disks)
                  </span>
                ) : (
                  <span className="text-text-muted font-normal italic">None</span>
                )}
              </div>
              <div className="flex justify-between items-start pt-1.5 border-t border-border-main/20 mt-1">
                <span className="text-text-muted font-normal whitespace-nowrap">GPU Cards:</span>
                {activeNode.gpuCards && activeNode.gpuCards.length > 0 ? (
                  <div className="flex flex-col items-end gap-1 text-right">
                    {activeNode.gpuCards.map((g, idx) => {
                      const displayName =
                        g.vendor && g.model?.startsWith(g.vendor)
                          ? g.model
                          : `${g.vendor ? `${g.vendor} ` : ''}${g.model || 'GPU'}`;
                      return (
                        <div key={idx} className="flex flex-col items-end gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-emerald-600 dark:text-emerald-400 font-extrabold text-xs sm:text-sm">
                              {displayName}
                            </span>
                            <span className="text-text-muted font-medium text-xs">
                              ({g.memoryTotalGB || 0}GB VRAM)
                            </span>
                          </div>
                          {(g.driverVersion || g.cudaVersion) && (
                            <span className="text-teal-600 dark:text-teal-400 font-mono text-xs font-bold">
                              {[
                                g.driverVersion ? `Driver ${g.driverVersion}` : '',
                                g.cudaVersion ? `CUDA ${g.cudaVersion}` : '',
                              ]
                                .filter(Boolean)
                                .join(' / ')}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <span className="text-text-muted font-normal italic">None</span>
                )}
              </div>

              {activeNode.utilization && (
                <div className="pt-2 border-t border-border-main/20 mt-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-text-muted font-normal flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-emerald-500" />
                      <span>
                        Utilization (
                        {activeNode.utilization.windowDays
                          ? `${activeNode.utilization.windowDays}d`
                          : activeNode.utilization.source || 'OTel'}
                        ):
                      </span>
                    </span>
                    {((typeof activeNode.utilization.cpu?.p95 === 'number' &&
                      activeNode.utilization.cpu.p95 < 0.25) ||
                      (typeof activeNode.utilization.memory?.p95 === 'number' &&
                        activeNode.utilization.memory.p95 < 0.25)) && (
                      <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400">
                        Low Utilization
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-sm">
                    {activeNode.utilization.cpu && (
                      <div className="flex justify-between bg-bg-input/30 px-2 py-1 rounded">
                        <span className="text-text-muted font-normal">CPU:</span>
                        <span className="text-text-main font-extrabold font-mono">
                          {Math.round((activeNode.utilization.cpu.avg || 0) * 100)}% avg /{' '}
                          {Math.round((activeNode.utilization.cpu.p95 || 0) * 100)}% p95
                        </span>
                      </div>
                    )}
                    {activeNode.utilization.memory && (
                      <div className="flex justify-between bg-bg-input/30 px-2 py-1 rounded">
                        <span className="text-text-muted font-normal">Memory:</span>
                        <span className="text-text-main font-extrabold font-mono">
                          {Math.round((activeNode.utilization.memory.avg || 0) * 100)}% avg /{' '}
                          {Math.round((activeNode.utilization.memory.p95 || 0) * 100)}% p95
                        </span>
                      </div>
                    )}
                    {activeNode.utilization.gpu && (
                      <div className="flex justify-between bg-bg-input/30 px-2 py-1 rounded">
                        <span className="text-text-muted font-normal">GPU:</span>
                        <span className="text-text-main font-extrabold font-mono">
                          {Math.round((activeNode.utilization.gpu.avg || 0) * 100)}% avg /{' '}
                          {Math.round((activeNode.utilization.gpu.p95 || 0) * 100)}% p95
                        </span>
                      </div>
                    )}
                    {typeof activeNode.utilization.netEgressGBPerMonth === 'number' && (
                      <div className="flex justify-between bg-bg-input/30 px-2 py-1 rounded">
                        <span className="text-text-muted font-normal">Egress:</span>
                        <span className="text-text-main font-extrabold font-mono">
                          {activeNode.utilization.netEgressGBPerMonth} GB/mo
                        </span>
                      </div>
                    )}
                    {activeNode.utilization.disk?.iops && (
                      <div className="flex justify-between bg-bg-input/30 px-2 py-1 rounded">
                        <span className="text-text-muted font-normal">Disk IOPS:</span>
                        <span className="text-text-main font-extrabold font-mono">
                          {Math.round(
                            activeNode.utilization.disk.iops.p95 ||
                              activeNode.utilization.disk.iops.avg ||
                              0
                          )}{' '}
                          p95
                        </span>
                      </div>
                    )}
                    {activeNode.utilization.disk?.throughputMBps && (
                      <div className="flex justify-between bg-bg-input/30 px-2 py-1 rounded">
                        <span className="text-text-muted font-normal">Throughput:</span>
                        <span className="text-text-main font-extrabold font-mono">
                          {Math.round(
                            activeNode.utilization.disk.throughputMBps.p95 ||
                              activeNode.utilization.disk.throughputMBps.avg ||
                              0
                          )}{' '}
                          MB/s
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeNode.outboundPeers && activeNode.outboundPeers.length > 0 && (() => {
                const depAnalysis = analyzeSourceDependenciesLocal({
                  network: { ipv4Networks: {}, ipv6Networks: {} },
                  nodes: tunedNodes,
                });
                const internalForNode = depAnalysis.internalEdges.filter(
                  (e) => e.sourceMachineId === activeNode.machineId
                );
                const externalForNode = depAnalysis.externalDependencies.filter(
                  (e) => e.sourceMachineId === activeNode.machineId
                );
                return (
                  <div className="pt-2 border-t border-border-main/20 mt-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-text-muted font-normal flex items-center gap-1.5">
                        <Network className="w-3.5 h-3.5 text-teal-500" />
                        <span>Outbound Dependencies:</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
                          {internalForNode.length} Internal
                        </span>
                        {externalForNode.length > 0 && (
                          <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            <span>{externalForNode.length} External</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {internalForNode.map((edge, idx) => (
                        <span
                          key={`int-${idx}`}
                          className="text-xs font-mono bg-teal-500/10 border border-teal-500/20 text-teal-700 dark:text-teal-300 px-2 py-0.5 rounded"
                        >
                          {edge.processName || edge.protocol} {'->'} {edge.targetHostname}:
                          {edge.dstPort}
                        </span>
                      ))}
                      {externalForNode.map((ext, idx) => (
                        <span
                          key={`ext-${idx}`}
                          className="text-xs font-mono bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded"
                        >
                          {ext.processName || ext.protocol} {'->'} {ext.dstIP}:{ext.dstPort} (ext)
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="bg-bg-panel/30 border border-border-main/30 rounded-xl p-4 space-y-2.5 text-sm">
              <span className="text-sm font-bold text-text-muted block mb-1 border-b border-border-main/20 pb-1">
                Operating System
              </span>
              <div className="flex justify-between">
                <span className="text-text-muted font-normal">Name:</span>
                <span className="text-text-main font-extrabold">
                  {activeNode.os.name || 'Linux'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted font-normal">Version:</span>
                <span className="text-text-main font-extrabold">
                  {activeNode.os.version || '-'}
                </span>
              </div>
              {activeNode.os.prettyName && (
                <div className="flex justify-between">
                  <span className="text-text-muted font-normal">Pretty Name:</span>
                  <span className="text-text-main font-extrabold">{activeNode.os.prettyName}</span>
                </div>
              )}
              {activeNode.os.versionId && (
                <div className="flex justify-between">
                  <span className="text-text-muted font-normal">Version ID:</span>
                  <span className="text-text-main font-extrabold font-mono">
                    {activeNode.os.versionId}
                  </span>
                </div>
              )}
              {activeNode.os.versionCodename && (
                <div className="flex justify-between">
                  <span className="text-text-muted font-normal">Codename:</span>
                  <span className="text-text-main font-extrabold font-mono capitalize">
                    {activeNode.os.versionCodename}
                  </span>
                </div>
              )}
              {activeNode.os.idLike && (
                <div className="flex justify-between">
                  <span className="text-text-muted font-normal">Base OS Like:</span>
                  <span className="text-text-main font-extrabold font-mono uppercase">
                    {activeNode.os.idLike}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="bg-bg-panel/30 border border-border-main/30 rounded-xl p-4 space-y-2.5 text-sm">
          <div className="flex justify-between items-center border-b border-border-main/20 pb-1">
            <span className="text-sm font-bold text-text-muted">Network Interfaces</span>
            <span className="text-xs text-text-muted font-mono">Standard Units: Mbps / Gbps</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeNode.interfaces?.map((iface, idx) => (
              <div
                key={idx}
                className="bg-bg-panel/60 border border-border-main/25 p-3 rounded-lg space-y-1 font-mono text-sm relative"
              >
                <div className="flex justify-between text-text-muted font-normal">
                  <span className="font-extrabold text-text-main">{iface.name}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-emerald-600 dark:text-emerald-400 uppercase text-xs font-extrabold">
                      {iface.state}
                    </span>
                    {isEditingActiveNode && (
                      <button
                        type="button"
                        onClick={() => onDeleteNetworkInterface(activeNode.machineId, idx)}
                        className="text-red-400 hover:text-red-300 font-bold ml-1 cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
                {iface.ipv4CidrBlocks && iface.ipv4CidrBlocks.length > 0 && (
                  <div className="text-text-muted text-xs">
                    <span className="font-normal">IPv4: </span>
                    <span className="text-text-main font-extrabold">
                      {iface.ipv4CidrBlocks.join(', ')}
                    </span>
                  </div>
                )}
              </div>
            ))}
            {(!activeNode.interfaces || activeNode.interfaces.length === 0) && (
              <div className="text-text-muted italic text-center py-2 col-span-3">
                No interfaces configured.
              </div>
            )}
          </div>

          {isEditingActiveNode && (
            <div className="pt-2 border-t border-border-main/20 flex flex-wrap gap-2 items-center">
              <input
                type="text"
                placeholder="Interface Name (eth0)"
                value={newIfaceName}
                onChange={(e) => onNewIfaceNameChange(e.target.value)}
                className="bg-bg-panel border border-border-main/60 rounded-lg px-2.5 py-1 text-xs text-text-main"
              />
              <input
                type="text"
                placeholder="IPv4 CIDR (192.168.1.10/24)"
                value={newIfaceCidr}
                onChange={(e) => onNewIfaceCidrChange(e.target.value)}
                className="bg-bg-panel border border-border-main/60 rounded-lg px-2.5 py-1 text-xs text-text-main font-mono"
              />
              <select
                value={newIfaceState}
                onChange={(e) => onNewIfaceStateChange(e.target.value)}
                className="bg-bg-panel border border-border-main/60 rounded-lg px-2 py-1 text-xs text-text-main cursor-pointer"
              >
                <option value="up">UP</option>
                <option value="down">DOWN</option>
              </select>
              <button
                type="button"
                onClick={() => onAddNetworkInterface(activeNode.machineId)}
                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ml-auto"
              >
                Add Interface
              </button>
            </div>
          )}
        </div>

        <div className="bg-bg-panel/30 border border-border-main/30 rounded-xl p-4 space-y-2.5 text-sm">
          <span className="text-sm font-bold text-text-muted block mb-1 border-b border-border-main/20 pb-1">
            Firewall Rules
          </span>
          {activeNode.firewallTable && activeNode.firewallTable.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-56 overflow-y-auto pr-1">
              {activeNode.firewallTable.map((rule, idx) => (
                <div
                  key={idx}
                  className="flex justify-between items-center text-sm bg-bg-panel p-2 rounded-lg border border-border-main/35 font-mono text-text-muted font-normal"
                >
                  <span
                    className={`uppercase font-extrabold text-xs px-2 py-0.5 rounded ${
                      rule.direction === 'inbound'
                        ? 'bg-green-500/10 text-green-600 dark:text-green-400 border border-green-500/20'
                        : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                    }`}
                  >
                    {rule.direction === 'inbound' ? 'Inbound' : 'Outbound'}
                  </span>
                  <span>{(rule.protocol || '').toUpperCase()}</span>
                  <span>Port: {rule.dstPorts}</span>
                  <span className="truncate max-w-[120px]" title={rule.srcCIDR}>
                    {rule.srcCIDR}
                  </span>
                  {isEditingActiveNode && (
                    <button
                      type="button"
                      onClick={() => onDeleteFirewallRule(activeNode.machineId, idx)}
                      className="text-red-400 hover:text-red-300 font-bold ml-2 px-1 cursor-pointer"
                      title="Delete rule"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-text-muted italic text-center py-4">
              No firewall rules configured.
            </div>
          )}

          {isEditingActiveNode && (
            <div className="pt-3 border-t border-border-main/20 mt-3 space-y-2">
              <span className="text-text-muted font-bold text-sm block">
                Add Custom Firewall Rule
              </span>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end bg-bg-panel/40 p-3 rounded-xl border border-border-main/20">
                <div>
                  <label className="block text-sm font-semibold text-text-muted mb-1">
                    Direction
                  </label>
                  <select
                    value={newRuleDir}
                    onChange={(e) => onNewRuleDirChange(e.target.value)}
                    className="w-full bg-bg-input border border-border-main/60 text-text-main rounded-lg px-2 py-1 text-sm focus:outline-none"
                  >
                    <option value="inbound">Inbound</option>
                    <option value="outbound">Outbound</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-text-muted mb-1">
                    Protocol
                  </label>
                  <select
                    value={newRuleProto}
                    onChange={(e) => onNewRuleProtoChange(e.target.value)}
                    className="w-full bg-bg-input border border-border-main/60 text-text-main rounded-lg px-2 py-1 text-sm focus:outline-none"
                  >
                    <option value="tcp">TCP</option>
                    <option value="udp">UDP</option>
                    <option value="icmp">ICMP</option>
                    <option value="*">* (All)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-text-muted mb-1">Ports</label>
                  <input
                    type="text"
                    value={newRulePort}
                    onChange={(e) => onNewRulePortChange(e.target.value)}
                    placeholder="e.g., 80 or *"
                    className="w-full bg-bg-input border border-border-main/60 text-text-main rounded-lg px-2 py-1 text-sm focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-text-muted mb-1">
                    Source CIDR
                  </label>
                  <input
                    type="text"
                    value={newRuleCidr}
                    onChange={(e) => onNewRuleCidrChange(e.target.value)}
                    placeholder="e.g., 0.0.0.0/0"
                    className="w-full bg-bg-input border border-border-main/60 text-text-main rounded-lg px-2 py-1 text-sm focus:outline-none font-mono"
                  />
                </div>
                <div className="col-span-2 md:col-span-1">
                  <button
                    type="button"
                    onClick={() => onAddFirewallRule(activeNode.machineId)}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1 text-sm rounded-lg cursor-pointer transition text-center"
                  >
                    Add Rule
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
