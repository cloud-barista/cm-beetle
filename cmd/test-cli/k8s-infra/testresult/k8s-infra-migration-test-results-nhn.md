# CM-Beetle K8s Infra Migration Test Results - NHNCloud-Pangyo

> [!NOTE]
> Full lifecycle against a real CSP: recommend -> validate -> migrate -> list -> get -> workload -> delete -> residual.

## Environment

- CSP / Region: nhn / kr1
- CM-Beetle URL: http://localhost:8056
- CM-Beetle Version: v0.6.6+ (7f4a5c8)
- Git Commit: 7f4a5c8
- Namespace: mig01
- Test Date: 2026-12-15 20:59:12 KST
- Cluster ID: mig08-on-prem-k8s-cluster

## Test result for NHN

### Test Results Summary

| Test | Step (Endpoint / Description) | Status | Duration | Details |
|------|-------------------------------|--------|----------|----------|
| 1 | `POST /beetle/recommendation/k8sCluster` | ✅ **PASS** | 1.466s | Pass |
| 2 | `POST /beetle/validation/ns/mig01/k8sCluster` | ✅ **PASS** | 120ms | Pass |
| 3 | `POST /beetle/migration/ns/mig01/k8sCluster` | ✅ **PASS** | 20m15.968s | Pass |
| 4 | `GET /beetle/migration/ns/mig01/k8sCluster?option=id` | ✅ **PASS** | 3ms | Pass |
| 5 | `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 5.261s | Pass |
| 6 | Workload Verification (Kubeconfig, K8s API, Nginx) | ✅ **PASS** | 2m10.951s | Pass |
| 7 | `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 2m20.76s | Pass |
| 8 | Residual Resource Check | ✅ **PASS** | 21ms | Pass |

**Overall Result**: 8/8 tests passed ✅

**Total Duration**: 24m54.548s

*Test executed on December 15, 2026 at 20:59:12 KST (2026-12-15 20:59:12 KST) using CM-Beetle automated test CLI*

---

## Step Details

### Step 1: `POST /beetle/recommendation/k8sCluster`

- **Duration**: 1.465s
- **Status Code**: 200

- ℹ️  cluster: on-prem-k8s-cluster (version v1.34.3)
- ℹ️  node groups: 1
- ℹ️  node group[0] "workers1" spec=nhn+kr1+m2.c4m8 nodes=2

### Step 2: `POST /beetle/validation/ns/mig01/k8sCluster`

- **Duration**: 119ms
- **Status Code**: 200

- ✅ Target K8s infra model is valid for migration (0 issues)

### Step 3: `POST /beetle/migration/ns/mig01/k8sCluster`

- **Duration**: 20m15.967s
- **Status Code**: 202

- ℹ️  lineage: {SourceGroupId:sg-k8s-test SourceModelId:src-mdl-k8s-test PlanningModelId:plan-mdl-k8s-test TargetModelId:tgt-mdl-k8s-test}
- ℹ️  nameSeed: mig08
- ℹ️  async reqId: 1797335954556041610
- ℹ️  cluster id: mig08-on-prem-k8s-cluster
- ℹ️  elapsed: 20m15s
- ✅ status: Active

### Step 4: `GET /beetle/migration/ns/mig01/k8sCluster?option=id`

- **Duration**: 2ms
- **Status Code**: 200

- ✅ migrated cluster present in list (2 total)

### Step 5: `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 5.26s
- **Status Code**: 200

- ✅ status: Active
- ✅ node group count matches recommendation: 1
- ✅ node group "workers1" matches (spec=nhn+kr1+m2.c4m8, nodes=2)
- ✅ version: v1.34.3 (recommended v1.34.3)
- ✅ label cm-migrated-at=2026-12-15T11:59:58Z
- ✅ label cm-source-group-id=sg-k8s-test
- ✅ label cm-source-model-id=src-mdl-k8s-test
- ✅ label cm-planning-model-id=plan-mdl-k8s-test
- ✅ label cm-target-model-id=tgt-mdl-k8s-test

### Step 6: Workload Verification (Kubeconfig, K8s API, Nginx)

- **Duration**: 2m10.95s

- ✅ kubeconfig obtained (server: https://db116855-nks-kr1.container.nhncloud.com:6443)
- ℹ️  auth method: client certificate in kubeconfig
- ✅ API server reachable (v1.34.3)
- ✅ 2 node(s) Ready, matching the recommendation
- ✅ nginx Deployment created
- ✅ nginx pod Running (attempt 1)
- ✅ LoadBalancer Service created
- ✅ LoadBalancer address assigned: 125.6.40.120
- ✅ nginx served over the LoadBalancer at 125.6.40.120 (attempt 2)
- ✅ LoadBalancer Service removed
- ✅ nginx Deployment removed

### Step 7: `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 2m20.759s
- **Status Code**: 200

- ✅ deleted on attempt 1 (2m20s)

### Step 8: Residual Resource Check

- **Duration**: 21ms

- ℹ️  VNet mig08-k8s-vpc preserved (managed independently from cluster lifecycle)
- ℹ️  SecurityGroup mig08-k8s-sg preserved (managed independently from cluster lifecycle)
- ℹ️  SshKey mig08-k8s-sshkey preserved (managed independently from cluster lifecycle)

## Recommendation (input to migration)

<details>
  <summary> <ins>Click to see the recommendation</ins> </summary>

```json
{
  "status": "recommended",
  "description": "K8s cluster recommendation for nhn kr1 (source: v1.34.0 → target: vv1.34.3)",
  "targetCloud": {
    "csp": "nhn",
    "region": "kr1"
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
    "connectionName": "nhn-kr1",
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
    "connectionName": "nhn-kr1",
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
      "connectionName": "nhn-kr1",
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
    "connectionName": "nhn-kr1",
    "description": "Migrated from on-premise K8s cluster (v1.34.0, 2 workers)",
    "name": "on-prem-k8s-cluster",
    "version": "v1.34.3",
    "vNetId": "",
    "subnetIds": null,
    "securityGroupIds": null,
    "k8sNodeGroupList": [
      {
        "name": "workers1",
        "imageId": "default",
        "specId": "nhn+kr1+m2.c4m8",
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
  "id": "mig08-on-prem-k8s-cluster",
  "uid": "tbntqlh6322jg4c61309",
  "name": "mig08-on-prem-k8s-cluster",
  "connectionName": "nhn-kr1",
  "connectionConfig": {
    "configName": "nhn-kr1",
    "providerName": "nhn",
    "driverName": "nhn-driver-v1.0.so",
    "credentialName": "nhn",
    "credentialHolder": "admin",
    "regionZoneInfoName": "nhn-kr1",
    "regionZoneInfo": {
      "assignedRegion": "KR1",
      "assignedZone": "kr-pub-a"
    },
    "regionDetail": {
      "regionId": "KR1",
      "regionName": "kr1",
      "description": "Pangyo (South Korea)",
      "location": {
        "display": "Pangyo (South Korea)",
        "latitude": 37.390889,
        "longitude": 127.096792
      },
      "zones": [
        "kr-pub-a",
        "kr-pub-b"
      ]
    },
    "regionRepresentative": true,
    "verified": true
  },
  "description": "Migrated from on-premise K8s cluster (v1.34.0, 2 workers)",
  "systemMessage": "",
  "label": {
    "cm-migrated-at": "2026-12-15T11:59:58Z",
    "cm-planning-model-id": "plan-mdl-k8s-test",
    "cm-source-group-id": "sg-k8s-test",
    "cm-source-model-id": "src-mdl-k8s-test",
    "cm-target-model-id": "tgt-mdl-k8s-test",
    "sys.connectionName": "nhn-kr1",
    "sys.createdTime": "2026-12-15 12:00:26 +0000 UTC",
    "sys.cspResourceId": "db116855-8da2-4960-a0dc-ef46ac0bce0f",
    "sys.cspResourceName": "tbntqlh6322jg4c61309",
    "sys.description": "Migrated from on-premise K8s cluster (v1.34.0, 2 workers)",
    "sys.id": "mig08-on-prem-k8s-cluster",
    "sys.labelType": "k8s",
    "sys.manager": "cb-tumblebug",
    "sys.name": "mig08-on-prem-k8s-cluster",
    "sys.namespace": "mig01",
    "sys.uid": "tbntqlh6322jg4c61309",
    "sys.version": "v1.34.3"
  },
  "systemLabel": "",
  "version": "v1.34.3",
  "network": {
    "vNetId": "mig08-k8s-vpc",
    "subnetIds": [
      "mig08-k8s-subnet-a"
    ],
    "securityGroupIds": [
      "mig08-k8s-sg"
    ],
    "keyValueList": null
  },
  "k8sNodeGroupList": [
    {
      "id": "workers1",
      "name": "workers1",
      "imageId": "default",
      "specId": "nhn+kr1+m2.c4m8",
      "rootDiskType": "General HDD",
      "rootDiskSize": 100,
      "sshKeyId": "mig08-k8s-sshkey",
      "onAutoScaling": false,
      "desiredNodeSize": 2,
      "minNodeSize": 0,
      "maxNodeSize": 0,
      "status": "Active",
      "k8sNodes": [
        {
          "cspResourceName": "tbntqlh6322jg4c61309-default-worker-node-0",
          "cspResourceId": "21830048-7f34-4c45-881a-55222bdba84f"
        },
        {
          "cspResourceName": "tbntqlh6322jg4c61309-default-worker-node-1",
          "cspResourceId": "f0eb3b74-a9d2-4bb8-abeb-5fed97386ce2"
        }
      ],
      "keyValueList": [
        {
          "key": "ID",
          "value": "117654"
        },
        {
          "key": "UUID",
          "value": "9cf952e9-0054-46dc-ac56-3aec88622849"
        },
        {
          "key": "Name",
          "value": "default-worker"
        },
        {
          "key": "ClusterID",
          "value": "db116855-8da2-4960-a0dc-ef46ac0bce0f"
        },
        {
          "key": "ProjectID",
          "value": "6fc6c2ef568f45f7a9bdc6be211f52f9"
        },
        {
          "key": "Labels",
          "value": "{additional_network_id_list:,additional_subnet_id_list:,allow_signal_api:false,availability_zone:kr-pub-a,boot_volume_size:100,boot_volume_type:General HDD,ca_enable:false,ca_max_node_count:0,ca_min_node_count:0,ca_pod_replicas:1,ca_scale_down_delay_after_add:10,ca_scale_down_enable:true,ca_scale_down_unneeded_time:10,ca_scale_down_util_thresh:50,cert_manager_api:True,cgroup:v2,clusterautoscale:nodegroupfeature,cni_driver:calico,cni_tag:v3.31.4,deploy_action:,external_network_id:a858742a-245b-41d3-9a05-617e1b069eb9,external_subnet_id_list:cb12a663-9938-4aa5-85aa-0945d74c4462:42ae5884-70bf-4232-8baa-f514ac280775:05f97c52-a6c3-4422-8b24-31de607fed1c:22011c23-653a-425b-b093-7bf3fb25574d:6d8e37b1-4c4b-4ed6-b34c-b2e12957d00a:85558a25-94b7-459d-b8ba-53740c9310db:eeb4ec59-4886-4283-94d9-7192ee41bd65:0af1bb82-f31c-4d74-9108-f93001bc21f2:be54270f-4858-413c-b448-135dc37521da:714c8fe2-d064-47f6-8451-9fbcc388817d:4b4ed6ce-5f41-4d3c-8363-9e9928cdf51e:995add64-8bda-468e-af0f-533c00888f5a:91ab5eda-69a2-4312-8968-ec48bf7eaef0:f7038b14-a310-4eb6-92ed-a7d9551b82d7:679217b7-1e03-4ce0-8007-7e5cf4f1c47c:27de04d3-8984-4430-843d-bcfd6f821fdf:0641f8ac-c7e9-43a8-9eb5-ba63d08b83e0:a6f27f47-166a-4a71-b09d-ae2d3ff0aedf:3e4a8dea-4287-4039-9f52-7317a1065723:62733ccb-1ab7-4913-b407-62e0381b5a6b:cf714aed-b3c6-45eb-8867-08dce9f27f92:170c7e54-3710-4889-a726-f8fa868b191d:a107a4f8-0e05-44ca-8574-c311f36a9c96:716da39f-19cb-4adb-a533-8a040232e4fd:7c5aabaa-63ea-410d-8644-20185b7e31c8:fc06aecc-b0f9-48ad-9034-62a411c8cc9a:8c4e3353-266b-4d0d-b35f-997659a154bc:fb3d25ea-3f60-4928-b56a-ca152f8eceee:11133113-1a2c-4a67-b06f-0b4cf9809e92:d3e22864-b278-4923-9af5-d4f07d2ee0fb:0c844317-a014-4965-9bc8-c5588d668698:d1e765e5-3f2e-49cf-bf9c-c6cbe5a2e496:24d9fcc8-5725-4da5-9aa4-ad7707b1cfed:de20ab10-e4dc-448d-a9a1-cc081fffed9e:161335a4-c65b-47a6-bd87-4205b75ce7ca:6fe5086b-ef56-4454-8aee-fe9d169bfdbf:5cdf279e-1335-4b75-b802-0f5c75337b54:7e486769-a377-46aa-8ec3-f0e4c2dd6c30:7f6c2ade-1b11-433b-ad6c-3edefbfc038b:e70a4a7f-d58d-497e-9161-ec75415c0724:a2551567-b464-424c-ab13-8dcaf1871348:e4375237-baba-4a41-a928-b4693ba0e7a3:9217260d-35df-4c69-af35-340a721533a8:e8951dff-aa5a-4619-bebe-fc919a92866b:0bce294a-b772-4c6c-97c9-25e3c2f2ce72:26e80586-ce00-4b45-9f23-a5f8a27485b1:5641871e-1d78-4978-a89a-63661e851cba:d832f723-5fe6-4f55-9493-5fe9467cc259:d73e0bcc-4bce-4e3d-ade8-8b041cbf8232:697edd38-a62e-4ed2-a225-e27d0a40ce89,extra_security_groups:[],extra_volumes:[],kube_tag:v1.34.3,kube_version_status:LATEST,master_lb_floating_ip_enabled:True,mba_scale_in:{\\enable\\: false, \\min_node_count\\: 1, \\rules_operator\\: \\OR\\, \\delay\\: 10, \\adjustment_count\\: 1, \\rules\\: []},mba_scale_out:{\\enable\\: false, \\max_node_count\\: 10, \\rules_operator\\: \\OR\\, \\delay\\: 10, \\adjustment_count\\: 1, \\rules\\: []},node_image:f5ced077-e557-4891-b3b5-ecd4d2069fdf,node_list:21830048-7f34-4c45-881a-55222bdba84f:f0eb3b74-a9d2-4bb8-abeb-5fed97386ce2,node_resize_complete_time:2026-12-15T21:18:29,platform_version:1.202611.1,pods_network_cidr:10.100.0.0/16,pods_network_subnet:24,project_domain:NORMAL,requested_node_count:2,restore_status_on_failure:,service_cluster_ip_range:10.254.0.0/16,station_id:default,strict_sg_rules:False,upgradable_kube_versions:[],upgradable_platform_version:}"
        },
        {
          "key": "Links",
          "value": "{href:https://kr1-api-kubernetes-infrastructure.nhncloudservice.com/v1/clusters/db116855-8da2-4960-a0dc-ef46ac0bce0f/nodegroups/9cf952e9-0054-46dc-ac56-3aec88622849,rel:self}; {href:https://kr1-api-kubernetes-infrastructure.nhncloudservice.com/clusters/db116855-8da2-4960-a0dc-ef46ac0bce0f/nodegroups/9cf952e9-0054-46dc-ac56-3aec88622849,rel:bookmark}"
        },
        {
          "key": "FlavorID",
          "value": "edc79d63-98c3-4b77-a2d4-482d70e6b554"
        },
        {
          "key": "ImageID",
          "value": "f5ced077-e557-4891-b3b5-ecd4d2069fdf"
        },
        {
          "key": "NodeAddresses",
          "value": "10.0.1.77; 10.0.1.50"
        },
        {
          "key": "NodeCount",
          "value": "2"
        },
        {
          "key": "Role",
          "value": "worker"
        },
        {
          "key": "MinNodeCount",
          "value": "1"
        },
        {
          "key": "IsDefault",
          "value": "false"
        },
        {
          "key": "StackID",
          "value": "dea05fa7-dffc-45ff-b52d-16711e3590a2"
        },
        {
          "key": "Status",
          "value": "CREATE_COMPLETE"
        },
        {
          "key": "StatusReason",
          "value": "Deploy completed successfully"
        },
        {
          "key": "CreatedAt",
          "value": "2026-12-15T12:00:27Z"
        },
        {
          "key": "UpdatedAt",
          "value": "2026-12-15T12:19:10Z"
        }
      ],
      "cspResourceName": "workers1",
      "cspResourceId": "9cf952e9-0054-46dc-ac56-3aec88622849",
      "spiderViewK8sNodeGroupDetail": {
        "IId": {
          "NameId": "workers1",
          "SystemId": "9cf952e9-0054-46dc-ac56-3aec88622849"
        },
        "ImageIID": {
          "NameId": "f5ced077-e557-4891-b3b5-ecd4d2069fdf",
          "SystemId": "f5ced077-e557-4891-b3b5-ecd4d2069fdf"
        },
        "VMSpecName": "m2.c4m8",
        "RootDiskType": "General HDD",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tbgflj66qsfi290ltir9",
          "SystemId": "tbgflj66qsfi290ltir9"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 0,
        "MaxNodeSize": 0,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "tbntqlh6322jg4c61309-default-worker-node-0",
            "SystemId": "21830048-7f34-4c45-881a-55222bdba84f"
          },
          {
            "NameId": "tbntqlh6322jg4c61309-default-worker-node-1",
            "SystemId": "f0eb3b74-a9d2-4bb8-abeb-5fed97386ce2"
          }
        ],
        "KeyValueList": [
          {
            "key": "ID",
            "value": "117654"
          },
          {
            "key": "UUID",
            "value": "9cf952e9-0054-46dc-ac56-3aec88622849"
          },
          {
            "key": "Name",
            "value": "default-worker"
          },
          {
            "key": "ClusterID",
            "value": "db116855-8da2-4960-a0dc-ef46ac0bce0f"
          },
          {
            "key": "ProjectID",
            "value": "6fc6c2ef568f45f7a9bdc6be211f52f9"
          },
          {
            "key": "Labels",
            "value": "{additional_network_id_list:,additional_subnet_id_list:,allow_signal_api:false,availability_zone:kr-pub-a,boot_volume_size:100,boot_volume_type:General HDD,ca_enable:false,ca_max_node_count:0,ca_min_node_count:0,ca_pod_replicas:1,ca_scale_down_delay_after_add:10,ca_scale_down_enable:true,ca_scale_down_unneeded_time:10,ca_scale_down_util_thresh:50,cert_manager_api:True,cgroup:v2,clusterautoscale:nodegroupfeature,cni_driver:calico,cni_tag:v3.31.4,deploy_action:,external_network_id:a858742a-245b-41d3-9a05-617e1b069eb9,external_subnet_id_list:cb12a663-9938-4aa5-85aa-0945d74c4462:42ae5884-70bf-4232-8baa-f514ac280775:05f97c52-a6c3-4422-8b24-31de607fed1c:22011c23-653a-425b-b093-7bf3fb25574d:6d8e37b1-4c4b-4ed6-b34c-b2e12957d00a:85558a25-94b7-459d-b8ba-53740c9310db:eeb4ec59-4886-4283-94d9-7192ee41bd65:0af1bb82-f31c-4d74-9108-f93001bc21f2:be54270f-4858-413c-b448-135dc37521da:714c8fe2-d064-47f6-8451-9fbcc388817d:4b4ed6ce-5f41-4d3c-8363-9e9928cdf51e:995add64-8bda-468e-af0f-533c00888f5a:91ab5eda-69a2-4312-8968-ec48bf7eaef0:f7038b14-a310-4eb6-92ed-a7d9551b82d7:679217b7-1e03-4ce0-8007-7e5cf4f1c47c:27de04d3-8984-4430-843d-bcfd6f821fdf:0641f8ac-c7e9-43a8-9eb5-ba63d08b83e0:a6f27f47-166a-4a71-b09d-ae2d3ff0aedf:3e4a8dea-4287-4039-9f52-7317a1065723:62733ccb-1ab7-4913-b407-62e0381b5a6b:cf714aed-b3c6-45eb-8867-08dce9f27f92:170c7e54-3710-4889-a726-f8fa868b191d:a107a4f8-0e05-44ca-8574-c311f36a9c96:716da39f-19cb-4adb-a533-8a040232e4fd:7c5aabaa-63ea-410d-8644-20185b7e31c8:fc06aecc-b0f9-48ad-9034-62a411c8cc9a:8c4e3353-266b-4d0d-b35f-997659a154bc:fb3d25ea-3f60-4928-b56a-ca152f8eceee:11133113-1a2c-4a67-b06f-0b4cf9809e92:d3e22864-b278-4923-9af5-d4f07d2ee0fb:0c844317-a014-4965-9bc8-c5588d668698:d1e765e5-3f2e-49cf-bf9c-c6cbe5a2e496:24d9fcc8-5725-4da5-9aa4-ad7707b1cfed:de20ab10-e4dc-448d-a9a1-cc081fffed9e:161335a4-c65b-47a6-bd87-4205b75ce7ca:6fe5086b-ef56-4454-8aee-fe9d169bfdbf:5cdf279e-1335-4b75-b802-0f5c75337b54:7e486769-a377-46aa-8ec3-f0e4c2dd6c30:7f6c2ade-1b11-433b-ad6c-3edefbfc038b:e70a4a7f-d58d-497e-9161-ec75415c0724:a2551567-b464-424c-ab13-8dcaf1871348:e4375237-baba-4a41-a928-b4693ba0e7a3:9217260d-35df-4c69-af35-340a721533a8:e8951dff-aa5a-4619-bebe-fc919a92866b:0bce294a-b772-4c6c-97c9-25e3c2f2ce72:26e80586-ce00-4b45-9f23-a5f8a27485b1:5641871e-1d78-4978-a89a-63661e851cba:d832f723-5fe6-4f55-9493-5fe9467cc259:d73e0bcc-4bce-4e3d-ade8-8b041cbf8232:697edd38-a62e-4ed2-a225-e27d0a40ce89,extra_security_groups:[],extra_volumes:[],kube_tag:v1.34.3,kube_version_status:LATEST,master_lb_floating_ip_enabled:True,mba_scale_in:{\\enable\\: false, \\min_node_count\\: 1, \\rules_operator\\: \\OR\\, \\delay\\: 10, \\adjustment_count\\: 1, \\rules\\: []},mba_scale_out:{\\enable\\: false, \\max_node_count\\: 10, \\rules_operator\\: \\OR\\, \\delay\\: 10, \\adjustment_count\\: 1, \\rules\\: []},node_image:f5ced077-e557-4891-b3b5-ecd4d2069fdf,node_list:21830048-7f34-4c45-881a-55222bdba84f:f0eb3b74-a9d2-4bb8-abeb-5fed97386ce2,node_resize_complete_time:2026-12-15T21:18:29,platform_version:1.202611.1,pods_network_cidr:10.100.0.0/16,pods_network_subnet:24,project_domain:NORMAL,requested_node_count:2,restore_status_on_failure:,service_cluster_ip_range:10.254.0.0/16,station_id:default,strict_sg_rules:False,upgradable_kube_versions:[],upgradable_platform_version:}"
          },
          {
            "key": "Links",
            "value": "{href:https://kr1-api-kubernetes-infrastructure.nhncloudservice.com/v1/clusters/db116855-8da2-4960-a0dc-ef46ac0bce0f/nodegroups/9cf952e9-0054-46dc-ac56-3aec88622849,rel:self}; {href:https://kr1-api-kubernetes-infrastructure.nhncloudservice.com/clusters/db116855-8da2-4960-a0dc-ef46ac0bce0f/nodegroups/9cf952e9-0054-46dc-ac56-3aec88622849,rel:bookmark}"
          },
          {
            "key": "FlavorID",
            "value": "edc79d63-98c3-4b77-a2d4-482d70e6b554"
          },
          {
            "key": "ImageID",
            "value": "f5ced077-e557-4891-b3b5-ecd4d2069fdf"
          },
          {
            "key": "NodeAddresses",
            "value": "10.0.1.77; 10.0.1.50"
          },
          {
            "key": "NodeCount",
            "value": "2"
          },
          {
            "key": "Role",
            "value": "worker"
          },
          {
            "key": "MinNodeCount",
            "value": "1"
          },
          {
            "key": "IsDefault",
            "value": "false"
          },
          {
            "key": "StackID",
            "value": "dea05fa7-dffc-45ff-b52d-16711e3590a2"
          },
          {
            "key": "Status",
            "value": "CREATE_COMPLETE"
          },
          {
            "key": "StatusReason",
            "value": "Deploy completed successfully"
          },
          {
            "key": "CreatedAt",
            "value": "2026-12-15T12:00:27Z"
          },
          {
            "key": "UpdatedAt",
            "value": "2026-12-15T12:19:10Z"
          }
        ]
      }
    }
  ],
  "accessInfo": {
    "endpoint": "https://db116855-nks-kr1.container.nhncloud.com:6443",
    "kubeconfig": "apiVersion: v1\nclusters:\n- cluster:\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURMakNDQWhhZ0F3SUJBZ0lRUGRrR1Q4NGxUd0tMV053VVZxdjl4ekFOQmdrcWhraUc5dzBCQVFzRkFEQWYKTVIwd0d3WURWUVFEREJSMFltNTBjV3hvTmpNeU1tcG5OR00yTVRNd09UQWVGdzB5TmpFeU1UUXhNakF3TWpoYQpGdzB6TVRFeU1UUXhNakF3TWpoYU1COHhIVEFiQmdOVkJBTU1GSFJpYm5SeGJHZzJNekl5YW1jMFl6WXhNekE1Ck1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBcnZwWTMzMHlsd0xac2lmQWJpMysKMlNNZXJUREZsOXZ1ZE1KMlZwNzByTUhYUmlNUFluN1RtZTZTYjlzQWZ4bkJWbmQyU3czdWhyK2ZxUnV2eXlqaQpIRkhvTkZMWWh6a0l1bmN4Ykx6YVBKUmxuc1crODgxRXJreVJJcHZ2SGQzRDhZT3hLSzR1SGNBNFR0aFZVZlkzCkIxaG1acVFkREVUVjh0QXNndXhkWW9VK0dWZXZVa1JJSmd4SXdNMzhYK2prYUk0eGEyUm85VHl1bE10b3o1cm4KT1k5TW1sVHJFdFdZN2FpN1hOZUUvTGoxMXV3ckp0NGwrVVNtVDViK21EVkwvbmdOSm1wZnBlZ3pmR1R0N04xcgpnRWFSWk1CcFhuYWUwWTMwSm5aNWNWMnlGQWcrWFRDdUFrSmdSN29JQk5pS0FqUTRNMGVza0xBVGcrMUFxZ045CkNRSURBUUFCbzJZd1pEQVNCZ05WSFJNQkFmOEVDREFHQVFIL0FnRUFNQTRHQTFVZER3RUIvd1FFQXdJQ0JEQWQKQmdOVkhRNEVGZ1FVak40a1UrYkdJQTBvQ3c2cEI3QWY0REg1Lzk4d0h3WURWUjBqQkJnd0ZvQVVqTjRrVStiRwpJQTBvQ3c2cEI3QWY0REg1Lzk4d0RRWUpLb1pJaHZjTkFRRUxCUUFEZ2dFQkFDakkwbGRtbnh3RUhjbmREWEdICnFrZkRvaVZUbkxTbk5KYzBVUVRPVmNxZGl1QmxCWDRvRnMrbEtWVThraFVQdmxSQVU5dllmSWlSTjl1ZmVJMjMKemgzWFBMRjJlcjRCZkxqWHl1N21uTDd4dWE5VjRWZ0VHU3F3NVB1K0ZqK0lQbHdGUGFJRzBtdU56bEVBVU9ZWApkUVd4VDNvRUJvZGVMVGNKbUdLUW02Z3N4MnN2M1pIU1h0K2ZuRTJicmZmdkQ0MUdhNzl0Sm1LRkh3WmJDTjJ4CmNPSDE4L3BWV1d3V0pBcUtSZ2Y3bmZEaG85MjhFSXBaNWdQVG9GelJ1ODhSeU5laWZySlFuaXdDQ053WDRzaVcKQUhGN0J6eHZpc2xVOFA5Qi9tWXltV2dGQzZVUHR2dmtXLzFZQS9BNVhmUkNBQ1Q0aHM5dW1YTFZNcGxlZFZNaQprbGc9Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0=\n    server: https://db116855-nks-kr1.container.nhncloud.com:6443\n  name: \"nks_tbntqlh6322jg4c61309_db116855-8da2-4960-a0dc-ef46ac0bce0f\"\ncontexts:\n- context:\n    cluster: \"nks_tbntqlh6322jg4c61309_db116855-8da2-4960-a0dc-ef46ac0bce0f\"\n    user: \"nks_tbntqlh6322jg4c61309_db116855-8da2-4960-a0dc-ef46ac0bce0f\"\n  name: \"nks_tbntqlh6322jg4c61309_db116855-8da2-4960-a0dc-ef46ac0bce0f\"\ncurrent-context: \"nks_tbntqlh6322jg4c61309_db116855-8da2-4960-a0dc-ef46ac0bce0f\"\nkind: Config\npreferences: {}\nusers:\n- name: \"nks_tbntqlh6322jg4c61309_db116855-8da2-4960-a0dc-ef46ac0bce0f\"\n  user:\n    client-certificate-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURGVENDQWYyZ0F3SUJBZ0lSQUx2SkFBV2ViRUY4dGtSaWY2N0U0NnN3RFFZSktvWklodmNOQVFFTEJRQXcKSHpFZE1Cc0dBMVVFQXd3VWRHSnVkSEZzYURZek1qSnFaelJqTmpFek1Ea3dIaGNOTWpZeE1qRTBNVEl4T1RNegpXaGNOTXpFeE1qRTBNVEl4T1RNeldqQXBNUTR3REFZRFZRUUREQVZoWkcxcGJqRVhNQlVHQTFVRUNnd09jM2x6CmRHVnRPbTFoYzNSbGNuTXdnZ0VpTUEwR0NTcUdTSWIzRFFFQkFRVUFBNElCRHdBd2dnRUtBb0lCQVFEcnpxWGUKVEg5SnpTVlE1SkxtQVB6ZXFlL01BRStOVkxtMkxGeVBtVHVCZXppbDNqVklueEQ4OUdEbUFVN1YwTzNMSEo2UwpjSEI4cUYxclpsWlVlQzFubCtQV0lxbHZGYm5SUEVoR09xV2VMam5odXB6alFqeDJ6MUkxUW5Vczh3allzUGx3CnVKMis4eHU3a3BXcEFkQmliZWFSb2NidSszUGliend6c2oreDNTdE8wd0NtRDBPRTMxbE8zMHFpSmFHeEt5c3MKYzF3ZGRGa2hXTVRYWDhBb1RjK1pGQk1lZ0plMVFuYmhCanJrYWEyRzdNaVJzVXdRZHNrVzRzT1lBMEZ6dDBjWgpqeHBISkZlU3dRaEVPQWN4NiszSWpqWm8xdnhUNWhScXRNU2VFdmtFK0I4elM3cW9lU2pxUW9FdzNtU3RCRlNpCkNHaW05M3hlOGdCOG9pVkxBZ01CQUFHalFqQkFNQjBHQTFVZERnUVdCQlJTOEZzbFplQy9UbEZiMzZaMXVlVm8KclBJNE96QWZCZ05WSFNNRUdEQVdnQlNNM2lSVDVzWWdEU2dMRHFrSHNCL2dNZm4vM3pBTkJna3Foa2lHOXcwQgpBUXNGQUFPQ0FRRUFVRnJDY1hoNzEwQ3FyRDNuQzljTXI5cEpUNkVpRnpJaG5leFlnekEvaDZZcGprS0NFWW1yCmprb0dPczNNcXlmU3YrVzlsRDNkdHVqMjJ0RnNoSlNuUEx3M1RXTjdzWm5MTDUyZEtTZVhLU3htOXk1TVJWVEIKQlhjSTdPNW1zZkJZQkNQZGcwSmdmNXRXZDU1YUxnWVJZT080bk1aNmNnUUx2SFJ5dWZBMThyVzAwYmJUc3lVTApGd01LOEJEQzY4SCs5bVZyaG5HcTR1TEtxbzY0WTBvODJLelFad2xqZkllRGlqb2YvS0M1MytpSnFSd0diM1lUClZ4b0YxWmFKbmRpcnpYNG1Jd3VneENPNkQ0czM1dWg2ZnRpUmZzeWpKTzlRcUdmNkhaMWRLeWwrcGZEV01Uc0oKWnVNdUNIeFErWWpXVUQzTUNSdWFXa0xBUmI1bGVvV0ZsUT09Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0=\n    client-key-data: LS0tLS1CRUdJTiBSU0EgUFJJVkFURSBLRVktLS0tLQpNSUlFcEFJQkFBS0NBUUVBNjg2bDNreC9TYzBsVU9TUzVnRDgzcW52ekFCUGpWUzV0aXhjajVrN2dYczRwZDQxClNKOFEvUFJnNWdGTzFkRHR5eHlla25Cd2ZLaGRhMlpXVkhndFo1ZmoxaUtwYnhXNTBUeElSanFsbmk0NTRicWMKNDBJOGRzOVNOVUoxTFBNSTJMRDVjTGlkdnZNYnU1S1ZxUUhRWW0zbWthSEc3dnR6NG04OE03SS9zZDByVHRNQQpwZzlEaE45WlR0OUtvaVdoc1NzckxITmNIWFJaSVZqRTExL0FLRTNQbVJRVEhvQ1h0VUoyNFFZNjVHbXRodXpJCmtiRk1FSGJKRnVMRG1BTkJjN2RIR1k4YVJ5Ulhrc0VJUkRnSE1ldnR5STQyYU5iOFUrWVVhclRFbmhMNUJQZ2YKTTB1NnFIa282a0tCTU41a3JRUlVvZ2hvcHZkOFh2SUFmS0lsU3dJREFRQUJBb0lCQVFEVU1XcTFOYVU5Wml0MApOWnV5K2FTVFFkeVZlSm9kbGVaZjlsOThvT2taUlNiZXE2ekxJc2lJdCtnU1VZNzlmVHJla1d4b1htSDY2dzdWCnZJdG5DNVhnS0tCUGEzV0lqc1pkY0oraEF0bFNGRXJsdzZXMkl6NkJzMkpJcHZzR2JkVENHYzc5RGtSMU5oTDQKb1ptbk1naXc2akNYVURyUmh0anJKQ25LWTFaSjJBQUpBL0dVaWpiNHQ2ZlRHWnVHRjhmcWhubGcyY0dZU1hRRgpieGZ0dG1zdmVPZzgzUy9XSmlaN0ZMWTNaWk1ZTEJ5WU5mQkU2bVRTQjgydDRwOGY2cGo5RDIvdU5qbi9SK0ptClZ2VXNDOVdpM0J1UkdSazJBTjFaN0FwV1hmMlhiSGJkRWRIY1V2UXM2NllSY2Rad1lqZERvaGdOOVQreFdrOGEKdk5BSmRlRVJBb0dCQVBseW1CWHZqMVBLUGEzL25rQ1QvMGV2UzgvL1p4ZGVyWHpYYjRYN0pUNTNYaUtvNEFTSgpWT0g3b0xwMi9RNVNXd2xGQVJldWxpNTIvM0Y1WDVDM1JtV2p5Ujd6QnBidFpEVXR6U21weUVOczg1MDc0NDNvCisxN3hRRUM4bVFyc3IvajRzZlE1cmdZMEgvQmlWbWJUdEpBczFvR2tHR21WTFNSOW9WdFBHSWh2QW9HQkFQSUEKVkVHa1BpcFJnbmtnSS9QYmMzOTZBbW5sQUdHWU9aK3ZtdE5nVFpwSFNYK2xlUlUxdExBOTEzUUsxUXZtN05jUAoyL0NySmgzWmNzSnYrYVlUQWFxbUV0TU5tVFVQY1k2TkYyRlVUek5oS0JKQzFYTU1yMVR1c0EySzRFeDJEaHUrCnNNMWlmUkZnVWdUeW1zT0hGYjN2OS9KRGR0eGYyMmppR3YwSEdvYmxBb0dCQU9rejVkVVVHa1cyWEFXUVpRMXcKandjZ2JkcnRwaDVtQ0FFZms0YUpiWjlCajBNTjZDaTFqeUtaMFFDaC95QmxnL0JkajVEcFNrUDBRZ2wrOUFYaQpJYkVoOXdPMUppTHhtbTVRL0c0SDZVNkh6QlRpQ1hJQkx3ZnF1U3dNWlhPZUpVRzRsdjJBOHgyZm00QnJIdVdRCjVFeXBibnpTd1hQcjM4RXVwaXdyL1A2SEFvR0FaeUpReGpEUzlZSUxVc2VweXRGcHBaZy8weFZ2VmloajFuUW0KVFpNclAyYkdJZ3BKVWdxeldMRGlVMmdTWjZJZ3FYN3V3dUNOdkFiaDY0K0JHNC9hRS9uMjU4OVJ6ZFVwRmhGMwpOMW1RNzFxbWt6RzhlZTJjQTF3OTEyZXFNNnZVVTJxdk9yaVFpSWsrS3pHaFYxY0lvd3ZUNVlGdTlIZzlyN004CndUejN4eWtDZ1lBMmhKcHBQUVFFWUsrT3d2SXJFNjB4WHBtbGxRdGtlSGJLeFZlTk5wcHRnSlhSbCtNUDkxYnkKS2l4YjZ2TFU4TnFWeGplTGVLc21GMFBNWmk0ZGQ2UXdHNitoWEVmS1crbzNSQmtsdTFNbEZaQkRPbGd6SHRGdgpHMy85NWJYRk5qVjMxQ0xUeVNGcDFJaHhtTlFrRnZhTnRTMVNNVnZTZ0FOYXZ6cWwyU3hOc3c9PQotLS0tLUVORCBSU0EgUFJJVkFURSBLRVktLS0tLQo="
  },
  "addons": {
    "keyValueList": null
  },
  "status": "Active",
  "createdTime": "2026-12-15T12:00:26Z",
  "keyValueList": [
    {
      "key": "APIAddress",
      "value": "https://db116855-nks-kr1.container.nhncloud.com:6443"
    },
    {
      "key": "COEVersion",
      "value": "v1.34.3"
    },
    {
      "key": "ContainerVersion",
      "value": "1.12.6"
    },
    {
      "key": "CreateTimeout",
      "value": "60"
    },
    {
      "key": "CreatedAt",
      "value": "2026-12-15T12:00:26Z"
    },
    {
      "key": "DockerVolumeSize",
      "value": "0"
    },
    {
      "key": "FlavorID",
      "value": "edc79d63-98c3-4b77-a2d4-482d70e6b554"
    },
    {
      "key": "KeyPair",
      "value": "tbgflj66qsfi290ltir9"
    },
    {
      "key": "Labels",
      "value": "{additional_network_id_list:,additional_subnet_id_list:,api_ep_ipacl_enable:false,availability_zone:kr-pub-a,cert_manager_api:True,certificate_expiry:2031-12-14T12:00:26+00:00,cni_driver:calico,cni_tag:v3.31.4,default_security_group:d18d3fcf-c462-43e8-82b9-45232ec3b382,external_network_id:a858742a-245b-41d3-9a05-617e1b069eb9,external_subnet_id_list:cb12a663-9938-4aa5-85aa-0945d74c4462:42ae5884-70bf-4232-8baa-f514ac280775:05f97c52-a6c3-4422-8b24-31de607fed1c:22011c23-653a-425b-b093-7bf3fb25574d:6d8e37b1-4c4b-4ed6-b34c-b2e12957d00a:85558a25-94b7-459d-b8ba-53740c9310db:eeb4ec59-4886-4283-94d9-7192ee41bd65:0af1bb82-f31c-4d74-9108-f93001bc21f2:be54270f-4858-413c-b448-135dc37521da:714c8fe2-d064-47f6-8451-9fbcc388817d:4b4ed6ce-5f41-4d3c-8363-9e9928cdf51e:995add64-8bda-468e-af0f-533c00888f5a:91ab5eda-69a2-4312-8968-ec48bf7eaef0:f7038b14-a310-4eb6-92ed-a7d9551b82d7:679217b7-1e03-4ce0-8007-7e5cf4f1c47c:27de04d3-8984-4430-843d-bcfd6f821fdf:0641f8ac-c7e9-43a8-9eb5-ba63d08b83e0:a6f27f47-166a-4a71-b09d-ae2d3ff0aedf:3e4a8dea-4287-4039-9f52-7317a1065723:62733ccb-1ab7-4913-b407-62e0381b5a6b:cf714aed-b3c6-45eb-8867-08dce9f27f92:170c7e54-3710-4889-a726-f8fa868b191d:a107a4f8-0e05-44ca-8574-c311f36a9c96:716da39f-19cb-4adb-a533-8a040232e4fd:7c5aabaa-63ea-410d-8644-20185b7e31c8:fc06aecc-b0f9-48ad-9034-62a411c8cc9a:8c4e3353-266b-4d0d-b35f-997659a154bc:fb3d25ea-3f60-4928-b56a-ca152f8eceee:11133113-1a2c-4a67-b06f-0b4cf9809e92:d3e22864-b278-4923-9af5-d4f07d2ee0fb:0c844317-a014-4965-9bc8-c5588d668698:d1e765e5-3f2e-49cf-bf9c-c6cbe5a2e496:24d9fcc8-5725-4da5-9aa4-ad7707b1cfed:de20ab10-e4dc-448d-a9a1-cc081fffed9e:161335a4-c65b-47a6-bd87-4205b75ce7ca:6fe5086b-ef56-4454-8aee-fe9d169bfdbf:5cdf279e-1335-4b75-b802-0f5c75337b54:7e486769-a377-46aa-8ec3-f0e4c2dd6c30:7f6c2ade-1b11-433b-ad6c-3edefbfc038b:e70a4a7f-d58d-497e-9161-ec75415c0724:a2551567-b464-424c-ab13-8dcaf1871348:e4375237-baba-4a41-a928-b4693ba0e7a3:9217260d-35df-4c69-af35-340a721533a8:e8951dff-aa5a-4619-bebe-fc919a92866b:0bce294a-b772-4c6c-97c9-25e3c2f2ce72:26e80586-ce00-4b45-9f23-a5f8a27485b1:5641871e-1d78-4978-a89a-63661e851cba:d832f723-5fe6-4f55-9493-5fe9467cc259:d73e0bcc-4bce-4e3d-ade8-8b041cbf8232:697edd38-a62e-4ed2-a225-e27d0a40ce89,k8s_args:{\\kube-apiserver/default-not-ready-toleration-seconds\\: 300, \\kube-apiserver/default-unreachable-toleration-seconds\\: 300, \\kube-controller-manager/node-monitor-grace-period\\: 40, \\kube-controller-manager/unhealthy-zone-threshold\\: 55},kube_tag:v1.34.3,kube_version_status:NEED_K8S_UPGRADE,master_lb_floating_ip_enabled:True,master_metric_agent:telegraf,nks_registry_url:dfe965c3-kr1-registry.container.nhncloud.com/container_service,node_image:f5ced077-e557-4891-b3b5-ecd4d2069fdf,platform_version:1.202611.1,pods_network_cidr:10.100.0.0/16,pods_network_subnet:24,project_domain:NORMAL,service_cluster_ip_range:10.254.0.0/16,station_id:default,strict_sg_rules:False,term_of_validity:5,upgradable_kube_versions:[\\v1.35.5\\],upgradable_platform_version:}"
    },
    {
      "key": "Links",
      "value": "{href:https://kr1-api-kubernetes-infrastructure.nhncloudservice.com/v1/clusters/db116855-8da2-4960-a0dc-ef46ac0bce0f,rel:self}; {href:https://kr1-api-kubernetes-infrastructure.nhncloudservice.com/clusters/db116855-8da2-4960-a0dc-ef46ac0bce0f,rel:bookmark}"
    },
    {
      "key": "MasterCount",
      "value": "3"
    },
    {
      "key": "Name",
      "value": "tbntqlh6322jg4c61309"
    },
    {
      "key": "NodeAddresses",
      "value": "10.0.1.77; 10.0.1.50"
    },
    {
      "key": "NodeCount",
      "value": "2"
    },
    {
      "key": "ProjectID",
      "value": "6fc6c2ef568f45f7a9bdc6be211f52f9"
    },
    {
      "key": "StackID",
      "value": "91dd4cd3-9a56-4d48-b4e7-a22381f9c45c"
    },
    {
      "key": "Status",
      "value": "CREATE_COMPLETE"
    },
    {
      "key": "UUID",
      "value": "db116855-8da2-4960-a0dc-ef46ac0bce0f"
    },
    {
      "key": "UpdatedAt",
      "value": "2026-12-15T12:19:10Z"
    },
    {
      "key": "UserID",
      "value": "2e01defbe8194ba58080494957b78302"
    },
    {
      "key": "FloatingIPEnabled",
      "value": "false"
    },
    {
      "key": "FixedNetwork",
      "value": "72347065-8f56-4c5a-a3af-a4b89c38a841"
    },
    {
      "key": "FixedSubnet",
      "value": "161e332c-1209-4e5a-b86f-2747cdcb01b9"
    },
    {
      "key": "HealthStatus",
      "value": "FRESH"
    },
    {
      "key": "HealthStatusReason",
      "value": "{api:OK,cluster.api_status:NOT_AVAILABLE,cluster.node_status:NOT_AVAILABLE,timestamp:2026-12-15T21:18:49.827343}"
    }
  ],
  "cspResourceName": "tbntqlh6322jg4c61309",
  "cspResourceId": "db116855-8da2-4960-a0dc-ef46ac0bce0f",
  "spiderViewK8sClusterDetail": {
    "IId": {
      "NameId": "tbntqlh6322jg4c61309",
      "SystemId": "db116855-8da2-4960-a0dc-ef46ac0bce0f"
    },
    "Version": "v1.34.3",
    "Network": {
      "VpcIID": {
        "NameId": "tbgg2gmma4jrkdj0u55q",
        "SystemId": "72347065-8f56-4c5a-a3af-a4b89c38a841"
      },
      "SubnetIIDs": [
        {
          "NameId": "tbrchuf6cqraqgnpij1p",
          "SystemId": "161e332c-1209-4e5a-b86f-2747cdcb01b9"
        }
      ],
      "SecurityGroupIIDs": [
        {
          "NameId": "#d18d3fcf-c462-43e8-82b9-45232ec3b382",
          "SystemId": "d18d3fcf-c462-43e8-82b9-45232ec3b382"
        }
      ],
      "KeyValueList": null
    },
    "NodeGroupList": [
      {
        "IId": {
          "NameId": "workers1",
          "SystemId": "9cf952e9-0054-46dc-ac56-3aec88622849"
        },
        "ImageIID": {
          "NameId": "f5ced077-e557-4891-b3b5-ecd4d2069fdf",
          "SystemId": "f5ced077-e557-4891-b3b5-ecd4d2069fdf"
        },
        "VMSpecName": "m2.c4m8",
        "RootDiskType": "General HDD",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tbgflj66qsfi290ltir9",
          "SystemId": "tbgflj66qsfi290ltir9"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 0,
        "MaxNodeSize": 0,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "tbntqlh6322jg4c61309-default-worker-node-0",
            "SystemId": "21830048-7f34-4c45-881a-55222bdba84f"
          },
          {
            "NameId": "tbntqlh6322jg4c61309-default-worker-node-1",
            "SystemId": "f0eb3b74-a9d2-4bb8-abeb-5fed97386ce2"
          }
        ],
        "KeyValueList": [
          {
            "key": "ID",
            "value": "117654"
          },
          {
            "key": "UUID",
            "value": "9cf952e9-0054-46dc-ac56-3aec88622849"
          },
          {
            "key": "Name",
            "value": "default-worker"
          },
          {
            "key": "ClusterID",
            "value": "db116855-8da2-4960-a0dc-ef46ac0bce0f"
          },
          {
            "key": "ProjectID",
            "value": "6fc6c2ef568f45f7a9bdc6be211f52f9"
          },
          {
            "key": "Labels",
            "value": "{additional_network_id_list:,additional_subnet_id_list:,allow_signal_api:false,availability_zone:kr-pub-a,boot_volume_size:100,boot_volume_type:General HDD,ca_enable:false,ca_max_node_count:0,ca_min_node_count:0,ca_pod_replicas:1,ca_scale_down_delay_after_add:10,ca_scale_down_enable:true,ca_scale_down_unneeded_time:10,ca_scale_down_util_thresh:50,cert_manager_api:True,cgroup:v2,clusterautoscale:nodegroupfeature,cni_driver:calico,cni_tag:v3.31.4,deploy_action:,external_network_id:a858742a-245b-41d3-9a05-617e1b069eb9,external_subnet_id_list:cb12a663-9938-4aa5-85aa-0945d74c4462:42ae5884-70bf-4232-8baa-f514ac280775:05f97c52-a6c3-4422-8b24-31de607fed1c:22011c23-653a-425b-b093-7bf3fb25574d:6d8e37b1-4c4b-4ed6-b34c-b2e12957d00a:85558a25-94b7-459d-b8ba-53740c9310db:eeb4ec59-4886-4283-94d9-7192ee41bd65:0af1bb82-f31c-4d74-9108-f93001bc21f2:be54270f-4858-413c-b448-135dc37521da:714c8fe2-d064-47f6-8451-9fbcc388817d:4b4ed6ce-5f41-4d3c-8363-9e9928cdf51e:995add64-8bda-468e-af0f-533c00888f5a:91ab5eda-69a2-4312-8968-ec48bf7eaef0:f7038b14-a310-4eb6-92ed-a7d9551b82d7:679217b7-1e03-4ce0-8007-7e5cf4f1c47c:27de04d3-8984-4430-843d-bcfd6f821fdf:0641f8ac-c7e9-43a8-9eb5-ba63d08b83e0:a6f27f47-166a-4a71-b09d-ae2d3ff0aedf:3e4a8dea-4287-4039-9f52-7317a1065723:62733ccb-1ab7-4913-b407-62e0381b5a6b:cf714aed-b3c6-45eb-8867-08dce9f27f92:170c7e54-3710-4889-a726-f8fa868b191d:a107a4f8-0e05-44ca-8574-c311f36a9c96:716da39f-19cb-4adb-a533-8a040232e4fd:7c5aabaa-63ea-410d-8644-20185b7e31c8:fc06aecc-b0f9-48ad-9034-62a411c8cc9a:8c4e3353-266b-4d0d-b35f-997659a154bc:fb3d25ea-3f60-4928-b56a-ca152f8eceee:11133113-1a2c-4a67-b06f-0b4cf9809e92:d3e22864-b278-4923-9af5-d4f07d2ee0fb:0c844317-a014-4965-9bc8-c5588d668698:d1e765e5-3f2e-49cf-bf9c-c6cbe5a2e496:24d9fcc8-5725-4da5-9aa4-ad7707b1cfed:de20ab10-e4dc-448d-a9a1-cc081fffed9e:161335a4-c65b-47a6-bd87-4205b75ce7ca:6fe5086b-ef56-4454-8aee-fe9d169bfdbf:5cdf279e-1335-4b75-b802-0f5c75337b54:7e486769-a377-46aa-8ec3-f0e4c2dd6c30:7f6c2ade-1b11-433b-ad6c-3edefbfc038b:e70a4a7f-d58d-497e-9161-ec75415c0724:a2551567-b464-424c-ab13-8dcaf1871348:e4375237-baba-4a41-a928-b4693ba0e7a3:9217260d-35df-4c69-af35-340a721533a8:e8951dff-aa5a-4619-bebe-fc919a92866b:0bce294a-b772-4c6c-97c9-25e3c2f2ce72:26e80586-ce00-4b45-9f23-a5f8a27485b1:5641871e-1d78-4978-a89a-63661e851cba:d832f723-5fe6-4f55-9493-5fe9467cc259:d73e0bcc-4bce-4e3d-ade8-8b041cbf8232:697edd38-a62e-4ed2-a225-e27d0a40ce89,extra_security_groups:[],extra_volumes:[],kube_tag:v1.34.3,kube_version_status:LATEST,master_lb_floating_ip_enabled:True,mba_scale_in:{\\enable\\: false, \\min_node_count\\: 1, \\rules_operator\\: \\OR\\, \\delay\\: 10, \\adjustment_count\\: 1, \\rules\\: []},mba_scale_out:{\\enable\\: false, \\max_node_count\\: 10, \\rules_operator\\: \\OR\\, \\delay\\: 10, \\adjustment_count\\: 1, \\rules\\: []},node_image:f5ced077-e557-4891-b3b5-ecd4d2069fdf,node_list:21830048-7f34-4c45-881a-55222bdba84f:f0eb3b74-a9d2-4bb8-abeb-5fed97386ce2,node_resize_complete_time:2026-12-15T21:18:29,platform_version:1.202611.1,pods_network_cidr:10.100.0.0/16,pods_network_subnet:24,project_domain:NORMAL,requested_node_count:2,restore_status_on_failure:,service_cluster_ip_range:10.254.0.0/16,station_id:default,strict_sg_rules:False,upgradable_kube_versions:[],upgradable_platform_version:}"
          },
          {
            "key": "Links",
            "value": "{href:https://kr1-api-kubernetes-infrastructure.nhncloudservice.com/v1/clusters/db116855-8da2-4960-a0dc-ef46ac0bce0f/nodegroups/9cf952e9-0054-46dc-ac56-3aec88622849,rel:self}; {href:https://kr1-api-kubernetes-infrastructure.nhncloudservice.com/clusters/db116855-8da2-4960-a0dc-ef46ac0bce0f/nodegroups/9cf952e9-0054-46dc-ac56-3aec88622849,rel:bookmark}"
          },
          {
            "key": "FlavorID",
            "value": "edc79d63-98c3-4b77-a2d4-482d70e6b554"
          },
          {
            "key": "ImageID",
            "value": "f5ced077-e557-4891-b3b5-ecd4d2069fdf"
          },
          {
            "key": "NodeAddresses",
            "value": "10.0.1.77; 10.0.1.50"
          },
          {
            "key": "NodeCount",
            "value": "2"
          },
          {
            "key": "Role",
            "value": "worker"
          },
          {
            "key": "MinNodeCount",
            "value": "1"
          },
          {
            "key": "IsDefault",
            "value": "false"
          },
          {
            "key": "StackID",
            "value": "dea05fa7-dffc-45ff-b52d-16711e3590a2"
          },
          {
            "key": "Status",
            "value": "CREATE_COMPLETE"
          },
          {
            "key": "StatusReason",
            "value": "Deploy completed successfully"
          },
          {
            "key": "CreatedAt",
            "value": "2026-12-15T12:00:27Z"
          },
          {
            "key": "UpdatedAt",
            "value": "2026-12-15T12:19:10Z"
          }
        ]
      }
    ],
    "AccessInfo": {
      "Endpoint": "https://db116855-nks-kr1.container.nhncloud.com:6443",
      "Kubeconfig": "apiVersion: v1\nclusters:\n- cluster:\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURMakNDQWhhZ0F3SUJBZ0lRUGRrR1Q4NGxUd0tMV053VVZxdjl4ekFOQmdrcWhraUc5dzBCQVFzRkFEQWYKTVIwd0d3WURWUVFEREJSMFltNTBjV3hvTmpNeU1tcG5OR00yTVRNd09UQWVGdzB5TmpFeU1UUXhNakF3TWpoYQpGdzB6TVRFeU1UUXhNakF3TWpoYU1COHhIVEFiQmdOVkJBTU1GSFJpYm5SeGJHZzJNekl5YW1jMFl6WXhNekE1Ck1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBcnZwWTMzMHlsd0xac2lmQWJpMysKMlNNZXJUREZsOXZ1ZE1KMlZwNzByTUhYUmlNUFluN1RtZTZTYjlzQWZ4bkJWbmQyU3czdWhyK2ZxUnV2eXlqaQpIRkhvTkZMWWh6a0l1bmN4Ykx6YVBKUmxuc1crODgxRXJreVJJcHZ2SGQzRDhZT3hLSzR1SGNBNFR0aFZVZlkzCkIxaG1acVFkREVUVjh0QXNndXhkWW9VK0dWZXZVa1JJSmd4SXdNMzhYK2prYUk0eGEyUm85VHl1bE10b3o1cm4KT1k5TW1sVHJFdFdZN2FpN1hOZUUvTGoxMXV3ckp0NGwrVVNtVDViK21EVkwvbmdOSm1wZnBlZ3pmR1R0N04xcgpnRWFSWk1CcFhuYWUwWTMwSm5aNWNWMnlGQWcrWFRDdUFrSmdSN29JQk5pS0FqUTRNMGVza0xBVGcrMUFxZ045CkNRSURBUUFCbzJZd1pEQVNCZ05WSFJNQkFmOEVDREFHQVFIL0FnRUFNQTRHQTFVZER3RUIvd1FFQXdJQ0JEQWQKQmdOVkhRNEVGZ1FVak40a1UrYkdJQTBvQ3c2cEI3QWY0REg1Lzk4d0h3WURWUjBqQkJnd0ZvQVVqTjRrVStiRwpJQTBvQ3c2cEI3QWY0REg1Lzk4d0RRWUpLb1pJaHZjTkFRRUxCUUFEZ2dFQkFDakkwbGRtbnh3RUhjbmREWEdICnFrZkRvaVZUbkxTbk5KYzBVUVRPVmNxZGl1QmxCWDRvRnMrbEtWVThraFVQdmxSQVU5dllmSWlSTjl1ZmVJMjMKemgzWFBMRjJlcjRCZkxqWHl1N21uTDd4dWE5VjRWZ0VHU3F3NVB1K0ZqK0lQbHdGUGFJRzBtdU56bEVBVU9ZWApkUVd4VDNvRUJvZGVMVGNKbUdLUW02Z3N4MnN2M1pIU1h0K2ZuRTJicmZmdkQ0MUdhNzl0Sm1LRkh3WmJDTjJ4CmNPSDE4L3BWV1d3V0pBcUtSZ2Y3bmZEaG85MjhFSXBaNWdQVG9GelJ1ODhSeU5laWZySlFuaXdDQ053WDRzaVcKQUhGN0J6eHZpc2xVOFA5Qi9tWXltV2dGQzZVUHR2dmtXLzFZQS9BNVhmUkNBQ1Q0aHM5dW1YTFZNcGxlZFZNaQprbGc9Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0=\n    server: https://db116855-nks-kr1.container.nhncloud.com:6443\n  name: \"nks_tbntqlh6322jg4c61309_db116855-8da2-4960-a0dc-ef46ac0bce0f\"\ncontexts:\n- context:\n    cluster: \"nks_tbntqlh6322jg4c61309_db116855-8da2-4960-a0dc-ef46ac0bce0f\"\n    user: \"nks_tbntqlh6322jg4c61309_db116855-8da2-4960-a0dc-ef46ac0bce0f\"\n  name: \"nks_tbntqlh6322jg4c61309_db116855-8da2-4960-a0dc-ef46ac0bce0f\"\ncurrent-context: \"nks_tbntqlh6322jg4c61309_db116855-8da2-4960-a0dc-ef46ac0bce0f\"\nkind: Config\npreferences: {}\nusers:\n- name: \"nks_tbntqlh6322jg4c61309_db116855-8da2-4960-a0dc-ef46ac0bce0f\"\n  user:\n    client-certificate-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURGVENDQWYyZ0F3SUJBZ0lSQUx2SkFBV2ViRUY4dGtSaWY2N0U0NnN3RFFZSktvWklodmNOQVFFTEJRQXcKSHpFZE1Cc0dBMVVFQXd3VWRHSnVkSEZzYURZek1qSnFaelJqTmpFek1Ea3dIaGNOTWpZeE1qRTBNVEl4T1RNegpXaGNOTXpFeE1qRTBNVEl4T1RNeldqQXBNUTR3REFZRFZRUUREQVZoWkcxcGJqRVhNQlVHQTFVRUNnd09jM2x6CmRHVnRPbTFoYzNSbGNuTXdnZ0VpTUEwR0NTcUdTSWIzRFFFQkFRVUFBNElCRHdBd2dnRUtBb0lCQVFEcnpxWGUKVEg5SnpTVlE1SkxtQVB6ZXFlL01BRStOVkxtMkxGeVBtVHVCZXppbDNqVklueEQ4OUdEbUFVN1YwTzNMSEo2UwpjSEI4cUYxclpsWlVlQzFubCtQV0lxbHZGYm5SUEVoR09xV2VMam5odXB6alFqeDJ6MUkxUW5Vczh3allzUGx3CnVKMis4eHU3a3BXcEFkQmliZWFSb2NidSszUGliend6c2oreDNTdE8wd0NtRDBPRTMxbE8zMHFpSmFHeEt5c3MKYzF3ZGRGa2hXTVRYWDhBb1RjK1pGQk1lZ0plMVFuYmhCanJrYWEyRzdNaVJzVXdRZHNrVzRzT1lBMEZ6dDBjWgpqeHBISkZlU3dRaEVPQWN4NiszSWpqWm8xdnhUNWhScXRNU2VFdmtFK0I4elM3cW9lU2pxUW9FdzNtU3RCRlNpCkNHaW05M3hlOGdCOG9pVkxBZ01CQUFHalFqQkFNQjBHQTFVZERnUVdCQlJTOEZzbFplQy9UbEZiMzZaMXVlVm8KclBJNE96QWZCZ05WSFNNRUdEQVdnQlNNM2lSVDVzWWdEU2dMRHFrSHNCL2dNZm4vM3pBTkJna3Foa2lHOXcwQgpBUXNGQUFPQ0FRRUFVRnJDY1hoNzEwQ3FyRDNuQzljTXI5cEpUNkVpRnpJaG5leFlnekEvaDZZcGprS0NFWW1yCmprb0dPczNNcXlmU3YrVzlsRDNkdHVqMjJ0RnNoSlNuUEx3M1RXTjdzWm5MTDUyZEtTZVhLU3htOXk1TVJWVEIKQlhjSTdPNW1zZkJZQkNQZGcwSmdmNXRXZDU1YUxnWVJZT080bk1aNmNnUUx2SFJ5dWZBMThyVzAwYmJUc3lVTApGd01LOEJEQzY4SCs5bVZyaG5HcTR1TEtxbzY0WTBvODJLelFad2xqZkllRGlqb2YvS0M1MytpSnFSd0diM1lUClZ4b0YxWmFKbmRpcnpYNG1Jd3VneENPNkQ0czM1dWg2ZnRpUmZzeWpKTzlRcUdmNkhaMWRLeWwrcGZEV01Uc0oKWnVNdUNIeFErWWpXVUQzTUNSdWFXa0xBUmI1bGVvV0ZsUT09Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0=\n    client-key-data: LS0tLS1CRUdJTiBSU0EgUFJJVkFURSBLRVktLS0tLQpNSUlFcEFJQkFBS0NBUUVBNjg2bDNreC9TYzBsVU9TUzVnRDgzcW52ekFCUGpWUzV0aXhjajVrN2dYczRwZDQxClNKOFEvUFJnNWdGTzFkRHR5eHlla25Cd2ZLaGRhMlpXVkhndFo1ZmoxaUtwYnhXNTBUeElSanFsbmk0NTRicWMKNDBJOGRzOVNOVUoxTFBNSTJMRDVjTGlkdnZNYnU1S1ZxUUhRWW0zbWthSEc3dnR6NG04OE03SS9zZDByVHRNQQpwZzlEaE45WlR0OUtvaVdoc1NzckxITmNIWFJaSVZqRTExL0FLRTNQbVJRVEhvQ1h0VUoyNFFZNjVHbXRodXpJCmtiRk1FSGJKRnVMRG1BTkJjN2RIR1k4YVJ5Ulhrc0VJUkRnSE1ldnR5STQyYU5iOFUrWVVhclRFbmhMNUJQZ2YKTTB1NnFIa282a0tCTU41a3JRUlVvZ2hvcHZkOFh2SUFmS0lsU3dJREFRQUJBb0lCQVFEVU1XcTFOYVU5Wml0MApOWnV5K2FTVFFkeVZlSm9kbGVaZjlsOThvT2taUlNiZXE2ekxJc2lJdCtnU1VZNzlmVHJla1d4b1htSDY2dzdWCnZJdG5DNVhnS0tCUGEzV0lqc1pkY0oraEF0bFNGRXJsdzZXMkl6NkJzMkpJcHZzR2JkVENHYzc5RGtSMU5oTDQKb1ptbk1naXc2akNYVURyUmh0anJKQ25LWTFaSjJBQUpBL0dVaWpiNHQ2ZlRHWnVHRjhmcWhubGcyY0dZU1hRRgpieGZ0dG1zdmVPZzgzUy9XSmlaN0ZMWTNaWk1ZTEJ5WU5mQkU2bVRTQjgydDRwOGY2cGo5RDIvdU5qbi9SK0ptClZ2VXNDOVdpM0J1UkdSazJBTjFaN0FwV1hmMlhiSGJkRWRIY1V2UXM2NllSY2Rad1lqZERvaGdOOVQreFdrOGEKdk5BSmRlRVJBb0dCQVBseW1CWHZqMVBLUGEzL25rQ1QvMGV2UzgvL1p4ZGVyWHpYYjRYN0pUNTNYaUtvNEFTSgpWT0g3b0xwMi9RNVNXd2xGQVJldWxpNTIvM0Y1WDVDM1JtV2p5Ujd6QnBidFpEVXR6U21weUVOczg1MDc0NDNvCisxN3hRRUM4bVFyc3IvajRzZlE1cmdZMEgvQmlWbWJUdEpBczFvR2tHR21WTFNSOW9WdFBHSWh2QW9HQkFQSUEKVkVHa1BpcFJnbmtnSS9QYmMzOTZBbW5sQUdHWU9aK3ZtdE5nVFpwSFNYK2xlUlUxdExBOTEzUUsxUXZtN05jUAoyL0NySmgzWmNzSnYrYVlUQWFxbUV0TU5tVFVQY1k2TkYyRlVUek5oS0JKQzFYTU1yMVR1c0EySzRFeDJEaHUrCnNNMWlmUkZnVWdUeW1zT0hGYjN2OS9KRGR0eGYyMmppR3YwSEdvYmxBb0dCQU9rejVkVVVHa1cyWEFXUVpRMXcKandjZ2JkcnRwaDVtQ0FFZms0YUpiWjlCajBNTjZDaTFqeUtaMFFDaC95QmxnL0JkajVEcFNrUDBRZ2wrOUFYaQpJYkVoOXdPMUppTHhtbTVRL0c0SDZVNkh6QlRpQ1hJQkx3ZnF1U3dNWlhPZUpVRzRsdjJBOHgyZm00QnJIdVdRCjVFeXBibnpTd1hQcjM4RXVwaXdyL1A2SEFvR0FaeUpReGpEUzlZSUxVc2VweXRGcHBaZy8weFZ2VmloajFuUW0KVFpNclAyYkdJZ3BKVWdxeldMRGlVMmdTWjZJZ3FYN3V3dUNOdkFiaDY0K0JHNC9hRS9uMjU4OVJ6ZFVwRmhGMwpOMW1RNzFxbWt6RzhlZTJjQTF3OTEyZXFNNnZVVTJxdk9yaVFpSWsrS3pHaFYxY0lvd3ZUNVlGdTlIZzlyN004CndUejN4eWtDZ1lBMmhKcHBQUVFFWUsrT3d2SXJFNjB4WHBtbGxRdGtlSGJLeFZlTk5wcHRnSlhSbCtNUDkxYnkKS2l4YjZ2TFU4TnFWeGplTGVLc21GMFBNWmk0ZGQ2UXdHNitoWEVmS1crbzNSQmtsdTFNbEZaQkRPbGd6SHRGdgpHMy85NWJYRk5qVjMxQ0xUeVNGcDFJaHhtTlFrRnZhTnRTMVNNVnZTZ0FOYXZ6cWwyU3hOc3c9PQotLS0tLUVORCBSU0EgUFJJVkFURSBLRVktLS0tLQo="
    },
    "Addons": {
      "KeyValueList": null
    },
    "Status": "Active",
    "CreatedTime": "2026-12-15T12:00:26Z",
    "KeyValueList": [
      {
        "key": "APIAddress",
        "value": "https://db116855-nks-kr1.container.nhncloud.com:6443"
      },
      {
        "key": "COEVersion",
        "value": "v1.34.3"
      },
      {
        "key": "ContainerVersion",
        "value": "1.12.6"
      },
      {
        "key": "CreateTimeout",
        "value": "60"
      },
      {
        "key": "CreatedAt",
        "value": "2026-12-15T12:00:26Z"
      },
      {
        "key": "DockerVolumeSize",
        "value": "0"
      },
      {
        "key": "FlavorID",
        "value": "edc79d63-98c3-4b77-a2d4-482d70e6b554"
      },
      {
        "key": "KeyPair",
        "value": "tbgflj66qsfi290ltir9"
      },
      {
        "key": "Labels",
        "value": "{additional_network_id_list:,additional_subnet_id_list:,api_ep_ipacl_enable:false,availability_zone:kr-pub-a,cert_manager_api:True,certificate_expiry:2031-12-14T12:00:26+00:00,cni_driver:calico,cni_tag:v3.31.4,default_security_group:d18d3fcf-c462-43e8-82b9-45232ec3b382,external_network_id:a858742a-245b-41d3-9a05-617e1b069eb9,external_subnet_id_list:cb12a663-9938-4aa5-85aa-0945d74c4462:42ae5884-70bf-4232-8baa-f514ac280775:05f97c52-a6c3-4422-8b24-31de607fed1c:22011c23-653a-425b-b093-7bf3fb25574d:6d8e37b1-4c4b-4ed6-b34c-b2e12957d00a:85558a25-94b7-459d-b8ba-53740c9310db:eeb4ec59-4886-4283-94d9-7192ee41bd65:0af1bb82-f31c-4d74-9108-f93001bc21f2:be54270f-4858-413c-b448-135dc37521da:714c8fe2-d064-47f6-8451-9fbcc388817d:4b4ed6ce-5f41-4d3c-8363-9e9928cdf51e:995add64-8bda-468e-af0f-533c00888f5a:91ab5eda-69a2-4312-8968-ec48bf7eaef0:f7038b14-a310-4eb6-92ed-a7d9551b82d7:679217b7-1e03-4ce0-8007-7e5cf4f1c47c:27de04d3-8984-4430-843d-bcfd6f821fdf:0641f8ac-c7e9-43a8-9eb5-ba63d08b83e0:a6f27f47-166a-4a71-b09d-ae2d3ff0aedf:3e4a8dea-4287-4039-9f52-7317a1065723:62733ccb-1ab7-4913-b407-62e0381b5a6b:cf714aed-b3c6-45eb-8867-08dce9f27f92:170c7e54-3710-4889-a726-f8fa868b191d:a107a4f8-0e05-44ca-8574-c311f36a9c96:716da39f-19cb-4adb-a533-8a040232e4fd:7c5aabaa-63ea-410d-8644-20185b7e31c8:fc06aecc-b0f9-48ad-9034-62a411c8cc9a:8c4e3353-266b-4d0d-b35f-997659a154bc:fb3d25ea-3f60-4928-b56a-ca152f8eceee:11133113-1a2c-4a67-b06f-0b4cf9809e92:d3e22864-b278-4923-9af5-d4f07d2ee0fb:0c844317-a014-4965-9bc8-c5588d668698:d1e765e5-3f2e-49cf-bf9c-c6cbe5a2e496:24d9fcc8-5725-4da5-9aa4-ad7707b1cfed:de20ab10-e4dc-448d-a9a1-cc081fffed9e:161335a4-c65b-47a6-bd87-4205b75ce7ca:6fe5086b-ef56-4454-8aee-fe9d169bfdbf:5cdf279e-1335-4b75-b802-0f5c75337b54:7e486769-a377-46aa-8ec3-f0e4c2dd6c30:7f6c2ade-1b11-433b-ad6c-3edefbfc038b:e70a4a7f-d58d-497e-9161-ec75415c0724:a2551567-b464-424c-ab13-8dcaf1871348:e4375237-baba-4a41-a928-b4693ba0e7a3:9217260d-35df-4c69-af35-340a721533a8:e8951dff-aa5a-4619-bebe-fc919a92866b:0bce294a-b772-4c6c-97c9-25e3c2f2ce72:26e80586-ce00-4b45-9f23-a5f8a27485b1:5641871e-1d78-4978-a89a-63661e851cba:d832f723-5fe6-4f55-9493-5fe9467cc259:d73e0bcc-4bce-4e3d-ade8-8b041cbf8232:697edd38-a62e-4ed2-a225-e27d0a40ce89,k8s_args:{\\kube-apiserver/default-not-ready-toleration-seconds\\: 300, \\kube-apiserver/default-unreachable-toleration-seconds\\: 300, \\kube-controller-manager/node-monitor-grace-period\\: 40, \\kube-controller-manager/unhealthy-zone-threshold\\: 55},kube_tag:v1.34.3,kube_version_status:NEED_K8S_UPGRADE,master_lb_floating_ip_enabled:True,master_metric_agent:telegraf,nks_registry_url:dfe965c3-kr1-registry.container.nhncloud.com/container_service,node_image:f5ced077-e557-4891-b3b5-ecd4d2069fdf,platform_version:1.202611.1,pods_network_cidr:10.100.0.0/16,pods_network_subnet:24,project_domain:NORMAL,service_cluster_ip_range:10.254.0.0/16,station_id:default,strict_sg_rules:False,term_of_validity:5,upgradable_kube_versions:[\\v1.35.5\\],upgradable_platform_version:}"
      },
      {
        "key": "Links",
        "value": "{href:https://kr1-api-kubernetes-infrastructure.nhncloudservice.com/v1/clusters/db116855-8da2-4960-a0dc-ef46ac0bce0f,rel:self}; {href:https://kr1-api-kubernetes-infrastructure.nhncloudservice.com/clusters/db116855-8da2-4960-a0dc-ef46ac0bce0f,rel:bookmark}"
      },
      {
        "key": "MasterCount",
        "value": "3"
      },
      {
        "key": "Name",
        "value": "tbntqlh6322jg4c61309"
      },
      {
        "key": "NodeAddresses",
        "value": "10.0.1.77; 10.0.1.50"
      },
      {
        "key": "NodeCount",
        "value": "2"
      },
      {
        "key": "ProjectID",
        "value": "6fc6c2ef568f45f7a9bdc6be211f52f9"
      },
      {
        "key": "StackID",
        "value": "91dd4cd3-9a56-4d48-b4e7-a22381f9c45c"
      },
      {
        "key": "Status",
        "value": "CREATE_COMPLETE"
      },
      {
        "key": "UUID",
        "value": "db116855-8da2-4960-a0dc-ef46ac0bce0f"
      },
      {
        "key": "UpdatedAt",
        "value": "2026-12-15T12:19:10Z"
      },
      {
        "key": "UserID",
        "value": "2e01defbe8194ba58080494957b78302"
      },
      {
        "key": "FloatingIPEnabled",
        "value": "false"
      },
      {
        "key": "FixedNetwork",
        "value": "72347065-8f56-4c5a-a3af-a4b89c38a841"
      },
      {
        "key": "FixedSubnet",
        "value": "161e332c-1209-4e5a-b86f-2747cdcb01b9"
      },
      {
        "key": "HealthStatus",
        "value": "FRESH"
      },
      {
        "key": "HealthStatusReason",
        "value": "{api:OK,cluster.api_status:NOT_AVAILABLE,cluster.node_status:NOT_AVAILABLE,timestamp:2026-12-15T21:18:49.827343}"
      }
    ]
  }
}
```

</details>

