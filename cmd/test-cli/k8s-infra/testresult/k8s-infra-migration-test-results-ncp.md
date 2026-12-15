# CM-Beetle K8s Infra Migration Test Results - NCP-Seoul

> [!NOTE]
> Full lifecycle against a real CSP: recommend -> validate -> migrate -> list -> get -> workload -> delete -> residual.

## Environment

- CSP / Region: ncp / kr
- CM-Beetle URL: http://localhost:8056
- CM-Beetle Version: v0.6.6+ (7f4a5c8)
- Git Commit: 7f4a5c8
- Namespace: mig01
- Test Date: 2026-12-15 17:56:24 KST
- Cluster ID: mig07-on-prem-k8s-cluster

## Test result for NCP

### Test Results Summary

| Test | Step (Endpoint / Description) | Status | Duration | Details |
|------|-------------------------------|--------|----------|----------|
| 1 | `POST /beetle/recommendation/k8sCluster` | ✅ **PASS** | 601ms | Pass |
| 2 | `POST /beetle/validation/ns/mig01/k8sCluster` | ✅ **PASS** | 248ms | Pass |
| 3 | `POST /beetle/migration/ns/mig01/k8sCluster` | ✅ **PASS** | 13m30.678s | Pass |
| 4 | `GET /beetle/migration/ns/mig01/k8sCluster?option=id` | ✅ **PASS** | 11ms | Pass |
| 5 | `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 626ms | Pass |
| 6 | Workload Verification (Kubeconfig, K8s API, Nginx) | ✅ **PASS** | 4m13.063s | Pass |
| 7 | `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 10m35.263s | Pass |
| 8 | Residual Resource Check | ✅ **PASS** | 28ms | Pass |

**Overall Result**: 8/8 tests passed ✅

**Total Duration**: 28m20.518s

*Test executed on December 15, 2026 at 17:56:24 KST (2026-12-15 17:56:24 KST) using CM-Beetle automated test CLI*

---

## Step Details

### Step 1: `POST /beetle/recommendation/k8sCluster`

- **Duration**: 600ms
- **Status Code**: 200

- ℹ️  cluster: on-prem-k8s-cluster (version 1.34.3-nks.2)
- ℹ️  node groups: 1
- ℹ️  node group[0] "workers1" spec=ncp+kr+c4-g3 nodes=2

### Step 2: `POST /beetle/validation/ns/mig01/k8sCluster`

- **Duration**: 247ms
- **Status Code**: 200

- ✅ Target K8s infra model is valid for migration (0 issues)

### Step 3: `POST /beetle/migration/ns/mig01/k8sCluster`

- **Duration**: 13m30.677s
- **Status Code**: 202

- ℹ️  lineage: {SourceGroupId:sg-k8s-test SourceModelId:src-mdl-k8s-test PlanningModelId:plan-mdl-k8s-test TargetModelId:tgt-mdl-k8s-test}
- ℹ️  nameSeed: mig07
- ℹ️  async reqId: 1797324984931573579
- ℹ️  cluster id: mig07-on-prem-k8s-cluster
- ℹ️  elapsed: 13m30s
- ✅ status: Active

### Step 4: `GET /beetle/migration/ns/mig01/k8sCluster?option=id`

- **Duration**: 10ms
- **Status Code**: 200

- ✅ migrated cluster present in list (1 total)

### Step 5: `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 625ms
- **Status Code**: 200

- ✅ status: Active
- ✅ node group count matches recommendation: 1
- ✅ node group "workers1" matches (spec=ncp+kr+c4-g3, nodes=2)
- ✅ version: 1.34.3-nks.2 (recommended 1.34.3-nks.2)
- ✅ label cm-migrated-at=2026-12-15T08:57:04Z
- ✅ label cm-source-group-id=sg-k8s-test
- ✅ label cm-source-model-id=src-mdl-k8s-test
- ✅ label cm-planning-model-id=plan-mdl-k8s-test
- ✅ label cm-target-model-id=tgt-mdl-k8s-test

### Step 6: Workload Verification (Kubeconfig, K8s API, Nginx)

- **Duration**: 4m13.063s

- ✅ kubeconfig obtained (server: https://3f7e319a-23ca-407c-a37d-044fc1920665.kr.vnks.ntruss.com)
- ℹ️  auth method: exec credential plugin
- ✅ cluster token obtained from Tumblebug
- ✅ API server reachable (v1.34.3)
- ✅ 2 node(s) Ready, matching the recommendation
- ✅ nginx Deployment created
- ✅ nginx pod Running (attempt 1)
- ✅ LoadBalancer Service created
- ✅ LoadBalancer address assigned: default-beetle-test-ngin-15d2c-147621373-c5ece37e9989.kr.lb.naverncp.com
- ✅ nginx served over the LoadBalancer at default-beetle-test-ngin-15d2c-147621373-c5ece37e9989.kr.lb.naverncp.com (attempt 1)
- ✅ LoadBalancer Service removed
- ✅ nginx Deployment removed

### Step 7: `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 10m35.262s
- **Status Code**: 200

- ✅ deleted on attempt 1 (10m35s)

### Step 8: Residual Resource Check

- **Duration**: 28ms

- ℹ️  VNet mig07-k8s-vpc preserved (managed independently from cluster lifecycle)
- ℹ️  SecurityGroup mig07-k8s-sg preserved (managed independently from cluster lifecycle)
- ℹ️  SshKey mig07-k8s-sshkey preserved (managed independently from cluster lifecycle)

## Recommendation (input to migration)

<details>
  <summary> <ins>Click to see the recommendation</ins> </summary>

```json
{
  "status": "recommended",
  "description": "K8s cluster recommendation for ncp kr (source: v1.34.0 → target: v1.34.3-nks.2)",
  "targetCloud": {
    "csp": "ncp",
    "region": "kr"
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
    "connectionName": "ncp-kr",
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
    "connectionName": "ncp-kr",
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
      "connectionName": "ncp-kr",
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
    "connectionName": "ncp-kr",
    "description": "Migrated from on-premise K8s cluster (v1.34.0, 2 workers)",
    "name": "on-prem-k8s-cluster",
    "version": "1.34.3-nks.2",
    "vNetId": "",
    "subnetIds": null,
    "securityGroupIds": null,
    "k8sNodeGroupList": [
      {
        "name": "workers1",
        "imageId": "default",
        "specId": "ncp+kr+c4-g3",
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
  "id": "mig07-on-prem-k8s-cluster",
  "uid": "tbemdd9eb9ir1lefq4pe",
  "name": "mig07-on-prem-k8s-cluster",
  "connectionName": "ncp-kr",
  "connectionConfig": {
    "configName": "ncp-kr",
    "providerName": "ncp",
    "driverName": "ncp-driver-v1.0.so",
    "credentialName": "ncp",
    "credentialHolder": "admin",
    "regionZoneInfoName": "ncp-kr",
    "regionZoneInfo": {
      "assignedRegion": "KR",
      "assignedZone": "KR-1"
    },
    "regionDetail": {
      "regionId": "KR",
      "regionName": "kr",
      "description": "Korea 1",
      "location": {
        "display": "Seoul(Gasan) / Pyeongchon (South Korea)",
        "latitude": 37.4754,
        "longitude": 126.8831
      },
      "zones": [
        "KR-1",
        "KR-2"
      ]
    },
    "regionRepresentative": true,
    "verified": true
  },
  "description": "Migrated from on-premise K8s cluster (v1.34.0, 2 workers)",
  "systemMessage": "",
  "label": {
    "cm-migrated-at": "2026-12-15T08:57:04Z",
    "cm-planning-model-id": "plan-mdl-k8s-test",
    "cm-source-group-id": "sg-k8s-test",
    "cm-source-model-id": "src-mdl-k8s-test",
    "cm-target-model-id": "tgt-mdl-k8s-test",
    "sys.connectionName": "ncp-kr",
    "sys.createdTime": "2026-12-15 08:57:27 +0000 UTC",
    "sys.cspResourceId": "3f7e319a-23ca-407c-a37d-044fc1920665",
    "sys.cspResourceName": "tbemdd9eb9ir1lefq4pe",
    "sys.description": "Migrated from on-premise K8s cluster (v1.34.0, 2 workers)",
    "sys.id": "mig07-on-prem-k8s-cluster",
    "sys.labelType": "k8s",
    "sys.manager": "cb-tumblebug",
    "sys.name": "mig07-on-prem-k8s-cluster",
    "sys.namespace": "mig01",
    "sys.uid": "tbemdd9eb9ir1lefq4pe",
    "sys.version": "1.34.3-nks.2"
  },
  "systemLabel": "",
  "version": "1.34.3-nks.2",
  "network": {
    "vNetId": "mig07-k8s-vpc",
    "subnetIds": [
      "mig07-k8s-subnet-a"
    ],
    "securityGroupIds": [
      "mig07-k8s-sg"
    ],
    "keyValueList": null
  },
  "k8sNodeGroupList": [
    {
      "id": "workers1",
      "name": "workers1",
      "imageId": "default",
      "specId": "ncp+kr+c4-g3",
      "rootDiskType": "",
      "rootDiskSize": 100,
      "sshKeyId": "mig07-k8s-sshkey",
      "onAutoScaling": false,
      "desiredNodeSize": 2,
      "minNodeSize": 0,
      "maxNodeSize": 0,
      "status": "Active",
      "k8sNodes": [
        {
          "cspResourceName": "workers1-w-836b",
          "cspResourceId": "147621182"
        },
        {
          "cspResourceName": "workers1-w-13ad",
          "cspResourceId": "147621179"
        }
      ],
      "keyValueList": [
        {
          "key": "InstanceNo",
          "value": "147621125"
        },
        {
          "key": "Status",
          "value": "RUN"
        },
        {
          "key": "ServerSpecCode",
          "value": "c4-g3"
        },
        {
          "key": "SoftwareCode",
          "value": "SW.VSVR.OS.LNX64.UBNTU.SVR22.WRKND.G003"
        },
        {
          "key": "AutoScalingEnabled",
          "value": "false"
        },
        {
          "key": "AutoScalingMin",
          "value": "0"
        },
        {
          "key": "AutoScalingMax",
          "value": "0"
        }
      ],
      "cspResourceName": "workers1",
      "cspResourceId": "147621125",
      "spiderViewK8sNodeGroupDetail": {
        "IId": {
          "NameId": "workers1",
          "SystemId": "147621125"
        },
        "ImageIID": {
          "NameId": "",
          "SystemId": ""
        },
        "VMSpecName": "c4-g3",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tbfllklfat7sgqgj8vmn",
          "SystemId": "tbfllklfat7sgqgj8vmn"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 0,
        "MaxNodeSize": 0,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "workers1-w-836b",
            "SystemId": "147621182"
          },
          {
            "NameId": "workers1-w-13ad",
            "SystemId": "147621179"
          }
        ],
        "KeyValueList": [
          {
            "key": "InstanceNo",
            "value": "147621125"
          },
          {
            "key": "Status",
            "value": "RUN"
          },
          {
            "key": "ServerSpecCode",
            "value": "c4-g3"
          },
          {
            "key": "SoftwareCode",
            "value": "SW.VSVR.OS.LNX64.UBNTU.SVR22.WRKND.G003"
          },
          {
            "key": "AutoScalingEnabled",
            "value": "false"
          },
          {
            "key": "AutoScalingMin",
            "value": "0"
          },
          {
            "key": "AutoScalingMax",
            "value": "0"
          }
        ]
      }
    }
  ],
  "accessInfo": {
    "endpoint": "https://3f7e319a-23ca-407c-a37d-044fc1920665.kr.vnks.ntruss.com",
    "kubeconfig": "apiVersion: v1\nkind: Config\nclusters:\n- cluster:\n    server: https://3f7e319a-23ca-407c-a37d-044fc1920665.kr.vnks.ntruss.com\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUM2VENDQWRHZ0F3SUJBZ0lCQURBTkJna3Foa2lHOXcwQkFRc0ZBREFWTVJNd0VRWURWUVFERXdwcmRXSmwKY201bGRHVnpNQ0FYRFRJMk1USXhOVEE0TlRjME1sb1lEekl4TWpZeE1USXhNRGcxTnpReVdqQVZNUk13RVFZRApWUVFERXdwcmRXSmxjbTVsZEdWek1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBCnpoYzN0VUMxbERLWmpqQytELy9qUXJETTVkK29RN2p3UDRtUk5VVzRFcm5JRkx2UndvdDl6TGw2Q2wvcUZqbDgKbElNcVFMY3VTNDd1d09EMmVGQ3BWd0JpRHg0anhCc2NjWkl6UmNnWmRCWXZVeUl5VHNBa1A1UUtvRTBlZmFHRwo0MUo5aHIrbHNUN3BUK2QwSHZ4aXBvTUZBcU5XbU1xVHJydTd2dzQzVHR1Tm4vSkxXVGd5R0FmR1FZZ2NhWW5yCnppdUFHcFA3WnNqOWU4bGpmK0ExVHh0NTFydm8rcGd6dkRhKzhBNXQwQ1NpWk15aERBOUJ2QlN2ZXdsT2NYYVEKcy8raityTEZDQnZHSGZ3WHIyMzlLVWNDM1FSL1Ywa2JTMWY4S3IyRXFtSUdETW1LUHBkdTk5MXptS3lBNTVmaApIallOaGxobkNQYU40TUZWUHVIdlBRSURBUUFCbzBJd1FEQU9CZ05WSFE4QkFmOEVCQU1DQXFRd0R3WURWUjBUCkFRSC9CQVV3QXdFQi96QWRCZ05WSFE0RUZnUVVlMXZvRkt4dkhsaXM5REtpcFNKNUxNWU9wNDR3RFFZSktvWkkKaHZjTkFRRUxCUUFEZ2dFQkFJN2krcEZ6QVlxczRFZWxER0lQNk1pUEtoV2o5RzNRSG10UHczMkh1UWJVa2dpRgo5cUVDWk80SDQxS1Yzeis5VUFDWGlEWnBqclB1MzNXbE5zcTNPcWZJbUgwZHVxWXJicXJIbFMwTEhEQ3RWTi9SCkJJa2dNdXprWU9rU0Z5SXNHYzlnbDJhN3BMNkxFb29sNFlCR2dLUHVMYlZCZ0Vsb2dSWXVJcDVpZ3dsY0JGNWcKczhXaEpmY1o1VjF6eVhyL01VQ2I5Rjh3ZEdKczJhTVB0ejFycFp0SnlibFBhN0JqZWtyaDVBMXVGYzd0NWp3cQpQbjhMNlR6emtiOEw5TzZnbFRNWnBsWHJNWE03elBQL1QrSXVtRlRBeUcxNDJEbk0xUk9CcGdFaGxwcHZyNEIzCnJNUzRmTFRuYlc3K0JYbXpGdXNEM3ZBSTFHSGt4UXZmU3c4WWhqVT0KLS0tLS1FTkQgQ0VSVElGSUNBVEUtLS0tLQo=\n  name: tbemdd9eb9ir1lefq4pe\ncontexts:\n- context:\n    cluster: tbemdd9eb9ir1lefq4pe\n    user: ncp-dynamic-token\n  name: tbemdd9eb9ir1lefq4pe\ncurrent-context: tbemdd9eb9ir1lefq4pe\nusers:\n- name: ncp-dynamic-token\n  user:\n    exec:\n      apiVersion: client.authentication.k8s.io/v1\n      interactiveMode: Never\n      command: sh\n      args:\n      - -c\n      - \". ~/.cb-spider/.spider-credential \u0026\u0026 curl -s -u \\\"$SPIDER_USERNAME:$SPIDER_PASSWORD\\\" \\\"http://0.0.0.0:1024/spider/cluster/tbemdd9eb9ir1lefq4pe/token?ConnectionName=ncp-kr\\\"\"\n"
  },
  "addons": {
    "keyValueList": null
  },
  "status": "Active",
  "createdTime": "2026-12-15T08:57:27Z",
  "keyValueList": [
    {
      "key": "Status",
      "value": "RUNNING"
    },
    {
      "key": "Uuid",
      "value": "3f7e319a-23ca-407c-a37d-044fc1920665"
    },
    {
      "key": "VpcNo",
      "value": "155658"
    },
    {
      "key": "Endpoint",
      "value": "https://3f7e319a-23ca-407c-a37d-044fc1920665.kr.vnks.ntruss.com"
    },
    {
      "key": "K8sVersion",
      "value": "1.34.3-nks.2"
    },
    {
      "key": "HypervisorCode",
      "value": "KVM"
    },
    {
      "key": "ClusterType",
      "value": "SVR.VNKS.STAND.C004.M016.G003"
    },
    {
      "key": "AcgName",
      "value": "nks-37804-2fw16i"
    },
    {
      "key": "AcgNo",
      "value": "432864"
    }
  ],
  "cspResourceName": "tbemdd9eb9ir1lefq4pe",
  "cspResourceId": "3f7e319a-23ca-407c-a37d-044fc1920665",
  "spiderViewK8sClusterDetail": {
    "IId": {
      "NameId": "tbemdd9eb9ir1lefq4pe",
      "SystemId": "3f7e319a-23ca-407c-a37d-044fc1920665"
    },
    "Version": "1.34.3-nks.2",
    "Network": {
      "VpcIID": {
        "NameId": "tb38pkudl6829ldvlal7",
        "SystemId": "155658"
      },
      "SubnetIIDs": [
        {
          "NameId": "tbf42labeip6glfiqbu5",
          "SystemId": "340470"
        }
      ],
      "SecurityGroupIIDs": [
        {
          "NameId": "nks-37804-2fw16i",
          "SystemId": "432864"
        }
      ],
      "KeyValueList": null
    },
    "NodeGroupList": [
      {
        "IId": {
          "NameId": "workers1",
          "SystemId": "147621125"
        },
        "ImageIID": {
          "NameId": "",
          "SystemId": ""
        },
        "VMSpecName": "c4-g3",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tbfllklfat7sgqgj8vmn",
          "SystemId": "tbfllklfat7sgqgj8vmn"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 0,
        "MaxNodeSize": 0,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "workers1-w-836b",
            "SystemId": "147621182"
          },
          {
            "NameId": "workers1-w-13ad",
            "SystemId": "147621179"
          }
        ],
        "KeyValueList": [
          {
            "key": "InstanceNo",
            "value": "147621125"
          },
          {
            "key": "Status",
            "value": "RUN"
          },
          {
            "key": "ServerSpecCode",
            "value": "c4-g3"
          },
          {
            "key": "SoftwareCode",
            "value": "SW.VSVR.OS.LNX64.UBNTU.SVR22.WRKND.G003"
          },
          {
            "key": "AutoScalingEnabled",
            "value": "false"
          },
          {
            "key": "AutoScalingMin",
            "value": "0"
          },
          {
            "key": "AutoScalingMax",
            "value": "0"
          }
        ]
      }
    ],
    "AccessInfo": {
      "Endpoint": "https://3f7e319a-23ca-407c-a37d-044fc1920665.kr.vnks.ntruss.com",
      "Kubeconfig": "apiVersion: v1\nkind: Config\nclusters:\n- cluster:\n    server: https://3f7e319a-23ca-407c-a37d-044fc1920665.kr.vnks.ntruss.com\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUM2VENDQWRHZ0F3SUJBZ0lCQURBTkJna3Foa2lHOXcwQkFRc0ZBREFWTVJNd0VRWURWUVFERXdwcmRXSmwKY201bGRHVnpNQ0FYRFRJMk1USXhOVEE0TlRjME1sb1lEekl4TWpZeE1USXhNRGcxTnpReVdqQVZNUk13RVFZRApWUVFERXdwcmRXSmxjbTVsZEdWek1JSUJJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBUThBTUlJQkNnS0NBUUVBCnpoYzN0VUMxbERLWmpqQytELy9qUXJETTVkK29RN2p3UDRtUk5VVzRFcm5JRkx2UndvdDl6TGw2Q2wvcUZqbDgKbElNcVFMY3VTNDd1d09EMmVGQ3BWd0JpRHg0anhCc2NjWkl6UmNnWmRCWXZVeUl5VHNBa1A1UUtvRTBlZmFHRwo0MUo5aHIrbHNUN3BUK2QwSHZ4aXBvTUZBcU5XbU1xVHJydTd2dzQzVHR1Tm4vSkxXVGd5R0FmR1FZZ2NhWW5yCnppdUFHcFA3WnNqOWU4bGpmK0ExVHh0NTFydm8rcGd6dkRhKzhBNXQwQ1NpWk15aERBOUJ2QlN2ZXdsT2NYYVEKcy8raityTEZDQnZHSGZ3WHIyMzlLVWNDM1FSL1Ywa2JTMWY4S3IyRXFtSUdETW1LUHBkdTk5MXptS3lBNTVmaApIallOaGxobkNQYU40TUZWUHVIdlBRSURBUUFCbzBJd1FEQU9CZ05WSFE4QkFmOEVCQU1DQXFRd0R3WURWUjBUCkFRSC9CQVV3QXdFQi96QWRCZ05WSFE0RUZnUVVlMXZvRkt4dkhsaXM5REtpcFNKNUxNWU9wNDR3RFFZSktvWkkKaHZjTkFRRUxCUUFEZ2dFQkFJN2krcEZ6QVlxczRFZWxER0lQNk1pUEtoV2o5RzNRSG10UHczMkh1UWJVa2dpRgo5cUVDWk80SDQxS1Yzeis5VUFDWGlEWnBqclB1MzNXbE5zcTNPcWZJbUgwZHVxWXJicXJIbFMwTEhEQ3RWTi9SCkJJa2dNdXprWU9rU0Z5SXNHYzlnbDJhN3BMNkxFb29sNFlCR2dLUHVMYlZCZ0Vsb2dSWXVJcDVpZ3dsY0JGNWcKczhXaEpmY1o1VjF6eVhyL01VQ2I5Rjh3ZEdKczJhTVB0ejFycFp0SnlibFBhN0JqZWtyaDVBMXVGYzd0NWp3cQpQbjhMNlR6emtiOEw5TzZnbFRNWnBsWHJNWE03elBQL1QrSXVtRlRBeUcxNDJEbk0xUk9CcGdFaGxwcHZyNEIzCnJNUzRmTFRuYlc3K0JYbXpGdXNEM3ZBSTFHSGt4UXZmU3c4WWhqVT0KLS0tLS1FTkQgQ0VSVElGSUNBVEUtLS0tLQo=\n  name: tbemdd9eb9ir1lefq4pe\ncontexts:\n- context:\n    cluster: tbemdd9eb9ir1lefq4pe\n    user: ncp-dynamic-token\n  name: tbemdd9eb9ir1lefq4pe\ncurrent-context: tbemdd9eb9ir1lefq4pe\nusers:\n- name: ncp-dynamic-token\n  user:\n    exec:\n      apiVersion: client.authentication.k8s.io/v1\n      interactiveMode: Never\n      command: sh\n      args:\n      - -c\n      - \". ~/.cb-spider/.spider-credential \u0026\u0026 curl -s -u \\\"$SPIDER_USERNAME:$SPIDER_PASSWORD\\\" \\\"http://0.0.0.0:1024/spider/cluster/tbemdd9eb9ir1lefq4pe/token?ConnectionName=ncp-kr\\\"\"\n"
    },
    "Addons": {
      "KeyValueList": null
    },
    "Status": "Active",
    "CreatedTime": "2026-12-15T08:57:27Z",
    "KeyValueList": [
      {
        "key": "Status",
        "value": "RUNNING"
      },
      {
        "key": "Uuid",
        "value": "3f7e319a-23ca-407c-a37d-044fc1920665"
      },
      {
        "key": "VpcNo",
        "value": "155658"
      },
      {
        "key": "Endpoint",
        "value": "https://3f7e319a-23ca-407c-a37d-044fc1920665.kr.vnks.ntruss.com"
      },
      {
        "key": "K8sVersion",
        "value": "1.34.3-nks.2"
      },
      {
        "key": "HypervisorCode",
        "value": "KVM"
      },
      {
        "key": "ClusterType",
        "value": "SVR.VNKS.STAND.C004.M016.G003"
      },
      {
        "key": "AcgName",
        "value": "nks-37804-2fw16i"
      },
      {
        "key": "AcgNo",
        "value": "432864"
      }
    ]
  }
}
```

</details>

