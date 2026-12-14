package controller

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/labstack/echo/v4"
)

func TestRecommendationControllers_InvalidUtilizationReturns400(t *testing.T) {
	e := echo.New()

	invalidSingleBody := `{
		"desiredCspAndRegionPair": {"csp": "aws", "region": "ap-northeast-2"},
		"onpremiseInfraModel": {
			"nodes": [{
				"machineId": "m1",
				"cpu": {"cpus": 8, "threads": 1},
				"memory": {"totalSize": 16},
				"utilization": {"cpu": {"avg": 0.2, "p95": 0, "max": 0.5}}
			}]
		}
	}`
	invalidNlbBody := `{
		"desiredCsp": "aws",
		"desiredRegion": "ap-northeast-2",
		"sourceInfra": {
			"nodes": [{
				"machineId": "m1",
				"cpu": {"cpus": 8, "threads": 1},
				"memory": {"totalSize": 16},
				"utilization": {"cpu": {"p95": 1.5}}
			}],
			"nlbs": [{"software": "haproxy"}]
		}
	}`
	invalidMultiBody := `{
		"desiredCspAndRegionPairs": [
			{"csp": "aws", "region": "ap-northeast-2"},
			{"csp": "gcp", "region": "asia-northeast3"}
		],
		"sourceInfra": {
			"nodes": [{
				"machineId": "m1",
				"cpu": {"cpus": 8, "threads": 1},
				"memory": {"totalSize": 16},
				"utilization": {"memory": {"p95": 0}}
			}]
		}
	}`
	invalidMultiNlbBody := `{
		"desiredCspAndRegionPairs": [
			{"csp": "aws", "region": "ap-northeast-2"},
			{"csp": "gcp", "region": "asia-northeast3"}
		],
		"sourceInfra": {
			"nodes": [{
				"machineId": "m1",
				"cpu": {"cpus": 8, "threads": 1},
				"memory": {"totalSize": 16},
				"utilization": {"gpu": {"p95": -0.2}}
			}],
			"nlbs": [{"software": "haproxy"}]
		}
	}`

	cases := []struct {
		name    string
		path    string
		body    string
		handler echo.HandlerFunc
	}{
		{"infraWithDefaults", "/beetle/recommendation/infraWithDefaults", invalidSingleBody, RecommendInfraWithDefaults},
		{"infra", "/beetle/recommendation/infra", invalidSingleBody, RecommendInfraCandidates},
		{"infraWithNlb", "/beetle/recommendation/infraWithNlb", invalidNlbBody, RecommendInfraWithNlbCandidates},
		{"multiInfra", "/beetle/recommendation/multiInfra", invalidMultiBody, RecommendMultiInfraCandidates},
		{"multiInfraWithNlb", "/beetle/recommendation/multiInfraWithNlb", invalidMultiNlbBody, RecommendMultiInfraWithNlbCandidates},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, tc.path, strings.NewReader(tc.body))
			req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
			rec := httptest.NewRecorder()
			if err := tc.handler(e.NewContext(req, rec)); err != nil {
				t.Fatalf("handler() error = %v", err)
			}
			if rec.Code != http.StatusBadRequest {
				t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusBadRequest)
			}
			if !strings.Contains(rec.Body.String(), "invalid utilization") {
				t.Errorf("rec.Body = %q, want substring %q", rec.Body.String(), "invalid utilization")
			}
		})
	}
}
