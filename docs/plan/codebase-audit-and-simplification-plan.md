# Plan: Codebase Audit, Guardrail Restoration, and Targeted Simplification

> **Status**: Completed (Phase 1-3 merged into dev, 2026-12-24)
> **Scope**: Backend (`pkg/`, `cmd/`), Submodules (`imdl/`, `transx/`, `analyzer/`, `deepdiffgo/`), UI (`ui/`), CI/CD (`.github/workflows/`), and AI Context (`.agents/`, `.claude/`, `.github/instructions/`)
> **Evidence Basis**: Workspace source code, untracked design plans, recent 50 commits, and read-only test/lint checks (excludes live CSP E2E runs and live browser screenshots).

---

## 1. North Star Intent and Separated Viewpoints

CM-Beetle is a reliable, CSP-neutral recommendation, validation, migration, and verification engine across 8+ CSPs, paired with Beetle UX Lab as a full-featured standalone frontend portal.

This audit explicitly separates two viewpoints that previously blended together:

- **Viewpoint A (Existing Operational Feedback Loop)**: Semi-automated quality workflow (`implement -> VarifyX test -> store run/issues -> troubleshoot/report`), already backed by CM-Beetle PostgreSQL tables (`test_runs`, `test_cases`, `test_issues`, `test_case_issues`).
- **Viewpoint B (Exploratory Cross-Domain Artifact Projection)**: Keeping strict `infra`, `software`, and `data` canonical models while explicitly managing relationships and projecting perspective-based views (infra-centric, software-centric, data-centric). This remains in exploration for optimal data structure, storage, transformation mechanism, and language.

---

## Summary of Decisions (/grill-me)

| Area                                         | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Roadmap Scope**                            | Lock in Phase 1 + Phase 2 + Phase 3 now; execute later upon explicit user request.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Phase 1: Local `go test ./...`**           | Add Go 1.25+ native `ignore` directives in [go.mod](../../go.mod) (`deployments/docker-compose/data`, `ui`, `db`, `log`). Docker bind-mount paths, [Makefile](../../Makefile), and `docker-compose.yaml` remain untouched.                                                                                                                                                                                                                                                                                                             |
| **Phase 1: `golangci-lint` v2 & CI**         | Create `.golangci.yml` (v2 format) with core linters (`govet`, `errcheck`, `staticcheck`, `ineffassign`, `contextcheck`, etc.) wired as a required CI gate. Fix existing violations immediately or phase in via new-code filtering as practical.                                                                                                                                                                                                                                                                                       |
| **Phase 1: Dead Code & Legacy Config**       | Delete unused `pkg/lkvstore` (`pkg/example/lkvstore`, `conf/config.yaml` `lkvstore` key, `pkg/config` `LKVStore` binding) and legacy Vite SPA static serving (`/beetle/ui` in `pkg/api/rest/server.go`, `beetle.ui` in `conf/config.yaml`, `BEETLE_UI_*` in `conf/setup.env` and `pkg/config`).                                                                                                                                                                                                                                        |
| **Phase 1: AI Context Sync & Docs**          | Add a 3-4 line sync principle directly to [AGENTS.md](../../AGENTS.md) (source of truth: `.agents/`, mirror edits to `.claude/` and `.github/instructions/` with each tool's header schema) instead of adding a new sync skill or script. Delete stale `docs/ai-context-for-us.md`.                                                                                                                                                                                                                           |
| **Phase 1: `imdl` CI & Postgres CI & Speed** | Add dedicated `.github/workflows/ci-imdl.yaml` (`paths: ["imdl/**"]`, `GOWORK=off go test -race ./... && go vet ./...`). Add Postgres service container + `BEETLE_TEST_POSTGRES_DSN` to [.github/workflows/continuous-integration.yaml](../../.github/workflows/continuous-integration.yaml). Make retry/sleep intervals injectable in `pkg/core/migration` tests (`60.7s -> <2s`). Fix `viper.OnConfigChange` race and default namespace failure log in [cmd/cm-beetle/main.go](../../cmd/cm-beetle/main.go).                         |
| **Phase 2: `cmd/test-cli/` Rollout**         | Start with the highest-duplication pair (`infra` + `infra-with-nlb`): extract Tier A (common client/auth/error/SSH/report utils) and Tier B (11 shared infra step functions, >1,000 lines) into `cmd/test-cli/internal/`. Incrementally adopt Tier A in remaining feature CLIs (`rdbms`, `k8s-infra`, `object-storage`, etc.) during future touches.                                                                                                                                                                                   |
| **Phase 2: Recommendation Helpers**          | Extract only the 2 pure shared helpers (candidate spec/image/disk loop unifying spec dedup by `Id` with `CspSpecName` fallback, and VNet/Subnet/SSHKey skeleton init + `maxCandidates`) with zero breaking changes. Add unit tests for `pkg/ratelimit` and `pkg/similarity`.                                                                                                                                                                                                                                                           |
| **Phase 3: UI OpenAPI Type Generation**      | Delete unused duplicate `ui/swagger-beetle.yaml` (0 references across `ui/src`, `ui/scripts`, `ui/package.json`, `ui/Dockerfile`, `Makefile`). Generate TypeScript types directly from `api/swagger.yaml` with `openapi-typescript` into `ui/src/types/generated/beetle.ts` and progressively replace `any` (397 usages). Run `scan_dependencies` before adding `openapi-typescript` or `vitest` to `ui/package.json`.                                                                                                                 |
| **Phase 3: UI Test Stack**                   | Use already-installed `playwright` for mocked-API core-screen E2E smoke tests and add lightweight `vitest` for pure logic and Zustand store unit tests. Run both in UI CI.                                                                                                                                                                                                                                                                                                                                                             |
| **Phase 3: UI Decomposition Order**          | Step 1: resolve all 141 `oxlint` warnings, promote [ui/.oxlintrc.json](../../ui/.oxlintrc.json) `"correctness"` from `"warn"` to `"error"`, and establish the Playwright + Vitest test baseline. Step 2: pilot modular decomposition on high-churn `CloudInfraOptimizer.tsx` (4,129 lines) first to validate patterns, then roll out sequentially to the remaining 5 large views (`MigrationExecution.tsx`, `MigratedInfraManagement.tsx`, `ObjectStorageMigration.tsx`, `SourceInfraRefinement.tsx`, `SourceMetadataExtraction.tsx`). |

---

## 2. Verified Baseline Metrics and Obvious Check Results

### 2.1 Codebase Size Summary (Proven)

| Area                                   | Files |   Lines | Branches / Notes                           |
| -------------------------------------- | ----: | ------: | ------------------------------------------ |
| Total Go (`pkg/`, `cmd/`, submodules)  |   346 | 113,706 | 15,187 (`if`/`case`/`for`)                 |
| `cmd/test-cli`                         |    42 |  25,125 | 22.1% of Go (3,324 branches)               |
| `cmd/aimx`                             |    10 |   4,398 | 706 branches                               |
| `pkg/core/report` + `pkg/core/summary` |    28 |   9,152 | 4,745 + 4,407 lines                        |
| `ui/src`                               |    49 |  31,710 | Top 7 files = 20,869 lines (65.8% of UI)   |
| `docs/`                                |    68 |  25,042 | Markdown documentation                     |
| `pkg/api/rest/server.go`               |     1 |       - | 118 active routes, 12 commented-out routes |

### 2.2 Proven Check Failures and Measurements

- **Local `go test ./...` fails**: `pattern ./...: open deployments/docker-compose/data/cb-spider-container/meta_db/postgres: permission denied`.
- **Local `make lint` fails**: `golangci-lint@v1.60.2` in [Makefile](../../Makefile) is incompatible with Go 1.26.2 (`unsupported version: 2` export data error) and hits the same Docker bind-mount permission error.
- **`go test -cover ./pkg/...` passes in 73s**:
  - `pkg/core/migration`: 26.8% coverage, **60.7s** runtime due to hardcoded 10s/15s sleeps.
  - `pkg/core/artifact`: 50.0% coverage; `TestPostgresRepository_Integration` skips because `BEETLE_TEST_POSTGRES_DSN` is unset.
  - Low/zero coverage packages: `pkg/api/rest` (2.4%), `pkg/compat` (21.0%), `pkg/api/rest/controller` (21.8%), `pkg/ratelimit` (0.0%), `pkg/similarity` (0.0%), `pkg/lkvstore` (0.0%).
- **Submodule tests (`imdl`, `transx`, `analyzer`, `deepdiffgo`) pass**: `deepdiffgo` and `imdl/{cloud,rdbms,storage}-model` have 0 test files.
- **UI lint (`cd ui && npm run lint`) exits 0 with 141 warnings**: [ui/.oxlintrc.json](../../ui/.oxlintrc.json) sets `"correctness": "warn"`, allowing `react(purity)`, `react(immutability)`, `react(set-state-in-effect)`, `exhaustive-deps`, and unused handlers to pass CI. UI has 0 test files and 397 `any` usages.
- **Swagger drift**: `ui/swagger-beetle.yaml` has a 96-line diff against `api/swagger.yaml`.
- **Dead code and concrete bugs**:
  - `pkg/lkvstore` (226 lines) has 0 production imports (only `pkg/example/lkvstore/main.go` references it).
  - [conf/config.yaml](../../conf/config.yaml) still contains `lkvstore.path` and stale `ui.path: ./ui/dist`.
  - [cmd/cm-beetle/main.go](../../cmd/cm-beetle/main.go) `viper.OnConfigChange` mutates global `config.Beetle` and `config.Tumblebug` without synchronization, and logs default namespace creation success even when creation fails.
  - `docs/ai-context-for-us.md` references non-existent `.github/copilot-instructions.md` and `.github/prompts/`.
- **AI rule and skill parity**: `.agents/rules/*.md`, `.claude/rules/*.md`, and `.github/instructions/*.instructions.md` have 100% identical bodies (only tool-specific YAML frontmatter differs). `.agents/skills/` and `.claude/skills/` have 100% identical bodies once `// turbo` lines are excluded.

### 2.3 Unverified Items

- Live UI browser rendering, layout alignment, and responsive screenshots.
- Live multi-CSP E2E execution (`VarifyX` and feature CLIs against real CSP credentials).
- External caller usage (`cm-butterfly`, `cm-cicada`) of legacy endpoints (`/recommendation/infraWithDefaults`, `/recommendation/infraWithNlb`).

---

## 3. Aligned Architectural Decisions

### Decision 1: Beetle UX Lab as a Full Standalone Portal

Keep and mature `ui/` as a production-grade frontend:

- Split the 6 largest components into modular feature components and hooks:
  - `ObjectStorageMigration.tsx` (4,202 lines)
  - `CloudInfraOptimizer.tsx` (4,129 lines)
  - `MigratedInfraManagement.tsx` (3,137 lines)
  - `MigrationExecution.tsx` (2,532 lines)
  - `SourceInfraRefinement.tsx` (2,359 lines)
  - `SourceMetadataExtraction.tsx` (2,088 lines)
- Generate TypeScript types from `api/swagger.yaml` to remove `ui/swagger-beetle.yaml` drift and reduce `any` (397 usages).
- Resolve all 141 `oxlint` warnings and promote `"correctness"` from `"warn"` to `"error"` in [ui/.oxlintrc.json](../../ui/.oxlintrc.json).
- Add tests for core UI flows.

### Decision 2: `VarifyX` vs Feature Test CLIs (Role Separation)

Do not force all 13 feature CLIs into `VarifyX`. Keep role separation to preserve `Simple is Best`, ease of use, and independent reproducibility:

- Keep `VarifyX` (`cmd/test-cli/varifyx`) focused on variation-based multi-CSP testing and 5W1H triage.
- Keep feature CLIs (`rdbms`, `k8s-infra`, `infra-with-data-disk`, `data`, `async`, `rate-limiting`, `stress-test`, etc.) for deep domain and non-functional E2E checks.
- Reduce copy-paste bloat inside `cmd/test-cli/internal/` in two tiers:
  - **Tier A (shared thin harness across CLIs)**: `restyNoopLogger`, auth/config loading, `extractErrorDetails`, SSH connectivity and remote command helpers, and markdown summary table helpers.
  - **Tier B (shared infra steps between `infra` and `infra-with-nlb`)**: Extract the 11 near-verbatim duplicated functions (>1,000 lines), including `runValidationTest`, `runMigrationTest`, `runListInfra*`, `runSourceSummaryTest`, `runTargetSummaryTest`, `runMigrationReportTest`, and `runRemoteCommandTest`.

### Decision 3: Recommendation Pipelines (Preserve SRP Routing, Zero Breaking Changes)

Keep explicit domain routing and separate domain files (`infra.go`, `infra_with_nlb.go`, `infra_gpu.go`, `infra_gpu_nlb.go`) per [.agents/rules/go.md](../../.agents/rules/go.md). Leave domain-specific pre-processing, match-rate formulas (simple vs member-weighted), `assignDisjointZoneSubnets`, `recommendationHooks`, and `Description` formats unchanged.

Extract only the 2 genuinely identical pieces (zero breaking changes):

1. **Candidate spec/image/disk assembly loop** (~380 duplicated lines across all 4 files). This also unifies the hidden spec deduplication difference where `infra_gpu_nlb.go` checks `sp.Id` while the other 3 check `CspSpecName`.
2. **VNet/Subnet/SSHKey skeleton initialization** (parameterized by name prefix `vnet-` vs `mig-vnet-`) and `maxCandidates` calculation.

### Decision 4: PostgreSQL CI Integration Testing for Existing SQL

Keep fast DB-free unit tests for pure logic. Add an official `postgres` service container to [.github/workflows/continuous-integration.yaml](../../.github/workflows/continuous-integration.yaml) with `BEETLE_TEST_POSTGRES_DSN` so `TestPostgresRepository_Integration` and `pkg/core/common/request_store_test.go` execute against real PostgreSQL on every PR.

This protects the 4 existing SQL migrations (`artifacts`, `artifact_edges`, `test_runs`/`test_issues`, `api_requests`) and 905 lines of [repository_postgres.go](../../pkg/core/artifact/repository_postgres.go), and avoids duplicating future graph SQL inside `MemoryRepository`.

### Decision 5: Dedicated Lightweight CI Workflow for `imdl`

Keep `imdl/**` inside `paths-ignore` in [.github/workflows/continuous-integration.yaml](../../.github/workflows/continuous-integration.yaml) to respect the independent `imdl/vX.Y.Z` tagging/release lifecycle and avoid redundant Beetle server and Docker builds.

Add a dedicated `.github/workflows/ci-imdl.yaml` triggered on `paths: ["imdl/**"]` that runs:

```bash
cd imdl && GOWORK=off go test -race ./... && go vet ./...
```

### Decision 6: AI Context Sync Principle in `AGENTS.md`

Do not maintain a rigid Python sync script or an extra sync skill that breaks when Antigravity, Claude Code, or Copilot change frontmatter specifications. Instead:

- Add a short 3-4 line sync principle directly to [AGENTS.md](../../AGENTS.md) designating `.agents/` as the source of truth and requiring mirrored edits to `.claude/` and `.github/instructions/` with each tool's header schema.
- Delete the stale `docs/ai-context-for-us.md`.

---

## 4. Phased Implementation Roadmap

### Phase 1: Guardrails, CI, and Dead Code Cleanup (Low Risk, High ROI)

1. Add dedicated `.github/workflows/ci-imdl.yaml` (`paths: ["imdl/**"]`, `GOWORK=off go test -race ./... && go vet ./...`).
2. Add `postgres` service container and `BEETLE_TEST_POSTGRES_DSN` to [.github/workflows/continuous-integration.yaml](../../.github/workflows/continuous-integration.yaml).
3. Fix local `go test ./...` by adding Go 1.25+ native `ignore` directives in [go.mod](../../go.mod) (`deployments/docker-compose/data`, `ui`, `db`, `log`).
4. Create `.golangci.yml` (v2 format) with core linters (`govet`, `errcheck`, `staticcheck`, `ineffassign`, `contextcheck`, etc.), upgrade [Makefile](../../Makefile) `golangci-lint` to Go 1.26-compatible v2, and wire it as a required CI gate.
5. Make `pkg/core/migration` retry and sleep intervals injectable in tests (`60.7s -> <2s`).
6. Clean up dead code and concrete bugs:
   - Delete unused `pkg/lkvstore` (`pkg/example/lkvstore`, `conf/config.yaml` `lkvstore` key, `pkg/config` `LKVStore` binding).
   - Delete legacy Vite SPA static serving (`/beetle/ui` in `pkg/api/rest/server.go`, `beetle.ui` in `conf/config.yaml`, `BEETLE_UI_*` in `conf/setup.env` and `pkg/config`).
   - Fix `viper.OnConfigChange` race and default namespace failure log in [cmd/cm-beetle/main.go](../../cmd/cm-beetle/main.go).
   - Add the 3-4 line AI context sync principle to [AGENTS.md](../../AGENTS.md) and delete stale `docs/ai-context-for-us.md`.

### Phase 2: Targeted Backend and Test-CLI Deduplication (Zero Breaking Changes)

1. Extract the 2 pure shared helpers across `infra.go`, `infra_with_nlb.go`, `infra_gpu.go`, and `infra_gpu_nlb.go` (unifying spec deduplication by `Id` with `CspSpecName` fallback).
2. Extract Tier A common harness and Tier B shared infra test steps (11 functions, >1,000 lines) for `infra` and `infra-with-nlb` into `cmd/test-cli/internal/`; adopt Tier A in remaining feature CLIs incrementally during future touches.
3. Add unit tests for 0%-covered runtime packages (`pkg/ratelimit`, `pkg/similarity`).

### Phase 3: Beetle UX Lab Hardening (Standalone Portal Maturity)

1. Run `scan_dependencies` before adding `openapi-typescript` or `vitest` to `ui/package.json`.
2. Delete unused `ui/swagger-beetle.yaml`, generate TypeScript types from `api/swagger.yaml` into `ui/src/types/generated/beetle.ts`, and progressively replace `any` (397 usages) in `client.ts` and core views.
3. Resolve all 141 `oxlint` warnings, switch [ui/.oxlintrc.json](../../ui/.oxlintrc.json) `"correctness"` from `"warn"` to `"error"`, and establish the Playwright (mocked-API E2E smoke) + Vitest (store/logic unit) test baseline in UI CI.
4. Pilot modular decomposition on `CloudInfraOptimizer.tsx` (4,129 lines) first, then roll out sequentially to `MigrationExecution.tsx`, `MigratedInfraManagement.tsx`, `ObjectStorageMigration.tsx`, `SourceInfraRefinement.tsx`, and `SourceMetadataExtraction.tsx`.

---

## 5. Execution Summary (Completed 2026-12-24)

All planned Phase 1, Phase 2, and Phase 3 items have been executed and merged into `dev`:

- **Phase 1 (Guardrails, CI, and Dead Code Cleanup)**: Added `.github/workflows/ci-imdl.yaml`, Postgres service container with `BEETLE_TEST_POSTGRES_DSN` in `.github/workflows/continuous-integration.yaml`, Go 1.25+ `ignore` directives in `go.mod`, `.golangci.yml` (v2) with lint violations resolved, injectable retry/sleep intervals in `pkg/core/migration` tests, removal of `pkg/lkvstore`, legacy `/beetle/ui`, and `docs/ai-context-for-us.md`, `cmd/cm-beetle/main.go` config reload and namespace log fixes, and the AI context sync principle in `AGENTS.md`.
- **Phase 2 (Backend and Test-CLI Deduplication)**: Extracted the 2 shared pure recommendation helpers across `infra`, `infra_with_nlb`, `infra_gpu`, and `infra_gpu_nlb` (unifying spec deduplication), extracted Tier A/B shared harness and infra steps into `cmd/test-cli/internal/infratest/`, and added unit tests for `pkg/ratelimit` and `pkg/similarity`.
- **Phase 3 (Beetle UX Lab Hardening)**: Removed unused `ui/swagger-beetle.yaml`, generated OpenAPI TypeScript types into `ui/src/types/generated/beetle.ts` from `api/swagger.yaml`, resolved all 141 `oxlint` warnings and promoted `correctness` to `error`, established the Vitest + Playwright baseline (76 unit tests, 9 E2E tests), and modularized all 6 planned UI views (`CloudInfraOptimizer.tsx`, `MigrationExecution.tsx`, `MigratedInfraManagement.tsx`, `ObjectStorageMigration.tsx`, `SourceInfraRefinement.tsx`, `SourceMetadataExtraction.tsx`) with 0 `any` usages and live verification (merged through PR #649, including the `fetchSourceGroups` race condition fix).
- **Deferred / Kept As-Is**: `DataTransferCenter.tsx` was intentionally left untouched to avoid unnecessary regression risk on active SSH and encryption transfer flows. Progressive `any` cleanup in `ui/src/api/client.ts` and Tier A adoption in the remaining feature CLIs under `cmd/test-cli/` are deferred to future touches of those files.
