package migration_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"sync"
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	storagemodel "github.com/cloud-barista/cm-beetle/imdl/storage-model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
	"github.com/cloud-barista/cm-beetle/pkg/core/migration"
)

func withMockTumblebug(t *testing.T, handler http.HandlerFunc) {
	t.Helper()
	srv := httptest.NewServer(handler)
	restore := tbclient.SetClient(tbclient.NewClient(tbclient.ApiConfig{
		RestUrl:       srv.URL,
		Username:      "default",
		Password:      "default",
		HttpTransport: http.DefaultTransport,
	}))
	t.Cleanup(func() {
		restore()
		srv.Close()
	})
}

func TestCreateObjectStorage_IndependentBucketsAndSupportLookup(t *testing.T) {
	t.Run("Creates all buckets, normalizes uppercase CSP, and isolates versioning and CORS sessions", func(t *testing.T) {
		var mu sync.Mutex
		var supportProviders []string
		var versioningBodies []string
		var corsBodies []string

		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			switch {
			case r.Method == http.MethodGet && r.URL.Path == "/connConfig/aws-ap-northeast-2":
				_ = json.NewEncoder(w).Encode(tbmodel.ConnConfig{ConfigName: "aws-ap-northeast-2"})
			case r.Method == http.MethodPut && r.URL.Path == "/ns/mig01/resources/objectStorage":
				var req tbmodel.ObjectStorageCreateRequest
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					t.Fatalf("Decode ObjectStorageCreateRequest failed: %v", err)
				}
				_ = json.NewEncoder(w).Encode(tbmodel.ObjectStorageInfo{
					Id:              req.BucketName,
					Name:            req.BucketName,
					CspResourceName: "uid-" + req.BucketName,
					ConnectionName:  req.ConnectionName,
					Status:          "Available",
				})
			case r.Method == http.MethodGet && r.URL.Path == "/objectStorage/support":
				mu.Lock()
				supportProviders = append(supportProviders, r.URL.Query().Get("providerName"))
				mu.Unlock()
				_ = json.NewEncoder(w).Encode(tbmodel.ObjectStorageSupportResponse{
					Supports: map[string]tbmodel.ObjectStorageFeatureSupport{
						"aws": {Versioning: true, Cors: true},
					},
				})
			case r.Method == http.MethodPut && strings.HasSuffix(r.URL.Path, "/versioning"):
				var raw map[string]any
				if err := json.NewDecoder(r.Body).Decode(&raw); err != nil {
					t.Fatalf("Decode versioning body failed: %v", err)
				}
				b, _ := json.Marshal(raw)
				mu.Lock()
				versioningBodies = append(versioningBodies, string(b))
				mu.Unlock()
				w.WriteHeader(http.StatusOK)
			case r.Method == http.MethodPut && strings.HasSuffix(r.URL.Path, "/cors"):
				var raw map[string]any
				if err := json.NewDecoder(r.Body).Decode(&raw); err != nil {
					t.Fatalf("Decode cors body failed: %v", err)
				}
				b, _ := json.Marshal(raw)
				mu.Lock()
				corsBodies = append(corsBodies, string(b))
				mu.Unlock()
				w.WriteHeader(http.StatusOK)
			default:
				w.WriteHeader(http.StatusNotFound)
			}
		})

		req := storagemodel.RecommendedObjectStorage{
			Status:      "recommended",
			TargetCloud: storagemodel.CloudProperty{Csp: "AWS", Region: "ap-northeast-2"},
			TargetObjectStorages: []storagemodel.TargetObjectStorage{
				{
					SourceBucketName: "src-1",
					BucketName:       "os-01",
					BucketSpecProperty: storagemodel.BucketSpecProperty{
						VersioningEnabled: true,
						CORSEnabled:       true,
						CORSRule: []storagemodel.CORSRule{
							{AllowedOrigin: []string{"*"}, AllowedMethod: []string{"GET"}},
						},
					},
				},
				{
					SourceBucketName: "src-2",
					BucketName:       "os-02",
					BucketSpecProperty: storagemodel.BucketSpecProperty{
						VersioningEnabled: true,
					},
				},
			},
		}

		res, err := migration.CreateObjectStorage(context.Background(), "mig01", req, "dev")
		if err != nil {
			t.Fatalf("CreateObjectStorage failed: %v", err)
		}
		if res.Status != "created" {
			t.Errorf("got Status %q, want %q", res.Status, "created")
		}
		if len(res.Warnings) != 0 {
			t.Errorf("expected no warnings, got %v", res.Warnings)
		}
		if len(res.ObjectStorage) != 2 {
			t.Fatalf("got %d ObjectStorage entries, want 2", len(res.ObjectStorage))
		}
		if res.ObjectStorage[0].Id != "dev-os-01" {
			t.Errorf("got ObjectStorage[0].Id %q, want %q", res.ObjectStorage[0].Id, "dev-os-01")
		}
		if res.ObjectStorage[1].Id != "dev-os-02" {
			t.Errorf("got ObjectStorage[1].Id %q, want %q", res.ObjectStorage[1].Id, "dev-os-02")
		}
		if !reflect.DeepEqual(supportProviders, []string{"aws"}) {
			t.Errorf("got supportProviders=%v, want %v", supportProviders, []string{"aws"})
		}
		if len(versioningBodies) != 2 {
			t.Errorf("got %d versioningBodies, want 2", len(versioningBodies))
		}
		if len(corsBodies) != 1 {
			t.Errorf("got %d corsBodies, want 1", len(corsBodies))
		}
	})

	t.Run("Returns partial status when one bucket collides and target CSP lacks CORS support", func(t *testing.T) {
		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			switch {
			case r.Method == http.MethodGet && r.URL.Path == "/connConfig/ncp-kr":
				_ = json.NewEncoder(w).Encode(tbmodel.ConnConfig{ConfigName: "ncp-kr"})
			case r.Method == http.MethodPut && r.URL.Path == "/ns/mig01/resources/objectStorage":
				var req tbmodel.ObjectStorageCreateRequest
				if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
					t.Fatalf("Decode ObjectStorageCreateRequest failed: %v", err)
				}
				if req.BucketName == "os-01" {
					w.WriteHeader(http.StatusConflict)
					_, _ = w.Write([]byte(`{"message":"already exists"}`))
					return
				}
				_ = json.NewEncoder(w).Encode(tbmodel.ObjectStorageInfo{
					Id:   req.BucketName,
					Name: req.BucketName,
				})
			case r.Method == http.MethodGet && r.URL.Path == "/objectStorage/support":
				_ = json.NewEncoder(w).Encode(tbmodel.ObjectStorageSupportResponse{
					Supports: map[string]tbmodel.ObjectStorageFeatureSupport{
						"ncp": {Versioning: true, Cors: false},
					},
				})
			default:
				w.WriteHeader(http.StatusNotFound)
			}
		})

		req := storagemodel.RecommendedObjectStorage{
			TargetCloud: storagemodel.CloudProperty{Csp: "NCP", Region: "kr"},
			TargetObjectStorages: []storagemodel.TargetObjectStorage{
				{SourceBucketName: "src-1", BucketName: "os-01"},
				{
					SourceBucketName: "src-2",
					BucketName:       "os-02",
					BucketSpecProperty: storagemodel.BucketSpecProperty{
						CORSEnabled: true,
						CORSRule: []storagemodel.CORSRule{
							{AllowedOrigin: []string{"*"}, AllowedMethod: []string{"GET"}},
						},
					},
				},
			},
		}

		res, err := migration.CreateObjectStorage(context.Background(), "mig01", req, "")
		if err != nil {
			t.Fatalf("CreateObjectStorage partial failed: %v", err)
		}
		if res.Status != "partial" {
			t.Errorf("got Status %q, want %q", res.Status, "partial")
		}
		if len(res.ObjectStorage) != 1 {
			t.Fatalf("got %d ObjectStorage entries, want 1", len(res.ObjectStorage))
		}
		if res.ObjectStorage[0].Id != "os-02" {
			t.Errorf("got ObjectStorage[0].Id %q, want %q", res.ObjectStorage[0].Id, "os-02")
		}
		if len(res.Warnings) != 2 {
			t.Errorf("got %d warnings, want 2", len(res.Warnings))
		}
	})

	t.Run("Returns error preserving 409 status when all buckets fail", func(t *testing.T) {
		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			switch {
			case r.Method == http.MethodGet && r.URL.Path == "/connConfig/aws-ap-northeast-2":
				_ = json.NewEncoder(w).Encode(tbmodel.ConnConfig{ConfigName: "aws-ap-northeast-2"})
			case r.Method == http.MethodPut && r.URL.Path == "/ns/mig01/resources/objectStorage":
				w.WriteHeader(http.StatusConflict)
				_, _ = w.Write([]byte(`{"message":"ObjectStorage os-01 already exists"}`))
			default:
				w.WriteHeader(http.StatusNotFound)
			}
		})

		req := storagemodel.RecommendedObjectStorage{
			TargetCloud: storagemodel.CloudProperty{Csp: "aws", Region: "ap-northeast-2"},
			TargetObjectStorages: []storagemodel.TargetObjectStorage{
				{SourceBucketName: "src-1", BucketName: "os-01"},
			},
		}

		res, err := migration.CreateObjectStorage(context.Background(), "mig01", req, "")
		if err == nil {
			t.Fatalf("expected error when all buckets fail")
		}
		if res.Status != "failed" {
			t.Errorf("got Status %q, want %q", res.Status, "failed")
		}
		if !strings.Contains(err.Error(), "409") {
			t.Errorf("got error %q, want substring %q", err.Error(), "409")
		}
	})
}

func TestDeleteObjectStorage_NotFoundSemantics(t *testing.T) {
	t.Run("Standard and force delete treat 404 as idempotent success", func(t *testing.T) {
		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"message":"not found"}`))
		})

		if err := migration.DeleteObjectStorage(context.Background(), "mig01", "os-01", ""); err != nil {
			t.Fatalf("DeleteObjectStorage standard failed: %v", err)
		}
		if err := migration.DeleteObjectStorage(context.Background(), "mig01", "os-01", "force"); err != nil {
			t.Fatalf("DeleteObjectStorage force failed: %v", err)
		}
	})

	t.Run("Empty option propagates 404 error when bucket does not exist", func(t *testing.T) {
		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"message":"object storage not found"}`))
		})

		err := migration.DeleteObjectStorage(context.Background(), "mig01", "os-01", "empty")
		if err == nil {
			t.Fatalf("expected 404 error for empty option")
		}
		if !strings.Contains(err.Error(), "404") {
			t.Errorf("got error %q, want substring %q", err.Error(), "404")
		}
	})

	t.Run("500 error on bucket containing 404 in its ID is not swallowed", func(t *testing.T) {
		withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(`{"message":"internal failure on bucket os-404"}`))
		})

		err := migration.DeleteObjectStorage(context.Background(), "mig01", "os-404", "")
		if err == nil {
			t.Fatalf("expected 500 error")
		}
		if !strings.Contains(err.Error(), "500") {
			t.Errorf("got error %q, want substring %q", err.Error(), "500")
		}
	})
}
