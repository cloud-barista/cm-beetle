CREATE TABLE IF NOT EXISTS schema_migrations (
    version    TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS artifacts (
    id                TEXT PRIMARY KEY,
    name              TEXT NOT NULL,
    description       TEXT NOT NULL DEFAULT '',
    version           TEXT NOT NULL DEFAULT '1.0.0',
    category          TEXT NOT NULL CHECK (category IN ('infra', 'software', 'data')),
    stage             TEXT NOT NULL CHECK (stage IN ('source', 'planning', 'target')),
    schema_type       TEXT NOT NULL DEFAULT '',
    schema_version    TEXT NOT NULL DEFAULT 'v0.1.18',
    source_group_id   TEXT NOT NULL DEFAULT '',
    lineage_legacy    JSONB NOT NULL DEFAULT '{}'::jsonb,
    payload           JSONB NOT NULL,
    conversion_report JSONB,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_artifacts_filter
    ON artifacts (category, stage, source_group_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_artifacts_payload_gin
    ON artifacts USING GIN (payload);

-- Supports 1:N branching and cross-domain (infra <-> software <-> data) DAG lineage.
CREATE TABLE IF NOT EXISTS artifact_edges (
    parent_id     TEXT NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    child_id      TEXT NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
    relation_type TEXT NOT NULL DEFAULT 'derived_from',
    metadata      JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (parent_id, child_id, relation_type),
    CHECK (parent_id <> child_id)
);

CREATE INDEX IF NOT EXISTS idx_artifact_edges_child
    ON artifact_edges (child_id);

-- Stores Fail-Close masked snapshots on DELETE /beetle/artifacts/{id} without PK collision on ID reuse.
CREATE TABLE IF NOT EXISTS artifact_archives (
    archive_id       TEXT PRIMARY KEY,
    artifact_id      TEXT NOT NULL,
    name             TEXT NOT NULL,
    category         TEXT NOT NULL,
    stage            TEXT NOT NULL,
    schema_type      TEXT NOT NULL DEFAULT '',
    schema_version   TEXT NOT NULL DEFAULT '',
    masking_version  TEXT NOT NULL DEFAULT 'v1',
    masked_payload   JSONB NOT NULL,
    lineage_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    archived_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_artifact_archives_artifact_id
    ON artifact_archives (artifact_id, archived_at DESC);
