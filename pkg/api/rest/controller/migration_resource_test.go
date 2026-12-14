package controller

import (
	"net/http"
	"net/http/httptest"
	"reflect"
	"sync/atomic"
	"testing"

	"github.com/cloud-barista/cm-beetle/pkg/api/rest/middlewares"
	"github.com/cloud-barista/cm-beetle/pkg/config"
	"github.com/labstack/echo/v4"
)

func TestTumblebugProxy_RewritesAuthAndCachesHandler(t *testing.T) {
	var hits atomic.Int32
	var lastPath, lastAuth string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		lastPath = r.URL.Path
		lastAuth = r.Header.Get("Authorization")
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"vnet":[]}`))
	}))
	defer srv.Close()

	prevTB := config.Tumblebug
	config.Tumblebug = config.TumblebugConfig{
		RestUrl: srv.URL,
		API: config.TumblebugApiConfig{
			Username: "tb-admin",
			Password: "tb-secret",
		},
	}
	t.Cleanup(func() {
		config.Tumblebug = prevTB
	})

	h1 := createTumblebugProxyHandler("/migration/ns/*/resources/vNet", "/ns/$1/resources/vNet")
	h2 := createTumblebugProxyHandler("/migration/ns/*/resources/vNet", "/ns/$1/resources/vNet")
	if p1, p2 := reflect.ValueOf(h1).Pointer(), reflect.ValueOf(h2).Pointer(); p1 != p2 {
		t.Errorf("expected proxy handler to be cached: got %v and %v", p1, p2)
	}

	e := echo.New()
	req := httptest.NewRequest(http.MethodGet, "/beetle/migration/ns/mig01/resources/vNet", nil)
	rec := httptest.NewRecorder()
	if err := ListMigratedVNets(e.NewContext(req, rec)); err != nil {
		t.Fatalf("ListMigratedVNets() error = %v", err)
	}
	if rec.Code != http.StatusOK {
		t.Fatalf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
	}
	if lastPath != "/ns/mig01/resources/vNet" {
		t.Errorf("lastPath = %q, want %q", lastPath, "/ns/mig01/resources/vNet")
	}
	if wantAuth := middlewares.BasicAuth("tb-admin", "tb-secret"); lastAuth != wantAuth {
		t.Errorf("lastAuth = %q, want %q", lastAuth, wantAuth)
	}

	req2 := httptest.NewRequest(http.MethodGet, "/beetle/migration/ns/mig02/resources/vNet", nil)
	rec2 := httptest.NewRecorder()
	if err := ListMigratedVNets(e.NewContext(req2, rec2)); err != nil {
		t.Fatalf("ListMigratedVNets() error = %v", err)
	}
	if rec2.Code != http.StatusOK {
		t.Fatalf("rec2.Code = %d, want %d", rec2.Code, http.StatusOK)
	}
	if lastPath != "/ns/mig02/resources/vNet" {
		t.Errorf("lastPath = %q, want %q", lastPath, "/ns/mig02/resources/vNet")
	}
	if gotHits := hits.Load(); gotHits != 2 {
		t.Errorf("hits = %d, want 2", gotHits)
	}
}
