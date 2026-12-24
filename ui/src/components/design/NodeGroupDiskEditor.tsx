'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import { HardDrive, Plus, Trash2, AlertTriangle } from 'lucide-react';
import { beetleApi } from '../../api/client';
import {
  DiskSizeConstraint,
  DiskTypeInfo,
  NodeGroup,
  SpecDiskOptionsResponse,
  TargetDataDiskReq,
} from '../../types/migration';

const specDiskOptionsCache = new Map<string, SpecDiskOptionsResponse | null>();

interface NodeGroupDiskEditorProps {
  ng: NodeGroup;
  ngIdx: number;
  targetDataDiskList: TargetDataDiskReq[];
  onUpdateRootDisk: (ngIdx: number, updates: { rootDiskType?: string; rootDiskSize?: number }) => void;
  onUpdateDataDisks: (
    ngIdx: number,
    nextNgDiskIds: string[],
    nextTargetDataDiskList: TargetDataDiskReq[]
  ) => void;
}

const formatConstraintHint = (c?: DiskSizeConstraint, extraMin?: number): string => {
  if (!c && !extraMin) return '';
  if (c?.allowed && c.allowed.length > 0) {
    return `Allowed: ${c.allowed.join(', ')} GB`;
  }
  const minVal = Math.max(c?.min || 0, extraMin || 0);
  const maxVal = c?.max || 0;
  const parts: string[] = [];
  if (minVal > 0 && maxVal > 0) parts.push(`${minVal}-${maxVal} GB`);
  else if (minVal > 0) parts.push(`min ${minVal} GB`);
  else if (maxVal > 0) parts.push(`max ${maxVal} GB`);
  if (c?.step && c.step > 1) parts.push(`step ${c.step}`);
  return parts.join(', ');
};

const validateSize = (size: number, c?: DiskSizeConstraint, extraMin?: number): string | null => {
  if (!Number.isFinite(size) || size <= 0) return 'Disk size must be > 0 GB';
  if (extraMin && size < extraMin) return `Size must be at least ${extraMin} GB for selected image`;
  if (!c) return null;
  if (c.allowed && c.allowed.length > 0 && !c.allowed.includes(size)) {
    return `Allowed values: ${c.allowed.join(', ')} GB`;
  }
  if (c.min && size < c.min) return `Minimum size is ${c.min} GB`;
  if (c.max && size > c.max) return `Maximum size is ${c.max} GB`;
  if (c.step && c.step > 1 && size % c.step !== 0) return `Size must be a multiple of ${c.step} GB`;
  return null;
};

export const NodeGroupDiskEditor: React.FC<NodeGroupDiskEditorProps> = ({
  ng,
  ngIdx,
  targetDataDiskList,
  onUpdateRootDisk,
  onUpdateDataDisks,
}) => {
  const baseId = useId();
  const [diskOptions, setDiskOptions] = useState<SpecDiskOptionsResponse | null>(null);

  useEffect(() => {
    const specId = (ng.specId || '').trim();
    const imageId = (ng.imageId || '').trim();
    if (!specId) {
      return;
    }
    const cacheKey = `${specId}|${imageId}`;
    let cancelled = false;
    const load = specDiskOptionsCache.has(cacheKey)
      ? Promise.resolve(specDiskOptionsCache.get(cacheKey) || null)
      : beetleApi.getSpecDiskOptions(specId, 'system', imageId).then((res) => {
          if (res) {
            specDiskOptionsCache.set(cacheKey, res);
          }
          return res;
        });

    load.then((res) => {
      if (!cancelled) {
        setDiskOptions(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [ng.specId, ng.imageId]);

  const activeDiskOptions = (ng.specId || '').trim() ? diskOptions : null;

  const rootTypes = useMemo<DiskTypeInfo[]>(() => {
    if (!activeDiskOptions?.diskTypes) return [];
    return activeDiskOptions.diskTypes.filter((dt) => dt.available && dt.rootDisk);
  }, [activeDiskOptions]);

  const dataTypes = useMemo<DiskTypeInfo[]>(() => {
    if (!activeDiskOptions?.diskTypes) return [];
    return activeDiskOptions.diskTypes.filter((dt) => dt.available && dt.dataDisk);
  }, [activeDiskOptions]);

  const selectedRootInfo = useMemo<DiskTypeInfo | undefined>(() => {
    const cur = (ng.rootDiskType || activeDiskOptions?.defaultRootDiskType || '').trim().toLowerCase();
    return rootTypes.find((dt) => dt.diskType.toLowerCase() === cur);
  }, [rootTypes, ng.rootDiskType, activeDiskOptions]);

  const rootUnsupported = Boolean(
    activeDiskOptions?.supported &&
      activeDiskOptions.rootDiskSelectable &&
      ng.rootDiskType &&
      rootTypes.length > 0 &&
      !rootTypes.some((dt) => dt.diskType.toLowerCase() === ng.rootDiskType!.toLowerCase())
  );

  const rootSizeError = validateSize(
    Number(ng.rootDiskSize || 0),
    selectedRootInfo?.rootDiskSizeGB,
    activeDiskOptions?.imageMinRootDiskSizeGB
  );
  const rootHint = formatConstraintHint(
    selectedRootInfo?.rootDiskSizeGB,
    activeDiskOptions?.imageMinRootDiskSizeGB
  );

  const dataDiskByName = useMemo(() => {
    const m = new Map<string, TargetDataDiskReq>();
    for (const d of targetDataDiskList || []) {
      if (d?.name) m.set(d.name, d);
    }
    return m;
  }, [targetDataDiskList]);

  const handleAddDataDisk = () => {
    const existingIds = new Set<string>([
      ...(ng.dataDiskIds || []),
      ...(targetDataDiskList || []).map((d) => d.name),
    ]);
    let idx = (ng.dataDiskIds || []).length + 1;
    let newName = `${ng.name || 'ng'}-dd-${idx}`;
    while (existingIds.has(newName)) {
      idx += 1;
      newName = `${ng.name || 'ng'}-dd-${idx}`;
    }

    const defaultDataType =
      dataTypes.find((dt) => dt.diskType === activeDiskOptions?.defaultDataDiskType)?.diskType ||
      dataTypes[0]?.diskType ||
      'default';

    const newDisk: TargetDataDiskReq = {
      name: newName,
      connectionName: ng.connectionName,
      diskType: defaultDataType,
      diskSize: 100,
      description: `Added data disk for ${ng.name}`,
    };

    onUpdateDataDisks(ngIdx, [...(ng.dataDiskIds || []), newName], [...(targetDataDiskList || []), newDisk]);
  };

  const handleUpdateDiskItem = (diskName: string, updates: Partial<TargetDataDiskReq>) => {
    const nextList = (targetDataDiskList || []).map((d) =>
      d.name === diskName ? { ...d, ...updates } : d
    );
    onUpdateDataDisks(ngIdx, ng.dataDiskIds || [], nextList);
  };

  const handleRemoveDataDisk = (diskName: string) => {
    const nextIds = (ng.dataDiskIds || []).filter((id) => id !== diskName);
    const nextList = (targetDataDiskList || []).filter((d) => d.name !== diskName);
    onUpdateDataDisks(ngIdx, nextIds, nextList);
  };

  const rootTypeInputId = `${baseId}-root-type`;
  const rootSizeInputId = `${baseId}-root-size`;

  return (
    <div className="border-t border-border-main/20 pt-3 space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Root Disk Type */}
        <div>
          <label htmlFor={rootTypeInputId} className="block text-sm font-normal text-text-muted mb-1 font-sans">
            Root Disk Type
          </label>
          {activeDiskOptions?.supported && !activeDiskOptions.rootDiskSelectable ? (
            <div className="w-full bg-bg-input/40 border border-border-main/40 text-text-muted rounded-lg px-2.5 py-1.5 text-sm font-mono flex items-center justify-between">
              <span>{ng.rootDiskType || 'default'}</span>
              <span className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                Managed by CSP
              </span>
            </div>
          ) : activeDiskOptions?.supported && rootTypes.length > 0 ? (
            <select
              id={rootTypeInputId}
              value={ng.rootDiskType || ''}
              onChange={(e) => onUpdateRootDisk(ngIdx, { rootDiskType: e.target.value })}
              className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40 cursor-pointer"
            >
              {!ng.rootDiskType && (
                <option value="">Default ({activeDiskOptions.defaultRootDiskType || 'CSP default'})</option>
              )}
              {rootUnsupported && (
                <option value={ng.rootDiskType}>{ng.rootDiskType} (Unsupported)</option>
              )}
              {rootTypes.map((dt) => (
                <option key={dt.diskType} value={dt.diskType}>
                  {dt.diskType}
                  {dt.displayName ? ` (${dt.displayName})` : ''}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={rootTypeInputId}
              type="text"
              value={ng.rootDiskType || ''}
              onChange={(e) => onUpdateRootDisk(ngIdx, { rootDiskType: e.target.value })}
              placeholder="e.g. gp3, pd-balanced"
              className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
            />
          )}
          {rootUnsupported && (
            <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Selected disk type is not supported for this spec</span>
            </p>
          )}
        </div>

        {/* Root Disk Size */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor={rootSizeInputId} className="block text-sm font-normal text-text-muted font-sans">
              Root Disk Size (GB)
            </label>
            {rootHint && <span className="text-xs font-mono text-text-muted">{rootHint}</span>}
          </div>
          {selectedRootInfo?.rootDiskSizeGB?.allowed && selectedRootInfo.rootDiskSizeGB.allowed.length > 0 ? (
            <select
              id={rootSizeInputId}
              value={ng.rootDiskSize}
              onChange={(e) => onUpdateRootDisk(ngIdx, { rootDiskSize: Number(e.target.value) })}
              className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40 cursor-pointer"
            >
              {!selectedRootInfo.rootDiskSizeGB.allowed.includes(Number(ng.rootDiskSize)) && (
                <option value={ng.rootDiskSize}>{ng.rootDiskSize} GB (Invalid)</option>
              )}
              {selectedRootInfo.rootDiskSizeGB.allowed.map((sz) => (
                <option key={sz} value={sz}>
                  {sz} GB
                </option>
              ))}
            </select>
          ) : (
            <input
              id={rootSizeInputId}
              type="number"
              min={Math.max(1, selectedRootInfo?.rootDiskSizeGB?.min || 0, activeDiskOptions?.imageMinRootDiskSizeGB || 0)}
              max={selectedRootInfo?.rootDiskSizeGB?.max || undefined}
              step={selectedRootInfo?.rootDiskSizeGB?.step || 1}
              value={ng.rootDiskSize}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 10);
                onUpdateRootDisk(ngIdx, { rootDiskSize: Number.isNaN(parsed) ? 0 : Math.max(0, parsed) });
              }}
              className="w-full bg-bg-input border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
            />
          )}
          {rootSizeError && (
            <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{rootSizeError}</span>
            </p>
          )}
        </div>
      </div>

      {/* Data Disks Editor */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-normal text-text-muted font-sans flex items-center gap-1.5">
            <HardDrive className="w-4 h-4 text-teal-500" />
            <span>Data Disks ({(ng.dataDiskIds || []).length} per Node)</span>
          </span>
          <button
            type="button"
            onClick={handleAddDataDisk}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Data Disk</span>
          </button>
        </div>

        {(ng.dataDiskIds || []).length === 0 ? (
          <p className="text-xs text-text-muted italic">
            No data disks attached. Add a disk to provision 1:1 storage per VM in this Node Group.
          </p>
        ) : (
          <div className="space-y-2">
            {(ng.dataDiskIds || []).map((ddId, dIdx) => {
              const managed = dataDiskByName.get(ddId);
              if (!managed) {
                return (
                  <div
                    key={ddId}
                    className="flex items-center justify-between bg-bg-input/30 border border-border-main/40 rounded-lg px-3 py-2 text-sm"
                  >
                    <span className="font-mono text-text-main">
                      {ddId} <span className="text-xs text-text-muted">(Pre-existing external disk)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveDataDisk(ddId)}
                      className="text-text-muted hover:text-red-500 transition cursor-pointer p-1"
                      aria-label={`Remove ${ddId}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              }

              const matchedDataType = dataTypes.find(
                (dt) => dt.diskType.toLowerCase() === (managed.diskType || '').toLowerCase()
              );
              const sizeErr = validateSize(managed.diskSize, matchedDataType?.dataDiskSizeGB);
              const ddTypeId = `${baseId}-dd-type-${dIdx}`;
              const ddSizeId = `${baseId}-dd-size-${dIdx}`;

              return (
                <div
                  key={ddId}
                  className="bg-bg-input/30 border border-border-main/40 rounded-lg p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                >
                  <div className="sm:col-span-4 min-w-0">
                    <span className="block text-xs font-normal text-text-muted mb-0.5">Disk Name</span>
                    <div className="text-sm font-mono font-bold text-text-main truncate" title={managed.name}>
                      {managed.name}
                    </div>
                  </div>

                  <div className="sm:col-span-4">
                    <label htmlFor={ddTypeId} className="block text-xs font-normal text-text-muted mb-0.5">
                      Type
                    </label>
                    {activeDiskOptions?.supported && !activeDiskOptions.dataDiskSelectable ? (
                      <div className="bg-bg-input/50 border border-border-main/40 rounded px-2 py-1 text-sm font-mono text-text-muted">
                        {managed.diskType || activeDiskOptions.defaultDataDiskType || 'default'}
                      </div>
                    ) : dataTypes.length > 0 ? (
                      <select
                        id={ddTypeId}
                        value={managed.diskType}
                        onChange={(e) => handleUpdateDiskItem(managed.name, { diskType: e.target.value })}
                        className="w-full bg-bg-input border border-border-main/50 text-text-main rounded px-2 py-1 text-sm font-mono focus:outline-none focus:border-emerald-500/40 cursor-pointer"
                      >
                        {!matchedDataType && managed.diskType && (
                          <option value={managed.diskType}>{managed.diskType}</option>
                        )}
                        {dataTypes.map((dt) => (
                          <option key={dt.diskType} value={dt.diskType}>
                            {dt.diskType}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id={ddTypeId}
                        type="text"
                        value={managed.diskType}
                        onChange={(e) => handleUpdateDiskItem(managed.name, { diskType: e.target.value })}
                        className="w-full bg-bg-input border border-border-main/50 text-text-main rounded px-2 py-1 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                      />
                    )}
                  </div>

                  <div className="sm:col-span-3">
                    <label htmlFor={ddSizeId} className="block text-xs font-normal text-text-muted mb-0.5">
                      Size (GB)
                    </label>
                    <input
                      id={ddSizeId}
                      type="number"
                      min={matchedDataType?.dataDiskSizeGB?.min || 1}
                      max={matchedDataType?.dataDiskSizeGB?.max || undefined}
                      step={matchedDataType?.dataDiskSizeGB?.step || 1}
                      value={managed.diskSize}
                      onChange={(e) => {
                        const parsed = parseInt(e.target.value, 10);
                        handleUpdateDiskItem(managed.name, {
                          diskSize: Number.isNaN(parsed) ? 0 : Math.max(0, parsed),
                        });
                      }}
                      className="w-full bg-bg-input border border-border-main/50 text-text-main rounded px-2 py-1 text-sm font-mono focus:outline-none focus:border-emerald-500/40"
                    />
                  </div>

                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveDataDisk(managed.name)}
                      className="text-text-muted hover:text-red-500 transition cursor-pointer p-1.5"
                      aria-label={`Remove ${managed.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {sizeErr && (
                    <div className="sm:col-span-12 text-xs text-red-500 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{sizeErr}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
