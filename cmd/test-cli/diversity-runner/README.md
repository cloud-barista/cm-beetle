# Diversity Test Runner CLI

Executes bounded `Vertical`, `Horizontal`, and `Random` test variations against CM-Beetle, collects `SubRequest` evidence (`X-Request-Id`), attributes failures by subsystem (`cm-beetle`, `cb-tumblebug`, `cb-spider`, `csp-constraint`, `env-transient`), and outputs deduplicated pure 6W Markdown issue drafts (`issues/<fingerprint>.md`).

## Usage

```bash
cd cmd/test-cli/diversity-runner
cp testconf/template-test-config.yaml testconf/test-config.yaml
cp testconf/template-auth-config.json testconf/auth-config.json

# 1. Free dry-run across all configured pipelines
go run . -config testconf/test-config.yaml -tier dry-run

# 2. Save results and deduplicated 6W issues into CM-Beetle PostgreSQL
go run . -config testconf/test-config.yaml -tier dry-run -save-db

# 3. Deterministic 1-line replay from an issue draft
go run . -config testconf/test-config.yaml -seed 20261209 -replay run-20261209-141000/case-004
```
