CREATE TABLE IF NOT EXISTS api_requests (
    req_id             TEXT PRIMARY KEY,
    status             TEXT NOT NULL CHECK (status IN ('Handling', 'Success', 'Error')),
    tumblebug_source   TEXT NOT NULL DEFAULT '',
    error_response     TEXT NOT NULL DEFAULT '',
    retry_info         JSONB,
    progress           JSONB,
    request_info       JSONB NOT NULL,
    response_data      JSONB,
    subrequest_summary JSONB,
    subrequests        JSONB,
    start_time         TIMESTAMPTZ NOT NULL,
    end_time           TIMESTAMPTZ,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_requests_ttl
    ON api_requests (status, end_time)
    WHERE status <> 'Handling';
