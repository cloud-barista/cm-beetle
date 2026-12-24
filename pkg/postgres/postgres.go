// Package postgres provides PostgreSQL connection pooling and embedded SQL schema migrations.
package postgres

import (
	"context"
	"embed"
	"fmt"
	"io/fs"
	"net"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/rs/zerolog/log"
)

//go:embed migrations/*.sql
var migrationsFS embed.FS

// Config holds PostgreSQL connection parameters.
type Config struct {
	Endpoint string
	Host     string
	Port     int
	Database string
	User     string
	Password string
	SSLMode  string
}

var (
	defaultMu   sync.RWMutex
	defaultPool *pgxpool.Pool
)

// DSN builds a validated PostgreSQL connection string without silent fallbacks.
func (c Config) DSN() (string, error) {
	host := strings.TrimSpace(c.Host)
	port := c.Port

	if ep := strings.TrimSpace(c.Endpoint); ep != "" {
		h, p, err := net.SplitHostPort(ep)
		if err != nil {
			host = ep
		} else {
			host = h
			parsedPort, convErr := strconv.Atoi(p)
			if convErr != nil || parsedPort < 1 || parsedPort > 65535 {
				return "", fmt.Errorf("invalid postgres endpoint port '%s'", p)
			}
			port = parsedPort
		}
	}

	if host == "" {
		return "", fmt.Errorf("postgres host or endpoint is required")
	}
	if port == 0 {
		port = 5432
	}
	if port < 1 || port > 65535 {
		return "", fmt.Errorf("invalid postgres port %d", port)
	}
	dbName := strings.TrimSpace(c.Database)
	if dbName == "" {
		return "", fmt.Errorf("postgres database is required")
	}
	user := strings.TrimSpace(c.User)
	if user == "" {
		return "", fmt.Errorf("postgres user is required")
	}
	sslMode := strings.TrimSpace(c.SSLMode)
	if sslMode == "" {
		sslMode = "disable"
	}

	u := &url.URL{
		Scheme: "postgres",
		User:   url.UserPassword(user, c.Password),
		Host:   net.JoinHostPort(host, strconv.Itoa(port)),
		Path:   "/" + dbName,
	}
	q := u.Query()
	q.Set("sslmode", sslMode)
	u.RawQuery = q.Encode()
	return u.String(), nil
}

// ConnectWithRetry connects to PostgreSQL with bounded retries and verifies connectivity via Ping.
func ConnectWithRetry(ctx context.Context, cfg Config, maxAttempts int, interval time.Duration) (*pgxpool.Pool, error) {
	dsn, err := cfg.DSN()
	if err != nil {
		return nil, err
	}
	return ConnectDSNWithRetry(ctx, dsn, maxAttempts, interval)
}

// ConnectDSNWithRetry connects using a prebuilt DSN with bounded retries and Ping verification.
func ConnectDSNWithRetry(ctx context.Context, dsn string, maxAttempts int, interval time.Duration) (*pgxpool.Pool, error) {
	if strings.TrimSpace(dsn) == "" {
		return nil, fmt.Errorf("postgres DSN is required")
	}
	if maxAttempts < 1 {
		maxAttempts = 1
	}
	if interval <= 0 {
		interval = 2 * time.Second
	}

	poolCfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("failed to parse postgres DSN: %w", err)
	}

	var lastErr error
	for attempt := 1; attempt <= maxAttempts; attempt++ {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}

		pool, err := pgxpool.NewWithConfig(ctx, poolCfg)
		if err == nil {
			pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
			pingErr := pool.Ping(pingCtx)
			cancel()
			if pingErr == nil {
				return pool, nil
			}
			pool.Close()
			lastErr = pingErr
		} else {
			lastErr = err
		}

		if attempt < maxAttempts {
			log.Warn().Err(lastErr).Int("attempt", attempt).Int("maxAttempts", maxAttempts).Msg("PostgreSQL not ready, retrying")
			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(interval):
			}
		}
	}
	return nil, fmt.Errorf("failed to connect to postgres after %d attempts: %w", maxAttempts, lastErr)
}

// MigrationFiles returns embedded SQL migration filenames sorted in execution order.
func MigrationFiles() ([]string, error) {
	entries, err := fs.ReadDir(migrationsFS, "migrations")
	if err != nil {
		return nil, fmt.Errorf("failed to read embedded migrations: %w", err)
	}
	files := make([]string, 0, len(entries))
	for _, entry := range entries {
		if !entry.IsDir() && strings.HasSuffix(entry.Name(), ".sql") {
			files = append(files, entry.Name())
		}
	}
	sort.Strings(files)
	return files, nil
}

// ApplyMigrations applies all unapplied embedded SQL migrations in lexicographical order.
func ApplyMigrations(ctx context.Context, pool *pgxpool.Pool) error {
	if pool == nil {
		return fmt.Errorf("postgres pool is nil")
	}

	// Acquire a session-level advisory lock so concurrent startups serialize DDL cleanly.
	conn, err := pool.Acquire(ctx)
	if err != nil {
		return fmt.Errorf("failed to acquire postgres connection for migrations: %w", err)
	}
	defer conn.Release()

	const migrationLockID int64 = 748392015
	if _, err := conn.Exec(ctx, `SELECT pg_advisory_lock($1)`, migrationLockID); err != nil {
		return fmt.Errorf("failed to acquire migration advisory lock: %w", err)
	}
	//nolint:contextcheck // Intentional background context to release advisory lock even if ctx is canceled.
	defer func() { _, _ = conn.Exec(context.Background(), `SELECT pg_advisory_unlock($1)`, migrationLockID) }()

	if _, err := conn.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS schema_migrations (
			version    TEXT PRIMARY KEY,
			applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)
	`); err != nil {
		return fmt.Errorf("failed to ensure schema_migrations table: %w", err)
	}

	files, err := MigrationFiles()
	if err != nil {
		return err
	}

	for _, name := range files {
		var exists bool
		if err := conn.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = $1)`, name).Scan(&exists); err != nil {
			return fmt.Errorf("failed to check migration status '%s': %w", name, err)
		}
		if exists {
			continue
		}

		sqlBytes, err := fs.ReadFile(migrationsFS, "migrations/"+name)
		if err != nil {
			return fmt.Errorf("failed to read migration '%s': %w", name, err)
		}

		tx, err := conn.Begin(ctx)
		if err != nil {
			return fmt.Errorf("failed to begin migration tx '%s': %w", name, err)
		}
		if _, err := tx.Exec(ctx, string(sqlBytes)); err != nil {
			_ = tx.Rollback(ctx)
			return fmt.Errorf("failed to execute migration '%s': %w", name, err)
		}
		if _, err := tx.Exec(ctx, `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`, name); err != nil {
			_ = tx.Rollback(ctx)
			return fmt.Errorf("failed to record migration '%s': %w", name, err)
		}
		if err := tx.Commit(ctx); err != nil {
			return fmt.Errorf("failed to commit migration '%s': %w", name, err)
		}
		log.Info().Str("migration", name).Msg("Applied PostgreSQL migration")
	}
	return nil
}

// InitDefault sets the package-level default PostgreSQL pool.
func InitDefault(pool *pgxpool.Pool) {
	defaultMu.Lock()
	defaultPool = pool
	defaultMu.Unlock()
}

// DefaultPool returns the package-level default PostgreSQL pool, or nil if uninitialized.
func DefaultPool() *pgxpool.Pool {
	defaultMu.RLock()
	defer defaultMu.RUnlock()
	return defaultPool
}

// CloseDefault closes and clears the package-level default PostgreSQL pool.
func CloseDefault() {
	defaultMu.Lock()
	pool := defaultPool
	defaultPool = nil
	defaultMu.Unlock()
	if pool != nil {
		pool.Close()
	}
}
