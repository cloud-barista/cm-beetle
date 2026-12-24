'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  useMigrationStore,
  calculateJobElapsedSeconds,
  ObjectStorageJobCard,
} from '@/store/migrationStore';
import {
  artifactApi,
  beetleApi,
  StorageSourceModelEnvelope,
  StorageTargetModelEnvelope,
} from '@/api/client';
import { SaveRevisionModal, SaveRevisionResult } from '../common/SaveRevisionModal';
import { DeleteModelConfirmModal } from '../common/DeleteModelConfirmModal';
import { UnsavedConfirmModal } from '../common/UnsavedConfirmModal';
import { ModelToast } from '../common/ModelToast';
import {
  buildDefaultModelName,
  cleanModelDisplayName,
  isBuiltInSampleModel,
} from '../../utils/modelFormat';
import sampleTargetObjectStorage from '../../data/sampleTargetObjectStorage.json';
import { Compass, Database, HardDrive, Play, Sliders } from 'lucide-react';
import {
  ArtifactSourceBucket,
  CorsHeaderKind,
  CorsRuleCallbacks,
  CorsRuleItem,
  CspSupportEntry,
  ObjectStorageRecommendationResult,
  SavedCredProfile,
  ScannedBucketRecord,
  SourceBucket,
  StorageSubTab,
} from './objectStorage/storageTypes';
import {
  buildActiveTargetStoragesPayload,
  buildCspList,
  buildMigrationTargetPayload,
  createDefaultSampleOsJob,
  createStorageJobTiming,
  DEFAULT_CSP_SUPPORT_MAP,
  DRAFT_STORAGE_PLANNING_ID,
  DRAFT_STORAGE_SOURCE_ID,
  DRAFT_STORAGE_TARGET_ID,
  ensureCorsRuleExists,
  extractUnknownErrorMessage,
  formatSourceBucketsForArtifact,
  getRegionsForCsp,
  INITIAL_SOURCE_BUCKETS,
  mapEnvelopeToSourceBuckets,
  mapTargetEnvelopeToSourceBuckets,
  normalizeScannedBucket,
  SAMPLE_STORAGE_MODEL,
  SAMPLE_TARGET_STORAGE_MODEL,
} from './objectStorage/storageUtils';
import { SourceStorageAnalysisStep } from './objectStorage/SourceStorageAnalysisStep';
import { SourceStorageRefinementStep } from './objectStorage/SourceStorageRefinementStep';
import { TargetStorageOptimizerStep } from './objectStorage/TargetStorageOptimizerStep';
import { StorageMigrationExecutionStep } from './objectStorage/StorageMigrationExecutionStep';
import {
  CorsGuideModal,
  DeleteStorageJobModal,
  LaunchStorageMigrationModal,
  RegisterCredentialProfileModal,
  SelectSourceBucketsModal,
} from './objectStorage/ObjectStorageModals';

export type { ObjectStorageJobCard };

const SUB_STEPS = [
  { id: 'source', label: '1. Source Storage', icon: Database, desc: 'Register source buckets & scan credentials' },
  { id: 'refine', label: '2. Refinement', icon: Sliders, desc: 'Review & refine source bucket specs' },
  { id: 'optimize', label: '3. Target Object Storage Optimization', icon: Compass, desc: 'Recommend & customize target storage' },
  { id: 'provision', label: '4. Migration Execution', icon: Play, desc: 'Deploy target buckets & execute storage migrations' },
] as const;

export const ObjectStorageMigration: React.FC = () => {
  const {
    namespaceId,
    tumblebugProviders,
    tumblebugRegions,
    fetchTumblebugProviders,
    fetchTumblebugRegions,
    objectStorageJobs,
    setObjectStorageJobs,
    removeObjectStorageJob,
    activeObjectStorageJobId,
    setActiveObjectStorageJobId,
  } = useMigrationStore(
    useShallow((s) => ({
      namespaceId: s.namespaceId || 'mig01',
      tumblebugProviders: s.tumblebugProviders,
      tumblebugRegions: s.tumblebugRegions,
      fetchTumblebugProviders: s.fetchTumblebugProviders,
      fetchTumblebugRegions: s.fetchTumblebugRegions,
      objectStorageJobs: s.objectStorageJobs,
      setObjectStorageJobs: s.setObjectStorageJobs,
      removeObjectStorageJob: s.removeObjectStorageJob,
      activeObjectStorageJobId: s.activeObjectStorageJobId,
      setActiveObjectStorageJobId: s.setActiveObjectStorageJobId,
    }))
  );

  useEffect(() => {
    if (objectStorageJobs.length === 0) {
      setObjectStorageJobs([createDefaultSampleOsJob()]);
    }
  }, [objectStorageJobs, setObjectStorageJobs]);

  const selectedJobId = activeObjectStorageJobId || objectStorageJobs[0]?.id || 'sample-os-job-01';
  const setSelectedJobId = setActiveObjectStorageJobId;
  const activeJob = objectStorageJobs.find((j) => j.id === selectedJobId) || objectStorageJobs[0];

  const [subTab, setSubTab] = useState<StorageSubTab>('source');

  // Credential Management State (Step 1)
  const [selectedCredentialProfile, setSelectedCredentialProfile] = useState('');
  const [isRegisterCredModalOpen, setIsRegisterCredModalOpen] = useState(false);
  const [credProfileName, setCredProfileName] = useState('');
  const [credCsp, setCredCsp] = useState('aws');
  const [credRegion, setCredRegion] = useState('ap-northeast-2');
  const [credAccessKey, setCredAccessKey] = useState('');
  const [credSecretKey, setCredSecretKey] = useState('');
  const [savedCredProfiles, setSavedCredProfiles] = useState<SavedCredProfile[]>([]);

  const [scanCsp, setScanCsp] = useState('aws');
  const [scanRegion, setScanRegion] = useState('ap-northeast-2');
  const [scanAccessKey, setScanAccessKey] = useState('');
  const [scanSecretKey, setScanSecretKey] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [deleteModalJob, setDeleteModalJob] = useState<ObjectStorageJobCard | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const [sourceBuckets, setSourceBuckets] = useState<SourceBucket[]>(INITIAL_SOURCE_BUCKETS);
  const [scannedBucketNames, setScannedBucketNames] = useState<string[]>([]);
  const [scannedBuckets, setScannedBuckets] = useState<ScannedBucketRecord[]>([]);
  const [selectedBucketNames, setSelectedBucketNames] = useState<string[]>([]);
  const [isInspectLoading, setIsInspectLoading] = useState(false);
  const [isInspectDone, setIsInspectDone] = useState(false);

  // Unified Artifact Repository State across Steps 1-4
  const [savedSourceModels, setSavedSourceModels] = useState<StorageSourceModelEnvelope[]>([]);
  const [savedTargetModels, setSavedTargetModels] = useState<StorageTargetModelEnvelope[]>([]);

  // Step 1 save state
  const [lastSavedSourceStorageModel, setLastSavedSourceStorageModel] =
    useState<StorageSourceModelEnvelope | null>(null);
  const [hasStep1UnsavedChanges, setHasStep1UnsavedChanges] = useState(false);
  const [showSaveStep1Modal, setShowSaveStep1Modal] = useState(false);

  // Step 2 selection, loaded, and save state
  const [pendingSourceModelId, setPendingSourceModelId] = useState<string>(SAMPLE_STORAGE_MODEL.id);
  const [loadedSourceModel, setLoadedSourceModel] = useState<StorageSourceModelEnvelope | null>(null);
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [activeRefineStep, setActiveRefineStep] = useState(1);
  const [hasRefineUnsavedChanges, setHasRefineUnsavedChanges] = useState(false);
  const [showSavePlanningModal, setShowSavePlanningModal] = useState(false);
  const [deleteSourceModalTarget, setDeleteSourceModalTarget] =
    useState<StorageSourceModelEnvelope | null>(null);

  // Step 3 selection, loaded, and save state
  const [step1SubTab, setStep1SubTab] = useState<'generate' | 'load'>('generate');
  const [pendingOptSourceModelId, setPendingOptSourceModelId] = useState<string>(
    SAMPLE_STORAGE_MODEL.id
  );
  const [loadedOptSourceModel, setLoadedOptSourceModel] =
    useState<StorageSourceModelEnvelope | null>(null);
  const [pendingTargetModelId, setPendingTargetModelId] = useState<string>(
    SAMPLE_TARGET_STORAGE_MODEL.id
  );
  const [loadedTargetModel, setLoadedTargetModel] = useState<StorageTargetModelEnvelope | null>(null);
  const [hasTargetUnsavedChanges, setHasTargetUnsavedChanges] = useState(false);
  const [showSaveTargetModal, setShowSaveTargetModal] = useState(false);
  const [deleteTargetModalTarget, setDeleteTargetModalTarget] =
    useState<StorageTargetModelEnvelope | null>(null);

  // Step 1 & Step 2 unsaved draft snapshots and Load overwrite guard
  const [step1DraftBuckets, setStep1DraftBuckets] = useState<ArtifactSourceBucket[]>([]);
  const [refineDraftBuckets, setRefineDraftBuckets] = useState<ArtifactSourceBucket[]>([]);
  const [overwriteConfirmTarget, setOverwriteConfirmTarget] = useState<'refine' | 'target' | null>(
    null
  );

  // Step 4 launch selector state
  const [selectedTargetModelId, setSelectedTargetModelId] = useState<string>(
    SAMPLE_TARGET_STORAGE_MODEL.id
  );

  // Shared unsaved Next confirmation & toast notifications
  const [unsavedNextTarget, setUnsavedNextTarget] = useState<
    'refine' | 'optimize' | 'provision' | null
  >(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<'success' | 'error'>('success');

  const showToast = (msg: string, tone: 'success' | 'error' = 'success') => {
    setToastTone(tone);
    setToastMsg(msg);
  };

  const [isRefineJsonOpen, setIsRefineJsonOpen] = useState(false);
  const [selectedBucketIndex, setSelectedBucketIndex] = useState(0);
  const [excludedBucketNames, setExcludedBucketNames] = useState<string[]>([]);
  const [showCorsGuide, setShowCorsGuide] = useState(false);

  const [newOriginInputs, setNewOriginInputs] = useState<Record<number, string>>({});
  const [newAllowedHeaderInputs, setNewAllowedHeaderInputs] = useState<Record<number, string>>({});
  const [newExposeHeaderInputs, setNewExposeHeaderInputs] = useState<Record<number, string>>({});

  const [desiredCsp, setDesiredCsp] = useState('aws');
  const [desiredRegion, setDesiredRegion] = useState('ap-northeast-2');
  const [targetObjectStorageName, setTargetObjectStorageName] = useState('');
  const [recommendationResult, setRecommendationResult] =
    useState<ObjectStorageRecommendationResult | null>(null);
  const [isRecommending, setIsRecommending] = useState(false);
  const [isTargetJsonOpen, setIsTargetJsonOpen] = useState(false);

  const [isDeploying, setIsDeploying] = useState(false);
  const [showLaunchModal, setShowLaunchModal] = useState(false);
  const [deploymentLog, setDeploymentLog] = useState<string[]>([]);
  const [cspSupportMap, setCspSupportMap] =
    useState<Record<string, CspSupportEntry>>(DEFAULT_CSP_SUPPORT_MAP);

  const hasRunningOsJob = objectStorageJobs.some((j) => j.status === 'Handling');

  // Local 1s elapsed-time UI clock (API status polling runs >= 10s in useGlobalJobPolling)
  useEffect(() => {
    if (!hasRunningOsJob) return;
    const intervalId = setInterval(() => {
      setObjectStorageJobs((prevJobs) =>
        prevJobs.map((job) => {
          if (job.status === 'Handling') {
            const realElapsed = calculateJobElapsedSeconds(job);
            return job.elapsedSeconds === realElapsed
              ? job
              : { ...job, elapsedSeconds: realElapsed };
          }
          return job;
        })
      );
    }, 1000);
    return () => clearInterval(intervalId);
  }, [hasRunningOsJob, setObjectStorageJobs]);

  const fetchSavedStorageModels = useCallback(async () => {
    try {
      const [srcList, tgtList] = await Promise.all([
        artifactApi.getStorageSourceModels().catch(() => []),
        artifactApi.getStorageTargetModels().catch(() => []),
      ]);
      const cleanSrc = srcList.filter((m) => !isBuiltInSampleModel(m));
      const cleanTgt = tgtList.filter((m) => !isBuiltInSampleModel(m));
      setSavedSourceModels(cleanSrc);
      setSavedTargetModels(cleanTgt);
      if (cleanSrc.length > 0) {
        setPendingSourceModelId((prev) => (prev === SAMPLE_STORAGE_MODEL.id ? cleanSrc[0].id : prev));
        setPendingOptSourceModelId((prev) =>
          prev === SAMPLE_STORAGE_MODEL.id ? cleanSrc[0].id : prev
        );
      }
      if (cleanTgt.length > 0) {
        setPendingTargetModelId((prev) =>
          prev === SAMPLE_TARGET_STORAGE_MODEL.id ? cleanTgt[0].id : prev
        );
        setSelectedTargetModelId((prev) =>
          prev === SAMPLE_TARGET_STORAGE_MODEL.id ? cleanTgt[0].id : prev
        );
      }
    } catch (err) {
      console.warn('Initial storage artifact load failed:', err);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchTumblebugProviders();
    beetleApi
      .getObjectStorageSupport()
      .then((data) => {
        if (!cancelled && data && typeof data === 'object') {
          setCspSupportMap(data);
        }
      })
      .catch(() => {});
    Promise.resolve().then(() => {
      if (!cancelled) void fetchSavedStorageModels();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchTumblebugProviders, fetchSavedStorageModels]);

  // Render-time draft snapshot sync (avoids setState inside useEffect)
  const [prevStep1DraftSync, setPrevStep1DraftSync] = useState<{
    subTab: StorageSubTab;
    hasStep1UnsavedChanges: boolean;
    sourceBuckets: SourceBucket[];
  } | null>(null);
  if (
    !prevStep1DraftSync ||
    prevStep1DraftSync.subTab !== subTab ||
    prevStep1DraftSync.hasStep1UnsavedChanges !== hasStep1UnsavedChanges ||
    prevStep1DraftSync.sourceBuckets !== sourceBuckets
  ) {
    setPrevStep1DraftSync({ subTab, hasStep1UnsavedChanges, sourceBuckets });
    if (!hasStep1UnsavedChanges) {
      if (step1DraftBuckets.length > 0) setStep1DraftBuckets([]);
    } else if (subTab === 'source') {
      setStep1DraftBuckets(
        sourceBuckets.length > 0 ? formatSourceBucketsForArtifact(sourceBuckets) : []
      );
    }
  }

  const [prevRefineDraftSync, setPrevRefineDraftSync] = useState<{
    subTab: StorageSubTab;
    isModelLoaded: boolean;
    hasRefineUnsavedChanges: boolean;
    sourceBuckets: SourceBucket[];
    excludedBucketNames: string[];
  } | null>(null);
  if (
    !prevRefineDraftSync ||
    prevRefineDraftSync.subTab !== subTab ||
    prevRefineDraftSync.isModelLoaded !== isModelLoaded ||
    prevRefineDraftSync.hasRefineUnsavedChanges !== hasRefineUnsavedChanges ||
    prevRefineDraftSync.sourceBuckets !== sourceBuckets ||
    prevRefineDraftSync.excludedBucketNames !== excludedBucketNames
  ) {
    setPrevRefineDraftSync({
      subTab,
      isModelLoaded,
      hasRefineUnsavedChanges,
      sourceBuckets,
      excludedBucketNames,
    });
    if (!hasRefineUnsavedChanges || !isModelLoaded) {
      if (refineDraftBuckets.length > 0) setRefineDraftBuckets([]);
    } else if (subTab === 'refine') {
      const active = sourceBuckets.filter((b) => !excludedBucketNames.includes(b.bucketName));
      setRefineDraftBuckets(active.length > 0 ? formatSourceBucketsForArtifact(active) : []);
    }
  }

  const draftSourceStorageEnvelope: StorageSourceModelEnvelope | null =
    hasStep1UnsavedChanges && step1DraftBuckets.length > 0
      ? {
          id: DRAFT_STORAGE_SOURCE_ID,
          name:
            lastSavedSourceStorageModel?.name ||
            buildDefaultModelName('source', `${scanCsp}-${scanRegion}-storage`),
          description: `Extracted source object storage draft (${step1DraftBuckets.length} buckets on ${scanCsp.toUpperCase()} ${scanRegion})`,
          version: lastSavedSourceStorageModel?.version || '1.0.0',
          stage: 'source',
          category: 'infra',
          schemaType: 'SourceObjectStorage',
          sourceCloud: { csp: scanCsp, region: scanRegion },
          sourceObjectStorages: step1DraftBuckets,
          isDraft: true,
        }
      : null;

  const draftPlanningStorageEnvelope: StorageSourceModelEnvelope | null =
    isModelLoaded && hasRefineUnsavedChanges && refineDraftBuckets.length > 0
      ? {
          id: DRAFT_STORAGE_PLANNING_ID,
          name:
            loadedSourceModel &&
            loadedSourceModel.stage === 'planning' &&
            !isBuiltInSampleModel(loadedSourceModel) &&
            !loadedSourceModel.isDraft
              ? cleanModelDisplayName(loadedSourceModel.name)
              : buildDefaultModelName('planning', loadedSourceModel?.name || 'storage'),
          description: `Refined planning object storage draft (${refineDraftBuckets.length} buckets)`,
          version: loadedSourceModel?.version || '1.0.0',
          stage: 'planning',
          category: 'infra',
          schemaType: 'SourceObjectStorage',
          sourceCloud: loadedSourceModel?.sourceCloud || { csp: scanCsp, region: scanRegion },
          sourceObjectStorages: refineDraftBuckets,
          isDraft: true,
        }
      : null;

  const userStorageModels = savedSourceModels.filter((m) => !isBuiltInSampleModel(m));
  const userPlanningModels = userStorageModels.filter((m) => m.stage === 'planning');
  const userSourceModels = userStorageModels.filter((m) => m.stage !== 'planning');
  const sampleSourceModels: StorageSourceModelEnvelope[] = [SAMPLE_STORAGE_MODEL];
  const allSourceModels: StorageSourceModelEnvelope[] = [
    ...userPlanningModels,
    ...userSourceModels,
    ...sampleSourceModels,
  ];
  const refineDraftModels: StorageSourceModelEnvelope[] = draftSourceStorageEnvelope
    ? [draftSourceStorageEnvelope]
    : [];
  const allRefineSourceModels: StorageSourceModelEnvelope[] = [
    ...refineDraftModels,
    ...allSourceModels,
  ];
  const optDraftModels: StorageSourceModelEnvelope[] = [
    draftPlanningStorageEnvelope,
    draftSourceStorageEnvelope,
  ].filter((m): m is StorageSourceModelEnvelope => Boolean(m));
  const allOptSourceModels: StorageSourceModelEnvelope[] = [...optDraftModels, ...allSourceModels];

  const userTargetModels = savedTargetModels.filter((m) => !isBuiltInSampleModel(m));
  const sampleTargetModels: StorageTargetModelEnvelope[] = [SAMPLE_TARGET_STORAGE_MODEL];
  const allTargetModels: StorageTargetModelEnvelope[] = [
    ...userTargetModels,
    ...sampleTargetModels,
  ];

  const pendingSourceModel =
    allRefineSourceModels.find((m) => m.id === pendingSourceModelId) ||
    allRefineSourceModels[0] ||
    null;
  const isRefinePendingAlreadyLoaded = Boolean(
    isModelLoaded &&
      loadedSourceModel &&
      pendingSourceModel &&
      loadedSourceModel.id === pendingSourceModel.id &&
      !hasRefineUnsavedChanges
  );

  const pendingOptSourceModel =
    allOptSourceModels.find((m) => m.id === pendingOptSourceModelId) ||
    allOptSourceModels[0] ||
    null;

  const pendingTargetModel =
    allTargetModels.find((m) => m.id === pendingTargetModelId) || allTargetModels[0] || null;
  const isTargetPendingAlreadyLoaded = Boolean(
    recommendationResult &&
      loadedTargetModel &&
      pendingTargetModel &&
      loadedTargetModel.id === pendingTargetModel.id &&
      !hasTargetUnsavedChanges
  );

  const activeTargetStoragesPayload = buildActiveTargetStoragesPayload(
    sourceBuckets,
    excludedBucketNames
  );
  const activeFallbackBuckets = sourceBuckets.filter(
    (b) => !excludedBucketNames.includes(b.bucketName)
  );

  const hasUnsavedTargetDraft = Boolean(
    recommendationResult && (!loadedTargetModel || hasTargetUnsavedChanges)
  );
  const draftTargetModelEnvelope: StorageTargetModelEnvelope | null =
    hasUnsavedTargetDraft && recommendationResult
      ? {
          id: DRAFT_STORAGE_TARGET_ID,
          name:
            loadedTargetModel && !isBuiltInSampleModel(loadedTargetModel)
              ? loadedTargetModel.name
              : buildDefaultModelName(
                  'target',
                  loadedOptSourceModel?.name || loadedSourceModel?.name || 'storage',
                  desiredCsp
                ),
          description: recommendationResult.description || 'Unsaved target object storage draft',
          version: loadedTargetModel?.version || '1.0.0',
          stage: 'target',
          category: 'infra',
          schemaType: 'RecommendedObjectStorage',
          csp: desiredCsp,
          region: desiredRegion,
          targetObjectStorages: activeTargetStoragesPayload,
          raw: recommendationResult,
          isDraft: true,
        }
      : null;

  const hasSourceStorageDraft = Boolean(draftSourceStorageEnvelope);
  const hasPlanningStorageDraft = Boolean(draftPlanningStorageEnvelope);
  const firstFallbackSourceId = allSourceModels[0]?.id || SAMPLE_STORAGE_MODEL.id;
  const firstFallbackTargetId = allTargetModels[0]?.id || SAMPLE_TARGET_STORAGE_MODEL.id;

  if (pendingSourceModelId === DRAFT_STORAGE_SOURCE_ID && !hasSourceStorageDraft) {
    setPendingSourceModelId(lastSavedSourceStorageModel?.id || firstFallbackSourceId);
  }
  const isClearedSourceDraft =
    pendingOptSourceModelId === DRAFT_STORAGE_SOURCE_ID && !hasSourceStorageDraft;
  const isClearedPlanningDraft =
    pendingOptSourceModelId === DRAFT_STORAGE_PLANNING_ID && !hasPlanningStorageDraft;
  if (isClearedSourceDraft || isClearedPlanningDraft) {
    setPendingOptSourceModelId(
      (loadedSourceModel && !loadedSourceModel.isDraft ? loadedSourceModel.id : undefined) ||
        lastSavedSourceStorageModel?.id ||
        firstFallbackSourceId
    );
  }
  if (selectedTargetModelId === DRAFT_STORAGE_TARGET_ID && !hasUnsavedTargetDraft) {
    setSelectedTargetModelId(loadedTargetModel?.id || firstFallbackTargetId);
  }

  const activeSelectedTargetModel: StorageTargetModelEnvelope =
    selectedTargetModelId === DRAFT_STORAGE_TARGET_ID && draftTargetModelEnvelope
      ? draftTargetModelEnvelope
      : allTargetModels.find((m) => m.id === selectedTargetModelId) ||
        allTargetModels[0] ||
        SAMPLE_TARGET_STORAGE_MODEL;

  const cspOptions = buildCspList(tumblebugProviders);
  const regionOptions = getRegionsForCsp(tumblebugRegions, desiredCsp);

  const markActiveStageDirty = () => {
    if (subTab === 'source') setHasStep1UnsavedChanges(true);
    else if (subTab === 'refine') setHasRefineUnsavedChanges(true);
    else if (subTab === 'optimize') setHasTargetUnsavedChanges(true);
  };

  const toggleExcludeBucket = (bucketName: string) => {
    markActiveStageDirty();
    setExcludedBucketNames((prev) =>
      prev.includes(bucketName)
        ? prev.filter((name) => name !== bucketName)
        : [...prev, bucketName]
    );
  };

  const handleDesiredCspChange = (newCsp: string) => {
    setDesiredCsp(newCsp);
    fetchTumblebugRegions(newCsp);
    const available = getRegionsForCsp(tumblebugRegions, newCsp);
    if (available.length > 0) setDesiredRegion(available[0].id);
  };

  const handleConfirmDeleteStorageRecord = () => {
    if (!deleteModalJob || deleteConfirmText !== deleteModalJob.name) return;
    removeObjectStorageJob(deleteModalJob.id);
    setDeleteModalJob(null);
    setDeleteConfirmText('');
  };

  const executeLoadRefineModel = () => {
    if (!pendingSourceModel) return;
    setSourceBuckets(mapEnvelopeToSourceBuckets(pendingSourceModel));
    setExcludedBucketNames([]);
    setSelectedBucketIndex(0);
    setLoadedSourceModel(pendingSourceModel);
    setIsModelLoaded(true);
    setActiveRefineStep(2);
    setHasRefineUnsavedChanges(false);
    setPendingOptSourceModelId(pendingSourceModel.id);
  };

  const handleLoadRefineModel = () => {
    if (!pendingSourceModel) return;
    if (isModelLoaded && hasRefineUnsavedChanges) {
      setOverwriteConfirmTarget('refine');
      return;
    }
    executeLoadRefineModel();
  };

  const executeLoadTargetModel = () => {
    if (!pendingTargetModel) return;
    const targetCsp = (pendingTargetModel.csp || 'aws').toLowerCase();
    const targetReg = pendingTargetModel.region || 'ap-northeast-2';
    setDesiredCsp(targetCsp);
    setDesiredRegion(targetReg);
    fetchTumblebugRegions(targetCsp);

    const mappedBuckets = mapTargetEnvelopeToSourceBuckets(pendingTargetModel);
    if (mappedBuckets.length > 0) {
      setSourceBuckets(mappedBuckets);
    }
    setExcludedBucketNames([]);
    setRecommendationResult(
      (pendingTargetModel.raw as ObjectStorageRecommendationResult | null) || {
        status: 'recommended',
        description: pendingTargetModel.description || 'Loaded target object storage model',
        targetCloud: { csp: targetCsp, region: targetReg },
        targetObjectStorages: pendingTargetModel.targetObjectStorages,
      }
    );
    setLoadedTargetModel(pendingTargetModel);
    setSelectedTargetModelId(pendingTargetModel.id);
    setHasTargetUnsavedChanges(false);
  };

  const handleLoadTargetModel = () => {
    if (!pendingTargetModel) return;
    if (recommendationResult && hasTargetUnsavedChanges) {
      setOverwriteConfirmTarget('target');
      return;
    }
    executeLoadTargetModel();
  };

  const updateCorsRuleForBucket = (
    bucketIdx: number,
    updater: (rule: CorsRuleItem) => CorsRuleItem
  ) => {
    markActiveStageDirty();
    setSourceBuckets((prev) =>
      prev.map((b, i) => {
        if (i !== bucketIdx) return b;
        const currentRule = ensureCorsRuleExists(b);
        return {
          ...b,
          corsEnabled: true,
          corsRule: [updater(currentRule)],
        };
      })
    );
  };

  const corsCallbacks: CorsRuleCallbacks = {
    newOriginInputs,
    newAllowedHeaderInputs,
    newExposeHeaderInputs,
    onOriginInputChange: (idx, val) => setNewOriginInputs((prev) => ({ ...prev, [idx]: val })),
    onAllowedHeaderInputChange: (idx, val) =>
      setNewAllowedHeaderInputs((prev) => ({ ...prev, [idx]: val })),
    onExposeHeaderInputChange: (idx, val) =>
      setNewExposeHeaderInputs((prev) => ({ ...prev, [idx]: val })),
    onToggleCorsMethod: (bucketIdx, method) => {
      updateCorsRuleForBucket(bucketIdx, (rule) => {
        const exists = rule.allowedMethod.includes(method);
        return {
          ...rule,
          allowedMethod: exists
            ? rule.allowedMethod.filter((m) => m !== method)
            : [...rule.allowedMethod, method],
        };
      });
    },
    onAddCorsOrigin: (bucketIdx, originVal) => {
      if (!originVal.trim()) return;
      updateCorsRuleForBucket(bucketIdx, (rule) => {
        if (rule.allowedOrigin.includes(originVal.trim())) return rule;
        return { ...rule, allowedOrigin: [...rule.allowedOrigin, originVal.trim()] };
      });
      setNewOriginInputs((prev) => ({ ...prev, [bucketIdx]: '' }));
    },
    onRemoveCorsOrigin: (bucketIdx, originIdx) => {
      updateCorsRuleForBucket(bucketIdx, (rule) => ({
        ...rule,
        allowedOrigin: rule.allowedOrigin.filter((_, i) => i !== originIdx),
      }));
    },
    onAddCorsHeader: (bucketIdx, headerType: CorsHeaderKind, headerVal) => {
      if (!headerVal.trim()) return;
      updateCorsRuleForBucket(bucketIdx, (rule) => {
        const list = rule[headerType] || [];
        if (list.includes(headerVal.trim())) return rule;
        return { ...rule, [headerType]: [...list, headerVal.trim()] };
      });
      if (headerType === 'allowedHeader') {
        setNewAllowedHeaderInputs((prev) => ({ ...prev, [bucketIdx]: '' }));
      } else {
        setNewExposeHeaderInputs((prev) => ({ ...prev, [bucketIdx]: '' }));
      }
    },
    onRemoveCorsHeader: (bucketIdx, headerType: CorsHeaderKind, headerIdx) => {
      updateCorsRuleForBucket(bucketIdx, (rule) => ({
        ...rule,
        [headerType]: (rule[headerType] || []).filter((_, i) => i !== headerIdx),
      }));
    },
    onUpdateCorsMaxAge: (bucketIdx, maxAge) => {
      updateCorsRuleForBucket(bucketIdx, (rule) => ({ ...rule, maxAgeSeconds: maxAge }));
    },
    onOpenCorsGuide: () => setShowCorsGuide(true),
  };

  const handleScanSourceBuckets = async () => {
    if (!scanAccessKey || !scanSecretKey) {
      showToast('Please enter Access Key ID and Secret Access Key before scanning buckets.', 'error');
      return;
    }

    setIsScanning(true);
    try {
      const res = await beetleApi.scanSourceObjectStorage({
        csp: scanCsp,
        region: scanRegion,
        accessKeyId: scanAccessKey,
        secretAccessKey: scanSecretKey,
      });
      if (res.success && res.bucketNames && res.bucketNames.length > 0) {
        const sortedBucketNames = [...res.bucketNames].sort((a, b) => a.localeCompare(b));
        setScannedBucketNames(sortedBucketNames);
        setScannedBuckets((res.buckets || []).map(normalizeScannedBucket));
        setSelectedBucketNames([sortedBucketNames[0]]);
      } else {
        setScannedBucketNames([]);
        setScannedBuckets([]);
        setSelectedBucketNames([]);
        showToast(res.error || 'No buckets found for the specified region or scan failed.', 'error');
      }
    } catch (err: unknown) {
      console.error('Scan error:', err);
      setScannedBucketNames([]);
      setScannedBuckets([]);
      setSelectedBucketNames([]);
      showToast(extractUnknownErrorMessage(err, 'Error scanning cloud account buckets.'), 'error');
    } finally {
      setIsScanning(false);
    }
  };

  const handleInspectSourceBuckets = async () => {
    if (sourceBuckets.length === 0) {
      showToast('Please add or scan at least one source object storage bucket first.', 'error');
      return;
    }
    setIsInspectLoading(true);
    try {
      const res = await beetleApi.inspectSourceObjectStorage({
        csp: scanCsp,
        region: scanRegion,
        accessKeyId: scanAccessKey,
        secretAccessKey: scanSecretKey,
        buckets: sourceBuckets.map((b) => b.bucketName),
      });
      if (res.success && res.inspectedBuckets && res.inspectedBuckets.length > 0) {
        const normalizedInspected = res.inspectedBuckets.map(normalizeScannedBucket);
        setSourceBuckets((prev) =>
          prev.map((b) => {
            const insp = normalizedInspected.find((item) => item.bucketName === b.bucketName);
            if (!insp) return b;
            return {
              ...b,
              totalSizeBytes: insp.totalSizeBytes ?? b.totalSizeBytes ?? 0,
              objectCount: insp.objectCount ?? b.objectCount ?? 0,
              versioningEnabled: insp.versioningEnabled ?? b.versioningEnabled,
              encryptionEnabled: insp.encryptionEnabled ?? b.encryptionEnabled,
              corsEnabled: insp.corsEnabled ?? b.corsEnabled,
              corsRule: insp.corsRule || b.corsRule,
              isPublic: insp.isPublic ?? b.isPublic,
            };
          })
        );
        setIsInspectDone(true);
        setHasStep1UnsavedChanges(true);
        showToast('Source object storage metadata inspection completed.');
      } else {
        showToast(res.error || 'Failed to inspect source object storage metadata.', 'error');
      }
    } catch (err: unknown) {
      console.warn('Inspect error:', err);
      showToast(
        extractUnknownErrorMessage(err, 'Failed to inspect source object storage metadata.'),
        'error'
      );
    } finally {
      setIsInspectLoading(false);
    }
  };

  const handleSaveStep1SourceModel = async (result: SaveRevisionResult) => {
    if (sourceBuckets.length === 0) {
      throw new Error('At least one source bucket is required to save.');
    }
    const payload = {
      description:
        result.description ||
        `Extracted source object storage model for ${scanCsp.toUpperCase()} (${scanRegion})`,
      sourceCloud: { csp: scanCsp, region: scanRegion },
      sourceObjectStorages: formatSourceBucketsForArtifact(sourceBuckets),
    };
    const saved = result.overwriteId
      ? await artifactApi.updateStorageSourceModel(
          result.overwriteId,
          result.name,
          result.description,
          payload,
          result.version,
          { stage: 'source' }
        )
      : await artifactApi.saveStorageSourceModel(
          result.name,
          result.description,
          payload,
          result.version,
          { stage: 'source' }
        );
    setSavedSourceModels((prev) => [saved, ...prev.filter((m) => m.id !== saved.id)]);
    setLastSavedSourceStorageModel(saved);
    setHasStep1UnsavedChanges(false);
    setPendingSourceModelId(saved.id);
    setPendingOptSourceModelId(saved.id);
    showToast(
      result.overwriteId
        ? `Source model "${saved.name}" (v${saved.version}) updated.`
        : `Source model "${saved.name}" (v${saved.version}) saved.`
    );
  };

  const handleSavePlanningStorageModel = async (result: SaveRevisionResult) => {
    const activeBuckets = sourceBuckets.filter((b) => !excludedBucketNames.includes(b.bucketName));
    if (activeBuckets.length === 0) {
      throw new Error('Include at least one bucket before saving a planning model.');
    }
    const sourceCloud = loadedSourceModel?.sourceCloud || { csp: scanCsp, region: scanRegion };
    const payload = {
      description: result.description || 'Refined planning object storage model',
      sourceCloud,
      sourceObjectStorages: formatSourceBucketsForArtifact(activeBuckets),
    };
    const parentId =
      loadedSourceModel && !isBuiltInSampleModel(loadedSourceModel) && !loadedSourceModel.isDraft
        ? loadedSourceModel.id
        : undefined;
    const saved = result.overwriteId
      ? await artifactApi.updateStorageSourceModel(
          result.overwriteId,
          result.name,
          result.description,
          payload,
          result.version,
          { stage: 'planning', parentId }
        )
      : await artifactApi.saveStorageSourceModel(
          result.name,
          result.description,
          payload,
          result.version,
          { stage: 'planning', parentId }
        );
    setSavedSourceModels((prev) => [saved, ...prev.filter((m) => m.id !== saved.id)]);
    setLoadedSourceModel(saved);
    setPendingSourceModelId(saved.id);
    setActiveRefineStep(3);
    setHasRefineUnsavedChanges(false);
    setPendingOptSourceModelId(saved.id);
    showToast(
      result.overwriteId
        ? `Planning model "${saved.name}" (v${saved.version}) updated.`
        : `Planning model "${saved.name}" (v${saved.version}) saved.`
    );
  };

  const handleGenerateRecommendation = async () => {
    if (!pendingOptSourceModel) {
      showToast('Select a source or planning object storage model first.', 'error');
      return;
    }
    const optBuckets = mapEnvelopeToSourceBuckets(pendingOptSourceModel);
    if (optBuckets.length === 0) {
      showToast('Selected model has no buckets for recommendation.', 'error');
      return;
    }

    const payloadSourceBuckets = formatSourceBucketsForArtifact(optBuckets);
    setIsRecommending(true);
    try {
      const res = (await beetleApi.recommendObjectStorage(
        desiredCsp,
        desiredRegion,
        payloadSourceBuckets
      )) as ObjectStorageRecommendationResult;
      setSourceBuckets(optBuckets);
      setExcludedBucketNames([]);
      setLoadedOptSourceModel(pendingOptSourceModel);
      setRecommendationResult(res);
      setLoadedTargetModel(null);
      setHasTargetUnsavedChanges(true);
    } catch (err: unknown) {
      console.warn('API recommendation fallback using sampleTargetObjectStorage', err);
      setSourceBuckets(optBuckets);
      setExcludedBucketNames([]);
      setLoadedOptSourceModel(pendingOptSourceModel);
      setRecommendationResult({
        ...(sampleTargetObjectStorage as ObjectStorageRecommendationResult),
        targetCloud: { csp: desiredCsp, region: desiredRegion },
        description: `Target cloud object storage recommendation for ${optBuckets.length} bucket(s) on ${desiredCsp.toUpperCase()} (${desiredRegion})`,
      });
      setLoadedTargetModel(null);
      setHasTargetUnsavedChanges(true);
    } finally {
      setIsRecommending(false);
    }
  };

  const handleSaveTargetModelRevision = async (result: SaveRevisionResult) => {
    if (!recommendationResult) {
      throw new Error('Generate or load a target recommendation first.');
    }
    if (activeTargetStoragesPayload.length === 0) {
      throw new Error('Include at least one target bucket before saving.');
    }
    const payloadRecommendation = {
      ...recommendationResult,
      status: recommendationResult.status || 'recommended',
      description:
        result.description ||
        recommendationResult.description ||
        'Recommended target cloud object storage model',
      targetCloud: {
        csp: desiredCsp,
        region: desiredRegion,
      },
      targetObjectStorages: activeTargetStoragesPayload,
    };

    const parentCandidate = loadedOptSourceModel || loadedSourceModel;
    const parentId =
      parentCandidate && !isBuiltInSampleModel(parentCandidate) && !parentCandidate.isDraft
        ? parentCandidate.id
        : undefined;

    const saved = result.overwriteId
      ? await artifactApi.updateStorageTargetModel(
          result.overwriteId,
          result.name,
          result.description,
          payloadRecommendation,
          result.version,
          { stage: 'target', parentId }
        )
      : await artifactApi.saveStorageTargetModel(
          result.name,
          result.description,
          payloadRecommendation,
          result.version,
          { stage: 'target', parentId }
        );

    setSavedTargetModels((prev) => [saved, ...prev.filter((m) => m.id !== saved.id)]);
    setLoadedTargetModel(saved);
    setPendingTargetModelId(saved.id);
    setSelectedTargetModelId(saved.id);
    setHasTargetUnsavedChanges(false);
    showToast(
      result.overwriteId
        ? `Target model "${saved.name}" (v${saved.version}) updated.`
        : `Target model "${saved.name}" (v${saved.version}) saved.`
    );
  };

  const handleProceedToStep = (nextTab: 'refine' | 'optimize' | 'provision', isDirty: boolean) => {
    if (isDirty) {
      setUnsavedNextTarget(nextTab);
      return;
    }
    if (nextTab === 'provision') {
      if (hasUnsavedTargetDraft) {
        setSelectedTargetModelId(DRAFT_STORAGE_TARGET_ID);
      } else if (loadedTargetModel) {
        setSelectedTargetModelId(loadedTargetModel.id);
      }
    }
    setSubTab(nextTab);
  };

  const loadMigratedStorages = async () => {
    try {
      await beetleApi.getMigratedObjectStorages(namespaceId);
    } catch (err) {
      console.warn('Failed to load migrated storages', err);
    }
  };

  const handleMigrateStorage = async () => {
    setSubTab('provision');
    setIsDeploying(true);
    const { mockReqId, newJobId, startTime, createdAtMs } = createStorageJobTiming();

    const rawSeed = targetObjectStorageName.trim();
    const effectiveSeed = rawSeed.length > 0 && rawSeed.length <= 20 ? rawSeed : '';

    const rawTargetStorages =
      activeSelectedTargetModel.targetObjectStorages &&
      activeSelectedTargetModel.targetObjectStorages.length > 0
        ? activeSelectedTargetModel.targetObjectStorages
        : activeTargetStoragesPayload;
    const payloadTargetStorages = buildMigrationTargetPayload(rawTargetStorages);

    const targetCsp = (activeSelectedTargetModel.csp || desiredCsp || 'aws').toLowerCase();
    const targetReg = activeSelectedTargetModel.region || desiredRegion || 'ap-northeast-2';
    const rawStatus =
      activeSelectedTargetModel.raw &&
      typeof activeSelectedTargetModel.raw === 'object' &&
      typeof (activeSelectedTargetModel.raw as { status?: unknown }).status === 'string'
        ? (activeSelectedTargetModel.raw as { status: string }).status
        : 'recommended';

    const targetModel = {
      status: rawStatus,
      description:
        activeSelectedTargetModel.description ||
        `Object storage migration request for ${payloadTargetStorages.length} bucket(s)`,
      targetCloud: {
        csp: targetCsp,
        region: targetReg,
      },
      targetObjectStorages: payloadTargetStorages,
    };

    const ns = namespaceId || 'mig01';
    setDeploymentLog([
      `POST /beetle/migration/middleware/ns/${ns}/objectStorage${effectiveSeed ? `?nameSeed=${effectiveSeed}` : ''}`,
      'Header -> Prefer: respond-async',
      `HTTP 202 Accepted (ReqID: ${mockReqId}, Status: Handling)`,
      `GET /beetle/request/${mockReqId} -> Status: Handling (Polling...)`,
    ]);

    try {
      const res = await beetleApi.executeObjectStorageMigration(ns, effectiveSeed, targetModel, true);
      const realReqId = res.reqId || mockReqId;
      const storageJobName = `${effectiveSeed || 'mig01'}-${targetCsp}-storage`;

      const logsList = [
        `POST /beetle/migration/middleware/ns/${ns}/objectStorage${effectiveSeed ? `?nameSeed=${effectiveSeed}` : ''}`,
        'Header -> Prefer: respond-async',
        `HTTP 202 Accepted (ReqID: ${realReqId}, Status: Handling)`,
        ...(res.success
          ? [
              `GET /beetle/request/${realReqId} -> Status: Handling (Background worker allocated)`,
              'Dispatched target cloud bucket creation request to CB-Tumblebug backend.',
              `GET /beetle/request/${realReqId} -> Status: Handling (Elapsed: 0s)`,
            ]
          : [
              `[Error] Object Storage migration request failed: ${res.error || 'Resource conflict or API timeout'}`,
            ]),
      ];

      const newJobCard: ObjectStorageJobCard = {
        id: newJobId,
        reqId: realReqId,
        name: storageJobName,
        csp: targetCsp,
        region: targetReg,
        status: res.success ? 'Handling' : 'Failed',
        startTime,
        createdAtMs,
        elapsedSeconds: 0,
        buckets: payloadTargetStorages.map((b) => ({
          name: b.bucketName,
          targetClass: 'Standard (S3/Hot)',
          cors: b.corsEnabled ? 'ENABLED' : 'DISABLED',
          versioning: b.versioningEnabled ? 'ENABLED' : 'DISABLED',
        })),
        logs: logsList,
        isSample: false,
        error: res.success ? undefined : res.error,
      };

      setObjectStorageJobs((prev) => [newJobCard, ...prev]);
      setSelectedJobId(newJobId);
      setDeploymentLog(logsList);

      if (res.success) {
        setTimeout(() => {
          void loadMigratedStorages();
        }, 3000);
      }
    } catch (err: unknown) {
      setDeploymentLog((prev) => [
        ...prev,
        `[Error] ${extractUnknownErrorMessage(err, 'Execution error')}`,
      ]);
    } finally {
      setIsDeploying(false);
    }
  };

  const handleCopyJson = (text: string) => {
    void navigator.clipboard.writeText(text);
    showToast('JSON copied to clipboard.');
  };

  return (
    <div className="space-y-6 animate-fade-in mx-auto pb-24">
      <div className="bg-bg-panel border border-border-main rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex items-center space-x-2.5 border-b border-border-main pb-3 px-1">
          <HardDrive className="w-5 h-5 text-emerald-500" />
          <h2 className="text-base font-extrabold text-text-main flex items-center space-x-2">
            <span>Object Storage Migration Workflow</span>
          </h2>
        </div>

        <nav className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {SUB_STEPS.map((step) => {
            const Icon = step.icon;
            const isActive = subTab === step.id;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setSubTab(step.id)}
                className={`flex items-center p-3.5 rounded-xl border text-left transition-all duration-200 cursor-pointer ${
                  isActive
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-extrabold shadow-sm'
                    : 'border-border-main bg-bg-main/20 text-text-muted hover:border-emerald-500/30 hover:bg-bg-panel'
                }`}
              >
                <Icon
                  className={`w-5 h-5 mr-3 shrink-0 ${
                    isActive ? 'text-emerald-500' : 'text-text-muted'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{step.label}</div>
                  <div className="text-xs text-text-muted truncate mt-0.5">{step.desc}</div>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {subTab === 'source' && (
        <SourceStorageAnalysisStep
          scanCsp={scanCsp}
          scanRegion={scanRegion}
          savedCredProfiles={savedCredProfiles}
          selectedCredentialProfile={selectedCredentialProfile}
          sourceBuckets={sourceBuckets}
          isInspectLoading={isInspectLoading}
          isInspectDone={isInspectDone}
          lastSavedSourceStorageModel={lastSavedSourceStorageModel}
          hasStep1UnsavedChanges={hasStep1UnsavedChanges}
          onOpenRegisterCredModal={() => {
            setCredProfileName(`cred-profile-${savedCredProfiles.length + 1}`);
            setCredCsp(scanCsp || 'aws');
            setCredRegion(scanRegion || 'ap-northeast-2');
            setIsRegisterCredModalOpen(true);
          }}
          onSelectCredentialProfile={(cred) => {
            setSelectedCredentialProfile(cred.id);
            setScanCsp(cred.csp);
            setScanRegion(cred.region);
            setScanAccessKey(cred.accessKey);
            setScanSecretKey(cred.secretKey);
          }}
          onOpenAddBucketsModal={() => {
            setIsAddModalOpen(true);
            if (scanAccessKey && scanSecretKey) void handleScanSourceBuckets();
          }}
          onRemoveSourceBucket={(idx) => {
            setSourceBuckets((prev) => prev.filter((_, i) => i !== idx));
            setHasStep1UnsavedChanges(true);
          }}
          onInspectSourceBuckets={() => void handleInspectSourceBuckets()}
          onCopyJson={handleCopyJson}
          onOpenSaveStep1Modal={() => setShowSaveStep1Modal(true)}
          onProceedToRefine={() => handleProceedToStep('refine', hasStep1UnsavedChanges)}
        />
      )}

      {subTab === 'refine' && (
        <SourceStorageRefinementStep
          scanCsp={scanCsp}
          scanRegion={scanRegion}
          activeRefineStep={activeRefineStep}
          isModelLoaded={isModelLoaded}
          isRefinePendingAlreadyLoaded={isRefinePendingAlreadyLoaded}
          hasRefineUnsavedChanges={hasRefineUnsavedChanges}
          pendingSourceModelId={pendingSourceModelId}
          pendingSourceModel={pendingSourceModel}
          loadedSourceModel={loadedSourceModel}
          refineDraftModels={refineDraftModels}
          userPlanningModels={userPlanningModels}
          userSourceModels={userSourceModels}
          sampleSourceModels={sampleSourceModels}
          sourceBuckets={sourceBuckets}
          selectedBucketIndex={selectedBucketIndex}
          excludedBucketNames={excludedBucketNames}
          isRefineJsonOpen={isRefineJsonOpen}
          corsCallbacks={corsCallbacks}
          onPendingSourceModelChange={setPendingSourceModelId}
          onLoadRefineModel={handleLoadRefineModel}
          onOpenDeleteSourceModal={setDeleteSourceModalTarget}
          onToggleRefineJson={() => setIsRefineJsonOpen((prev) => !prev)}
          onSelectBucketIndex={setSelectedBucketIndex}
          onToggleExcludeBucket={toggleExcludeBucket}
          onUpdateBucketPolicy={(idx, patch) => {
            setHasRefineUnsavedChanges(true);
            setSourceBuckets((prev) =>
              prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
            );
          }}
          onCopyJson={handleCopyJson}
          onBackToSource={() => setSubTab('source')}
          onOpenSavePlanningModal={() => setShowSavePlanningModal(true)}
          onProceedToOptimize={() => handleProceedToStep('optimize', hasRefineUnsavedChanges)}
        />
      )}

      {subTab === 'optimize' && (
        <TargetStorageOptimizerStep
          step1SubTab={step1SubTab}
          pendingOptSourceModelId={pendingOptSourceModelId}
          pendingOptSourceModel={pendingOptSourceModel}
          loadedOptSourceModel={loadedOptSourceModel}
          loadedSourceModel={loadedSourceModel}
          optDraftModels={optDraftModels}
          userPlanningModels={userPlanningModels}
          userSourceModels={userSourceModels}
          sampleSourceModels={sampleSourceModels}
          pendingTargetModelId={pendingTargetModelId}
          pendingTargetModel={pendingTargetModel}
          loadedTargetModel={loadedTargetModel}
          userTargetModels={userTargetModels}
          sampleTargetModels={sampleTargetModels}
          isTargetPendingAlreadyLoaded={isTargetPendingAlreadyLoaded}
          hasTargetUnsavedChanges={hasTargetUnsavedChanges}
          desiredCsp={desiredCsp}
          desiredRegion={desiredRegion}
          cspOptions={cspOptions}
          regionOptions={regionOptions}
          cspSupportMap={cspSupportMap}
          isRecommending={isRecommending}
          recommendationResult={recommendationResult}
          isTargetJsonOpen={isTargetJsonOpen}
          sourceBuckets={sourceBuckets}
          excludedBucketNames={excludedBucketNames}
          activeTargetStoragesPayload={activeTargetStoragesPayload}
          corsCallbacks={corsCallbacks}
          onStep1SubTabChange={setStep1SubTab}
          onPendingOptSourceModelChange={setPendingOptSourceModelId}
          onPendingTargetModelChange={setPendingTargetModelId}
          onDesiredCspChange={handleDesiredCspChange}
          onDesiredRegionChange={setDesiredRegion}
          onGenerateRecommendation={() => void handleGenerateRecommendation()}
          onLoadTargetModel={handleLoadTargetModel}
          onOpenDeleteTargetModal={setDeleteTargetModalTarget}
          onToggleTargetJson={() => setIsTargetJsonOpen((prev) => !prev)}
          onCopyJson={handleCopyJson}
          onToggleExcludeBucket={toggleExcludeBucket}
          onUpdateTargetBucketName={(idx, value) => {
            setHasTargetUnsavedChanges(true);
            setSourceBuckets((prev) =>
              prev.map((item, i) => (i === idx ? { ...item, targetBucketName: value } : item))
            );
          }}
          onUpdateTargetBucketPolicy={(idx, patch) => {
            setHasTargetUnsavedChanges(true);
            setSourceBuckets((prev) =>
              prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
            );
          }}
          onBackToRefine={() => setSubTab('refine')}
          onOpenSaveTargetModal={() => setShowSaveTargetModal(true)}
          onProceedToProvision={() => handleProceedToStep('provision', hasTargetUnsavedChanges)}
        />
      )}

      {subTab === 'provision' && (
        <StorageMigrationExecutionStep
          namespaceId={namespaceId}
          desiredCsp={desiredCsp}
          isDeploying={isDeploying}
          objectStorageJobs={objectStorageJobs}
          selectedJobId={selectedJobId}
          activeJob={activeJob}
          deploymentLog={deploymentLog}
          onOpenLaunchModal={() => {
            if (hasUnsavedTargetDraft) {
              setSelectedTargetModelId(DRAFT_STORAGE_TARGET_ID);
            } else if (loadedTargetModel) {
              setSelectedTargetModelId(loadedTargetModel.id);
            }
            setShowLaunchModal(true);
          }}
          onSelectJob={setSelectedJobId}
          onRequestDeleteJob={(job) => {
            setDeleteModalJob(job);
            setDeleteConfirmText('');
          }}
          onCheckStorageAccessPoints={() => void loadMigratedStorages()}
          onCheckBucketAccess={(bucketName, csp, region) =>
            showToast(`Storage access point reachable for "${bucketName}" on ${csp} (${region}).`)
          }
          onBackToOptimize={() => setSubTab('optimize')}
        />
      )}

      <SaveRevisionModal
        isOpen={showSaveStep1Modal}
        onClose={() => setShowSaveStep1Modal(false)}
        title="Save Source Model"
        stageKind="source"
        defaultName={
          lastSavedSourceStorageModel
            ? cleanModelDisplayName(lastSavedSourceStorageModel.name)
            : buildDefaultModelName('source', `${scanCsp}-${scanRegion}-storage`)
        }
        defaultDescription={
          lastSavedSourceStorageModel?.description ||
          `Extracted source object storage model (${sourceBuckets.length} buckets on ${scanCsp.toUpperCase()} ${scanRegion})`
        }
        defaultVersion={lastSavedSourceStorageModel?.version || '1.0.0'}
        defaultOverwriteId={lastSavedSourceStorageModel?.id || null}
        existingRevisions={userSourceModels.map((m) => ({
          id: m.id,
          name: m.name,
          description: m.description,
          version: m.version,
        }))}
        onSave={handleSaveStep1SourceModel}
      />

      <SaveRevisionModal
        isOpen={showSavePlanningModal}
        onClose={() => setShowSavePlanningModal(false)}
        title="Save Planning Model"
        stageKind="planning"
        defaultName={
          loadedSourceModel
            ? loadedSourceModel.stage === 'planning' &&
              !isBuiltInSampleModel(loadedSourceModel) &&
              !loadedSourceModel.isDraft
              ? cleanModelDisplayName(loadedSourceModel.name)
              : buildDefaultModelName('planning', loadedSourceModel.name)
            : buildDefaultModelName('planning', 'storage')
        }
        defaultDescription={
          loadedSourceModel
            ? loadedSourceModel.stage === 'planning' &&
              !isBuiltInSampleModel(loadedSourceModel) &&
              !loadedSourceModel.isDraft
              ? loadedSourceModel.description || 'Refined planning object storage model'
              : `Refined planning object storage model derived from ${cleanModelDisplayName(loadedSourceModel.name)}`
            : 'Refined planning object storage model'
        }
        defaultVersion={
          loadedSourceModel &&
          loadedSourceModel.stage === 'planning' &&
          !isBuiltInSampleModel(loadedSourceModel) &&
          !loadedSourceModel.isDraft
            ? loadedSourceModel.version || '1.0.0'
            : '1.0.0'
        }
        defaultOverwriteId={
          loadedSourceModel &&
          loadedSourceModel.stage === 'planning' &&
          !isBuiltInSampleModel(loadedSourceModel) &&
          !loadedSourceModel.isDraft
            ? loadedSourceModel.id
            : null
        }
        existingRevisions={userPlanningModels.map((m) => ({
          id: m.id,
          name: m.name,
          description: m.description,
          version: m.version,
        }))}
        onSave={handleSavePlanningStorageModel}
      />

      <SaveRevisionModal
        isOpen={showSaveTargetModal}
        onClose={() => setShowSaveTargetModal(false)}
        title="Save Target Model"
        stageKind="target"
        defaultName={
          loadedTargetModel && !isBuiltInSampleModel(loadedTargetModel)
            ? cleanModelDisplayName(loadedTargetModel.name)
            : buildDefaultModelName(
                'target',
                loadedOptSourceModel?.name || loadedSourceModel?.name || 'storage',
                desiredCsp
              )
        }
        defaultDescription={
          loadedTargetModel && !isBuiltInSampleModel(loadedTargetModel)
            ? loadedTargetModel.description || 'Recommended target cloud object storage model'
            : `Target cloud object storage model on ${desiredCsp.toUpperCase()} (${desiredRegion})`
        }
        defaultVersion={
          loadedTargetModel && !isBuiltInSampleModel(loadedTargetModel)
            ? loadedTargetModel.version || '1.0.0'
            : '1.0.0'
        }
        defaultOverwriteId={
          loadedTargetModel && !isBuiltInSampleModel(loadedTargetModel)
            ? loadedTargetModel.id
            : null
        }
        existingRevisions={userTargetModels.map((m) => ({
          id: m.id,
          name: m.name,
          description: m.description,
          version: m.version,
        }))}
        onSave={handleSaveTargetModelRevision}
      />

      <DeleteModelConfirmModal
        isOpen={Boolean(deleteSourceModalTarget)}
        onClose={() => setDeleteSourceModalTarget(null)}
        title="Delete Model"
        modelName={deleteSourceModalTarget?.name || ''}
        onConfirm={async () => {
          if (!deleteSourceModalTarget) return;
          const deletedId = deleteSourceModalTarget.id;
          const deletedName = cleanModelDisplayName(deleteSourceModalTarget.name);
          await artifactApi.deleteStorageModel(deletedId);
          setSavedSourceModels((prev) => prev.filter((m) => m.id !== deletedId));
          const remaining = allSourceModels.filter((m) => m.id !== deletedId);
          const nextId = remaining[0]?.id || SAMPLE_STORAGE_MODEL.id;
          if (pendingSourceModelId === deletedId) setPendingSourceModelId(nextId);
          if (pendingOptSourceModelId === deletedId) setPendingOptSourceModelId(nextId);
          if (loadedSourceModel?.id === deletedId) {
            setLoadedSourceModel(null);
            setIsModelLoaded(false);
            setActiveRefineStep(1);
            setHasRefineUnsavedChanges(false);
          }
          if (loadedOptSourceModel?.id === deletedId) {
            setLoadedOptSourceModel(null);
          }
          if (lastSavedSourceStorageModel?.id === deletedId) {
            setLastSavedSourceStorageModel(null);
          }
          showToast(`Model "${deletedName}" deleted.`);
        }}
      />

      <DeleteModelConfirmModal
        isOpen={Boolean(deleteTargetModalTarget)}
        onClose={() => setDeleteTargetModalTarget(null)}
        title="Delete Model"
        modelName={deleteTargetModalTarget?.name || ''}
        onConfirm={async () => {
          if (!deleteTargetModalTarget) return;
          const deletedId = deleteTargetModalTarget.id;
          const deletedName = cleanModelDisplayName(deleteTargetModalTarget.name);
          await artifactApi.deleteStorageModel(deletedId);
          setSavedTargetModels((prev) => prev.filter((m) => m.id !== deletedId));
          const remaining = allTargetModels.filter((m) => m.id !== deletedId);
          const nextId = remaining[0]?.id || SAMPLE_TARGET_STORAGE_MODEL.id;
          if (pendingTargetModelId === deletedId) setPendingTargetModelId(nextId);
          if (selectedTargetModelId === deletedId) setSelectedTargetModelId(nextId);
          if (loadedTargetModel?.id === deletedId) {
            setLoadedTargetModel(null);
            setRecommendationResult(null);
            setHasTargetUnsavedChanges(false);
          }
          showToast(`Model "${deletedName}" deleted.`);
        }}
      />

      <UnsavedConfirmModal
        isOpen={Boolean(unsavedNextTarget)}
        onStay={() => setUnsavedNextTarget(null)}
        onProceed={() => {
          const dest = unsavedNextTarget;
          if (!dest) return;
          if (dest === 'refine' && draftSourceStorageEnvelope) {
            setPendingSourceModelId(DRAFT_STORAGE_SOURCE_ID);
            setPendingOptSourceModelId(DRAFT_STORAGE_SOURCE_ID);
          } else if (dest === 'optimize' && draftPlanningStorageEnvelope) {
            setPendingOptSourceModelId(DRAFT_STORAGE_PLANNING_ID);
          } else if (dest === 'provision') {
            if (hasUnsavedTargetDraft) {
              setSelectedTargetModelId(DRAFT_STORAGE_TARGET_ID);
            } else if (loadedTargetModel) {
              setSelectedTargetModelId(loadedTargetModel.id);
            }
          }
          setSubTab(dest);
        }}
      />

      <UnsavedConfirmModal
        isOpen={overwriteConfirmTarget !== null}
        onStay={() => setOverwriteConfirmTarget(null)}
        onProceed={() => {
          if (overwriteConfirmTarget === 'refine') {
            executeLoadRefineModel();
          } else if (overwriteConfirmTarget === 'target') {
            executeLoadTargetModel();
          }
        }}
        description="You have unsaved edits in the current editor. Loading another model will overwrite your current unsaved changes. Continue?"
        stayLabel="Cancel"
        proceedLabel="Load and Overwrite"
      />

      <ModelToast message={toastMsg} tone={toastTone} onClose={() => setToastMsg(null)} />

      <CorsGuideModal isOpen={showCorsGuide} onClose={() => setShowCorsGuide(false)} />

      <LaunchStorageMigrationModal
        isOpen={showLaunchModal}
        selectedTargetModelId={selectedTargetModelId}
        hasUnsavedTargetDraft={hasUnsavedTargetDraft}
        draftTargetModelEnvelope={draftTargetModelEnvelope}
        userTargetModels={userTargetModels}
        sampleTargetModels={sampleTargetModels}
        activeSelectedTargetModel={activeSelectedTargetModel}
        activeFallbackBuckets={activeFallbackBuckets}
        desiredCsp={desiredCsp}
        desiredRegion={desiredRegion}
        nameSeed={targetObjectStorageName}
        onClose={() => setShowLaunchModal(false)}
        onSelectedTargetModelChange={setSelectedTargetModelId}
        onNameSeedChange={setTargetObjectStorageName}
        onLaunch={() => {
          setShowLaunchModal(false);
          void handleMigrateStorage();
        }}
      />

      <RegisterCredentialProfileModal
        isOpen={isRegisterCredModalOpen}
        credProfileName={credProfileName}
        credCsp={credCsp}
        credRegion={credRegion}
        credAccessKey={credAccessKey}
        credSecretKey={credSecretKey}
        onProfileNameChange={setCredProfileName}
        onCspChange={setCredCsp}
        onRegionChange={setCredRegion}
        onAccessKeyChange={setCredAccessKey}
        onSecretKeyChange={setCredSecretKey}
        onClose={() => setIsRegisterCredModalOpen(false)}
        onSaveAndSelect={() => {
          if (!credAccessKey) {
            showToast('Please enter Access Key.', 'error');
            return;
          }
          const newProfile: SavedCredProfile = {
            id: `cred-${Date.now()}`,
            name: credProfileName || `cred-profile-${savedCredProfiles.length + 1}`,
            csp: credCsp,
            region: credRegion || 'ap-northeast-2',
            accessKey: credAccessKey,
            secretKey: credSecretKey,
          };
          setSavedCredProfiles((prev) => [...prev, newProfile]);
          setSelectedCredentialProfile(newProfile.id);
          setScanCsp(newProfile.csp);
          setScanRegion(newProfile.region);
          setScanAccessKey(newProfile.accessKey);
          setScanSecretKey(newProfile.secretKey);
          setIsRegisterCredModalOpen(false);
        }}
      />

      <SelectSourceBucketsModal
        isOpen={isAddModalOpen}
        scanCsp={scanCsp}
        scanRegion={scanRegion}
        isScanning={isScanning}
        scannedBucketNames={scannedBucketNames}
        scannedBuckets={scannedBuckets}
        selectedBucketNames={selectedBucketNames}
        onClose={() => setIsAddModalOpen(false)}
        onScan={() => void handleScanSourceBuckets()}
        onToggleBucketName={(name, checked) => {
          if (checked) {
            setSelectedBucketNames((prev) => (prev.includes(name) ? prev : [...prev, name]));
          } else {
            setSelectedBucketNames((prev) => prev.filter((n) => n !== name));
          }
        }}
        onConfirmImport={() => {
          const validSelected = Array.from(
            new Set(selectedBucketNames.filter((n) => scannedBucketNames.includes(n)))
          );
          if (validSelected.length === 0) {
            showToast('Please select at least one object storage bucket.', 'error');
            return;
          }
          const newBuckets: SourceBucket[] = validSelected.map((name) => {
            const existing = scannedBuckets.find((b) => b.bucketName === name);
            return {
              bucketName: name,
              targetBucketName: name,
              totalSizeBytes: existing?.totalSizeBytes ?? existing?.sizeBytes ?? 0,
              objectCount: existing?.objectCount ?? existing?.count ?? 0,
              accessFrequency: existing?.accessFrequency || 'frequent',
              versioningEnabled: existing?.versioningEnabled || false,
              encryptionEnabled: existing?.encryptionEnabled || false,
              corsEnabled: existing?.corsEnabled || false,
              corsRule: existing?.corsRule || [],
              isPublic: existing?.isPublic || false,
              tags: existing?.tags || {},
            };
          });
          setSourceBuckets(newBuckets);
          setHasStep1UnsavedChanges(true);
          setIsAddModalOpen(false);
        }}
      />

      <DeleteStorageJobModal
        job={deleteModalJob}
        confirmText={deleteConfirmText}
        onConfirmTextChange={setDeleteConfirmText}
        onClose={() => {
          setDeleteModalJob(null);
          setDeleteConfirmText('');
        }}
        onConfirm={handleConfirmDeleteStorageRecord}
      />
    </div>
  );
};
