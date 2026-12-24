import { create, StateCreator } from 'zustand';
import { persist } from 'zustand/middleware';
import { OnpremInfra, OnpremModelEnvelope, RecommendedInfra, CloudModelEnvelope, CloudProperty, SubRequestItem, SubRequestSummary, DataHookOutputs, TargetNlb, RequestDetailsResult } from '../types/migration';
import { extractErrorMessage, JsonRecord } from '../types/beetleApi';
import { honeybeeApi, artifactApi, SaveArtifactOptions, beetleApi, tumblebugApi, pickPreferredKoreaRegion } from '../api/client';
import { isBuiltInSampleModel } from '../utils/modelFormat';
import sampleGpuData from '../data/sampleSourceGpuInfra.json';
import {
  SAMPLE_15_NODE_MODEL,
  SAMPLE_9_NODE_TESTBED_MODEL,
  SAMPLE_MIGRATION_TESTBED_INFRA,
  SAMPLE_MIGRATION_TESTBED_MODEL,
  SAMPLE_MIGRATION_TESTBED_CLOUD_MODEL,
  SAMPLE_AI_STACK_TESTBED_CLOUD_MODEL,
} from '../data/sample15NodeInfra';

const LOCAL_SAMPLE_SOURCE_GROUP_IDS = new Set(['sg-sample', 'sg-sample-mig-testbed']);

function isLocalSourceGroupId(id: string): boolean {
  return LOCAL_SAMPLE_SOURCE_GROUP_IDS.has(id) || id.startsWith('sg-demo-');
}

// ----------------------------------------------------------------------------
// HIGH QUALITY DEMO / SOURCE INFRA MODEL DATA
// Cloned exactly from: cmd/test-cli/infra-with-nlb/testconf/recommendation-request.json
// ----------------------------------------------------------------------------
export const DEMO_SOURCE_INFRA: OnpremInfra = {
  network: {
    ipv4Networks: {
      defaultGateways: [
        {
          interfaceName: "ens5",
          ip: "10.0.1.1",
          machineId: "ec268ed7-821e-9d73-e79f-961262161624"
        },
        {
          interfaceName: "ens5",
          ip: "10.0.1.1",
          machineId: "ec2d32b5-98fb-5a96-7913-d3db1ec18932"
        },
        {
          interfaceName: "ens5",
          ip: "10.0.1.1",
          machineId: "ec288dd0-c6fa-8a49-2f60-bc898311febf"
        }
      ],
      cidrBlocks: []
    },
    ipv6Networks: {}
  },
  nodes: [
    {
      cpu: {
        architecture: "x86_64",
        cores: 1,
        cpus: 1,
        maxSpeed: 2.499,
        model: "Intel(R) Xeon(R) Platinum 8259CL CPU @ 2.50GHz",
        threads: 2,
        vendor: "GenuineIntel"
      },
      firewallTable: [
        { action: "allow", direction: "inbound", dstCIDR: "0.0.0.0/0", dstPorts: "22", protocol: "tcp", srcCIDR: "0.0.0.0/0", srcPorts: "*" },
        { action: "allow", direction: "inbound", dstCIDR: "0.0.0.0/0", dstPorts: "9999", protocol: "tcp", srcCIDR: "0.0.0.0/0", srcPorts: "*" },
        { action: "allow", direction: "inbound", dstCIDR: "0.0.0.0/0", dstPorts: "*", protocol: "*", srcCIDR: "10.0.0.0/16", srcPorts: "*" },
        { action: "allow", direction: "outbound", dstCIDR: "0.0.0.0/0", dstPorts: "*", protocol: "*", srcCIDR: "0.0.0.0/0", srcPorts: "*" }
      ],
      hostname: "ip-10-0-1-30",
      interfaces: [
        { name: "lo", state: "up", mtu: 65536, ipv4CidrBlocks: ["127.0.0.1/8"], ipv6CidrBlocks: ["::1/128"] },
        { name: "ens5", state: "up", macAddress: "02:6f:de:fc:71:b1", mtu: 9001, ipv4CidrBlocks: ["10.0.1.30/24"], ipv6CidrBlocks: ["fe80::6f:deff:fefc:71b1/64"] }
      ],
      machineId: "ec268ed7-821e-9d73-e79f-961262161624",
      memory: { available: 1, totalSize: 2, type: "DDR4" },
      os: { id: "ubuntu", idLike: "debian", name: "Ubuntu", prettyName: "Ubuntu 22.04.3 LTS", version: "22.04.3 LTS (Jammy Jellyfish)", versionCodename: "jammy", versionId: "22.04" },
      rootDisk: { label: "", totalSize: 8, type: "SSD" },
      routingTable: [
        { destination: "0.0.0.0/0", gateway: "10.0.1.1", interface: "ens5", linkState: "up", metric: 100, protocol: "kernel", scope: "universe" },
        { destination: "10.0.1.0/24", gateway: "10.0.1.1", interface: "ens5", linkState: "up", metric: 100, protocol: "kernel", scope: "universe" }
      ]
    },
    {
      cpu: {
        architecture: "x86_64",
        cores: 2,
        cpus: 1,
        maxSpeed: 2.499,
        model: "Intel(R) Xeon(R) Platinum 8175M CPU @ 2.50GHz",
        threads: 4,
        vendor: "GenuineIntel"
      },
      firewallTable: [
        { action: "allow", direction: "inbound", dstCIDR: "0.0.0.0/0", dstPorts: "22", protocol: "tcp", srcCIDR: "0.0.0.0/0", srcPorts: "*" },
        { action: "allow", direction: "inbound", dstCIDR: "0.0.0.0/0", dstPorts: "8086", protocol: "tcp", srcCIDR: "10.0.0.0/16", srcPorts: "*" },
        { action: "allow", direction: "inbound", dstCIDR: "0.0.0.0/0", dstPorts: "*", protocol: "*", srcCIDR: "10.0.0.0/16", srcPorts: "*" },
        { action: "allow", direction: "outbound", dstCIDR: "0.0.0.0/0", dstPorts: "*", protocol: "*", srcCIDR: "0.0.0.0/0", srcPorts: "*" }
      ],
      hostname: "ip-10-0-1-221",
      interfaces: [
        { name: "lo", state: "up", mtu: 65536, ipv4CidrBlocks: ["127.0.0.1/8"], ipv6CidrBlocks: ["::1/128"] },
        { name: "ens5", state: "up", macAddress: "02:08:96:7d:f4:17", mtu: 9001, ipv4CidrBlocks: ["10.0.1.221/24"], ipv6CidrBlocks: ["fe80::8:96ff:fe7d:f417/64"] }
      ],
      machineId: "ec2d32b5-98fb-5a96-7913-d3db1ec18932",
      memory: { available: 15, totalSize: 16, type: "DDR4" },
      os: { id: "ubuntu", idLike: "debian", name: "Ubuntu", prettyName: "Ubuntu 22.04.3 LTS", version: "22.04.3 LTS (Jammy Jellyfish)", versionCodename: "jammy", versionId: "22.04" },
      rootDisk: { label: "", totalSize: 30, type: "SSD" },
      routingTable: [
        { destination: "0.0.0.0/0", gateway: "10.0.1.1", interface: "ens5", linkState: "up", metric: 100, protocol: "kernel", scope: "universe" },
        { destination: "10.0.1.0/24", gateway: "10.0.1.1", interface: "ens5", linkState: "up", metric: 100, protocol: "kernel", scope: "universe" }
      ]
    },
    {
      cpu: {
        architecture: "x86_64",
        cores: 2,
        cpus: 1,
        maxSpeed: 2.499,
        model: "Intel(R) Xeon(R) Platinum 8259CL CPU @ 2.50GHz",
        threads: 4,
        vendor: "GenuineIntel"
      },
      firewallTable: [
        { action: "allow", direction: "inbound", dstCIDR: "0.0.0.0/0", dstPorts: "22", protocol: "tcp", srcCIDR: "0.0.0.0/0", srcPorts: "*" },
        { action: "allow", direction: "inbound", dstCIDR: "0.0.0.0/0", dstPorts: "8086", protocol: "tcp", srcCIDR: "10.0.0.0/16", srcPorts: "*" },
        { action: "allow", direction: "inbound", dstCIDR: "0.0.0.0/0", dstPorts: "*", protocol: "*", srcCIDR: "10.0.0.0/16", srcPorts: "*" },
        { action: "allow", direction: "outbound", dstCIDR: "0.0.0.0/0", dstPorts: "*", protocol: "*", srcCIDR: "0.0.0.0/0", srcPorts: "*" }
      ],
      hostname: "ip-10-0-1-138",
      interfaces: [
        { name: "lo", state: "up", mtu: 65536, ipv4CidrBlocks: ["127.0.0.1/8"], ipv6CidrBlocks: ["::1/128"] },
        { name: "ens5", state: "up", macAddress: "02:bf:6e:6c:6e:31", mtu: 9001, ipv4CidrBlocks: ["10.0.1.138/24"], ipv6CidrBlocks: ["fe80::bf:6eff:fe6c:6e31/64"] }
      ],
      machineId: "ec288dd0-c6fa-8a49-2f60-bc898311febf",
      memory: { available: 7, totalSize: 8, type: "DDR4" },
      os: { id: "ubuntu", idLike: "debian", name: "Ubuntu", prettyName: "Ubuntu 22.04.3 LTS", version: "22.04.3 LTS (Jammy Jellyfish)", versionCodename: "jammy", versionId: "22.04" },
      rootDisk: { label: "", totalSize: 30, type: "SSD" },
      routingTable: [
        { destination: "0.0.0.0/0", gateway: "10.0.1.1", interface: "ens5", linkState: "up", metric: 100, protocol: "kernel", scope: "universe" },
        { destination: "10.0.1.0/24", gateway: "10.0.1.1", interface: "ens5", linkState: "up", metric: 100, protocol: "kernel", scope: "universe" }
      ]
    }
  ],
  nlbs: [
    {
      hostMachineId: "ec268ed7-821e-9d73-e79f-961262161624",
      software: "haproxy",
      listener: { bindAddress: "*", port: 9999, protocol: "tcp" },
      backend: {
        name: "influxdb_back",
        balance: "roundrobin",
        protocol: "tcp",
        servers: [
          { name: "influx1", ip: "10.0.1.221", port: 8086 },
          { name: "influx2", ip: "10.0.1.138", port: 8086 }
        ]
      },
      healthCheck: { enabled: true, interval: 10, timeout: 10, threshold: 3 }
    }
  ]
};

export const DEFAULT_GPU_SOURCE_MODEL: OnpremModelEnvelope = {
  id: 'sample-source-gpu-infra-1',
  name: '[Sample] ai-gpu-cluster-multi-vendor',
  description: 'AI/LLM cluster with heterogeneous GPUs (2x A100 80GB, 1x T4, 1x MI350, 1x L4)',
  onpremiseInfraModel: sampleGpuData.sourceInfra as unknown as OnpremInfra,
  version: '1.0',
  stage: 'source',
  category: 'infra',
  schemaType: 'OnpremInfra',
  lineage: { sourceModelId: 'sample-source-gpu-infra-1' },
  updatedTime: new Date().toISOString()
};

export const DEFAULT_FALLBACK_SOURCE_MODEL: OnpremModelEnvelope = {
  id: 'sample-source-infra-1',
  name: '[Sample] web-haproxy-influxdb',
  description: '1 HAProxy/App node + 2 InfluxDB nodes with NLB (sample)',
  onpremiseInfraModel: DEMO_SOURCE_INFRA,
  version: '1.0',
  stage: 'source',
  category: 'infra',
  schemaType: 'OnpremInfra',
  lineage: { sourceModelId: 'sample-source-infra-1' },
  updatedTime: new Date().toISOString()
};

export interface RecommendationProgressState {
  reqId: string;
  status: string;
  totalNodes: number;
  targetCount: number;
  startedAtMs: number;
  subRequestSummary?: SubRequestSummary;
  lastAction?: string;
}

export type TabType = 'infra' | 'storage' | 'data' | 'credential' | 'overview' | 'testing' | 'source' | 'refine' | 'design' | 'migrate' | 'operations';

interface MigrationState {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  themeMode: 'dark' | 'light';
  toggleTheme: () => void;

  // Page 1: Source Center State
  sourceGroups: Array<{ id: string; name: string; description?: string; [key: string]: unknown }>;
  activeSgId: string;
  connections: JsonRecord[];
  isLoadingSource: boolean;
  refinedSourceInfra: OnpremInfra | null;
  savedSourceModels: OnpremModelEnvelope[];
  selectedSourceModel: OnpremModelEnvelope | null;
  unsavedSourceDraft: OnpremModelEnvelope | null;
  unsavedPlanningDraft: OnpremModelEnvelope | null;
  
  fetchSourceGroups: () => Promise<void>;
  createSourceGroup: (name: string, description: string) => Promise<string>;
  deleteSourceGroup: (sgId: string) => Promise<void>;
  refreshSourceGroup: (sgId: string) => Promise<void>;
  registerConnection: (serverData: {
    name: string;
    ip: string;
    port: number;
    user: string;
    password?: string;
    privateKey?: string;
    description?: string;
  }) => Promise<void>;
  fetchRefinedInfra: (connId: string) => Promise<void>;
  fetchRefinedInfraByGroup: (sgId: string) => Promise<void>;
  fetchSavedSourceModels: (force?: boolean) => Promise<void>;
  selectSourceModel: (model: OnpremModelEnvelope | null) => void;
  setUnsavedSourceDraft: (draft: OnpremModelEnvelope | null) => void;
  setUnsavedPlanningDraft: (draft: OnpremModelEnvelope | null) => void;
  saveSourceModel: (name: string, description: string, version: string, infra: OnpremInfra, options?: SaveArtifactOptions) => Promise<OnpremModelEnvelope>;
  updateSourceModel: (id: string, name: string, description: string, version: string, infra: OnpremInfra, options?: SaveArtifactOptions) => Promise<OnpremModelEnvelope>;
  deleteSourceModel: (id: string) => Promise<void>;

  // Page 2: Target Cloud Optimizer State
  desiredCsp: string;
  desiredRegion: string;
  targetPairs: CloudProperty[];
  recommendationMode: 'multi' | 'single';
  cachedMultiCandidates: RecommendedInfra[] | null;
  cachedMultiPairs: CloudProperty[] | null;
  recommendationLimit: number;
  minMatchRate: number;
  recommendationCandidates: RecommendedInfra[];
  selectedCandidateIndex: number;
  editedCandidate: RecommendedInfra | null;
  savedCloudModels: CloudModelEnvelope[];
  selectedCloudModel: CloudModelEnvelope | null;
  hasUnsavedCloudChanges: boolean;
  isRecommending: boolean;
  recommendationProgress: RecommendationProgressState | null;
  recommendationError: string | null;
  tumblebugProviders: string[];
  tumblebugRegions: { id: string; name: string }[];
  
  setDesiredCsp: (csp: string) => Promise<void>;
  setDesiredRegion: (region: string) => void;
  setHasUnsavedCloudChanges: (hasUnsaved: boolean) => void;
  clearRecommendationError: () => void;
  setTargetPairs: (pairs: CloudProperty[]) => void;
  setRecommendationMode: (mode: 'multi' | 'single') => void;
  setCachedMultiCandidates: (candidates: RecommendedInfra[] | null) => void;
  setCachedMultiPairs: (pairs: CloudProperty[] | null) => void;
  setRecommendationLimit: (limit: number) => void;
  setMinMatchRate: (rate: number) => void;
  addTargetPair: (csp?: string, region?: string) => void;
  removeTargetPair: (index: number) => void;
  updateTargetPair: (index: number, csp: string, region: string) => void;
  triggerRecommendation: (sourceInfra: OnpremInfra) => Promise<void>;
  selectCandidate: (index: number) => void;
  updateEditedCandidate: (updated: RecommendedInfra) => void;
  fetchSavedCloudModels: (force?: boolean) => Promise<void>;
  selectCloudModel: (model: CloudModelEnvelope | null) => void;
  saveCloudModel: (name: string, description: string, version: string, cloudInfra: RecommendedInfra) => Promise<CloudModelEnvelope>;
  updateCloudModel: (id: string, name: string, description: string, version: string, cloudInfra: RecommendedInfra) => Promise<CloudModelEnvelope>;
  deleteCloudModel: (id: string) => Promise<void>;
  clearCustomCloudModels: () => Promise<number>;
  fetchTumblebugProviders: () => Promise<void>;
  fetchTumblebugRegions: (providerName: string) => Promise<void>;

  // Page 3: Migration Execution State & Job History (Persisted across tab navigation)
  jobs: MigrationJob[];
  activeJobId: string;
  namespaceId: string;
  nameSeed: string;
  isDeploying: boolean;
  activeDeploymentId: string;
  activeDeploymentReqId: string;
  deploymentStatus: RequestDetailsResult | { status: string; error?: string } | null;
  liveReportHtml: string;
  targetOverviewInfraId: string;
  setTargetOverviewInfraId: (id: string) => void;
  
  // Page 5: Infrastructure Deletion Request Tracking (Persisted across tab navigation)
  deletingInfrasMap: Record<string, { reqId: string; status: string }>;
  startInfraTeardown: (infraId: string, reqId: string) => void;
  removeInfraTeardown: (infraId: string) => void;
  pollInfraTeardownStatus: (nsId: string, infraId: string, reqId: string) => Promise<{ completed: boolean; success: boolean; error?: string }>;

  // Object Storage Deletion Request Tracking (Persisted across tab navigation)
  deletingStoragesMap: Record<string, { reqId: string; status: string }>;
  startStorageTeardown: (storageId: string, reqId: string) => void;
  removeStorageTeardown: (storageId: string) => void;
  pollStorageTeardownStatus: (nsId: string, storageId: string, reqId: string) => Promise<{ completed: boolean; success: boolean; error?: string }>;

  // Object Storage Jobs Queue (Persisted across tab navigation)
  objectStorageJobs: ObjectStorageJobCard[];
  activeObjectStorageJobId: string;
  setObjectStorageJobs: (jobs: ObjectStorageJobCard[] | ((prev: ObjectStorageJobCard[]) => ObjectStorageJobCard[])) => void;
  addObjectStorageJob: (job: ObjectStorageJobCard) => void;
  removeObjectStorageJob: (id: string) => void;
  setActiveObjectStorageJobId: (id: string) => void;

  // Data Migration Jobs Queue (Persisted across tab navigation)
  dataJobs: DataMigrationJob[];
  activeDataJobId: string;
  setDataJobs: (jobs: DataMigrationJob[] | ((prev: DataMigrationJob[]) => DataMigrationJob[])) => void;
  addDataJob: (job: DataMigrationJob) => void;
  removeDataJob: (id: string) => void;
  setActiveDataJobId: (id: string) => void;

  setJobs: (jobs: MigrationJob[] | ((prev: MigrationJob[]) => MigrationJob[])) => void;
  setActiveJobId: (id: string) => void;
  addJob: (job: MigrationJob) => void;
  removeJob: (id: string) => void;
  setNamespaceId: (nsId: string) => void;
  setNameSeed: (seed: string) => void;
  startMigration: (cloudModel: RecommendedInfra) => Promise<void>;
  fetchDeploymentStatus: () => Promise<void>;
  fetchMigrationReport: () => Promise<void>;
}

export interface MigrationJob {
  id: string;
  reqId: string;
  infraId: string;
  nsId: string;
  nameSeed: string;
  csp: string;
  region: string;
  status: 'Handling' | 'Success' | 'Failed';
  startTime: string;
  createdAtMs?: number;
  elapsedSeconds: number;
  nodeGroupsCount: number;
  totalVms: number;
  logs: string[];
  vms?: { publicIp: string; privateIp: string; specId: string; name: string; status?: string; systemMessage?: string }[];
  error?: string;
  isSample?: boolean;
  targetNlbList?: TargetNlb[];
  nlbReqId?: string;
  nlbStatus?: 'Idle' | 'Provisioning' | 'Success' | 'Failed';
  nlbHealth?: { healthy: boolean; status: string; checkedAt: string };
  tumblebugSource?: string;
  subRequestSummary?: SubRequestSummary;
  subRequests?: SubRequestItem[];
}

export interface ObjectStorageJobCard {
  id: string;
  reqId: string;
  name: string;
  csp: string;
  region: string;
  status: 'Handling' | 'Success' | 'Failed';
  startTime: string;
  createdAtMs?: number;
  elapsedSeconds: number;
  buckets: {
    name: string;
    targetClass: string;
    cors: string;
    versioning: string;
  }[];
  logs: string[];
  isSample?: boolean;
  error?: string;
}

export interface DataMigrationJob {
  id: string;
  reqId: string;
  nsId: string;
  csp: string;
  region: string;
  sourceBucket: string;
  targetStorage: string;
  encryptionKeyId: string;
  strategy: string;
  status: 'Handling' | 'Success' | 'Failed';
  startTime: string;
  createdAtMs?: number;
  elapsedSeconds: number;
  logs: string[];
  isSample?: boolean;
  sourcePreCmd?: string;
  destinationPreCmd?: string;
  sourcePostCmd?: string;
  destinationPostCmd?: string;
  hookOutputs?: DataHookOutputs;
  sourceRecovered?: boolean;
  effectiveStrategy?: string;
  bytesTransferred?: number;
  filesTransferred?: number;
  includeFilter?: string;
  excludeFilter?: string;
}

export function calculateJobElapsedSeconds(job: { startTime?: string; elapsedSeconds: number; createdAtMs?: number }): number {
  if (job.createdAtMs && typeof job.createdAtMs === 'number' && !isNaN(job.createdAtMs)) {
    return Math.max(0, Math.floor((Date.now() - job.createdAtMs) / 1000));
  }
  if (job.startTime) {
    const parsed = new Date(job.startTime).getTime();
    if (!isNaN(parsed)) {
      return Math.max(0, Math.floor((Date.now() - parsed) / 1000));
    }
    // Handle time-only strings including AM/PM and Korean locale designations
    const timeMatch = job.startTime.match(/(\d{1,2}):(\d{1,2}):(\d{1,2})/);
    if (timeMatch) {
      let hours = parseInt(timeMatch[1], 10);
      const minutes = parseInt(timeMatch[2], 10);
      const seconds = parseInt(timeMatch[3], 10);
      const isPm = job.startTime.includes('PM') || job.startTime.includes('오후');
      const isAm = job.startTime.includes('AM') || job.startTime.includes('오전');
      if (isPm && hours < 12) hours += 12;
      if (isAm && hours === 12) hours = 0;

      const now = new Date();
      const dateObj = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, seconds);
      const diffSec = Math.floor((Date.now() - dateObj.getTime()) / 1000);
      if (!isNaN(diffSec) && diffSec >= 0) {
        return diffSec;
      }
    }
  }
  // Fallback to incrementing previous elapsed seconds so timer never freezes at 0
  return (job.elapsedSeconds || 0) + 1;
}

// Deduplicate concurrent/StrictMode mounts of artifact list fetches across tabs.
const ARTIFACT_FETCH_DEDUP_MS = 2000;
let sourceModelsInFlight: Promise<void> | null = null;
let lastSourceModelsFetchAt = 0;
let cloudModelsInFlight: Promise<void> | null = null;
let lastCloudModelsFetchAt = 0;

const storeInitializer: StateCreator<MigrationState> = (set, get) => ({
  activeTab: 'source',
  setActiveTab: (tab) => set({ activeTab: tab }),
  themeMode: 'light',
  toggleTheme: () => {
    const nextTheme = get().themeMode === 'dark' ? 'light' : 'dark';
    set({ themeMode: nextTheme });
    const root = window.document.documentElement;
    if (nextTheme === 'light') {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
  },

  // --------------------------------------------------------------------------
  // Page 1: Source Infrastructures - Offline demo data aligned with Honeybee API schema
  // --------------------------------------------------------------------------
  sourceGroups: [],
  activeSgId: '',
  connections: [],
  isLoadingSource: false,
  refinedSourceInfra: SAMPLE_MIGRATION_TESTBED_INFRA,
  savedSourceModels: [SAMPLE_MIGRATION_TESTBED_MODEL, SAMPLE_9_NODE_TESTBED_MODEL, SAMPLE_15_NODE_MODEL],
  selectedSourceModel: SAMPLE_MIGRATION_TESTBED_MODEL,
  unsavedSourceDraft: null,
  unsavedPlanningDraft: null,
  tumblebugProviders: [
    'aws', 'azure', 'gcp', 'alibaba', 'tencent',
    'ibm', 'ncp', 'nhn', 'kt', 'openstack'
  ],
  tumblebugRegions: [
    { id: 'ap-northeast-2', name: 'Seoul' },
    { id: 'us-east-1', name: 'N. Virginia' },
    { id: 'us-west-2', name: 'Oregon' },
    { id: 'eu-west-1', name: 'Ireland' }
  ],

  fetchSourceGroups: async () => {
    try {
      const response = await honeybeeApi.getSourceGroups();
      // ListSourceGroupRes: { source_group: [], connection_info_status_count: {} }
      const rawList = response?.source_group || (Array.isArray(response) ? response : []);
      const remoteList = Array.isArray(rawList) ? rawList : [];
      const current = get();
      const localGroups = current.sourceGroups.filter((g) => isLocalSourceGroupId(g.id));
      const mergedGroups = [
        ...localGroups,
        ...remoteList.filter((g) => !isLocalSourceGroupId(g.id)),
      ];
      const keepActive = Boolean(
        current.activeSgId && mergedGroups.some((g) => g.id === current.activeSgId)
      );
      set({
        sourceGroups: mergedGroups,
        activeSgId: keepActive ? current.activeSgId : '',
        connections: keepActive ? current.connections : [],
      });
    } catch {
      // Keep loaded local/sample groups when Honeybee is unreachable
      const current = get();
      const localGroups = current.sourceGroups.filter((g) => isLocalSourceGroupId(g.id));
      const keepActive = Boolean(
        current.activeSgId && localGroups.some((g) => g.id === current.activeSgId)
      );
      set({
        sourceGroups: localGroups,
        activeSgId: keepActive ? current.activeSgId : '',
        connections: keepActive ? current.connections : [],
      });
    }
  },

  createSourceGroup: async (name, description) => {
    try {
      const result = await honeybeeApi.createSourceGroup(name, description);
      const newId = result?.id || `sg-${Date.now()}`;
      const newGroup = { id: newId, name, description, connection_info_status_count: { connection_info_total: 0, count_connection_success: 0, count_connection_failed: 0, count_agent_success: 0, count_agent_failed: 0 } };
      set({ sourceGroups: [...get().sourceGroups, newGroup], activeSgId: newId, connections: [] });
      return newId;
    } catch {
      const demoId = `sg-demo-${Date.now()}`;
      const newGroup = { id: demoId, name, description, connection_info_status_count: { connection_info_total: 0, count_connection_success: 0, count_connection_failed: 0, count_agent_success: 0, count_agent_failed: 0 } };
      set({ sourceGroups: [...get().sourceGroups, newGroup], activeSgId: demoId, connections: [] });
      return demoId;
    }
  },

  deleteSourceGroup: async (sgId) => {
    if (!isLocalSourceGroupId(sgId)) {
      try {
        await honeybeeApi.deleteSourceGroup(sgId);
      } catch {
        // proceed with local removal even if API call fails
      }
    }
    const updated = get().sourceGroups.filter((g) => g.id !== sgId);
    const nextActiveId = get().activeSgId === sgId ? (String(updated[0]?.id || '')) : get().activeSgId;
    set({ sourceGroups: updated, activeSgId: nextActiveId, connections: nextActiveId ? get().connections : [] });
  },

  refreshSourceGroup: async (sgId) => {
    try {
      await honeybeeApi.refreshSourceGroup(sgId);
    } catch {
      // noop in offline mode
    }
  },

  registerConnection: async (serverData) => {
    const sgId = get().activeSgId;
    try {
      const result = await honeybeeApi.registerConnectionInfo(sgId, serverData);
      const newConn = result || {
        id: `conn-${Date.now()}`,
        name: serverData.name,
        ip_address: serverData.ip,
        ssh_port: String(serverData.port),
        user: serverData.user,
        connection_status: '',
        agent_status: '',
      };
      set({ connections: [...get().connections, newConn] });
    } catch {
      const newConn = {
        id: `conn-demo-${Date.now()}`,
        name: serverData.name,
        ip_address: serverData.ip,
        ssh_port: String(serverData.port),
        user: serverData.user,
        connection_status: '',
        agent_status: '',
      };
      set({ connections: [...get().connections, newConn] });
    }
  },

  fetchRefinedInfra: async (connId: string) => {
    const activeSgId = get().activeSgId;
    if (!activeSgId) return;
    try {
      const data = await honeybeeApi.getRefinedInfraByConnection(activeSgId, connId);
      set({ refinedSourceInfra: data });
    } catch (err) {
      console.warn('Failed to fetch refined infra from Honeybee by connection, falling back to demo:', err);
      set({ refinedSourceInfra: DEMO_SOURCE_INFRA });
    }
  },

  fetchRefinedInfraByGroup: async (sgId: string) => {
    try {
      const data = await honeybeeApi.getRefinedInfraByGroup(sgId);
      set({ refinedSourceInfra: data });
    } catch (err: unknown) {
      // HTTP 400/404 from Honeybee /infra/refined is expected when a group is newly registered and not yet collected
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status !== 400 && status !== 404) {
        console.warn('Failed to fetch refined infra from Honeybee by group:', extractErrorMessage(err, 'Unknown error'));
      }
      set({ refinedSourceInfra: null });
    }
  },

  fetchSavedSourceModels: async (force = false) => {
    if (!force && sourceModelsInFlight) {
      return sourceModelsInFlight;
    }
    if (!force && Date.now() - lastSourceModelsFetchAt < ARTIFACT_FETCH_DEDUP_MS) {
      return;
    }

    sourceModelsInFlight = (async () => {
      const builtInSamples = [SAMPLE_MIGRATION_TESTBED_MODEL, SAMPLE_9_NODE_TESTBED_MODEL, SAMPLE_15_NODE_MODEL];
      const builtInIds = new Set(builtInSamples.map(s => s.id));
      let allModels: OnpremModelEnvelope[] = [];
      let userModels: OnpremModelEnvelope[] = [];
      try {
        const models = await artifactApi.getSourceModels();
        userModels = models.filter((m: OnpremModelEnvelope) => !builtInIds.has(m.id));
        allModels = [...builtInSamples, ...userModels];
      } catch {
        // Artifact repository unreachable: show sample models only
        allModels = builtInSamples;
      }
      const curSelected = get().selectedSourceModel;
      const cloudLineage = get().selectedCloudModel?.lineage;
      const lineageMatch = cloudLineage
        ? allModels.find(m => m.id === cloudLineage.planningModelId || m.id === cloudLineage.sourceModelId)
        : undefined;

      let updatedSelected = curSelected ? (allModels.find(m => m.id === curSelected.id) || curSelected) : SAMPLE_MIGRATION_TESTBED_MODEL;
      if (!curSelected?.isDraft && lineageMatch) {
        updatedSelected = lineageMatch;
      } else if (
        (updatedSelected.id === SAMPLE_MIGRATION_TESTBED_MODEL.id || updatedSelected.id === DEFAULT_FALLBACK_SOURCE_MODEL.id) &&
        userModels.length > 0
      ) {
        updatedSelected = userModels[userModels.length - 1];
      }

      const curRefined = get().refinedSourceInfra;
      const activeSgId = get().activeSgId;
      const shouldSyncRefined =
        !curRefined ||
        curRefined === DEMO_SOURCE_INFRA ||
        (!activeSgId && curRefined === SAMPLE_MIGRATION_TESTBED_INFRA) ||
        (updatedSelected?.onpremiseInfraModel?.nodes &&
          curRefined.nodes &&
          curRefined.nodes.length === DEMO_SOURCE_INFRA.nodes.length &&
          curRefined.nodes[0]?.hostname === 'ip-10-0-1-30' &&
          updatedSelected.onpremiseInfraModel.nodes.length !== curRefined.nodes.length);

      set({
        savedSourceModels: allModels,
        selectedSourceModel: updatedSelected,
        ...(shouldSyncRefined && updatedSelected?.onpremiseInfraModel
          ? { refinedSourceInfra: updatedSelected.onpremiseInfraModel }
          : {})
      });
    })().finally(() => {
      lastSourceModelsFetchAt = Date.now();
      sourceModelsInFlight = null;
    });

    return sourceModelsInFlight;
  },

  selectSourceModel: (model) => {
    set({ 
      selectedSourceModel: model,
      ...(get().unsavedSourceDraft ? {} : { refinedSourceInfra: model ? model.onpremiseInfraModel : null })
    });
  },

  setUnsavedSourceDraft: (draft) => set({ unsavedSourceDraft: draft }),
  setUnsavedPlanningDraft: (draft) => set({ unsavedPlanningDraft: draft }),

  saveSourceModel: async (name, description, version, infra, options) => {
    const activeSgId = get().activeSgId;
    const stage = options?.stage || 'source';
    const parentModel = get().selectedSourceModel;
    const sourceGroupId = options?.sourceGroupId || parentModel?.lineage?.sourceGroupId || activeSgId || undefined;
    const rawParentId =
      options?.parentId ||
      (stage === 'planning'
        ? parentModel?.lineage?.sourceModelId || (!parentModel?.isDraft ? parentModel?.id : undefined)
        : undefined);
    const parentId = rawParentId && !rawParentId.endsWith('-draft') ? rawParentId : undefined;

    const saved = await artifactApi.saveSourceModel(name, description, infra, version, {
      stage,
      parentId,
      sourceGroupId
    });
    lastSourceModelsFetchAt = 0;
    set({
      savedSourceModels: [...get().savedSourceModels.filter(m => m.id !== saved.id), saved],
      selectedSourceModel: saved,
      refinedSourceInfra: infra,
      ...(stage === 'planning' ? { unsavedPlanningDraft: null } : { unsavedSourceDraft: null })
    });
    return saved;
  },

  updateSourceModel: async (id, name, description, version, updatedInfra, options) => {
    const parentModel = get().selectedSourceModel;
    const stage = options?.stage || parentModel?.stage || 'source';
    const sourceGroupId = options?.sourceGroupId || parentModel?.lineage?.sourceGroupId || get().activeSgId || undefined;
    const rawParentId = options?.parentId || (stage === 'planning' ? parentModel?.lineage?.sourceModelId : undefined);
    const parentId = rawParentId && !rawParentId.endsWith('-draft') ? rawParentId : undefined;

    const saved = await artifactApi.updateSourceModel(id, name, description, updatedInfra, version, {
      stage,
      parentId,
      sourceGroupId
    });
    lastSourceModelsFetchAt = 0;
    const updatedList = get().savedSourceModels.map(m => m.id === id ? saved : m);
    set({
      savedSourceModels: updatedList,
      selectedSourceModel: saved,
      refinedSourceInfra: updatedInfra,
      ...(stage === 'planning' ? { unsavedPlanningDraft: null } : { unsavedSourceDraft: null })
    });
    return saved;
  },

  deleteSourceModel: async (id) => {
    await artifactApi.deleteSourceModel(id);
    lastSourceModelsFetchAt = 0;
    const updatedList = get().savedSourceModels.filter(m => m.id !== id);
    set({
      savedSourceModels: updatedList,
      selectedSourceModel: get().selectedSourceModel?.id === id ? null : get().selectedSourceModel
    });
  },

  // --------------------------------------------------------------------------
  // Page 2: Target Cloud Optimizer - Live Connected to Beetle API
  // --------------------------------------------------------------------------
  desiredCsp: 'aws',
  desiredRegion: 'ap-northeast-2',
  targetPairs: [
    { csp: 'aws', region: 'ap-northeast-2' },
    { csp: 'gcp', region: 'asia-northeast3' }
  ],
  recommendationMode: 'multi',
  cachedMultiCandidates: null,
  cachedMultiPairs: null,
  recommendationLimit: 5,
  minMatchRate: 85,
  recommendationCandidates: [],
  selectedCandidateIndex: 0,
  editedCandidate: null,
  savedCloudModels: [
    SAMPLE_MIGRATION_TESTBED_CLOUD_MODEL,
    SAMPLE_AI_STACK_TESTBED_CLOUD_MODEL,
  ],
  selectedCloudModel: null,
  hasUnsavedCloudChanges: false,
  isRecommending: false,
  recommendationProgress: null,
  recommendationError: null,

  setDesiredCsp: async (csp) => {
    set({ desiredCsp: csp });
    try {
      const regions = await tumblebugApi.getRegions(csp);
      set({ tumblebugRegions: regions });
      if (regions.length > 0) {
        set({ desiredRegion: pickPreferredKoreaRegion(csp, regions) });
      }
    } catch (err) {
      console.error('Failed to sync regions on CSP change', err);
    }
  },
  setDesiredRegion: (region) => set({ desiredRegion: region }),
  setHasUnsavedCloudChanges: (hasUnsaved) => set({ hasUnsavedCloudChanges: hasUnsaved }),
  clearRecommendationError: () => set({ recommendationError: null }),
  setTargetPairs: (pairs) => set({ targetPairs: pairs }),
  setRecommendationMode: (mode) => set({ recommendationMode: mode }),
  setCachedMultiCandidates: (candidates) => set({ cachedMultiCandidates: candidates }),
  setCachedMultiPairs: (pairs) => set({ cachedMultiPairs: pairs }),
  setRecommendationLimit: (limit) => set({ recommendationLimit: Math.max(1, Math.min(10, limit)) }),
  setMinMatchRate: (rate) => set({ minMatchRate: Math.max(0, Math.min(100, rate)) }),
  addTargetPair: (csp = 'aws', region = 'ap-northeast-2') => {
    const current = get().targetPairs;
    if (current.length >= 10) return;
    set({ targetPairs: [...current, { csp, region }] });
  },
  removeTargetPair: (index) => {
    const current = get().targetPairs;
    const minCount = get().recommendationMode === 'multi' ? 2 : 1;
    if (current.length <= minCount) return;
    set({ targetPairs: current.filter((_, i) => i !== index) });
  },
  updateTargetPair: (index, csp, region) => {
    const current = [...get().targetPairs];
    if (index >= 0 && index < current.length) {
      current[index] = { csp, region };
      set({ targetPairs: current });
    }
  },

  triggerRecommendation: async (sourceInfra) => {
    const pairs = get().targetPairs;
    const totalNodes = sourceInfra?.nodes?.length || 0;
    const targetCount = pairs.length > 0 ? pairs.length : 1;
    const startedAtMs = Date.now();
    set({
      isRecommending: true,
      recommendationCandidates: [],
      editedCandidate: null,
      selectedCloudModel: null,
      hasUnsavedCloudChanges: false,
      recommendationError: null,
      recommendationProgress: {
        reqId: '',
        status: 'Submitting',
        totalNodes,
        targetCount,
        startedAtMs,
      },
    });
    try {
      const limit = get().recommendationLimit || 5;
      const minMatchRate = get().minMatchRate;
      const onProgress = (prog: { reqId: string; status: string; subRequestSummary?: SubRequestSummary }) => {
        set((state) => {
          const prevAction = state.recommendationProgress?.lastAction;
          const nextAction = prog.subRequestSummary?.currentAction || prevAction;
          return {
            recommendationProgress: {
              reqId: prog.reqId,
              status: prog.status,
              totalNodes,
              targetCount,
              startedAtMs: state.recommendationProgress?.startedAtMs || startedAtMs,
              subRequestSummary: prog.subRequestSummary || state.recommendationProgress?.subRequestSummary,
              lastAction: nextAction,
            },
          };
        });
      };

      let candidates: RecommendedInfra[] = [];
      if (pairs.length === 1) {
        candidates = await beetleApi.getRecommendations(sourceInfra, pairs[0].csp, pairs[0].region, limit, minMatchRate, { onProgress });
      } else if (pairs.length >= 2) {
        candidates = await beetleApi.getMultiRecommendations(sourceInfra, pairs, minMatchRate, { onProgress });
      } else {
        candidates = await beetleApi.getRecommendations(sourceInfra, get().desiredCsp, get().desiredRegion, limit, minMatchRate, { onProgress });
      }

      set({
        recommendationCandidates: candidates,
        selectedCandidateIndex: 0,
        editedCandidate: candidates.length > 0 ? candidates[0] : null,
        selectedCloudModel: null,
        hasUnsavedCloudChanges: candidates.length > 0,
        isRecommending: false,
        recommendationProgress: null,
      });
    } catch (err: unknown) {
      console.error('Beetle Recommendation API Error:', err);
      const errMsg = extractErrorMessage(
        err,
        'Failed to fetch recommendations from Beetle. Check server logs.'
      );
      set({
        isRecommending: false,
        recommendationProgress: null,
        recommendationError: errMsg,
      });
    }
  },

  selectCandidate: (index) => {
    const list = get().recommendationCandidates;
    if (index >= 0 && index < list.length && index !== get().selectedCandidateIndex) {
      set({ 
        selectedCandidateIndex: index,
        editedCandidate: list[index],
        selectedCloudModel: null,
        hasUnsavedCloudChanges: true
      });
    }
  },

  updateEditedCandidate: (updated) => {
    set({ editedCandidate: updated });
    const list = [...get().recommendationCandidates];
    const index = get().selectedCandidateIndex;
    if (index >= 0 && index < list.length) {
      list[index] = updated;
      set({ recommendationCandidates: list });
    }
  },

  fetchSavedCloudModels: async (force = false) => {
    if (!force && cloudModelsInFlight) {
      return cloudModelsInFlight;
    }
    if (!force && Date.now() - lastCloudModelsFetchAt < ARTIFACT_FETCH_DEDUP_MS) {
      return;
    }

    cloudModelsInFlight = (async () => {
      const fallbackCloudModels: CloudModelEnvelope[] = [
        SAMPLE_MIGRATION_TESTBED_CLOUD_MODEL,
        SAMPLE_AI_STACK_TESTBED_CLOUD_MODEL,
      ];
      try {
        const models = await artifactApi.getCloudModels();
        const userModels = models.filter((m: CloudModelEnvelope) => !isBuiltInSampleModel(m));
        const nextList = [...fallbackCloudModels, ...userModels];
        const curSelected = get().selectedCloudModel;
        const isCandidateDraft = Boolean(curSelected && String(curSelected.id).startsWith('candidate-'));
        const validSelected =
          curSelected && (isCandidateDraft || nextList.some(m => m.id === curSelected.id))
            ? (nextList.find(m => m.id === curSelected.id) || curSelected)
            : null;
        set({
          savedCloudModels: nextList,
          ...(curSelected !== validSelected ? { selectedCloudModel: validSelected } : {})
        });
      } catch {
        set({ savedCloudModels: fallbackCloudModels });
      }
    })().finally(() => {
      lastCloudModelsFetchAt = Date.now();
      cloudModelsInFlight = null;
    });

    return cloudModelsInFlight;
  },

  selectCloudModel: (model) => {
    const legacyModel = model as (CloudModelEnvelope & { cloud_infra_model?: unknown; recommendedInfra?: unknown }) | null;
    let rawInfra: unknown = legacyModel ? (legacyModel.cloudInfraModel || legacyModel.cloud_infra_model || legacyModel.recommendedInfra) : null;
    if (typeof rawInfra === 'string') {
      try { rawInfra = JSON.parse(rawInfra); } catch { /* ignore invalid JSON */ }
    }
    const infra: RecommendedInfra | null = rawInfra ? JSON.parse(JSON.stringify(rawInfra)) : null;
    const lineage = model?.lineage;
    const linkedSource = lineage
      ? get().savedSourceModels.find(
          (m) => m.id === lineage.planningModelId || m.id === lineage.sourceModelId
        )
      : undefined;

    set({ 
      selectedCloudModel: model,
      hasUnsavedCloudChanges: Boolean(model && String(model.id).startsWith('candidate-')),
      editedCandidate: infra,
      recommendationCandidates: infra ? [infra] : [],
      selectedCandidateIndex: 0,
      ...(linkedSource
        ? {
            selectedSourceModel: linkedSource,
            refinedSourceInfra: linkedSource.onpremiseInfraModel
          }
        : {})
    });
  },

  saveCloudModel: async (name, description, version, cloudInfra) => {
    const parentModel = get().selectedSourceModel;
    const sourceGroupId = parentModel?.lineage?.sourceGroupId || get().activeSgId || undefined;
    const saved = await artifactApi.saveCloudModel(name, description, cloudInfra, version, {
      parentId: parentModel?.id,
      sourceGroupId
    });
    lastCloudModelsFetchAt = 0;
    set({
      savedCloudModels: [...get().savedCloudModels.filter(m => m.id !== saved.id), saved],
      selectedCloudModel: saved,
      hasUnsavedCloudChanges: false
    });
    return saved;
  },

  updateCloudModel: async (id, name, description, version, cloudInfra) => {
    const parentModel = get().selectedSourceModel;
    const existingCloud = get().selectedCloudModel;
    const sourceGroupId = parentModel?.lineage?.sourceGroupId || existingCloud?.lineage?.sourceGroupId || get().activeSgId || undefined;
    const saved = await artifactApi.updateCloudModel(id, name, description, cloudInfra, version, {
      parentId: parentModel?.id,
      sourceGroupId
    });
    lastCloudModelsFetchAt = 0;
    const updatedList = get().savedCloudModels.map(m => m.id === id ? saved : m);
    set({ savedCloudModels: updatedList, selectedCloudModel: saved, hasUnsavedCloudChanges: false });
    return saved;
  },

  deleteCloudModel: async (id) => {
    await artifactApi.deleteCloudModel(id);
    lastCloudModelsFetchAt = 0;
    const updated = get().savedCloudModels.filter(m => m.id !== id);
    const isDeletingSelected = get().selectedCloudModel?.id === id;
    set({
      savedCloudModels: updated,
      selectedCloudModel: isDeletingSelected ? null : get().selectedCloudModel,
      editedCandidate: isDeletingSelected ? null : get().editedCandidate,
      recommendationCandidates: isDeletingSelected ? [] : get().recommendationCandidates,
      ...(isDeletingSelected ? { hasUnsavedCloudChanges: false } : {})
    });
  },

  clearCustomCloudModels: async () => {
    const current = get().savedCloudModels;
    const customModels = current.filter(m => !isBuiltInSampleModel(m));
    for (const model of customModels) {
      await artifactApi.deleteCloudModel(model.id);
    }
    lastCloudModelsFetchAt = 0;
    const remaining = current.filter(m => isBuiltInSampleModel(m));
    const curSel = get().selectedCloudModel;
    const isSelectedRemoved = curSel ? !isBuiltInSampleModel(curSel) : false;
    set({
      savedCloudModels: remaining,
      selectedCloudModel: isSelectedRemoved ? null : get().selectedCloudModel,
      editedCandidate: isSelectedRemoved ? null : get().editedCandidate,
      recommendationCandidates: isSelectedRemoved ? [] : get().recommendationCandidates,
      ...(isSelectedRemoved ? { hasUnsavedCloudChanges: false } : {})
    });
    return customModels.length;
  },

  fetchTumblebugProviders: async () => {
    const rawList = await tumblebugApi.getProviders();
    const list = rawList.filter((p: string) => p.toLowerCase() !== 'openstack-ex01');
    set({ tumblebugProviders: list });
    // Dynamically pull regions for the currently set desiredCsp or the first returned provider
    const activeCsp = get().desiredCsp || (list.length > 0 ? list[0] : 'aws');
    const regions = await tumblebugApi.getRegions(activeCsp);
    set({ tumblebugRegions: regions });
    
    // Sync desiredRegion if the current one is not in the loaded regions list
    if (regions.length > 0) {
      const exists = regions.some(r => r.id === get().desiredRegion);
      if (!exists) {
        set({ desiredRegion: pickPreferredKoreaRegion(activeCsp, regions) });
      }
    }
  },

  fetchTumblebugRegions: async (providerName: string) => {
    const regions = await tumblebugApi.getRegions(providerName);
    set({ tumblebugRegions: regions });
    if (regions.length > 0) {
      const exists = regions.some(r => r.id === get().desiredRegion);
      if (!exists) {
        set({ desiredRegion: pickPreferredKoreaRegion(providerName, regions) });
      }
    }
  },

  // --------------------------------------------------------------------------
  // Page 3: Migration Execution - Live Connected to Beetle API
  // --------------------------------------------------------------------------
  jobs: [],
  activeJobId: '',
  namespaceId: 'mig01',
  nameSeed: '',
  isDeploying: false,
  activeDeploymentId: '',
  activeDeploymentReqId: '',
  deploymentStatus: null,
  liveReportHtml: '',
  targetOverviewInfraId: '',
  setTargetOverviewInfraId: (id) => set({ targetOverviewInfraId: id }),

  setJobs: (fn) => set((state) => ({ jobs: typeof fn === 'function' ? fn(state.jobs) : fn })),
  setActiveJobId: (id) => set({ activeJobId: id }),
  addJob: (job) => set((state) => ({ jobs: [job, ...state.jobs], activeJobId: job.id })),
  removeJob: (id) => set((state) => {
    const updatedJobs = state.jobs.filter(j => j.id !== id);
    const nextActiveId = state.activeJobId === id ? (updatedJobs[0]?.id || '') : state.activeJobId;
    return { jobs: updatedJobs, activeJobId: nextActiveId };
  }),
  setNamespaceId: (nsId) => set({ namespaceId: nsId }),
  setNameSeed: (seed) => set({ nameSeed: seed }),

  startMigration: async (cloudModel) => {
    set({ isDeploying: true, deploymentStatus: null, liveReportHtml: '' });
    const nsId = get().namespaceId;
    const nameSeed = get().nameSeed;
    
    try {
      // Direct live REST API request to Beetle for physical provisioning
      const lineage = get().selectedCloudModel?.lineage;
      const res = await beetleApi.executeMigration(nsId, nameSeed, cloudModel, true, lineage);
      if (res.success) {
        const trimmedSeed = (nameSeed || '').trim();
        const baseName = cloudModel.targetInfra?.name || '';
        const composedName = trimmedSeed && baseName ? `${trimmedSeed}-${baseName}` : baseName;
        const infraId = res.data?.name || composedName;
        set({ activeDeploymentId: infraId, activeDeploymentReqId: res.reqId || '' });
        if (res.reqId) {
          await get().fetchDeploymentStatus();
        }
      } else {
        set({ isDeploying: false, deploymentStatus: { status: 'Failed', error: res.error } });
      }
    } catch (err: unknown) {
      console.error('Beetle Execution API Error:', err);
      set({ isDeploying: false });
      alert('Failed to launch deployment on Beetle. Check server logs.');
    }
  },

  fetchDeploymentStatus: async () => {
    const reqId = get().activeDeploymentReqId;
    if (!reqId) return;

    try {
      const statusData = await beetleApi.getRequestDetails(reqId, { brief: true });
      set({ deploymentStatus: statusData });
      
      if (statusData && (statusData.status === 'Success' || statusData.status === 'Error')) {
        set({ isDeploying: false });
        await get().fetchMigrationReport();
      }
    } catch (err) {
      console.error('Failed to poll deployment status:', err);
    }
  },

  fetchMigrationReport: async () => {
    const nsId = get().namespaceId;
    const infraId = get().activeDeploymentId;
    if (!nsId || !infraId) return;

    try {
      const sourceInfra = get().refinedSourceInfra;
      const reportHtml = await beetleApi.getMigrationReport(nsId, infraId, sourceInfra);
      set({ liveReportHtml: reportHtml });
    } catch (err) {
      console.error('Failed to load migration report:', err);
    }
  },

  // Page 5: Infrastructure Deletion Request Tracking
  deletingInfrasMap: {},
  startInfraTeardown: (infraId: string, reqId: string) => {
    set((state) => ({
      deletingInfrasMap: {
        ...state.deletingInfrasMap,
        [infraId]: { reqId, status: 'Terminating' }
      }
    }));
  },
  removeInfraTeardown: (infraId: string) => {
    set((state) => {
      const updated = { ...state.deletingInfrasMap };
      delete updated[infraId];
      return { deletingInfrasMap: updated };
    });
  },
  // Object Storage Jobs Queue (Persisted across tab navigation)
  objectStorageJobs: [
    {
      id: 'sample-os-job-01',
      reqId: 'req-20260723-001',
      name: 'mig01-aws-storage',
      csp: 'aws',
      region: 'ap-northeast-2',
      status: 'Success',
      startTime: new Date().toISOString(),
      elapsedSeconds: 15,
      buckets: [
        { name: 'target-bucket-01', targetClass: 'Standard (S3/Hot)', cors: 'ENABLED', versioning: 'DISABLED' },
        { name: 'target-bucket-02', targetClass: 'Standard-IA', cors: 'ENABLED', versioning: 'ENABLED' }
      ],
      logs: [
        'POST /beetle/migration/middleware/ns/mig01/objectStorage?nameSeed=mig01',
        'Header -> Prefer: respond-async',
        'HTTP 202 Accepted (ReqID: req-20260723-001, Status: Handling)',
        'GET /beetle/request/req-20260723-001 -> Status: Success (Duration: 15s)'
      ],
      isSample: true
    }
  ],
  activeObjectStorageJobId: 'sample-os-job-01',
  setObjectStorageJobs: (fn) => set((state) => ({ objectStorageJobs: typeof fn === 'function' ? fn(state.objectStorageJobs) : fn })),
  addObjectStorageJob: (job) => set((state) => ({ objectStorageJobs: [job, ...state.objectStorageJobs], activeObjectStorageJobId: job.id })),
  removeObjectStorageJob: (id) => set((state) => {
    const target = state.objectStorageJobs.find(j => j.id === id);
    if (target?.isSample) return state;
    const updated = state.objectStorageJobs.filter((j) => j.id !== id);
    const nextId = state.activeObjectStorageJobId === id ? (updated[0]?.id || '') : state.activeObjectStorageJobId;
    return { objectStorageJobs: updated, activeObjectStorageJobId: nextId };
  }),
  setActiveObjectStorageJobId: (id) => set({ activeObjectStorageJobId: id }),

  // Data Migration Jobs Queue (Persisted across tab navigation)
  dataJobs: [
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
  ],
  activeDataJobId: 'req-data-101',
  setDataJobs: (fn) => set((state) => ({ dataJobs: typeof fn === 'function' ? fn(state.dataJobs) : fn })),
  addDataJob: (job) => set((state) => ({ dataJobs: [job, ...state.dataJobs], activeDataJobId: job.id })),
  removeDataJob: (id) => set((state) => {
    const target = state.dataJobs.find(j => j.id === id);
    if (target?.isSample) return state;
    const updated = state.dataJobs.filter((j) => j.id !== id);
    const nextId = state.activeDataJobId === id ? (updated[0]?.id || '') : state.activeDataJobId;
    return { dataJobs: updated, activeDataJobId: nextId };
  }),
  setActiveDataJobId: (id) => set({ activeDataJobId: id }),

  // Object Storage Deletion Request Tracking
  deletingStoragesMap: {},
  startStorageTeardown: (storageId: string, reqId: string) => {
    set((state) => ({
      deletingStoragesMap: {
        ...state.deletingStoragesMap,
        [storageId]: { reqId, status: 'Deleting' }
      }
    }));
  },
  removeStorageTeardown: (storageId: string) => {
    set((state) => {
      const updated = { ...state.deletingStoragesMap };
      delete updated[storageId];
      return { deletingStoragesMap: updated };
    });
  },
  pollStorageTeardownStatus: async (nsId: string, storageId: string, reqId: string) => {
    try {
      const reqDetails = await beetleApi.getRequestDetails(reqId, { brief: true });
      const reqStatus = reqDetails?.status;
      if (reqStatus === 'Completed' || reqStatus === 'Succeeded' || reqStatus === 'Success') {
        get().removeStorageTeardown(storageId);
        return { completed: true, success: true };
      } else if (reqStatus === 'Failed' || reqStatus === 'Error') {
        get().removeStorageTeardown(storageId);
        return { completed: true, success: false, error: reqDetails?.errorResponse || 'Deletion failed' };
      }
      return { completed: false, success: true };
    } catch (err: unknown) {
      console.warn('Poll error for storage teardown request', reqId, err);
      return { completed: false, success: false };
    }
  },

  pollInfraTeardownStatus: async (nsId: string, infraId: string, reqId: string) => {
    try {
      const reqDetails = await beetleApi.getRequestDetails(reqId, { brief: true });
      const reqStatus = reqDetails.status;
      if (reqStatus === 'Completed' || reqStatus === 'Succeeded' || reqStatus === 'Success') {
        get().removeInfraTeardown(infraId);
        return { completed: true, success: true };
      } else if (reqStatus === 'Failed' || reqStatus === 'Error') {
        get().removeInfraTeardown(infraId);
        return { completed: true, success: false, error: reqDetails.errorResponse || 'Teardown failed' };
      }
      return { completed: false, success: true };
    } catch (err: unknown) {
      console.warn('Poll error for teardown request', reqId, err);
      return { completed: false, success: false };
    }
  }
});

export const useMigrationStore = create<MigrationState>()(
  persist(storeInitializer, {
    name: 'cm-beetle-migration-store-v1',
    partialize: (state) => ({
      jobs: state.jobs,
      activeJobId: state.activeJobId,
      objectStorageJobs: state.objectStorageJobs,
      activeObjectStorageJobId: state.activeObjectStorageJobId,
      dataJobs: state.dataJobs,
      activeDataJobId: state.activeDataJobId,
      namespaceId: state.namespaceId,
      nameSeed: state.nameSeed,
      themeMode: state.themeMode,
      deletingInfrasMap: state.deletingInfrasMap,
      deletingStoragesMap: state.deletingStoragesMap
    }),
    merge: (persistedState: unknown, currentState) => {
      if (!persistedState || typeof persistedState !== 'object') {
        return currentState;
      }
      // Explicitly exclude legacy persisted artifact model fields so /beetle/artifacts is the single source of truth
      const {
        savedCloudModels: _sc,
        selectedCloudModel: _selc,
        savedSourceModels: _ss,
        selectedSourceModel: _sels,
        ...restPersisted
      } = persistedState as Record<string, unknown>;
      return {
        ...currentState,
        ...(restPersisted as Partial<MigrationState>)
      };
    },
    onRehydrateStorage: () => (state) => {
      if (state) {
        // Clean up any stale sample migration jobs from persisted state
        if (Array.isArray(state.jobs)) {
          state.jobs = state.jobs.filter(j => !j.isSample);
          if (!state.jobs.some(j => j.id === state.activeJobId)) {
            state.activeJobId = state.jobs[0]?.id || '';
          }
        }
      }
    }
  })
);
