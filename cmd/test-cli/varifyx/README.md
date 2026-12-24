# VarifyX

> **Vary** the inputs. **Verify** the resilience. **Improve** the system.

**VarifyX** (Vary + Verify + X) is a diversity-driven test CLI designed to break out of static test routines. Run `make varifyx` to test `cm-beetle` under intentionally varied conditions, capture hidden issues, and feed them back into system hardening.

## How It Works

**Vary** *(Inject Diversity)* → **Verify** *(Run Tests)* → **Triage** *(Surface & Track Issues)* → **Harden** *(Improve System)*

- **Vary**: Generates fixed baseline (`Fixed`) and bounded variable (`Vertical`, `Horizontal`, `Random`) test scenarios from a deterministic seed.
- **Verify**: Executes dry-run (`$0`) or budget-capped live migration pipelines with guaranteed 2-stage cleanup.
- **Triage**: Collects `SubRequest` evidence (`X-Request-Id`), attributes failures by subsystem (`cm-beetle`, `cb-tumblebug`, `cb-spider`, `csp-constraint`, `env-transient`), and outputs deduplicated 5W1H Markdown issue drafts (`issues/<fingerprint>.md`).
- **Harden**: Reproduces failures deterministically via a single `-replay` command and tracks runs/issues in CM-Beetle PostgreSQL.

## Quick Start

```bash
# Run with default configuration from the repository root
make varifyx

# Free dry-run with Beetle PostgreSQL persistence
make varifyx EXTRA_ARGS="-tier dry-run -save-db"

# Fixed regression test only (using scenarios.baseRequestFile)
make varifyx EXTRA_ARGS="-modes fixed"

# Combine fixed baseline + variable scenarios in one run
make varifyx EXTRA_ARGS="-modes fixed,vertical,horizontal,random"

# Deterministic 1-line replay from a 5W1H issue draft
make varifyx EXTRA_ARGS="-seed 20261209 -replay run-20261209-141000/case-004"
```

## Direct CLI Usage

```bash
cd cmd/test-cli/varifyx
cp testconf/template-test-config.yaml testconf/test-config.yaml
cp testconf/template-auth-config.json testconf/auth-config.json

go run . -config testconf/test-config.yaml -tier dry-run
```

## Naming Convention

- `VarifyX` (`Vary` + `Verify` + `X`) is an intentional project proper noun aligned with the `-X` tool family (`TransX`, `AimX`, `VarifyX`) and must never be auto-corrected.
- Write `VarifyX` in documentation, comments, UI text, commit messages, and PR titles/descriptions.
- Keep CLI commands, directories, and Make targets lowercase in code spans (e.g., `varifyx`, `make varifyx`, `cmd/test-cli/varifyx`).
