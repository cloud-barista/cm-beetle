# Varifier

> **Vary** the inputs. **Verify** the resilience. **Improve** the system.

**Varifier** (Vary + Verify) is a diversity-driven test CLI designed to break out of static test routines. Run `make varify` to test `cm-beetle` under intentionally varied conditions, capture hidden issues, and feed them back into system hardening.

## How It Works

**Vary** *(Inject Diversity)* → **Verify** *(Run Tests)* → **Triage** *(Surface & Track Issues)* → **Harden** *(Improve System)*

- **Vary**: Generates fixed baseline (`Fixed`) and bounded variable (`Vertical`, `Horizontal`, `Random`) test scenarios from a deterministic seed.
- **Verify**: Executes dry-run (`$0`) or budget-capped live migration pipelines with guaranteed 2-stage cleanup.
- **Triage**: Collects `SubRequest` evidence (`X-Request-Id`), attributes failures by subsystem (`cm-beetle`, `cb-tumblebug`, `cb-spider`, `csp-constraint`, `env-transient`), and outputs deduplicated 5W1H Markdown issue drafts (`issues/<fingerprint>.md`).
- **Harden**: Reproduces failures deterministically via a single `-replay` command and tracks runs/issues in CM-Beetle PostgreSQL.

## Quick Start

```bash
# Run with default configuration from the repository root
make varify

# Free dry-run with Beetle PostgreSQL persistence
make varify EXTRA_ARGS="-tier dry-run -save-db"

# Fixed regression test only (using scenarios.baseRequestFile)
make varify EXTRA_ARGS="-modes fixed"

# Combine fixed baseline + variable scenarios in one run
make varify EXTRA_ARGS="-modes fixed,vertical,horizontal,random"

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

## Naming Convention

- `Varifier` and `Varify` are intentional project proper nouns combining `Vary` and `Verify` (not typos of `Verifier` or `Verify`).
- Capitalize `Varifier` (and `Varify` when referring to the workflow or concept) in documentation, commit messages, and PR titles/descriptions.
- Keep CLI commands, directories, and Make targets lowercase in code spans (e.g., `varifier`, `make varify`, `cmd/test-cli/varifier`).
