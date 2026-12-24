package controller

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	storagemodel "github.com/cloud-barista/cm-beetle/imdl/storage-model"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
	"github.com/cloud-barista/cm-beetle/pkg/core/migration"
	"github.com/labstack/echo/v4"
)

func setupMockTumblebugForController(t *testing.T, handler http.HandlerFunc) {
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

func TestDeleteObjectStorageController_OptionAllowListAndStatuses(t *testing.T) {
	e := echo.New()

	t.Run("Rejects removed reconcile option and unknown option with 400", func(t *testing.T) {
		for _, badOpt := range []string{"reconcile", "drop", "true"} {
			req := httptest.NewRequest(http.MethodDelete, "/beetle/migration/middleware/ns/mig01/objectStorage/os-01?option="+badOpt, nil)
			rec := httptest.NewRecorder()
			c := e.NewContext(req, rec)
			c.SetParamNames("nsId", "osId")
			c.SetParamValues("mig01", "os-01")

			if err := DeleteObjectStorage(c); err != nil {
				t.Fatalf("DeleteObjectStorage() error = %v", err)
			}
			if rec.Code != http.StatusBadRequest {
				t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusBadRequest)
			}
		}
	})

	t.Run("Rejects invalid option even when Prefer respond-async header is set", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/beetle/migration/middleware/ns/mig01/objectStorage/os-01?option=reconcile", nil)
		req.Header.Set("Prefer", "respond-async")
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)
		c.SetParamNames("nsId", "osId")
		c.SetParamValues("mig01", "os-01")

		if err := DeleteObjectStorage(c); err != nil {
			t.Fatalf("DeleteObjectStorage() error = %v", err)
		}
		if rec.Code != http.StatusBadRequest {
			t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusBadRequest)
		}
	})

	t.Run("Returns 404 when option=empty targets a non-existent bucket", func(t *testing.T) {
		setupMockTumblebugForController(t, func(w http.ResponseWriter, r *http.Request) {
			if got := r.URL.Query().Get("option"); got != "empty" {
				t.Errorf("query option = %q, want %q", got, "empty")
			}
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"message":"object storage os-01 not found"}`))
		})

		req := httptest.NewRequest(http.MethodDelete, "/beetle/migration/middleware/ns/mig01/objectStorage/os-01?option=empty", nil)
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)
		c.SetParamNames("nsId", "osId")
		c.SetParamValues("mig01", "os-01")

		if err := DeleteObjectStorage(c); err != nil {
			t.Fatalf("DeleteObjectStorage() error = %v", err)
		}
		if rec.Code != http.StatusNotFound {
			t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusNotFound)
		}
	})

	t.Run("Returns 409 when standard delete fails because bucket is not empty", func(t *testing.T) {
		setupMockTumblebugForController(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(`{"message":"BucketNotEmpty: The bucket you tried to delete is not empty"}`))
		})

		req := httptest.NewRequest(http.MethodDelete, "/beetle/migration/middleware/ns/mig01/objectStorage/os-01", nil)
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)
		c.SetParamNames("nsId", "osId")
		c.SetParamValues("mig01", "os-01")

		if err := DeleteObjectStorage(c); err != nil {
			t.Fatalf("DeleteObjectStorage() error = %v", err)
		}
		if rec.Code != http.StatusConflict {
			t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusConflict)
		}
	})
}

func TestMigrateObjectStorageController_CreatedBodyAndConflict(t *testing.T) {
	e := echo.New()

	t.Run("Returns 201 Created with MigratedObjectStorageResult JSON body", func(t *testing.T) {
		setupMockTumblebugForController(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			switch {
			case r.Method == http.MethodGet && r.URL.Path == "/connConfig/aws-ap-northeast-2":
				_ = json.NewEncoder(w).Encode(tbmodel.ConnConfig{ConfigName: "aws-ap-northeast-2"})
			case r.Method == http.MethodPut && r.URL.Path == "/ns/mig01/resources/objectStorage":
				var createReq tbmodel.ObjectStorageCreateRequest
				if err := json.NewDecoder(r.Body).Decode(&createReq); err != nil {
					t.Errorf("json.Decode() error = %v", err)
					w.WriteHeader(http.StatusBadRequest)
					return
				}
				_ = json.NewEncoder(w).Encode(tbmodel.ObjectStorageInfo{
					Id:              createReq.BucketName,
					Name:            createReq.BucketName,
					CspResourceName: "csp-" + createReq.BucketName,
					ConnectionName:  createReq.ConnectionName,
					Status:          "Available",
				})
			default:
				w.WriteHeader(http.StatusNotFound)
			}
		})

		body := `{
			"status": "recommended",
			"targetCloud": {"csp": "aws", "region": "ap-northeast-2"},
			"targetObjectStorages": [
				{"sourceBucketName": "src-01", "bucketName": "os-01", "versioningEnabled": false, "corsEnabled": false}
			]
		}`
		req := httptest.NewRequest(http.MethodPost, "/beetle/migration/middleware/ns/mig01/objectStorage?nameSeed=test", bytes.NewBufferString(body))
		req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)
		c.SetParamNames("nsId")
		c.SetParamValues("mig01")

		if err := MigrateObjectStorage(c); err != nil {
			t.Fatalf("MigrateObjectStorage() error = %v", err)
		}
		if rec.Code != http.StatusCreated {
			t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusCreated)
		}

		var resp model.ApiResponse[migration.MigratedObjectStorageResult]
		if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
			t.Fatalf("json.Unmarshal() error = %v", err)
		}
		if !resp.Success {
			t.Errorf("resp.Success = false, want true")
		}
		if resp.Data.Status != "created" {
			t.Errorf("Status = %q, want %q", resp.Data.Status, "created")
		}
		if len(resp.Data.ObjectStorage) != 1 {
			t.Fatalf("len(ObjectStorage) = %d, want 1", len(resp.Data.ObjectStorage))
		}
		if resp.Data.ObjectStorage[0].Id != "test-os-01" {
			t.Errorf("ObjectStorage[0].Id = %q, want %q", resp.Data.ObjectStorage[0].Id, "test-os-01")
		}
	})

	t.Run("Returns 409 Conflict when all target buckets collide", func(t *testing.T) {
		setupMockTumblebugForController(t, func(w http.ResponseWriter, r *http.Request) {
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

		body := `{
			"targetCloud": {"csp": "aws", "region": "ap-northeast-2"},
			"targetObjectStorages": [
				{"sourceBucketName": "src-01", "bucketName": "os-01"}
			]
		}`
		req := httptest.NewRequest(http.MethodPost, "/beetle/migration/middleware/ns/mig01/objectStorage", bytes.NewBufferString(body))
		req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)
		c.SetParamNames("nsId")
		c.SetParamValues("mig01")

		if err := MigrateObjectStorage(c); err != nil {
			t.Fatalf("MigrateObjectStorage() error = %v", err)
		}
		if rec.Code != http.StatusConflict {
			t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusConflict)
		}
	})
}

func TestGetStorageObjectController_HeadResponseHeaders(t *testing.T) {
	e := echo.New()

	t.Run("Sets ETag, Last-Modified, Content-Length, and X-Storage-Class headers with empty body", func(t *testing.T) {
		setupMockTumblebugForController(t, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodHead {
				t.Errorf("r.Method = %q, want %q", r.Method, http.MethodHead)
			}
			if got := r.URL.EscapedPath(); got != "/ns/mig01/resources/objectStorage/os-01/object/folder%2Freport.pdf" {
				t.Errorf("EscapedPath = %q, want %q", got, "/ns/mig01/resources/objectStorage/os-01/object/folder%2Freport.pdf")
			}
			w.Header().Set("ETag", "\"etag-789\"")
			w.Header().Set("Last-Modified", "Wed, 11 Nov 2026 03:00:00 GMT")
			w.Header().Set("Content-Length", "8192")
			w.Header().Set("x-amz-storage-class", "STANDARD")
			w.WriteHeader(http.StatusOK)
		})

		req := httptest.NewRequest(http.MethodHead, "/beetle/migration/middleware/ns/mig01/objectStorage/os-01/object/folder%2Freport.pdf", nil)
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)
		c.SetParamNames("nsId", "osId", "objectKey")
		c.SetParamValues("mig01", "os-01", "folder%2Freport.pdf")

		if err := GetStorageObject(c); err != nil {
			t.Fatalf("GetStorageObject() error = %v", err)
		}
		if rec.Code != http.StatusOK {
			t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
		}
		if rec.Body.Len() != 0 {
			t.Errorf("rec.Body.Len() = %d, want 0", rec.Body.Len())
		}
		if got := rec.Header().Get("ETag"); got != "\"etag-789\"" {
			t.Errorf("ETag = %q, want %q", got, "\"etag-789\"")
		}
		if got := rec.Header().Get("Last-Modified"); got != "Wed, 11 Nov 2026 03:00:00 GMT" {
			t.Errorf("Last-Modified = %q, want %q", got, "Wed, 11 Nov 2026 03:00:00 GMT")
		}
		if got := rec.Header().Get("Content-Length"); got != "8192" {
			t.Errorf("Content-Length = %q, want %q", got, "8192")
		}
		if got := rec.Header().Get("X-Storage-Class"); got != "STANDARD" {
			t.Errorf("X-Storage-Class = %q, want %q", got, "STANDARD")
		}
	})

	t.Run("Omits Content-Length header when upstream does not provide it", func(t *testing.T) {
		setupMockTumblebugForController(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("ETag", "\"etag-legacy\"")
			w.WriteHeader(http.StatusOK)
		})

		req := httptest.NewRequest(http.MethodHead, "/beetle/migration/middleware/ns/mig01/objectStorage/os-01/object/file.txt", nil)
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)
		c.SetParamNames("nsId", "osId", "objectKey")
		c.SetParamValues("mig01", "os-01", "file.txt")

		if err := GetStorageObject(c); err != nil {
			t.Fatalf("GetStorageObject() error = %v", err)
		}
		if rec.Code != http.StatusOK {
			t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
		}
		if got := rec.Header().Get("Content-Length"); got != "" {
			t.Errorf("Content-Length = %q, want empty", got)
		}
	})
}

func TestTestClientHelper_NoFallbackAndRegionValidation(t *testing.T) {
	e := echo.New()

	t.Run("Resolves supported S3 endpoints", func(t *testing.T) {
		epAws, err := getS3EndpointForCsp("AWS", "ap-northeast-2")
		if err != nil {
			t.Fatalf("getS3EndpointForCsp(AWS) error = %v", err)
		}
		if epAws != "s3.ap-northeast-2.amazonaws.com" {
			t.Errorf("epAws = %q, want %q", epAws, "s3.ap-northeast-2.amazonaws.com")
		}

		epNcp, err := getS3EndpointForCsp("ncp", "kr")
		if err != nil {
			t.Fatalf("getS3EndpointForCsp(ncp) error = %v", err)
		}
		if epNcp != "kr.object.ncloudstorage.com" {
			t.Errorf("epNcp = %q, want %q", epNcp, "kr.object.ncloudstorage.com")
		}

		epIbm, err := getS3EndpointForCsp("ibm", "au-syd")
		if err != nil {
			t.Fatalf("getS3EndpointForCsp(ibm) error = %v", err)
		}
		if epIbm != "s3.au-syd.cloud-object-storage.appdomain.cloud" {
			t.Errorf("epIbm = %q, want %q", epIbm, "s3.au-syd.cloud-object-storage.appdomain.cloud")
		}
	})

	t.Run("Rejects unsupported CSP and malformed region without fallback", func(t *testing.T) {
		if _, err := getS3EndpointForCsp("azure", "koreacentral"); err == nil {
			t.Fatalf("getS3EndpointForCsp(azure) expected error, got nil")
		}

		if _, err := getS3EndpointForCsp("aws", "ap-northeast-2/evil"); err == nil {
			t.Fatalf("getS3EndpointForCsp(malformed) expected error, got nil")
		}

		scanBody := `{"csp":"azure","region":"koreacentral","accessKeyId":"k","secretAccessKey":"s"}`
		req := httptest.NewRequest(http.MethodPost, "/beetle/migration/middleware/objectStorage/scan", bytes.NewBufferString(scanBody))
		req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)

		if err := ScanObjectStorage(c); err != nil {
			t.Fatalf("ScanObjectStorage() error = %v", err)
		}
		if rec.Code != http.StatusBadRequest {
			t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusBadRequest)
		}
	})
}

func TestRecommendObjectStorageController_CaseInsensitiveSupport(t *testing.T) {
	e := echo.New()

	setupMockTumblebugForController(t, func(w http.ResponseWriter, r *http.Request) {
		if got := r.URL.Query().Get("providerName"); got != "ncp" {
			t.Errorf("providerName = %q, want %q", got, "ncp")
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(tbmodel.ObjectStorageSupportResponse{
			Supports: map[string]tbmodel.ObjectStorageFeatureSupport{
				"ncp": {Versioning: true, Cors: false},
			},
		})
	})

	body := `{
		"desiredCloud": {"csp": "aws", "region": "ap-northeast-2"},
		"sourceObjectStorages": [
			{
				"bucketName": "src-bucket",
				"versioningEnabled": true,
				"corsEnabled": true,
				"corsRule": [{"allowedOrigin": ["*"], "allowedMethod": ["GET"]}]
			}
		]
	}`
	req := httptest.NewRequest(http.MethodPost, "/beetle/recommendation/middleware/objectStorage?desiredCsp=NCP&desiredRegion=kr", bytes.NewBufferString(body))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	rec := httptest.NewRecorder()
	c := e.NewContext(req, rec)

	if err := RecommendObjectStorage(c); err != nil {
		t.Fatalf("RecommendObjectStorage() error = %v", err)
	}
	if rec.Code != http.StatusOK {
		t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
	}

	var resp model.ApiResponse[storagemodel.RecommendedObjectStorage]
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("json.Unmarshal() error = %v", err)
	}
	if resp.Data.Status != "partial" {
		t.Errorf("Status = %q, want %q", resp.Data.Status, "partial")
	}
	if resp.Data.TargetCloud.Csp != "ncp" {
		t.Errorf("TargetCloud.Csp = %q, want %q", resp.Data.TargetCloud.Csp, "ncp")
	}
	if resp.Data.TargetCloud.Region != "kr" {
		t.Errorf("TargetCloud.Region = %q, want %q", resp.Data.TargetCloud.Region, "kr")
	}
	if len(resp.Data.TargetObjectStorages) != 1 {
		t.Fatalf("len(TargetObjectStorages) = %d, want 1", len(resp.Data.TargetObjectStorages))
	}
	if resp.Data.TargetObjectStorages[0].CORSEnabled {
		t.Errorf("CORSEnabled = true, want false")
	}
	if len(resp.Data.Warnings) != 1 {
		t.Errorf("len(Warnings) = %d, want 1", len(resp.Data.Warnings))
	}
}
