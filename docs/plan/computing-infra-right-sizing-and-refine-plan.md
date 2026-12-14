# Computing Infrastructure Right-Sizing and Failure Refine Plan

- **Status**: Draft / Agreed via `/grill-me`
- **Date**: 2026-12-14
- **Related Issues**: `#609`
- **Target Branch**: `dev`

---

## 1. 개요 및 설계 원칙

본 계획은 컴퓨팅 인프라 마이그레이션의 다음 고도화 단계를 정의하며, `/plan` 및 `/grill-me` 인터뷰를 통해 합의된 2개의 독립적 핵심 작업과 명시적 보류 항목을 정리한다.

- **Simple > Complex (`Design for Today`)**: 실데이터나 명확한 기준이 확보되지 않은 추정 기능(`OutboundPeers` 기반 다중 서브넷 분할, `prune`/`cleanup` API)은 제외하고, 즉시 가치가 검증된 작업만 우선 구현한다.
- **No Fallback**: `Utilization` 유효성 오류(범위 초과, `P95 <= 0`)를 묵인하거나 대체값으로 우회하지 않고 HTTP 400으로 즉시 거부한다.
- **100% 하위 호환 (Opt-in)**: `Utilization`이 미입력(`nil`)인 기존 요청은 기존 할당량(Provisioned) 1:1 추천 로직과 완전히 동일하게 동작한다.
- **Go SRP 유지**: 일반, NLB, GPU, GPU+NLB 4개 추천 오케스트레이터의 독립성을 유지하고, 순수 계산 모듈(`right_sizing.go`)만 공통화한다.
- **단일 원장(Single Source of Truth) 존중**: 런타임 IaaS 상태 원장은 `cb-tumblebug`에 있으므로 `cm-beetle`이 별도 사전 상태를 이중 기록하지 않는다.

---

## 2. 작업 1: 사용자 입력 `imdl.Utilization` 기반 Right-Sizing (`#609` 후속)

### 2.1 전제 및 API 인터페이스

- **입력 전제**: `imdl.NodeProperty.Utilization` 값은 `cm-honeybee` 등 플랫폼에서 수집하지 않고, 사용자가 직접 입력할 것으로 기대한다.
- **쿼리 파라미터 미추가**: 기존 추천 API(`/recommendation/infra`, `/recommendation/infraWithNlb`, `/recommendation/multiInfra`, `/recommendation/multiInfraWithNlb`)의 기존 5개 쿼리 파라미터(`desiredCsp`, `desiredRegion`, `limit`, `minMatchRate`, `sizingPolicy`)를 그대로 유지하며 신규 파라미터를 추가하지 않는다.
- **자동 활성화 규칙**:
  - `node.Utilization == nil`: 기존 할당량(Provisioned) 1:1 추천과 100% 동일하게 동작한다.
  - `node.Utilization != nil`: 해당 노드에 한해 Right-Sizing을 자동 적용한다.

### 2.2 표준 용어 정의

기존 GPU+NLB 분할 정책 파라미터(`sizingPolicy=rightSizeUp`)와의 혼동을 방지하기 위해 아래 표준 용어를 사용한다.

- **전체 기능명**: `Utilization-Based Right-Sizing` (`Right-Sizing`)
- **CPU / Memory 동작**: `Bidirectional Right-Sizing` (`Scale Down` / `Scale Up`)
- **GPU 동작**: `Scale-Up Only (Floor-Preserving)`

### 2.3 계산 공식 및 유효성 검증 (`No Fallback`)

- **기본 헤드룸**: `+20%` (`factor = 1.2`)
- **입력 유효성 검증 (HTTP 400 반환)**:
  - `avg`, `p95`, `max` 중 어느 하나라도 `[0.0, 1.0]` 범위를 벗어나면 즉시 거부한다.
  - `Utilization.CPU`, `Utilization.Memory`, `Utilization.GPU` 객체가 non-nil로 제공되었는데 `P95 <= 0`이면 즉시 거부한다 (`max`/`avg`로의 묵시적 대체 금지).
- **리소스별 적용 규칙**:
  1. **CPU / Memory (`Bidirectional Right-Sizing`)**:
     - `effective = ceil(provisioned * p95 * 1.2)`
     - 최소 하한: `1 vCPU`, `1 GiB`
     - 저활용 시 스펙을 하향(`Scale Down`)하고, 포화(`p95 * 1.2 > 1.0`) 시 스펙을 상향(`Scale Up`)한다.
  2. **GPU (`Scale-Up Only / Floor-Preserving`)**:
     - 저활용 시에도 원본 `targetCount` 및 `targetVramPerGpu` 하한을 절대 축소하지 않는다 (모델 로딩 시 CUDA OOM 방지). 대신 요약 및 마이그레이션 리포트에 GPU 저활용 권고 경고를 표시한다.
     - 포화(`gpu.p95 * 1.2 > 1.0`) 시에만 `targetVramPerGpu`를 상향한다: `max(provisioned, ceil(provisioned * gpu.p95 * 1.2))`.
  3. **Disk (`Iops`, `ThroughputMBps`) 및 `NetEgressGBPerMonth`**:
     - 스펙이나 DataDisk 용량을 자동으로 축소하지 않는다.
     - 소스 요약 및 마이그레이션 리포트에 사용률 지표와 과다 프로비저닝/네트워크 트래픽 참고 경고로 표시한다.

### 2.4 구현 설계 및 연동 지점

4개 추천 오케스트레이터(`pkg/core/recommendation/infra.go`, `infra_with_nlb.go`, `infra_gpu.go`, `infra_gpu_nlb.go`)의 구조적 독립성을 유지한 채, 순수 계산 모듈을 추가해 공통 연동한다.

- **신규 파일**:
  - `pkg/core/recommendation/right_sizing.go`: `ValidateNodeUtilization`, `ComputeEffectiveDemand` 등 순수 검증 및 산출 함수
  - `pkg/core/recommendation/right_sizing_test.go`: 경계값, 유효성 오류, CPU/Memory 양방향, GPU Scale-Up Only 단위 테스트
- **연동 지점**:
  - **컨트롤러 검증**: `pkg/api/rest/controller/recommendation.go`, `pkg/api/rest/controller/recommendation_multi_infra.go` (유효하지 않은 `Utilization` 입력 시 HTTP 400 반환)
  - **스펙 추천**: `pkg/core/recommendation/resource_node_spec.go`, `pkg/core/recommendation/resource_node_spec_gpu.go` (유효 수요량 기반 검색 범위 산정)
  - **매치율 산정**: `pkg/core/recommendation/match_rate.go` (Right-Sizing 적용 시 유효 수요량 기준 정합성 반영)
  - **요약 및 리포트**: `pkg/core/summary/summary_source.go`, `pkg/core/summary/markdown_source.go`, `pkg/core/report/migration_report.go`, `pkg/core/report/markdown.go` (사용률 요약, Right-Sizing 전/후 비교, GPU/Disk 저활용 경고 및 Egress 참고 정보 표시)

### 2.5 검증 항목

- `go test -race ./pkg/core/recommendation/... ./pkg/api/rest/controller/... ./pkg/core/summary/... ./pkg/core/report/...` 통과
- `Utilization == nil` 입력 시 기존 추천 결과 및 매치율과 100% 동일한지 검증
- `p95 <= 0` 또는 `[0.0, 1.0]` 범위 초과 입력 시 HTTP 400 반환 검증
- CPU/Memory 상하향(`Scale Down` / `Scale Up`) 및 GPU `Scale-Up Only` (하한 보존 + 포화 시 상향) 단위 테스트 검증
- 요약 및 마이그레이션 리포트 출력(Markdown 포함) 확인

---

## 3. 작업 2: VM `MigrateInfra` 실패 처리 보강 및 `option=refine` 지원

### 3.1 설계 원칙

- **단일 원장 유지**: `Infra` 및 선행 IaaS 리소스의 원장은 `cb-tumblebug`이므로 `cm-beetle`이 별도 상태를 사전 기록하지 않는다.
- **최소 분기 원칙**: `MigrateInfra` / `MigrateInfraWithExisting` 본문에 복잡한 상태 판별 분기를 추가하지 않고, 깨진 단일 자원 정리 및 기존 `DeleteInfra` 버그 수정에 집중한다.

### 3.2 세부 변경 사항

1. **`DELETE /migration/ns/{nsId}/infra/{infraId}?option=refine` 지원**:
   - `pkg/api/rest/controller/migration.go`: `option` 허용값에 `refine` 추가 (`Enums(terminate,force,refine)`), Swagger 주석 및 `make swag` 문서 갱신.
   - `pkg/core/migration/infra.go` (`DeleteInfra`): `strings.EqualFold(option, "refine")`일 때 Tumblebug `DeleteInfra(nsId, infraId, "refine")`만 호출해 실패(`Failed`) VM만 정제한 뒤 즉시 반환한다. 정상 VM이 공유 중인 DataDisk, SecurityGroup, SSHKey, VNet 삭제 단계를 실행하지 않도록 분기 수정한다.
2. **분할 생성 반쪽 SecurityGroup 즉시 정리**:
   - `pkg/core/migration/infra.go` (`createSecurityGroup`): Tencent Cloud 등 인바운드/아웃바운드 분할 생성 경로에서 인바운드 SG 생성은 성공했으나 후속 `AddFirewallRules`(아웃바운드)가 실패한 경우, 방금 생성된 불완전 SG 1개만 즉시 삭제해 `useExisting=true` 멱등 재시도 시 불완전 SG가 재사용되지 않도록 한다.
3. **DataDisk 부착 실패 시 조치 가능한 에러 반환**:
   - `pkg/core/migration/infra.go` (`MigrateInfra`, `MigrateInfraWithExisting`) 및 `pkg/core/migration/data_disk.go`: 정상 기동된 `Infra(VM)`와 선행 VNet/SSHKey/SG는 보존한다.
   - 반환 에러 메시지에 생성된 `infraId`, 실패한 `nodeId` 및 `dataDiskName`, 후속 조치 안내(개별 DataDisk API `POST /migration/ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk`로 보완하거나 `DELETE /migration/ns/{nsId}/infra/{infraId}`로 전체 정리)를 명시한다.

### 3.3 검증 항목

- `go test -race ./pkg/core/migration/... ./pkg/api/rest/controller/...` 통과
- `DeleteInfra(..., "refine", ...)` 호출 시 DataDisk, SG, SSHKey, VNet 삭제 API가 호출되지 않고 조기 반환되는지 검증
- `createSecurityGroup` 분할 생성 실패 시 반쪽 SG 삭제 호출 검증
- DataDisk 부착 실패 에러에 `infraId` 및 `nodeId`/`dataDiskName` 포함 여부 검증
- `make swag` 실행 시 컨트롤러 `option=refine` Swagger 스펙 반영 확인

---

## 4. 명시적 보류(Deferred) 항목 및 사유

1. **`OutboundPeers` 기반 다중 서브넷 분할 / 최소권한 SG / Security Posture Diff**:
   - `cm-honeybee`에서 실제 추출 및 중복제거된 `OutboundPeers` 샘플을 확인하기 전에는 서브넷 분할과 SG 축소에 대한 추정 규칙(Heuristic)의 오분류 위험이 높다. 실데이터 확보 후 네트워크/보안 고도화로 일괄 설계한다.
2. **`prune` / `cleanup` 신규 API 및 Beetle 사전 상태 기록**:
   - `infraId`가 생성되기 전 단계에서 실패하면 Tumblebug 상에 선행 생성된 VNet, SSHKey, SecurityGroup을 하나로 묶어 주는 상위 부모(`Infra`)가 없어 고아 또는 정리 대상을 객관적으로 특정하기 모호하다.
   - 또한 `cm-beetle`이 별도로 사전 상태를 기록하면 Tumblebug 원장과 상태 불일치(Drift) 위험이 발생한다.
   - 현재는 기존 개별 리소스 삭제 프록시(`/migration/ns/{nsId}/resources/{vNet,sshKey,securityGroup,dataDisk}`)로 대응 가능하므로, 향후 포털(`cm-butterfly`)이나 워크플로(`cm-cicada`) 수요가 구체화될 때 재검토한다.
3. **추천 오케스트레이터 전면 통합 (`docs/plan/unified-staged-recommendation-pipeline-plan.md`)**:
   - 일반/NLB/GPU/GPU+NLB 경로마다 노드 그룹핑, 방화벽 합집합, GPU 분할(`dividing`), Disjoint Zone 처리 등 현실적 차이가 존재한다. 오케스트레이터 SRP를 유지하고 자원별 순수 플래너(`right_sizing.go` 등)만 공통화한다.

---

## 5. 권장 구현 순서

1. **Phase 1 (작업 2)**: `option=refine` 지원, 반쪽 SG 정리, DataDisk 실패 에러 보강 (소규모, 독립적, 빠른 운영/테스트 안정화)
2. **Phase 2 (작업 1)**: `imdl.Utilization` 기반 Right-Sizing 모듈 구현 및 추천/컨트롤러/요약/리포트 연동
