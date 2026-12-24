package tbclient

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/cloud-barista/cm-beetle/pkg/ratelimit"
)

func newLoopbackTestClient(t *testing.T, handler http.HandlerFunc) *TumblebugClient {
	t.Helper()
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)

	cli := NewClient(ApiConfig{
		RestUrl:       srv.URL,
		Username:      "default",
		Password:      "default",
		HttpTransport: http.DefaultTransport,
	})
	cli.restyClient.SetRetryCount(0)
	return cli
}

func TestExistObjectStorage_StatusHandling(t *testing.T) {
	t.Run("200 OK returns true without error", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodHead {
				t.Errorf("got method %q, want %q", r.Method, http.MethodHead)
			}
			if r.URL.Path != "/ns/mig01/resources/objectStorage/os-01" {
				t.Errorf("got path %q, want %q", r.URL.Path, "/ns/mig01/resources/objectStorage/os-01")
			}
			w.WriteHeader(http.StatusOK)
		})

		exists, err := cli.NewSession().ExistObjectStorage("mig01", "os-01")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if !exists {
			t.Errorf("expected exists to be true")
		}
	})

	t.Run("404 Not Found returns false without error", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusNotFound)
		})

		exists, err := cli.NewSession().ExistObjectStorage("mig01", "missing-os")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if exists {
			t.Errorf("expected exists to be false")
		}
	})

	t.Run("429 Too Many Requests returns ratelimit.ErrLimited", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusTooManyRequests)
		})

		exists, err := cli.NewSession().ExistObjectStorage("mig01", "os-01")
		if err == nil {
			t.Fatalf("expected error, got nil")
		}
		if exists {
			t.Errorf("expected exists to be false")
		}
		var limitedErr *ratelimit.ErrLimited
		if !errors.As(err, &limitedErr) {
			t.Errorf("expected *ratelimit.ErrLimited, got %v", err)
		}
	})

	t.Run("500 Internal Server Error returns explicit error instead of false", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusInternalServerError)
		})

		exists, err := cli.NewSession().ExistObjectStorage("mig01", "os-01")
		if err == nil {
			t.Fatalf("expected error, got nil")
		}
		if exists {
			t.Errorf("expected exists to be false")
		}
		if !strings.Contains(err.Error(), "500") {
			t.Errorf("expected error to contain %q, got %q", "500", err.Error())
		}
	})
}

func TestGetAndDeleteStorageObject_HeadersAndPathEncoding(t *testing.T) {
	t.Run("GetStorageObject normalizes nested and pre-encoded objectKey and parses headers", func(t *testing.T) {
		var capturedEscapedPaths []string
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodHead {
				t.Errorf("got method %q, want %q", r.Method, http.MethodHead)
			}
			capturedEscapedPaths = append(capturedEscapedPaths, r.URL.EscapedPath())
			w.Header().Set("ETag", "\"abc123\"")
			w.Header().Set("Last-Modified", "Wed, 11 Nov 2026 02:00:00 GMT")
			w.Header().Set("Content-Length", "4096")
			w.Header().Set("x-amz-storage-class", "STANDARD")
			w.WriteHeader(http.StatusOK)
		})

		obj1, err := cli.NewSession().GetStorageObject("mig01", "os-01", "folder/sub/file.txt")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if obj1.Key != "folder/sub/file.txt" {
			t.Errorf("got Key %q, want %q", obj1.Key, "folder/sub/file.txt")
		}
		if obj1.Size != int64(4096) {
			t.Errorf("got Size %d, want 4096", obj1.Size)
		}
		if obj1.ETag != "\"abc123\"" {
			t.Errorf("got ETag %q, want %q", obj1.ETag, "\"abc123\"")
		}
		if obj1.LastModified != "Wed, 11 Nov 2026 02:00:00 GMT" {
			t.Errorf("got LastModified %q, want %q", obj1.LastModified, "Wed, 11 Nov 2026 02:00:00 GMT")
		}
		if obj1.StorageClass != "STANDARD" {
			t.Errorf("got StorageClass %q, want %q", obj1.StorageClass, "STANDARD")
		}

		obj2, err := cli.NewSession().GetStorageObject("mig01", "os-01", "folder%2Fsub%2Ffile.txt")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if obj2.Key != "folder/sub/file.txt" {
			t.Errorf("got Key %q, want %q", obj2.Key, "folder/sub/file.txt")
		}

		// Verify traversal-like keys stay encoded inside the single objectKey segment.
		_, err = cli.NewSession().GetStorageObject("mig01", "os-01", "../../etc/passwd")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}

		if len(capturedEscapedPaths) != 3 {
			t.Fatalf("got len(capturedEscapedPaths) = %d, want 3", len(capturedEscapedPaths))
		}
		if capturedEscapedPaths[0] != "/ns/mig01/resources/objectStorage/os-01/object/folder%2Fsub%2Ffile.txt" {
			t.Errorf("got path[0] %q, want %q", capturedEscapedPaths[0], "/ns/mig01/resources/objectStorage/os-01/object/folder%2Fsub%2Ffile.txt")
		}
		if capturedEscapedPaths[1] != "/ns/mig01/resources/objectStorage/os-01/object/folder%2Fsub%2Ffile.txt" {
			t.Errorf("got path[1] %q, want %q", capturedEscapedPaths[1], "/ns/mig01/resources/objectStorage/os-01/object/folder%2Fsub%2Ffile.txt")
		}
		if capturedEscapedPaths[2] != "/ns/mig01/resources/objectStorage/os-01/object/..%2F..%2Fetc%2Fpasswd" {
			t.Errorf("got path[2] %q, want %q", capturedEscapedPaths[2], "/ns/mig01/resources/objectStorage/os-01/object/..%2F..%2Fetc%2Fpasswd")
		}
	})

	t.Run("GetStorageObject sets Size to -1 when upstream omits Content-Length", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("ETag", "\"etag-only\"")
			w.WriteHeader(http.StatusOK)
		})

		obj, err := cli.NewSession().GetStorageObject("mig01", "os-01", "readme.md")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if obj.Size != int64(-1) {
			t.Errorf("got Size %d, want -1", obj.Size)
		}
	})

	t.Run("DeleteStorageObject encodes slash in objectKey as single segment", func(t *testing.T) {
		var escapedPath string
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodDelete {
				t.Errorf("got method %q, want %q", r.Method, http.MethodDelete)
			}
			escapedPath = r.URL.EscapedPath()
			w.WriteHeader(http.StatusNoContent)
		})

		err := cli.NewSession().DeleteStorageObject("mig01", "os-01", "logs/2026/app.log")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if escapedPath != "/ns/mig01/resources/objectStorage/os-01/object/logs%2F2026%2Fapp.log" {
			t.Errorf("got escapedPath %q, want %q", escapedPath, "/ns/mig01/resources/objectStorage/os-01/object/logs%2F2026%2Fapp.log")
		}
	})
}
