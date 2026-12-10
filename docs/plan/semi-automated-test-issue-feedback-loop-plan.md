# Plan: 반자동화 테스트-이슈-개발 피드백 사이클 및 PostgreSQL 기반 Artifact 아키텍처

> **Status**: Approved Architecture Plan  
> **Target Subsystems**: CM-Beetle (`pkg/core/artifact`, `pkg/config`, `pkg/api/rest`, `cmd/test-cli/internal/diversity`, `cmd/test-cli/varifier`, `deployments/docker-compose`)  
> **Date**: 2026-12-09  
> **Related Documents**:
>
> - [`docs/plan/quality-feedback-loop-hardening-plan.md`](./quality-feedback-loop-hardening-plan.md)
> - [`docs/plan/varifier-rename-and-improvement-plan.md`](./varifier-rename-and-improvement-plan.md)
> - [`docs/plan/lineage-plan.md`](./lineage-plan.md)
> - [`docs/plan/plan-for-artifact-and-lkvstore-management.md`](./plan-for-artifact-and-lkvstore-management.md)
> - [`docs/plan/disk-plan-for-recommendation-and-migration.md`](./disk-plan-for-recommendation-and-migration.md)

---

## 1. 배경 및 목표 (Overview & Vision)

현재 CM-Beetle의 멀티클라우드 검증은 고정된 입력 모델과 시나리오([`cmd/test-cli/infra-with-data-disk/runner.go`](../../cmd/test-cli/infra-with-data-disk/runner.go) 등) 중심으로 수행되고 있습니다. 본 계획서는 이를 확장하여 **개발 -> 다양화 테스트 -> 증거 축적 -> 6하 원칙(5W1H) 이슈 발굴 -> 사람 검토 및 트리거 -> 개발**로 이어지는 **반자동화 품질 순환 사이클(Semi-Automated Quality Feedback Loop)**을 구축하고, 향후 AI Agent 기반의 **통제된 자동화(Guardrailed Closed-Loop)**로 확장할 수 있는 아키텍처를 정의합니다.

핵심 목표는 다음 4가지입니다:

1. **테스트 다양성 엔진 (`Vertical` / `Horizontal` / `Random`)**: 스펙 상하향, 노드 수 및 CSP/리전/존 조합, 시드 기반 범위 제한 무작위 변이를 통해 고정 테스트가 놓치는 경계 조건과 CSP별 편차를 선제적으로 발굴합니다.
2. **PostgreSQL 16 기반 통합 저장소 전환**: 계보를 포함한 모델(Infra/SW/Data)의 유기적 리팩토링, 병렬 테스트 실행 결과, 다대다(N:M) 이슈 리포트 관리를 위해 PostgreSQL 16(`Relational + JSONB + DAG Lineage`)을 단일 운영 백엔드로 채택합니다.
3. **서브시스템 귀책 분류 및 중복 제거된 5W1H 이슈 초안**: CM-Beetle의 기존 [`SubRequest`](../../pkg/core/common/subrequest.go) 추적 데이터를 근거로 실패 원인을 `cm-beetle` / `cb-tumblebug` / `cb-spider` / `csp-constraint` / `env-transient`로 분류하고, `Failure Fingerprint`로 중복 제거된 간결한 5W1H Markdown 이슈 초안을 생성합니다.
4. **사람 중심 트리거링 및 미래 AI Agent 준비**: 1단계에서는 정형 JSON과 5W1H Markdown으로 사람이 검토 및 이슈 등록을 트리거하고, UI(UX Lab)와 AI Agent 연계는 후속 단계로 분리하되 스키마/재현 키/마스킹 불변조건을 지금부터 내장합니다.

```mermaid
flowchart LR
    subgraph Cycle["반자동화 품질 순환 사이클 (Human-in-the-Loop)"]
        D["1. 다양성 생성기 (Vertical / Horizontal / Random + Seed)"] --> E["2. 2계층 실행 및 정리 (Dry-Run 또는 예산 제한 Live + Cleanup)"]
        E --> DB["3. PostgreSQL 16 저장소 (Relational + JSONB + DAG 계보)"]
        DB --> C["4. 귀책 분류 및 중복 병합 (Beetle / TB / Spider / CSP)"]
        C --> R["5. 5W1H 이슈 초안 및 리포트 (run-summary.md + issues/*.md)"]
        R --> H{"6. 사람 검토 및 트리거 (재실행 / 이슈 등록 / 개발 착수)"}
        H -->|"수정 후 --replay 재검증"| D
    end

    subgraph Future["Future Phase: AI Agent 연계 (Guardrailed Closed-Loop)"]
        DB -.->|"정제 아티팩트 / SubRequest / CSP 스냅샷"| AG["AI Agent (원인 분석 / 패치 초안 / 리플레이 검증)"]
        AG -.->|"Draft PR 및 검증 결과"| H
    end
```

---

## 2. 핵심 아키텍처 결정 사항 (ADR Summary)

### 2.0 확정 설계 결정 요약 (`/grill-me` 합의 결과)

|   #    | 설계 분기                         | 최종 확정 내용                                                                                                                                                                                                             |
| :----: | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1**  | **구현 우선순위**                 | **Milestone 1** (PostgreSQL + DAG 계보 + 마스킹 + Testing DB/API) 먼저 구축 -> **Milestone 1.5** (`lkvstore` 이관) -> **Milestone 2** (`varifier` / `make varify`)                                                                 |
| **2**  | **PostgreSQL 토폴로지**           | 전용 `cm-beetle-postgres` (`postgres:16-alpine`), 내부 `cm-beetle-postgres:5432`, 호스트 개발 바인딩 `127.0.0.1:${BEETLE_POSTGRES_HOST_PORT:-5434}:5432` (Tumblebug `5432` / Spider `5433`과 격리, `.env` 오버라이드 가능) |
| **3**  | **`lkvstore` 이관 전략 (선택 A)** | Milestone 1에서는 `lkvstore` (`./db/beetle.db`) 유지(실패 케이스의 `SubRequest` 스냅샷만 `test_cases`에 복사 저장), 이후 **Milestone 1.5**에서 `api_requests` 테이블로 별도 이관 후 `./db/beetle.db` 제거                  |
| **4**  | **DAG 계보 API 호환성**           | 기존 `GET /beetle/artifacts/{id}/lineage` 응답 100% 하위 호환 유지, `artifact_edges`에 `parentId`를 `derived_from`으로 저장, `nodes`/`edges`는 `omitempty` 확장 필드로 준비                                                |
| **5**  | **다양성 테스트 파이프라인**      | 통합 `onpremiseInfraModel` 생성기로 VM/DataDisk/NLB/GPU/K8s 생성: `dry-run`(\$0)은 전체 파이프라인 커버, `live`는 Infra(DataDisk + 선택 NLB) 기본 및 GPU/K8s는 명시적 opt-in(`allowExpensiveLive: true`) 시에만 허용       |
| **6**  | **Horizontal 리전/존 선택**       | `test-config.yaml`의 `targets` 명시 목록 기본 + `dry-run` 전용 `autoDiscoverRegions: true` 옵션으로 Tumblebug 등록 리전/존 자동 확장 지원                                                                                  |
| **7**  | **Live 안전 정책**                | 케이스 실패 후 정리 완료(`orphans == 0`)면 다음 케이스 진행, 고아 자원 잔류(`orphans > 0`) 시 해당 CSP 즉시 중단 및 잔여 리소스 ID 경고 출력                                                                               |
| **8**  | **사람 트리거 UX**                | 자동 등록 커맨드(`gh` CLI 실행 등) 없이 **순수 5W1H Markdown 파일(`issues/<fingerprint>.md`)만 생성**, 사람이 직접 검토 후 GitHub 웹 UI에서 복사/등록 및 수동 관리                                                           |
| **9**  | **기존 JSON 이관**                | 서버 기동 시 `./db/artifacts/*.json` 1회성 멱등 자동 임포트 (`ON CONFLICT DO NOTHING`, 기존 DB 행 보존, 임포트 건수 로그 출력)                                                                                             |
| **10** | **삭제 및 아카이브**              | 단일 트랜잭션으로 민감정보 마스킹(Fail-Close) -> `artifact_archives` 테이블 보관 -> `artifacts`에서 삭제 (동일 커스텀 ID 재생성 PK 충돌 방지)                                                                              |
| **11** | **기동 시 DB 연결**               | 2초 간격 최대 15회(30초) 재시도 후 실패 시 즉시 종료(`log.Fatal`, `No Fallback`)                                                                                                                                           |
| **12** | **테스트/이슈 API 및 네이밍**     | DB 테이블 `test_runs`, `test_cases`, `test_issues`, `test_case_issues` + Swagger `[Testing]` 태그 최소 3개 API (`POST /beetle/testing/runs`, `GET /beetle/testing/runs`, `GET /beetle/testing/issues`)                     |
| **13** | **스키마 업캐스팅**               | 쓰기 시 `schema_version` + 정규화 `JSONB` 그대로 저장, 조회(`Get`/`List`) 시 기존과 동일한 Lazy Upcasting 유지                                                                                                             |
| **14** | **동일 Fingerprint 재발**         | `test_issues` UPSERT (`occurrence_count` 증가, `affected_csps` 병합, 최신 통합 5W1H `issue_markdown` 갱신) + 개별 발생 케이스는 `test_case_issues` 연결 보존                                                                 |

### ADR-1: 주 저장소로 PostgreSQL 16 (`Relational + JSONB`) 단일 운영 백엔드 채택

- **결정**: 기존 파일 기반 [`artifact.Store`](../../pkg/core/artifact/store.go)를 **PostgreSQL 16 (`postgres:16-alpine`) 단일 운영 백엔드**로 전환합니다. 배포 구성은 전용 `cm-beetle-postgres` 컨테이너(내부 `5432`, 호스트 개발 바인딩 `127.0.0.1:${BEETLE_POSTGRES_HOST_PORT:-5434}:5432`)로 Tumblebug(`5432`) 및 Spider(`5433`)와 완전 격리합니다.
- **선정 이유**:
  1. **유기적 DAG 계보(Lineage) 및 하위 호환**: 현재 [`imdl/lineage/lineage.go`](../../imdl/lineage/lineage.go)는 `Source -> Planning -> Target`의 1:1:1 선형 구조이지만, 앞으로 하나의 Source에서 여러 CSP Target이 분기(1:N)되거나 Infra/SW/Data 모델이 서로 참조(`hosted_on`, `depends_on`, `derived_from`)하는 DAG 그래프로 발전합니다. PostgreSQL은 `artifact_edges` 테이블 + 표준 SQL `WITH RECURSIVE`로 전체 계보를 탐색하며, 기존 `GET /beetle/artifacts/{id}/lineage` 응답 스키마는 100% 하위 호환을 유지한 채 `nodes`/`edges`를 `omitempty` 필드로 확장합니다.
  2. **Infra / SW / Data 모델 리팩토링 유연성 및 Lazy Upcasting**: 변경이 잦은 페이로드 본문은 `JSONB` + `schema_version` + `GIN` 인덱스로 그대로 보관하고, 변하지 않는 메타/관계(`id`, `category`, `stage`, `source_group_id`, `edges`, `fingerprint`, `status`)는 관계형 컬럼과 외래키로 관리합니다. 조회(`Get`/`List`) 시에만 기존과 동일하게 최신 스키마로 Lazy Upcasting을 수행합니다.
  3. **테스트 케이스와 이슈 리포트의 N:M 관계 및 병렬 쓰기**: `test_runs (1) : test_cases (N) : test_issues (M)` 구조와 병렬 테스트 워커/서버 동시 쓰기를 MVCC로 경합 없이 처리합니다.
  4. **Cloud-Barista 생태계 정합성 및 라이선스 안전성**: [`deployments/docker-compose/docker-compose.yaml`](../../deployments/docker-compose/docker-compose.yaml)의 `cb-tumblebug-postgres`, `cb-spider-postgres`, `metabase`와 동일한 스택이며 PostgreSQL License로 법무 리스크가 없습니다.
  5. **향후 AI Agent 검색 확장성**: 추후 `pgvector` 확장 추가만으로 동일 트랜잭션 내에서 유사 이슈/스펙 시맨틱 검색이 가능합니다.
- **SQLite 배제 사유**: SQLite는 `WAL` 모드에서도 동시 쓰기가 파일 단위 단일 락으로 직렬화되어 다중 프로세스/원격 워커 병렬 기록 시 `SQLITE_BUSY` 경합이 발생하며, 컨테이너 간 수평 확장이 불가하므로 제외합니다.
- **운영 백엔드 단일화 및 기존 데이터 이관**: 운영 백엔드를 파일 + PostgreSQL로 병행 유지하면 기능 비대칭(Feature Drift)과 이중 비용이 누적되어 `Simple > Complex` 원칙을 위배합니다. 따라서 **PostgreSQL 단일 운영 백엔드**로 전환하되, 서버 기동 시 기존 `./db/artifacts/*.json`을 `ON CONFLICT DO NOTHING`으로 1회성 멱등 자동 임포트한 뒤 파일 스토어를 점진적으로 제거합니다. 기동 시 DB 연결은 `2초 간격 최대 15회(30초)` 재시도 후 실패하면 즉시 종료(`log.Fatal`, `No Fallback`)합니다. `Repository` 인터페이스는 단위 테스트(`*_test.go`)의 고속 In-Memory Fake 분리 및 패키지 경계 유지를 위해서만 유지합니다.
- **구현 드라이버 선택 (`pgx/v5` + 명시적 SQL 마이그레이션)**:
  - 무거운 ORM(GORM) 대신 `jackc/pgx/v5` + 임베디드 SQL 마이그레이션(`migrations/001_init_artifacts.sql`, `002_testing_feedback_loop.sql`, `003_api_requests.sql`)을 사용합니다.
  - `JSONB` 연산(`payload->>'csp'`), `GIN` 인덱스, `WITH RECURSIVE` 계보 쿼리를 우회 없이 직관적으로 제어하고, PR 리뷰에서 DDL 변경을 100% 투명하게 검토할 수 있습니다(`Clear > Clever`).

### ADR-2: MinIO 서버(AGPLv3) 배제 및 선택적 로컬 S3 테스트베드 (`SeaweedFS`, Apache 2.0)

- **라이선스 검토 결과**:
  - `github.com/minio/minio-go/v7` 클라이언트 SDK(현재 `go.mod` 및 `transx/go.mod` 포함)는 **Apache License 2.0**이므로 라이선스 충돌이 없습니다.
  - 반면 `minio/minio` 서버는 **AGPLv3**이며 커뮤니티 에디션 기능 축소 및 유지보수 모드 전환으로 인해 Cloud-Barista 배포 구성에서 배제합니다.
- **대체 및 포지셔닝**:
  - 로컬 S3 서버가 필요한 경우 **Apache 2.0 라이선스의 `SeaweedFS`**(Go 작성, Haystack $O(1)$ 소형 파일 구조)를 채택합니다.
  - 단, SeaweedFS는 Artifact 주 저장소로 억지 도입하지 않고, (1) 향후 대용량 불변 Blob(압축 아카이브/원시 로그) 오프로드 옵션 및 (2) **로컬 S3 서버/데이터 마이그레이션 실증 테스트베드**(`deployments/docker-compose/docker-compose.seaweedfs.yaml`, 선택 프로필)로만 활용합니다.

### ADR-3: 중복 제거된 5W1H 이슈 초안 + 사람 검토 후 등록 + 순수 5W1H Markdown 출력

- 이슈 리포트는 자동 외부 등록(Auto-Filing)이 아닌 **중복 제거된 5W1H 초안(Draft Candidate) 생성 + 사람 검토 후 등록** 방식으로 확정합니다.
- 1차 귀책 근거는 [`pkg/core/common/request_manager.go`](../../pkg/core/common/request_manager.go) 및 [`pkg/core/common/subrequest.go`](../../pkg/core/common/subrequest.go) (`GET /beetle/request/{reqId}`)의 호출 체인입니다.
- `Failure Fingerprint` (`sha256`)로 동일 버그를 1개의 이슈 후보로 병합하고 재발 시 `occurrence_count`, `affected_csps`, 최신 통합 `issue_markdown`을 UPSERT로 갱신합니다.
- **1단계 API 및 검토 수단**: `POST /beetle/testing/runs`, `GET /beetle/testing/runs`, `GET /beetle/testing/issues` 최소 3개 API(Swagger `[Testing]` 태그)와 **순수 5W1H Markdown 파일(`issues/<fingerprint>.md`)**, `run-data.json`, `run-summary.md`만 제공합니다. 트리아지 상태 변경(`PATCH`) 및 UX Lab UI 통합은 후속 단계로 보류합니다.

### ADR-4: 기존 `test-config` 무영향 별도 개발 + 동일 Depth 표준 스키마 + 공통 `internal/diversity` 패키지

- 기존 `cmd/test-cli/*`의 `test-config.yaml`과 실행 코드는 초기 개발 시 일절 수정하지 않고 별도 패키지로 개발합니다. 검증 완료 후 불필요해진 구 CLI를 점진적으로 deprecated/archive 처리합니다.
- `test-config.yaml`은 직교하는 관심사(`beetle`, `execution`, `targets`, `diversity`, `report`)를 **동일 최상위 Depth**로 수평 분리합니다.
- 공통 다양성 엔진은 프로덕션 패키지 오염을 막기 위해 `cmd/test-cli/internal/diversity/`에 배치하고, 신규 러너 `cmd/test-cli/varifier/`가 이를 소비합니다.

### ADR-5: 미래 AI Agent 연계를 위한 4가지 사전 반영 불변조건 (Zero-Cost Hooks)

AI Agent 기능 자체는 이번 범위에 구현하지 않되(`Design for Today`), 다음 4가지를 데이터 계약에 처음부터 내장합니다:

1. **버전 관리된 JSON 원본(`schemaVersion`) + Markdown 뷰 분리**: 사람은 `.md`를 읽고, 향후 Agent는 동일 원본 JSON/PostgreSQL 레코드를 파싱합니다.
2. **결정론적 재현 키 (`seed` + `caseId` + `--replay`)**: Agent가 패치 후 수정 여부를 스스로 입증할 수 있는 1줄 재현 커맨드 및 마스킹된 입력 스냅샷을 저장합니다.
3. **구조화된 귀책 증거 체인**: `X-Request-Id`, 실패 `SubRequest` 요약, `beetleVersion`/`tumblebugVersion`을 함께 기록해 대용량 로그 대신 저토큰으로 원인을 특정할 수 있게 합니다.
4. **저장/출력 직전 민감정보 마스킹 강제 (Fail-Close)**: 자격증명, 토큰, SSH 키, 공인 IP를 저장 직전에 마스킹하여 LLM 입력이나 외부 이슈 유출을 원천 차단합니다.

---

## 3. Red-Team 리스크 분석 및 방어 가드레일

|  Severity  | Finding                                                     | Violated Principle or Premise        | Failure Scenario                                                                                                                                     | Recommended Fix                                                                                                                                                         | Verification Method                                                                           |
| :--------: | ----------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
|  **High**  | **제약 없는 Random Live 테스트의 비용 폭주 및 비재현성**    | `Design for Today`, 비용/안전성      | 무작위 스펙 조합이나 대규모 Live 프로비저닝 반복으로 계정 쿼터 소진, 과금 폭주, 재현 불가 노이즈 대량 발생                                           | 결정론적 `seed` 기록 + **2계층 실행 분리**(`dry-run` 무료 vs 예산 상한이 걸린 `live`) + `bounds` 범위 제한 + `defer` 2단계 자원 정리                                    | 동일 `seed` 2회 실행 시 동일 입력 생성 확인, 예산 상한 초과 시 차단 단위 테스트               |
|  **High**  | **기존 `artifact.Store`의 전량 RAM 적재 및 도메인 혼재**    | `SRP`, 메모리 안정성                 | [`store.go`](../../pkg/core/artifact/store.go)가 기동 시 모든 `.json`을 RAM에 적재함. 테스트 실행/증거를 혼합하면 OOM 및 마이그레이션 목록 오염 발생 | PostgreSQL 테이블 분리(`artifacts` / `artifact_edges` / `artifact_archives` vs `test_runs` / `test_cases` / `test_issues`) 및 온디맨드 쿼리                             | 대량 테스트 데이터 적재 후 `GET /beetle/artifacts` 미노출 및 메모리 사용량 확인               |
|  **High**  | **서브시스템 귀책 오판 및 동일 버그 중복 리포트 폭주**      | `No Fallback`, 운영 피로도           | 단순 에러 문자열 매칭 시 8개 CSP에서 발생한 동일 Tumblebug 버그가 수십 개 중복 이슈로 쌓여 트리아지 마비                                             | `SubRequest` 체인을 1차 근거로 활용 + `Failure Fingerprint` 해시 병합 + `code-bug` / `csp-policy` / `quota-or-rate-limit` 분류                                          | 모의 실패 4종(`cm-beetle`, `cb-tumblebug`, `cb-spider`, `csp-constraint`) 분류 및 병합 테스트 |
| **Medium** | **ORM 추상화로 인한 JSONB/DAG 쿼리 복잡화 및 DDL 불투명성** | `Simple > Complex`, `Clear > Clever` | GORM `AutoMigrate` 및 zero-value 업데이트 누락, Raw SQL 혼재로 유지보수 난이도 상승                                                                  | `pgx/v5` + 명시적 SQL 마이그레이션(`migrations/*.sql`)으로 투명한 스키마 및 직접 쿼리 제어                                                                              | 마이그레이션 순차 적용 및 `go test -race` 통합 테스트                                         |
| **Medium** | **증거 및 5W1H 이슈 초안 내 민감정보 유출**                   | 보안 (Fail-Close)                    | 실패 요청/응답 덤프의 CSP 자격증명, Basic Auth, SSH 키, 공인 IP가 DB 또는 5W1H Markdown에 평문 저장                                                    | [`plan-for-artifact-and-lkvstore-management.md`](./plan-for-artifact-and-lkvstore-management.md)의 다계층 마스킹(`pkg/redact` + AST/Regex 마스킹)을 저장 직전 강제 통과 | 시크릿/공인 IP 포함 모의 페이로드 저장 시 평문 0건 검증 테스트                                |

---

## 4. PostgreSQL 데이터 모델 및 계보(DAG) 스키마 초안

### 4.1 논리 ERD (`artifacts` 계보/아카이브 + Testing 피드백 루프)

```mermaid
erDiagram
    ARTIFACTS ||--o{ ARTIFACT_EDGES : "source_id / target_id"
    ARTIFACTS ||--o{ TEST_CASES : "input_artifact_id / output_artifact_id"
    TEST_RUNS ||--o{ TEST_CASES : "contains"
    TEST_CASES }o--o{ TEST_ISSUES : "linked_via_test_case_issues"

    ARTIFACTS {
        text id PK
        text name
        text category "infra | software | data"
        text stage "source | planning | target"
        text schema_type
        text schema_version
        text source_group_id
        jsonb payload
        timestamptz created_at
        timestamptz updated_at
    }

    ARTIFACT_EDGES {
        text parent_id PK,FK
        text child_id PK,FK
        text relation_type PK "derived_from | hosted_on | depends_on"
        jsonb metadata
        timestamptz created_at
    }

    ARTIFACT_ARCHIVES {
        text archive_id PK
        text artifact_id
        text name
        text category
        text stage
        text schema_version
        text masking_version
        jsonb masked_payload
        timestamptz archived_at
    }

    TEST_RUNS {
        text run_id PK
        text tier "dry-run | live"
        text modes "vertical,horizontal,random"
        bigint seed
        text beetle_version
        text status "running | completed | aborted"
        jsonb config_snapshot
        timestamptz started_at
        timestamptz finished_at
    }

    TEST_CASES {
        text case_id PK
        text run_id FK
        text csp
        text region
        text zone
        text diversity_axis
        text status "pass | fail | skipped"
        text request_id
        text input_artifact_id FK
        text output_artifact_id FK
        jsonb subrequest_summary
        integer duration_ms
        integer orphan_count
    }

    TEST_ISSUES {
        text fingerprint PK
        text subsystem "cm-beetle | cb-tumblebug | cb-spider | csp-constraint | env-transient"
        text category "code-bug | csp-policy | quota-or-rate-limit | timeout"
        text triage_status "draft | confirmed | filed | dismissed"
        text title
        text issue_markdown
        text[] affected_csps
        text external_issue_url
        integer occurrence_count
        timestamptz first_seen_at
        timestamptz last_seen_at
    }
```

### 4.2 명시적 SQL 마이그레이션 초안 (`pgx/v5` + `embed.FS`)

#### `migrations/001_init_artifacts.sql`

```sql
CREATE TABLE IF NOT EXISTS schema_migrations (
    version    TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS artifacts (
    id                TEXT PRIMARY KEY,
    name              TEXT NOT NULL,
    description       TEXT NOT NULL DEFAULT '',
    version           TEXT NOT NULL DEFAULT '1.0.0',
    category          TEXT NOT NULL CHECK (category IN ('infra', 'software', 'data')),
    stage             TEXT NOT NULL CHECK (stage IN ('source', 'planning', 'target')),
    schema_type       TEXT NOT NULL DEFAULT '',
    schema_version    TEXT NOT NULL DEFAULT 'v0.1.18',
    source_group_id   TEXT NOT NULL DEFAULT '',
    lineage_legacy    JSONB NOT NULL DEFAULT '{}'::jsonb,
    payload           JSONB NOT NULL,
    conversion_report JSONB,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_artifacts_filter
    ON artifacts (category, stage, source_group_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_artifacts_payload_gin
    ON artifacts USING GIN (payload);

-- Supports 1:N branching and cross-domain (infra <-> software <-> data) DAG lineage.
CREATE TABLE IF NOT EXISTS artifact_edges (
    parent_id     TEXT NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    child_id      TEXT NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    relation_type TEXT NOT NULL DEFAULT 'derived_from',
    metadata      JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (parent_id, child_id, relation_type),
    CHECK (parent_id <> child_id)
);

CREATE INDEX IF NOT EXISTS idx_artifact_edges_child
    ON artifact_edges (child_id);

-- Stores Fail-Close masked snapshots on DELETE /beetle/artifacts/{id} without PK collision on ID reuse.
CREATE TABLE IF NOT EXISTS artifact_archives (
    archive_id       TEXT PRIMARY KEY,
    artifact_id      TEXT NOT NULL,
    name             TEXT NOT NULL,
    category         TEXT NOT NULL,
    stage            TEXT NOT NULL,
    schema_type      TEXT NOT NULL DEFAULT '',
    schema_version   TEXT NOT NULL DEFAULT '',
    masking_version  TEXT NOT NULL DEFAULT 'v1',
    masked_payload   JSONB NOT NULL,
    lineage_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    archived_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_artifact_archives_artifact_id
    ON artifact_archives (artifact_id, archived_at DESC);
```

#### `migrations/002_testing_feedback_loop.sql`

동일 `fingerprint` 재발 시 `test_issues`에 UPSERT를 수행하여 `occurrence_count`를 증가시키고 `affected_csps`를 중복 없이 병합하며 최신 통합 5W1H `issue_markdown`을 갱신합니다. 개별 발생 이력은 `test_case_issues`로 보존합니다.

```sql
CREATE TABLE IF NOT EXISTS test_runs (
    run_id          TEXT PRIMARY KEY,
    tier            TEXT NOT NULL CHECK (tier IN ('dry-run', 'live')),
    modes           TEXT NOT NULL,
    seed            BIGINT NOT NULL,
    beetle_version  TEXT NOT NULL DEFAULT '',
    status          TEXT NOT NULL CHECK (status IN ('running', 'completed', 'aborted')),
    config_snapshot JSONB NOT NULL,
    started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at     TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS test_cases (
    case_id            TEXT PRIMARY KEY,
    run_id             TEXT NOT NULL REFERENCES test_runs(run_id) ON DELETE CASCADE,
    csp                TEXT NOT NULL,
    region             TEXT NOT NULL,
    zone               TEXT NOT NULL DEFAULT '',
    diversity_axis     TEXT NOT NULL,
    status             TEXT NOT NULL CHECK (status IN ('pass', 'fail', 'skipped')),
    request_id         TEXT NOT NULL DEFAULT '',
    input_artifact_id  TEXT REFERENCES artifacts(id) ON DELETE SET NULL,
    output_artifact_id TEXT REFERENCES artifacts(id) ON DELETE SET NULL,
    subrequest_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_message      TEXT NOT NULL DEFAULT '',
    replay_command     TEXT NOT NULL DEFAULT '',
    duration_ms        INTEGER NOT NULL DEFAULT 0,
    orphan_count       INTEGER NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_test_cases_run_status
    ON test_cases (run_id, status, csp);

CREATE TABLE IF NOT EXISTS test_issues (
    fingerprint        TEXT PRIMARY KEY,
    subsystem          TEXT NOT NULL,
    category           TEXT NOT NULL,
    triage_status      TEXT NOT NULL DEFAULT 'draft' CHECK (triage_status IN ('draft', 'confirmed', 'filed', 'dismissed')),
    title              TEXT NOT NULL,
    issue_markdown     TEXT NOT NULL,
    affected_csps      TEXT[] NOT NULL DEFAULT '{}',
    external_issue_url TEXT NOT NULL DEFAULT '',
    occurrence_count   INTEGER NOT NULL DEFAULT 1,
    first_seen_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS test_case_issues (
    case_id     TEXT NOT NULL REFERENCES test_cases(case_id) ON DELETE CASCADE,
    fingerprint TEXT NOT NULL REFERENCES test_issues(fingerprint) ON DELETE CASCADE,
    PRIMARY KEY (case_id, fingerprint)
);
```

#### `migrations/003_api_requests.sql` (Milestone 1.5: `lkvstore` 단계적 이관)

`status`/`progress`/`updated_at` 같은 소형 컬럼과 대용량 `JSONB` 컬럼(`request_info`, `response_data`, `subrequests`)을 분리하여, 상태 갱신 시 변경되지 않은 대용량 TOAST 포인터를 그대로 재사용할 수 있도록 설계합니다.

```sql
CREATE TABLE IF NOT EXISTS api_requests (
    req_id             TEXT PRIMARY KEY,
    status             TEXT NOT NULL CHECK (status IN ('Handling', 'Success', 'Error')),
    tumblebug_source   TEXT NOT NULL DEFAULT '',
    error_response     TEXT NOT NULL DEFAULT '',
    retry_info         JSONB,
    progress           JSONB,
    request_info       JSONB NOT NULL,
    response_data      JSONB,
    subrequest_summary JSONB,
    subrequests        JSONB,
    start_time         TIMESTAMPTZ NOT NULL,
    end_time           TIMESTAMPTZ,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_requests_ttl
    ON api_requests (status, end_time)
    WHERE status <> 'Handling';
```

### 4.3 DAG 계보 재귀 탐색 쿼리 예시 (`WITH RECURSIVE`)

특정 아티팩트(`$1`)로부터 파생된 모든 하위 Target(예: 다중 CSP 추천 결과, 연계된 SW/Data 모델)을 한 번의 쿼리로 조회합니다.

```sql
WITH RECURSIVE lineage_tree AS (
    SELECT a.id, a.category, a.stage, a.schema_type, NULL::text AS parent_id, ''::text AS relation_type, 0 AS depth
    FROM artifacts a
    WHERE a.id = $1
    UNION ALL
    SELECT c.id, c.category, c.stage, c.schema_type, e.parent_id, e.relation_type, lt.depth + 1
    FROM artifact_edges e
    JOIN lineage_tree lt ON e.parent_id = lt.id
    JOIN artifacts c ON c.id = e.child_id
    WHERE lt.depth < 16
)
SELECT id, category, stage, schema_type, parent_id, relation_type, depth
FROM lineage_tree
ORDER BY depth, id;
```

> [!IMPORTANT]
> **민감정보 마스킹 연계**: [`plan-for-artifact-and-lkvstore-management.md`](./plan-for-artifact-and-lkvstore-management.md)에 정의된 AST/정규식 마스킹(`pkg/core/artifact/masking.go`)을 `artifact_archives.masked_payload`, `test_cases`의 페이로드/요청 스냅샷, `test_issues.issue_markdown` 생성 직전에 **Fail-Close로 강제 적용**합니다. 마스킹에 실패하면 평문 저장을 차단하고 즉시 에러를 반환합니다.

---

## 5. 테스트 다양성 엔진, 동일 Depth `test-config.yaml` 및 5W1H 이슈 템플릿

### 5.1 다양성 축 및 안전 가드레일 (`cmd/test-cli/internal/diversity`)

기존 [`cmd/test-cli/stress-test/generator.go`](../../cmd/test-cli/stress-test/generator.go)의 합성 모델 생성 로직과 [`cmd/test-cli/infra-with-data-disk/runner.go`](../../cmd/test-cli/infra-with-data-disk/runner.go)의 E2E 라이프사이클 패턴을 공통 패키지로 일반화합니다. 통합 `onpremiseInfraModel` 변이 생성기가 VM, DataDisk, NLB, GPU, K8s 속성을 함께 생성하되, 실행 티어별로 파이프라인 범위를 안전하게 분리합니다.

- **Vertical 축 (스펙 상향/하향)**: `vcpu`, `memoryGb`, `rootDiskGb`, `dataDiskCount`, `dataDiskGb`, `gpuEnabled`, `nlbEnabled`, `k8sEnabled`, `osPreset`을 설정된 `bounds` 내 최소/중간/최대 및 비대칭 비율로 변이
- **Horizontal 축 (규모 및 배치)**: `nodes` 수량 증감, 다중 서브넷/보안그룹, `targets`에 지정된 `csp x region x zone` 순회 (`dry-run`에 한해 `autoDiscoverRegions: true` 옵션으로 Tumblebug 등록 리전/존 자동 확장 지원)
- **Random 축 (제약 조건부 무작위)**: 고정 `--seed` 기반 `math/rand`로 `bounds` 범위 안에서 조합 생성 + `--replay <runId>/<caseId>` 1줄 재현 지원
- **하드 가드레일**:
  - `execution.tier`: `dry-run` (Recommend + Validate 전용, 전체 파이프라인 커버, 클라우드 비용 \$0) vs `live` (기본은 Infra + DataDisk + 선택 NLB, GPU/K8s는 `allowExpensiveLive: true` 명시 시에만 허용, `defer` 2단계 자원 정리)
  - `execution.abortCspOnOrphan`: `live` 실패 후 정리가 완료(`orphans == 0`)되면 다음 케이스를 진행하되, 고아 자원 잔류(`orphans > 0`) 시 해당 CSP 실행을 즉시 중단하고 잔여 리소스 ID 경고를 출력
  - `execution.pollIntervalSeconds`: 최소 `10s` 강제 (CB-Tumblebug / CB-Spider 회로차단기 보호)
  - `execution.budget.maxTotalVcpuPerCase` / `maxTotalCases`: 초과 시 생성 또는 실행 단계에서 즉시 차단
  - `execution.maxConsecutiveFailures`: 연속 실패 임계치 도달 시 조기 중단

### 5.2 동일 Depth 표준 `test-config.yaml` 명세

기존 `cmd/test-cli/*`의 설정 파일은 수정하지 않고, 신규 `cmd/test-cli/varifier/testconf/template-test-config.yaml`에 다음 수평 구조를 적용합니다.

```yaml
# 1. 연결 정보
beetle:
  endpoint: http://localhost:8056
  namespaceId: mig01
  authConfigFile: testconf/auth-config.json
  baseRequestFile: testconf/recommendation-request.json

# 2. 실행 제어 (병렬성, 티어, 폴링 보호, 비용/고아자원 안전장치)
execution:
  tier: dry-run # dry-run ($0, 전 파이프라인) | live (예산 제한 실프로비저닝 + 2단계 정리)
  allowExpensiveLive: false # true 시에만 live 모드에서 GPU/K8s 프로비저닝 허용
  abortCspOnOrphan: true # live 정리 후 orphans > 0 발생 시 해당 CSP 즉시 중단
  parallel:
    enabled: false # true: parallel, false: sequential
    maxWorkers: 2 # 동시 실행 워커 상한
    startDelaySeconds: 10 # 병렬 시작 시차 (Tumblebug read burst 방지)
  pollIntervalSeconds: 10 # 최소 10s 강제
  maxConsecutiveFailures: 5 # 연속 실패 시 조기 중단
  budget:
    maxTotalCases: 20
    maxTotalVcpuPerCase: 16

# 3. 테스트 대상 CSP / Region / Zone (자유 선택)
targets:
  - csp: aws
    regions: [ap-northeast-2, us-east-1]
    zones: [] # 비우면 기본 존, 지정 시 해당 존 순회
    execute: true
  - csp: azure
    regions: [koreasouth, koreacentral]
    zones: []
    execute: true

# 4. 다양성 변이 규칙 (관리 가능한 범위 Bounds 설정)
diversity:
  enabled: true # false면 baseRequestFile 고정 테스트
  modes: [vertical, horizontal, random]
  autoDiscoverRegions: false # dry-run 전용: true 시 Tumblebug 등록 리전/존 자동 확장
  seed: 20261209 # 동일 시드 = 100% 재현
  randomCases: 10
  bounds:
    nodes: { min: 1, max: 3 }
    vcpu: { min: 1, max: 8 }
    memoryGb: { min: 2, max: 16 }
    rootDiskGb: { min: 30, max: 100 }
    dataDiskCount: { min: 0, max: 2 }
    dataDiskGb: { min: 10, max: 50 }

# 5. 결과 및 순수 5W1H 이슈 초안 출력
report:
  outputDir: testresult
  generateIssueDrafts: true # 순수 5W1H Markdown 파일만 생성 (수동 검토 후 등록)
  saveToBeetleDb: false # true 시 QA 실행/이슈를 CM-Beetle PostgreSQL에 적재
```

### 5.3 서브시스템 귀책 분류 및 5W1H Markdown 이슈 초안 템플릿

- **귀책 분류 규칙 (`classifier.go`)**:
  1. `GET /beetle/request/{reqId}`의 `SubRequests` 중 실패 지점(HTTP status, targetPath) 확인
  2. Tumblebug `400/404` 또는 `5xx` + Spider 경유 에러 문구 패턴 분석:
     - `cm-beetle`: Beetle 자체 `400/500`, 추천/변환 실패, SubRequest 미호출 내부 에러
     - `cb-tumblebug`: Tumblebug API 경로/상태 전이/내부 오류 (예: `/spider/vm` vs `/spider/node` URL 불일치 등)
     - `cb-spider`: Tumblebug가 전달한 Spider 드라이버/프로바이더 호출 오류
     - `csp-constraint`: CSP 정책/용량 제약 (예: 부착 디스크 크기 변경 불가, 특정 존 스펙 미지원)
     - `env-transient`: 타임아웃, 429 Rate Limit, 회로차단기 일시 차단
  3. `Fingerprint = sha256(subsystem + normalizedEndpoint + statusCode + normalizedErrorCore)`로 동일 버그 병합

- **5W1H 이슈 초안 템플릿 (`issues/<fingerprint>.md`)**:

```markdown
# [Draft][cb-tumblebug] <1줄 증상 요약>

- **Fingerprint**: `sha256:9f8a...` | **Category**: `code-bug` | **Status**: `draft`
- **Occurrences**: 3 cases across 2 CSPs (`aws`, `gcp`)

## 5W1H Summary

- **Who (Subsystem)**: `cb-tumblebug` (`v0.14.0`) via `cm-beetle` (`v0.6.7`)
- **What (Symptom)**: HTTP `500` on `POST /beetle/migration/infra` during DataDisk attachment check
- **When (Occurrence)**: First `2026-12-09T14:10:00Z`, Last `2026-12-09T14:22:15Z` (`run-20261209-1410`)
- **Where (Target & Path)**: `aws/ap-northeast-2`, `gcp/asia-northeast3` -> `TB GET /ns/{ns}/infra/{id}/node/{id}`
- **Why (Evidence-Based Cause)**: SubRequest `#14` returned `404` before circuit breaker triggered
- **How (Reproduce)**:
  - Replay: `go run ./cmd/test-cli/varifier -config testconf/test-config.yaml -replay run-20261209-1410/case-004`
  - Request ID: `req-d0g5...` (masked input payload attached in `artifacts/qa/...`)
  - Expected `200 OK` vs Actual `500 Internal Server Error`
```

---

## 6. 선택 트랙: 로컬 SeaweedFS 기반 온프레미스 S3 마이그레이션 메타데이터 실증

본 트랙은 Artifact 주 저장소와 무관한 **독립 선택 프로필**입니다. Apache 2.0 라이선스인 `SeaweedFS`를 로컬에 띄워 [`pkg/api/rest/controller/test_client_helper.go`](../../pkg/api/rest/controller/test_client_helper.go)와 [`transx/s3-minio.go`](../../transx/s3-minio.go)(`minio-go/v7`, Apache 2.0)로 S3 마이그레이션 누락 메타데이터를 실증 검증합니다.

| 계층             | 마이그레이션 필수 메타데이터                                          | 수집 수단                   | 현재 Beetle / `transx` 상태                             | 실무 주의사항 및 Gap                                         |
| :--------------- | :-------------------------------------------------------------------- | :-------------------------- | :------------------------------------------------------ | :----------------------------------------------------------- |
| **Bucket 기본**  | 버킷명, 리전, Versioning, Encryption, Policy, Tagging, CORS           | 표준 S3 API (`minio-go/v7`) | **조회 구현됨** (`test_client_helper.go`)               | 클라우드 전역 버킷명 유일성 충돌 시 리네임 매핑 필요         |
| **Bucket 확장**  | Lifecycle(ILM 만료/티어링), Object Lock(WORM), Event Notification     | 표준 S3 API (`minio-go/v7`) | **미지원 (Gap)**                                        | Object Lock은 타깃 버킷 생성 시점에만 활성화 가능            |
| **Object 레벨**  | Key, 크기, Content-Type, Custom Metadata(`x-amz-meta-*`), Object Tags | 표준 S3 API (`minio-go/v7`) | **부분 지원** (`transx` 전송, 메타/태그 전파 보강 필요) | Multipart 객체의 ETag는 MD5가 아니므로 크기/SHA256 검증 필요 |
| **Object 이력**  | 과거 Version ID, Delete Marker, Storage Class                         | `ListObjects(WithVersions)` | **미지원 (Gap)**                                        | 최신 버전만 이관 vs 전체 이력 이관 정책 분리 필요            |
| **Server / IAM** | IAM Users/Groups/Policies, Service Accounts, Quota, 총 용량/객체 수   | S3 Admin / `cm-honeybee`    | **미지원 (Gap)**                                        | 표준 S3 API로 조회 불가, IAM 문법 매핑 필요                  |

---

## 7. 단계별 구현 마일스톤 및 검증 계획

### Milestone 1: PostgreSQL 기반 Artifact/DAG 계보/아카이브 + Testing 저장소 + 마스킹

1. `deployments/docker-compose/docker-compose.yaml`: `cm-beetle-postgres` (`postgres:16-alpine`, 내부 `5432`, 호스트 개발 바인딩 `127.0.0.1:${BEETLE_POSTGRES_HOST_PORT:-5434}:5432`) 서비스 및 healthcheck 추가 (`cm-beetle` 환경변수 `BEETLE_POSTGRES_*` 연결).
2. `pkg/config/config.go` & `conf/template-config.yaml`: `PostgresConfig` 추가 (`2초 간격 최대 15회(30초)` 재시도 후 실패 시 `log.Fatal` 즉시 종료, `No Fallback`).
3. `pkg/core/artifact/`:
   - `migrations/001_init_artifacts.sql`, `002_testing_feedback_loop.sql` (`embed.FS` + `pgx/v5` 마이그레이터)
   - `repository.go` (단위 테스트 In-Memory Fake 분리용 얇은 인터페이스) + `repository_postgres.go` (`JSONB` + `artifact_edges` `WITH RECURSIVE` DAG 계보, 기존 `/lineage` 응답 100% 하위 호환 + `nodes`/`edges` `omitempty` 확장, 조회 시 Lazy Upcasting)
   - `masking.go` (AST + 정규식 다계층 민감정보 마스킹, Fail-Close) + `DELETE /beetle/artifacts/{id}` 시 단일 트랜잭션 `artifact_archives` 이관 삭제
   - 서버 기동 시 기존 `./db/artifacts/*.json` -> PostgreSQL **1회성 멱등 자동 임포트** (`ON CONFLICT DO NOTHING`) 후 기존 파일 스토어 점진적 제거
4. `pkg/api/rest/controller/testing.go`: Swagger `[Testing]` 태그 최소 3개 API (`POST /beetle/testing/runs`, `GET /beetle/testing/runs`, `GET /beetle/testing/issues`) 추가 (`test_issues` UPSERT 시 `occurrence_count`, `affected_csps`, `issue_markdown` 통합 갱신; `lkvstore`는 유지하고 실패 요청의 `SubRequest` 스냅샷만 `test_cases`에 복사 저장).

### Milestone 1.5: `lkvstore` -> PostgreSQL (`api_requests`) 단계적 이관

1. `pkg/core/artifact/migrations/003_api_requests.sql`: 소형 상태 컬럼과 대용량 `JSONB` 컬럼 분리 스키마 추가.
2. `pkg/core/common/request_manager.go` & `pkg/api/rest/middlewares/`: 요청 추적 저장소 백엔드를 PostgreSQL(`api_requests`)로 전환(요청 추적 기록 실패 시 본 API 응답 격리 정책 포함) 및 7일 TTL 배치 정리 연결.
3. `./db/beetle.db` 및 `pkg/lkvstore` 의존성 점진적 제거로 CM-Beetle 상태 저장소를 PostgreSQL 단일화.

### Milestone 2: 다양성 테스트 엔진 + `varifier` (`make varify`) + 5W1H 이슈 초안

1. `cmd/test-cli/internal/diversity/`:
   - 동일 Depth 설정 구조체 및 `Validate()` (`Bounds` 검증, `pollIntervalSeconds >= 10s`)
   - `Vertical` / `Horizontal` / `Random` 변이 생성기 + `seed` 기반 `--replay` 재현기
2. `cmd/test-cli/varifier/`:
   - `dry-run` / 예산 제한 `live` 실행 + `defer` 2단계 자원 정리(`orphans == 0` 검증)
   - `X-Request-Id` 기반 `SubRequests` 증거 수집 + 마스킹(Fail-Close)
   - 서브시스템 귀책 분류(`classifier.go`) + `Fingerprint` 중복 병합 + `run-data.json`, `run-summary.md`, `issues/<fingerprint>.md` 생성 (`saveToBeetleDb: true` 시 Milestone 1 API 연동)

### Milestone 3: 선택 트랙 (SeaweedFS S3 실증) 및 구 `test-cli` 정리

1. `deployments/docker-compose/docker-compose.seaweedfs.yaml` (Apache 2.0) 및 S3 마이그레이션 메타데이터 검증 테스트베드 구축.
2. 기존 `cmd/test-cli/` 중 `varifier`로 대체 가능한 구 테스트 CLI를 검증 후 순차적으로 deprecated/archive 처리.

### Future Roadmap (후속 단계)

- **Beetle UX Lab UI**: 안정화된 `test_runs` / `test_issues` API를 연결하여 5W1H 이슈 카드, 트리아지 상태 변경(`PATCH /beetle/testing/issues/{fingerprint}`), `Copy Markdown`, `Copy Replay Command` 버튼 제공.
- **AI Agent 연계**: `pgvector` 유사 이슈 검색, 주기적 CSP 스펙/존 스냅샷 Diff, 저토큰 테스트 이력 조회 인터페이스, `--replay` 검증 기반 Draft PR 제출 루프 구축.

---

### 검증 계획 (Verification Plan)

- **빌드 검증**: `go build ./cmd/... ./pkg/... ./imdl/...`
- **Milestone 1 테스트**:
  - `go test -race ./pkg/core/artifact/...` (In-Memory Fake 단위 테스트 + 마스킹 Fail-Close 0유출 검증 + Postgres DAG `WITH RECURSIVE` 및 `JSONB` 통합 테스트)
  - `go test -race ./pkg/api/rest/...`
- **Milestone 1.5 테스트**:
  - `go test -race ./pkg/core/common/... ./pkg/api/rest/middlewares/...` (`api_requests` 상태 분리 갱신 및 7일 TTL 정리 검증)
- **Milestone 2 테스트**:
  - `go test -race ./cmd/test-cli/internal/diversity/... ./cmd/test-cli/varifier/...` (동일 `seed` 재현성, `Bounds` 및 예산 상한 초과 차단, 4종 귀책 분류 및 Fingerprint 병합)
  - 8개 CSP 대상 `make varify EXTRA_ARGS="-tier dry-run"` 파일럿 실행 -> `run-summary.md` 및 `issues/*.md` 5W1H 품질 점검
  - 단일 CSP 소규모 `make varify EXTRA_ARGS="-tier live"` 파일럿 실행 -> `orphans == 0` 및 `--replay` 재현 확인
