package postgres

import (
	"context"
	"os"
	"reflect"
	"strings"
	"testing"
	"time"
)

func TestConfig_DSN(t *testing.T) {
	dsn, err := (Config{
		Endpoint: "127.0.0.1:5434",
		Database: "beetle",
		User:     "beetle",
		Password: "secret@pw",
		SSLMode:  "disable",
	}).DSN()
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	wantSubstr := "postgres://beetle:secret%40pw@127.0.0.1:5434/beetle?sslmode=disable"
	if !strings.Contains(dsn, wantSubstr) {
		t.Errorf("expected DSN %q to contain %q", dsn, wantSubstr)
	}

	_, err = (Config{Database: "beetle", User: "beetle"}).DSN()
	if err == nil {
		t.Fatalf("expected error, got nil")
	}

	_, err = (Config{Host: "localhost", User: "beetle"}).DSN()
	if err == nil {
		t.Fatalf("expected error, got nil")
	}

	_, err = (Config{Host: "localhost", Database: "beetle"}).DSN()
	if err == nil {
		t.Fatalf("expected error, got nil")
	}
}

func TestMigrationFiles_Order(t *testing.T) {
	files, err := MigrationFiles()
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	want := []string{
		"001_init_artifacts.sql",
		"002_testing_feedback_loop.sql",
		"003_api_requests.sql",
		"004_testing_triage_lifecycle.sql",
	}
	if !reflect.DeepEqual(files, want) {
		t.Errorf("got files %v, want %v", files, want)
	}
}

func TestPostgresIntegration_ApplyMigrations(t *testing.T) {
	dsn := os.Getenv("BEETLE_TEST_POSTGRES_DSN")
	if dsn == "" {
		t.Skip("BEETLE_TEST_POSTGRES_DSN is not set")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pool, err := ConnectDSNWithRetry(ctx, dsn, 5, time.Second)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	defer pool.Close()

	if err := ApplyMigrations(ctx, pool); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	// Re-running ApplyMigrations must be idempotent.
	if err := ApplyMigrations(ctx, pool); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
}
