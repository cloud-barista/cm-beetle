---
name: git-commit
description: Generate conventional commit messages for CM-Beetle based on staged changes.
---

# Generate Conventional Commit Message

This skill helps you generate a high-quality, conventional commit message tailored for the CM-Beetle project by analyzing your staged Git changes.

1. **Identify Staged Changes**  
   Check the current staging area to see which files are ready to be committed.
   // turbo
   Run `git diff --cached --name-status` to list staged files and their status (Added, Modified, Deleted).

2. **Handle Empty Staging Area**  
   If no files are staged, notify the user that they need to stage changes first (e.g., using `git add`) before generating a commit message.

3. **Analyze Diff Content**  
   For the staged files, examine the actual code changes to understand the intent and impact.
   // turbo
   Run `git diff --cached` to view the detailed modifications. Focus on `pkg/` and `cmd/` for core logic, while treating `go.sum`, `swagger.yaml`, and `*.mock.go` as lower-priority context.

4. **Determine Commit Type and Scope**  
   Select the most appropriate type and scope based on the CM-Beetle project structure:

   **Commit Types:**
   - `feat`: New features (APIs, migration capabilities, recommendation algorithms)
   - `fix`: Bug fixes
   - `refactor`: Structural code changes without changing behavior
   - `enhance`: Minor improvements to existing features
   - `update`: Update existing functionality or dependencies
   - `docs`: Documentation changes
   - `test`: Test code updates
   - `context`: AI context files (instructions, prompts, skills)
   - `chore`: Maintenance (dependencies, build config)
   - `release`: Release staging (version bumps, prepping releases)

   **Common Scopes:**
   - `migration`: Infrastructure migration (`pkg/core/migration/`)
   - `recommendation`: VM/Infrastructure recommendation (`pkg/core/recommendation/`)
   - `api`: REST API handlers/models (`pkg/api/rest/`)
   - `client`: CB-Tumblebug client (`pkg/client/tumblebug/`)
   - `test-cli`: Test CLI tool (`cmd/test-cli/`)
   - `core`: Core logic/utilities (`pkg/core/`)
   - `config`: Configuration management (`pkg/config/`)
   - `transx`: Data transfer utilities (`transx/`)
   - `analyzer`: Infrastructure analysis (`analyzer/`)
   - `imdl`: Internalized models (`imdl/`)
   - `ui`: Beetle UX Lab (`ui/`)

   **Release Staging Detection Criteria:**
   Identify a release staging commit when `deployments/docker-compose/docker-compose.yaml` version is bumped, multiple test result files are updated with new timestamps, or dependencies (`cb-tumblebug`, `imdl`, `transx`, `cb-spider`, `cb-mapui`) are upgraded. Use `release: staging vX.Y.Z with [key highlights]` (e.g., `with testing on N CSPs`, `with upgrading [components]`, `mainly for [component]`).

5. **Generate the Commit Message**  
   Compose the message following these strict requirements:
   - **Title**: `type(scope): description` (or `type(scope)!: description` for breaking changes; Max 50 characters, imperative mood).
     - **Breaking Change Indicator (`!`)**: When introducing breaking changes, append `!` immediately before the colon (e.g., `feat(migration)!: ...` or `refactor(api)!: ...`).
     - **Lowercase Description**: The description after the colon must start with a lowercase letter (e.g., `feat(rdbms): add ...`). Project proper nouns and acronyms keep their capitalization (e.g., `VarifyX`, `DAG`, `K8s`, `NLB`, `Postgres`, `DataDisk`).
     - **No Symbols**: Do NOT use `&` or symbols in the title; use `and` or concise plain wording instead.
   - **Body**: **Max 5 bullet points**, each **<= 60 characters**.
     - **Capitalized Bullets**: Each bullet point must start with a capital letter (e.g., `- Add ...`, `- Implement ...`).
     - Focus on functional impact only. Omit obvious or low-value lines (e.g., "update README", "regenerate swagger").
   - **Breaking Changes**: Append `!` to the title (`type(scope)!:`) AND add `BREAKING CHANGE: <description>` in the footer if public APIs, label schemas, or configs changed in a breaking manner.
   - **Release Staging**: If bumping versions or refreshing multiple test results, use `release: staging vX.Y.Z with [highlights]`.

   **Example Formats:**

   ```text
   feat(migration): add proximity-based VM sorting

   - Sort by vCPU/memory distance for all machine types
   - Add Azure hypervisor generation compatibility
   - Improve infrastructure creation workflow
   ```

   ```text
   feat(migration)!: apply cm-source-machine-ids standard

   - Upgrade imdl dependency to v0.1.16
   - Standardize node label key to cm-source-machine-ids
   - Inject migration lineage labels during provisioning

   BREAKING CHANGE: node label key renamed to cm-source-machine-ids
   ```

6. **Output the Result**  
   Present the final commit message to the user in a code block, ready for use.
   - The first line must be the Commit Title, followed by one blank line and the Commit Body.
   - Do NOT wrap the message in a `git commit` command.
