'use client';

import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Database,
  FileText,
  Key,
  Play,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { StorageSourceModelEnvelope } from '@/api/client';
import { ActiveModelBanner } from '../../common/ActiveModelBanner';
import { buildDefaultModelName } from '../../../utils/modelFormat';
import { SavedCredProfile, SourceBucket } from './storageTypes';
import { formatBytes } from './storageUtils';

interface SourceStorageAnalysisStepProps {
  scanCsp: string;
  scanRegion: string;
  savedCredProfiles: SavedCredProfile[];
  selectedCredentialProfile: string;
  sourceBuckets: SourceBucket[];
  isInspectLoading: boolean;
  isInspectDone: boolean;
  lastSavedSourceStorageModel: StorageSourceModelEnvelope | null;
  hasStep1UnsavedChanges: boolean;
  onOpenRegisterCredModal: () => void;
  onSelectCredentialProfile: (profile: SavedCredProfile) => void;
  onOpenAddBucketsModal: () => void;
  onRemoveSourceBucket: (index: number) => void;
  onInspectSourceBuckets: () => void;
  onCopyJson: (text: string) => void;
  onOpenSaveStep1Modal: () => void;
  onProceedToRefine: () => void;
}

export const SourceStorageAnalysisStep: React.FC<SourceStorageAnalysisStepProps> = ({
  scanCsp,
  scanRegion,
  savedCredProfiles,
  selectedCredentialProfile,
  sourceBuckets,
  isInspectLoading,
  isInspectDone,
  lastSavedSourceStorageModel,
  hasStep1UnsavedChanges,
  onOpenRegisterCredModal,
  onSelectCredentialProfile,
  onOpenAddBucketsModal,
  onRemoveSourceBucket,
  onInspectSourceBuckets,
  onCopyJson,
  onOpenSaveStep1Modal,
  onProceedToRefine,
}) => {
  const previewPayload = {
    description: `Extracted source object storage model for ${scanCsp.toUpperCase()} (${scanRegion})`,
    sourceCloud: {
      csp: scanCsp,
      region: scanRegion,
    },
    sourceObjectStorages: sourceBuckets,
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel px-6 py-4.5 rounded-2xl border border-border-main flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-2 shrink-0">
          <Database className="w-5 h-5 text-emerald-500" />
          <h2 className="text-base font-extrabold text-text-main tracking-tight">
            Source Object Storage Analysis
          </h2>
        </div>
        <span className="text-sm text-text-muted">
          Register source object storage buckets, scan credentials, and analyze infrastructure specifications &amp; object metadata.
        </span>
      </div>

      <div className="glass-panel p-6 rounded-2xl">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-base font-bold text-text-main flex items-center gap-2">
              <Key className="w-5 h-5 text-emerald-400" />
              Source CSP Credentials
            </h2>
            <p className="text-sm text-text-muted mt-1">
              Select an active source CSP credential card to scan buckets, or register a new credential profile.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenRegisterCredModal}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold flex items-center gap-2 transition cursor-pointer shadow-lg shadow-emerald-500/20"
          >
            <Plus className="w-4 h-4" /> New Credential Profile
          </button>
        </div>

        {savedCredProfiles.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-border-main rounded-xl bg-bg-main/30 space-y-2">
            <Key className="w-8 h-8 text-text-muted mx-auto" />
            <p className="text-sm font-bold text-text-main">No Source CSP credentials registered</p>
            <p className="text-xs text-text-muted">
              Click <span className="font-bold text-emerald-500">&quot;+ New Credential Profile&quot;</span> above to register an ephemeral credential card.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedCredProfiles.map((cred) => {
              const isActive =
                cred.id === selectedCredentialProfile || cred.name === selectedCredentialProfile;
              return (
                <div
                  key={cred.id}
                  onClick={() => onSelectCredentialProfile(cred)}
                  className={`p-4 rounded-xl border transition cursor-pointer relative ${
                    isActive
                      ? 'border-emerald-500 bg-emerald-500/10 shadow-sm'
                      : 'border-border-main bg-bg-main/40 hover:border-emerald-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-extrabold text-sm text-text-main">{cred.name}</span>
                    {isActive ? (
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    ) : (
                      <span className="w-2.5 h-2.5 rounded-full bg-text-muted/40" />
                    )}
                  </div>
                  <p className="text-xs text-text-muted mb-3 font-mono">
                    {cred.csp.toUpperCase()} / {cred.region}
                  </p>
                  <div className="flex items-center justify-between text-xs">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono font-bold">
                      {cred.accessKey
                        ? cred.accessKey.length > 12
                          ? `${cred.accessKey.substring(0, 8)}...`
                          : cred.accessKey
                        : 'Credential Set'}
                    </span>
                    {isActive ? (
                      <span className="font-bold text-emerald-500 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Active Credential
                      </span>
                    ) : (
                      <span className="text-text-muted hover:text-emerald-400">Use Credential</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="glass-panel p-6 rounded-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-border-main pb-4">
          <h3 className="text-base font-bold text-text-main flex items-center gap-2">
            <Database className="w-5 h-5 text-emerald-400" />
            Object Storage Buckets
          </h3>
          <button
            type="button"
            onClick={onOpenAddBucketsModal}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer shadow-md shadow-emerald-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>Select Object Storage</span>
          </button>
        </div>

        <div className="overflow-x-auto border border-border-main rounded-xl">
          <table className="w-full text-xs text-left">
            <thead className="bg-bg-main/50 text-text-muted font-bold border-b border-border-main">
              <tr>
                <th className="p-3 text-center w-12">#</th>
                <th className="p-3">Bucket Name</th>
                <th className="p-3">Region / CSP</th>
                <th className="p-3">Total Size</th>
                <th className="p-3">Object Count</th>
                <th className="p-3">Storage Class</th>
                <th className="p-3">Flags</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-main font-mono">
              {sourceBuckets.map((bucket, i) => (
                <tr key={i} className="hover:bg-bg-main/30">
                  <td className="p-3 text-center text-text-muted">{i + 1}</td>
                  <td className="p-3 font-bold text-emerald-600 dark:text-emerald-400">
                    {bucket.bucketName}
                  </td>
                  <td className="p-3 text-text-muted">
                    {scanRegion} ({scanCsp.toUpperCase()})
                  </td>
                  <td className="p-3 font-bold">{formatBytes(bucket.totalSizeBytes)}</td>
                  <td className="p-3">{(bucket.objectCount ?? 0).toLocaleString()}</td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded text-xs font-bold uppercase bg-bg-input border border-border-main text-text-main">
                      {bucket.accessFrequency}
                    </span>
                  </td>
                  <td className="p-3 space-x-1">
                    {bucket.versioningEnabled && (
                      <span className="px-1.5 py-0.5 bg-emerald-500/10 text-emerald-400 rounded text-xs">
                        Ver
                      </span>
                    )}
                    {bucket.encryptionEnabled && (
                      <span className="px-1.5 py-0.5 bg-teal-500/10 text-teal-400 rounded text-xs">
                        Enc
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => onRemoveSourceBucket(i)}
                      className="p-1 text-text-muted hover:text-red-500 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="glass-panel p-6 rounded-2xl border border-border-main space-y-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-main/30 pb-4">
          <div className="flex items-center space-x-3">
            <FileText className="w-5 h-5 text-emerald-500" />
            <h3 className="text-base font-extrabold text-text-main font-mono">
              Collect &amp; Save Source Storage Model{' '}
              <span className="text-text-muted font-normal text-sm">
                ([{scanCsp.toUpperCase()}] {scanRegion})
              </span>
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="flex items-center gap-1.5 px-3 py-1 bg-emerald-500/10 text-emerald-500 border border-emerald-500/30 rounded-full font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Credentials Registered</span>
            </span>
            <span className="text-text-muted">&gt;</span>
            <span
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full font-bold border ${
                isInspectDone
                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                  : 'bg-bg-panel text-text-muted border-border-main'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs">
                {isInspectDone ? '✓' : '2'}
              </span>
              <span>Storage Metadata Inspected</span>
            </span>
            <span className="text-text-muted">&gt;</span>
            <span
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full font-bold border ${
                lastSavedSourceStorageModel && !hasStep1UnsavedChanges
                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                  : 'bg-bg-panel text-text-muted border-border-main'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center text-xs ${
                  lastSavedSourceStorageModel && !hasStep1UnsavedChanges
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-bg-input text-text-muted'
                }`}
              >
                {lastSavedSourceStorageModel && !hasStep1UnsavedChanges ? '✓' : '3'}
              </span>
              <span>Model Saved</span>
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onInspectSourceBuckets}
            disabled={isInspectLoading || sourceBuckets.length === 0}
            className="w-full py-3 bg-bg-panel hover:bg-bg-input border border-emerald-500/50 hover:border-emerald-500 text-emerald-500 dark:text-emerald-400 font-extrabold text-sm rounded-xl transition flex items-center justify-center space-x-2 cursor-pointer shadow-sm disabled:opacity-50"
          >
            <Play className={`w-4 h-4 text-emerald-500 ${isInspectLoading ? 'animate-spin' : ''}`} />
            <span>Inspect Storage Metadata from All Buckets</span>
          </button>
          <p className="text-xs text-text-muted text-center font-mono">
            Inspects metadata (objects, size, CORS, policies) from registered buckets.
          </p>
        </div>

        {sourceBuckets.length > 0 && (
          <ActiveModelBanner
            mode={lastSavedSourceStorageModel ? 'loaded' : 'draft'}
            name={
              lastSavedSourceStorageModel?.name ||
              buildDefaultModelName('source', `${scanCsp}-${scanRegion}-storage`)
            }
            version={lastSavedSourceStorageModel?.version}
            stageKind={lastSavedSourceStorageModel ? 'source' : 'draft'}
            hasUnsavedChanges={hasStep1UnsavedChanges}
            updatedTime={lastSavedSourceStorageModel?.updatedTime}
            metrics={[
              { label: 'CSP', value: `${scanCsp.toUpperCase()} (${scanRegion})`, tone: 'emerald' },
              { label: 'Buckets', value: String(sourceBuckets.length) },
            ]}
          />
        )}

        <div className="space-y-3 pt-2 border-t border-border-main/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-text-main flex items-center space-x-2 font-mono">
              <FileText className="w-4 h-4 text-emerald-500" />
              <span>Collected Storage Model Preview</span>
            </h4>
            <div className="flex items-center gap-2.5">
              <span className="text-xs text-text-muted font-mono">
                {sourceBuckets.length} Buckets Registered
              </span>
              <button
                type="button"
                onClick={() => onCopyJson(JSON.stringify(previewPayload, null, 2))}
                className="px-3 py-1 bg-bg-panel border border-emerald-500/40 hover:bg-emerald-500/10 hover:border-emerald-500/30 rounded-lg text-xs font-extrabold transition flex items-center cursor-pointer text-emerald-600 dark:text-emerald-400"
              >
                <Copy className="w-3.5 h-3.5 mr-1" />
                <span>Copy JSON</span>
              </button>
            </div>
          </div>

          <div className="bg-bg-panel border border-border-main rounded-xl p-4 font-mono text-xs text-slate-800 dark:text-emerald-400 max-h-[860px] min-h-[320px] overflow-y-auto select-text shadow-inner">
            <pre>{JSON.stringify(previewPayload, null, 2)}</pre>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-border-main/40">
          <button
            type="button"
            onClick={onOpenSaveStep1Modal}
            disabled={sourceBuckets.length === 0}
            className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-emerald-400 via-teal-400 to-teal-500 hover:from-emerald-500 hover:to-teal-600 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-extrabold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-emerald-500/20"
          >
            <Save className="w-3.5 h-3.5 text-slate-950" />
            <span>Save Source Model</span>
          </button>
          <button
            type="button"
            onClick={onProceedToRefine}
            className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Next: Proceed to 2. Refinement</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
