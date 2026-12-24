# Plan: 품질 피드백 루프(Artifact, Lineage, VarifyX, 5W1H 이슈) 고도화 및 결함 개선 계획

> **Status**: `Completed (Core & Extended Scope; Milestone 3 Cleanup Deferred)`  
> **Date**: 2026-12-10 (Naming updated 2026-12-14: `diversity-runner` -> `Varifier` -> `VarifyX` / `varifyx`)  
> **Target Subsystems**: `pkg/core/artifact`, `pkg/core/common`, `pkg/redact`, `pkg/postgres/migrations`, `pkg/api/rest`, `cmd/test-cli/varifyx`, `cmd/test-cli/internal/diversity`, `ui`  
> **Related Documents**:
>
> - [`docs/plan/semi-automated-test-issue-feedback-loop-plan.md`](./semi-automated-test-issue-feedback-loop-plan.md)
> - [`docs/plan/varifier-rename-and-improvement-plan.md`](./varifier-rename-and-improvement-plan.md)

---

## 1. 배경 및 현황 진단

CM-Beetle에 도입된 **Artifact / DAG Lineage / VarifyX / 이슈 리포트 / 요청 추적(`api_requests`)** 엔진은 개별 단위 기능으로 동작하지만, **"테스트 실행 -> 증거/아티팩트 연결 -> 5W1H 이슈 트리아지 -> 수정 후 회귀 재검증 -> 종료"** 라는 전체 순환 루프 관점에서 다음 4가지 구조적 병목이 확인되었습니다.

1. **데이터 무결성 결함**: `run-data.json` 마스킹 시 `fingerprint` 키가 오탐 마스킹으로 파괴되고, 다중 케이스 병합 시 5W1H 마크다운의 원인과 재현 명령이 서로 다른 케이스를 가리키며, 동일 `runId` 재전송 시 `occurrence_count`가 중복 누적됩니다.
2. **Write-Only 테이블**: `test_cases`, `test_case_issues`, `artifact_archives` 테이블은 저장만 되고 조회 및 트리아지 수정 API가 없어 사후 감사와 이슈 관리가 차단되어 있습니다.
3. **Artifact DAG <-> VarifyX 단절**: `test_cases` 스키마에 `input_artifact_id` / `output_artifact_id` 컬럼은 있으나 VarifyX가 전혀 연결하지 않아, 실패 케이스에서 입력/추천 모델 계보로 이어지지 않습니다.
4. **Harden -> Re-Verify -> Close 닫힌 루프 및 용어 표준화 부재**: 수정 후 특정 `fingerprint`만 재검증하거나 Run 간 회귀(Regression)를 비교하는 흐름이 없고, `Who/What/When/Where/Why/How`를 `6W`로 표기하는 용어 비표준이 남아 있습니다.

---

## 2. 기존 계획 대비 구현 갭 분류 (`semi-automated-test-issue-feedback-loop-plan.md` 기준)

### 2.1 기존 계획에 포함되어 있으나 미구현 / 부분구현된 항목

1. **Milestone 1 / 1.5 잔여 항목**:
   - 레거시 파일 스토어([`pkg/core/artifact/store.go`](../../pkg/core/artifact/store.go)) 어댑터 및 [`pkg/lkvstore`](../../pkg/lkvstore/lkvstore.go) 의존성 최종 제거 ([`cmd/cm-beetle/main.go`](../../cmd/cm-beetle/main.go), [`request_store.go`](../../pkg/core/common/request_store.go) 내 레거시 분기 포함)
   - `test_cases` <-> `artifacts` FK 실연결 (`input_artifact_id`, `output_artifact_id` 기록)
   - `TestRun.BeetleVersion` 및 `tumblebugVersion` 자동 수집/기록 (현재 빈 문자열 `""` 전달로 `dev` 고정)
2. **Milestone 2 부분 미구현 항목**:
   - `beetle.baseRequestFile` 로드 및 `diversity.enabled: false` 고정 베이스라인 테스트 연동 ([`config.go`](../../cmd/test-cli/internal/diversity/config.go))
   - `dry-run` 실행 시 Recommend 외 `/beetle/validation/...` 호출 검증 ([`runner.go`](../../cmd/test-cli/varifyx/runner.go))
   - `live` 모드에서 NLB / K8s 파이프라인 전용 이관 및 2단계 정리 분기 (현재 `infra` 경로만 하드코딩됨)
   - 세부 변이 축(`osPreset`, 다중 서브넷/보안그룹, `autoDiscoverRegions`의 존(Zone) 자동 확장)
   - 실환경 파일럿 검증 (8개 CSP 대상 `dry-run` + 단일 CSP 소규모 `live`)
3. **Milestone 3 및 Future Roadmap (미착수)**:
   - 기존 `cmd/test-cli/` 중 `varifyx`로 대체 가능한 구 테스트 CLI의 deprecated/archive 정리
   - `PATCH /beetle/testing/issues/{fingerprint}` 및 Beetle UX Lab UI 통합
   - AI Agent 연계 (`pgvector` 유사 이슈 검색, CSP 스펙/존 스냅샷 Diff, `--replay` 검증 기반 Draft PR 루프)

### 2.2 기존 계획에 포함되지 않았던 신규 발견 결함 및 구조 보강 항목

1. **구현 과정에서 발생한 신규 P0 결함 6건**:
   - [`masking.go`](../../pkg/core/artifact/masking.go): `sensitiveKeyTokens`에 `"fingerprint"`가 포함되어 `run-data.json`의 `issues[].fingerprint`가 `"[MASKED]"`로 파괴됨
   - [`classifier.go`](../../cmd/test-cli/varifyx/classifier.go): 다중 케이스 병합 시 `SampleReqID`/`SampleReplay`는 첫 케이스를 유지하고 5W1H 마크다운 본문은 마지막 케이스로 덮어쓰는 모순
   - [`repository_postgres.go`](../../pkg/core/artifact/repository_postgres.go) / [`repository.go`](../../pkg/core/artifact/repository.go): `RecordTestRun` 동일 `runId` 재전송 시 `occurrence_count`가 계속 가산되고 이미 트리아지된 `issue_markdown`을 덮어씀
   - [`runner.go`](../../cmd/test-cli/varifyx/runner.go): Live `nameSeed`가 `varify001` 고정 패턴이어서 서로 다른 Run 간 리소스 이름 충돌 위험
   - [`testing.go`](../../pkg/api/rest/controller/testing.go) / [`artifact.go`](../../pkg/api/rest/controller/artifact.go): DB 내부 오류도 `400 Bad Request`로 반환하고, Artifact 컨트롤러가 `c.Request().Context()` 대신 `context.Background()`를 사용해 요청 취소 및 `X-Request-Id` 전파가 단절됨
   - [`request_store.go`](../../pkg/core/common/request_store.go): TTL 정리가 `status <> 'Handling'`만 삭제하여, 서버 크래시/재시작 시 고아 `Handling` 행이 영구 잔류함
2. **기존 계획에 없던 신규 API 및 구조 보강 제안**:
   - Write-Only 테이블 조회/감사 API 3종 (`GET /beetle/testing/runs/{runId}`, `GET /beetle/testing/issues/{fingerprint}`, `GET /beetle/artifacts/archives`)
   - `resolved` 상태 및 회귀(Regression) 자동 재오픈 (`reopened_count`, `triage_note`, `resolved_in_version`)
   - Artifact DAG 삭제 시 인접 `artifact_edges` 스냅샷 보존 + Dangling Parent 명시 검증 + `UpdateArtifact` 엣지 교체 지원
   - Orphan 전용 카테고리(`orphan-leak`) 및 에러 정규화 강화 (이중따옴표, 동적 `varify` 리소스명, 장문 숫자 ID, 하위 `SubRequest.StatusCode` 기준 해싱)
   - Varifier 닫힌 루프 CLI 모드 (`-verify-issue <fingerprint>`, `-diff-with <prevRunId>`)
   - 마스킹 엔진 단일화 ([`pkg/redact`](../../pkg/redact/redact.go) <-> [`pkg/core/artifact/masking.go`](../../pkg/core/artifact/masking.go))
   - UX Lab의 Artifact DAG (`nodes`/`edges`) 그래프 시각화

### 2.3 용어 표준화 결정: `6W` -> `5W1H`

- **사유**: 실제 이슈 요약 항목은 **Who, What, When, Where, Why (5W)** 와 **How (1H)** 로 구성되므로, 국제 표준 표기인 **`5W1H`** 로 교정합니다.
- **영향 범위 및 안전성**: DB 컬럼명, JSON 필드명, REST API 경로 등 계약(Contract) 식별자에는 `6W`가 전혀 사용되지 않았습니다. 주석, CLI/Makefile 설명, Markdown 헤더(`## 6W Summary` -> `## 5W1H Summary`), Swagger 설명, 문서, 테스트 assertion([`reporter_test.go`](../../cmd/test-cli/varifyx/reporter_test.go))에만 존재하므로 브레이킹 체인지 없이 안전하게 일괄 교정할 수 있습니다.

---

## 3. 우선순위별 상세 개선 계획

### Phase 1 (P0): 데이터 손상, 기능 결함 수정 및 `6W -> 5W1H` 표준화 (Completed)

| # | 영역 | 대상 파일 | 수정 내용 | 기대 효과 |
| :-: | :--- | :--- | :--- | :--- |
| **1** | **Masking 오탐 수정** | [`pkg/core/artifact/masking.go`](../../pkg/core/artifact/masking.go) | `sensitiveKeyTokens`에서 일반 `"fingerprint"` 제거, `sshfingerprint`/`keyfingerprint`/`certfingerprint` 등 보안 지문 키만 마스킹 | `run-data.json`의 `issues[].fingerprint` 식별자 보존 |
| **2** | **5W1H 대표 샘플 일관성** | [`cmd/test-cli/varifyx/classifier.go`](../../cmd/test-cli/varifyx/classifier.go) | `IssueDraft`에 대표 `SampleCase` 고정, 5W1H 본문과 `Replay`/`RequestId`가 동일 케이스를 가리키도록 고정하고 영향받은 전체 CSP/케이스 목록 병기 | 이슈 본문과 재현 명령 불일치 제거 |
| **3** | **RecordTestRun 멱등성** | [`pkg/core/artifact/repository_postgres.go`](../../pkg/core/artifact/repository_postgres.go), [`repository.go`](../../pkg/core/artifact/repository.go) | `test_case_issues`에 `ON CONFLICT DO NOTHING` 선삽입 후 distinct `case_id` 수(`COUNT(*)`)로 `occurrence_count` 재산출 + `confirmed`/`filed` 상태 이슈의 `title`/`issue_markdown` 덮어쓰기 방지 | 동일 Run 재전송 시 카운트 왜곡 및 수동 편집 손실 방지 |
| **4** | **Live 파이프라인 분기 및 NameSeed** | [`cmd/test-cli/varifyx/runner.go`](../../cmd/test-cli/varifyx/runner.go) | `infra`, `nlb`, `k8sCluster` 파이프라인별 마이그레이션 응답 디코딩 및 `DELETE` 정리 핸들러 분리 + `nameSeed`에 Run 식별 접미사 추가(예: `vr<4hex><001>`) | NLB/K8s Live 오동작 및 Run 간 리소스 충돌 방지 |
| **5** | **HTTP 상태코드 및 Context 전파** | [`pkg/api/rest/controller/testing.go`](../../pkg/api/rest/controller/testing.go), [`artifact.go`](../../pkg/api/rest/controller/artifact.go), [`service.go`](../../pkg/core/artifact/service.go) | 입력 검증 오류(`400`)와 저장소 내부 오류(`500`) 센티널 에러 분리 + `c.Request().Context()`를 `service.go` Repo 함수까지 직접 전파 | 정확한 HTTP 에러 분류 및 요청 취소/`X-Request-Id` 추적 유지 |
| **6** | **고아 Handling 복구** | [`pkg/core/common/request_store.go`](../../pkg/core/common/request_store.go) | `InitPostgresRequestStore` 기동 시 이전 프로세스의 미완료 `Handling` 행을 `Error`("interrupted by server restart")로 일괄 전이 | 크래시/재시작 후 TTL 미삭제 고아 행 축적 방지 |
| **7** | **`6W -> 5W1H` 표준화** | `Makefile`, `cmd/cm-beetle/main.go`, `cmd/test-cli/varifyx/*`, `pkg/api/rest/controller/testing.go`, `pkg/core/artifact/*`, `docs/plan/*`, Swagger | `6W` 표기를 `5W1H`로 일괄 교정 (`## 5W1H Summary` 포함) 및 `make swag` 재생성 | 글로벌 오픈소스 표준 용어 정합성 확보 |

---

### Phase 2 (P1): 단절된 피드백 루프 완결 (Artifact <-> VarifyX <-> Issue Triage) (Completed)

#### 2.1 Testing 조회/트리아지 라이프사이클 완결 (`004_testing_triage_lifecycle.sql`)

- **마이그레이션 추가**: `pkg/postgres/migrations/004_testing_triage_lifecycle.sql`
  ```sql
  ALTER TABLE test_issues DROP CONSTRAINT IF EXISTS test_issues_triage_status_check;
  ALTER TABLE test_issues
      ADD CONSTRAINT test_issues_triage_status_check
      CHECK (triage_status IN ('draft', 'confirmed', 'filed', 'resolved', 'dismissed'));

  ALTER TABLE test_issues
      ADD COLUMN IF NOT EXISTS triage_note TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS resolved_in_version TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS last_seen_version TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS reopened_count INTEGER NOT NULL DEFAULT 0;
  ```
- **신규 REST API 3종** ([`testing.go`](../../pkg/api/rest/controller/testing.go), [`server.go`](../../pkg/api/rest/server.go)):
  1. `GET /beetle/testing/runs/{runId}`: Run 메타데이터, 소속 `test_cases` 목록, 상태별 집계 반환
  2. `GET /beetle/testing/issues/{fingerprint}`: 이슈 상세 + `test_case_issues` 기반 연결된 `case_ids` 및 최근 실패 `test_cases` 스냅샷 반환
  3. `PATCH /beetle/testing/issues/{fingerprint}`: `triageStatus`, `externalIssueUrl`, `triageNote`, `resolvedInVersion` 갱신
- **회귀(Regression) 자동 감지**: `resolved` 상태인 이슈와 동일 `fingerprint`가 새로운 Run에서 재발하면 `triage_status`를 `confirmed`로 자동 복귀시키고 `reopened_count`를 증가시킴.

#### 2.2 Artifact DAG <-> Varifier 연결 및 미구현 실행 옵션 보완

- **실패 케이스 Artifact 자동 아카이빙 연계**:
  - VarifyX의 `saveToBeetleDb: true` 또는 `report.saveArtifactsOnFail: true` 설정 시, 실패 케이스의 합성 입력(`OnpremInfra`)을 `POST /beetle/artifacts` (`stage=source`)로 저장해 `TestCase.InputArtifactId`에 기록.
  - 추천 성공 후 마이그레이션 단계에서 실패한 경우 추천 결과(`RecommendedInfra`)를 `stage=planning`, `parentId=inputArtifactId`로 추가 저장해 `TestCase.OutputArtifactId`에 기록.
- **미구현 설정/실행 경로 정리**:
  - `dry-run` 티어에서 Recommend 성공 후 `/beetle/validation/...` 호출 단계 연결 (`infra`, `nlb`, `k8sCluster`).
  - [`config.go`](../../cmd/test-cli/internal/diversity/config.go)의 미사용 `beetle.baseRequestFile`을 실제로 로드(`diversity.enabled: false` 베이스라인 실행 포함)하거나 불필요 시 제거 (`Simple > Complex`, `No Fallback`).
  - [`main.go`](../../cmd/test-cli/varifyx/main.go)의 `BeetleVersion`을 `-beetle-version` 플래그 또는 Beetle 버전 조회로 자동 기록.
  - `autoDiscoverRegions` 시 존(Zone) 자동 확장 옵션 및 `osPreset`/다중 서브넷 변이 보강.

#### 2.3 Artifact DAG 무결성 및 Archive 감사 API

- **Dangling Parent 차단 (`No Fallback`)**: [`repository_postgres.go`](../../pkg/core/artifact/repository_postgres.go#L98-L105)에서 미존재 `parentId`/`relations[].parentId`를 조용히 무시(`INSERT ... SELECT` 0행)하는 대신 명시적으로 검증해 실패 반환(Postgres/Memory 동작 통일).
- **Update 시 엣지 동기화**: `UpdateArtifact`에서 `relations` 전달 시 기존 엣지와의 불일치/잔여 엣지를 정리하는 동기화 옵션 제공.
- **삭제 아카이브의 인접 엣지 보존 및 조회 API**:
  - `DeleteArtifactWithArchive` 실행 시 삭제 직전 해당 노드의 incoming/outgoing `artifact_edges`를 `artifact_archives.lineage_snapshot`에 저장해 `ON DELETE CASCADE`로 인한 계보 이력 유실 방지.
  - `GET /beetle/artifacts/archives` (필터: `artifactId`, `limit`) 조회 API 추가.
- **DAG 깊이 제한 통일**: `MemoryRepository.GetDAGLineage`의 조상 탐색에도 `-16` 깊이 제한을 적용해 Postgres(`WITH RECURSIVE`)와 일치시킴.

---

### Phase 3 (P2): 시스템 개선 엔진 고도화 및 가시성 연계 (Core Completed)

1. **5W1H 분류기 및 Fingerprint 정밀화 (Completed)** ([`classifier.go`](../../cmd/test-cli/varifyx/classifier.go)):
   - `CategoryOrphanLeak = "orphan-leak"` 카테고리 신설.
   - `normalizeErrorCore` 강화: 이중따옴표(`"..."`), 동적 `varify\d{3}-[a-z0-9-]+` 리소스명, 12자리 이상 숫자 ID 정규화.
   - 하위 `SubRequest` 실패가 식별된 경우 외부 HTTP 상태 대신 `SubRequest.StatusCode`를 Fingerprint 해시 입력으로 사용.
2. **"Harden -> Re-Verify -> Close" 닫힌 회귀 검증 루프 (Completed)**:
   - `-verify-issue <fingerprint>`: `GET /beetle/testing/issues/{fingerprint}`에서 실패 케이스를 조회해 재실행하고, 전량 통과 시 `PATCH /beetle/testing/issues/{fingerprint}`로 `resolved` 전환 지원.
   - `-diff-with <prevRunId>`: 이전 Run 대비 `New Failures`, `Fixed Cases`, `Persistent Failures`, `Orphan Delta`를 비교한 `run-diff.md` 생성.
3. **마스킹 엔진 단일화 및 레거시 스토어 최종 제거 (Completed)**:
   - [`pkg/redact/redact.go`](../../pkg/redact/redact.go)와 [`pkg/core/artifact/masking.go`](../../pkg/core/artifact/masking.go)의 민감정보 패턴 규칙을 공통 레이어로 통합.
   - 레거시 [`pkg/core/artifact/store.go`](../../pkg/core/artifact/store.go) 및 [`pkg/lkvstore`](../../pkg/lkvstore/lkvstore.go) 호출부(`cmd/cm-beetle/main.go`, `request_store.go`) 최종 정리.
4. **Beetle UX Lab (`ui/`) 가시화 연계 (Completed)**:
   - [`ui/src/api/client.ts`](../../ui/src/api/client.ts)의 `getArtifactLineage`를 `nodes`/`edges` 기반 DAG 그래프 뷰로 확장.
   - **VarifyX Testing & 5W1H Issue Triage** 화면 신설: Run 목록/상세, 5W1H 이슈 카드(서브시스템/CSP/발생횟수 필터), `Copy Replay Command`, `Copy 5W1H Markdown`, Triage 상태/이슈 URL 저장 UI 제공.
5. **기존 계획 Milestone 3 선택 트랙 (Optional)**:
   - 기존 `cmd/test-cli/` 중 `varifyx`로 대체 가능한 구 테스트 CLI 정리.

---

## 4. 단계별 실행 로드맵 및 검증 기준

| 단계 | 범위 | 검증 명령 및 통과 기준 |
| :--- | :--- | :--- |
| **Step 1 (Phase 1)** | P0 결함 6건 + `6W -> 5W1H` 표준화 + Swagger 갱신 | - `git grep -w "6W"` 0건<br>- `go vet ./cmd/test-cli/internal/diversity/... ./cmd/test-cli/varifyx/... ./pkg/core/... ./pkg/api/...`<br>- `go test -v ./cmd/test-cli/internal/diversity/... ./cmd/test-cli/varifyx/... ./pkg/core/artifact/... ./pkg/core/common/... ./pkg/api/rest/controller/...`<br>- `run-data.json` 내 `fingerprint` 보존, 동일 `runId` 2회 적재 시 `occurrence_count` 불변, `k8s`/`nlb` Live 분기 mock 테스트 통과 |
| **Step 2 (Phase 2)** | `004` 마이그레이션 + Testing 조회/Triage API + Artifact-VarifyX 연결 + Archive API + `make swag` | - `POST /runs -> GET /runs/{id} -> GET /issues/{fp} -> PATCH /issues/{fp}` 통합 테스트 통과<br>- `resolved` 이슈 재발 시 `confirmed` + `reopened_count` 증가 확인<br>- 실패 케이스의 `inputArtifactId`/`outputArtifactId` DAG 계보 조회 확인<br>- `GET /beetle/artifacts/archives` 및 삭제 시 `lineage_snapshot` 엣지 보존 확인 |
| **Step 3 (Phase 3)** | 분류기 정밀화 + `-verify-issue` / `-diff-with` + 마스킹 통합 + UX Lab UI + 레거시 정리 | - 이중따옴표/동적 ID 병합 및 `-verify-issue` 기반 `draft -> resolved -> regression` 시나리오 검증<br>- `cd ui && npm run lint` 및 프로덕션 빌드 통과<br>- 8개 CSP 대상 `make varifyx EXTRA_ARGS="-tier dry-run"` 및 단일 CSP `live` 파일럿 검증 |

---

## 5. 최종 완료 및 실증 결과

1. **첫 실전 Harden 사이클 (`enrichCandidateSpecZones`)**:
   - 8개 CSP `dry-run` 파일럿(`run-20261210-063539`)에서 포착된 `aws/ap-northeast-2` `t2.small` 서브넷 존 누락 이슈(`sha256:1e90e30fbd94e410`)를 [`zone_resolver.go`](../../pkg/core/recommendation/zone_resolver.go)에서 수정.
   - 재검증 실행(`run-20261210-072717`)에서 8개 CSP 16케이스 전량 통과 및 `run-diff.md` (`fixed=1`, `newFailures=0`) 확인.
2. **단일 CSP `live` 파일럿 및 닫힌 루프 검증**:
   - `aws/ap-northeast-2` `live` 파일럿(`run-20261210-071055`)에서 실 프로비저닝(`HTTP 201`) 및 2단계 정리(`orphans=0`) 통과.
   - `autoDiscoverRegions: true` 실환경 파일럿(`run-20261210-072759`, 8/8 통과) 및 `-verify-issue` 자동 `resolved` 전환 검증 완료.
3. **시나리오/파이프라인/UX Lab 확장**:
   - `scenarios` (`modes: [fixed, vertical, horizontal, random]`, `baseRequestFile`, `ranges`, `targets[].enabled`) 통합 정비 및 4모드/혼합/`-replay` 실환경 통과.
   - `VarifyX`에 `rdbms` 및 `object-storage` 파이프라인 추가.
   - 8개 CSP 대상 48케이스 `dry-run` 확장 스윕(`run-20261211-014959` -> `run-20261211-015143`)에서 `ncp` RDBMS 엔진 제약 및 `dry-run` VNet 검증 이슈 2건 수정 후 48/48 전량 통과.
   - Beetle UX Lab(`ui/`)에 `VarifyX & Issues`, `ArtifactLineageDAG`, `Run Diff`, `Artifact Archives` 뷰 통합 및 다크/라이트 모드 대비 검증 완료.
   - 구 `cmd/test-cli/` 정리(Milestone 3)와 AI Agent 연계(Future Roadmap)는 테스트 케이스 축적 이후로 보류.
