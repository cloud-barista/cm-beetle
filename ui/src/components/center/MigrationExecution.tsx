'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Layers, Play, Plus, Server, Sparkles, Zap } from 'lucide-react';
import { beetleApi } from '../../api/client';
import {
  calculateJobElapsedSeconds,
  type MigrationJob,
  useMigrationStore,
} from '../../store/migrationStore';
import { extractErrorMessage } from '../../types/beetleApi';
import type { RecommendedInfra } from '../../types/migration';
import { isBuiltInSampleModel } from '../../utils/modelFormat';
import { MigrationSplitScreen } from './MigrationSplitScreen';
import {
  DeleteJobRecordModal,
  SshReadyModal,
  type SshReadyModalState,
} from './execution/ExecutionModals';
import {
  type InfraValidationResult,
  LaunchMigrationModal,
} from './execution/LaunchMigrationModal';
import { MigrationJobDetailPanel } from './execution/MigrationJobDetailPanel';
import { MigrationJobQueue } from './execution/MigrationJobQueue';
import {
  buildEffectiveCloudModel,
  buildSeededNlbList,
  composeSeededName,
  parseProvisionedVmsFromDetail,
  resolveDraftCloudModel,
  resolveEffectiveSourceInfo,
} from './execution/executionUtils';

export const MigrationExecution: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const {
    jobs,
    activeJobId,
    setJobs,
    setActiveJobId,
    removeJob,
    refinedSourceInfra,
    savedSourceModels,
    selectedSourceModel,
    editedCandidate,
    savedCloudModels,
    selectedCloudModel,
    hasUnsavedCloudChanges,
    namespaceId,
    nameSeed,
    fetchSavedSourceModels,
    fetchSavedCloudModels,
    setActiveTab,
    setTargetOverviewInfraId,
  } = useMigrationStore(
    useShallow((s) => ({
      jobs: s.jobs,
      activeJobId: s.activeJobId,
      setJobs: s.setJobs,
      setActiveJobId: s.setActiveJobId,
      removeJob: s.removeJob,
      refinedSourceInfra: s.refinedSourceInfra,
      savedSourceModels: s.savedSourceModels,
      selectedSourceModel: s.selectedSourceModel,
      editedCandidate: s.editedCandidate,
      savedCloudModels: s.savedCloudModels,
      selectedCloudModel: s.selectedCloudModel,
      hasUnsavedCloudChanges: s.hasUnsavedCloudChanges,
      namespaceId: s.namespaceId,
      nameSeed: s.nameSeed,
      fetchSavedSourceModels: s.fetchSavedSourceModels,
      fetchSavedCloudModels: s.fetchSavedCloudModels,
      setActiveTab: s.setActiveTab,
      setTargetOverviewInfraId: s.setTargetOverviewInfraId,
    }))
  );

  const [viewMode, setViewMode] = useState<'standard' | 'split'>('standard');
  const [showLaunchModal, setShowLaunchModal] = useState(false);
  const [customNsId, setCustomNsId] = useState(namespaceId || 'mig01');
  const [customInfraId, setCustomInfraId] = useState('');
  const [customNameSeed, setCustomNameSeed] = useState(nameSeed || '');
  const [preferAsync, setPreferAsync] = useState(true);
  const [useExistingValidation, setUseExistingValidation] = useState(true);
  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<InfraValidationResult | null>(null);
  const [isPreviewingNameSeed, setIsPreviewingNameSeed] = useState(false);
  const [nameSeedPreviewData, setNameSeedPreviewData] = useState<RecommendedInfra | null>(null);
  const [nameSeedPreviewError, setNameSeedPreviewError] = useState<string | null>(null);
  const [probingNlb, setProbingNlb] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [sshCooldownSec, setSshCooldownSec] = useState<number>(0);
  const [sshReadyModal, setSshReadyModal] = useState<SshReadyModalState>({
    open: false,
    infraId: '',
    loading: false,
  });
  const [deleteModalJob, setDeleteModalJob] = useState<MigrationJob | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [, setClockTick] = useState(0);

  const showToast = (msg: string, durationMs = 5000) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), durationMs);
  };

  useEffect(() => {
    fetchSavedCloudModels();
    fetchSavedSourceModels();
  }, [fetchSavedCloudModels, fetchSavedSourceModels]);

  // Update default infraId when selected model changes in launch modal.
  const [prevSelectedCloudModel, setPrevSelectedCloudModel] = useState(selectedCloudModel);
  if (prevSelectedCloudModel !== selectedCloudModel) {
    setPrevSelectedCloudModel(selectedCloudModel);
    if (selectedCloudModel) {
      const modelInfraName = selectedCloudModel.cloudInfraModel?.targetInfra?.name;
      setCustomInfraId(
        modelInfraName || selectedCloudModel.name.toLowerCase().replace(/[^a-z0-9-]/g, '-')
      );
    }
  }

  // Surface completion/failure toasts when global background polling updates job status.
  const prevJobStatusRef = useRef<
    Record<string, { status: MigrationJob['status']; nlbStatus?: MigrationJob['nlbStatus'] }>
  >({});
  useEffect(() => {
    for (const job of jobs) {
      if (job.isSample) continue;
      const prev = prevJobStatusRef.current[job.id];
      if (prev) {
        if (prev.status === 'Handling' && job.status === 'Success') {
          showToast(`🎉 [${job.infraId}] Infrastructure Migration Succeeded!`, 5000);
        } else if (prev.status === 'Handling' && job.status === 'Failed') {
          showToast(
            `✕ [${job.infraId}] Migration Failed: ${job.error || 'Backend provisioning error'}`,
            6000
          );
        } else if (prev.nlbStatus === 'Provisioning' && job.nlbStatus === 'Success') {
          showToast(`🎉 [${job.infraId}] NLB Migration Succeeded!`, 5000);
        } else if (prev.nlbStatus === 'Provisioning' && job.nlbStatus === 'Failed') {
          showToast(`✕ [${job.infraId}] NLB Migration Failed`, 6000);
        }
      }
      prevJobStatusRef.current[job.id] = { status: job.status, nlbStatus: job.nlbStatus };
    }
  }, [jobs]);

  const getDisplayElapsedSeconds = (job: MigrationJob): number =>
    job.status === 'Handling' || job.nlbStatus === 'Provisioning'
      ? calculateJobElapsedSeconds(job)
      : job.elapsedSeconds;

  const hasRunningLocalClockJob = jobs.some(
    (j) => j.status === 'Handling' || j.nlbStatus === 'Provisioning'
  );
  const hasRunningSampleClockJob = jobs.some(
    (j) => j.isSample && (j.status === 'Handling' || j.nlbStatus === 'Provisioning')
  );

  // Local 1s elapsed-time UI clock and demo sample completion (API polling runs >= 10s in useGlobalJobPolling).
  useEffect(() => {
    if (!hasRunningLocalClockJob) return;

    const interval = setInterval(() => {
      setClockTick((t) => t + 1);
      if (!hasRunningSampleClockJob) return;

      setJobs((prevJobs) =>
        prevJobs.map((job) => {
          if (!job.isSample) return job;
          const isInfraDone = job.status === 'Success' || job.status === 'Failed';
          const isNlbDone =
            !job.nlbStatus || job.nlbStatus === 'Success' || job.nlbStatus === 'Failed';
          if (isInfraDone && isNlbDone) return job;

          const newElapsed = calculateJobElapsedSeconds(job);
          const cleanedLogs = job.logs.filter((l) => !l.includes('GET /beetle/request/'));

          if (newElapsed >= 30) {
            return {
              ...job,
              status: 'Success',
              elapsedSeconds: newElapsed,
              logs: [
                ...cleanedLogs,
                `GET /beetle/request/${job.reqId} -> Status: Success (Duration: ${newElapsed}s)`,
              ],
              vms: Array.from({ length: job.totalVms }).map((_, i) => ({
                name: `node-${i + 1}`,
                specId: 'c5.large',
                publicIp: `54.180.10.${30 + i}`,
                privateIp: `10.0.1.${100 + i}`,
              })),
            };
          }

          return {
            ...job,
            elapsedSeconds: newElapsed,
            logs: [
              ...cleanedLogs,
              `GET /beetle/request/${job.reqId} -> Status: Handling (Elapsed: ${newElapsed}s)`,
            ],
          };
        })
      );
    }, 1000);

    return () => clearInterval(interval);
  }, [hasRunningLocalClockJob, hasRunningSampleClockJob, setJobs]);

  const hasSshCooldown = sshCooldownSec > 0;
  useEffect(() => {
    if (!hasSshCooldown) return;
    const timer = setInterval(() => {
      setSshCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [hasSshCooldown]);

  const hasUnsavedCloudDraft = Boolean(hasUnsavedCloudChanges && editedCandidate);
  const draftCloudModel = useMemo(
    () =>
      resolveDraftCloudModel({
        hasUnsavedCloudDraft,
        editedCandidate,
        selectedCloudModel,
        selectedSourceModelName: selectedSourceModel?.name,
      }),
    [hasUnsavedCloudDraft, editedCandidate, selectedCloudModel, selectedSourceModel?.name]
  );

  const activeJob = jobs.find((j) => j.id === activeJobId) || jobs[0];
  const runningJobsCount = jobs.filter((j) => j.status === 'Handling').length;
  const completedJobsCount = jobs.filter((j) => j.status === 'Success').length;

  const effectiveSourceInfo = useMemo(
    () =>
      resolveEffectiveSourceInfo({
        selectedCloudModel,
        savedSourceModels,
        selectedSourceModel,
        refinedSourceInfra,
        activeJob,
      }),
    [selectedCloudModel, savedSourceModels, selectedSourceModel, refinedSourceInfra, activeJob]
  );

  // Backfill per-node status and systemMessage from live infra detail for completed jobs.
  const enrichedJobIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (
      !activeJob ||
      activeJob.isSample ||
      activeJob.status !== 'Success' ||
      !activeJob.nsId ||
      !activeJob.infraId
    ) {
      return;
    }
    const needsEnrichment =
      !activeJob.vms ||
      activeJob.vms.length === 0 ||
      activeJob.vms.some(
        (v) =>
          !v.status ||
          ((!v.publicIp || v.publicIp === 'N/A') &&
            (!v.privateIp || v.privateIp === 'N/A') &&
            !v.systemMessage)
      );
    if (!needsEnrichment || enrichedJobIdsRef.current.has(activeJob.id)) {
      return;
    }
    enrichedJobIdsRef.current.add(activeJob.id);

    beetleApi
      .getMigratedInfraDetail(activeJob.nsId, activeJob.infraId)
      .then((detail) => {
        const updatedVms = parseProvisionedVmsFromDetail(detail);
        if (updatedVms.length > 0) {
          setJobs((prev) =>
            prev.map((j) => (j.id === activeJob.id ? { ...j, vms: updatedVms } : j))
          );
        }
      })
      .catch(() => {
        // Ignore transient detail fetch error.
      });
  }, [activeJob, setJobs]);

  const handleOpenLaunchModal = () => {
    const isStaleDraftSelected = Boolean(
      selectedCloudModel &&
        String(selectedCloudModel.id).startsWith('candidate-') &&
        !hasUnsavedCloudDraft
    );
    if (!selectedCloudModel || isStaleDraftSelected) {
      if (draftCloudModel) {
        useMigrationStore.setState({ selectedCloudModel: draftCloudModel });
      } else if (savedCloudModels.length > 0) {
        const preferred =
          savedCloudModels.find((m) => !isBuiltInSampleModel(m)) || savedCloudModels[0];
        useMigrationStore.setState({ selectedCloudModel: preferred });
      } else if (isStaleDraftSelected) {
        useMigrationStore.setState({ selectedCloudModel: null });
      }
    }
    setValidationResult(null);
    setNameSeedPreviewData(null);
    setNameSeedPreviewError(null);
    setShowLaunchModal(true);
  };

  const handleProbeNlbHealth = async (job: MigrationJob) => {
    setProbingNlb(true);
    const nlbId =
      job.targetNlbList?.[0]?.targetGroup?.nodeGroupId ||
      job.targetNlbList?.[0]?.name ||
      `${job.infraId}-nlb`;
    try {
      const res = await beetleApi.getNlbHealth(job.nsId, job.infraId, nlbId);
      const statusText = res.data?.status || (res.success ? 'Healthy' : 'Unhealthy');
      setJobs((prev) =>
        prev.map((j) =>
          j.id === job.id
            ? {
                ...j,
                nlbHealth: {
                  healthy: res.success && !res.error,
                  status: statusText,
                  checkedAt: new Date().toLocaleTimeString(),
                },
                logs: [...j.logs, `GET /nlb/${nlbId}/healthz -> Status: ${statusText}`],
              }
            : j
        )
      );
    } catch (err: unknown) {
      console.warn('Probe health error:', extractErrorMessage(err, 'NLB health check failed'));
    } finally {
      setProbingNlb(false);
    }
  };

  const handlePreviewNameSeed = async () => {
    if (!selectedCloudModel) {
      setNameSeedPreviewError('Please select a Target Cloud Model first.');
      return;
    }
    setIsPreviewingNameSeed(true);
    setNameSeedPreviewError(null);
    try {
      const effectiveModel = buildEffectiveCloudModel(
        selectedCloudModel.cloudInfraModel,
        customInfraId
      );
      const res = await beetleApi.previewNameSeed(customNameSeed, effectiveModel);
      if (res.success && res.data) {
        setNameSeedPreviewData(res.data);
      } else {
        setNameSeedPreviewData(null);
        setNameSeedPreviewError(res.error || 'NameSeed preview failed.');
      }
    } catch (err: unknown) {
      setNameSeedPreviewData(null);
      setNameSeedPreviewError(extractErrorMessage(err, 'NameSeed preview failed.'));
    } finally {
      setIsPreviewingNameSeed(false);
    }
  };

  const handleValidateInfra = async () => {
    if (!selectedCloudModel) {
      setValidationResult({
        checked: true,
        valid: false,
        issues: [],
        error: 'Please select a Target Cloud Infra Model first.',
      });
      return;
    }
    setIsValidating(true);
    setValidationResult(null);
    try {
      let modelToValidate = buildEffectiveCloudModel(
        selectedCloudModel.cloudInfraModel,
        customInfraId
      );
      const trimmedSeed = customNameSeed.trim();
      if (trimmedSeed.length > 0) {
        const previewRes = await beetleApi.previewNameSeed(trimmedSeed, modelToValidate);
        if (!previewRes.success || !previewRes.data) {
          setValidationResult({
            checked: true,
            valid: false,
            issues: [],
            error: previewRes.error || 'Invalid NameSeed.',
          });
          return;
        }
        modelToValidate = previewRes.data;
      }

      const res = await beetleApi.validateInfra(
        customNsId || 'mig01',
        modelToValidate,
        useExistingValidation
      );
      setValidationResult({
        checked: true,
        valid: res.valid,
        issues: res.issues || [],
        error: res.error,
      });
    } catch (err: unknown) {
      setValidationResult({
        checked: true,
        valid: false,
        issues: [],
        error: extractErrorMessage(err, 'Validation failed due to an unexpected error.'),
      });
    } finally {
      setIsValidating(false);
    }
  };

  const handleConfirmLaunch = async () => {
    if (!selectedCloudModel) {
      showToast('Please select a Target Cloud Infra Model first.', 4000);
      return;
    }

    const effectiveModel = buildEffectiveCloudModel(
      selectedCloudModel.cloudInfraModel,
      customInfraId
    );
    const trimmedSeed = customNameSeed.trim();
    const jobId = `job-${Date.now().toString().slice(-6)}`;
    const baseInfraName = effectiveModel.targetInfra?.name || selectedCloudModel.name;
    const targetInfraId = composeSeededName(baseInfraName, trimmedSeed);
    const seededTargetNlbList = buildSeededNlbList(effectiveModel.targetNlbList, trimmedSeed);

    const params = new URLSearchParams();
    if (trimmedSeed.length > 0) {
      params.set('nameSeed', trimmedSeed);
    }
    params.set('useExisting', String(useExistingValidation));
    const queryStr = params.toString();

    const newJob: MigrationJob = {
      id: jobId,
      reqId: '',
      infraId: targetInfraId,
      nsId: customNsId,
      nameSeed: trimmedSeed,
      csp: effectiveModel.targetCloud.csp.toUpperCase(),
      region: effectiveModel.targetCloud.region,
      status: 'Handling',
      startTime: new Date().toISOString(),
      createdAtMs: Date.now(),
      elapsedSeconds: 0,
      nodeGroupsCount: effectiveModel?.targetInfra?.nodeGroups?.length || 0,
      totalVms: (effectiveModel?.targetInfra?.nodeGroups || []).reduce(
        (acc, ng) => acc + (ng.nodeGroupSize || 0),
        0
      ),
      targetNlbList: seededTargetNlbList,
      nlbStatus: seededTargetNlbList.length > 0 ? 'Idle' : undefined,
      logs: [
        `POST /beetle/migration/ns/${customNsId}/infra?${queryStr}`,
        'Submitting async migration request to CM-Beetle...',
      ],
    };

    setJobs((prev) => [newJob, ...prev]);
    setActiveJobId(jobId);
    setShowLaunchModal(false);

    const res = await beetleApi.executeMigration(
      customNsId,
      trimmedSeed,
      effectiveModel,
      useExistingValidation,
      selectedCloudModel.lineage
    );
    if (!res.success) {
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: 'Failed',
                error: res.error || 'Migration failed (Resource already exists or validation failed)',
                logs: [
                  `POST /beetle/migration/ns/${customNsId}/infra?${queryStr}`,
                  `Request Failed: ${res.error || 'Resource already exists or validation failed'}`,
                ],
              }
            : j
        )
      );
      showToast(`✕ Migration Failed: ${res.error || 'Resource already exists'}`, 6000);
    } else if (res.reqId) {
      const realReqId = res.reqId;
      const boundAtMs = Date.now();
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                reqId: realReqId,
                createdAtMs: boundAtMs,
                logs: [
                  `POST /beetle/migration/ns/${customNsId}/infra?${queryStr}`,
                  `HTTP 202 Accepted (ReqID: ${realReqId}, Status: Handling)`,
                  `GET /beetle/request/${realReqId}?brief=true -> Status: Handling (Elapsed: 0s)`,
                ],
              }
            : j
        )
      );
    }
  };

  const handleCheckSshReady = async (filterNodeName?: string) => {
    if (!activeJob) return;
    setSshReadyModal((prev) => ({
      open: true,
      infraId: activeJob.infraId,
      filterNodeName,
      loading: true,
      response: prev.infraId === activeJob.infraId ? prev.response : undefined,
      error: undefined,
    }));

    const res = await beetleApi.checkInfraSshReady(activeJob.nsId, activeJob.infraId, 'detail');
    if (res.retryAfterSeconds) {
      setSshCooldownSec(res.retryAfterSeconds);
    } else if (res.success) {
      setSshCooldownSec(30);
    }

    setSshReadyModal((prev) => ({
      ...prev,
      open: true,
      infraId: activeJob.infraId,
      filterNodeName,
      loading: false,
      response: res.data || prev.response,
      error: res.error,
    }));
  };

  const handleOpenDeleteModal = (job: MigrationJob, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setDeleteModalJob(job);
    setDeleteConfirmText('');
  };

  const handleConfirmDeleteRecord = () => {
    if (!deleteModalJob || deleteConfirmText !== deleteModalJob.infraId) return;
    removeJob(deleteModalJob.id);
    showToast(`🗑️ Migration request record [${deleteModalJob.infraId}] deleted from Queue.`, 5000);
    setDeleteModalJob(null);
    setDeleteConfirmText('');
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {toastMsg && (
        <div className="fixed top-20 right-6 z-50 bg-slate-900 border border-emerald-500/40 text-emerald-400 p-4 rounded-2xl shadow-2xl flex items-center gap-3 animate-slide-in">
          <Sparkles className="w-5 h-5 text-emerald-400" />
          <span className="text-sm font-bold">{toastMsg}</span>
        </div>
      )}

      {/* 1. Single-Line Tab Description Box */}
      <div className="glass-panel px-6 py-4.5 rounded-2xl border border-border-main flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-2 shrink-0">
          <Play className="w-5 h-5 text-emerald-500" />
          <h2 className="text-base font-extrabold text-text-main tracking-tight">
            Target Cloud Migration
          </h2>
        </div>
        <span className="text-sm text-text-muted">
          Execute target cloud infrastructure migrations, monitor real-time migration status, and inspect provisioned Node access points.
        </span>
      </div>

      {/* 2. Dedicated Action Control Box */}
      <div className="glass-panel p-4 rounded-2xl border border-border-main flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleOpenLaunchModal}
            className="px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-slate-950 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer shadow-lg shadow-emerald-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>Launch New Infrastructure Migration</span>
          </button>

          <div className="px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-xs font-bold font-mono text-text-main flex items-center gap-2">
            <Zap className="w-4 h-4 text-emerald-500" />
            <span>
              Active Migration Jobs ({runningJobsCount} Running / {completedJobsCount} Completed)
            </span>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-border-main bg-bg-panel p-1 text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setViewMode('standard')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'standard'
                ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/40'
                : 'text-text-muted hover:text-text-main'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Standard View</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('split')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'split'
                ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/40'
                : 'text-text-muted hover:text-text-main'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>16:9 Split View</span>
          </button>
        </div>
      </div>

      <MigrationJobQueue
        jobs={jobs}
        activeJob={activeJob}
        getDisplayElapsedSeconds={getDisplayElapsedSeconds}
        onSelectJob={setActiveJobId}
        onDeleteJob={handleOpenDeleteModal}
        onBack={onBack}
      />

      {viewMode === 'split' && (
        <MigrationSplitScreen
          sourceNodes={effectiveSourceInfo.nodes}
          sourceModelName={effectiveSourceInfo.modelName}
          selectedCloudModel={selectedCloudModel}
          activeJob={activeJob}
          sshReadyResponse={sshReadyModal.response}
          sshCooldownSec={sshCooldownSec}
          sshLoading={sshReadyModal.loading}
          onCheckSshReady={handleCheckSshReady}
        />
      )}

      {activeJob && (
        <MigrationJobDetailPanel
          activeJob={activeJob}
          selectedCloudModel={selectedCloudModel}
          elapsedSeconds={getDisplayElapsedSeconds(activeJob)}
          sshResponse={sshReadyModal.response}
          sshCooldownSec={sshCooldownSec}
          sshLoading={sshReadyModal.loading}
          probingNlb={probingNlb}
          onDeleteJob={(job) => handleOpenDeleteModal(job)}
          onCheckSshReady={handleCheckSshReady}
          onViewInOverview={(infraId) => {
            setTargetOverviewInfraId(infraId);
            setActiveTab('overview');
          }}
          onProbeNlbHealth={handleProbeNlbHealth}
          onBack={onBack}
        />
      )}

      <LaunchMigrationModal
        isOpen={showLaunchModal}
        selectedCloudModel={selectedCloudModel}
        draftCloudModel={draftCloudModel}
        savedCloudModels={savedCloudModels}
        customNsId={customNsId}
        customInfraId={customInfraId}
        customNameSeed={customNameSeed}
        preferAsync={preferAsync}
        useExistingValidation={useExistingValidation}
        isValidating={isValidating}
        validationResult={validationResult}
        isPreviewingNameSeed={isPreviewingNameSeed}
        nameSeedPreviewData={nameSeedPreviewData}
        nameSeedPreviewError={nameSeedPreviewError}
        onSelectCloudModel={(model) => {
          useMigrationStore.setState({ selectedCloudModel: model });
          setValidationResult(null);
          setNameSeedPreviewData(null);
        }}
        onChangeNsId={(nsId) => {
          setCustomNsId(nsId);
          setValidationResult(null);
        }}
        onChangeInfraId={(infraId) => {
          setCustomInfraId(infraId);
          setNameSeedPreviewData(null);
          setValidationResult(null);
        }}
        onChangeNameSeed={(seed) => {
          setCustomNameSeed(seed);
          setNameSeedPreviewData(null);
          setValidationResult(null);
        }}
        onChangePreferAsync={setPreferAsync}
        onChangeUseExisting={(useExisting) => {
          setUseExistingValidation(useExisting);
          setValidationResult(null);
        }}
        onPreviewNameSeed={handlePreviewNameSeed}
        onHideNameSeedPreview={() => setNameSeedPreviewData(null)}
        onValidateInfra={handleValidateInfra}
        onConfirmLaunch={handleConfirmLaunch}
        onClose={() => setShowLaunchModal(false)}
      />

      <SshReadyModal
        state={sshReadyModal}
        sshCooldownSec={sshCooldownSec}
        onRecheck={handleCheckSshReady}
        onClose={() => setSshReadyModal((prev) => ({ ...prev, open: false }))}
      />

      <DeleteJobRecordModal
        job={deleteModalJob}
        confirmText={deleteConfirmText}
        onChangeConfirmText={setDeleteConfirmText}
        onConfirm={handleConfirmDeleteRecord}
        onClose={() => {
          setDeleteModalJob(null);
          setDeleteConfirmText('');
        }}
      />
    </div>
  );
};
