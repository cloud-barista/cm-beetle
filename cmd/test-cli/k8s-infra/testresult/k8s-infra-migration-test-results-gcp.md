# CM-Beetle K8s Infra Migration Test Results - GCP-Seoul

> [!NOTE]
> Full lifecycle against a real CSP: recommend -> validate -> migrate -> list -> get -> workload -> delete -> residual.

## Environment

- CSP / Region: gcp / asia-northeast3
- CM-Beetle URL: http://localhost:8056
- CM-Beetle Version: v0.6.6
- Git Commit: e0b85ce
- Namespace: mig01
- Test Date: 2026-12-15 17:09:47 KST
- Cluster ID: mig03-on-prem-k8s-cluster

## Test result for GCP

### Test Results Summary

| Test | Step (Endpoint / Description) | Status | Duration | Details |
|------|-------------------------------|--------|----------|----------|
| 1 | `POST /beetle/recommendation/k8sCluster` | ✅ **PASS** | 1.52s | Pass |
| 2 | `POST /beetle/validation/ns/mig01/k8sCluster` | ✅ **PASS** | 145ms | Pass |
| 3 | `POST /beetle/migration/ns/mig01/k8sCluster` | ✅ **PASS** | 6m45.083s | Pass |
| 4 | `GET /beetle/migration/ns/mig01/k8sCluster?option=id` | ✅ **PASS** | 6ms | Pass |
| 5 | `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 927ms | Pass |
| 6 | Workload Verification (Kubeconfig, K8s API, Nginx) | ✅ **PASS** | 1m1.64s | Pass |
| 7 | `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 8m32.845s | Pass |
| 8 | Residual Resource Check | ✅ **PASS** | 37ms | Pass |

**Overall Result**: 8/8 tests passed ✅

**Total Duration**: 16m22.204s

*Test executed on December 15, 2026 at 17:09:47 KST (2026-12-15 17:09:47 KST) using CM-Beetle automated test CLI*

---

## Step Details

### Step 1: `POST /beetle/recommendation/k8sCluster`

- **Duration**: 1.52s
- **Status Code**: 200

- ℹ️  cluster: on-prem-k8s-cluster (version 1.34)
- ℹ️  node groups: 1
- ℹ️  node group[0] "workers1" spec=gcp+asia-northeast3+c2d-highcpu-4 nodes=2

### Step 2: `POST /beetle/validation/ns/mig01/k8sCluster`

- **Duration**: 145ms
- **Status Code**: 200

- ✅ Target K8s infra model is valid for migration (0 issues)

### Step 3: `POST /beetle/migration/ns/mig01/k8sCluster`

- **Duration**: 6m45.082s
- **Status Code**: 202

- ℹ️  lineage: {SourceGroupId:sg-k8s-test SourceModelId:src-mdl-k8s-test PlanningModelId:plan-mdl-k8s-test TargetModelId:tgt-mdl-k8s-test}
- ℹ️  nameSeed: mig03
- ℹ️  async reqId: 1797322189016613787
- ℹ️  cluster id: mig03-on-prem-k8s-cluster
- ℹ️  elapsed: 6m45s
- ✅ status: Active

### Step 4: `GET /beetle/migration/ns/mig01/k8sCluster?option=id`

- **Duration**: 5ms
- **Status Code**: 200

- ✅ migrated cluster present in list (4 total)

### Step 5: `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 927ms
- **Status Code**: 200

- ✅ status: Active
- ✅ node group count matches recommendation: 1
- ✅ node group "workers1" matches (spec=gcp+asia-northeast3+c2d-highcpu-4, nodes=2)
- ✅ version: 1.34.12-gke.1776001 (recommended 1.34)
- ✅ label cm-migrated-at=2026-12-15T08:12:30Z
- ✅ label cm-source-group-id=sg-k8s-test
- ✅ label cm-source-model-id=src-mdl-k8s-test
- ✅ label cm-planning-model-id=plan-mdl-k8s-test
- ✅ label cm-target-model-id=tgt-mdl-k8s-test

### Step 6: Workload Verification (Kubeconfig, K8s API, Nginx)

- **Duration**: 1m1.639s

- ✅ kubeconfig obtained (server: https://34.22.82.20)
- ℹ️  auth method: exec credential plugin
- ✅ cluster token obtained from Tumblebug
- ✅ API server reachable (v1.34.12-gke.1776001)
- ✅ 2 node(s) Ready, matching the recommendation
- ✅ nginx Deployment created
- ✅ nginx pod Running (attempt 1)
- ✅ LoadBalancer Service created
- ✅ LoadBalancer address assigned: 34.64.71.188
- ✅ nginx served over the LoadBalancer at 34.64.71.188 (attempt 1)
- ✅ LoadBalancer Service removed
- ✅ nginx Deployment removed

### Step 7: `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 8m32.845s
- **Status Code**: 200

- ✅ deleted on attempt 1 (8m32s)

### Step 8: Residual Resource Check

- **Duration**: 37ms

- ℹ️  VNet mig03-k8s-vpc preserved (managed independently from cluster lifecycle)
- ℹ️  SecurityGroup mig03-k8s-sg preserved (managed independently from cluster lifecycle)
- ℹ️  SshKey mig03-k8s-sshkey preserved (managed independently from cluster lifecycle)

## Recommendation (input to migration)

<details>
  <summary> <ins>Click to see the recommendation</ins> </summary>

```json
{
  "status": "recommended",
  "description": "K8s cluster recommendation for gcp asia-northeast3 (source: v1.32.3 → target: v1.34)",
  "targetCloud": {
    "csp": "gcp",
    "region": "asia-northeast3"
  },
  "targetInfra": {
    "name": "",
    "label": null,
    "systemLabel": "",
    "description": "",
    "nodeGroups": null,
    "policyOnPartialFailure": ""
  },
  "targetVNet": {
    "name": "k8s-vpc",
    "connectionName": "gcp-asia-northeast3",
    "cidrBlock": "10.0.0.0/22",
    "subnetInfoList": [
      {
        "name": "k8s-subnet-a",
        "ipv4_CIDR": "10.0.1.0/24"
      }
    ],
    "description": "VPC for migrated K8s cluster"
  },
  "targetSshKey": {
    "name": "k8s-sshkey",
    "connectionName": "gcp-asia-northeast3",
    "description": "SSH key for K8s worker nodes",
    "cspResourceId": "",
    "fingerprint": "",
    "username": "",
    "verifiedUsername": "",
    "publicKey": "",
    "privateKey": ""
  },
  "targetSpecList": null,
  "targetOsImageList": null,
  "targetSecurityGroupList": [
    {
      "name": "k8s-sg",
      "connectionName": "gcp-asia-northeast3",
      "vNetId": "INSERT_YOUR_VNET_ID",
      "description": "Recommended security group for a1b2c3d4e5f647809abcdef012345678",
      "firewallRules": [
        {
          "Ports": "22",
          "Protocol": "TCP",
          "Direction": "inbound",
          "CIDR": "0.0.0.0/0"
        },
        {
          "Ports": "10250",
          "Protocol": "TCP",
          "Direction": "inbound",
          "CIDR": "10.0.0.0/24"
        },
        {
          "Ports": "30000-32767",
          "Protocol": "TCP",
          "Direction": "inbound",
          "CIDR": "0.0.0.0/0"
        },
        {
          "Ports": "6443",
          "Protocol": "TCP",
          "Direction": "inbound",
          "CIDR": "0.0.0.0/0"
        },
        {
          "Ports": "443",
          "Protocol": "TCP",
          "Direction": "inbound",
          "CIDR": "0.0.0.0/0"
        },
        {
          "Ports": "10250",
          "Protocol": "TCP",
          "Direction": "inbound",
          "CIDR": "0.0.0.0/0"
        },
        {
          "Ports": "1-65535",
          "Protocol": "TCP",
          "Direction": "inbound",
          "CIDR": "10.0.0.0/22"
        },
        {
          "Ports": "1-65535",
          "Protocol": "UDP",
          "Direction": "inbound",
          "CIDR": "10.0.0.0/22"
        },
        {
          "Ports": "1-65535",
          "Protocol": "TCP",
          "Direction": "inbound",
          "CIDR": "172.16.0.0/12"
        },
        {
          "Ports": "1-65535",
          "Protocol": "UDP",
          "Direction": "inbound",
          "CIDR": "172.16.0.0/12"
        },
        {
          "Ports": "1-65535",
          "Protocol": "TCP",
          "Direction": "outbound",
          "CIDR": "0.0.0.0/0"
        },
        {
          "Ports": "1-65535",
          "Protocol": "UDP",
          "Direction": "outbound",
          "CIDR": "0.0.0.0/0"
        },
        {
          "Ports": "1-65535",
          "Protocol": "TCP",
          "Direction": "inbound",
          "CIDR": "192.168.0.0/16"
        },
        {
          "Ports": "1-65535",
          "Protocol": "UDP",
          "Direction": "inbound",
          "CIDR": "192.168.0.0/16"
        }
      ],
      "cspResourceId": ""
    }
  ],
  "targetK8sCluster": {
    "connectionName": "gcp-asia-northeast3",
    "description": "Migrated from on-premise K8s cluster (v1.32.3, 2 workers)",
    "name": "on-prem-k8s-cluster",
    "version": "1.34",
    "vNetId": "",
    "subnetIds": null,
    "securityGroupIds": null,
    "k8sNodeGroupList": [
      {
        "name": "workers1",
        "imageId": "default",
        "specId": "gcp+asia-northeast3+c2d-highcpu-4",
        "rootDiskType": "default",
        "rootDiskSize": 100,
        "sshKeyId": "",
        "onAutoScaling": "false",
        "desiredNodeSize": 2,
        "minNodeSize": 0,
        "maxNodeSize": 0,
        "label": null,
        "description": "Worker node group migrated from on-premise (2 node(s))"
      }
    ],
    "cspResourceId": "",
    "label": null,
    "systemLabel": ""
  }
}
```

</details>

## Created Cluster

<details>
  <summary> <ins>Click to see the cluster info</ins> </summary>

```json
{
  "resourceType": "k8s",
  "id": "mig03-on-prem-k8s-cluster",
  "uid": "tbv9dil6h10vfbvlarvl",
  "name": "mig03-on-prem-k8s-cluster",
  "connectionName": "gcp-asia-northeast3",
  "connectionConfig": {
    "configName": "gcp-asia-northeast3",
    "providerName": "gcp",
    "driverName": "gcp-driver-v1.0.so",
    "credentialName": "gcp",
    "credentialHolder": "admin",
    "regionZoneInfoName": "gcp-asia-northeast3",
    "regionZoneInfo": {
      "assignedRegion": "asia-northeast3",
      "assignedZone": "asia-northeast3-a"
    },
    "regionDetail": {
      "regionId": "asia-northeast3",
      "regionName": "asia-northeast3",
      "description": "Seoul South Korea",
      "location": {
        "display": "South Korea (Seoul)",
        "latitude": 37.2,
        "longitude": 127
      },
      "zones": [
        "asia-northeast3-a",
        "asia-northeast3-b",
        "asia-northeast3-c"
      ]
    },
    "regionRepresentative": true,
    "verified": true
  },
  "description": "Migrated from on-premise K8s cluster (v1.32.3, 2 workers)",
  "systemMessage": "",
  "label": {
    "cm-migrated-at": "2026-12-15T08:12:30Z",
    "cm-planning-model-id": "plan-mdl-k8s-test",
    "cm-source-group-id": "sg-k8s-test",
    "cm-source-model-id": "src-mdl-k8s-test",
    "cm-target-model-id": "tgt-mdl-k8s-test",
    "sys.connectionName": "gcp-asia-northeast3",
    "sys.createdTime": "2026-12-15 08:12:31 +0000 UTC",
    "sys.cspResourceId": "tbv9dil6h10vfbvlarvl",
    "sys.cspResourceName": "tbv9dil6h10vfbvlarvl",
    "sys.description": "Migrated from on-premise K8s cluster (v1.32.3, 2 workers)",
    "sys.id": "mig03-on-prem-k8s-cluster",
    "sys.labelType": "k8s",
    "sys.manager": "cb-tumblebug",
    "sys.name": "mig03-on-prem-k8s-cluster",
    "sys.namespace": "mig01",
    "sys.uid": "tbv9dil6h10vfbvlarvl",
    "sys.version": "1.34.12-gke.1776001"
  },
  "systemLabel": "",
  "version": "1.34.12-gke.1776001",
  "network": {
    "vNetId": "mig03-k8s-vpc",
    "subnetIds": [
      "mig03-k8s-subnet-a"
    ],
    "securityGroupIds": [
      "mig03-k8s-sg"
    ],
    "keyValueList": null
  },
  "k8sNodeGroupList": [
    {
      "id": "workers1",
      "name": "workers1",
      "imageId": "default",
      "specId": "gcp+asia-northeast3+c2d-highcpu-4",
      "rootDiskType": "pd-balanced",
      "rootDiskSize": 100,
      "sshKeyId": "mig03-k8s-sshkey",
      "onAutoScaling": false,
      "desiredNodeSize": 2,
      "minNodeSize": 0,
      "maxNodeSize": 0,
      "status": "Active",
      "k8sNodes": [
        {
          "cspResourceName": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-1fnt",
          "cspResourceId": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-1fnt"
        },
        {
          "cspResourceName": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-g6zm",
          "cspResourceId": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-g6zm"
        }
      ],
      "keyValueList": [
        {
          "key": "Config",
          "value": "{bootDisk:{diskType:pd-balanced,sizeGb:100},diskSizeGb:100,diskType:pd-balanced,effectiveCgroupMode:EFFECTIVE_CGROUP_MODE_V2,imageType:COS_CONTAINERD,kubeletConfig:{maxParallelImagePulls:2},labels:{keypair:tbu1a8rup1lk6vn2lqlv},machineType:c2d-highcpu-4,metadata:{disable-legacy-endpoints:true},oauthScopes:[https://www.googleapis.com/auth/devstorage.read_only,https://www.googleapis.com/auth/logging.write,https://www.googleapis.com/auth/monitoring,https://www.googleapis.com/auth/service.management.readonly,https://www.googleapis.com/auth/servicecontrol,https://www.googleapis.com/auth/trace.append],resourceLabels:{goog-gke-node-pool-provisioning-model:on-demand},serviceAccount:default,shieldedInstanceConfig:{enableIntegrityMonitoring:true},tags:[tbdv1hkhkn033ook5bn7],windowsNodeConfig:{}}"
        },
        {
          "key": "Etag",
          "value": "d8e3ef5e-35cc-4534-8cff-2cb4ba794a30"
        },
        {
          "key": "InitialNodeCount",
          "value": "2"
        },
        {
          "key": "InstanceGroupUrls",
          "value": "https://www.googleapis.com/compute/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/instanceGroupManagers/gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-grp"
        },
        {
          "key": "Locations",
          "value": "asia-northeast3-a"
        },
        {
          "key": "Management",
          "value": "{autoRepair:true,autoUpgrade:true}"
        },
        {
          "key": "MaxPodsConstraint",
          "value": "{maxPodsPerNode:110}"
        },
        {
          "key": "Name",
          "value": "workers1"
        },
        {
          "key": "NetworkConfig",
          "value": "{networkTierConfig:{networkTier:NETWORK_TIER_DEFAULT},podIpv4CidrBlock:10.192.0.0/14,podRange:gke-tbv9dil6h10vfbvlarvl-pods-272025cb,subnetwork:projects/GCP_PROJECT_ID/regions/asia-northeast3/subnetworks/tbi7o8h1israbr7mctli}"
        },
        {
          "key": "PodIpv4CidrSize",
          "value": "24"
        },
        {
          "key": "SelfLink",
          "value": "https://container.googleapis.com/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/clusters/tbv9dil6h10vfbvlarvl/nodePools/workers1"
        },
        {
          "key": "Status",
          "value": "RUNNING"
        },
        {
          "key": "UpgradeSettings",
          "value": "{maxSurge:1,strategy:SURGE}"
        },
        {
          "key": "Version",
          "value": "1.34.12-gke.1776001"
        },
        {
          "key": "InstanceGroup_0",
          "value": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-grp"
        },
        {
          "key": "keypair",
          "value": "tbu1a8rup1lk6vn2lqlv"
        }
      ],
      "cspResourceName": "workers1",
      "cspResourceId": "workers1",
      "spiderViewK8sNodeGroupDetail": {
        "IId": {
          "NameId": "workers1",
          "SystemId": "workers1"
        },
        "ImageIID": {
          "NameId": "COS_CONTAINERD",
          "SystemId": "COS_CONTAINERD"
        },
        "VMSpecName": "c2d-highcpu-4",
        "RootDiskType": "pd-balanced",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tbu1a8rup1lk6vn2lqlv",
          "SystemId": "tbu1a8rup1lk6vn2lqlv"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 0,
        "MaxNodeSize": 0,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-1fnt",
            "SystemId": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-1fnt"
          },
          {
            "NameId": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-g6zm",
            "SystemId": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-g6zm"
          }
        ],
        "KeyValueList": [
          {
            "key": "Config",
            "value": "{bootDisk:{diskType:pd-balanced,sizeGb:100},diskSizeGb:100,diskType:pd-balanced,effectiveCgroupMode:EFFECTIVE_CGROUP_MODE_V2,imageType:COS_CONTAINERD,kubeletConfig:{maxParallelImagePulls:2},labels:{keypair:tbu1a8rup1lk6vn2lqlv},machineType:c2d-highcpu-4,metadata:{disable-legacy-endpoints:true},oauthScopes:[https://www.googleapis.com/auth/devstorage.read_only,https://www.googleapis.com/auth/logging.write,https://www.googleapis.com/auth/monitoring,https://www.googleapis.com/auth/service.management.readonly,https://www.googleapis.com/auth/servicecontrol,https://www.googleapis.com/auth/trace.append],resourceLabels:{goog-gke-node-pool-provisioning-model:on-demand},serviceAccount:default,shieldedInstanceConfig:{enableIntegrityMonitoring:true},tags:[tbdv1hkhkn033ook5bn7],windowsNodeConfig:{}}"
          },
          {
            "key": "Etag",
            "value": "d8e3ef5e-35cc-4534-8cff-2cb4ba794a30"
          },
          {
            "key": "InitialNodeCount",
            "value": "2"
          },
          {
            "key": "InstanceGroupUrls",
            "value": "https://www.googleapis.com/compute/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/instanceGroupManagers/gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-grp"
          },
          {
            "key": "Locations",
            "value": "asia-northeast3-a"
          },
          {
            "key": "Management",
            "value": "{autoRepair:true,autoUpgrade:true}"
          },
          {
            "key": "MaxPodsConstraint",
            "value": "{maxPodsPerNode:110}"
          },
          {
            "key": "Name",
            "value": "workers1"
          },
          {
            "key": "NetworkConfig",
            "value": "{networkTierConfig:{networkTier:NETWORK_TIER_DEFAULT},podIpv4CidrBlock:10.192.0.0/14,podRange:gke-tbv9dil6h10vfbvlarvl-pods-272025cb,subnetwork:projects/GCP_PROJECT_ID/regions/asia-northeast3/subnetworks/tbi7o8h1israbr7mctli}"
          },
          {
            "key": "PodIpv4CidrSize",
            "value": "24"
          },
          {
            "key": "SelfLink",
            "value": "https://container.googleapis.com/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/clusters/tbv9dil6h10vfbvlarvl/nodePools/workers1"
          },
          {
            "key": "Status",
            "value": "RUNNING"
          },
          {
            "key": "UpgradeSettings",
            "value": "{maxSurge:1,strategy:SURGE}"
          },
          {
            "key": "Version",
            "value": "1.34.12-gke.1776001"
          },
          {
            "key": "InstanceGroup_0",
            "value": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-grp"
          },
          {
            "key": "keypair",
            "value": "tbu1a8rup1lk6vn2lqlv"
          }
        ]
      }
    }
  ],
  "accessInfo": {
    "endpoint": "34.22.82.20",
    "kubeconfig": "apiVersion: v1\nkind: Config\nclusters:\n- cluster:\n    server: https://34.22.82.20\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUVMVENDQXBXZ0F3SUJBZ0lSQVBERHcxelRrMEZrZzdxSkdpc0ZjVFV3RFFZSktvWklodmNOQVFFTEJRQXcKTHpFdE1Dc0dBMVVFQXhNa05tSTBNRGxpTldFdE0yVmhaQzAwTkRjMkxUZzFPVEl0TmpBek5EQTVNamcxT0RRNApNQ0FYRFRJMk1USXhOVEEzTVRJek0xb1lEekl3TlRZeE1qQTNNRGd4TWpNeldqQXZNUzB3S3dZRFZRUURFeVEyCllqUXdPV0kxWVMwelpXRmtMVFEwTnpZdE9EVTVNaTAyTURNME1Ea3lPRFU0TkRnd2dnR2lNQTBHQ1NxR1NJYjMKRFFFQkFRVUFBNElCandBd2dnR0tBb0lCZ1FDM2kycllpSjVYcEVRcWFQR2krRWN2VXRoR0RZc2hwQ042eGUwQwp1NjZtSDdVZUFac0duSnZNaVFLWjN1NysxbVRENkw3MThNWFZYeUVuQUlmSlp3cXRLM3BVVkNmUmtsRk5wamR6ClhOaG9USDBGL0hRYUtKbXlWVTZicWczK3ZSOVpEdkpRdWpoN2I2M3dXL3dvUjhGS3dweGhJN2EyMlpjVHlqdVgKVytCTkR6Q3VhRmgyVzdic003WXB1amRIL1BUdHNaSnZRcWJzNFhrNU5rME9Qek1aemovNHdhRnVMek0wd0x0TApob1pSaUdBWkJBSkl0eDkzU1R5R0RHVG9YaVM1cUI3T2VOSUx6NmxRdnAzS2Q1bDFkWjZlYkYzT2IxckcrU0UzCnRiak15THB5RjNvbDY2cmZLekZnZGk0TkpqYUQ1OURGdkp4WUxQc3k5YWFGNDJjTXlJZVI5SCtvYmF5ODJTcTcKNEt3RGFLNEJoZmRzVG1yVGRHVklnOUc4OWhGb3BpVnN6NDh1aEtFcGFIOXNBYVM4MDliUmZGRFA1bHpXdlpSSwo0UU9ncmZOYU1zaEcxWCsyZUNnaWdVbFU5b3pqRm5Ka2JhMDgxRStsVnoyRmdWVjVMOU8wdm52d2hGYmx4NGhXCjZpTEh4M2dHK3pMT0MxdzhVOGpjaTE3RkExRUNBd0VBQWFOQ01FQXdEZ1lEVlIwUEFRSC9CQVFEQWdJRU1BOEcKQTFVZEV3RUIvd1FGTUFNQkFmOHdIUVlEVlIwT0JCWUVGSXE5c2VORi91eVR6U0dlTEFjeWcvN053Z0s1TUEwRwpDU3FHU0liM0RRRUJDd1VBQTRJQmdRQm5uTVYxaTNKczZudXMzTXgxQU0wZ0lQUlErRWdmRE5NNEhDVlkxZUxaCmRDVzZiUlh4ZlJ2SFFDVnBqOUpIVXVEdkhWejVLTVBuMjlvTXYyN2Q0KytldzgwTjBxT1FibE8vM1ZLcWZzYmUKamRPb1M3eTF4aGtRc0dHUVBCQnpja05nY0I5cnE2SmVQandwRGpYRElvc1R2Q0VGYU10NHg2R2xMR3NvU2NzbwppYXpHOWVrL0RmMmRyQldtQmhSVEdOMHFVY0JIbytydTRUbjJvV1hWYXJscXFnTFB0eGJnYW9WM1VySWVGRlRqCkFkM2IzbVh5bmg5QlExN1JaNTBFY2NUdVcrK3N6MG9Na2RnWVJqa29LbVJLS3pDbkpTU09xbEVDZ09XK1pPR1MKUGtCdy90a2ttTnE3dEw2UFRhN1JBWThSZnhLTXo2cHBmMFJibG1FNjJ3VEVZZW05bXZ1OFV4NTlkSzFQMXJuNwpsdTZqQWVjeVdSUUIxL0tob1cxdncwMDNsSFVJYUVEWitBUC9BUXdnTU1FeTRzSEFSTWZVV0IvTGkwMHl6Wkl0CnllaFNzenkvdm4ybUIrWDZ4SmpNYmM2bXgwdUphMVY0ZSs1WVZMRmMzUkxIbFh1RE44YlUxbDd2bjRudk1SaFMKZEtGSXNpK29mSFhjbllUSWlGalpMUFU9Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\n  name: gke_asia-northeast3-a_tbv9dil6h10vfbvlarvl\ncontexts:\n- context:\n    cluster: gke_asia-northeast3-a_tbv9dil6h10vfbvlarvl\n    user: gcp-dynamic-token\n  name: gke_asia-northeast3-a_tbv9dil6h10vfbvlarvl\ncurrent-context: gke_asia-northeast3-a_tbv9dil6h10vfbvlarvl\nusers:\n- name: gcp-dynamic-token\n  user:\n    exec:\n      apiVersion: client.authentication.k8s.io/v1\n      interactiveMode: Never\n      command: sh\n      args:\n      - -c\n      - \". ~/.cb-spider/.spider-credential \u0026\u0026 curl -s -u \\\"$SPIDER_USERNAME:$SPIDER_PASSWORD\\\" \\\"http://0.0.0.0:1024/spider/cluster/tbv9dil6h10vfbvlarvl/token?ConnectionName=gcp-asia-northeast3\\\"\"\n"
  },
  "addons": {
    "keyValueList": null
  },
  "status": "Active",
  "createdTime": "2026-12-15T08:12:31Z",
  "keyValueList": [
    {
      "key": "AddonsConfig",
      "value": "{dnsCacheConfig:{enabled:true},gcePersistentDiskCsiDriverConfig:{enabled:true},kubernetesDashboard:{disabled:true},networkPolicyConfig:{disabled:true}}"
    },
    {
      "key": "AnonymousAuthenticationConfig",
      "value": "{mode:ENABLED}"
    },
    {
      "key": "Autopilot",
      "value": "{}"
    },
    {
      "key": "Autoscaling",
      "value": "{autoprovisioningNodePoolDefaults:{imageType:COS_CONTAINERD,management:{autoRepair:true,autoUpgrade:true},oauthScopes:[https://www.googleapis.com/auth/devstorage.read_only,https://www.googleapis.com/auth/logging.write,https://www.googleapis.com/auth/monitoring,https://www.googleapis.com/auth/service.management.readonly,https://www.googleapis.com/auth/servicecontrol,https://www.googleapis.com/auth/trace.append],serviceAccount:default},autoscalingProfile:BALANCED}"
    },
    {
      "key": "ClusterIpv4Cidr",
      "value": "10.192.0.0/14"
    },
    {
      "key": "ControlPlaneEndpointsConfig",
      "value": "{dnsEndpointConfig:{endpoint:gke-272025cb9e4d4192a88854e6b6dd925f0dc4-222905318825.asia-northeast3-a.gke.goog},ipEndpointsConfig:{authorizedNetworksConfig:{},enablePublicEndpoint:true,enabled:true,privateEndpoint:10.0.1.2,publicEndpoint:34.22.82.20}}"
    },
    {
      "key": "CreateTime",
      "value": "2026-12-15T08:12:31+00:00"
    },
    {
      "key": "CurrentMasterVersion",
      "value": "1.34.12-gke.1776001"
    },
    {
      "key": "CurrentNodeCount",
      "value": "2"
    },
    {
      "key": "CurrentNodeVersion",
      "value": "1.34.12-gke.1776001"
    },
    {
      "key": "DatabaseEncryption",
      "value": "{currentState:CURRENT_STATE_DECRYPTED,state:DECRYPTED}"
    },
    {
      "key": "DefaultMaxPodsConstraint",
      "value": "{maxPodsPerNode:110}"
    },
    {
      "key": "EnableKubernetesAlpha",
      "value": "false"
    },
    {
      "key": "EnableTpu",
      "value": "false"
    },
    {
      "key": "Endpoint",
      "value": "34.22.82.20"
    },
    {
      "key": "EnterpriseConfig",
      "value": "{clusterTier:STANDARD}"
    },
    {
      "key": "Etag",
      "value": "43763312-db9f-4a5f-b7c8-39b30bcf4ee6"
    },
    {
      "key": "Id",
      "value": "272025cb9e4d4192a88854e6b6dd925f0dc4017a254f40ba85ef539dc6e550d9"
    },
    {
      "key": "InitialClusterVersion",
      "value": "1.34.12-gke.1776001"
    },
    {
      "key": "InitialNodeCount",
      "value": "0"
    },
    {
      "key": "InstanceGroupUrls",
      "value": "https://www.googleapis.com/compute/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/instanceGroupManagers/gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-grp"
    },
    {
      "key": "IpAllocationPolicy",
      "value": "{clusterIpv4Cidr:10.192.0.0/14,clusterIpv4CidrBlock:10.192.0.0/14,clusterSecondaryRangeName:gke-tbv9dil6h10vfbvlarvl-pods-272025cb,networkTierConfig:{networkTier:NETWORK_TIER_DEFAULT},podCidrOverprovisionConfig:{},servicesIpv4Cidr:34.118.224.0/20,servicesIpv4CidrBlock:34.118.224.0/20,stackType:IPV4,useIpAliases:true}"
    },
    {
      "key": "LabelFingerprint",
      "value": "e4acdafd"
    },
    {
      "key": "LegacyAbac",
      "value": "{}"
    },
    {
      "key": "Location",
      "value": "asia-northeast3-a"
    },
    {
      "key": "Locations",
      "value": "asia-northeast3-a"
    },
    {
      "key": "LoggingConfig",
      "value": "{componentConfig:{enableComponents:[SYSTEM_COMPONENTS,WORKLOADS]}}"
    },
    {
      "key": "LoggingService",
      "value": "logging.googleapis.com/kubernetes"
    },
    {
      "key": "MaintenancePolicy",
      "value": "{resourceVersion:e3b0c442}"
    },
    {
      "key": "MasterAuth",
      "value": "{clientCertificateConfig:{},clusterCaCertificate:LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUVMVENDQXBXZ0F3SUJBZ0lSQVBERHcxelRrMEZrZzdxSkdpc0ZjVFV3RFFZSktvWklodmNOQVFFTEJRQXcKTHpFdE1Dc0dBMVVFQXhNa05tSTBNRGxpTldFdE0yVmhaQzAwTkRjMkxUZzFPVEl0TmpBek5EQTVNamcxT0RRNApNQ0FYRFRJMk1USXhOVEEzTVRJek0xb1lEekl3TlRZeE1qQTNNRGd4TWpNeldqQXZNUzB3S3dZRFZRUURFeVEyCllqUXdPV0kxWVMwelpXRmtMVFEwTnpZdE9EVTVNaTAyTURNME1Ea3lPRFU0TkRnd2dnR2lNQTBHQ1NxR1NJYjMKRFFFQkFRVUFBNElCandBd2dnR0tBb0lCZ1FDM2kycllpSjVYcEVRcWFQR2krRWN2VXRoR0RZc2hwQ042eGUwQwp1NjZtSDdVZUFac0duSnZNaVFLWjN1NysxbVRENkw3MThNWFZYeUVuQUlmSlp3cXRLM3BVVkNmUmtsRk5wamR6ClhOaG9USDBGL0hRYUtKbXlWVTZicWczK3ZSOVpEdkpRdWpoN2I2M3dXL3dvUjhGS3dweGhJN2EyMlpjVHlqdVgKVytCTkR6Q3VhRmgyVzdic003WXB1amRIL1BUdHNaSnZRcWJzNFhrNU5rME9Qek1aemovNHdhRnVMek0wd0x0TApob1pSaUdBWkJBSkl0eDkzU1R5R0RHVG9YaVM1cUI3T2VOSUx6NmxRdnAzS2Q1bDFkWjZlYkYzT2IxckcrU0UzCnRiak15THB5RjNvbDY2cmZLekZnZGk0TkpqYUQ1OURGdkp4WUxQc3k5YWFGNDJjTXlJZVI5SCtvYmF5ODJTcTcKNEt3RGFLNEJoZmRzVG1yVGRHVklnOUc4OWhGb3BpVnN6NDh1aEtFcGFIOXNBYVM4MDliUmZGRFA1bHpXdlpSSwo0UU9ncmZOYU1zaEcxWCsyZUNnaWdVbFU5b3pqRm5Ka2JhMDgxRStsVnoyRmdWVjVMOU8wdm52d2hGYmx4NGhXCjZpTEh4M2dHK3pMT0MxdzhVOGpjaTE3RkExRUNBd0VBQWFOQ01FQXdEZ1lEVlIwUEFRSC9CQVFEQWdJRU1BOEcKQTFVZEV3RUIvd1FGTUFNQkFmOHdIUVlEVlIwT0JCWUVGSXE5c2VORi91eVR6U0dlTEFjeWcvN053Z0s1TUEwRwpDU3FHU0liM0RRRUJDd1VBQTRJQmdRQm5uTVYxaTNKczZudXMzTXgxQU0wZ0lQUlErRWdmRE5NNEhDVlkxZUxaCmRDVzZiUlh4ZlJ2SFFDVnBqOUpIVXVEdkhWejVLTVBuMjlvTXYyN2Q0KytldzgwTjBxT1FibE8vM1ZLcWZzYmUKamRPb1M3eTF4aGtRc0dHUVBCQnpja05nY0I5cnE2SmVQandwRGpYRElvc1R2Q0VGYU10NHg2R2xMR3NvU2NzbwppYXpHOWVrL0RmMmRyQldtQmhSVEdOMHFVY0JIbytydTRUbjJvV1hWYXJscXFnTFB0eGJnYW9WM1VySWVGRlRqCkFkM2IzbVh5bmg5QlExN1JaNTBFY2NUdVcrK3N6MG9Na2RnWVJqa29LbVJLS3pDbkpTU09xbEVDZ09XK1pPR1MKUGtCdy90a2ttTnE3dEw2UFRhN1JBWThSZnhLTXo2cHBmMFJibG1FNjJ3VEVZZW05bXZ1OFV4NTlkSzFQMXJuNwpsdTZqQWVjeVdSUUIxL0tob1cxdncwMDNsSFVJYUVEWitBUC9BUXdnTU1FeTRzSEFSTWZVV0IvTGkwMHl6Wkl0CnllaFNzenkvdm4ybUIrWDZ4SmpNYmM2bXgwdUphMVY0ZSs1WVZMRmMzUkxIbFh1RE44YlUxbDd2bjRudk1SaFMKZEtGSXNpK29mSFhjbllUSWlGalpMUFU9Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K}"
    },
    {
      "key": "MasterAuthorizedNetworksConfig",
      "value": "{}"
    },
    {
      "key": "MonitoringConfig",
      "value": "{advancedDatapathObservabilityConfig:{},componentConfig:{enableComponents:[SYSTEM_COMPONENTS,STORAGE,HPA,POD,DAEMONSET,DEPLOYMENT,STATEFULSET,CADVISOR,KUBELET,DCGM,JOBSET]},managedPrometheusConfig:{enabled:true}}"
    },
    {
      "key": "MonitoringService",
      "value": "monitoring.googleapis.com/kubernetes"
    },
    {
      "key": "Name",
      "value": "tbv9dil6h10vfbvlarvl"
    },
    {
      "key": "Network",
      "value": "tbdn5onoepr5gihr884h"
    },
    {
      "key": "NetworkConfig",
      "value": "{network:projects/GCP_PROJECT_ID/global/networks/tbdn5onoepr5gihr884h,serviceExternalIpsConfig:{},subnetwork:projects/GCP_PROJECT_ID/regions/asia-northeast3/subnetworks/tbi7o8h1israbr7mctli}"
    },
    {
      "key": "NodeConfig",
      "value": "{bootDisk:{diskType:pd-balanced,sizeGb:100},diskSizeGb:100,diskType:pd-balanced,effectiveCgroupMode:EFFECTIVE_CGROUP_MODE_V2,imageType:COS_CONTAINERD,kubeletConfig:{maxParallelImagePulls:2},labels:{keypair:tbu1a8rup1lk6vn2lqlv},machineType:c2d-highcpu-4,metadata:{disable-legacy-endpoints:true},oauthScopes:[https://www.googleapis.com/auth/devstorage.read_only,https://www.googleapis.com/auth/logging.write,https://www.googleapis.com/auth/monitoring,https://www.googleapis.com/auth/service.management.readonly,https://www.googleapis.com/auth/servicecontrol,https://www.googleapis.com/auth/trace.append],resourceLabels:{goog-gke-node-pool-provisioning-model:on-demand},serviceAccount:default,shieldedInstanceConfig:{enableIntegrityMonitoring:true},tags:[tbdv1hkhkn033ook5bn7],windowsNodeConfig:{}}"
    },
    {
      "key": "NodeIpv4CidrSize",
      "value": "0"
    },
    {
      "key": "NodePoolAutoConfig",
      "value": "{nodeKubeletConfig:{}}"
    },
    {
      "key": "NodePoolDefaults",
      "value": "{nodeConfigDefaults:{loggingConfig:{variantConfig:{variant:DEFAULT}},nodeKubeletConfig:{}}}"
    },
    {
      "key": "NodePools",
      "value": "{config:{bootDisk:{diskType:pd-balanced,sizeGb:100},diskSizeGb:100,diskType:pd-balanced,effectiveCgroupMode:EFFECTIVE_CGROUP_MODE_V2,imageType:COS_CONTAINERD,kubeletConfig:{maxParallelImagePulls:2},labels:{keypair:tbu1a8rup1lk6vn2lqlv},machineType:c2d-highcpu-4,metadata:{disable-legacy-endpoints:true},oauthScopes:[https://www.googleapis.com/auth/devstorage.read_only,https://www.googleapis.com/auth/logging.write,https://www.googleapis.com/auth/monitoring,https://www.googleapis.com/auth/service.management.readonly,https://www.googleapis.com/auth/servicecontrol,https://www.googleapis.com/auth/trace.append],resourceLabels:{goog-gke-node-pool-provisioning-model:on-demand},serviceAccount:default,shieldedInstanceConfig:{enableIntegrityMonitoring:true},tags:[tbdv1hkhkn033ook5bn7],windowsNodeConfig:{}},etag:d8e3ef5e-35cc-4534-8cff-2cb4ba794a30,initialNodeCount:2,instanceGroupUrls:[https://www.googleapis.com/compute/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/instanceGroupManagers/gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-grp],locations:[asia-northeast3-a],management:{autoRepair:true,autoUpgrade:true},maxPodsConstraint:{maxPodsPerNode:110},name:workers1,networkConfig:{networkTierConfig:{networkTier:NETWORK_TIER_DEFAULT},podIpv4CidrBlock:10.192.0.0/14,podRange:gke-tbv9dil6h10vfbvlarvl-pods-272025cb,subnetwork:projects/GCP_PROJECT_ID/regions/asia-northeast3/subnetworks/tbi7o8h1israbr7mctli},podIpv4CidrSize:24,selfLink:https://container.googleapis.com/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/clusters/tbv9dil6h10vfbvlarvl/nodePools/workers1,status:RUNNING,upgradeSettings:{maxSurge:1,strategy:SURGE},version:1.34.12-gke.1776001}"
    },
    {
      "key": "NotificationConfig",
      "value": "{pubsub:{}}"
    },
    {
      "key": "PodAutoscaling",
      "value": "{hpaProfile:PERFORMANCE}"
    },
    {
      "key": "PrivateClusterConfig",
      "value": "{privateEndpoint:10.0.1.2,publicEndpoint:34.22.82.20}"
    },
    {
      "key": "RbacBindingConfig",
      "value": "{enableInsecureBindingSystemAuthenticated:true,enableInsecureBindingSystemUnauthenticated:true}"
    },
    {
      "key": "ReleaseChannel",
      "value": "{channel:STABLE}"
    },
    {
      "key": "ResourceLabels",
      "value": "{cb-spider-pmks-securitygroup-0:tbdv1hkhkn033ook5bn7}"
    },
    {
      "key": "SatisfiesPzi",
      "value": "false"
    },
    {
      "key": "SatisfiesPzs",
      "value": "false"
    },
    {
      "key": "SecurityPostureConfig",
      "value": "{mode:BASIC,vulnerabilityMode:VULNERABILITY_MODE_UNSPECIFIED}"
    },
    {
      "key": "SelfLink",
      "value": "https://container.googleapis.com/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/clusters/tbv9dil6h10vfbvlarvl"
    },
    {
      "key": "ServicesIpv4Cidr",
      "value": "34.118.224.0/20"
    },
    {
      "key": "ShieldedNodes",
      "value": "{enabled:true}"
    },
    {
      "key": "Status",
      "value": "RUNNING"
    },
    {
      "key": "Subnetwork",
      "value": "tbi7o8h1israbr7mctli"
    },
    {
      "key": "UserManagedKeysConfig",
      "value": "{}"
    },
    {
      "key": "Zone",
      "value": "asia-northeast3-a"
    }
  ],
  "cspResourceName": "tbv9dil6h10vfbvlarvl",
  "cspResourceId": "tbv9dil6h10vfbvlarvl",
  "spiderViewK8sClusterDetail": {
    "IId": {
      "NameId": "tbv9dil6h10vfbvlarvl",
      "SystemId": "tbv9dil6h10vfbvlarvl"
    },
    "Version": "1.34.12-gke.1776001",
    "Network": {
      "VpcIID": {
        "NameId": "tbdn5onoepr5gihr884h",
        "SystemId": "tbdn5onoepr5gihr884h"
      },
      "SubnetIIDs": [
        {
          "NameId": "tbi7o8h1israbr7mctli",
          "SystemId": "tbi7o8h1israbr7mctli"
        }
      ],
      "SecurityGroupIIDs": [
        {
          "NameId": "tbdv1hkhkn033ook5bn7",
          "SystemId": "tbdv1hkhkn033ook5bn7"
        }
      ],
      "KeyValueList": null
    },
    "NodeGroupList": [
      {
        "IId": {
          "NameId": "workers1",
          "SystemId": "workers1"
        },
        "ImageIID": {
          "NameId": "COS_CONTAINERD",
          "SystemId": "COS_CONTAINERD"
        },
        "VMSpecName": "c2d-highcpu-4",
        "RootDiskType": "pd-balanced",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tbu1a8rup1lk6vn2lqlv",
          "SystemId": "tbu1a8rup1lk6vn2lqlv"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 0,
        "MaxNodeSize": 0,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-1fnt",
            "SystemId": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-1fnt"
          },
          {
            "NameId": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-g6zm",
            "SystemId": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-g6zm"
          }
        ],
        "KeyValueList": [
          {
            "key": "Config",
            "value": "{bootDisk:{diskType:pd-balanced,sizeGb:100},diskSizeGb:100,diskType:pd-balanced,effectiveCgroupMode:EFFECTIVE_CGROUP_MODE_V2,imageType:COS_CONTAINERD,kubeletConfig:{maxParallelImagePulls:2},labels:{keypair:tbu1a8rup1lk6vn2lqlv},machineType:c2d-highcpu-4,metadata:{disable-legacy-endpoints:true},oauthScopes:[https://www.googleapis.com/auth/devstorage.read_only,https://www.googleapis.com/auth/logging.write,https://www.googleapis.com/auth/monitoring,https://www.googleapis.com/auth/service.management.readonly,https://www.googleapis.com/auth/servicecontrol,https://www.googleapis.com/auth/trace.append],resourceLabels:{goog-gke-node-pool-provisioning-model:on-demand},serviceAccount:default,shieldedInstanceConfig:{enableIntegrityMonitoring:true},tags:[tbdv1hkhkn033ook5bn7],windowsNodeConfig:{}}"
          },
          {
            "key": "Etag",
            "value": "d8e3ef5e-35cc-4534-8cff-2cb4ba794a30"
          },
          {
            "key": "InitialNodeCount",
            "value": "2"
          },
          {
            "key": "InstanceGroupUrls",
            "value": "https://www.googleapis.com/compute/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/instanceGroupManagers/gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-grp"
          },
          {
            "key": "Locations",
            "value": "asia-northeast3-a"
          },
          {
            "key": "Management",
            "value": "{autoRepair:true,autoUpgrade:true}"
          },
          {
            "key": "MaxPodsConstraint",
            "value": "{maxPodsPerNode:110}"
          },
          {
            "key": "Name",
            "value": "workers1"
          },
          {
            "key": "NetworkConfig",
            "value": "{networkTierConfig:{networkTier:NETWORK_TIER_DEFAULT},podIpv4CidrBlock:10.192.0.0/14,podRange:gke-tbv9dil6h10vfbvlarvl-pods-272025cb,subnetwork:projects/GCP_PROJECT_ID/regions/asia-northeast3/subnetworks/tbi7o8h1israbr7mctli}"
          },
          {
            "key": "PodIpv4CidrSize",
            "value": "24"
          },
          {
            "key": "SelfLink",
            "value": "https://container.googleapis.com/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/clusters/tbv9dil6h10vfbvlarvl/nodePools/workers1"
          },
          {
            "key": "Status",
            "value": "RUNNING"
          },
          {
            "key": "UpgradeSettings",
            "value": "{maxSurge:1,strategy:SURGE}"
          },
          {
            "key": "Version",
            "value": "1.34.12-gke.1776001"
          },
          {
            "key": "InstanceGroup_0",
            "value": "gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-grp"
          },
          {
            "key": "keypair",
            "value": "tbu1a8rup1lk6vn2lqlv"
          }
        ]
      }
    ],
    "AccessInfo": {
      "Endpoint": "34.22.82.20",
      "Kubeconfig": "apiVersion: v1\nkind: Config\nclusters:\n- cluster:\n    server: https://34.22.82.20\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUVMVENDQXBXZ0F3SUJBZ0lSQVBERHcxelRrMEZrZzdxSkdpc0ZjVFV3RFFZSktvWklodmNOQVFFTEJRQXcKTHpFdE1Dc0dBMVVFQXhNa05tSTBNRGxpTldFdE0yVmhaQzAwTkRjMkxUZzFPVEl0TmpBek5EQTVNamcxT0RRNApNQ0FYRFRJMk1USXhOVEEzTVRJek0xb1lEekl3TlRZeE1qQTNNRGd4TWpNeldqQXZNUzB3S3dZRFZRUURFeVEyCllqUXdPV0kxWVMwelpXRmtMVFEwTnpZdE9EVTVNaTAyTURNME1Ea3lPRFU0TkRnd2dnR2lNQTBHQ1NxR1NJYjMKRFFFQkFRVUFBNElCandBd2dnR0tBb0lCZ1FDM2kycllpSjVYcEVRcWFQR2krRWN2VXRoR0RZc2hwQ042eGUwQwp1NjZtSDdVZUFac0duSnZNaVFLWjN1NysxbVRENkw3MThNWFZYeUVuQUlmSlp3cXRLM3BVVkNmUmtsRk5wamR6ClhOaG9USDBGL0hRYUtKbXlWVTZicWczK3ZSOVpEdkpRdWpoN2I2M3dXL3dvUjhGS3dweGhJN2EyMlpjVHlqdVgKVytCTkR6Q3VhRmgyVzdic003WXB1amRIL1BUdHNaSnZRcWJzNFhrNU5rME9Qek1aemovNHdhRnVMek0wd0x0TApob1pSaUdBWkJBSkl0eDkzU1R5R0RHVG9YaVM1cUI3T2VOSUx6NmxRdnAzS2Q1bDFkWjZlYkYzT2IxckcrU0UzCnRiak15THB5RjNvbDY2cmZLekZnZGk0TkpqYUQ1OURGdkp4WUxQc3k5YWFGNDJjTXlJZVI5SCtvYmF5ODJTcTcKNEt3RGFLNEJoZmRzVG1yVGRHVklnOUc4OWhGb3BpVnN6NDh1aEtFcGFIOXNBYVM4MDliUmZGRFA1bHpXdlpSSwo0UU9ncmZOYU1zaEcxWCsyZUNnaWdVbFU5b3pqRm5Ka2JhMDgxRStsVnoyRmdWVjVMOU8wdm52d2hGYmx4NGhXCjZpTEh4M2dHK3pMT0MxdzhVOGpjaTE3RkExRUNBd0VBQWFOQ01FQXdEZ1lEVlIwUEFRSC9CQVFEQWdJRU1BOEcKQTFVZEV3RUIvd1FGTUFNQkFmOHdIUVlEVlIwT0JCWUVGSXE5c2VORi91eVR6U0dlTEFjeWcvN053Z0s1TUEwRwpDU3FHU0liM0RRRUJDd1VBQTRJQmdRQm5uTVYxaTNKczZudXMzTXgxQU0wZ0lQUlErRWdmRE5NNEhDVlkxZUxaCmRDVzZiUlh4ZlJ2SFFDVnBqOUpIVXVEdkhWejVLTVBuMjlvTXYyN2Q0KytldzgwTjBxT1FibE8vM1ZLcWZzYmUKamRPb1M3eTF4aGtRc0dHUVBCQnpja05nY0I5cnE2SmVQandwRGpYRElvc1R2Q0VGYU10NHg2R2xMR3NvU2NzbwppYXpHOWVrL0RmMmRyQldtQmhSVEdOMHFVY0JIbytydTRUbjJvV1hWYXJscXFnTFB0eGJnYW9WM1VySWVGRlRqCkFkM2IzbVh5bmg5QlExN1JaNTBFY2NUdVcrK3N6MG9Na2RnWVJqa29LbVJLS3pDbkpTU09xbEVDZ09XK1pPR1MKUGtCdy90a2ttTnE3dEw2UFRhN1JBWThSZnhLTXo2cHBmMFJibG1FNjJ3VEVZZW05bXZ1OFV4NTlkSzFQMXJuNwpsdTZqQWVjeVdSUUIxL0tob1cxdncwMDNsSFVJYUVEWitBUC9BUXdnTU1FeTRzSEFSTWZVV0IvTGkwMHl6Wkl0CnllaFNzenkvdm4ybUIrWDZ4SmpNYmM2bXgwdUphMVY0ZSs1WVZMRmMzUkxIbFh1RE44YlUxbDd2bjRudk1SaFMKZEtGSXNpK29mSFhjbllUSWlGalpMUFU9Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\n  name: gke_asia-northeast3-a_tbv9dil6h10vfbvlarvl\ncontexts:\n- context:\n    cluster: gke_asia-northeast3-a_tbv9dil6h10vfbvlarvl\n    user: gcp-dynamic-token\n  name: gke_asia-northeast3-a_tbv9dil6h10vfbvlarvl\ncurrent-context: gke_asia-northeast3-a_tbv9dil6h10vfbvlarvl\nusers:\n- name: gcp-dynamic-token\n  user:\n    exec:\n      apiVersion: client.authentication.k8s.io/v1\n      interactiveMode: Never\n      command: sh\n      args:\n      - -c\n      - \". ~/.cb-spider/.spider-credential \u0026\u0026 curl -s -u \\\"$SPIDER_USERNAME:$SPIDER_PASSWORD\\\" \\\"http://0.0.0.0:1024/spider/cluster/tbv9dil6h10vfbvlarvl/token?ConnectionName=gcp-asia-northeast3\\\"\"\n"
    },
    "Addons": {
      "KeyValueList": null
    },
    "Status": "Active",
    "CreatedTime": "2026-12-15T08:12:31Z",
    "KeyValueList": [
      {
        "key": "AddonsConfig",
        "value": "{dnsCacheConfig:{enabled:true},gcePersistentDiskCsiDriverConfig:{enabled:true},kubernetesDashboard:{disabled:true},networkPolicyConfig:{disabled:true}}"
      },
      {
        "key": "AnonymousAuthenticationConfig",
        "value": "{mode:ENABLED}"
      },
      {
        "key": "Autopilot",
        "value": "{}"
      },
      {
        "key": "Autoscaling",
        "value": "{autoprovisioningNodePoolDefaults:{imageType:COS_CONTAINERD,management:{autoRepair:true,autoUpgrade:true},oauthScopes:[https://www.googleapis.com/auth/devstorage.read_only,https://www.googleapis.com/auth/logging.write,https://www.googleapis.com/auth/monitoring,https://www.googleapis.com/auth/service.management.readonly,https://www.googleapis.com/auth/servicecontrol,https://www.googleapis.com/auth/trace.append],serviceAccount:default},autoscalingProfile:BALANCED}"
      },
      {
        "key": "ClusterIpv4Cidr",
        "value": "10.192.0.0/14"
      },
      {
        "key": "ControlPlaneEndpointsConfig",
        "value": "{dnsEndpointConfig:{endpoint:gke-272025cb9e4d4192a88854e6b6dd925f0dc4-222905318825.asia-northeast3-a.gke.goog},ipEndpointsConfig:{authorizedNetworksConfig:{},enablePublicEndpoint:true,enabled:true,privateEndpoint:10.0.1.2,publicEndpoint:34.22.82.20}}"
      },
      {
        "key": "CreateTime",
        "value": "2026-12-15T08:12:31+00:00"
      },
      {
        "key": "CurrentMasterVersion",
        "value": "1.34.12-gke.1776001"
      },
      {
        "key": "CurrentNodeCount",
        "value": "2"
      },
      {
        "key": "CurrentNodeVersion",
        "value": "1.34.12-gke.1776001"
      },
      {
        "key": "DatabaseEncryption",
        "value": "{currentState:CURRENT_STATE_DECRYPTED,state:DECRYPTED}"
      },
      {
        "key": "DefaultMaxPodsConstraint",
        "value": "{maxPodsPerNode:110}"
      },
      {
        "key": "EnableKubernetesAlpha",
        "value": "false"
      },
      {
        "key": "EnableTpu",
        "value": "false"
      },
      {
        "key": "Endpoint",
        "value": "34.22.82.20"
      },
      {
        "key": "EnterpriseConfig",
        "value": "{clusterTier:STANDARD}"
      },
      {
        "key": "Etag",
        "value": "43763312-db9f-4a5f-b7c8-39b30bcf4ee6"
      },
      {
        "key": "Id",
        "value": "272025cb9e4d4192a88854e6b6dd925f0dc4017a254f40ba85ef539dc6e550d9"
      },
      {
        "key": "InitialClusterVersion",
        "value": "1.34.12-gke.1776001"
      },
      {
        "key": "InitialNodeCount",
        "value": "0"
      },
      {
        "key": "InstanceGroupUrls",
        "value": "https://www.googleapis.com/compute/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/instanceGroupManagers/gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-grp"
      },
      {
        "key": "IpAllocationPolicy",
        "value": "{clusterIpv4Cidr:10.192.0.0/14,clusterIpv4CidrBlock:10.192.0.0/14,clusterSecondaryRangeName:gke-tbv9dil6h10vfbvlarvl-pods-272025cb,networkTierConfig:{networkTier:NETWORK_TIER_DEFAULT},podCidrOverprovisionConfig:{},servicesIpv4Cidr:34.118.224.0/20,servicesIpv4CidrBlock:34.118.224.0/20,stackType:IPV4,useIpAliases:true}"
      },
      {
        "key": "LabelFingerprint",
        "value": "e4acdafd"
      },
      {
        "key": "LegacyAbac",
        "value": "{}"
      },
      {
        "key": "Location",
        "value": "asia-northeast3-a"
      },
      {
        "key": "Locations",
        "value": "asia-northeast3-a"
      },
      {
        "key": "LoggingConfig",
        "value": "{componentConfig:{enableComponents:[SYSTEM_COMPONENTS,WORKLOADS]}}"
      },
      {
        "key": "LoggingService",
        "value": "logging.googleapis.com/kubernetes"
      },
      {
        "key": "MaintenancePolicy",
        "value": "{resourceVersion:e3b0c442}"
      },
      {
        "key": "MasterAuth",
        "value": "{clientCertificateConfig:{},clusterCaCertificate:LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUVMVENDQXBXZ0F3SUJBZ0lSQVBERHcxelRrMEZrZzdxSkdpc0ZjVFV3RFFZSktvWklodmNOQVFFTEJRQXcKTHpFdE1Dc0dBMVVFQXhNa05tSTBNRGxpTldFdE0yVmhaQzAwTkRjMkxUZzFPVEl0TmpBek5EQTVNamcxT0RRNApNQ0FYRFRJMk1USXhOVEEzTVRJek0xb1lEekl3TlRZeE1qQTNNRGd4TWpNeldqQXZNUzB3S3dZRFZRUURFeVEyCllqUXdPV0kxWVMwelpXRmtMVFEwTnpZdE9EVTVNaTAyTURNME1Ea3lPRFU0TkRnd2dnR2lNQTBHQ1NxR1NJYjMKRFFFQkFRVUFBNElCandBd2dnR0tBb0lCZ1FDM2kycllpSjVYcEVRcWFQR2krRWN2VXRoR0RZc2hwQ042eGUwQwp1NjZtSDdVZUFac0duSnZNaVFLWjN1NysxbVRENkw3MThNWFZYeUVuQUlmSlp3cXRLM3BVVkNmUmtsRk5wamR6ClhOaG9USDBGL0hRYUtKbXlWVTZicWczK3ZSOVpEdkpRdWpoN2I2M3dXL3dvUjhGS3dweGhJN2EyMlpjVHlqdVgKVytCTkR6Q3VhRmgyVzdic003WXB1amRIL1BUdHNaSnZRcWJzNFhrNU5rME9Qek1aemovNHdhRnVMek0wd0x0TApob1pSaUdBWkJBSkl0eDkzU1R5R0RHVG9YaVM1cUI3T2VOSUx6NmxRdnAzS2Q1bDFkWjZlYkYzT2IxckcrU0UzCnRiak15THB5RjNvbDY2cmZLekZnZGk0TkpqYUQ1OURGdkp4WUxQc3k5YWFGNDJjTXlJZVI5SCtvYmF5ODJTcTcKNEt3RGFLNEJoZmRzVG1yVGRHVklnOUc4OWhGb3BpVnN6NDh1aEtFcGFIOXNBYVM4MDliUmZGRFA1bHpXdlpSSwo0UU9ncmZOYU1zaEcxWCsyZUNnaWdVbFU5b3pqRm5Ka2JhMDgxRStsVnoyRmdWVjVMOU8wdm52d2hGYmx4NGhXCjZpTEh4M2dHK3pMT0MxdzhVOGpjaTE3RkExRUNBd0VBQWFOQ01FQXdEZ1lEVlIwUEFRSC9CQVFEQWdJRU1BOEcKQTFVZEV3RUIvd1FGTUFNQkFmOHdIUVlEVlIwT0JCWUVGSXE5c2VORi91eVR6U0dlTEFjeWcvN053Z0s1TUEwRwpDU3FHU0liM0RRRUJDd1VBQTRJQmdRQm5uTVYxaTNKczZudXMzTXgxQU0wZ0lQUlErRWdmRE5NNEhDVlkxZUxaCmRDVzZiUlh4ZlJ2SFFDVnBqOUpIVXVEdkhWejVLTVBuMjlvTXYyN2Q0KytldzgwTjBxT1FibE8vM1ZLcWZzYmUKamRPb1M3eTF4aGtRc0dHUVBCQnpja05nY0I5cnE2SmVQandwRGpYRElvc1R2Q0VGYU10NHg2R2xMR3NvU2NzbwppYXpHOWVrL0RmMmRyQldtQmhSVEdOMHFVY0JIbytydTRUbjJvV1hWYXJscXFnTFB0eGJnYW9WM1VySWVGRlRqCkFkM2IzbVh5bmg5QlExN1JaNTBFY2NUdVcrK3N6MG9Na2RnWVJqa29LbVJLS3pDbkpTU09xbEVDZ09XK1pPR1MKUGtCdy90a2ttTnE3dEw2UFRhN1JBWThSZnhLTXo2cHBmMFJibG1FNjJ3VEVZZW05bXZ1OFV4NTlkSzFQMXJuNwpsdTZqQWVjeVdSUUIxL0tob1cxdncwMDNsSFVJYUVEWitBUC9BUXdnTU1FeTRzSEFSTWZVV0IvTGkwMHl6Wkl0CnllaFNzenkvdm4ybUIrWDZ4SmpNYmM2bXgwdUphMVY0ZSs1WVZMRmMzUkxIbFh1RE44YlUxbDd2bjRudk1SaFMKZEtGSXNpK29mSFhjbllUSWlGalpMUFU9Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K}"
      },
      {
        "key": "MasterAuthorizedNetworksConfig",
        "value": "{}"
      },
      {
        "key": "MonitoringConfig",
        "value": "{advancedDatapathObservabilityConfig:{},componentConfig:{enableComponents:[SYSTEM_COMPONENTS,STORAGE,HPA,POD,DAEMONSET,DEPLOYMENT,STATEFULSET,CADVISOR,KUBELET,DCGM,JOBSET]},managedPrometheusConfig:{enabled:true}}"
      },
      {
        "key": "MonitoringService",
        "value": "monitoring.googleapis.com/kubernetes"
      },
      {
        "key": "Name",
        "value": "tbv9dil6h10vfbvlarvl"
      },
      {
        "key": "Network",
        "value": "tbdn5onoepr5gihr884h"
      },
      {
        "key": "NetworkConfig",
        "value": "{network:projects/GCP_PROJECT_ID/global/networks/tbdn5onoepr5gihr884h,serviceExternalIpsConfig:{},subnetwork:projects/GCP_PROJECT_ID/regions/asia-northeast3/subnetworks/tbi7o8h1israbr7mctli}"
      },
      {
        "key": "NodeConfig",
        "value": "{bootDisk:{diskType:pd-balanced,sizeGb:100},diskSizeGb:100,diskType:pd-balanced,effectiveCgroupMode:EFFECTIVE_CGROUP_MODE_V2,imageType:COS_CONTAINERD,kubeletConfig:{maxParallelImagePulls:2},labels:{keypair:tbu1a8rup1lk6vn2lqlv},machineType:c2d-highcpu-4,metadata:{disable-legacy-endpoints:true},oauthScopes:[https://www.googleapis.com/auth/devstorage.read_only,https://www.googleapis.com/auth/logging.write,https://www.googleapis.com/auth/monitoring,https://www.googleapis.com/auth/service.management.readonly,https://www.googleapis.com/auth/servicecontrol,https://www.googleapis.com/auth/trace.append],resourceLabels:{goog-gke-node-pool-provisioning-model:on-demand},serviceAccount:default,shieldedInstanceConfig:{enableIntegrityMonitoring:true},tags:[tbdv1hkhkn033ook5bn7],windowsNodeConfig:{}}"
      },
      {
        "key": "NodeIpv4CidrSize",
        "value": "0"
      },
      {
        "key": "NodePoolAutoConfig",
        "value": "{nodeKubeletConfig:{}}"
      },
      {
        "key": "NodePoolDefaults",
        "value": "{nodeConfigDefaults:{loggingConfig:{variantConfig:{variant:DEFAULT}},nodeKubeletConfig:{}}}"
      },
      {
        "key": "NodePools",
        "value": "{config:{bootDisk:{diskType:pd-balanced,sizeGb:100},diskSizeGb:100,diskType:pd-balanced,effectiveCgroupMode:EFFECTIVE_CGROUP_MODE_V2,imageType:COS_CONTAINERD,kubeletConfig:{maxParallelImagePulls:2},labels:{keypair:tbu1a8rup1lk6vn2lqlv},machineType:c2d-highcpu-4,metadata:{disable-legacy-endpoints:true},oauthScopes:[https://www.googleapis.com/auth/devstorage.read_only,https://www.googleapis.com/auth/logging.write,https://www.googleapis.com/auth/monitoring,https://www.googleapis.com/auth/service.management.readonly,https://www.googleapis.com/auth/servicecontrol,https://www.googleapis.com/auth/trace.append],resourceLabels:{goog-gke-node-pool-provisioning-model:on-demand},serviceAccount:default,shieldedInstanceConfig:{enableIntegrityMonitoring:true},tags:[tbdv1hkhkn033ook5bn7],windowsNodeConfig:{}},etag:d8e3ef5e-35cc-4534-8cff-2cb4ba794a30,initialNodeCount:2,instanceGroupUrls:[https://www.googleapis.com/compute/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/instanceGroupManagers/gke-tbv9dil6h10vfbvlarvl-workers1-8058c84d-grp],locations:[asia-northeast3-a],management:{autoRepair:true,autoUpgrade:true},maxPodsConstraint:{maxPodsPerNode:110},name:workers1,networkConfig:{networkTierConfig:{networkTier:NETWORK_TIER_DEFAULT},podIpv4CidrBlock:10.192.0.0/14,podRange:gke-tbv9dil6h10vfbvlarvl-pods-272025cb,subnetwork:projects/GCP_PROJECT_ID/regions/asia-northeast3/subnetworks/tbi7o8h1israbr7mctli},podIpv4CidrSize:24,selfLink:https://container.googleapis.com/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/clusters/tbv9dil6h10vfbvlarvl/nodePools/workers1,status:RUNNING,upgradeSettings:{maxSurge:1,strategy:SURGE},version:1.34.12-gke.1776001}"
      },
      {
        "key": "NotificationConfig",
        "value": "{pubsub:{}}"
      },
      {
        "key": "PodAutoscaling",
        "value": "{hpaProfile:PERFORMANCE}"
      },
      {
        "key": "PrivateClusterConfig",
        "value": "{privateEndpoint:10.0.1.2,publicEndpoint:34.22.82.20}"
      },
      {
        "key": "RbacBindingConfig",
        "value": "{enableInsecureBindingSystemAuthenticated:true,enableInsecureBindingSystemUnauthenticated:true}"
      },
      {
        "key": "ReleaseChannel",
        "value": "{channel:STABLE}"
      },
      {
        "key": "ResourceLabels",
        "value": "{cb-spider-pmks-securitygroup-0:tbdv1hkhkn033ook5bn7}"
      },
      {
        "key": "SatisfiesPzi",
        "value": "false"
      },
      {
        "key": "SatisfiesPzs",
        "value": "false"
      },
      {
        "key": "SecurityPostureConfig",
        "value": "{mode:BASIC,vulnerabilityMode:VULNERABILITY_MODE_UNSPECIFIED}"
      },
      {
        "key": "SelfLink",
        "value": "https://container.googleapis.com/v1/projects/GCP_PROJECT_ID/zones/asia-northeast3-a/clusters/tbv9dil6h10vfbvlarvl"
      },
      {
        "key": "ServicesIpv4Cidr",
        "value": "34.118.224.0/20"
      },
      {
        "key": "ShieldedNodes",
        "value": "{enabled:true}"
      },
      {
        "key": "Status",
        "value": "RUNNING"
      },
      {
        "key": "Subnetwork",
        "value": "tbi7o8h1israbr7mctli"
      },
      {
        "key": "UserManagedKeysConfig",
        "value": "{}"
      },
      {
        "key": "Zone",
        "value": "asia-northeast3-a"
      }
    ]
  }
}
```

</details>

