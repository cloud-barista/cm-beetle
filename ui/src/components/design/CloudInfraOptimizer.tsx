'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AlertTriangle, Compass, Copy, Loader2, X } from 'lucide-react';
import { beetleApi, pickPreferredKoreaRegion, tumblebugApi } from '../../api/client';
import { useMigrationStore } from '../../store/migrationStore';
import { extractErrorMessage } from '../../types/beetleApi';
import type {
  OnpremInfra,
  OnpremModelEnvelope,
  OnpremNetwork,
  OnpremNode,
  RecommendedInfra,
} from '../../types/migration';
import { estimateCandidateMonthlyCost } from '../../utils/costEstimate';
import {
  buildDefaultModelName,
  cleanModelDisplayName,
  isBuiltInSampleModel,
  resolveModelStageKind,
  resolveValidTargetInfraName,
} from '../../utils/modelFormat';
import { ActiveModelBanner } from '../common/ActiveModelBanner';
import { DeleteModelConfirmModal } from '../common/DeleteModelConfirmModal';
import { ModelToast } from '../common/ModelToast';
import { SaveRevisionModal } from '../common/SaveRevisionModal';
import { UnsavedConfirmModal } from '../common/UnsavedConfirmModal';
import { TopologyFlowGraph } from './TopologyFlowGraph';
import { CandidateComparisonSection } from './optimizer/CandidateComparisonSection';
import {
  CompareCandidatesModal,
  DryRunValidationModal,
  type DryRunResultState,
} from './optimizer/OptimizerModals';
import { Step1TargetSelection } from './optimizer/Step1TargetSelection';
import { StructuredTopologyView } from './optimizer/StructuredTopologyView';
import {
  TargetResourceEditor,
  type NamingValidationState,
} from './optimizer/TargetResourceEditor';
import {
  extractCloudInfraPayload,
  formatRecommendPhase,
  getSourceModelSig,
  normalizeCandidateForExport,
  summarizeCandidateGpu,
} from './optimizer/candidateUtils';

function currentTimestampMs(): number {
  return Date.now();
}

export const CloudInfraOptimizer: React.FC<{ onNext?: () => void; onBack?: () => void }> = ({
  onNext,
  onBack,
}) => {
  const {
    savedSourceModels,
    selectedSourceModel,
    unsavedSourceDraft,
    unsavedPlanningDraft,
    targetPairs,
    recommendationMode,
    setRecommendationMode,
    cachedMultiCandidates,
    setCachedMultiCandidates,
    cachedMultiPairs,
    setCachedMultiPairs,
    recommendationLimit,
    setRecommendationLimit,
    minMatchRate,
    setMinMatchRate,
    recommendationCandidates,
    selectedCandidateIndex,
    editedCandidate,
    fetchSavedSourceModels,
    selectSourceModel,
    setDesiredCsp,
    setDesiredRegion,
    setTargetPairs,
    addTargetPair,
    removeTargetPair,
    updateTargetPair,
    triggerRecommendation,
    selectCandidate,
    updateEditedCandidate: storeUpdateEditedCandidate,
    saveCloudModel,
    updateCloudModel,
    deleteCloudModel,
    clearCustomCloudModels,
    savedCloudModels,
    selectedCloudModel,
    hasUnsavedCloudChanges: hasUnsavedChanges,
    setHasUnsavedCloudChanges: setHasUnsavedChanges,
    selectCloudModel,
    fetchSavedCloudModels,
    tumblebugProviders,
    tumblebugRegions,
    fetchTumblebugProviders,
    clearRecommendationError,
    recommendationProgress,
    recommendationError,
    namespaceId,
    isRecommending,
  } = useMigrationStore(
    useShallow((s) => ({
      savedSourceModels: s.savedSourceModels,
      selectedSourceModel: s.selectedSourceModel,
      unsavedSourceDraft: s.unsavedSourceDraft,
      unsavedPlanningDraft: s.unsavedPlanningDraft,
      targetPairs: s.targetPairs,
      recommendationMode: s.recommendationMode,
      setRecommendationMode: s.setRecommendationMode,
      cachedMultiCandidates: s.cachedMultiCandidates,
      setCachedMultiCandidates: s.setCachedMultiCandidates,
      cachedMultiPairs: s.cachedMultiPairs,
      setCachedMultiPairs: s.setCachedMultiPairs,
      recommendationLimit: s.recommendationLimit,
      setRecommendationLimit: s.setRecommendationLimit,
      minMatchRate: s.minMatchRate,
      setMinMatchRate: s.setMinMatchRate,
      recommendationCandidates: s.recommendationCandidates,
      selectedCandidateIndex: s.selectedCandidateIndex,
      editedCandidate: s.editedCandidate,
      fetchSavedSourceModels: s.fetchSavedSourceModels,
      selectSourceModel: s.selectSourceModel,
      setDesiredCsp: s.setDesiredCsp,
      setDesiredRegion: s.setDesiredRegion,
      setTargetPairs: s.setTargetPairs,
      addTargetPair: s.addTargetPair,
      removeTargetPair: s.removeTargetPair,
      updateTargetPair: s.updateTargetPair,
      triggerRecommendation: s.triggerRecommendation,
      selectCandidate: s.selectCandidate,
      updateEditedCandidate: s.updateEditedCandidate,
      saveCloudModel: s.saveCloudModel,
      updateCloudModel: s.updateCloudModel,
      deleteCloudModel: s.deleteCloudModel,
      clearCustomCloudModels: s.clearCustomCloudModels,
      savedCloudModels: s.savedCloudModels,
      selectedCloudModel: s.selectedCloudModel,
      hasUnsavedCloudChanges: s.hasUnsavedCloudChanges,
      setHasUnsavedCloudChanges: s.setHasUnsavedCloudChanges,
      selectCloudModel: s.selectCloudModel,
      fetchSavedCloudModels: s.fetchSavedCloudModels,
      tumblebugProviders: s.tumblebugProviders,
      tumblebugRegions: s.tumblebugRegions,
      fetchTumblebugProviders: s.fetchTumblebugProviders,
      clearRecommendationError: s.clearRecommendationError,
      recommendationProgress: s.recommendationProgress,
      recommendationError: s.recommendationError,
      namespaceId: s.namespaceId,
      isRecommending: s.isRecommending,
    }))
  );

  const [recommendClockMs, setRecommendClockMs] = useState<number>(() => currentTimestampMs());
  const [isValidatingDryRun, setIsValidatingDryRun] = useState(false);
  const [dryRunResult, setDryRunResult] = useState<DryRunResultState>({ open: false, issues: [] });
  const [namingValidation, setNamingValidation] = useState<NamingValidationState>({});

  const initialSourceModel = selectedSourceModel || savedSourceModels[0] || null;
  const [pendingSourceModelId, setPendingSourceModelId] = useState<string>(
    () => initialSourceModel?.id || ''
  );
  const [loadedSourceSig, setLoadedSourceSig] = useState<string>(() =>
    getSourceModelSig(initialSourceModel)
  );
  const [pendingCloudModelId, setPendingCloudModelId] = useState<string>(
    selectedCloudModel?.id || ''
  );
  const [loadedCloudModelId, setLoadedCloudModelId] = useState<string>('');
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [showSaveTargetModal, setShowSaveTargetModal] = useState(false);
  const [showUnsavedNextModal, setShowUnsavedNextModal] = useState(false);
  const [showOverwriteTargetLoadModal, setShowOverwriteTargetLoadModal] = useState(false);
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<'success' | 'error'>('success');
  const [pairRegionsMap, setPairRegionsMap] = useState<
    Record<string, { id: string; name: string }[]>
  >({});

  const [tunedNodes, setTunedNodes] = useState<OnpremNode[]>(() =>
    initialSourceModel?.onpremiseInfraModel?.nodes
      ? (JSON.parse(JSON.stringify(initialSourceModel.onpremiseInfraModel.nodes)) as OnpremNode[])
      : []
  );
  const [tunedNetwork, setTunedNetwork] = useState<OnpremNetwork | null>(() =>
    initialSourceModel?.onpremiseInfraModel?.network
      ? (JSON.parse(
          JSON.stringify(initialSourceModel.onpremiseInfraModel.network)
        ) as OnpremNetwork)
      : null
  );
  const [activeStep, setActiveStep] = useState<number>(() =>
    editedCandidate && recommendationCandidates.length > 0 ? 2 : 1
  );
  const [recommendMode, setRecommendMode] = useState<'new' | 'saved'>('new');
  const [topologyViewMode, setTopologyViewMode] = useState<'structured' | 'graph'>('structured');
  const [isTargetJsonOpen, setIsTargetJsonOpen] = useState(false);
  const [isTargetJsonCopied, setIsTargetJsonCopied] = useState(false);

  const updateEditedCandidate = (updated: RecommendedInfra) => {
    setHasUnsavedChanges(true);
    storeUpdateEditedCandidate(updated);
  };

  useEffect(() => {
    fetchSavedSourceModels();
    fetchSavedCloudModels();
    fetchTumblebugProviders();
  }, [fetchSavedSourceModels, fetchSavedCloudModels, fetchTumblebugProviders]);

  const pairRegionsMapRef = useRef(pairRegionsMap);
  useEffect(() => {
    pairRegionsMapRef.current = pairRegionsMap;
  }, [pairRegionsMap]);

  useEffect(() => {
    (targetPairs || []).forEach(async (pair) => {
      if (pair.csp && !pairRegionsMapRef.current[pair.csp]) {
        try {
          const regions = await tumblebugApi.getRegions(pair.csp);
          setPairRegionsMap((prev) => ({ ...prev, [pair.csp]: regions }));
        } catch (err: unknown) {
          console.warn(
            `Failed to fetch regions for ${pair.csp}:`,
            extractErrorMessage(err, 'Region fetch failed')
          );
        }
      }
    });
  }, [targetPairs]);

  useEffect(() => {
    if (!isRecommending) return;
    const timer = setInterval(() => {
      setRecommendClockMs(currentTimestampMs());
    }, 1000);
    return () => clearInterval(timer);
  }, [isRecommending]);

  useEffect(() => {
    if (
      savedCloudModels.some(
        (m) =>
          m.name === 'Unnamed Design' ||
          m.id.startsWith('cloud-model-') ||
          m.id.startsWith('art-tgt-') ||
          !m.cloudInfraModel
      )
    ) {
      fetchSavedCloudModels();
    }
  }, [savedCloudModels, fetchSavedCloudModels]);

  const bindSourceModelState = (model: OnpremModelEnvelope | null) => {
    if (!model || !model.onpremiseInfraModel) {
      setPendingSourceModelId('');
      setLoadedSourceSig('');
      setTunedNodes([]);
      setTunedNetwork(null);
      return;
    }
    const clonedNodes = JSON.parse(
      JSON.stringify(model.onpremiseInfraModel.nodes || [])
    ) as OnpremNode[];
    const clonedNetwork = JSON.parse(
      JSON.stringify(model.onpremiseInfraModel.network || { ipv4Networks: {}, ipv6Networks: {} })
    ) as OnpremNetwork;
    setPendingSourceModelId(model.id);
    setLoadedSourceSig(getSourceModelSig(model));
    setTunedNodes(clonedNodes);
    setTunedNetwork(clonedNetwork);
  };

  const draftSourceModels: OnpremModelEnvelope[] = [
    unsavedPlanningDraft,
    unsavedSourceDraft,
  ].filter(Boolean) as OnpremModelEnvelope[];
  const allSelectableSourceModels: OnpremModelEnvelope[] = [
    ...draftSourceModels,
    ...savedSourceModels,
  ];

  if (selectedSourceModel) {
    const nextSig = getSourceModelSig(selectedSourceModel);
    if (nextSig !== loadedSourceSig) {
      bindSourceModelState(selectedSourceModel);
    }
  }

  const missingPendingSource = Boolean(
    pendingSourceModelId && !allSelectableSourceModels.some((m) => m.id === pendingSourceModelId)
  );
  const fallbackSourceModel = missingPendingSource
    ? (selectedSourceModel && allSelectableSourceModels.find((m) => m.id === selectedSourceModel.id)) ||
      allSelectableSourceModels[0] ||
      null
    : null;
  if (missingPendingSource) {
    bindSourceModelState(fallbackSourceModel);
  }
  useEffect(() => {
    if (missingPendingSource) {
      selectSourceModel(fallbackSourceModel);
    }
  }, [missingPendingSource, fallbackSourceModel, selectSourceModel]);

  const userPlanningModels = savedSourceModels.filter(
    (m) => !isBuiltInSampleModel(m) && m.stage === 'planning'
  );
  const userSourceModels = savedSourceModels.filter(
    (m) => !isBuiltInSampleModel(m) && m.stage !== 'planning'
  );
  const sampleSourceModels = savedSourceModels.filter((m) => isBuiltInSampleModel(m));
  const pendingSourceModel =
    allSelectableSourceModels.find((m) => m.id === pendingSourceModelId) || null;

  const validSavedCloudModels = savedCloudModels.filter((m) => m && m.name !== 'Unnamed Design');
  const userTargetModels = validSavedCloudModels.filter((m) => !isBuiltInSampleModel(m));
  const sampleTargetModels = validSavedCloudModels.filter((m) => isBuiltInSampleModel(m));

  const targetModelSyncKey = `${selectedCloudModel?.id || ''}|${userTargetModels.length}|${validSavedCloudModels.length}|${loadedCloudModelId}`;
  const [prevTargetModelSyncKey, setPrevTargetModelSyncKey] = useState(targetModelSyncKey);
  if (prevTargetModelSyncKey !== targetModelSyncKey) {
    setPrevTargetModelSyncKey(targetModelSyncKey);
    if (selectedCloudModel?.id && !String(selectedCloudModel.id).startsWith('candidate-')) {
      setPendingCloudModelId(selectedCloudModel.id);
    } else if (
      (!pendingCloudModelId || isBuiltInSampleModel(pendingCloudModelId)) &&
      !loadedCloudModelId &&
      userTargetModels.length > 0
    ) {
      setPendingCloudModelId(userTargetModels[userTargetModels.length - 1].id);
    } else if (!pendingCloudModelId && validSavedCloudModels.length > 0) {
      setPendingCloudModelId(validSavedCloudModels[0].id);
    }
  }

  const pendingCloudModel =
    validSavedCloudModels.find((m) => m.id === pendingCloudModelId) || null;
  const isTargetAlreadyLoaded =
    recommendMode === 'saved' &&
    Boolean(loadedCloudModelId) &&
    Boolean(pendingCloudModel) &&
    loadedCloudModelId === pendingCloudModel?.id &&
    !hasUnsavedChanges;

  const candidateGpuSummary = useMemo(
    () => summarizeCandidateGpu(editedCandidate),
    [editedCandidate]
  );

  const hasDuplicatePairs = (() => {
    const seen = new Set<string>();
    for (const pair of targetPairs || []) {
      const key = `${pair.csp.toLowerCase()}/${pair.region.toLowerCase()}`;
      if (seen.has(key)) return true;
      seen.add(key);
    }
    return false;
  })();

  const getCspDefaultRegion = async (csp: string): Promise<string> => {
    const key = (csp || '').toLowerCase();
    let regions = pairRegionsMap[key] || pairRegionsMap[csp];
    if (!regions || regions.length === 0) {
      try {
        regions = await tumblebugApi.getRegions(key);
        if (regions && regions.length > 0) {
          setPairRegionsMap((prev) => ({ ...prev, [key]: regions, [csp]: regions }));
        }
      } catch (err: unknown) {
        console.warn(
          `Failed to fetch regions for ${key}:`,
          extractErrorMessage(err, 'Region fetch failed')
        );
      }
    }
    return pickPreferredKoreaRegion(key, regions);
  };

  const handlePairCspChange = async (index: number, newCsp: string) => {
    const defaultRegion = await getCspDefaultRegion(newCsp);
    updateTargetPair(index, newCsp, defaultRegion);
  };

  const handleAddNextPair = async () => {
    if ((targetPairs || []).length >= 10) return;
    const availableCsps =
      tumblebugProviders && tumblebugProviders.length > 0
        ? tumblebugProviders
        : ['aws', 'azure', 'gcp', 'alibaba', 'ncp'];
    const usedCsps = (targetPairs || []).map((p) => p.csp.toLowerCase());
    const nextCsp = availableCsps.find((c) => !usedCsps.includes(c.toLowerCase())) || availableCsps[0];
    const defaultRegion = await getCspDefaultRegion(nextCsp);
    addTargetPair(nextCsp, defaultRegion);
  };

  const handleSwitchMode = (mode: 'multi' | 'single') => {
    if (mode === recommendationMode) return;
    setRecommendationMode(mode);
    if (mode === 'single') {
      if ((targetPairs || []).length > 1) {
        setCachedMultiPairs(targetPairs);
      }
      const firstPair =
        targetPairs && targetPairs.length > 0
          ? targetPairs[0]
          : { csp: 'aws', region: 'ap-northeast-2' };
      setTargetPairs([firstPair]);
    } else if (cachedMultiPairs && cachedMultiPairs.length >= 2) {
      setTargetPairs(cachedMultiPairs);
    } else if ((targetPairs || []).length < 2) {
      const first =
        targetPairs && targetPairs.length > 0
          ? targetPairs[0]
          : { csp: 'aws', region: 'ap-northeast-2' };
      const secondCsp = first.csp.toLowerCase() === 'aws' ? 'gcp' : 'aws';
      const secondRegion = secondCsp === 'gcp' ? 'asia-northeast3' : 'ap-northeast-2';
      setTargetPairs([first, { csp: secondCsp, region: secondRegion }]);
    }
  };

  const handleApplyGlobalBig3 = () => {
    const global3 = [
      { csp: 'aws', region: 'ap-northeast-2' },
      { csp: 'gcp', region: 'asia-northeast3' },
      { csp: 'azure', region: 'koreacentral' },
    ];
    setTargetPairs(global3);
    global3.forEach((p) => {
      tumblebugApi
        .getRegions(p.csp)
        .then((regs) => {
          if (regs && regs.length > 0) {
            setPairRegionsMap((prev) => ({ ...prev, [p.csp]: regs }));
          }
        })
        .catch(() => {});
    });
  };

  const handleApplyDomesticBig2 = async () => {
    const ncpRegion = await getCspDefaultRegion('ncp');
    const nhnRegion = await getCspDefaultRegion('nhn');
    setTargetPairs([
      { csp: 'ncp', region: ncpRegion },
      { csp: 'nhn', region: nhnRegion },
    ]);
  };

  const handleResetToDefaultMultiPairs = () => {
    setTargetPairs([
      { csp: 'aws', region: 'ap-northeast-2' },
      { csp: 'gcp', region: 'asia-northeast3' },
    ]);
  };

  const handleSelectSourceModel = (nextId: string) => {
    if (!nextId) {
      selectSourceModel(null);
      bindSourceModelState(null);
      return;
    }
    const chosen = allSelectableSourceModels.find((m) => m.id === nextId) || null;
    if (!chosen) return;
    selectSourceModel(chosen);
    bindSourceModelState(chosen);
  };

  const handleRecommend = async () => {
    selectCloudModel(null);
    setLoadedCloudModelId('');
    if (tunedNodes.length === 0) return;
    const sourceNlbs = selectedSourceModel?.onpremiseInfraModel?.nlbs;
    const sourceInfra: OnpremInfra = {
      nodes: tunedNodes,
      network: tunedNetwork ||
        selectedSourceModel?.onpremiseInfraModel?.network || {
          ipv4Networks: {},
          ipv6Networks: {},
        },
      nlbs: sourceNlbs && sourceNlbs.length > 0 ? sourceNlbs : undefined,
    };
    await triggerRecommendation(sourceInfra);
    const { recommendationCandidates: latestCandidates, recommendationError: latestErr } =
      useMigrationStore.getState();
    if (latestErr) {
      setToastTone('error');
      setToastMsg(latestErr);
      return;
    }
    setHasUnsavedChanges(latestCandidates.length > 0);
    setActiveStep(2);
  };

  const handleDeepDiveWithCsp = async (csp: string, region: string) => {
    setCachedMultiCandidates(recommendationCandidates);
    setCachedMultiPairs(targetPairs);
    setRecommendationMode('single');
    setTargetPairs([{ csp, region }]);
    setRecommendationLimit(5);
    const sourceNlbs = selectedSourceModel?.onpremiseInfraModel?.nlbs;
    const sourceInfra: OnpremInfra = {
      nodes:
        tunedNodes.length > 0 ? tunedNodes : selectedSourceModel?.onpremiseInfraModel?.nodes || [],
      network: tunedNetwork ||
        selectedSourceModel?.onpremiseInfraModel?.network || {
          ipv4Networks: {},
          ipv6Networks: {},
        },
      nlbs: sourceNlbs && sourceNlbs.length > 0 ? sourceNlbs : undefined,
    };
    const totalNodes = sourceInfra.nodes?.length || 0;
    const startedAtMs = currentTimestampMs();
    useMigrationStore.setState({
      isRecommending: true,
      recommendationCandidates: [],
      editedCandidate: null,
      recommendationError: null,
      recommendationProgress: {
        reqId: '',
        status: 'Submitting',
        totalNodes,
        targetCount: 1,
        startedAtMs,
      },
    });
    try {
      const candidates = await beetleApi.getRecommendations(
        sourceInfra,
        csp,
        region,
        5,
        minMatchRate,
        {
          onProgress: (prog) => {
            useMigrationStore.setState((state) => ({
              recommendationProgress: {
                reqId: prog.reqId,
                status: prog.status,
                totalNodes,
                targetCount: 1,
                startedAtMs: state.recommendationProgress?.startedAtMs || startedAtMs,
                subRequestSummary:
                  prog.subRequestSummary || state.recommendationProgress?.subRequestSummary,
                lastAction:
                  prog.subRequestSummary?.currentAction || state.recommendationProgress?.lastAction,
              },
            }));
          },
        }
      );
      useMigrationStore.setState({
        recommendationCandidates: candidates,
        selectedCandidateIndex: 0,
        editedCandidate: candidates.length > 0 ? candidates[0] : null,
        isRecommending: false,
        recommendationProgress: null,
      });
      setHasUnsavedChanges(candidates.length > 0);
      setActiveStep(2);
    } catch (err: unknown) {
      const errMsg = extractErrorMessage(
        err,
        `Failed to get deep-dive recommendations for ${csp.toUpperCase()}`
      );
      useMigrationStore.setState({
        isRecommending: false,
        recommendationProgress: null,
        recommendationError: errMsg,
      });
      setToastTone('error');
      setToastMsg(errMsg);
    }
  };

  const handleRestoreMultiCandidates = () => {
    if (cachedMultiCandidates && cachedMultiCandidates.length > 0) {
      useMigrationStore.setState({
        recommendationCandidates: cachedMultiCandidates,
        selectedCandidateIndex: 0,
        editedCandidate: cachedMultiCandidates[0],
        targetPairs:
          cachedMultiPairs && cachedMultiPairs.length > 0 ? cachedMultiPairs : targetPairs,
        recommendationMode: 'multi',
        cachedMultiCandidates: null,
        cachedMultiPairs: null,
      });
      setHasUnsavedChanges(true);
      setActiveStep(2);
    }
  };

  const executeLoadDesign = () => {
    if (!pendingCloudModel) return;
    selectCloudModel(pendingCloudModel);
    setLoadedCloudModelId(pendingCloudModel.id);
    const linkedSource = useMigrationStore.getState().selectedSourceModel;
    if (linkedSource?.onpremiseInfraModel) {
      bindSourceModelState(linkedSource);
    }
    const { infra, fallbackCsp, fallbackRegion } = extractCloudInfraPayload(pendingCloudModel);
    if (infra) {
      storeUpdateEditedCandidate(infra);
      useMigrationStore.setState({
        recommendationCandidates: [infra],
        selectedCandidateIndex: 0,
      });
      if (fallbackCsp) {
        setDesiredCsp(fallbackCsp);
      }
      if (fallbackRegion) {
        setDesiredRegion(fallbackRegion);
      }
    }
    setHasUnsavedChanges(false);
    setActiveStep(2);
  };

  const handleLoadDesign = () => {
    if (!pendingCloudModel) return;
    if (editedCandidate && hasUnsavedChanges) {
      setShowOverwriteTargetLoadModal(true);
      return;
    }
    executeLoadDesign();
  };

  const handleDeleteDesign = () => {
    if (!pendingCloudModel || isBuiltInSampleModel(pendingCloudModel)) return;
    setShowDeleteConfirm(true);
  };

  const handleClearAllCustomDesigns = () => {
    const customCount = savedCloudModels.filter((m) => !isBuiltInSampleModel(m)).length;
    if (customCount === 0) return;
    setShowClearAllConfirm(true);
  };

  const handleDryRunValidate = async () => {
    if (!editedCandidate) return;
    setIsValidatingDryRun(true);
    try {
      const res = await beetleApi.validateInfra(namespaceId || 'mig01', editedCandidate, true);
      setDryRunResult({
        open: true,
        valid: res.valid,
        issues: res.issues || [],
        error: res.error,
      });
    } catch (err: unknown) {
      setDryRunResult({
        open: true,
        valid: false,
        issues: [],
        error: extractErrorMessage(err, 'Validation request failed'),
      });
    } finally {
      setIsValidatingDryRun(false);
    }
  };

  const handleAlignResourceNameOnBlur = async (
    resourceType: 'vNet' | 'subnet' | 'sshKey' | 'securityGroup' | 'infra',
    oldName: string,
    newName: string
  ) => {
    if (!editedCandidate || !oldName || !newName || oldName === newName) return;
    setNamingValidation({ loading: true, message: 'Aligning resource references...' });
    try {
      const alignRes = await beetleApi.alignResourceName(
        resourceType,
        oldName,
        newName,
        editedCandidate
      );
      const nextModel = alignRes.success && alignRes.data ? alignRes.data : editedCandidate;
      if (alignRes.success && alignRes.data) {
        updateEditedCandidate(alignRes.data);
      }
      const valRes = await beetleApi.validateNaming(nextModel);
      setNamingValidation({
        loading: false,
        valid: valRes.valid,
        message:
          valRes.message ||
          valRes.error ||
          (valRes.valid
            ? 'Resource naming references aligned'
            : 'Naming reference mismatch detected'),
      });
    } catch (err: unknown) {
      setNamingValidation({
        loading: false,
        valid: false,
        message: extractErrorMessage(err, 'Naming alignment request failed'),
      });
    }
  };

  const handleValidateNaming = async () => {
    if (!editedCandidate) return;
    setNamingValidation({ loading: true, message: 'Validating resource naming references...' });
    try {
      const valRes = await beetleApi.validateNaming(editedCandidate);
      setNamingValidation({
        loading: false,
        valid: valRes.valid,
        message:
          valRes.message ||
          valRes.error ||
          (valRes.valid
            ? 'All resource naming references are valid'
            : 'Naming reference issue detected'),
      });
    } catch (err: unknown) {
      setNamingValidation({
        loading: false,
        valid: false,
        message: extractErrorMessage(err, 'Naming validation failed'),
      });
    }
  };

  const executeProceedToMigration = () => {
    if (editedCandidate) {
      const isSavedModel = Boolean(
        selectedCloudModel && !String(selectedCloudModel.id).startsWith('candidate-')
      );
      if (isSavedModel && !hasUnsavedChanges && selectedCloudModel) {
        useMigrationStore.setState({ selectedCloudModel });
      } else {
        const modelName =
          (isSavedModel ? selectedCloudModel?.name : '') ||
          buildDefaultModelName(
            'target',
            selectedSourceModel?.name,
            editedCandidate.targetCloud?.csp
          );
        useMigrationStore.setState({
          selectedCloudModel: {
            id: 'candidate-draft',
            name: modelName,
            description:
              selectedCloudModel?.description ||
              `Optimized target cloud model for ${editedCandidate.targetCloud?.csp?.toUpperCase() || 'Cloud'} (${editedCandidate.targetCloud?.region || ''})`,
            cloudInfraModel: editedCandidate,
            version: selectedCloudModel?.version || '1.0.0',
            stage: 'target',
            updatedTime: new Date().toISOString(),
          },
        });
      }
    }
    if (onNext) {
      onNext();
    }
  };

  const handleProceedToMigration = () => {
    if (editedCandidate && hasUnsavedChanges) {
      setShowUnsavedNextModal(true);
      return;
    }
    executeProceedToMigration();
  };

  const handleSaveArtifact = async (result: {
    name: string;
    description: string;
    version: string;
    overwriteId: string | null;
  }) => {
    if (!editedCandidate) return;
    const validInfraName = resolveValidTargetInfraName(
      editedCandidate.targetInfra?.name,
      result.name,
      editedCandidate.targetCloud?.csp
    );
    const targetModelToSave: RecommendedInfra = normalizeCandidateForExport({
      ...editedCandidate,
      targetInfra: {
        ...editedCandidate.targetInfra,
        name: validInfraName,
      },
    });
    storeUpdateEditedCandidate(targetModelToSave);

    const savedModel = result.overwriteId
      ? await updateCloudModel(
          result.overwriteId,
          result.name,
          result.description,
          result.version,
          targetModelToSave
        )
      : await saveCloudModel(result.name, result.description, result.version, targetModelToSave);

    if (savedModel) {
      selectCloudModel(savedModel);
      setPendingCloudModelId(savedModel.id);
      setLoadedCloudModelId(savedModel.id);
    }
    setHasUnsavedChanges(false);
    setToastTone('success');
    setToastMsg(
      result.overwriteId
        ? `Target cloud model "${savedModel.name}" (v${savedModel.version || result.version}) updated successfully.`
        : `Target cloud model "${savedModel.name}" (v${savedModel.version || result.version}) saved successfully.`
    );
  };

  const recommendElapsedSec = recommendationProgress?.startedAtMs
    ? Math.max(0, Math.floor((recommendClockMs - recommendationProgress.startedAtMs) / 1000))
    : 0;
  const recommendPhaseText = formatRecommendPhase(
    recommendationProgress?.subRequestSummary?.currentAction || recommendationProgress?.lastAction
  );

  const exportableTargetJson = editedCandidate
    ? JSON.stringify(normalizeCandidateForExport(editedCandidate), null, 2)
    : '';

  return (
    <div className="space-y-6 mx-auto pb-24">
      {/* Top Banner Description Box */}
      <div className="glass-panel px-6 py-4.5 rounded-2xl border border-border-main flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-2 shrink-0">
          <Compass className="w-5 h-5 text-emerald-500" />
          <h2 className="text-base font-extrabold text-text-main tracking-tight">
            Target Cloud Optimizer
          </h2>
        </div>
        <span className="text-sm text-text-muted">
          Generate optimized target cloud recommendations, compare multi-CSP specs & cost estimates, and customize target cloud models.
        </span>
      </div>

      {/* STEP 1: Desired CSP and Region Selection */}
      <Step1TargetSelection
        activeStep={activeStep}
        recommendMode={recommendMode}
        onRecommendModeChange={setRecommendMode}
        pendingSourceModelId={pendingSourceModelId}
        pendingSourceModel={pendingSourceModel}
        draftSourceModels={draftSourceModels}
        userPlanningModels={userPlanningModels}
        userSourceModels={userSourceModels}
        sampleSourceModels={sampleSourceModels}
        onSelectSourceModel={handleSelectSourceModel}
        recommendationMode={recommendationMode}
        onSwitchMode={handleSwitchMode}
        targetPairs={targetPairs}
        pairRegionsMap={pairRegionsMap}
        tumblebugProviders={tumblebugProviders}
        tumblebugRegions={tumblebugRegions}
        hasDuplicatePairs={hasDuplicatePairs}
        onAddNextPair={handleAddNextPair}
        onRemoveTargetPair={removeTargetPair}
        onPairCspChange={handlePairCspChange}
        onPairRegionChange={updateTargetPair}
        onApplyGlobalBig3={handleApplyGlobalBig3}
        onApplyDomesticBig2={handleApplyDomesticBig2}
        onResetToDefaultMultiPairs={handleResetToDefaultMultiPairs}
        recommendationLimit={recommendationLimit}
        onRecommendationLimitChange={setRecommendationLimit}
        minMatchRate={minMatchRate}
        onMinMatchRateChange={setMinMatchRate}
        tunedNodes={tunedNodes}
        isRecommending={isRecommending}
        recommendationProgress={recommendationProgress}
        recommendationError={recommendationError}
        recommendPhaseText={recommendPhaseText}
        recommendElapsedSec={recommendElapsedSec}
        onRecommend={handleRecommend}
        onClearRecommendationError={clearRecommendationError}
        pendingCloudModelId={pendingCloudModelId}
        pendingCloudModel={pendingCloudModel}
        userTargetModels={userTargetModels}
        sampleTargetModels={sampleTargetModels}
        isTargetAlreadyLoaded={isTargetAlreadyLoaded}
        onSelectCloudModelId={setPendingCloudModelId}
        onLoadDesign={handleLoadDesign}
        onDeleteDesign={handleDeleteDesign}
        onClearAllCustomDesigns={handleClearAllCustomDesigns}
      />

      {/* STEP 2: Recommended Target Cloud Alternatives Review and Editing */}
      <div
        className={`glass-panel p-6 rounded-2xl transition-all duration-300 ${
          activeStep >= 2 || (Boolean(editedCandidate) && recommendationCandidates.length > 0)
            ? 'opacity-100'
            : 'opacity-40 pointer-events-none'
        }`}
      >
        <div className="flex items-center justify-between mb-4 border-b border-border-main/40 pb-3">
          <div className="flex items-center space-x-3">
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-extrabold ${
                activeStep > 2
                  ? 'bg-green-500/20 text-green-600 dark:text-green-400 border border-green-500/30'
                  : 'bg-emerald-500 text-slate-950'
              }`}
            >
              {activeStep > 2 ? '✓' : '2'}
            </span>
            <h3 className="text-base font-extrabold text-text-main">
              Step 2: Recommended Target Cloud Alternatives Review and Editing
            </h3>
          </div>
          {editedCandidate && (
            <button
              type="button"
              onClick={() => setIsTargetJsonOpen(!isTargetJsonOpen)}
              className="px-3 py-1.5 bg-bg-panel border border-emerald-500/40 hover:bg-emerald-500/10 hover:border-emerald-500/30 rounded-lg text-sm font-bold transition cursor-pointer flex items-center text-emerald-600 dark:text-emerald-400"
            >
              <Copy className="w-3.5 h-3.5 mr-1" />
              JSON View
            </button>
          )}
        </div>

        {isTargetJsonOpen && editedCandidate && (
          <div className="space-y-3 mb-6">
            <div className="flex justify-between items-center bg-bg-input px-3.5 py-2 rounded-xl border border-border-main/50">
              <span className="text-sm text-text-muted font-mono">cloudInfraModel</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(exportableTargetJson);
                  setIsTargetJsonCopied(true);
                  setTimeout(() => setIsTargetJsonCopied(false), 2000);
                }}
                className="px-3 py-1 bg-bg-panel border border-emerald-500/40 hover:bg-emerald-500/10 hover:border-emerald-500/30 rounded-lg text-xs font-bold transition flex items-center cursor-pointer text-emerald-600 dark:text-emerald-400"
              >
                <Copy className="w-3.5 h-3.5 mr-1" /> {isTargetJsonCopied ? 'Copied!' : 'Copy JSON'}
              </button>
            </div>
            <pre className="text-sm font-mono text-slate-800 dark:text-emerald-400 bg-bg-panel p-3.5 rounded-xl border border-border-main overflow-y-auto max-h-[400px] select-text">
              {exportableTargetJson}
            </pre>
          </div>
        )}

        {recommendationCandidates.length === 0 ? (
          isRecommending && recommendationProgress ? (
            <div className="py-8 flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-7 h-7 text-emerald-500 animate-spin" />
              <div className="text-sm font-extrabold text-text-main">{recommendPhaseText}</div>
              <div className="text-sm font-normal text-text-muted">
                Nodes:{' '}
                <span className="font-extrabold text-text-main">
                  {recommendationProgress.totalNodes.toLocaleString()}
                </span>
                {' / '}
                API Calls Completed:{' '}
                <span className="font-extrabold text-text-main">
                  {recommendationProgress.subRequestSummary?.success ?? 0}
                </span>
                {' / '}
                Elapsed:{' '}
                <span className="font-extrabold text-text-main">{recommendElapsedSec}s</span>
              </div>
            </div>
          ) : recommendationError ? (
            <div className="my-4 bg-red-500/10 border border-red-500/30 rounded-2xl p-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 text-sm">
                <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold text-red-600 dark:text-red-400">
                    Recommendation Failed
                  </div>
                  <div className="font-normal text-text-main mt-0.5">{recommendationError}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={clearRecommendationError}
                className="p-1 text-text-muted hover:text-text-main rounded-lg transition cursor-pointer shrink-0"
                title="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="py-8 text-center text-text-muted text-sm italic">
              No recommendation generated yet. Complete previous steps to run recommendations.
            </div>
          )
        ) : (
          <div className="space-y-6">
            {editedCandidate &&
              (editedCandidate.status === 'failed' ||
              editedCandidate.status === 'nothing-to-recommend' ||
              !editedCandidate.targetInfra?.nodeGroups ||
              !Array.isArray(editedCandidate.targetInfra.nodeGroups) ||
              editedCandidate.targetInfra.nodeGroups.length === 0 ? (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-6 text-center space-y-3 my-4">
                  <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
                  <h4 className="text-base font-extrabold text-amber-600 dark:text-amber-400">
                    No Infrastructure Recommended for{' '}
                    {editedCandidate.targetCloud?.csp
                      ? editedCandidate.targetCloud.csp.toUpperCase()
                      : 'Target Cloud'}{' '}
                    ({editedCandidate.targetCloud?.region || 'Region'})
                  </h4>
                  <p className="text-sm text-text-muted max-w-xl mx-auto">
                    {editedCandidate.description ||
                      'The target cloud provider or region could not find matching VM specifications/images for the requested source workloads.'}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col space-y-6 pt-4 border-t border-border-main/20">
                  <ActiveModelBanner
                    mode={
                      selectedCloudModel && !String(selectedCloudModel.id).startsWith('candidate-')
                        ? 'loaded'
                        : 'draft'
                    }
                    name={
                      selectedCloudModel && !String(selectedCloudModel.id).startsWith('candidate-')
                        ? selectedCloudModel.name
                        : buildDefaultModelName(
                            'target',
                            selectedSourceModel?.name,
                            editedCandidate.targetCloud?.csp
                          )
                    }
                    version={
                      selectedCloudModel && !String(selectedCloudModel.id).startsWith('candidate-')
                        ? selectedCloudModel.version
                        : undefined
                    }
                    stageKind={
                      selectedCloudModel && !String(selectedCloudModel.id).startsWith('candidate-')
                        ? resolveModelStageKind(selectedCloudModel, 'target')
                        : 'draft'
                    }
                    hasUnsavedChanges={hasUnsavedChanges}
                    updatedTime={selectedCloudModel?.updatedTime}
                    metrics={[
                      {
                        label: 'Cloud',
                        value: `${(editedCandidate.targetCloud?.csp || 'CLOUD').toUpperCase()} / ${
                          editedCandidate.targetCloud?.region || '-'
                        }`,
                        tone: 'emerald',
                      },
                      {
                        label: 'Node Groups',
                        value: String(editedCandidate.targetInfra?.nodeGroups?.length || 0),
                      },
                      {
                        label: 'Est. Cost',
                        value: `$${estimateCandidateMonthlyCost(
                          editedCandidate,
                          selectedSourceModel?.onpremiseInfraModel
                        ).total.toFixed(2)}/mo`,
                        tone: 'teal',
                      },
                    ]}
                  />

                  <CandidateComparisonSection
                    recommendationCandidates={recommendationCandidates}
                    selectedCandidateIndex={selectedCandidateIndex}
                    editedCandidate={editedCandidate}
                    candidateGpuSummary={candidateGpuSummary}
                    sourceInfra={selectedSourceModel?.onpremiseInfraModel}
                    recommendationMode={recommendationMode}
                    targetPairs={targetPairs}
                    cachedMultiCandidates={cachedMultiCandidates}
                    onSelectCandidate={selectCandidate}
                    onOpenCompareModal={() => setShowCompareModal(true)}
                    onRestoreMultiCandidates={handleRestoreMultiCandidates}
                    onDeepDiveWithCsp={handleDeepDiveWithCsp}
                  />

                  {/* Row 3: Topology Visualization & Integrated Editor */}
                  <div className="w-full bg-bg-panel/40 border border-border-main/50 rounded-2xl p-5 relative min-h-[300px] flex flex-col justify-between">
                    <div>
                      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                        <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                          Topology Visualization
                        </span>
                        <div className="flex items-center gap-3">
                          <div className="inline-flex items-center rounded-lg border border-border-main bg-bg-input p-0.5">
                            <button
                              type="button"
                              onClick={() => setTopologyViewMode('structured')}
                              className={`px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                                topologyViewMode === 'structured'
                                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                                  : 'text-text-muted hover:text-text-main'
                              }`}
                            >
                              Structured
                            </button>
                            <button
                              type="button"
                              onClick={() => setTopologyViewMode('graph')}
                              className={`px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                                topologyViewMode === 'graph'
                                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                                  : 'text-text-muted hover:text-text-main'
                              }`}
                            >
                              Interactive Graph
                            </button>
                          </div>
                          <span className="text-sm text-text-muted font-mono">
                            {editedCandidate.targetCloud?.region} (
                            {editedCandidate.targetCloud?.csp?.toUpperCase()})
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col space-y-4 pt-4 text-sm">
                        {topologyViewMode === 'graph' ? (
                          <TopologyFlowGraph
                            data={editedCandidate}
                            sourceInfra={selectedSourceModel?.onpremiseInfraModel}
                          />
                        ) : (
                          <StructuredTopologyView candidate={editedCandidate} />
                        )}

                        <TargetResourceEditor
                          editedCandidate={editedCandidate}
                          candidateGpuSummary={candidateGpuSummary}
                          sourceInfra={selectedSourceModel?.onpremiseInfraModel}
                          selectedCloudModel={selectedCloudModel}
                          recommendationCandidates={recommendationCandidates}
                          selectedCandidateIndex={selectedCandidateIndex}
                          namingValidation={namingValidation}
                          isValidatingDryRun={isValidatingDryRun}
                          onUpdateCandidate={updateEditedCandidate}
                          onSelectCandidate={selectCandidate}
                          onOpenCompareModal={() => setShowCompareModal(true)}
                          onValidateNaming={handleValidateNaming}
                          onAlignResourceNameOnBlur={handleAlignResourceNameOnBlur}
                          onDryRunValidate={handleDryRunValidate}
                          onOpenSaveModal={() => setShowSaveTargetModal(true)}
                          onBack={onBack}
                          onProceedToMigration={onNext ? handleProceedToMigration : undefined}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      <CompareCandidatesModal
        isOpen={showCompareModal}
        candidates={recommendationCandidates}
        selectedCandidateIndex={selectedCandidateIndex}
        sourceInfra={selectedSourceModel?.onpremiseInfraModel}
        onSelectCandidate={selectCandidate}
        onClose={() => setShowCompareModal(false)}
      />

      <SaveRevisionModal
        isOpen={showSaveTargetModal}
        onClose={() => setShowSaveTargetModal(false)}
        title="Save Target Cloud Model"
        stageKind="target"
        defaultName={
          selectedCloudModel &&
          !isBuiltInSampleModel(selectedCloudModel) &&
          !String(selectedCloudModel.id).startsWith('candidate-')
            ? cleanModelDisplayName(selectedCloudModel.name)
            : buildDefaultModelName(
                'target',
                selectedSourceModel?.name || editedCandidate?.targetInfra?.name,
                editedCandidate?.targetCloud?.csp
              )
        }
        defaultDescription={
          selectedCloudModel &&
          !isBuiltInSampleModel(selectedCloudModel) &&
          !String(selectedCloudModel.id).startsWith('candidate-')
            ? selectedCloudModel.description || ''
            : `Optimized target cloud model for ${editedCandidate?.targetCloud?.csp?.toUpperCase() || 'Cloud'} (${editedCandidate?.targetCloud?.region || ''})`
        }
        defaultVersion={
          selectedCloudModel &&
          !isBuiltInSampleModel(selectedCloudModel) &&
          !String(selectedCloudModel.id).startsWith('candidate-')
            ? selectedCloudModel.version || '1.0.0'
            : '1.0.0'
        }
        defaultOverwriteId={
          selectedCloudModel &&
          !isBuiltInSampleModel(selectedCloudModel) &&
          !String(selectedCloudModel.id).startsWith('candidate-')
            ? selectedCloudModel.id
            : null
        }
        existingRevisions={userTargetModels.map((m) => ({
          id: m.id,
          name: m.name,
          description: m.description,
          version: m.version,
        }))}
        onSave={handleSaveArtifact}
      />

      <DeleteModelConfirmModal
        isOpen={showDeleteConfirm && Boolean(pendingCloudModel)}
        onClose={() => setShowDeleteConfirm(false)}
        title="Delete Target Cloud Model"
        modelName={pendingCloudModel?.name || ''}
        onConfirm={async () => {
          if (!pendingCloudModel) return;
          const deletedName = cleanModelDisplayName(pendingCloudModel.name);
          const deletedId = pendingCloudModel.id;
          await deleteCloudModel(deletedId);
          const remaining = validSavedCloudModels.filter((m) => m.id !== deletedId);
          setPendingCloudModelId(remaining[0]?.id || '');
          if (loadedCloudModelId === deletedId || selectedCloudModel?.id === deletedId) {
            setLoadedCloudModelId('');
            setHasUnsavedChanges(false);
            setActiveStep(1);
          }
          setToastTone('success');
          setToastMsg(`Target cloud model "${deletedName}" deleted.`);
        }}
      />

      <DeleteModelConfirmModal
        isOpen={showClearAllConfirm}
        onClose={() => setShowClearAllConfirm(false)}
        title="Delete All Custom Models"
        modelName="DELETE"
        descriptionText={`Are you sure you want to delete all ${userTargetModels.length} custom target cloud model(s)? Built-in sample models will be preserved.`}
        onConfirm={async () => {
          const count = await clearCustomCloudModels();
          setPendingCloudModelId(sampleTargetModels[0]?.id || '');
          setActiveStep(1);
          setHasUnsavedChanges(false);
          setToastTone('success');
          setToastMsg(`Deleted ${count} custom target cloud model(s).`);
        }}
      />

      <UnsavedConfirmModal
        isOpen={showUnsavedNextModal}
        onStay={() => setShowUnsavedNextModal(false)}
        onProceed={executeProceedToMigration}
      />

      <UnsavedConfirmModal
        isOpen={showOverwriteTargetLoadModal}
        onStay={() => setShowOverwriteTargetLoadModal(false)}
        onProceed={executeLoadDesign}
        description="You have unsaved edits in the current target cloud model. Loading another model will overwrite your current unsaved changes. Continue?"
        stayLabel="Cancel"
        proceedLabel="Load and Overwrite"
      />

      <ModelToast message={toastMsg} tone={toastTone} onClose={() => setToastMsg(null)} />

      <DryRunValidationModal
        result={dryRunResult}
        onClose={() => setDryRunResult({ open: false, issues: [] })}
      />
    </div>
  );
};
