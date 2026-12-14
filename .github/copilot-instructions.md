# CM-Beetle Copilot Instructions

## Project Rules

- **Language & Framework:** Go 1.26.2+, Echo Framework.
- **Documentation Style:** Technical accuracy with a friendly and professional tone.
- **Language Setting:** All responses and explanations must be in **English**.
- **Code Standards:**
  - Echo handlers must follow the standard pattern using `context.Bind` and `context.JSON`.
  - Refer to `pkg/api/rest/model/response.go` for standard API response and error helpers (`model.SimpleErrorResponse`, `model.SuccessResponseWithMessage`).

This repository contains the source code for **CM-Beetle** (Computing Infrastructure Migration), a sub-system of the Cloud-Barista platform.

## Project Overview

- **Objectives:** Recommend optimal target computing infrastructure (cloud infrastructure) based on source infrastructure information, and execute migration according to the recommendation.
- **Languages:** Go (1.26.2+).
- **Frameworks:** Echo (Web Framework), Viper (Config), Zerolog (Logging), Swag (API Docs).
- **Dependencies:** `cb-tumblebug`.
- **Supported Clouds:** AWS, Azure, GCP, NCP, Alibaba Cloud.
- **Architecture:** REST API server (Echo) with a modular architecture separating API handlers from core logic (migration, recommendation). It functions as an orchestration layer, tightly integrated with CB-Tumblebug for managing multi-cloud resources.

## Key Dependencies & Integration Patterns

### Key Reference Files

- **API Specification:** `api/swagger.yaml` (Source of truth for API contracts).
- **Data Models:** `pkg/api/rest/model/` (Request/Response structures).
- **Configuration:** `conf/config.yaml` (Available configuration options).
- **API Response Helpers:** `pkg/api/rest/model/response.go` (Standard success and error response helpers).

### CB-Tumblebug Integration

- **Core Model Import:** `tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"`
- **Resource Interface Import:** `tbresource "github.com/cloud-barista/cb-tumblebug/src/interface/rest/server/resource"`
- **Network Utilities Import:** `"github.com/cloud-barista/cb-tumblebug/src/core/common/netutil"`
- **Client Package:** `pkg/client/tumblebug/` (Contains all Tumblebug API clients)
- **Key Components:**
  - `TumblebugClient`: Main client for interactions (MCI, Namespace, VM, VNet, SecurityGroup, SSH key).

### Internal Model Integration (imdl)

- **Cloud Model Import:** `cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"`
- **On-Premise Model Import:** `onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"`
- **Usage:** Internalized data models for cloud and on-premise infrastructure (originally from cm-model).
- **Synchronization:** CB-Tumblebug models in `imdl/cloud-model/copied-tb-model.go` are kept in sync with specific TB versions.
- **Sync Process:** Use the SyncTB prompt (`.github/prompts/sync-tb.prompt.md`) to update TB models.

## Architecture & Code Organization

### Core Packages Structure

- `cmd/cm-beetle/`: Main application entry point (`main.go`).
- `pkg/api/rest/`: REST API handlers (`controller/`), middlewares (`middlewares/`), and models (`model/`).
- `pkg/client/tumblebug/`: CB-Tumblebug API client implementations.
- `pkg/core/`: Core logic and algorithms.
  - `migration/`: Infrastructure migration logic (CreateVMInfra, etc.).
  - `recommendation/`: Infrastructure recommendation logic (VM Specs, OS Images).
  - `common/`: Shared utilities.
- `pkg/config/`: Configuration management (Viper).
- `pkg/modelconv/`: Model conversion utilities between internal, Tumblebug, and imdl model formats.
- `imdl/`: Internalized infrastructure models (cloud and on-premise).
- `ui/`: Beetle UX Lab web interface (Next.js 15 App Router with server-side API proxy routes).

### UI Architecture

**Beetle UX Lab** is the demonstration and testing interface for CM-Beetle, built with Next.js 15 and React 19.

- **Framework:** Next.js App Router with standalone output mode for Docker deployment.
- **Tech Stack:** React 19, Tailwind CSS 4, Zustand (state), Lucide React (icons).
- **Branding:** Emerald (#10b981) / Teal (#14b8a6) color palette inspired by beetle exoskeletons.
- **Architecture:** Server-side API proxy routes at `/beetle`, `/tumblebug`, `/honeybee`, `/damselfly`.
- **Environment:** Backend services accessed via environment variables (server-side only, not exposed to browser).
- **Deployment:** Standalone container (`ui/Dockerfile`) with Docker Compose overlay pattern (`docker-compose.ui.yaml`).
- **Detailed Guidelines:** See `.github/instructions/ui.instructions.md` and `ui/DESIGN_SYSTEM.md`.

### Key Functional Areas

1.  **Infrastructure Migration (`pkg/core/migration/`)**:
    - Migrate on-premise infrastructure to multi-cloud.
    - `CreateVMInfra()`: Create target cloud infrastructure via CB-Tumblebug.
2.  **Infrastructure Recommendation (`pkg/core/recommendation/`)**:
    - Recommend optimal cloud configurations (VM Specs, OS Images, VNet).
    - Uses similarity-based matching algorithms.

### Key Design Patterns

- **Middleware Pattern:**
  - `TumblebugInitChecker`: Ensures Tumblebug is initialized before processing requests.
  - Authentication and CORS handling.
- **Model Conversion Pattern:**
  - Use `modelconv` package for converting between different model formats.
  - Heavy use of CB-Tumblebug and internal imdl structures.

## Coding Standards & Conventions

### General

- Write all code comments and documentation in English.
- Use English for struct field comments, function comments, inline comments, and TODO/FIXME notes.
- Ensure consistency and accessibility for international contributors.
- Avoid typographic symbols not commonly typed on a standard keyboard, specifically em-dashes (`—`) and middle dots (`·`), across documentation, comments, and explanations. Use standard colons (`:`), commas (`,`), slashes (`/`), hyphens (`-`), or natural conjunctions (`and`, `및`, `와`, `과`) instead.
- `VarifyX` (`Vary` + `Verify` + `X`) is an intentional project proper noun aligned with the `-X` tool family (`TransX`, `AimX`, `VarifyX`) and must never be auto-corrected to `Verify`: write `VarifyX` in prose, comments, UI text, commits, and PRs, while keeping CLI/code identifiers lowercase (e.g., `` `varifyx` ``, `` `make varifyx` ``, `` `cmd/test-cli/varifyx` ``).
- For detailed Go comment formatting guidelines, see `.github/instructions/go.instructions.md`.

### API Response Messages

**User-Centric Message Guidelines:**

- Write messages from the API user's perspective, not the developer's.
- Prioritize **clarity** and **conciseness** while maintaining technical accuracy.
- Remove unnecessary words and technical jargon, but preserve essential information.

**Best Practices:**

- ✅ **Do:** Use short, action-oriented messages
  - `"Provider required"` instead of `"invalid request: 'desiredProvider' is required"`
  - `"Invalid request format"` instead of `"Invalid request body: " + err.Error()`
  - `"Data migrated successfully (2.5s)"` instead of `"Data migration completed successfully (elapsed: 2.5s)"`
- ❌ **Don't:** Include redundant prefixes or verbose explanations
  - Avoid: `"Failed to..."`, `"Error:"`, `"Invalid request:"`
  - Avoid: Technical error details in user-facing messages
  - Avoid: Repetitive parameter names in quotes

**Validation Error Patterns:**

```go
// Required parameter
"Provider required"          // ✅ Clear and concise
"desiredProvider is required"  // ❌ Too technical

// Invalid format
"Invalid request format"     // ✅ Simple
"Invalid request body: ..."  // ❌ Too verbose

// Missing resources
"At least one source server required"  // ✅ Actionable
"Source infrastructure must contain at least one server"  // ❌ Too formal
```

**Success Message Patterns:**

```go
// Operation success
"Recommended 3 object storage(s) for aws ap-northeast-2"  // ✅ Informative
"Successfully generated 3 recommendations..."  // ❌ Redundant "Successfully"

// Completion with timing
"Data migrated successfully (2.5s)"  // ✅ Includes timing
"Data migration completed successfully (elapsed: 2.5s)"  // ❌ Too verbose
```

**When Using Helper Functions:**

- `model.SimpleErrorResponse(msg)`: Keep `msg` concise yet clear enough to understand the issue
- `model.SuccessResponseWithMessage(data, msg)`: Focus on what was achieved, not how
- Always review messages: "Is this clear to someone unfamiliar with the implementation?"
- **Priority order:** Clarity first, then conciseness

### Go

- Detailed Go coding standards are managed in `.github/instructions/go.instructions.md`.

## Common Patterns

### API Handler Pattern

```go
func HandlerName(c echo.Context) error {
    nsId := c.Param("nsId")
    var req RequestModel
    if err := c.Bind(&req); err != nil {
        log.Warn().Err(err).Msg("Failed to bind request body")
        return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("Invalid request format"))
    }

    result, err := coreLogic(nsId, req)
    if err != nil {
        log.Error().Err(err).Msg("Operation failed")
        return c.JSON(http.StatusInternalServerError, model.SimpleErrorResponse("Operation failed"))
    }
    return c.JSON(http.StatusOK, model.SuccessResponseWithMessage(result, "Operation completed"))
}
```

### Client Integration Pattern

```go
// Initialize client
client := tbclient.NewDefaultClient()

// Execute request with proper error handling
result, err := client.SomeOperation(params)
if err != nil {
    log.Error().Err(err).Msg("Tumblebug operation failed")
    return nil, err
}
return result, nil
```

### Model Conversion Pattern

```go
// Convert between different model formats
targetModel := modelconv.ConvertToTargetFormat(sourceModel)

// Use appropriate imports for model types
tbModel := tbmodel.SomeModel{}
cloudModel := cloudmodel.SomeModel{}
```

## Development Workflow

### Working with External Dependencies

#### CB-Tumblebug Integration

- Always use the client packages in `pkg/client/tumblebug/`.
- Handle CB-Tumblebug initialization requirements (e.g., using `TumblebugInitChecker`).
- Respect CB-Tumblebug's REST API patterns and authentication.
- Use proper namespace management.

#### Internal Model Integration

- Import models from `imdl` package (cloud-model and on-premise-model).
- Maintain TB model synchronization using SyncTB prompt.
- Use conversion utilities (`pkg/modelconv/`) when transforming data.

### Environment Setup

- **Local Development:** Use `replace` directives in `go.mod` for local dependency testing (e.g., `cb-tumblebug`).
- **Production:** Ensure `go.mod` specifies production versions.

## Build and Run Instructions

Always use the `Makefile` for build and run tasks.

### Backend (Go)

- **Build:** `make build` (builds `cm-beetle` binary in `cmd/cm-beetle/`).
- **Run:** `make run` (sources `conf/setup.env` and runs the binary).
- **Clean:** `make clean` (removes build artifacts).
- **Lint:** `make lint` (runs `golangci-lint`).
- **Test CLI:** `make test-cli` (builds and runs the test CLI).

### UI (Next.js)

- **Development:** `cd ui && npm run dev` (starts dev server at http://localhost:3000).
- **Build:** `cd ui && npm run build` (generates standalone production build in `.next/standalone/`).
- **Production:** `cd ui && npm run start` (runs production server).
- **Lint:** `cd ui && npm run lint` (ESLint with Next.js rules).

### Docker Compose

- **Backend Only:** `docker compose up` (uses `docker-compose.yaml`).
- **With UI:** `COMPOSE_FILE=docker-compose.yaml:docker-compose.ui.yaml docker compose up` (adds UI, Honeybee, Damselfly).

## API Documentation

- The API is documented using **Swagger**.
- If you modify API handlers, update the Swagger comments.
- Regenerate documentation with: `make swag`.
- Swagger files are located in `api/`.
- **Example:**
  ```go
  // CreateMCI godoc
  // @ID CreateMCI
  // @Summary Create Multi-Cloud Infrastructure
  // @Description Create a multi-cloud infrastructure
  // @Tags [Migration] Infrastructure
  // @Accept json
  // @Produce json
  // @Param nsId path string true "Namespace ID"
  // @Success 200 {object} ResponseModel
  // @Router /migration/ns/{nsId}/mci [post]
  ```

## Common Tasks

- **Adding a new API endpoint:**
  1. Define the handler in `pkg/api/rest/`.
  2. Add the route in `cmd/cm-beetle/main.go` (or relevant router setup).
  3. Add Swagger comments to the handler.
  4. Run `make swag`.

- **Running locally:**
  1. Ensure `conf/setup.env` and `conf/config.yaml` are configured.
  2. Run `make run`.

- **Testing:**
  - Use `go test ./...` for unit tests.
  - Use `make test-cli` for integration-like testing with the CLI.
