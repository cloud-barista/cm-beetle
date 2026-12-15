# CM-Beetle K8s Infra Migration Test Results - Tencent-Seoul

> [!NOTE]
> Full lifecycle against a real CSP: recommend -> validate -> migrate -> list -> get -> workload -> delete -> residual.

## Environment

- CSP / Region: tencent / ap-seoul
- CM-Beetle URL: http://localhost:8056
- CM-Beetle Version: v0.6.6
- Git Commit: e0b85ce
- Namespace: mig01
- Test Date: 2026-12-15 17:10:17 KST
- Cluster ID: mig05-on-prem-k8s-cluster

## Test result for TENCENT

### Test Results Summary

| Test | Step (Endpoint / Description) | Status | Duration | Details |
|------|-------------------------------|--------|----------|----------|
| 1 | `POST /beetle/recommendation/k8sCluster` | ✅ **PASS** | 907ms | Pass |
| 2 | `POST /beetle/validation/ns/mig01/k8sCluster` | ✅ **PASS** | 116ms | Pass |
| 3 | `POST /beetle/migration/ns/mig01/k8sCluster` | ✅ **PASS** | 4m30.126s | Pass |
| 4 | `GET /beetle/migration/ns/mig01/k8sCluster?option=id` | ✅ **PASS** | 14ms | Pass |
| 5 | `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 20ms | Pass |
| 6 | Workload Verification (Kubeconfig, K8s API, Nginx) | ✅ **PASS** | 6m23.241s | Pass |
| 7 | `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 24.541s | Pass |
| 8 | Residual Resource Check | ✅ **PASS** | 23ms | Pass |

**Overall Result**: 8/8 tests passed ✅

**Total Duration**: 11m18.988s

*Test executed on December 15, 2026 at 17:10:17 KST (2026-12-15 17:10:17 KST) using CM-Beetle automated test CLI*

---

## Step Details

### Step 1: `POST /beetle/recommendation/k8sCluster`

- **Duration**: 906ms
- **Status Code**: 200

- ℹ️  cluster: on-prem-k8s-cluster (version 1.32.2)
- ℹ️  node groups: 1
- ℹ️  node group[0] "workers1" spec=tencent+ap-seoul+bf1.large8 nodes=2

### Step 2: `POST /beetle/validation/ns/mig01/k8sCluster`

- **Duration**: 116ms
- **Status Code**: 200

- ✅ Target K8s infra model is valid for migration (0 issues)

### Step 3: `POST /beetle/migration/ns/mig01/k8sCluster`

- **Duration**: 4m30.125s
- **Status Code**: 202

- ℹ️  lineage: {SourceGroupId:sg-k8s-test SourceModelId:src-mdl-k8s-test PlanningModelId:plan-mdl-k8s-test TargetModelId:tgt-mdl-k8s-test}
- ℹ️  nameSeed: mig05
- ℹ️  async reqId: 1797322218372667389
- ℹ️  cluster id: mig05-on-prem-k8s-cluster
- ℹ️  elapsed: 4m30s
- ✅ status: Active

### Step 4: `GET /beetle/migration/ns/mig01/k8sCluster?option=id`

- **Duration**: 13ms
- **Status Code**: 200

- ✅ migrated cluster present in list (4 total)

### Step 5: `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 19ms
- **Status Code**: 200

- ✅ status: Active
- ✅ node group count matches recommendation: 1
- ✅ node group "workers1" matches (spec=tencent+ap-seoul+bf1.large8, nodes=2)
- ✅ version: 1.32.2 (recommended 1.32.2)
- ✅ label cm-migrated-at=2026-12-15T08:10:18Z
- ✅ label cm-source-group-id=sg-k8s-test
- ✅ label cm-source-model-id=src-mdl-k8s-test
- ✅ label cm-planning-model-id=plan-mdl-k8s-test
- ✅ label cm-target-model-id=tgt-mdl-k8s-test

### Step 6: Workload Verification (Kubeconfig, K8s API, Nginx)

- **Duration**: 6m23.24s

- ✅ kubeconfig obtained (server: https://lb-da9i0uu7-tpkb3w18qre7gl42.clb.kr-tencentclb.com)
- ℹ️  auth method: client certificate in kubeconfig
- ✅ API server reachable (v1.32.2-tke.15)
- ✅ 2 node(s) Ready, matching the recommendation
- ✅ nginx Deployment created
- ✅ nginx pod Running (attempt 1)
- ✅ LoadBalancer Service created
- ✅ LoadBalancer address assigned: lb-2z39fr9t-1nrv5p64q8bgsild.clb.kr-tencentclb.com
- ✅ nginx served over the LoadBalancer at lb-2z39fr9t-1nrv5p64q8bgsild.clb.kr-tencentclb.com (attempt 1)
- ✅ LoadBalancer Service removed
- ✅ nginx Deployment removed

### Step 7: `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 24.541s
- **Status Code**: 200

- ✅ deleted on attempt 1 (24s)

### Step 8: Residual Resource Check

- **Duration**: 23ms

- ℹ️  VNet mig05-k8s-vpc preserved (managed independently from cluster lifecycle)
- ℹ️  SecurityGroup mig05-k8s-sg preserved (managed independently from cluster lifecycle)
- ℹ️  SshKey mig05-k8s-sshkey preserved (managed independently from cluster lifecycle)

## Recommendation (input to migration)

<details>
  <summary> <ins>Click to see the recommendation</ins> </summary>

```json
{
  "status": "recommended",
  "description": "K8s cluster recommendation for tencent ap-seoul (source: v1.32.3 → target: v1.32.2)",
  "targetCloud": {
    "csp": "tencent",
    "region": "ap-seoul"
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
    "connectionName": "tencent-ap-seoul",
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
    "connectionName": "tencent-ap-seoul",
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
      "connectionName": "tencent-ap-seoul",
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
    "connectionName": "tencent-ap-seoul",
    "description": "Migrated from on-premise K8s cluster (v1.32.3, 2 workers)",
    "name": "on-prem-k8s-cluster",
    "version": "1.32.2",
    "vNetId": "",
    "subnetIds": null,
    "securityGroupIds": null,
    "k8sNodeGroupList": [
      {
        "name": "workers1",
        "imageId": "default",
        "specId": "tencent+ap-seoul+bf1.large8",
        "rootDiskType": "default",
        "rootDiskSize": 100,
        "sshKeyId": "",
        "onAutoScaling": "false",
        "desiredNodeSize": 2,
        "minNodeSize": 2,
        "maxNodeSize": 2,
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
  "id": "mig05-on-prem-k8s-cluster",
  "uid": "tb908iqhnto1ar7vlu04",
  "name": "mig05-on-prem-k8s-cluster",
  "connectionName": "tencent-ap-seoul",
  "connectionConfig": {
    "configName": "tencent-ap-seoul",
    "providerName": "tencent",
    "driverName": "tencent-driver-v1.0.so",
    "credentialName": "tencent",
    "credentialHolder": "admin",
    "regionZoneInfoName": "tencent-ap-seoul",
    "regionZoneInfo": {
      "assignedRegion": "ap-seoul",
      "assignedZone": "ap-seoul-1"
    },
    "regionDetail": {
      "regionId": "ap-seoul",
      "regionName": "ap-seoul",
      "description": "Seoul",
      "location": {
        "display": "South Korea (Seoul)",
        "latitude": 37.566536,
        "longitude": 126.977966
      },
      "zones": [
        "ap-seoul-1",
        "ap-seoul-2"
      ]
    },
    "regionRepresentative": true,
    "verified": true
  },
  "description": "Migrated from on-premise K8s cluster (v1.32.3, 2 workers)",
  "systemMessage": "",
  "label": {
    "cm-migrated-at": "2026-12-15T08:10:18Z",
    "cm-planning-model-id": "plan-mdl-k8s-test",
    "cm-source-group-id": "sg-k8s-test",
    "cm-source-model-id": "src-mdl-k8s-test",
    "cm-target-model-id": "tgt-mdl-k8s-test",
    "sys.connectionName": "tencent-ap-seoul",
    "sys.createdTime": "2026-12-15 08:10:22 +0000 UTC",
    "sys.cspResourceId": "cls-dxrgq3up",
    "sys.cspResourceName": "tb908iqhnto1ar7vlu04",
    "sys.description": "Migrated from on-premise K8s cluster (v1.32.3, 2 workers)",
    "sys.id": "mig05-on-prem-k8s-cluster",
    "sys.labelType": "k8s",
    "sys.manager": "cb-tumblebug",
    "sys.name": "mig05-on-prem-k8s-cluster",
    "sys.namespace": "mig01",
    "sys.uid": "tb908iqhnto1ar7vlu04",
    "sys.version": "1.32.2"
  },
  "systemLabel": "",
  "version": "1.32.2",
  "network": {
    "vNetId": "mig05-k8s-vpc",
    "subnetIds": [
      "mig05-k8s-subnet-a"
    ],
    "securityGroupIds": [
      "mig05-k8s-sg"
    ],
    "keyValueList": null
  },
  "k8sNodeGroupList": [
    {
      "id": "workers1",
      "name": "workers1",
      "imageId": "default",
      "specId": "tencent+ap-seoul+bf1.large8",
      "rootDiskType": "CLOUD_PREMIUM",
      "rootDiskSize": 100,
      "sshKeyId": "mig05-k8s-sshkey",
      "onAutoScaling": false,
      "desiredNodeSize": 2,
      "minNodeSize": 2,
      "maxNodeSize": 2,
      "status": "Active",
      "k8sNodes": [
        {
          "cspResourceName": "ins-7hg3hol3",
          "cspResourceId": "ins-7hg3hol3"
        },
        {
          "cspResourceName": "ins-c3kdw3mn",
          "cspResourceId": "ins-c3kdw3mn"
        }
      ],
      "keyValueList": [
        {
          "key": "NodePoolId",
          "value": "np-2jv6gmo1"
        },
        {
          "key": "Name",
          "value": "workers1"
        },
        {
          "key": "ClusterInstanceId",
          "value": "cls-dxrgq3up"
        },
        {
          "key": "LifeState",
          "value": "normal"
        },
        {
          "key": "LaunchConfigurationId",
          "value": "asc-ddd47gzt"
        },
        {
          "key": "AutoscalingGroupId",
          "value": "asg-82i18pbz"
        },
        {
          "key": "NodeCountSummary",
          "value": "{ManuallyAdded:{Joining:0,Initializing:0,Normal:0,Total:0},AutoscalingAdded:{Joining:0,Initializing:2,Normal:0,Total:2}}"
        },
        {
          "key": "AutoscalingGroupStatus",
          "value": "disabled"
        },
        {
          "key": "MaxNodesNum",
          "value": "2"
        },
        {
          "key": "MinNodesNum",
          "value": "2"
        },
        {
          "key": "DesiredNodesNum",
          "value": "2"
        },
        {
          "key": "RuntimeConfig",
          "value": "{RuntimeType:containerd,RuntimeVersion:1.6.9}"
        },
        {
          "key": "NodePoolOs",
          "value": "tlinux4_x86_64_public"
        },
        {
          "key": "OsCustomizeType",
          "value": "GENERAL"
        },
        {
          "key": "DesiredPodNum",
          "value": "256"
        },
        {
          "key": "Tags",
          "value": "{Key:CB-SPIDER-PMKS-SUBNET-ID,Value:subnet-1lrvn0ol}; {Key:CB-SPIDER-PMKS-SECURITYGROUP-ID,Value:sg-9za692aj}"
        },
        {
          "key": "DeletionProtection",
          "value": "false"
        },
        {
          "key": "ExtraArgs",
          "value": "{}"
        },
        {
          "key": "GPUArgs",
          "value": "{CUDA:{Name:,Version:},CUDNN:{Name:,Version:,DevName:,DocName:},CustomDriver:{Address:},Driver:{Name:,Version:},MIGEnable:false}"
        },
        {
          "key": "Unschedulable",
          "value": "0"
        }
      ],
      "cspResourceName": "workers1",
      "cspResourceId": "np-2jv6gmo1",
      "spiderViewK8sNodeGroupDetail": {
        "IId": {
          "NameId": "workers1",
          "SystemId": "np-2jv6gmo1"
        },
        "ImageIID": {
          "NameId": "img-6n21msk1",
          "SystemId": "img-6n21msk1"
        },
        "VMSpecName": "BF1.LARGE8",
        "RootDiskType": "CLOUD_PREMIUM",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tb74n59srho59g6c2vos",
          "SystemId": "skey-he9k5inv"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 2,
        "MaxNodeSize": 2,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "ins-7hg3hol3",
            "SystemId": "ins-7hg3hol3"
          },
          {
            "NameId": "ins-c3kdw3mn",
            "SystemId": "ins-c3kdw3mn"
          }
        ],
        "KeyValueList": [
          {
            "key": "NodePoolId",
            "value": "np-2jv6gmo1"
          },
          {
            "key": "Name",
            "value": "workers1"
          },
          {
            "key": "ClusterInstanceId",
            "value": "cls-dxrgq3up"
          },
          {
            "key": "LifeState",
            "value": "normal"
          },
          {
            "key": "LaunchConfigurationId",
            "value": "asc-ddd47gzt"
          },
          {
            "key": "AutoscalingGroupId",
            "value": "asg-82i18pbz"
          },
          {
            "key": "NodeCountSummary",
            "value": "{ManuallyAdded:{Joining:0,Initializing:0,Normal:0,Total:0},AutoscalingAdded:{Joining:0,Initializing:2,Normal:0,Total:2}}"
          },
          {
            "key": "AutoscalingGroupStatus",
            "value": "disabled"
          },
          {
            "key": "MaxNodesNum",
            "value": "2"
          },
          {
            "key": "MinNodesNum",
            "value": "2"
          },
          {
            "key": "DesiredNodesNum",
            "value": "2"
          },
          {
            "key": "RuntimeConfig",
            "value": "{RuntimeType:containerd,RuntimeVersion:1.6.9}"
          },
          {
            "key": "NodePoolOs",
            "value": "tlinux4_x86_64_public"
          },
          {
            "key": "OsCustomizeType",
            "value": "GENERAL"
          },
          {
            "key": "DesiredPodNum",
            "value": "256"
          },
          {
            "key": "Tags",
            "value": "{Key:CB-SPIDER-PMKS-SUBNET-ID,Value:subnet-1lrvn0ol}; {Key:CB-SPIDER-PMKS-SECURITYGROUP-ID,Value:sg-9za692aj}"
          },
          {
            "key": "DeletionProtection",
            "value": "false"
          },
          {
            "key": "ExtraArgs",
            "value": "{}"
          },
          {
            "key": "GPUArgs",
            "value": "{CUDA:{Name:,Version:},CUDNN:{Name:,Version:,DevName:,DocName:},CustomDriver:{Address:},Driver:{Name:,Version:},MIGEnable:false}"
          },
          {
            "key": "Unschedulable",
            "value": "0"
          }
        ]
      }
    }
  ],
  "accessInfo": {
    "endpoint": "First, add a nodegroup.",
    "kubeconfig": "Kubeconfig is not ready yet!"
  },
  "addons": {
    "keyValueList": null
  },
  "status": "Active",
  "createdTime": "2026-12-15T08:10:22Z",
  "keyValueList": [
    {
      "key": "ClusterId",
      "value": "cls-dxrgq3up"
    },
    {
      "key": "ClusterName",
      "value": "tb908iqhnto1ar7vlu04"
    },
    {
      "key": "ClusterVersion",
      "value": "1.32.2"
    },
    {
      "key": "ClusterOs",
      "value": "ubuntu16.04.1 LTSx86_64"
    },
    {
      "key": "ClusterType",
      "value": "MANAGED_CLUSTER"
    },
    {
      "key": "ClusterNetworkSettings",
      "value": "{ClusterCIDR:172.17.0.0/16,IgnoreClusterCIDRConflict:false,MaxNodePodNum:256,MaxClusterServiceNum:4096,Ipvs:false,VpcId:vpc-r8t1ralo,Cni:true,KubeProxyMode:,ServiceCIDR:10.200.16.0/20,IgnoreServiceCIDRConflict:false,IsDualStack:false,Ipv6ServiceCIDR:,CiliumMode:,SubnetId:,DataPlaneV2:false}"
    },
    {
      "key": "ClusterNodeNum",
      "value": "2"
    },
    {
      "key": "ProjectId",
      "value": "0"
    },
    {
      "key": "TagSpecification",
      "value": "{ResourceType:cluster,Tags:[{Key:CB-SPIDER-PMKS-SUBNET-ID,Value:subnet-1lrvn0ol},{Key:CB-SPIDER-PMKS-SECURITYGROUP-ID,Value:sg-9za692aj}]}"
    },
    {
      "key": "ClusterStatus",
      "value": "Running"
    },
    {
      "key": "Property",
      "value": "{\\NodeNameType\\:\\lan-ip\\,\\NetworkType\\:\\GR\\,\\IsNetworkWithApp\\:true}"
    },
    {
      "key": "ClusterMaterNodeNum",
      "value": "1"
    },
    {
      "key": "ContainerRuntime",
      "value": "containerd"
    },
    {
      "key": "CreatedTime",
      "value": "2026-12-15T08:10:22Z"
    },
    {
      "key": "DeletionProtection",
      "value": "false"
    },
    {
      "key": "EnableExternalNode",
      "value": "false"
    },
    {
      "key": "ClusterLevel",
      "value": "L5"
    },
    {
      "key": "AutoUpgradeClusterLevel",
      "value": "true"
    },
    {
      "key": "QGPUShareEnable",
      "value": "false"
    },
    {
      "key": "RuntimeVersion",
      "value": "1.6.9"
    },
    {
      "key": "ClusterEtcdNodeNum",
      "value": "0"
    },
    {
      "key": "IsHighAvailability",
      "value": "true"
    },
    {
      "key": "SecurityModeConfig",
      "value": "{Enabled:false}"
    }
  ],
  "cspResourceName": "tb908iqhnto1ar7vlu04",
  "cspResourceId": "cls-dxrgq3up",
  "spiderViewK8sClusterDetail": {
    "IId": {
      "NameId": "tb908iqhnto1ar7vlu04",
      "SystemId": "cls-dxrgq3up"
    },
    "Version": "1.32.2",
    "Network": {
      "VpcIID": {
        "NameId": "tb3vfhcuq2fkh02qi4fe",
        "SystemId": "vpc-r8t1ralo"
      },
      "SubnetIIDs": [
        {
          "NameId": "tb89as6237oo50kodb5j",
          "SystemId": "subnet-1lrvn0ol"
        }
      ],
      "SecurityGroupIIDs": [
        {
          "NameId": "tbb62lh9n7t51n5mk6nv",
          "SystemId": "sg-9za692aj"
        }
      ],
      "KeyValueList": null
    },
    "NodeGroupList": [
      {
        "IId": {
          "NameId": "workers1",
          "SystemId": "np-2jv6gmo1"
        },
        "ImageIID": {
          "NameId": "img-6n21msk1",
          "SystemId": "img-6n21msk1"
        },
        "VMSpecName": "BF1.LARGE8",
        "RootDiskType": "CLOUD_PREMIUM",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tb74n59srho59g6c2vos",
          "SystemId": "skey-he9k5inv"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 2,
        "MaxNodeSize": 2,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "ins-7hg3hol3",
            "SystemId": "ins-7hg3hol3"
          },
          {
            "NameId": "ins-c3kdw3mn",
            "SystemId": "ins-c3kdw3mn"
          }
        ],
        "KeyValueList": [
          {
            "key": "NodePoolId",
            "value": "np-2jv6gmo1"
          },
          {
            "key": "Name",
            "value": "workers1"
          },
          {
            "key": "ClusterInstanceId",
            "value": "cls-dxrgq3up"
          },
          {
            "key": "LifeState",
            "value": "normal"
          },
          {
            "key": "LaunchConfigurationId",
            "value": "asc-ddd47gzt"
          },
          {
            "key": "AutoscalingGroupId",
            "value": "asg-82i18pbz"
          },
          {
            "key": "NodeCountSummary",
            "value": "{ManuallyAdded:{Joining:0,Initializing:0,Normal:0,Total:0},AutoscalingAdded:{Joining:0,Initializing:2,Normal:0,Total:2}}"
          },
          {
            "key": "AutoscalingGroupStatus",
            "value": "disabled"
          },
          {
            "key": "MaxNodesNum",
            "value": "2"
          },
          {
            "key": "MinNodesNum",
            "value": "2"
          },
          {
            "key": "DesiredNodesNum",
            "value": "2"
          },
          {
            "key": "RuntimeConfig",
            "value": "{RuntimeType:containerd,RuntimeVersion:1.6.9}"
          },
          {
            "key": "NodePoolOs",
            "value": "tlinux4_x86_64_public"
          },
          {
            "key": "OsCustomizeType",
            "value": "GENERAL"
          },
          {
            "key": "DesiredPodNum",
            "value": "256"
          },
          {
            "key": "Tags",
            "value": "{Key:CB-SPIDER-PMKS-SUBNET-ID,Value:subnet-1lrvn0ol}; {Key:CB-SPIDER-PMKS-SECURITYGROUP-ID,Value:sg-9za692aj}"
          },
          {
            "key": "DeletionProtection",
            "value": "false"
          },
          {
            "key": "ExtraArgs",
            "value": "{}"
          },
          {
            "key": "GPUArgs",
            "value": "{CUDA:{Name:,Version:},CUDNN:{Name:,Version:,DevName:,DocName:},CustomDriver:{Address:},Driver:{Name:,Version:},MIGEnable:false}"
          },
          {
            "key": "Unschedulable",
            "value": "0"
          }
        ]
      }
    ],
    "AccessInfo": {
      "Endpoint": "First, add a nodegroup.",
      "Kubeconfig": "Kubeconfig is not ready yet!"
    },
    "Addons": {
      "KeyValueList": null
    },
    "Status": "Active",
    "CreatedTime": "2026-12-15T08:10:22Z",
    "KeyValueList": [
      {
        "key": "ClusterId",
        "value": "cls-dxrgq3up"
      },
      {
        "key": "ClusterName",
        "value": "tb908iqhnto1ar7vlu04"
      },
      {
        "key": "ClusterVersion",
        "value": "1.32.2"
      },
      {
        "key": "ClusterOs",
        "value": "ubuntu16.04.1 LTSx86_64"
      },
      {
        "key": "ClusterType",
        "value": "MANAGED_CLUSTER"
      },
      {
        "key": "ClusterNetworkSettings",
        "value": "{ClusterCIDR:172.17.0.0/16,IgnoreClusterCIDRConflict:false,MaxNodePodNum:256,MaxClusterServiceNum:4096,Ipvs:false,VpcId:vpc-r8t1ralo,Cni:true,KubeProxyMode:,ServiceCIDR:10.200.16.0/20,IgnoreServiceCIDRConflict:false,IsDualStack:false,Ipv6ServiceCIDR:,CiliumMode:,SubnetId:,DataPlaneV2:false}"
      },
      {
        "key": "ClusterNodeNum",
        "value": "2"
      },
      {
        "key": "ProjectId",
        "value": "0"
      },
      {
        "key": "TagSpecification",
        "value": "{ResourceType:cluster,Tags:[{Key:CB-SPIDER-PMKS-SUBNET-ID,Value:subnet-1lrvn0ol},{Key:CB-SPIDER-PMKS-SECURITYGROUP-ID,Value:sg-9za692aj}]}"
      },
      {
        "key": "ClusterStatus",
        "value": "Running"
      },
      {
        "key": "Property",
        "value": "{\\NodeNameType\\:\\lan-ip\\,\\NetworkType\\:\\GR\\,\\IsNetworkWithApp\\:true}"
      },
      {
        "key": "ClusterMaterNodeNum",
        "value": "1"
      },
      {
        "key": "ContainerRuntime",
        "value": "containerd"
      },
      {
        "key": "CreatedTime",
        "value": "2026-12-15T08:10:22Z"
      },
      {
        "key": "DeletionProtection",
        "value": "false"
      },
      {
        "key": "EnableExternalNode",
        "value": "false"
      },
      {
        "key": "ClusterLevel",
        "value": "L5"
      },
      {
        "key": "AutoUpgradeClusterLevel",
        "value": "true"
      },
      {
        "key": "QGPUShareEnable",
        "value": "false"
      },
      {
        "key": "RuntimeVersion",
        "value": "1.6.9"
      },
      {
        "key": "ClusterEtcdNodeNum",
        "value": "0"
      },
      {
        "key": "IsHighAvailability",
        "value": "true"
      },
      {
        "key": "SecurityModeConfig",
        "value": "{Enabled:false}"
      }
    ]
  }
}
```

</details>

