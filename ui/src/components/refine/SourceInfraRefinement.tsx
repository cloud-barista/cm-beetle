'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useMigrationStore } from '../../store/migrationStore';
import {
  CpuProperty,
  DiskProperty,
  OnpremModelEnvelope,
  OnpremNetwork,
  OnpremNlb,
  OnpremNode,
  OsProperty,
} from '../../types/migration';
import {
  SAMPLE_15_NODE_MODEL,
  SAMPLE_9_NODE_TESTBED_MODEL,
  SAMPLE_MIGRATION_TESTBED_MODEL,
} from '../../data/sample15NodeInfra';
import { SaveRevisionModal } from '../common/SaveRevisionModal';
import { ActiveModelBanner } from '../common/ActiveModelBanner';
import { DeleteModelConfirmModal } from '../common/DeleteModelConfirmModal';
import { UnsavedConfirmModal } from '../common/UnsavedConfirmModal';
import { ModelToast } from '../common/ModelToast';
import {
  buildDefaultModelName,
  cleanModelDisplayName,
  isBuiltInSampleModel,
  resolveModelStageKind,
} from '../../utils/modelFormat';
import { beetleApi } from '../../api/client';
import { ArrowLeft, ArrowRight, Copy, FileText, Save, Sliders } from 'lucide-react';
import {
  buildEffectivePlanningInfra,
  buildPlanningDraftEnvelope,
  ClusterGroupFilter,
  SourceSummaryFormat,
} from './refinement/refinementUtils';
import { ModelSelectionSection } from './refinement/ModelSelectionSection';
import { NetworkConfigSection } from './refinement/NetworkConfigSection';
import { NodeListSection } from './refinement/NodeListSection';
import { NodeSpecDetailSection } from './refinement/NodeSpecDetailSection';
import { NlbConfigSection } from './refinement/NlbConfigSection';
import { SourceSummaryModal } from './refinement/SourceSummaryModal';

export const SourceInfraRefinement: React.FC<{ onNext?: () => void; onBack?: () => void }> = ({
  onNext,
  onBack,
}) => {
  const {
    savedSourceModels,
    selectedSourceModel,
    selectSourceModel,
    unsavedSourceDraft,
    setUnsavedPlanningDraft,
    fetchSavedSourceModels,
    saveSourceModel,
    updateSourceModel,
    deleteSourceModel,
  } = useMigrationStore(
    useShallow((s) => ({
      savedSourceModels: s.savedSourceModels,
      selectedSourceModel: s.selectedSourceModel,
      selectSourceModel: s.selectSourceModel,
      unsavedSourceDraft: s.unsavedSourceDraft,
      setUnsavedPlanningDraft: s.setUnsavedPlanningDraft,
      fetchSavedSourceModels: s.fetchSavedSourceModels,
      saveSourceModel: s.saveSourceModel,
      updateSourceModel: s.updateSourceModel,
      deleteSourceModel: s.deleteSourceModel,
    }))
  );

  const [pendingModelId, setPendingModelId] = useState<string>(selectedSourceModel?.id || '');
  const [loadedModelId, setLoadedModelId] = useState<string>('');
  const [loadedModel, setLoadedModel] = useState<OnpremModelEnvelope | null>(null);
  const [activeTunedNodeId, setActiveTunedNodeId] = useState<string>('');
  const [tunedNodes, setTunedNodes] = useState<OnpremNode[]>([]);
  const [selectedClusterGroup, setSelectedClusterGroup] = useState<ClusterGroupFilter>('all');
  const [isJsonOpen, setIsJsonOpen] = useState(false);
  const [isJsonCopied, setIsJsonCopied] = useState(false);
  const [tunedNetwork, setTunedNetwork] = useState<OnpremNetwork | null>(null);
  const [newCidr, setNewCidr] = useState('');
  const [activeStep, setActiveStep] = useState(1);
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [excludedNodeIds, setExcludedNodeIds] = useState<string[]>([]);
  const [newRuleDir, setNewRuleDir] = useState('inbound');
  const [newRuleProto, setNewRuleProto] = useState('tcp');
  const [newRulePort, setNewRulePort] = useState('');
  const [newRuleCidr, setNewRuleCidr] = useState('0.0.0.0/0');
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showUnsavedNextModal, setShowUnsavedNextModal] = useState(false);
  const [showOverwriteLoadModal, setShowOverwriteLoadModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<'success' | 'error'>('success');

  const [showSourceSummaryModal, setShowSourceSummaryModal] = useState(false);
  const [sourceSummaryFormat, setSourceSummaryFormat] = useState<SourceSummaryFormat>('html');
  const [sourceSummaryContent, setSourceSummaryContent] = useState('');
  const [isLoadingSourceSummary, setIsLoadingSourceSummary] = useState(false);

  const [isEditingActiveNode, setIsEditingActiveNode] = useState(false);
  const [isEditingNetworkConfig, setIsEditingNetworkConfig] = useState(false);
  const [newGwIp, setNewGwIp] = useState('');
  const [newGwIface, setNewGwIface] = useState('eth0');

  const [isEditingNlbConfig, setIsEditingNlbConfig] = useState(false);
  const [tunedNlbs, setTunedNlbs] = useState<OnpremNlb[]>([]);
  const [newNlbPort, setNewNlbPort] = useState('80');
  const [newNlbProtocol, setNewNlbProtocol] = useState('tcp');
  const [newNlbBackendName, setNewNlbBackendName] = useState('backend_web');
  const [newNlbServerIp, setNewNlbServerIp] = useState('');
  const [newNlbServerPort, setNewNlbServerPort] = useState('80');

  const [newDataDiskLabel, setNewDataDiskLabel] = useState('');
  const [newDataDiskSize, setNewDataDiskSize] = useState('100');
  const [newDataDiskType, setNewDataDiskType] = useState('SSD');

  const [newGpuVendor, setNewGpuVendor] = useState('NVIDIA');
  const [newGpuModel, setNewGpuModel] = useState('Tesla T4');
  const [newGpuVram, setNewGpuVram] = useState('16');
  const [newGpuDriver, setNewGpuDriver] = useState('535.183.01');
  const [newGpuCuda, setNewGpuCuda] = useState('12.2');

  const [newIfaceName, setNewIfaceName] = useState('');
  const [newIfaceCidr, setNewIfaceCidr] = useState('');
  const [newIfaceState, setNewIfaceState] = useState('up');

  const activeNode = tunedNodes.find((n) => n.machineId === activeTunedNodeId);

  const handleUpdateNodeCpu = (
    machineId: string,
    key: keyof CpuProperty,
    value: string | number
  ) => {
    setHasUnsavedChanges(true);
    setTunedNodes((prev) =>
      prev.map((n) => {
        if (n.machineId !== machineId) return n;
        const parsed =
          key === 'cpus' || key === 'cores' || key === 'threads'
            ? Math.max(1, parseInt(String(value), 10) || 1)
            : value;
        return {
          ...n,
          cpu: {
            ...n.cpu,
            [key]: parsed,
          },
        };
      })
    );
  };

  const handleUpdateNodeMemory = (machineId: string, sizeInGiB: number) => {
    setHasUnsavedChanges(true);
    setTunedNodes((prev) =>
      prev.map((n) =>
        n.machineId === machineId
          ? { ...n, memory: { ...n.memory, totalSize: Math.max(1, sizeInGiB) } }
          : n
      )
    );
  };

  const handleUpdateNodeRootDisk = (
    machineId: string,
    key: keyof DiskProperty,
    value: string | number
  ) => {
    setHasUnsavedChanges(true);
    setTunedNodes((prev) =>
      prev.map((n) => {
        if (n.machineId !== machineId) return n;
        const parsed = key === 'totalSize' ? Math.max(1, parseInt(String(value), 10) || 1) : value;
        return {
          ...n,
          rootDisk: {
            ...n.rootDisk,
            [key]: parsed,
          },
        };
      })
    );
  };

  const handleAddDataDisk = (machineId: string) => {
    const size = parseInt(newDataDiskSize, 10);
    if (!size || Number.isNaN(size)) return;
    setHasUnsavedChanges(true);
    const diskLabel = newDataDiskLabel || `data-disk-${(activeNode?.dataDisks || []).length + 1}`;
    const newDisk: DiskProperty = { label: diskLabel, totalSize: size, type: newDataDiskType };
    setTunedNodes((prev) =>
      prev.map((n) =>
        n.machineId === machineId ? { ...n, dataDisks: [...(n.dataDisks || []), newDisk] } : n
      )
    );
    setNewDataDiskLabel('');
    setNewDataDiskSize('100');
  };

  const handleDeleteDataDisk = (machineId: string, diskIdx: number) => {
    setHasUnsavedChanges(true);
    setTunedNodes((prev) =>
      prev.map((n) =>
        n.machineId === machineId
          ? { ...n, dataDisks: (n.dataDisks || []).filter((_, idx) => idx !== diskIdx) }
          : n
      )
    );
  };

  const handleAddGpuCard = (machineId: string) => {
    if (!newGpuModel.trim()) return;
    setHasUnsavedChanges(true);
    setTunedNodes((prev) =>
      prev.map((n) => {
        if (n.machineId !== machineId) return n;
        const currentCards = n.gpuCards || [];
        return {
          ...n,
          gpuCards: [
            ...currentCards,
            {
              vendor: newGpuVendor,
              model: newGpuModel.trim(),
              memoryTotalGB: Number(newGpuVram) || 16,
              driverVersion: newGpuDriver.trim() || undefined,
              cudaVersion: newGpuCuda.trim() || undefined,
              driverIndex: String(currentCards.length),
            },
          ],
        };
      })
    );
    setNewGpuModel('Tesla T4');
    setNewGpuVram('16');
  };

  const handleDeleteGpuCard = (machineId: string, idx: number) => {
    setHasUnsavedChanges(true);
    setTunedNodes((prev) =>
      prev.map((n) => {
        if (n.machineId !== machineId) return n;
        const filtered = (n.gpuCards || []).filter((_, i) => i !== idx);
        return { ...n, gpuCards: filtered.length > 0 ? filtered : undefined };
      })
    );
  };

  const handleUpdateNodeOs = (machineId: string, key: keyof OsProperty, value: string) => {
    setHasUnsavedChanges(true);
    setTunedNodes((prev) =>
      prev.map((n) => (n.machineId === machineId ? { ...n, os: { ...n.os, [key]: value } } : n))
    );
  };

  const handleUpdateHostname = (machineId: string, hostname: string) => {
    setHasUnsavedChanges(true);
    setTunedNodes((prev) =>
      prev.map((n) => (n.machineId === machineId ? { ...n, hostname } : n))
    );
  };

  const handleAddNetworkInterface = (machineId: string) => {
    if (!newIfaceName) return;
    setHasUnsavedChanges(true);
    const newIface = {
      name: newIfaceName,
      state: newIfaceState,
      mtu: 1500,
      ipv4CidrBlocks: newIfaceCidr ? [newIfaceCidr] : [],
      ipv6CidrBlocks: [],
    };
    setTunedNodes((prev) =>
      prev.map((n) =>
        n.machineId === machineId ? { ...n, interfaces: [...(n.interfaces || []), newIface] } : n
      )
    );
    setNewIfaceName('');
    setNewIfaceCidr('');
  };

  const handleDeleteNetworkInterface = (machineId: string, ifaceIdx: number) => {
    setHasUnsavedChanges(true);
    setTunedNodes((prev) =>
      prev.map((n) =>
        n.machineId === machineId
          ? { ...n, interfaces: (n.interfaces || []).filter((_, idx) => idx !== ifaceIdx) }
          : n
      )
    );
  };

  const handleAddGateway = () => {
    if (!newGwIp || !tunedNetwork) return;
    setHasUnsavedChanges(true);
    const currentGws = tunedNetwork.ipv4Networks?.defaultGateways || [];
    const newGw = {
      ip: newGwIp,
      interfaceName: newGwIface || 'eth0',
      machineId: activeTunedNodeId || 'node-gw',
    };
    setTunedNetwork({
      ...tunedNetwork,
      ipv4Networks: {
        ...tunedNetwork.ipv4Networks,
        defaultGateways: [...currentGws, newGw],
      },
    });
    setNewGwIp('');
  };

  const handleDeleteGateway = (gwIdx: number) => {
    if (!tunedNetwork) return;
    setHasUnsavedChanges(true);
    const currentGws = tunedNetwork.ipv4Networks?.defaultGateways || [];
    setTunedNetwork({
      ...tunedNetwork,
      ipv4Networks: {
        ...tunedNetwork.ipv4Networks,
        defaultGateways: currentGws.filter((_, idx) => idx !== gwIdx),
      },
    });
  };

  const handleAddCidr = (cidr: string) => {
    if (!cidr || !tunedNetwork) return;
    const currentCidrs = tunedNetwork.ipv4Networks?.cidrBlocks || [];
    if (currentCidrs.includes(cidr)) return;
    setHasUnsavedChanges(true);
    setTunedNetwork({
      ...tunedNetwork,
      ipv4Networks: {
        ...tunedNetwork.ipv4Networks,
        cidrBlocks: [...currentCidrs, cidr],
      },
    });
  };

  const handleRemoveCidr = (cidrToRemove: string) => {
    if (!tunedNetwork) return;
    setHasUnsavedChanges(true);
    const currentCidrs = tunedNetwork.ipv4Networks?.cidrBlocks || [];
    setTunedNetwork({
      ...tunedNetwork,
      ipv4Networks: {
        ...tunedNetwork.ipv4Networks,
        cidrBlocks: currentCidrs.filter((c) => c !== cidrToRemove),
      },
    });
  };

  const handleUpdateNlbListenerPort = (nlbIdx: number, port: number) => {
    setHasUnsavedChanges(true);
    setTunedNlbs((prev) =>
      prev.map((nlb, idx) =>
        idx === nlbIdx ? { ...nlb, listener: { ...nlb.listener, port } } : nlb
      )
    );
  };

  const handleAddNlbServer = (nlbIdx: number) => {
    const cleanIp = newNlbServerIp.trim();
    if (!cleanIp) return;
    setHasUnsavedChanges(true);
    const srvPort = parseInt(newNlbServerPort, 10) || 80;
    const matchedNode = tunedNodes.find((n) =>
      n.interfaces?.some((iface) =>
        iface.ipv4CidrBlocks?.some((cidr) => cidr.split('/')[0].trim() === cleanIp)
      )
    );
    const srvName = matchedNode?.hostname || `srv-${cleanIp.replaceAll('.', '-')}`;
    setTunedNlbs((prev) =>
      prev.map((nlb, idx) =>
        idx === nlbIdx
          ? {
              ...nlb,
              backend: {
                ...nlb.backend,
                servers: [...(nlb.backend?.servers || []), { name: srvName, ip: cleanIp, port: srvPort }],
              },
            }
          : nlb
      )
    );
    setNewNlbServerIp('');
  };

  const handleDeleteNlbServer = (nlbIdx: number, srvIdx: number) => {
    setHasUnsavedChanges(true);
    setTunedNlbs((prev) =>
      prev.map((nlb, idx) =>
        idx === nlbIdx
          ? {
              ...nlb,
              backend: {
                ...nlb.backend,
                servers: (nlb.backend?.servers || []).filter((_, sIdx) => sIdx !== srvIdx),
              },
            }
          : nlb
      )
    );
  };

  const handleAddNlbInstance = () => {
    setHasUnsavedChanges(true);
    const port = parseInt(newNlbPort, 10) || 80;
    const newNlb: OnpremNlb = {
      hostMachineId: activeTunedNodeId || tunedNodes[0]?.machineId || 'node-nlb',
      software: 'haproxy',
      listener: {
        bindAddress: '*',
        port,
        protocol: newNlbProtocol,
      },
      backend: {
        name: newNlbBackendName || 'backend_web',
        balance: 'roundrobin',
        protocol: newNlbProtocol,
        servers: [],
      },
      healthCheck: {
        enabled: true,
        interval: 10,
        timeout: 10,
        threshold: 3,
      },
    };
    setTunedNlbs((prev) => [...prev, newNlb]);
  };

  const handleDeleteNlbInstance = (nlbIdx: number) => {
    setHasUnsavedChanges(true);
    setTunedNlbs((prev) => prev.filter((_, idx) => idx !== nlbIdx));
  };

  const handleToggleNodeExclude = (machineId: string) => {
    setHasUnsavedChanges(true);
    setExcludedNodeIds((prev) =>
      prev.includes(machineId) ? prev.filter((id) => id !== machineId) : [...prev, machineId]
    );
  };

  const handleDeleteFirewallRule = (machineId: string, ruleIdx: number) => {
    setHasUnsavedChanges(true);
    setTunedNodes((prev) =>
      prev.map((node) =>
        node.machineId === machineId
          ? { ...node, firewallTable: (node.firewallTable || []).filter((_, idx) => idx !== ruleIdx) }
          : node
      )
    );
  };

  const handleAddFirewallRule = (machineId: string) => {
    if (!newRulePort) return;
    setHasUnsavedChanges(true);
    const newRule = {
      action: 'allow',
      direction: newRuleDir,
      protocol: newRuleProto,
      dstCIDR: newRuleCidr,
      dstPorts: newRulePort,
      srcCIDR: newRuleCidr,
      srcPorts: '*',
    };
    setTunedNodes((prev) =>
      prev.map((node) =>
        node.machineId === machineId
          ? { ...node, firewallTable: [...(node.firewallTable || []), newRule] }
          : node
      )
    );
    setNewRulePort('');
  };

  const sampleModels: OnpremModelEnvelope[] = [
    SAMPLE_MIGRATION_TESTBED_MODEL,
    SAMPLE_9_NODE_TESTBED_MODEL,
    SAMPLE_15_NODE_MODEL,
  ];
  const draftModels: OnpremModelEnvelope[] = unsavedSourceDraft ? [unsavedSourceDraft] : [];
  const userModels = savedSourceModels.filter((m) => !isBuiltInSampleModel(m));
  const userPlanningModels = userModels.filter((m) => m.stage === 'planning');
  const userSourceModels = userModels.filter((m) => m.stage !== 'planning');
  const allModels: OnpremModelEnvelope[] = [
    ...draftModels,
    ...userPlanningModels,
    ...userSourceModels,
    ...sampleModels,
  ];

  useEffect(() => {
    fetchSavedSourceModels();
  }, [fetchSavedSourceModels]);

  // Render-time selection sync (avoids setState inside useEffect)
  const [prevSelectedSourceId, setPrevSelectedSourceId] = useState(selectedSourceModel?.id);
  if (prevSelectedSourceId !== selectedSourceModel?.id) {
    setPrevSelectedSourceId(selectedSourceModel?.id);
    if (selectedSourceModel?.id && selectedSourceModel.id !== 'planning-draft') {
      setPendingModelId(selectedSourceModel.id);
    }
  }

  if (pendingModelId === 'source-draft' && !unsavedSourceDraft) {
    const nextId =
      (selectedSourceModel && selectedSourceModel.id !== 'planning-draft'
        ? selectedSourceModel.id
        : '') ||
      allModels[0]?.id ||
      '';
    setPendingModelId(nextId);
  }
  if (
    loadedModelId === 'source-draft' &&
    !unsavedSourceDraft &&
    selectedSourceModel &&
    !selectedSourceModel.isDraft
  ) {
    setLoadedModelId(selectedSourceModel.id);
    setLoadedModel(selectedSourceModel);
  }

  const pendingModel = allModels.find((m) => m.id === pendingModelId) || null;
  const isPendingAlreadyLoaded =
    isModelLoaded &&
    Boolean(pendingModel) &&
    loadedModelId === pendingModel?.id &&
    !hasUnsavedChanges;

  const executeLoadModel = () => {
    if (!pendingModel || !pendingModel.onpremiseInfraModel) return;
    selectSourceModel(pendingModel);
    setLoadedModel(pendingModel);
    setLoadedModelId(pendingModel.id);
    setTunedNodes(JSON.parse(JSON.stringify(pendingModel.onpremiseInfraModel.nodes || [])) as OnpremNode[]);
    setTunedNetwork(
      JSON.parse(
        JSON.stringify(
          pendingModel.onpremiseInfraModel.network || { ipv4Networks: {}, ipv6Networks: {} }
        )
      ) as OnpremNetwork
    );
    setTunedNlbs(
      pendingModel.onpremiseInfraModel.nlbs
        ? (JSON.parse(JSON.stringify(pendingModel.onpremiseInfraModel.nlbs)) as OnpremNlb[])
        : []
    );
    setExcludedNodeIds([]);
    setSelectedClusterGroup('all');
    setIsModelLoaded(true);
    setHasUnsavedChanges(false);
    setActiveStep(2);
    if (pendingModel.onpremiseInfraModel.nodes?.length) {
      setActiveTunedNodeId(pendingModel.onpremiseInfraModel.nodes[0].machineId || '');
    }
  };

  const handleLoadModel = () => {
    if (!pendingModel || !pendingModel.onpremiseInfraModel) return;
    if (isModelLoaded && hasUnsavedChanges) {
      setShowOverwriteLoadModal(true);
      return;
    }
    executeLoadModel();
  };

  const handleDeleteModel = () => {
    if (!pendingModel || isBuiltInSampleModel(pendingModel)) return;
    setShowDeleteConfirm(true);
  };

  const filteredPlanningNodes = useMemo(
    () =>
      tunedNodes
        .filter((n) => !excludedNodeIds.includes(n.machineId))
        .map((n) => ({
          ...n,
          gpuCards: n.gpuCards && n.gpuCards.length > 0 ? n.gpuCards : undefined,
        })),
    [tunedNodes, excludedNodeIds]
  );

  const totalPlanningGpus = filteredPlanningNodes.reduce(
    (sum, n) => sum + (n.gpuCards ? n.gpuCards.length : 0),
    0
  );

  const effectivePlanningInfra = useMemo(
    () => buildEffectivePlanningInfra(loadedModel, filteredPlanningNodes, tunedNetwork, tunedNlbs),
    [loadedModel, filteredPlanningNodes, tunedNetwork, tunedNlbs]
  );

  useEffect(() => {
    if (
      isModelLoaded &&
      hasUnsavedChanges &&
      loadedModel &&
      effectivePlanningInfra &&
      filteredPlanningNodes.length > 0
    ) {
      setUnsavedPlanningDraft(
        buildPlanningDraftEnvelope(loadedModel, effectivePlanningInfra, filteredPlanningNodes.length)
      );
    } else {
      setUnsavedPlanningDraft(null);
    }
  }, [
    isModelLoaded,
    hasUnsavedChanges,
    loadedModel,
    effectivePlanningInfra,
    filteredPlanningNodes.length,
    setUnsavedPlanningDraft,
  ]);

  const handleSaveArtifact = async (result: {
    name: string;
    description: string;
    version: string;
    overwriteId: string | null;
  }) => {
    if (!loadedModel || !effectivePlanningInfra) return;
    const resolvedSourceParentId = loadedModel.isDraft
      ? undefined
      : loadedModel.stage === 'planning'
        ? loadedModel.lineage?.sourceModelId || loadedModel.id
        : loadedModel.id;

    const saved = result.overwriteId
      ? await updateSourceModel(
          result.overwriteId,
          result.name,
          result.description,
          result.version,
          effectivePlanningInfra,
          {
            stage: 'planning',
            parentId: resolvedSourceParentId,
            sourceGroupId: loadedModel.lineage?.sourceGroupId,
          }
        )
      : await saveSourceModel(
          result.name,
          result.description,
          result.version,
          effectivePlanningInfra,
          {
            stage: 'planning',
            parentId: resolvedSourceParentId,
            sourceGroupId: loadedModel.lineage?.sourceGroupId,
          }
        );

    setPendingModelId(saved.id);
    setLoadedModel(saved);
    setLoadedModelId(saved.id);
    setTunedNodes(filteredPlanningNodes);
    setExcludedNodeIds([]);
    setHasUnsavedChanges(false);
    setActiveStep(3);
    setToastTone('success');
    setToastMsg(
      result.overwriteId
        ? `Planning model "${saved.name}" (v${saved.version || result.version}) updated successfully.`
        : `Planning model "${saved.name}" (v${saved.version || result.version}) saved successfully.`
    );
  };

  const handleProceedNext = () => {
    if (!onNext) return;
    if (isModelLoaded && hasUnsavedChanges) {
      setShowUnsavedNextModal(true);
      return;
    }
    onNext();
  };

  const handleFetchSourceSummary = async (fmt: SourceSummaryFormat = sourceSummaryFormat) => {
    if (!loadedModel) return;
    setSourceSummaryFormat(fmt);
    setShowSourceSummaryModal(true);
    setIsLoadingSourceSummary(true);
    try {
      const currentInfra = {
        ...loadedModel.onpremiseInfraModel,
        nodes:
          filteredPlanningNodes.length > 0
            ? filteredPlanningNodes
            : loadedModel.onpremiseInfraModel.nodes,
        network: tunedNetwork || loadedModel.onpremiseInfraModel.network,
        nlbs: tunedNlbs.length > 0 ? tunedNlbs : undefined,
      };
      const content = await beetleApi.getSourceInfraSummary(currentInfra, fmt);
      setSourceSummaryContent(
        typeof content === 'string' ? content : JSON.stringify(content, null, 2)
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setSourceSummaryContent(`Failed to generate source infrastructure summary: ${msg}`);
    } finally {
      setIsLoadingSourceSummary(false);
    }
  };

  const handleDownloadSourceSummary = () => {
    if (!sourceSummaryContent) return;
    const mimeType =
      sourceSummaryFormat === 'json'
        ? 'application/json'
        : sourceSummaryFormat === 'md'
          ? 'text/markdown'
          : 'text/html';
    const blob = new Blob([sourceSummaryContent], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `source_infra_summary_${loadedModel?.name?.replace(/\s+/g, '_') || 'model'}.${sourceSummaryFormat}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 mx-auto pb-24">
      <div className="glass-panel px-6 py-4.5 rounded-2xl border border-border-main flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-2 shrink-0">
          <Sliders className="w-5 h-5 text-emerald-500" />
          <h2 className="text-base font-extrabold text-text-main tracking-tight">
            Migration Planning
          </h2>
        </div>
        <span className="text-sm text-text-muted">
          Plan and refine extracted infrastructure models, adjust node and network specifications, and save planning artifact revisions.
        </span>
      </div>

      <ModelSelectionSection
        activeStep={activeStep}
        isModelLoaded={isModelLoaded}
        pendingModelId={pendingModelId}
        pendingModel={pendingModel}
        isPendingAlreadyLoaded={isPendingAlreadyLoaded}
        draftModels={draftModels}
        userPlanningModels={userPlanningModels}
        userSourceModels={userSourceModels}
        sampleModels={sampleModels}
        onPendingModelChange={setPendingModelId}
        onLoadModel={handleLoadModel}
        onDeleteModel={handleDeleteModel}
      />

      <div
        className={`glass-panel p-6 rounded-2xl transition-all duration-300 ${
          isModelLoaded ? 'opacity-100' : 'opacity-40 pointer-events-none'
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
              Step 2: Planning Infrastructure Specification &amp; Refinement
            </h3>
          </div>
          {loadedModel && isModelLoaded && (
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => void handleFetchSourceSummary(sourceSummaryFormat)}
                className="px-3 py-1.5 bg-teal-500/10 border border-teal-500/40 hover:bg-teal-500/20 rounded-lg text-sm font-bold transition cursor-pointer flex items-center text-teal-600 dark:text-teal-400"
              >
                <FileText className="w-3.5 h-3.5 mr-1.5" />
                Source Summary (POST /summary/source)
              </button>
              <button
                type="button"
                onClick={() => setIsJsonOpen((prev) => !prev)}
                className="px-3 py-1.5 bg-bg-panel border border-emerald-500/40 hover:bg-emerald-500/10 hover:border-emerald-500/30 rounded-lg text-sm font-bold transition cursor-pointer flex items-center text-emerald-600 dark:text-emerald-400"
              >
                <Copy className="w-3.5 h-3.5 mr-1" />
                JSON View
              </button>
            </div>
          )}
        </div>

        {loadedModel && isModelLoaded && (
          <div className="mb-4">
            <ActiveModelBanner
              mode={loadedModel.isDraft ? 'draft' : 'loaded'}
              name={loadedModel.name}
              version={loadedModel.isDraft ? undefined : loadedModel.version}
              stageKind={resolveModelStageKind(loadedModel, 'source')}
              hasUnsavedChanges={hasUnsavedChanges || Boolean(loadedModel.isDraft)}
              updatedTime={loadedModel.updatedTime}
              metrics={[
                { label: 'Nodes', value: String(filteredPlanningNodes.length) },
                {
                  label: 'GPU',
                  value: totalPlanningGpus > 0 ? `${totalPlanningGpus} Card(s)` : 'CPU Only',
                  tone: totalPlanningGpus > 0 ? 'emerald' : 'default',
                },
                {
                  label: 'NLB',
                  value: tunedNlbs.length > 0 ? `${tunedNlbs.length} Configured` : 'No NLB',
                  tone: tunedNlbs.length > 0 ? 'teal' : 'default',
                },
              ]}
            />
          </div>
        )}

        {isModelLoaded && loadedModel && (
          <div className="space-y-4">
            {isJsonOpen && (
              <div className="space-y-3 mb-4">
                <div className="flex justify-between items-center bg-bg-input px-3.5 py-2 rounded-xl border border-border-main/50">
                  <span className="text-sm text-text-muted font-mono">onpremiseInfraModel</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(
                        JSON.stringify(effectivePlanningInfra, null, 2)
                      );
                      setIsJsonCopied(true);
                      setTimeout(() => setIsJsonCopied(false), 2000);
                    }}
                    className="px-3 py-1 bg-bg-panel border border-emerald-500/40 hover:bg-emerald-500/10 hover:border-emerald-500/30 rounded-lg text-xs font-bold transition flex items-center cursor-pointer text-emerald-600 dark:text-emerald-400"
                  >
                    <Copy className="w-3.5 h-3.5 mr-1" /> {isJsonCopied ? 'Copied!' : 'Copy JSON'}
                  </button>
                </div>
                <pre className="text-sm font-mono text-slate-800 dark:text-emerald-400 bg-bg-panel p-3.5 rounded-xl border border-border-main overflow-y-auto max-h-[400px] select-text">
                  {JSON.stringify(effectivePlanningInfra, null, 2)}
                </pre>
              </div>
            )}

            <div className="mt-2 space-y-6">
              <NetworkConfigSection
                tunedNetwork={tunedNetwork}
                isEditingNetworkConfig={isEditingNetworkConfig}
                newGwIp={newGwIp}
                newGwIface={newGwIface}
                newCidr={newCidr}
                onToggleEditNetwork={() => setIsEditingNetworkConfig((prev) => !prev)}
                onNewGwIpChange={setNewGwIp}
                onNewGwIfaceChange={setNewGwIface}
                onAddGateway={handleAddGateway}
                onDeleteGateway={handleDeleteGateway}
                onNewCidrChange={setNewCidr}
                onAddCidr={handleAddCidr}
                onRemoveCidr={handleRemoveCidr}
              />

              <NodeListSection
                tunedNodes={tunedNodes}
                excludedNodeIds={excludedNodeIds}
                activeTunedNodeId={activeTunedNodeId}
                selectedClusterGroup={selectedClusterGroup}
                onSelectClusterGroup={(group, fallbackFirstNodeId) => {
                  setSelectedClusterGroup(group);
                  if (fallbackFirstNodeId) setActiveTunedNodeId(fallbackFirstNodeId);
                }}
                onIncludeAll={() => {
                  setHasUnsavedChanges(true);
                  setExcludedNodeIds([]);
                }}
                onSelectNode={setActiveTunedNodeId}
                onToggleNodeExclude={handleToggleNodeExclude}
              />

              {activeNode && (
                <NodeSpecDetailSection
                  activeNode={activeNode}
                  tunedNodes={tunedNodes}
                  isEditingActiveNode={isEditingActiveNode}
                  newDataDiskLabel={newDataDiskLabel}
                  newDataDiskSize={newDataDiskSize}
                  newDataDiskType={newDataDiskType}
                  newGpuVendor={newGpuVendor}
                  newGpuModel={newGpuModel}
                  newGpuVram={newGpuVram}
                  newGpuDriver={newGpuDriver}
                  newGpuCuda={newGpuCuda}
                  newIfaceName={newIfaceName}
                  newIfaceCidr={newIfaceCidr}
                  newIfaceState={newIfaceState}
                  newRuleDir={newRuleDir}
                  newRuleProto={newRuleProto}
                  newRulePort={newRulePort}
                  newRuleCidr={newRuleCidr}
                  onToggleEditActiveNode={() => setIsEditingActiveNode((prev) => !prev)}
                  onUpdateHostname={handleUpdateHostname}
                  onUpdateNodeCpu={handleUpdateNodeCpu}
                  onUpdateNodeMemory={handleUpdateNodeMemory}
                  onUpdateNodeRootDisk={handleUpdateNodeRootDisk}
                  onUpdateNodeOs={handleUpdateNodeOs}
                  onNewDataDiskLabelChange={setNewDataDiskLabel}
                  onNewDataDiskSizeChange={setNewDataDiskSize}
                  onNewDataDiskTypeChange={setNewDataDiskType}
                  onAddDataDisk={handleAddDataDisk}
                  onDeleteDataDisk={handleDeleteDataDisk}
                  onNewGpuVendorChange={setNewGpuVendor}
                  onNewGpuModelChange={setNewGpuModel}
                  onNewGpuVramChange={setNewGpuVram}
                  onNewGpuDriverChange={setNewGpuDriver}
                  onNewGpuCudaChange={setNewGpuCuda}
                  onAddGpuCard={handleAddGpuCard}
                  onDeleteGpuCard={handleDeleteGpuCard}
                  onNewIfaceNameChange={setNewIfaceName}
                  onNewIfaceCidrChange={setNewIfaceCidr}
                  onNewIfaceStateChange={setNewIfaceState}
                  onAddNetworkInterface={handleAddNetworkInterface}
                  onDeleteNetworkInterface={handleDeleteNetworkInterface}
                  onNewRuleDirChange={setNewRuleDir}
                  onNewRuleProtoChange={setNewRuleProto}
                  onNewRulePortChange={setNewRulePort}
                  onNewRuleCidrChange={setNewRuleCidr}
                  onAddFirewallRule={handleAddFirewallRule}
                  onDeleteFirewallRule={handleDeleteFirewallRule}
                />
              )}

              <NlbConfigSection
                tunedNlbs={tunedNlbs}
                tunedNodes={tunedNodes}
                isEditingNlbConfig={isEditingNlbConfig}
                newNlbPort={newNlbPort}
                newNlbProtocol={newNlbProtocol}
                newNlbBackendName={newNlbBackendName}
                newNlbServerIp={newNlbServerIp}
                newNlbServerPort={newNlbServerPort}
                onToggleEditNlb={() => setIsEditingNlbConfig((prev) => !prev)}
                onUpdateNlbListenerPort={handleUpdateNlbListenerPort}
                onDeleteNlbInstance={handleDeleteNlbInstance}
                onAddNlbInstance={handleAddNlbInstance}
                onAddNlbServer={handleAddNlbServer}
                onDeleteNlbServer={handleDeleteNlbServer}
                onNewNlbPortChange={setNewNlbPort}
                onNewNlbProtocolChange={setNewNlbProtocol}
                onNewNlbBackendNameChange={setNewNlbBackendName}
                onNewNlbServerIpChange={setNewNlbServerIp}
                onNewNlbServerPortChange={setNewNlbServerPort}
              />

              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-border-main/20 mt-4">
                {onBack ? (
                  <button
                    type="button"
                    onClick={onBack}
                    className="w-full sm:w-auto px-4 py-2.5 bg-bg-input border border-border-main hover:bg-bg-main text-text-main font-extrabold text-xs rounded-xl transition cursor-pointer flex items-center justify-center space-x-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to 1. Source Analysis</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={() => setShowSaveModal(true)}
                    className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-emerald-400 via-teal-400 to-teal-500 hover:from-emerald-500 hover:to-teal-600 text-slate-950 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-md shadow-emerald-500/20"
                  >
                    <Save className="w-3.5 h-3.5 text-slate-950" />
                    <span>Save Planning Model</span>
                  </button>
                  {onNext && (
                    <button
                      type="button"
                      onClick={handleProceedNext}
                      className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Next: Proceed to 3. Target Cloud Optimizer</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <SaveRevisionModal
        isOpen={showSaveModal}
        onClose={() => setShowSaveModal(false)}
        title="Save Planning Model"
        stageKind="planning"
        defaultName={
          loadedModel
            ? loadedModel.stage === 'planning' &&
              !isBuiltInSampleModel(loadedModel) &&
              !loadedModel.isDraft
              ? cleanModelDisplayName(loadedModel.name)
              : buildDefaultModelName('planning', loadedModel.name)
            : ''
        }
        defaultDescription={
          loadedModel
            ? loadedModel.stage === 'planning' &&
              !isBuiltInSampleModel(loadedModel) &&
              !loadedModel.isDraft
              ? loadedModel.description || 'Refined planning infrastructure model'
              : `Refined planning infrastructure model derived from ${cleanModelDisplayName(loadedModel.name)}`
            : ''
        }
        defaultVersion={
          loadedModel &&
          loadedModel.stage === 'planning' &&
          !isBuiltInSampleModel(loadedModel) &&
          !loadedModel.isDraft
            ? loadedModel.version || '1.0.0'
            : '1.0.0'
        }
        defaultOverwriteId={
          loadedModel &&
          loadedModel.stage === 'planning' &&
          !isBuiltInSampleModel(loadedModel) &&
          !loadedModel.isDraft
            ? loadedModel.id
            : null
        }
        existingRevisions={savedSourceModels
          .filter((m) => !isBuiltInSampleModel(m) && m.stage === 'planning')
          .map((m) => ({
            id: m.id,
            name: m.name,
            description: m.description,
            version: m.version,
          }))}
        onSave={handleSaveArtifact}
      />

      <DeleteModelConfirmModal
        isOpen={showDeleteConfirm && Boolean(pendingModel)}
        onClose={() => setShowDeleteConfirm(false)}
        title="Delete Model"
        modelName={pendingModel?.name || ''}
        onConfirm={async () => {
          if (!pendingModel) return;
          const deletedName = cleanModelDisplayName(pendingModel.name);
          const deletedId = pendingModel.id;
          await deleteSourceModel(deletedId);
          const remaining = allModels.filter((m) => m.id !== deletedId);
          setPendingModelId(remaining[0]?.id || '');
          if (loadedModelId === deletedId || loadedModel?.id === deletedId) {
            setLoadedModelId('');
            setLoadedModel(null);
            setIsModelLoaded(false);
            setTunedNodes([]);
            setTunedNlbs([]);
            setHasUnsavedChanges(false);
            setActiveStep(1);
          }
          setToastTone('success');
          setToastMsg(`Model "${deletedName}" deleted.`);
        }}
      />

      <UnsavedConfirmModal
        isOpen={showUnsavedNextModal}
        onStay={() => setShowUnsavedNextModal(false)}
        onProceed={() => {
          const currentPlanDraft = useMigrationStore.getState().unsavedPlanningDraft;
          if (currentPlanDraft) {
            selectSourceModel(currentPlanDraft);
          }
          if (onNext) onNext();
        }}
      />

      <UnsavedConfirmModal
        isOpen={showOverwriteLoadModal}
        onStay={() => setShowOverwriteLoadModal(false)}
        onProceed={executeLoadModel}
        description="You have unsaved edits in the current editor. Loading another model will overwrite your current unsaved changes. Continue?"
        stayLabel="Cancel"
        proceedLabel="Load and Overwrite"
      />

      <SourceSummaryModal
        isOpen={showSourceSummaryModal}
        format={sourceSummaryFormat}
        content={sourceSummaryContent}
        isLoading={isLoadingSourceSummary}
        onFormatChange={(fmt) => void handleFetchSourceSummary(fmt)}
        onDownload={handleDownloadSourceSummary}
        onClose={() => setShowSourceSummaryModal(false)}
      />

      <ModelToast message={toastMsg} tone={toastTone} onClose={() => setToastMsg(null)} />
    </div>
  );
};
