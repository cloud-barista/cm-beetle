# Target Cloud Infrastructure Summary

**Generated At:** 2026-12-16 06:33:21

**Namespace:** mig01

**Infra Name:** my03-infra101

---

## Overview

| Property | Value |
|----------|-------|
| **Infra Name** | my03-infra101 |
| **Description** | NLB-aware recommended infrastructure for cloud migration |
| **Status** | Running:3 (R:3/3) |
| **Target Cloud** | GCP |
| **Target Region** | asia-northeast3 |
| **Total VMs** | 3 |
| **Running VMs** | 3 |
| **Stopped VMs** | 0 |
| **Total NLBs** | 1 |

## Compute Resources

### VM Specifications

| Name | vCPUs | Memory (GiB) | GPU | Architecture | Disk Type | Cost/Hour (USD) | VMs Using This Spec |
|------|-------|--------------|-----|--------------|-----------|-----------------|---------------------|
| n4-standard-4 | 4 | 16.0 | - | x86_64 |  | $0.2330 | 2 |
| n2-highcpu-2 | 2 | 2.0 | - | x86_64 |  | $0.0921 | 1 |

### VM Images

| Name | Distribution | OS Type | OS Platform | Architecture | Root Disk Type | Root Disk Size | VMs Using This Image |
|------|--------------|---------|-------------|--------------|----------------|----------------|----------------------|
| https://www.googleapis.com/compute/v1/projects/ubuntu-os-cloud/global/images/ubuntu-2204-jammy-v20261021 | Canonical, Ubuntu, 22.04 LTS, amd64 jammy image built on 2026-10-21 | Ubuntu 22.04 | Linux/UNIX | x86_64 | NA | 10 GB | 3 |

### Virtual Machines

| VM Name | CSP VM ID | Status | Spec (vCPU, Memory GiB) | Image | Misc |
|---------|-----------|--------|-------------------------|-------|------|
| my03-ng-influxdb-back-1 | tbortuc6jlmiqnktcn3p | Running | 4 vCPU, 16.0 GiB | Canonical, Ubuntu, 22.04 LTS, amd64 jammy image built on 2026-10-21 (Canonical, Ubuntu, 22.04 LTS, amd64 jammy image built on 2026-10-21) | **VNet:** my03-mig-vnet-01<br>**Subnet:** my03-mig-subnet-01<br>**Public IP:** 34.47.87.244<br>**Private IP:** 10.0.1.4<br>**SGs:** my03-mig-sg-01<br>**SSH:** my03-mig-sshkey-01 |
| my03-ng-influxdb-back-2 | tbgor8cl2408k0a1agb9 | Running | 4 vCPU, 16.0 GiB | Canonical, Ubuntu, 22.04 LTS, amd64 jammy image built on 2026-10-21 (Canonical, Ubuntu, 22.04 LTS, amd64 jammy image built on 2026-10-21) | **VNet:** my03-mig-vnet-01<br>**Subnet:** my03-mig-subnet-01<br>**Public IP:** 34.22.85.129<br>**Private IP:** 10.0.1.3<br>**SGs:** my03-mig-sg-01<br>**SSH:** my03-mig-sshkey-01 |
| my03-ng-ip-10-0-1-30-62161624-1 | tbjgtp5c5mndacpkqh7a | Running | 2 vCPU, 2.0 GiB | Canonical, Ubuntu, 22.04 LTS, amd64 jammy image built on 2026-10-21 (Canonical, Ubuntu, 22.04 LTS, amd64 jammy image built on 2026-10-21) | **VNet:** my03-mig-vnet-01<br>**Subnet:** my03-mig-subnet-01<br>**Public IP:** 34.64.71.188<br>**Private IP:** 10.0.1.2<br>**SGs:** my03-mig-sg-02<br>**SSH:** my03-mig-sshkey-01 |


## Network Resources

### Virtual Networks (VPC/VNet)

#### VNet: my03-mig-vnet-01

| Property | Value |
|----------|-------|
| **Name** | my03-mig-vnet-01 |
| **CSP VNet ID** | tbojugb3b7v790sfql9s |
| **CIDR Block** | 10.0.0.0/21 |
| **Connection** | gcp-asia-northeast3 |
| **Subnet Count** | 1 |

**Subnets:**

| Name | CSP Subnet ID | CIDR Block | Zone |
|------|---------------|------------|------|
| my03-mig-subnet-01 | tbru7u1f1k3ck3d63cmt | 10.0.1.0/24 |  |

### Network Load Balancers (NLB)

#### NLB: my03-ng-influxdb-back

| Property | Value |
|----------|-------|
| **Name** | my03-ng-influxdb-back |
| **CSP NLB Name** | tbbu0tsog5rcollfm18r |
| **CSP NLB ID** | tbbu0tsog5rcollfm18r |
| **Type / Scope** |  / REGION |
| **Connection** | gcp-asia-northeast3 |
| **Listener** | TCP:8086 (IP: 34.64.77.164) |
| **Target Group** | TCP:8086 (Node Group: my03-ng-influxdb-back, 2 nodes) |
| **Health Checker** | HTTP:8086 (Interval: 10s, Timeout: 10s, Threshold: 3) |

**Target Group Nodes:**

| Node Name | CSP VM ID | Private IP | Public IP | Status |
|-----------|-----------|------------|-----------|--------|
| my03-ng-influxdb-back-1 | tbortuc6jlmiqnktcn3p | 10.0.1.4 | 34.47.87.244 | Running |
| my03-ng-influxdb-back-2 | tbgor8cl2408k0a1agb9 | 10.0.1.3 | 34.22.85.129 | Running |


## Security Resources

### SSH Keys

| Name | CSP SSH Key ID | Username | Fingerprint |
|------|----------------|----------|-------------|
| my03-mig-sshkey-01 | tblbfe5j65sam2b4gie7 |  |  |

### Security Groups

#### Security Group: my03-mig-sg-01

| Property | Value |
|----------|-------|
| **Name** | my03-mig-sg-01 |
| **CSP Security Group ID** | tbb5l1l2cge38prqd0eq |
| **VNet** | my03-mig-vnet-01 |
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

#### Security Group: my03-mig-sg-02

| Property | Value |
|----------|-------|
| **Name** | my03-mig-sg-02 |
| **CSP Security Group ID** | tbhvktje5qqhgoq7654u |
| **VNet** | my03-mig-vnet-01 |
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
| **Per Hour** | $0.5580 |
| **Per Day** | $13.39 |
| **Per Month (30 days)** | $401.75 |

### Cost by Region

| CSP | Region | VM Count | Cost/Hour (USD) | Cost/Month (USD) |
|-----|--------|----------|-----------------|------------------|
| GCP | asia-northeast3 | 3 | $0.5580 | $401.75 |

### Cost by Virtual Machine

| VM Name | Spec | Cost/Hour (USD) | Cost/Month (USD) |
|---------|------|-----------------|------------------|
| my03-ng-influxdb-back-1 | n4-standard-4 | $0.2330 | $167.73 |
| my03-ng-influxdb-back-2 | n4-standard-4 | $0.2330 | $167.73 |
| my03-ng-ip-10-0-1-30-62161624-1 | n2-highcpu-2 | $0.0921 | $66.29 |


