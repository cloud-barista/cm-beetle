# CM-Beetle K8s Infra Migration Test Results - Azure-Busan

> [!NOTE]
> Full lifecycle against a real CSP: recommend -> validate -> migrate -> list -> get -> workload -> delete -> residual.

## Environment

- CSP / Region: azure / koreasouth
- CM-Beetle URL: http://localhost:8056
- CM-Beetle Version: v0.6.6
- Git Commit: e0b85ce
- Namespace: mig01
- Test Date: 2026-12-15 17:09:32 KST
- Cluster ID: mig02-on-prem-k8s-cluster

## Test result for AZURE

### Test Results Summary

| Test | Step (Endpoint / Description) | Status | Duration | Details |
|------|-------------------------------|--------|----------|----------|
| 1 | `POST /beetle/recommendation/k8sCluster` | ✅ **PASS** | 3.848s | Pass |
| 2 | `POST /beetle/validation/ns/mig01/k8sCluster` | ✅ **PASS** | 122ms | Pass |
| 3 | `POST /beetle/migration/ns/mig01/k8sCluster` | ✅ **PASS** | 4m45.068s | Pass |
| 4 | `GET /beetle/migration/ns/mig01/k8sCluster?option=id` | ✅ **PASS** | 4ms | Pass |
| 5 | `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 3.225s | Pass |
| 6 | Workload Verification (Kubeconfig, K8s API, Nginx) | ✅ **PASS** | 24.365s | Pass |
| 7 | `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}` | ✅ **PASS** | 4m22.854s | Pass |
| 8 | Residual Resource Check | ✅ **PASS** | 19ms | Pass |

**Overall Result**: 8/8 tests passed ✅

**Total Duration**: 9m39.506s

*Test executed on December 15, 2026 at 17:09:32 KST (2026-12-15 17:09:32 KST) using CM-Beetle automated test CLI*

---

## Step Details

### Step 1: `POST /beetle/recommendation/k8sCluster`

- **Duration**: 3.848s
- **Status Code**: 200

- ℹ️  cluster: on-prem-k8s-cluster (version 1.35.8)
- ℹ️  node groups: 1
- ℹ️  node group[0] "workers1" spec=azure+koreasouth+standard_b4als_v2 nodes=2

### Step 2: `POST /beetle/validation/ns/mig01/k8sCluster`

- **Duration**: 121ms
- **Status Code**: 200

- ✅ Target K8s infra model is valid for migration (0 issues)

### Step 3: `POST /beetle/migration/ns/mig01/k8sCluster`

- **Duration**: 4m45.067s
- **Status Code**: 202

- ℹ️  lineage: {SourceGroupId:sg-k8s-test SourceModelId:src-mdl-k8s-test PlanningModelId:plan-mdl-k8s-test TargetModelId:tgt-mdl-k8s-test}
- ℹ️  nameSeed: mig02
- ℹ️  async reqId: 1797322176320366240
- ℹ️  cluster id: mig02-on-prem-k8s-cluster
- ℹ️  elapsed: 4m45s
- ✅ status: Active

### Step 4: `GET /beetle/migration/ns/mig01/k8sCluster?option=id`

- **Duration**: 3ms
- **Status Code**: 200

- ✅ migrated cluster present in list (4 total)

### Step 5: `GET /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 3.225s
- **Status Code**: 200

- ✅ status: Active
- ✅ node group count matches recommendation: 1
- ✅ node group "workers1" matches (spec=azure+koreasouth+standard_b4als_v2, nodes=2)
- ✅ version: 1.35.8 (recommended 1.35.8)
- ✅ label cm-migrated-at=2026-12-15T08:10:02Z
- ✅ label cm-source-group-id=sg-k8s-test
- ✅ label cm-source-model-id=src-mdl-k8s-test
- ✅ label cm-planning-model-id=plan-mdl-k8s-test
- ✅ label cm-target-model-id=tgt-mdl-k8s-test

### Step 6: Workload Verification (Kubeconfig, K8s API, Nginx)

- **Duration**: 24.364s

- ✅ kubeconfig obtained (server: https://dns-1797322212549300039-23nzgiud.hcp.koreasouth.azmk8s.io:443)
- ℹ️  auth method: static token in kubeconfig
- ✅ API server reachable (v1.35.8)
- ✅ 2 node(s) Ready, matching the recommendation
- ✅ nginx Deployment created
- ✅ nginx pod Running (attempt 1)
- ✅ LoadBalancer Service created
- ✅ LoadBalancer address assigned: 20.214.25.28
- ✅ nginx served over the LoadBalancer at 20.214.25.28 (attempt 1)
- ✅ LoadBalancer Service removed
- ✅ nginx Deployment removed

### Step 7: `DELETE /beetle/migration/ns/mig01/k8sCluster/{{clusterId}}`

- **Duration**: 4m22.853s
- **Status Code**: 200

- ✅ deleted on attempt 1 (4m22s)

### Step 8: Residual Resource Check

- **Duration**: 19ms

- ℹ️  VNet mig02-k8s-vpc preserved (managed independently from cluster lifecycle)
- ℹ️  SecurityGroup mig02-k8s-sg preserved (managed independently from cluster lifecycle)
- ℹ️  SshKey mig02-k8s-sshkey preserved (managed independently from cluster lifecycle)

## Recommendation (input to migration)

<details>
  <summary> <ins>Click to see the recommendation</ins> </summary>

```json
{
  "status": "recommended",
  "description": "K8s cluster recommendation for azure koreasouth (source: v1.32.3 → target: v1.35.8)",
  "targetCloud": {
    "csp": "azure",
    "region": "koreasouth"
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
    "connectionName": "azure-koreasouth",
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
    "connectionName": "azure-koreasouth",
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
      "connectionName": "azure-koreasouth",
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
    "connectionName": "azure-koreasouth",
    "description": "Migrated from on-premise K8s cluster (v1.32.3, 2 workers)",
    "name": "on-prem-k8s-cluster",
    "version": "1.35.8",
    "vNetId": "",
    "subnetIds": null,
    "securityGroupIds": null,
    "k8sNodeGroupList": [
      {
        "name": "workers1",
        "imageId": "default",
        "specId": "azure+koreasouth+standard_b4als_v2",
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
  "id": "mig02-on-prem-k8s-cluster",
  "uid": "tb8rdrn4mm9kh8ikttdb",
  "name": "mig02-on-prem-k8s-cluster",
  "connectionName": "azure-koreasouth",
  "connectionConfig": {
    "configName": "azure-koreasouth",
    "providerName": "azure",
    "driverName": "azure-driver-v1.0.so",
    "credentialName": "azure",
    "credentialHolder": "admin",
    "regionZoneInfoName": "azure-koreasouth",
    "regionZoneInfo": {
      "assignedRegion": "koreasouth",
      "assignedZone": ""
    },
    "regionDetail": {
      "regionId": "koreasouth",
      "regionName": "koreasouth",
      "description": "Korea South",
      "location": {
        "display": "Korea South",
        "latitude": 35.1796,
        "longitude": 129.0756
      },
      "zones": []
    },
    "regionRepresentative": true,
    "verified": true
  },
  "description": "Migrated from on-premise K8s cluster (v1.32.3, 2 workers)",
  "systemMessage": "",
  "label": {
    "cm-migrated-at": "2026-12-15T08:10:02Z",
    "cm-planning-model-id": "plan-mdl-k8s-test",
    "cm-source-group-id": "sg-k8s-test",
    "cm-source-model-id": "src-mdl-k8s-test",
    "cm-target-model-id": "tgt-mdl-k8s-test",
    "sys.connectionName": "azure-koreasouth",
    "sys.createdTime": "2026-12-15 08:10:04 +0000 UTC",
    "sys.cspResourceId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourcegroups/koreasouth/providers/Microsoft.ContainerService/managedClusters/tb8rdrn4mm9kh8ikttdb",
    "sys.cspResourceName": "tb8rdrn4mm9kh8ikttdb",
    "sys.description": "Migrated from on-premise K8s cluster (v1.32.3, 2 workers)",
    "sys.id": "mig02-on-prem-k8s-cluster",
    "sys.labelType": "k8s",
    "sys.manager": "cb-tumblebug",
    "sys.name": "mig02-on-prem-k8s-cluster",
    "sys.namespace": "mig01",
    "sys.uid": "tb8rdrn4mm9kh8ikttdb",
    "sys.version": "1.35.8"
  },
  "systemLabel": "",
  "version": "1.35.8",
  "network": {
    "vNetId": "mig02-k8s-vpc",
    "subnetIds": [
      "mig02-k8s-subnet-a"
    ],
    "securityGroupIds": [
      "mig02-k8s-sg"
    ],
    "keyValueList": null
  },
  "k8sNodeGroupList": [
    {
      "id": "workers1",
      "name": "workers1",
      "imageId": "default",
      "specId": "azure+koreasouth+standard_b4als_v2",
      "rootDiskType": "PremiumSSD",
      "rootDiskSize": 100,
      "sshKeyId": "mig02-k8s-sshkey",
      "onAutoScaling": false,
      "desiredNodeSize": 2,
      "minNodeSize": 0,
      "maxNodeSize": 0,
      "status": "Active",
      "k8sNodes": [
        {
          "cspResourceName": "aks-workers1-23097612-vmss_0",
          "cspResourceId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth/providers/Microsoft.Compute/virtualMachineScaleSets/aks-workers1-23097612-vmss/virtualMachines/0"
        },
        {
          "cspResourceName": "aks-workers1-23097612-vmss_1",
          "cspResourceId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth/providers/Microsoft.Compute/virtualMachineScaleSets/aks-workers1-23097612-vmss/virtualMachines/1"
        }
      ],
      "keyValueList": null,
      "cspResourceName": "workers1",
      "cspResourceId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourcegroups/koreasouth/providers/Microsoft.ContainerService/managedClusters/tb8rdrn4mm9kh8ikttdb/agentPools/workers1",
      "spiderViewK8sNodeGroupDetail": {
        "IId": {
          "NameId": "workers1",
          "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourcegroups/koreasouth/providers/Microsoft.ContainerService/managedClusters/tb8rdrn4mm9kh8ikttdb/agentPools/workers1"
        },
        "ImageIID": {
          "NameId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/AKS-Ubuntu/providers/Microsoft.Compute/galleries/AKSUbuntu/images/2404gen2containerd/versions/202611.27.0",
          "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/AKS-Ubuntu/providers/Microsoft.Compute/galleries/AKSUbuntu/images/2404gen2containerd/versions/202611.27.0"
        },
        "VMSpecName": "Standard_B4als_v2",
        "RootDiskType": "PremiumSSD",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tbif8ur7nenflge4bos2",
          "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/koreasouth/providers/Microsoft.Compute/sshPublicKeys/tbif8ur7nenflge4bos2"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 0,
        "MaxNodeSize": 0,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "aks-workers1-23097612-vmss_0",
            "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth/providers/Microsoft.Compute/virtualMachineScaleSets/aks-workers1-23097612-vmss/virtualMachines/0"
          },
          {
            "NameId": "aks-workers1-23097612-vmss_1",
            "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth/providers/Microsoft.Compute/virtualMachineScaleSets/aks-workers1-23097612-vmss/virtualMachines/1"
          }
        ]
      }
    }
  ],
  "accessInfo": {
    "endpoint": "https://dns-1797322212549300039-23nzgiud.hcp.koreasouth.azmk8s.io:443",
    "kubeconfig": "apiVersion: v1\nclusters:\n- cluster:\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUU2VENDQXRHZ0F3SUJBZ0lSQU1pVmhqY2xXNVNOeW1IV3VRaE9vWW93RFFZSktvWklodmNOQVFFTEJRQXcKRFRFTE1Ba0dBMVVFQXhNQ1kyRXdJQmNOTWpZeE1qRTFNRGd3TURNNFdoZ1BNakExTmpFeU1UVXdPREV3TXpoYQpNQTB4Q3pBSkJnTlZCQU1UQW1OaE1JSUNJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBZzhBTUlJQ0NnS0NBZ0VBCjBYcVZweGw3V2N5MDFldzM3Q3FiN3E3NHFtUk04TU85Y2xLR3dkb0FCbisvVCtnNk83bTNMR1pqOWU2S243SlYKUXBQdURzZFFkbnFzSm5VOGEvMU5lZGhLOVA2NXlCNklWamFQdGNrN1p5UmpkQ1R1L1VvbWN3ZzhVVVFUdEtQRApxYkNOWVhOUTFEZEJPUGRDSGRQMjcydnEzMk5EVXZvZ1RnaEVUNDQ4TWF3d3ljTjk1MUlNNmxuR2diYXJlMWVaClF6NEdidG51YzV3SGJRMHJXZ2NQM2RPUjVCMkxvSzFnZTVLWVhPYStPMEtrU2xnU3lhc3E3am1hbUlUZTFCeUwKN096NVMyN1BxWWVueWk2MnJHdmlTOE9xbmpPOUxlYTErZXFtSWpTL2hvajE0YWVXaXhMcWs0VTVsQktyYlRpcQpYUmJ5eDJlcGNONDBpZ1AyU3pjSlRWQVgrTkVva01jM1FsV1U3Qmhta3JwclJWUllENXFjZlJGWHFwUXJIQmNMCnQ5Q05WdEQ2c1N3aXdXdExqd3E1S2JGOVhaTmg3TUtJTnBjKzdRVHE5dXZLSmlJZDZSTWxGMzh0b1dIU2NMMEUKaFJxL04vZ1dOdkRtZW91T3VlODluQ3cvMW04L0c0QmMxcFdWQzlzQ3d1eURRQmtDbXJZRTVzdGZwZlhPSURLZwpUNnNzamtKMW1uSHhFZFhuM0RUWTQzOHQwbEdlZUtvQ0NxSE93Qkg2eHVSRXpMQjlUZ0k0Q1BvZDd0Z1VmUXk3CnFNbGh6cGxRZXNJcGpYVThQRTlIRWQxRUJWMmx0QkY3anVaVmtQM2xOK29hVVNmeHlvQWJsNXV3ODRGZ2llMmsKU1JCdGpVQndFV2VHV2xWQm8yUVBxSm94QjdBUkVvaGxkekpMalo3NXlMOENBd0VBQWFOQ01FQXdEZ1lEVlIwUApBUUgvQkFRREFnS2tNQThHQTFVZEV3RUIvd1FGTUFNQkFmOHdIUVlEVlIwT0JCWUVGTi9tZG1MUWdOZnVKYjB1CmxFRmhQV0QvTlpVME1BMEdDU3FHU0liM0RRRUJDd1VBQTRJQ0FRQkJOeHNYN3Y0bDV6dDZzRjZqem42aGRBYW4KNzNKelN1NnhJby9RUnpKT3h5WE1DNUp4cTdydlRJUmhBQjBWMW5zWG1yNXpiVGVObk9iSlBoNlVSWlpnNmY0OQo1VktjSlNPK3NJODU5YVlXTUcvWFNxS0FSRnlvWHRlK05Nc3V6eURrY2dWQ0JGZUFzbTlvSmVYeGsrbDcxVklQClkxZWduV0ErOHpRUkQ1bGRtek9rUFJkUEZNajlmVzkxNllyUUVaOEhlZis5bkV2clZBZHhmQ1FicFZzNVg1STYKL051WXRJM1VsdzdqVmlPQTZzRmRxa05EbVppNGNwaXNyOVhXWXpOblllSmhkNngybVhXb2JiTXBHUWo3b3JWMgpGcGpGRHBRRWZaaERjdzdranc0S1FmVHA1c0xhdXhURjhuajJGSE95cVo0dkRlU1dtaXFNdnZuakp6djZUYnBaCmNlODRPa01id25xcjlPUGJSYkF3VElLREhDbzVlbmUzUXFJSFVBZ2ljZzdxclJ4WjJ6RUh5Y1pBYjBVN0phMVIKcWZRN0x4NElUa0ZwWWZDVy81azFqcTR0Z0xXb1U4b3dnd0ZOSTlBbm0yNUJ4RnpWWTIxRzViUXhzZVgrZ09ZOAprMVlkV1VSeWRXSVpqcjc1VUQ5aERGYjJDKzAzY0RqNS9XTjczWnFWRVBEcXZWYit4QUpIWUdkRU5nK1BISU4vCklONUNOWjJOL3lhOStoaHJVL2FqbitwcDNEeU1DL0NpcFMvd3FEU2d2clFFbDczeUc3bzVYRElaVzZVUGhZVUIKMWNxT0pmakZiQ2FMVE8rVHpwT1psd2dTZXJjNkJlaWVJeTVzMDZxV0dwd2lhSjVEdTQ4c0ZMRzNlUTFvVUQ0VgpYNldVaTc5NW43SHIvdCtSc3c9PQotLS0tLUVORCBDRVJUSUZJQ0FURS0tLS0tCg==\n    server: https://dns-1797322212549300039-23nzgiud.hcp.koreasouth.azmk8s.io:443\n  name: tb8rdrn4mm9kh8ikttdb\ncontexts:\n- context:\n    cluster: tb8rdrn4mm9kh8ikttdb\n    user: clusterAdmin_koreasouth_tb8rdrn4mm9kh8ikttdb\n  name: tb8rdrn4mm9kh8ikttdb\ncurrent-context: tb8rdrn4mm9kh8ikttdb\nkind: Config\nusers:\n- name: clusterAdmin_koreasouth_tb8rdrn4mm9kh8ikttdb\n  user:\n    client-certificate-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUZIVENDQXdXZ0F3SUJBZ0lRY2ZIMVFkeXF6Zzgrdi9xR1B2UzVPVEFOQmdrcWhraUc5dzBCQVFzRkFEQU4KTVFzd0NRWURWUVFERXdKallUQWVGdzB5TmpFeU1UVXdPREF3TXpoYUZ3MHlPREV5TVRVd09ERXdNemhhTURBeApGekFWQmdOVkJBb1REbk41YzNSbGJUcHRZWE4wWlhKek1SVXdFd1lEVlFRREV3eHRZWE4wWlhKamJHbGxiblF3CmdnSWlNQTBHQ1NxR1NJYjNEUUVCQVFVQUE0SUNEd0F3Z2dJS0FvSUNBUUN4YzREY3UxRy9FVTJRMXlnallULzQKSFFSVHZaaldqaDAvL3YyQnZPVGJVVGppUjNPWmdZVTJCV2YzWjBtNWlFajUxd0NKa3ZOTEtCd1BoRWVlTzRDSQpQclUvby9XSEVyWXFvYzhmeGViekdvUmVEU1VUd2FiVjdURkQ5UlpEY3pGczI0anh2WDBrS1d1cGNHK0lMWkhUCjZFSnVNQUlldmhWeitCeVczOCtkcUZJZlNIRVBJS1B5YWtqYnh1OStoTWNHNGh6NEwyU21KWjV4azRHV0xQalUKL2xWZ0ZweEg5RG1HNm13cW5hQkliRXBFVEllQUFLTkF2ZndNZDFWZGM0MnZZSWFob3ErNTI4MWl2YzJIUFZtYgpiaGx0cm9lS0k4WUhkanRDK0Zkb3NQYWxnOVUyV094M2VqQ2hFQzBYY2MxNldWM2lHTTVZRkNseDloc0xsTHBICjVUS1VtTUVhVko5Q1E4ajlSclQ0SlZ3SUJyV3A0em1pdmNqNEplUDVpMmxJMW1YQzdwMlROSHNHQlRrM1JXQTYKVUtlajlpVExuOUVXTlV0Tml0aERaTHlFUDVmWE5MWVMreTB6Y0dWUVU5aGtDM0MxV1ZyWHhnb1RyeWN3a1FTegprV2o4eWZnVGFjeERWMWZnSEZKTjJxQ3RxalBGMFY3VWR0MHFEaW82VnBtUDhhek03Mk5xb3R6WHJUREhBMlB0CmRzUi82Z2RJbU1uOXR0MFY3RXBaWkhac21pRWJycjdjOE5VWlhCZ0JHLzY1V0ZlNlR5VzlHNmxhRjVLTzVSWHEKRGsxTzRRaTB0M3lTcGpUNTNvZkU5NUw5ZnZLUFpTcVgzeUVKeEJiLy9xd1B5T1NMY01xS2tBTUI1TEJwbkxhagpqK3poa3prTVQ4V0JCdUJCWlZiajBRSURBUUFCbzFZd1ZEQU9CZ05WSFE4QkFmOEVCQU1DQmFBd0V3WURWUjBsCkJBd3dDZ1lJS3dZQkJRVUhBd0l3REFZRFZSMFRBUUgvQkFJd0FEQWZCZ05WSFNNRUdEQVdnQlRmNW5aaTBJRFgKN2lXOUxwUkJZVDFnL3pXVk5EQU5CZ2txaGtpRzl3MEJBUXNGQUFPQ0FnRUFnTTdPcXBPUEg3Q2ZzZ0RlbFJZUQpFMzNXM0ZsblJxVDJiS3BRWVF0aVRpLzd6bUh5YmYyNGFiOTVtRi9qZnhzK0NvV1k1VXVEZDhIRThUamducGpOCmRpNHplSmdkV3VSS0tCc205TDlYNTNNcVQra3BJZC8zSmh5YXBQQlhFNUFuTloyMXJMZVZBQmpmNnN0M2dzMlQKT0tDWlFRcHI1aVJSbWdQa25ZWTNVQmJhVzVRNFF1OUxVUUxYWit3MWpRdzFtVzl0cTZWVGlSUXRqMEthbURLZQo2VkRHYTE2OGRFaUNRU0w3WFZFbW5hbE00UUh4NFM5QUIxalpNK0JudWtIcEE0M2pzRmx4U3Y4M1J5OU5JZ2FDCm14cmRkQTRJdHJmMjZxVFVLVTl5dHJNTnkwQ1NsTHhRZ1lTSklabXRiWG9KRkZjOE4xN3ZhYW5RSDRiZWF4czMKZTZmY0pPaEVvanVVVzFlT2JVWHhZOUdzajhqNm9pRzd1OVpDQWRZSHFJMEE3b21zSVIyWHd1WkQ1NUtsUmhUVwpzbzZSM1VoVnM4Tk13bzVEa09HMVZWQjdTUDRTTERjQXFuRVhsVVBqcFExbVdGdnNSZlMzY21oYmx2eFFZdjRRCis2YlJGVytTZzBMQWwrWWpqWnZ5U2Vld211YTgvSVMwdWhVUmp1UWxlN3F0dWxJeTgveGxqaU0ydkhUMG9seTgKY2tPcXc3eFpWclJqM2ZkZUd2TmxBYk1nVm1BRlpYNlBuQ2lVcXFsazVJOFhpVWZjNlJvT05KOUdmekt1UGRxTQoxWnRDWGI3UHVFWi8zejc1TFZhcTZMTGIrdk4xYWcvUDRYVTZiNm1tampkSXVwVnk5QVVrekhLOTE3VUV0eW4vCkdOVlB4MVJBMCtGQ214bWFoajJGb01ZPQotLS0tLUVORCBDRVJUSUZJQ0FURS0tLS0tCg==\n    client-key-data: LS0tLS1CRUdJTiBSU0EgUFJJVkFURSBLRVktLS0tLQpNSUlKS0FJQkFBS0NBZ0VBc1hPQTNMdFJ2eEZOa05jb0kyRS8rQjBFVTcyWTFvNGRQLzc5Z2J6azIxRTQ0a2R6Cm1ZR0ZOZ1ZuOTJkSnVZaEkrZGNBaVpMelN5Z2NENFJIbmp1QWlENjFQNlAxaHhLMktxSFBIOFhtOHhxRVhnMGwKRThHbTFlMHhRL1VXUTNNeGJOdUk4YjE5SkNscnFYQnZpQzJSMCtoQ2JqQUNIcjRWYy9nY2x0L1BuYWhTSDBoeApEeUNqOG1wSTI4YnZmb1RIQnVJYytDOWtwaVdlY1pPQmxpejQxUDVWWUJhY1IvUTVodXBzS3AyZ1NHeEtSRXlICmdBQ2pRTDM4REhkVlhYT05yMkNHb2FLdnVkdk5ZcjNOaHoxWm0yNFpiYTZIaWlQR0IzWTdRdmhYYUxEMnBZUFYKTmxqc2Qzb3dvUkF0RjNITmVsbGQ0aGpPV0JRcGNmWWJDNVM2UitVeWxKakJHbFNmUWtQSS9VYTArQ1ZjQ0FhMQpxZU01b3IzSStDWGorWXRwU05abHd1NmRrelI3QmdVNU4wVmdPbENuby9Za3k1L1JGalZMVFlyWVEyUzhoRCtYCjF6UzJFdnN0TTNCbFVGUFlaQXR3dFZsYTE4WUtFNjhuTUpFRXM1Rm8vTW40RTJuTVExZFg0QnhTVGRxZ3Jhb3oKeGRGZTFIYmRLZzRxT2xhWmovR3N6TzlqYXFMYzE2MHd4d05qN1hiRWYrb0hTSmpKL2JiZEZleEtXV1IyYkpvaApHNjYrM1BEVkdWd1lBUnYrdVZoWHVrOGx2UnVwV2hlU2p1VVY2ZzVOVHVFSXRMZDhrcVkwK2Q2SHhQZVMvWDd5CmoyVXFsOThoQ2NRVy8vNnNEOGpraTNES2lwQURBZVN3YVp5Mm80L3M0Wk01REUvRmdRYmdRV1ZXNDlFQ0F3RUEKQVFLQ0FnQXd5Z1FkTEhlZVpBQ0NtVldVM0xFODQ2V0Q3TFl3RDZUbEtwUEM3dyt4YVZTTmluMnpNQlJUTlF0UAp6NXRLb3JrRjBHSjZjT2ZwdXg1eitiZkRQckxwUXV5TWtlVDQvV0VPdWF4OEhPcVIzckdVTm1NQ1dwVW5ibTdFCk00ZXFoZXFKOXBaaGVPc0dYVWtYcmkxTU1OTk9neVo0cTBSNTlXTnFua1ltQ1dWSkFMV0xtbHhUZjNMMFBOckoKYXBvQW5Ec29ubFMrdkRFZEtXeTE1NHVTb2N6TXF4MElMVTlNelU1ZjFPWm1sUzR6bTJxVCtzS3FwQUkrMDcyUQpJK05acldMQVhIYkh6RFlxa00rWW5YejcrUmRCRC9WMzNhdXdoSU4zRzcvUmV2eDFjV3B2T1o4T3NVWmExMEsxCmxmLy8yUzlZdTJkL3ViaEtLVWozNTJXcU9uczR3Ymh2dmN4a3ovVTh2U0hwcHR3RS9UOUF4MS9Od2hDaVRQck8KSGhLZWRPTCt5UG0rVU9hTmQ4OHlIOG9BU0JWM2xCblFEd2Q5a1I5NVpMTGxQRzVGVkpCMzdGYktjV0JXTlUyUAp3TFRVOEtTR29WU3dUUzl2RHZucUpKa3ZYQXdhWGt2UHErTVowSFJhQllabDZIRThLK1c2aWRkaUJPWjFETlpKClRxWTg3OFd4RnRrYXhYVDFsWGRZZ250Sm9VUCszUXRlbGJhKzJzUVF1M2NldmZaLy8rL0VrdkJjSkJPd05BdTMKU2E5SVhTZ2VFRGNQVUd1TG9xU2VDRHJTZVBmcmNFdFdYUjhJdGd5TGwyZ1pQQUVIRHAzRzlwZmNkUE81Z0dxNQpEMUFiQlRSSFpYSXNBK2pVT1U3VFdUZmtQS2JDWGF4VTZWd0E0RUt2WWd0YTVqMnhIUUtDQVFFQTViYnhaNDQ5CnIrakZIWEx6Q0VTSndabDNESUJ4Z0F4M1pWQ2pDTTlZOHRJam5ZUjFzRkZkK05jMldGeWEwNFpPcTgwY0gyZXAKYW9qa2J5LzhlRnRPM3RLYTJyRVoxVmVWeTdPSk5jRUErS3I4U1JYUlpSMktnRVJSUTJuckUxR0ZIaVdhU1N1awpxUWZYLzZDdjRjWDZXUTFTUGJpYlp2UUNhTDlLdUQ4SkpNZ0oweFJxck8vbjNtTkpkODNqZFpkWWV3SVNVVWcyCk85WTQ3ZWgzQlB5V1BqaU9vVEhCMnVxeE8vakhOMXlKZm15SEJSY3RqUHArYnljTnNYUUl4dWN6SXFsOExZL3cKNllYSy9obmhWanhlUXFRd1d2RmNiOUZ4b0NLdFprYmJLcmx5aGtYL2JjdXNjNldIdy9yd3RGNHZ3ZHZ4a28yOQp3Q2JYZkRDVTA3QU5Xd0tDQVFFQXhjR1orNGs3cjB2cEd1N0JyVGUwTTBETUVnMjFSVkpOUTROTWtBVlJrWHI2CkpYT0lWaFViYWMzUENUL2o1RVAvRmVpLzhnWG9wVnk3RWUwemNnMkxwYy9SLzJGc0Z6TVQzMVhua25MSjR3R0wKTWEybkd6YXhLR0ROSEpKdjhGd2d2QTc1aTE4NTFsL0V3QjVYUmIzTkhqMTMzMnN2UGZ3SWhYN0hJSjZpbzUrawo4UWVwQkkzZFdNR3pQQ3Avc3BubktFOWVlcDlUSUdiMExEazVkbmR1d0pQNzZVUHM1UHEyQU43VXNDQWY3NzBrClU0eDYzV0Mwc012RXc4TFpVWUh5Nmg5NU1HUGxscEQ5Z0xNTUZkMm1SbU9GQ0tFK0pHTEM0UFBwWnEwUHZYQncKYlJkQ1dKaW9zSTlkRHlVMHBmdk9pbFNWZ2NrZjMxQjRoRFloMEE0L1F3S0NBUUFmMVZ4YTEzRmhBVWJmcitCUwpFdjFzSU5KSW56d2JYSjduSVdlV2Z2VjZvUGhpaWNxdFpuazVWTW1wTVJ3Ym1BOHE2NytyOG5lZDFkNmlNZW93CjI2Wndab3NqSjB2SEx0NEpYcFh6SnczMVoreVNURDI2WDMra0N0T2dIZnQvcjlwY3RTVk9Zb2Z0RExNNEw1SncKSFRsMlFjeFYxVkZqMFFqTWIwWHhobnJENkJ6RWJaM2kzVlFxazJQSkFIVTNCSVEwZDdNR0pKV3ZjUjV1aWJxRQpyR1E5dHlTODNlSlpiaENsbVBJeWo5WlYrTUExU21MN21ITVJBRDU3aXZMMGJYRytxZklWZGs4U2JZSVYrSXdyCm9TNEcyaTRCVEZWZEFZOVhlN2EvNTYzVG0rTnREQ0k3bXZBSkRyVmp5VkMyRGg5Y0pCaTBFSVJ0TG5US053bEkKMUtybEFvSUJBQ3czMC9SNGhRMzNUVkltWE13Y2pvQi9WcUlheXBPTGlaYzAvcU9kYk5XNHg4SWtDVEltV2hEWQpZaGpSWG1XbUJwMmhnM25jZEY2MVUyYjR3TzRadFVZSUtBNlFmQmpiNU8rbFI3aHBUbGNoK3p2S2Rua1JTNStaCnRZTlVBdytkcWZ3aTVRMlM1MTNWNENxTkhqcUw3QmQ4NnhiYjRwNWJncFJHK3NPQ2RSOWREUWFRRGV6a3c3K2EKNERidDBjdmZ1ZDQ3a1FhZUpYb3pTeG13V2ZieFVhUmg4b3dBRWpKSkZQVXczaUhiclFod0pIVkNEaDcrQnFrWgpodysydTkwTHo0TW1NblR0Z1dLZlhPK3dHVjJ5U0FHcE13L3c3Zkk0MnhadHM1eXZ5YnMwTHc5VmloSkJZRWJLClo2YUJUVHBvQ1pESXhQMVdPWGczaUJzWDk0dU1BLzBDZ2dFQkFMTXkrRDJRbUR2ZHJIQzdOKy9wdEk0RFhBNjUKUGVodHhvYTNwNGJDbGJHSnBXQUdOTHNYa1l2cDJDSVRVVW1XclZFa3k4ZFlPaFJGbUJaWUJqMU5tUkRFU1F1UQpHNnVhQWIyT0V0aCtkZnNDaWdjalVZQ0w3VFE0K1h2NnJORHdrOStnVDR6RnB3YzMrRmc5ZTg1MUxyN0J4TDRhCnd2cjEyMGhwN3ZaUFEzRERnS20wOGVtWWpzbmVxUUN6eHkyQW02SFdNYkJyT0hHMDFDR2FzS2JCM0lHSGM0YnYKamo4c2NEZHFUTmxDR3doOWNmTjVCdnUrKzF4OE93R3kxVitWMmZrSGpFOVdqU0R1Zm90MUt5Zm5xcDNITGg2TgpvM2NHa1kxN0tyYzE2R1k2TmxpUDJMSkRRZXdIMVZnekpaK29NbFo1aDltK1pUa013U2pweHFqcTJhOD0KLS0tLS1FTkQgUlNBIFBSSVZBVEUgS0VZLS0tLS0K\n    token: nyz16g279hzs2bpq52tpho3hvz4or7dhy6uqk4bf4o8q0xyt770zzon9q5z6hzhgzqgmavq95qapepiijtpd0y556xw1o2vrbhwflrd6j7lqc3stp65gp15ljxpu2wr8\n"
  },
  "addons": {
    "keyValueList": null
  },
  "status": "Active",
  "createdTime": "2026-12-15T08:10:04Z",
  "keyValueList": [
    {
      "key": "Location",
      "value": "koreasouth"
    },
    {
      "key": "Identity",
      "value": "{principalId:45eb252b-e16c-49b2-997a-ab89004d00c6,tenantId:fb98dda1-32ff-48eb-a489-62777cd9ccd8,type:SystemAssigned}"
    },
    {
      "key": "Kind",
      "value": "Base"
    },
    {
      "key": "Properties",
      "value": "{agentPoolProfiles:[{count:2,currentOrchestratorVersion:1.35.8,eTag:d66ff21a-069a-4eba-86bc-c91499b29fb0,enableAutoScaling:false,enableFIPS:false,enableNodePublicIP:true,kubeletDiskType:OS,maxPods:110,mode:System,name:workers1,nodeImageVersion:AKSUbuntu-2404gen2containerd-202611.27.0,orchestratorVersion:1.35.8,osDiskSizeGB:100,osDiskType:Managed,osSKU:Ubuntu,osType:Linux,powerState:{code:Running},provisioningState:Succeeded,scaleDownMode:Delete,securityProfile:{enableSecureBoot:false,enableVTPM:false,sshAccess:LocalUser},type:VirtualMachineScaleSets,upgradeSettings:{maxSurge:10%,maxUnavailable:0},vmSize:Standard_B4als_v2,vnetSubnetID:/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/koreasouth/providers/Microsoft.Network/virtualNetworks/tb3d5ipl5l8qpq589jh7/subnets/tbqegoal58pfe1fa4vup}],autoUpgradeProfile:{nodeOSUpgradeChannel:NodeImage},azurePortalFQDN:dns-1797322212549300039-23nzgiud.portal.hcp.koreasouth.azmk8s.io,bootstrapProfile:{artifactSource:Direct},currentKubernetesVersion:1.35.8,dnsPrefix:dns-1797322212549300039,enableRBAC:true,fqdn:dns-1797322212549300039-23nzgiud.hcp.koreasouth.azmk8s.io,hostedSystemProfile:{enabled:false},identityProfile:{kubeletidentity:{clientId:30b95525-277e-4677-8847-c0d295900ca6,objectId:3e1c7af6-8328-4801-8723-6cb1b29968cc,resourceId:/subscriptions/AZURE_SUBSCRIPTION_ID/resourcegroups/CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth/providers/Microsoft.ManagedIdentity/userAssignedIdentities/tb8rdrn4mm9kh8ikttdb-agentpool}},ingressProfile:{webAppRouting:{dnsZoneResourceIds:[/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/koreasouth/providers/Microsoft.Network/dnszones/tb8rdrn4mm9kh8ikttdb.com],enabled:true,gatewayAPIImplementations:{appRoutingIstio:{mode:Disabled}},identity:{clientId:95354951-f637-4b84-a88f-dbb354e17a1b,objectId:0a7b3ed5-00f4-4722-8f39-696f7ab244bf,resourceId:/subscriptions/AZURE_SUBSCRIPTION_ID/resourcegroups/CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth/providers/Microsoft.ManagedIdentity/userAssignedIdentities/webapprouting-tb8rdrn4mm9kh8ikttdb},nginx:{defaultIngressControllerType:AnnotationControlled}}},kubernetesVersion:1.35.8,linuxProfile:{adminUsername:cb-user,ssh:{publicKeys:[{keyData:ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAACAQCljXRCwxLI7lKVENx8bT4Dj9o2+8rVWuz5mFd7QdpR3b07nrpsWXAvV4jcFqcRxsiaC2iewu8lrF/Bj1PSu1HEP6wBPfBGLO+C40OFRup5dvCds4aNw9bP8wzH7tvFT3hEeoKmuRPTcqnoIy7KLjYk8jBMNUKaKg6CpYr53KdlvVP8Tws1OamdZUEub64BkfXMA+NeHX/kJOnvbLzz/4ZWyJMXEwZG1z4JHXW8c0YKN46pdbDdjobgiKy7OLFFz1vjdqMwVk+k35IrKxKxPJDQND2JOVk9w/yjNFGTNfdUiuh5lCLgQc+tBxEgL/WKBs4eF8rNqZ/cvlxlqV21EgDUpI9hvK9tSL81pKK/ltXjJx5CNSWm+DWdDFe93silNVenxRcZR3I8TPxeKFq9gIrAqdpukFhsGjPGSzjYrxFUlE3+DZcaBwqaeqpawGm09BluzN4EP/NBE6TgGtVNnptHKeAbALc+k0mKsrNtTl91SoY93X1YAnDZc9I5eJN9a09Pb9CyOSe/a79j8FRnazb/7sPcQnywsSwFFNudrutMCDrMdanYFJ3vDdztp6ripKhc+dWv3iLZ8HIHn4gdwC4OCUoXf3fdLwgh0NoEmyZ+74+tDrMcAdrAi69HDXxj3WswugwEkO/PLzC31S4xPq1n91Sap/f9uBTF7qUVg1eXuQ==\\n}]}},maxAgentPools:100,metricsProfile:{costAnalysis:{enabled:false}},networkProfile:{dnsServiceIP:10.1.0.10,ipFamilies:[IPv4],loadBalancerProfile:{backendPoolType:nodeIPConfiguration,effectiveOutboundIPs:[{id:/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth/providers/Microsoft.Network/publicIPAddresses/08559177-5d36-4876-ad7c-e13063b0ebed}],managedOutboundIPs:{count:1}},loadBalancerSku:standard,networkDataplane:azure,networkPlugin:azure,networkPolicy:azure,outboundType:loadBalancer,serviceCidr:10.1.0.0/16,serviceCidrs:[10.1.0.0/16]},nodeProvisioningProfile:{mode:Manual},nodeResourceGroup:CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth,oidcIssuerProfile:{enabled:true,issuerURL:https://koreasouth.oic.prod-aks.azure.com/fb98dda1-32ff-48eb-a489-62777cd9ccd8/5f37adb7-45e0-4a12-94c8-2db5935a2796/},powerState:{code:Running},provisioningState:Succeeded,resourceUID:6b20f5e8371e7500017520f5,securityProfile:{},servicePrincipalProfile:{clientId:msi},storageProfile:{diskCSIDriver:{enabled:true},fileCSIDriver:{enabled:true},snapshotController:{enabled:true}},supportPlan:KubernetesOfficial,windowsProfile:{adminUsername:azureuser,enableCSIProxy:true},workloadAutoScalerProfile:{}}"
    },
    {
      "key": "SKU",
      "value": "{name:Base,tier:Standard}"
    },
    {
      "key": "Tags",
      "value": "{createdAt:1797322204,ownerCluster:tb8rdrn4mm9kh8ikttdb,sshkey:tbif8ur7nenflge4bos2}"
    },
    {
      "key": "ETag",
      "value": "d6653f84-ad5e-456b-81e8-78c85882d4fc"
    },
    {
      "key": "ID",
      "value": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourcegroups/koreasouth/providers/Microsoft.ContainerService/managedClusters/tb8rdrn4mm9kh8ikttdb"
    },
    {
      "key": "Name",
      "value": "tb8rdrn4mm9kh8ikttdb"
    },
    {
      "key": "Type",
      "value": "Microsoft.ContainerService/ManagedClusters"
    }
  ],
  "cspResourceName": "tb8rdrn4mm9kh8ikttdb",
  "cspResourceId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourcegroups/koreasouth/providers/Microsoft.ContainerService/managedClusters/tb8rdrn4mm9kh8ikttdb",
  "spiderViewK8sClusterDetail": {
    "IId": {
      "NameId": "tb8rdrn4mm9kh8ikttdb",
      "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourcegroups/koreasouth/providers/Microsoft.ContainerService/managedClusters/tb8rdrn4mm9kh8ikttdb"
    },
    "Version": "1.35.8",
    "Network": {
      "VpcIID": {
        "NameId": "tb3d5ipl5l8qpq589jh7",
        "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/koreasouth/providers/Microsoft.Network/virtualNetworks/tb3d5ipl5l8qpq589jh7"
      },
      "SubnetIIDs": [
        {
          "NameId": "tbqegoal58pfe1fa4vup",
          "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/koreasouth/providers/Microsoft.Network/virtualNetworks/tb3d5ipl5l8qpq589jh7/subnets/tbqegoal58pfe1fa4vup"
        }
      ],
      "SecurityGroupIIDs": [
        {
          "NameId": "#aks-agentpool-41061064-nsg",
          "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/cb_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth/providers/Microsoft.Network/networkSecurityGroups/aks-agentpool-41061064-nsg"
        }
      ],
      "KeyValueList": null
    },
    "NodeGroupList": [
      {
        "IId": {
          "NameId": "workers1",
          "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourcegroups/koreasouth/providers/Microsoft.ContainerService/managedClusters/tb8rdrn4mm9kh8ikttdb/agentPools/workers1"
        },
        "ImageIID": {
          "NameId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/AKS-Ubuntu/providers/Microsoft.Compute/galleries/AKSUbuntu/images/2404gen2containerd/versions/202611.27.0",
          "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/AKS-Ubuntu/providers/Microsoft.Compute/galleries/AKSUbuntu/images/2404gen2containerd/versions/202611.27.0"
        },
        "VMSpecName": "Standard_B4als_v2",
        "RootDiskType": "PremiumSSD",
        "RootDiskSize": "100",
        "KeyPairIID": {
          "NameId": "tbif8ur7nenflge4bos2",
          "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/koreasouth/providers/Microsoft.Compute/sshPublicKeys/tbif8ur7nenflge4bos2"
        },
        "OnAutoScaling": false,
        "DesiredNodeSize": 2,
        "MinNodeSize": 0,
        "MaxNodeSize": 0,
        "Status": "Active",
        "Nodes": [
          {
            "NameId": "aks-workers1-23097612-vmss_0",
            "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth/providers/Microsoft.Compute/virtualMachineScaleSets/aks-workers1-23097612-vmss/virtualMachines/0"
          },
          {
            "NameId": "aks-workers1-23097612-vmss_1",
            "SystemId": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth/providers/Microsoft.Compute/virtualMachineScaleSets/aks-workers1-23097612-vmss/virtualMachines/1"
          }
        ]
      }
    ],
    "AccessInfo": {
      "Endpoint": "https://dns-1797322212549300039-23nzgiud.hcp.koreasouth.azmk8s.io:443",
      "Kubeconfig": "apiVersion: v1\nclusters:\n- cluster:\n    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUU2VENDQXRHZ0F3SUJBZ0lSQU1pVmhqY2xXNVNOeW1IV3VRaE9vWW93RFFZSktvWklodmNOQVFFTEJRQXcKRFRFTE1Ba0dBMVVFQXhNQ1kyRXdJQmNOTWpZeE1qRTFNRGd3TURNNFdoZ1BNakExTmpFeU1UVXdPREV3TXpoYQpNQTB4Q3pBSkJnTlZCQU1UQW1OaE1JSUNJakFOQmdrcWhraUc5dzBCQVFFRkFBT0NBZzhBTUlJQ0NnS0NBZ0VBCjBYcVZweGw3V2N5MDFldzM3Q3FiN3E3NHFtUk04TU85Y2xLR3dkb0FCbisvVCtnNk83bTNMR1pqOWU2S243SlYKUXBQdURzZFFkbnFzSm5VOGEvMU5lZGhLOVA2NXlCNklWamFQdGNrN1p5UmpkQ1R1L1VvbWN3ZzhVVVFUdEtQRApxYkNOWVhOUTFEZEJPUGRDSGRQMjcydnEzMk5EVXZvZ1RnaEVUNDQ4TWF3d3ljTjk1MUlNNmxuR2diYXJlMWVaClF6NEdidG51YzV3SGJRMHJXZ2NQM2RPUjVCMkxvSzFnZTVLWVhPYStPMEtrU2xnU3lhc3E3am1hbUlUZTFCeUwKN096NVMyN1BxWWVueWk2MnJHdmlTOE9xbmpPOUxlYTErZXFtSWpTL2hvajE0YWVXaXhMcWs0VTVsQktyYlRpcQpYUmJ5eDJlcGNONDBpZ1AyU3pjSlRWQVgrTkVva01jM1FsV1U3Qmhta3JwclJWUllENXFjZlJGWHFwUXJIQmNMCnQ5Q05WdEQ2c1N3aXdXdExqd3E1S2JGOVhaTmg3TUtJTnBjKzdRVHE5dXZLSmlJZDZSTWxGMzh0b1dIU2NMMEUKaFJxL04vZ1dOdkRtZW91T3VlODluQ3cvMW04L0c0QmMxcFdWQzlzQ3d1eURRQmtDbXJZRTVzdGZwZlhPSURLZwpUNnNzamtKMW1uSHhFZFhuM0RUWTQzOHQwbEdlZUtvQ0NxSE93Qkg2eHVSRXpMQjlUZ0k0Q1BvZDd0Z1VmUXk3CnFNbGh6cGxRZXNJcGpYVThQRTlIRWQxRUJWMmx0QkY3anVaVmtQM2xOK29hVVNmeHlvQWJsNXV3ODRGZ2llMmsKU1JCdGpVQndFV2VHV2xWQm8yUVBxSm94QjdBUkVvaGxkekpMalo3NXlMOENBd0VBQWFOQ01FQXdEZ1lEVlIwUApBUUgvQkFRREFnS2tNQThHQTFVZEV3RUIvd1FGTUFNQkFmOHdIUVlEVlIwT0JCWUVGTi9tZG1MUWdOZnVKYjB1CmxFRmhQV0QvTlpVME1BMEdDU3FHU0liM0RRRUJDd1VBQTRJQ0FRQkJOeHNYN3Y0bDV6dDZzRjZqem42aGRBYW4KNzNKelN1NnhJby9RUnpKT3h5WE1DNUp4cTdydlRJUmhBQjBWMW5zWG1yNXpiVGVObk9iSlBoNlVSWlpnNmY0OQo1VktjSlNPK3NJODU5YVlXTUcvWFNxS0FSRnlvWHRlK05Nc3V6eURrY2dWQ0JGZUFzbTlvSmVYeGsrbDcxVklQClkxZWduV0ErOHpRUkQ1bGRtek9rUFJkUEZNajlmVzkxNllyUUVaOEhlZis5bkV2clZBZHhmQ1FicFZzNVg1STYKL051WXRJM1VsdzdqVmlPQTZzRmRxa05EbVppNGNwaXNyOVhXWXpOblllSmhkNngybVhXb2JiTXBHUWo3b3JWMgpGcGpGRHBRRWZaaERjdzdranc0S1FmVHA1c0xhdXhURjhuajJGSE95cVo0dkRlU1dtaXFNdnZuakp6djZUYnBaCmNlODRPa01id25xcjlPUGJSYkF3VElLREhDbzVlbmUzUXFJSFVBZ2ljZzdxclJ4WjJ6RUh5Y1pBYjBVN0phMVIKcWZRN0x4NElUa0ZwWWZDVy81azFqcTR0Z0xXb1U4b3dnd0ZOSTlBbm0yNUJ4RnpWWTIxRzViUXhzZVgrZ09ZOAprMVlkV1VSeWRXSVpqcjc1VUQ5aERGYjJDKzAzY0RqNS9XTjczWnFWRVBEcXZWYit4QUpIWUdkRU5nK1BISU4vCklONUNOWjJOL3lhOStoaHJVL2FqbitwcDNEeU1DL0NpcFMvd3FEU2d2clFFbDczeUc3bzVYRElaVzZVUGhZVUIKMWNxT0pmakZiQ2FMVE8rVHpwT1psd2dTZXJjNkJlaWVJeTVzMDZxV0dwd2lhSjVEdTQ4c0ZMRzNlUTFvVUQ0VgpYNldVaTc5NW43SHIvdCtSc3c9PQotLS0tLUVORCBDRVJUSUZJQ0FURS0tLS0tCg==\n    server: https://dns-1797322212549300039-23nzgiud.hcp.koreasouth.azmk8s.io:443\n  name: tb8rdrn4mm9kh8ikttdb\ncontexts:\n- context:\n    cluster: tb8rdrn4mm9kh8ikttdb\n    user: clusterAdmin_koreasouth_tb8rdrn4mm9kh8ikttdb\n  name: tb8rdrn4mm9kh8ikttdb\ncurrent-context: tb8rdrn4mm9kh8ikttdb\nkind: Config\nusers:\n- name: clusterAdmin_koreasouth_tb8rdrn4mm9kh8ikttdb\n  user:\n    client-certificate-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUZIVENDQXdXZ0F3SUJBZ0lRY2ZIMVFkeXF6Zzgrdi9xR1B2UzVPVEFOQmdrcWhraUc5dzBCQVFzRkFEQU4KTVFzd0NRWURWUVFERXdKallUQWVGdzB5TmpFeU1UVXdPREF3TXpoYUZ3MHlPREV5TVRVd09ERXdNemhhTURBeApGekFWQmdOVkJBb1REbk41YzNSbGJUcHRZWE4wWlhKek1SVXdFd1lEVlFRREV3eHRZWE4wWlhKamJHbGxiblF3CmdnSWlNQTBHQ1NxR1NJYjNEUUVCQVFVQUE0SUNEd0F3Z2dJS0FvSUNBUUN4YzREY3UxRy9FVTJRMXlnallULzQKSFFSVHZaaldqaDAvL3YyQnZPVGJVVGppUjNPWmdZVTJCV2YzWjBtNWlFajUxd0NKa3ZOTEtCd1BoRWVlTzRDSQpQclUvby9XSEVyWXFvYzhmeGViekdvUmVEU1VUd2FiVjdURkQ5UlpEY3pGczI0anh2WDBrS1d1cGNHK0lMWkhUCjZFSnVNQUlldmhWeitCeVczOCtkcUZJZlNIRVBJS1B5YWtqYnh1OStoTWNHNGh6NEwyU21KWjV4azRHV0xQalUKL2xWZ0ZweEg5RG1HNm13cW5hQkliRXBFVEllQUFLTkF2ZndNZDFWZGM0MnZZSWFob3ErNTI4MWl2YzJIUFZtYgpiaGx0cm9lS0k4WUhkanRDK0Zkb3NQYWxnOVUyV094M2VqQ2hFQzBYY2MxNldWM2lHTTVZRkNseDloc0xsTHBICjVUS1VtTUVhVko5Q1E4ajlSclQ0SlZ3SUJyV3A0em1pdmNqNEplUDVpMmxJMW1YQzdwMlROSHNHQlRrM1JXQTYKVUtlajlpVExuOUVXTlV0Tml0aERaTHlFUDVmWE5MWVMreTB6Y0dWUVU5aGtDM0MxV1ZyWHhnb1RyeWN3a1FTegprV2o4eWZnVGFjeERWMWZnSEZKTjJxQ3RxalBGMFY3VWR0MHFEaW82VnBtUDhhek03Mk5xb3R6WHJUREhBMlB0CmRzUi82Z2RJbU1uOXR0MFY3RXBaWkhac21pRWJycjdjOE5VWlhCZ0JHLzY1V0ZlNlR5VzlHNmxhRjVLTzVSWHEKRGsxTzRRaTB0M3lTcGpUNTNvZkU5NUw5ZnZLUFpTcVgzeUVKeEJiLy9xd1B5T1NMY01xS2tBTUI1TEJwbkxhagpqK3poa3prTVQ4V0JCdUJCWlZiajBRSURBUUFCbzFZd1ZEQU9CZ05WSFE4QkFmOEVCQU1DQmFBd0V3WURWUjBsCkJBd3dDZ1lJS3dZQkJRVUhBd0l3REFZRFZSMFRBUUgvQkFJd0FEQWZCZ05WSFNNRUdEQVdnQlRmNW5aaTBJRFgKN2lXOUxwUkJZVDFnL3pXVk5EQU5CZ2txaGtpRzl3MEJBUXNGQUFPQ0FnRUFnTTdPcXBPUEg3Q2ZzZ0RlbFJZUQpFMzNXM0ZsblJxVDJiS3BRWVF0aVRpLzd6bUh5YmYyNGFiOTVtRi9qZnhzK0NvV1k1VXVEZDhIRThUamducGpOCmRpNHplSmdkV3VSS0tCc205TDlYNTNNcVQra3BJZC8zSmh5YXBQQlhFNUFuTloyMXJMZVZBQmpmNnN0M2dzMlQKT0tDWlFRcHI1aVJSbWdQa25ZWTNVQmJhVzVRNFF1OUxVUUxYWit3MWpRdzFtVzl0cTZWVGlSUXRqMEthbURLZQo2VkRHYTE2OGRFaUNRU0w3WFZFbW5hbE00UUh4NFM5QUIxalpNK0JudWtIcEE0M2pzRmx4U3Y4M1J5OU5JZ2FDCm14cmRkQTRJdHJmMjZxVFVLVTl5dHJNTnkwQ1NsTHhRZ1lTSklabXRiWG9KRkZjOE4xN3ZhYW5RSDRiZWF4czMKZTZmY0pPaEVvanVVVzFlT2JVWHhZOUdzajhqNm9pRzd1OVpDQWRZSHFJMEE3b21zSVIyWHd1WkQ1NUtsUmhUVwpzbzZSM1VoVnM4Tk13bzVEa09HMVZWQjdTUDRTTERjQXFuRVhsVVBqcFExbVdGdnNSZlMzY21oYmx2eFFZdjRRCis2YlJGVytTZzBMQWwrWWpqWnZ5U2Vld211YTgvSVMwdWhVUmp1UWxlN3F0dWxJeTgveGxqaU0ydkhUMG9seTgKY2tPcXc3eFpWclJqM2ZkZUd2TmxBYk1nVm1BRlpYNlBuQ2lVcXFsazVJOFhpVWZjNlJvT05KOUdmekt1UGRxTQoxWnRDWGI3UHVFWi8zejc1TFZhcTZMTGIrdk4xYWcvUDRYVTZiNm1tampkSXVwVnk5QVVrekhLOTE3VUV0eW4vCkdOVlB4MVJBMCtGQ214bWFoajJGb01ZPQotLS0tLUVORCBDRVJUSUZJQ0FURS0tLS0tCg==\n    client-key-data: LS0tLS1CRUdJTiBSU0EgUFJJVkFURSBLRVktLS0tLQpNSUlKS0FJQkFBS0NBZ0VBc1hPQTNMdFJ2eEZOa05jb0kyRS8rQjBFVTcyWTFvNGRQLzc5Z2J6azIxRTQ0a2R6Cm1ZR0ZOZ1ZuOTJkSnVZaEkrZGNBaVpMelN5Z2NENFJIbmp1QWlENjFQNlAxaHhLMktxSFBIOFhtOHhxRVhnMGwKRThHbTFlMHhRL1VXUTNNeGJOdUk4YjE5SkNscnFYQnZpQzJSMCtoQ2JqQUNIcjRWYy9nY2x0L1BuYWhTSDBoeApEeUNqOG1wSTI4YnZmb1RIQnVJYytDOWtwaVdlY1pPQmxpejQxUDVWWUJhY1IvUTVodXBzS3AyZ1NHeEtSRXlICmdBQ2pRTDM4REhkVlhYT05yMkNHb2FLdnVkdk5ZcjNOaHoxWm0yNFpiYTZIaWlQR0IzWTdRdmhYYUxEMnBZUFYKTmxqc2Qzb3dvUkF0RjNITmVsbGQ0aGpPV0JRcGNmWWJDNVM2UitVeWxKakJHbFNmUWtQSS9VYTArQ1ZjQ0FhMQpxZU01b3IzSStDWGorWXRwU05abHd1NmRrelI3QmdVNU4wVmdPbENuby9Za3k1L1JGalZMVFlyWVEyUzhoRCtYCjF6UzJFdnN0TTNCbFVGUFlaQXR3dFZsYTE4WUtFNjhuTUpFRXM1Rm8vTW40RTJuTVExZFg0QnhTVGRxZ3Jhb3oKeGRGZTFIYmRLZzRxT2xhWmovR3N6TzlqYXFMYzE2MHd4d05qN1hiRWYrb0hTSmpKL2JiZEZleEtXV1IyYkpvaApHNjYrM1BEVkdWd1lBUnYrdVZoWHVrOGx2UnVwV2hlU2p1VVY2ZzVOVHVFSXRMZDhrcVkwK2Q2SHhQZVMvWDd5CmoyVXFsOThoQ2NRVy8vNnNEOGpraTNES2lwQURBZVN3YVp5Mm80L3M0Wk01REUvRmdRYmdRV1ZXNDlFQ0F3RUEKQVFLQ0FnQXd5Z1FkTEhlZVpBQ0NtVldVM0xFODQ2V0Q3TFl3RDZUbEtwUEM3dyt4YVZTTmluMnpNQlJUTlF0UAp6NXRLb3JrRjBHSjZjT2ZwdXg1eitiZkRQckxwUXV5TWtlVDQvV0VPdWF4OEhPcVIzckdVTm1NQ1dwVW5ibTdFCk00ZXFoZXFKOXBaaGVPc0dYVWtYcmkxTU1OTk9neVo0cTBSNTlXTnFua1ltQ1dWSkFMV0xtbHhUZjNMMFBOckoKYXBvQW5Ec29ubFMrdkRFZEtXeTE1NHVTb2N6TXF4MElMVTlNelU1ZjFPWm1sUzR6bTJxVCtzS3FwQUkrMDcyUQpJK05acldMQVhIYkh6RFlxa00rWW5YejcrUmRCRC9WMzNhdXdoSU4zRzcvUmV2eDFjV3B2T1o4T3NVWmExMEsxCmxmLy8yUzlZdTJkL3ViaEtLVWozNTJXcU9uczR3Ymh2dmN4a3ovVTh2U0hwcHR3RS9UOUF4MS9Od2hDaVRQck8KSGhLZWRPTCt5UG0rVU9hTmQ4OHlIOG9BU0JWM2xCblFEd2Q5a1I5NVpMTGxQRzVGVkpCMzdGYktjV0JXTlUyUAp3TFRVOEtTR29WU3dUUzl2RHZucUpKa3ZYQXdhWGt2UHErTVowSFJhQllabDZIRThLK1c2aWRkaUJPWjFETlpKClRxWTg3OFd4RnRrYXhYVDFsWGRZZ250Sm9VUCszUXRlbGJhKzJzUVF1M2NldmZaLy8rL0VrdkJjSkJPd05BdTMKU2E5SVhTZ2VFRGNQVUd1TG9xU2VDRHJTZVBmcmNFdFdYUjhJdGd5TGwyZ1pQQUVIRHAzRzlwZmNkUE81Z0dxNQpEMUFiQlRSSFpYSXNBK2pVT1U3VFdUZmtQS2JDWGF4VTZWd0E0RUt2WWd0YTVqMnhIUUtDQVFFQTViYnhaNDQ5CnIrakZIWEx6Q0VTSndabDNESUJ4Z0F4M1pWQ2pDTTlZOHRJam5ZUjFzRkZkK05jMldGeWEwNFpPcTgwY0gyZXAKYW9qa2J5LzhlRnRPM3RLYTJyRVoxVmVWeTdPSk5jRUErS3I4U1JYUlpSMktnRVJSUTJuckUxR0ZIaVdhU1N1awpxUWZYLzZDdjRjWDZXUTFTUGJpYlp2UUNhTDlLdUQ4SkpNZ0oweFJxck8vbjNtTkpkODNqZFpkWWV3SVNVVWcyCk85WTQ3ZWgzQlB5V1BqaU9vVEhCMnVxeE8vakhOMXlKZm15SEJSY3RqUHArYnljTnNYUUl4dWN6SXFsOExZL3cKNllYSy9obmhWanhlUXFRd1d2RmNiOUZ4b0NLdFprYmJLcmx5aGtYL2JjdXNjNldIdy9yd3RGNHZ3ZHZ4a28yOQp3Q2JYZkRDVTA3QU5Xd0tDQVFFQXhjR1orNGs3cjB2cEd1N0JyVGUwTTBETUVnMjFSVkpOUTROTWtBVlJrWHI2CkpYT0lWaFViYWMzUENUL2o1RVAvRmVpLzhnWG9wVnk3RWUwemNnMkxwYy9SLzJGc0Z6TVQzMVhua25MSjR3R0wKTWEybkd6YXhLR0ROSEpKdjhGd2d2QTc1aTE4NTFsL0V3QjVYUmIzTkhqMTMzMnN2UGZ3SWhYN0hJSjZpbzUrawo4UWVwQkkzZFdNR3pQQ3Avc3BubktFOWVlcDlUSUdiMExEazVkbmR1d0pQNzZVUHM1UHEyQU43VXNDQWY3NzBrClU0eDYzV0Mwc012RXc4TFpVWUh5Nmg5NU1HUGxscEQ5Z0xNTUZkMm1SbU9GQ0tFK0pHTEM0UFBwWnEwUHZYQncKYlJkQ1dKaW9zSTlkRHlVMHBmdk9pbFNWZ2NrZjMxQjRoRFloMEE0L1F3S0NBUUFmMVZ4YTEzRmhBVWJmcitCUwpFdjFzSU5KSW56d2JYSjduSVdlV2Z2VjZvUGhpaWNxdFpuazVWTW1wTVJ3Ym1BOHE2NytyOG5lZDFkNmlNZW93CjI2Wndab3NqSjB2SEx0NEpYcFh6SnczMVoreVNURDI2WDMra0N0T2dIZnQvcjlwY3RTVk9Zb2Z0RExNNEw1SncKSFRsMlFjeFYxVkZqMFFqTWIwWHhobnJENkJ6RWJaM2kzVlFxazJQSkFIVTNCSVEwZDdNR0pKV3ZjUjV1aWJxRQpyR1E5dHlTODNlSlpiaENsbVBJeWo5WlYrTUExU21MN21ITVJBRDU3aXZMMGJYRytxZklWZGs4U2JZSVYrSXdyCm9TNEcyaTRCVEZWZEFZOVhlN2EvNTYzVG0rTnREQ0k3bXZBSkRyVmp5VkMyRGg5Y0pCaTBFSVJ0TG5US053bEkKMUtybEFvSUJBQ3czMC9SNGhRMzNUVkltWE13Y2pvQi9WcUlheXBPTGlaYzAvcU9kYk5XNHg4SWtDVEltV2hEWQpZaGpSWG1XbUJwMmhnM25jZEY2MVUyYjR3TzRadFVZSUtBNlFmQmpiNU8rbFI3aHBUbGNoK3p2S2Rua1JTNStaCnRZTlVBdytkcWZ3aTVRMlM1MTNWNENxTkhqcUw3QmQ4NnhiYjRwNWJncFJHK3NPQ2RSOWREUWFRRGV6a3c3K2EKNERidDBjdmZ1ZDQ3a1FhZUpYb3pTeG13V2ZieFVhUmg4b3dBRWpKSkZQVXczaUhiclFod0pIVkNEaDcrQnFrWgpodysydTkwTHo0TW1NblR0Z1dLZlhPK3dHVjJ5U0FHcE13L3c3Zkk0MnhadHM1eXZ5YnMwTHc5VmloSkJZRWJLClo2YUJUVHBvQ1pESXhQMVdPWGczaUJzWDk0dU1BLzBDZ2dFQkFMTXkrRDJRbUR2ZHJIQzdOKy9wdEk0RFhBNjUKUGVodHhvYTNwNGJDbGJHSnBXQUdOTHNYa1l2cDJDSVRVVW1XclZFa3k4ZFlPaFJGbUJaWUJqMU5tUkRFU1F1UQpHNnVhQWIyT0V0aCtkZnNDaWdjalVZQ0w3VFE0K1h2NnJORHdrOStnVDR6RnB3YzMrRmc5ZTg1MUxyN0J4TDRhCnd2cjEyMGhwN3ZaUFEzRERnS20wOGVtWWpzbmVxUUN6eHkyQW02SFdNYkJyT0hHMDFDR2FzS2JCM0lHSGM0YnYKamo4c2NEZHFUTmxDR3doOWNmTjVCdnUrKzF4OE93R3kxVitWMmZrSGpFOVdqU0R1Zm90MUt5Zm5xcDNITGg2TgpvM2NHa1kxN0tyYzE2R1k2TmxpUDJMSkRRZXdIMVZnekpaK29NbFo1aDltK1pUa013U2pweHFqcTJhOD0KLS0tLS1FTkQgUlNBIFBSSVZBVEUgS0VZLS0tLS0K\n    token: nyz16g279hzs2bpq52tpho3hvz4or7dhy6uqk4bf4o8q0xyt770zzon9q5z6hzhgzqgmavq95qapepiijtpd0y556xw1o2vrbhwflrd6j7lqc3stp65gp15ljxpu2wr8\n"
    },
    "Addons": {
      "KeyValueList": null
    },
    "Status": "Active",
    "CreatedTime": "2026-12-15T08:10:04Z",
    "KeyValueList": [
      {
        "key": "Location",
        "value": "koreasouth"
      },
      {
        "key": "Identity",
        "value": "{principalId:45eb252b-e16c-49b2-997a-ab89004d00c6,tenantId:fb98dda1-32ff-48eb-a489-62777cd9ccd8,type:SystemAssigned}"
      },
      {
        "key": "Kind",
        "value": "Base"
      },
      {
        "key": "Properties",
        "value": "{agentPoolProfiles:[{count:2,currentOrchestratorVersion:1.35.8,eTag:d66ff21a-069a-4eba-86bc-c91499b29fb0,enableAutoScaling:false,enableFIPS:false,enableNodePublicIP:true,kubeletDiskType:OS,maxPods:110,mode:System,name:workers1,nodeImageVersion:AKSUbuntu-2404gen2containerd-202611.27.0,orchestratorVersion:1.35.8,osDiskSizeGB:100,osDiskType:Managed,osSKU:Ubuntu,osType:Linux,powerState:{code:Running},provisioningState:Succeeded,scaleDownMode:Delete,securityProfile:{enableSecureBoot:false,enableVTPM:false,sshAccess:LocalUser},type:VirtualMachineScaleSets,upgradeSettings:{maxSurge:10%,maxUnavailable:0},vmSize:Standard_B4als_v2,vnetSubnetID:/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/koreasouth/providers/Microsoft.Network/virtualNetworks/tb3d5ipl5l8qpq589jh7/subnets/tbqegoal58pfe1fa4vup}],autoUpgradeProfile:{nodeOSUpgradeChannel:NodeImage},azurePortalFQDN:dns-1797322212549300039-23nzgiud.portal.hcp.koreasouth.azmk8s.io,bootstrapProfile:{artifactSource:Direct},currentKubernetesVersion:1.35.8,dnsPrefix:dns-1797322212549300039,enableRBAC:true,fqdn:dns-1797322212549300039-23nzgiud.hcp.koreasouth.azmk8s.io,hostedSystemProfile:{enabled:false},identityProfile:{kubeletidentity:{clientId:30b95525-277e-4677-8847-c0d295900ca6,objectId:3e1c7af6-8328-4801-8723-6cb1b29968cc,resourceId:/subscriptions/AZURE_SUBSCRIPTION_ID/resourcegroups/CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth/providers/Microsoft.ManagedIdentity/userAssignedIdentities/tb8rdrn4mm9kh8ikttdb-agentpool}},ingressProfile:{webAppRouting:{dnsZoneResourceIds:[/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/koreasouth/providers/Microsoft.Network/dnszones/tb8rdrn4mm9kh8ikttdb.com],enabled:true,gatewayAPIImplementations:{appRoutingIstio:{mode:Disabled}},identity:{clientId:95354951-f637-4b84-a88f-dbb354e17a1b,objectId:0a7b3ed5-00f4-4722-8f39-696f7ab244bf,resourceId:/subscriptions/AZURE_SUBSCRIPTION_ID/resourcegroups/CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth/providers/Microsoft.ManagedIdentity/userAssignedIdentities/webapprouting-tb8rdrn4mm9kh8ikttdb},nginx:{defaultIngressControllerType:AnnotationControlled}}},kubernetesVersion:1.35.8,linuxProfile:{adminUsername:cb-user,ssh:{publicKeys:[{keyData:ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAACAQCljXRCwxLI7lKVENx8bT4Dj9o2+8rVWuz5mFd7QdpR3b07nrpsWXAvV4jcFqcRxsiaC2iewu8lrF/Bj1PSu1HEP6wBPfBGLO+C40OFRup5dvCds4aNw9bP8wzH7tvFT3hEeoKmuRPTcqnoIy7KLjYk8jBMNUKaKg6CpYr53KdlvVP8Tws1OamdZUEub64BkfXMA+NeHX/kJOnvbLzz/4ZWyJMXEwZG1z4JHXW8c0YKN46pdbDdjobgiKy7OLFFz1vjdqMwVk+k35IrKxKxPJDQND2JOVk9w/yjNFGTNfdUiuh5lCLgQc+tBxEgL/WKBs4eF8rNqZ/cvlxlqV21EgDUpI9hvK9tSL81pKK/ltXjJx5CNSWm+DWdDFe93silNVenxRcZR3I8TPxeKFq9gIrAqdpukFhsGjPGSzjYrxFUlE3+DZcaBwqaeqpawGm09BluzN4EP/NBE6TgGtVNnptHKeAbALc+k0mKsrNtTl91SoY93X1YAnDZc9I5eJN9a09Pb9CyOSe/a79j8FRnazb/7sPcQnywsSwFFNudrutMCDrMdanYFJ3vDdztp6ripKhc+dWv3iLZ8HIHn4gdwC4OCUoXf3fdLwgh0NoEmyZ+74+tDrMcAdrAi69HDXxj3WswugwEkO/PLzC31S4xPq1n91Sap/f9uBTF7qUVg1eXuQ==\\n}]}},maxAgentPools:100,metricsProfile:{costAnalysis:{enabled:false}},networkProfile:{dnsServiceIP:10.1.0.10,ipFamilies:[IPv4],loadBalancerProfile:{backendPoolType:nodeIPConfiguration,effectiveOutboundIPs:[{id:/subscriptions/AZURE_SUBSCRIPTION_ID/resourceGroups/CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth/providers/Microsoft.Network/publicIPAddresses/08559177-5d36-4876-ad7c-e13063b0ebed}],managedOutboundIPs:{count:1}},loadBalancerSku:standard,networkDataplane:azure,networkPlugin:azure,networkPolicy:azure,outboundType:loadBalancer,serviceCidr:10.1.0.0/16,serviceCidrs:[10.1.0.0/16]},nodeProvisioningProfile:{mode:Manual},nodeResourceGroup:CB_koreasouth_tb8rdrn4mm9kh8ikttdb_koreasouth,oidcIssuerProfile:{enabled:true,issuerURL:https://koreasouth.oic.prod-aks.azure.com/fb98dda1-32ff-48eb-a489-62777cd9ccd8/5f37adb7-45e0-4a12-94c8-2db5935a2796/},powerState:{code:Running},provisioningState:Succeeded,resourceUID:6b20f5e8371e7500017520f5,securityProfile:{},servicePrincipalProfile:{clientId:msi},storageProfile:{diskCSIDriver:{enabled:true},fileCSIDriver:{enabled:true},snapshotController:{enabled:true}},supportPlan:KubernetesOfficial,windowsProfile:{adminUsername:azureuser,enableCSIProxy:true},workloadAutoScalerProfile:{}}"
      },
      {
        "key": "SKU",
        "value": "{name:Base,tier:Standard}"
      },
      {
        "key": "Tags",
        "value": "{createdAt:1797322204,ownerCluster:tb8rdrn4mm9kh8ikttdb,sshkey:tbif8ur7nenflge4bos2}"
      },
      {
        "key": "ETag",
        "value": "d6653f84-ad5e-456b-81e8-78c85882d4fc"
      },
      {
        "key": "ID",
        "value": "/subscriptions/AZURE_SUBSCRIPTION_ID/resourcegroups/koreasouth/providers/Microsoft.ContainerService/managedClusters/tb8rdrn4mm9kh8ikttdb"
      },
      {
        "key": "Name",
        "value": "tb8rdrn4mm9kh8ikttdb"
      },
      {
        "key": "Type",
        "value": "Microsoft.ContainerService/ManagedClusters"
      }
    ]
  }
}
```

</details>

