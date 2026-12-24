package common

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/cloud-barista/cm-beetle/pkg/redact"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/rs/zerolog/log"
)

// RequestStore defines persistence operations for API request tracking records.
type RequestStore interface {
	Set(reqID string, details RequestDetails) error
	UpdateProgress(reqID string, progressData any)
	Get(reqID string) (RequestDetails, bool)
	Has(reqID string) bool
	GetAll(filter *RequestFilter) []RequestDetails
	Delete(reqID string)
	DeleteAll()
	CleanupOld(maxAge time.Duration) int
}

var (
	reqStoreMu sync.RWMutex
	reqStore   RequestStore = newMemoryRequestStore()
)

// InitPostgresRequestStore switches API request tracking to PostgreSQL (api_requests table).
func InitPostgresRequestStore(pool *pgxpool.Pool) error {
	if pool == nil {
		return fmt.Errorf("postgres pool is required for request store")
	}
	store := &postgresRequestStore{pool: pool}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	recovered, err := store.recoverInterruptedHandling(ctx)
	cancel()
	if err != nil {
		log.Warn().Err(err).Msg("Failed to recover interrupted Handling rows in api_requests")
	} else if recovered > 0 {
		log.Info().Int("recoveredCount", recovered).Msg("Marked interrupted Handling rows as Error on startup")
	}

	reqStoreMu.Lock()
	reqStore = store
	reqStoreMu.Unlock()
	return nil
}

// RecoverInterruptedRequests marks leftover Handling rows as Error when PostgreSQL request tracking is active.
func RecoverInterruptedRequests() int {
	pgStore, ok := activeRequestStore().(*postgresRequestStore)
	if !ok {
		return 0
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	recovered, err := pgStore.recoverInterruptedHandling(ctx)
	if err != nil {
		log.Warn().Err(err).Msg("Failed to recover interrupted Handling rows")
		return 0
	}
	return recovered
}

// InitMemoryRequestStore switches API request tracking to a fresh in-memory store (used by unit tests).
func InitMemoryRequestStore() {
	reqStoreMu.Lock()
	reqStore = newMemoryRequestStore()
	reqStoreMu.Unlock()
}

// IsPostgresRequestStoreEnabled reports whether PostgreSQL backs API request tracking.
func IsPostgresRequestStoreEnabled() bool {
	reqStoreMu.RLock()
	defer reqStoreMu.RUnlock()
	_, ok := reqStore.(*postgresRequestStore)
	return ok
}

func activeRequestStore() RequestStore {
	reqStoreMu.RLock()
	defer reqStoreMu.RUnlock()
	return reqStore
}

// memoryRequestStore provides thread-safe in-memory request tracking for standalone unit tests.
type memoryRequestStore struct {
	mu    sync.RWMutex
	items map[string]string
}

func newMemoryRequestStore() *memoryRequestStore {
	return &memoryRequestStore{items: make(map[string]string)}
}

func (s *memoryRequestStore) Set(reqID string, details RequestDetails) error {
	raw, err := json.Marshal(details)
	if err != nil {
		return fmt.Errorf("failed to marshal request details: %w", err)
	}
	redacted := string(redact.Bytes(raw))
	s.mu.Lock()
	s.items[reqID] = redacted
	s.mu.Unlock()
	return nil
}

func (s *memoryRequestStore) UpdateProgress(reqID string, progressData any) {
	details, ok := s.Get(reqID)
	if !ok {
		log.Warn().Str("reqID", reqID).Msg("Request ID not found")
		return
	}
	var responseData []any
	if details.ResponseData != nil {
		if existing, ok := details.ResponseData.([]any); ok {
			responseData = existing
		} else {
			responseData = []any{details.ResponseData}
		}
	}
	responseData = append(responseData, progressData)
	details.ResponseData = responseData
	if err := s.Set(reqID, details); err != nil {
		log.Error().Err(err).Str("reqID", reqID).Msg("Failed to update request progress")
	}
}

func (s *memoryRequestStore) Get(reqID string) (RequestDetails, bool) {
	s.mu.RLock()
	value, ok := s.items[reqID]
	s.mu.RUnlock()
	if !ok {
		return RequestDetails{}, false
	}
	details, ok := convertToRequestDetails(value)
	if !ok {
		return RequestDetails{}, false
	}
	enrichRequestDetails(&details, reqID)
	return details, true
}

func (s *memoryRequestStore) Has(reqID string) bool {
	s.mu.RLock()
	_, ok := s.items[reqID]
	s.mu.RUnlock()
	return ok
}

func (s *memoryRequestStore) GetAll(filter *RequestFilter) []RequestDetails {
	s.mu.RLock()
	snapshot := make(map[string]string, len(s.items))
	for k, v := range s.items {
		snapshot[k] = v
	}
	s.mu.RUnlock()

	var results []RequestDetails
	for reqID, val := range snapshot {
		details, ok := convertToRequestDetails(val)
		if !ok {
			continue
		}
		enrichRequestDetails(&details, reqID)
		if filter != nil && !matchesRequestFilter(details, filter) {
			continue
		}
		results = append(results, details)
	}
	sort.Slice(results, func(i, j int) bool {
		if results[i].StartTime.Equal(results[j].StartTime) {
			return results[i].ReqId > results[j].ReqId
		}
		return results[i].StartTime.After(results[j].StartTime)
	})
	if filter != nil {
		if filter.Limit > 0 && len(results) > filter.Limit {
			results = results[:filter.Limit]
		}
		if filter.Brief {
			for i := range results {
				ApplyRequestProjection(&results[i], true, true)
			}
		}
	}
	return results
}

func (s *memoryRequestStore) Delete(reqID string) {
	DiscardSubRequests(reqID)
	s.mu.Lock()
	delete(s.items, reqID)
	s.mu.Unlock()
}

func (s *memoryRequestStore) DeleteAll() {
	DiscardAllSubRequests()
	s.mu.Lock()
	s.items = make(map[string]string)
	s.mu.Unlock()
}

func (s *memoryRequestStore) CleanupOld(maxAge time.Duration) int {
	CleanupStaleSubRequests(maxAge)
	s.mu.Lock()
	defer s.mu.Unlock()
	removedCount := 0
	now := time.Now()
	for reqID, val := range s.items {
		details, ok := convertToRequestDetails(val)
		if !ok || strings.EqualFold(details.Status, RequestStatusHandling) {
			continue
		}
		refTime := details.EndTime
		if refTime.IsZero() {
			refTime = details.StartTime
		}
		if now.Sub(refTime) > maxAge {
			DiscardSubRequests(reqID)
			delete(s.items, reqID)
			removedCount++
		}
	}
	return removedCount
}

// postgresRequestStore persists API request records in PostgreSQL api_requests.
type postgresRequestStore struct {
	pool *pgxpool.Pool
}

func (s *postgresRequestStore) Set(reqID string, details RequestDetails) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	reqInfoBytes, err := marshalRedactedJSON(details.RequestInfo)
	if err != nil {
		return err
	}
	respDataBytes, err := marshalOptionalRedactedJSON(details.ResponseData)
	if err != nil {
		return err
	}
	retryBytes, err := marshalOptionalRedactedJSON(details.Retry)
	if err != nil {
		return err
	}
	subSummaryBytes, err := marshalOptionalRedactedJSON(details.SubRequestSummary)
	if err != nil {
		return err
	}
	subReqsBytes, err := marshalOptionalRedactedJSON(details.SubRequests)
	if err != nil {
		return err
	}

	var endTime *time.Time
	if !details.EndTime.IsZero() {
		t := details.EndTime.UTC()
		endTime = &t
	}
	startTime := details.StartTime.UTC()
	if startTime.IsZero() {
		startTime = time.Now().UTC()
	}

	_, err = s.pool.Exec(ctx, `
		INSERT INTO api_requests (
			req_id, status, tumblebug_source, error_response, retry_info,
			request_info, response_data, subrequest_summary, subrequests,
			start_time, end_time, updated_at
		) VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10, $11, NOW())
		ON CONFLICT (req_id) DO UPDATE SET
			status = EXCLUDED.status,
			tumblebug_source = EXCLUDED.tumblebug_source,
			error_response = EXCLUDED.error_response,
			retry_info = EXCLUDED.retry_info,
			request_info = EXCLUDED.request_info,
			response_data = EXCLUDED.response_data,
			subrequest_summary = EXCLUDED.subrequest_summary,
			subrequests = EXCLUDED.subrequests,
			end_time = EXCLUDED.end_time,
			updated_at = NOW()
	`,
		reqID, details.Status, details.TumblebugSource, redact.String(details.ErrorResponse),
		retryBytes, reqInfoBytes, respDataBytes, subSummaryBytes, subReqsBytes,
		startTime, endTime,
	)
	return err
}

// UpdateProgress updates only the lightweight progress column, leaving large JSONB TOAST columns untouched.
func (s *postgresRequestStore) UpdateProgress(reqID string, progressData any) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	progBytes, err := marshalRedactedJSON(progressData)
	if err != nil {
		log.Error().Err(err).Str("reqID", reqID).Msg("Failed to marshal progress data")
		return
	}
	tag, err := s.pool.Exec(ctx, `
		UPDATE api_requests
		SET progress = COALESCE(progress, '[]'::jsonb) || jsonb_build_array($2::jsonb),
			updated_at = NOW()
		WHERE req_id = $1
	`, reqID, progBytes)
	if err != nil {
		log.Error().Err(err).Str("reqID", reqID).Msg("Failed to update request progress in PostgreSQL")
		return
	}
	if tag.RowsAffected() == 0 {
		log.Warn().Str("reqID", reqID).Msg("Request ID not found for progress update")
	}
}

func (s *postgresRequestStore) Get(reqID string) (RequestDetails, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	row := s.pool.QueryRow(ctx, `
		SELECT req_id, status, tumblebug_source, error_response, retry_info, progress,
			request_info, response_data, subrequest_summary, subrequests, start_time, end_time
		FROM api_requests
		WHERE req_id = $1
	`, reqID)
	details, err := scanRequestRow(row)
	if err != nil {
		if !errors.Is(err, pgx.ErrNoRows) {
			log.Error().Err(err).Str("reqID", reqID).Msg("Failed to load request from PostgreSQL")
		}
		return RequestDetails{}, false
	}
	enrichRequestDetails(&details, reqID)
	return details, true
}

func (s *postgresRequestStore) Has(reqID string) bool {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	var exists bool
	if err := s.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM api_requests WHERE req_id = $1)`, reqID).Scan(&exists); err != nil {
		return false
	}
	return exists
}

func (s *postgresRequestStore) GetAll(filter *RequestFilter) []RequestDetails {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	var conds []string
	var args []any
	if filter != nil {
		if filter.Status != "" {
			args = append(args, filter.Status)
			conds = append(conds, fmt.Sprintf("LOWER(status) = LOWER($%d)", len(args)))
		}
		if filter.Method != "" {
			args = append(args, filter.Method)
			conds = append(conds, fmt.Sprintf("LOWER(request_info->>'method') = LOWER($%d)", len(args)))
		}
		if filter.URL != "" {
			args = append(args, "%"+strings.ToLower(filter.URL)+"%")
			conds = append(conds, fmt.Sprintf("LOWER(request_info->>'url') LIKE $%d", len(args)))
		}
		if filter.Source != "" {
			args = append(args, "%"+strings.ToLower(filter.Source)+"%")
			conds = append(conds, fmt.Sprintf("(LOWER(tumblebug_source) LIKE $%d OR LOWER(COALESCE(request_info->'header'->>'X-Request-Source', '')) LIKE $%d)", len(args), len(args)))
		}
		if !filter.Since.IsZero() {
			args = append(args, filter.Since.UTC())
			conds = append(conds, fmt.Sprintf("start_time >= $%d", len(args)))
		}
	}

	query := `
		SELECT req_id, status, tumblebug_source, error_response, retry_info, progress,
			request_info, response_data, subrequest_summary, subrequests, start_time, end_time
		FROM api_requests`
	if len(conds) > 0 {
		query += " WHERE " + strings.Join(conds, " AND ")
	}
	query += " ORDER BY start_time DESC, req_id DESC"
	if filter != nil && filter.Limit > 0 {
		args = append(args, filter.Limit)
		query += fmt.Sprintf(" LIMIT $%d", len(args))
	}

	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		log.Error().Err(err).Msg("Failed to query api_requests")
		return nil
	}
	defer rows.Close()

	var results []RequestDetails
	for rows.Next() {
		details, err := scanRequestRow(rows)
		if err != nil {
			continue
		}
		enrichRequestDetails(&details, details.ReqId)
		if filter != nil && filter.Brief {
			ApplyRequestProjection(&details, true, true)
		}
		results = append(results, details)
	}
	return results
}

func (s *postgresRequestStore) Delete(reqID string) {
	DiscardSubRequests(reqID)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_, _ = s.pool.Exec(ctx, `DELETE FROM api_requests WHERE req_id = $1`, reqID)
}

func (s *postgresRequestStore) DeleteAll() {
	DiscardAllSubRequests()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_, _ = s.pool.Exec(ctx, `DELETE FROM api_requests`)
}

func (s *postgresRequestStore) CleanupOld(maxAge time.Duration) int {
	CleanupStaleSubRequests(maxAge)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	cutoff := time.Now().UTC().Add(-maxAge)
	tag, err := s.pool.Exec(ctx, `
		DELETE FROM api_requests
		WHERE status <> 'Handling' AND COALESCE(end_time, start_time) < $1
	`, cutoff)
	if err != nil {
		log.Error().Err(err).Msg("Failed to clean up expired api_requests")
		return 0
	}
	removed := int(tag.RowsAffected())
	if removed > 0 {
		log.Info().Int("removedCount", removed).Dur("maxAge", maxAge).Msg("Cleaned up old api_requests rows")
	}
	return removed
}

func (s *postgresRequestStore) recoverInterruptedHandling(ctx context.Context) (int, error) {
	tag, err := s.pool.Exec(ctx, `
		UPDATE api_requests
		SET status = 'Error',
			error_response = CASE
				WHEN error_response = '' THEN 'interrupted by server restart'
				ELSE error_response
			END,
			end_time = COALESCE(end_time, NOW()),
			updated_at = NOW()
		WHERE status = 'Handling'
	`)
	if err != nil {
		return 0, err
	}
	return int(tag.RowsAffected()), nil
}

type pgRowScanner interface {
	Scan(dest ...any) error
}

func scanRequestRow(row pgRowScanner) (RequestDetails, error) {
	var d RequestDetails
	var retryBytes, progressBytes, reqInfoBytes, respDataBytes, subSummaryBytes, subReqsBytes []byte
	var endTime *time.Time

	err := row.Scan(
		&d.ReqId, &d.Status, &d.TumblebugSource, &d.ErrorResponse,
		&retryBytes, &progressBytes, &reqInfoBytes, &respDataBytes,
		&subSummaryBytes, &subReqsBytes, &d.StartTime, &endTime,
	)
	if err != nil {
		return RequestDetails{}, err
	}
	if endTime != nil {
		d.EndTime = *endTime
	}
	if len(reqInfoBytes) > 0 {
		_ = json.Unmarshal(reqInfoBytes, &d.RequestInfo)
	}
	if len(respDataBytes) > 0 {
		var v any
		if json.Unmarshal(respDataBytes, &v) == nil {
			d.ResponseData = v
		}
	} else if len(progressBytes) > 0 {
		var prog []any
		if json.Unmarshal(progressBytes, &prog) == nil {
			d.ResponseData = prog
		}
	}
	if len(retryBytes) > 0 {
		var rp RetryProperty
		if json.Unmarshal(retryBytes, &rp) == nil {
			d.Retry = &rp
		}
	}
	if len(subSummaryBytes) > 0 {
		var ss SubRequestSummary
		if json.Unmarshal(subSummaryBytes, &ss) == nil {
			d.SubRequestSummary = &ss
		}
	}
	if len(subReqsBytes) > 0 {
		var sr []SubRequest
		if json.Unmarshal(subReqsBytes, &sr) == nil {
			d.SubRequests = sr
		}
	}
	return d, nil
}

func marshalRedactedJSON(v any) ([]byte, error) {
	raw, err := json.Marshal(v)
	if err != nil {
		return nil, err
	}
	return redact.Bytes(raw), nil
}

func marshalOptionalRedactedJSON(v any) ([]byte, error) {
	if v == nil {
		return nil, nil
	}
	switch t := v.(type) {
	case *RetryProperty:
		if t == nil {
			return nil, nil
		}
	case *SubRequestSummary:
		if t == nil {
			return nil, nil
		}
	case []SubRequest:
		if len(t) == 0 {
			return nil, nil
		}
	}
	return marshalRedactedJSON(v)
}

func matchesRequestFilter(details RequestDetails, filter *RequestFilter) bool {
	if filter.Status != "" && !strings.EqualFold(details.Status, filter.Status) {
		return false
	}
	if filter.Method != "" && !strings.EqualFold(details.RequestInfo.Method, filter.Method) {
		return false
	}
	if filter.URL != "" && !strings.Contains(strings.ToLower(details.RequestInfo.URL), strings.ToLower(filter.URL)) {
		return false
	}
	if filter.Source != "" {
		inboundSource := details.RequestInfo.Header["X-Request-Source"]
		if !strings.Contains(strings.ToLower(inboundSource), strings.ToLower(filter.Source)) &&
			!strings.Contains(strings.ToLower(details.TumblebugSource), strings.ToLower(filter.Source)) {
			return false
		}
	}
	if !filter.Since.IsZero() && details.StartTime.Before(filter.Since) {
		return false
	}
	return true
}
