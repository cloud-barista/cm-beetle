package artifact

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/cloud-barista/cm-beetle/pkg/modelconv"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/rs/xid"
	"github.com/rs/zerolog/log"
)

// PostgresRepository stores artifacts, DAG lineage edges, masked archives, and testing feedback in PostgreSQL.
type PostgresRepository struct {
	pool *pgxpool.Pool
}

// NewPostgresRepository wraps an initialized pgx connection pool.
func NewPostgresRepository(pool *pgxpool.Pool) (*PostgresRepository, error) {
	if pool == nil {
		return nil, fmt.Errorf("postgres pool is required")
	}
	return &PostgresRepository{pool: pool}, nil
}

// InitPostgresStore sets the PostgreSQL repository as the active package-level default store.
func InitPostgresStore(pool *pgxpool.Pool) (*PostgresRepository, error) {
	repo, err := NewPostgresRepository(pool)
	if err != nil {
		return nil, err
	}
	SetDefaultRepository(repo)
	return repo, nil
}

func (r *PostgresRepository) SaveArtifact(ctx context.Context, art RawArtifact, relations []ArtifactRelation, replaceEdges bool) error {
	lineageBytes, err := json.Marshal(art.Lineage)
	if err != nil {
		return fmt.Errorf("failed to marshal lineage: %w", err)
	}
	var convBytes []byte
	if art.ConversionReport != nil {
		convBytes, err = json.Marshal(art.ConversionReport)
		if err != nil {
			return fmt.Errorf("failed to marshal conversionReport: %w", err)
		}
	}

	createdAt := parseTimeOrNow(art.CreateTime)
	updatedAt := parseTimeOrNow(art.UpdateTime)

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("failed to begin save artifact tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	_, err = tx.Exec(ctx, `
		INSERT INTO artifacts (
			id, name, description, version, category, stage, schema_type, schema_version,
			source_group_id, lineage_legacy, payload, conversion_report, created_at, updated_at
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7, $8,
			$9, $10::jsonb, $11::jsonb, $12::jsonb, $13, $14
		)
		ON CONFLICT (id) DO UPDATE SET
			name = EXCLUDED.name,
			description = EXCLUDED.description,
			version = EXCLUDED.version,
			category = EXCLUDED.category,
			stage = EXCLUDED.stage,
			schema_type = EXCLUDED.schema_type,
			schema_version = EXCLUDED.schema_version,
			source_group_id = EXCLUDED.source_group_id,
			lineage_legacy = EXCLUDED.lineage_legacy,
			payload = EXCLUDED.payload,
			conversion_report = EXCLUDED.conversion_report,
			updated_at = EXCLUDED.updated_at
	`,
		art.Id, art.Name, art.Description, art.Version, string(art.Category), string(art.Stage),
		art.SchemaType, art.SchemaVersion, art.Lineage.SourceGroupId, lineageBytes,
		[]byte(art.Payload), convBytes, createdAt, updatedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to upsert artifact '%s': %w", art.Id, err)
	}

	if replaceEdges {
		if _, err = tx.Exec(ctx, `DELETE FROM artifact_edges WHERE child_id = $1`, art.Id); err != nil {
			return fmt.Errorf("failed to clear existing edges for '%s': %w", art.Id, err)
		}
	}

	for _, rel := range relations {
		meta := []byte(`{}`)
		if len(rel.Metadata) > 0 {
			meta = rel.Metadata
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO artifact_edges (parent_id, child_id, relation_type, metadata)
			SELECT p.id, $2, $3, $4::jsonb
			FROM artifacts p
			WHERE p.id = $1
			ON CONFLICT (parent_id, child_id, relation_type) DO UPDATE SET metadata = EXCLUDED.metadata
		`, rel.ParentId, art.Id, rel.RelationType, meta)
		if err != nil {
			return fmt.Errorf("failed to upsert artifact edge '%s' -> '%s': %w", rel.ParentId, art.Id, err)
		}
	}

	return tx.Commit(ctx)
}

func (r *PostgresRepository) GetArtifact(ctx context.Context, id string) (RawArtifact, error) {
	row := r.pool.QueryRow(ctx, `
		SELECT id, name, description, version, category, stage, schema_type, schema_version,
			lineage_legacy, payload, conversion_report, created_at, updated_at
		FROM artifacts
		WHERE id = $1
	`, id)
	art, err := scanArtifactRow(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return RawArtifact{}, fmt.Errorf("%w: %s", ErrArtifactNotFound, id)
		}
		return RawArtifact{}, err
	}
	return art, nil
}

func (r *PostgresRepository) ListArtifacts(ctx context.Context, filter Filter) ([]RawArtifact, error) {
	var conds []string
	var args []any

	if filter.Category != "" {
		args = append(args, string(filter.Category))
		conds = append(conds, fmt.Sprintf("category = $%d", len(args)))
	}
	if filter.Stage != "" {
		args = append(args, string(filter.Stage))
		conds = append(conds, fmt.Sprintf("stage = $%d", len(args)))
	}
	if filter.SchemaType != "" {
		args = append(args, filter.SchemaType)
		conds = append(conds, fmt.Sprintf("LOWER(schema_type) = LOWER($%d)", len(args)))
	}
	if filter.SourceGroupId != "" {
		args = append(args, filter.SourceGroupId)
		conds = append(conds, fmt.Sprintf("source_group_id = $%d", len(args)))
	}

	query := `
		SELECT id, name, description, version, category, stage, schema_type, schema_version,
			lineage_legacy, payload, conversion_report, created_at, updated_at
		FROM artifacts`
	if len(conds) > 0 {
		query += " WHERE " + strings.Join(conds, " AND ")
	}
	query += " ORDER BY updated_at DESC, id ASC"

	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("failed to list artifacts: %w", err)
	}
	defer rows.Close()

	var result []RawArtifact
	for rows.Next() {
		art, err := scanArtifactRow(rows)
		if err != nil {
			return nil, err
		}
		result = append(result, art)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return result, nil
}

func (r *PostgresRepository) DeleteArtifactWithArchive(ctx context.Context, id string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("failed to begin delete artifact tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	row := tx.QueryRow(ctx, `
		SELECT id, name, description, version, category, stage, schema_type, schema_version,
			lineage_legacy, payload, conversion_report, created_at, updated_at
		FROM artifacts
		WHERE id = $1
		FOR UPDATE
	`, id)
	art, err := scanArtifactRow(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return fmt.Errorf("%w: %s", ErrArtifactNotFound, id)
		}
		return err
	}

	maskedPayload, err := MaskArtifactForArchive(art)
	if err != nil {
		return err
	}

	edgeRows, err := tx.Query(ctx, `
		SELECT parent_id, child_id, relation_type, metadata
		FROM artifact_edges
		WHERE parent_id = $1 OR child_id = $1
		ORDER BY parent_id ASC, child_id ASC, relation_type ASC
	`, id)
	if err != nil {
		return fmt.Errorf("failed to snapshot artifact edges for '%s': %w", id, err)
	}
	var adjacentEdges []LineageEdge
	for edgeRows.Next() {
		var e LineageEdge
		var meta []byte
		if err := edgeRows.Scan(&e.ParentId, &e.ChildId, &e.RelationType, &meta); err != nil {
			edgeRows.Close()
			return err
		}
		if len(meta) > 0 && string(meta) != "{}" {
			e.Metadata = meta
		}
		adjacentEdges = append(adjacentEdges, e)
	}
	edgeRows.Close()
	if err := edgeRows.Err(); err != nil {
		return err
	}

	lineageBytes, err := json.Marshal(ArchiveLineageSnapshot{
		Legacy: art.Lineage,
		Edges:  adjacentEdges,
	})
	if err != nil {
		return fmt.Errorf("failed to marshal lineage snapshot: %w", err)
	}

	archiveID := "arc-" + xid.New().String()
	_, err = tx.Exec(ctx, `
		INSERT INTO artifact_archives (
			archive_id, artifact_id, name, category, stage, schema_type, schema_version,
			masking_version, masked_payload, lineage_snapshot
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb)
	`,
		archiveID, art.Id, art.Name, string(art.Category), string(art.Stage),
		art.SchemaType, art.SchemaVersion, CurrentMaskingVersion, maskedPayload, lineageBytes,
	)
	if err != nil {
		return fmt.Errorf("failed to archive artifact '%s': %w", id, err)
	}

	if _, err = tx.Exec(ctx, `DELETE FROM artifacts WHERE id = $1`, id); err != nil {
		return fmt.Errorf("failed to delete artifact '%s': %w", id, err)
	}
	return tx.Commit(ctx)
}

func (r *PostgresRepository) GetDAGLineage(ctx context.Context, id string) ([]LineageNode, []LineageEdge, error) {
	nodeRows, err := r.pool.Query(ctx, `
		WITH RECURSIVE descendants AS (
			SELECT a.id, a.name, a.category, a.stage, a.schema_type, a.schema_version, a.source_group_id, 0 AS depth
			FROM artifacts a WHERE a.id = $1
			UNION
			SELECT c.id, c.name, c.category, c.stage, c.schema_type, c.schema_version, c.source_group_id, d.depth + 1
			FROM artifact_edges e
			JOIN descendants d ON e.parent_id = d.id
			JOIN artifacts c ON c.id = e.child_id
			WHERE d.depth < 16
		),
		ancestors AS (
			SELECT a.id, a.name, a.category, a.stage, a.schema_type, a.schema_version, a.source_group_id, 0 AS depth
			FROM artifacts a WHERE a.id = $1
			UNION
			SELECT p.id, p.name, p.category, p.stage, p.schema_type, p.schema_version, p.source_group_id, an.depth - 1
			FROM artifact_edges e
			JOIN ancestors an ON e.child_id = an.id
			JOIN artifacts p ON p.id = e.parent_id
			WHERE an.depth > -16
		),
		combined AS (
			SELECT * FROM descendants
			UNION
			SELECT * FROM ancestors
		)
		SELECT id, name, category, stage, schema_type, schema_version, source_group_id, MIN(depth) AS depth
		FROM combined
		GROUP BY id, name, category, stage, schema_type, schema_version, source_group_id
		ORDER BY depth ASC, id ASC
	`, id)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to query DAG lineage nodes: %w", err)
	}
	defer nodeRows.Close()

	var nodes []LineageNode
	nodeIDs := make([]string, 0)
	for nodeRows.Next() {
		var n LineageNode
		var cat, stg string
		if err := nodeRows.Scan(&n.Id, &n.Name, &cat, &stg, &n.SchemaType, &n.SchemaVersion, &n.SourceGroupId, &n.Depth); err != nil {
			return nil, nil, err
		}
		n.Category = Category(cat)
		n.Stage = Stage(stg)
		nodes = append(nodes, n)
		nodeIDs = append(nodeIDs, n.Id)
	}
	if err := nodeRows.Err(); err != nil {
		return nil, nil, err
	}
	if len(nodes) == 0 {
		return nil, nil, fmt.Errorf("%w: %s", ErrArtifactNotFound, id)
	}

	edgeRows, err := r.pool.Query(ctx, `
		SELECT parent_id, child_id, relation_type, metadata
		FROM artifact_edges
		WHERE parent_id = ANY($1) AND child_id = ANY($1)
		ORDER BY parent_id ASC, child_id ASC, relation_type ASC
	`, nodeIDs)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to query DAG lineage edges: %w", err)
	}
	defer edgeRows.Close()

	var edges []LineageEdge
	for edgeRows.Next() {
		var e LineageEdge
		var meta []byte
		if err := edgeRows.Scan(&e.ParentId, &e.ChildId, &e.RelationType, &meta); err != nil {
			return nil, nil, err
		}
		if len(meta) > 0 && string(meta) != "{}" {
			e.Metadata = meta
		}
		edges = append(edges, e)
	}
	return nodes, edges, edgeRows.Err()
}

func (r *PostgresRepository) ImportLegacyDir(ctx context.Context, dirPath string) (int, error) {
	items, err := readLegacyArtifactFiles(dirPath)
	if err != nil {
		return 0, err
	}
	if len(items) == 0 {
		return 0, nil
	}

	imported := 0
	for _, art := range items {
		lineageBytes, err := json.Marshal(art.Lineage)
		if err != nil {
			continue
		}
		var convBytes []byte
		if art.ConversionReport != nil {
			convBytes, _ = json.Marshal(art.ConversionReport)
		}
		tag, err := r.pool.Exec(ctx, `
			INSERT INTO artifacts (
				id, name, description, version, category, stage, schema_type, schema_version,
				source_group_id, lineage_legacy, payload, conversion_report, created_at, updated_at
			) VALUES (
				$1, $2, $3, $4, $5, $6, $7, $8,
				$9, $10::jsonb, $11::jsonb, $12::jsonb, $13, $14
			)
			ON CONFLICT (id) DO NOTHING
		`,
			art.Id, art.Name, art.Description, art.Version, string(art.Category), string(art.Stage),
			art.SchemaType, art.SchemaVersion, art.Lineage.SourceGroupId, lineageBytes,
			[]byte(art.Payload), convBytes, parseTimeOrNow(art.CreateTime), parseTimeOrNow(art.UpdateTime),
		)
		if err != nil {
			return imported, fmt.Errorf("failed to import legacy artifact '%s': %w", art.Id, err)
		}
		if tag.RowsAffected() > 0 {
			imported++
		}
	}

	// Second pass connects derived_from edges once all legacy nodes exist.
	for _, art := range items {
		parentID := ""
		switch art.Stage {
		case StageTarget:
			if art.Lineage.PlanningModelId != "" && art.Lineage.PlanningModelId != art.Id {
				parentID = art.Lineage.PlanningModelId
			} else if art.Lineage.SourceModelId != "" && art.Lineage.SourceModelId != art.Id {
				parentID = art.Lineage.SourceModelId
			}
		case StagePlanning:
			if art.Lineage.SourceModelId != "" && art.Lineage.SourceModelId != art.Id {
				parentID = art.Lineage.SourceModelId
			}
		}
		if parentID == "" {
			continue
		}
		_, _ = r.pool.Exec(ctx, `
			INSERT INTO artifact_edges (parent_id, child_id, relation_type)
			SELECT p.id, c.id, $3
			FROM artifacts p, artifacts c
			WHERE p.id = $1 AND c.id = $2
			ON CONFLICT (parent_id, child_id, relation_type) DO NOTHING
		`, parentID, art.Id, RelationDerivedFrom)
	}

	if imported > 0 {
		log.Info().Int("imported", imported).Str("dir", dirPath).Msg("Imported legacy JSON artifacts into PostgreSQL")
	}
	return imported, nil
}

func (r *PostgresRepository) RecordTestRun(ctx context.Context, req RecordTestRunReq) (RecordTestRunResp, error) {
	sanitized, err := sanitizeTestRunReq(req)
	if err != nil {
		return RecordTestRunResp{}, err
	}

	now := time.Now().UTC()
	if sanitized.Run.StartedAt.IsZero() {
		sanitized.Run.StartedAt = now
	}

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return RecordTestRunResp{}, fmt.Errorf("failed to begin record test run tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	_, err = tx.Exec(ctx, `
		INSERT INTO test_runs (
			run_id, tier, modes, seed, beetle_version, status, config_snapshot, started_at, finished_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
		ON CONFLICT (run_id) DO UPDATE SET
			status = EXCLUDED.status,
			finished_at = EXCLUDED.finished_at
	`,
		sanitized.Run.RunId, sanitized.Run.Tier, sanitized.Run.Modes, sanitized.Run.Seed,
		sanitized.Run.BeetleVersion, sanitized.Run.Status, []byte(sanitized.Run.ConfigSnapshot),
		sanitized.Run.StartedAt, sanitized.Run.FinishedAt,
	)
	if err != nil {
		return RecordTestRunResp{}, fmt.Errorf("failed to upsert test run '%s': %w", sanitized.Run.RunId, err)
	}

	for _, tc := range sanitized.Cases {
		_, err = tx.Exec(ctx, `
			INSERT INTO test_cases (
				case_id, run_id, csp, region, zone, diversity_axis, status, request_id,
				input_artifact_id, output_artifact_id, subrequest_summary, error_message,
				replay_command, duration_ms, orphan_count
			) VALUES (
				$1, $2, $3, $4, $5, $6, $7, $8,
				NULLIF($9, ''), NULLIF($10, ''), $11::jsonb, $12,
				$13, $14, $15
			)
			ON CONFLICT (case_id) DO UPDATE SET
				status = EXCLUDED.status,
				subrequest_summary = EXCLUDED.subrequest_summary,
				error_message = EXCLUDED.error_message,
				duration_ms = EXCLUDED.duration_ms,
				orphan_count = EXCLUDED.orphan_count
		`,
			tc.CaseId, sanitized.Run.RunId, tc.CSP, tc.Region, tc.Zone, tc.DiversityAxis, tc.Status,
			tc.RequestId, tc.InputArtifactId, tc.OutputArtifactId, []byte(tc.SubrequestSummary),
			tc.ErrorMessage, tc.ReplayCommand, tc.DurationMs, tc.OrphanCount,
		)
		if err != nil {
			return RecordTestRunResp{}, fmt.Errorf("failed to upsert test case '%s': %w", tc.CaseId, err)
		}
	}

	for _, iss := range sanitized.Issues {
		occ := iss.OccurrenceCount
		if occ <= 0 {
			occ = max(1, len(iss.CaseIds))
		}
		triage := iss.TriageStatus
		if triage == "" {
			triage = "draft"
		}
		csps := mergeDistinctStrings(nil, iss.AffectedCSPs)

		_, err = tx.Exec(ctx, `
			INSERT INTO test_issues (
				fingerprint, subsystem, category, triage_status, title, issue_markdown,
				affected_csps, external_issue_url, last_seen_version, occurrence_count, first_seen_at, last_seen_at
			) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11)
			ON CONFLICT (fingerprint) DO UPDATE SET
				triage_status = CASE WHEN test_issues.triage_status = 'resolved' THEN 'confirmed' ELSE test_issues.triage_status END,
				reopened_count = CASE WHEN test_issues.triage_status = 'resolved' THEN test_issues.reopened_count + 1 ELSE test_issues.reopened_count END,
				title = CASE WHEN test_issues.triage_status = 'draft' THEN EXCLUDED.title ELSE test_issues.title END,
				issue_markdown = CASE WHEN test_issues.triage_status = 'draft' THEN EXCLUDED.issue_markdown ELSE test_issues.issue_markdown END,
				last_seen_version = CASE WHEN EXCLUDED.last_seen_version <> '' THEN EXCLUDED.last_seen_version ELSE test_issues.last_seen_version END,
				occurrence_count = GREATEST(test_issues.occurrence_count, EXCLUDED.occurrence_count),
				affected_csps = ARRAY(
					SELECT DISTINCT x
					FROM unnest(test_issues.affected_csps || EXCLUDED.affected_csps) AS t(x)
					ORDER BY x
				),
				last_seen_at = EXCLUDED.last_seen_at
		`,
			iss.Fingerprint, iss.Subsystem, iss.Category, triage, iss.Title, iss.IssueMarkdown,
			csps, iss.ExternalIssueURL, sanitized.Run.BeetleVersion, occ, now,
		)
		if err != nil {
			return RecordTestRunResp{}, fmt.Errorf("failed to upsert test issue '%s': %w", iss.Fingerprint, err)
		}

		for _, cid := range iss.CaseIds {
			_, err = tx.Exec(ctx, `
				INSERT INTO test_case_issues (case_id, fingerprint)
				VALUES ($1, $2)
				ON CONFLICT (case_id, fingerprint) DO NOTHING
			`, cid, iss.Fingerprint)
			if err != nil {
				return RecordTestRunResp{}, fmt.Errorf("failed to link case '%s' to issue '%s': %w", cid, iss.Fingerprint, err)
			}
		}

		if len(iss.CaseIds) > 0 {
			_, err = tx.Exec(ctx, `
				UPDATE test_issues
				SET occurrence_count = GREATEST(1, (SELECT COUNT(*) FROM test_case_issues WHERE fingerprint = $1))
				WHERE fingerprint = $1
			`, iss.Fingerprint)
			if err != nil {
				return RecordTestRunResp{}, fmt.Errorf("failed to recompute occurrence_count for '%s': %w", iss.Fingerprint, err)
			}
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return RecordTestRunResp{}, err
	}
	return RecordTestRunResp{
		RunId:          sanitized.Run.RunId,
		CasesStored:    len(sanitized.Cases),
		IssuesUpserted: len(sanitized.Issues),
	}, nil
}

func (r *PostgresRepository) ListTestRuns(ctx context.Context, filter TestRunFilter) ([]TestRun, error) {
	var conds []string
	var args []any

	if filter.Tier != "" {
		args = append(args, filter.Tier)
		conds = append(conds, fmt.Sprintf("LOWER(tier) = LOWER($%d)", len(args)))
	}
	if filter.Status != "" {
		args = append(args, filter.Status)
		conds = append(conds, fmt.Sprintf("LOWER(status) = LOWER($%d)", len(args)))
	}

	query := `SELECT run_id, tier, modes, seed, beetle_version, status, config_snapshot, started_at, finished_at FROM test_runs`
	if len(conds) > 0 {
		query += " WHERE " + strings.Join(conds, " AND ")
	}
	query += " ORDER BY started_at DESC"
	if filter.Limit > 0 {
		args = append(args, filter.Limit)
		query += fmt.Sprintf(" LIMIT $%d", len(args))
	}

	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("failed to list test runs: %w", err)
	}
	defer rows.Close()

	var out []TestRun
	for rows.Next() {
		var tr TestRun
		var cfg []byte
		if err := rows.Scan(&tr.RunId, &tr.Tier, &tr.Modes, &tr.Seed, &tr.BeetleVersion, &tr.Status, &cfg, &tr.StartedAt, &tr.FinishedAt); err != nil {
			return nil, err
		}
		tr.ConfigSnapshot = cfg
		out = append(out, tr)
	}
	return out, rows.Err()
}

func (r *PostgresRepository) ListTestIssues(ctx context.Context, filter TestIssueFilter) ([]TestIssue, error) {
	var conds []string
	var args []any

	if filter.Subsystem != "" {
		args = append(args, filter.Subsystem)
		conds = append(conds, fmt.Sprintf("LOWER(subsystem) = LOWER($%d)", len(args)))
	}
	if filter.Category != "" {
		args = append(args, filter.Category)
		conds = append(conds, fmt.Sprintf("LOWER(category) = LOWER($%d)", len(args)))
	}
	if filter.TriageStatus != "" {
		args = append(args, filter.TriageStatus)
		conds = append(conds, fmt.Sprintf("LOWER(triage_status) = LOWER($%d)", len(args)))
	}
	if filter.CSP != "" {
		args = append(args, strings.ToLower(filter.CSP))
		conds = append(conds, fmt.Sprintf("$%d = ANY(affected_csps)", len(args)))
	}

	query := `
		SELECT fingerprint, subsystem, category, triage_status, title, issue_markdown,
			affected_csps, external_issue_url, triage_note, resolved_in_version,
			last_seen_version, reopened_count, occurrence_count, first_seen_at, last_seen_at
		FROM test_issues`
	if len(conds) > 0 {
		query += " WHERE " + strings.Join(conds, " AND ")
	}
	query += " ORDER BY occurrence_count DESC, last_seen_at DESC"
	if filter.Limit > 0 {
		args = append(args, filter.Limit)
		query += fmt.Sprintf(" LIMIT $%d", len(args))
	}

	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("failed to list test issues: %w", err)
	}
	defer rows.Close()

	var out []TestIssue
	for rows.Next() {
		var iss TestIssue
		if err := rows.Scan(
			&iss.Fingerprint, &iss.Subsystem, &iss.Category, &iss.TriageStatus, &iss.Title,
			&iss.IssueMarkdown, &iss.AffectedCSPs, &iss.ExternalIssueURL,
			&iss.TriageNote, &iss.ResolvedInVersion, &iss.LastSeenVersion, &iss.ReopenedCount,
			&iss.OccurrenceCount, &iss.FirstSeenAt, &iss.LastSeenAt,
		); err != nil {
			return nil, err
		}
		out = append(out, iss)
	}
	return out, rows.Err()
}

func (r *PostgresRepository) ListArtifactArchives(ctx context.Context, filter ArchiveFilter) ([]ArchivedArtifactRecord, error) {
	var conds []string
	var args []any
	if strings.TrimSpace(filter.ArtifactId) != "" {
		args = append(args, strings.TrimSpace(filter.ArtifactId))
		conds = append(conds, fmt.Sprintf("artifact_id = $%d", len(args)))
	}

	query := `
		SELECT archive_id, artifact_id, name, category, stage, schema_type, schema_version,
			masking_version, masked_payload, lineage_snapshot, archived_at
		FROM artifact_archives`
	if len(conds) > 0 {
		query += " WHERE " + strings.Join(conds, " AND ")
	}
	query += " ORDER BY archived_at DESC"
	if filter.Limit > 0 {
		args = append(args, filter.Limit)
		query += fmt.Sprintf(" LIMIT $%d", len(args))
	}

	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("failed to list artifact archives: %w", err)
	}
	defer rows.Close()

	var out []ArchivedArtifactRecord
	for rows.Next() {
		var rec ArchivedArtifactRecord
		var cat, stg string
		var maskedBytes, lineageBytes []byte
		if err := rows.Scan(
			&rec.ArchiveId, &rec.ArtifactId, &rec.Name, &cat, &stg, &rec.SchemaType,
			&rec.SchemaVersion, &rec.MaskingVersion, &maskedBytes, &lineageBytes, &rec.ArchivedAt,
		); err != nil {
			return nil, err
		}
		rec.Category = Category(cat)
		rec.Stage = Stage(stg)
		rec.MaskedPayload = maskedBytes
		rec.LineageSnapshot = lineageBytes
		out = append(out, rec)
	}
	return out, rows.Err()
}

func (r *PostgresRepository) GetTestRunDetail(ctx context.Context, runID string) (TestRunDetail, error) {
	var run TestRun
	var cfg []byte
	err := r.pool.QueryRow(ctx, `
		SELECT run_id, tier, modes, seed, beetle_version, status, config_snapshot, started_at, finished_at
		FROM test_runs
		WHERE run_id = $1
	`, runID).Scan(&run.RunId, &run.Tier, &run.Modes, &run.Seed, &run.BeetleVersion, &run.Status, &cfg, &run.StartedAt, &run.FinishedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return TestRunDetail{}, fmt.Errorf("%w: %s", ErrTestRunNotFound, runID)
		}
		return TestRunDetail{}, fmt.Errorf("failed to get test run '%s': %w", runID, err)
	}
	run.ConfigSnapshot = cfg

	rows, err := r.pool.Query(ctx, `
		SELECT case_id, run_id, csp, region, zone, diversity_axis, status, request_id,
			COALESCE(input_artifact_id, ''), COALESCE(output_artifact_id, ''),
			subrequest_summary, error_message, replay_command, duration_ms, orphan_count, created_at
		FROM test_cases
		WHERE run_id = $1
		ORDER BY created_at ASC, case_id ASC
	`, runID)
	if err != nil {
		return TestRunDetail{}, fmt.Errorf("failed to list cases for run '%s': %w", runID, err)
	}
	defer rows.Close()

	var cases []TestCase
	var summary TestRunCaseSummary
	for rows.Next() {
		var tc TestCase
		var subBytes []byte
		if err := rows.Scan(
			&tc.CaseId, &tc.RunId, &tc.CSP, &tc.Region, &tc.Zone, &tc.DiversityAxis, &tc.Status, &tc.RequestId,
			&tc.InputArtifactId, &tc.OutputArtifactId, &subBytes, &tc.ErrorMessage, &tc.ReplayCommand,
			&tc.DurationMs, &tc.OrphanCount, &tc.CreatedAt,
		); err != nil {
			return TestRunDetail{}, err
		}
		tc.SubrequestSummary = subBytes
		cases = append(cases, tc)
		summary.Total++
		summary.Orphans += tc.OrphanCount
		switch tc.Status {
		case "pass":
			summary.Pass++
		case "fail":
			summary.Fail++
		default:
			summary.Skipped++
		}
	}
	if err := rows.Err(); err != nil {
		return TestRunDetail{}, err
	}
	return TestRunDetail{Run: run, Cases: cases, Summary: summary}, nil
}

func (r *PostgresRepository) GetTestIssueDetail(ctx context.Context, fingerprint string) (TestIssueDetail, error) {
	var iss TestIssue
	err := r.pool.QueryRow(ctx, `
		SELECT fingerprint, subsystem, category, triage_status, title, issue_markdown,
			affected_csps, external_issue_url, triage_note, resolved_in_version,
			last_seen_version, reopened_count, occurrence_count, first_seen_at, last_seen_at
		FROM test_issues
		WHERE fingerprint = $1
	`, fingerprint).Scan(
		&iss.Fingerprint, &iss.Subsystem, &iss.Category, &iss.TriageStatus, &iss.Title,
		&iss.IssueMarkdown, &iss.AffectedCSPs, &iss.ExternalIssueURL,
		&iss.TriageNote, &iss.ResolvedInVersion, &iss.LastSeenVersion, &iss.ReopenedCount,
		&iss.OccurrenceCount, &iss.FirstSeenAt, &iss.LastSeenAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return TestIssueDetail{}, fmt.Errorf("%w: %s", ErrTestIssueNotFound, fingerprint)
		}
		return TestIssueDetail{}, fmt.Errorf("failed to get test issue '%s': %w", fingerprint, err)
	}

	rows, err := r.pool.Query(ctx, `
		SELECT tc.case_id, tc.run_id, tc.csp, tc.region, tc.zone, tc.diversity_axis, tc.status, tc.request_id,
			COALESCE(tc.input_artifact_id, ''), COALESCE(tc.output_artifact_id, ''),
			tc.subrequest_summary, tc.error_message, tc.replay_command, tc.duration_ms, tc.orphan_count, tc.created_at
		FROM test_case_issues tci
		JOIN test_cases tc ON tc.case_id = tci.case_id
		WHERE tci.fingerprint = $1
		ORDER BY tc.created_at DESC, tc.case_id ASC
	`, fingerprint)
	if err != nil {
		return TestIssueDetail{}, fmt.Errorf("failed to list cases for issue '%s': %w", fingerprint, err)
	}
	defer rows.Close()

	var cases []TestCase
	for rows.Next() {
		var tc TestCase
		var subBytes []byte
		if err := rows.Scan(
			&tc.CaseId, &tc.RunId, &tc.CSP, &tc.Region, &tc.Zone, &tc.DiversityAxis, &tc.Status, &tc.RequestId,
			&tc.InputArtifactId, &tc.OutputArtifactId, &subBytes, &tc.ErrorMessage, &tc.ReplayCommand,
			&tc.DurationMs, &tc.OrphanCount, &tc.CreatedAt,
		); err != nil {
			return TestIssueDetail{}, err
		}
		tc.SubrequestSummary = subBytes
		cases = append(cases, tc)
		iss.CaseIds = append(iss.CaseIds, tc.CaseId)
	}
	if err := rows.Err(); err != nil {
		return TestIssueDetail{}, err
	}
	return TestIssueDetail{Issue: iss, Cases: cases}, nil
}

func (r *PostgresRepository) UpdateTestIssueTriage(ctx context.Context, fingerprint string, req UpdateTestIssueTriageReq) (TestIssue, error) {
	status := strings.ToLower(strings.TrimSpace(req.TriageStatus))
	if !IsValidTriageStatus(status) {
		return TestIssue{}, fmt.Errorf("%w: invalid triageStatus '%s'", ErrInvalidInput, req.TriageStatus)
	}

	var extURL, note, resolvedVer *string
	if req.ExternalIssueURL != nil {
		v := strings.TrimSpace(*req.ExternalIssueURL)
		extURL = &v
	}
	if req.TriageNote != nil {
		v := strings.TrimSpace(*req.TriageNote)
		note = &v
	}
	if req.ResolvedInVersion != nil {
		v := strings.TrimSpace(*req.ResolvedInVersion)
		resolvedVer = &v
	}

	var iss TestIssue
	err := r.pool.QueryRow(ctx, `
		UPDATE test_issues
		SET triage_status = $2,
			external_issue_url = COALESCE($3, external_issue_url),
			triage_note = COALESCE($4, triage_note),
			resolved_in_version = COALESCE($5, resolved_in_version)
		WHERE fingerprint = $1
		RETURNING fingerprint, subsystem, category, triage_status, title, issue_markdown,
			affected_csps, external_issue_url, triage_note, resolved_in_version,
			last_seen_version, reopened_count, occurrence_count, first_seen_at, last_seen_at
	`, fingerprint, status, extURL, note, resolvedVer).Scan(
		&iss.Fingerprint, &iss.Subsystem, &iss.Category, &iss.TriageStatus, &iss.Title,
		&iss.IssueMarkdown, &iss.AffectedCSPs, &iss.ExternalIssueURL,
		&iss.TriageNote, &iss.ResolvedInVersion, &iss.LastSeenVersion, &iss.ReopenedCount,
		&iss.OccurrenceCount, &iss.FirstSeenAt, &iss.LastSeenAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return TestIssue{}, fmt.Errorf("%w: %s", ErrTestIssueNotFound, fingerprint)
		}
		return TestIssue{}, fmt.Errorf("failed to update triage for issue '%s': %w", fingerprint, err)
	}
	return iss, nil
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanArtifactRow(row rowScanner) (RawArtifact, error) {
	var art RawArtifact
	var cat, stg string
	var lineageBytes, payloadBytes, convBytes []byte
	var createdAt, updatedAt time.Time

	err := row.Scan(
		&art.Id, &art.Name, &art.Description, &art.Version, &cat, &stg,
		&art.SchemaType, &art.SchemaVersion, &lineageBytes, &payloadBytes,
		&convBytes, &createdAt, &updatedAt,
	)
	if err != nil {
		return RawArtifact{}, err
	}
	art.Category = Category(cat)
	art.Stage = Stage(stg)
	art.Payload = payloadBytes
	art.CreateTime = createdAt.UTC().Format(time.RFC3339)
	art.UpdateTime = updatedAt.UTC().Format(time.RFC3339)
	if len(lineageBytes) > 0 {
		_ = json.Unmarshal(lineageBytes, &art.Lineage)
	}
	if len(convBytes) > 0 {
		var cr modelconv.ConversionReport
		if json.Unmarshal(convBytes, &cr) == nil {
			art.ConversionReport = &cr
		}
	}
	return art, nil
}

func parseTimeOrNow(raw string) time.Time {
	if strings.TrimSpace(raw) != "" {
		if t, err := time.Parse(time.RFC3339, raw); err == nil {
			return t.UTC()
		}
	}
	return time.Now().UTC()
}
