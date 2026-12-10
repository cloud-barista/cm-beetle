ALTER TABLE test_issues DROP CONSTRAINT IF EXISTS test_issues_triage_status_check;
ALTER TABLE test_issues
    ADD CONSTRAINT test_issues_triage_status_check
    CHECK (triage_status IN ('draft', 'confirmed', 'filed', 'resolved', 'dismissed'));

ALTER TABLE test_issues
    ADD COLUMN IF NOT EXISTS triage_note TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS resolved_in_version TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS last_seen_version TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS reopened_count INTEGER NOT NULL DEFAULT 0;
