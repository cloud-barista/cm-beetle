# CM-Beetle Project Guidelines (SSOT)

CM-Beetle (Computing Infrastructure Migration) is a Cloud-Barista sub-system for recommending and migrating on-premise infrastructure to multi-cloud environments (AWS, Azure, GCP, NCP, Alibaba Cloud) via CB-Tumblebug.

## Tech Stack & Architecture

- **Backend**: Go 1.26.2+, Echo v4, Viper (config), Zerolog (logging), Swag (OpenAPI/Swagger), CB-Tumblebug (`pkg/client/tumblebug/`).
- **UI (Beetle UX Lab)**: Next.js 16 App Router, React 19, Tailwind CSS 4, Zustand v5, Lucide React (`ui/`).
- **Core Packages**:
  - `cmd/cm-beetle/`: Main server entry point.
  - `pkg/api/rest/`: REST handlers (`controller/`), middlewares (`TumblebugInitChecker`), response models (`model/`).
  - `pkg/core/{migration,recommendation,common}/`: Core migration and recommendation logic.
  - `pkg/config/`, `pkg/modelconv/`: Configuration and internal/TB/imdl model conversions.
  - `imdl/`: Internalized cloud/on-premise models (`copied-tb-model.go` is a read-only mirror).
  - `transx/`, `analyzer/`: Independent Go modules (must NOT import `cm-beetle/pkg` or `cm-beetle/cmd`).
  - `api/swagger.yaml`, `conf/config.yaml`: API contract and runtime config.

## Build, Lint & Test Commands

Always use the `Makefile` for standard backend tasks:
- `make build` / `make run` / `make lint` (`golangci-lint`) / `make tidy` / `make swag` / `make varifyx`
- Unit tests: `go test ./...`
- UI (`ui/`): `npm run lint` (`oxlint`), `npm run build`, `npm run dev`
- Docker Compose: `docker compose up` (backend) or `COMPOSE_FILE=docker-compose.yaml:docker-compose.ui.yaml docker compose up` (with UI)

## Go Engineering & API Standards

1. **Core Principles**: `Simple > Complex` (`Clear > Clever`), `Design for Today`, Go SRP, `No Fallback` (validate explicitly and fail fast), `No Circular Dependencies`, and linear maintainability. See `.agents/rules/go.md`, `.github/instructions/go.instructions.md`, and `.claude/rules/go.md`.
2. **Code Block Comments**: Strictly 1 line maximum (1 extra line only for an explicit example or reference), written in concise English describing current behavior only (no history narratives).
3. **Test CLI Polling & Defensive Retry Interval**: In `cmd/test-cli/` async status polling or defensive retry loops against Beetle/Tumblebug/Spider, enforce a minimum interval of `10s` (`>= 10 * time.Second`) to prevent CB-Tumblebug/CB-Spider circuit breaker lockouts (`API call temporarily blocked due to circuit breaker protection`).
4. **Standard Library Testing Only**: Write Go unit tests using only the Go standard library `testing` package (avoid third-party assertion libraries such as `github.com/stretchr/testify`).
5. **Echo Handlers & API Messages**: Use `c.Bind(&req)` and `c.JSON(...)` with `model.SimpleErrorResponse(msg)` and `model.SuccessResponseWithMessage(data, msg)`. Write concise, user-centric messages (e.g., `"Provider required"`, `"Invalid request format"`, `"Data migrated successfully (2.5s)"`; avoid `"Failed to..."`, `"Error:"`).

## UI Guidelines (Beetle UX Lab)

For full component and styling guidelines, see `ui/DESIGN_SYSTEM.md` and path-scoped `ui` rules (`.agents/rules/ui.md`, `.github/instructions/ui.instructions.md`, `.claude/rules/ui.md`).
- **Key-Value & Font Size**: Keys use `font-normal text-text-muted` (never bold); values use `font-extrabold text-text-main`. Minimum readable font size is `text-sm` (`1.1rem / 17.6px via ui/src/app/globals.css @theme`); avoid `text-[9px]`, `text-[10px]`, `text-[11px]`.
- **Text Casing & Terminology**: Use Title Case or Sentence Case only (no `uppercase` or `tracking-wider` on static labels; reserve `uppercase` for dynamic badges). Use `Nodes` / `Node Groups`, `2. Target Cloud Optimizer`, and `onpremiseInfraModel`.
- **Brand Palette & Light Mode Contrast**: Emerald (`#10b981`) / Teal (`#14b8a6`) only (forbid `cyan-*`, `purple-*`, `sky-*`). Use `--border-input` (`#cbd5e1`) and high-contrast text (`text-slate-800` or `text-text-main`) in light mode.
- **Design System Linting**: Always run `npm run lint` inside `ui/` after UI edits and resolve all `oxlint` errors and design system violations.

## Pre-Implementation Scope & Trade-off Check

1. **Execute Directly for Clear Tasks**: Proceed without extra ceremony for clear bug fixes, typo fixes, or explicitly specified edits.
2. **Non-Trivial Planning & Architecture Reviews**: When planning or reviewing structural changes (adding APIs, altering `imdl`/`transx` schemas, or comparing multiple designs), read and apply the `design-review` skill (`.agents/skills/design-review/SKILL.md` or `.claude/skills/design-review/SKILL.md`) before finalizing the plan or editing code.

## Documentation, Punctuation & Terminology

1. **English & Keyboard Punctuation**: Write all code comments, documentation, and explanations in English. Do **not** use em-dashes or middle dots, as they are not commonly typed on a standard keyboard; use standard colons (`:`), commas (`,`), slashes (`/`), hyphens (`-`), or natural conjunctions (`and`, `및`, `와`, `과`) instead.
2. **Project Terminology (`VarifyX` and `varifyx`)**: `VarifyX` (`Vary` + `Verify` + `X`) is an intentional project proper noun aligned with the `-X` tool family (`TransX`, `AimX`, `VarifyX`), and must never be auto-corrected. Write `VarifyX` in prose, comments, UI text, commit messages, and PR titles/descriptions; keep CLI commands, directories, and Make targets lowercase in code spans (e.g., `` `varifyx` ``, `` `make varifyx` ``, `` `cmd/test-cli/varifyx` ``).

## AI Context Sync

- `.agents/` is the source of truth for path-scoped rules and skills.
- Mirror any rule or skill edits from `.agents/` to `.claude/` (using `paths:` frontmatter and stripping `// turbo` markers).
- Mirror path-scoped rule edits to `.github/instructions/` (using `applyTo:` frontmatter).

## Pull Request & Auto-Merge Rules

1. **Manual Push, PR, and Merge by Default**: For core logic, API, UI, and general changes, `git push`, PR creation, `/approve`, and merging are handled manually by the user. Do not push branches, open PRs, or post `/approve` unless explicitly asked.
2. **Wait for CI Checks Before `/approve` (Explicit Submodule Releases Only)**: When explicitly automating `imdl` or `transx` release PRs, monitor PR check runs until every required CI workflow finishes with `success` before posting `/approve` (`.github/workflows/auto-merge.yml` triggers on `issue_comment` and retries merge for only ~60 seconds).
3. **PR Title & Description**: Use a conventional commit title (`<= 50` chars), since `.github/workflows/auto-merge.yml` sets `MERGE_COMMIT_MESSAGE: "pull-request-title"`. Reuse the commit message body verbatim as the PR description unless asked otherwise; when summarizing commits as bullet points (e.g., from each commit title after `:`), start every bullet with a capital letter.
