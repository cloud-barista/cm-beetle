# Infra with DataDisk Multi-CSP Test CLI

End-to-end test CLI for verifying Root Disk / DataDisk recommendation, validation, 1:1 migration, dynamic DataDisk lifecycle (`provision`, `upsize`, `detach`/`attach`, `delete` guard), summary/report accuracy, `#609`/`#610` source signals, and cost-safe teardown across CSPs.

## CSP Execution Order

Configured in `testconf/template-test-config.yaml` in sequential order:
`aws > azure > gcp > alibaba > ibm > ncp > tencent > nhn` (only `aws` has `execute: true` by default).

## Quickstart

### 1. Stage 0: Zero-Cost Read-Only Smoke (All 8 CSPs)

Runs Steps 1-4 (`disk/support`, `source/dependencies`, `recommendation/infra` + `specs/{specId}/options`, positive + negative `validation`) without provisioning any CSP resources:

```bash
make test-infra-with-data-disk-readonly
```

### 2. Stage 1: Full Live E2E (AWS Pilot)

Runs all 12 steps for enabled CSPs (default: `aws`):

```bash
make test-infra-with-data-disk
```

### 3. Target Specific CSPs via Flag

```bash
cd cmd/test-cli/infra-with-data-disk
go run . -config testconf/test-config.yaml -csp aws
go run . -config testconf/test-config.yaml -csp azure,gcp
```

## Cost-Safety Guarantees

- Every non-readonly run registers a `defer` cleanup handler before Step 5 (`MigrateInfra`).
- Teardown calls `DELETE /beetle/migration/ns/{nsId}/infra/{infraId}?option=terminate&deleteDataDisks=true`.
- Any dynamically provisioned test disks still present are force-deleted with `?force=true`, followed by a namespace orphan check.
