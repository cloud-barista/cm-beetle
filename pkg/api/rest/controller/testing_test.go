package controller

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"

	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
	"github.com/labstack/echo/v4"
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
	if err := RecordTestRun(e.NewContext(req, rec)); err != nil {
		t.Fatalf("RecordTestRun() error = %v", err)
	}
	if rec.Code != http.StatusCreated {
		t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusCreated)
	}

	// 2. POST /beetle/testing/runs (GCP reoccurrence of same fingerprint)
	body2 := `{
		"run": {"runId": "run-http-2", "tier": "dry-run", "modes": "horizontal", "seed": 124, "status": "completed"},
		"cases": [{"caseId": "c2", "csp": "gcp", "region": "asia-northeast3", "diversityAxis": "horizontal", "status": "fail"}],
		"issues": [{"fingerprint": "fp-http-1", "subsystem": "cb-tumblebug", "category": "code-bug", "title": "404 spider node", "issueMarkdown": "# 5W1H Merged", "affectedCsps": ["gcp"], "caseIds": ["c2"]}]
	}`
	req2 := httptest.NewRequest(http.MethodPost, "/beetle/testing/runs", bytes.NewBufferString(body2))
	req2.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	rec2 := httptest.NewRecorder()
	if err := RecordTestRun(e.NewContext(req2, rec2)); err != nil {
		t.Fatalf("RecordTestRun() error = %v", err)
	}
	if rec2.Code != http.StatusCreated {
		t.Errorf("rec2.Code = %d, want %d", rec2.Code, http.StatusCreated)
	}

	// 3. GET /beetle/testing/runs
	reqRuns := httptest.NewRequest(http.MethodGet, "/beetle/testing/runs?tier=dry-run", nil)
	recRuns := httptest.NewRecorder()
	if err := ListTestRuns(e.NewContext(reqRuns, recRuns)); err != nil {
		t.Fatalf("ListTestRuns() error = %v", err)
	}
	if recRuns.Code != http.StatusOK {
		t.Errorf("recRuns.Code = %d, want %d", recRuns.Code, http.StatusOK)
	}

	var runsResp model.ApiResponse[[]artifact.TestRun]
	if err := json.Unmarshal(recRuns.Body.Bytes(), &runsResp); err != nil {
		t.Fatalf("json.Unmarshal() error = %v", err)
	}
	if len(runsResp.Data) != 2 {
		t.Errorf("len(runsResp.Data) = %d, want 2", len(runsResp.Data))
	}

	// 4. GET /beetle/testing/issues?csp=gcp
	reqIssues := httptest.NewRequest(http.MethodGet, "/beetle/testing/issues?csp=gcp", nil)
	recIssues := httptest.NewRecorder()
	if err := ListTestIssues(e.NewContext(reqIssues, recIssues)); err != nil {
		t.Fatalf("ListTestIssues() error = %v", err)
	}
	if recIssues.Code != http.StatusOK {
		t.Errorf("recIssues.Code = %d, want %d", recIssues.Code, http.StatusOK)
	}

	var issuesResp model.ApiResponse[[]artifact.TestIssue]
	if err := json.Unmarshal(recIssues.Body.Bytes(), &issuesResp); err != nil {
		t.Fatalf("json.Unmarshal() error = %v", err)
	}
	if len(issuesResp.Data) != 1 {
		t.Fatalf("len(issuesResp.Data) = %d, want 1", len(issuesResp.Data))
	}
	if issuesResp.Data[0].OccurrenceCount != 2 {
		t.Errorf("OccurrenceCount = %d, want 2", issuesResp.Data[0].OccurrenceCount)
	}
	if wantCSPs := []string{"aws", "gcp"}; !slices.Equal(issuesResp.Data[0].AffectedCSPs, wantCSPs) {
		t.Errorf("AffectedCSPs = %v, want %v", issuesResp.Data[0].AffectedCSPs, wantCSPs)
	}
	if issuesResp.Data[0].IssueMarkdown != "# 5W1H Merged" {
		t.Errorf("IssueMarkdown = %q, want %q", issuesResp.Data[0].IssueMarkdown, "# 5W1H Merged")
	}

	// 5. Invalid runId returns 400 Bad Request.
	badReq := httptest.NewRequest(http.MethodPost, "/beetle/testing/runs", bytes.NewBufferString(`{"run":{"tier":"dry-run","status":"completed"}}`))
	badReq.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	badRec := httptest.NewRecorder()
	if err := RecordTestRun(e.NewContext(badReq, badRec)); err != nil {
		t.Fatalf("RecordTestRun() error = %v", err)
	}
	if badRec.Code != http.StatusBadRequest {
		t.Errorf("badRec.Code = %d, want %d", badRec.Code, http.StatusBadRequest)
	}

	// 6. GET /beetle/testing/runs/:runId
	reqRunDetail := httptest.NewRequest(http.MethodGet, "/beetle/testing/runs/run-http-1", nil)
	recRunDetail := httptest.NewRecorder()
	cRunDetail := e.NewContext(reqRunDetail, recRunDetail)
	cRunDetail.SetParamNames("runId")
	cRunDetail.SetParamValues("run-http-1")
	if err := GetTestRun(cRunDetail); err != nil {
		t.Fatalf("GetTestRun() error = %v", err)
	}
	if recRunDetail.Code != http.StatusOK {
		t.Errorf("recRunDetail.Code = %d, want %d", recRunDetail.Code, http.StatusOK)
	}
	var runDetailResp model.ApiResponse[artifact.TestRunDetail]
	if err := json.Unmarshal(recRunDetail.Body.Bytes(), &runDetailResp); err != nil {
		t.Fatalf("json.Unmarshal() error = %v", err)
	}
	if runDetailResp.Data.Summary.Fail != 1 {
		t.Errorf("Summary.Fail = %d, want 1", runDetailResp.Data.Summary.Fail)
	}

	// 7. GET /beetle/testing/issues/:fingerprint
	reqIssueDetail := httptest.NewRequest(http.MethodGet, "/beetle/testing/issues/fp-http-1", nil)
	recIssueDetail := httptest.NewRecorder()
	cIssueDetail := e.NewContext(reqIssueDetail, recIssueDetail)
	cIssueDetail.SetParamNames("fingerprint")
	cIssueDetail.SetParamValues("fp-http-1")
	if err := GetTestIssue(cIssueDetail); err != nil {
		t.Fatalf("GetTestIssue() error = %v", err)
	}
	if recIssueDetail.Code != http.StatusOK {
		t.Errorf("recIssueDetail.Code = %d, want %d", recIssueDetail.Code, http.StatusOK)
	}
	var issueDetailResp model.ApiResponse[artifact.TestIssueDetail]
	if err := json.Unmarshal(recIssueDetail.Body.Bytes(), &issueDetailResp); err != nil {
		t.Fatalf("json.Unmarshal() error = %v", err)
	}
	if len(issueDetailResp.Data.Cases) != 2 {
		t.Errorf("len(issueDetailResp.Data.Cases) = %d, want 2", len(issueDetailResp.Data.Cases))
	}

	// 8. PATCH /beetle/testing/issues/:fingerprint (200, 400 invalid status, 404 not found)
	patchReq := httptest.NewRequest(http.MethodPatch, "/beetle/testing/issues/fp-http-1", bytes.NewBufferString(`{"triageStatus":"resolved","resolvedInVersion":"v0.6.8"}`))
	patchReq.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	patchRec := httptest.NewRecorder()
	cPatch := e.NewContext(patchReq, patchRec)
	cPatch.SetParamNames("fingerprint")
	cPatch.SetParamValues("fp-http-1")
	if err := UpdateTestIssueTriage(cPatch); err != nil {
		t.Fatalf("UpdateTestIssueTriage() error = %v", err)
	}
	if patchRec.Code != http.StatusOK {
		t.Errorf("patchRec.Code = %d, want %d", patchRec.Code, http.StatusOK)
	}

	badPatchReq := httptest.NewRequest(http.MethodPatch, "/beetle/testing/issues/fp-http-1", bytes.NewBufferString(`{"triageStatus":"bogus"}`))
	badPatchReq.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	badPatchRec := httptest.NewRecorder()
	cBadPatch := e.NewContext(badPatchReq, badPatchRec)
	cBadPatch.SetParamNames("fingerprint")
	cBadPatch.SetParamValues("fp-http-1")
	if err := UpdateTestIssueTriage(cBadPatch); err != nil {
		t.Fatalf("UpdateTestIssueTriage() error = %v", err)
	}
	if badPatchRec.Code != http.StatusBadRequest {
		t.Errorf("badPatchRec.Code = %d, want %d", badPatchRec.Code, http.StatusBadRequest)
	}

	missingPatchReq := httptest.NewRequest(http.MethodPatch, "/beetle/testing/issues/fp-missing", bytes.NewBufferString(`{"triageStatus":"confirmed"}`))
	missingPatchReq.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	missingPatchRec := httptest.NewRecorder()
	cMissingPatch := e.NewContext(missingPatchReq, missingPatchRec)
	cMissingPatch.SetParamNames("fingerprint")
	cMissingPatch.SetParamValues("fp-missing")
	if err := UpdateTestIssueTriage(cMissingPatch); err != nil {
		t.Fatalf("UpdateTestIssueTriage() error = %v", err)
	}
	if missingPatchRec.Code != http.StatusNotFound {
		t.Errorf("missingPatchRec.Code = %d, want %d", missingPatchRec.Code, http.StatusNotFound)
	}
}
