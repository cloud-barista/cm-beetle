'use client';

import React, { useCallback, useEffect, useId, useState } from 'react';
import { HardDrive, Plus, Link2, Unlink, ArrowUpRight, Trash2, RefreshCw, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { beetleApi } from '../../api/client';
import { DataDiskInfo } from '../../types/migration';

export interface DataDiskNodeRef {
  id: string;
  name: string;
  zone?: string;
  dataDiskIds?: string[];
}

interface DataDiskManagerPanelProps {
  nsId: string;
  infraId: string;
  nodes: DataDiskNodeRef[];
  onDataChanged?: () => void;
}

export const DataDiskManagerPanel: React.FC<DataDiskManagerPanelProps> = ({
  nsId,
  infraId,
  nodes,
  onDataChanged,
}) => {
  const formId = useId();
  const [disks, setDisks] = useState<DataDiskInfo[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [busyDiskId, setBusyDiskId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Provision & Attach form state
  const [selectedNodeId, setSelectedNodeId] = useState<string>('');
  const effectiveNodeId = selectedNodeId || nodes[0]?.id || nodes[0]?.name || '';
  const [newDiskName, setNewDiskName] = useState('');
  const [newDiskType, setNewDiskType] = useState('default');
  const [newDiskSize, setNewDiskSize] = useState(100);
  const [isProvisioning, setIsProvisioning] = useState(false);

  // Per-row action states (attach target, upsize input, force delete toggle)
  const [attachNodeByDisk, setAttachNodeByDisk] = useState<Record<string, string>>({});
  const [upsizeByDisk, setUpsizeByDisk] = useState<Record<string, number>>({});
  const [forceByDisk, setForceByDisk] = useState<Record<string, boolean>>({});

  const fetchDisks = useCallback(async () => {
    if (!nsId) return;
    setIsLoading(true);
    setErrorMsg('');
    const res = await beetleApi.listDataDisks(nsId);
    if (res.success) {
      setDisks(res.disks);
    } else if (res.error) {
      setErrorMsg(res.error);
    }
    setIsLoading(false);
  }, [nsId]);

  useEffect(() => {
    if (!nsId) return;
    let cancelled = false;
    beetleApi.listDataDisks(nsId).then((res) => {
      if (cancelled) return;
      if (res.success) {
        setDisks(res.disks);
      } else if (res.error) {
        setErrorMsg(res.error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [nsId]);

  const resolveAttachedNodeId = (disk: DataDiskInfo): string => {
    for (const assoc of disk.associatedObjectList || []) {
      const marker = `/infra/${infraId}/node/`;
      const idx = assoc.indexOf(marker);
      if (idx >= 0) {
        return assoc.slice(idx + marker.length).split('/')[0];
      }
    }
    for (const n of nodes) {
      if ((n.dataDiskIds || []).includes(disk.id) || (n.dataDiskIds || []).includes(disk.name)) {
        return n.id || n.name;
      }
    }
    return '';
  };

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetNode = nodes.find((n) => (n.id || n.name) === effectiveNodeId) || nodes[0];
    if (!targetNode) {
      setErrorMsg('No target node available in this infrastructure');
      return;
    }
    const trimmedName = newDiskName.trim();
    if (!trimmedName || newDiskSize <= 0) {
      setErrorMsg('Disk name and positive size (GB) are required');
      return;
    }

    setIsProvisioning(true);
    setErrorMsg('');
    setStatusMsg('');
    const res = await beetleApi.provisionNodeDataDisk(nsId, infraId, targetNode.id || targetNode.name, {
      name: trimmedName,
      diskType: newDiskType.trim() || 'default',
      diskSize: newDiskSize,
      zone: targetNode.zone || undefined,
    });
    setIsProvisioning(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Failed to provision and attach DataDisk');
      return;
    }
    setNewDiskName('');
    setStatusMsg(`Provisioned and attached "${trimmedName}" (${newDiskSize} GB) to ${targetNode.name}`);
    await fetchDisks();
    onDataChanged?.();
  };

  const handleAttach = async (disk: DataDiskInfo) => {
    const nodeId = attachNodeByDisk[disk.id] || nodes[0]?.id || nodes[0]?.name;
    if (!nodeId) {
      setErrorMsg('Select a node before attaching');
      return;
    }
    setBusyDiskId(disk.id);
    setErrorMsg('');
    setStatusMsg('');
    const res = await beetleApi.attachDetachNodeDataDisk(nsId, infraId, nodeId, 'attach', disk.id, false);
    setBusyDiskId(null);
    if (!res.success) {
      setErrorMsg(res.error || `Failed to attach disk "${disk.id}"`);
      return;
    }
    setStatusMsg(`Attached "${disk.name || disk.id}" to ${nodeId}`);
    await fetchDisks();
    onDataChanged?.();
  };

  const handleDetach = async (disk: DataDiskInfo, attachedNodeId: string) => {
    if (!attachedNodeId) {
      setErrorMsg(`Disk "${disk.id}" is not attached to any node in infra "${infraId}"`);
      return;
    }
    setBusyDiskId(disk.id);
    setErrorMsg('');
    setStatusMsg('');
    const res = await beetleApi.attachDetachNodeDataDisk(
      nsId,
      infraId,
      attachedNodeId,
      'detach',
      disk.id,
      Boolean(forceByDisk[disk.id])
    );
    setBusyDiskId(null);
    if (!res.success) {
      setErrorMsg(res.error || `Failed to detach disk "${disk.id}"`);
      return;
    }
    setStatusMsg(`Detached "${disk.name || disk.id}" from ${attachedNodeId}`);
    await fetchDisks();
    onDataChanged?.();
  };

  const handleUpsize = async (disk: DataDiskInfo) => {
    const targetSize = upsizeByDisk[disk.id] ?? disk.diskSize + 50;
    if (targetSize <= disk.diskSize) {
      setErrorMsg(`Target size (${targetSize} GB) must exceed current size (${disk.diskSize} GB)`);
      return;
    }
    setBusyDiskId(disk.id);
    setErrorMsg('');
    setStatusMsg('');
    const res = await beetleApi.upsizeDataDisk(nsId, disk.id, { diskSize: targetSize });
    setBusyDiskId(null);
    if (!res.success) {
      setErrorMsg(res.error || `Failed to upsize disk "${disk.id}"`);
      return;
    }
    setStatusMsg(`Expanded "${disk.name || disk.id}" from ${disk.diskSize} GB to ${targetSize} GB`);
    await fetchDisks();
    onDataChanged?.();
  };

  const handleDelete = async (disk: DataDiskInfo) => {
    setBusyDiskId(disk.id);
    setErrorMsg('');
    setStatusMsg('');
    const res = await beetleApi.deleteDataDisk(nsId, disk.id, Boolean(forceByDisk[disk.id]));
    setBusyDiskId(null);
    if (!res.success) {
      setErrorMsg(res.error || `Failed to delete disk "${disk.id}"`);
      return;
    }
    setStatusMsg(`Deleted DataDisk "${disk.name || disk.id}"`);
    await fetchDisks();
    onDataChanged?.();
  };

  const nodeSelectId = `${formId}-node`;
  const diskNameId = `${formId}-name`;
  const diskTypeId = `${formId}-type`;
  const diskSizeId = `${formId}-size`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-extrabold text-text-main flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-emerald-500" />
          <span>Data Disks Lifecycle ({disks.length})</span>
        </h4>
        <button
          type="button"
          onClick={fetchDisks}
          disabled={isLoading}
          className="px-3 py-1.5 bg-bg-panel border border-border-main hover:border-emerald-500/40 text-text-main rounded-lg text-sm font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-500 font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-sm text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Provision & Attach Form */}
      <form
        onSubmit={handleProvision}
        className="bg-bg-panel/40 border border-border-main/50 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-3">
          <label htmlFor={nodeSelectId} className="block text-sm font-normal text-text-muted mb-1">
            Target Node
          </label>
          <select
            id={nodeSelectId}
            value={effectiveNodeId}
            onChange={(e) => setSelectedNodeId(e.target.value)}
            className="w-full bg-bg-input border border-border-main/60 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40 cursor-pointer"
          >
            {nodes.length === 0 ? (
              <option value="">No Nodes Available</option>
            ) : (
              nodes.map((n) => (
                <option key={n.id || n.name} value={n.id || n.name}>
                  {n.name}{n.zone ? ` (${n.zone})` : ''}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="md:col-span-3">
          <label htmlFor={diskNameId} className="block text-sm font-normal text-text-muted mb-1">
            New Disk Name
          </label>
          <input
            id={diskNameId}
            type="text"
            value={newDiskName}
            onChange={(e) => setNewDiskName(e.target.value)}
            placeholder="e.g. data-vol-01"
            className="w-full bg-bg-input border border-border-main/60 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
          />
        </div>

        <div className="md:col-span-2">
          <label htmlFor={diskTypeId} className="block text-sm font-normal text-text-muted mb-1">
            Disk Type
          </label>
          <input
            id={diskTypeId}
            type="text"
            value={newDiskType}
            onChange={(e) => setNewDiskType(e.target.value)}
            placeholder="default / gp3"
            className="w-full bg-bg-input border border-border-main/60 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
          />
        </div>

        <div className="md:col-span-2">
          <label htmlFor={diskSizeId} className="block text-sm font-normal text-text-muted mb-1">
            Size (GB)
          </label>
          <input
            id={diskSizeId}
            type="number"
            min={1}
            value={newDiskSize}
            onChange={(e) => setNewDiskSize(Math.max(1, parseInt(e.target.value, 10) || 1))}
            className="w-full bg-bg-input border border-border-main/60 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
          />
        </div>

        <div className="md:col-span-2 flex justify-end">
          <button
            type="submit"
            disabled={isProvisioning || nodes.length === 0}
            className="w-full px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg text-sm font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            {isProvisioning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>Create & Attach</span>
          </button>
        </div>
      </form>

      {/* DataDisk List */}
      {disks.length === 0 ? (
        <div className="p-6 bg-bg-panel/40 border border-border-main/40 rounded-xl text-center text-sm font-mono text-text-muted">
          No Data Disks found in namespace &quot;{nsId}&quot;. Use the form above to provision and attach a volume.
        </div>
      ) : (
        <div className="overflow-x-auto border border-border-main/50 rounded-xl">
          <table className="w-full text-left border-collapse text-sm font-mono">
            <thead>
              <tr className="border-b border-border-main bg-bg-input/60 text-text-muted font-normal">
                <th className="py-2.5 px-3">Disk Name</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Type / Size</th>
                <th className="py-2.5 px-3">Zone</th>
                <th className="py-2.5 px-3">Attached Node</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-main/40 text-text-main">
              {disks.map((d) => {
                const attachedNodeId = resolveAttachedNodeId(d);
                const isAttached = d.status === 'Attached' || (d.associatedObjectList && d.associatedObjectList.length > 0);
                const isBusy = busyDiskId === d.id;
                const upsizeTarget = upsizeByDisk[d.id] ?? d.diskSize + 50;

                return (
                  <tr key={d.id} className="hover:bg-emerald-500/[0.02] transition">
                    <td className="py-3 px-3 font-extrabold text-emerald-600 dark:text-emerald-400">
                      {d.name || d.id}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-xs uppercase font-extrabold px-2 py-0.5 rounded border ${
                          isAttached
                            ? 'bg-teal-500/15 border-teal-500/30 text-teal-600 dark:text-teal-400'
                            : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {d.status || (isAttached ? 'Attached' : 'Available')}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-extrabold">{d.diskType || 'default'}</span> / {d.diskSize} GB
                    </td>
                    <td className="py-3 px-3 text-text-muted">{d.zone || '-'}</td>
                    <td className="py-3 px-3">
                      {attachedNodeId ? (
                        <span className="font-bold text-text-main">{attachedNodeId}</span>
                      ) : nodes.length > 0 ? (
                        <select
                          aria-label={`Select node for ${d.name || d.id}`}
                          value={attachNodeByDisk[d.id] || nodes[0]?.id || nodes[0]?.name || ''}
                          onChange={(e) => setAttachNodeByDisk((prev) => ({ ...prev, [d.id]: e.target.value }))}
                          className="bg-bg-input border border-border-main/60 rounded px-2 py-1 text-xs font-mono text-text-main"
                        >
                          {nodes.map((n) => (
                            <option key={n.id || n.name} value={n.id || n.name}>
                              {n.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-text-muted">-</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {isAttached ? (
                          <button
                            type="button"
                            disabled={isBusy || !attachedNodeId}
                            onClick={() => handleDetach(d, attachedNodeId)}
                            className="px-2 py-1 rounded border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            <Unlink className="w-3.5 h-3.5" />
                            <span>Detach</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy || nodes.length === 0}
                            onClick={() => handleAttach(d)}
                            className="px-2 py-1 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span>Attach</span>
                          </button>
                        )}

                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            aria-label={`Upsize target GB for ${d.name || d.id}`}
                            min={d.diskSize + 1}
                            value={upsizeTarget}
                            onChange={(e) =>
                              setUpsizeByDisk((prev) => ({
                                ...prev,
                                [d.id]: Math.max(d.diskSize + 1, parseInt(e.target.value, 10) || d.diskSize + 1),
                              }))
                            }
                            className="w-16 bg-bg-input border border-border-main/60 rounded px-1.5 py-0.5 text-xs font-mono text-text-main"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpsize(d)}
                            className="px-2 py-1 rounded border border-teal-500/30 bg-teal-500/10 text-teal-600 dark:text-teal-400 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            <span>Upsize</span>
                          </button>
                        </div>

                        {isAttached && (
                          <label className="inline-flex items-center gap-1 text-xs font-normal text-text-muted cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(forceByDisk[d.id])}
                              onChange={(e) =>
                                setForceByDisk((prev) => ({ ...prev, [d.id]: e.target.checked }))
                              }
                            />
                            <span>Force</span>
                          </label>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(d)}
                          className="px-2 py-1 rounded border border-red-500/30 text-red-500 hover:bg-red-500/10 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                        >
                          {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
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
      )}
    </div>
  );
};
