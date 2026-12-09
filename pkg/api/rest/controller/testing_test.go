package controller

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
	"github.com/labstack/echo/v4"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestTestingController_RecordAndList(t *testing.T) {
	artifact.InitMemoryStore()
	e := echo.New()

	// 1. POST /beetle/testing/runs (AWS)
	body1 := `{
		"run": {"runId": "run-http-1", "tier": "dry-run", "modes": "vertical", "seed": 123, "status": "completed"},
		"cases": [{"caseId": "c1", "csp": "aws", "region": "ap-northeast-2", "diversityAxis": "vertical", "status": "fail", "errorMessage": "secret=mysecret123"}],
		"issues": [{"fingerprint": "fp-http-1", "subsystem": "cb-tumblebug", "category": "code-bug", "title": "404 spider node", "issueMarkdown": "# 6W\n203.0.113.10", "affectedCsps": ["aws"], "caseIds": ["c1"]}]
	}`
	req := httptest.NewRequest(http.MethodPost, "/beetle/testing/runs", bytes.NewBufferString(body1))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	rec := httptest.NewRecorder()
	require.NoError(t, RecordTestRun(e.NewContext(req, rec)))
	assert.Equal(t, http.StatusCreated, rec.Code)

	// 2. POST /beetle/testing/runs (GCP reoccurrence of same fingerprint)
	body2 := `{
		"run": {"runId": "run-http-2", "tier": "dry-run", "modes": "horizontal", "seed": 124, "status": "completed"},
		"cases": [{"caseId": "c2", "csp": "gcp", "region": "asia-northeast3", "diversityAxis": "horizontal", "status": "fail"}],
		"issues": [{"fingerprint": "fp-http-1", "subsystem": "cb-tumblebug", "category": "code-bug", "title": "404 spider node", "issueMarkdown": "# 6W Merged", "affectedCsps": ["gcp"], "caseIds": ["c2"]}]
	}`
	req2 := httptest.NewRequest(http.MethodPost, "/beetle/testing/runs", bytes.NewBufferString(body2))
	req2.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	rec2 := httptest.NewRecorder()
	require.NoError(t, RecordTestRun(e.NewContext(req2, rec2)))
	assert.Equal(t, http.StatusCreated, rec2.Code)

	// 3. GET /beetle/testing/runs
	reqRuns := httptest.NewRequest(http.MethodGet, "/beetle/testing/runs?tier=dry-run", nil)
	recRuns := httptest.NewRecorder()
	require.NoError(t, ListTestRuns(e.NewContext(reqRuns, recRuns)))
	assert.Equal(t, http.StatusOK, recRuns.Code)

	var runsResp model.ApiResponse[[]artifact.TestRun]
	require.NoError(t, json.Unmarshal(recRuns.Body.Bytes(), &runsResp))
	assert.Len(t, runsResp.Data, 2)

	// 4. GET /beetle/testing/issues?csp=gcp
	reqIssues := httptest.NewRequest(http.MethodGet, "/beetle/testing/issues?csp=gcp", nil)
	recIssues := httptest.NewRecorder()
	require.NoError(t, ListTestIssues(e.NewContext(reqIssues, recIssues)))
	assert.Equal(t, http.StatusOK, recIssues.Code)

	var issuesResp model.ApiResponse[[]artifact.TestIssue]
	require.NoError(t, json.Unmarshal(recIssues.Body.Bytes(), &issuesResp))
	require.Len(t, issuesResp.Data, 1)
	assert.Equal(t, 2, issuesResp.Data[0].OccurrenceCount)
	assert.Equal(t, []string{"aws", "gcp"}, issuesResp.Data[0].AffectedCSPs)
	assert.Equal(t, "# 6W Merged", issuesResp.Data[0].IssueMarkdown)
}
