import type { BeetleSpecInfo, JsonRecord } from '../../../types/beetleApi';
import type {
  FirewallRule,
  NodeGroup,
  RecommendedInfra,
  SubnetInfo,
  TargetNlb,
  TargetSecurityGroup,
} from '../../../types/migration';

export type LiveSpecSummary = Partial<BeetleSpecInfo> & JsonRecord;

export interface LiveNodeRegion {
  providerName?: string;
  regionName?: string;
  zone?: string;
}

export interface LiveNodeItem {
  id?: string;
  name?: string;
  nodeGroupId?: string;
  subGroupId?: string;
  specId?: string;
  cspSpecName?: string;
  spec?: LiveSpecSummary | string;
  vCPU?: number;
  memoryGiB?: number;
  imageId?: string;
  cspImageName?: string;
  rootDiskSize?: number;
  dataDiskIds?: string[];
  vNetId?: string;
  subnetId?: string;
  sshKeyId?: string;
  securityGroupIds?: string[];
  publicIP?: string;
  publicIp?: string;
  privateIP?: string;
  privateIp?: string;
  status?: string;
  systemMessage?: string;
  label?: Record<string, string>;
  region?: LiveNodeRegion;
}

export interface LiveNlbItem extends Partial<TargetNlb> {
  id?: string;
  name?: string;
  listenerPort?: string;
  targetPort?: string;
  protocol?: string;
  healthCheck?: string;
}

export interface LiveSecurityGroupRule {
  direction?: string;
  protocol?: string;
  fromPort?: string | number;
  toPort?: string | number;
  dstPorts?: string;
  cidr?: string;
}

export interface LiveSecurityGroupSummary {
  name?: string;
  cspSecurityGroupId?: string;
  rules?: LiveSecurityGroupRule[];
  firewallRules?: Array<FirewallRule & { fromPort?: string | number; toPort?: string | number; cidr?: string }>;
}

export interface OverviewFirewallRule extends FirewallRule {
  fromPort?: string | number;
  toPort?: string | number;
  cidr?: string;
}

export interface NormalizedSecurityGroup extends TargetSecurityGroup {
  isFallback?: boolean;
  firewallRules: OverviewFirewallRule[];
}

export interface OverviewSubnetItem extends SubnetInfo {
  cidrBlock?: string;
}

export interface OverviewNodeGroup extends NodeGroup {
  vCPU?: number;
  memoryGiB?: number;
  deployedNodes?: LiveNodeItem[];
}

export interface LoadedInfraDetail {
  id?: string;
  name?: string;
  description?: string;
  label?: Record<string, string>;
  node?: LiveNodeItem[];
  targetCloud?: { csp: string; region: string };
  targetVNet?: {
    name?: string;
    cidrBlock?: string;
    subnetInfoList?: OverviewSubnetItem[];
  };
  targetSecurityGroupList?: NormalizedSecurityGroup[];
  targetSshKey?: {
    name?: string;
    fingerprint?: string;
  };
  targetNlbList?: LiveNlbItem[];
  vms?: ActiveNodeRow[];
}

export interface MigratedStorageObjectItem {
  key?: string;
  name?: string;
  bucketName?: string;
  size?: number;
  sizeBytes?: number;
  totalSizeBytes?: number;
  storageClass?: string;
  eTag?: string;
  lastModified?: string;
  creationDate?: string;
}

export interface MigratedStorageItem {
  resourceType?: string;
  id?: string;
  uid?: string;
  name?: string;
  bucketName?: string;
  osId?: string;
  connectionName?: string;
  csp?: string;
  region?: string;
  sourceBucketName?: string;
  targetCloud?: { csp?: string; region?: string };
  connectionConfig?: {
    configName?: string;
    providerName?: string;
    driverName?: string;
    credentialName?: string;
    credentialHolder?: string;
    regionZoneInfo?: {
      assignedRegion?: string;
      assignedZone?: string;
    };
  };
  description?: string;
  status?: string;
  creationDate?: string;
  contents?: MigratedStorageObjectItem[];
}

export interface ActiveNodeRow {
  name: string;
  specId: string;
  publicIp: string;
  privateIp: string;
  subnetId?: string;
  status?: string;
  systemMessage?: string;
  label?: Record<string, string>;
  subGroupId?: string;
  securityGroupIds?: string[];
  zone?: string;
  dataDiskIds?: string[];
}

export interface OverviewCloudModel extends RecommendedInfra {
  name: string;
  targetVNet: RecommendedInfra['targetVNet'] & {
    subnetInfoList: OverviewSubnetItem[];
  };
  targetInfra: RecommendedInfra['targetInfra'] & {
    nodeGroups: OverviewNodeGroup[];
  };
  targetSecurityGroupList: NormalizedSecurityGroup[];
  targetNlbList?: TargetNlb[];
}
