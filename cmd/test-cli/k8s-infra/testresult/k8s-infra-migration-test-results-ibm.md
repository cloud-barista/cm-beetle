# CM-Beetle K8s Infra Migration Test Results - IBMCloud-Sydney

> [!NOTE]
> Full lifecycle against a real CSP: recommend -> validate -> migrate -> list -> get -> workload -> delete -> residual.

## Environment

- CSP / Region: ibm / au-syd
- CM-Beetle URL: http://localhost:8056
- CM-Beetle Version: v0.6.6+ (7f4a5c8)
- Git Commit: 7f4a5c8
- Namespace: mig01
- Test Date: 2026-12-15 20:58:57 KST
- Cluster ID: mig06-on-prem-k8s-cluster

## Test result for IBM

### Test Results Summary

| Test | Step (Endpoint / Description) | Status | Duration | Details |
|------|-------------------------------|--------|----------|----------|
| 1 | `POST /beetle/recommendation/k8sCluster` | ✅ **PASS** | 3.15s | Pass |
| 2 | `POST /beetle/validation/ns/mig01/k8sCluster` | ✅ **PASS** | 104ms | Pass |
| 3 | `POST /beetle/migration/ns/mig01/k8sCluster` | ✅ **PASS** | 21m0.253s | Pass |
| 4 | `GET /beetle/migration/ns/mig01/k8sCluster?option=id` | ✅ **PASS** | 3ms | Pass |
| 5 | `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 23ms | Pass |
| 6 | Workload Verification (Kubeconfig, K8s API, Nginx) | ✅ **PASS** | 4m3.238s | Pass |
| 7 | `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 5m8.332s | Pass |
| 8 | Residual Resource Check | ✅ **PASS** | 23ms | Pass |

**Overall Result**: 8/8 tests passed ✅

**Total Duration**: 30m15.126s

*Test executed on December 15, 2026 at 20:58:57 KST (2026-12-15 20:58:57 KST) using CM-Beetle automated test CLI*

---

## Step Details

### Step 1: `POST /beetle/recommendation/k8sCluster`

- **Duration**: 3.149s
- **Status Code**: 200

- ℹ️  cluster: on-prem-k8s-cluster (version 1.35.10)
- ℹ️  node groups: 1
- ℹ️  node group[0] "workers1" spec=ibm+au-syd+cxf-4x8 nodes=2

### Step 2: `POST /beetle/validation/ns/mig01/k8sCluster`

- **Duration**: 103ms
- **Status Code**: 200

- ✅ Target K8s infra model is valid for migration (0 issues)

### Step 3: `POST /beetle/migration/ns/mig01/k8sCluster`

- **Duration**: 21m0.253s
- **Status Code**: 202

- ℹ️  lineage: {SourceGroupId:sg-k8s-test SourceModelId:src-mdl-k8s-test PlanningModelId:plan-mdl-k8s-test TargetModelId:tgt-mdl-k8s-test}
- ℹ️  nameSeed: mig06
- ℹ️  async reqId: 1797335941239750353
- ℹ️  cluster id: mig06-on-prem-k8s-cluster
- ℹ️  elapsed: 21m0s
- ✅ status: Active

### Step 4: `GET /beetle/migration/ns/mig01/k8sCluster?option=id`

- **Duration**: 3ms
- **Status Code**: 200

- ✅ migrated cluster present in list (2 total)

### Step 5: `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 22ms
- **Status Code**: 200

- ✅ status: Active
- ✅ node group count matches recommendation: 1
- ✅ node group "workers1" matches (spec=ibm+au-syd+cxf-4x8, nodes=2)
- ✅ version: 1.35.10_1552 (recommended 1.35.10)
- ✅ label cm-migrated-at=2026-12-15T11:59:51Z
- ✅ label cm-source-group-id=sg-k8s-test
- ✅ label cm-source-model-id=src-mdl-k8s-test
- ✅ label cm-planning-model-id=plan-mdl-k8s-test
- ✅ label cm-target-model-id=tgt-mdl-k8s-test

### Step 6: Workload Verification (Kubeconfig, K8s API, Nginx)

- **Duration**: 4m3.238s

- ✅ kubeconfig obtained (server: https://c105.au-syd.containers.cloud.ibm.com:30110)
- ℹ️  auth method: client certificate in kubeconfig
- ✅ API server reachable (v1.35.10+IKS)
- ✅ 2 node(s) Ready, matching the recommendation
- ✅ nginx Deployment created
- ✅ nginx pod Running (attempt 2)
- ✅ LoadBalancer Service created
- ✅ LoadBalancer address assigned: 65ec533a-au-syd.lb.appdomain.cloud
- ✅ nginx served over the LoadBalancer at 65ec533a-au-syd.lb.appdomain.cloud (attempt 1)
- ✅ LoadBalancer Service removed
- ✅ nginx Deployment removed

### Step 7: `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 5m8.332s
- **Status Code**: 200

- ✅ deleted on attempt 1 (5m8s)

### Step 8: Residual Resource Check

- **Duration**: 23ms

- ℹ️  VNet mig06-k8s-vpc preserved (managed independently from cluster lifecycle)
- ℹ️  SecurityGroup mig06-k8s-sg preserved (managed independently from cluster lifecycle)
- ℹ️  SshKey mig06-k8s-sshkey preserved (managed independently from cluster lifecycle)

## Recommendation (input to migration)

<details>
  <summary> <ins>Click to see the recommendation</ins> </summary>

```json
{
  "status": "recommended",
  "description": "K8s cluster recommendation for ibm au-syd (source: v1.34.0 → target: v1.35.10)",
  "targetCloud": {
    "csp": "ibm",
    "region": "au-syd"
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
    "connectionName": "ibm-au-syd",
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
    "connectionName": "ibm-au-syd",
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
      "connectionName": "ibm-au-syd",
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
    "connectionName": "ibm-au-syd",
    "description": "Migrated from on-premise K8s cluster (v1.34.0, 2 workers)",
    "name": "on-prem-k8s-cluster",
    "version": "1.35.10",
    "vNetId": "",
    "subnetIds": null,
    "securityGroupIds": null,
    "k8sNodeGroupList": [
      {
        "name": "workers1",
        "imageId": "default",
        "specId": "ibm+au-syd+cxf-4x8",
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
  "id": "mig06-on-prem-k8s-cluster",
  "uid": "tbrsrfk2i2do16jder0g",
  "name": "mig06-on-prem-k8s-cluster",
  "connectionName": "ibm-au-syd",
  "connectionConfig": {
    "configName": "ibm-au-syd",
    "providerName": "ibm",
    "driverName": "ibm-driver-v1.0.so",
    "credentialName": "ibm",
    "credentialHolder": "admin",
    "regionZoneInfoName": "ibm-au-syd",
    "regionZoneInfo": {
      "assignedRegion": "au-syd",
      "assignedZone": "au-syd-1"
    },
    "regionDetail": {
      "regionId": "au-syd",
      "regionName": "au-syd",
      "description": "Sydney (Australia)",
      "location": {
        "display": "Australia (Sydney)",
        "latitude": -33.86882,
        "longitude": 151.209296
      },
      "zones": [
        "au-syd-1",
        "au-syd-2",
        "au-syd-3"
      ]
    },
    "regionRepresentative": true,
    "verified": true
  },
  "description": "Migrated from on-premise K8s cluster (v1.34.0, 2 workers)",
  "systemMessage": "",
  "label": {
    "cm-migrated-at": "2026-12-15T11:59:51Z",
    "cm-planning-model-id": "plan-mdl-k8s-test",
    "cm-source-group-id": "sg-k8s-test",
    "cm-source-model-id": "src-mdl-k8s-test",
    "cm-target-model-id": "tgt-mdl-k8s-test",
    "sys.connectionName": "ibm-au-syd",
    "sys.createdTime": "2026-12-15 12:00:15 +0000 UTC",
    "sys.cspResourceId": "dcgink7s0phogn5hqlj0",
    "sys.cspResourceName": "tbrsrfk2i2do16jder0g",
    "sys.description": "Migrated from on-premise K8s cluster (v1.34.0, 2 workers)",
    "sys.id": "mig06-on-prem-k8s-cluster",
    "sys.labelType": "k8s",
    "sys.manager": "cb-tumblebug",
    "sys.name": "mig06-on-prem-k8s-cluster",
    "sys.namespace": "mig01",
    "sys.uid": "tbrsrfk2i2do16jder0g",
    "sys.version": "1.35.10_1552"
  },
  "systemLabel": "",
  "version": "1.35.10_1552",
  "network": {
    "vNetId": "mig06-k8s-vpc",
    "subnetIds": [
      "mig06-k8s-subnet-a"
    ],
    "securityGroupIds": [
      "mig06-k8s-sg"
    ],
    "keyValueList": [
      {
        "key": "VpcIID",
        "value": "{NameId:tbqcu7fb081jeeu5hk83,SystemId:r026-7d1a1c3c-8d50-46df-9640-a16eeae8b2e7}"
      },
      {
        "key": "SubnetIIDs",
        "value": "{NameId:tbk0d88k9jd8l2otkuit,SystemId:02h7-eab094f4-478d-4bd6-87b3-49efbe13b5dc}"
      },
      {
        "key": "SecurityGroupIIDs",
        "value": "{NameId:kube-dcgink7s0phogn5hqlj0,SystemId:r026-2b275f9c-a81e-4430-a341-446cbee764b7}"
      },
      {
        "key": "KeyValueList",
        "value": "{Key:VpcIID,Value:{NameId:tbqcu7fb081jeeu5hk83,SystemId:r026-7d1a1c3c-8d50-46df-9640-a16eeae8b2e7}}; {Key:SubnetIIDs,Value:{NameId:tbk0d88k9jd8l2otkuit,SystemId:02h7-eab094f4-478d-4bd6-87b3-49efbe13b5dc}}; {Key:SecurityGroupIIDs,Value:{NameId:kube-dcgink7s0phogn5hqlj0,SystemId:r026-2b275f9c-a81e-4430-a341-446cbee764b7}}"
      }
    ]
  },
  "k8sNodeGroupList": [
    {
      "id": "workers1",
      "name": "workers1",
      "imageId": "default",
      "specId": "ibm+au-syd+cxf-4x8",
      "rootDiskType": "Not visible in IBM",
      "rootDiskSize": 0,
      "sshKeyId": "mig06-k8s-sshkey",
      "onAutoScaling": false,
      "desiredNodeSize": 2,
      "minNodeSize": 0,
      "maxNodeSize": 0,
      "status": "Active",
      "k8sNodes": [
        {
          "cspResourceName": "Not visible in IBM",
          "cspResourceId": "kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-0000018d"
        },
        {
          "cspResourceName": "Not visible in IBM",
          "cspResourceId": "kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-000002c6"
        }
      ],
      "keyValueList": [
        {
          "key": "IId",
          "value": "{NameId:workers1,SystemId:dcgink7s0phogn5hqlj0-be1c38c}"
        },
        {
          "key": "ImageIID",
          "value": "{NameId:Not visible in IBM,SystemId:Not visible in IBM}"
        },
        {
          "key": "VMSpecName",
          "value": "cxf.4x8"
        },
        {
          "key": "RootDiskType",
          "value": "Not visible in IBM"
        },
        {
          "key": "RootDiskSize",
          "value": "Not visible in IBM"
        },
        {
          "key": "KeyPairIID",
          "value": "{NameId:Not visible in IBM,SystemId:Not visible in IBM}"
        },
        {
          "key": "OnAutoScaling",
          "value": "false"
        },
        {
          "key": "DesiredNodeSize",
          "value": "2"
        },
        {
          "key": "MinNodeSize",
          "value": "0"
        },
        {
          "key": "MaxNodeSize",
          "value": "0"
        },
        {
          "key": "Status",
          "value": "Active"
        },
        {
          "key": "Nodes",
          "value": "{NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-0000018d}; {NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-000002c6}"
        }
      ],
      "cspResourceName": "workers1",
      "cspResourceId": "dcgink7s0phogn5hqlj0-be1c38c",
      "spiderViewK8sNodeGroupDetail": {
        "IId": {
          "NameId": "workers1",
          "SystemId": "dcgink7s0phogn5hqlj0-be1c38c"
        },
        "ImageIID": {
          "NameId": "Not visible in IBM",
          "SystemId": "Not visible in IBM"
        },
        "VMSpecName": "cxf.4x8",
        "RootDiskType": "Not visible in IBM",
        "RootDiskSize": "Not visible in IBM",
        "KeyPairIID": {
          "NameId": "",
          "SystemId": "Not visible in IBM"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 0,
        "MaxNodeSize": 0,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "Not visible in IBM",
            "SystemId": "kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-0000018d"
          },
          {
            "NameId": "Not visible in IBM",
            "SystemId": "kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-000002c6"
          }
        ],
        "KeyValueList": [
          {
            "key": "IId",
            "value": "{NameId:workers1,SystemId:dcgink7s0phogn5hqlj0-be1c38c}"
          },
          {
            "key": "ImageIID",
            "value": "{NameId:Not visible in IBM,SystemId:Not visible in IBM}"
          },
          {
            "key": "VMSpecName",
            "value": "cxf.4x8"
          },
          {
            "key": "RootDiskType",
            "value": "Not visible in IBM"
          },
          {
            "key": "RootDiskSize",
            "value": "Not visible in IBM"
          },
          {
            "key": "KeyPairIID",
            "value": "{NameId:Not visible in IBM,SystemId:Not visible in IBM}"
          },
          {
            "key": "OnAutoScaling",
            "value": "false"
          },
          {
            "key": "DesiredNodeSize",
            "value": "2"
          },
          {
            "key": "MinNodeSize",
            "value": "0"
          },
          {
            "key": "MaxNodeSize",
            "value": "0"
          },
          {
            "key": "Status",
            "value": "Active"
          },
          {
            "key": "Nodes",
            "value": "{NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-0000018d}; {NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-000002c6}"
          }
        ]
      }
    }
  ],
  "accessInfo": {
    "endpoint": "https://c105.au-syd.containers.cloud.ibm.com:30110",
    "kubeconfig": "apiVersion: v1\nclusters:\n- cluster:\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURRRENDQWlpZ0F3SUJBZ0lVV3lLaGR6WEZPZU5EeTdBZm1IbzQwY2JCUXlvd0RRWUpLb1pJaHZjTkFRRUwKQlFBd09ERTJNRFFHQTFVRUF4TXRaR05uYVc1ck4zTXdjR2h2WjI0MWFIRnNhakF0YTNWaVpYSnVaWFJsY3kxagpZUzB4TnprM016TTJNRFk0TUI0WERUSTJNVEl4TlRFeE5UWXdNRm9YRFRNMk1USXhNakV4TlRZd01Gb3dPREUyCk1EUUdBMVVFQXhNdFpHTm5hVzVyTjNNd2NHaHZaMjQxYUhGc2FqQXRhM1ZpWlhKdVpYUmxjeTFqWVMweE56azMKTXpNMk1EWTRNSUlCSWpBTkJna3Foa2lHOXcwQkFRRUZBQU9DQVE4QU1JSUJDZ0tDQVFFQXBGUzdTeno5RytSSgo0MjZ2SUdZcTU1cmVTNXlLTmF3RGFMNzdCdGVGSnRvbkhvYldYaWN3bFpjY3JFcWNZWk9EajJSYThaMXlJUGQvCjBSVmxjOFlGa1FCNk5oTU5yZmxuOUY4R0VaN29tQzhzd2RBQ3VTM3RQRlR6b2s5UFBQQVlRS0tuMzJFWktnL0cKSjNuS3M3SHJHZnpuSk94eXg3UzlHdlczMlRHYzQ3SVMyYTQrc3A0K2JVV2ZDU2h1KzVjTWhBbkF1NkdCNWlsUgozNi9QdENxblFLcVU2eEM1ZDBJaTV4SmtGWi9zSE5XUHFaTTdaZmRMTWtMbXdkajBSQzk4eWp4QVNVZ0pDZ1d4CjVCY2d5QmlqUEE2SFZpbUQ1Y3NoSUdSUVFaSGVHeEpIaTBxaHd6cERyQVNjZytVcWNLRnJyYkMvaDR6WjRPUXEKMmVpY2hiWlpoUUlEQVFBQm8wSXdRREFPQmdOVkhROEJBZjhFQkFNQ0FZWXdEd1lEVlIwVEFRSC9CQVV3QXdFQgovekFkQmdOVkhRNEVGZ1FVcExVTytDWnM0Z29TWHBSSjdDMGpWUmE2UVZjd0RRWUpLb1pJaHZjTkFRRUxCUUFECmdnRUJBS0ZYNzNMVXQ0dnhpQzZnU3lNY2hJSzd2N1crYndRQ0tpTUprNkpVV3NUaWxSVHFDUnFTZWxsOGVDZXMKbGdSeUM4THFwUXJlZ0hDRTFxNU5zN05ocHptRlUxZ1dyTHZydWpzRW1ITUlIR0x0SWYrUWhwVEtkeFpQa3BTTgp1RUYyOVY0QXEyVUhmbTRFOENVeHR4cDlueElnRWwwV3lpZlhwTndOUVVlUUN2WnNMRXYwY1JzSzcxdUVCMzNyClY0aEcreGRrV3N1RG5HNlkwdXJZME9PWll4VDlOUERwc1EwRUl5SmhvMWJDSkpjY1Z3N2tJYjY0TXdMeTJiSGoKdlBocGtuQU9Ib0U0WVRhVSt5ZjBHVGFJdXJHYTUrY0Z3dnk3eGltUTRYMzZvaVZheTIyV0tWZ1hRYTRyUk9XNQpjZ3JOYkNKc1VHUmY0YlhxNkgvZ1FLVzRzTm89Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\n    server: https://c105.au-syd.containers.cloud.ibm.com:30110\n  name: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0\ncontexts:\n- context:\n    cluster: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0\n    namespace: default\n    user: admin/dcgink7s0phogn5hqlj0\n  name: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0/admin\ncurrent-context: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0/admin\nkind: Config\nusers:\n- name: admin/dcgink7s0phogn5hqlj0\n  user:\n    client-certificate-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURyekNDQXBlZ0F3SUJBZ0lRSjYzbk9MYVNBRDhKL3hMRnZua1lVREFOQmdrcWhraUc5dzBCQVFzRkFEQTQKTVRZd05BWURWUVFERXkxa1kyZHBibXMzY3pCd2FHOW5ialZvY1d4cU1DMXJkV0psY201bGRHVnpMV05oTFRFMwpPVGN6TXpZd05qZ3dIaGNOTWpZeE1qRTFNVEl4TWpReVdoY05Namd4TWpFMU1USXhNalF5V2pCck1Rc3dDUVlEClZRUUdFd0pWVXpFV01CUUdBMVVFQ0JNTlUyRnVJRVp5WVc1amFYTmpiekVMTUFrR0ExVUVCeE1DUTBFeEV6QVIKQmdOVkJBb1RDbWxpYlMxaFpHMXBibk14SWpBZ0JnTlZCQU1NR1V0MVltVkRaWEowSTBsQ1RXbGtMVFk1TWpBdwpNRkpaVFVZd2dnRWlNQTBHQ1NxR1NJYjNEUUVCQVFVQUE0SUJEd0F3Z2dFS0FvSUJBUURBejJPNzRIbmljR0VFClNPOSswdDVHR252SlpmeUFFRzA3dm8rYWJ5VnJjV2dsSHh0MUh0L1paWlhOeTBheWxzSEtQekYvcWNUaUdmaysKV3BmMTN1M0R5a2poUXNRNUxmZjlqbkpMQk5wdkpZUVlqK2toWkVaaHF1Rmk3NThra2h2eFo0SS9LT1FncGZNVApLK2o0S056K25BallFS3FnZEpqT1Uwc0xuSkVDUE5YL3JnY3BLSlZjOFo0TDBlOHpOYUpWNmVwU21QQ1lGNUF5CkUzcituSmw5N2VzdnppYndFY3B0TXUzQUszcUtnQjJuL0FBNUpIZmR6aXNTRUNzMTB0TmYzVzlhTHJhalE5UG4KYUE1Z0dscGNxUDY5L1NvYlYwMUp4L1RjV3htK0dkU0ZKU3JKRytTLy9wZVVCT0YwNmVxcWNTaDkrUlZDT2d1cgpydFdwZGM0REFnTUJBQUdqZ1lFd2Z6QU9CZ05WSFE4QkFmOEVCQU1DQW9Rd0hRWURWUjBsQkJZd0ZBWUlLd1lCCkJRVUhBd0lHQ0NzR0FRVUZCd01CTUF3R0ExVWRFd0VCL3dRQ01BQXdId1lEVlIwakJCZ3dGb0FVcExVTytDWnMKNGdvU1hwUko3QzBqVlJhNlFWY3dId1lEVlIwUkJCZ3dGb0VVYUdWeWJXbDBhMmx0TVVCbmJXRnBiQzVqYjIwdwpEUVlKS29aSWh2Y05BUUVMQlFBRGdnRUJBREw1TUxOR29PNC9pYlpiWmFxbjMyNW9ackRzcTJ2KzRaZVlEbFNFCm9uN09LTi9uN1pkU0l3NC91cE5oY2NIMFQ1alArOFk1TnNRVnpkVzBybFAzMzNDMjFjMGNoVTh6Q3lGbmRIUmkKeTBRV0dBLytqL2pWUU05dm5zTktQWDhTZzFnOVVZN0hqSnlEOFZEQmNFU0NsdTZZZWIxWkEvUS9vOStraXByUwpJTDZOTmtFOElEOUVySlJEOE8yVUNwajM2eFdwdDd4MC9NYXFJNFdrekVSOWo1TWxiTjdDbVJHL1M3M1Yvc3JVCk9TT0oxbTQvZGR3N05PaWFreFZic295KzVrZjh6dTRtUTRUL0RROGxpZUlodlNtc2FXUEhwVjBBUkZZZzYzNW0KUm9yRUhBZXdnc1F1eStvRVU1Wm5XSitmSTRMT2ZUVS9rVlVLZURIbyszVW1DUms9Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\n    client-key-data: LS0tLS1CRUdJTiBSU0EgUFJJVkFURSBLRVktLS0tLQpNSUlFcEFJQkFBS0NBUUVBd005anUrQjU0bkJoQkVqdmZ0TGVSaHA3eVdYOGdCQnRPNzZQbW04bGEzRm9KUjhiCmRSN2YyV1dWemN0R3NwYkJ5ajh4ZjZuRTRobjVQbHFYOWQ3dHc4cEk0VUxFT1MzMy9ZNXlTd1RhYnlXRUdJL3AKSVdSR1lhcmhZdStmSkpJYjhXZUNQeWprSUtYekV5dm8rQ2pjL3B3STJCQ3FvSFNZemxOTEM1eVJBanpWLzY0SApLU2lWWFBHZUM5SHZNeldpVmVucVVwandtQmVRTWhONi9weVpmZTNyTDg0bThCSEtiVEx0d0N0NmlvQWRwL3dBCk9TUjMzYzRyRWhBck5kTFRYOTF2V2k2Mm8wUFQ1MmdPWUJwYVhLait2ZjBxRzFkTlNjZjAzRnNadmhuVWhTVXEKeVJ2a3YvNlhsQVRoZE9ucXFuRW9mZmtWUWpvTHE2N1ZxWFhPQXdJREFRQUJBb0lCQUNweHZSZlB5NlVRYmhyKwpYMUtBNHhOMW93aHIzaERuRE5UWkYwMjg1L1RtQ3pJWXpmZVRhMTIxSWl3aWNwYS8zenRCZkFrSmUyRDJyTXFRCk1PR2NTS1VRTThqNjVLMWR0RGpxRWJqNEFZbjBMVWNtN3dBOXpjeVVUSGQySG9kemJwbE8ydnBDYXkzUXVsamYKRXJNR2M5Zk15NW1jMmFMbTUvaUxsM3FmNWNBaStIc3RBRXRuU2VGQS9Id1RINHp0dEVqTHBDVkQxUU9ISHlSWQoyci9UU2x4QVg4Qkc1VERtYmplVVVJQSt4NU4wTm1wWnhHQjdJbStYeEVOYXdHUGFMRHNlUnlsQkNVMzVQdEloCm5JaTlCS0c4UGVCNWVXcHR0ekgyUXNaaDE5Z1d2b2xiOGZKc0VvSlRqdXVob0FsQTU2WXNOWUNxb3dJdTBWangKYmtjVWRnRUNnWUVBNEE1RnFrUkpoUjJxNmxScEFwOHVhOWo0WDV1NW5hQ3VvbUIyUDVYNlBhbHNpQmNsYU1hUQppM1k3U21mZWs0eTJyWGdzM29QdHNkOHBFWmZuM0ZqOGJ3dXY2eDB4VDdHMnFiN0M2U0Zmdk9ETnk5S3FPV1BpCmFUUWkxMi9wZUcxUlRwSHI1V1dsSG5GaTZsTmszckk1T2drRWRPYkkyMHRuVlBleUZCYWZvUUVDZ1lFQTNFeXgKMFJoNjBka05iV2xnWU1BbmZIKy9uQitWUlhUY2M1cWtTdXhReENQenlTL0pXVkxmd0VsWWZIVHZYOHEwUlhjNgpQZ3FiOUQzaCs4Vk9JRXBVTG1YcHpHNWpGZ0s4Y0kveUtaOHBHb2lpY094dmgxVnZBYWNTSkZDWGZpN0Jzc0ROCmt2OFp4dUt6MjYrN1FTY0FQWVZFUC9Pcmw0MUlKN2phYnpITDZ3TUNnWUVBeHdibWkyRXRqYm5VNFdNcUJOSXkKQWtzeUZudldYbGNseWNlMlFyV1BITWNyU1ppRitwU29RYm84NE5OenU4MzdXQXl3anRqU2hIYWZuS2s3cFZqRwpwRDNWZnh6bmVNdDhYenk5RnlvMlNTbklwWTMwK0JYcVFWbTJ1WGtJQTVuWDU5dG5tTmE1M2xrS2JPeTNaYnNiCmFwb29BMUFlaSs1blUrclRuVlNiYUFFQ2dZQkZkU3p2UnkrYU1Ed3FqZm5rSjFHTDBGOWlZeGJXVWxVYllkdUEKLytjcklFYkIzUDQzMm9oUGdSQ1VGTzVRSG9JZUVNeGRPVTBZZ2RaWllra1NwenpKY0RwNXlTZ1dqWUJLWVNneAo5VXVwWVFFT1o0MTJkdnBMNUJnMU9PKzZ5aFVxUGQzVEJmbGptcUNvbUV5SzZ6Z0pMWlpxTDNLZmt0ejRJVEZGCnM4YWVid0tCZ1FDbkJGdjgxSGg4WVo3R0RlblUzc25TTGhwREVKQ1RrTmF6dWxlYnB2VVhYdEMwMXpqN0tsbi8KeUpac0xJK0Ixa3ZhSTc5RlphSlVQeDBidkZWZHo5ZFhjaFpNT2JQMzRPWEMyVTVjSmVCQjVuRjRGbTM4aE1PNApzS0oxSGpweFRKT3cxNDJYTEp3aGphckVYYm40ZHdmUldQdWpPZExtMTJoQ0VPczRXR29GdGc9PQotLS0tLUVORCBSU0EgUFJJVkFURSBLRVktLS0tLQo=\n"
  },
  "addons": {
    "keyValueList": [
      {
        "key": "ibm-storage-operator",
        "value": "{\"healthStatus\":\"Enabling\",\"installOptionsTemplate\":{},\"name\":\"ibm-storage-operator\",\"targetVersion\":\"1.0\",\"version\":\"1.0\"}"
      },
      {
        "key": "vpc-block-csi-driver",
        "value": "{\"allowed_upgrade_versions\":[\"5.2\"],\"healthStatus\":\"Enabling\",\"installOptionsTemplate\":{},\"name\":\"vpc-block-csi-driver\",\"targetVersion\":\"5.1\",\"version\":\"5.1\"}"
      }
    ]
  },
  "status": "Active",
  "createdTime": "2026-12-15T12:00:15Z",
  "keyValueList": [
    {
      "key": "IId",
      "value": "{NameId:tbrsrfk2i2do16jder0g,SystemId:dcgink7s0phogn5hqlj0}"
    },
    {
      "key": "Version",
      "value": "1.35.10_1552"
    },
    {
      "key": "Network",
      "value": "{VpcIID:{NameId:tbqcu7fb081jeeu5hk83,SystemId:r026-7d1a1c3c-8d50-46df-9640-a16eeae8b2e7},SubnetIIDs:[{NameId:tbk0d88k9jd8l2otkuit,SystemId:02h7-eab094f4-478d-4bd6-87b3-49efbe13b5dc}],SecurityGroupIIDs:[{NameId:kube-dcgink7s0phogn5hqlj0,SystemId:r026-2b275f9c-a81e-4430-a341-446cbee764b7}],KeyValueList:[{Key:VpcIID,Value:{NameId:tbqcu7fb081jeeu5hk83,SystemId:r026-7d1a1c3c-8d50-46df-9640-a16eeae8b2e7}},{Key:SubnetIIDs,Value:{NameId:tbk0d88k9jd8l2otkuit,SystemId:02h7-eab094f4-478d-4bd6-87b3-49efbe13b5dc}},{Key:SecurityGroupIIDs,Value:{NameId:kube-dcgink7s0phogn5hqlj0,SystemId:r026-2b275f9c-a81e-4430-a341-446cbee764b7}},{Key:KeyValueList,Value:{Key:VpcIID,Value:{NameId:tbqcu7fb081jeeu5hk83,SystemId:r026-7d1a1c3c-8d50-46df-9640-a16eeae8b2e7}}; {Key:SubnetIIDs,Value:{NameId:tbk0d88k9jd8l2otkuit,SystemId:02h7-eab094f4-478d-4bd6-87b3-49efbe13b5dc}}; {Key:SecurityGroupIIDs,Value:{NameId:kube-dcgink7s0phogn5hqlj0,SystemId:r026-2b275f9c-a81e-4430-a341-446cbee764b7}}}]}"
    },
    {
      "key": "NodeGroupList",
      "value": "{IId:{NameId:workers1,SystemId:dcgink7s0phogn5hqlj0-be1c38c},ImageIID:{NameId:Not visible in IBM,SystemId:Not visible in IBM},VMSpecName:cxf.4x8,RootDiskType:Not visible in IBM,RootDiskSize:Not visible in IBM,KeyPairIID:{NameId:Not visible in IBM,SystemId:Not visible in IBM},OnAutoScaling:false,DesiredNodeSize:2,MinNodeSize:0,MaxNodeSize:0,Status:Active,Nodes:[{NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-0000018d},{NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-000002c6}],KeyValueList:[{Key:IId,Value:{NameId:workers1,SystemId:dcgink7s0phogn5hqlj0-be1c38c}},{Key:ImageIID,Value:{NameId:Not visible in IBM,SystemId:Not visible in IBM}},{Key:VMSpecName,Value:cxf.4x8},{Key:RootDiskType,Value:Not visible in IBM},{Key:RootDiskSize,Value:Not visible in IBM},{Key:KeyPairIID,Value:{NameId:Not visible in IBM,SystemId:Not visible in IBM}},{Key:OnAutoScaling,Value:false},{Key:DesiredNodeSize,Value:2},{Key:MinNodeSize,Value:0},{Key:MaxNodeSize,Value:0},{Key:Status,Value:Active},{Key:Nodes,Value:{NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-0000018d}; {NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-000002c6}}]}"
    },
    {
      "key": "AccessInfo",
      "value": "{Endpoint:https://c105.au-syd.containers.cloud.ibm.com:30110,Kubeconfig:apiVersion: v1\\nclusters:\\n- cluster:\\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURRRENDQWlpZ0F3SUJBZ0lVV3lLaGR6WEZPZU5EeTdBZm1IbzQwY2JCUXlvd0RRWUpLb1pJaHZjTkFRRUwKQlFBd09ERTJNRFFHQTFVRUF4TXRaR05uYVc1ck4zTXdjR2h2WjI0MWFIRnNhakF0YTNWaVpYSnVaWFJsY3kxagpZUzB4TnprM016TTJNRFk0TUI0WERUSTJNVEl4TlRFeE5UWXdNRm9YRFRNMk1USXhNakV4TlRZd01Gb3dPREUyCk1EUUdBMVVFQXhNdFpHTm5hVzVyTjNNd2NHaHZaMjQxYUhGc2FqQXRhM1ZpWlhKdVpYUmxjeTFqWVMweE56azMKTXpNMk1EWTRNSUlCSWpBTkJna3Foa2lHOXcwQkFRRUZBQU9DQVE4QU1JSUJDZ0tDQVFFQXBGUzdTeno5RytSSgo0MjZ2SUdZcTU1cmVTNXlLTmF3RGFMNzdCdGVGSnRvbkhvYldYaWN3bFpjY3JFcWNZWk9EajJSYThaMXlJUGQvCjBSVmxjOFlGa1FCNk5oTU5yZmxuOUY4R0VaN29tQzhzd2RBQ3VTM3RQRlR6b2s5UFBQQVlRS0tuMzJFWktnL0cKSjNuS3M3SHJHZnpuSk94eXg3UzlHdlczMlRHYzQ3SVMyYTQrc3A0K2JVV2ZDU2h1KzVjTWhBbkF1NkdCNWlsUgozNi9QdENxblFLcVU2eEM1ZDBJaTV4SmtGWi9zSE5XUHFaTTdaZmRMTWtMbXdkajBSQzk4eWp4QVNVZ0pDZ1d4CjVCY2d5QmlqUEE2SFZpbUQ1Y3NoSUdSUVFaSGVHeEpIaTBxaHd6cERyQVNjZytVcWNLRnJyYkMvaDR6WjRPUXEKMmVpY2hiWlpoUUlEQVFBQm8wSXdRREFPQmdOVkhROEJBZjhFQkFNQ0FZWXdEd1lEVlIwVEFRSC9CQVV3QXdFQgovekFkQmdOVkhRNEVGZ1FVcExVTytDWnM0Z29TWHBSSjdDMGpWUmE2UVZjd0RRWUpLb1pJaHZjTkFRRUxCUUFECmdnRUJBS0ZYNzNMVXQ0dnhpQzZnU3lNY2hJSzd2N1crYndRQ0tpTUprNkpVV3NUaWxSVHFDUnFTZWxsOGVDZXMKbGdSeUM4THFwUXJlZ0hDRTFxNU5zN05ocHptRlUxZ1dyTHZydWpzRW1ITUlIR0x0SWYrUWhwVEtkeFpQa3BTTgp1RUYyOVY0QXEyVUhmbTRFOENVeHR4cDlueElnRWwwV3lpZlhwTndOUVVlUUN2WnNMRXYwY1JzSzcxdUVCMzNyClY0aEcreGRrV3N1RG5HNlkwdXJZME9PWll4VDlOUERwc1EwRUl5SmhvMWJDSkpjY1Z3N2tJYjY0TXdMeTJiSGoKdlBocGtuQU9Ib0U0WVRhVSt5ZjBHVGFJdXJHYTUrY0Z3dnk3eGltUTRYMzZvaVZheTIyV0tWZ1hRYTRyUk9XNQpjZ3JOYkNKc1VHUmY0YlhxNkgvZ1FLVzRzTm89Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\\n    server: https://c105.au-syd.containers.cloud.ibm.com:30110\\n  name: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0\\ncontexts:\\n- context:\\n    cluster: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0\\n    namespace: default\\n    user: admin/dcgink7s0phogn5hqlj0\\n  name: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0/admin\\ncurrent-context: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0/admin\\nkind: Config\\nusers:\\n- name: admin/dcgink7s0phogn5hqlj0\\n  user:\\n    client-certificate-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURyekNDQXBlZ0F3SUJBZ0lRSjYzbk9MYVNBRDhKL3hMRnZua1lVREFOQmdrcWhraUc5dzBCQVFzRkFEQTQKTVRZd05BWURWUVFERXkxa1kyZHBibXMzY3pCd2FHOW5ialZvY1d4cU1DMXJkV0psY201bGRHVnpMV05oTFRFMwpPVGN6TXpZd05qZ3dIaGNOTWpZeE1qRTFNVEl4TWpReVdoY05Namd4TWpFMU1USXhNalF5V2pCck1Rc3dDUVlEClZRUUdFd0pWVXpFV01CUUdBMVVFQ0JNTlUyRnVJRVp5WVc1amFYTmpiekVMTUFrR0ExVUVCeE1DUTBFeEV6QVIKQmdOVkJBb1RDbWxpYlMxaFpHMXBibk14SWpBZ0JnTlZCQU1NR1V0MVltVkRaWEowSTBsQ1RXbGtMVFk1TWpBdwpNRkpaVFVZd2dnRWlNQTBHQ1NxR1NJYjNEUUVCQVFVQUE0SUJEd0F3Z2dFS0FvSUJBUURBejJPNzRIbmljR0VFClNPOSswdDVHR252SlpmeUFFRzA3dm8rYWJ5VnJjV2dsSHh0MUh0L1paWlhOeTBheWxzSEtQekYvcWNUaUdmaysKV3BmMTN1M0R5a2poUXNRNUxmZjlqbkpMQk5wdkpZUVlqK2toWkVaaHF1Rmk3NThra2h2eFo0SS9LT1FncGZNVApLK2o0S056K25BallFS3FnZEpqT1Uwc0xuSkVDUE5YL3JnY3BLSlZjOFo0TDBlOHpOYUpWNmVwU21QQ1lGNUF5CkUzcituSmw5N2VzdnppYndFY3B0TXUzQUszcUtnQjJuL0FBNUpIZmR6aXNTRUNzMTB0TmYzVzlhTHJhalE5UG4KYUE1Z0dscGNxUDY5L1NvYlYwMUp4L1RjV3htK0dkU0ZKU3JKRytTLy9wZVVCT0YwNmVxcWNTaDkrUlZDT2d1cgpydFdwZGM0REFnTUJBQUdqZ1lFd2Z6QU9CZ05WSFE4QkFmOEVCQU1DQW9Rd0hRWURWUjBsQkJZd0ZBWUlLd1lCCkJRVUhBd0lHQ0NzR0FRVUZCd01CTUF3R0ExVWRFd0VCL3dRQ01BQXdId1lEVlIwakJCZ3dGb0FVcExVTytDWnMKNGdvU1hwUko3QzBqVlJhNlFWY3dId1lEVlIwUkJCZ3dGb0VVYUdWeWJXbDBhMmx0TVVCbmJXRnBiQzVqYjIwdwpEUVlKS29aSWh2Y05BUUVMQlFBRGdnRUJBREw1TUxOR29PNC9pYlpiWmFxbjMyNW9ackRzcTJ2KzRaZVlEbFNFCm9uN09LTi9uN1pkU0l3NC91cE5oY2NIMFQ1alArOFk1TnNRVnpkVzBybFAzMzNDMjFjMGNoVTh6Q3lGbmRIUmkKeTBRV0dBLytqL2pWUU05dm5zTktQWDhTZzFnOVVZN0hqSnlEOFZEQmNFU0NsdTZZZWIxWkEvUS9vOStraXByUwpJTDZOTmtFOElEOUVySlJEOE8yVUNwajM2eFdwdDd4MC9NYXFJNFdrekVSOWo1TWxiTjdDbVJHL1M3M1Yvc3JVCk9TT0oxbTQvZGR3N05PaWFreFZic295KzVrZjh6dTRtUTRUL0RROGxpZUlodlNtc2FXUEhwVjBBUkZZZzYzNW0KUm9yRUhBZXdnc1F1eStvRVU1Wm5XSitmSTRMT2ZUVS9rVlVLZURIbyszVW1DUms9Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\\n    client-key-data: LS0tLS1CRUdJTiBSU0EgUFJJVkFURSBLRVktLS0tLQpNSUlFcEFJQkFBS0NBUUVBd005anUrQjU0bkJoQkVqdmZ0TGVSaHA3eVdYOGdCQnRPNzZQbW04bGEzRm9KUjhiCmRSN2YyV1dWemN0R3NwYkJ5ajh4ZjZuRTRobjVQbHFYOWQ3dHc4cEk0VUxFT1MzMy9ZNXlTd1RhYnlXRUdJL3AKSVdSR1lhcmhZdStmSkpJYjhXZUNQeWprSUtYekV5dm8rQ2pjL3B3STJCQ3FvSFNZemxOTEM1eVJBanpWLzY0SApLU2lWWFBHZUM5SHZNeldpVmVucVVwandtQmVRTWhONi9weVpmZTNyTDg0bThCSEtiVEx0d0N0NmlvQWRwL3dBCk9TUjMzYzRyRWhBck5kTFRYOTF2V2k2Mm8wUFQ1MmdPWUJwYVhLait2ZjBxRzFkTlNjZjAzRnNadmhuVWhTVXEKeVJ2a3YvNlhsQVRoZE9ucXFuRW9mZmtWUWpvTHE2N1ZxWFhPQXdJREFRQUJBb0lCQUNweHZSZlB5NlVRYmhyKwpYMUtBNHhOMW93aHIzaERuRE5UWkYwMjg1L1RtQ3pJWXpmZVRhMTIxSWl3aWNwYS8zenRCZkFrSmUyRDJyTXFRCk1PR2NTS1VRTThqNjVLMWR0RGpxRWJqNEFZbjBMVWNtN3dBOXpjeVVUSGQySG9kemJwbE8ydnBDYXkzUXVsamYKRXJNR2M5Zk15NW1jMmFMbTUvaUxsM3FmNWNBaStIc3RBRXRuU2VGQS9Id1RINHp0dEVqTHBDVkQxUU9ISHlSWQoyci9UU2x4QVg4Qkc1VERtYmplVVVJQSt4NU4wTm1wWnhHQjdJbStYeEVOYXdHUGFMRHNlUnlsQkNVMzVQdEloCm5JaTlCS0c4UGVCNWVXcHR0ekgyUXNaaDE5Z1d2b2xiOGZKc0VvSlRqdXVob0FsQTU2WXNOWUNxb3dJdTBWangKYmtjVWRnRUNnWUVBNEE1RnFrUkpoUjJxNmxScEFwOHVhOWo0WDV1NW5hQ3VvbUIyUDVYNlBhbHNpQmNsYU1hUQppM1k3U21mZWs0eTJyWGdzM29QdHNkOHBFWmZuM0ZqOGJ3dXY2eDB4VDdHMnFiN0M2U0Zmdk9ETnk5S3FPV1BpCmFUUWkxMi9wZUcxUlRwSHI1V1dsSG5GaTZsTmszckk1T2drRWRPYkkyMHRuVlBleUZCYWZvUUVDZ1lFQTNFeXgKMFJoNjBka05iV2xnWU1BbmZIKy9uQitWUlhUY2M1cWtTdXhReENQenlTL0pXVkxmd0VsWWZIVHZYOHEwUlhjNgpQZ3FiOUQzaCs4Vk9JRXBVTG1YcHpHNWpGZ0s4Y0kveUtaOHBHb2lpY094dmgxVnZBYWNTSkZDWGZpN0Jzc0ROCmt2OFp4dUt6MjYrN1FTY0FQWVZFUC9Pcmw0MUlKN2phYnpITDZ3TUNnWUVBeHdibWkyRXRqYm5VNFdNcUJOSXkKQWtzeUZudldYbGNseWNlMlFyV1BITWNyU1ppRitwU29RYm84NE5OenU4MzdXQXl3anRqU2hIYWZuS2s3cFZqRwpwRDNWZnh6bmVNdDhYenk5RnlvMlNTbklwWTMwK0JYcVFWbTJ1WGtJQTVuWDU5dG5tTmE1M2xrS2JPeTNaYnNiCmFwb29BMUFlaSs1blUrclRuVlNiYUFFQ2dZQkZkU3p2UnkrYU1Ed3FqZm5rSjFHTDBGOWlZeGJXVWxVYllkdUEKLytjcklFYkIzUDQzMm9oUGdSQ1VGTzVRSG9JZUVNeGRPVTBZZ2RaWllra1NwenpKY0RwNXlTZ1dqWUJLWVNneAo5VXVwWVFFT1o0MTJkdnBMNUJnMU9PKzZ5aFVxUGQzVEJmbGptcUNvbUV5SzZ6Z0pMWlpxTDNLZmt0ejRJVEZGCnM4YWVid0tCZ1FDbkJGdjgxSGg4WVo3R0RlblUzc25TTGhwREVKQ1RrTmF6dWxlYnB2VVhYdEMwMXpqN0tsbi8KeUpac0xJK0Ixa3ZhSTc5RlphSlVQeDBidkZWZHo5ZFhjaFpNT2JQMzRPWEMyVTVjSmVCQjVuRjRGbTM4aE1PNApzS0oxSGpweFRKT3cxNDJYTEp3aGphckVYYm40ZHdmUldQdWpPZExtMTJoQ0VPczRXR29GdGc9PQotLS0tLUVORCBSU0EgUFJJVkFURSBLRVktLS0tLQo=\\n}"
    },
    {
      "key": "Addons",
      "value": "{KeyValueList:[{Key:ibm-storage-operator,Value:{\\healthStatus\\:\\Enabling\\,\\installOptionsTemplate\\:{},\\name\\:\\ibm-storage-operator\\,\\targetVersion\\:\\1.0\\,\\version\\:\\1.0\\}},{Key:vpc-block-csi-driver,Value:{\\allowed_upgrade_versions\\:[\\5.2\\],\\healthStatus\\:\\Enabling\\,\\installOptionsTemplate\\:{},\\name\\:\\vpc-block-csi-driver\\,\\targetVersion\\:\\5.1\\,\\version\\:\\5.1\\}}]}"
    },
    {
      "key": "Status",
      "value": "Active"
    },
    {
      "key": "CreatedTime",
      "value": "2026-12-15T12:00:15Z"
    },
    {
      "key": "TagList",
      "value": "{Key:cb-spider-pmks-autoscaler-status,Value:waiting}"
    }
  ],
  "cspResourceName": "tbrsrfk2i2do16jder0g",
  "cspResourceId": "dcgink7s0phogn5hqlj0",
  "spiderViewK8sClusterDetail": {
    "IId": {
      "NameId": "tbrsrfk2i2do16jder0g",
      "SystemId": "dcgink7s0phogn5hqlj0"
    },
    "Version": "1.35.10_1552",
    "Network": {
      "VpcIID": {
        "NameId": "tbqcu7fb081jeeu5hk83",
        "SystemId": "r026-7d1a1c3c-8d50-46df-9640-a16eeae8b2e7"
      },
      "SubnetIIDs": [
        {
          "NameId": "tbk0d88k9jd8l2otkuit",
          "SystemId": "02h7-eab094f4-478d-4bd6-87b3-49efbe13b5dc"
        }
      ],
      "SecurityGroupIIDs": [
        {
          "NameId": "kube-dcgink7s0phogn5hqlj0",
          "SystemId": "r026-2b275f9c-a81e-4430-a341-446cbee764b7"
        }
      ],
      "KeyValueList": [
        {
          "key": "VpcIID",
          "value": "{NameId:tbqcu7fb081jeeu5hk83,SystemId:r026-7d1a1c3c-8d50-46df-9640-a16eeae8b2e7}"
        },
        {
          "key": "SubnetIIDs",
          "value": "{NameId:tbk0d88k9jd8l2otkuit,SystemId:02h7-eab094f4-478d-4bd6-87b3-49efbe13b5dc}"
        },
        {
          "key": "SecurityGroupIIDs",
          "value": "{NameId:kube-dcgink7s0phogn5hqlj0,SystemId:r026-2b275f9c-a81e-4430-a341-446cbee764b7}"
        },
        {
          "key": "KeyValueList",
          "value": "{Key:VpcIID,Value:{NameId:tbqcu7fb081jeeu5hk83,SystemId:r026-7d1a1c3c-8d50-46df-9640-a16eeae8b2e7}}; {Key:SubnetIIDs,Value:{NameId:tbk0d88k9jd8l2otkuit,SystemId:02h7-eab094f4-478d-4bd6-87b3-49efbe13b5dc}}; {Key:SecurityGroupIIDs,Value:{NameId:kube-dcgink7s0phogn5hqlj0,SystemId:r026-2b275f9c-a81e-4430-a341-446cbee764b7}}"
        }
      ]
    },
    "NodeGroupList": [
      {
        "IId": {
          "NameId": "workers1",
          "SystemId": "dcgink7s0phogn5hqlj0-be1c38c"
        },
        "ImageIID": {
          "NameId": "Not visible in IBM",
          "SystemId": "Not visible in IBM"
        },
        "VMSpecName": "cxf.4x8",
        "RootDiskType": "Not visible in IBM",
        "RootDiskSize": "Not visible in IBM",
        "KeyPairIID": {
          "NameId": "",
          "SystemId": "Not visible in IBM"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 0,
        "MaxNodeSize": 0,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "Not visible in IBM",
            "SystemId": "kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-0000018d"
          },
          {
            "NameId": "Not visible in IBM",
            "SystemId": "kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-000002c6"
          }
        ],
        "KeyValueList": [
          {
            "key": "IId",
            "value": "{NameId:workers1,SystemId:dcgink7s0phogn5hqlj0-be1c38c}"
          },
          {
            "key": "ImageIID",
            "value": "{NameId:Not visible in IBM,SystemId:Not visible in IBM}"
          },
          {
            "key": "VMSpecName",
            "value": "cxf.4x8"
          },
          {
            "key": "RootDiskType",
            "value": "Not visible in IBM"
          },
          {
            "key": "RootDiskSize",
            "value": "Not visible in IBM"
          },
          {
            "key": "KeyPairIID",
            "value": "{NameId:Not visible in IBM,SystemId:Not visible in IBM}"
          },
          {
            "key": "OnAutoScaling",
            "value": "false"
          },
          {
            "key": "DesiredNodeSize",
            "value": "2"
          },
          {
            "key": "MinNodeSize",
            "value": "0"
          },
          {
            "key": "MaxNodeSize",
            "value": "0"
          },
          {
            "key": "Status",
            "value": "Active"
          },
          {
            "key": "Nodes",
            "value": "{NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-0000018d}; {NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-000002c6}"
          }
        ]
      }
    ],
    "AccessInfo": {
      "Endpoint": "https://c105.au-syd.containers.cloud.ibm.com:30110",
      "Kubeconfig": "apiVersion: v1\nclusters:\n- cluster:\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURRRENDQWlpZ0F3SUJBZ0lVV3lLaGR6WEZPZU5EeTdBZm1IbzQwY2JCUXlvd0RRWUpLb1pJaHZjTkFRRUwKQlFBd09ERTJNRFFHQTFVRUF4TXRaR05uYVc1ck4zTXdjR2h2WjI0MWFIRnNhakF0YTNWaVpYSnVaWFJsY3kxagpZUzB4TnprM016TTJNRFk0TUI0WERUSTJNVEl4TlRFeE5UWXdNRm9YRFRNMk1USXhNakV4TlRZd01Gb3dPREUyCk1EUUdBMVVFQXhNdFpHTm5hVzVyTjNNd2NHaHZaMjQxYUhGc2FqQXRhM1ZpWlhKdVpYUmxjeTFqWVMweE56azMKTXpNMk1EWTRNSUlCSWpBTkJna3Foa2lHOXcwQkFRRUZBQU9DQVE4QU1JSUJDZ0tDQVFFQXBGUzdTeno5RytSSgo0MjZ2SUdZcTU1cmVTNXlLTmF3RGFMNzdCdGVGSnRvbkhvYldYaWN3bFpjY3JFcWNZWk9EajJSYThaMXlJUGQvCjBSVmxjOFlGa1FCNk5oTU5yZmxuOUY4R0VaN29tQzhzd2RBQ3VTM3RQRlR6b2s5UFBQQVlRS0tuMzJFWktnL0cKSjNuS3M3SHJHZnpuSk94eXg3UzlHdlczMlRHYzQ3SVMyYTQrc3A0K2JVV2ZDU2h1KzVjTWhBbkF1NkdCNWlsUgozNi9QdENxblFLcVU2eEM1ZDBJaTV4SmtGWi9zSE5XUHFaTTdaZmRMTWtMbXdkajBSQzk4eWp4QVNVZ0pDZ1d4CjVCY2d5QmlqUEE2SFZpbUQ1Y3NoSUdSUVFaSGVHeEpIaTBxaHd6cERyQVNjZytVcWNLRnJyYkMvaDR6WjRPUXEKMmVpY2hiWlpoUUlEQVFBQm8wSXdRREFPQmdOVkhROEJBZjhFQkFNQ0FZWXdEd1lEVlIwVEFRSC9CQVV3QXdFQgovekFkQmdOVkhRNEVGZ1FVcExVTytDWnM0Z29TWHBSSjdDMGpWUmE2UVZjd0RRWUpLb1pJaHZjTkFRRUxCUUFECmdnRUJBS0ZYNzNMVXQ0dnhpQzZnU3lNY2hJSzd2N1crYndRQ0tpTUprNkpVV3NUaWxSVHFDUnFTZWxsOGVDZXMKbGdSeUM4THFwUXJlZ0hDRTFxNU5zN05ocHptRlUxZ1dyTHZydWpzRW1ITUlIR0x0SWYrUWhwVEtkeFpQa3BTTgp1RUYyOVY0QXEyVUhmbTRFOENVeHR4cDlueElnRWwwV3lpZlhwTndOUVVlUUN2WnNMRXYwY1JzSzcxdUVCMzNyClY0aEcreGRrV3N1RG5HNlkwdXJZME9PWll4VDlOUERwc1EwRUl5SmhvMWJDSkpjY1Z3N2tJYjY0TXdMeTJiSGoKdlBocGtuQU9Ib0U0WVRhVSt5ZjBHVGFJdXJHYTUrY0Z3dnk3eGltUTRYMzZvaVZheTIyV0tWZ1hRYTRyUk9XNQpjZ3JOYkNKc1VHUmY0YlhxNkgvZ1FLVzRzTm89Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\n    server: https://c105.au-syd.containers.cloud.ibm.com:30110\n  name: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0\ncontexts:\n- context:\n    cluster: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0\n    namespace: default\n    user: admin/dcgink7s0phogn5hqlj0\n  name: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0/admin\ncurrent-context: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0/admin\nkind: Config\nusers:\n- name: admin/dcgink7s0phogn5hqlj0\n  user:\n    client-certificate-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURyekNDQXBlZ0F3SUJBZ0lRSjYzbk9MYVNBRDhKL3hMRnZua1lVREFOQmdrcWhraUc5dzBCQVFzRkFEQTQKTVRZd05BWURWUVFERXkxa1kyZHBibXMzY3pCd2FHOW5ialZvY1d4cU1DMXJkV0psY201bGRHVnpMV05oTFRFMwpPVGN6TXpZd05qZ3dIaGNOTWpZeE1qRTFNVEl4TWpReVdoY05Namd4TWpFMU1USXhNalF5V2pCck1Rc3dDUVlEClZRUUdFd0pWVXpFV01CUUdBMVVFQ0JNTlUyRnVJRVp5WVc1amFYTmpiekVMTUFrR0ExVUVCeE1DUTBFeEV6QVIKQmdOVkJBb1RDbWxpYlMxaFpHMXBibk14SWpBZ0JnTlZCQU1NR1V0MVltVkRaWEowSTBsQ1RXbGtMVFk1TWpBdwpNRkpaVFVZd2dnRWlNQTBHQ1NxR1NJYjNEUUVCQVFVQUE0SUJEd0F3Z2dFS0FvSUJBUURBejJPNzRIbmljR0VFClNPOSswdDVHR252SlpmeUFFRzA3dm8rYWJ5VnJjV2dsSHh0MUh0L1paWlhOeTBheWxzSEtQekYvcWNUaUdmaysKV3BmMTN1M0R5a2poUXNRNUxmZjlqbkpMQk5wdkpZUVlqK2toWkVaaHF1Rmk3NThra2h2eFo0SS9LT1FncGZNVApLK2o0S056K25BallFS3FnZEpqT1Uwc0xuSkVDUE5YL3JnY3BLSlZjOFo0TDBlOHpOYUpWNmVwU21QQ1lGNUF5CkUzcituSmw5N2VzdnppYndFY3B0TXUzQUszcUtnQjJuL0FBNUpIZmR6aXNTRUNzMTB0TmYzVzlhTHJhalE5UG4KYUE1Z0dscGNxUDY5L1NvYlYwMUp4L1RjV3htK0dkU0ZKU3JKRytTLy9wZVVCT0YwNmVxcWNTaDkrUlZDT2d1cgpydFdwZGM0REFnTUJBQUdqZ1lFd2Z6QU9CZ05WSFE4QkFmOEVCQU1DQW9Rd0hRWURWUjBsQkJZd0ZBWUlLd1lCCkJRVUhBd0lHQ0NzR0FRVUZCd01CTUF3R0ExVWRFd0VCL3dRQ01BQXdId1lEVlIwakJCZ3dGb0FVcExVTytDWnMKNGdvU1hwUko3QzBqVlJhNlFWY3dId1lEVlIwUkJCZ3dGb0VVYUdWeWJXbDBhMmx0TVVCbmJXRnBiQzVqYjIwdwpEUVlKS29aSWh2Y05BUUVMQlFBRGdnRUJBREw1TUxOR29PNC9pYlpiWmFxbjMyNW9ackRzcTJ2KzRaZVlEbFNFCm9uN09LTi9uN1pkU0l3NC91cE5oY2NIMFQ1alArOFk1TnNRVnpkVzBybFAzMzNDMjFjMGNoVTh6Q3lGbmRIUmkKeTBRV0dBLytqL2pWUU05dm5zTktQWDhTZzFnOVVZN0hqSnlEOFZEQmNFU0NsdTZZZWIxWkEvUS9vOStraXByUwpJTDZOTmtFOElEOUVySlJEOE8yVUNwajM2eFdwdDd4MC9NYXFJNFdrekVSOWo1TWxiTjdDbVJHL1M3M1Yvc3JVCk9TT0oxbTQvZGR3N05PaWFreFZic295KzVrZjh6dTRtUTRUL0RROGxpZUlodlNtc2FXUEhwVjBBUkZZZzYzNW0KUm9yRUhBZXdnc1F1eStvRVU1Wm5XSitmSTRMT2ZUVS9rVlVLZURIbyszVW1DUms9Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\n    client-key-data: LS0tLS1CRUdJTiBSU0EgUFJJVkFURSBLRVktLS0tLQpNSUlFcEFJQkFBS0NBUUVBd005anUrQjU0bkJoQkVqdmZ0TGVSaHA3eVdYOGdCQnRPNzZQbW04bGEzRm9KUjhiCmRSN2YyV1dWemN0R3NwYkJ5ajh4ZjZuRTRobjVQbHFYOWQ3dHc4cEk0VUxFT1MzMy9ZNXlTd1RhYnlXRUdJL3AKSVdSR1lhcmhZdStmSkpJYjhXZUNQeWprSUtYekV5dm8rQ2pjL3B3STJCQ3FvSFNZemxOTEM1eVJBanpWLzY0SApLU2lWWFBHZUM5SHZNeldpVmVucVVwandtQmVRTWhONi9weVpmZTNyTDg0bThCSEtiVEx0d0N0NmlvQWRwL3dBCk9TUjMzYzRyRWhBck5kTFRYOTF2V2k2Mm8wUFQ1MmdPWUJwYVhLait2ZjBxRzFkTlNjZjAzRnNadmhuVWhTVXEKeVJ2a3YvNlhsQVRoZE9ucXFuRW9mZmtWUWpvTHE2N1ZxWFhPQXdJREFRQUJBb0lCQUNweHZSZlB5NlVRYmhyKwpYMUtBNHhOMW93aHIzaERuRE5UWkYwMjg1L1RtQ3pJWXpmZVRhMTIxSWl3aWNwYS8zenRCZkFrSmUyRDJyTXFRCk1PR2NTS1VRTThqNjVLMWR0RGpxRWJqNEFZbjBMVWNtN3dBOXpjeVVUSGQySG9kemJwbE8ydnBDYXkzUXVsamYKRXJNR2M5Zk15NW1jMmFMbTUvaUxsM3FmNWNBaStIc3RBRXRuU2VGQS9Id1RINHp0dEVqTHBDVkQxUU9ISHlSWQoyci9UU2x4QVg4Qkc1VERtYmplVVVJQSt4NU4wTm1wWnhHQjdJbStYeEVOYXdHUGFMRHNlUnlsQkNVMzVQdEloCm5JaTlCS0c4UGVCNWVXcHR0ekgyUXNaaDE5Z1d2b2xiOGZKc0VvSlRqdXVob0FsQTU2WXNOWUNxb3dJdTBWangKYmtjVWRnRUNnWUVBNEE1RnFrUkpoUjJxNmxScEFwOHVhOWo0WDV1NW5hQ3VvbUIyUDVYNlBhbHNpQmNsYU1hUQppM1k3U21mZWs0eTJyWGdzM29QdHNkOHBFWmZuM0ZqOGJ3dXY2eDB4VDdHMnFiN0M2U0Zmdk9ETnk5S3FPV1BpCmFUUWkxMi9wZUcxUlRwSHI1V1dsSG5GaTZsTmszckk1T2drRWRPYkkyMHRuVlBleUZCYWZvUUVDZ1lFQTNFeXgKMFJoNjBka05iV2xnWU1BbmZIKy9uQitWUlhUY2M1cWtTdXhReENQenlTL0pXVkxmd0VsWWZIVHZYOHEwUlhjNgpQZ3FiOUQzaCs4Vk9JRXBVTG1YcHpHNWpGZ0s4Y0kveUtaOHBHb2lpY094dmgxVnZBYWNTSkZDWGZpN0Jzc0ROCmt2OFp4dUt6MjYrN1FTY0FQWVZFUC9Pcmw0MUlKN2phYnpITDZ3TUNnWUVBeHdibWkyRXRqYm5VNFdNcUJOSXkKQWtzeUZudldYbGNseWNlMlFyV1BITWNyU1ppRitwU29RYm84NE5OenU4MzdXQXl3anRqU2hIYWZuS2s3cFZqRwpwRDNWZnh6bmVNdDhYenk5RnlvMlNTbklwWTMwK0JYcVFWbTJ1WGtJQTVuWDU5dG5tTmE1M2xrS2JPeTNaYnNiCmFwb29BMUFlaSs1blUrclRuVlNiYUFFQ2dZQkZkU3p2UnkrYU1Ed3FqZm5rSjFHTDBGOWlZeGJXVWxVYllkdUEKLytjcklFYkIzUDQzMm9oUGdSQ1VGTzVRSG9JZUVNeGRPVTBZZ2RaWllra1NwenpKY0RwNXlTZ1dqWUJLWVNneAo5VXVwWVFFT1o0MTJkdnBMNUJnMU9PKzZ5aFVxUGQzVEJmbGptcUNvbUV5SzZ6Z0pMWlpxTDNLZmt0ejRJVEZGCnM4YWVid0tCZ1FDbkJGdjgxSGg4WVo3R0RlblUzc25TTGhwREVKQ1RrTmF6dWxlYnB2VVhYdEMwMXpqN0tsbi8KeUpac0xJK0Ixa3ZhSTc5RlphSlVQeDBidkZWZHo5ZFhjaFpNT2JQMzRPWEMyVTVjSmVCQjVuRjRGbTM4aE1PNApzS0oxSGpweFRKT3cxNDJYTEp3aGphckVYYm40ZHdmUldQdWpPZExtMTJoQ0VPczRXR29GdGc9PQotLS0tLUVORCBSU0EgUFJJVkFURSBLRVktLS0tLQo=\n"
    },
    "Addons": {
      "KeyValueList": [
        {
          "key": "ibm-storage-operator",
          "value": "{\"healthStatus\":\"Enabling\",\"installOptionsTemplate\":{},\"name\":\"ibm-storage-operator\",\"targetVersion\":\"1.0\",\"version\":\"1.0\"}"
        },
        {
          "key": "vpc-block-csi-driver",
          "value": "{\"allowed_upgrade_versions\":[\"5.2\"],\"healthStatus\":\"Enabling\",\"installOptionsTemplate\":{},\"name\":\"vpc-block-csi-driver\",\"targetVersion\":\"5.1\",\"version\":\"5.1\"}"
        }
      ]
    },
    "Status": "Active",
    "CreatedTime": "2026-12-15T12:00:15Z",
    "KeyValueList": [
      {
        "key": "IId",
        "value": "{NameId:tbrsrfk2i2do16jder0g,SystemId:dcgink7s0phogn5hqlj0}"
      },
      {
        "key": "Version",
        "value": "1.35.10_1552"
      },
      {
        "key": "Network",
        "value": "{VpcIID:{NameId:tbqcu7fb081jeeu5hk83,SystemId:r026-7d1a1c3c-8d50-46df-9640-a16eeae8b2e7},SubnetIIDs:[{NameId:tbk0d88k9jd8l2otkuit,SystemId:02h7-eab094f4-478d-4bd6-87b3-49efbe13b5dc}],SecurityGroupIIDs:[{NameId:kube-dcgink7s0phogn5hqlj0,SystemId:r026-2b275f9c-a81e-4430-a341-446cbee764b7}],KeyValueList:[{Key:VpcIID,Value:{NameId:tbqcu7fb081jeeu5hk83,SystemId:r026-7d1a1c3c-8d50-46df-9640-a16eeae8b2e7}},{Key:SubnetIIDs,Value:{NameId:tbk0d88k9jd8l2otkuit,SystemId:02h7-eab094f4-478d-4bd6-87b3-49efbe13b5dc}},{Key:SecurityGroupIIDs,Value:{NameId:kube-dcgink7s0phogn5hqlj0,SystemId:r026-2b275f9c-a81e-4430-a341-446cbee764b7}},{Key:KeyValueList,Value:{Key:VpcIID,Value:{NameId:tbqcu7fb081jeeu5hk83,SystemId:r026-7d1a1c3c-8d50-46df-9640-a16eeae8b2e7}}; {Key:SubnetIIDs,Value:{NameId:tbk0d88k9jd8l2otkuit,SystemId:02h7-eab094f4-478d-4bd6-87b3-49efbe13b5dc}}; {Key:SecurityGroupIIDs,Value:{NameId:kube-dcgink7s0phogn5hqlj0,SystemId:r026-2b275f9c-a81e-4430-a341-446cbee764b7}}}]}"
      },
      {
        "key": "NodeGroupList",
        "value": "{IId:{NameId:workers1,SystemId:dcgink7s0phogn5hqlj0-be1c38c},ImageIID:{NameId:Not visible in IBM,SystemId:Not visible in IBM},VMSpecName:cxf.4x8,RootDiskType:Not visible in IBM,RootDiskSize:Not visible in IBM,KeyPairIID:{NameId:Not visible in IBM,SystemId:Not visible in IBM},OnAutoScaling:false,DesiredNodeSize:2,MinNodeSize:0,MaxNodeSize:0,Status:Active,Nodes:[{NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-0000018d},{NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-000002c6}],KeyValueList:[{Key:IId,Value:{NameId:workers1,SystemId:dcgink7s0phogn5hqlj0-be1c38c}},{Key:ImageIID,Value:{NameId:Not visible in IBM,SystemId:Not visible in IBM}},{Key:VMSpecName,Value:cxf.4x8},{Key:RootDiskType,Value:Not visible in IBM},{Key:RootDiskSize,Value:Not visible in IBM},{Key:KeyPairIID,Value:{NameId:Not visible in IBM,SystemId:Not visible in IBM}},{Key:OnAutoScaling,Value:false},{Key:DesiredNodeSize,Value:2},{Key:MinNodeSize,Value:0},{Key:MaxNodeSize,Value:0},{Key:Status,Value:Active},{Key:Nodes,Value:{NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-0000018d}; {NameId:Not visible in IBM,SystemId:kube-dcgink7s0phogn5hqlj0-tbrsrfk2i2d-workers-000002c6}}]}"
      },
      {
        "key": "AccessInfo",
        "value": "{Endpoint:https://c105.au-syd.containers.cloud.ibm.com:30110,Kubeconfig:apiVersion: v1\\nclusters:\\n- cluster:\\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURRRENDQWlpZ0F3SUJBZ0lVV3lLaGR6WEZPZU5EeTdBZm1IbzQwY2JCUXlvd0RRWUpLb1pJaHZjTkFRRUwKQlFBd09ERTJNRFFHQTFVRUF4TXRaR05uYVc1ck4zTXdjR2h2WjI0MWFIRnNhakF0YTNWaVpYSnVaWFJsY3kxagpZUzB4TnprM016TTJNRFk0TUI0WERUSTJNVEl4TlRFeE5UWXdNRm9YRFRNMk1USXhNakV4TlRZd01Gb3dPREUyCk1EUUdBMVVFQXhNdFpHTm5hVzVyTjNNd2NHaHZaMjQxYUhGc2FqQXRhM1ZpWlhKdVpYUmxjeTFqWVMweE56azMKTXpNMk1EWTRNSUlCSWpBTkJna3Foa2lHOXcwQkFRRUZBQU9DQVE4QU1JSUJDZ0tDQVFFQXBGUzdTeno5RytSSgo0MjZ2SUdZcTU1cmVTNXlLTmF3RGFMNzdCdGVGSnRvbkhvYldYaWN3bFpjY3JFcWNZWk9EajJSYThaMXlJUGQvCjBSVmxjOFlGa1FCNk5oTU5yZmxuOUY4R0VaN29tQzhzd2RBQ3VTM3RQRlR6b2s5UFBQQVlRS0tuMzJFWktnL0cKSjNuS3M3SHJHZnpuSk94eXg3UzlHdlczMlRHYzQ3SVMyYTQrc3A0K2JVV2ZDU2h1KzVjTWhBbkF1NkdCNWlsUgozNi9QdENxblFLcVU2eEM1ZDBJaTV4SmtGWi9zSE5XUHFaTTdaZmRMTWtMbXdkajBSQzk4eWp4QVNVZ0pDZ1d4CjVCY2d5QmlqUEE2SFZpbUQ1Y3NoSUdSUVFaSGVHeEpIaTBxaHd6cERyQVNjZytVcWNLRnJyYkMvaDR6WjRPUXEKMmVpY2hiWlpoUUlEQVFBQm8wSXdRREFPQmdOVkhROEJBZjhFQkFNQ0FZWXdEd1lEVlIwVEFRSC9CQVV3QXdFQgovekFkQmdOVkhRNEVGZ1FVcExVTytDWnM0Z29TWHBSSjdDMGpWUmE2UVZjd0RRWUpLb1pJaHZjTkFRRUxCUUFECmdnRUJBS0ZYNzNMVXQ0dnhpQzZnU3lNY2hJSzd2N1crYndRQ0tpTUprNkpVV3NUaWxSVHFDUnFTZWxsOGVDZXMKbGdSeUM4THFwUXJlZ0hDRTFxNU5zN05ocHptRlUxZ1dyTHZydWpzRW1ITUlIR0x0SWYrUWhwVEtkeFpQa3BTTgp1RUYyOVY0QXEyVUhmbTRFOENVeHR4cDlueElnRWwwV3lpZlhwTndOUVVlUUN2WnNMRXYwY1JzSzcxdUVCMzNyClY0aEcreGRrV3N1RG5HNlkwdXJZME9PWll4VDlOUERwc1EwRUl5SmhvMWJDSkpjY1Z3N2tJYjY0TXdMeTJiSGoKdlBocGtuQU9Ib0U0WVRhVSt5ZjBHVGFJdXJHYTUrY0Z3dnk3eGltUTRYMzZvaVZheTIyV0tWZ1hRYTRyUk9XNQpjZ3JOYkNKc1VHUmY0YlhxNkgvZ1FLVzRzTm89Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\\n    server: https://c105.au-syd.containers.cloud.ibm.com:30110\\n  name: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0\\ncontexts:\\n- context:\\n    cluster: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0\\n    namespace: default\\n    user: admin/dcgink7s0phogn5hqlj0\\n  name: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0/admin\\ncurrent-context: tbrsrfk2i2do16jder0g/dcgink7s0phogn5hqlj0/admin\\nkind: Config\\nusers:\\n- name: admin/dcgink7s0phogn5hqlj0\\n  user:\\n    client-certificate-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURyekNDQXBlZ0F3SUJBZ0lRSjYzbk9MYVNBRDhKL3hMRnZua1lVREFOQmdrcWhraUc5dzBCQVFzRkFEQTQKTVRZd05BWURWUVFERXkxa1kyZHBibXMzY3pCd2FHOW5ialZvY1d4cU1DMXJkV0psY201bGRHVnpMV05oTFRFMwpPVGN6TXpZd05qZ3dIaGNOTWpZeE1qRTFNVEl4TWpReVdoY05Namd4TWpFMU1USXhNalF5V2pCck1Rc3dDUVlEClZRUUdFd0pWVXpFV01CUUdBMVVFQ0JNTlUyRnVJRVp5WVc1amFYTmpiekVMTUFrR0ExVUVCeE1DUTBFeEV6QVIKQmdOVkJBb1RDbWxpYlMxaFpHMXBibk14SWpBZ0JnTlZCQU1NR1V0MVltVkRaWEowSTBsQ1RXbGtMVFk1TWpBdwpNRkpaVFVZd2dnRWlNQTBHQ1NxR1NJYjNEUUVCQVFVQUE0SUJEd0F3Z2dFS0FvSUJBUURBejJPNzRIbmljR0VFClNPOSswdDVHR252SlpmeUFFRzA3dm8rYWJ5VnJjV2dsSHh0MUh0L1paWlhOeTBheWxzSEtQekYvcWNUaUdmaysKV3BmMTN1M0R5a2poUXNRNUxmZjlqbkpMQk5wdkpZUVlqK2toWkVaaHF1Rmk3NThra2h2eFo0SS9LT1FncGZNVApLK2o0S056K25BallFS3FnZEpqT1Uwc0xuSkVDUE5YL3JnY3BLSlZjOFo0TDBlOHpOYUpWNmVwU21QQ1lGNUF5CkUzcituSmw5N2VzdnppYndFY3B0TXUzQUszcUtnQjJuL0FBNUpIZmR6aXNTRUNzMTB0TmYzVzlhTHJhalE5UG4KYUE1Z0dscGNxUDY5L1NvYlYwMUp4L1RjV3htK0dkU0ZKU3JKRytTLy9wZVVCT0YwNmVxcWNTaDkrUlZDT2d1cgpydFdwZGM0REFnTUJBQUdqZ1lFd2Z6QU9CZ05WSFE4QkFmOEVCQU1DQW9Rd0hRWURWUjBsQkJZd0ZBWUlLd1lCCkJRVUhBd0lHQ0NzR0FRVUZCd01CTUF3R0ExVWRFd0VCL3dRQ01BQXdId1lEVlIwakJCZ3dGb0FVcExVTytDWnMKNGdvU1hwUko3QzBqVlJhNlFWY3dId1lEVlIwUkJCZ3dGb0VVYUdWeWJXbDBhMmx0TVVCbmJXRnBiQzVqYjIwdwpEUVlKS29aSWh2Y05BUUVMQlFBRGdnRUJBREw1TUxOR29PNC9pYlpiWmFxbjMyNW9ackRzcTJ2KzRaZVlEbFNFCm9uN09LTi9uN1pkU0l3NC91cE5oY2NIMFQ1alArOFk1TnNRVnpkVzBybFAzMzNDMjFjMGNoVTh6Q3lGbmRIUmkKeTBRV0dBLytqL2pWUU05dm5zTktQWDhTZzFnOVVZN0hqSnlEOFZEQmNFU0NsdTZZZWIxWkEvUS9vOStraXByUwpJTDZOTmtFOElEOUVySlJEOE8yVUNwajM2eFdwdDd4MC9NYXFJNFdrekVSOWo1TWxiTjdDbVJHL1M3M1Yvc3JVCk9TT0oxbTQvZGR3N05PaWFreFZic295KzVrZjh6dTRtUTRUL0RROGxpZUlodlNtc2FXUEhwVjBBUkZZZzYzNW0KUm9yRUhBZXdnc1F1eStvRVU1Wm5XSitmSTRMT2ZUVS9rVlVLZURIbyszVW1DUms9Ci0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K\\n    client-key-data: LS0tLS1CRUdJTiBSU0EgUFJJVkFURSBLRVktLS0tLQpNSUlFcEFJQkFBS0NBUUVBd005anUrQjU0bkJoQkVqdmZ0TGVSaHA3eVdYOGdCQnRPNzZQbW04bGEzRm9KUjhiCmRSN2YyV1dWemN0R3NwYkJ5ajh4ZjZuRTRobjVQbHFYOWQ3dHc4cEk0VUxFT1MzMy9ZNXlTd1RhYnlXRUdJL3AKSVdSR1lhcmhZdStmSkpJYjhXZUNQeWprSUtYekV5dm8rQ2pjL3B3STJCQ3FvSFNZemxOTEM1eVJBanpWLzY0SApLU2lWWFBHZUM5SHZNeldpVmVucVVwandtQmVRTWhONi9weVpmZTNyTDg0bThCSEtiVEx0d0N0NmlvQWRwL3dBCk9TUjMzYzRyRWhBck5kTFRYOTF2V2k2Mm8wUFQ1MmdPWUJwYVhLait2ZjBxRzFkTlNjZjAzRnNadmhuVWhTVXEKeVJ2a3YvNlhsQVRoZE9ucXFuRW9mZmtWUWpvTHE2N1ZxWFhPQXdJREFRQUJBb0lCQUNweHZSZlB5NlVRYmhyKwpYMUtBNHhOMW93aHIzaERuRE5UWkYwMjg1L1RtQ3pJWXpmZVRhMTIxSWl3aWNwYS8zenRCZkFrSmUyRDJyTXFRCk1PR2NTS1VRTThqNjVLMWR0RGpxRWJqNEFZbjBMVWNtN3dBOXpjeVVUSGQySG9kemJwbE8ydnBDYXkzUXVsamYKRXJNR2M5Zk15NW1jMmFMbTUvaUxsM3FmNWNBaStIc3RBRXRuU2VGQS9Id1RINHp0dEVqTHBDVkQxUU9ISHlSWQoyci9UU2x4QVg4Qkc1VERtYmplVVVJQSt4NU4wTm1wWnhHQjdJbStYeEVOYXdHUGFMRHNlUnlsQkNVMzVQdEloCm5JaTlCS0c4UGVCNWVXcHR0ekgyUXNaaDE5Z1d2b2xiOGZKc0VvSlRqdXVob0FsQTU2WXNOWUNxb3dJdTBWangKYmtjVWRnRUNnWUVBNEE1RnFrUkpoUjJxNmxScEFwOHVhOWo0WDV1NW5hQ3VvbUIyUDVYNlBhbHNpQmNsYU1hUQppM1k3U21mZWs0eTJyWGdzM29QdHNkOHBFWmZuM0ZqOGJ3dXY2eDB4VDdHMnFiN0M2U0Zmdk9ETnk5S3FPV1BpCmFUUWkxMi9wZUcxUlRwSHI1V1dsSG5GaTZsTmszckk1T2drRWRPYkkyMHRuVlBleUZCYWZvUUVDZ1lFQTNFeXgKMFJoNjBka05iV2xnWU1BbmZIKy9uQitWUlhUY2M1cWtTdXhReENQenlTL0pXVkxmd0VsWWZIVHZYOHEwUlhjNgpQZ3FiOUQzaCs4Vk9JRXBVTG1YcHpHNWpGZ0s4Y0kveUtaOHBHb2lpY094dmgxVnZBYWNTSkZDWGZpN0Jzc0ROCmt2OFp4dUt6MjYrN1FTY0FQWVZFUC9Pcmw0MUlKN2phYnpITDZ3TUNnWUVBeHdibWkyRXRqYm5VNFdNcUJOSXkKQWtzeUZudldYbGNseWNlMlFyV1BITWNyU1ppRitwU29RYm84NE5OenU4MzdXQXl3anRqU2hIYWZuS2s3cFZqRwpwRDNWZnh6bmVNdDhYenk5RnlvMlNTbklwWTMwK0JYcVFWbTJ1WGtJQTVuWDU5dG5tTmE1M2xrS2JPeTNaYnNiCmFwb29BMUFlaSs1blUrclRuVlNiYUFFQ2dZQkZkU3p2UnkrYU1Ed3FqZm5rSjFHTDBGOWlZeGJXVWxVYllkdUEKLytjcklFYkIzUDQzMm9oUGdSQ1VGTzVRSG9JZUVNeGRPVTBZZ2RaWllra1NwenpKY0RwNXlTZ1dqWUJLWVNneAo5VXVwWVFFT1o0MTJkdnBMNUJnMU9PKzZ5aFVxUGQzVEJmbGptcUNvbUV5SzZ6Z0pMWlpxTDNLZmt0ejRJVEZGCnM4YWVid0tCZ1FDbkJGdjgxSGg4WVo3R0RlblUzc25TTGhwREVKQ1RrTmF6dWxlYnB2VVhYdEMwMXpqN0tsbi8KeUpac0xJK0Ixa3ZhSTc5RlphSlVQeDBidkZWZHo5ZFhjaFpNT2JQMzRPWEMyVTVjSmVCQjVuRjRGbTM4aE1PNApzS0oxSGpweFRKT3cxNDJYTEp3aGphckVYYm40ZHdmUldQdWpPZExtMTJoQ0VPczRXR29GdGc9PQotLS0tLUVORCBSU0EgUFJJVkFURSBLRVktLS0tLQo=\\n}"
      },
      {
        "key": "Addons",
        "value": "{KeyValueList:[{Key:ibm-storage-operator,Value:{\\healthStatus\\:\\Enabling\\,\\installOptionsTemplate\\:{},\\name\\:\\ibm-storage-operator\\,\\targetVersion\\:\\1.0\\,\\version\\:\\1.0\\}},{Key:vpc-block-csi-driver,Value:{\\allowed_upgrade_versions\\:[\\5.2\\],\\healthStatus\\:\\Enabling\\,\\installOptionsTemplate\\:{},\\name\\:\\vpc-block-csi-driver\\,\\targetVersion\\:\\5.1\\,\\version\\:\\5.1\\}}]}"
      },
      {
        "key": "Status",
        "value": "Active"
      },
      {
        "key": "CreatedTime",
        "value": "2026-12-15T12:00:15Z"
      },
      {
        "key": "TagList",
        "value": "{Key:cb-spider-pmks-autoscaler-status,Value:waiting}"
      }
    ]
  }
}
```

</details>

