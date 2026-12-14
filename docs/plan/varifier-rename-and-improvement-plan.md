# Varifier 리네이밍 및 개선 계획 (`diversity-runner` -> `varifier`)

> **Target Subsystems**: `Makefile`, `cmd/test-cli/diversity-runner` (-> `cmd/test-cli/varifier` -> `cmd/test-cli/varifyx`), `cmd/test-cli/internal/diversity`, `docs/plan/semi-automated-test-issue-feedback-loop-plan.md`, `pkg/core/artifact/testing_model.go`  
> **Related Plan**: [semi-automated-test-issue-feedback-loop-plan.md](./semi-automated-test-issue-feedback-loop-plan.md)  
> **Status**: `Completed`  
> **Naming History Update (2026-12-14)**: 이후 `-X` 도구 패밀리(`TransX`, `AimX`, `VarifyX`)와의 일관성 및 원어민 가독성(`Vary` + `Verify` + `X`)을 위해 산문/UI 표기는 **`VarifyX`**, CLI/디렉터리/Make 타깃은 **`varifyx`** (`cmd/test-cli/varifyx`, `make varifyx`)로 표준화되었습니다. 본 문서는 1차 리네이밍(`diversity-runner` -> `varifier`) 설계 이력으로 보존합니다.

---

## 1. 배경 및 작명 컨셉

기존 `diversity-runner` 및 `make test-diversity` 명칭을 기능의 본질과 직관적 사용성을 반영한 **`varifier`** (Variation + Verifier) 및 **`make varify`** (Variation + Verify) 조합으로 개편합니다.

`varifier`는 정형화된 단일 테스트 루틴에서 벗어나, 의도적으로 변형된(Varied) 인프라 조건을 주입해 `cm-beetle`의 회복탄력성과 다중 CSP 호환성을 검증하고(Verify), 숨겨진 이슈를 포착해 시스템 개선으로 환류하는 품질 순환 루프를 수행합니다.

- **핵심 워크플로우**: `Vary (Inject Diversity) -> Verify (Run Tests) -> Triage (Surface & Track Issues) -> Harden (Improve System)`

---

## 2. 범위 및 설계 결정 (ADR)

### 결정 1: 디렉터리 구조 유지 (`cmd/test-cli/varifier/`)
- **변경**: `cmd/test-cli/diversity-runner/` -> `cmd/test-cli/varifier/`
- **근거**: Go `internal` 패키지 가시성 규칙상 `cmd/test-cli/varifier/` 위치에 두어야 `cmd/test-cli/internal/diversity`를 그대로 import할 수 있으며, 기존 `cmd/test-cli/` 도구군 구조와도 일관성이 유지됩니다 (`Simple > Complex`).

### 결정 2: `Makefile` 타깃 단일화 (`varify`)
- **변경**: `test-diversity` -> `varify`
- **근거**: `No Fallback` 원칙에 따라 기존 `test-diversity` 별칭은 남기지 않고 단일 타깃으로 정리합니다. 함께 누락되어 있던 `.PHONY` 등록 및 `clean` 타깃 정리(`@cd cmd/test-cli/varifier && $(GO) clean`)도 보완합니다.

### 결정 3: 내부 엔진, YAML 설정, DB 스키마, API 계약 보존
- **유지 대상**:
  - `cmd/test-cli/internal/diversity/` 패키지 경로 및 심볼명
  - `test-config.yaml`의 `diversity:` 최상위 키
  - PostgreSQL `test_cases.diversity_axis` 컬럼 ([002_testing_feedback_loop.sql](../../pkg/postgres/migrations/002_testing_feedback_loop.sql))
  - REST API / Swagger 스펙의 `diversityAxis` 필드
- **근거**: `diversity`는 "Vertical / Horizontal / Random 다양성 축"이라는 도메인 개념 자체를 가리키므로, 기존 DB 마이그레이션과 Swagger API 호환성을 깨지 않고 CLI 진입점과 사용자 경험을 깔끔하게 전환할 수 있습니다.

### 결정 4: 내부 식별자 접두어 통일 (`varify` 채택)
- **문제**: 기존 `div-` / `dv` 접두어를 단순히 `vr-`이나 `vrf-`로 줄이면, 클라우드/네트워크 도메인에서 `VR`(Virtual Router) 또는 `VRF`(Virtual Routing and Forwarding)와 혼동될 수 있습니다.
- **결정**: 약어 대신 모호함이 없는 명시적 접두어 **`varify`**를 모든 런타임 식별자에 일관되게 적용합니다.
  - **`X-Request-Id`** ([client.go](../../cmd/test-cli/varifier/client.go)): `"div-" + xid.New().String()` -> `"varify-" + xid.New().String()`
  - **Live `nameSeed`** ([runner.go](../../cmd/test-cli/varifier/runner.go)): `strings.ReplaceAll(strings.ToLower(strings.TrimSpace(c.CaseID)), "case-", "varify")` -> 예: `varify001` (영문 소문자 + 숫자 9자 조합으로 NCP 30자 제한 및 AWS/Azure/GCP/IBM/Alibaba/Tencent 네이밍 규칙에 안전하게 부합하며, CSP 콘솔에서도 Varifier 생성 리소스임을 즉시 식별 가능)
  - **합성 모델 접두어** ([mutator.go](../../cmd/test-cli/internal/diversity/mutator.go)):
    - `MachineId`: `varify-%04x-%04x-%04d`
    - `Hostname`: `varify-%s-%02d`
    - NLB `Backend.Name`: `varify-http-backend`
    - `K8sCluster.Name`: `varify-k8s`

---

## 3. 단계별 파일 변경 상세 계획

### Step 1: 디렉터리 이동 (Git 히스토리 보존)
```bash
git mv cmd/test-cli/diversity-runner cmd/test-cli/varifier
```

### Step 2: [Makefile](../../Makefile) 수정
| 위치 | 변경 전 | 변경 후 |
| :--- | :--- | :--- |
| `.PHONY` (Line 12) | `test-diversity` 미등록 | `varify` 추가 |
| `clean` (Lines 98-116) | `diversity-runner` 미포함 | `@cd cmd/test-cli/varifier && $(GO) clean` 추가 |
| 타깃명 및 본문 (Lines 158-167) | `test-diversity: ## Run the diversity test CLI ...`, `cmd/test-cli/diversity-runner` | `varify: ## Run Varifier (variation-based test verifier: Vertical, Horizontal, Random + 5W1H issue drafts)`, `cmd/test-cli/varifier` 경로 및 출력 메시지(`Running Varifier...`) 갱신 |

### Step 3: [mutator.go](../../cmd/test-cli/internal/diversity/mutator.go) 수정
| 위치 | 구분 | 변경 내용 |
| :--- | :--- | :--- |
| Line 87 | 필수 | `ReplayCommand` 경로를 `go run ./cmd/test-cli/diversity-runner ...` -> `go run ./cmd/test-cli/varifier ...`로 수정 (미수정 시 5W1H 이슈 초안의 1줄 재현 명령 동작 불가) |
| Lines 258, 287, 345, 352 | 식별자 통일 | `div-` 접두어를 `varify-`로 통일 (`MachineId`, `Hostname`, NLB `Backend.Name`, `K8sCluster.Name`) |

### Step 4: `cmd/test-cli/varifier/` 코드 및 테스트 수정
| 파일 | 위치 | 변경 내용 |
| :--- | :--- | :--- |
| `main.go` | Line 15 | 플래그 설명 `"path to diversity test-config.yaml"` -> `"path to varifier test-config.yaml"` |
| `main.go` | Line 91 | 시작 로그 `"Starting diversity-runner %s ..."` -> `"Starting varifier %s ..."` |
| `reporter.go` | Line 87 | 요약 헤더 `"# Diversity Test Run Summary (%s)\n\n"` -> `"# Varifier Run Summary (%s)\n\n"` |
| `client.go` | Lines 63, 100 | `"div-" + xid.New().String()` -> `"varify-" + xid.New().String()` |
| `runner.go` | Line 171 | `strings.ReplaceAll(..., "case-", "dv")` -> `"varify"` (`varify001` 형태) |
| `classifier_test.go` | Lines 78, 85 | 테스트 픽스처 `ReplayCommand`를 `go run ./cmd/test-cli/varifier ...`로 갱신 |
| `reporter_test.go` | Line 22 | `TestDiversityRunner_EndToEndMockServer` -> `TestVarifier_EndToEndMockServer` |

### Step 5: 문서 및 주석 동기화
1. **`cmd/test-cli/varifier/README.md`**: 아래 Section 4 초안으로 전면 개편
2. **[semi-automated-test-issue-feedback-loop-plan.md](./semi-automated-test-issue-feedback-loop-plan.md)**:
   - Lines 4, 50, 100, 408, 494, 534-547, 565-567의 `cmd/test-cli/diversity-runner` 및 `diversity-runner` 실행 예시를 `cmd/test-cli/varifier` / `make varify`로 동기화하고 본 계획 문서 링크 추가
3. **[testing_model.go](../../pkg/core/artifact/testing_model.go)** (Line 57):
   - `// TestRun records a single execution of the diversity test runner.` -> `// TestRun records a single execution of the varifier CLI.` (1줄 주석만 변경, Swagger 스펙 영향 없음)

---

## 4. `cmd/test-cli/varifier/README.md` 초안

````markdown
# Varifier

> **Vary** the inputs. **Verify** the resilience. **Improve** the system.

`varifier` is a diversity-driven test CLI designed to break out of static test routines. Run `make varify` to test `cm-beetle` under intentionally varied conditions, capture hidden issues, and feed them back into system hardening.

## How It Works

**Vary** *(Inject Diversity)* → **Verify** *(Run Tests)* → **Triage** *(Surface & Track Issues)* → **Harden** *(Improve System)*

- **Vary**: Generates bounded `Vertical`, `Horizontal`, and `Random` test variations from a deterministic seed.
- **Verify**: Executes dry-run (`$0`) or budget-capped live migration pipelines with guaranteed 2-stage cleanup.
- **Triage**: Collects `SubRequest` evidence (`X-Request-Id`), attributes failures by subsystem (`cm-beetle`, `cb-tumblebug`, `cb-spider`, `csp-constraint`, `env-transient`), and outputs deduplicated 5W1H Markdown issue drafts (`issues/<fingerprint>.md`).
- **Harden**: Reproduces failures deterministically via a single `-replay` command and tracks runs/issues in CM-Beetle PostgreSQL.

## Quick Start

```bash
# Run with default configuration from the repository root
make varify

# Free dry-run with Beetle PostgreSQL persistence
make varify EXTRA_ARGS="-tier dry-run -save-db"

# Deterministic 1-line replay from a 5W1H issue draft
make varify EXTRA_ARGS="-seed 20261209 -replay run-20261209-141000/case-004"
```

## Direct CLI Usage

```bash
cd cmd/test-cli/varifier
cp testconf/template-test-config.yaml testconf/test-config.yaml
cp testconf/template-auth-config.json testconf/auth-config.json

go run . -config testconf/test-config.yaml -tier dry-run
```
````

---

## 5. 검증 계획 및 완료 체크리스트

리팩토링 적용 후 아래 항목을 순서대로 확인합니다.

- [x] 구 명칭 잔여 참조 0건 확인:
  ```bash
  git grep -n "diversity-runner\|test-diversity"
  ```
- [x] Go 정적 검사 및 단위 테스트 통과 (`-race`는 `gcc` 미설치 환경에서 제외):
  ```bash
  go vet ./cmd/test-cli/internal/diversity/... ./cmd/test-cli/varifier/... ./pkg/core/artifact/...
  go test -v ./cmd/test-cli/internal/diversity/... ./cmd/test-cli/varifier/... ./pkg/core/artifact/...
  ```
- [x] 빌드 및 `Makefile` 타깃 등록 확인:
  ```bash
  make help | grep varify
  go build ./cmd/test-cli/varifier
  ```

---

## 6. 커밋 및 PR 가이드

- **권장 커밋 / PR 제목 (50자 이하)**: `refactor(test-cli): rename runner to varifier`
- **유의사항**: 저장소 규칙에 따라 `git push`, PR 생성, `/approve`, 머지는 사용자가 직접 수행합니다.
