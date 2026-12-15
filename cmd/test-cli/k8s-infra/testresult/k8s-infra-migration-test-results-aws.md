# CM-Beetle K8s Infra Migration Test Results - AWS-Seoul

> [!NOTE]
> Full lifecycle against a real CSP: recommend -> validate -> migrate -> list -> get -> workload -> delete -> residual.

## Environment

- CSP / Region: aws / ap-northeast-2
- CM-Beetle URL: http://localhost:8056
- CM-Beetle Version: v0.6.6
- Git Commit: e0b85ce
- Namespace: mig01
- Test Date: 2026-12-15 17:09:17 KST
- Cluster ID: mig01-on-prem-k8s-cluster

## Test result for AWS

### Test Results Summary

| Test | Step (Endpoint / Description) | Status | Duration | Details |
|------|-------------------------------|--------|----------|----------|
| 1 | `POST /beetle/recommendation/k8sCluster` | ✅ **PASS** | 956ms | Pass |
| 2 | `POST /beetle/validation/ns/mig01/k8sCluster` | ✅ **PASS** | 147ms | Pass |
| 3 | `POST /beetle/migration/ns/mig01/k8sCluster` | ✅ **PASS** | 8m45.135s | Pass |
| 4 | `GET /beetle/migration/ns/mig01/k8sCluster?option=id` | ✅ **PASS** | 5ms | Pass |
| 5 | `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 1.745s | Pass |
| 6 | Workload Verification (Kubeconfig, K8s API, Nginx) | ✅ **PASS** | 3m23.059s | Pass |
| 7 | `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 9m7.385s | Pass |
| 8 | Residual Resource Check | ✅ **PASS** | 24ms | Pass |

**Overall Result**: 8/8 tests passed ✅

**Total Duration**: 21m18.456s

*Test executed on December 15, 2026 at 17:09:17 KST (2026-12-15 17:09:17 KST) using CM-Beetle automated test CLI*

---

## Step Details

### Step 1: `POST /beetle/recommendation/k8sCluster`

- **Duration**: 955ms
- **Status Code**: 200

- ℹ️  cluster: on-prem-k8s-cluster (version 1.34)
- ℹ️  node groups: 1
- ℹ️  node group[0] "workers1" spec=aws+ap-northeast-2+c5a.xlarge nodes=2

### Step 2: `POST /beetle/validation/ns/mig01/k8sCluster`

- **Duration**: 146ms
- **Status Code**: 200

- ✅ Target K8s infra model is valid for migration (0 issues)

### Step 3: `POST /beetle/migration/ns/mig01/k8sCluster`

- **Duration**: 8m45.135s
- **Status Code**: 202

- ℹ️  lineage: {SourceGroupId:sg-k8s-test SourceModelId:src-mdl-k8s-test PlanningModelId:plan-mdl-k8s-test TargetModelId:tgt-mdl-k8s-test}
- ℹ️  nameSeed: mig01
- ℹ️  async reqId: 1797322158444344115
- ℹ️  cluster id: mig01-on-prem-k8s-cluster
- ℹ️  elapsed: 8m45s
- ✅ status: Active

### Step 4: `GET /beetle/migration/ns/mig01/k8sCluster?option=id`

- **Duration**: 4ms
- **Status Code**: 200

- ✅ migrated cluster present in list (4 total)

### Step 5: `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 1.745s
- **Status Code**: 200

- ✅ status: Active
- ✅ node group count matches recommendation: 1
- ✅ node group "workers1" matches (spec=aws+ap-northeast-2+c5a.xlarge, nodes=2)
- ✅ version: 1.34 (recommended 1.34)
- ✅ label cm-migrated-at=2026-12-15T08:09:24Z
- ✅ label cm-source-group-id=sg-k8s-test
- ✅ label cm-source-model-id=src-mdl-k8s-test
- ✅ label cm-planning-model-id=plan-mdl-k8s-test
- ✅ label cm-target-model-id=tgt-mdl-k8s-test

### Step 6: Workload Verification (Kubeconfig, K8s API, Nginx)

- **Duration**: 3m23.058s

- ✅ kubeconfig obtained (server: https://12A95B4A6F7C41EC3DFF990F6703BA7A.yl4.ap-northeast-2.eks.amazonaws.com)
- ℹ️  auth method: exec credential plugin
- ✅ cluster token obtained from Tumblebug
- ✅ API server reachable (v1.34.13-eks-609cc31)
- ✅ 2 node(s) Ready, matching the recommendation
- ✅ nginx Deployment created
- ✅ nginx pod Running (attempt 1)
- ✅ LoadBalancer Service created
- ✅ LoadBalancer address assigned: ad4b7c070260a488aab3f2b7b9f30211-1654519474.ap-northeast-2.elb.amazonaws.com
- ✅ nginx served over the LoadBalancer at ad4b7c070260a488aab3f2b7b9f30211-1654519474.ap-northeast-2.elb.amazonaws.com (attempt 1)
- ✅ LoadBalancer Service removed
- ✅ nginx Deployment removed

### Step 7: `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 9m7.384s
- **Status Code**: 200

- ✅ deleted on attempt 1 (9m7s)

### Step 8: Residual Resource Check

- **Duration**: 23ms

- ℹ️  VNet mig01-k8s-vpc preserved (managed independently from cluster lifecycle)
- ℹ️  SecurityGroup mig01-k8s-sg preserved (managed independently from cluster lifecycle)
- ℹ️  SshKey mig01-k8s-sshkey preserved (managed independently from cluster lifecycle)

## Recommendation (input to migration)

<details>
  <summary> <ins>Click to see the recommendation</ins> </summary>

```json
{
  "status": "recommended",
  "description": "K8s cluster recommendation for aws ap-northeast-2 (source: v1.32.3 → target: v1.34)",
  "targetCloud": {
    "csp": "aws",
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
    "connectionName": "aws-ap-northeast-2",
    "cidrBlock": "10.0.0.0/22",
    "subnetInfoList": [
      {
        "name": "k8s-subnet-a",
        "ipv4_CIDR": "10.0.1.0/24",
        "zone": "ap-northeast-2a"
      },
      {
        "name": "k8s-subnet-b",
        "ipv4_CIDR": "10.0.2.0/24",
        "zone": "ap-northeast-2b"
      }
    ],
    "description": "VPC for migrated K8s cluster"
  },
  "targetSshKey": {
    "name": "k8s-sshkey",
    "connectionName": "aws-ap-northeast-2",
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
      "connectionName": "aws-ap-northeast-2",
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
    "connectionName": "aws-ap-northeast-2",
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
        "specId": "aws+ap-northeast-2+c5a.xlarge",
        "rootDiskType": "default",
        "rootDiskSize": 100,
        "sshKeyId": "",
        "onAutoScaling": "true",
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
  "id": "mig01-on-prem-k8s-cluster",
  "uid": "tbpiiba6enn5t6udromp",
  "name": "mig01-on-prem-k8s-cluster",
  "connectionName": "aws-ap-northeast-2",
  "connectionConfig": {
    "configName": "aws-ap-northeast-2",
    "providerName": "aws",
    "driverName": "aws-driver-v1.0.so",
    "credentialName": "aws",
    "credentialHolder": "admin",
    "regionZoneInfoName": "aws-ap-northeast-2",
    "regionZoneInfo": {
      "assignedRegion": "ap-northeast-2",
      "assignedZone": "ap-northeast-2a"
    },
    "regionDetail": {
      "regionId": "ap-northeast-2",
      "regionName": "ap-northeast-2",
      "description": "Asia Pacific (Seoul)",
      "location": {
        "display": "South Korea (Seoul)",
        "latitude": 37.36,
        "longitude": 126.78
      },
      "zones": [
        "ap-northeast-2a",
        "ap-northeast-2b",
        "ap-northeast-2c",
        "ap-northeast-2d"
      ]
    },
    "regionRepresentative": true,
    "verified": true
  },
  "description": "Migrated from on-premise K8s cluster (v1.32.3, 2 workers)",
  "systemMessage": "",
  "label": {
    "cm-migrated-at": "2026-12-15T08:09:24Z",
    "cm-planning-model-id": "plan-mdl-k8s-test",
    "cm-source-group-id": "sg-k8s-test",
    "cm-source-model-id": "src-mdl-k8s-test",
    "cm-target-model-id": "tgt-mdl-k8s-test",
    "sys.connectionName": "aws-ap-northeast-2",
    "sys.createdTime": "2026-12-15 08:09:27.933 +0000 UTC",
    "sys.cspResourceId": "tbpiiba6enn5t6udromp",
    "sys.cspResourceName": "tbpiiba6enn5t6udromp",
    "sys.description": "Migrated from on-premise K8s cluster (v1.32.3, 2 workers)",
    "sys.id": "mig01-on-prem-k8s-cluster",
    "sys.labelType": "k8s",
    "sys.manager": "cb-tumblebug",
    "sys.name": "mig01-on-prem-k8s-cluster",
    "sys.namespace": "mig01",
    "sys.uid": "tbpiiba6enn5t6udromp",
    "sys.version": "1.34"
  },
  "systemLabel": "",
  "version": "1.34",
  "network": {
    "vNetId": "mig01-k8s-vpc",
    "subnetIds": [
      "mig01-k8s-subnet-a",
      "mig01-k8s-subnet-b"
    ],
    "securityGroupIds": [
      "mig01-k8s-sg"
    ],
    "keyValueList": [
      {
        "key": "ClusterSecurityGroupId",
        "value": "sg-00b37fff6f4e89f8e"
      },
      {
        "key": "EndpointPrivateAccess",
        "value": "false"
      },
      {
        "key": "EndpointPublicAccess",
        "value": "true"
      },
      {
        "key": "PublicAccessCidrs",
        "value": "0.0.0.0/0"
      },
      {
        "key": "SecurityGroupIds",
        "value": "sg-05a098d4f9be76961"
      },
      {
        "key": "SubnetIds",
        "value": "subnet-0f867c2c2986f74cd; subnet-085426c86eed62347"
      },
      {
        "key": "VpcId",
        "value": "vpc-010fe0d96bca8c53a"
      }
    ]
  },
  "k8sNodeGroupList": [
    {
      "id": "workers1",
      "name": "workers1",
      "imageId": "default",
      "specId": "aws+ap-northeast-2+c5a.xlarge",
      "rootDiskType": "",
      "rootDiskSize": 100,
      "sshKeyId": "mig01-k8s-sshkey",
      "onAutoScaling": true,
      "desiredNodeSize": 2,
      "minNodeSize": 2,
      "maxNodeSize": 2,
      "status": "Active",
      "k8sNodes": [
        {
          "cspResourceName": "i-01970e02b9bcd02db",
          "cspResourceId": "i-01970e02b9bcd02db"
        },
        {
          "cspResourceName": "i-0a6e87409140b556a",
          "cspResourceId": "i-0a6e87409140b556a"
        }
      ],
      "keyValueList": [
        {
          "key": "IId",
          "value": "{NameId:workers1,SystemId:workers1}"
        },
        {
          "key": "ImageIID",
          "value": "{NameId:AL2023_x86_64_STANDARD,SystemId:AL2023_x86_64_STANDARD}"
        },
        {
          "key": "VMSpecName",
          "value": "c5a.xlarge"
        },
        {
          "key": "RootDiskSize",
          "value": "100"
        },
        {
          "key": "KeyPairIID",
          "value": "{NameId:,SystemId:tbck3gnnjrec2r0ric47}"
        },
        {
          "key": "OnAutoScaling",
          "value": "true"
        },
        {
          "key": "DesiredNodeSize",
          "value": "2"
        },
        {
          "key": "MinNodeSize",
          "value": "2"
        },
        {
          "key": "MaxNodeSize",
          "value": "2"
        },
        {
          "key": "Status",
          "value": "Active"
        },
        {
          "key": "Nodes",
          "value": "{NameId:,SystemId:i-01970e02b9bcd02db}; {NameId:,SystemId:i-0a6e87409140b556a}"
        },
        {
          "key": "KeyValueList",
          "value": "{Key:AmiType,Value:AL2023_x86_64_STANDARD}; {Key:CapacityType,Value:ON_DEMAND}; {Key:ClusterName,Value:tbpiiba6enn5t6udromp}; {Key:CreatedAt,Value:2026-12-15T08:15:30.58Z}; {Key:DiskSize,Value:100}; {Key:Health,Value:{Issues:[]}}; {Key:InstanceTypes,Value:c5a.xlarge}; {Key:ModifiedAt,Value:2026-12-15T08:17:08.676Z}; {Key:NodeRole,Value:arn:aws:iam::635484366616:role/cloud-barista-eks-nodegroup-role}; {Key:NodegroupArn,Value:arn:aws:eks:ap-northeast-2:635484366616:nodegroup/tbpiiba6enn5t6udromp/workers1/46d13c62-aa0c-846a-c366-3fdda5692321}; {Key:NodegroupName,Value:workers1}; {Key:ReleaseVersion,Value:1.34.13-20261210}; {Key:RemoteAccess,Value:{Ec2SshKey:tbck3gnnjrec2r0ric47,SourceSecurityGroups:[sg-05a098d4f9be76961]}}; {Key:Resources,Value:{AutoScalingGroups:[{Name:eks-workers1-46d13c62-aa0c-846a-c366-3fdda5692321}],RemoteAccessSecurityGroup:sg-0e53ea4d462a9c3dd}}; {Key:ScalingConfig,Value:{DesiredSize:2,MaxSize:2,MinSize:2}}; {Key:Status,Value:ACTIVE}; {Key:Subnets,Value:subnet-0f867c2c2986f74cd; subnet-085426c86eed62347}; {Key:Tags,Value:{key:nodegroup,value:workers1}}; {Key:UpdateConfig,Value:{MaxUnavailable:1,MaxUnavailablePercentage:null}}; {Key:Version,Value:1.34}"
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
          "NameId": "AL2023_x86_64_STANDARD",
          "SystemId": "AL2023_x86_64_STANDARD"
        },
        "VMSpecName": "c5a.xlarge",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tbck3gnnjrec2r0ric47",
          "SystemId": "tbck3gnnjrec2r0ric47"
        },
        "OnAutoScaling": true,
        "DesiredNodeSize": 2,
        "MinNodeSize": 2,
        "MaxNodeSize": 2,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "i-01970e02b9bcd02db",
            "SystemId": "i-01970e02b9bcd02db"
          },
          {
            "NameId": "i-0a6e87409140b556a",
            "SystemId": "i-0a6e87409140b556a"
          }
        ],
        "KeyValueList": [
          {
            "key": "IId",
            "value": "{NameId:workers1,SystemId:workers1}"
          },
          {
            "key": "ImageIID",
            "value": "{NameId:AL2023_x86_64_STANDARD,SystemId:AL2023_x86_64_STANDARD}"
          },
          {
            "key": "VMSpecName",
            "value": "c5a.xlarge"
          },
          {
            "key": "RootDiskSize",
            "value": "100"
          },
          {
            "key": "KeyPairIID",
            "value": "{NameId:,SystemId:tbck3gnnjrec2r0ric47}"
          },
          {
            "key": "OnAutoScaling",
            "value": "true"
          },
          {
            "key": "DesiredNodeSize",
            "value": "2"
          },
          {
            "key": "MinNodeSize",
            "value": "2"
          },
          {
            "key": "MaxNodeSize",
            "value": "2"
          },
          {
            "key": "Status",
            "value": "Active"
          },
          {
            "key": "Nodes",
            "value": "{NameId:,SystemId:i-01970e02b9bcd02db}; {NameId:,SystemId:i-0a6e87409140b556a}"
          },
          {
            "key": "KeyValueList",
            "value": "{Key:AmiType,Value:AL2023_x86_64_STANDARD}; {Key:CapacityType,Value:ON_DEMAND}; {Key:ClusterName,Value:tbpiiba6enn5t6udromp}; {Key:CreatedAt,Value:2026-12-15T08:15:30.58Z}; {Key:DiskSize,Value:100}; {Key:Health,Value:{Issues:[]}}; {Key:InstanceTypes,Value:c5a.xlarge}; {Key:ModifiedAt,Value:2026-12-15T08:17:08.676Z}; {Key:NodeRole,Value:arn:aws:iam::635484366616:role/cloud-barista-eks-nodegroup-role}; {Key:NodegroupArn,Value:arn:aws:eks:ap-northeast-2:635484366616:nodegroup/tbpiiba6enn5t6udromp/workers1/46d13c62-aa0c-846a-c366-3fdda5692321}; {Key:NodegroupName,Value:workers1}; {Key:ReleaseVersion,Value:1.34.13-20261210}; {Key:RemoteAccess,Value:{Ec2SshKey:tbck3gnnjrec2r0ric47,SourceSecurityGroups:[sg-05a098d4f9be76961]}}; {Key:Resources,Value:{AutoScalingGroups:[{Name:eks-workers1-46d13c62-aa0c-846a-c366-3fdda5692321}],RemoteAccessSecurityGroup:sg-0e53ea4d462a9c3dd}}; {Key:ScalingConfig,Value:{DesiredSize:2,MaxSize:2,MinSize:2}}; {Key:Status,Value:ACTIVE}; {Key:Subnets,Value:subnet-0f867c2c2986f74cd; subnet-085426c86eed62347}; {Key:Tags,Value:{key:nodegroup,value:workers1}}; {Key:UpdateConfig,Value:{MaxUnavailable:1,MaxUnavailablePercentage:null}}; {Key:Version,Value:1.34}"
          }
        ]
      }
    }
  ],
  "accessInfo": {
    "endpoint": "https://12A95B4A6F7C41EC3DFF990F6703BA7A.yl4.ap-northeast-2.eks.amazonaws.com",
    "kubeconfig": "apiVersion: v1\nkind: Config\nclusters:\n- cluster:\n    server: https://12A95B4A6F7C41EC3DFF990F6703BA7A.yl4.ap-northeast-2.eks.amazonaws.com\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURNakNDQWhxZ0F3SUJBZ0lSQVBlVDRGUDZyM1ZCcm9kbVlWTGVuaXd3RFFZSktvWklodmNOQVFFTEJRQXcKSnpFUU1BNEdBMVVFQ2hNSFFWZFRJRVZMVXpFVE1CRUdBMVVFQXhNS2EzVmlaWEp1WlhSbGN6QWVGdzB5TmpFeQpNVFV3T0RBNU16WmFGdzB6TVRFeU1UUXdPREE1TXpaYU1DY3hFREFPQmdOVkJBb1RCMEZYVXlCRlMxTXhFekFSCkJnTlZCQU1UQ210MVltVnlibVYwWlhNd2dnRWlNQTBHQ1NxR1NJYjNEUUVCQVFVQUE0SUJEd0F3Z2dFS0FvSUIKQVFDYzYxbEVha2hlY2NYTDdHbjFtUVdpUWRkRkZZeFB0OWNyWEFiYlR4MWl4NXVNVlM2ZDNCVmw0U2U3NkJLNwpwSGVhR2tRL0FxMVNSVzBTQlBINzhONzh3RE50MzZKZDF5azRQeGg5Q2ZZM2lqdkVyUWIxbUtsSFhrV1BQWFhKCnFRaUsxdURNN0NCb3VueGcyYjN2bjErb1hHYlExc1hManYxenpRNjBScjZGR014UEhyZ3g0UnNDbXlQMTlPZlYKUnpZM3RUVWM1bGJQNFUyV1BYL2pTNTluTjFKbVhWMDVxcHU0bEFlbzJCaEF4MzhxTmRMSjNqN2ZHK3ZZYUZ1Ywp4dXBkSFRCRHp6OFJ1cnhiTk9FRzJuY3RZQTRaaGVwMEp4WWptQm9NaHBzblMvZVFpMnRMNHJTT1lRU3h3QWcrCk9FYjNMU0JGSVVwZUFWc3FUQmZ1em10WkFnTUJBQUdqV1RCWE1BNEdBMVVkRHdFQi93UUVBd0lDcERBUEJnTlYKSFJNQkFmOEVCVEFEQVFIL01CMEdBMVVkRGdRV0JCUnl0ZkUwMWdCc0c4RzYzUVAvSVRacmQ0ZWcvVEFWQmdOVgpIUkVFRGpBTWdncHJkV0psY201bGRHVnpNQTBHQ1NxR1NJYjNEUUVCQ3dVQUE0SUJBUUFGK0wxcTVTdHk2UnR2CjVsb0RxQWxteksxVEZhSURWNUpqQjlkMCtDNDdJaENGQnR3V1J5S1dnNkdDdXU5alF2bkVsZ2tPTWFpbUszSkQKb1dHeXB0WTg3dUFPZk8vaWliTTBIV3A1QkV6cUJNaDJEZFZDWDNmc0FEU0NiWUlQWTdVcnR4cWlOQnIvTFhpbAovbGpyRFdqbEt0d3hBQTF2aFZTZFRSVkcrd20zMmxVeVBPbkNZZW1nUTY3ZU40VDYwUlZmSTBHdkczWGNwT2ZqCjYrREF0VEhYczRIbGJUVFRCWW05M0FnMEd0Wm5YYmJaVlZFbGtVRlZRZFp5OFZBa2JMVXgzam9GUEthMlNPNzYKWWFqNzFLeTQwak84ZHJJOFo4MjM3bHNDR3lGTGhCR1N3OTFFYi9MZWFPaUJBaXFHQWRZYXIvNTlqM3BXWVZXQwpQNVdqOHNreAotLS0tLUVORCBDRVJUSUZJQ0FURS0tLS0tCg==\n  name: tbpiiba6enn5t6udromp\ncontexts:\n- context:\n    cluster: tbpiiba6enn5t6udromp\n    user: aws-dynamic-token\n  name: tbpiiba6enn5t6udromp\ncurrent-context: tbpiiba6enn5t6udromp\nusers:\n- name: aws-dynamic-token\n  user:\n    exec:\n      apiVersion: client.authentication.k8s.io/v1\n      interactiveMode: Never\n      command: sh\n      args:\n      - -c\n      - \". ~/.cb-spider/.spider-credential \u0026\u0026 curl -s -u \\\"$SPIDER_USERNAME:$SPIDER_PASSWORD\\\" \\\"http://0.0.0.0:1024/spider/cluster/tbpiiba6enn5t6udromp/token?ConnectionName=aws-ap-northeast-2\\\"\"\n"
  },
  "addons": {
    "keyValueList": [
      {
        "key": "AddonArn",
        "value": "arn:aws:eks:ap-northeast-2:635484366616:addon/tbpiiba6enn5t6udromp/aws-ebs-csi-driver/c8d13c5f-f067-cd0a-bd8f-a50bf87589db"
      },
      {
        "key": "AddonName",
        "value": "aws-ebs-csi-driver"
      },
      {
        "key": "AddonVersion",
        "value": "v1.69.0-eksbuild.1"
      },
      {
        "key": "ClusterName",
        "value": "tbpiiba6enn5t6udromp"
      },
      {
        "key": "CreatedAt",
        "value": "2026-12-15T08:09:31.679Z"
      },
      {
        "key": "Health",
        "value": "{Issues:[{Code:InsufficientNumberOfReplicas,Message:The add-on is unhealthy because all deployments have all pods unscheduled no nodes available to schedule pods,ResourceIds:null}]}"
      },
      {
        "key": "ModifiedAt",
        "value": "2026-12-15T08:16:10.16Z"
      },
      {
        "key": "Status",
        "value": "DEGRADED"
      },
      {
        "key": "AddonArn",
        "value": "arn:aws:eks:ap-northeast-2:635484366616:addon/tbpiiba6enn5t6udromp/eks-pod-identity-agent/2ed13c5f-ee17-17d4-15e9-04cc838845ae"
      },
      {
        "key": "AddonName",
        "value": "eks-pod-identity-agent"
      },
      {
        "key": "AddonVersion",
        "value": "v1.4.1-eksbuild.3"
      },
      {
        "key": "ClusterName",
        "value": "tbpiiba6enn5t6udromp"
      },
      {
        "key": "CreatedAt",
        "value": "2026-12-15T08:09:29.503Z"
      },
      {
        "key": "Health",
        "value": "{Issues:[]}"
      },
      {
        "key": "ModifiedAt",
        "value": "2026-12-15T08:15:58.165Z"
      },
      {
        "key": "Status",
        "value": "ACTIVE"
      }
    ]
  },
  "status": "Active",
  "createdTime": "2026-12-15T08:09:27.933Z",
  "keyValueList": [
    {
      "key": "Arn",
      "value": "arn:aws:eks:ap-northeast-2:635484366616:cluster/tbpiiba6enn5t6udromp"
    },
    {
      "key": "CertificateAuthority",
      "value": "{Data:LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURNakNDQWhxZ0F3SUJBZ0lSQVBlVDRGUDZyM1ZCcm9kbVlWTGVuaXd3RFFZSktvWklodmNOQVFFTEJRQXcKSnpFUU1BNEdBMVVFQ2hNSFFWZFRJRVZMVXpFVE1CRUdBMVVFQXhNS2EzVmlaWEp1WlhSbGN6QWVGdzB5TmpFeQpNVFV3T0RBNU16WmFGdzB6TVRFeU1UUXdPREE1TXpaYU1DY3hFREFPQmdOVkJBb1RCMEZYVXlCRlMxTXhFekFSCkJnTlZCQU1UQ210MVltVnlibVYwWlhNd2dnRWlNQTBHQ1NxR1NJYjNEUUVCQVFVQUE0SUJEd0F3Z2dFS0FvSUIKQVFDYzYxbEVha2hlY2NYTDdHbjFtUVdpUWRkRkZZeFB0OWNyWEFiYlR4MWl4NXVNVlM2ZDNCVmw0U2U3NkJLNwpwSGVhR2tRL0FxMVNSVzBTQlBINzhONzh3RE50MzZKZDF5azRQeGg5Q2ZZM2lqdkVyUWIxbUtsSFhrV1BQWFhKCnFRaUsxdURNN0NCb3VueGcyYjN2bjErb1hHYlExc1hManYxenpRNjBScjZGR014UEhyZ3g0UnNDbXlQMTlPZlYKUnpZM3RUVWM1bGJQNFUyV1BYL2pTNTluTjFKbVhWMDVxcHU0bEFlbzJCaEF4MzhxTmRMSjNqN2ZHK3ZZYUZ1Ywp4dXBkSFRCRHp6OFJ1cnhiTk9FRzJuY3RZQTRaaGVwMEp4WWptQm9NaHBzblMvZVFpMnRMNHJTT1lRU3h3QWcrCk9FYjNMU0JGSVVwZUFWc3FUQmZ1em10WkFnTUJBQUdqV1RCWE1BNEdBMVVkRHdFQi93UUVBd0lDcERBUEJnTlYKSFJNQkFmOEVCVEFEQVFIL01CMEdBMVVkRGdRV0JCUnl0ZkUwMWdCc0c4RzYzUVAvSVRacmQ0ZWcvVEFWQmdOVgpIUkVFRGpBTWdncHJkV0psY201bGRHVnpNQTBHQ1NxR1NJYjNEUUVCQ3dVQUE0SUJBUUFGK0wxcTVTdHk2UnR2CjVsb0RxQWxteksxVEZhSURWNUpqQjlkMCtDNDdJaENGQnR3V1J5S1dnNkdDdXU5alF2bkVsZ2tPTWFpbUszSkQKb1dHeXB0WTg3dUFPZk8vaWliTTBIV3A1QkV6cUJNaDJEZFZDWDNmc0FEU0NiWUlQWTdVcnR4cWlOQnIvTFhpbAovbGpyRFdqbEt0d3hBQTF2aFZTZFRSVkcrd20zMmxVeVBPbkNZZW1nUTY3ZU40VDYwUlZmSTBHdkczWGNwT2ZqCjYrREF0VEhYczRIbGJUVFRCWW05M0FnMEd0Wm5YYmJaVlZFbGtVRlZRZFp5OFZBa2JMVXgzam9GUEthMlNPNzYKWWFqNzFLeTQwak84ZHJJOFo4MjM3bHNDR3lGTGhCR1N3OTFFYi9MZWFPaUJBaXFHQWRZYXIvNTlqM3BXWVZXQwpQNVdqOHNreAotLS0tLUVORCBDRVJUSUZJQ0FURS0tLS0tCg==}"
    },
    {
      "key": "CreatedAt",
      "value": "2026-12-15T08:09:27.933Z"
    },
    {
      "key": "Endpoint",
      "value": "https://12A95B4A6F7C41EC3DFF990F6703BA7A.yl4.ap-northeast-2.eks.amazonaws.com"
    },
    {
      "key": "Identity",
      "value": "{Oidc:{Issuer:https://oidc.eks.ap-northeast-2.amazonaws.com/id/12A95B4A6F7C41EC3DFF990F6703BA7A}}"
    },
    {
      "key": "KubernetesNetworkConfig",
      "value": "{ServiceIpv4Cidr:172.20.0.0/16}"
    },
    {
      "key": "Logging",
      "value": "{ClusterLogging:[{Enabled:false,Types:[api,audit,authenticator,controllerManager,scheduler]}]}"
    },
    {
      "key": "Name",
      "value": "tbpiiba6enn5t6udromp"
    },
    {
      "key": "PlatformVersion",
      "value": "eks.40"
    },
    {
      "key": "ResourcesVpcConfig",
      "value": "{ClusterSecurityGroupId:sg-00b37fff6f4e89f8e,EndpointPrivateAccess:false,EndpointPublicAccess:true,PublicAccessCidrs:[0.0.0.0/0],SecurityGroupIds:[sg-05a098d4f9be76961],SubnetIds:[subnet-0f867c2c2986f74cd,subnet-085426c86eed62347],VpcId:vpc-010fe0d96bca8c53a}"
    },
    {
      "key": "RoleArn",
      "value": "arn:aws:iam::635484366616:role/cloud-barista-eks-cluster-role"
    },
    {
      "key": "Status",
      "value": "ACTIVE"
    },
    {
      "key": "Tags",
      "value": "{Name:tbpiiba6enn5t6udromp}"
    },
    {
      "key": "Version",
      "value": "1.34"
    }
  ],
  "cspResourceName": "tbpiiba6enn5t6udromp",
  "cspResourceId": "tbpiiba6enn5t6udromp",
  "spiderViewK8sClusterDetail": {
    "IId": {
      "NameId": "tbpiiba6enn5t6udromp",
      "SystemId": "tbpiiba6enn5t6udromp"
    },
    "Version": "1.34",
    "Network": {
      "VpcIID": {
        "NameId": "tbgemh4eruee3refe0hj",
        "SystemId": "vpc-010fe0d96bca8c53a"
      },
      "SubnetIIDs": [
        {
          "NameId": "tbik985osb43b6q8nlo0",
          "SystemId": "subnet-0f867c2c2986f74cd"
        },
        {
          "NameId": "tbd6154m0bcjl0m8m1j7",
          "SystemId": "subnet-085426c86eed62347"
        }
      ],
      "SecurityGroupIIDs": [
        {
          "NameId": "tb6p133ds9mqlqr9j19r",
          "SystemId": "sg-05a098d4f9be76961"
        }
      ],
      "KeyValueList": [
        {
          "key": "ClusterSecurityGroupId",
          "value": "sg-00b37fff6f4e89f8e"
        },
        {
          "key": "EndpointPrivateAccess",
          "value": "false"
        },
        {
          "key": "EndpointPublicAccess",
          "value": "true"
        },
        {
          "key": "PublicAccessCidrs",
          "value": "0.0.0.0/0"
        },
        {
          "key": "SecurityGroupIds",
          "value": "sg-05a098d4f9be76961"
        },
        {
          "key": "SubnetIds",
          "value": "subnet-0f867c2c2986f74cd; subnet-085426c86eed62347"
        },
        {
          "key": "VpcId",
          "value": "vpc-010fe0d96bca8c53a"
        }
      ]
    },
    "NodeGroupList": [
      {
        "IId": {
          "NameId": "workers1",
          "SystemId": "workers1"
        },
        "ImageIID": {
          "NameId": "AL2023_x86_64_STANDARD",
          "SystemId": "AL2023_x86_64_STANDARD"
        },
        "VMSpecName": "c5a.xlarge",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tbck3gnnjrec2r0ric47",
          "SystemId": "tbck3gnnjrec2r0ric47"
        },
        "OnAutoScaling": true,
        "DesiredNodeSize": 2,
        "MinNodeSize": 2,
        "MaxNodeSize": 2,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "i-01970e02b9bcd02db",
            "SystemId": "i-01970e02b9bcd02db"
          },
          {
            "NameId": "i-0a6e87409140b556a",
            "SystemId": "i-0a6e87409140b556a"
          }
        ],
        "KeyValueList": [
          {
            "key": "IId",
            "value": "{NameId:workers1,SystemId:workers1}"
          },
          {
            "key": "ImageIID",
            "value": "{NameId:AL2023_x86_64_STANDARD,SystemId:AL2023_x86_64_STANDARD}"
          },
          {
            "key": "VMSpecName",
            "value": "c5a.xlarge"
          },
          {
            "key": "RootDiskSize",
            "value": "100"
          },
          {
            "key": "KeyPairIID",
            "value": "{NameId:,SystemId:tbck3gnnjrec2r0ric47}"
          },
          {
            "key": "OnAutoScaling",
            "value": "true"
          },
          {
            "key": "DesiredNodeSize",
            "value": "2"
          },
          {
            "key": "MinNodeSize",
            "value": "2"
          },
          {
            "key": "MaxNodeSize",
            "value": "2"
          },
          {
            "key": "Status",
            "value": "Active"
          },
          {
            "key": "Nodes",
            "value": "{NameId:,SystemId:i-01970e02b9bcd02db}; {NameId:,SystemId:i-0a6e87409140b556a}"
          },
          {
            "key": "KeyValueList",
            "value": "{Key:AmiType,Value:AL2023_x86_64_STANDARD}; {Key:CapacityType,Value:ON_DEMAND}; {Key:ClusterName,Value:tbpiiba6enn5t6udromp}; {Key:CreatedAt,Value:2026-12-15T08:15:30.58Z}; {Key:DiskSize,Value:100}; {Key:Health,Value:{Issues:[]}}; {Key:InstanceTypes,Value:c5a.xlarge}; {Key:ModifiedAt,Value:2026-12-15T08:17:08.676Z}; {Key:NodeRole,Value:arn:aws:iam::635484366616:role/cloud-barista-eks-nodegroup-role}; {Key:NodegroupArn,Value:arn:aws:eks:ap-northeast-2:635484366616:nodegroup/tbpiiba6enn5t6udromp/workers1/46d13c62-aa0c-846a-c366-3fdda5692321}; {Key:NodegroupName,Value:workers1}; {Key:ReleaseVersion,Value:1.34.13-20261210}; {Key:RemoteAccess,Value:{Ec2SshKey:tbck3gnnjrec2r0ric47,SourceSecurityGroups:[sg-05a098d4f9be76961]}}; {Key:Resources,Value:{AutoScalingGroups:[{Name:eks-workers1-46d13c62-aa0c-846a-c366-3fdda5692321}],RemoteAccessSecurityGroup:sg-0e53ea4d462a9c3dd}}; {Key:ScalingConfig,Value:{DesiredSize:2,MaxSize:2,MinSize:2}}; {Key:Status,Value:ACTIVE}; {Key:Subnets,Value:subnet-0f867c2c2986f74cd; subnet-085426c86eed62347}; {Key:Tags,Value:{key:nodegroup,value:workers1}}; {Key:UpdateConfig,Value:{MaxUnavailable:1,MaxUnavailablePercentage:null}}; {Key:Version,Value:1.34}"
          }
        ]
      }
    ],
    "AccessInfo": {
      "Endpoint": "https://12A95B4A6F7C41EC3DFF990F6703BA7A.yl4.ap-northeast-2.eks.amazonaws.com",
      "Kubeconfig": "apiVersion: v1\nkind: Config\nclusters:\n- cluster:\n    server: https://12A95B4A6F7C41EC3DFF990F6703BA7A.yl4.ap-northeast-2.eks.amazonaws.com\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURNakNDQWhxZ0F3SUJBZ0lSQVBlVDRGUDZyM1ZCcm9kbVlWTGVuaXd3RFFZSktvWklodmNOQVFFTEJRQXcKSnpFUU1BNEdBMVVFQ2hNSFFWZFRJRVZMVXpFVE1CRUdBMVVFQXhNS2EzVmlaWEp1WlhSbGN6QWVGdzB5TmpFeQpNVFV3T0RBNU16WmFGdzB6TVRFeU1UUXdPREE1TXpaYU1DY3hFREFPQmdOVkJBb1RCMEZYVXlCRlMxTXhFekFSCkJnTlZCQU1UQ210MVltVnlibVYwWlhNd2dnRWlNQTBHQ1NxR1NJYjNEUUVCQVFVQUE0SUJEd0F3Z2dFS0FvSUIKQVFDYzYxbEVha2hlY2NYTDdHbjFtUVdpUWRkRkZZeFB0OWNyWEFiYlR4MWl4NXVNVlM2ZDNCVmw0U2U3NkJLNwpwSGVhR2tRL0FxMVNSVzBTQlBINzhONzh3RE50MzZKZDF5azRQeGg5Q2ZZM2lqdkVyUWIxbUtsSFhrV1BQWFhKCnFRaUsxdURNN0NCb3VueGcyYjN2bjErb1hHYlExc1hManYxenpRNjBScjZGR014UEhyZ3g0UnNDbXlQMTlPZlYKUnpZM3RUVWM1bGJQNFUyV1BYL2pTNTluTjFKbVhWMDVxcHU0bEFlbzJCaEF4MzhxTmRMSjNqN2ZHK3ZZYUZ1Ywp4dXBkSFRCRHp6OFJ1cnhiTk9FRzJuY3RZQTRaaGVwMEp4WWptQm9NaHBzblMvZVFpMnRMNHJTT1lRU3h3QWcrCk9FYjNMU0JGSVVwZUFWc3FUQmZ1em10WkFnTUJBQUdqV1RCWE1BNEdBMVVkRHdFQi93UUVBd0lDcERBUEJnTlYKSFJNQkFmOEVCVEFEQVFIL01CMEdBMVVkRGdRV0JCUnl0ZkUwMWdCc0c4RzYzUVAvSVRacmQ0ZWcvVEFWQmdOVgpIUkVFRGpBTWdncHJkV0psY201bGRHVnpNQTBHQ1NxR1NJYjNEUUVCQ3dVQUE0SUJBUUFGK0wxcTVTdHk2UnR2CjVsb0RxQWxteksxVEZhSURWNUpqQjlkMCtDNDdJaENGQnR3V1J5S1dnNkdDdXU5alF2bkVsZ2tPTWFpbUszSkQKb1dHeXB0WTg3dUFPZk8vaWliTTBIV3A1QkV6cUJNaDJEZFZDWDNmc0FEU0NiWUlQWTdVcnR4cWlOQnIvTFhpbAovbGpyRFdqbEt0d3hBQTF2aFZTZFRSVkcrd20zMmxVeVBPbkNZZW1nUTY3ZU40VDYwUlZmSTBHdkczWGNwT2ZqCjYrREF0VEhYczRIbGJUVFRCWW05M0FnMEd0Wm5YYmJaVlZFbGtVRlZRZFp5OFZBa2JMVXgzam9GUEthMlNPNzYKWWFqNzFLeTQwak84ZHJJOFo4MjM3bHNDR3lGTGhCR1N3OTFFYi9MZWFPaUJBaXFHQWRZYXIvNTlqM3BXWVZXQwpQNVdqOHNreAotLS0tLUVORCBDRVJUSUZJQ0FURS0tLS0tCg==\n  name: tbpiiba6enn5t6udromp\ncontexts:\n- context:\n    cluster: tbpiiba6enn5t6udromp\n    user: aws-dynamic-token\n  name: tbpiiba6enn5t6udromp\ncurrent-context: tbpiiba6enn5t6udromp\nusers:\n- name: aws-dynamic-token\n  user:\n    exec:\n      apiVersion: client.authentication.k8s.io/v1\n      interactiveMode: Never\n      command: sh\n      args:\n      - -c\n      - \". ~/.cb-spider/.spider-credential \u0026\u0026 curl -s -u \\\"$SPIDER_USERNAME:$SPIDER_PASSWORD\\\" \\\"http://0.0.0.0:1024/spider/cluster/tbpiiba6enn5t6udromp/token?ConnectionName=aws-ap-northeast-2\\\"\"\n"
    },
    "Addons": {
      "KeyValueList": [
        {
          "key": "AddonArn",
          "value": "arn:aws:eks:ap-northeast-2:635484366616:addon/tbpiiba6enn5t6udromp/aws-ebs-csi-driver/c8d13c5f-f067-cd0a-bd8f-a50bf87589db"
        },
        {
          "key": "AddonName",
          "value": "aws-ebs-csi-driver"
        },
        {
          "key": "AddonVersion",
          "value": "v1.69.0-eksbuild.1"
        },
        {
          "key": "ClusterName",
          "value": "tbpiiba6enn5t6udromp"
        },
        {
          "key": "CreatedAt",
          "value": "2026-12-15T08:09:31.679Z"
        },
        {
          "key": "Health",
          "value": "{Issues:[{Code:InsufficientNumberOfReplicas,Message:The add-on is unhealthy because all deployments have all pods unscheduled no nodes available to schedule pods,ResourceIds:null}]}"
        },
        {
          "key": "ModifiedAt",
          "value": "2026-12-15T08:16:10.16Z"
        },
        {
          "key": "Status",
          "value": "DEGRADED"
        },
        {
          "key": "AddonArn",
          "value": "arn:aws:eks:ap-northeast-2:635484366616:addon/tbpiiba6enn5t6udromp/eks-pod-identity-agent/2ed13c5f-ee17-17d4-15e9-04cc838845ae"
        },
        {
          "key": "AddonName",
          "value": "eks-pod-identity-agent"
        },
        {
          "key": "AddonVersion",
          "value": "v1.4.1-eksbuild.3"
        },
        {
          "key": "ClusterName",
          "value": "tbpiiba6enn5t6udromp"
        },
        {
          "key": "CreatedAt",
          "value": "2026-12-15T08:09:29.503Z"
        },
        {
          "key": "Health",
          "value": "{Issues:[]}"
        },
        {
          "key": "ModifiedAt",
          "value": "2026-12-15T08:15:58.165Z"
        },
        {
          "key": "Status",
          "value": "ACTIVE"
        }
      ]
    },
    "Status": "Active",
    "CreatedTime": "2026-12-15T08:09:27.933Z",
    "KeyValueList": [
      {
        "key": "Arn",
        "value": "arn:aws:eks:ap-northeast-2:635484366616:cluster/tbpiiba6enn5t6udromp"
      },
      {
        "key": "CertificateAuthority",
        "value": "{Data:LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSURNakNDQWhxZ0F3SUJBZ0lSQVBlVDRGUDZyM1ZCcm9kbVlWTGVuaXd3RFFZSktvWklodmNOQVFFTEJRQXcKSnpFUU1BNEdBMVVFQ2hNSFFWZFRJRVZMVXpFVE1CRUdBMVVFQXhNS2EzVmlaWEp1WlhSbGN6QWVGdzB5TmpFeQpNVFV3T0RBNU16WmFGdzB6TVRFeU1UUXdPREE1TXpaYU1DY3hFREFPQmdOVkJBb1RCMEZYVXlCRlMxTXhFekFSCkJnTlZCQU1UQ210MVltVnlibVYwWlhNd2dnRWlNQTBHQ1NxR1NJYjNEUUVCQVFVQUE0SUJEd0F3Z2dFS0FvSUIKQVFDYzYxbEVha2hlY2NYTDdHbjFtUVdpUWRkRkZZeFB0OWNyWEFiYlR4MWl4NXVNVlM2ZDNCVmw0U2U3NkJLNwpwSGVhR2tRL0FxMVNSVzBTQlBINzhONzh3RE50MzZKZDF5azRQeGg5Q2ZZM2lqdkVyUWIxbUtsSFhrV1BQWFhKCnFRaUsxdURNN0NCb3VueGcyYjN2bjErb1hHYlExc1hManYxenpRNjBScjZGR014UEhyZ3g0UnNDbXlQMTlPZlYKUnpZM3RUVWM1bGJQNFUyV1BYL2pTNTluTjFKbVhWMDVxcHU0bEFlbzJCaEF4MzhxTmRMSjNqN2ZHK3ZZYUZ1Ywp4dXBkSFRCRHp6OFJ1cnhiTk9FRzJuY3RZQTRaaGVwMEp4WWptQm9NaHBzblMvZVFpMnRMNHJTT1lRU3h3QWcrCk9FYjNMU0JGSVVwZUFWc3FUQmZ1em10WkFnTUJBQUdqV1RCWE1BNEdBMVVkRHdFQi93UUVBd0lDcERBUEJnTlYKSFJNQkFmOEVCVEFEQVFIL01CMEdBMVVkRGdRV0JCUnl0ZkUwMWdCc0c4RzYzUVAvSVRacmQ0ZWcvVEFWQmdOVgpIUkVFRGpBTWdncHJkV0psY201bGRHVnpNQTBHQ1NxR1NJYjNEUUVCQ3dVQUE0SUJBUUFGK0wxcTVTdHk2UnR2CjVsb0RxQWxteksxVEZhSURWNUpqQjlkMCtDNDdJaENGQnR3V1J5S1dnNkdDdXU5alF2bkVsZ2tPTWFpbUszSkQKb1dHeXB0WTg3dUFPZk8vaWliTTBIV3A1QkV6cUJNaDJEZFZDWDNmc0FEU0NiWUlQWTdVcnR4cWlOQnIvTFhpbAovbGpyRFdqbEt0d3hBQTF2aFZTZFRSVkcrd20zMmxVeVBPbkNZZW1nUTY3ZU40VDYwUlZmSTBHdkczWGNwT2ZqCjYrREF0VEhYczRIbGJUVFRCWW05M0FnMEd0Wm5YYmJaVlZFbGtVRlZRZFp5OFZBa2JMVXgzam9GUEthMlNPNzYKWWFqNzFLeTQwak84ZHJJOFo4MjM3bHNDR3lGTGhCR1N3OTFFYi9MZWFPaUJBaXFHQWRZYXIvNTlqM3BXWVZXQwpQNVdqOHNreAotLS0tLUVORCBDRVJUSUZJQ0FURS0tLS0tCg==}"
      },
      {
        "key": "CreatedAt",
        "value": "2026-12-15T08:09:27.933Z"
      },
      {
        "key": "Endpoint",
        "value": "https://12A95B4A6F7C41EC3DFF990F6703BA7A.yl4.ap-northeast-2.eks.amazonaws.com"
      },
      {
        "key": "Identity",
        "value": "{Oidc:{Issuer:https://oidc.eks.ap-northeast-2.amazonaws.com/id/12A95B4A6F7C41EC3DFF990F6703BA7A}}"
      },
      {
        "key": "KubernetesNetworkConfig",
        "value": "{ServiceIpv4Cidr:172.20.0.0/16}"
      },
      {
        "key": "Logging",
        "value": "{ClusterLogging:[{Enabled:false,Types:[api,audit,authenticator,controllerManager,scheduler]}]}"
      },
      {
        "key": "Name",
        "value": "tbpiiba6enn5t6udromp"
      },
      {
        "key": "PlatformVersion",
        "value": "eks.40"
      },
      {
        "key": "ResourcesVpcConfig",
        "value": "{ClusterSecurityGroupId:sg-00b37fff6f4e89f8e,EndpointPrivateAccess:false,EndpointPublicAccess:true,PublicAccessCidrs:[0.0.0.0/0],SecurityGroupIds:[sg-05a098d4f9be76961],SubnetIds:[subnet-0f867c2c2986f74cd,subnet-085426c86eed62347],VpcId:vpc-010fe0d96bca8c53a}"
      },
      {
        "key": "RoleArn",
        "value": "arn:aws:iam::635484366616:role/cloud-barista-eks-cluster-role"
      },
      {
        "key": "Status",
        "value": "ACTIVE"
      },
      {
        "key": "Tags",
        "value": "{Name:tbpiiba6enn5t6udromp}"
      },
      {
        "key": "Version",
        "value": "1.34"
      }
    ]
  }
}
```

</details>

