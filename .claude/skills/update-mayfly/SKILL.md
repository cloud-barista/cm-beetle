---
name: update-mayfly
description: "Update ../cm-mayfly with a released CM-Beetle version, its dependencies (cb-tumblebug, cb-spider), and config/env changes on a new branch from upstream/main, and push to origin."
---

# Update CM-Mayfly with CM-Beetle Release

Update the sibling `../cm-mayfly` repository with a released CM-Beetle version (e.g., `v0.6.8`, Docker tag `0.6.8`) and any updated dependency versions, environment variables, or configuration files.

## Prerequisites & Remote Model

- **Target Repository**: `../cm-mayfly`
- **Remotes**:
  - `upstream`: `cloud-barista/cm-mayfly` (official repository)
  - `origin`: `<user>/cm-mayfly` (personal fork)

## Safety Guardrails

- **NEVER push branches to `upstream`**: Always push strictly to `origin` using `git -C ../cm-mayfly push -u origin <branch>`.
- **Always use `--no-track`**: When branching from `upstream/main`, pass `--no-track` so Git does not track `upstream/main`.
- **NEVER use `git add -A` or `git add .` in `../cm-mayfly`**: Stage only explicitly modified paths so untracked local files (such as `.github/prompts/`) stay untouched.
- **Manual PR and Merge by Default**: Do not open PRs or post `/approve` unless explicitly instructed by the user.
- **Do NOT touch `conf/api.yaml` unless Swagger APIs changed**: Lineup PRs that do not change Swagger actions/schemas leave `conf/api.yaml` unchanged.

---

## Step 1: Pre-flight Verification

1. **Resolve Target Version**:
   - Determine `<version>` (e.g., `v0.6.8`) and `<version_no_v>` (e.g., `0.6.8`) from the user's request or the latest tag in `cm-beetle`.
   - Identify the previous CM-Beetle version currently pinned in `../cm-mayfly/conf/docker/docker-compose.yaml`.

2. **Fetch Latest Upstream in Both Repositories**:
   ```bash
   git fetch upstream
   git -C ../cm-mayfly fetch upstream
   ```

3. **Check Current `../cm-mayfly` State**:
   - Inspect `git -C ../cm-mayfly status -s` to ensure no unexpected tracked modifications exist.
   - Check `../cm-mayfly/conf/docker/docker-compose.yaml` for current image tags (`cm-beetle`, `cb-tumblebug`, `cb-spider`, `cb-mapui`, `mc-terrarium`, `openbao`, `cb-tumblebug-etcd`).
   - If `cm-beetle` (and dependencies) are already at `<version_no_v>` on `upstream/main`, report that `cm-mayfly` is already up to date and stop.

---

## Step 2: Config, Environment Variable, and Dependency Diff

1. **Check Release Diff in `cm-beetle`**:
   ```bash
   git diff <prev_tag>..<target_tag> -- conf/ deployments/docker-compose/docker-compose.yaml
   ```

2. **Compare Config Files Against `../cm-mayfly`**:
   ```bash
   for f in config.yaml setup.env template-config.yaml template-setup.env; do
     diff -u "conf/$f" "../cm-mayfly/conf/docker/conf/cm-beetle/conf/$f" || true
   done
   diff -u "deployments/docker-compose/cb-tumblebug/conf/cloud_conf.yaml" \
     "../cm-mayfly/conf/docker/conf/cb-tumblebug/conf/cloud_conf.yaml" || true
   ```

3. **Compare Environment Variables & Service Image Tags**:
   - Compare `cm-beetle`, `cb-tumblebug`, and `cb-spider` `environment:` blocks and `image:` tags in `deployments/docker-compose/docker-compose.yaml` against `../cm-mayfly/conf/docker/docker-compose.yaml`.
   - Note any added, renamed, or removed environment variables or config keys that must be mirrored.

---

## Step 3: Branch and Update `../cm-mayfly`

1. **Create Date-Based Branch from `upstream/main`**:
   - Use `YYMMDD-HH` (current KST date/hour, e.g., `261216-16`) or the branch name requested by the user:
     ```bash
     git -C ../cm-mayfly checkout -b <branch> --no-track upstream/main
     ```

2. **Apply Updates in `../cm-mayfly`**:
   - Update `image: cloudbaristaorg/cm-beetle:<version_no_v>` in `../cm-mayfly/conf/docker/docker-compose.yaml`.
   - Update `cb-tumblebug`, `cb-spider`, or other dependency image tags if bumped in this release.
   - Sync any changed environment variables or config files under `../cm-mayfly/conf/docker/conf/cm-beetle/conf/` or `cb-tumblebug/conf/cloud_conf.yaml` (preserving `cm-mayfly`-specific placeholders such as `${TB_API_USERNAME}` or `${BEETLE_LOGLEVEL}`).

3. **Inspect Diff**:
   ```bash
   git -C ../cm-mayfly diff
   ```

---

## Step 4: Commit and Push to `origin`

1. **Stage Explicit Files Only**:
   ```bash
   git -C ../cm-mayfly add conf/docker/docker-compose.yaml # plus any explicitly synced conf files
   ```

2. **Commit with Conventional Commit Message (`<= 50` char title)**:
   - If only `cm-beetle` image tag changed:
     ```text
     chore(lineup): bump cm-beetle to <version_no_v>

     - Bump cm-beetle image tag from <old_no_v> to <version_no_v>
     ```
   - If dependencies, env vars, or configs also changed:
     ```text
     chore(lineup): use cm-beetle <version_no_v> and its deps

     - Bump cm-beetle to <version_no_v>
     - Bump cb-tumblebug to <tb_ver> and cb-spider to <spider_ver>
     - Sync updated environment variables and config files
     ```

3. **Push to `origin`**:
   ```bash
   git -C ../cm-mayfly push -u origin <branch>
   ```

---

## Step 5: PR Guidance and Announcement Draft

Provide the user with:
1. **PR Creation Link**: `https://github.com/<user>/cm-mayfly/pull/new/<branch>` (Target base: `cloud-barista:main`)
2. **PR Title & Description**: Matching the commit title and bulleted body.
3. **Concise `cloud-migrator` Release Announcement Draft**:
   ```markdown
   Beetle <version> released: https://github.com/cloud-barista/cm-beetle/releases/tag/<version>

   <1-line summary of key changes in <version>>.
   <Dependency compatibility note / Breaking Change status>.

   (참고) cm-mayfly 반영 PR: <PR 링크>
   ```
