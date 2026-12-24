'use client';

import React from 'react';
import { CheckCircle2, Database, Globe, Key, Lock, Play, Plus, RefreshCw, Trash2, X, Zap } from 'lucide-react';
import { StorageTargetModelEnvelope } from '@/api/client';
import { ObjectStorageJobCard } from '@/store/migrationStore';
import { CspCredentialForm } from '../../common/CspCredentialForm';
import {
  formatTargetOptionText,
  getStageBadgeMeta,
  resolveModelStageKind,
} from '../../../utils/modelFormat';
import { ScannedBucketRecord, SourceBucket } from './storageTypes';
import { DRAFT_STORAGE_TARGET_ID, formatBytes } from './storageUtils';

interface CorsGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CorsGuideModal: React.FC<CorsGuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6 animate-fade-in">
      <div className="bg-bg-panel border border-border-main rounded-2xl max-w-7xl w-full p-6 sm:p-8 space-y-6 shadow-2xl overflow-y-auto max-h-[88vh] font-sans">
        <div className="flex items-center justify-between border-b border-border-main/40 pb-4">
          <div className="flex items-center space-x-2.5">
            <Globe className="w-5 h-5 text-emerald-500" />
            <h3 className="text-base font-extrabold text-text-main">
              CORS Specification &amp; Configuration Rules Guide
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-bg-input hover:bg-bg-main border border-border-main flex items-center justify-center text-text-muted hover:text-text-main transition cursor-pointer font-bold"
          >
            ✕
          </button>
        </div>

        <p className="text-sm text-text-muted leading-relaxed">
          Cross-Origin Resource Sharing (CORS) defines security rules allowing web applications hosted on other domain origins to interact with your cloud object storage resources.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="p-4 bg-bg-input rounded-xl border border-border-main/40 space-y-1.5">
            <span className="font-extrabold text-sm text-emerald-600 dark:text-emerald-400 block">
              1. Allowed Origins (allowedOrigin)
            </span>
            <p className="text-sm text-text-muted font-normal">
              Specify domain origins allowed to access storage data.
            </p>
            <div className="font-mono text-sm text-emerald-500 pt-1 font-bold">
              e.g., * (Allow All) or https://example.com
            </div>
          </div>

          <div className="p-4 bg-bg-input rounded-xl border border-border-main/40 space-y-1.5">
            <span className="font-extrabold text-sm text-emerald-600 dark:text-emerald-400 block">
              2. Allowed HTTP Methods (allowedMethod)
            </span>
            <p className="text-sm text-text-muted font-normal">
              Select HTTP request methods allowed for client requests.
            </p>
            <div className="font-mono text-sm text-emerald-500 pt-1 font-bold">
              e.g., GET, POST, PUT, DELETE (Click toggle buttons)
            </div>
          </div>

          <div className="p-4 bg-bg-input rounded-xl border border-border-main/40 space-y-1.5">
            <span className="font-extrabold text-sm text-emerald-600 dark:text-emerald-400 block">
              3. Allowed Headers (allowedHeader)
            </span>
            <p className="text-sm text-text-muted font-normal">
              Specify HTTP headers allowed in client requests.
            </p>
            <div className="font-mono text-sm text-emerald-500 pt-1 font-bold">
              e.g., * (Allow All) or Content-Type, Authorization
            </div>
          </div>

          <div className="p-4 bg-bg-input rounded-xl border border-border-main/40 space-y-1.5">
            <span className="font-extrabold text-sm text-emerald-600 dark:text-emerald-400 block">
              4. Expose Headers &amp; Max Age (exposeHeader &amp; maxAgeSeconds)
            </span>
            <p className="text-sm text-text-muted font-normal">
              Response headers exposed to browser scripts &amp; Preflight cache duration (sec).
            </p>
            <div className="font-mono text-sm text-emerald-500 pt-1 font-bold">
              e.g., ETag, x-amz-request-id | MaxAge: 3600 (1 hour)
            </div>
          </div>
        </div>

        <div className="border-t border-border-main/40 pt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm rounded-xl shadow-md transition cursor-pointer"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
};

interface LaunchBucketPreview {
  displayName: string;
  sourceBucketName?: string;
  versioningEnabled: boolean;
  corsEnabled: boolean;
}

function toLaunchBucketPreviews(
  targetModel: StorageTargetModelEnvelope,
  fallbackBuckets: SourceBucket[]
): LaunchBucketPreview[] {
  const rawList: unknown[] =
    targetModel.targetObjectStorages && targetModel.targetObjectStorages.length > 0
      ? targetModel.targetObjectStorages
      : fallbackBuckets;
  return rawList.map((item, idx) => {
    const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const bucketName = typeof obj.bucketName === 'string' && obj.bucketName ? obj.bucketName : '';
    const targetBucketName =
      typeof obj.targetBucketName === 'string' && obj.targetBucketName ? obj.targetBucketName : '';
    const sourceBucketName =
      typeof obj.sourceBucketName === 'string' && obj.sourceBucketName
        ? obj.sourceBucketName
        : undefined;
    return {
      displayName: bucketName || targetBucketName || `target-storage-${idx + 1}`,
      sourceBucketName,
      versioningEnabled: Boolean(obj.versioningEnabled),
      corsEnabled: Boolean(obj.corsEnabled),
    };
  });
}

interface LaunchStorageMigrationModalProps {
  isOpen: boolean;
  selectedTargetModelId: string;
  hasUnsavedTargetDraft: boolean;
  draftTargetModelEnvelope: StorageTargetModelEnvelope | null;
  userTargetModels: StorageTargetModelEnvelope[];
  sampleTargetModels: StorageTargetModelEnvelope[];
  activeSelectedTargetModel: StorageTargetModelEnvelope;
  activeFallbackBuckets: SourceBucket[];
  desiredCsp: string;
  desiredRegion: string;
  nameSeed: string;
  onClose: () => void;
  onSelectedTargetModelChange: (id: string) => void;
  onNameSeedChange: (value: string) => void;
  onLaunch: () => void;
}

export const LaunchStorageMigrationModal: React.FC<LaunchStorageMigrationModalProps> = ({
  isOpen,
  selectedTargetModelId,
  hasUnsavedTargetDraft,
  draftTargetModelEnvelope,
  userTargetModels,
  sampleTargetModels,
  activeSelectedTargetModel,
  activeFallbackBuckets,
  desiredCsp,
  desiredRegion,
  nameSeed,
  onClose,
  onSelectedTargetModelChange,
  onNameSeedChange,
  onLaunch,
}) => {
  if (!isOpen) return null;
  const previews = toLaunchBucketPreviews(activeSelectedTargetModel, activeFallbackBuckets);
  const isDraftSelected = selectedTargetModelId === DRAFT_STORAGE_TARGET_ID;
  const badge = getStageBadgeMeta(
    isDraftSelected ? 'draft' : resolveModelStageKind(activeSelectedTargetModel, 'target')
  );

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-bg-panel border border-border-main rounded-2xl max-w-3xl w-full p-6 sm:p-7 space-y-5 shadow-2xl overflow-hidden font-sans">
        <div className="flex items-center justify-between border-b border-border-main/40 pb-4">
          <div className="flex items-center space-x-2.5">
            <Plus className="w-5 h-5 text-emerald-500" />
            <h3 className="text-base font-extrabold text-text-main">
              Launch New Object Storage Migration
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-bg-input hover:bg-bg-main border border-border-main flex items-center justify-center text-text-muted hover:text-text-main transition cursor-pointer font-bold"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4 text-xs font-sans">
          <div>
            <label className="block text-text-muted font-normal mb-1.5 text-sm">
              1. Select Target Object Storage Model
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedTargetModelId}
                onChange={(e) => onSelectedTargetModelChange(e.target.value)}
                className="flex-1 min-w-[260px] px-3.5 py-2.5 bg-bg-input border border-border-main rounded-xl text-text-main font-extrabold focus:outline-none focus:border-emerald-500 text-sm cursor-pointer"
              >
                {hasUnsavedTargetDraft && draftTargetModelEnvelope && (
                  <optgroup label="Draft Model">
                    <option value={DRAFT_STORAGE_TARGET_ID}>
                      {formatTargetOptionText(
                        draftTargetModelEnvelope,
                        draftTargetModelEnvelope.csp,
                        true
                      )}
                    </option>
                  </optgroup>
                )}
                {userTargetModels.length > 0 && (
                  <optgroup label="Target Models">
                    {userTargetModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatTargetOptionText(m, m.csp)}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Sample Models">
                  {sampleTargetModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {formatTargetOptionText(m, m.csp)}
                    </option>
                  ))}
                </optgroup>
              </select>
              <span className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border shrink-0 ${badge.className}`}>
                {badge.label}
              </span>
            </div>
          </div>

          <div className="p-3.5 bg-bg-input/60 border border-border-main/40 rounded-xl space-y-2 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-text-muted font-normal">Model Storage Name (storageId):</span>
              <span className="font-bold text-emerald-500">
                {previews[0]?.displayName || activeSelectedTargetModel.name || 'target-storage-01'}
              </span>
            </div>
            <div className="flex justify-between pt-1 border-t border-border-main/20">
              <span className="text-text-muted font-normal">Target CSP / Region:</span>
              <span className="font-bold text-text-main">
                {(activeSelectedTargetModel.csp || desiredCsp).toUpperCase()} (
                {activeSelectedTargetModel.region || desiredRegion})
              </span>
            </div>

            <div className="pt-2 border-t border-border-main/20 space-y-1.5 font-sans">
              <div className="flex items-center justify-between text-text-muted font-normal text-xs">
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  Object Storages ({previews.length})
                </span>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {previews.map((b, idx) => (
                  <div
                    key={idx}
                    className="p-2 bg-bg-panel/80 border border-border-main/60 rounded-lg flex items-center justify-between text-xs font-mono"
                  >
                    <div>
                      <span className="font-extrabold text-emerald-500">{b.displayName}</span>
                      {b.sourceBucketName && (
                        <span className="text-text-muted font-normal ml-2 text-xs">
                          (from: {b.sourceBucketName})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center space-x-2 text-xs">
                      <span
                        className={`px-1.5 py-0.5 rounded font-bold ${
                          b.versioningEnabled
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'bg-slate-500/10 text-text-muted'
                        }`}
                      >
                        Versioning: {b.versioningEnabled ? 'ON' : 'OFF'}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-bold ${
                          b.corsEnabled
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'bg-slate-500/10 text-text-muted'
                        }`}
                      >
                        CORS: {b.corsEnabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-text-muted font-normal mb-1.5 text-sm">
              2. Configure Deployment Identifiers
            </label>

            <div className="space-y-3">
              <div>
                <label className="block text-text-muted font-normal mb-1">
                  Namespace ID (nsId)
                </label>
                <input
                  type="text"
                  defaultValue="mig01"
                  className="w-full px-3 py-2 bg-bg-input border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-emerald-500 font-bold text-xs"
                />
              </div>

              <div>
                <label className="block text-text-muted font-normal mb-1">
                  NameSeed Prefix (Late Binding)
                </label>
                <input
                  type="text"
                  value={nameSeed}
                  onChange={(e) => onNameSeedChange(e.target.value)}
                  placeholder="e.g., prod"
                  className="w-full px-3 py-2 bg-bg-input border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-emerald-500 font-bold text-xs"
                />
              </div>

              <div className="p-3 bg-bg-input/60 border border-border-main/40 rounded-xl flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Zap className="w-4 h-4 text-emerald-500" />
                  <span className="font-bold text-text-main text-xs font-mono">
                    Prefer: respond-async
                  </span>
                </div>
                <input
                  type="checkbox"
                  defaultChecked
                  className="accent-emerald-500 w-4 h-4 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-border-main/40 pt-4 flex items-center justify-end space-x-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-bg-input hover:bg-bg-main border border-border-main text-text-main font-bold text-xs rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onLaunch}
            className="px-5 py-2 bg-gradient-to-r from-emerald-400 via-teal-400 to-teal-500 hover:from-emerald-500 hover:to-teal-600 text-slate-950 font-extrabold text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center space-x-1.5 cursor-pointer"
          >
            <Play className="w-4 h-4 text-slate-950" />
            <span>Launch Migration</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface RegisterCredentialProfileModalProps {
  isOpen: boolean;
  credProfileName: string;
  credCsp: string;
  credRegion: string;
  credAccessKey: string;
  credSecretKey: string;
  onProfileNameChange: (value: string) => void;
  onCspChange: (value: string) => void;
  onRegionChange: (value: string) => void;
  onAccessKeyChange: (value: string) => void;
  onSecretKeyChange: (value: string) => void;
  onClose: () => void;
  onSaveAndSelect: () => void;
}

export const RegisterCredentialProfileModal: React.FC<RegisterCredentialProfileModalProps> = ({
  isOpen,
  credProfileName,
  credCsp,
  credRegion,
  credAccessKey,
  credSecretKey,
  onProfileNameChange,
  onCspChange,
  onRegionChange,
  onAccessKeyChange,
  onSecretKeyChange,
  onClose,
  onSaveAndSelect,
}) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-fade-in font-sans">
      <div className="bg-bg-panel border border-border-main rounded-2xl max-w-5xl w-full p-6 sm:p-7 space-y-5 shadow-2xl overflow-hidden text-sm">
        <div className="flex items-center justify-between border-b border-border-main/40 pb-3">
          <div className="flex items-center space-x-2.5">
            <Lock className="w-5 h-5 text-emerald-500" />
            <h3 className="text-lg font-extrabold text-text-main">
              Register New CSP Credential Profile
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-bg-input hover:bg-bg-main border border-border-main flex items-center justify-center text-text-muted hover:text-text-main transition cursor-pointer font-bold text-sm"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-text-main font-bold mb-1.5">
              Credential Profile Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. aws-production-account"
              value={credProfileName}
              onChange={(e) => onProfileNameChange(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-bg-input border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-emerald-500 font-bold"
            />
          </div>

          <CspCredentialForm
            csp={credCsp}
            onCspChange={onCspChange}
            region={credRegion}
            onRegionChange={onRegionChange}
            accessKey={credAccessKey}
            onAccessKeyChange={onAccessKeyChange}
            secretKey={credSecretKey}
            onSecretKeyChange={onSecretKeyChange}
          />
        </div>

        <div className="border-t border-border-main/40 pt-4 flex items-center justify-end space-x-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-bg-input hover:bg-bg-main border border-border-main text-text-main font-bold rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSaveAndSelect}
            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center space-x-2 cursor-pointer"
          >
            <Key className="w-4 h-4" />
            <span>Save &amp; Select Profile</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface SelectSourceBucketsModalProps {
  isOpen: boolean;
  scanCsp: string;
  scanRegion: string;
  isScanning: boolean;
  scannedBucketNames: string[];
  scannedBuckets: ScannedBucketRecord[];
  selectedBucketNames: string[];
  onClose: () => void;
  onScan: () => void;
  onToggleBucketName: (name: string, checked: boolean) => void;
  onConfirmImport: () => void;
}

export const SelectSourceBucketsModal: React.FC<SelectSourceBucketsModalProps> = ({
  isOpen,
  scanCsp,
  scanRegion,
  isScanning,
  scannedBucketNames,
  scannedBuckets,
  selectedBucketNames,
  onClose,
  onScan,
  onToggleBucketName,
  onConfirmImport,
}) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-md z-50 flex items-center justify-center p-4 sm:p-6 animate-fade-in font-sans">
      <div className="bg-bg-panel border border-border-main rounded-2xl w-[94vw] max-w-[1400px] max-h-[90vh] p-6 sm:p-8 space-y-6 shadow-2xl overflow-hidden flex flex-col justify-between">
        <div className="flex items-center justify-between border-b border-border-main/40 pb-4 shrink-0">
          <div className="flex items-center space-x-3">
            <Database className="w-5.5 h-5.5 text-emerald-500" />
            <h3 className="text-lg font-extrabold text-text-main tracking-tight font-mono">
              Select Source Object Storage
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-bg-input hover:bg-bg-main border border-border-main flex items-center justify-center text-text-muted hover:text-text-main transition cursor-pointer font-bold text-base"
          >
            ✕
          </button>
        </div>

        <div className="space-y-6 flex-1 overflow-y-auto pr-1">
          <div className="p-4.5 bg-bg-input/60 border border-border-main/40 rounded-xl flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center space-x-3 text-sm">
              <span className="font-normal text-text-muted">Target Cloud Account:</span>
              <span className="font-extrabold text-text-main font-mono text-base">
                {scanCsp.toUpperCase()} ({scanRegion})
              </span>
            </div>
            <button
              type="button"
              onClick={onScan}
              disabled={isScanning}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-extrabold flex items-center space-x-2 transition cursor-pointer shadow-md"
            >
              <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
              <span>{isScanning ? 'Scanning Cloud Account...' : 'Fetch Storage List'}</span>
            </button>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between items-center border-b border-border-main/20 pb-2.5">
              <span className="text-base font-bold text-text-main flex items-center gap-2">
                <Database className="w-4.5 h-4.5 text-emerald-500" />
                <span>Discovered Storage Buckets</span>
              </span>
              <span className="text-sm font-normal text-text-muted font-mono">
                {scannedBucketNames.length} buckets found
              </span>
            </div>

            <div className="max-h-[450px] min-h-[220px] overflow-y-auto border border-border-main/40 rounded-xl p-4 bg-bg-panel space-y-3">
              {scannedBucketNames.length === 0 ? (
                <div className="p-10 text-center text-text-muted italic text-sm font-mono space-y-2">
                  <Database className="w-8 h-8 text-text-muted mx-auto opacity-50" />
                  <p>
                    No storage buckets found. Click &quot;Fetch Storage List&quot; above to scan
                    your account.
                  </p>
                </div>
              ) : (
                scannedBucketNames.map((name) => {
                  const isSelected = selectedBucketNames.includes(name);
                  const bucketData = scannedBuckets.find((b) => b.bucketName === name);
                  const displaySize = bucketData?.totalSizeBytes ?? bucketData?.sizeBytes ?? 0;
                  const displayObjects = bucketData?.objectCount ?? bucketData?.count ?? 0;
                  return (
                    <label
                      key={name}
                      className={`flex items-center justify-between p-4 rounded-xl border transition cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-500/10 border-emerald-500/50 text-text-main shadow-sm'
                          : 'bg-bg-input/40 border-border-main/30 text-text-muted hover:border-emerald-500/30'
                      }`}
                    >
                      <div className="flex items-center space-x-3.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => onToggleBucketName(name, e.target.checked)}
                          className="accent-emerald-500 w-4.5 h-4.5 cursor-pointer"
                        />
                        <span className="font-extrabold font-mono text-base text-text-main">
                          {name}
                        </span>
                      </div>

                      <div className="text-sm font-mono text-text-muted flex items-center space-x-6">
                        <span>
                          Size:{' '}
                          <strong className="font-extrabold text-text-main">
                            {formatBytes(displaySize)}
                          </strong>
                        </span>
                        <span>
                          Objects:{' '}
                          <strong className="font-extrabold text-text-main">
                            {displayObjects.toLocaleString()}
                          </strong>
                        </span>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="border-t border-border-main/40 pt-4 flex items-center justify-end space-x-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-bg-input hover:bg-bg-main border border-border-main text-text-main font-bold text-xs rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirmImport}
            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md transition flex items-center space-x-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Confirm &amp; Import Storage(s)</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface DeleteStorageJobModalProps {
  job: ObjectStorageJobCard | null;
  confirmText: string;
  onConfirmTextChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export const DeleteStorageJobModal: React.FC<DeleteStorageJobModalProps> = ({
  job,
  confirmText,
  onConfirmTextChange,
  onClose,
  onConfirm,
}) => {
  if (!job) return null;
  const isMatched = confirmText === job.name;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass-panel p-6 rounded-2xl w-full max-w-md border border-border-main animate-scale-up space-y-4">
        <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
          <h3 className="text-base font-bold text-text-main flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-red-500" />
            <span>Delete Object Storage Migration Record</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-text-muted hover:text-text-main transition p-1 hover:bg-bg-input rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <p className="text-xs text-text-muted leading-relaxed">
            Are you sure you want to remove the object storage migration record for{' '}
            <strong className="text-text-main">&quot;{job.name}&quot;</strong> (
            <span className="font-mono text-emerald-400">{job.reqId}</span>) from the Queue?
          </p>
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-400 font-mono">
            ⚠️ Note: This action only removes the UI queue request record. Physical cloud storage
            resources will NOT be deleted.
          </div>

          <div className="space-y-1.5 pt-1">
            <label className="block text-xs font-bold text-text-muted">
              To confirm deletion, type{' '}
              <span className="font-mono bg-bg-panel px-1.5 py-0.5 rounded border border-border-main/60 text-emerald-400 select-all">
                {job.name}
              </span>{' '}
              below:
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => onConfirmTextChange(e.target.value)}
              placeholder={`Type "${job.name}" to confirm`}
              className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-red-500 font-bold font-mono"
              autoFocus
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-bg-panel border border-border-main text-text-main rounded-xl text-xs font-semibold hover:bg-bg-input transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={!isMatched}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                !isMatched
                  ? 'bg-bg-panel border border-border-main text-text-muted cursor-not-allowed'
                  : 'bg-red-500 hover:bg-red-600 text-white cursor-pointer shadow-md shadow-red-500/20'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Confirm Delete</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
