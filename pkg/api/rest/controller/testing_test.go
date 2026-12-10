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
		"issues": [{"fingerprint": "fp-http-1", "subsystem": "cb-tumblebug", "category": "code-bug", "title": "404 spider node", "issueMarkdown": "# 5W1H\n203.0.113.10", "affectedCsps": ["aws"], "caseIds": ["c1"]}]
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
		"issues": [{"fingerprint": "fp-http-1", "subsystem": "cb-tumblebug", "category": "code-bug", "title": "404 spider node", "issueMarkdown": "# 5W1H Merged", "affectedCsps": ["gcp"], "caseIds": ["c2"]}]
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
	assert.Equal(t, "# 5W1H Merged", issuesResp.Data[0].IssueMarkdown)

	// 5. Invalid runId returns 400 Bad Request.
	badReq := httptest.NewRequest(http.MethodPost, "/beetle/testing/runs", bytes.NewBufferString(`{"run":{"tier":"dry-run","status":"completed"}}`))
	badReq.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	badRec := httptest.NewRecorder()
	require.NoError(t, RecordTestRun(e.NewContext(badReq, badRec)))
	assert.Equal(t, http.StatusBadRequest, badRec.Code)

	// 6. GET /beetle/testing/runs/:runId
	reqRunDetail := httptest.NewRequest(http.MethodGet, "/beetle/testing/runs/run-http-1", nil)
	recRunDetail := httptest.NewRecorder()
	cRunDetail := e.NewContext(reqRunDetail, recRunDetail)
	cRunDetail.SetParamNames("runId")
	cRunDetail.SetParamValues("run-http-1")
	require.NoError(t, GetTestRun(cRunDetail))
	assert.Equal(t, http.StatusOK, recRunDetail.Code)
	var runDetailResp model.ApiResponse[artifact.TestRunDetail]
	require.NoError(t, json.Unmarshal(recRunDetail.Body.Bytes(), &runDetailResp))
	assert.Equal(t, 1, runDetailResp.Data.Summary.Fail)

	// 7. GET /beetle/testing/issues/:fingerprint
	reqIssueDetail := httptest.NewRequest(http.MethodGet, "/beetle/testing/issues/fp-http-1", nil)
	recIssueDetail := httptest.NewRecorder()
	cIssueDetail := e.NewContext(reqIssueDetail, recIssueDetail)
	cIssueDetail.SetParamNames("fingerprint")
	cIssueDetail.SetParamValues("fp-http-1")
	require.NoError(t, GetTestIssue(cIssueDetail))
	assert.Equal(t, http.StatusOK, recIssueDetail.Code)
	var issueDetailResp model.ApiResponse[artifact.TestIssueDetail]
	require.NoError(t, json.Unmarshal(recIssueDetail.Body.Bytes(), &issueDetailResp))
	assert.Len(t, issueDetailResp.Data.Cases, 2)

	// 8. PATCH /beetle/testing/issues/:fingerprint (200, 400 invalid status, 404 not found)
	patchReq := httptest.NewRequest(http.MethodPatch, "/beetle/testing/issues/fp-http-1", bytes.NewBufferString(`{"triageStatus":"resolved","resolvedInVersion":"v0.6.8"}`))
	patchReq.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	patchRec := httptest.NewRecorder()
	cPatch := e.NewContext(patchReq, patchRec)
	cPatch.SetParamNames("fingerprint")
	cPatch.SetParamValues("fp-http-1")
	require.NoError(t, UpdateTestIssueTriage(cPatch))
	assert.Equal(t, http.StatusOK, patchRec.Code)

	badPatchReq := httptest.NewRequest(http.MethodPatch, "/beetle/testing/issues/fp-http-1", bytes.NewBufferString(`{"triageStatus":"bogus"}`))
	badPatchReq.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	badPatchRec := httptest.NewRecorder()
	cBadPatch := e.NewContext(badPatchReq, badPatchRec)
	cBadPatch.SetParamNames("fingerprint")
	cBadPatch.SetParamValues("fp-http-1")
	require.NoError(t, UpdateTestIssueTriage(cBadPatch))
	assert.Equal(t, http.StatusBadRequest, badPatchRec.Code)

	missingPatchReq := httptest.NewRequest(http.MethodPatch, "/beetle/testing/issues/fp-missing", bytes.NewBufferString(`{"triageStatus":"confirmed"}`))
	missingPatchReq.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	missingPatchRec := httptest.NewRecorder()
	cMissingPatch := e.NewContext(missingPatchReq, missingPatchRec)
	cMissingPatch.SetParamNames("fingerprint")
	cMissingPatch.SetParamValues("fp-missing")
	require.NoError(t, UpdateTestIssueTriage(cMissingPatch))
	assert.Equal(t, http.StatusNotFound, missingPatchRec.Code)
}
