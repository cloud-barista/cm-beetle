# CM-Beetle K8s Infra Migration Test Results - Alibaba-Seoul

> [!NOTE]
> Full lifecycle against a real CSP: recommend -> validate -> migrate -> list -> get -> workload -> delete -> residual.

## Environment

- CSP / Region: alibaba / ap-northeast-2
- CM-Beetle URL: http://localhost:8056
- CM-Beetle Version: v0.6.6+ (7f4a5c8)
- Git Commit: 7f4a5c8
- Namespace: mig01
- Test Date: 2026-12-15 20:58:42 KST
- Cluster ID: mig04-on-prem-k8s-cluster

## Test result for ALIBABA

### Test Results Summary

| Test | Step (Endpoint / Description) | Status | Duration | Details |
|------|-------------------------------|--------|----------|----------|
| 1 | `POST /beetle/recommendation/k8sCluster` | ✅ **PASS** | 1.774s | Pass |
| 2 | `POST /beetle/validation/ns/mig01/k8sCluster` | ✅ **PASS** | 281ms | Pass |
| 3 | `POST /beetle/migration/ns/mig01/k8sCluster` | ✅ **PASS** | 5m45.088s | Pass |
| 4 | `GET /beetle/migration/ns/mig01/k8sCluster?option=id` | ✅ **PASS** | 24ms | Pass |
| 5 | `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 1.13s | Pass |
| 6 | Workload Verification (Kubeconfig, K8s API, Nginx) | ✅ **PASS** | 21.247s | Pass |
| 7 | `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 13m43.282s | Pass |
| 8 | Residual Resource Check | ✅ **PASS** | 20ms | Pass |

**Overall Result**: 8/8 tests passed ✅

**Total Duration**: 19m52.846s

*Test executed on December 15, 2026 at 20:58:42 KST (2026-12-15 20:58:42 KST) using CM-Beetle automated test CLI*

---

## Step Details

### Step 1: `POST /beetle/recommendation/k8sCluster`

- **Duration**: 1.773s
- **Status Code**: 200

- ℹ️  cluster: on-prem-k8s-cluster (version 1.35.10-aliyun.1)
- ℹ️  node groups: 1
- ℹ️  node group[0] "workers1" spec=alibaba+ap-northeast-2+ecs.e-c1m2.xlarge nodes=2

### Step 2: `POST /beetle/validation/ns/mig01/k8sCluster`

- **Duration**: 280ms
- **Status Code**: 200

- ✅ Target K8s infra model is valid for migration (0 issues)

### Step 3: `POST /beetle/migration/ns/mig01/k8sCluster`

- **Duration**: 5m45.088s
- **Status Code**: 202

- ℹ️  lineage: {SourceGroupId:sg-k8s-test SourceModelId:src-mdl-k8s-test PlanningModelId:plan-mdl-k8s-test TargetModelId:tgt-mdl-k8s-test}
- ℹ️  nameSeed: mig04
- ℹ️  async reqId: 1797335925033283600
- ℹ️  cluster id: mig04-on-prem-k8s-cluster
- ℹ️  elapsed: 5m45s
- ✅ status: Active

### Step 4: `GET /beetle/migration/ns/mig01/k8sCluster?option=id`

- **Duration**: 24ms
- **Status Code**: 200

- ✅ migrated cluster present in list (3 total)

### Step 5: `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 1.129s
- **Status Code**: 200

- ✅ status: Active
- ✅ node group count matches recommendation: 1
- ✅ node group "workers1" matches (spec=alibaba+ap-northeast-2+ecs.e-c1m2.xlarge, nodes=2)
- ✅ version: 1.35.10-aliyun.1 (recommended 1.35.10-aliyun.1)
- ✅ label cm-migrated-at=2026-12-15T11:58:46Z
- ✅ label cm-planning-model-id=plan-mdl-k8s-test
- ✅ label cm-target-model-id=tgt-mdl-k8s-test
- ✅ label cm-source-group-id=sg-k8s-test
- ✅ label cm-source-model-id=src-mdl-k8s-test

### Step 6: Workload Verification (Kubeconfig, K8s API, Nginx)

- **Duration**: 21.246s

- ✅ kubeconfig obtained (server: https://43.108.21.189:6443)
- ℹ️  auth method: client certificate in kubeconfig
- ✅ API server reachable (v1.35.10-aliyun.1)
- ✅ 2 node(s) Ready, matching the recommendation
- ✅ nginx Deployment created
- ✅ nginx pod Running (attempt 1)
- ✅ LoadBalancer Service created
- ✅ LoadBalancer address assigned: 43.108.9.84
- ✅ nginx served over the LoadBalancer at 43.108.9.84 (attempt 1)
- ✅ LoadBalancer Service removed
- ✅ nginx Deployment removed

### Step 7: `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 13m43.281s
- **Status Code**: 200

- ✅ deleted on attempt 1 (13m43s)

### Step 8: Residual Resource Check

- **Duration**: 20ms

- ℹ️  VNet mig04-k8s-vpc preserved (managed independently from cluster lifecycle)
- ℹ️  SecurityGroup mig04-k8s-sg preserved (managed independently from cluster lifecycle)
- ℹ️  SshKey mig04-k8s-sshkey preserved (managed independently from cluster lifecycle)

## Recommendation (input to migration)

<details>
  <summary> <ins>Click to see the recommendation</ins> </summary>

```json
{
  "status": "recommended",
  "description": "K8s cluster recommendation for alibaba ap-northeast-2 (source: v1.34.0 → target: v1.35.10-aliyun.1)",
  "targetCloud": {
    "csp": "alibaba",
    "region": "ap-northeast-2"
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
    "connectionName": "alibaba-ap-northeast-2",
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
    "connectionName": "alibaba-ap-northeast-2",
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
      "connectionName": "alibaba-ap-northeast-2",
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
    "connectionName": "alibaba-ap-northeast-2",
    "description": "Migrated from on-premise K8s cluster (v1.34.0, 2 workers)",
    "name": "on-prem-k8s-cluster",
    "version": "1.35.10-aliyun.1",
    "vNetId": "",
    "subnetIds": null,
    "securityGroupIds": null,
    "k8sNodeGroupList": [
      {
        "name": "workers1",
        "imageId": "default",
        "specId": "alibaba+ap-northeast-2+ecs.e-c1m2.xlarge",
        "rootDiskType": "cloud_essd",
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
  "id": "mig04-on-prem-k8s-cluster",
  "uid": "tb5rdginthkrcv5cfffv",
  "name": "mig04-on-prem-k8s-cluster",
  "connectionName": "alibaba-ap-northeast-2",
  "connectionConfig": {
    "configName": "alibaba-ap-northeast-2",
    "providerName": "alibaba",
    "driverName": "alibaba-driver-v1.0.so",
    "credentialName": "alibaba",
    "credentialHolder": "admin",
    "regionZoneInfoName": "alibaba-ap-northeast-2",
    "regionZoneInfo": {
      "assignedRegion": "ap-northeast-2",
      "assignedZone": "ap-northeast-2a"
    },
    "regionDetail": {
      "regionId": "ap-northeast-2",
      "regionName": "ap-northeast-2",
      "description": "South Korea (Seoul)",
      "location": {
        "display": "South Korea (Seoul)",
        "latitude": 37.36,
        "longitude": 126.78
      },
      "zones": [
        "ap-northeast-2a",
        "ap-northeast-2b"
      ]
    },
    "regionRepresentative": true,
    "verified": true
  },
  "description": "Migrated from on-premise K8s cluster (v1.34.0, 2 workers)",
  "systemMessage": "",
  "label": {
    "cm-migrated-at": "2026-12-15T11:58:46Z",
    "cm-planning-model-id": "plan-mdl-k8s-test",
    "cm-source-group-id": "sg-k8s-test",
    "cm-source-model-id": "src-mdl-k8s-test",
    "cm-target-model-id": "tgt-mdl-k8s-test",
    "sys.connectionName": "alibaba-ap-northeast-2",
    "sys.createdTime": "2026-12-15 19:58:51 +0800 +0800",
    "sys.cspResourceId": "c1415ed3e14254ac89bf7135e87c01f40",
    "sys.cspResourceName": "tb5rdginthkrcv5cfffv",
    "sys.description": "Migrated from on-premise K8s cluster (v1.34.0, 2 workers)",
    "sys.id": "mig04-on-prem-k8s-cluster",
    "sys.labelType": "k8s",
    "sys.manager": "cb-tumblebug",
    "sys.name": "mig04-on-prem-k8s-cluster",
    "sys.namespace": "mig01",
    "sys.uid": "tb5rdginthkrcv5cfffv",
    "sys.version": "1.35.10-aliyun.1"
  },
  "systemLabel": "",
  "version": "1.35.10-aliyun.1",
  "network": {
    "vNetId": "mig04-k8s-vpc",
    "subnetIds": [
      "mig04-k8s-subnet-a"
    ],
    "securityGroupIds": [
      "mig04-k8s-sg"
    ],
    "keyValueList": null
  },
  "k8sNodeGroupList": [
    {
      "id": "workers1",
      "name": "workers1",
      "imageId": "default",
      "specId": "alibaba+ap-northeast-2+ecs.e-c1m2.xlarge",
      "rootDiskType": "cloud_essd",
      "rootDiskSize": 100,
      "sshKeyId": "mig04-k8s-sshkey",
      "onAutoScaling": false,
      "desiredNodeSize": 2,
      "minNodeSize": 0,
      "maxNodeSize": 0,
      "status": "Active",
      "k8sNodes": [
        {
          "cspResourceName": "worker-k8s-for-cs-c1415ed3e14254ac89bf7135e87c01f40",
          "cspResourceId": "i-mj708514rbh6t2arw7ds"
        },
        {
          "cspResourceName": "worker-k8s-for-cs-c1415ed3e14254ac89bf7135e87c01f40",
          "cspResourceId": "i-mj708514rbh6t2arw7dt"
        }
      ],
      "keyValueList": [
        {
          "key": "AutoScaling",
          "value": "{eip_bandwidth:0,eip_internet_charge_type:,enable:false,max_instances:0,min_instances:0,type:}"
        },
        {
          "key": "KubernetesConfig",
          "value": "{cms_enabled:false,cpu_policy:none,node_name_mode:nodeip,runtime:containerd,runtime_version:2.3.6,unschedulable:false,user_data:}"
        },
        {
          "key": "Management",
          "value": "{enable:false,upgrade_config:{auto_upgrade:false,max_unavailable:0,surge:0}}"
        },
        {
          "key": "NodeConfig",
          "value": "{}"
        },
        {
          "key": "NodepoolInfo",
          "value": "{created:2026-12-15T20:02:27.821412288+08:00,is_default:false,name:workers1,nodepool_id:npbfae9f2c558c4140a53a758630d0262a,region_id:ap-northeast-2,resource_group_id:,type:ess,updated:2026-12-15T20:04:15.534+08:00}"
        },
        {
          "key": "ScalingGroup",
          "value": "{auto_renew:false,auto_renew_period:0,deploymentset_id:,desired_size:2,image_id:aliyun_3_x64_20G_container_optimized_alibase_20261119.vhd,image_type:AliyunLinux3ContainerOptimized,instance_charge_type:PostPaid,instance_types:[ecs.e-c1m2.xlarge],internet_charge_type:,internet_max_bandwidth_out:0,key_pair:tb13ler7ocjfqgujrkt4,login_password:,multi_az_policy:BALANCE,period:0,period_unit:,platform:AliyunLinux,private_pool_options:{},ram_policy:KubernetesWorkerRole-4edbd5fd-4d97-49f0-b706-dd43c07df3eb,scaling_group_id:asg-mj7izselkl25hgqxnfr9,scaling_policy:release,security_group_id:sg-mj79khwr2rq76n7e3jny,security_group_ids:[sg-mj79khwr2rq76n7e3jny],spot_strategy:NoSpot,system_disk_categories:[cloud_essd],system_disk_category:cloud_essd,system_disk_encrypt_algorithm:,system_disk_encrypted:false,system_disk_kms_key_id:,system_disk_performance_level:,system_disk_size:100,vswitch_ids:[vsw-mj7m656u1l4a1uv8v65w2]}"
        },
        {
          "key": "Status",
          "value": "{failed_nodes:0,healthy_nodes:2,initial_nodes:0,offline_nodes:0,removing_nodes:0,serving_nodes:2,state:active,total_nodes:2}"
        },
        {
          "key": "TeeConfig",
          "value": "{tee_enable:false}"
        }
      ],
      "cspResourceName": "workers1",
      "cspResourceId": "npbfae9f2c558c4140a53a758630d0262a",
      "spiderViewK8sNodeGroupDetail": {
        "IId": {
          "NameId": "workers1",
          "SystemId": "npbfae9f2c558c4140a53a758630d0262a"
        },
        "ImageIID": {
          "NameId": "aliyun_3_x64_20G_container_optimized_alibase_20261119.vhd",
          "SystemId": "aliyun_3_x64_20G_container_optimized_alibase_20261119.vhd"
        },
        "VMSpecName": "ecs.e-c1m2.xlarge",
        "RootDiskType": "cloud_essd",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tb13ler7ocjfqgujrkt4",
          "SystemId": "tb13ler7ocjfqgujrkt4"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 0,
        "MaxNodeSize": 0,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "worker-k8s-for-cs-c1415ed3e14254ac89bf7135e87c01f40",
            "SystemId": "i-mj708514rbh6t2arw7ds"
          },
          {
            "NameId": "worker-k8s-for-cs-c1415ed3e14254ac89bf7135e87c01f40",
            "SystemId": "i-mj708514rbh6t2arw7dt"
          }
        ],
        "KeyValueList": [
          {
            "key": "AutoScaling",
            "value": "{eip_bandwidth:0,eip_internet_charge_type:,enable:false,max_instances:0,min_instances:0,type:}"
          },
          {
            "key": "KubernetesConfig",
            "value": "{cms_enabled:false,cpu_policy:none,node_name_mode:nodeip,runtime:containerd,runtime_version:2.3.6,unschedulable:false,user_data:}"
          },
          {
            "key": "Management",
            "value": "{enable:false,upgrade_config:{auto_upgrade:false,max_unavailable:0,surge:0}}"
          },
          {
            "key": "NodeConfig",
            "value": "{}"
          },
          {
            "key": "NodepoolInfo",
            "value": "{created:2026-12-15T20:02:27.821412288+08:00,is_default:false,name:workers1,nodepool_id:npbfae9f2c558c4140a53a758630d0262a,region_id:ap-northeast-2,resource_group_id:,type:ess,updated:2026-12-15T20:04:15.534+08:00}"
          },
          {
            "key": "ScalingGroup",
            "value": "{auto_renew:false,auto_renew_period:0,deploymentset_id:,desired_size:2,image_id:aliyun_3_x64_20G_container_optimized_alibase_20261119.vhd,image_type:AliyunLinux3ContainerOptimized,instance_charge_type:PostPaid,instance_types:[ecs.e-c1m2.xlarge],internet_charge_type:,internet_max_bandwidth_out:0,key_pair:tb13ler7ocjfqgujrkt4,login_password:,multi_az_policy:BALANCE,period:0,period_unit:,platform:AliyunLinux,private_pool_options:{},ram_policy:KubernetesWorkerRole-4edbd5fd-4d97-49f0-b706-dd43c07df3eb,scaling_group_id:asg-mj7izselkl25hgqxnfr9,scaling_policy:release,security_group_id:sg-mj79khwr2rq76n7e3jny,security_group_ids:[sg-mj79khwr2rq76n7e3jny],spot_strategy:NoSpot,system_disk_categories:[cloud_essd],system_disk_category:cloud_essd,system_disk_encrypt_algorithm:,system_disk_encrypted:false,system_disk_kms_key_id:,system_disk_performance_level:,system_disk_size:100,vswitch_ids:[vsw-mj7m656u1l4a1uv8v65w2]}"
          },
          {
            "key": "Status",
            "value": "{failed_nodes:0,healthy_nodes:2,initial_nodes:0,offline_nodes:0,removing_nodes:0,serving_nodes:2,state:active,total_nodes:2}"
          },
          {
            "key": "TeeConfig",
            "value": "{tee_enable:false}"
          }
        ]
      }
    }
  ],
  "accessInfo": {
    "endpoint": "https://43.108.21.189:6443",
    "kubeconfig": "\napiVersion: v1\nclusters:\n- cluster:\n    server: https://43.108.21.189:6443\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUR2VENDQXFXZ0F3SUJBZ0lJQWtBQ1pJSUFIb1F3RFFZSktvWklodmNOQVFFTEJRQXdRREVSTUE4R0ExVUUKQ2hNSWFHRnVaM3BvYjNVeEZqQVVCZ05WQkFzVERXRnNhV0poWW1FZ1kyeHZkV1F4RXpBUkJnTlZCQU1UQ210MQpZbVZ5Ym1WMFpYTXdJQmNOTWpZeE1qRTFNVEUxTXpBd1doZ1BNakExTmpFeU1EY3hNVFU0TlRKYU1FQXhFVEFQCkJnTlZCQW9UQ0doaGJtZDZhRzkxTVJZd0ZBWURWUVFMRXcxaGJHbGlZV0poSUdOc2IzVmtNUk13RVFZRFZRUUQKRXdwcmRXSmxjbTVsZEdWek1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBMFYwdgoxN0x3SDRBMllrcDhKTmxPQjB5Y2d3bDJVQWtMRHU5Qkh2MEtocWE2VUM3amgxYW9wQ0kvckRpWllSbksxeEpPCi85MCtxVDVoQjh5NDNlOERsTkN3aWcrY01yWEM4WEJNbDVTSDcwZDFwekRiYmQ4RlZURzhrV3VVYktrOEY3WCsKRE9tRXljaUVseDJtVGZDeHZTMGxDT2h2bUx5aTVIc3NIa0xGVXdjaXdYSEF0ZTZTeUthTVNqemFPNE9icno1UgpXMm1La2VCdTk3SEdhQ0JOckVZTUhPQTREM3liQXlKMUZONlNXN2RvWjZRbVJUR2RUVWg2eVZlNWJJRHlGWUx3CjlPNmtsWkRBMml5aGxBbE9JaUY4bWoycThFMTBNZC9hUTk2RzNOU3NhRjdaU21MdFJXNFY3ZE84aWViUFB3TXoKaVYzK1NzaklQUjhZK2NPbmt3SURBUUFCbzRHNE1JRzFNQTRHQTFVZER3RUIvd1FFQXdJQ3JEQVBCZ05WSFJNQgpBZjhFQlRBREFRSC9NQjBHQTFVZERnUVdCQlRCZEo2cnJnVUdqU3dBNytGN3lUVkNVR3pxeERBOEJnZ3JCZ0VGCkJRY0JBUVF3TUM0d0xBWUlLd1lCQlFVSE1BR0dJR2gwZEhBNkx5OWpaWEowY3k1aFkzTXVZV3hwZVhWdUxtTnYKYlM5dlkzTndNRFVHQTFVZEh3UXVNQ3d3S3FBb29DYUdKR2gwZEhBNkx5OWpaWEowY3k1aFkzTXVZV3hwZVhWdQpMbU52YlM5eWIyOTBMbU55YkRBTkJna3Foa2lHOXcwQkFRc0ZBQU9DQVFFQVkrTmczd3dnNDZFb2gzYWNiS2d0CnA4QkFudk1mMTdHOEd1VmR1T09KNUZtTlFZT0xtZ3VCb1R2MjZlVTlZUjVrS3hESk5tOENGYWt2bUNCZXpwVVkKRnRGcXBPQzUrRnF4R1JzSGhGSmx1cGFxTGNZa2JQa0dCbkVPWmlXWDBVekJpcWtvZDQ0T2VwM3YxQzZpWFFsNQpBK1VrZ3JMZXppRjBqSFE4YTlwaEt6NUNUN0lTTW9EUDRzU2lXM0J2QXJ2L1VGVS9La3ZTUDZYelA2eUJIWlIvCkwrUGNONFpKV3IyTVNmN3ZIN1VhWDcyZzJaNmNncThGdkd4MFZpQ2xlbytzaFJidXd0dVFVc1BVNUxUN1hhMjkKL05hZkIrbzV1bG0zVlJ2S2VOaldrVHFabGtKcm5rNW5KYnJCM3FvbWhhSTdRNmdoalpIOHoxREFUME1LYzZGUgpyZz09Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\n  name: kubernetes\ncontexts:\n- context:\n    cluster: kubernetes\n    user: \"219285257492628164\"\n  name: 219285257492628164-c1415ed3e14254ac89bf7135e87c01f40\ncurrent-context: 219285257492628164-c1415ed3e14254ac89bf7135e87c01f40\nkind: Config\npreferences: {}\nusers:\n- name: \"219285257492628164\"\n  user:\n    client-certificate-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUQyVENDQXNHZ0F3SUJBZ0lJQWtBQ3Ntd0FIb1F3RFFZSktvWklodmNOQVFFTEJRQXdRREVSTUE4R0ExVUUKQ2hNSWFHRnVaM3BvYjNVeEZqQVVCZ05WQkFzVERXRnNhV0poWW1FZ1kyeHZkV1F4RXpBUkJnTlZCQU1UQ210MQpZbVZ5Ym1WMFpYTXdIaGNOTWpZeE1qRTFNVEUxTnpBd1doY05Namt4TWpFME1USXdNakV4V2pCS01SVXdFd1lEClZRUUtFd3h6ZVhOMFpXMDZkWE5sY25NeENUQUhCZ05WQkFzVEFERW1NQ1FHQTFVRUF4TWRNakU1TWpnMU1qVTMKTkRreU5qSTRNVFkwTFRFM09UY3pNell4TXpFd2dnRWlNQTBHQ1NxR1NJYjNEUUVCQVFVQUE0SUJEd0F3Z2dFSwpBb0lCQVFDK2RTMjZnUEYzN21zRGVCREw3enNKeW8wZDVheXlIUmE0bHYzUklaTW93R0NhL3Zpb2g2SEpjbFlmCnRyVlA1Ylc2MS9ab3BIdFRxOCtpcXpBcEtPb3FlUDc5MmR0bTNWYjZnRGJYY1NIUEdvN1dMN3JWQ2NHeVkyLzQKWjl5VjJEWENJZWZwci9VZkNZekFYZkVqeEVWR09FSzVySzJVNXZ2ZnFxa3U4S0pZNGdzQWsxV1RDT3kzVjJUSQorTVNwT1JWVU1xdUd2eUJjUHEyT0tyWEVHNnlJZktLQStsemp3N1Jxc2J6cERQaEVEZUVWbXYvaklCNGZTVENpCnJWdytFazJJM0FVT2pXbDJRRmxkMjlyeVV0Yzlwdlc3elNCMG9mTVNvbE9PT3lFZnAraW85bjlOTGxTTXVockgKSTFqMUNFYWxFaWkyVGVpLzR3dnF5TjFZRGdMbEFnTUJBQUdqZ2N3d2dja3dEZ1lEVlIwUEFRSC9CQVFEQWdlQQpNQk1HQTFVZEpRUU1NQW9HQ0NzR0FRVUZCd01DTUF3R0ExVWRFd0VCL3dRQ01BQXdId1lEVlIwakJCZ3dGb0FVCndYU2VxNjRGQm8wc0FPL2hlOGsxUWxCczZzUXdQQVlJS3dZQkJRVUhBUUVFTURBdU1Dd0dDQ3NHQVFVRkJ6QUIKaGlCb2RIUndPaTh2WTJWeWRITXVZV056TG1Gc2FYbDFiaTVqYjIwdmIyTnpjREExQmdOVkhSOEVMakFzTUNxZwpLS0FtaGlSb2RIUndPaTh2WTJWeWRITXVZV056TG1Gc2FYbDFiaTVqYjIwdmNtOXZkQzVqY213d0RRWUpLb1pJCmh2Y05BUUVMQlFBRGdnRUJBRFlGL1BHZHByNStHYXE2d0tiSkp6RC9YWjBzYVRzQ2JmUkk2Tlo1OTRESWZzSFAKU3ZEUG5UUDIramlqSzkyZjhNZTN0eHpzSXdwU1psOXlBZXQ0L0didDY0dFVmRm1udlVwNytoNStENVdkbEtvWgpxVTBUZ001VjVIM0h6VnN5c1lOR0FlUnBWZDdWYXpIamdHWnc1Q3NTTDlTVnpJYm15UDlrbmR4MHlUUks1ZXNKCkVZM3JIZzZ4SzBrb3dndE1XTHN3TVdzUHkxbVlsU1NVVFJ6TCt5RndPVFBjWUlXT2dPeEZpWjFaRnlJSzJUZlgKQ1pmR1RKMW5zcUhjT0VyUTVjU01XNklNNVlRQUs0dXFzMEw4SnFlYVE5Sm5ta3Fpd1k0cmxkUXdLVEdHOGVmSAp5c2VVNnF2S3M3c3dKZzAxS24vWmpLQ3RiWVpuUEQ5NG4vSm1SdGc9Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\n    client-key-data: LS0tLS1CRUdJTiBSU0EgUFJJVkFURSBLRVktLS0tLQpNSUlFcFFJQkFBS0NBUUVBdm5VdHVvRHhkKzVyQTNnUXkrODdDY3FOSGVXc3NoMFd1SmI5MFNHVEtNQmdtdjc0CnFJZWh5WEpXSDdhMVQrVzF1dGYyYUtSN1U2dlBvcXN3S1NqcUtuaisvZG5iWnQxVytvQTIxM0VoenhxTzFpKzYKMVFuQnNtTnYrR2ZjbGRnMXdpSG42YS8xSHdtTXdGM3hJOFJGUmpoQ3VheXRsT2I3MzZxcEx2Q2lXT0lMQUpOVgprd2pzdDFka3lQakVxVGtWVkRLcmhyOGdYRDZ0amlxMXhCdXNpSHlpZ1BwYzQ4TzBhckc4NlF6NFJBM2hGWnIvCjR5QWVIMGt3b3ExY1BoSk5pTndGRG8xcGRrQlpYZHZhOGxMWFBhYjF1ODBnZEtIekVxSlRqanNoSDZmb3FQWi8KVFM1VWpMb2F4eU5ZOVFoR3BSSW90azNvditNTDZzamRXQTRDNVFJREFRQUJBb0lCQVFDNWkrRVQ3R0RTYlZTVwpHWmVMaGpJbkZNeXNEc0JTK2FIVURVMlRPemxwbnhtK2hwM3JXYytWT0syTTBld0x2WWR4VXNvOUlka0FKOGJ0Ci9BYThZcDdXNSsvTGtUMTlGaStSZGUxM3NFQzJ5bkhUV3NhU202RzN6OFlhNDl4em95S2tVWEhsS1VZTmliazEKQTVCVVB2Y2FOTjlVa2xTOVZ0YVZEV2NyVXNWbS9vbmxEQTlHcDZiY0NxR042bVlaREJlYlNBSCtOdnc3c1dXSwpKZHZuVXlPSEtzOEsxeDlaYW1qK2YwejkxVjhxb2xvNHBNRjlkL055R0wydE51WmZWbDV2cGoyeGtPRDFKaEFXCkF3c1BQak9jamNDV3VhQWRvenZaYXUyT0NoS3pOZjFDRUw4Umx0YUV0RDZnNXRtczkyWUF4V1Brc01FN2RDOXkKcjJ4YVRaM2hBb0dCQU5JMjZzUHMwdmJFeE5jdEk3elFXRU9RcmdUUW11UUlHekRWUERkTmg0ekFYRmlBeXFKbgp6ampHdXVib1cvdGszNUpFZ0RNejRXRjJ2RThkSThVQ2h0RTJxNmFMVURGM3lTeGtuNE5FQWFhbURndW56Q2RkCmtqNG9LRU9WcU5kWmJIK05lTENzcDlLNU1CRVZ3aldFQUc0cksrMjJ1T1pTdEZlYVUrU0RkZDd0QW9HQkFPZncKcXZ4RThFT1pNVjNPNmhuWk1yMlpHU3BIK0dLUndta0NVMUtsVFZqNEg1OWs3MFA5cEZQTEtTVnhyeHg5eWp5Ngp4b0JobVFGTlpFTEFFQ1ZsUCtYWVlnOEEyMjVNdW9INDlGdXViS0xSZDFsOGo1Y3c1TXBIeDk5YzU2QVBPbEowCi8xVU9HWWpBc2ZLc1c0YlhBcGpoSS96SkNvVEtFQlJjUkFMRFpyelpBb0dBRVptVmVFZm90YzV0cUpKWDdxUUcKNzhrNk9KNzZpT01BMjhyT210YTc1WlhwWldPTEU2UGJTVGVpU0ZqbDhwdFVlSnVSbkRmWXc5ODhEdWVpcWdqMwpIcWNVSWdLQitWSk5IcEZpSll4WkV3bk9IVDIwUXd0N2hnYTRzRWZrZGZzL3NVSTMrNXJKQmtTSStMVTRxR0JmCjVObHFlU0dXUTNwakxQNTN6YWNRQkZVQ2dZRUF1NWxkczAzUFI5M1FvQitNR2Z3am5sY0drN3hDbXZkcVY2VVoKMys3ejhOSkFRWnhTS3B3dEhkbGxIblFsUHRZL2pYOUVydkpCMzF2SmpIUHNtMUtackQ2b2tab1A0ZGNOdzdLcApjcjVTQUIrTWVVVFduMk5jcW9BRW1oVjdBMnROc1FRUXdhcjEzRFovdDlqUTd1OVptbTMvdmFhZWEybEVPRE9vCmp0T2RkWUVDZ1lFQW5ZWU5JOFBvRlRaakJqZy9yanhGdnN6S2E0Wmw0ZjFrWkRvV3Vvejc4THZ2RURTOHVXd28KMjVXeVVGTDQwTHpuQm9Sb25MQUdKOHhCY3JHcEJXbFlra3ZkRm1KZFVKUUQ3RGx4UE1KQzFtMzl4WHJ4c0h0TwpjOHVPc1ZlQ0NzTXMwWFFLOWJTMWZnb05UdU9LTy95UHNQbHRMVTJZdTArVDBCOHdhU3JZcm84PQotLS0tLUVORCBSU0EgUFJJVkFURSBLRVktLS0tLQo=\n"
  },
  "addons": {
    "keyValueList": null
  },
  "status": "Active",
  "createdTime": "2026-12-15T19:58:51+08:00",
  "keyValueList": [
    {
      "key": "ClusterId",
      "value": "c1415ed3e14254ac89bf7135e87c01f40"
    },
    {
      "key": "ClusterSpec",
      "value": "ack.pro.small"
    },
    {
      "key": "ClusterType",
      "value": "ManagedKubernetes"
    },
    {
      "key": "Created",
      "value": "2026-12-15T19:58:51+08:00"
    },
    {
      "key": "CurrentVersion",
      "value": "1.35.10-aliyun.1"
    },
    {
      "key": "DeletionProtection",
      "value": "false"
    },
    {
      "key": "ExternalLoadbalancerId",
      "value": "lb-mj7ck2c6gxvtn6equ2xaq"
    },
    {
      "key": "InitVersion",
      "value": "1.35.10-aliyun.1"
    },
    {
      "key": "MaintenanceWindow",
      "value": "{enable:false,weekly_period:}"
    },
    {
      "key": "MasterUrl",
      "value": "{\\api_server_endpoint\\:\\https://43.108.21.189:6443\\,\\intranet_api_server_endpoint\\:\\https://10.0.1.2:6443\\}"
    },
    {
      "key": "MetaData",
      "value": "{\\Addons\\:[{\\name\\:\\metrics-server\\,\\version\\:\\v0.3.18-6552e32-aliyun\\},{\\name\\:\\alicloud-monitor-controller\\,\\version\\:\\v1.8.14\\},{\\name\\:\\ack-nvidia-device-plugin\\,\\version\\:\\0.8.1\\},{\\name\\:\\managed-kube-proxy\\,\\version\\:\\v1.35.10-aliyun.1\\},{\\name\\:\\csi-plugin\\,\\version\\:\\v1.37.4\\},{\\name\\:\\cnfs-controller\\,\\version\\:\\v1.2.5\\,\\config\\:\\{\\\\\\CreateDefaultCNFS\\\\\\:false}\\},{\\name\\:\\gateway-api\\,\\version\\:\\1.3.0\\},{\\name\\:\\coredns\\,\\version\\:\\v1.13.2.3\\},{\\name\\:\\ack-scheduler\\,\\version\\:\\v1.35.2-apsara.6.12.6.adca1d58\\},{\\name\\:\\kube-flannel-ds\\,\\version\\:\\v0.28.0.6\\},{\\name\\:\\cloud-controller-manager\\,\\version\\:\\v2.15.1\\},{\\name\\:\\storage-operator\\,\\version\\:\\v1.35.5\\},{\\name\\:\\pod-readinessgate-webhook\\,\\version\\:\\v1.0.0\\},{\\name\\:\\csi-provisioner\\,\\version\\:\\v1.37.4\\},{\\name\\:\\kube-apiserver\\,\\version\\:\\v1.35.10-aliyun.1\\},{\\name\\:\\metrics-aggregator\\,\\version\\:\\v1.9.7\\},{\\name\\:\\kube-controller-manager\\,\\version\\:\\v1.35.10-aliyun.1\\},{\\name\\:\\ack-ram-authenticator\\,\\version\\:\\0.5.1\\}],\\AuditProjectName\\:\\\\,\\Capabilities\\:{\\AnyAZ\\:true,\\CSI\\:true,\\CpuPolicy\\:true,\\DeploymentSet\\:true,\\DisableEncryption\\:true,\\EncryptionKMSKeyId\\:\\\\,\\EnterpriseSecurityGroup\\:true,\\HpcCluster\\:true,\\IntelSGX\\:false,\\Knative\\:true,\\Network\\:\\Flannel\\,\\NgwPayByLcu\\:true,\\NodeCIDRMask\\:\\25\\,\\NodeNameMode\\:true,\\ProxyMode\\:\\\\,\\PublicSLB\\:true,\\RamRoleType\\:\\restricted\\,\\SLSProjectName\\:true,\\SandboxRuntime\\:true,\\SnapshotPolicy\\:true,\\Taint\\:true,\\TerwayEniip\\:true,\\UserData\\:true},\\CloudMonitorVersion\\:\\\\,\\ClusterDomain\\:\\\\,\\ControlPlaneLogConfig\\:{\\components\\:null},\\DockerVersion\\:\\\\,\\EtcdVersion\\:\\\\,\\ExtraCertSAN\\:null,\\FreeTier\\:false,\\HasSandboxRuntime\\:false,\\IPStack\\:\\ipv4\\,\\ImageType\\:\\AliyunLinux3ContainerOptimized\\,\\IsExtendedSupportVersion\\:false,\\KubernetesVersion\\:\\1.35.10-aliyun.1\\,\\MultiAZ\\:false,\\NameMode\\:\\\\,\\NextVersion\\:\\\\,\\OSType\\:\\Linux\\,\\Platform\\:\\AliyunLinux\\,\\PodVswitchId\\:\\\\,\\Provider\\:\\\\,\\RRSAConfig\\:{\\enabled\\:false},\\RamRoleType\\:\\\\,\\ResourceGroupId\\:\\rg-acfnvekhilw5kmy\\,\\Runtime\\:\\containerd\\,\\RuntimeVersion\\:\\2.3.6\\,\\ServiceCIDR\\:\\172.28.0.0/16\\,\\SubClass\\:\\default\\,\\SupportPlatforms\\:[\\CentOS\\,\\AliyunLinux\\,\\Windows\\,\\WindowsCore\\],\\Timezone\\:\\\\,\\VSwitchIds\\:[\\vsw-mj7m656u1l4a1uv8v65w2\\],\\VersionSpec\\:null,\\VpcCidr\\:\\10.0.0.0/22\\,\\ack-nvidia-device-pluginVersion\\:\\0.8.1\\,\\ack-ram-authenticatorVersion\\:\\0.5.1\\,\\ack-schedulerVersion\\:\\v1.35.2-apsara.6.12.6.adca1d58\\,\\alicloud-monitor-controllerVersion\\:\\v1.8.14\\,\\cloud-controller-managerVersion\\:\\v2.15.1\\,\\cnfs-controllerVersion\\:\\v1.2.5\\,\\corednsVersion\\:\\v1.13.2.3\\,\\csi-pluginVersion\\:\\v1.37.4\\,\\csi-provisionerVersion\\:\\v1.37.4\\,\\gateway-apiVersion\\:\\1.3.0\\,\\kube-apiserverVersion\\:\\v1.35.10-aliyun.1\\,\\kube-controller-managerVersion\\:\\v1.35.10-aliyun.1\\,\\kube-flannel-dsVersion\\:\\v0.28.0.6\\,\\metrics-aggregatorVersion\\:\\v1.9.7\\,\\metrics-serverVersion\\:\\v0.3.18-6552e32-aliyun\\,\\pod-readinessgate-webhookVersion\\:\\v1.0.0\\,\\storage-operatorVersion\\:\\v1.35.5\\}"
    },
    {
      "key": "Name",
      "value": "tb5rdginthkrcv5cfffv"
    },
    {
      "key": "NetworkMode",
      "value": "vpc"
    },
    {
      "key": "Parameters",
      "value": "{ALIYUN::AccountId:5469257408566579,ALIYUN::NoValue:None,ALIYUN::Region:ap-northeast-2,ALIYUN::ResourceGroupId:rg-acfnvekhilw5kmy,ALIYUN::StackId:4edbd5fd-4d97-49f0-b706-dd43c07df3eb,ALIYUN::StackName:k8s-for-cs-c1415ed3e14254ac89bf7135e87c01f40,ALIYUN::TenantId:5469257408566579,AdjustmentType:TotalCapacity,BetaVersion:,CloudMonitorFlags:False,CloudMonitorVersion:1.3.7,ClusterDns:172.28.0.10,ClusterId:c1415ed3e14254ac89bf7135e87c01f40,ContainerCIDR:172.23.0.0/16,CustomK8sWorkerRole:,DisableAddons:True,DisableAutoCreateK8sWorkerRole:False,DisableAutoCreateK8sWorkerRolePolicy:True,DockerVersion:17.06.2-ce-3,ESSDeletionProtection:True,Eip:True,EipAddress:,EtcdVersion:v3.1.11,ExecuteVersion:167457136,HealthCheckType:NONE,IPStack:ipv4,ImageId:aliyun_3_x64_20G_container_optimized_alibase_20261105.vhd,K8sWorkerPolicyDocument:{\\Statement\\: [{\\Action\\: [\\ecs:DescribeInstanceAttribute\\, \\ecs:DescribeInstances\\], \\Effect\\: \\Allow\\, \\Resource\\: [\\*\\]}, {\\Action\\: [\\log:GetProject\\, \\log:GetLogStore\\, \\log:GetConfig\\, \\log:GetMachineGroup\\, \\log:GetAppliedMachineGroups\\, \\log:GetAppliedConfigs\\, \\log:GetIndex\\, \\log:GetSavedSearch\\, \\log:GetDashboard\\, \\log:GetJob\\], \\Effect\\: \\Allow\\, \\Resource\\: [\\*\\]}, {\\Action\\: [\\cr:GetAuthorizationToken\\, \\cr:ListInstanceEndpoint\\, \\cr:PullRepository\\, \\cr:GetInstanceVpcEndpoint\\], \\Effect\\: \\Allow\\, \\Resource\\: [\\*\\]}], \\Version\\: \\1\\},KeyPair:,KubernetesVersion:1.35.10-aliyun.1,MasterSLBPrivateIP:10.0.1.2,NatGateway:False,NatGatewayId:ngw-mj7t2i28p88wvj5le0nsq,NatGatewayType:Enhanced,NatGatewayVswitchId:,Network:Flannel,NodeNameMode:nodeip,NumOfNodes:0,OSType:Linux,Password:******,PodVswitchIds:[],ProtectedInstances:,ProxyMode:iptables,RemoveInstanceIds:,ResourceGroupId:rg-acfnvekhilw5kmy,SNatEntry:True,ScaleOutToken:None,SecurityGroupId:sg-mj79khwr2rq76n7e3jny,ServiceCIDR:172.28.0.0/16,SetUpArgs:--addon-names kube-flannel-ds,csi-plugin,csi-provisioner --labels CB-SPIDER:PMKS:CLUSTER=owned --node-cidr-mask 25 --registry-url registry-ap-northeast-2-vpc.ack.aliyuncs.com --runtime containerd --runtime-version 2.3.6,SnatTableId:stb-mj7px6m9cwkfdy0bnm5xa,Tags:[{\\Key\\: \\CB-SPIDER:PMKS:CLUSTER\\, \\Value\\: \\owned\\}, {\\Key\\: \\ack.aliyun.com\\, \\Value\\: \\c1415ed3e14254ac89bf7135e87c01f40\\}],UserData:,VpcCidrWithSecondaryCidrs:[\\10.0.0.0/22\\],VpcId:vpc-mj7ro2jn79luipulnm4t5,WorkerAutoRenew:False,WorkerAutoRenewPeriod:1,WorkerDataDisk:False,WorkerDataDisks:[],WorkerDeletionProtection:True,WorkerDeploymentSetId:,WorkerHpcClusterId:,WorkerImageId:aliyun_3_x64_20G_container_optimized_alibase_20261105.vhd,WorkerInstanceChargeType:PostPaid,WorkerInstanceTypes:ecs.n4.large,WorkerKeyPair:,WorkerLoginPassword:******,WorkerPeriod:3,WorkerPeriodUnit:Month,WorkerSnapshotPolicyId:******,WorkerSystemDiskCategory:cloud_ssd,WorkerSystemDiskPerformanceLevel:null,WorkerSystemDiskSize:40,WorkerVSwitchIds:vsw-mj7m656u1l4a1uv8v65w2,ZoneId:}"
    },
    {
      "key": "Profile",
      "value": "Default"
    },
    {
      "key": "RegionId",
      "value": "ap-northeast-2"
    },
    {
      "key": "ResourceGroupId",
      "value": "rg-acfnvekhilw5kmy"
    },
    {
      "key": "SecurityGroupId",
      "value": "sg-mj79khwr2rq76n7e3jny"
    },
    {
      "key": "Size",
      "value": "0"
    },
    {
      "key": "State",
      "value": "running"
    },
    {
      "key": "SubnetCidr",
      "value": "172.23.0.0/16"
    },
    {
      "key": "Tags",
      "value": "{key:CB-SPIDER:PMKS:CLUSTER,value:owned}; {key:ack.aliyun.com,value:c1415ed3e14254ac89bf7135e87c01f40}"
    },
    {
      "key": "Updated",
      "value": "2026-12-15T20:03:16+08:00"
    },
    {
      "key": "VpcId",
      "value": "vpc-mj7ro2jn79luipulnm4t5"
    },
    {
      "key": "VswitchId",
      "value": "vsw-mj7m656u1l4a1uv8v65w2"
    },
    {
      "key": "WorkerRamRoleName",
      "value": "KubernetesWorkerRole-4edbd5fd-4d97-49f0-b706-dd43c07df3eb"
    },
    {
      "key": "ZoneId",
      "value": "ap-northeast-2a"
    }
  ],
  "cspResourceName": "tb5rdginthkrcv5cfffv",
  "cspResourceId": "c1415ed3e14254ac89bf7135e87c01f40",
  "spiderViewK8sClusterDetail": {
    "IId": {
      "NameId": "tb5rdginthkrcv5cfffv",
      "SystemId": "c1415ed3e14254ac89bf7135e87c01f40"
    },
    "Version": "1.35.10-aliyun.1",
    "Network": {
      "VpcIID": {
        "NameId": "tba5lkjoiuk7mi2nnraq",
        "SystemId": "vpc-mj7ro2jn79luipulnm4t5"
      },
      "SubnetIIDs": [
        {
          "NameId": "tbiktg00hq0u7bfin8c7",
          "SystemId": "vsw-mj7m656u1l4a1uv8v65w2"
        }
      ],
      "SecurityGroupIIDs": [
        {
          "NameId": "tb3nrq8tsnga1935ulhc",
          "SystemId": "sg-mj79khwr2rq76n7e3jny"
        }
      ],
      "KeyValueList": null
    },
    "NodeGroupList": [
      {
        "IId": {
          "NameId": "workers1",
          "SystemId": "npbfae9f2c558c4140a53a758630d0262a"
        },
        "ImageIID": {
          "NameId": "aliyun_3_x64_20G_container_optimized_alibase_20261119.vhd",
          "SystemId": "aliyun_3_x64_20G_container_optimized_alibase_20261119.vhd"
        },
        "VMSpecName": "ecs.e-c1m2.xlarge",
        "RootDiskType": "cloud_essd",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tb13ler7ocjfqgujrkt4",
          "SystemId": "tb13ler7ocjfqgujrkt4"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 0,
        "MaxNodeSize": 0,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "worker-k8s-for-cs-c1415ed3e14254ac89bf7135e87c01f40",
            "SystemId": "i-mj708514rbh6t2arw7ds"
          },
          {
            "NameId": "worker-k8s-for-cs-c1415ed3e14254ac89bf7135e87c01f40",
            "SystemId": "i-mj708514rbh6t2arw7dt"
          }
        ],
        "KeyValueList": [
          {
            "key": "AutoScaling",
            "value": "{eip_bandwidth:0,eip_internet_charge_type:,enable:false,max_instances:0,min_instances:0,type:}"
          },
          {
            "key": "KubernetesConfig",
            "value": "{cms_enabled:false,cpu_policy:none,node_name_mode:nodeip,runtime:containerd,runtime_version:2.3.6,unschedulable:false,user_data:}"
          },
          {
            "key": "Management",
            "value": "{enable:false,upgrade_config:{auto_upgrade:false,max_unavailable:0,surge:0}}"
          },
          {
            "key": "NodeConfig",
            "value": "{}"
          },
          {
            "key": "NodepoolInfo",
            "value": "{created:2026-12-15T20:02:27.821412288+08:00,is_default:false,name:workers1,nodepool_id:npbfae9f2c558c4140a53a758630d0262a,region_id:ap-northeast-2,resource_group_id:,type:ess,updated:2026-12-15T20:04:15.534+08:00}"
          },
          {
            "key": "ScalingGroup",
            "value": "{auto_renew:false,auto_renew_period:0,deploymentset_id:,desired_size:2,image_id:aliyun_3_x64_20G_container_optimized_alibase_20261119.vhd,image_type:AliyunLinux3ContainerOptimized,instance_charge_type:PostPaid,instance_types:[ecs.e-c1m2.xlarge],internet_charge_type:,internet_max_bandwidth_out:0,key_pair:tb13ler7ocjfqgujrkt4,login_password:,multi_az_policy:BALANCE,period:0,period_unit:,platform:AliyunLinux,private_pool_options:{},ram_policy:KubernetesWorkerRole-4edbd5fd-4d97-49f0-b706-dd43c07df3eb,scaling_group_id:asg-mj7izselkl25hgqxnfr9,scaling_policy:release,security_group_id:sg-mj79khwr2rq76n7e3jny,security_group_ids:[sg-mj79khwr2rq76n7e3jny],spot_strategy:NoSpot,system_disk_categories:[cloud_essd],system_disk_category:cloud_essd,system_disk_encrypt_algorithm:,system_disk_encrypted:false,system_disk_kms_key_id:,system_disk_performance_level:,system_disk_size:100,vswitch_ids:[vsw-mj7m656u1l4a1uv8v65w2]}"
          },
          {
            "key": "Status",
            "value": "{failed_nodes:0,healthy_nodes:2,initial_nodes:0,offline_nodes:0,removing_nodes:0,serving_nodes:2,state:active,total_nodes:2}"
          },
          {
            "key": "TeeConfig",
            "value": "{tee_enable:false}"
          }
        ]
      }
    ],
    "AccessInfo": {
      "Endpoint": "https://43.108.21.189:6443",
      "Kubeconfig": "\napiVersion: v1\nclusters:\n- cluster:\n    server: https://43.108.21.189:6443\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUR2VENDQXFXZ0F3SUJBZ0lJQWtBQ1pJSUFIb1F3RFFZSktvWklodmNOQVFFTEJRQXdRREVSTUE4R0ExVUUKQ2hNSWFHRnVaM3BvYjNVeEZqQVVCZ05WQkFzVERXRnNhV0poWW1FZ1kyeHZkV1F4RXpBUkJnTlZCQU1UQ210MQpZbVZ5Ym1WMFpYTXdJQmNOTWpZeE1qRTFNVEUxTXpBd1doZ1BNakExTmpFeU1EY3hNVFU0TlRKYU1FQXhFVEFQCkJnTlZCQW9UQ0doaGJtZDZhRzkxTVJZd0ZBWURWUVFMRXcxaGJHbGlZV0poSUdOc2IzVmtNUk13RVFZRFZRUUQKRXdwcmRXSmxjbTVsZEdWek1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBMFYwdgoxN0x3SDRBMllrcDhKTmxPQjB5Y2d3bDJVQWtMRHU5Qkh2MEtocWE2VUM3amgxYW9wQ0kvckRpWllSbksxeEpPCi85MCtxVDVoQjh5NDNlOERsTkN3aWcrY01yWEM4WEJNbDVTSDcwZDFwekRiYmQ4RlZURzhrV3VVYktrOEY3WCsKRE9tRXljaUVseDJtVGZDeHZTMGxDT2h2bUx5aTVIc3NIa0xGVXdjaXdYSEF0ZTZTeUthTVNqemFPNE9icno1UgpXMm1La2VCdTk3SEdhQ0JOckVZTUhPQTREM3liQXlKMUZONlNXN2RvWjZRbVJUR2RUVWg2eVZlNWJJRHlGWUx3CjlPNmtsWkRBMml5aGxBbE9JaUY4bWoycThFMTBNZC9hUTk2RzNOU3NhRjdaU21MdFJXNFY3ZE84aWViUFB3TXoKaVYzK1NzaklQUjhZK2NPbmt3SURBUUFCbzRHNE1JRzFNQTRHQTFVZER3RUIvd1FFQXdJQ3JEQVBCZ05WSFJNQgpBZjhFQlRBREFRSC9NQjBHQTFVZERnUVdCQlRCZEo2cnJnVUdqU3dBNytGN3lUVkNVR3pxeERBOEJnZ3JCZ0VGCkJRY0JBUVF3TUM0d0xBWUlLd1lCQlFVSE1BR0dJR2gwZEhBNkx5OWpaWEowY3k1aFkzTXVZV3hwZVhWdUxtTnYKYlM5dlkzTndNRFVHQTFVZEh3UXVNQ3d3S3FBb29DYUdKR2gwZEhBNkx5OWpaWEowY3k1aFkzTXVZV3hwZVhWdQpMbU52YlM5eWIyOTBMbU55YkRBTkJna3Foa2lHOXcwQkFRc0ZBQU9DQVFFQVkrTmczd3dnNDZFb2gzYWNiS2d0CnA4QkFudk1mMTdHOEd1VmR1T09KNUZtTlFZT0xtZ3VCb1R2MjZlVTlZUjVrS3hESk5tOENGYWt2bUNCZXpwVVkKRnRGcXBPQzUrRnF4R1JzSGhGSmx1cGFxTGNZa2JQa0dCbkVPWmlXWDBVekJpcWtvZDQ0T2VwM3YxQzZpWFFsNQpBK1VrZ3JMZXppRjBqSFE4YTlwaEt6NUNUN0lTTW9EUDRzU2lXM0J2QXJ2L1VGVS9La3ZTUDZYelA2eUJIWlIvCkwrUGNONFpKV3IyTVNmN3ZIN1VhWDcyZzJaNmNncThGdkd4MFZpQ2xlbytzaFJidXd0dVFVc1BVNUxUN1hhMjkKL05hZkIrbzV1bG0zVlJ2S2VOaldrVHFabGtKcm5rNW5KYnJCM3FvbWhhSTdRNmdoalpIOHoxREFUME1LYzZGUgpyZz09Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\n  name: kubernetes\ncontexts:\n- context:\n    cluster: kubernetes\n    user: \"219285257492628164\"\n  name: 219285257492628164-c1415ed3e14254ac89bf7135e87c01f40\ncurrent-context: 219285257492628164-c1415ed3e14254ac89bf7135e87c01f40\nkind: Config\npreferences: {}\nusers:\n- name: \"219285257492628164\"\n  user:\n    client-certificate-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUQyVENDQXNHZ0F3SUJBZ0lJQWtBQ3Ntd0FIb1F3RFFZSktvWklodmNOQVFFTEJRQXdRREVSTUE4R0ExVUUKQ2hNSWFHRnVaM3BvYjNVeEZqQVVCZ05WQkFzVERXRnNhV0poWW1FZ1kyeHZkV1F4RXpBUkJnTlZCQU1UQ210MQpZbVZ5Ym1WMFpYTXdIaGNOTWpZeE1qRTFNVEUxTnpBd1doY05Namt4TWpFME1USXdNakV4V2pCS01SVXdFd1lEClZRUUtFd3h6ZVhOMFpXMDZkWE5sY25NeENUQUhCZ05WQkFzVEFERW1NQ1FHQTFVRUF4TWRNakU1TWpnMU1qVTMKTkRreU5qSTRNVFkwTFRFM09UY3pNell4TXpFd2dnRWlNQTBHQ1NxR1NJYjNEUUVCQVFVQUE0SUJEd0F3Z2dFSwpBb0lCQVFDK2RTMjZnUEYzN21zRGVCREw3enNKeW8wZDVheXlIUmE0bHYzUklaTW93R0NhL3Zpb2g2SEpjbFlmCnRyVlA1Ylc2MS9ab3BIdFRxOCtpcXpBcEtPb3FlUDc5MmR0bTNWYjZnRGJYY1NIUEdvN1dMN3JWQ2NHeVkyLzQKWjl5VjJEWENJZWZwci9VZkNZekFYZkVqeEVWR09FSzVySzJVNXZ2ZnFxa3U4S0pZNGdzQWsxV1RDT3kzVjJUSQorTVNwT1JWVU1xdUd2eUJjUHEyT0tyWEVHNnlJZktLQStsemp3N1Jxc2J6cERQaEVEZUVWbXYvaklCNGZTVENpCnJWdytFazJJM0FVT2pXbDJRRmxkMjlyeVV0Yzlwdlc3elNCMG9mTVNvbE9PT3lFZnAraW85bjlOTGxTTXVockgKSTFqMUNFYWxFaWkyVGVpLzR3dnF5TjFZRGdMbEFnTUJBQUdqZ2N3d2dja3dEZ1lEVlIwUEFRSC9CQVFEQWdlQQpNQk1HQTFVZEpRUU1NQW9HQ0NzR0FRVUZCd01DTUF3R0ExVWRFd0VCL3dRQ01BQXdId1lEVlIwakJCZ3dGb0FVCndYU2VxNjRGQm8wc0FPL2hlOGsxUWxCczZzUXdQQVlJS3dZQkJRVUhBUUVFTURBdU1Dd0dDQ3NHQVFVRkJ6QUIKaGlCb2RIUndPaTh2WTJWeWRITXVZV056TG1Gc2FYbDFiaTVqYjIwdmIyTnpjREExQmdOVkhSOEVMakFzTUNxZwpLS0FtaGlSb2RIUndPaTh2WTJWeWRITXVZV056TG1Gc2FYbDFiaTVqYjIwdmNtOXZkQzVqY213d0RRWUpLb1pJCmh2Y05BUUVMQlFBRGdnRUJBRFlGL1BHZHByNStHYXE2d0tiSkp6RC9YWjBzYVRzQ2JmUkk2Tlo1OTRESWZzSFAKU3ZEUG5UUDIramlqSzkyZjhNZTN0eHpzSXdwU1psOXlBZXQ0L0didDY0dFVmRm1udlVwNytoNStENVdkbEtvWgpxVTBUZ001VjVIM0h6VnN5c1lOR0FlUnBWZDdWYXpIamdHWnc1Q3NTTDlTVnpJYm15UDlrbmR4MHlUUks1ZXNKCkVZM3JIZzZ4SzBrb3dndE1XTHN3TVdzUHkxbVlsU1NVVFJ6TCt5RndPVFBjWUlXT2dPeEZpWjFaRnlJSzJUZlgKQ1pmR1RKMW5zcUhjT0VyUTVjU01XNklNNVlRQUs0dXFzMEw4SnFlYVE5Sm5ta3Fpd1k0cmxkUXdLVEdHOGVmSAp5c2VVNnF2S3M3c3dKZzAxS24vWmpLQ3RiWVpuUEQ5NG4vSm1SdGc9Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\n    client-key-data: LS0tLS1CRUdJTiBSU0EgUFJJVkFURSBLRVktLS0tLQpNSUlFcFFJQkFBS0NBUUVBdm5VdHVvRHhkKzVyQTNnUXkrODdDY3FOSGVXc3NoMFd1SmI5MFNHVEtNQmdtdjc0CnFJZWh5WEpXSDdhMVQrVzF1dGYyYUtSN1U2dlBvcXN3S1NqcUtuaisvZG5iWnQxVytvQTIxM0VoenhxTzFpKzYKMVFuQnNtTnYrR2ZjbGRnMXdpSG42YS8xSHdtTXdGM3hJOFJGUmpoQ3VheXRsT2I3MzZxcEx2Q2lXT0lMQUpOVgprd2pzdDFka3lQakVxVGtWVkRLcmhyOGdYRDZ0amlxMXhCdXNpSHlpZ1BwYzQ4TzBhckc4NlF6NFJBM2hGWnIvCjR5QWVIMGt3b3ExY1BoSk5pTndGRG8xcGRrQlpYZHZhOGxMWFBhYjF1ODBnZEtIekVxSlRqanNoSDZmb3FQWi8KVFM1VWpMb2F4eU5ZOVFoR3BSSW90azNvditNTDZzamRXQTRDNVFJREFRQUJBb0lCQVFDNWkrRVQ3R0RTYlZTVwpHWmVMaGpJbkZNeXNEc0JTK2FIVURVMlRPemxwbnhtK2hwM3JXYytWT0syTTBld0x2WWR4VXNvOUlka0FKOGJ0Ci9BYThZcDdXNSsvTGtUMTlGaStSZGUxM3NFQzJ5bkhUV3NhU202RzN6OFlhNDl4em95S2tVWEhsS1VZTmliazEKQTVCVVB2Y2FOTjlVa2xTOVZ0YVZEV2NyVXNWbS9vbmxEQTlHcDZiY0NxR042bVlaREJlYlNBSCtOdnc3c1dXSwpKZHZuVXlPSEtzOEsxeDlaYW1qK2YwejkxVjhxb2xvNHBNRjlkL055R0wydE51WmZWbDV2cGoyeGtPRDFKaEFXCkF3c1BQak9jamNDV3VhQWRvenZaYXUyT0NoS3pOZjFDRUw4Umx0YUV0RDZnNXRtczkyWUF4V1Brc01FN2RDOXkKcjJ4YVRaM2hBb0dCQU5JMjZzUHMwdmJFeE5jdEk3elFXRU9RcmdUUW11UUlHekRWUERkTmg0ekFYRmlBeXFKbgp6ampHdXVib1cvdGszNUpFZ0RNejRXRjJ2RThkSThVQ2h0RTJxNmFMVURGM3lTeGtuNE5FQWFhbURndW56Q2RkCmtqNG9LRU9WcU5kWmJIK05lTENzcDlLNU1CRVZ3aldFQUc0cksrMjJ1T1pTdEZlYVUrU0RkZDd0QW9HQkFPZncKcXZ4RThFT1pNVjNPNmhuWk1yMlpHU3BIK0dLUndta0NVMUtsVFZqNEg1OWs3MFA5cEZQTEtTVnhyeHg5eWp5Ngp4b0JobVFGTlpFTEFFQ1ZsUCtYWVlnOEEyMjVNdW9INDlGdXViS0xSZDFsOGo1Y3c1TXBIeDk5YzU2QVBPbEowCi8xVU9HWWpBc2ZLc1c0YlhBcGpoSS96SkNvVEtFQlJjUkFMRFpyelpBb0dBRVptVmVFZm90YzV0cUpKWDdxUUcKNzhrNk9KNzZpT01BMjhyT210YTc1WlhwWldPTEU2UGJTVGVpU0ZqbDhwdFVlSnVSbkRmWXc5ODhEdWVpcWdqMwpIcWNVSWdLQitWSk5IcEZpSll4WkV3bk9IVDIwUXd0N2hnYTRzRWZrZGZzL3NVSTMrNXJKQmtTSStMVTRxR0JmCjVObHFlU0dXUTNwakxQNTN6YWNRQkZVQ2dZRUF1NWxkczAzUFI5M1FvQitNR2Z3am5sY0drN3hDbXZkcVY2VVoKMys3ejhOSkFRWnhTS3B3dEhkbGxIblFsUHRZL2pYOUVydkpCMzF2SmpIUHNtMUtackQ2b2tab1A0ZGNOdzdLcApjcjVTQUIrTWVVVFduMk5jcW9BRW1oVjdBMnROc1FRUXdhcjEzRFovdDlqUTd1OVptbTMvdmFhZWEybEVPRE9vCmp0T2RkWUVDZ1lFQW5ZWU5JOFBvRlRaakJqZy9yanhGdnN6S2E0Wmw0ZjFrWkRvV3Vvejc4THZ2RURTOHVXd28KMjVXeVVGTDQwTHpuQm9Sb25MQUdKOHhCY3JHcEJXbFlra3ZkRm1KZFVKUUQ3RGx4UE1KQzFtMzl4WHJ4c0h0TwpjOHVPc1ZlQ0NzTXMwWFFLOWJTMWZnb05UdU9LTy95UHNQbHRMVTJZdTArVDBCOHdhU3JZcm84PQotLS0tLUVORCBSU0EgUFJJVkFURSBLRVktLS0tLQo=\n"
    },
    "Addons": {
      "KeyValueList": null
    },
    "Status": "Active",
    "CreatedTime": "2026-12-15T19:58:51+08:00",
    "KeyValueList": [
      {
        "key": "ClusterId",
        "value": "c1415ed3e14254ac89bf7135e87c01f40"
      },
      {
        "key": "ClusterSpec",
        "value": "ack.pro.small"
      },
      {
        "key": "ClusterType",
        "value": "ManagedKubernetes"
      },
      {
        "key": "Created",
        "value": "2026-12-15T19:58:51+08:00"
      },
      {
        "key": "CurrentVersion",
        "value": "1.35.10-aliyun.1"
      },
      {
        "key": "DeletionProtection",
        "value": "false"
      },
      {
        "key": "ExternalLoadbalancerId",
        "value": "lb-mj7ck2c6gxvtn6equ2xaq"
      },
      {
        "key": "InitVersion",
        "value": "1.35.10-aliyun.1"
      },
      {
        "key": "MaintenanceWindow",
        "value": "{enable:false,weekly_period:}"
      },
      {
        "key": "MasterUrl",
        "value": "{\\api_server_endpoint\\:\\https://43.108.21.189:6443\\,\\intranet_api_server_endpoint\\:\\https://10.0.1.2:6443\\}"
      },
      {
        "key": "MetaData",
        "value": "{\\Addons\\:[{\\name\\:\\metrics-server\\,\\version\\:\\v0.3.18-6552e32-aliyun\\},{\\name\\:\\alicloud-monitor-controller\\,\\version\\:\\v1.8.14\\},{\\name\\:\\ack-nvidia-device-plugin\\,\\version\\:\\0.8.1\\},{\\name\\:\\managed-kube-proxy\\,\\version\\:\\v1.35.10-aliyun.1\\},{\\name\\:\\csi-plugin\\,\\version\\:\\v1.37.4\\},{\\name\\:\\cnfs-controller\\,\\version\\:\\v1.2.5\\,\\config\\:\\{\\\\\\CreateDefaultCNFS\\\\\\:false}\\},{\\name\\:\\gateway-api\\,\\version\\:\\1.3.0\\},{\\name\\:\\coredns\\,\\version\\:\\v1.13.2.3\\},{\\name\\:\\ack-scheduler\\,\\version\\:\\v1.35.2-apsara.6.12.6.adca1d58\\},{\\name\\:\\kube-flannel-ds\\,\\version\\:\\v0.28.0.6\\},{\\name\\:\\cloud-controller-manager\\,\\version\\:\\v2.15.1\\},{\\name\\:\\storage-operator\\,\\version\\:\\v1.35.5\\},{\\name\\:\\pod-readinessgate-webhook\\,\\version\\:\\v1.0.0\\},{\\name\\:\\csi-provisioner\\,\\version\\:\\v1.37.4\\},{\\name\\:\\kube-apiserver\\,\\version\\:\\v1.35.10-aliyun.1\\},{\\name\\:\\metrics-aggregator\\,\\version\\:\\v1.9.7\\},{\\name\\:\\kube-controller-manager\\,\\version\\:\\v1.35.10-aliyun.1\\},{\\name\\:\\ack-ram-authenticator\\,\\version\\:\\0.5.1\\}],\\AuditProjectName\\:\\\\,\\Capabilities\\:{\\AnyAZ\\:true,\\CSI\\:true,\\CpuPolicy\\:true,\\DeploymentSet\\:true,\\DisableEncryption\\:true,\\EncryptionKMSKeyId\\:\\\\,\\EnterpriseSecurityGroup\\:true,\\HpcCluster\\:true,\\IntelSGX\\:false,\\Knative\\:true,\\Network\\:\\Flannel\\,\\NgwPayByLcu\\:true,\\NodeCIDRMask\\:\\25\\,\\NodeNameMode\\:true,\\ProxyMode\\:\\\\,\\PublicSLB\\:true,\\RamRoleType\\:\\restricted\\,\\SLSProjectName\\:true,\\SandboxRuntime\\:true,\\SnapshotPolicy\\:true,\\Taint\\:true,\\TerwayEniip\\:true,\\UserData\\:true},\\CloudMonitorVersion\\:\\\\,\\ClusterDomain\\:\\\\,\\ControlPlaneLogConfig\\:{\\components\\:null},\\DockerVersion\\:\\\\,\\EtcdVersion\\:\\\\,\\ExtraCertSAN\\:null,\\FreeTier\\:false,\\HasSandboxRuntime\\:false,\\IPStack\\:\\ipv4\\,\\ImageType\\:\\AliyunLinux3ContainerOptimized\\,\\IsExtendedSupportVersion\\:false,\\KubernetesVersion\\:\\1.35.10-aliyun.1\\,\\MultiAZ\\:false,\\NameMode\\:\\\\,\\NextVersion\\:\\\\,\\OSType\\:\\Linux\\,\\Platform\\:\\AliyunLinux\\,\\PodVswitchId\\:\\\\,\\Provider\\:\\\\,\\RRSAConfig\\:{\\enabled\\:false},\\RamRoleType\\:\\\\,\\ResourceGroupId\\:\\rg-acfnvekhilw5kmy\\,\\Runtime\\:\\containerd\\,\\RuntimeVersion\\:\\2.3.6\\,\\ServiceCIDR\\:\\172.28.0.0/16\\,\\SubClass\\:\\default\\,\\SupportPlatforms\\:[\\CentOS\\,\\AliyunLinux\\,\\Windows\\,\\WindowsCore\\],\\Timezone\\:\\\\,\\VSwitchIds\\:[\\vsw-mj7m656u1l4a1uv8v65w2\\],\\VersionSpec\\:null,\\VpcCidr\\:\\10.0.0.0/22\\,\\ack-nvidia-device-pluginVersion\\:\\0.8.1\\,\\ack-ram-authenticatorVersion\\:\\0.5.1\\,\\ack-schedulerVersion\\:\\v1.35.2-apsara.6.12.6.adca1d58\\,\\alicloud-monitor-controllerVersion\\:\\v1.8.14\\,\\cloud-controller-managerVersion\\:\\v2.15.1\\,\\cnfs-controllerVersion\\:\\v1.2.5\\,\\corednsVersion\\:\\v1.13.2.3\\,\\csi-pluginVersion\\:\\v1.37.4\\,\\csi-provisionerVersion\\:\\v1.37.4\\,\\gateway-apiVersion\\:\\1.3.0\\,\\kube-apiserverVersion\\:\\v1.35.10-aliyun.1\\,\\kube-controller-managerVersion\\:\\v1.35.10-aliyun.1\\,\\kube-flannel-dsVersion\\:\\v0.28.0.6\\,\\metrics-aggregatorVersion\\:\\v1.9.7\\,\\metrics-serverVersion\\:\\v0.3.18-6552e32-aliyun\\,\\pod-readinessgate-webhookVersion\\:\\v1.0.0\\,\\storage-operatorVersion\\:\\v1.35.5\\}"
      },
      {
        "key": "Name",
        "value": "tb5rdginthkrcv5cfffv"
      },
      {
        "key": "NetworkMode",
        "value": "vpc"
      },
      {
        "key": "Parameters",
        "value": "{ALIYUN::AccountId:5469257408566579,ALIYUN::NoValue:None,ALIYUN::Region:ap-northeast-2,ALIYUN::ResourceGroupId:rg-acfnvekhilw5kmy,ALIYUN::StackId:4edbd5fd-4d97-49f0-b706-dd43c07df3eb,ALIYUN::StackName:k8s-for-cs-c1415ed3e14254ac89bf7135e87c01f40,ALIYUN::TenantId:5469257408566579,AdjustmentType:TotalCapacity,BetaVersion:,CloudMonitorFlags:False,CloudMonitorVersion:1.3.7,ClusterDns:172.28.0.10,ClusterId:c1415ed3e14254ac89bf7135e87c01f40,ContainerCIDR:172.23.0.0/16,CustomK8sWorkerRole:,DisableAddons:True,DisableAutoCreateK8sWorkerRole:False,DisableAutoCreateK8sWorkerRolePolicy:True,DockerVersion:17.06.2-ce-3,ESSDeletionProtection:True,Eip:True,EipAddress:,EtcdVersion:v3.1.11,ExecuteVersion:167457136,HealthCheckType:NONE,IPStack:ipv4,ImageId:aliyun_3_x64_20G_container_optimized_alibase_20261105.vhd,K8sWorkerPolicyDocument:{\\Statement\\: [{\\Action\\: [\\ecs:DescribeInstanceAttribute\\, \\ecs:DescribeInstances\\], \\Effect\\: \\Allow\\, \\Resource\\: [\\*\\]}, {\\Action\\: [\\log:GetProject\\, \\log:GetLogStore\\, \\log:GetConfig\\, \\log:GetMachineGroup\\, \\log:GetAppliedMachineGroups\\, \\log:GetAppliedConfigs\\, \\log:GetIndex\\, \\log:GetSavedSearch\\, \\log:GetDashboard\\, \\log:GetJob\\], \\Effect\\: \\Allow\\, \\Resource\\: [\\*\\]}, {\\Action\\: [\\cr:GetAuthorizationToken\\, \\cr:ListInstanceEndpoint\\, \\cr:PullRepository\\, \\cr:GetInstanceVpcEndpoint\\], \\Effect\\: \\Allow\\, \\Resource\\: [\\*\\]}], \\Version\\: \\1\\},KeyPair:,KubernetesVersion:1.35.10-aliyun.1,MasterSLBPrivateIP:10.0.1.2,NatGateway:False,NatGatewayId:ngw-mj7t2i28p88wvj5le0nsq,NatGatewayType:Enhanced,NatGatewayVswitchId:,Network:Flannel,NodeNameMode:nodeip,NumOfNodes:0,OSType:Linux,Password:******,PodVswitchIds:[],ProtectedInstances:,ProxyMode:iptables,RemoveInstanceIds:,ResourceGroupId:rg-acfnvekhilw5kmy,SNatEntry:True,ScaleOutToken:None,SecurityGroupId:sg-mj79khwr2rq76n7e3jny,ServiceCIDR:172.28.0.0/16,SetUpArgs:--addon-names kube-flannel-ds,csi-plugin,csi-provisioner --labels CB-SPIDER:PMKS:CLUSTER=owned --node-cidr-mask 25 --registry-url registry-ap-northeast-2-vpc.ack.aliyuncs.com --runtime containerd --runtime-version 2.3.6,SnatTableId:stb-mj7px6m9cwkfdy0bnm5xa,Tags:[{\\Key\\: \\CB-SPIDER:PMKS:CLUSTER\\, \\Value\\: \\owned\\}, {\\Key\\: \\ack.aliyun.com\\, \\Value\\: \\c1415ed3e14254ac89bf7135e87c01f40\\}],UserData:,VpcCidrWithSecondaryCidrs:[\\10.0.0.0/22\\],VpcId:vpc-mj7ro2jn79luipulnm4t5,WorkerAutoRenew:False,WorkerAutoRenewPeriod:1,WorkerDataDisk:False,WorkerDataDisks:[],WorkerDeletionProtection:True,WorkerDeploymentSetId:,WorkerHpcClusterId:,WorkerImageId:aliyun_3_x64_20G_container_optimized_alibase_20261105.vhd,WorkerInstanceChargeType:PostPaid,WorkerInstanceTypes:ecs.n4.large,WorkerKeyPair:,WorkerLoginPassword:******,WorkerPeriod:3,WorkerPeriodUnit:Month,WorkerSnapshotPolicyId:******,WorkerSystemDiskCategory:cloud_ssd,WorkerSystemDiskPerformanceLevel:null,WorkerSystemDiskSize:40,WorkerVSwitchIds:vsw-mj7m656u1l4a1uv8v65w2,ZoneId:}"
      },
      {
        "key": "Profile",
        "value": "Default"
      },
      {
        "key": "RegionId",
        "value": "ap-northeast-2"
      },
      {
        "key": "ResourceGroupId",
        "value": "rg-acfnvekhilw5kmy"
      },
      {
        "key": "SecurityGroupId",
        "value": "sg-mj79khwr2rq76n7e3jny"
      },
      {
        "key": "Size",
        "value": "0"
      },
      {
        "key": "State",
        "value": "running"
      },
      {
        "key": "SubnetCidr",
        "value": "172.23.0.0/16"
      },
      {
        "key": "Tags",
        "value": "{key:CB-SPIDER:PMKS:CLUSTER,value:owned}; {key:ack.aliyun.com,value:c1415ed3e14254ac89bf7135e87c01f40}"
      },
      {
        "key": "Updated",
        "value": "2026-12-15T20:03:16+08:00"
      },
      {
        "key": "VpcId",
        "value": "vpc-mj7ro2jn79luipulnm4t5"
      },
      {
        "key": "VswitchId",
        "value": "vsw-mj7m656u1l4a1uv8v65w2"
      },
      {
        "key": "WorkerRamRoleName",
        "value": "KubernetesWorkerRole-4edbd5fd-4d97-49f0-b706-dd43c07df3eb"
      },
      {
        "key": "ZoneId",
        "value": "ap-northeast-2a"
      }
    ]
  }
}
```

</details>

