# SyncTB Detailed Reference

## 1. Dependency Chain Examples & Field Sync Checklist

### Worked Dependency Chain Analysis

```go
// INCLUDE: TbMciInfo (renamed to MciInfo) -> MciCreationErrors -> VmCreationError
// INCLUDE: TbMciReq (renamed to MciReq) -> TbVmReq (renamed to VmReq)
// INCLUDE: CreateSubGroupDynamicReq (if renamed from existing TbVmDynamicReq)
// EXCLUDE: ReviewMciDynamicReqInfo (standalone new struct with no dependency path)
```

### Complete Field Synchronization Checklist

For every struct in `copied-tb-model.go` appearing in `git diff`:
- [ ] Add ALL new fields exactly as shown in git diff `+` lines.
- [ ] Remove ALL fields shown in git diff `-` lines.
- [ ] Update ALL field types, tags, and comments per the diff.
- [ ] Update field types when a referenced struct's name changed.
- [ ] Apply ALL validation tag changes (`validate:"required"`, etc.).
- [ ] Update ALL JSON serialization tags (`json:"fieldName"`, `omitempty`).
- [ ] Update ALL struct tag examples to match the TB source.
- [ ] Preserve ALL existing TB-synchronized field documentation and examples; ensure zero `// * Path:` comments remain.

## 2. Extracting Service Image Versions from TB

Extract `SPIDER_VERSION` and `MAPUI_VERSION` from CB-Tumblebug's `docker-compose.yaml` and align `deployments/docker-compose/docker-compose.yaml`:

```bash
cd /tmp/sync-tb-<version>/cb-tumblebug
if [ -f "docker-compose.yaml" ]; then
  SPIDER_VERSION=$(grep -A 1 "cb-spider:" docker-compose.yaml | grep "image:" | sed 's/.*cloudbaristaorg\/cb-spider:\([0-9.]*\).*/\1/')
  MAPUI_VERSION=$(grep -A 1 "cb-mapui:" docker-compose.yaml | grep "image:" | sed 's/.*cloudbaristaorg\/cb-mapui:\([0-9.]*\).*/\1/')
  echo "CB-Spider: $SPIDER_VERSION | CB-MapUI: $MAPUI_VERSION"
fi
```

## 3. Docker-Compose Deployment Sync

Compare and sync CB-Tumblebug deployment directories against `deployments/docker-compose/cb-tumblebug/`:

```bash
TB_PATH="/tmp/sync-tb-<version>/cb-tumblebug"
BEETLE_PATH="./deployments/docker-compose/cb-tumblebug"

for dir in assets conf init scripts; do
  diff -qr "$BEETLE_PATH/$dir" "$TB_PATH/$dir" 2>&1 | grep "differ\|Only in" || true
done
diff -qr "$BEETLE_PATH/interface/mcp" "$TB_PATH/src/interface/mcp" 2>&1 | grep "differ\|Only in" || true
```

Key files to check and sync:
- `assets/assets.dump.gz` & `.info` (compare MD5 checksums)
- `assets/cloudimage.csv`, `cloudspec.csv`, `k8sclusterinfo.yaml`, `diskinfo.yaml`, `rdbmsinfo.yaml`, `cloudinfo.yaml`, `extractionpatterns.yaml`
- `init/templates/` (`infra-*.json`, `k8scluster-across.json`, `sg-*.json`, `vnet-*.json`)
- `scripts/lib/pg-backend.sh`, `scripts/restore-assets.sh`, `scripts/backup-assets.sh`
- `interface/mcp/*`

Example copy commands when changes are confirmed:

```bash
cp "$TB_PATH"/assets/*.yaml "$BEETLE_PATH/assets/"
cp "$TB_PATH"/assets/*.csv "$BEETLE_PATH/assets/"
cp "$TB_PATH"/assets/assets.dump.gz* "$BEETLE_PATH/assets/"
rm -rf "$BEETLE_PATH/init/templates" && cp -r "$TB_PATH/init/templates" "$BEETLE_PATH/init/"
mkdir -p "$BEETLE_PATH/scripts/lib" && cp "$TB_PATH/scripts/lib/pg-backend.sh" "$BEETLE_PATH/scripts/lib/"
cp "$TB_PATH/scripts/restore-assets.sh" "$TB_PATH/scripts/backup-assets.sh" "$BEETLE_PATH/scripts/"
cp -r "$TB_PATH"/src/interface/mcp/* "$BEETLE_PATH/interface/mcp/"
```

## 4. `SYNC.md` Replacement Policy

Keep ONLY the latest sync section in `deployments/docker-compose/cb-tumblebug/SYNC.md` (delete older version sections; Git history preserves them). Use change categories **Updated**, **No change**, **New**, **Removed**:

```markdown
## <target_version> Sync (YYYY-MM-DD)

Based on TB <target_version> `<commit_short_hash>` (tagged release).

| File | Action |
| :--- | :--- |
| `assets/assets.dump.gz` | **Updated**: MD5 changed to `<hash>` |
| `assets/cloudimage.csv` | **Updated**: <describe changes> |
```

## 5. CM-Beetle Breaking Changes (`docs/changes/`)

Only create `docs/changes/BREAKING_CHANGES_v{cm_beetle_version}.md` (using CM-Beetle's release version, NOT TB's) when:
- A struct embedded in `pkg/api/rest/controller/*.go` request/response bodies renames, removes, or retypes a field, OR
- Runtime behavior of an existing Beetle endpoint changes, OR
- A new required service/env var is introduced.

Skip for purely additive syncs (`New PostCommandStatus enum referenced only by a new optional field` is NOT breaking).

When a breaking change exists:
1. Read `pkg/api/rest/server.go` and the matching controller to verify Beetle's actual route names (e.g., `infraWithDefaults` instead of TB's `infraDynamic`) and exposed fields.
2. Read the most recent file in `docs/changes/` and match its structure:
   - Header: CM-Beetle release version range, release date, CB-Tumblebug dependency range.
   - **Part 1: Quick Reference**: Summary table (`Category`, `Affected API / Model`, `Impact`, `Required Action` using `-` when no user action is needed + `> **Note:**` for internal follow-ups), `## Breaking Change #N` sections with Before/After JSON & `cloudmodel` Go examples, `## Logic Change` section, and Migration Checklist.
   - **Part 2: Technical Details & AI Reference**: Endpoint/struct diff tables, full model diffs, curl/Go examples, troubleshooting, and Document Summary.
3. Never create or update files under `docs/sync/`.

## 6. Post-Sync Dependency Validation

Run after model edits to confirm no orphaned structs exist:

```bash
python3 scripts/analyze_dependencies.py
python3 scripts/analyze_dependencies.py --verbose
python3 scripts/analyze_dependencies.py --unused-only
```
