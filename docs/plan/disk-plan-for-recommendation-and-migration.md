# Root Disk 및 Data Disk 정식 지원을 위한 분석 및 구현 계획

## 1. 목표 및 배경

현재 CM-Beetle은 온프레미스 인프라 모델(`imdl/on-premise-model/node.go`)에 `RootDisk`와 `DataDisks`를 모두 정의하고 있으나, 클라우드 모델, 추천, 사전 검증, 마이그레이션 실행, 리포트 및 Beetle UX Lab UI에서는 다음과 같은 불완전한 부분들이 존재한다.

1. **Root Disk 로직 분산 및 노후화**: `pkg/core/recommendation/infra.go`의 `getCspMinRootDiskSizeGB()` 하드코딩과 GPU 최소 용량(`100GB`) 상수가 5개 추천 파이프라인(`infra.go`, `infra-gpu.go`, `infra-with-nlb.go`, `infra-gpu-nlb.go`, `k8s-infra.go`)에 중복 분산되어 있다. 또한 OS 이미지의 최소 디스크 크기(`OSDiskSizeGB`), OS별 예외(`byOS`), CSP 상한(`max`), 증분 단위(`step`), 이산 허용 목록(`allowed`), Spec 패턴 제약(`specPatterns`)이 반영되지 않아 일부 CSP(예: KT Linux, IBM, GCP Hyperdisk 전용 시리즈)에서 프로비저닝 실패 위험이 있다.
2. **Data Disk 파이프라인 공백**: 온프레미스 모델과 UI 리파인먼트 단계까지만 `DataDisks`가 존재하며, 클라우드 추천, 사전 검증, Tumblebug 클라이언트, 마이그레이션 실행/수정/삭제, 리포트, 비용 차트에는 정식 처리 경로가 구현되어 있지 않다.
3. **CB-Tumblebug `v0.14.0` 및 CB-Spider `v0.14.0` 역량 미연동**: CB-Tumblebug `v0.14.0`은 이미 `assets/diskinfo.yaml`을 단일 진실 공급원으로 삼는 조회 API(`GET /tumblebug/disk/support`, `GET /ns/{nsId}/resources/spec/{specId}/diskOptions`)와 DataDisk 라이프사이클 API를 제공하고 있다. 반면 CM-Beetle은 이를 연동하지 않고 과거 하드코딩에 의존하고 있다.

본 문서는 **공통 디스크 도메인 모듈(`pkg/disk`)**을 신설해 Root Disk 처리를 일원화하고, 목표 VM 기준 1:1 Data Disk 추천, 검증, 생성/부착, 분리(Detach), 확장(Upsize), 삭제(Delete 및 Infra 삭제 연동), 리포트 및 UI까지 정식 지원하기 위한 분석 결과와 단계별 구현 계획을 정의한다.

---

## 2. 확정된 핵심 설계 결정 (Design Decisions)

| ID     | 결정 항목                                     | 확정 방안                                                                                                                                                                                                         | 근거 및 비고                                                                                                                                                                                                                                              |
| :----- | :-------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **D1** | **Data Disk 모델 및 그룹핑 정책**             | `RecommendedInfra.TargetDataDiskList` + `CreateNodeGroupReq.DataDiskIds` 조합 사용. Data Disk 보유 노드의 `NodeGroupSize > 1` 그룹핑을 금지하지 않으며, Infra(VM) 생성 후 각 목표 VM(`node.Id`)마다 1:1 생성/부착 | `TargetVNet`/`TargetSecurityGroupList`/`TargetNlbList`와 대칭되는 `imdl` 구조 유지. `NodeGroupSize == 1`과 `> 1` 모두 동일하게 동작하며, 단 이미 생성된 단일 볼륨 ID(`CreateNodeGroupReq.DataDiskIds`)를 직접 참조하는 경우만 `NodeGroupSize == 1`로 제한 |
| **D2** | **Root Disk CSP 상한 초과 정책**              | CSP 최대 허용값(IBM 250GB, KT Linux 100GB, Alibaba 2048GB, Azure 4095GB 등) 초과 시 상한으로 클램핑하고 `ValidationIssue(SeverityWarning)` 및 `Description`에 안내만 기록                                         | 임의로 Data Disk로 자동 분할하지 않음(`Simple > Complex`, `Clear > Clever` 준수)                                                                                                                                                                          |
| **D3** | **CSP 디스크 제약 메타데이터 조회 전략 및 실패 정책** | CB-Tumblebug `v0.14.0` API(`GET /tumblebug/disk/support`, `GET /ns/{nsId}/resources/spec/{specId}/diskOptions`) 직접 조회 + TTL 인메모리 캐싱 (`DiskCatalogProvider` 인터페이스로 테스트 분리), API 오류 시 **전면 Fail Fast (`No Fallback`)** | `networkinfo.yaml`은 Tumblebug 조회 API 부재로 `pkg/core/recommendation/networkinfo.go`에 임베드했으나, 디스크는 Tumblebug가 공식 REST API와 Spec/Image 결합 결과를 직접 제공하므로 단일 진실 공급원 연동. API 오류는 원인별(버전 < v0.14.0 404, 연결 실패, Spec/Image 미존재)로 즉시 반환하고, `200 OK (Supported: false)`만 미지원 CSP로 정상 분기 |
| **D4** | **Data Disk 라이프사이클 및 Infra 삭제 정책** | Create, Read, Attach, Detach, Upsize(수정), Delete 전체 지원. `DeleteInfra` 시 부착된 Data Disk는 **기본 보존(Detach, `deleteDataDisks=false`)**, 명시적 요청(`deleteDataDisks=true`) 시에만 삭제 | 주요 CSP 표준(`AWS DeleteOnTermination=false`, `Azure DeleteOption=Detach`, `GCP autoDelete=false`, `Alibaba/Tencent DeleteWithInstance=false`)과 일치해 의도치 않은 데이터 유실 방지 |
| **D5** | **OS 내부 포맷 및 마운트 범위**               | 1차 정식 지원 범위는 **IaaS 볼륨 제어 평면(Create / Attach / Detach / Upsize / Delete)** 까지로 한정. OS 내부 파티셔닝, 파일시스템 포맷(`mkfs`), 마운트(`/etc/fstab`)는 후속 과제로 분리                          | CB-Spider `v0.14.0`, CB-Tumblebug `v0.14.0`, CB-MapUI 모두 OS 내부 마운트 없이 순수 볼륨 제어 평면까지만 담당하는 책임 경계와 일치하며, 기존 디스크 오포맷 사고 원천 차단                                                                                 |
| **D6** | **온프레미스 미디어 매핑 및 부분 실패 / 시그니처 정책** | **Root Disk**는 항상 CSP 권장 SSD 우선 선택(`RootDiskSelectable=false`는 미지정, HDD 전용 Spec은 가용 타입 선택), **Data Disk**는 온프레미스 `SSD`/`NVMe`/`HDD` 미디어 매칭(미지정 시 SSD, 제약 시 가용 SSD 대체). `MigrateInfra` 중 1:1 Data Disk 일부 실패 시 생성된 VM과 성공 디스크는 보존하고 실패 상세 에러 반환. Go Exported 함수(`PreflightCheckCspProvisioning`, `DeleteInfra`)는 명시적 인자로 직접 확장 | 대용량 온프레미스 HDD Data Disk의 비용 최적화와 Root Disk 안정성을 동시에 확보하고, 트러블슈팅 리소스를 보존하면서 부분 실패를 숨기지 않음 (REST `DELETE .../infra/{infraId}`는 `?deleteDataDisks=false` 기본값으로 하위 호환 유지) |

---

## 3. 현황 분석

### 3.1 CM-Beetle 소스 코드 및 UI 현황

| 계층                     | 주요 파일                                                                                                                                                                                                                   | Root Disk 현황                                                                                                           | Data Disk 현황                                                   | 핵심 문제점                                                                                                                                         |
| :----------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- |
| **On-Premise Model**     | `imdl/on-premise-model/node.go`                                                                                                                                                                                             | `RootDisk DiskProperty` 정의                                                                                             | `DataDisks []DiskProperty` 정의                                  | `pkg/core/recommendation/sanitize.go`에 `DataDisks` 정제 로직 누락                                                                                  |
| **Cloud Model**          | `imdl/cloud-model/model.go`, `imdl/cloud-model/copied-tb-model.go`                                                                                                                                                          | `CreateNodeGroupReq.RootDiskType`, `RootDiskSize` 정의                                                                   | `DataDiskIds []string`만 존재                                    | `DataDiskReq`, `DataDiskNodeReq`, `DataDiskInfo`, `DataDiskUpsizeReq`, `TargetDataDiskList` 부재                                                    |
| **Tumblebug Client**     | `pkg/client/tumblebug/`                                                                                                                                                                                                     | `ReviewSpecImagePair`, `ReadK8sClusterInfo`만 연동                                                                       | **전면 미구현** (`disk-info.go`, `data-disk.go` 없음)            | `/tumblebug/disk/support`, `/ns/{nsId}/resources/spec/{specId}/diskOptions`, `/ns/{nsId}/resources/dataDisk`, `/node/{nodeId}/dataDisk` 미연동      |
| **Recommendation (VM)**  | `pkg/core/recommendation/infra.go`, `infra-gpu.go`, `infra-with-nlb.go`, `infra-gpu-nlb.go`                                                                                                                                 | `getCspMinRootDiskSizeGB(csp)`와 GPU `100GB` 상수가 7곳에 중복; `RootDiskType`은 빈 문자열 후 `SuggestedSystemDisk` 의존 | **전면 미반영** (`rdbms.go`만 총합 산정에 참조)                  | 온프레미스 SSD/HDD 구분 무시, `OSDiskSizeGB`/`byOS`/`max`/`step`/`allowed`/`specPatterns` 미적용, 구버전 주석/하드코딩 잔존(예: NCP 50GB 고정 가정) |
| **Recommendation (K8s)** | `pkg/core/recommendation/k8s-infra.go`                                                                                                                                                                                      | `ReadK8sClusterInfo` 기반 별도 로직 사용                                                                                 | 미지원                                                           | VM 경로와 디스크 결정 로직 이원화                                                                                                                   |
| **Preflight**            | `pkg/core/recommendation/preflight.go`, `pkg/core/migration/infra.go`                                                                                                                                                       | `ReviewSpecImagePair` 호출 시 **`Zone` 미전달**                                                                          | 해당 없음                                                        | 리전 전체 존 기준 `SuggestedSystemDisk`가 대상 서브넷 존과 불일치 가능                                                                              |
| **Validation**           | `pkg/core/validation/infra.go`, `k8s-infra.go`, `model.go`                                                                                                                                                                  | `k8s-infra.go`에만 `CodeInvalidRootDiskSize` 존재; **`infra.go`에는 디스크 검증 전무**                                   | **전면 미검증**                                                  | 잘못된 타입/크기/스텝/존 불일치 및 `NodeGroupSize > 1` + `DataDiskIds` 충돌 사전 차단 불가                                                          |
| **Naming / DeepCopy**    | `pkg/core/common/naming.go`                                                                                                                                                                                                 | N/A                                                                                                                      | `DeepCopyRecommendedInfra`에 `DataDiskIds` 복사만 존재           | `ApplyNameSeed`, `ValidateComposedNames`에 `TargetDataDiskList` 및 `DataDiskIds` 시드/무결성 검증 누락                                              |
| **Migration / Control**  | `pkg/core/migration/infra.go`, `pkg/api/rest/controller/migration-resource.go`                                                                                                                                              | `CreateInfra`로 전달만 수행                                                                                              | **생성/부착/수정/Detach/삭제 전무**                              | DataDisk 프로비저닝 단계 부재; `DeleteInfra` 시 DataDisk 미정리로 고아 볼륨 발생 위험                                                               |
| **Summary / Report**     | `pkg/core/summary/summary-source.go`, `pkg/core/report/migration-report.go`, `markdown.go`                                                                                                                                  | `summary-source.go`는 정상; **`report`는 `50GB`/`gp2` 하드코딩**                                                         | `summary-source.go`만 합산; 타겟 리포트 누락                     | 실제 프로비저닝된 RootDisk 및 DataDisk 정보가 리포트에 미반영                                                                                       |
| **UI (Beetle UX Lab)**   | `ui/src/components/refine/SourceInfraRefinement.tsx`, `ui/src/components/design/CloudInfraOptimizer.tsx`, `TopologyFlowGraph.tsx`, `CspCostComparisonChart.tsx`, `ui/src/components/operations/MigratedInfraManagement.tsx` | 소스 편집 가능; 타겟은 `rootDiskSize` 숫자 입력만 가능 (`rootDiskType` 선택 불가)                                        | 소스 추가/삭제 UI만 존재; 타겟 설계/토폴로지/비용/운영 관리 전무 | Spec별 가용 디스크 드롭다운, `targetDataDiskList` 편집/시각화/비용 합산, 운영 탭 Data Disk 관리(Attach/Detach/Upsize/Delete) 부재                   |

---

### 3.2 CSP별 Root Disk / Data Disk 자원 제약사항

CB-Tumblebug `v0.14.0`의 `assets/diskinfo.yaml`과 CB-Spider `v0.14.0`의 `cloud-driver-libs/cloudos_meta.yaml` 및 드라이버(`cloud-control-manager/cloud-driver/drivers/*/resources/DiskHandler.go`, `VMHandler.go`) 실측 코드를 기준으로 10개 CSP의 제약을 정리한다.

| CSP           | Root / Data 선택 | 기본 Root / Data 타입                    | 주요 가용 타입 (`cbSpiderName` 별도 표기)                                                                                                 | Root 용량 제약 (GB)                                               | Data 용량 제약 (GB)                                                   | 핵심 제약 및 CB-Spider `v0.14.0` 드라이버 주의사항                                                                                                                                                                                                                                                                                                                 |
| :------------ | :--------------: | :--------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------- | :-------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AWS**       |      O / O       | 이미지 기본(`gp2`) / **`standard`(HDD)** | `gp3`, `gp2`, `st1`(Data), `sc1`(Data), `standard`                                                                                        | `gp3`: 1~65536, `gp2`: 1~16384                                    | `gp3`: 1~65536, `st1`/`sc1`: 125~16384                                | `io1`/`io2`는 Provisioned IOPS 미전달로 생성 불가; `""`/`"default"` 전달 시 Spider `aws/DiskHandler.go`가 `standard`(HDD)로 치환하므로 `gp3` 등 명시 필수; `aws/VMHandler.go`에 디바이스 슬롯 개수 상한 존재                                                                                                                                                       |
| **Azure**     |      O / O       | `Premium_LRS` / `Premium_LRS`            | `Premium_LRS`(`PremiumSSD`), `StandardSSD_LRS`(`StandardSSD`), `Standard_LRS`(`StandardHDD`), `PremiumV2_LRS`(Data), `UltraSSD_LRS`(Data) | **모든 타입 max 4095**, min 30(이미지 의존)                       | SSD: 4~32767, HDD: 32~32767, v2/Ultra: 1~65536                        | `Standard_LRS` OS 디스크 2028-09 퇴역 예정; `UltraSSD_LRS`는 Ultra 지원 VM 필요; `CommonAzureFunc.go`는 `PremiumV2_LRS`/`UltraSSD_LRS` pass-through 지원; `azure/VMHandler.go`는 `StartVM` 후 `AttachList` 호출, OS만 `DeleteOption=Delete`, 축소 불가                                                                                                             |
| **GCP**       |      O / O       | 시리즈 기본 / **`pd-standard`(HDD)**     | `pd-balanced`, `pd-ssd`, `pd-standard`, `pd-extreme`, `hyperdisk-balanced`, `hyperdisk-extreme`/`throughput`/`ml`(Data)                   | PD: 10~65536 (`pd-extreme`: 500~), `hyperdisk-balanced`: 4~65536  | PD: 10~65536, `hyperdisk-throughput`: 2048~32768                      | **머신 시리즈 강결합**: `c3-*`/`c4-*`/`n4-*`/`x4-*`/`a3-*`/`a4-*` 등은 `hyperdisk-balanced` 필수(`pd-*` 불가), `e2-*`는 `hyperdisk-*` 불가; `gcp/DiskHandler.go` 기본값이 `pd-standard`(HDD)이므로 `pd-balanced` 등 명시 필수                                                                                                                                      |
| **Alibaba**   |      O / O       | `cloud_essd` / `cloud_essd`              | `cloud_essd`, `cloud_auto`, `cloud_essd_entry`, `cloud_efficiency`, `cloud_ssd`, `cloud`                                                  | **모든 타입 max 2048**, `cloud_essd`: min 20, `cloud_auto`: min 1 | `cloud_essd`/`auto`: 20(1)~65536, `entry`: 10~32768                   | Zone별 재고/지원 편차 큼(`cloud`/`efficiency`/`ssd` 다수 존 퇴역) -> `reviewSpecImagePair(zone)` 필수; `alibaba/DiskHandler.go`는 `CreateDisk` 시 `DescribeAvailableResource`로 존 검증, `AttachDisk`는 VM `Running`/`Suspended` 상태만 허용; `cloud_essd_entry`는 `ecs.u1-*`/`ecs.e-*` 전용; ESSD는 PL1 고정                                                      |
| **Tencent**   |      O / O       | `CLOUD_PREMIUM` / `CLOUD_PREMIUM`        | `CLOUD_PREMIUM`, `CLOUD_SSD`, `CLOUD_HSSD`, `CLOUD_BSSD`                                                                                  | **min 50**                                                        | `CLOUD_PREMIUM`: 10~32000 (**step 10**), 기타: 20~32000 (**step 10**) | `CLOUD_HSSD`는 `S5.*`/`M5.*`/`SA2.*`/`S6.*` 등 신세대 전용; **`CLOUD_TSSD` 단독 생성 불가**; DataDisk **10GB 배수 필수**                                                                                                                                                                                                                                           |
| **IBM**       |      O / O       | `general-purpose` / `general-purpose`    | `general-purpose`, `5iops-tier`, `10iops-tier`, `sdp`                                                                                     | **10~250** (대부분 stock 이미지 min 100, **max 250**)             | `gp`: 10~16000, `5iops`: ~9600, `10iops`: ~4800, `sdp`: ~32000        | **Root Disk 250GB 상한 주의**; `custom` 프로파일 불가(IOPS 미지원); `sdp`는 계정/리전 allowlist 필요                                                                                                                                                                                                                                                               |
| **NCP (VPC)** |      O / O       | `CB1` / `FB1`                            | `CB1`(Spider: `HDD`), `FB1`(Spider: `SSD`, Data 전용)                                                                                     | `CB1`만 가능: **10~2000 (step 10)**                               | `CB1`: 10~16380 (**step 10**), `FB1`: 100~16380 (**step 10**)         | **10GB 배수 필수**; Root는 `CB1`만 허용; Tumblebug `ToCBSpiderDiskType` 사용 필수(`CB1`<->`HDD`, `FB1`<->`SSD` 역매핑); `ncp/VMHandler.go`는 `StartVM` 시 `DataDiskIIDs` 미처리(AttachDisk만 가능); 참고로 `cloudos_meta.yaml`과 `ncp/DiskHandler.go` 주석은 KVM 최소 `100GB`를 명시하나 Tumblebug `diskinfo.yaml`은 `CB1 min 10GB`로 차이가 있어 실환경 검증 필요 |
| **NHN**       |      O / O       | `General HDD` / `General HDD`            | `General SSD`(`General_SSD`), `General HDD`(`General_HDD`)                                                                                | **20~2000** (Windows `byOS`: **50~2000**)                         | 10~2048                                                               | **`u2.*` flavor는 `General HDD`만 지원**; Windows는 최소 50GB; `nhn/DiskHandler.go`는 `General_SSD`/`General_HDD`만 인식하므로 Tumblebug `ToCBSpiderDiskType` 필수; 참고로 `cloudos_meta.yaml` Root max `1000GB` vs Tumblebug `2000GB` 차이 존재                                                                                                                   |
| **KT (D1)**   |      O / O       | `SSD` / `SSD`                            | `SSD`, `HDD`                                                                                                                              | **이산 허용값만 가능**: Linux `[50, 100]`, Windows `[100, 150]`   | 10~2000 (**step 10**)                                                 | **Linux `150GB` 등 허용 외 크기 즉시 거부**; 서버당 최대 13개 볼륨; DataDisk 10GB 배수; **`KTDriver.go` `ZoneBasedControl = false`**(CreateDisk 시 Zone 지정 주의); `kt/VMHandler.go` `StartVM` `DataDiskIIDs` 미지원; `kt/DiskHandler.go` `CreateDisk`는 `VolumeType` 미전달(Cinder 기본 생성) 및 **`ChangeDiskSize()` 미지원**                                   |
| **OpenStack** |      X / X       | flavor/이미지 결정 / `default`           | `default`                                                                                                                                 | 커스터마이즈 불가                                                 | 1~1000 (프로젝트 쿼터 의존)                                           | `rootDiskSelectable: false`, `dataDiskSelectable: false`; `openstack/VMHandler.go`는 `StartVM` 후 `AttachList` 호출                                                                                                                                                                                                                                                |

---

### 3.3 CSP별 VM 종료 시 부착 Data Disk 삭제 정책 비교

| CSP                 | 공식 파라미터 / 정책 명칭                | Root(OS) Disk 기본값 | 부착 Data Disk 기본값        | CB-Spider `v0.14.0` 드라이버 확인 내용                                    |
| :------------------ | :--------------------------------------- | :------------------- | :--------------------------- | :------------------------------------------------------------------------ |
| **AWS EC2**         | `DeleteOnTermination` (`true`/`false`)   | `true` (함께 삭제)   | **`false` (Detach 후 보존)** | 별도 생성 후 Attach된 EBS 볼륨은 VM 종료 시 `available`로 보존            |
| **Azure VM**        | `deleteOption` (`Delete`/`Detach`)       | `Delete`             | **`Detach` (보존)**          | `azure/VMHandler.go`에서 OS 디스크에만 `DiskDeleteOptionTypesDelete` 적용 |
| **GCP GCE**         | `autoDelete` (`true`/`false`)            | `true` (함께 삭제)   | **`false` (보존)**           | `gcp/VMHandler.go`에서 Boot Disk에만 `AutoDelete: true` 적용              |
| **Alibaba ECS**     | `DeleteWithInstance` (`true`/`false`)    | `true` (함께 삭제)   | **`false` (보존)**           | `alibaba/VMHandler.go`에 `DeleteWithInstance = false` 명시                |
| **Tencent CVM**     | `DeleteWithInstance` (`true`/`false`)    | `true` (함께 삭제)   | **`false` (보존)**           | 독립 CBS 볼륨은 인스턴스 종료 시 Detach 후 보존                           |
| **IBM Cloud VPC**   | `delete_volume` (`true`/`false`)         | `true` (함께 삭제)   | **`false` (보존)**           | Data volume attachment 기본값 `false`                                     |
| **OpenStack / NHN** | `delete_on_termination` (`true`/`false`) | `true` (함께 삭제)   | **`false` (보존)**           | `openstack/VMHandler.go`, `nhn/VMHandler.go` 모두 Boot만 `true`           |
| **NCP / KT**        | 별도 자동 삭제 옵션 없음                 | 함께 삭제            | **보존 (Detach 상태 유지)**  | 독립 생성된 블록 스토리지는 서버 삭제 시 유지                             |

---

### 3.4 CB-Tumblebug (`v0.14.0`), CB-Spider (`v0.14.0`), CB-MapUI 아키텍처 제약

1. **Multi-Node NodeGroup(`NodeGroupSize > 1`)과 `DataDiskIds`의 구조적 충돌**:
   - CB-Tumblebug `provisioning.go`의 `CreateNodeObject`는 `nodeRequest.DataDiskIds`를 동일 NodeGroup 내 모든 VM(`0..NodeGroupSize-1`)에 그대로 복사한다.
   - 클라우드 블록 볼륨은 1:1 독점 부착이므로 `NodeGroupSize > 1`일 때 `CreateInfra` 요청에 `DataDiskIds`를 직접 전달하면 2번째 VM부터 실패한다.
2. **`StartVM` 시 `DataDiskIIDs` 미지원 드라이버와 Post-Create Attach 필수성**:
   - CB-Spider `v0.14.0`에서 `ncp`, `kt`, `oracle` 드라이버는 `StartVM` 시 `vmReqInfo.DataDiskIIDs`를 처리하지 않는다. 특히 NCP KVM은 서버 생성 시 블록 스토리지 동시 할당을 CSP API 자체가 금지한다.
   - Azure와 OpenStack 역시 내부적으로 VM 생성 후 `AttachList`를 호출한다.
3. **Regional Subnet(Azure, GCP)의 지연 Zone 확정 및 `ZONE_BASED_CONTROL`**:
   - Azure/GCP는 VM 생성 완료 후에야 `node.Region.Zone`이 확정되며, CB-Tumblebug `manage_info_disk.go`는 DataDisk와 Node의 Zone이 다르면 Attach를 거부한다.
   - VM 생성 완료 후 `POST /ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk` (`ProvisionNodeDataDisk`)를 호출하면 `node.Region.Zone`을 자동 상속해 생성하고 최대 3회 재시도로 Attach를 수행한다.
   - 단, `KT` / `KTClassic`은 CB-Spider `ZoneBasedControl = false`이므로 `DiskManager.go`의 capability 검사 실패를 피하기 위해 `DataDiskNodeReq.Zone`을 빈 문자열로 유지해야 한다.
4. **Control Plane vs. Data Plane 책임 경계**:
   - CB-Tumblebug `v0.14.0`과 CB-MapUI(`dashboard.js`, `resource-graph.js`) 모두 Data Disk에 대해 CRUD / Attach / Detach / Upsize / 시각화만 수행하며 OS 내부 포맷/마운트(`mkfs`, `/etc/fstab`)는 수행하지 않는다. CM-Beetle 1차 범위도 동일 경계를 따른다.

---

## 4. 공통 모듈화 아키텍처 및 실행 흐름

### 4.1 패키지 의존성 그래프 (`pkg/disk` 중심)

```mermaid
flowchart TD
    IMDL["imdl (on-premise-model / cloud-model)"]
    TBClient["pkg/client/tumblebug (disk_info.go, data_disk.go)"]
    DiskMod["pkg/disk (catalog.go, sizing.go, validator.go)"]
    Rec["pkg/core/recommendation (infra, gpu, nlb, gpu-nlb, k8s)"]
    Val["pkg/core/validation (infra.go, k8s-infra.go, requirements.go)"]
    Mig["pkg/core/migration (infra.go, data_disk.go)"]
    Rep["pkg/core/summary & pkg/core/report"]
    UI["Beetle UX Lab (ui/)"]

    DiskMod --> IMDL
    DiskMod --> TBClient
    Rec --> DiskMod
    Val --> DiskMod
    Val --> Rec
    Mig --> DiskMod
    Mig --> Val
    Mig --> TBClient
    Rep --> IMDL
    UI --> Rec
    UI --> Val
    UI --> Mig
```

### 4.2 목표 VM 1:1 Data Disk 프로비저닝 및 삭제 시퀀스

```mermaid
sequenceDiagram
    participant User as User / UX Lab
    participant Val as pkg/core/validation
    participant Mig as pkg/core/migration
    participant TB as CB-Tumblebug v0.14.0

    User->>Val: ValidateTargetInfra(nsId, model, useExisting)
    Val->>TB: ReadSpecDiskOptions / ReadDiskSupport (cached)
    Val->>Val: Validate RootDisk, TargetDataDiskList, DataDiskIds, Upsize/KT rules
    Val-->>User: ValidationResult

    User->>Mig: MigrateInfra / MigrateInfraWithExisting
    Mig->>TB: ReviewSpecImagePair(spec, image, rootDiskType, subnetZone)
    Mig->>TB: Create/Reuse VNet, SSH Key, Security Groups
    Mig->>TB: CreateInfra (RootDisk validated; DataDiskIds deferred)
    TB-->>Mig: InfraInfo (NodeList with resolved node.Region.Zone and Running status)

    loop Each Node in Target NodeGroups
        Mig->>TB: POST /ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk (1:1 create & attach)
        TB-->>Mig: NodeInfo (DataDiskIds updated)
    end
    Mig-->>User: VmInfraInfo (refreshed with attached DataDiskIds)

    Note over User,TB: DeleteInfra (deleteDataDisks=false default -> Detach/Keep; true -> Delete)
    User->>Mig: DeleteInfra(nsId, infraId, option, deleteDataDisks)
    Mig->>TB: Detach dataDisks & DeleteInfra & Conditional DeleteDataDisk
```

---

## 5. 파트별 상세 구현 계획

### Part 1. `imdl` 클라우드 모델 확장 (`imdl/cloud-model`)

- (`imdl` 서브모듈 변경 시 `.agents/skills/release-imdl/SKILL.md` 절차에 따라 별도 PR/태그 릴리즈 후 `go.mod` 버전 갱신)

#### [MODIFY] `imdl/cloud-model/copied-tb-model.go`

- CB-Tumblebug `v0.14.0`의 `DiskStatus`, `DataDiskReq`, `DataDiskNodeReq`, `DataDiskInfo`, `DataDiskUpsizeReq` 구조체 동기화 추가.

#### [MODIFY] `imdl/cloud-model/model.go`

- `RecommendedInfra`에 `TargetDataDiskList []DataDiskReq` (`json:"targetDataDiskList,omitempty"`) 추가.
- `CreateNodeGroupReq.DataDiskIds`가 `TargetDataDiskList`의 `Name` 또는 namespace 내 기존 `dataDisk` ID를 1:1 참조하도록 문서화 (`NodeGroupSize == 1` 또는 `> 1`에서 각 목표 VM마다 `TargetDataDiskList` 매핑 스펙을 1:1 생성/부착).

---

### Part 2. Tumblebug 클라이언트 확장 및 Preflight 개선 (`pkg/client/tumblebug`, `pkg/core/recommendation`)

#### [NEW] `pkg/client/tumblebug/disk-info.go`

- `ReadDiskSupport(providerName, regionName, view string) (tbmodel.DiskSupportResponse, error)` (`GET /disk/support`)
- `ReadSpecDiskOptions(nsId, specId, imageId, osType, view string) (tbmodel.SpecDiskOptionsResponse, error)` (`GET /ns/{nsId}/resources/spec/{specId}/diskOptions`)

#### [NEW] `pkg/client/tumblebug/data-disk.go`

- `CreateDataDisk(nsId string, req tbmodel.DataDiskReq) (tbmodel.DataDiskInfo, error)` (`POST /ns/{nsId}/resources/dataDisk`)
- `ReadDataDisk(nsId, dataDiskId string) (tbmodel.DataDiskInfo, error)` (`GET /ns/{nsId}/resources/dataDisk/{dataDiskId}`)
- `ReadAllDataDisk(nsId string) ([]tbmodel.DataDiskInfo, error)` (`GET /ns/{nsId}/resources/dataDisk`)
- `UpsizeDataDisk(nsId, dataDiskId string, req tbmodel.DataDiskUpsizeReq) (tbmodel.DataDiskInfo, error)` (`PUT /ns/{nsId}/resources/dataDisk/{dataDiskId}`)
- `DeleteDataDisk(nsId, dataDiskId string) error` (`DELETE /ns/{nsId}/resources/dataDisk/{dataDiskId}`)
- `ReadAvailableNodeDataDisks(nsId, infraId, nodeId string) ([]tbmodel.DataDiskInfo, error)` (`GET /ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk`)
- `ProvisionNodeDataDisk(nsId, infraId, nodeId string, req tbmodel.DataDiskNodeReq) (tbmodel.NodeInfo, error)` (`POST /ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk`)
- `AttachDetachNodeDataDisk(nsId, infraId, nodeId, command, dataDiskId string, force bool) (tbmodel.NodeInfo, error)` (`PUT /ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk?option=attach|detach`)

#### [MODIFY] `pkg/core/recommendation/preflight.go`

- `PreflightCheckCspProvisioning(ctx, specId, imageId, currentCspImageName, rootDiskType, zone string)`로 확장해 `tbmodel.SpecImagePairReviewReq.Zone`에 서브넷의 확정 존을 전달한다.

---

### Part 3. 공통 디스크 도메인 모듈 신설 (`pkg/disk`)

#### [NEW] `pkg/disk/catalog.go`

- `DiskCatalogProvider` 인터페이스 정의 및 `TumblebugDiskCatalog` 구현(TTL 인메모리 캐시 + 표준 `sync.Mutex` inflight 병합, Tumblebug API 오류 시 전면 Fail Fast로 `No Fallback` 준수, `200 OK` + `Supported: false`만 정상 분기).
- CSP별 런타임/드라이버 capability 조회 헬퍼(`SupportsZoneBasedDiskControl`, `SupportsDataDiskUpsize`, `SupportsDataDiskAtStartVM`) 제공.

#### [NEW] `pkg/disk/sizing.go`

- **미디어 정규화**: 온프레미스 `DiskProperty.Type` (`"SSD"`, `"NVMe"`, `"HDD"`, `""`)을 `MediaClassSSD` / `MediaClassHDD`로 분류.
- **타입 선택(`SelectDiskType`)**: `SpecDiskOptionsResponse.DiskTypes` 중 `Available == true` 및 역할(`rootDisk`/`dataDisk`) 필터링 후 선택. Root Disk는 항상 CSP 권장 SSD 우선(HDD 전용 Spec만 가용 타입 선택), Data Disk는 온프레미스 `SSD`/`HDD` 미디어 매칭(미지정 시 SSD, CSP/Spec/용량 제약 시 가용 SSD 대체; AWS `standard` / GCP `pd-standard` 기본값 함정 방지, GCP `hyperdisk-*` 시리즈 제약, NHN `u2.*` 제약, Alibaba Zone 가용성 반영, `RootDiskSelectable == false`이면 `""`/`0` 유지).
- **용량 정렬(`AlignDiskSize`)**: `Allowed` 이산 목록(KT Linux `[50, 100]`, Windows `[100, 150]`) 우선 적용, 범위(`Min`/`Max`) 및 `Step`(NCP/Tencent/KT `10`) 올림 정렬, `ImageMinRootDiskSizeGB` / `byOS` / GPU 최소 `100GB` 반영, `Max` 초과 시 클램핑 + `ClampedFromGB` 경고 사유 반환(자동 Data Disk 분할 안 함).
- **통합 진입점**: `ResolveRootDisk(...)`, `ResolveDataDisks(...)`.

#### [NEW] `pkg/disk/validator.go`

- `ValidateRootDiskSpec(options, diskType, diskSize) []DiskValidationError`
- `ValidateDataDiskSpec(options, diskType, diskSize) []DiskValidationError`
- `ValidateDataDiskUpsize(providerName, currentSize, targetSize, options, diskType) []DiskValidationError` (KT `ChangeDiskSize` 미지원 차단, 축소 차단, `Max` 및 `Step` 검사).

---

### Part 4. 추천 파이프라인 일원화 (`pkg/core/recommendation`)

#### [MODIFY] `pkg/core/recommendation/sanitize.go`

- `SanitizeSourceInfra`에서 `node.DataDisks`의 `TotalSize == 0` 항목 보정/경고 및 `Label`/`Type` 정규화.

#### [MODIFY] `pkg/core/recommendation/infra.go`, `infra-gpu.go`, `infra-with-nlb.go`, `infra-gpu-nlb.go`, `k8s-infra.go`

- `infra.go`의 `getCspMinRootDiskSizeGB` 하드코딩 및 7곳의 중복 계산을 제거하고 **`pkg/disk.ResolveRootDisk`** 호출로 전면 통일.
- `infra.go`, `infra-gpu.go`, `infra-with-nlb.go`, `infra-gpu-nlb.go`에서 온프레미스 `node.DataDisks`를 **`pkg/disk.ResolveDataDisks`**(`resource_data_disk.go`)로 변환해 `candidate.TargetDataDiskList` 및 해당 NodeGroup `DataDiskIds` 템플릿 참조를 구성 (N:1 그룹핑에서도 `NodeGroupSize > 1` 허용, 각 목표 VM에 1:1 생성/부착).
- `alignCandidateSubnetsWithSpecZones`로 확정된 서브넷 존을 `preflightCheck`에 전달.

#### [MODIFY] `pkg/core/recommendation/match-rate.go`

- `CandidateCostSummary`에 `TotalRootDiskGB`, `TotalDataDiskGB`, `DataDiskCount` 추가.

---

### Part 5. 사전 검증, 네이밍 및 참조 무결성 (`pkg/core/validation`, `pkg/core/common`)

#### [MODIFY] `pkg/core/validation/model.go`

- 신규 이슈 코드 추가: `CodeInvalidRootDiskType`, `CodeInvalidDataDiskType`, `CodeInvalidDataDiskSize`, `CodeDataDiskZoneMismatch`, `CodeDataDiskMultiNodeConflict`, `CodeRootDiskSizeClamped` (`SeverityWarning`).

#### [MODIFY] `pkg/core/validation/infra.go` & `pkg/core/validation/requirements.go`

- `ValidateTargetInfra`에서 `pkg/disk.ValidateRootDiskSpec`으로 모든 NodeGroup의 `RootDiskType`/`RootDiskSize` 검증 (CSP `Max` 초과 또는 KT 이산값 불일치 차단).
- `TargetDataDiskList` 검증 (`disk.ValidateDataDiskSpec`, 이름 중복, `ConnectionName` 일치, `KT` Zone 지정 제한, `useExisting=false` 시 기존 리소스 이름 충돌 검사).
- 기존 `ng.DataDiskIds` 직접 참조 검증:
  - `TargetDataDiskList`에 없는 namespace 기생성 볼륨 ID를 `NodeGroupSize > 1`에 지정하면 `CodeDataDiskMultiNodeConflict` 에러 (1:1 물리 볼륨 제약).
  - 기생성 볼륨 존재 여부, `ConnectionName` 일치, `Status == "Available"`, 삭제 톰스톤 부재, Subnet Zone 일치 여부(`CodeDataDiskZoneMismatch`) 검사.

#### [MODIFY] `pkg/core/common/naming.go`

- `DeepCopyRecommendedInfra`: `TargetDataDiskList` 깊은 복사.
- `ApplyNameSeed`: `TargetDataDiskList[i].Name` 및 이를 참조하는 `NodeGroups[].DataDiskIds`에 시드 일괄 반영.
- `ValidateComposedNames`: `TargetDataDiskList` 이름 규칙 및 `DataDiskIds` 참조 무결성 검증.

---

### Part 6. 마이그레이션, 라이프사이클 관리 및 REST API (`pkg/core/migration`, `pkg/api/rest/controller`)

#### [NEW] `pkg/core/migration/data-disk.go`

- **목표 VM 1:1 Data Disk 프로비저닝**:
  - `CreateInfra` 전에 `tbInfraReq.NodeGroups[i].DataDiskIds`를 비워 `StartVM` 단계 충돌(`ncp`/`kt`/`oracle` 미지원, Multi-Node 복사, Regional Zone 불일치)을 회피.
  - `CreateInfra` 및 Node `Running` 상태 확인 후, 각 NodeGroup의 모든 생성된 Node(`infraInfo.NodeList`)를 순회하며 매핑된 `TargetDataDiskList` 항목마다 `ProvisionNodeDataDisk` 호출 (`NodeGroupSize == 1`이면 `diskReq.Name`, `> 1`이면 `{diskReq.Name}-{idx+1}`; `KT`는 `Zone=""`, 그 외는 `node.Region.Zone` 상속).
  - 기존 `Available` 디스크(`TargetDataDiskList` 외부 기생성 ID)는 `AttachDetachNodeDataDisk`로 1:1 부착.
- **라이프사이클 관리 함수**:
  - `ListDataDisks`, `GetDataDisk`, `CreateDataDisk`, `UpsizeDataDisk` (`disk.ValidateDataDiskUpsize` 선검증 후 호출), `DeleteDataDisk` (`Attached` 상태 시 Fail Fast; `force=true`면 Detach 후 삭제), `ListAvailableNodeDataDisks`, `AttachDataDiskToNode`, `DetachDataDiskFromNode`.

#### [MODIFY] `pkg/core/migration/infra.go`

- `MigrateInfra` 및 `MigrateInfraWithExisting`에 `provisionTargetDataDisks` 통합 및 완료 후 `ReadInfra` 재조회로 최종 `Node[].DataDiskIds` 반영 (1:1 Data Disk 생성/부착 일부 실패 시 생성된 VM과 성공 디스크는 보존하고 실패 노드/디스크 상세 에러 반환).
- `DeleteInfra(ctx, nsId, infraId, option string, deleteDataDisks bool)`:
  - 삭제 전 `infraInfo`에서 부착된 모든 `DataDiskIds` 수집.
  - CSP 표준에 따라 기본값(`deleteDataDisks=false`)은 Detach 후 보존(필요 시 Tumblebug/Spider 상태 정리).
  - `deleteDataDisks=true` 지정 시 VM 삭제 후 `Available` 상태가 된 DataDisk를 재시도로 일괄 삭제.
- `preflightCheckCspProvisioning`에 서브넷 Zone 조회 전달.

#### [NEW] `pkg/api/rest/controller/migration_data_disk.go` 및 `recommendation_disk.go` 라우터 등록

- `/migration/ns/{nsId}/resources/dataDisk` (GET/POST), `/migration/ns/{nsId}/resources/dataDisk/{dataDiskId}` (GET/PUT upsize/DELETE), `/migration/ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk` (GET/POST/PUT attach|detach) 노출.
- `DELETE /migration/ns/{nsId}/infra/{infraId}`에 선택 쿼리 `deleteDataDisks` (`default: false`) 추가.
- `pkg/api/rest/controller/recommendation_disk.go`에 Tumblebug `/disk/support` 및 `/spec/{specId}/diskOptions` 조회 래퍼 노출(UI 설계 단계 활용).

---

### Part 7. 리포트 및 Beetle UX Lab UI 고도화 (`pkg/core/report`, `ui/`)

#### [MODIFY] `pkg/core/report/migration-report.go` & `pkg/core/report/markdown.go`

- `RootDiskGB: 50`, `RootDiskType: "gp2"` 하드코딩 제거 -> 실제 `vm.RootDiskSize`, `vm.RootDiskType`, 및 부착된 `DataDiskIds` 용량/타입 합계 표시.

#### [MODIFY] Beetle UX Lab (`ui/src/`)

- `ui/src/types/migration.ts`, `ui/src/api/client.ts`: `TargetDataDiskReq`, `DataDiskInfo`, `SpecDiskOptions`, `beetleApi`/`tumblebugApi` 디스크 메서드 추가.
- `ui/src/components/design/CloudInfraOptimizer.tsx`:
  - `Review and Editing`에서 `RootDiskType`을 `getSpecDiskOptions(specId, imageId)` 기반 드롭다운(지원 불가 타입/비선택 CSP 안내 포함)으로 업그레이드하고 `RootDiskSize` 허용 범위(`min`/`max`/`step`/`allowed`) 검증 표시.
  - 목표 NodeGroup별 `targetDataDiskList` 추가/수정/삭제 UI 구현.
- `ui/src/components/design/TopologyFlowGraph.tsx` & `TopologyMap.tsx`:
  - NodeGroup 카드에 Root Disk 타입/용량(`gp3 / 100GB`) 및 Data Disk 요약 배지(`+2 Data Disks / 500GB`) 표시.
- `ui/src/components/design/CspCostComparisonChart.tsx`:
  - 월간 디스크 비용 계산에 `rootDiskSize`뿐 아니라 `targetDataDiskList` 총 용량 합산 반영.
- `ui/src/components/operations/MigratedInfraManagement.tsx`:
  - 리소스 관리 탭에 `6. Data Disks` 탭 추가(부착 현황, 신규 생성+부착, Attach/Detach, Upsize, 삭제) 및 `Delete Infra` 확인 다이얼로그에 `Delete attached Data Disks (default: Keep/Detach)` 체크박스 추가.

---

## 6. 단계별 실행 로드맵

| 단계        | 범위                                                | 주요 산출물                                                                                                                                                                           | 비고                                                       |
| :---------- | :-------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------- |
| **Phase 1** | **공통 모듈 및 Root Disk 일원화**                   | `pkg/client/tumblebug/disk_info.go`, `pkg/disk/` (`catalog`, `sizing`, `validator`), 5개 추천 경로 Root Disk 통일, `preflight.go` Zone 전달, `validation/infra.go` RootDisk 검증 | `imdl` 스키마 변경 없이 즉시 착수 가능 (가장 높은 ROI)     |
| **Phase 2** | **`imdl` 확장 및 Data Disk 추천/검증/네이밍**       | `imdl/cloud-model` (`DataDisk*`, `TargetDataDiskList`), `sanitize.go`, `resource_data_disk.go`, 4개 VM 추천 경로 DataDisk 변환, `validation` + `naming.go`, `match-rate.go` | `imdl` 서브모듈 릴리즈 연계 필요                           |
| **Phase 3** | **Data Disk 프로비저닝/라이프사이클 API 및 리포트** | `pkg/client/tumblebug/data_disk.go`, `pkg/core/migration/data_disk.go`, `migration/infra.go` (`DeleteInfra` 옵션 포함), `migration_data_disk.go`, `pkg/core/report`                   | AWS/GCP/NCP 실환경 1:1 Attach, Detach, Upsize, Delete 검증 |
| **Phase 4** | **Beetle UX Lab UI 통합**                           | `migration.ts`, `client.ts`, `CloudInfraOptimizer.tsx`, `TopologyFlowGraph.tsx`, `TopologyMap.tsx`, `CspCostComparisonChart.tsx`, `MigratedInfraManagement.tsx`                       | Phase 1~3 완료 후 진행                                     |

---

## 7. 검증 계획 (Verification Plan)

### 7.1 Go 자동화 테스트

```bash
go test ./pkg/disk/... ./pkg/core/recommendation/... ./pkg/core/validation/... ./pkg/core/common/... ./pkg/core/migration/...
```

- **공통 모듈 테이블 드리븐 테스트 (`pkg/disk/*_test.go`)**:
  - 10개 CSP의 Tumblebug `diskinfo.yaml` + Spider `v0.14.0` 드라이버 제약 기반 픽스처 테스트:
    - AWS/GCP `default` HDD 치환 회피 (`gp3`, `pd-balanced` 명시 선택)
    - GCP `n4-standard-4` -> `hyperdisk-balanced` 강제 선택, `e2-medium` -> `pd-balanced` 선택
    - KT Linux `[50, 100]` 이산 허용값 정렬(150GB 요청 시 100GB 상한 클램핑 + Warning), KT `ChangeDiskSize` 미지원 차단, KT `ZoneBasedControl=false` Zone 생략 검증
    - IBM 250GB Root 상한 클램핑 + Warning (자동 Data Disk 분할 없음 검증)
    - NCP / Tencent / KT `step: 10` 배수 올림 정렬 (`55 GB -> 60 GB`)
    - NHN `u2.*` -> `General HDD` 전용, Windows `byOS` 50GB 바닥값
    - OpenStack `rootDiskSelectable: false` 무변경 통과
- **검증 / 네이밍 / 마이그레이션 테스트**:
  - `validation`: `NodeGroupSize: 2` + 기생성 `DataDiskIds: ["d1"]` -> `CodeDataDiskMultiNodeConflict` 검증; `DataDisk` Zone 불일치 -> `CodeDataDiskZoneMismatch` 검증; `KT` Upsize 거부 검증.
  - `common/naming`: `ApplyNameSeed` / `ValidateComposedNames`에서 `TargetDataDiskList` 및 `DataDiskIds` 동시 갱신/검증.
  - `migration`: 목 Tumblebug HTTP 서버로 `CreateInfra` 시 `DataDiskIds` 생략 확인 -> VM 생성 후 `ProvisionNodeDataDisk` 노드별 1:1 호출 확인 -> `DeleteInfra` 기본(`deleteDataDisks=false`, 보존) vs `deleteDataDisks=true`(삭제) 분기 검증.

### 7.2 UI 및 E2E 검증 (Phase 4)

- `npm --prefix ui run lint` (`@shadcn/lint` 위반 0건), `./ui/node_modules/.bin/tsc -p ui/tsconfig.json --noEmit`, `npm --prefix ui run build`
- 비파괴 Playwright 시나리오:
  - `1. Source Analysis` DataDisk 추가 -> `3. Target Cloud Optimizer` `RootDiskType` 드롭다운 및 `TargetDataDiskList` 편집 -> `TopologyFlowGraph` 및 `CspCostComparisonChart` 반영 확인
  - `Overview` `6. Data Disks` 탭 렌더링 및 Attach/Detach/Upsize/Delete 모달 UI 확인

### 7.3 수동 실환경 통합 검증 (선택)

- AWS(`ap-northeast-2`), GCP(`asia-northeast3`, Regional Subnet), KT 또는 NCP 중 실계정 접근 가능한 환경에서 `POST /recommendation/infra` -> `POST /validation/ns/{nsId}/infra` -> `POST /migration/ns/{nsId}/infra` -> `PUT /dataDisk/{id}`(Upsize, KT 제외) -> `PUT .../node/{nodeId}/dataDisk?option=detach` -> `DELETE .../infra/{infraId}?deleteDataDisks=true` 전체 라이프사이클 점검.
