'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useMigrationStore, calculateJobElapsedSeconds, DataMigrationJob } from '@/store/migrationStore';
import { beetleApi, tumblebugApi, honeybeeApi } from '@/api/client';
import { AiStackLayerStatus } from '@/types/migration';
import { resolveTargetNodeLineage } from '@/utils/nodeLineage';
import { CspCredentialForm } from '../common/CspCredentialForm';
import { DirectoryTreeExplorer } from './DirectoryTreeExplorer';
import {
  Database,
  Key,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  Lock,
  Cloud,
  Server,
  Filter,
  Plus,
  Shield,
  Zap,
  Activity,
  AlertTriangle,
  Terminal,
  Trash2,
  X,
  Sparkles,
  Folder,
  Clock,
  ChevronDown,
  ChevronUp,
  Upload,
  Cpu
} from 'lucide-react';

export const DataTransferCenter: React.FC = () => {
  const {
    namespaceId,
    refinedSourceInfra,
    savedCloudModels,
    jobs,
    dataJobs,
    setDataJobs,
    removeDataJob,
    activeDataJobId,
    setActiveDataJobId
  } = useMigrationStore(
    useShallow((s) => ({
      namespaceId: s.namespaceId,
      refinedSourceInfra: s.refinedSourceInfra,
      savedCloudModels: s.savedCloudModels,
      jobs: s.jobs,
      dataJobs: s.dataJobs,
      setDataJobs: s.setDataJobs,
      removeDataJob: s.removeDataJob,
      activeDataJobId: s.activeDataJobId,
      setActiveDataJobId: s.setActiveDataJobId,
    }))
  );

  // Auto-restore sample job if queue was emptied
  useEffect(() => {
    if (dataJobs.length === 0) {
      setDataJobs([
        {
          id: 'req-data-101',
          reqId: 'req-data-20260724-001',
          nsId: 'mig01',
          csp: 'AWS',
          region: 'ap-northeast-2',
          sourceBucket: 'source-s3-bucket-production',
          targetStorage: 'target-s3-bucket-migrated',
          encryptionKeyId: 'KMS-AES256-GCM-KEY-9982',
          strategy: 'Full Migration + AES256 Payload Encryption',
          status: 'Success',
          startTime: new Date().toISOString(),
          elapsedSeconds: 24,
          logs: [
            'POST /beetle/migration/data (Prefer: respond-async)',
            'HTTP 202 Accepted (ReqID: req-data-20260724-001)',
            'Initializing AES256-GCM Envelope Encryption...',
            'Transferring 1,024 S3 Objects (10.5 GB)...',
            'Data Transfer & Integrity Verification Completed Successfully (Duration: 24s)'
          ],
          isSample: true
        }
      ]);
    }
  }, [dataJobs, setDataJobs]);

  const activeJobId = activeDataJobId || dataJobs[0]?.id || 'req-data-101';
  const setActiveJobId = setActiveDataJobId;

  // Launch Modal State
  const [showLaunchModal, setShowLaunchModal] = useState(false);

  // Credential Profile Modal State
  const [isRegisterCredModalOpen, setIsRegisterCredModalOpen] = useState(false);
  const [credProfileName, setCredProfileName] = useState('');
  const [credCsp, setCredCsp] = useState('aws');
  const [credRegion, setCredRegion] = useState('ap-northeast-2');
  const [credAccessKey, setCredAccessKey] = useState('');
  const [credSecretKey, setCredSecretKey] = useState('');
  const [credTenantId, setCredTenantId] = useState('');
  const [credSubscriptionId, setCredSubscriptionId] = useState('');
  const [savedCredProfiles, setSavedCredProfiles] = useState<
    { id: string; name: string; csp: string; region: string; accessKey: string; secretKey?: string; tenantId?: string; subscriptionId?: string }[]
  >([
    {
      id: 'cred-sample-01',
      name: '[Sample] aws-production-account',
      csp: 'aws',
      region: 'ap-northeast-2',
      accessKey: 'AKIAIOSFODNN7EXAMPLE',
      secretKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'
    }
  ]);

  // Source & Target Access Type Selectors
  const [sourceAccessType, setSourceAccessType] = useState<'object-storage' | 'remote-ssh'>('object-storage');
  const [targetAccessType, setTargetAccessType] = useState<'object-storage' | 'remote-ssh'>('object-storage');

  // Destination Access Engine Mode (Tumblebug API vs MinIO Direct S3)
  const [targetAccessEngine, setTargetAccessEngine] = useState<'tumblebug' | 'minio'>('tumblebug');
  const [targetCsp, setTargetCsp] = useState('aws');
  const [targetRegion, setTargetRegion] = useState('ap-northeast-2');
  const [targetAccessKeyId, setTargetAccessKeyId] = useState('');
  const [targetSecretAccessKey, setTargetSecretAccessKey] = useState('');
  const [targetTenantId, setTargetTenantId] = useState('');
  const [targetSubscriptionId, setTargetSubscriptionId] = useState('');

  // Source Credentials & Region State
  const [dataCsp, setDataCsp] = useState('aws');
  const [dataAccessKeyId, setDataAccessKeyId] = useState('');
  const [dataSecretAccessKey, setDataSecretAccessKey] = useState('');
  const [dataTenantId, setDataTenantId] = useState('');
  const [dataSubscriptionId, setDataSubscriptionId] = useState('');
  const dataEndpoint = 's3.ap-northeast-2.amazonaws.com';
  const [dataRegion, setDataRegion] = useState('ap-northeast-2');
  const [sourceUseSSL, setSourceUseSSL] = useState(true);
  const [targetUseSSL, setTargetUseSSL] = useState(true);

  // Custom Tumblebug Endpoint State
  const [useCustomTumblebug, setUseCustomTumblebug] = useState(false);
  const [customTumblebugEndpoint, setCustomTumblebugEndpoint] = useState('');
  const [customTumblebugUser, setCustomTumblebugUser] = useState('');
  const [customTumblebugPassword, setCustomTumblebugPassword] = useState('');

  // Source SSH Fields & Mode (Honeybee Source Group vs Direct SSH)
  const [sourceSshMode, setSourceSshMode] = useState<'honeybee' | 'direct'>('honeybee');
  const [hbGroups, setHbGroups] = useState<any[]>([]);
  const [selectedHbGroupId, setSelectedHbGroupId] = useState('');
  const [hbConnections, setHbConnections] = useState<any[]>([]);
  const [selectedHbConnId, setSelectedHbConnId] = useState('');
  const [isLoadingHb, setIsLoadingHb] = useState(false);
  const [sourceSshHost, setSourceSshHost] = useState('');
  const [sourceSshPort, setSourceSshPort] = useState('22');
  const [sourceSshUser, setSourceSshUser] = useState('ubuntu');
  const [sourceSshPrivateKey, setSourceSshPrivateKey] = useState('');
  const [sourceSshKeyLabel, setSourceSshKeyLabel] = useState('');
  const [isDraggingSourcePem, setIsDraggingSourcePem] = useState(false);
  const [sourceSshPath, setSourceSshPath] = useState('');

  // Step 2 & 3: Source Storage Selection & Sub-Path / Prefix
  const [sourceBucketList, setSourceBucketList] = useState<string[]>([]);
  const [selectedSourceBucket, setSelectedSourceBucket] = useState('');
  const [sourceScopeMode, setSourceScopeMode] = useState<'all' | 'prefix'>('all');
  const [sourceSubPath, setSourceSubPath] = useState('');
  const [isScanningSource, setIsScanningSource] = useState(false);

  // Target Beetle API / Namespace Selection & Sub-Path / Prefix
  const [dataNsId, setDataNsId] = useState(namespaceId || 'mig01');
  const [targetStorageList, setTargetStorageList] = useState<any[]>([]);
  const [selectedTargetStorage, setSelectedTargetStorage] = useState('');
  const [targetSubPath, setTargetSubPath] = useState('');
  const [isFetchingTargets, setIsFetchingTargets] = useState(false);

  // Target SSH Fields & Mode (Tumblebug Infra vs Direct SSH)
  const [targetSshMode, setTargetSshMode] = useState<'tumblebug' | 'direct'>('tumblebug');
  const [targetKeySourceMode, setTargetKeySourceMode] = useState<'tumblebug' | 'upload'>('tumblebug');
  const [isLoadingTbSshKey, setIsLoadingTbSshKey] = useState(false);
  const [activeTbSshKeyId, setActiveTbSshKeyId] = useState('');
  const [tbInfraList, setTbInfraList] = useState<any[]>([]);
  const [selectedTbInfraId, setSelectedTbInfraId] = useState('');
  const [tbNodeList, setTbNodeList] = useState<any[]>([]);
  const [selectedTbNodeId, setSelectedTbNodeId] = useState('');
  const [isLoadingTbInfra, setIsLoadingTbInfra] = useState(false);
  const [targetSshHost, setTargetSshHost] = useState('');
  const [targetSshPort, setTargetSshPort] = useState('22');
  const [targetSshUser, setTargetSshUser] = useState('cb-user');
  const [targetSshPrivateKey, setTargetSshPrivateKey] = useState('');
  const [targetSshKeyLabel, setTargetSshKeyLabel] = useState('');
  const [isDraggingTargetPem, setIsDraggingTargetPem] = useState(false);
  const [targetSshPath, setTargetSshPath] = useState('');

  // Directory Tree Explorer Toggle State
  const [showDirectoryTree, setShowDirectoryTree] = useState(false);

  // Migration Transfer Parameters
  const [dataStrategy, setDataStrategy] = useState('auto');
  const [rsyncCompress, setRsyncCompress] = useState(true);
  const [rsyncPartial, setRsyncPartial] = useState(true);
  const [rsyncMaxRetries, setRsyncMaxRetries] = useState(3);
  const [rsyncArchive, setRsyncArchive] = useState(true);
  const [includeFilter, setIncludeFilter] = useState('');
  const [excludeFilter, setExcludeFilter] = useState('');
  const [showCommandsSection, setShowCommandsSection] = useState(false);
  const [sourcePreCmd, setSourcePreCmd] = useState('');
  const [destinationPreCmd, setDestinationPreCmd] = useState('');
  const [sourcePostCmd, setSourcePostCmd] = useState('');
  const [destinationPostCmd, setDestinationPostCmd] = useState('');
  const [isEncryptingAndLaunching, setIsEncryptingAndLaunching] = useState(false);
  const [preferAsync, setPreferAsync] = useState(true);
  const [modalError, setModalError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // 4-Layer AI Stack Live Verification (Before vs. After) state
  const [probeSourceHost, setProbeSourceHost] = useState('10.0.1.11');
  const [probeTargetHost, setProbeTargetHost] = useState('');
  const [probeModelName, setProbeModelName] = useState('gemma4:e2b');
  const [isProbingStack, setIsProbingStack] = useState(false);
  const [sourceStackStatus, setSourceStackStatus] = useState<AiStackLayerStatus | null>(null);
  const [targetStackStatus, setTargetStackStatus] = useState<AiStackLayerStatus | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);

  const [prevSourceSshHost, setPrevSourceSshHost] = useState(sourceSshHost);
  if (prevSourceSshHost !== sourceSshHost) {
    setPrevSourceSshHost(sourceSshHost);
    if (sourceSshHost.trim()) {
      setProbeSourceHost(sourceSshHost.trim());
    }
  }

  const [prevTargetHostSync, setPrevTargetHostSync] = useState<{
    targetSshHost: string;
    jobs: typeof jobs;
  } | null>(null);
  if (
    !prevTargetHostSync ||
    prevTargetHostSync.targetSshHost !== targetSshHost ||
    prevTargetHostSync.jobs !== jobs
  ) {
    setPrevTargetHostSync({ targetSshHost, jobs });
    if (targetSshHost.trim()) {
      setProbeTargetHost(targetSshHost.trim());
    } else if (!probeTargetHost && Array.isArray(jobs)) {
      const completedRealJob = jobs.find((j) => !j.isSample && j.status === 'Success' && Array.isArray(j.vms) && j.vms.length > 0);
      if (completedRealJob?.vms) {
        const gpuVm =
          completedRealJob.vms.find((v) => /g4dn|g5|g6|g2-|p3|p4|a2-|a3-|gpu/i.test(`${v.specId} ${v.name}`)) ||
          completedRealJob.vms[0];
        const candidateIp =
          gpuVm?.publicIp && gpuVm.publicIp !== 'N/A' && gpuVm.publicIp !== 'Allocating...'
            ? gpuVm.publicIp
            : gpuVm?.privateIp && gpuVm.privateIp !== 'N/A'
            ? gpuVm.privateIp
            : '';
        if (candidateIp) {
          setProbeTargetHost(candidateIp);
        }
      }
    }
  }

  const handleVerifyAiStack = async (mode: 'both' | 'source' | 'target' = 'both') => {
    if (isProbingStack) return;
    const srcIp = probeSourceHost.trim();
    const tgtIp = probeTargetHost.trim();
    if ((mode === 'both' || mode === 'source') && !srcIp) {
      setProbeError('Enter the Source AI node IPv4 address (e.g., 10.0.1.11).');
      return;
    }
    if ((mode === 'both' || mode === 'target') && !tgtIp) {
      setProbeError('Enter the Target Cloud GPU node IPv4 address.');
      return;
    }
    setProbeError(null);
    setIsProbingStack(true);
    try {
      const model = probeModelName.trim() || 'gemma4:e2b';
      if (mode === 'both') {
        const [srcRes, tgtRes] = await Promise.all([
          beetleApi.verifyAiStackEndpoint(srcIp, model),
          beetleApi.verifyAiStackEndpoint(tgtIp, model)
        ]);
        setSourceStackStatus(srcRes);
        setTargetStackStatus(tgtRes);
      } else if (mode === 'source') {
        const srcRes = await beetleApi.verifyAiStackEndpoint(srcIp, model);
        setSourceStackStatus(srcRes);
      } else {
        const tgtRes = await beetleApi.verifyAiStackEndpoint(tgtIp, model);
        setTargetStackStatus(tgtRes);
      }
    } catch (err: any) {
      setProbeError(err?.message || 'Failed to probe AI Stack endpoints.');
    } finally {
      setIsProbingStack(false);
    }
  };

  const handleLoadSampleVerification = () => {
    const nowIso = new Date().toISOString();
    const sampleDigest = 'sha256:9f84b6e12a4d0c7e51a33f90b4c18d7e62f1a8c45b9e3012d7c8a6b41e90f231';
    const srcHost = probeSourceHost.trim() || '10.0.1.11';
    const tgtHost = probeTargetHost.trim() || '52.78.142.88';
    setProbeError(null);
    setSourceStackStatus({
      host: srcHost,
      checkedAt: nowIso,
      isSample: true,
      openWebUi: { ok: true, port: 7860, httpStatus: 200, latencyMs: 18, version: 'Kotaemon' },
      ollamaTags: {
        ok: true,
        latencyMs: 14,
        modelName: 'gemma4:e2b',
        sizeBytes: 4620000000,
        digest: sampleDigest,
        parameterSize: '2.6B',
        quantizationLevel: 'Q4_K_M',
        totalModels: 2
      },
      ollamaPs: { ok: true, vramBytes: 5840000000, activeModel: 'gemma4:e2b + bge-m3', gpuAccelerated: true },
      inference: {
        ok: true,
        latencyMs: 412,
        tokensPerSec: 64.2,
        evalCount: 24,
        responseSnippet: 'Source GPU inference ready.'
      }
    });
    setTargetStackStatus({
      host: tgtHost,
      checkedAt: nowIso,
      isSample: true,
      openWebUi: { ok: true, port: 7860, httpStatus: 200, latencyMs: 22, version: 'Kotaemon' },
      ollamaTags: {
        ok: true,
        latencyMs: 17,
        modelName: 'gemma4:e2b',
        sizeBytes: 4620000000,
        digest: sampleDigest,
        parameterSize: '2.6B',
        quantizationLevel: 'Q4_K_M',
        totalModels: 2
      },
      ollamaPs: { ok: true, vramBytes: 5840000000, activeModel: 'gemma4:e2b + bge-m3', gpuAccelerated: true },
      inference: {
        ok: true,
        latencyMs: 389,
        tokensPerSec: 68.5,
        evalCount: 24,
        responseSnippet: 'Target cloud GPU inference ready.'
      }
    });
  };

  const isBothRemoteSsh = sourceAccessType === 'remote-ssh' && targetAccessType === 'remote-ssh';
  const hasAnyRemoteSsh = sourceAccessType === 'remote-ssh' || targetAccessType === 'remote-ssh';
  const isSourceRemoteSsh = sourceAccessType === 'remote-ssh';
  const isTargetRemoteSsh = targetAccessType === 'remote-ssh';

  if (!isBothRemoteSsh && ['direct', 'ssh-agent-fwd-push', 'ssh-agent-fwd-pull'].includes(dataStrategy)) {
    setDataStrategy('auto');
  }

  if (!hasAnyRemoteSsh && showCommandsSection) {
    setShowCommandsSection(false);
  }

  // Item 3: Filter Presets & Tag Pill Helpers
  const handleAddIncludePreset = (pattern: string) => {
    if (!includeFilter.trim()) {
      setIncludeFilter(pattern);
    } else {
      const existing = includeFilter.split(',').map(s => s.trim()).filter(Boolean);
      if (!existing.includes(pattern)) {
        setIncludeFilter([...existing, pattern].join(', '));
      }
    }
  };

  const handleRemoveIncludeTag = (patternToRemove: string) => {
    const existing = includeFilter.split(',').map(s => s.trim()).filter(Boolean);
    setIncludeFilter(existing.filter(p => p !== patternToRemove).join(', '));
  };

  const handleAddExcludePreset = (pattern: string) => {
    if (!excludeFilter.trim()) {
      setExcludeFilter(pattern);
    } else {
      const existing = excludeFilter.split(',').map(s => s.trim()).filter(Boolean);
      if (!existing.includes(pattern)) {
        setExcludeFilter([...existing, pattern].join(', '));
      }
    }
  };

  const handleRemoveExcludeTag = (patternToRemove: string) => {
    const existing = excludeFilter.split(',').map(s => s.trim()).filter(Boolean);
    setExcludeFilter(existing.filter(p => p !== patternToRemove).join(', '));
  };

  // Two-way toggle helpers for DirectoryTreeExplorer
  const handleToggleIncludePattern = (pattern: string) => {
    const existing = includeFilter.split(',').map(s => s.trim()).filter(Boolean);
    if (existing.includes(pattern)) {
      setIncludeFilter(existing.filter(p => p !== pattern).join(', '));
    } else {
      setIncludeFilter([...existing, pattern].join(', '));
      handleRemoveExcludeTag(pattern);
    }
  };

  const handleToggleExcludePattern = (pattern: string) => {
    const existing = excludeFilter.split(',').map(s => s.trim()).filter(Boolean);
    if (existing.includes(pattern)) {
      setExcludeFilter(existing.filter(p => p !== pattern).join(', '));
    } else {
      setExcludeFilter([...existing, pattern].join(', '));
      handleRemoveIncludeTag(pattern);
    }
  };

  // Find AI GPU node in Honeybee Source Group connections (e.g., ai-gpu-01 among 9 source nodes)
  const findAiSourceConn = (conns: any[]) => {
    if (!Array.isArray(conns) || conns.length === 0) return null;
    return (
      conns.find((c: any) => /^ai-gpu-01$/i.test(String(c.name || c.id || ''))) ||
      conns.find((c: any) => /^(ai-|gpu-|ollama)/i.test(String(c.name || c.id || ''))) ||
      conns[0]
    );
  };

  const activeCloudModelNodeGroups =
    savedCloudModels.find(
      (m) =>
        m.id === selectedTbInfraId ||
        m.name === selectedTbInfraId ||
        m.cloudInfraModel?.targetInfra?.name === selectedTbInfraId
    )?.cloudInfraModel?.targetInfra?.nodeGroups || [];

  // Find AI GPU node in Tumblebug migrated infra nodes (prefers Running nodes with a valid IP)
  const findAiTargetNode = (nodes: any[]) => {
    if (!Array.isArray(nodes) || nodes.length === 0) return null;
    const isReachableNode = (n: any) =>
      String(n.status || '').toLowerCase() !== 'failed' &&
      Boolean(n.publicIP || n.publicIp || n.privateIP || n.privateIp);
    const gpuRegex = /(ai-gpu-01|ai-gpu|nvidiat4|nvidial4|gpu|g4dn|g5|p3|p4|t4|l4|a10|a100|nc\d)/i;
    const matchText = (n: any) => {
      const lineage = resolveTargetNodeLineage(n, activeCloudModelNodeGroups, refinedSourceInfra);
      return `${n.name || ''} ${n.id || ''} ${n.subGroupId || ''} ${n.specId || ''} ${n.cspResourceName || ''} ${lineage?.sourceHostname || ''}`;
    };

    return (
      nodes.find((n: any) => isReachableNode(n) && gpuRegex.test(matchText(n))) ||
      nodes.find((n: any) => isReachableNode(n)) ||
      nodes.find((n: any) => gpuRegex.test(matchText(n))) ||
      nodes[0]
    );
  };

  // Apply AIMX (Ollama + Kotaemon) filter preset & auto-select AI GPU server + /opt/aimx/ai-service path
  const handleApplyAimxPreset = async () => {
    setSourceAccessType('remote-ssh');
    setTargetAccessType('remote-ssh');
    setSourceSshPath('/opt/aimx/ai-service');
    setTargetSshPath('/opt/aimx/ai-service');
    if (hbConnections.length > 0) {
      const aiConn = findAiSourceConn(hbConnections);
      if (aiConn) applyHbConnection(aiConn);
    } else {
      if (!sourceSshHost.trim()) {
        setSourceSshHost('10.0.1.11');
        setSourceSshPort('22');
        setSourceSshUser('ubuntu');
      }
      if (sourceSshMode === 'honeybee') {
        handleFetchHoneybeeGroups(true);
      }
    }
    if (!selectedTbNodeId || !targetSshHost.trim()) {
      if (tbNodeList.length > 0) {
        const aiTarget = findAiTargetNode(tbNodeList);
        if (aiTarget) await applyTbNode(dataNsId, aiTarget);
      } else if (targetSshMode === 'tumblebug') {
        handleFetchTargetInfras(dataNsId, true);
      }
    }
    setIncludeFilter('ollama/models/blobs/**, ollama/models/manifests/**, ktem_app_data/**, docker-compose.yml');
    setExcludeFilter('*.log, *.tmp, __pycache__/**');
    setSourcePreCmd('cd /opt/aimx/ai-service && sudo docker compose stop && sync && sudo chown -R $(id -un):$(id -gn) /opt/aimx/ai-service && sudo chmod -R u+rwX,g+rX,o+rX /opt/aimx/ai-service');
    setDestinationPreCmd('if [ -f /opt/aimx/ai-service/docker-compose.yml ]; then cd /opt/aimx/ai-service && sudo docker compose stop 2>/dev/null || true; fi && sudo mkdir -p /opt/aimx/ai-service/ollama/.nv /opt/aimx/ai-service/ktem_app_data/fasttext-langdetect && sudo chown -R $(id -un):$(id -gn) /opt/aimx/ai-service && chmod 755 /opt/aimx/ai-service');
    setSourcePostCmd('cd /opt/aimx/ai-service && sudo docker compose up -d');
    setDestinationPostCmd(
      [
        'export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a',
        'for i in $(seq 1 12); do ! sudo fuser /var/lib/dpkg/lock-frontend >/dev/null 2>&1 && ! sudo fuser /var/lib/apt/lists/lock >/dev/null 2>&1 && break; sleep 5; done',
        'if ! command -v docker >/dev/null 2>&1; then curl -fsSL https://get.docker.com | sudo sh; fi',
        'if ! sudo docker compose version >/dev/null 2>&1; then sudo apt-get -o DPkg::Lock::Timeout=600 update -qq && (sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker-compose-v2 || sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker-compose-plugin); fi',
        'if ! command -v lspci >/dev/null 2>&1; then sudo apt-get -o DPkg::Lock::Timeout=600 update -qq && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq pciutils; fi',
        [
          'if sudo lspci 2>/dev/null | grep -qi nvidia; then',
          'if ! nvidia-smi >/dev/null 2>&1; then',
          'KVER=$(uname -r); UBU_VER=$(. /etc/os-release 2>/dev/null && echo "$VERSION_ID" | tr -d "." || echo "2204");',
          '[ "$UBU_VER" = "2404" ] && RDIST="ubuntu2404" || RDIST="ubuntu2204";',
          'sudo apt-get -o DPkg::Lock::Timeout=600 update -qq',
          '&& (sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "linux-headers-$KVER" build-essential dkms || sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq linux-headers-generic build-essential dkms)',
          '&& (sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "linux-modules-extra-$KVER" || true);',
          'if [ -f "/lib/modules/$KVER/build/.config" ]; then',
          'KGCC=$(grep "CONFIG_CC_VERSION_TEXT=" "/lib/modules/$KVER/build/.config" 2>/dev/null | sed "s/.*gcc.*[ (]\\([0-9]\\+\\)\\..*/\\1/" || true);',
          'SGCC=$(gcc -dumpversion 2>/dev/null | cut -d. -f1 || true);',
          'if [ -n "$KGCC" ] && [ -n "$SGCC" ] && [ "$KGCC" -gt "$SGCC" ] 2>/dev/null; then',
          'sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "gcc-$KGCC" && sudo mkdir -p /etc/dkms/framework.conf.d && echo "export CC=/usr/bin/gcc-$KGCC" | sudo tee /etc/dkms/framework.conf.d/cc.conf >/dev/null;',
          'fi; fi;',
          'curl -fsSL "https://developer.download.nvidia.com/compute/cuda/repos/${RDIST}/x86_64/cuda-keyring_1.1-1_all.deb" -o /tmp/cuda-keyring.deb',
          '&& sudo dpkg -i --force-confdef --force-confold /tmp/cuda-keyring.deb && rm -f /tmp/cuda-keyring.deb',
          '&& sudo apt-get -o DPkg::Lock::Timeout=600 update -qq',
          '&& (sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq -o Dpkg::Options::="--force-overwrite" cuda-drivers-580-open || sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq -o Dpkg::Options::="--force-overwrite" cuda-drivers-580 || sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq -o Dpkg::Options::="--force-overwrite" cuda-drivers)',
          '&& (sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nvidia-modprobe || true)',
          '&& (sudo rmmod nouveau 2>/dev/null || true) && (sudo modprobe nvidia 2>/dev/null || true) && (sudo modprobe nvidia-uvm 2>/dev/null || true);',
          'fi',
          '&& if ! command -v nvidia-ctk >/dev/null 2>&1; then',
          'curl -fsSL https://nvidia.github.io/libnvidia-container/gpgkey | sudo gpg --dearmor --yes -o /usr/share/keyrings/nvidia-container-toolkit-keyring.gpg',
          '&& curl -s -L https://nvidia.github.io/libnvidia-container/stable/deb/nvidia-container-toolkit.list | sed "s#deb https://#deb [signed-by=/usr/share/keyrings/nvidia-container-toolkit-keyring.gpg] https://#g" | sudo tee /etc/apt/sources.list.d/nvidia-container-toolkit.list >/dev/null',
          '&& sudo apt-get -o DPkg::Lock::Timeout=600 update -qq && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nvidia-container-toolkit;',
          'fi',
          '&& if ! grep -q "nvidia" /etc/docker/daemon.json 2>/dev/null; then sudo nvidia-ctk runtime configure --runtime=docker >/dev/null 2>&1 && sudo systemctl restart docker; fi;',
          'fi',
        ].join(' '),
        'sudo chown -R $(id -un):$(id -gn) /opt/aimx/ai-service && sudo chmod -R u+rwX,g+rX,o+rX /opt/aimx/ai-service',
        'cd /opt/aimx/ai-service && sudo docker compose up -d',
        [
          '(AI_MODEL=$(grep -E "LOCAL_MODEL=" /opt/aimx/ai-service/docker-compose.yml 2>/dev/null | head -1 | sed "s/.*LOCAL_MODEL=//" | tr -d " \\"\\r");',
          '[ -z "$AI_MODEL" ] && AI_MODEL="gemma4:e2b";',
          'AI_EMB=$(grep -E "LOCAL_MODEL_EMBEDDINGS=" /opt/aimx/ai-service/docker-compose.yml 2>/dev/null | head -1 | sed "s/.*LOCAL_MODEL_EMBEDDINGS=//" | tr -d " \\"\\r");',
          '[ -z "$AI_EMB" ] && AI_EMB="bge-m3";',
          'for i in $(seq 1 20); do curl -sf http://localhost:11434/api/tags >/dev/null 2>&1 && break; sleep 2; done;',
          'curl -sf --max-time 300 http://localhost:11434/api/generate -H "Content-Type: application/json" -d "{\\"model\\":\\"$AI_MODEL\\",\\"prompt\\":\\"Hello!\\",\\"options\\":{\\"num_predict\\":32},\\"stream\\":false,\\"keep_alive\\":\\"30m\\"}" >/dev/null 2>&1 || true;',
          'curl -sf --max-time 300 http://localhost:11434/api/embed -H "Content-Type: application/json" -d "{\\"model\\":\\"$AI_EMB\\",\\"input\\":\\"Cloud-Barista conference presentation RAG migration\\",\\"keep_alive\\":\\"30m\\"}" >/dev/null 2>&1 || true;',
          'for i in $(seq 1 45); do curl -s -o /dev/null -w "%{http_code}" http://localhost:7860/ | grep -Eq "^(200|302|307)$" && break; sleep 3; done;',
          'if [ ! -s /opt/aimx/ai-service/ktem_app_data/fasttext-langdetect/lid.176.bin ]; then sudo docker cp aimx-kotaemon:/app/.venv/lib/python3.10/site-packages/fast_langdetect/resources/lid.176.ftz /opt/aimx/ai-service/ktem_app_data/fasttext-langdetect/lid.176.bin 2>/dev/null || true; fi)',
        ].join(' '),
      ].join(' && ')
    );
    setShowDirectoryTree(true);
    setShowCommandsSection(true);
  };

  // Reset Source/Destination endpoints, paths, filters, and commands to clean defaults
  const handleResetModalPreset = () => {
    // Source Endpoint reset
    setSelectedHbConnId('');
    setSourceSshHost('');
    setSourceSshPort('22');
    setSourceSshUser('ubuntu');
    setSourceSshPrivateKey('');
    setSourceSshKeyLabel('');
    setSourceSshPath('');
    setDataAccessKeyId('');
    setDataSecretAccessKey('');
    setDataTenantId('');
    setDataSubscriptionId('');
    setSourceScopeMode('all');
    setSourceSubPath('');

    // Destination Endpoint reset
    setSelectedTbNodeId('');
    setTargetSshHost('');
    setTargetSshPort('22');
    setTargetSshUser(targetSshMode === 'tumblebug' ? 'cb-user' : 'ubuntu');
    setTargetSshPrivateKey('');
    setTargetSshKeyLabel('');
    setActiveTbSshKeyId('');
    setTargetKeySourceMode('tumblebug');
    setTargetSshPath('');
    setTargetAccessKeyId('');
    setTargetSecretAccessKey('');
    setTargetTenantId('');
    setTargetSubscriptionId('');
    setTargetSubPath('');

    // Filters, Commands & Strategy reset
    setIncludeFilter('');
    setExcludeFilter('');
    setSourcePreCmd('');
    setDestinationPreCmd('');
    setSourcePostCmd('');
    setDestinationPostCmd('');
    setShowDirectoryTree(false);
    setShowCommandsSection(false);
    setDataStrategy('auto');
    setRsyncArchive(true);
    setRsyncCompress(true);
    setRsyncPartial(true);
    setRsyncMaxRetries(3);
    setModalError(null);
  };

  // Apply MySQL / MariaDB Dump & Restore command preset
  const handleApplyMysqlCmdPreset = () => {
    if (!hasAnyRemoteSsh) return;
    if (isSourceRemoteSsh) {
      setSourcePreCmd('mkdir -p /tmp/db_backup && mysqldump -u root --all-databases --single-transaction > /tmp/db_backup/dump.sql');
      setSourcePostCmd('rm -f /tmp/db_backup/dump.sql');
    }
    if (isTargetRemoteSsh) {
      setDestinationPreCmd('mkdir -p /tmp/db_backup');
      setDestinationPostCmd('mysql -u root < /tmp/db_backup/dump.sql');
    }
    setShowCommandsSection(true);
  };

  // Decode or sanitize Honeybee SSH username (Honeybee RSA-encrypts stored user strings)
  const resolveHoneybeeUsername = (raw?: string): string => {
    if (!raw) return 'ubuntu';
    if (raw.length > 32 && /^[A-Za-z0-9+/=]+$/.test(raw)) {
      try {
        const decoded = atob(raw);
        if (decoded && decoded.length <= 64 && /^[\x20-\x7E]+$/.test(decoded)) {
          return decoded;
        }
      } catch {
        // Encrypted ciphertext cannot be decoded in browser
      }
      return 'ubuntu';
    }
    return raw;
  };

  // Apply selected Honeybee connection info to Source SSH fields
  const applyHbConnection = (conn: any) => {
    if (!conn) return;
    setSelectedHbConnId(conn.id || conn.name || '');
    setSourceSshHost(conn.ip_address || conn.ip || '');
    setSourceSshPort(String(conn.ssh_port || conn.port || '22'));
    setSourceSshUser(resolveHoneybeeUsername(conn.user));
  };

  // Fetch Connections for a selected Honeybee Source Group
  const handleSelectHbGroup = async (sgId: string, preferAiNode = false) => {
    setSelectedHbGroupId(sgId);
    if (!sgId) {
      setHbConnections([]);
      setSelectedHbConnId('');
      return;
    }
    setIsLoadingHb(true);
    try {
      const res = await honeybeeApi.getConnectionInfoList(sgId);
      const list = res?.connection_info || (Array.isArray(res) ? res : []);
      setHbConnections(list);
      if (list.length > 0) {
        const targetConn = preferAiNode ? findAiSourceConn(list) : list[0];
        applyHbConnection(targetConn || list[0]);
      } else {
        setSelectedHbConnId('');
      }
    } catch {
      setHbConnections([]);
      setSelectedHbConnId('');
    } finally {
      setIsLoadingHb(false);
    }
  };

  // Fetch Honeybee Source Groups for Source SSH selection
  const handleFetchHoneybeeGroups = async (preferAiNode = false) => {
    setIsLoadingHb(true);
    try {
      const res = await honeybeeApi.getSourceGroups();
      const list = res?.source_group || (Array.isArray(res) ? res : []);
      setHbGroups(list);
      if (list.length > 0) {
        const targetGroupId = selectedHbGroupId && list.some((g: any) => g.id === selectedHbGroupId)
          ? selectedHbGroupId
          : list[0].id;
        await handleSelectHbGroup(targetGroupId, preferAiNode);
      } else {
        setSelectedHbGroupId('');
        setHbConnections([]);
      }
    } catch {
      setHbGroups([]);
      setHbConnections([]);
    } finally {
      setIsLoadingHb(false);
    }
  };

  // Fetch Tumblebug-managed SSH Private Key by sshKeyId
  const fetchTbManagedSshKey = async (nsId: string, sshKeyId: string) => {
    if (!sshKeyId) return;
    setIsLoadingTbSshKey(true);
    try {
      const sshKeyObj = await tumblebugApi.getSshKey(nsId || 'mig01', sshKeyId);
      if (sshKeyObj?.privateKey) {
        setTargetSshPrivateKey(normalizePemKey(sshKeyObj.privateKey));
        setTargetSshKeyLabel(`Tumblebug (${sshKeyId})`);
      }
      if (sshKeyObj?.verifiedUsername || sshKeyObj?.username) {
        setTargetSshUser(sshKeyObj.verifiedUsername || sshKeyObj.username);
      }
    } finally {
      setIsLoadingTbSshKey(false);
    }
  };

  // Apply selected Tumblebug Target Node to Destination SSH fields (including SSH Private Key lookup)
  const applyTbNode = async (nsId: string, node: any, forceKeyFetch = false) => {
    if (!node) return;
    const nodeId = node.id || node.name || '';
    setSelectedTbNodeId(nodeId);
    setTargetSshHost(node.publicIP || node.publicIp || node.privateIP || node.privateIp || '');
    setTargetSshPort(String(node.sshPort || '22'));
    setTargetSshUser(node.vmUserName || node.nodeUserName || node.userName || 'cb-user');
    const sshKeyId = node.sshKeyId || node.cspSshKeyId || '';
    setActiveTbSshKeyId(sshKeyId);
    if (sshKeyId && (targetKeySourceMode === 'tumblebug' || forceKeyFetch)) {
      await fetchTbManagedSshKey(nsId || 'mig01', sshKeyId);
    }
  };

  // Select a Tumblebug Migrated Infra and load its VM nodes
  const handleSelectTbInfra = async (nsId: string, infraId: string, infraListFallback?: any[], preferAiNode = false) => {
    setSelectedTbInfraId(infraId);
    if (!infraId) {
      setTbNodeList([]);
      setSelectedTbNodeId('');
      return;
    }
    setIsLoadingTbInfra(true);
    try {
      const fallbackObj = (infraListFallback || tbInfraList).find((item: any) => (item.id || item.name) === infraId);
      const fallbackNodes = fallbackObj?.node || fallbackObj?.vm || fallbackObj?.nodes || [];
      let nodes: any[] = Array.isArray(fallbackNodes) && fallbackNodes.length > 0 ? fallbackNodes : [];

      if (nodes.length === 0) {
        const detail = (await beetleApi.getMigratedInfraDetail(nsId || 'mig01', infraId)) ||
          (await tumblebugApi.getInfra(nsId || 'mig01', infraId));
        nodes = detail?.node || detail?.vm || detail?.nodes || [];
      }

      setTbNodeList(nodes);
      if (nodes.length > 0) {
        const firstActiveNode =
          nodes.find((n: any) => Boolean(n.publicIP || n.publicIp || n.privateIP || n.privateIp)) || nodes[0];
        const targetNode = preferAiNode ? findAiTargetNode(nodes) : firstActiveNode;
        await applyTbNode(nsId || 'mig01', targetNode || firstActiveNode);
      } else {
        setSelectedTbNodeId('');
      }
    } catch {
      setTbNodeList([]);
      setSelectedTbNodeId('');
    } finally {
      setIsLoadingTbInfra(false);
    }
  };

  // Fetch Tumblebug Migrated Infras for Destination SSH selection
  const handleFetchTargetInfras = async (nsIdToFetch: string, preferAiNode = false) => {
    setIsLoadingTbInfra(true);
    try {
      const targetNs = nsIdToFetch || 'mig01';
      const infras = await beetleApi.getMigratedInfraList(targetNs);
      let list = Array.isArray(infras) ? infras : [];
      if (list.length === 0) {
        const idList = await beetleApi.getMigratedInfraIdList(targetNs);
        if (Array.isArray(idList) && idList.length > 0) {
          list = idList.map((id: string) => ({ id, name: id }));
        }
      }
      setTbInfraList(list);
      if (list.length > 0) {
        const firstId = list[0].id || list[0].name || '';
        await handleSelectTbInfra(targetNs, firstId, list, preferAiNode);
      } else {
        setSelectedTbInfraId('');
        setTbNodeList([]);
        setSelectedTbNodeId('');
      }
    } catch {
      setTbInfraList([]);
      setTbNodeList([]);
    } finally {
      setIsLoadingTbInfra(false);
    }
  };

  const selectTbInfraRef = useRef(handleSelectTbInfra);
  const tbInfraStateRef = useRef({ dataNsId, tbInfraList, isLoadingTbInfra });
  useEffect(() => {
    selectTbInfraRef.current = handleSelectTbInfra;
    tbInfraStateRef.current = { dataNsId, tbInfraList, isLoadingTbInfra };
  });

  // Auto-populate Target Nodes if Migrated Infra is selected but tbNodeList is empty (e.g. after HMR or mode switch)
  useEffect(() => {
    if (
      showLaunchModal &&
      targetAccessType === 'remote-ssh' &&
      targetSshMode === 'tumblebug' &&
      selectedTbInfraId &&
      tbNodeList.length === 0
    ) {
      const { dataNsId: nsId, tbInfraList: infraList, isLoadingTbInfra: loading } = tbInfraStateRef.current;
      if (!loading) {
        let cancelled = false;
        Promise.resolve().then(() => {
          if (!cancelled) void selectTbInfraRef.current(nsId, selectedTbInfraId, infraList);
        });
        return () => {
          cancelled = true;
        };
      }
    }
  }, [showLaunchModal, targetAccessType, targetSshMode, selectedTbInfraId, tbNodeList.length]);

  // Normalize PEM private key (supports both multiline .pem and _oneline.pem with escaped \n)
  const normalizePemKey = (raw: string): string => {
    if (!raw) return '';
    return raw.trim().replace(/\\n/g, '\n');
  };

  // Calculate UTF-8 byte length of a PEM key string for badge display
  const getPemByteSize = (pem: string): string => {
    if (!pem) return '0';
    return new Blob([pem]).size.toLocaleString();
  };

  // Drag-and-drop PEM key file reader
  const handlePemFileDrop = (
    e: React.DragEvent<HTMLElement>,
    setter: React.Dispatch<React.SetStateAction<string>>,
    labelSetter?: React.Dispatch<React.SetStateAction<string>>,
    dragSetter?: React.Dispatch<React.SetStateAction<boolean>>
  ) => {
    e.preventDefault();
    dragSetter?.(false);
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        setter(normalizePemKey(ev.target.result));
        labelSetter?.(file.name);
      }
    };
    reader.readAsText(file);
  };

  // Click-to-upload PEM key file reader
  const handlePemFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<string>>,
    labelSetter?: React.Dispatch<React.SetStateAction<string>>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        setter(normalizePemKey(ev.target.result));
        labelSetter?.(file.name);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Load initial regions dynamically via CB-Tumblebug REST API on initial mount
  useEffect(() => {
    const initTumblebugData = async () => {
      try {
        const initialRegions = await tumblebugApi.getRegions('aws');
        if (initialRegions.length > 0) {
          setDataRegion(initialRegions[0].id);
          setCredRegion(initialRegions[0].id);
        }
      } catch (err) {
        console.warn('Tumblebug API initialization error:', err);
      }
    };
    initTumblebugData();
  }, []);

  // Dynamic CSP Switch Handler (calls GET /tumblebug/provider/{csp}/region)
  const handleCspChange = async (newCsp: string) => {
    setDataCsp(newCsp);
    // Reset credential inputs when switching CSP
    setDataAccessKeyId('');
    setDataSecretAccessKey('');
    setDataTenantId('');
    setDataSubscriptionId('');

    try {
      const fetchedRegions = await tumblebugApi.getRegions(newCsp);
      if (fetchedRegions.length > 0) {
        setDataRegion(fetchedRegions[0].id);
      }
    } catch (err) {
      console.warn(`Failed to fetch Tumblebug regions for ${newCsp}:`, err);
    }
  };

  // Modal CSP Switch Handler
  const handleModalCspChange = async (newCsp: string) => {
    setCredCsp(newCsp);
    setCredAccessKey('');
    setCredSecretKey('');
    setCredTenantId('');
    setCredSubscriptionId('');

    try {
      const fetchedRegions = await tumblebugApi.getRegions(newCsp);
      if (fetchedRegions.length > 0) {
        setCredRegion(fetchedRegions[0].id);
      }
    } catch (err) {
      console.warn(`Failed to fetch Tumblebug modal regions for ${newCsp}:`, err);
    }
  };

  // Target Bucket Scan State (for MinIO Direct S3 mode)
  const [targetBucketList, setTargetBucketList] = useState<string[]>([]);
  const [selectedTargetBucket, setSelectedTargetBucket] = useState('');
  const [isScanningTarget, setIsScanningTarget] = useState(false);

  // Fetch target migrated object storages for chosen namespace via Beetle API
  const handleFetchTargetStorages = async (nsIdToFetch: string) => {
    setIsFetchingTargets(true);
    try {
      const storages = await beetleApi.getMigratedObjectStorages(nsIdToFetch || 'mig01');
      const list = Array.isArray(storages) ? storages : [];
      setTargetStorageList(list);
      if (list.length > 0) {
        const firstId = list[0].id || list[0].name || list[0].bucketName || list[0].osId || '';
        setSelectedTargetStorage(firstId);
      } else {
        setSelectedTargetStorage('');
      }
    } catch {
      setSelectedTargetStorage('');
    } finally {
      setIsFetchingTargets(false);
    }
  };

  // Scan Target Storage Bucket List (for MinIO Direct S3 mode)
  const handleScanTargetBuckets = async () => {
    if (!targetAccessKeyId || !targetSecretAccessKey) {
      alert(`Please enter Access Key for Target ${targetCsp.toUpperCase()}.`);
      return;
    }
    setIsScanningTarget(true);
    setModalError(null);
    try {
      const res = await beetleApi.scanSourceObjectStorage({
        csp: targetCsp,
        accessKeyId: targetAccessKeyId,
        secretAccessKey: targetSecretAccessKey,
        region: targetRegion
      });
      if (res.success && res.bucketNames && res.bucketNames.length > 0) {
        setTargetBucketList(res.bucketNames);
        setSelectedTargetBucket(res.bucketNames[0]);
      }
    } catch (err: any) {
      console.warn('Target bucket scan warning:', err);
    } finally {
      setIsScanningTarget(false);
    }
  };

  // Scan Source Storage List via MinIO S3 SDK (POST /beetle/migration/middleware/objectStorage/scan)
  const handleScanSourceBuckets = async () => {
    if (sourceAccessType === 'object-storage') {
      if (!dataAccessKeyId || !dataSecretAccessKey) {
        alert(`Please enter Access Key / Secret Key for ${dataCsp.toUpperCase()}.`);
        return;
      }
      setIsScanningSource(true);
      setModalError(null);
      try {
        const res = await beetleApi.scanSourceObjectStorage({
          csp: dataCsp,
          accessKeyId: dataAccessKeyId,
          secretAccessKey: dataSecretAccessKey,
          region: dataRegion
        });
        if (res.success && Array.isArray(res.bucketNames) && res.bucketNames.length > 0) {
          setSourceBucketList(res.bucketNames);
          setSelectedSourceBucket(res.bucketNames[0]);
        } else if (res.error) {
          setModalError(res.error);
        }
      } catch (err: any) {
        setModalError(err.message || 'Failed to scan source buckets via MinIO S3 SDK.');
      } finally {
        setIsScanningSource(false);
      }
    } else {
      setIsScanningSource(true);
      setTimeout(() => {
        setSourceBucketList([sourceSshPath, `${sourceSshPath}/media`, `${sourceSshPath}/uploads`]);
        setSelectedSourceBucket(sourceSshPath);
        setIsScanningSource(false);
      }, 600);
    }
  };

  const handleOpenLaunchModal = () => {
    setShowLaunchModal(true);
    handleFetchTargetStorages(dataNsId);
    handleFetchHoneybeeGroups();
    handleFetchTargetInfras(dataNsId);
  };

  // Execute Data Migration with Credential Field Encryption & Full Object Storage Path Construction
  const handleConfirmLaunchDataMigration = async () => {
    setIsEncryptingAndLaunching(true);
    setModalError(null);

    try {
      // Step 1: Fetch One-Time RSA Encryption Key Bundle
      const keyBundle = await beetleApi.getDataMigrationEncryptionKey();

      // Construct Full Path according to Beetle transx.DataLocation.Path specification
      const rawSourceBucket = selectedSourceBucket || 'source-bucket-01';
      const cleanSourceSubPath = (sourceScopeMode === 'all') ? '' : sourceSubPath.trim().replace(/^\/+/, '');
      const fullSourcePath = sourceAccessType === 'object-storage' 
        ? (cleanSourceSubPath ? `${rawSourceBucket}/${cleanSourceSubPath}` : rawSourceBucket) 
        : (sourceSshPath.trim() || '/');

      const rawTargetStorage = targetAccessEngine === 'tumblebug'
        ? (selectedTargetStorage || 'target-storage-01')
        : (selectedTargetBucket || 'dest-bucket-01');
      const cleanTargetSubPath = targetSubPath.trim().replace(/^\/+/, '');
      const fullTargetPath = targetAccessType === 'object-storage' 
        ? (cleanTargetSubPath ? `${rawTargetStorage}/${cleanTargetSubPath}` : rawTargetStorage) 
        : (targetSshPath.trim() || '/');

      const displaySourceLabel = sourceAccessType === 'object-storage'
        ? fullSourcePath
        : `${sourceSshHost}:${fullSourcePath}`;
      const displayTargetLabel = targetAccessType === 'object-storage'
        ? fullTargetPath
        : `${targetSshHost}:${fullTargetPath}`;

      // Build filter configuration for source location
      const includePatterns = includeFilter.split(',').map(s => s.trim()).filter(Boolean);
      const excludePatterns = excludeFilter.split(',').map(s => s.trim()).filter(Boolean);
      const hasFilter = includePatterns.length > 0 || excludePatterns.length > 0;
      const filterConfig = hasFilter ? {
        ...(includePatterns.length > 0 ? { include: includePatterns } : {}),
        ...(excludePatterns.length > 0 ? { exclude: excludePatterns } : {})
      } : undefined;

      // Step 2: Build Plaintext DataMigrationModel matching pkg/api/rest/controller/migration_data.go & transx specification
      const trimmedSourcePreCmd = isSourceRemoteSsh ? sourcePreCmd.trim() : '';
      const trimmedDestinationPreCmd = isTargetRemoteSsh ? destinationPreCmd.trim() : '';
      const trimmedSourcePostCmd = isSourceRemoteSsh ? sourcePostCmd.trim() : '';
      const trimmedDestinationPostCmd = isTargetRemoteSsh ? destinationPostCmd.trim() : '';
      const effectiveStrategy = !isBothRemoteSsh && ['direct', 'ssh-agent-fwd-push', 'ssh-agent-fwd-pull'].includes(dataStrategy)
        ? 'auto'
        : (dataStrategy || 'auto');
      const plainModel = {
        source: {
          storageType: sourceAccessType === 'object-storage' ? 'objectstorage' : 'filesystem',
          path: fullSourcePath,
          ...(filterConfig ? { filter: filterConfig } : {}),
          ...(trimmedSourcePreCmd ? { preCmd: trimmedSourcePreCmd } : {}),
          ...(trimmedSourcePostCmd ? { postCmd: trimmedSourcePostCmd } : {}),
          ...(sourceAccessType === 'object-storage' ? {
            objectStorage: {
              accessType: 'minio',
              minio: {
                endpoint: dataEndpoint || `s3.${dataRegion}.amazonaws.com`,
                accessKeyId: dataAccessKeyId || 'AKIAEXAMPLE123456789',
                secretAccessKey: dataSecretAccessKey || 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
                region: dataRegion,
                useSSL: sourceUseSSL
              }
            }
          } : {
            filesystem: {
              accessType: 'ssh',
              ssh: {
                host: sourceSshHost.trim(),
                port: parseInt(sourceSshPort, 10) || 22,
                username: sourceSshUser.trim() || 'ubuntu',
                privateKey: sourceSshPrivateKey,
                archive: rsyncArchive,
                compress: rsyncCompress,
                partial: rsyncPartial,
                maxRetries: rsyncMaxRetries
              }
            }
          })
        },
        destination: {
          storageType: targetAccessType === 'object-storage' ? 'objectstorage' : 'filesystem',
          path: fullTargetPath,
          ...(trimmedDestinationPreCmd ? { preCmd: trimmedDestinationPreCmd } : {}),
          ...(trimmedDestinationPostCmd ? { postCmd: trimmedDestinationPostCmd } : {}),
          ...(targetAccessType === 'object-storage' ? {
            objectStorage: {
              accessType: targetAccessEngine,
              ...(targetAccessEngine === 'minio' ? {
                minio: {
                  endpoint: `s3.${targetRegion}.amazonaws.com`,
                  accessKeyId: targetAccessKeyId || 'AKIAEXAMPLE123456789',
                  secretAccessKey: targetSecretAccessKey || 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
                  region: targetRegion,
                  useSSL: targetUseSSL
                }
              } : {
                tumblebug: {
                  ...(useCustomTumblebug && customTumblebugEndpoint ? { endpoint: customTumblebugEndpoint } : {}),
                  nsId: dataNsId || 'mig01',
                  osId: selectedTargetStorage || 'target-storage-01',
                  expires: 3600,
                  ...(useCustomTumblebug && customTumblebugUser ? {
                    auth: {
                      authType: 'basic',
                      basic: {
                        username: customTumblebugUser,
                        password: customTumblebugPassword
                      }
                    }
                  } : {})
                }
              })
            }
          } : {
            filesystem: {
              accessType: 'ssh',
              ssh: {
                host: targetSshHost.trim(),
                port: parseInt(targetSshPort, 10) || 22,
                username: targetSshUser.trim() || (targetSshMode === 'tumblebug' ? 'cb-user' : 'ubuntu'),
                privateKey: targetSshPrivateKey,
                archive: rsyncArchive,
                compress: rsyncCompress,
                partial: rsyncPartial,
                maxRetries: rsyncMaxRetries
              }
            }
          })
        },
        strategy: effectiveStrategy
      };

      // Step 3: Encrypt Sensitive Credential Fields Client-Side
      let modelToSend = plainModel;
      let usedKeyId = keyBundle?.keyId || 'rsa-oaep-256';

      try {
        const encRes = await beetleApi.testEncryptData(keyBundle, plainModel);
        if (encRes.success && encRes.data) {
          modelToSend = encRes.data;
        }
      } catch (e) {
        console.warn('Credential encryption fallback mode:', e);
      }

      // Step 4: Dispatch Data Migration API Call
      const res = await beetleApi.migrateData(modelToSend, preferAsync);

      if (!res.success && res.error) {
        setModalError(res.error);
        setIsEncryptingAndLaunching(false);
        return;
      }

      const reqId = res.reqId || `req-data-${Date.now().toString().slice(-6)}`;
      const nowMs = Date.now();
      const syncResult = !preferAsync ? (res.data?.data || res.data?.result || res.data) : undefined;
      const initialStatus: 'Handling' | 'Success' = preferAsync ? 'Handling' : 'Success';
      const newJob: DataMigrationJob = {
        id: reqId,
        reqId,
        sourceBucket: displaySourceLabel,
        targetStorage: displayTargetLabel,
        nsId: dataNsId,
        csp: dataCsp.toUpperCase(),
        region: dataRegion,
        strategy: dataStrategy,
        status: initialStatus,
        startTime: new Date(nowMs).toISOString(),
        createdAtMs: nowMs,
        elapsedSeconds: 0,
        encryptionKeyId: usedKeyId,
        sourcePreCmd: trimmedSourcePreCmd || undefined,
        destinationPreCmd: trimmedDestinationPreCmd || undefined,
        sourcePostCmd: trimmedSourcePostCmd || undefined,
        destinationPostCmd: trimmedDestinationPostCmd || undefined,
        hookOutputs: syncResult?.hookOutputs,
        sourceRecovered: Boolean(syncResult?.sourceRecovered),
        effectiveStrategy: syncResult?.effectiveStrategy,
        includeFilter: includeFilter.trim() || undefined,
        excludeFilter: excludeFilter.trim() || undefined,
        logs: [
          `GET /beetle/migration/data/encryptionKey -> Issued KeyID: ${usedKeyId}`,
          `Constructed Beetle DataLocation.Path -> Source: "${displaySourceLabel}" | Target: "${displayTargetLabel}"`,
          ...(trimmedSourcePreCmd ? [`Configured Hook [1/4 source.preCmd]: ${trimmedSourcePreCmd}`] : []),
          ...(trimmedDestinationPreCmd ? [`Configured Hook [2/4 destination.preCmd]: ${trimmedDestinationPreCmd}`] : []),
          ...(trimmedSourcePostCmd ? [`Configured Hook [3/4 source.postCmd]: ${trimmedSourcePostCmd}`] : []),
          ...(trimmedDestinationPostCmd ? [`Configured Hook [4/4 destination.postCmd]: ${trimmedDestinationPostCmd}`] : []),
          `Encrypting sensitive credentials (${sourceAccessType === 'object-storage' ? 'AccessKeyId, SecretAccessKey' : 'SSH Private Key'}) via RSA-OAEP-256...`,
          preferAsync
            ? `POST /beetle/migration/data -> 202 Accepted (ReqID: ${reqId}, Status: Handling)`
            : `POST /beetle/migration/data -> 200 OK (ReqID: ${reqId}, Status: Success${syncResult?.elapsedTime ? `, Elapsed: ${syncResult.elapsedTime}` : ''})`
        ]
      };

      setDataJobs(prev => [newJob, ...prev]);
      setActiveJobId(newJob.id);
      setShowLaunchModal(false);
      setToastMsg(`🔒 Data Migration launched with path: ${displaySourceLabel} ➔ ${displayTargetLabel}!`);
      setTimeout(() => setToastMsg(null), 6000);
    } catch (err: any) {
      setModalError(err.message || 'Failed to launch data migration.');
    } finally {
      setIsEncryptingAndLaunching(false);
    }
  };

  const [deleteModalJob, setDeleteModalJob] = useState<DataMigrationJob | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isRefreshingJobStatus, setIsRefreshingJobStatus] = useState(false);

  const handleConfirmDeleteDataRecord = () => {
    if (!deleteModalJob || deleteConfirmText !== deleteModalJob.reqId) return;
    removeDataJob(deleteModalJob.id);
    setDeleteModalJob(null);
    setDeleteConfirmText('');
  };

  const handleManualRefreshJobStatus = async (job: DataMigrationJob) => {
    if (!job?.reqId || job.isSample || isRefreshingJobStatus) return;
    setIsRefreshingJobStatus(true);
    try {
      const reqDetails = await beetleApi.getRequestDetails(job.reqId, { brief: false });
      const status = reqDetails?.status;
      const dur = calculateJobElapsedSeconds(job);
      if (status === 'Completed' || status === 'Succeeded' || status === 'Success') {
        const resData = reqDetails?.responseData || {};
        const migResult = resData?.data || resData?.result || resData;
        const summaryMsg = migResult?.message || resData?.message;
        const detailMsg = summaryMsg ? ` - ${summaryMsg}` : '';
        setDataJobs((prevJobs) =>
          prevJobs.map((j) =>
            j.id === job.id
              ? {
                  ...j,
                  status: 'Success',
                  elapsedSeconds: dur,
                  hookOutputs: migResult?.hookOutputs || j.hookOutputs,
                  sourceRecovered: Boolean(migResult?.sourceRecovered ?? j.sourceRecovered),
                  effectiveStrategy: migResult?.effectiveStrategy || j.effectiveStrategy,
                  bytesTransferred: typeof migResult?.bytesTransferred === 'number' ? migResult.bytesTransferred : j.bytesTransferred,
                  filesTransferred: typeof migResult?.filesTransferred === 'number' ? migResult.filesTransferred : j.filesTransferred,
                  logs: [
                    ...j.logs.filter((l) => !l.includes('GET /beetle/request/')),
                    `GET /beetle/request/${job.reqId} -> Status: Success${detailMsg} (Duration: ${dur}s)`
                  ]
                }
              : j
          )
        );
      } else if (status === 'Failed' || status === 'Error') {
        const resData = reqDetails?.responseData || {};
        const migResult = resData?.data || resData?.result || resData;
        const errMsg = reqDetails?.errorResponse || 'Execution Error';
        const recovered = errMsg.includes('source unquiesced via postCmd');
        setDataJobs((prevJobs) =>
          prevJobs.map((j) =>
            j.id === job.id
              ? {
                  ...j,
                  status: 'Failed',
                  elapsedSeconds: dur,
                  hookOutputs: migResult?.hookOutputs || j.hookOutputs,
                  sourceRecovered: Boolean(migResult?.sourceRecovered ?? (recovered || j.sourceRecovered)),
                  effectiveStrategy: migResult?.effectiveStrategy || j.effectiveStrategy,
                  logs: [
                    ...j.logs.filter((l) => !l.includes('GET /beetle/request/')),
                    `GET /beetle/request/${job.reqId} -> Status: Failed (${errMsg}) (Duration: ${dur}s)`
                  ]
                }
              : j
          )
        );
      } else {
        setDataJobs((prevJobs) =>
          prevJobs.map((j) =>
            j.id === job.id
              ? {
                  ...j,
                  elapsedSeconds: dur,
                  logs: [
                    ...j.logs.filter((l) => !l.includes('GET /beetle/request/')),
                    `GET /beetle/request/${job.reqId} -> Status: Handling (Elapsed: ${dur}s)`
                  ]
                }
              : j
          )
        );
      }
    } catch (err) {
      console.warn('Manual refresh error for data job request', job.reqId, err);
    } finally {
      setIsRefreshingJobStatus(false);
    }
  };

  const activeJob = dataJobs.find(j => j.id === activeJobId) || dataJobs[0];
  const runningJobsCount = dataJobs.filter(j => j.status === 'Handling').length;
  const completedJobsCount = dataJobs.filter(j => j.status === 'Success').length;

  // Live Duration Timer (1s local UI clock; API status polling runs >= 10s in useGlobalJobPolling)
  const hasRunningDataJob = dataJobs.some((j) => j.status === 'Handling');
  useEffect(() => {
    if (!hasRunningDataJob) return;

    const intervalId = setInterval(() => {
      setDataJobs((prevJobs) =>
        prevJobs.map((job) => {
          if (job.status === 'Handling') {
            const realElapsed = calculateJobElapsedSeconds(job);
            return job.elapsedSeconds === realElapsed ? job : { ...job, elapsedSeconds: realElapsed };
          }
          return job;
        })
      );
    }, 1000);

    return () => clearInterval(intervalId);
  }, [hasRunningDataJob, setDataJobs]);

  return (
    <div className="space-y-6 animate-fade-in font-sans">

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 right-6 z-50 bg-slate-900 border border-emerald-500/40 text-emerald-400 p-4 rounded-2xl shadow-2xl flex items-center gap-3 animate-slide-in">
          <Shield className="w-5 h-5 text-emerald-400" />
          <span className="text-sm font-bold">{toastMsg}</span>
        </div>
      )}

      {/* 1. Single-Line Flex Description Header Box */}
      <div className="glass-panel px-6 py-4.5 rounded-2xl border border-border-main flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-2 shrink-0">
          <Database className="w-5 h-5 text-emerald-500" />
          <h2 className="text-base font-extrabold text-text-main tracking-tight">
            Data Migration Execution
          </h2>
        </div>
        <span className="text-sm text-text-muted">
          Directly launch and execute object storage or SSH server data migrations with end-to-end credential field encryption and real-time execution tracking.
        </span>
      </div>

      {/* 2. Action Control Box */}
      <div className="glass-panel p-4 rounded-2xl border border-border-main flex flex-wrap items-center gap-3">
        <button
          onClick={handleOpenLaunchModal}
          className="px-5 py-2.5 bg-gradient-to-r from-teal-400 via-emerald-400 to-emerald-500 hover:from-teal-500 hover:to-emerald-600 text-slate-950 rounded-xl text-sm font-extrabold flex items-center gap-1.5 transition cursor-pointer shadow-lg shadow-teal-500/20"
        >
          <Plus className="w-4 h-4 text-slate-950" />
          <Shield className="w-4 h-4 text-slate-950" />
          <span>Launch New Data Migration</span>
        </button>

        <div className="px-4 py-2 bg-bg-panel border border-border-main rounded-xl text-sm font-bold font-mono text-text-main flex items-center gap-2">
          <Zap className="w-4 h-4 text-emerald-500" />
          <span>Active Data Migration Jobs ({runningJobsCount} Running / {completedJobsCount} Completed)</span>
        </div>
      </div>

      {/* SECTION 1: Horizontal Side-by-Side Job Cards Bar */}
      <div className="glass-panel p-6 rounded-2xl border border-border-main space-y-4">
        <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
          <h3 className="text-base font-extrabold text-text-main flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-500" />
            Data Migration Queue ({dataJobs.length})
          </h3>
          <span className="text-sm text-text-muted font-mono bg-bg-panel px-3.5 py-1.5 rounded-full border border-border-main">
            Click card to view detailed progress &amp; results
          </span>
        </div>

        {dataJobs.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {dataJobs.map((job) => {
              const isSelected = activeJob?.id === job.id;

              return (
                <div
                  key={job.id}
                  onClick={() => setActiveJobId(job.id)}
                  role="button"
                  tabIndex={0}
                  className={`p-4 rounded-xl border text-left transition-all duration-200 cursor-pointer flex flex-col justify-between space-y-3 relative overflow-hidden ${
                    isSelected
                      ? 'bg-emerald-500/10 border-emerald-500/60 shadow-lg shadow-emerald-500/10 ring-1 ring-emerald-500/40'
                      : 'bg-bg-panel hover:bg-bg-input border-border-main/60'
                  }`}
                >
                  {/* Top Glowing indicator for active card */}
                  {isSelected && (
                    <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-emerald-500 to-blue-500" />
                  )}

                  <div className="flex justify-between items-center gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-base shrink-0">
                        {job.csp.toLowerCase() === 'aws' ? '🌩️' : job.csp.toLowerCase() === 'azure' ? '🔷' : '🟢'}
                      </span>
                      <span className="font-extrabold text-sm text-text-main font-mono truncate" title={`${job.sourceBucket} ➔ ${job.targetStorage}`}>
                        {job.isSample && <span className="text-amber-500 font-bold mr-1">[Sample]</span>}
                        {job.sourceBucket} ➔ {job.targetStorage}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1 shrink-0 ${
                        job.status === 'Success' ? 'bg-green-500/10 text-green-400 border border-green-500/20' :
                        job.status === 'Handling' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                        'bg-red-500/10 text-red-400 border border-red-500/20'
                      }`}>
                        {job.status === 'Success' && <CheckCircle2 className="w-3.5 h-3.5 text-green-400" />}
                        {job.status === 'Handling' && <RefreshCw className="w-3.5 h-3.5 text-amber-400 animate-spin" />}
                        {job.status === 'Failed' && <X className="w-3.5 h-3.5 text-red-400" />}
                        <span>{job.status === 'Success' ? '✓ Success' : job.status}</span>
                      </span>

                      {!job.isSample && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteModalJob(job);
                            setDeleteConfirmText('');
                          }}
                          className="p-1 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
                          title="Delete job from history queue"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-between items-center text-xs font-mono text-text-muted pt-1 border-t border-border-main/20">
                    <span>Region: {job.region}</span>
                    <span className="flex items-center gap-1 font-bold text-text-main">
                      <Clock className="w-3.5 h-3.5 text-emerald-500" />
                      Time: {job.elapsedSeconds}s ({job.status === 'Handling' ? 'Running' : 'Done'})
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-8 text-center bg-bg-panel/30 border border-border-main/40 rounded-xl space-y-2">
            <Database className="w-8 h-8 text-text-muted mx-auto" />
            <p className="text-sm font-bold text-text-muted">No Data Migration Jobs queued.</p>
          </div>
        )}
      </div>

      {/* SECTION 2: Selected Job Detail Panel */}
      {activeJob && (
        <div className="glass-panel p-6 rounded-2xl border border-border-main space-y-6 animate-fade-in">
          
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-main/30 pb-4">
            <div className="space-y-1">
              <div className="flex items-center space-x-2.5">
                <Database className="w-5 h-5 text-emerald-500" />
                <h3 className="text-base font-extrabold text-text-main font-mono">
                  Job Detail: {activeJob.isSample && <span className="text-amber-500 font-bold mr-1">[Sample]</span>}{activeJob.reqId}
                </h3>
                <span className="px-2.5 py-0.5 rounded text-xs font-bold font-mono uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  {activeJob.csp} ({activeJob.region})
                </span>
              </div>
              <p className="text-sm font-normal text-text-muted font-mono">
                Source Path: <strong className="font-extrabold text-text-main">{activeJob.sourceBucket}</strong> &rarr; Target Path: <strong className="font-extrabold text-emerald-400">{activeJob.targetStorage}</strong>
              </p>
            </div>

            <div className="flex items-center space-x-3">
              <div className="px-4 py-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-xl text-sm font-mono font-bold flex items-center space-x-1.5">
                <Lock className="w-4 h-4 text-emerald-400" />
                <span>Field Encrypted</span>
              </div>
              {!activeJob.isSample && (
                <>
                  <button
                    onClick={() => handleManualRefreshJobStatus(activeJob)}
                    disabled={isRefreshingJobStatus}
                    title="Manually poll current data migration status"
                    className="px-4 py-2 bg-bg-panel hover:bg-emerald-500/10 border border-border-main hover:border-emerald-500/40 text-text-main hover:text-emerald-400 rounded-xl text-sm font-bold transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 text-emerald-500 ${isRefreshingJobStatus ? 'animate-spin' : ''}`} />
                    <span>{isRefreshingJobStatus ? 'Refreshing...' : 'Refresh Status'}</span>
                  </button>
                  <button
                    onClick={() => {
                      setDeleteModalJob(activeJob);
                      setDeleteConfirmText('');
                    }}
                    className="px-4 py-2 bg-bg-panel hover:bg-red-500/10 border border-border-main hover:border-red-500/30 text-text-muted hover:text-red-400 rounded-xl text-sm font-bold transition flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete Record</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 font-mono text-sm">
            <div className="p-4 bg-bg-input/60 border border-border-main/40 rounded-xl space-y-1">
              <span className="block font-normal text-text-muted text-sm">Namespace ID</span>
              <span className="block font-extrabold text-text-main text-sm">{activeJob.nsId}</span>
            </div>

            <div className="p-4 bg-bg-input/60 border border-border-main/40 rounded-xl space-y-1">
              <span className="block font-normal text-text-muted text-sm">Target CSP / Region</span>
              <span className="block font-extrabold text-emerald-400 text-sm">{activeJob.csp} ({activeJob.region})</span>
            </div>

            <div className="p-4 bg-bg-input/60 border border-border-main/40 rounded-xl space-y-1">
              <span className="block font-normal text-text-muted text-sm">Transfer Strategy</span>
              <span className="block font-extrabold text-teal-400 text-sm uppercase">{activeJob.strategy}</span>
            </div>

            <div className="p-4 bg-bg-input/60 border border-border-main/40 rounded-xl space-y-1">
              <span className="block font-normal text-text-muted text-sm">Status</span>
              <span className="block font-extrabold text-emerald-400 text-sm uppercase">{activeJob.status}</span>
            </div>

            <div className="p-4 bg-bg-input/60 border border-border-main/40 rounded-xl space-y-1">
              <span className="block font-normal text-text-muted text-sm">RSA Key ID</span>
              <span className="block font-extrabold text-blue-400 text-sm truncate" title={activeJob.encryptionKeyId}>
                {activeJob.encryptionKeyId}
              </span>
            </div>
          </div>

          {(activeJob.sourcePreCmd || activeJob.destinationPreCmd || activeJob.sourcePostCmd || activeJob.destinationPostCmd || activeJob.hookOutputs) && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-text-main flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-emerald-500" />
                    Symmetric 4-Stage Hook Lifecycle (transx)
                  </span>
                  {activeJob.effectiveStrategy && (
                    <span className="px-2 py-0.5 rounded-lg bg-teal-500/15 border border-teal-500/30 text-teal-600 dark:text-teal-400 text-xs font-mono font-extrabold">
                      Strategy: {activeJob.effectiveStrategy}
                    </span>
                  )}
                  {activeJob.sourceRecovered && (
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-mono font-extrabold">
                      Source Auto-Unquiesced via postCmd
                    </span>
                  )}
                </div>
                {(typeof activeJob.filesTransferred === 'number' || typeof activeJob.bytesTransferred === 'number') && (
                  <span className="text-xs font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                    Transferred: {activeJob.filesTransferred ?? 0} files / {Math.round(((activeJob.bytesTransferred ?? 0) / (1024 * 1024)) * 10) / 10} MiB
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-3.5 bg-bg-input/60 border border-border-main/50 rounded-xl space-y-1.5">
                  <span className="block font-normal text-text-muted text-sm">
                    1. Source Pre-Command - <code className="font-mono text-xs text-emerald-500">source.preCmd</code>
                  </span>
                  <pre className="text-xs font-mono font-extrabold text-text-main whitespace-pre-wrap break-all bg-bg-panel/80 p-2.5 rounded-lg border border-border-main/40">
                    {activeJob.sourcePreCmd || '(None)'}
                  </pre>
                  {(activeJob.hookOutputs?.sourcePreCmd || activeJob.hookOutputs?.['source.preCmd']) && (
                    <pre className="text-xs font-mono text-emerald-600 dark:text-emerald-400 whitespace-pre-wrap break-all bg-emerald-500/5 p-2 rounded-lg border border-emerald-500/20 max-h-28 overflow-y-auto">
                      {activeJob.hookOutputs?.sourcePreCmd || activeJob.hookOutputs?.['source.preCmd']}
                    </pre>
                  )}
                </div>
                <div className="p-3.5 bg-bg-input/60 border border-border-main/50 rounded-xl space-y-1.5">
                  <span className="block font-normal text-text-muted text-sm">
                    2. Destination Pre-Command - <code className="font-mono text-xs text-teal-500">destination.preCmd</code>
                  </span>
                  <pre className="text-xs font-mono font-extrabold text-text-main whitespace-pre-wrap break-all bg-bg-panel/80 p-2.5 rounded-lg border border-border-main/40">
                    {activeJob.destinationPreCmd || '(None)'}
                  </pre>
                  {(activeJob.hookOutputs?.destinationPreCmd || activeJob.hookOutputs?.['destination.preCmd']) && (
                    <pre className="text-xs font-mono text-teal-600 dark:text-teal-400 whitespace-pre-wrap break-all bg-teal-500/5 p-2 rounded-lg border border-teal-500/20 max-h-28 overflow-y-auto">
                      {activeJob.hookOutputs?.destinationPreCmd || activeJob.hookOutputs?.['destination.preCmd']}
                    </pre>
                  )}
                </div>
                <div className="p-3.5 bg-bg-input/60 border border-border-main/50 rounded-xl space-y-1.5">
                  <span className="block font-normal text-text-muted text-sm">
                    3. Source Post-Command (Auto-Unquiesce) - <code className="font-mono text-xs text-emerald-500">source.postCmd</code>
                  </span>
                  <pre className="text-xs font-mono font-extrabold text-text-main whitespace-pre-wrap break-all bg-bg-panel/80 p-2.5 rounded-lg border border-border-main/40">
                    {activeJob.sourcePostCmd || '(None)'}
                  </pre>
                  {(activeJob.hookOutputs?.sourcePostCmd || activeJob.hookOutputs?.['source.postCmd'] || activeJob.hookOutputs?.['source.postCmd.recovery']) && (
                    <pre className="text-xs font-mono text-emerald-600 dark:text-emerald-400 whitespace-pre-wrap break-all bg-emerald-500/5 p-2 rounded-lg border border-emerald-500/20 max-h-28 overflow-y-auto">
                      {activeJob.hookOutputs?.sourcePostCmd || activeJob.hookOutputs?.['source.postCmd'] || activeJob.hookOutputs?.['source.postCmd.recovery']}
                    </pre>
                  )}
                </div>
                <div className="p-3.5 bg-bg-input/60 border border-border-main/50 rounded-xl space-y-1.5">
                  <span className="block font-normal text-text-muted text-sm">
                    4. Destination Post-Command - <code className="font-mono text-xs text-teal-500">destination.postCmd</code>
                  </span>
                  <pre className="text-xs font-mono font-extrabold text-text-main whitespace-pre-wrap break-all bg-bg-panel/80 p-2.5 rounded-lg border border-border-main/40">
                    {activeJob.destinationPostCmd || '(None)'}
                  </pre>
                  {(activeJob.hookOutputs?.destinationPostCmd || activeJob.hookOutputs?.['destination.postCmd']) && (
                    <pre className="text-xs font-mono text-teal-600 dark:text-teal-400 whitespace-pre-wrap break-all bg-teal-500/5 p-2 rounded-lg border border-teal-500/20 max-h-28 overflow-y-auto">
                      {activeJob.hookOutputs?.destinationPostCmd || activeJob.hookOutputs?.['destination.postCmd']}
                    </pre>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* REST API REQUEST & RESPONSE LOG */}
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-text-muted font-mono">
              REST API Request and Response Log
            </h4>
            <div className="bg-bg-input p-4 rounded-xl border border-border-main/40 font-mono text-sm text-text-muted space-y-1.5 max-h-48 overflow-y-auto">
              {activeJob.logs.map((log, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="text-emerald-500">›</span>
                  <span className={log.includes('Success') || log.includes('202 Accepted') || log.includes('completed') ? 'text-emerald-600 dark:text-emerald-400 font-bold' : log.includes('Error') || log.includes('Failed') ? 'text-red-500 font-bold' : ''}>
                    {log}
                  </span>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

      {/* SECTION 3: 4-Layer AI Stack Live Verification (Before vs. After) */}
      <div className="glass-panel p-6 rounded-2xl border border-border-main space-y-5 animate-fade-in">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-main/30 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <Cpu className="w-5 h-5 text-emerald-500" />
              <h3 className="text-base font-extrabold text-text-main">
                4-Layer AI Stack Live Verification (Before vs. After)
              </h3>
              {(sourceStackStatus?.isSample || targetStackStatus?.isSample) && (
                <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-500 text-xs font-extrabold font-mono">
                  [Sample]
                </span>
              )}
            </div>
            <p className="text-sm text-text-muted">
              Verifies Kotaemon RAG UI (:7860), Ollama Runtime (:11434), SHA-256 Model Weights Digest, and GPU VRAM Inference Decode Speed across Source and Target nodes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleVerifyAiStack('both')}
              disabled={isProbingStack}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-sm font-extrabold transition flex items-center gap-2 cursor-pointer"
            >
              <Activity className={`w-4 h-4 ${isProbingStack ? 'animate-spin' : ''}`} />
              <span>{isProbingStack ? 'Probing 4-Layer Stack...' : 'Verify Source & Target AI Stack'}</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSampleVerification}
              disabled={isProbingStack}
              className="px-3 py-2 bg-bg-panel hover:bg-emerald-500/10 border border-border-main hover:border-emerald-500/30 text-text-muted hover:text-text-main rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Load Sample Result
            </button>
          </div>
        </div>

        {/* Probe Target Inputs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="block text-sm font-normal text-text-muted">Source AI Node IPv4</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={probeSourceHost}
                onChange={(e) => setProbeSourceHost(e.target.value)}
                placeholder="10.0.1.11"
                className="flex-1 px-3 py-2 bg-bg-input border border-border-main rounded-xl text-sm font-mono font-extrabold text-text-main"
              />
              <button
                type="button"
                onClick={() => handleVerifyAiStack('source')}
                disabled={isProbingStack}
                className="px-3 py-2 bg-bg-panel hover:bg-emerald-500/10 border border-border-main text-xs font-extrabold text-emerald-600 dark:text-emerald-400 rounded-xl transition cursor-pointer shrink-0"
              >
                Probe Source
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-sm font-normal text-text-muted">Target Cloud GPU Node IPv4</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={probeTargetHost}
                onChange={(e) => setProbeTargetHost(e.target.value)}
                placeholder="Target GPU Public / Private IPv4"
                className="flex-1 px-3 py-2 bg-bg-input border border-border-main rounded-xl text-sm font-mono font-extrabold text-text-main"
              />
              <button
                type="button"
                onClick={() => handleVerifyAiStack('target')}
                disabled={isProbingStack}
                className="px-3 py-2 bg-bg-panel hover:bg-teal-500/10 border border-border-main text-xs font-extrabold text-teal-600 dark:text-teal-400 rounded-xl transition cursor-pointer shrink-0"
              >
                Probe Target
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-sm font-normal text-text-muted">Verification Model Tag</label>
            <input
              type="text"
              value={probeModelName}
              onChange={(e) => setProbeModelName(e.target.value)}
              placeholder="gemma4:e2b"
              className="w-full px-3 py-2 bg-bg-input border border-border-main rounded-xl text-sm font-mono font-extrabold text-text-main"
            />
          </div>
        </div>

        {probeError && (
          <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-500 font-mono flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{probeError}</span>
          </div>
        )}

        {(sourceStackStatus || targetStackStatus) && (() => {
          const srcDigest = sourceStackStatus?.ollamaTags?.digest || '';
          const tgtDigest = targetStackStatus?.ollamaTags?.digest || '';
          const digestMatched = Boolean(srcDigest && tgtDigest && srcDigest === tgtDigest);

          const renderEndpointColumn = (title: string, badgeTone: 'emerald' | 'teal', st: AiStackLayerStatus | null) => {
            if (!st) {
              return (
                <div className="p-4 rounded-xl bg-bg-input/40 border border-border-main/50 text-sm text-text-muted italic flex items-center justify-center min-h-40">
                  Not probed yet
                </div>
              );
            }
            const vramGiB = st.ollamaPs.vramBytes ? Math.round((st.ollamaPs.vramBytes / (1024 ** 3)) * 10) / 10 : 0;
            const sizeGiB = st.ollamaTags.sizeBytes ? Math.round((st.ollamaTags.sizeBytes / (1024 ** 3)) * 10) / 10 : 0;
            const accentClass = badgeTone === 'emerald' ? 'text-emerald-600 dark:text-emerald-400' : 'text-teal-600 dark:text-teal-400';

            return (
              <div className="p-4 rounded-xl bg-bg-input/60 border border-border-main/60 space-y-3">
                <div className="flex items-center justify-between border-b border-border-main/30 pb-2">
                  <span className="text-sm font-extrabold text-text-main">{title}</span>
                  <span className={`text-xs font-mono font-extrabold ${accentClass}`}>{st.host}</span>
                </div>

                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-normal text-text-muted">Layer 4 - Service UI (:{st.openWebUi.port || 7860}):</span>
                    <span className={`font-extrabold font-mono ${st.openWebUi.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                      {st.openWebUi.ok
                        ? `HTTP ${st.openWebUi.httpStatus} (${st.openWebUi.version || 'Kotaemon'}, ${st.openWebUi.latencyMs}ms)`
                        : st.openWebUi.error || 'Unreachable'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-normal text-text-muted">Layer 3 - Inference Engine (:11434):</span>
                    <span className={`font-extrabold font-mono ${st.inference.ok ? 'text-text-main' : 'text-amber-500'}`}>
                      {st.inference.ok
                        ? `${st.inference.tokensPerSec ?? '-'} tok/s (${st.inference.latencyMs}ms)`
                        : st.inference.error || 'Idle'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-normal text-text-muted">Layer 2 - Model Weights:</span>
                    <span className="font-extrabold font-mono text-text-main">
                      {st.ollamaTags.ok && st.ollamaTags.modelName
                        ? `${st.ollamaTags.modelName} (${sizeGiB} GiB${st.ollamaTags.quantizationLevel ? `, ${st.ollamaTags.quantizationLevel}` : ''})`
                        : st.ollamaTags.error || 'No model found'}
                    </span>
                  </div>

                  {st.ollamaTags.digest && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-normal text-text-muted">SHA-256 Digest:</span>
                      <span className="font-extrabold font-mono text-xs text-text-main truncate max-w-[260px]" title={st.ollamaTags.digest}>
                        {st.ollamaTags.digest.slice(0, 26)}...
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-normal text-text-muted">Layer 1 - GPU VRAM Runtime:</span>
                    <span className={`font-extrabold font-mono ${st.ollamaPs.gpuAccelerated ? 'text-emerald-600 dark:text-emerald-400' : 'text-text-muted'}`}>
                      {st.ollamaPs.gpuAccelerated ? `GPU Active (${vramGiB} GiB VRAM)` : st.ollamaPs.ok ? 'Standby (0 GiB VRAM)' : 'Unavailable'}
                    </span>
                  </div>
                </div>
              </div>
            );
          };

          return (
            <div className="space-y-3">
              {digestMatched && (
                <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                      Identical Model Weights Digest Verified (Zero Corruption)
                    </span>
                  </div>
                  <span className="text-xs font-mono font-extrabold text-text-main">
                    {srcDigest.slice(0, 32)}...
                  </span>
                </div>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {renderEndpointColumn('Before Migration (Source AI Node)', 'emerald', sourceStackStatus)}
                {renderEndpointColumn('After Migration (Target Cloud GPU Node)', 'teal', targetStackStatus)}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Full Width Data Migration Launch Modal (max-w-[98vw] / w-[96vw]) */}
      {showLaunchModal && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-fade-in font-sans">
          <div className="bg-bg-panel border border-border-main rounded-2xl w-[96vw] max-w-[1700px] p-6 sm:p-8 space-y-6 shadow-2xl overflow-hidden">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border-main/40 pb-4 gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center space-x-3">
                  <Database className="w-6 h-6 text-emerald-500" />
                  <Shield className="w-5 h-5 text-teal-400" />
                  <h3 className="text-xl font-extrabold text-text-main">
                    Launch New Data Migration (Field Encrypted)
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 ml-1">
                  <button
                    type="button"
                    onClick={handleApplyAimxPreset}
                    title="Apply ai-stack-testbed demo preset (Ollama + Kotaemon)"
                    className="px-2.5 py-1 rounded-lg bg-bg-input/70 hover:bg-bg-main border border-border-main text-text-muted hover:text-emerald-500 transition cursor-pointer text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-500/80" />
                    <span>Preset: AIMX</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetModalPreset}
                    title="Reset preset paths, filters, and commands"
                    className="px-2.5 py-1 rounded-lg bg-bg-input/70 hover:bg-bg-main border border-border-main text-text-muted hover:text-text-main transition cursor-pointer text-xs font-semibold flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
              <button
                onClick={() => setShowLaunchModal(false)}
                className="w-9 h-9 rounded-xl bg-bg-input hover:bg-bg-main border border-border-main flex items-center justify-center text-text-muted hover:text-text-main transition cursor-pointer font-bold text-base shrink-0"
              >
                ✕
              </button>
            </div>

            {modalError && (
              <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-400 font-mono flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <div className="space-y-6 text-sm max-h-[74vh] overflow-y-auto pr-1">

              {/* 2-Column Side-by-Side Grid for Source & Target Endpoint Workflows */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

                {/* LEFT COLUMN: 1. SOURCE ENDPOINT WORKFLOW */}
                <div className="p-5.5 bg-bg-input/60 border border-border-main/40 rounded-2xl space-y-5 flex flex-col justify-between">
                  <div className="space-y-5">
                    
                    {/* Header & Access Type Selector */}
                    <div className="flex flex-wrap justify-between items-center border-b border-border-main/30 pb-3 gap-2">
                      <span className="text-base font-extrabold text-text-main font-mono flex items-center gap-2">
                        <Database className="w-5 h-5 text-emerald-500" />
                        Source Endpoint
                      </span>
                      
                      <div className="flex items-center bg-bg-panel p-1 border border-border-main rounded-xl text-xs">
                        <button
                          type="button"
                          onClick={() => setSourceAccessType('object-storage')}
                          className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer flex items-center gap-1.5 ${
                            sourceAccessType === 'object-storage'
                              ? 'bg-emerald-500 text-slate-950 font-extrabold shadow-sm'
                              : 'text-text-muted hover:text-text-main'
                          }`}
                        >
                          <Database className="w-3.5 h-3.5" />
                          <span>Object Storage</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSourceAccessType('remote-ssh');
                            if (sourceSshMode === 'honeybee' && hbGroups.length === 0) {
                              handleFetchHoneybeeGroups(false);
                            }
                          }}
                          className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer flex items-center gap-1.5 ${
                            sourceAccessType === 'remote-ssh'
                              ? 'bg-emerald-500 text-slate-950 font-extrabold shadow-sm'
                              : 'text-text-muted hover:text-text-main'
                          }`}
                        >
                          <Server className="w-3.5 h-3.5" />
                          <span>Remote Server (SSH)</span>
                        </button>
                      </div>
                    </div>

                    {/* Source Authentication & Credentials */}
                    <div className="p-4 bg-bg-panel/60 border border-border-main/40 rounded-xl space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between border-b border-border-main/20 pb-2 gap-2">
                        <span className="text-sm font-bold text-text-main font-mono flex items-center gap-1.5">
                          <Key className="w-4 h-4 text-emerald-400" />
                          Source Authentication &amp; Credentials
                        </span>

                        {sourceAccessType === 'remote-ssh' && (
                          <div className="flex items-center gap-1 bg-bg-panel p-0.5 border border-border-main rounded-lg text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setSourceSshMode('honeybee');
                                if (hbGroups.length === 0) handleFetchHoneybeeGroups();
                              }}
                              className={`px-2 py-0.5 rounded-md font-extrabold transition cursor-pointer ${
                                sourceSshMode === 'honeybee'
                                  ? 'bg-emerald-500 text-slate-950 shadow-xs'
                                  : 'text-text-muted hover:text-text-main'
                              }`}
                            >
                              Honeybee Source Group
                            </button>
                            <button
                              type="button"
                              onClick={() => setSourceSshMode('direct')}
                              className={`px-2 py-0.5 rounded-md font-extrabold transition cursor-pointer ${
                                sourceSshMode === 'direct'
                                  ? 'bg-emerald-500 text-slate-950 shadow-xs'
                                  : 'text-text-muted hover:text-text-main'
                              }`}
                            >
                              Direct SSH
                            </button>
                          </div>
                        )}
                      </div>

                      {sourceAccessType === 'object-storage' ? (
                        <div className="space-y-3">
                          {/* Reusable Modular CSP Credential Form Component */}
                          <CspCredentialForm
                            csp={dataCsp}
                            onCspChange={handleCspChange}
                            region={dataRegion}
                            onRegionChange={setDataRegion}
                            accessKey={dataAccessKeyId}
                            onAccessKeyChange={setDataAccessKeyId}
                            secretKey={dataSecretAccessKey}
                            onSecretKeyChange={setDataSecretAccessKey}
                            tenantId={dataTenantId}
                            onTenantIdChange={setDataTenantId}
                            subscriptionId={dataSubscriptionId}
                            onSubscriptionIdChange={setDataSubscriptionId}
                            isEncryptedLabel={true}
                          />

                          {/* MinIO S3 SDK Connection Options */}
                          <div className="pt-2 border-t border-border-main/20 flex items-center justify-between">
                            <span className="text-xs text-text-muted font-normal">MinIO S3 Connection Options:</span>
                            <label className="flex items-center gap-2 cursor-pointer text-xs font-extrabold text-text-main">
                              <input
                                type="checkbox"
                                checked={sourceUseSSL}
                                onChange={(e) => setSourceUseSSL(e.target.checked)}
                                className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-500 border-border-main bg-bg-panel"
                              />
                              <span>Use SSL / TLS (HTTPS)</span>
                            </label>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {sourceSshMode === 'honeybee' && (
                            <div className="p-3 bg-bg-input/60 border border-emerald-500/30 rounded-xl space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                                  Select Registered Honeybee Source Node
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleFetchHoneybeeGroups(false)}
                                  disabled={isLoadingHb}
                                  className="px-2.5 py-1 bg-bg-panel hover:bg-bg-main border border-border-main rounded-lg text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 cursor-pointer transition disabled:opacity-50"
                                >
                                  <RefreshCw className={`w-3 h-3 ${isLoadingHb ? 'animate-spin' : ''}`} />
                                  <span>Refresh</span>
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-text-muted font-normal text-xs mb-1">Source Group</label>
                                  <select
                                    value={selectedHbGroupId}
                                    onChange={(e) => handleSelectHbGroup(e.target.value)}
                                    className="w-full px-3 py-1.5 bg-bg-panel border border-border-main rounded-lg text-text-main font-bold text-sm focus:outline-none focus:border-emerald-500 cursor-pointer"
                                  >
                                    {hbGroups.length > 0 ? (
                                      hbGroups.map((g: any) => (
                                        <option key={g.id} value={g.id}>{g.name || g.id}</option>
                                      ))
                                    ) : (
                                      <option value="">No source groups found</option>
                                    )}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-text-muted font-normal text-xs mb-1">Source Node</label>
                                  <select
                                    value={selectedHbConnId}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (!val) {
                                        setSelectedHbConnId('');
                                        setSourceSshHost('');
                                        return;
                                      }
                                      const conn = hbConnections.find((c: any) => (c.id || c.name) === val);
                                      if (conn) applyHbConnection(conn);
                                    }}
                                    className="w-full px-3 py-1.5 bg-bg-panel border border-border-main rounded-lg text-text-main font-bold font-mono text-sm focus:outline-none focus:border-emerald-500 cursor-pointer"
                                  >
                                    {hbConnections.length > 0 ? (
                                      <>
                                        <option value="">-- Select Source Node --</option>
                                        {hbConnections.map((c: any) => {
                                          const cid = c.id || c.name;
                                          const ip = c.ip_address || c.ip || '';
                                          return (
                                            <option key={cid} value={cid}>
                                              {c.name || cid} ({ip})
                                            </option>
                                          );
                                        })}
                                      </>
                                    ) : (
                                      <option value="">Select source group first</option>
                                    )}
                                  </select>
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                            <div className="sm:col-span-2">
                              <label className="block text-text-muted font-normal text-sm mb-1">SSH Host IP / Hostname</label>
                              <input
                                type="text"
                                value={sourceSshHost}
                                onChange={(e) => setSourceSshHost(e.target.value)}
                                placeholder="10.0.1.11"
                                className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-emerald-500 font-bold text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-text-muted font-normal text-sm mb-1">SSH Port</label>
                              <input
                                type="text"
                                value={sourceSshPort}
                                onChange={(e) => setSourceSshPort(e.target.value)}
                                placeholder="22"
                                className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-emerald-500 font-bold text-sm"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-text-muted font-normal text-sm mb-1">Username</label>
                            <input
                              type="text"
                              value={sourceSshUser}
                              onChange={(e) => setSourceSshUser(e.target.value)}
                              placeholder="ubuntu"
                              className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-emerald-500 font-bold text-sm"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-text-muted font-normal text-sm">SSH Private Key (Encrypted PEM Format)</label>
                              {sourceSshPrivateKey && (
                                <span className="text-xs text-emerald-500 font-bold flex items-center gap-1">
                                  <Lock className="w-3 h-3" />
                                  Ready for RSA-OAEP Encryption
                                </span>
                              )}
                            </div>
                            {sourceSshPrivateKey ? (
                              <div
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  setIsDraggingSourcePem(true);
                                }}
                                onDragLeave={() => setIsDraggingSourcePem(false)}
                                onDrop={(e) => handlePemFileDrop(e, setSourceSshPrivateKey, setSourceSshKeyLabel, setIsDraggingSourcePem)}
                                className={`w-full px-4 py-3 rounded-xl border transition flex flex-wrap items-center justify-between gap-2 ${
                                  isDraggingSourcePem
                                    ? 'bg-emerald-500/20 border-emerald-400'
                                    : 'bg-emerald-500/10 border-emerald-500/40'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                  <div className="min-w-0">
                                    <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 block truncate">
                                      ✓ SSH Private Key Loaded ({getPemByteSize(sourceSshPrivateKey)} bytes)
                                    </span>
                                    {sourceSshKeyLabel && (
                                      <span className="text-xs font-mono text-text-muted block truncate">
                                        File: {sourceSshKeyLabel}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <label className="px-2.5 py-1 bg-bg-panel hover:bg-bg-main border border-border-main rounded-lg text-xs font-bold text-emerald-600 dark:text-emerald-400 cursor-pointer transition flex items-center gap-1">
                                    <Upload className="w-3 h-3" />
                                    <span>Replace</span>
                                    <input
                                      type="file"
                                      accept=".pem,.key,.txt"
                                      onChange={(e) => handlePemFileSelect(e, setSourceSshPrivateKey, setSourceSshKeyLabel)}
                                      className="hidden"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSourceSshPrivateKey('');
                                      setSourceSshKeyLabel('');
                                    }}
                                    title="Clear SSH Private Key"
                                    className="p-1.5 bg-bg-panel hover:bg-red-500/15 border border-border-main hover:border-red-500/40 rounded-lg text-text-muted hover:text-red-400 cursor-pointer transition"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <label
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  setIsDraggingSourcePem(true);
                                }}
                                onDragLeave={() => setIsDraggingSourcePem(false)}
                                onDrop={(e) => handlePemFileDrop(e, setSourceSshPrivateKey, setSourceSshKeyLabel, setIsDraggingSourcePem)}
                                className={`w-full px-4 py-4 rounded-xl border-2 border-dashed transition cursor-pointer flex flex-col items-center justify-center gap-1.5 text-center ${
                                  isDraggingSourcePem
                                    ? 'bg-emerald-500/15 border-emerald-400 text-emerald-400'
                                    : 'bg-bg-panel/80 hover:bg-bg-panel border-border-main hover:border-emerald-500/50 text-text-muted hover:text-text-main'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-sm font-extrabold text-text-main">
                                  <Upload className="w-4 h-4 text-emerald-500" />
                                  <span>Drop .pem file here</span>
                                </div>
                                <span className="text-xs text-text-muted">
                                  or click to browse (.pem, .key)
                                </span>
                                <input
                                  type="file"
                                  accept=".pem,.key,.txt"
                                  onChange={(e) => handlePemFileSelect(e, setSourceSshPrivateKey, setSourceSshKeyLabel)}
                                  className="hidden"
                                />
                              </label>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Source Storage Bucket Selection (Only for Object Storage) */}
                    {sourceAccessType === 'object-storage' && (
                      <div className="p-4 bg-bg-panel/60 border border-border-main/40 rounded-xl space-y-3">
                        <span className="text-sm font-bold text-text-main font-mono block border-b border-border-main/20 pb-2">
                          Source Storage Selection
                        </span>

                        <div className="flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={handleScanSourceBuckets}
                            disabled={isScanningSource}
                            className="px-4 py-2 bg-bg-panel hover:bg-bg-main border border-border-main text-emerald-400 rounded-xl text-sm font-extrabold transition flex items-center space-x-2 cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            {isScanningSource ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                            <span>Fetch Storage List</span>
                          </button>

                          <div className="flex-1">
                            <select
                              value={selectedSourceBucket}
                              onChange={(e) => setSelectedSourceBucket(e.target.value)}
                              className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-bold font-mono focus:outline-none focus:border-emerald-500 text-sm"
                            >
                              {sourceBucketList.length > 0 ? (
                                sourceBucketList.map(b => (
                                  <option key={b} value={b}>{b}</option>
                                ))
                              ) : (
                                <option value="">Fetch storage list to select bucket...</option>
                              )}
                            </select>
                          </div>
                        </div>
                      </div>
                    )}

                  </div>
                </div>

                {/* RIGHT COLUMN: 2. DESTINATION ENDPOINT WORKFLOW */}
                <div className="p-5.5 bg-bg-input/60 border border-border-main/40 rounded-2xl space-y-5 flex flex-col justify-between">
                  <div className="space-y-5">
                    
                    {/* Header & Access Type Selector */}
                    <div className="flex flex-wrap justify-between items-center border-b border-border-main/30 pb-3 gap-2">
                      <span className="text-base font-extrabold text-text-main font-mono flex items-center gap-2">
                        <Cloud className="w-5 h-5 text-emerald-500" />
                        Destination Endpoint
                      </span>

                      <div className="flex items-center bg-bg-panel p-1 border border-border-main rounded-xl text-xs">
                        <button
                          type="button"
                          onClick={() => setTargetAccessType('object-storage')}
                          className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer flex items-center gap-1.5 ${
                            targetAccessType === 'object-storage'
                              ? 'bg-teal-400 text-slate-950 font-extrabold shadow-sm'
                              : 'text-text-muted hover:text-text-main'
                          }`}
                        >
                          <Cloud className="w-3.5 h-3.5" />
                          <span>Object Storage (Beetle)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTargetAccessType('remote-ssh');
                            if (targetSshMode === 'tumblebug') {
                              if (tbInfraList.length === 0) {
                                handleFetchTargetInfras(dataNsId, false);
                              } else if (selectedTbInfraId && tbNodeList.length === 0) {
                                handleSelectTbInfra(dataNsId, selectedTbInfraId, tbInfraList);
                              }
                            }
                          }}
                          className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer flex items-center gap-1.5 ${
                            targetAccessType === 'remote-ssh'
                              ? 'bg-teal-400 text-slate-950 font-extrabold shadow-sm'
                              : 'text-text-muted hover:text-text-main'
                          }`}
                        >
                          <Server className="w-3.5 h-3.5" />
                          <span>Remote Server (SSH)</span>
                        </button>
                      </div>
                    </div>

                    {/* Destination Authentication & Namespace */}
                    <div className="p-4 bg-bg-panel/60 border border-border-main/40 rounded-xl space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between border-b border-border-main/20 pb-2 gap-2">
                        <span className="text-sm font-bold text-text-main font-mono">
                          Destination Credentials &amp; Mode
                        </span>

                        {targetAccessType === 'object-storage' ? (
                          <div className="flex items-center gap-1 bg-bg-panel p-0.5 border border-border-main rounded-lg text-xs">
                            <button
                              type="button"
                              onClick={() => setTargetAccessEngine('tumblebug')}
                              className={`px-2 py-0.5 rounded-md font-extrabold transition cursor-pointer ${
                                targetAccessEngine === 'tumblebug'
                                  ? 'bg-teal-400 text-slate-950 shadow-xs'
                                  : 'text-text-muted hover:text-text-main'
                              }`}
                            >
                              Tumblebug API
                            </button>
                            <button
                              type="button"
                              onClick={() => setTargetAccessEngine('minio')}
                              className={`px-2 py-0.5 rounded-md font-extrabold transition cursor-pointer ${
                                targetAccessEngine === 'minio'
                                  ? 'bg-teal-400 text-slate-950 shadow-xs'
                                  : 'text-text-muted hover:text-text-main'
                              }`}
                            >
                              MinIO (Direct S3)
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 bg-bg-panel p-0.5 border border-border-main rounded-lg text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setTargetSshMode('tumblebug');
                                setTargetKeySourceMode('tumblebug');
                                if (!targetSshUser || targetSshUser === 'ubuntu') {
                                  setTargetSshUser('cb-user');
                                }
                                if (tbInfraList.length === 0) {
                                  handleFetchTargetInfras(dataNsId);
                                } else if (selectedTbInfraId && tbNodeList.length === 0) {
                                  handleSelectTbInfra(dataNsId, selectedTbInfraId, tbInfraList);
                                } else if (activeTbSshKeyId) {
                                  fetchTbManagedSshKey(dataNsId, activeTbSshKeyId);
                                }
                              }}
                              className={`px-2 py-0.5 rounded-md font-extrabold transition cursor-pointer ${
                                targetSshMode === 'tumblebug'
                                  ? 'bg-teal-400 text-slate-950 shadow-xs'
                                  : 'text-text-muted hover:text-text-main'
                              }`}
                            >
                              Tumblebug Infra
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTargetSshMode('direct');
                                setTargetKeySourceMode('upload');
                                if (!targetSshUser || targetSshUser === 'cb-user') {
                                  setTargetSshUser('ubuntu');
                                }
                              }}
                              className={`px-2 py-0.5 rounded-md font-extrabold transition cursor-pointer ${
                                targetSshMode === 'direct'
                                  ? 'bg-teal-400 text-slate-950 shadow-xs'
                                  : 'text-text-muted hover:text-text-main'
                              }`}
                            >
                              Direct SSH
                            </button>
                          </div>
                        )}
                      </div>

                      {targetAccessType === 'object-storage' ? (
                        targetAccessEngine === 'tumblebug' ? (
                          <div>
                            <label className="block text-text-muted font-normal text-sm mb-1">Beetle Namespace ID (nsId)</label>
                            <input
                              type="text"
                              value={dataNsId}
                              onChange={(e) => {
                                setDataNsId(e.target.value);
                                handleFetchTargetStorages(e.target.value);
                              }}
                              placeholder="mig01"
                              className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-teal-400 font-bold text-sm"
                            />
                            <span className="text-xs text-text-muted mt-1 block">
                              Target object storages are managed securely via Beetle Namespace API.
                            </span>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <CspCredentialForm
                              csp={targetCsp}
                              onCspChange={setTargetCsp}
                              region={targetRegion}
                              onRegionChange={setTargetRegion}
                              accessKey={targetAccessKeyId}
                              onAccessKeyChange={setTargetAccessKeyId}
                              secretKey={targetSecretAccessKey}
                              onSecretKeyChange={setTargetSecretAccessKey}
                              tenantId={targetTenantId}
                              onTenantIdChange={setTargetTenantId}
                              subscriptionId={targetSubscriptionId}
                              onSubscriptionIdChange={setTargetSubscriptionId}
                              isEncryptedLabel={true}
                            />

                            {/* MinIO Direct S3 Protocol SSL Settings */}
                            <div className="pt-2 border-t border-border-main/20 flex items-center justify-between">
                              <span className="text-xs text-text-muted font-normal">MinIO Direct S3 Options:</span>
                              <label className="flex items-center gap-2 cursor-pointer text-xs font-extrabold text-text-main">
                                <input
                                  type="checkbox"
                                  checked={targetUseSSL}
                                  onChange={(e) => setTargetUseSSL(e.target.checked)}
                                  className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-500 border-border-main bg-bg-panel"
                                />
                                <span>Use SSL / TLS (HTTPS)</span>
                              </label>
                            </div>
                          </div>
                        )
                      ) : (
                        <div className="space-y-3">
                          {targetSshMode === 'tumblebug' && (
                            <div className="p-3 bg-bg-input/60 border border-teal-500/30 rounded-xl space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-extrabold text-teal-600 dark:text-teal-400">
                                  Select Provisioned Tumblebug Target Node
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleFetchTargetInfras(dataNsId)}
                                  disabled={isLoadingTbInfra}
                                  className="px-2.5 py-1 bg-bg-panel hover:bg-bg-main border border-border-main rounded-lg text-xs font-bold text-teal-600 dark:text-teal-400 flex items-center gap-1 cursor-pointer transition disabled:opacity-50"
                                >
                                  <RefreshCw className={`w-3 h-3 ${isLoadingTbInfra ? 'animate-spin' : ''}`} />
                                  <span>Refresh</span>
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div>
                                  <label className="block text-text-muted font-normal text-xs mb-1">Namespace (nsId)</label>
                                  <input
                                    type="text"
                                    value={dataNsId}
                                    onChange={(e) => {
                                      setDataNsId(e.target.value);
                                      handleFetchTargetInfras(e.target.value);
                                    }}
                                    placeholder="mig01"
                                    className="w-full px-3 py-1.5 bg-bg-panel border border-border-main rounded-lg text-text-main font-bold font-mono text-sm focus:outline-none focus:border-teal-400"
                                  />
                                </div>
                                <div>
                                  <label className="block text-text-muted font-normal text-xs mb-1">Migrated Infra</label>
                                  <select
                                    value={selectedTbInfraId}
                                    onChange={(e) => handleSelectTbInfra(dataNsId, e.target.value)}
                                    className="w-full px-3 py-1.5 bg-bg-panel border border-border-main rounded-lg text-text-main font-bold text-sm focus:outline-none focus:border-teal-400 cursor-pointer"
                                  >
                                    {tbInfraList.length > 0 ? (
                                      tbInfraList.map((inf: any) => {
                                        const iid = inf.id || inf.name || '';
                                        return <option key={iid} value={iid}>{iid}</option>;
                                      })
                                    ) : (
                                      <option value="">No migrated infra found</option>
                                    )}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-text-muted font-normal text-xs mb-1">Target Node</label>
                                  <select
                                    value={selectedTbNodeId}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (!val) {
                                        setSelectedTbNodeId('');
                                        setTargetSshHost('');
                                        setTargetSshPrivateKey('');
                                        setTargetSshKeyLabel('');
                                        setActiveTbSshKeyId('');
                                        return;
                                      }
                                      const node = tbNodeList.find((n: any) => (n.id || n.name) === val);
                                      if (node) applyTbNode(dataNsId, node);
                                    }}
                                    className="w-full px-3 py-1.5 bg-bg-panel border border-border-main rounded-lg text-text-main font-bold font-mono text-sm focus:outline-none focus:border-teal-400 cursor-pointer"
                                  >
                                    {tbNodeList.length > 0 ? (
                                      <>
                                        <option value="">-- Select Target Node --</option>
                                        {tbNodeList.map((n: any) => {
                                          const nid = n.id || n.name || '';
                                          const ip = n.publicIP || n.publicIp || n.privateIP || n.privateIp || '';
                                          const isFailed = ['failed', 'error'].includes(String(n.status || '').toLowerCase());
                                          const statusLabel = ip ? ip : isFailed ? 'Failed' : 'IP pending';
                                          const lineage = resolveTargetNodeLineage(n, activeCloudModelNodeGroups, refinedSourceInfra);
                                          const sourceTag = lineage?.sourceHostname ? ` [Source: ${lineage.sourceHostname}]` : '';
                                          return (
                                            <option key={nid} value={nid} disabled={isFailed && !ip}>
                                              {n.name || nid}{sourceTag} ({statusLabel})
                                            </option>
                                          );
                                        })}
                                      </>
                                    ) : (
                                      <option value="">{isLoadingTbInfra ? 'Loading nodes...' : 'Select infra first'}</option>
                                    )}
                                  </select>
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                            <div className="sm:col-span-2">
                              <label className="block text-text-muted font-normal text-sm mb-1">Target SSH Host IP</label>
                              <input
                                type="text"
                                value={targetSshHost}
                                onChange={(e) => setTargetSshHost(e.target.value)}
                                placeholder="43.200.254.107"
                                className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-teal-400 font-bold text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-text-muted font-normal text-sm mb-1">SSH Port</label>
                              <input
                                type="text"
                                value={targetSshPort}
                                onChange={(e) => setTargetSshPort(e.target.value)}
                                placeholder="22"
                                className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-teal-400 font-bold text-sm"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-text-muted font-normal text-sm mb-1">Username</label>
                            <input
                              type="text"
                              value={targetSshUser}
                              onChange={(e) => setTargetSshUser(e.target.value)}
                              placeholder={targetSshMode === 'tumblebug' ? 'cb-user' : 'ubuntu'}
                              className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-teal-400 font-bold text-sm"
                            />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                              <div className="flex items-center gap-2">
                                <label className="block text-text-muted font-normal text-sm">SSH Private Key (Encrypted PEM Format)</label>
                                {targetSshPrivateKey && (
                                  <span className="text-xs text-teal-500 font-bold flex items-center gap-1">
                                    <Lock className="w-3 h-3" />
                                    Ready for RSA-OAEP Encryption
                                  </span>
                                )}
                              </div>
                              {targetSshMode === 'tumblebug' && (
                                <div className="flex items-center gap-1 bg-bg-panel p-0.5 border border-border-main rounded-lg text-xs">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTargetKeySourceMode('tumblebug');
                                      if (activeTbSshKeyId) {
                                        fetchTbManagedSshKey(dataNsId, activeTbSshKeyId);
                                      }
                                    }}
                                    className={`px-2.5 py-0.5 rounded-md font-extrabold transition cursor-pointer ${
                                      targetKeySourceMode === 'tumblebug'
                                        ? 'bg-teal-400 text-slate-950 shadow-xs'
                                        : 'text-text-muted hover:text-text-main'
                                    }`}
                                  >
                                    Tumblebug Managed Key
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setTargetKeySourceMode('upload')}
                                    className={`px-2.5 py-0.5 rounded-md font-extrabold transition cursor-pointer ${
                                      targetKeySourceMode === 'upload'
                                        ? 'bg-teal-400 text-slate-950 shadow-xs'
                                        : 'text-text-muted hover:text-text-main'
                                    }`}
                                  >
                                    Upload PEM File
                                  </button>
                                </div>
                              )}
                            </div>

                            {targetSshMode === 'tumblebug' && targetKeySourceMode === 'tumblebug' ? (
                              targetSshPrivateKey ? (
                                <div className="w-full px-4 py-3 rounded-xl border bg-teal-500/10 border-teal-500/40 flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {isLoadingTbSshKey ? (
                                      <RefreshCw className="w-4 h-4 text-teal-500 animate-spin shrink-0" />
                                    ) : (
                                      <CheckCircle2 className="w-4 h-4 text-teal-500 shrink-0" />
                                    )}
                                    <div className="min-w-0">
                                      <span className="text-sm font-extrabold text-teal-600 dark:text-teal-400 block truncate">
                                        {isLoadingTbSshKey
                                          ? `Fetching Managed SSH Key (${activeTbSshKeyId || 'sshKey'}) from CB-Tumblebug...`
                                          : `✓ Tumblebug Managed Key Ready (${getPemByteSize(targetSshPrivateKey)} bytes)`}
                                      </span>
                                      <span className="text-xs font-mono text-text-muted block truncate">
                                        Key Resource: {activeTbSshKeyId ? `ns/${dataNsId}/resources/sshKey/${activeTbSshKeyId}` : 'Tumblebug Managed SSH Key'}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      disabled={isLoadingTbSshKey || !activeTbSshKeyId}
                                      onClick={() => fetchTbManagedSshKey(dataNsId, activeTbSshKeyId)}
                                      className="px-2.5 py-1 bg-bg-panel hover:bg-bg-main border border-border-main rounded-lg text-xs font-bold text-teal-600 dark:text-teal-400 cursor-pointer transition flex items-center gap-1 disabled:opacity-50"
                                    >
                                      <RefreshCw className={`w-3 h-3 ${isLoadingTbSshKey ? 'animate-spin' : ''}`} />
                                      <span>Reload Key</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTargetSshPrivateKey('');
                                        setTargetSshKeyLabel('');
                                      }}
                                      title="Clear Loaded SSH Key"
                                      className="p-1.5 bg-bg-panel hover:bg-red-500/15 border border-border-main hover:border-red-500/40 rounded-lg text-text-muted hover:text-red-400 cursor-pointer transition"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="w-full px-4 py-4 rounded-xl border-2 border-dashed bg-bg-panel/80 border-border-main flex flex-wrap items-center justify-between gap-2 transition">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {isLoadingTbSshKey ? (
                                      <RefreshCw className="w-4 h-4 text-teal-500 animate-spin shrink-0" />
                                    ) : (
                                      <Key className="w-4 h-4 text-text-muted shrink-0" />
                                    )}
                                    <div className="min-w-0">
                                      <span className="text-sm font-extrabold text-text-main block truncate">
                                        {isLoadingTbSshKey
                                          ? `Fetching Managed SSH Key (${activeTbSshKeyId || 'sshKey'}) from CB-Tumblebug...`
                                          : activeTbSshKeyId
                                            ? `Tumblebug Managed Key (${activeTbSshKeyId}) Not Loaded`
                                            : 'Tumblebug Managed Key Not Loaded'}
                                      </span>
                                      <span className="text-xs font-mono text-text-muted block truncate">
                                        {activeTbSshKeyId
                                          ? `Key Resource: ns/${dataNsId}/resources/sshKey/${activeTbSshKeyId}`
                                          : 'Select a Target Node above to auto-load its Tumblebug SSH key'}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      disabled={isLoadingTbSshKey || !activeTbSshKeyId}
                                      onClick={() => fetchTbManagedSshKey(dataNsId, activeTbSshKeyId)}
                                      className="px-2.5 py-1 bg-bg-panel hover:bg-bg-main border border-border-main rounded-lg text-xs font-bold text-text-main hover:border-teal-500/50 cursor-pointer transition flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                      <RefreshCw className={`w-3 h-3 ${isLoadingTbSshKey ? 'animate-spin text-teal-500' : 'text-text-muted'}`} />
                                      <span>Load Key</span>
                                    </button>
                                  </div>
                                </div>
                              )
                            ) : targetSshPrivateKey ? (
                              <div
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  setIsDraggingTargetPem(true);
                                }}
                                onDragLeave={() => setIsDraggingTargetPem(false)}
                                onDrop={(e) => handlePemFileDrop(e, setTargetSshPrivateKey, setTargetSshKeyLabel, setIsDraggingTargetPem)}
                                className={`w-full px-4 py-3 rounded-xl border transition flex flex-wrap items-center justify-between gap-2 ${
                                  isDraggingTargetPem
                                    ? 'bg-teal-500/20 border-teal-400'
                                    : 'bg-teal-500/10 border-teal-500/40'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <CheckCircle2 className="w-4 h-4 text-teal-500 shrink-0" />
                                  <div className="min-w-0">
                                    <span className="text-sm font-extrabold text-teal-600 dark:text-teal-400 block truncate">
                                      ✓ SSH Private Key Loaded ({getPemByteSize(targetSshPrivateKey)} bytes)
                                    </span>
                                    {targetSshKeyLabel && (
                                      <span className="text-xs font-mono text-text-muted block truncate">
                                        File: {targetSshKeyLabel}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <label className="px-2.5 py-1 bg-bg-panel hover:bg-bg-main border border-border-main rounded-lg text-xs font-bold text-teal-600 dark:text-teal-400 cursor-pointer transition flex items-center gap-1">
                                    <Upload className="w-3 h-3" />
                                    <span>Replace</span>
                                    <input
                                      type="file"
                                      accept=".pem,.key,.txt"
                                      onChange={(e) => handlePemFileSelect(e, setTargetSshPrivateKey, setTargetSshKeyLabel)}
                                      className="hidden"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTargetSshPrivateKey('');
                                      setTargetSshKeyLabel('');
                                    }}
                                    title="Clear SSH Private Key"
                                    className="p-1.5 bg-bg-panel hover:bg-red-500/15 border border-border-main hover:border-red-500/40 rounded-lg text-text-muted hover:text-red-400 cursor-pointer transition"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <label
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  setIsDraggingTargetPem(true);
                                }}
                                onDragLeave={() => setIsDraggingTargetPem(false)}
                                onDrop={(e) => handlePemFileDrop(e, setTargetSshPrivateKey, setTargetSshKeyLabel, setIsDraggingTargetPem)}
                                className={`w-full px-4 py-4 rounded-xl border-2 border-dashed transition cursor-pointer flex flex-col items-center justify-center gap-1.5 text-center ${
                                  isDraggingTargetPem
                                    ? 'bg-teal-500/15 border-teal-400 text-teal-400'
                                    : 'bg-bg-panel/80 hover:bg-bg-panel border-border-main hover:border-teal-500/50 text-text-muted hover:text-text-main'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-sm font-extrabold text-text-main">
                                  <Upload className="w-4 h-4 text-teal-500" />
                                  <span>Drop .pem file here</span>
                                </div>
                                <span className="text-xs text-text-muted">
                                  or click to browse (.pem, .key)
                                </span>
                                <input
                                  type="file"
                                  accept=".pem,.key,.txt"
                                  onChange={(e) => handlePemFileSelect(e, setTargetSshPrivateKey, setTargetSshKeyLabel)}
                                  className="hidden"
                                />
                              </label>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Target Storage Selection ONLY when Object Storage is selected! */}
                    {targetAccessType === 'object-storage' && (
                      <div className="p-4 bg-bg-panel/60 border border-border-main/40 rounded-xl space-y-3">
                        <span className="text-sm font-bold text-text-main font-mono block border-b border-border-main/20 pb-2">
                          Destination Storage Selection
                        </span>

                        <div className="flex items-center justify-between gap-3">
                          {targetAccessEngine === 'tumblebug' ? (
                            <button
                              type="button"
                              onClick={() => handleFetchTargetStorages(dataNsId)}
                              disabled={isFetchingTargets}
                              className="px-4 py-2 bg-bg-panel hover:bg-bg-main border border-border-main text-teal-400 rounded-xl text-sm font-extrabold transition flex items-center space-x-2 cursor-pointer shrink-0"
                            >
                              {isFetchingTargets ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                              <span>Fetch Storage List</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={handleScanTargetBuckets}
                              disabled={isScanningTarget}
                              className="px-4 py-2 bg-bg-panel hover:bg-bg-main border border-border-main text-teal-400 rounded-xl text-sm font-extrabold transition flex items-center space-x-2 cursor-pointer shrink-0 disabled:opacity-50"
                            >
                              {isScanningTarget ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                              <span>Fetch Storage List</span>
                            </button>
                          )}

                          <div className="flex-1">
                            <select
                              value={targetAccessEngine === 'tumblebug' ? selectedTargetStorage : selectedTargetBucket}
                              onChange={(e) => {
                                if (targetAccessEngine === 'tumblebug') {
                                  setSelectedTargetStorage(e.target.value);
                                } else {
                                  setSelectedTargetBucket(e.target.value);
                                }
                              }}
                              className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-bold font-mono focus:outline-none focus:border-teal-400 text-sm"
                            >
                              {targetAccessEngine === 'tumblebug' ? (
                                targetStorageList.length > 0 ? (
                                  targetStorageList.map((st: any) => {
                                    const name = st.id || st.name || st.bucketName || st.osId || '';
                                    return <option key={name} value={name}>{name} ({st.csp || 'AWS'})</option>;
                                  })
                                ) : (
                                  <option value="">Fetch storage list to select target...</option>
                                )
                              ) : (
                                targetBucketList.length > 0 ? (
                                  targetBucketList.map(b => (
                                    <option key={b} value={b}>{b}</option>
                                  ))
                                ) : (
                                  <option value="">Fetch storage list to select bucket...</option>
                                )
                              )}
                            </select>
                          </div>
                        </div>

                        {targetAccessEngine === 'tumblebug' && (
                          <div className="mt-4 pt-3 border-t border-border-main/20">
                            <label className="flex items-center gap-2 cursor-pointer mb-2">
                              <input
                                type="checkbox"
                                checked={useCustomTumblebug}
                                onChange={(e) => setUseCustomTumblebug(e.target.checked)}
                                className="w-4 h-4 rounded border-border-main text-teal-600 focus:ring-teal-500"
                              />
                              <span className="text-sm font-normal text-text-muted">Custom Tumblebug Connection (Optional)</span>
                            </label>
                            {useCustomTumblebug && (
                              <div className="space-y-3 mt-3 p-3 bg-bg-panel/50 border border-border-main/30 rounded-xl">
                                <div>
                                  <label className="block text-text-muted font-normal text-xs mb-1">Custom Endpoint URL</label>
                                  <input
                                    type="text"
                                    placeholder="http://cb-tumblebug:1323/tumblebug"
                                    value={customTumblebugEndpoint}
                                    onChange={(e) => setCustomTumblebugEndpoint(e.target.value)}
                                    className="w-full px-3 py-1.5 bg-bg-panel border border-border-main rounded-lg text-text-main text-xs focus:outline-none focus:border-teal-400"
                                  />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-text-muted font-normal text-xs mb-1">Basic Auth Username</label>
                                    <input
                                      type="text"
                                      placeholder="default"
                                      value={customTumblebugUser}
                                      onChange={(e) => setCustomTumblebugUser(e.target.value)}
                                      className="w-full px-3 py-1.5 bg-bg-panel border border-border-main rounded-lg text-text-main text-xs focus:outline-none focus:border-teal-400"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-text-muted font-normal text-xs mb-1">Basic Auth Password</label>
                                    <input
                                      type="password"
                                      placeholder="••••••••"
                                      value={customTumblebugPassword}
                                      onChange={(e) => setCustomTumblebugPassword(e.target.value)}
                                      className="w-full px-3 py-1.5 bg-bg-panel border border-border-main rounded-lg text-text-main text-xs focus:outline-none focus:border-teal-400"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                  </div>
                </div>

              </div>

              {/* 3. Source Path & 4. Destination Path (Side-by-Side Grid) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

                {/* 3. Source Path */}
                <div className="p-4.5 bg-bg-input/60 border border-border-main/40 rounded-2xl space-y-2.5">
                  <span className="text-sm font-bold text-text-main font-mono block border-b border-border-main/20 pb-2 flex items-center gap-1.5">
                    <Database className="w-4 h-4 text-emerald-500" />
                    Source Path
                  </span>

                  {sourceAccessType === 'object-storage' ? (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-text-muted font-normal text-sm mb-1.5">
                          Transfer Scope
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSourceScopeMode('all');
                              setSourceSubPath('');
                            }}
                            className={`px-3 py-2 text-xs font-bold rounded-xl border transition-all text-center flex items-center justify-center gap-1.5 ${
                              sourceScopeMode === 'all'
                                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-400 shadow-sm'
                                : 'bg-bg-panel border-border-main text-text-muted hover:border-emerald-500/50'
                            }`}
                          >
                            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                            Entire Bucket (/*)
                          </button>
                          <button
                            type="button"
                            onClick={() => setSourceScopeMode('prefix')}
                            className={`px-3 py-2 text-xs font-bold rounded-xl border transition-all text-center flex items-center justify-center gap-1.5 ${
                              sourceScopeMode === 'prefix'
                                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-400 shadow-sm'
                                : 'bg-bg-panel border-border-main text-text-muted hover:border-emerald-500/50'
                            }`}
                          >
                            <span className="w-2 h-2 rounded-full bg-teal-500 inline-block" />
                            Sub-Folder / Prefix
                          </button>
                        </div>
                      </div>

                      {sourceScopeMode === 'prefix' ? (
                        <div>
                          <label className="block text-text-muted font-normal text-sm mb-1">
                            Specific Key Prefix / Directory
                          </label>
                          <input
                            type="text"
                            value={sourceSubPath}
                            onChange={(e) => setSourceSubPath(e.target.value)}
                            placeholder="e.g. data/ or uploads/ (leave blank for root)"
                            className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-emerald-500 font-bold text-sm"
                          />
                          <p className="text-xs text-text-muted mt-1">
                            Only objects starting with this prefix will be transferred.
                          </p>
                        </div>
                      ) : (
                        <div className="p-2.5 bg-bg-panel/80 border border-border-main/50 rounded-xl text-xs text-text-muted flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span>
                            {selectedSourceBucket ? (
                              <>All objects and folders in bucket <strong className="text-text-main">{selectedSourceBucket}</strong> will be transferred.</>
                            ) : (
                              'All objects and folders in the selected bucket will be transferred.'
                            )}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <label className="block text-text-muted font-normal text-sm mb-1">Source SSH Directory Path</label>
                      <input
                        type="text"
                        value={sourceSshPath}
                        onChange={(e) => setSourceSshPath(e.target.value)}
                        placeholder="/var/data/source-app"
                        className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-emerald-500 font-bold text-sm"
                      />
                    </div>
                  )}

                  {/* Full Source URI Tag Preview */}
                  <div className="mt-2 p-2.5 bg-emerald-500/15 border border-emerald-500/40 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-emerald-400 font-extrabold text-xs shrink-0">Full Source URI:</span>
                    <code className="text-emerald-950 font-extrabold font-mono text-xs bg-emerald-300 px-3 py-1 rounded-lg border border-emerald-400 break-all whitespace-normal shadow-sm">
                      {sourceAccessType === 'object-storage'
                        ? (sourceScopeMode === 'all' || !sourceSubPath.trim()
                            ? `${dataCsp.toLowerCase()}://${selectedSourceBucket || 'bucket'} (All Objects)`
                            : `${dataCsp.toLowerCase()}://${selectedSourceBucket || 'bucket'}/${sourceSubPath.trim().replace(/^\/+/, '')}`)
                        : `ssh://${sourceSshUser || 'ubuntu'}@${sourceSshHost || '192.168.1.50'}:${sourceSshPort || '22'}${sourceSshPath}`}
                    </code>
                  </div>
                </div>

                {/* 4. Destination Path */}
                <div className="p-4.5 bg-bg-input/60 border border-border-main/40 rounded-2xl space-y-2.5">
                  <span className="text-sm font-bold text-text-main font-mono block border-b border-border-main/20 pb-2 flex items-center gap-1.5">
                    <Cloud className="w-4 h-4 text-emerald-500" />
                    Destination Path
                  </span>

                  {targetAccessType === 'object-storage' ? (
                    <div>
                      <label className="block text-text-muted font-normal text-sm mb-1">
                        Target Storage Sub-Path / Prefix (Optional)
                      </label>
                      <input
                        type="text"
                        value={targetSubPath}
                        onChange={(e) => setTargetSubPath(e.target.value)}
                        placeholder="/ (e.g. migrated-imports/ or data/)"
                        className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-teal-400 font-bold text-sm"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-text-muted font-normal text-sm mb-1">Target SSH Directory Path</label>
                      <input
                        type="text"
                        value={targetSshPath}
                        onChange={(e) => setTargetSshPath(e.target.value)}
                        placeholder="/mnt/migrated-data"
                        className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-teal-400 font-bold text-sm"
                      />
                    </div>
                  )}

                  {/* Full Destination URI Tag Preview */}
                  <div className="mt-2 p-2.5 bg-teal-500/15 border border-teal-500/40 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-teal-400 font-extrabold text-xs shrink-0">Full Destination URI:</span>
                    <code className="text-teal-950 font-extrabold font-mono text-xs bg-teal-300 px-3 py-1 rounded-lg border border-teal-400 break-all whitespace-normal shadow-sm">
                      {targetAccessType === 'object-storage'
                        ? targetAccessEngine === 'tumblebug'
                          ? `tumblebug://${selectedTargetStorage || 'storage'}/${targetSubPath.trim().replace(/^\/+/, '')}`
                          : `${targetCsp.toLowerCase()}://${selectedTargetBucket || 'bucket'}/${targetSubPath.trim().replace(/^\/+/, '')}`
                        : `ssh://${targetSshUser || 'ubuntu'}@${targetSshHost || '10.0.1.100'}:${targetSshPort || '22'}${targetSshPath}`}
                    </code>
                  </div>
                </div>

              </div>

              {/* 5. Filter Section */}
              <div className="p-5 bg-bg-input/60 border border-border-main/40 rounded-2xl space-y-4">
                <div className="flex flex-wrap justify-between items-center border-b border-border-main/30 pb-2.5 gap-2">
                  <span className="text-sm font-extrabold text-text-main font-mono flex items-center gap-1.5">
                    <Filter className="w-4 h-4 text-emerald-500" />
                    Data Filter Settings
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDirectoryTree(!showDirectoryTree)}
                      className="px-3 py-1 bg-bg-panel hover:bg-bg-main border border-border-main text-text-main rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                    >
                      <Folder className="w-3.5 h-3.5 text-teal-500" />
                      <span>Browse Source Directory Tree</span>
                      {showDirectoryTree ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {/* Item 3: Filter (Include Pattern) with Preset Buttons & Tag Pills */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-text-muted font-bold text-sm">Include Pattern</label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAddIncludePreset('*.json')}
                          className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/80 hover:bg-emerald-200 dark:hover:bg-emerald-900 border border-emerald-400/60 dark:border-emerald-500/50 text-emerald-900 dark:text-emerald-300 text-xs font-extrabold rounded-lg transition cursor-pointer shadow-2xs"
                        >
                          + *.json
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddIncludePreset('*.csv')}
                          className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/80 hover:bg-emerald-200 dark:hover:bg-emerald-900 border border-emerald-400/60 dark:border-emerald-500/50 text-emerald-900 dark:text-emerald-300 text-xs font-extrabold rounded-lg transition cursor-pointer shadow-2xs"
                        >
                          + *.csv
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddIncludePreset('reports/**')}
                          className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/80 hover:bg-emerald-200 dark:hover:bg-emerald-900 border border-emerald-400/60 dark:border-emerald-500/50 text-emerald-900 dark:text-emerald-300 text-xs font-extrabold rounded-lg transition cursor-pointer shadow-2xs"
                        >
                          + reports/**
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={includeFilter}
                      onChange={(e) => setIncludeFilter(e.target.value)}
                      placeholder="*.json, *.jpg, reports/**"
                      className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-emerald-500 font-bold text-sm"
                    />
                    {includeFilter.trim() && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {includeFilter.split(',').map(s => s.trim()).filter(Boolean).map((tag, idx) => (
                          <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-200 dark:bg-emerald-900/90 border border-emerald-500/60 rounded-lg text-xs font-mono font-extrabold text-emerald-950 dark:text-emerald-200 shadow-2xs">
                            {tag}
                            <button type="button" onClick={() => handleRemoveIncludeTag(tag)} className="hover:text-red-700 dark:hover:text-red-400 cursor-pointer font-bold">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Item 3: Filter (Exclude Pattern) with Preset Buttons & Tag Pills */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-text-muted font-bold text-sm">Exclude Pattern</label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAddExcludePreset('*.tmp')}
                          className="px-2 py-0.5 bg-rose-100 dark:bg-rose-950/80 hover:bg-rose-200 dark:hover:bg-rose-900 border border-rose-400/60 dark:border-rose-500/50 text-rose-900 dark:text-rose-300 text-xs font-extrabold rounded-lg transition cursor-pointer shadow-2xs"
                        >
                          + *.tmp
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddExcludePreset('*.log')}
                          className="px-2 py-0.5 bg-rose-100 dark:bg-rose-950/80 hover:bg-rose-200 dark:hover:bg-rose-900 border border-rose-400/60 dark:border-rose-500/50 text-rose-900 dark:text-rose-300 text-xs font-extrabold rounded-lg transition cursor-pointer shadow-2xs"
                        >
                          + *.log
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddExcludePreset('temp/**')}
                          className="px-2 py-0.5 bg-rose-100 dark:bg-rose-950/80 hover:bg-rose-200 dark:hover:bg-rose-900 border border-rose-400/60 dark:border-rose-500/50 text-rose-900 dark:text-rose-300 text-xs font-extrabold rounded-lg transition cursor-pointer shadow-2xs"
                        >
                          + temp/**
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={excludeFilter}
                      onChange={(e) => setExcludeFilter(e.target.value)}
                      placeholder="*.tmp, *.log, temp/**"
                      className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-emerald-500 font-bold text-sm"
                    />
                    {excludeFilter.trim() && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {excludeFilter.split(',').map(s => s.trim()).filter(Boolean).map((tag, idx) => (
                          <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-rose-200 dark:bg-rose-900/90 border border-rose-500/60 rounded-lg text-xs font-mono font-extrabold text-rose-950 dark:text-rose-200 shadow-2xs">
                            {tag}
                            <button type="button" onClick={() => handleRemoveExcludeTag(tag)} className="hover:text-red-700 dark:hover:text-red-400 cursor-pointer font-bold">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {showDirectoryTree && (
                  <DirectoryTreeExplorer
                    includeFilter={includeFilter}
                    excludeFilter={excludeFilter}
                    onToggleInclude={handleToggleIncludePattern}
                    onToggleExclude={handleToggleExcludePattern}
                  />
                )}
              </div>

              {/* 6. Transfer Strategy & Rsync Resilience Options */}
              <div className="p-5 bg-bg-input/60 border border-border-main/40 rounded-2xl space-y-4">
                <div className="flex flex-wrap justify-between items-center border-b border-border-main/30 pb-2.5 gap-2">
                  <span className="text-sm font-extrabold text-text-main font-mono flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-emerald-500" />
                    Transfer Strategy &amp; Rsync Resilience Options
                  </span>
                  <span className="text-xs font-mono text-text-muted">
                    {isBothRemoteSsh
                      ? 'SSH -> SSH: All 5 Strategies & Rsync Resilience Enabled'
                      : hasAnyRemoteSsh
                        ? 'Cross-Storage (SSH <-> S3): Auto / Relay & Rsync Resilience Enabled'
                        : 'S3 -> S3: Auto / Relay via Beetle Staging (Rsync Options N/A)'}
                  </span>
                </div>

                {/* Primary Transfer Strategy Selector */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-sm font-normal text-text-muted">
                      Primary Transfer Strategy (model.strategy)
                    </label>
                    <span className="text-xs font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                      Active: {dataStrategy}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      { id: 'auto', label: 'auto (Recommended)', desc: 'Push -> Pull -> Relay Fallback', sshOnly: false },
                      { id: 'direct', label: 'direct', desc: 'Direct Only (Push -> Pull)', sshOnly: true },
                      { id: 'relay', label: 'relay', desc: '2-Step via Beetle Staging', sshOnly: false },
                    ].map((opt) => {
                      const isDisabled = opt.sshOnly && !isBothRemoteSsh;
                      const isSelected = dataStrategy === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => setDataStrategy(opt.id)}
                          className={`p-3 rounded-xl border text-left transition ${
                            isDisabled
                              ? 'opacity-40 cursor-not-allowed bg-bg-panel/40 border-border-main/40'
                              : isSelected
                                ? 'bg-emerald-500/15 border-emerald-500 text-text-main cursor-pointer shadow-xs'
                                : 'bg-bg-panel hover:bg-bg-main border-border-main text-text-muted cursor-pointer'
                          }`}
                        >
                          <div className="font-mono text-sm font-extrabold text-text-main flex items-center justify-between gap-1">
                            <span>{opt.label}</span>
                            {opt.sshOnly && (
                              <span className="text-xs font-normal text-teal-600 dark:text-teal-400">SSH Only</span>
                            )}
                          </div>
                          <div className="text-xs text-text-muted mt-0.5">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Optional SSH Agent Forwarding Direction Override */}
                  <div className="pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <span className="text-sm font-normal text-text-muted">
                        Optional SSH Agent Forwarding Direction Override (SSH -&gt; SSH Only)
                      </span>
                      {!isBothRemoteSsh && (
                        <span className="text-xs font-mono text-amber-500">
                          Requires Remote SSH on both Source and Destination
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        { id: 'ssh-agent-fwd-push', label: 'ssh-agent-fwd-push', desc: 'Source -> Destination (Force Push Only)' },
                        { id: 'ssh-agent-fwd-pull', label: 'ssh-agent-fwd-pull', desc: 'Destination <- Source (Force Pull Only)' },
                      ].map((opt) => {
                        const isDisabled = !isBothRemoteSsh;
                        const isSelected = dataStrategy === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => setDataStrategy(opt.id)}
                            className={`p-2.5 px-3 rounded-xl border text-left transition flex items-center justify-between gap-2 ${
                              isDisabled
                                ? 'opacity-40 cursor-not-allowed bg-bg-panel/40 border-border-main/40'
                                : isSelected
                                  ? 'bg-teal-500/15 border-teal-500 text-text-main cursor-pointer shadow-xs'
                                  : 'bg-bg-panel hover:bg-bg-main border-border-main text-text-muted cursor-pointer'
                            }`}
                          >
                            <span className="font-mono text-sm font-extrabold text-text-main">{opt.label}</span>
                            <span className="text-xs text-text-muted">{opt.desc}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Rsync Transfer Options (Enabled when at least one endpoint is Remote SSH) */}
                <div className={`pt-3 border-t border-border-main/30 grid grid-cols-1 sm:grid-cols-4 gap-3 ${!hasAnyRemoteSsh ? 'opacity-45 pointer-events-none' : ''}`}>
                  <label className="flex items-center gap-2 p-2.5 bg-bg-panel border border-border-main rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rsyncCompress}
                      disabled={!hasAnyRemoteSsh}
                      onChange={(e) => setRsyncCompress(e.target.checked)}
                      className="w-4 h-4 accent-emerald-500 rounded"
                    />
                    <div>
                      <span className="text-sm font-extrabold text-text-main block">Compress (-z)</span>
                      <span className="text-xs font-normal text-text-muted">Disable for GGUF blobs</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 p-2.5 bg-bg-panel border border-border-main rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rsyncPartial}
                      disabled={!hasAnyRemoteSsh}
                      onChange={(e) => setRsyncPartial(e.target.checked)}
                      className="w-4 h-4 accent-emerald-500 rounded"
                    />
                    <div>
                      <span className="text-sm font-extrabold text-text-main block">Partial Resume</span>
                      <span className="text-xs font-normal text-text-muted">--partial --append-verify</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 p-2.5 bg-bg-panel border border-border-main rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rsyncArchive}
                      disabled={!hasAnyRemoteSsh}
                      onChange={(e) => setRsyncArchive(e.target.checked)}
                      className="w-4 h-4 accent-emerald-500 rounded"
                    />
                    <div>
                      <span className="text-sm font-extrabold text-text-main block">Archive (-a)</span>
                      <span className="text-xs font-normal text-text-muted">Preserve permissions</span>
                    </div>
                  </label>

                  <div className="p-2.5 bg-bg-panel border border-border-main rounded-xl flex items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-normal text-text-muted block">Max Retries</span>
                      <span className="text-xs font-normal text-text-muted">Auto-retry count</span>
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      disabled={!hasAnyRemoteSsh}
                      value={rsyncMaxRetries}
                      onChange={(e) => setRsyncMaxRetries(Math.max(1, Math.min(10, parseInt(e.target.value, 10) || 1)))}
                      className="w-16 px-2.5 py-1 bg-bg-input border border-border-main rounded-lg text-text-main font-mono text-sm font-extrabold text-center focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* 7. Source & Destination Commands (Optional) - transx preCmd / postCmd */}
              <div className={`p-4 sm:p-5 bg-bg-input/50 border border-border-main rounded-xl space-y-3 transition ${!hasAnyRemoteSsh ? 'opacity-50' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={!hasAnyRemoteSsh}
                    onClick={() => hasAnyRemoteSsh && setShowCommandsSection(prev => !prev)}
                    className={`flex items-center gap-2 text-left group ${hasAnyRemoteSsh ? 'cursor-pointer' : 'cursor-not-allowed'}`}
                  >
                    <Terminal className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span className="text-sm font-extrabold text-text-main group-hover:text-emerald-500 transition">
                      Symmetric 4-Stage Commands (Optional)
                    </span>
                    <span className="text-xs font-normal text-text-muted">
                      {hasAnyRemoteSsh
                        ? '(source.preCmd -> destination.preCmd -> Transfer -> source.postCmd -> destination.postCmd)'
                        : '(Disabled: Object Storage does not support remote shell command execution)'}
                    </span>
                    {hasAnyRemoteSsh && (
                      showCommandsSection ? (
                        <ChevronUp className="w-4 h-4 text-text-muted" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-text-muted" />
                      )
                    )}
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleApplyAimxPreset}
                      className="px-2.5 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold rounded-lg transition cursor-pointer flex items-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>+ Preset: AIMX (Ollama + Kotaemon)</span>
                    </button>
                    <button
                      type="button"
                      disabled={!hasAnyRemoteSsh}
                      onClick={handleApplyMysqlCmdPreset}
                      className="px-2.5 py-1 bg-teal-500/15 hover:bg-teal-500/25 disabled:opacity-40 disabled:cursor-not-allowed border border-teal-500/40 text-teal-600 dark:text-teal-400 text-xs font-extrabold rounded-lg transition cursor-pointer"
                    >
                      + Preset: MySQL Dump &amp; Restore
                    </button>
                    {(sourcePreCmd || destinationPreCmd || sourcePostCmd || destinationPostCmd) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSourcePreCmd('');
                          setDestinationPreCmd('');
                          setSourcePostCmd('');
                          setDestinationPostCmd('');
                        }}
                        className="px-2 py-1 bg-bg-panel hover:bg-red-500/10 border border-border-main text-text-muted hover:text-red-400 text-xs font-bold rounded-lg transition cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {showCommandsSection && hasAnyRemoteSsh && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-border-main/40">
                    <div className={`space-y-1.5 ${!isSourceRemoteSsh ? 'opacity-50' : ''}`}>
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-normal text-text-muted">
                          1. Source Pre-Command (Quiesce Before Transfer)
                        </label>
                        <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {isSourceRemoteSsh ? 'source.preCmd' : 'source.preCmd (SSH Only)'}
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        disabled={!isSourceRemoteSsh}
                        value={sourcePreCmd}
                        onChange={(e) => setSourcePreCmd(e.target.value)}
                        placeholder={isSourceRemoteSsh ? 'e.g., cd /opt/aimx/ai-service && sudo docker compose stop && sync' : 'Disabled: Source is Object Storage (SSH endpoint required)'}
                        className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono text-xs font-extrabold focus:outline-none focus:border-emerald-500 resize-y disabled:cursor-not-allowed"
                      />
                      <p className="text-xs text-text-muted">
                        Runs first on Source SSH to pause containers or flush writes before transfer.
                      </p>
                    </div>

                    <div className={`space-y-1.5 ${!isTargetRemoteSsh ? 'opacity-50' : ''}`}>
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-normal text-text-muted">
                          2. Destination Pre-Command (Prepare Target)
                        </label>
                        <span className="text-xs font-mono font-bold text-teal-600 dark:text-teal-400">
                          {isTargetRemoteSsh ? 'destination.preCmd' : 'destination.preCmd (SSH Only)'}
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        disabled={!isTargetRemoteSsh}
                        value={destinationPreCmd}
                        onChange={(e) => setDestinationPreCmd(e.target.value)}
                        placeholder={isTargetRemoteSsh ? 'e.g., sudo mkdir -p /opt/aimx/ai-service && sudo chown -R $USER:$USER /opt/aimx/ai-service' : 'Disabled: Destination is Object Storage (SSH endpoint required)'}
                        className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono text-xs font-extrabold focus:outline-none focus:border-teal-500 resize-y disabled:cursor-not-allowed"
                      />
                      <p className="text-xs text-text-muted">
                        Runs on Destination SSH before transfer to create target directories and set permissions.
                      </p>
                    </div>

                    <div className={`space-y-1.5 ${!isSourceRemoteSsh ? 'opacity-50' : ''}`}>
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-normal text-text-muted">
                          3. Source Post-Command (Resume / Failure Recovery)
                        </label>
                        <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {isSourceRemoteSsh ? 'source.postCmd' : 'source.postCmd (SSH Only)'}
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        disabled={!isSourceRemoteSsh}
                        value={sourcePostCmd}
                        onChange={(e) => setSourcePostCmd(e.target.value)}
                        placeholder={isSourceRemoteSsh ? 'e.g., cd /opt/aimx/ai-service && sudo docker compose up -d' : 'Disabled: Source is Object Storage (SSH endpoint required)'}
                        className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono text-xs font-extrabold focus:outline-none focus:border-emerald-500 resize-y disabled:cursor-not-allowed"
                      />
                      <p className="text-xs text-text-muted">
                        Runs immediately after transfer (and automatically on Stage 2/3 failure) to resume Source workloads.
                      </p>
                    </div>

                    <div className={`space-y-1.5 ${!isTargetRemoteSsh ? 'opacity-50' : ''}`}>
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-normal text-text-muted">
                          4. Destination Post-Command (Start Target Service)
                        </label>
                        <span className="text-xs font-mono font-bold text-teal-600 dark:text-teal-400">
                          {isTargetRemoteSsh ? 'destination.postCmd' : 'destination.postCmd (SSH Only)'}
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        disabled={!isTargetRemoteSsh}
                        value={destinationPostCmd}
                        onChange={(e) => setDestinationPostCmd(e.target.value)}
                        placeholder={isTargetRemoteSsh ? 'e.g., cd /opt/aimx/ai-service && sudo docker compose up -d' : 'Disabled: Destination is Object Storage (SSH endpoint required)'}
                        className="w-full px-3.5 py-2 bg-bg-panel border border-border-main rounded-xl text-text-main font-mono text-xs font-extrabold focus:outline-none focus:border-teal-500 resize-y disabled:cursor-not-allowed"
                      />
                      <p className="text-xs text-text-muted">
                        Runs on Destination SSH after transfer completes (e.g., Docker Compose startup and GPU model warmup).
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Field Encryption Status Warning Box */}
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center justify-between font-mono text-sm">
                <div className="flex items-center space-x-2.5">
                  <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-extrabold text-emerald-400 block text-sm">Source Credential Field Encryption Active</span>
                    <span className="text-text-muted text-xs">RSA-OAEP-256 / AES-256-GCM encrypted in transit with server-issued one-time key.</span>
                  </div>
                </div>
                <span className="px-3 py-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 rounded-full font-bold text-xs">
                  RSA-OAEP
                </span>
              </div>

            </div>

            {/* Execute Data Migration Button & Prefer respond-async Toggle */}
            <div className="border-t border-border-main/40 pt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 font-sans">
              {/* Left Side: Prefer respond-async Toggle */}
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-text-main p-2 px-3.5 bg-bg-panel/60 hover:bg-bg-input border border-border-main/40 rounded-xl shrink-0 transition">
                <Zap className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="font-mono">Prefer: respond-async</span>
                <input
                  type="checkbox"
                  checked={preferAsync}
                  onChange={(e) => setPreferAsync(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 cursor-pointer rounded ml-1"
                />
              </label>

              {/* Right Side: Cancel & Launch Migration Buttons */}
              <div className="flex items-center justify-end space-x-3 shrink-0">
                <button
                  onClick={() => setShowLaunchModal(false)}
                  className="px-5 py-2.5 bg-bg-input hover:bg-bg-main border border-border-main text-text-main font-bold text-sm rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmLaunchDataMigration}
                  disabled={isEncryptingAndLaunching}
                  className="px-6 py-2.5 bg-gradient-to-r from-teal-400 via-emerald-400 to-emerald-500 hover:from-teal-500 hover:to-emerald-600 disabled:opacity-40 text-slate-950 font-extrabold text-sm rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center space-x-2 cursor-pointer"
                >
                  {isEncryptingAndLaunching ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                      <span>Encrypting &amp; Executing...</span>
                    </>
                  ) : (
                    <>
                      <Shield className="w-4 h-4 text-slate-950" />
                      <span>Encrypt &amp; Execute Data Migration</span>
                    </>
                  )}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Register New Credential Profile Modal */}
      {isRegisterCredModalOpen && (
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
                onClick={() => setIsRegisterCredModalOpen(false)}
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
                  onChange={(e) => setCredProfileName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-bg-input border border-border-main rounded-xl text-text-main font-mono focus:outline-none focus:border-emerald-500 font-bold"
                />
              </div>

              {/* Reusable Modular CSP Credential Form Component */}
              <CspCredentialForm
                csp={credCsp}
                onCspChange={handleModalCspChange}
                region={credRegion}
                onRegionChange={setCredRegion}
                accessKey={credAccessKey}
                onAccessKeyChange={setCredAccessKey}
                secretKey={credSecretKey}
                onSecretKeyChange={setCredSecretKey}
                tenantId={credTenantId}
                onTenantIdChange={setCredTenantId}
                subscriptionId={credSubscriptionId}
                onSubscriptionIdChange={setCredSubscriptionId}
              />
            </div>

            <div className="border-t border-border-main/40 pt-4 flex items-center justify-end space-x-3">
              <button
                type="button"
                onClick={() => setIsRegisterCredModalOpen(false)}
                className="px-5 py-2.5 bg-bg-input hover:bg-bg-main border border-border-main text-text-main font-bold rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!credAccessKey) {
                    alert('Please enter Access Key / Client Email.');
                    return;
                  }
                  const newProfile = {
                    id: `cred-${Date.now()}`,
                    name: credProfileName || `cred-profile-${savedCredProfiles.length + 1}`,
                    csp: credCsp,
                    region: credRegion || 'ap-northeast-2',
                    accessKey: credAccessKey,
                    secretKey: credSecretKey,
                    tenantId: credTenantId,
                    subscriptionId: credSubscriptionId
                  };
                  setSavedCredProfiles(prev => [newProfile, ...prev]);
                  handleCspChange(newProfile.csp);
                  setDataRegion(newProfile.region);
                  setDataAccessKeyId(newProfile.accessKey);
                  setDataSecretAccessKey(newProfile.secretKey || '');
                  setDataTenantId(newProfile.tenantId || '');
                  setDataSubscriptionId(newProfile.subscriptionId || '');
                  setIsRegisterCredModalOpen(false);
                }}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center space-x-2 cursor-pointer"
              >
                <Key className="w-4 h-4" />
                <span>Save &amp; Select Profile</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Record Confirmation Modal with Text Pattern Matching */}
      {deleteModalJob && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
          <div className="glass-panel p-6 rounded-2xl w-full max-w-md border border-border-main animate-scale-up space-y-4">
            <div className="flex justify-between items-center border-b border-border-main/20 pb-3">
              <h3 className="text-base font-bold text-text-main flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-500" />
                <span>Delete Data Migration Record</span>
              </h3>
              <button
                onClick={() => { setDeleteModalJob(null); setDeleteConfirmText(''); }}
                className="text-text-muted hover:text-text-main transition p-1 hover:bg-bg-input rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <p className="text-xs text-text-muted leading-relaxed">
                Are you sure you want to remove the data migration record for <strong className="text-text-main">"{deleteModalJob.reqId}"</strong> (<span className="font-mono text-emerald-400">{deleteModalJob.sourceBucket} ➔ {deleteModalJob.targetStorage}</span>) from the Queue?
              </p>
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-400 font-mono">
                ⚠️ Note: This action only removes the UI queue request record. Transferred data objects in cloud storage will NOT be deleted.
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="block text-xs font-bold text-text-muted">
                  To confirm deletion, type <span className="font-mono bg-bg-panel px-1.5 py-0.5 rounded border border-border-main/60 text-emerald-400 select-all">{deleteModalJob.reqId}</span> below:
                </label>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder={`Type "${deleteModalJob.reqId}" to confirm`}
                  className="w-full bg-bg-input border border-border-main text-text-main rounded-xl px-4 py-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-red-500 font-bold font-mono"
                  autoFocus
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  onClick={() => { setDeleteModalJob(null); setDeleteConfirmText(''); }}
                  className="px-4 py-2 bg-bg-panel border border-border-main text-text-main rounded-xl text-xs font-semibold hover:bg-bg-input transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmDeleteDataRecord}
                  disabled={deleteConfirmText !== deleteModalJob.reqId}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                    deleteConfirmText !== deleteModalJob.reqId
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
      )}

    </div>
  );
};
