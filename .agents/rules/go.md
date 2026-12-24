---
trigger: glob
globs: "**/*.go"
description: Go development philosophy, coding standards, comment rules, polling guardrails, testing, and import conventions.
---

# Go Development Standards

## 1. Core Engineering Philosophy

- **"Simple is better than complex. Clear is better than clever."**: Prioritize direct, transparent, and readable Go code over multi-layered abstractions, premature frameworks, or complex indirection.
- **"Design for what exists today, not an imaginary future."**: Solve concrete requirements grounded in existing data models and real system constraints. Avoid speculative engineering.
- **Go SRP (Single Responsibility Principle)**: Every file, struct, and function must have a single, well-defined responsibility and a single reason to change. Independent feature domains should remain focused and self-contained.
- **No Fallback (Deterministic Logic & Explicit Errors)**: Never implement silent fallback degradation or hidden catch-all defaults. Validate inputs explicitly and fail fast with clear, actionable errors.
- **No Circular Dependencies**: Maintain strictly acyclic dependency graphs across packages, interfaces, and types.
- **Maintainability**: Keep code linearly readable and straightforward to trace, test, and profile.

## 2. Style, Naming & Tooling

- **Style**: Follow Effective Go and Go Code Review Comments.
- **File Naming**: Use lowercase `snake_case` for Go source files (e.g., `data_disk.go`, `disk_info_test.go`). Avoid `kebab-case` or `camelCase`, keep package directory names single-word lowercase, and avoid accidental `GOOS`/`GOARCH` suffixes (`*_linux.go`, `*_arm64.go`) on non-platform files.
- **Formatting & Linting**: Run `gofmt`/`goimports` and `make lint` (`golangci-lint`).

## 3. Logging, Configuration & API Errors

- **Logging**: Use `zerolog` (`log.Error().Err(err).Msg("message")`).
- **Configuration**: Use `viper` for configuration management.
- **API Responses**: Return user-centric messages via `model.SimpleErrorResponse` and `model.SuccessResponseWithMessage`.

## 4. Comment Rules

- **Language & Punctuation**: Write all comments in concise **English**. Never use em-dashes or middle dots (`\u2014` or `\u00b7`); use standard colons (`:`), commas (`,`), slashes (`/`), or hyphens (`-`).
- **Code Block Line Limit**: Maximum **1 line** per comment inside code blocks (1 additional line permitted exclusively for an explicit example or reference URL).
- **No History Narratives**: Describe current behavior only. Never explain prior versions or "do not reintroduce X" in source comments.
- **Functions & Constants**: Keep function comments to 1-2 sentences without repeating the function name; prefer inline comments with units/limits for constants.

```go
// Good: describes current behavior only
// isNcpImageCompatible checks if the image CspImageName matches any CorrespondingImageIds entry.
func isNcpImageCompatible(spec SpecInfo, image ImageInfo) bool { ... }

// Good: inline constant comments with units
const (
    pacingInterval    = 600 * time.Millisecond // 1.67 req/s (20% below TB 2 req/s)
    defaultPacingWait = 8 * time.Second        // Wait budget when context has no deadline
)
```

## 5. Test CLI Polling & Testing Standards

- **Minimum 10-Second Interval**: In `cmd/test-cli/` async status polling or defensive retry loops against Beetle/Tumblebug/Spider, enforce `>= 10 * time.Second` to prevent circuit breaker lockouts.
- **Standard Library Testing Only**: Write Go unit tests using only the Go standard library `testing` package (plus standard packages like `reflect`, `strings`, `slices`, `math`, `errors`, `os`). Do not introduce `github.com/stretchr/testify` or custom assertion wrappers.

## 6. Import Conventions

```go
// CB-Tumblebug imports (version specified in go.mod)
tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
tbresource "github.com/cloud-barista/cb-tumblebug/src/interface/rest/server/resource"
"github.com/cloud-barista/cb-tumblebug/src/core/common/netutil"

// Internal model imports (imdl)
cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"

// Internal packages
"github.com/cloud-barista/cm-beetle/pkg/config"
"github.com/cloud-barista/cm-beetle/pkg/core/common"
```
