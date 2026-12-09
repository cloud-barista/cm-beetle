CREATE TABLE IF NOT EXISTS test_runs (
    run_id          TEXT PRIMARY KEY,
    tier            TEXT NOT NULL CHECK (tier IN ('dry-run', 'live')),
    modes           TEXT NOT NULL,
    seed            BIGINT NOT NULL,
    beetle_version  TEXT NOT NULL DEFAULT '',
    status          TEXT NOT NULL CHECK (status IN ('running', 'completed', 'aborted')),
    config_snapshot JSONB NOT NULL,
    started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at     TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS test_cases (
    case_id            TEXT PRIMARY KEY,
    run_id             TEXT NOT NULL REFERENCES test_runs(run_id) ON DELETE CASCADE,
    csp                TEXT NOT NULL,
    region             TEXT NOT NULL,
    zone               TEXT NOT NULL DEFAULT '',
    diversity_axis     TEXT NOT NULL,
    status             TEXT NOT NULL CHECK (status IN ('pass', 'fail', 'skipped')),
    request_id         TEXT NOT NULL DEFAULT '',
    input_artifact_id  TEXT REFERENCES artifacts(id) ON DELETE SET NULL,
    output_artifact_id TEXT REFERENCES artifacts(id) ON DELETE SET NULL,
    subrequest_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_message      TEXT NOT NULL DEFAULT '',
    replay_command     TEXT NOT NULL DEFAULT '',
    duration_ms        INTEGER NOT NULL DEFAULT 0,
    orphan_count       INTEGER NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_test_cases_run_status
    ON test_cases (run_id, status, csp);

CREATE TABLE IF NOT EXISTS test_issues (
    fingerprint        TEXT PRIMARY KEY,
    subsystem          TEXT NOT NULL,
    category           TEXT NOT NULL,
    triage_status      TEXT NOT NULL DEFAULT 'draft' CHECK (triage_status IN ('draft', 'confirmed', 'filed', 'dismissed')),
    title              TEXT NOT NULL,
    issue_markdown     TEXT NOT NULL,
    affected_csps      TEXT[] NOT NULL DEFAULT '{}',
    external_issue_url TEXT NOT NULL DEFAULT '',
    occurrence_count   INTEGER NOT NULL DEFAULT 1,
    first_seen_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS test_case_issues (
    case_id     TEXT NOT NULL REFERENCES test_cases(case_id) ON DELETE CASCADE,
    fingerprint TEXT NOT NULL REFERENCES test_issues(fingerprint) ON DELETE CASCADE,
    PRIMARY KEY (case_id, fingerprint)
);
