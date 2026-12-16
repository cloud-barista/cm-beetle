---
trigger: glob
globs: "imdl/**/copied-tb-model.go"
description: Read-only mirror protection and CB-Tumblebug model synchronization rules for copied-tb-model.go.
---

# CB-Tumblebug Model Synchronization Rules

## File Ownership and Modification Policy

`imdl/**/copied-tb-model.go` is a **read-only mirror** of CB-Tumblebug source structs.

- **Do NOT directly modify** this file during normal feature work.
- Changes must be made only via the `sync-tb` skill or explicitly by the user.
- If a change seems necessary (comment, field, or tag), **propose the change as a suggestion** rather than editing the file directly.

## Version Header Format

```go
// * To avoid circular dependencies, the following structs are copied from the cb-tumblebug framework.
// TODO: When the cb-tumblebug framework is updated, we should synchronize these structs.
// * Version: CB-Tumblebug v[VERSION] (commit: [full_commit_hash])
// * Synchronized: [YYYY-MM-DD] (notable changes or PR references)
```

## Struct Synchronization Standards

- **Preserve Field Documentation**: Never delete existing CB-Tumblebug-synchronized field comments, examples, or validation tags (`validate:"required"`, `example:`, `default:`, `enums:`).
- **No `// * Path:` Comments**: Do not include `// * Path:` line-number comments; clear struct names and descriptions are sufficient.
- **Dependency Chain & Validation**: Include only structs required by existing models, verify `go build ./imdl/...`, and check JSON serialization/deserialization tests.
