package tbclient

import (
	"errors"
	"net/http"
	"strings"
	"testing"

	rdbmsmodel "github.com/cloud-barista/cm-beetle/imdl/rdbms-model"
	"github.com/cloud-barista/cm-beetle/pkg/ratelimit"
)

func TestRDBMSClient_APIErrorStatusPreservation(t *testing.T) {
	cases := []struct {
		name       string
		statusCode int
		body       string
		invoke     func(s *Session) error
	}{
		{
			name:       "CreateRDBMSDatabase preserves 422",
			statusCode: http.StatusUnprocessableEntity,
			body:       `{"message":"private RDBMS requires direct SQL"}`,
			invoke: func(s *Session) error {
				return s.CreateRDBMSDatabase("mig01", "db-01", "dbadmin", "secret", rdbmsmodel.RDBMSDatabaseCreateReq{DatabaseName: "appdb"})
			},
		},
		{
			name:       "ListRDBMSDatabases preserves 422",
			statusCode: http.StatusUnprocessableEntity,
			body:       `{"message":"aws has no native API to list logical databases"}`,
			invoke: func(s *Session) error {
				_, err := s.ListRDBMSDatabases("mig01", "db-01", "dbadmin", "secret")
				return err
			},
		},
		{
			name:       "DeleteRDBMSDatabase preserves 422",
			statusCode: http.StatusUnprocessableEntity,
			body:       `{"message":"aws has no native API to delete logical databases"}`,
			invoke: func(s *Session) error {
				return s.DeleteRDBMSDatabase("mig01", "db-01", "appdb", "dbadmin", "secret")
			},
		},
		{
			name:       "GetRDBMSSecureTransport preserves 422",
			statusCode: http.StatusUnprocessableEntity,
			body:       `{"message":"secure-transport probe requires direct TLS/SQL access"}`,
			invoke: func(s *Session) error {
				_, err := s.GetRDBMSSecureTransport("mig01", "db-01", "dbadmin", "secret")
				return err
			},
		},
		{
			name:       "GetRDBMS preserves 404 and string format",
			statusCode: http.StatusNotFound,
			body:       `{"message":"rdbms not found"}`,
			invoke: func(s *Session) error {
				_, err := s.GetRDBMS("mig01", "missing-db")
				return err
			},
		},
		{
			name:       "DeleteRDBMS preserves 404 and string format",
			statusCode: http.StatusNotFound,
			body:       `{"message":"rdbms not found"}`,
			invoke: func(s *Session) error {
				return s.DeleteRDBMS("mig01", "missing-db", "")
			},
		},
		{
			name:       "CreateRDBMSDatabase preserves 400",
			statusCode: http.StatusBadRequest,
			body:       `{"message":"invalid databaseName"}`,
			invoke: func(s *Session) error {
				return s.CreateRDBMSDatabase("mig01", "db-01", "dbadmin", "secret", rdbmsmodel.RDBMSDatabaseCreateReq{DatabaseName: "bad name"})
			},
		},
		{
			name:       "GetRDBMSSecureTransport preserves 500",
			statusCode: http.StatusInternalServerError,
			body:       `{"message":"internal error"}`,
			invoke: func(s *Session) error {
				_, err := s.GetRDBMSSecureTransport("mig01", "db-01", "dbadmin", "secret")
				return err
			},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(tc.statusCode)
				_, _ = w.Write([]byte(tc.body))
			})

			err := tc.invoke(cli.NewSession())
			if err == nil {
				t.Fatalf("expected error, got nil")
			}

			var apiErr *APIError
			if !errors.As(err, &apiErr) {
				t.Fatalf("expected *APIError, got %T", err)
			}
			if apiErr.StatusCode != tc.statusCode {
				t.Errorf("got StatusCode %d, want %d", apiErr.StatusCode, tc.statusCode)
			}
			if apiErr.Body != tc.body {
				t.Errorf("got Body %q, want %q", apiErr.Body, tc.body)
			}
			if !strings.Contains(err.Error(), "API Error:") {
				t.Errorf("expected error to contain %q, got %q", "API Error:", err.Error())
			}
			if !strings.Contains(err.Error(), tc.body) {
				t.Errorf("expected error to contain %q, got %q", tc.body, err.Error())
			}
		})
	}

	t.Run("429 Too Many Requests still returns ratelimit.ErrLimited", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusTooManyRequests)
		})

		_, err := cli.NewSession().GetRDBMSSecureTransport("mig01", "db-01", "dbadmin", "secret")
		if err == nil {
			t.Fatalf("expected error, got nil")
		}
		var limitedErr *ratelimit.ErrLimited
		if !errors.As(err, &limitedErr) {
			t.Errorf("expected *ratelimit.ErrLimited, got %v", err)
		}
	})
}
