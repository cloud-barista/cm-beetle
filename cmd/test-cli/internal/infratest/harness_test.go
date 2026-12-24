package infratest

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/go-resty/resty/v2"
)

func TestExtractErrorDetailsAndPopulateErrorInfo(t *testing.T) {
	msg, details := ExtractErrorDetails(nil, 502)
	if msg != "HTTP 502 error" || details != "HTTP 502" {
		t.Fatalf("nil err 502 = (%q, %q)", msg, details)
	}

	jsonErr := errors.New(`request failed: {"message":"bad spec","details":"cpu too low"}`)
	msg, details = ExtractErrorDetails(jsonErr, 400)
	if msg != "bad spec" || details != "HTTP 400: cpu too low" {
		t.Fatalf("json err = (%q, %q)", msg, details)
	}

	var res TestResults
	PopulateErrorInfo(&res, jsonErr, 400, "http://example/api", map[string]string{"k": "v"})
	if res.Success || res.StatusCode != 400 || res.ErrorMessage != "bad spec" {
		t.Fatalf("unexpected populated result: %+v", res)
	}
	respMap, ok := res.Response.(map[string]any)
	if !ok || respMap["message"] != "bad spec" {
		t.Fatalf("unexpected populated response map: %+v", res.Response)
	}
}

func TestMaskSensitiveInfo(t *testing.T) {
	in := "/subscriptions/12345678-1234-1234-1234-1234567890ab/rg projects/my-gcp-proj/zones/a projects/compute/ user@example.com"
	got := MaskSensitiveInfo(in)
	if strings.Contains(got, "12345678-1234") || strings.Contains(got, "my-gcp-proj") || strings.Contains(got, "user@example.com") {
		t.Fatalf("sensitive data not masked: %q", got)
	}
	if !strings.Contains(got, "projects/compute/") {
		t.Fatalf("non-sensitive projects/compute/ was unexpectedly masked: %q", got)
	}
}

func TestConvertMapTo(t *testing.T) {
	type sample struct {
		Name string `json:"name"`
	}

	wrapped := map[string]any{"success": true, "data": map[string]any{"name": "ok"}}
	got, err := ConvertMapTo[sample](wrapped)
	if err != nil || got.Name != "ok" {
		t.Fatalf("ConvertMapTo wrapped = (%+v, %v), want Name=ok", got, err)
	}
}

func TestLoadConfigAndAuthConfig(t *testing.T) {
	dir := t.TempDir()
	cfgPath := filepath.Join(dir, "test-config.yaml")
	yamlContent := "beetle:\n  endpoint: http://localhost:8056\n  namespaceId: mig01\ntest:\n  cases:\n    - name: aws-test\n      csp: aws\n      region: ap-northeast-2\n      execute: true\n"
	if err := os.WriteFile(cfgPath, []byte(yamlContent), 0600); err != nil {
		t.Fatalf("WriteFile cfg failed: %v", err)
	}

	cfg, err := LoadConfig(cfgPath)
	if err != nil || cfg.Beetle.NamespaceID != "mig01" || len(cfg.Test.Cases) != 1 {
		t.Fatalf("LoadConfig = (%+v, %v)", cfg, err)
	}

	// Missing auth config file returns empty AuthConfig without error.
	emptyAuth, err := LoadAuthConfig(filepath.Join(dir, "missing.json"))
	if err != nil || emptyAuth.BeetleApiUsername != "" {
		t.Fatalf("LoadAuthConfig missing = (%+v, %v)", emptyAuth, err)
	}

	authPath := filepath.Join(dir, "auth.json")
	if err := os.WriteFile(authPath, []byte(`{"beetleApiUsername":"default"}`), 0600); err != nil {
		t.Fatalf("WriteFile auth failed: %v", err)
	}
	auth, err := LoadAuthConfig(authPath)
	if err != nil || auth.BeetleApiUsername != "default" {
		t.Fatalf("LoadAuthConfig = (%+v, %v)", auth, err)
	}
}

func TestCheckBeetleReadiness(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/beetle/readyz" {
			_, _ = w.Write([]byte(`{"message":"CM-Beetle is ready"}`))
			return
		}
		http.NotFound(w, r)
	}))
	defer srv.Close()

	client := resty.New().SetLogger(RestyNoopLogger{})
	if err := CheckBeetleReadiness(client, srv.URL); err != nil {
		t.Fatalf("CheckBeetleReadiness ready error = %v", err)
	}

	notReadySrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"message":"CM-Beetle is NOT ready"}`))
	}))
	defer notReadySrv.Close()

	if err := CheckBeetleReadiness(client, notReadySrv.URL); err == nil {
		t.Fatalf("expected error for NOT ready response")
	}
}

func TestFormatServiceVersion(t *testing.T) {
	if got := FormatServiceVersion("unknown"); got != "unknown" {
		t.Fatalf("FormatServiceVersion(unknown) = %q", got)
	}
	if got := FormatServiceVersion("0.6.8"); got != "v0.6.8" {
		t.Fatalf("FormatServiceVersion(0.6.8) = %q", got)
	}
}
