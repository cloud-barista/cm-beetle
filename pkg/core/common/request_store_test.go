package common

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/cloud-barista/cm-beetle/pkg/postgres"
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
	if err != nil {
		t.Fatalf("SetRequest failed: %v", err)
	}
	if !HasRequest(reqID) {
		t.Errorf("expected HasRequest(%q) to be true", reqID)
	}

	UpdateRequestProgress(reqID, map[string]any{"step": "1"})
	got, ok := GetRequest(reqID)
	if !ok {
		t.Fatalf("expected GetRequest(%q) to succeed", reqID)
	}
	if got.Status != RequestStatusHandling {
		t.Errorf("got Status %v, want %v", got.Status, RequestStatusHandling)
	}
	if got.ResponseData == nil {
		t.Errorf("expected non-nil ResponseData")
	}

	RemoveRequest(reqID)
	if HasRequest(reqID) {
		t.Errorf("expected HasRequest(%q) to be false after removal", reqID)
	}
}

func TestPostgresRequestStore_Integration(t *testing.T) {
	dsn := os.Getenv("BEETLE_TEST_POSTGRES_DSN")
	if dsn == "" {
		t.Skip("BEETLE_TEST_POSTGRES_DSN is not set")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pool, err := postgres.ConnectDSNWithRetry(ctx, dsn, 5, time.Second)
	if err != nil {
		t.Fatalf("ConnectDSNWithRetry failed: %v", err)
	}
	defer pool.Close()
	if err := postgres.ApplyMigrations(ctx, pool); err != nil {
		t.Fatalf("ApplyMigrations failed: %v", err)
	}
	if err := InitPostgresRequestStore(pool); err != nil {
		t.Fatalf("InitPostgresRequestStore failed: %v", err)
	}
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
	if err != nil {
		t.Fatalf("SetRequest expired failed: %v", err)
	}

	err = SetRequest("it-req-handling", RequestDetails{
		ReqId:     "it-req-handling",
		StartTime: oldDone,
		Status:    RequestStatusHandling,
		RequestInfo: RequestInfo{
			Method: "POST",
			URL:    "/beetle/recommendation/infra",
		},
	})
	if err != nil {
		t.Fatalf("SetRequest handling failed: %v", err)
	}

	UpdateRequestProgress("it-req-handling", map[string]any{"phase": "collecting"})
	gotHandling, ok := GetRequest("it-req-handling")
	if !ok {
		t.Fatalf("expected GetRequest(it-req-handling) to succeed")
	}
	if gotHandling.ResponseData == nil {
		t.Errorf("expected non-nil ResponseData")
	}

	// CleanupOld must delete expired Success rows while preserving Handling rows.
	removed := CleanupOldRequests(7 * 24 * time.Hour)
	if removed < 1 {
		t.Errorf("got removed=%d, want >= 1", removed)
	}
	if HasRequest("it-req-expired") {
		t.Errorf("expected it-req-expired to be deleted")
	}
	if !HasRequest("it-req-handling") {
		t.Errorf("expected it-req-handling to be preserved")
	}

	all := GetAllRequests(&RequestFilter{Status: RequestStatusHandling})
	if len(all) == 0 {
		t.Errorf("expected non-empty handling requests")
	}

	// RecoverInterruptedRequests must mark leftover Handling rows as Error.
	recovered := RecoverInterruptedRequests()
	if recovered < 1 {
		t.Errorf("got recovered=%d, want >= 1", recovered)
	}
	gotRecovered, ok := GetRequest("it-req-handling")
	if !ok {
		t.Fatalf("expected GetRequest(it-req-handling) to succeed after recovery")
	}
	if gotRecovered.Status != RequestStatusError {
		t.Errorf("got Status %v, want %v", gotRecovered.Status, RequestStatusError)
	}
	if gotRecovered.ErrorResponse != "interrupted by server restart" {
		t.Errorf("got ErrorResponse %q, want %q", gotRecovered.ErrorResponse, "interrupted by server restart")
	}

	_, _ = pool.Exec(ctx, `DELETE FROM api_requests WHERE req_id LIKE 'it-req-%'`)
}
