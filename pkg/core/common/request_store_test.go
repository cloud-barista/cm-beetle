package common

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/cloud-barista/cm-beetle/pkg/postgres"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestMemoryRequestStore_CRUDAndProgress(t *testing.T) {
	InitMemoryRequestStore()
	RemoveAllRequests()

	reqID := "req-unit-store-1"
	err := SetRequest(reqID, RequestDetails{
		ReqId:     reqID,
		StartTime: time.Now().Add(-time.Minute),
		Status:    RequestStatusHandling,
		RequestInfo: RequestInfo{
			Method: "POST",
			URL:    "/beetle/recommendation/infra",
		},
	})
	require.NoError(t, err)
	assert.True(t, HasRequest(reqID))

	UpdateRequestProgress(reqID, map[string]any{"step": "1"})
	got, ok := GetRequest(reqID)
	require.True(t, ok)
	assert.Equal(t, RequestStatusHandling, got.Status)
	assert.NotNil(t, got.ResponseData)

	RemoveRequest(reqID)
	assert.False(t, HasRequest(reqID))
}

func TestPostgresRequestStore_Integration(t *testing.T) {
	dsn := os.Getenv("BEETLE_TEST_POSTGRES_DSN")
	if dsn == "" {
		t.Skip("BEETLE_TEST_POSTGRES_DSN is not set")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pool, err := postgres.ConnectDSNWithRetry(ctx, dsn, 5, time.Second)
	require.NoError(t, err)
	defer pool.Close()
	require.NoError(t, postgres.ApplyMigrations(ctx, pool))
	require.NoError(t, InitPostgresRequestStore(pool))
	defer InitMemoryRequestStore()

	_, _ = pool.Exec(ctx, `DELETE FROM api_requests WHERE req_id LIKE 'it-req-%'`)

	oldDone := time.Now().UTC().Add(-10 * 24 * time.Hour)
	err = SetRequest("it-req-expired", RequestDetails{
		ReqId:     "it-req-expired",
		StartTime: oldDone,
		EndTime:   oldDone,
		Status:    RequestStatusSuccess,
		RequestInfo: RequestInfo{
			Method: "POST",
			URL:    "/beetle/migration/infra",
			Body:   map[string]any{"password": "plain-secret"},
		},
	})
	require.NoError(t, err)

	err = SetRequest("it-req-handling", RequestDetails{
		ReqId:     "it-req-handling",
		StartTime: oldDone,
		Status:    RequestStatusHandling,
		RequestInfo: RequestInfo{
			Method: "POST",
			URL:    "/beetle/recommendation/infra",
		},
	})
	require.NoError(t, err)

	UpdateRequestProgress("it-req-handling", map[string]any{"phase": "collecting"})
	gotHandling, ok := GetRequest("it-req-handling")
	require.True(t, ok)
	assert.NotNil(t, gotHandling.ResponseData)

	// CleanupOld must delete expired Success rows while preserving Handling rows.
	removed := CleanupOldRequests(7 * 24 * time.Hour)
	assert.GreaterOrEqual(t, removed, 1)
	assert.False(t, HasRequest("it-req-expired"))
	assert.True(t, HasRequest("it-req-handling"))

	all := GetAllRequests(&RequestFilter{Status: RequestStatusHandling})
	assert.NotEmpty(t, all)

	// RecoverInterruptedRequests must mark leftover Handling rows as Error.
	recovered := RecoverInterruptedRequests()
	assert.GreaterOrEqual(t, recovered, 1)
	gotRecovered, ok := GetRequest("it-req-handling")
	require.True(t, ok)
	assert.Equal(t, RequestStatusError, gotRecovered.Status)
	assert.Equal(t, "interrupted by server restart", gotRecovered.ErrorResponse)

	_, _ = pool.Exec(ctx, `DELETE FROM api_requests WHERE req_id LIKE 'it-req-%'`)
}
