package controller

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
	"github.com/cloud-barista/cm-beetle/pkg/core/recommendation"
	"github.com/labstack/echo/v4"
)

func TestRecommendK8sInfra_InvalidSourceInput_Returns400(t *testing.T) {
	// Verify core sentinel error directly.
	_, err := recommendation.RecommendK8sInfra(context.Background(), "aws", "ap-northeast-2", onpremmodel.OnpremInfra{})
	if !errors.Is(err, recommendation.ErrInvalidK8sSourceInput) {
		t.Fatalf("err = %v, want %v", err, recommendation.ErrInvalidK8sSourceInput)
	}

	_, err = recommendation.RecommendK8sInfra(context.Background(), "aws", "ap-northeast-2", onpremmodel.OnpremInfra{
		K8sCluster: &onpremmodel.K8sClusterProperty{Name: "k8s-1", Version: "1.29.3"},
		Nodes:      []onpremmodel.NodeProperty{{Hostname: "cp-1", Role: "control-plane"}},
	})
	if !errors.Is(err, recommendation.ErrInvalidK8sSourceInput) {
		t.Fatalf("err = %v, want %v", err, recommendation.ErrInvalidK8sSourceInput)
	}

	// Stub Tumblebug region lookup on 127.0.0.1 so controller reaches RecommendK8sInfra.
	tbSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"RegionName":"ap-northeast-2"}`))
	}))
	defer tbSrv.Close()
	tbclient.Init(tbclient.ApiConfig{RestUrl: tbSrv.URL, Username: "default", Password: "default"})

	e := echo.New()
	for _, body := range []string{
		`{"csp":"aws","region":"ap-northeast-2","onpremiseInfraModel":{"nodes":[{"hostname":"n1","role":"worker"}]}}`,
		`{"csp":"aws","region":"ap-northeast-2","onpremiseInfraModel":{"k8sCluster":{"name":"c1","version":"1.29.3"},"nodes":[{"hostname":"cp1","role":"control-plane"}]}}`,
	} {
		req := httptest.NewRequest(http.MethodPost, "/beetle/recommendation/k8sCluster", bytes.NewBufferString(body))
		req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
		rec := httptest.NewRecorder()
		if err := RecommendK8sInfra(e.NewContext(req, rec)); err != nil {
			t.Fatalf("RecommendK8sInfra() error = %v", err)
		}
		if rec.Code != http.StatusBadRequest {
			t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusBadRequest)
		}
	}
}
