---
name: sync-tb
description: "Synchronize CB-Tumblebug models (imdl copied-tb-model.go), go.mod, docker-compose deployment assets, and SYNC.md to a target CB-Tumblebug version."
---

# SyncTB: CB-Tumblebug Model & Deployment Synchronization

Synchronize CB-Tumblebug models in `imdl/cloud-model/copied-tb-model.go` (and `copied-tb-k8s-model.go`), `go.mod`, and `deployments/docker-compose/cb-tumblebug/` (`assets/`, `conf/`, `init/templates/`, `scripts/`, `interface/mcp/`, `SYNC.md`) to a target CB-Tumblebug version.

For worked dependency chain examples, `SPIDER_VERSION`/`MAPUI_VERSION` extraction, docker-compose diff/copy commands, `SYNC.md` format, Breaking Changes Part 1/2 template (`docs/changes/`), and validation checklists, read [references/sync-details.md](references/sync-details.md).

## Critical Synchronization Rules

1. **Dependency Chain Rule**:
   - Always update ALL existing structs in `copied-tb-model.go` that changed in `git diff <current_tb>..<target_tb> -- src/core/model/`.
   - Add new structs **ONLY** if they are direct or indirect field dependencies of existing structs (`ExistingStruct -> NewDependency -> SubDependency`). Never add orphan/standalone structs.
2. **Struct Rename Handling**:
   - Detect renames (especially `Tb` prefix removal like `TbStructName -> StructName` or `TbVmDynamicReq -> CreateSubGroupDynamicReq`, and field renames like `CommonSpec -> SpecId`), replace the definition, update all referencing fields, and preserve TB field comments.
3. **Header & Comment Preservation**:
   - Always update the header in `copied-tb-model.go` (even with no struct changes):
     ```go
     // * Version: CB-Tumblebug <target_version> (commit: <full_commit_hash>)
     // * Synchronized: <YYYY-MM-DD> (<notable changes or PR references>)
     ```
   - **Never delete** existing CB-Tumblebug-synchronized field comments, examples, or validation tags.
   - **Never add** `// * Path:` line-number comments.

## Workflow Steps

> **Model-Only Mode (`sync-tb-model`)**: When the user asks to synchronize models only (without `docker-compose.yaml` or deployment assets), execute Steps 1, 2, 3 (models only), and 6, skipping Steps 4 and 5.

1. **Assess Current State**:
   - Read the current TB version from `imdl/cloud-model/copied-tb-model.go` header and `go.mod`.
   - Ask the user for `<target_tb_version>` if not provided (e.g., `v0.14.0`, `main`).
2. **Fetch & Diff CB-Tumblebug**:
   - Clone CB-Tumblebug into `/tmp/sync-tb-<version>`, checkout `<target_tb_version>`, and run `git diff <current_tb>..<target_tb> -- src/core/model/`.
   - Use ONLY the `git diff` output as the authoritative source for struct changes.
3. **Update Go Models & Dependencies**:
   - Apply struct updates/renames/dependency additions to `imdl/cloud-model/copied-tb-model.go` (and `copied-tb-k8s-model.go` if changed).
   - Update `github.com/cloud-barista/cb-tumblebug` in `go.mod` and run `go mod tidy`.
   - Update `cb-tumblebug`, `cb-spider`, and `cb-mapui` image tags in `deployments/docker-compose/docker-compose.yaml` to match TB's `docker-compose.yaml` (see [references/sync-details.md](references/sync-details.md)).
4. **Sync Deployment Assets & `SYNC.md`**:
   - Sync `assets/`, `init/templates/`, `scripts/`, `interface/mcp/`, and replace `deployments/docker-compose/cb-tumblebug/SYNC.md` with only the latest version section.
5. **Assess CM-Beetle Breaking Changes (`docs/changes/`)**:
   - Only if the sync breaks Beetle's actual REST API surface (`pkg/api/rest/server.go`) or `imdl` consumers, create `docs/changes/BREAKING_CHANGES_v{cm_beetle_version}.md` (never write to `docs/sync/`). Skip for purely additive syncs.
6. **Cleanup & Verify**:
   - Remove `/tmp/sync-tb-<version>`.
   - Run `python3 scripts/analyze_dependencies.py` and `go build ./imdl/... ./cmd/... ./pkg/...`.
