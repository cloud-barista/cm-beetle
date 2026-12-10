package postgres

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestConfig_DSN(t *testing.T) {
	dsn, err := (Config{
		Endpoint: "127.0.0.1:5434",
		Database: "beetle",
		User:     "beetle",
		Password: "secret@pw",
		SSLMode:  "disable",
	}).DSN()
	require.NoError(t, err)
	assert.Contains(t, dsn, "postgres://beetle:secret%40pw@127.0.0.1:5434/beetle?sslmode=disable")

	_, err = (Config{Database: "beetle", User: "beetle"}).DSN()
	require.Error(t, err)

	_, err = (Config{Host: "localhost", User: "beetle"}).DSN()
	require.Error(t, err)

	_, err = (Config{Host: "localhost", Database: "beetle"}).DSN()
	require.Error(t, err)
}

func TestMigrationFiles_Order(t *testing.T) {
	files, err := MigrationFiles()
	require.NoError(t, err)
	assert.Equal(t, []string{
		"001_init_artifacts.sql",
		"002_testing_feedback_loop.sql",
		"003_api_requests.sql",
		"004_testing_triage_lifecycle.sql",
	}, files)
}

func TestPostgresIntegration_ApplyMigrations(t *testing.T) {
	dsn := os.Getenv("BEETLE_TEST_POSTGRES_DSN")
	if dsn == "" {
		t.Skip("BEETLE_TEST_POSTGRES_DSN is not set")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pool, err := ConnectDSNWithRetry(ctx, dsn, 5, time.Second)
	require.NoError(t, err)
	defer pool.Close()

	require.NoError(t, ApplyMigrations(ctx, pool))
	// Re-running ApplyMigrations must be idempotent.
	require.NoError(t, ApplyMigrations(ctx, pool))
}
