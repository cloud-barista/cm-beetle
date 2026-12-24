'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AlertTriangle, CheckCircle2, HardDrive, Layers, Server, X } from 'lucide-react';
import { artifactApi, beetleApi, tumblebugApi } from '../../api/client';
import { MIN_BEETLE_POLL_INTERVAL_MS } from '../../hooks/useGlobalJobPolling';
import { useMigrationStore } from '../../store/migrationStore';
import { extractErrorMessage } from '../../types/beetleApi';
import type { CheckSSHReadyResponse } from '../../types/migration';
import type { ArtifactLineageGraph } from '../../types/testing';
import { isBuiltInSampleModel } from '../../utils/modelFormat';
import { TopologyMap } from '../design/TopologyMap';
import { InfraCatalogSection } from './overview/InfraCatalogSection';
import { InfraLineageAndSummary } from './overview/InfraLineageAndSummary';
import { InfraReportViewer } from './overview/InfraReportViewer';
import { InfraResourceInspector } from './overview/InfraResourceInspector';
import { ObjectStorageOverviewSection } from './overview/ObjectStorageOverviewSection';
import {
  DeleteInfraModal,
  DeleteNlbConfirmModal,
  DeleteStorageModal,
  InfraSshReadyModal,
} from './overview/OverviewModals';
import type {
  LiveNlbItem,
  LiveSecurityGroupSummary,
  LoadedInfraDetail,
  MigratedStorageItem,
  NormalizedSecurityGroup,
} from './overview/overviewTypes';
import {
  buildActiveNodes,
  buildOverviewCloudModel,
  extractLiveSubnets,
  getStorageIdentifier,
  mergeMigratedStorages,
  nextStorageDeleteReqId,
  resolveTargetSecurityGroups,
  SAMPLE_INFRA_DETAIL,
  SAMPLE_INFRA_ID,
  SAMPLE_STORAGE_DETAIL,
  SAMPLE_STORAGE_ID,
} from './overview/overviewUtils';

export const MigratedInfraManagement: React.FC = () => {
  const {
    jobs,
    objectStorageJobs,
    savedCloudModels,
    selectedCloudModel,
    editedCandidate,
    recommendationCandidates,
    selectedCandidateIndex,
    savedSourceModels,
    selectedSourceModel,
    refinedSourceInfra,
    fetchSavedSourceModels,
    selectSourceModel,
    selectCloudModel,
    setRecommendationMode,
    setActiveTab,
    namespaceId,
    setNamespaceId,
    liveReportHtml,
    deletingInfrasMap,
    startInfraTeardown,
    pollInfraTeardownStatus,
    deletingStoragesMap,
    startStorageTeardown,
    pollStorageTeardownStatus,
    removeJob,
    targetOverviewInfraId,
    setTargetOverviewInfraId,
  } = useMigrationStore(
    useShallow((s) => ({
      jobs: s.jobs,
      objectStorageJobs: s.objectStorageJobs,
      savedCloudModels: s.savedCloudModels,
      selectedCloudModel: s.selectedCloudModel,
      editedCandidate: s.editedCandidate,
      recommendationCandidates: s.recommendationCandidates,
      selectedCandidateIndex: s.selectedCandidateIndex,
      savedSourceModels: s.savedSourceModels,
      selectedSourceModel: s.selectedSourceModel,
      refinedSourceInfra: s.refinedSourceInfra,
      fetchSavedSourceModels: s.fetchSavedSourceModels,
      selectSourceModel: s.selectSourceModel,
      selectCloudModel: s.selectCloudModel,
      setRecommendationMode: s.setRecommendationMode,
      setActiveTab: s.setActiveTab,
      namespaceId: s.namespaceId,
      setNamespaceId: s.setNamespaceId,
      liveReportHtml: s.liveReportHtml,
      deletingInfrasMap: s.deletingInfrasMap,
      startInfraTeardown: s.startInfraTeardown,
      pollInfraTeardownStatus: s.pollInfraTeardownStatus,
      deletingStoragesMap: s.deletingStoragesMap,
      startStorageTeardown: s.startStorageTeardown,
      pollStorageTeardownStatus: s.pollStorageTeardownStatus,
      removeJob: s.removeJob,
      targetOverviewInfraId: s.targetOverviewInfraId,
      setTargetOverviewInfraId: s.setTargetOverviewInfraId,
    }))
  );

  const [overviewCategory, setOverviewCategory] = useState<'infra' | 'storage'>('infra');
  const [availableNamespaces, setAvailableNamespaces] = useState<string[]>(['mig01']);

  // Infra catalog & detail states
  const [migratedInfraIds, setMigratedInfraIds] = useState<string[]>([]);
  const [isLoadingIds, setIsLoadingIds] = useState(false);
  const [selectedInfraId, setSelectedInfraId] = useState<string>('');
  const [catalogViewMode, setCatalogViewMode] = useState<'grid' | 'table'>('grid');
  const [loadedInfraDetail, setLoadedInfraDetail] = useState<LoadedInfraDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [liveNlbs, setLiveNlbs] = useState<LiveNlbItem[]>([]);
  const [hasFetchedLiveNlbs, setHasFetchedLiveNlbs] = useState(false);
  const [liveSecurityGroups, setLiveSecurityGroups] = useState<LiveSecurityGroupSummary[]>([]);

  // Delete infra / NLB states
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteDataDisks, setDeleteDataDisks] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [deleteSuccessMsg, setDeleteSuccessMsg] = useState('');
  const [detectedNlbs, setDetectedNlbs] = useState<LiveNlbItem[]>([]);
  const [deleteStage, setDeleteStage] = useState<'idle' | 'deleting-nlb' | 'deleting-infra'>(
    'idle'
  );
  const [pendingNlbToDelete, setPendingNlbToDelete] = useState<string | null>(null);
  const [deletingNlbId, setDeletingNlbId] = useState<string | null>(null);

  // Storage catalog & delete states
  const [migratedStorages, setMigratedStorages] = useState<MigratedStorageItem[]>([]);
  const [isLoadingStorages, setIsLoadingStorages] = useState(false);
  const [storageCatalogViewMode, setStorageCatalogViewMode] = useState<'grid' | 'table'>('grid');
  const [selectedStorageId, setSelectedStorageId] = useState<string>('');
  const [loadedStorageDetail, setLoadedStorageDetail] = useState<MigratedStorageItem | null>(null);
  const [showStorageDeleteConfirm, setShowStorageDeleteConfirm] = useState(false);
  const [targetStorageToDelete, setTargetStorageToDelete] = useState('');
  const [storageDeleteConfirmText, setStorageDeleteConfirmText] = useState('');
  const [forceDeleteStorage, setForceDeleteStorage] = useState(false);
  const [preferAsyncStorageDelete, setPreferAsyncStorageDelete] = useState(true);
  const [isDeletingStorage, setIsDeletingStorage] = useState(false);
  const [storageDeleteError, setStorageDeleteError] = useState('');

  // Report & SSH readiness states
  const [infraReportHtml, setInfraReportHtml] = useState('');
  const [reportDocType, setReportDocType] = useState<'migration' | 'target-summary'>('migration');
  const [reportFormat, setReportFormat] = useState<'html' | 'md' | 'json'>('html');
  const [reportContent, setReportContent] = useState('');
  const [isLoadingReport, setIsLoadingReport] = useState(false);
  const [sshCooldownSec, setSshCooldownSec] = useState(0);
  const [sshReadyData, setSshReadyData] = useState<CheckSSHReadyResponse | null>(null);
  const [isCheckingSsh, setIsCheckingSsh] = useState(false);
  const [sshError, setSshError] = useState('');
  const [showSshModal, setShowSshModal] = useState(false);

  // Lineage state
  const [lineageGraph, setLineageGraph] = useState<ArtifactLineageGraph | null>(null);
  const [isReTargeting, setIsReTargeting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    tumblebugApi.getNamespaces().then((ids) => {
      if (!cancelled) {
        setAvailableNamespaces(ids);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    fetchSavedSourceModels();
  }, [fetchSavedSourceModels]);

  const loadMigratedStorages = useCallback(async () => {
    setIsLoadingStorages(true);
    try {
      const ns = namespaceId || 'mig01';
      const list = await beetleApi.getMigratedObjectStorages(ns);
      const combined = mergeMigratedStorages(list);
      setMigratedStorages(combined);

      const realItem = combined.find((s) => s.id !== SAMPLE_STORAGE_ID);
      if (realItem) {
        setSelectedStorageId(getStorageIdentifier(realItem));
      } else {
        setSelectedStorageId(SAMPLE_STORAGE_ID);
      }
    } catch (err: unknown) {
      console.warn(
        'Failed to fetch migrated object storages:',
        extractErrorMessage(err, 'Storage fetch failed')
      );
      setMigratedStorages([SAMPLE_STORAGE_DETAIL]);
      setSelectedStorageId(SAMPLE_STORAGE_ID);
    } finally {
      setIsLoadingStorages(false);
    }
  }, [namespaceId]);

  const fetchMigratedInfraIds = useCallback(async () => {
    setIsLoadingIds(true);
    try {
      const ns = namespaceId || 'mig01';
      const ids = await beetleApi.getMigratedInfraIdList(ns);
      const inFlightJobInfraIds = jobs
        .filter((j) => j.status === 'Handling' || j.nlbStatus === 'Provisioning')
        .map((j) => j.infraId)
        .filter(Boolean);
      const combinedIds = Array.from(new Set([SAMPLE_INFRA_ID, ...inFlightJobInfraIds, ...ids]));
      setMigratedInfraIds(combinedIds);
      setSelectedInfraId((prev) =>
        prev && combinedIds.includes(prev) ? prev : combinedIds[0] || ''
      );
    } catch (err: unknown) {
      console.warn(
        'Failed to load migrated infra IDs, falling back to sample:',
        extractErrorMessage(err, 'Infra list fetch failed')
      );
      const inFlightJobInfraIds = jobs
        .filter((j) => j.status === 'Handling' || j.nlbStatus === 'Provisioning')
        .map((j) => j.infraId)
        .filter(Boolean);
      const fallbackIds = Array.from(new Set([SAMPLE_INFRA_ID, ...inFlightJobInfraIds]));
      setMigratedInfraIds(fallbackIds);
      setSelectedInfraId((prev) =>
        prev && fallbackIds.includes(prev) ? prev : fallbackIds[0] || ''
      );
    } finally {
      setIsLoadingIds(false);
    }
  }, [namespaceId, jobs]);

  useEffect(() => {
    let cancelled = false;
    if (!selectedStorageId || selectedStorageId === SAMPLE_STORAGE_ID) {
      Promise.resolve().then(() => {
        if (!cancelled) setLoadedStorageDetail(null);
      });
      return () => {
        cancelled = true;
      };
    }
    const fetchDetail = async () => {
      try {
        const ns = namespaceId || 'mig01';
        const detail = (await beetleApi.getMigratedObjectStorageDetail(
          ns,
          selectedStorageId
        )) as MigratedStorageItem | null;
        if (!cancelled && detail) {
          setLoadedStorageDetail(detail);
        }
      } catch (err: unknown) {
        console.warn(
          'Failed to fetch storage detail:',
          extractErrorMessage(err, 'Storage detail fetch failed')
        );
      }
    };
    void fetchDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedStorageId, namespaceId]);

  const infraTeardownInFlightRef = useRef(false);
  const storageTeardownInFlightRef = useRef(false);

  useEffect(() => {
    if (Object.entries(deletingInfrasMap).length === 0) return;

    const intervalId = setInterval(async () => {
      if (infraTeardownInFlightRef.current) return;
      infraTeardownInFlightRef.current = true;
      try {
        const ns = namespaceId || 'mig01';
        for (const [infraId, info] of Object.entries(deletingInfrasMap)) {
          if (!info.reqId) continue;
          const res = await pollInfraTeardownStatus(ns, infraId, info.reqId);
          if (res.completed) {
            if (res.success) {
              setDeleteSuccessMsg(
                `Target infrastructure "${infraId}" was completely terminated and removed.`
              );
              jobs.filter((j) => j.infraId === infraId).forEach((j) => removeJob(j.id));
            } else if (
              res.error?.includes('does not exist') ||
              res.error?.includes('not found')
            ) {
              setDeleteSuccessMsg(
                `Target infrastructure "${infraId}" does not exist or was already deleted.`
              );
              jobs.filter((j) => j.infraId === infraId).forEach((j) => removeJob(j.id));
            } else {
              setDeleteError(
                `Infrastructure "${infraId}" deletion failed: ${res.error || 'Unknown error'}`
              );
            }
            await fetchMigratedInfraIds();
            if (selectedInfraId === infraId) {
              setSelectedInfraId(SAMPLE_INFRA_ID);
              setLoadedInfraDetail(SAMPLE_INFRA_DETAIL);
            }
          }
        }
      } finally {
        infraTeardownInFlightRef.current = false;
      }
    }, MIN_BEETLE_POLL_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [
    deletingInfrasMap,
    namespaceId,
    selectedInfraId,
    jobs,
    removeJob,
    pollInfraTeardownStatus,
    fetchMigratedInfraIds,
  ]);

  useEffect(() => {
    if (Object.entries(deletingStoragesMap).length === 0) return;

    const intervalId = setInterval(async () => {
      if (storageTeardownInFlightRef.current) return;
      storageTeardownInFlightRef.current = true;
      try {
        const ns = namespaceId || 'mig01';
        for (const [storageId, info] of Object.entries(deletingStoragesMap)) {
          if (!info.reqId) continue;
          const res = await pollStorageTeardownStatus(ns, storageId, info.reqId);
          if (res.completed) {
            if (res.success) {
              setDeleteSuccessMsg(`Object storage "${storageId}" was completely deleted.`);
            } else {
              setDeleteError(
                `Object storage "${storageId}" deletion failed: ${res.error || 'Unknown error'}`
              );
            }
            await loadMigratedStorages();
            if (selectedStorageId === storageId) {
              setSelectedStorageId('');
            }
          }
        }
      } finally {
        storageTeardownInFlightRef.current = false;
      }
    }, MIN_BEETLE_POLL_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [deletingStoragesMap, namespaceId, selectedStorageId, pollStorageTeardownStatus, loadMigratedStorages]);

  useEffect(() => {
    if (sshCooldownSec <= 0) return;
    const timer = setInterval(() => {
      setSshCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [sshCooldownSec]);

  const fetchReportOrSummary = async (
    targetInfraId: string,
    docType: 'migration' | 'target-summary' = reportDocType,
    fmt: 'html' | 'md' | 'json' = reportFormat
  ) => {
    if (!targetInfraId || targetInfraId === SAMPLE_INFRA_ID) return;
    setIsLoadingReport(true);
    try {
      const ns = namespaceId || 'mig01';
      if (docType === 'migration') {
        const srcPayload = selectedSourceModel?.onpremiseInfraModel || refinedSourceInfra;
        const content = await beetleApi.getMigrationReport(ns, targetInfraId, srcPayload, fmt);
        setReportContent(content);
        if (fmt === 'html') {
          setInfraReportHtml(content);
        }
      } else {
        const content = await beetleApi.getTargetInfraSummary(ns, targetInfraId, fmt);
        const normalized = typeof content === 'string' ? content : JSON.stringify(content, null, 2);
        setReportContent(normalized);
        if (fmt === 'html') {
          setInfraReportHtml(normalized);
        }
      }
    } catch (rErr: unknown) {
      console.warn(
        'Report or summary fetch notice:',
        extractErrorMessage(rErr, 'Report fetch failed')
      );
    } finally {
      setIsLoadingReport(false);
    }
  };

  const handleLoadInfraDetail = async (targetId?: string) => {
    const infraIdToLoad = targetId || selectedInfraId;
    if (!infraIdToLoad) return;
    setSelectedInfraId(infraIdToLoad);
    setSshReadyData(null);
    setSshError('');
    setIsLoadingDetail(true);
    try {
      if (infraIdToLoad === SAMPLE_INFRA_ID) {
        setLoadedInfraDetail(SAMPLE_INFRA_DETAIL);
        setLiveNlbs([]);
        setHasFetchedLiveNlbs(false);
        setLiveSecurityGroups([]);
        return;
      }
      const ns = namespaceId || 'mig01';
      const detail = (await beetleApi.getMigratedInfraDetail(
        ns,
        infraIdToLoad
      )) as LoadedInfraDetail | null;
      if (!detail) {
        setLoadedInfraDetail(null);
        setLiveSecurityGroups([]);
        return;
      }
      setLoadedInfraDetail(detail);
      setLiveNlbs([]);
      setHasFetchedLiveNlbs(false);

      try {
        const summaryJson = await beetleApi.getTargetInfraSummary(ns, infraIdToLoad, 'json');
        const parsedSummary = (
          typeof summaryJson === 'string' ? JSON.parse(summaryJson) : summaryJson
        ) as { securityResources?: { securityGroups?: LiveSecurityGroupSummary[] } };
        const sgs = parsedSummary?.securityResources?.securityGroups;
        setLiveSecurityGroups(Array.isArray(sgs) && sgs.length > 0 ? sgs : []);
      } catch {
        setLiveSecurityGroups([]);
      }

      await Promise.all([
        (async () => {
          try {
            const nRes = await beetleApi.getNlbList(ns, infraIdToLoad);
            setLiveNlbs(nRes.success && Array.isArray(nRes.data) ? (nRes.data as LiveNlbItem[]) : []);
            setHasFetchedLiveNlbs(true);
          } catch (nErr: unknown) {
            console.warn(
              'NLB list fetch notice:',
              extractErrorMessage(nErr, 'NLB fetch failed')
            );
            setLiveNlbs([]);
            setHasFetchedLiveNlbs(true);
          }
        })(),
        fetchReportOrSummary(infraIdToLoad, reportDocType, reportFormat),
      ]);
    } catch (err: unknown) {
      console.warn(
        'Failed to load infra detail for',
        infraIdToLoad,
        extractErrorMessage(err, 'Detail fetch failed')
      );
      if (infraIdToLoad === SAMPLE_INFRA_ID) {
        setLoadedInfraDetail(SAMPLE_INFRA_DETAIL);
        setLiveNlbs([]);
        setHasFetchedLiveNlbs(false);
      }
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const completedJobsCount = jobs.filter((j) => j.status === 'Success').length;
  const completedStoragesCount = objectStorageJobs.filter((j) => j.status === 'Success').length;
  const activeJobsCount = jobs.filter(
    (j) => j.status === 'Handling' || j.nlbStatus === 'Provisioning'
  ).length;

  const handleLoadInfraDetailRef = useRef(handleLoadInfraDetail);
  useEffect(() => {
    handleLoadInfraDetailRef.current = handleLoadInfraDetail;
  });

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      void fetchMigratedInfraIds();
      void loadMigratedStorages();
    });
    return () => {
      cancelled = true;
    };
  }, [
    namespaceId,
    completedJobsCount,
    completedStoragesCount,
    activeJobsCount,
    jobs.length,
    fetchMigratedInfraIds,
    loadMigratedStorages,
  ]);

  useEffect(() => {
    if (!targetOverviewInfraId) return;
    let cancelled = false;
    const focusId = targetOverviewInfraId;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setOverviewCategory('infra');
      setSelectedInfraId(focusId);
      void handleLoadInfraDetailRef.current(focusId);
      setTargetOverviewInfraId('');
    });
    return () => {
      cancelled = true;
    };
  }, [targetOverviewInfraId, setTargetOverviewInfraId]);

  const handleCheckInfraSshReady = async () => {
    if (!selectedInfraId || selectedInfraId === SAMPLE_INFRA_ID) return;
    const ns = namespaceId || 'mig01';
    setShowSshModal(true);
    if (sshCooldownSec > 0) return;

    setIsCheckingSsh(true);
    setSshError('');
    try {
      const res = await beetleApi.checkInfraSshReady(ns, selectedInfraId, 'detail');
      if (res.retryAfterSeconds && res.retryAfterSeconds > 0) {
        setSshCooldownSec(res.retryAfterSeconds);
      }
      if (res.data) {
        setSshReadyData(res.data);
      }
      if (!res.success && res.error) {
        setSshError(res.error);
      }
    } catch (err: unknown) {
      setSshError(extractErrorMessage(err, 'SSH readiness check failed.'));
    } finally {
      setIsCheckingSsh(false);
    }
  };

  const handleOpenDeleteModalForInfra = async (infraId: string) => {
    if (infraId === SAMPLE_INFRA_ID) {
      setDeleteError('Sample infrastructure is protected and cannot be deleted.');
      return;
    }
    setSelectedInfraId(infraId);
    setShowDeleteConfirm(true);
    setDeleteConfirmText('');
    setDeleteError('');
    setDeleteStage('idle');

    try {
      const ns = namespaceId || 'mig01';
      const nRes = await beetleApi.getNlbList(ns, infraId);
      if (nRes.success && Array.isArray(nRes.data) && nRes.data.length > 0) {
        setDetectedNlbs(nRes.data as LiveNlbItem[]);
      } else {
        const matchModel = savedCloudModels.find((m) => m.id === infraId || m.name === infraId);
        setDetectedNlbs(matchModel?.cloudInfraModel?.targetNlbList || []);
      }
    } catch {
      setDetectedNlbs([]);
    }
  };

  const handleConfirmDeleteSingleNlb = async () => {
    if (!selectedInfraId || !pendingNlbToDelete) return;
    const nlbId = pendingNlbToDelete;
    setDeletingNlbId(nlbId);
    try {
      const ns = namespaceId || 'mig01';
      const res = await beetleApi.deleteNlb(ns, selectedInfraId, nlbId);
      if (res.success) {
        setLiveNlbs((prev) => prev.filter((n) => (n.id || n.name) !== nlbId));
        setHasFetchedLiveNlbs(true);
        setDeleteSuccessMsg(`✓ Managed NLB "${nlbId}" was deleted successfully.`);
      } else {
        setDeleteError(`NLB "${nlbId}" deletion failed: ${res.error || 'Unknown error'}`);
      }
    } catch (err: unknown) {
      setDeleteError(extractErrorMessage(err, `NLB "${nlbId}" deletion failed.`));
    } finally {
      setDeletingNlbId(null);
      setPendingNlbToDelete(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!selectedInfraId) return;
    if (selectedInfraId === SAMPLE_INFRA_ID) {
      setDeleteError('Sample infrastructure is protected and cannot be deleted.');
      setShowDeleteConfirm(false);
      return;
    }
    const targetInfraId = selectedInfraId;
    setIsDeleting(true);
    setDeleteError('');
    setDeleteSuccessMsg('');

    const ns = namespaceId || 'mig01';
    try {
      if (detectedNlbs.length > 0) {
        setDeleteStage('deleting-nlb');
        for (const nlb of detectedNlbs) {
          const nlbId = nlb.id || nlb.name;
          if (nlbId) {
            const delRes = await beetleApi.deleteNlb(ns, targetInfraId, nlbId);
            if (!delRes.success) {
              console.warn(`NLB ${nlbId} delete warning:`, delRes.error);
            }
          }
        }
      }

      setDeleteStage('deleting-infra');
      const res = await beetleApi.deleteMigratedInfra(
        ns,
        targetInfraId,
        'terminate',
        true,
        deleteDataDisks
      );

      if (res.success) {
        setShowDeleteConfirm(false);
        setDeleteConfirmText('');
        setDeleteDataDisks(false);
        setDeleteStage('idle');

        if (res.reqId) {
          startInfraTeardown(targetInfraId, res.reqId);
          setDeleteSuccessMsg(
            detectedNlbs.length > 0
              ? `Target infrastructure "${targetInfraId}" termination initiated: Step 1 (NLB detached) completed, Step 2 (Infra teardown Req ID: ${res.reqId}) is in progress.`
              : `Target infrastructure "${targetInfraId}" termination initiated asynchronously (Req ID: ${res.reqId}).`
          );
        } else {
          setDeleteSuccessMsg(`Target infrastructure "${targetInfraId}" deleted successfully.`);
          jobs.filter((j) => j.infraId === targetInfraId).forEach((j) => removeJob(j.id));
          await fetchMigratedInfraIds();
          if (selectedInfraId === targetInfraId) {
            setSelectedInfraId(SAMPLE_INFRA_ID);
            setLoadedInfraDetail(SAMPLE_INFRA_DETAIL);
          }
        }
      } else if (res.error?.includes('does not exist') || res.error?.includes('not found')) {
        setShowDeleteConfirm(false);
        setDeleteConfirmText('');
        setDeleteStage('idle');
        setDeleteSuccessMsg(
          `Target infrastructure "${targetInfraId}" does not exist or was already deleted.`
        );
        jobs.filter((j) => j.infraId === targetInfraId).forEach((j) => removeJob(j.id));
        await fetchMigratedInfraIds();
        setSelectedInfraId(SAMPLE_INFRA_ID);
        setLoadedInfraDetail(SAMPLE_INFRA_DETAIL);
      } else {
        setDeleteError(res.error || 'Target infrastructure deletion failed.');
      }
    } catch (err: unknown) {
      setDeleteError(extractErrorMessage(err, 'Target infrastructure deletion failed.'));
    } finally {
      setIsDeleting(false);
      setDeleteStage('idle');
    }
  };

  const handleOpenStorageDeleteModal = (sName: string) => {
    if (sName === SAMPLE_STORAGE_ID) {
      setStorageDeleteError('Sample object storage is protected and cannot be deleted.');
      return;
    }
    setTargetStorageToDelete(sName);
    setStorageDeleteConfirmText('');
    setForceDeleteStorage(false);
    setPreferAsyncStorageDelete(true);
    setStorageDeleteError('');
    setShowStorageDeleteConfirm(true);
  };

  const handleConfirmStorageDelete = async () => {
    if (!targetStorageToDelete || storageDeleteConfirmText !== targetStorageToDelete) return;
    setIsDeletingStorage(true);
    setStorageDeleteError('');
    try {
      const ns = namespaceId || 'mig01';
      const option = forceDeleteStorage ? 'force' : '';
      const res = await beetleApi.deleteMigratedObjectStorage(
        ns,
        targetStorageToDelete,
        option,
        preferAsyncStorageDelete
      );
      if (res.success) {
        setShowStorageDeleteConfirm(false);
        const reqId = res.reqId || nextStorageDeleteReqId();
        startStorageTeardown(targetStorageToDelete, reqId);
        setDeleteSuccessMsg(
          preferAsyncStorageDelete
            ? `⚡ Object storage "${targetStorageToDelete}" deletion task initiated asynchronously (ReqID: ${reqId}).`
            : `Object storage "${targetStorageToDelete}" deleted successfully.`
        );
        setTimeout(() => setDeleteSuccessMsg(''), 6000);
        await loadMigratedStorages();
      } else {
        setStorageDeleteError(res.error || 'Object storage deletion failed.');
      }
    } catch (err: unknown) {
      setStorageDeleteError(extractErrorMessage(err, 'Object storage deletion failed.'));
    } finally {
      setIsDeletingStorage(false);
    }
  };

  // Derived infra metadata
  const completedJobs = jobs.filter((j) => j.status === 'Success');
  const activeJobInfra = completedJobs.find(
    (j) => j.id === selectedInfraId || j.infraId === selectedInfraId
  );
  const targetModelIdLabel = loadedInfraDetail?.label?.['cm-target-model-id'];
  const candidateSavedModels =
    selectedInfraId === SAMPLE_INFRA_ID
      ? savedCloudModels
      : [...savedCloudModels].reverse().filter((m) => !isBuiltInSampleModel(m));
  const activeSavedModel = candidateSavedModels.find(
    (m) =>
      (targetModelIdLabel && m.id === targetModelIdLabel) ||
      m.id === selectedInfraId ||
      m.name === selectedInfraId ||
      m.cloudInfraModel?.targetInfra?.name === selectedInfraId
  );

  const resolvedSourceGroupId =
    loadedInfraDetail?.label?.['cm-source-group-id'] ||
    lineageGraph?.sourceGroupId ||
    activeSavedModel?.lineage?.sourceGroupId ||
    selectedSourceModel?.lineage?.sourceGroupId ||
    '';
  const resolvedSourceModelId =
    loadedInfraDetail?.label?.['cm-source-model-id'] ||
    lineageGraph?.sourceArtifact?.id ||
    activeSavedModel?.lineage?.sourceModelId ||
    selectedSourceModel?.lineage?.sourceModelId ||
    '';
  const resolvedPlanningModelId =
    loadedInfraDetail?.label?.['cm-planning-model-id'] ||
    lineageGraph?.planningArtifact?.id ||
    activeSavedModel?.lineage?.planningModelId ||
    '';
  const resolvedTargetModelId =
    targetModelIdLabel ||
    lineageGraph?.targetArtifact?.id ||
    activeSavedModel?.lineage?.targetModelId ||
    activeSavedModel?.id ||
    '';

  const lineageLookupSeedId =
    resolvedTargetModelId || resolvedPlanningModelId || resolvedSourceModelId;

  useEffect(() => {
    let cancelled = false;
    if (
      !lineageLookupSeedId ||
      lineageLookupSeedId.startsWith('sample-') ||
      lineageLookupSeedId.startsWith('cloud-model-') ||
      isBuiltInSampleModel(lineageLookupSeedId)
    ) {
      Promise.resolve().then(() => {
        if (!cancelled) setLineageGraph(null);
      });
      return () => {
        cancelled = true;
      };
    }
    artifactApi
      .getArtifactLineage(lineageLookupSeedId)
      .then((graph) => {
        if (!cancelled && graph) {
          setLineageGraph(graph as ArtifactLineageGraph);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLineageGraph(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [lineageLookupSeedId]);

  const handleReTargetToAnotherCloud = async () => {
    if (isReTargeting) return;
    setIsReTargeting(true);
    try {
      const candidateArtifactId = resolvedPlanningModelId || resolvedSourceModelId;
      let modelToLoad =
        savedSourceModels.find((m) => candidateArtifactId && m.id === candidateArtifactId) || null;
      if (
        !modelToLoad &&
        candidateArtifactId &&
        !candidateArtifactId.startsWith('sample-') &&
        !isBuiltInSampleModel(candidateArtifactId)
      ) {
        modelToLoad = await artifactApi.getSourceModel(candidateArtifactId).catch(() => null);
      }
      if (!modelToLoad) {
        modelToLoad = selectedSourceModel || savedSourceModels[0] || null;
      }
      if (modelToLoad) {
        selectSourceModel(modelToLoad);
      }
      selectCloudModel(null);
      setRecommendationMode('multi');
      setActiveTab('design');
    } finally {
      setIsReTargeting(false);
    }
  };

  const liveNodes = loadedInfraDetail?.node || [];
  const firstNode = liveNodes[0];
  const extractedVNetName = firstNode?.vNetId || 'vnet-migrated';
  const extractedSubnetName = firstNode?.subnetId || 'subnet-default';
  const extractedSshKeyName =
    firstNode?.sshKeyId || `key-${loadedInfraDetail?.name || selectedInfraId || 'mig01'}`;

  const extractedSubnetsList = extractLiveSubnets(
    liveNodes,
    extractedSubnetName,
    activeSavedModel
  );
  const extractedSgNames = Array.from(
    new Set(liveNodes.flatMap((n) => n.securityGroupIds || []).filter(Boolean))
  );

  const knownModelSecurityGroups: NormalizedSecurityGroup[] = [
    ...(activeSavedModel?.cloudInfraModel?.targetSecurityGroupList || []),
    ...(selectedCloudModel?.cloudInfraModel?.targetSecurityGroupList || []),
    ...(editedCandidate?.targetSecurityGroupList || []),
    ...(recommendationCandidates?.[selectedCandidateIndex]?.targetSecurityGroupList || []),
    ...(loadedInfraDetail?.targetSecurityGroupList || []),
  ].map((sg) => ({
    ...sg,
    connectionName: sg.connectionName || '',
    vNetId: sg.vNetId || extractedVNetName,
    description: sg.description || '',
    firewallRules: sg.firewallRules || [],
  }));

  const targetSecurityGroupList = resolveTargetSecurityGroups({
    extractedSgNames,
    liveSecurityGroups,
    knownModelSecurityGroups,
    loadedInfraDetail,
    vNetId: extractedVNetName,
  });

  const currentCloudModel = buildOverviewCloudModel({
    selectedInfraId,
    loadedInfraDetail,
    liveNodes,
    liveNlbs,
    hasFetchedLiveNlbs,
    activeSavedModel,
    activeJobInfra,
    extractedVNetName,
    extractedSubnetName,
    extractedSshKeyName,
    extractedSgNames,
    extractedSubnetsList,
    targetSecurityGroupList,
  });

  const activeNodes = buildActiveNodes({
    loadedInfraDetail,
    activeJobInfra,
    currentCloudModel,
  });

  const namespaceOptions = Array.from(new Set([namespaceId || 'mig01', ...availableNamespaces]));

  return (
    <div className="space-y-6 animate-fade-in">
      {/* 1. Single-Line Tab Description Box */}
      <div className="glass-panel px-6 py-4.5 rounded-2xl border border-border-main flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <div className="flex items-center gap-2 shrink-0">
            <Server className="w-5 h-5 text-emerald-500" />
            <h2 className="text-base font-extrabold text-text-main tracking-tight">
              Cloud Infra Overview
            </h2>
          </div>
          <span className="text-sm text-text-muted">
            Visualize topology, inspect allocated public/private IPs, review compliance reports, or delete deployed infrastructures.
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="overview-namespace-select" className="text-sm font-normal text-text-muted">
            Namespace
          </label>
          <select
            id="overview-namespace-select"
            value={namespaceId || 'mig01'}
            onChange={(e) => setNamespaceId(e.target.value)}
            className="px-3 py-1.5 bg-bg-input border border-border-input rounded-lg text-sm font-extrabold text-text-main font-mono focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            {namespaceOptions.map((ns) => (
              <option key={ns} value={ns}>
                {ns}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 2. Overview Category Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOverviewCategory('infra')}
          className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
            overviewCategory === 'infra'
              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
              : 'bg-bg-panel border border-border-main text-text-muted hover:text-text-main'
          }`}
        >
          <Server className="w-4 h-4" />
          <span>Cloud Infrastructures ({migratedInfraIds.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setOverviewCategory('storage')}
          className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
            overviewCategory === 'storage'
              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
              : 'bg-bg-panel border border-border-main text-text-muted hover:text-text-main'
          }`}
        >
          <HardDrive className="w-4 h-4" />
          <span>Object Storages ({migratedStorages.length})</span>
        </button>
      </div>

      {overviewCategory === 'infra' && (
        <div className="space-y-6">
          <InfraCatalogSection
            migratedInfraIds={migratedInfraIds}
            selectedInfraId={selectedInfraId}
            catalogViewMode={catalogViewMode}
            isLoadingIds={isLoadingIds}
            isLoadingDetail={isLoadingDetail}
            deletingInfrasMap={deletingInfrasMap}
            jobs={jobs}
            completedJobs={completedJobs}
            onChangeViewMode={setCatalogViewMode}
            onRefresh={() => void fetchMigratedInfraIds()}
            onLoadDetail={(id) => void handleLoadInfraDetail(id)}
            onRequestDelete={(id) => void handleOpenDeleteModalForInfra(id)}
          />

          {deleteSuccessMsg && (
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-2xl text-sm font-bold flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5" />
              <span>{deleteSuccessMsg}</span>
            </div>
          )}

          {deleteError && !showDeleteConfirm && (
            <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-500 rounded-2xl text-sm font-bold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span>{deleteError}</span>
              </div>
              <button
                type="button"
                onClick={() => setDeleteError('')}
                className="p-1 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
                title="Dismiss message"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {selectedInfraId || migratedInfraIds.length > 0 || loadedInfraDetail ? (
            <div className="space-y-6">
              <InfraLineageAndSummary
                currentCloudModel={currentCloudModel}
                lineageGraph={lineageGraph}
                resolvedSourceGroupId={resolvedSourceGroupId}
                resolvedSourceModelId={resolvedSourceModelId}
                resolvedPlanningModelId={resolvedPlanningModelId}
                resolvedTargetModelId={resolvedTargetModelId}
                savedSourceModels={savedSourceModels}
                selectedSourceModel={selectedSourceModel}
                activeSavedModel={activeSavedModel}
                extractedVNetName={extractedVNetName}
                extractedSubnetName={extractedSubnetName}
                extractedSgNames={extractedSgNames}
                extractedSshKeyName={extractedSshKeyName}
                isReTargeting={isReTargeting}
                onReTargetToAnotherCloud={() => void handleReTargetToAnotherCloud()}
              />

              <div className="glass-panel p-6 rounded-2xl border border-border-main space-y-4">
                <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
                  <h3 className="text-base font-bold text-text-main flex items-center gap-2">
                    <Layers className="w-5 h-5 text-emerald-500" />
                    Target Cloud Infrastructure Topology Map
                  </h3>
                </div>
                <div className="w-full min-h-[300px] rounded-xl overflow-hidden border border-border-main/40 bg-slate-50 dark:bg-slate-950">
                  <TopologyMap data={currentCloudModel} />
                </div>
              </div>

              <InfraResourceInspector
                namespaceId={namespaceId || 'mig01'}
                selectedInfraId={selectedInfraId}
                currentCloudModel={currentCloudModel}
                loadedInfraDetail={loadedInfraDetail}
                activeNodes={activeNodes}
                targetSecurityGroupList={targetSecurityGroupList}
                liveNlbs={liveNlbs}
                extractedVNetName={extractedVNetName}
                extractedSubnetName={extractedSubnetName}
                extractedSshKeyName={extractedSshKeyName}
                selectedSourceModel={selectedSourceModel}
                refinedSourceInfra={refinedSourceInfra}
                sshReadyData={sshReadyData}
                sshCooldownSec={sshCooldownSec}
                isCheckingSsh={isCheckingSsh}
                deletingNlbId={deletingNlbId}
                isDeletingInfra={isDeleting}
                onCheckSshReady={() => void handleCheckInfraSshReady()}
                onRequestDeleteNlb={(nlbId) => setPendingNlbToDelete(nlbId)}
                onRefreshInfraDetail={(id) => void handleLoadInfraDetail(id)}
              />

              <InfraReportViewer
                selectedInfraId={selectedInfraId}
                reportDocType={reportDocType}
                reportFormat={reportFormat}
                reportContent={reportContent}
                infraReportHtml={infraReportHtml}
                liveReportHtml={liveReportHtml}
                isLoadingReport={isLoadingReport}
                onChangeDocType={(docType) => {
                  setReportDocType(docType);
                  void fetchReportOrSummary(selectedInfraId, docType, reportFormat);
                }}
                onChangeFormat={(fmt) => {
                  setReportFormat(fmt);
                  void fetchReportOrSummary(selectedInfraId, reportDocType, fmt);
                }}
                onRefresh={() =>
                  void fetchReportOrSummary(selectedInfraId, reportDocType, reportFormat)
                }
              />
            </div>
          ) : (
            <div className="glass-panel p-12 rounded-2xl text-center space-y-3 border border-border-main">
              <Server className="w-12 h-12 text-text-muted mx-auto opacity-50" />
              <h3 className="text-base font-extrabold text-text-main">
                No Migrated Infrastructure Selected
              </h3>
              <p className="text-sm text-text-muted max-w-md mx-auto">
                Choose a migrated cloud infrastructure from the dropdown above to view its live topology map, VM public/private IP addresses, and compliance reports.
              </p>
            </div>
          )}
        </div>
      )}

      {overviewCategory === 'storage' && (
        <ObjectStorageOverviewSection
          migratedStorages={migratedStorages}
          selectedStorageId={selectedStorageId}
          loadedStorageDetail={loadedStorageDetail}
          storageCatalogViewMode={storageCatalogViewMode}
          isLoadingStorages={isLoadingStorages}
          deletingStoragesMap={deletingStoragesMap}
          objectStorageJobs={objectStorageJobs}
          onChangeViewMode={setStorageCatalogViewMode}
          onSelectStorage={setSelectedStorageId}
          onRefresh={() => void loadMigratedStorages()}
          onRequestDeleteStorage={handleOpenStorageDeleteModal}
        />
      )}

      <DeleteInfraModal
        isOpen={showDeleteConfirm}
        infraId={selectedInfraId}
        detectedNlbs={detectedNlbs}
        deleteConfirmText={deleteConfirmText}
        deleteDataDisks={deleteDataDisks}
        isDeleting={isDeleting}
        deleteStage={deleteStage}
        deleteError={deleteError}
        onChangeConfirmText={setDeleteConfirmText}
        onChangeDeleteDataDisks={setDeleteDataDisks}
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => {
          setShowDeleteConfirm(false);
          setDeleteDataDisks(false);
        }}
      />

      <DeleteStorageModal
        isOpen={showStorageDeleteConfirm}
        storageName={targetStorageToDelete}
        confirmText={storageDeleteConfirmText}
        forceDelete={forceDeleteStorage}
        preferAsync={preferAsyncStorageDelete}
        isDeleting={isDeletingStorage}
        error={storageDeleteError}
        onChangeConfirmText={setStorageDeleteConfirmText}
        onChangeForceDelete={setForceDeleteStorage}
        onChangePreferAsync={setPreferAsyncStorageDelete}
        onConfirm={() => void handleConfirmStorageDelete()}
        onClose={() => setShowStorageDeleteConfirm(false)}
      />

      <DeleteNlbConfirmModal
        nlbName={pendingNlbToDelete}
        isDeleting={Boolean(deletingNlbId)}
        onConfirm={() => void handleConfirmDeleteSingleNlb()}
        onClose={() => setPendingNlbToDelete(null)}
      />

      <InfraSshReadyModal
        isOpen={showSshModal}
        selectedInfraId={selectedInfraId}
        isChecking={isCheckingSsh}
        sshError={sshError}
        sshCooldownSec={sshCooldownSec}
        sshReadyData={sshReadyData}
        onRecheck={() => void handleCheckInfraSshReady()}
        onClose={() => setShowSshModal(false)}
      />
    </div>
  );
};
