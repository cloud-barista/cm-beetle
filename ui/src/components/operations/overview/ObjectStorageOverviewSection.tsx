'use client';

import React from 'react';
import {
  Cloud,
  Database,
  Eye,
  HardDrive,
  LayoutGrid,
  List,
  Loader2,
  RefreshCw,
  Sliders,
  Trash2,
} from 'lucide-react';
import type { ObjectStorageJobCard } from '../../../store/migrationStore';
import { ObjectDirectoryTree } from '../../storage/ObjectDirectoryTree';
import type { MigratedStorageItem } from './overviewTypes';
import {
  extractCspAndRegionFromConnection,
  getStorageIdentifier,
  SAMPLE_STORAGE_DETAIL,
  SAMPLE_STORAGE_ID,
} from './overviewUtils';

export interface ObjectStorageOverviewSectionProps {
  migratedStorages: MigratedStorageItem[];
  selectedStorageId: string;
  loadedStorageDetail: MigratedStorageItem | null;
  storageCatalogViewMode: 'grid' | 'table';
  isLoadingStorages: boolean;
  deletingStoragesMap: Record<string, { reqId: string; [key: string]: unknown }>;
  objectStorageJobs: ObjectStorageJobCard[];
  onChangeViewMode: (mode: 'grid' | 'table') => void;
  onSelectStorage: (storageId: string) => void;
  onRefresh: () => void;
  onRequestDeleteStorage: (storageId: string) => void;
}

export const ObjectStorageOverviewSection: React.FC<ObjectStorageOverviewSectionProps> = ({
  migratedStorages,
  selectedStorageId,
  loadedStorageDetail,
  storageCatalogViewMode,
  isLoadingStorages,
  deletingStoragesMap,
  objectStorageJobs,
  onChangeViewMode,
  onSelectStorage,
  onRefresh,
  onRequestDeleteStorage,
}) => {
  const activeSelectedStorage: MigratedStorageItem =
    loadedStorageDetail &&
    (loadedStorageDetail.name || loadedStorageDetail.id) === selectedStorageId
      ? loadedStorageDetail
      : migratedStorages.find(
          (s) => (s.name || s.bucketName || s.id) === selectedStorageId
        ) ||
        migratedStorages[0] ||
        SAMPLE_STORAGE_DETAIL;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="glass-panel p-6 rounded-2xl border border-border-main space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3 border-b border-border-main/20 pb-3">
          <h3 className="text-sm font-extrabold text-text-main flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-emerald-500" />
            <span>Object Storages ({migratedStorages.length})</span>
          </h3>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-bg-panel/80 p-0.5 rounded-lg border border-border-main">
              <button
                type="button"
                onClick={() => onChangeViewMode('grid')}
                className={`p-1.5 px-2.5 rounded-md transition cursor-pointer text-xs flex items-center gap-1 font-bold font-mono ${
                  storageCatalogViewMode === 'grid'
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
                  storageCatalogViewMode === 'table'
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
              disabled={isLoadingStorages}
              className="px-3 py-1.5 bg-bg-panel hover:bg-border-main/20 text-emerald-500 rounded-lg border border-border-main text-xs font-bold transition cursor-pointer flex items-center gap-1.5 font-mono"
              title="Refresh object storages list"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStorages ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {migratedStorages.length > 0 ? (
          storageCatalogViewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {migratedStorages.map((storage, idx) => {
                const sName = getStorageIdentifier(storage, idx);
                const isSelected =
                  selectedStorageId === sName || (selectedStorageId === '' && idx === 0);
                const isDeleting = Boolean(deletingStoragesMap[sName]);
                const isProvisioning = objectStorageJobs.some(
                  (j) =>
                    (j.name === sName || j.id === sName || j.reqId === sName) &&
                    j.status === 'Handling'
                );
                const connInfo = extractCspAndRegionFromConnection(storage.connectionName);
                const csp = (storage.csp || storage.targetCloud?.csp || connInfo.csp).toUpperCase();
                const region = storage.region || storage.targetCloud?.region || connInfo.region;

                return (
                  <div
                    key={storage.id || idx}
                    onClick={() => onSelectStorage(sName)}
                    className={`p-4 rounded-xl border text-left transition-all duration-200 flex flex-col justify-between space-y-3 cursor-pointer relative overflow-hidden ${
                      isDeleting || isProvisioning
                        ? 'bg-amber-500/5 border-amber-500/40'
                        : isSelected
                          ? 'bg-emerald-500/10 border-emerald-500/60 shadow-lg shadow-emerald-500/10 ring-1 ring-emerald-500/40'
                          : 'bg-bg-panel/40 border-border-main/40 hover:bg-bg-panel/80 hover:border-border-main'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {sName === SAMPLE_STORAGE_ID && (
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
                          title={sName}
                        >
                          {sName}
                        </h4>
                      </div>

                      {isDeleting ? (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/30 flex items-center gap-1 font-mono shrink-0">
                          <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-ping" />
                          Deleting...
                        </span>
                      ) : isProvisioning ? (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/30 flex items-center gap-1 font-mono shrink-0">
                          <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-ping" />
                          Migrating...
                        </span>
                      ) : (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800/40 flex items-center gap-1 font-mono shrink-0">
                          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                          Available
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-main/20">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectStorage(sName);
                        }}
                        disabled={isDeleting}
                        className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer font-mono ${
                          isDeleting
                            ? 'bg-bg-input text-text-muted border border-border-main opacity-50 cursor-not-allowed'
                            : isSelected
                              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                              : 'bg-bg-input hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-border-main'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{isSelected ? 'Loaded ✓' : 'Load Detail'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRequestDeleteStorage(sName);
                        }}
                        disabled={isDeleting || sName === SAMPLE_STORAGE_ID}
                        className="py-1.5 px-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer font-mono disabled:opacity-30 disabled:cursor-not-allowed"
                        title={
                          sName === SAMPLE_STORAGE_ID
                            ? 'Sample object storage cannot be deleted'
                            : isDeleting
                              ? 'Storage deletion in progress'
                              : `Delete object storage ${sName}`
                        }
                      >
                        {isDeleting ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
                            <span>Deleting...</span>
                          </>
                        ) : (
                          <>
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </>
                        )}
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
                  <tr className="border-b border-border-main/40 bg-bg-panel/80 text-text-muted font-normal">
                    <th className="py-2.5 px-4 w-12 text-center font-normal">#</th>
                    <th className="py-2.5 px-4 font-normal">Object Storage Name</th>
                    <th className="py-2.5 px-4 font-normal">Target CSP / Region</th>
                    <th className="py-2.5 px-4 font-normal">Source Bucket</th>
                    <th className="py-2.5 px-4 font-normal">Status</th>
                    <th className="py-2.5 px-4 text-right font-normal">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-main/20">
                  {migratedStorages.map((storage, idx) => {
                    const sName = getStorageIdentifier(storage, idx);
                    const isSelected =
                      selectedStorageId === sName || (selectedStorageId === '' && idx === 0);
                    const isDeleting = Boolean(deletingStoragesMap[sName]);
                    const connInfo = extractCspAndRegionFromConnection(storage.connectionName);
                    const csp = (
                      storage.csp ||
                      storage.targetCloud?.csp ||
                      connInfo.csp
                    ).toUpperCase();
                    const region =
                      storage.region || storage.targetCloud?.region || connInfo.region;
                    const srcBucket = storage.sourceBucketName || 'datamold-aws-test';

                    return (
                      <tr
                        key={storage.id || idx}
                        onClick={() => onSelectStorage(sName)}
                        className={`transition hover:bg-bg-panel/60 cursor-pointer ${
                          isDeleting
                            ? 'bg-amber-500/5'
                            : isSelected
                              ? 'bg-emerald-500/10 font-bold'
                              : ''
                        }`}
                      >
                        <td className="py-3 px-4 text-center text-text-muted">{idx + 1}</td>
                        <td className="py-3 px-4 font-extrabold text-text-main flex items-center gap-2">
                          <HardDrive className="w-4 h-4 text-emerald-500 shrink-0" />
                          {sName === SAMPLE_STORAGE_ID && (
                            <span className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/40 font-mono shadow-sm">
                              [Sample]
                            </span>
                          )}
                          <span>{sName}</span>
                        </td>
                        <td className="py-3 px-4 text-text-main font-bold">
                          {csp}{' '}
                          <span className="text-text-muted font-normal">({region})</span>
                        </td>
                        <td className="py-3 px-4 text-text-muted font-normal">{srcBucket}</td>
                        <td className="py-3 px-4">
                          {isDeleting ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-500/10 text-amber-500 border border-amber-500/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                              <span>Deleting...</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              <span>Available</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectStorage(sName);
                              }}
                              disabled={isDeleting}
                              className={`py-1 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                                isDeleting
                                  ? 'bg-bg-input text-text-muted border border-border-main opacity-50 cursor-not-allowed'
                                  : isSelected
                                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                                    : 'bg-bg-input hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-border-main'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{isSelected ? 'Loaded ✓' : 'Load Detail'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRequestDeleteStorage(sName);
                              }}
                              disabled={isDeleting || sName === SAMPLE_STORAGE_ID}
                              className="py-1 px-3 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                              title={
                                sName === SAMPLE_STORAGE_ID
                                  ? 'Sample object storage cannot be deleted'
                                  : isDeleting
                                    ? 'Storage deletion in progress'
                                    : `Delete object storage ${sName}`
                              }
                            >
                              {isDeleting ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 inline mr-1 animate-spin text-amber-500" />
                                  <span>Deleting...</span>
                                </>
                              ) : (
                                <>
                                  <Trash2 className="w-3.5 h-3.5 inline mr-1" />
                                  <span>Delete</span>
                                </>
                              )}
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
            No deployed object storages found.
          </div>
        )}
      </div>

      {/* Detailed Storage Information Block */}
      <div className="space-y-6 animate-fade-in">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-5 font-sans">
          <div className="glass-panel p-5 rounded-2xl border border-border-main/60 space-y-2 flex flex-col justify-center">
            <span className="text-xs font-normal text-text-muted">Target CSP &amp; Region</span>
            <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-2 truncate">
              <Cloud className="w-4 h-4 shrink-0 text-emerald-500" />
              <span className="truncate">
                {(
                  activeSelectedStorage.connectionConfig?.providerName ||
                  activeSelectedStorage.csp ||
                  'AWS'
                ).toUpperCase()}{' '}
                (
                {activeSelectedStorage.connectionConfig?.regionZoneInfo?.assignedRegion ||
                  activeSelectedStorage.region ||
                  'ap-northeast-2'}
                )
              </span>
            </div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-border-main/60 space-y-2 flex flex-col justify-center">
            <span className="text-xs font-normal text-text-muted">Object Storage Name</span>
            <div className="text-sm font-extrabold text-text-main flex items-center gap-2 truncate font-mono">
              <HardDrive className="w-4 h-4 shrink-0 text-emerald-500" />
              <span className="truncate">
                {activeSelectedStorage.name || activeSelectedStorage.id}
              </span>
            </div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-border-main/60 space-y-2 flex flex-col justify-center">
            <span className="text-xs font-normal text-text-muted">Total Objects</span>
            <div className="text-sm font-extrabold text-text-main flex items-center gap-2 truncate">
              <Database className="w-4 h-4 shrink-0 text-emerald-500" />
              <span className="truncate">
                {Array.isArray(activeSelectedStorage.contents)
                  ? activeSelectedStorage.contents.length
                  : 0}{' '}
                Object(s)
              </span>
            </div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-border-main/60 space-y-2 flex flex-col justify-center">
            <span className="text-xs font-normal text-text-muted">Lifecycle Status</span>
            <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{activeSelectedStorage.status || 'Available'}</span>
            </div>
          </div>
        </div>

        <div className="glass-panel p-6 rounded-2xl border border-border-main space-y-6">
          <div className="flex items-center justify-between border-b border-border-main/30 pb-3">
            <h3 className="text-base font-extrabold text-text-main flex items-center gap-2">
              <Sliders className="w-5 h-5 text-emerald-500" />
              <span>Object Storage Identifiers &amp; Spec Details</span>
            </h3>
            <span className="text-sm font-mono text-text-muted">
              Storage ID:{' '}
              <strong className="text-emerald-500 font-extrabold">
                {activeSelectedStorage.name || activeSelectedStorage.id}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 text-sm">
            <div className="p-4 bg-bg-panel/60 border border-border-main rounded-xl space-y-1.5">
              <span className="text-text-muted font-normal block">
                Object Storage Name (Tumblebug)
              </span>
              <div className="font-extrabold text-text-main font-mono break-all text-sm">
                {activeSelectedStorage.name || activeSelectedStorage.id}
              </div>
            </div>

            <div className="p-4 bg-bg-panel/60 border border-border-main rounded-xl space-y-1.5">
              <span className="text-text-muted font-normal block">
                CSP Bucket Name (UID Assigned)
              </span>
              <div className="font-extrabold text-emerald-500 font-mono break-all text-sm">
                {activeSelectedStorage.uid || activeSelectedStorage.id}
              </div>
            </div>

            <div className="p-4 bg-bg-panel/60 border border-border-main rounded-xl space-y-1.5">
              <span className="text-text-muted font-normal block">Connection &amp; Driver</span>
              <div className="font-extrabold text-text-main font-mono text-sm">
                {activeSelectedStorage.connectionConfig?.configName ||
                  activeSelectedStorage.connectionName ||
                  'aws-ap-northeast-2'}
              </div>
            </div>

            <div className="p-4 bg-bg-panel/60 border border-border-main rounded-xl space-y-1.5">
              <span className="text-text-muted font-normal block">Credential &amp; Holder</span>
              <div className="font-extrabold text-text-main font-mono text-sm">
                {activeSelectedStorage.connectionConfig?.credentialName || 'aws-credential'}{' '}
                <span className="text-text-muted font-normal">
                  ({activeSelectedStorage.connectionConfig?.credentialHolder || 'admin'})
                </span>
              </div>
            </div>

            <div className="p-4 bg-bg-panel/60 border border-border-main rounded-xl space-y-1.5">
              <span className="text-text-muted font-normal block">Creation Date</span>
              <div className="font-extrabold text-text-main font-mono text-sm">
                {activeSelectedStorage.creationDate || 'N/A'}
              </div>
            </div>

            <div className="p-4 bg-bg-panel/60 border border-border-main rounded-xl space-y-1.5">
              <span className="text-text-muted font-normal block">Description</span>
              <div className="font-extrabold text-text-main font-mono text-sm truncate">
                {activeSelectedStorage.description || 'Created by CM-Beetle'}
              </div>
            </div>
          </div>

          {Array.isArray(activeSelectedStorage.contents) &&
            activeSelectedStorage.contents.length > 0 && (
              <div className="space-y-3 pt-4 border-t border-border-main/30">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-extrabold text-text-main flex items-center gap-2">
                    <Database className="w-4 h-4 text-emerald-500" />
                    <span>
                      Bucket Contents &amp; Objects Directory (
                      {activeSelectedStorage.contents.length})
                    </span>
                  </h4>
                </div>

                <ObjectDirectoryTree
                  bucketName={
                    activeSelectedStorage.name || activeSelectedStorage.id || 'target-bucket'
                  }
                  objects={activeSelectedStorage.contents.map((obj) => ({
                    key: obj.key,
                    name: obj.name,
                    bucketName: obj.bucketName,
                    sizeBytes: obj.sizeBytes ?? obj.size,
                    totalSizeBytes: obj.totalSizeBytes,
                    lastModified: obj.lastModified,
                    creationDate: obj.creationDate,
                  }))}
                />
              </div>
            )}
        </div>
      </div>
    </div>
  );
};
