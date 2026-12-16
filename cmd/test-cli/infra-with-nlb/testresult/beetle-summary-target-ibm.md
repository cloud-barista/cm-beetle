# Target Cloud Infrastructure Summary

**Generated At:** 2026-12-16 06:42:34

**Namespace:** mig01

**Infra Name:** my06-infra101

---

## Overview

| Property | Value |
|----------|-------|
| **Infra Name** | my06-infra101 |
| **Description** | NLB-aware recommended infrastructure for cloud migration |
| **Status** | Running:3 (R:3/3) |
| **Target Cloud** | IBM |
| **Target Region** | au-syd |
| **Total VMs** | 3 |
| **Running VMs** | 3 |
| **Stopped VMs** | 0 |
| **Total NLBs** | 1 |

## Compute Resources

### VM Specifications

| Name | vCPUs | Memory (GiB) | GPU | Architecture | Disk Type | Cost/Hour (USD) | VMs Using This Spec |
|------|-------|--------------|-----|--------------|-----------|-----------------|---------------------|
| bx2-4x16 | 4 | 16.0 | - | x86_64 |  | $0.2470 | 2 |
| cx2-2x4 | 2 | 4.0 | - | x86_64 |  | $0.1090 | 1 |

### VM Images

| Name | Distribution | OS Type | OS Platform | Architecture | Root Disk Type | Root Disk Size | VMs Using This Image |
|------|--------------|---------|-------------|--------------|----------------|----------------|----------------------|
| r026-6245bce7-1353-421f-9eb8-47aa0ed18c50 | Ubuntu Linux 22.04 LTS Jammy Jellyfish Minimal Install (amd64) | Ubuntu 22.04 | Linux/UNIX | x86_64 | NA | 10 GB | 3 |

### Virtual Machines

| VM Name | CSP VM ID | Status | Spec (vCPU, Memory GiB) | Image | Misc |
|---------|-----------|--------|-------------------------|-------|------|
| my06-ng-influxdb-back-1 | 02h7_7eb7b35a-75da-420d-876f-7cec8ce5fd4e | Running | 4 vCPU, 16.0 GiB | Ubuntu Linux 22.04 LTS Jammy Jellyfish Minimal Install (amd64) (Ubuntu Linux 22.04 LTS Jammy Jellyfish Minimal Install (amd64)) | **VNet:** my06-mig-vnet-01<br>**Subnet:** my06-mig-subnet-01<br>**Public IP:** 159.23.102.83<br>**Private IP:** 10.0.1.5<br>**SGs:** my06-mig-sg-01<br>**SSH:** my06-mig-sshkey-01 |
| my06-ng-influxdb-back-2 | 02h7_a03ee807-7406-434b-8456-24b970492de1 | Running | 4 vCPU, 16.0 GiB | Ubuntu Linux 22.04 LTS Jammy Jellyfish Minimal Install (amd64) (Ubuntu Linux 22.04 LTS Jammy Jellyfish Minimal Install (amd64)) | **VNet:** my06-mig-vnet-01<br>**Subnet:** my06-mig-subnet-01<br>**Public IP:** 159.23.93.93<br>**Private IP:** 10.0.1.4<br>**SGs:** my06-mig-sg-01<br>**SSH:** my06-mig-sshkey-01 |
| my06-ng-ip-10-0-1-30-62161624-1 | 02h7_48a4b265-75ed-4438-935d-72def5eb1c4c | Running | 2 vCPU, 4.0 GiB | Ubuntu Linux 22.04 LTS Jammy Jellyfish Minimal Install (amd64) (Ubuntu Linux 22.04 LTS Jammy Jellyfish Minimal Install (amd64)) | **VNet:** my06-mig-vnet-01<br>**Subnet:** my06-mig-subnet-01<br>**Public IP:** 159.23.90.174<br>**Private IP:** 10.0.1.6<br>**SGs:** my06-mig-sg-02<br>**SSH:** my06-mig-sshkey-01 |


## Network Resources

### Virtual Networks (VPC/VNet)

#### VNet: my06-mig-vnet-01

| Property | Value |
|----------|-------|
| **Name** | my06-mig-vnet-01 |
| **CSP VNet ID** | r026-4c6e1614-e43c-4eb9-9dc9-990ca4c18fbb |
| **CIDR Block** | 10.0.0.0/21 |
| **Connection** | ibm-au-syd |
| **Subnet Count** | 1 |

**Subnets:**

| Name | CSP Subnet ID | CIDR Block | Zone |
|------|---------------|------------|------|
| my06-mig-subnet-01 | 02h7-34817ffb-90f8-4b61-9f63-386f42deaa66 | 10.0.1.0/24 | au-syd-1 |

### Network Load Balancers (NLB)

#### NLB: my06-ng-influxdb-back

| Property | Value |
|----------|-------|
| **Name** | my06-ng-influxdb-back |
| **CSP NLB Name** | tbi35ve3vrn8kk89m2e3 |
| **CSP NLB ID** | r026-cd8f2e74-1ada-4b44-86e2-16fec5ea67bf |
| **Type / Scope** | PUBLIC / REGION |
| **Connection** | ibm-au-syd |
| **Listener** | TCP:9999 (DNS: cd8f2e74-au-syd.lb.appdomain.cloud, IP: 159.23.90.178) |
| **Target Group** | TCP:8086 (Node Group: my06-ng-influxdb-back, 2 nodes) |
| **Health Checker** | TCP:8086 (Interval: 10s, Timeout: 5s, Threshold: 3) |

**Target Group Nodes:**

| Node Name | CSP VM ID | Private IP | Public IP | Status |
|-----------|-----------|------------|-----------|--------|
| my06-ng-influxdb-back-1 | 02h7_7eb7b35a-75da-420d-876f-7cec8ce5fd4e | 10.0.1.5 | 159.23.102.83 | Running |
| my06-ng-influxdb-back-2 | 02h7_a03ee807-7406-434b-8456-24b970492de1 | 10.0.1.4 | 159.23.93.93 | Running |


## Security Resources

### SSH Keys

| Name | CSP SSH Key ID | Username | Fingerprint |
|------|----------------|----------|-------------|
| my06-mig-sshkey-01 | r026-520bc6c6-1c8a-4043-bab9-62dc6f7a6e5f |  | SHA256:T38yyNpmL834QMPU1PigkWLpqKI8PnB/1td7N/Vc758 |

### Security Groups

#### Security Group: my06-mig-sg-01

| Property | Value |
|----------|-------|
| **Name** | my06-mig-sg-01 |
| **CSP Security Group ID** | r026-96c8a19e-77ea-4c1c-86e4-68bb18bf5fb8 |
| **VNet** | my06-mig-vnet-01 |
| **Rule Count** | 6 rules |

**Security Group Rules:**

| Direction | Protocol | Port Range | CIDR |
|-----------|----------|------------|------|
| inbound | TCP | 22 | 0.0.0.0/0 |
| inbound | TCP | 8086 | 10.0.0.0/16 |
| inbound | ALL |  | 10.0.0.0/16 |
| inbound | TCP | 9999 | 0.0.0.0/0 |
| inbound | TCP | 8086 | 0.0.0.0/0 |
| outbound | ALL |  | 0.0.0.0/0 |

#### Security Group: my06-mig-sg-02

| Property | Value |
|----------|-------|
| **Name** | my06-mig-sg-02 |
| **CSP Security Group ID** | r026-f33e0af4-64d4-43bd-8f3d-4595cfa379d1 |
| **VNet** | my06-mig-vnet-01 |
| **Rule Count** | 4 rules |

**Security Group Rules:**

| Direction | Protocol | Port Range | CIDR |
|-----------|----------|------------|------|
| inbound | TCP | 22 | 0.0.0.0/0 |
| inbound | TCP | 9999 | 0.0.0.0/0 |
| inbound | ALL |  | 10.0.0.0/16 |
| outbound | ALL |  | 0.0.0.0/0 |


## Cost Estimation

### Total Cost Summary

| Period | Cost (USD) |
|--------|------------|
| **Per Hour** | $0.6030 |
| **Per Day** | $14.47 |
| **Per Month (30 days)** | $434.16 |

### Cost by Region

| CSP | Region | VM Count | Cost/Hour (USD) | Cost/Month (USD) |
|-----|--------|----------|-----------------|------------------|
| IBM | au-syd | 3 | $0.6030 | $434.16 |

### Cost by Virtual Machine

| VM Name | Spec | Cost/Hour (USD) | Cost/Month (USD) |
|---------|------|-----------------|------------------|
| my06-ng-influxdb-back-1 | bx2-4x16 | $0.2470 | $177.84 |
| my06-ng-influxdb-back-2 | bx2-4x16 | $0.2470 | $177.84 |
| my06-ng-ip-10-0-1-30-62161624-1 | cx2-2x4 | $0.1090 | $78.48 |


