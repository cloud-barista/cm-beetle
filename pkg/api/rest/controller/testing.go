package controller

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
	"github.com/labstack/echo/v4"
)

// RecordTestRun godoc
// @ID RecordTestRun
// @Summary Record a diversity test run, its cases, and deduplicated 5W1H issue drafts
// @Description Persists a test run and its mutated cases into PostgreSQL, and upserts deduplicated 5W1H issue candidates by fingerprint.
// @Tags [Testing] Verification & Issue Tracking
// @Accept json
// @Produce json
// @Param TestRun body artifact.RecordTestRunReq true "Test run payload"
// @Param X-Request-Id header string false "Unique request ID"
// @Success 201 {object} model.ApiResponse[artifact.RecordTestRunResp] "Recorded test run summary"
// @Failure 400 {object} model.ApiResponse[any] "Invalid test run payload"
// @Failure 500 {object} model.ApiResponse[any] "Internal repository error"
// @Router /testing/runs [post]
func RecordTestRun(c echo.Context) error {
	var req artifact.RecordTestRunReq
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("Invalid request body: "+err.Error()))
	}

	resp, err := artifact.RecordTestRun(c.Request().Context(), req)
	if err != nil {
		if errors.Is(err, artifact.ErrInvalidInput) {
			return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse(err.Error()))
		}
		return c.JSON(http.StatusInternalServerError, model.SimpleErrorResponse(err.Error()))
	}
	return c.JSON(http.StatusCreated, model.SuccessResponse(resp))
}

// ListTestRuns godoc
// @ID ListTestRuns
// @Summary List recorded diversity test runs
// @Description Lists recorded test runs filtered by tier (`dry-run`, `live`), status (`running`, `completed`, `aborted`), and limit.
// @Tags [Testing] Verification & Issue Tracking
// @Produce json
// @Param tier query string false "Execution tier" Enums(dry-run,live)
// @Param status query string false "Run status" Enums(running,completed,aborted)
// @Param limit query int false "Maximum number of runs to return"
// @Param X-Request-Id header string false "Unique request ID"
// @Success 200 {object} model.ApiResponse[[]artifact.TestRun] "Recorded test runs"
// @Failure 400 {object} model.ApiResponse[any] "Invalid query parameters"
// @Router /testing/runs [get]
func ListTestRuns(c echo.Context) error {
	limit := 0
	if rawLimit := strings.TrimSpace(c.QueryParam("limit")); rawLimit != "" {
		parsed, err := strconv.Atoi(rawLimit)
		if err != nil || parsed < 0 {
			return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("Query parameter 'limit' must be a non-negative integer"))
		}
		limit = parsed
	}

	filter := artifact.TestRunFilter{
		Tier:   strings.TrimSpace(c.QueryParam("tier")),
		Status: strings.TrimSpace(c.QueryParam("status")),
		Limit:  limit,
	}
	runs, err := artifact.ListTestRuns(c.Request().Context(), filter)
	if err != nil {
		if errors.Is(err, artifact.ErrInvalidInput) {
			return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse(err.Error()))
		}
		return c.JSON(http.StatusInternalServerError, model.SimpleErrorResponse(err.Error()))
	}
	return c.JSON(http.StatusOK, model.SuccessListResponse(runs))
}

// ListTestIssues godoc
// @ID ListTestIssues
// @Summary List deduplicated 5W1H issue candidates
// @Description Lists deduplicated 5W1H issue drafts filtered by subsystem, category, triageStatus, csp, and limit.
// @Tags [Testing] Verification & Issue Tracking
// @Produce json
// @Param subsystem query string false "Subsystem attribution (cm-beetle, cb-tumblebug, cb-spider, csp-constraint, env-transient)"
// @Param category query string false "Issue category (code-bug, csp-policy, quota-or-rate-limit, timeout)"
// @Param triageStatus query string false "Triage status (draft, confirmed, filed, resolved, dismissed)"
// @Param csp query string false "Affected CSP filter (e.g., aws, azure)"
// @Param limit query int false "Maximum number of issues to return"
// @Param X-Request-Id header string false "Unique request ID"
// @Success 200 {object} model.ApiResponse[[]artifact.TestIssue] "Deduplicated 5W1H issue candidates"
// @Failure 400 {object} model.ApiResponse[any] "Invalid query parameters"
// @Failure 500 {object} model.ApiResponse[any] "Internal repository error"
// @Router /testing/issues [get]
func ListTestIssues(c echo.Context) error {
	limit := 0
	if rawLimit := strings.TrimSpace(c.QueryParam("limit")); rawLimit != "" {
		parsed, err := strconv.Atoi(rawLimit)
		if err != nil || parsed < 0 {
			return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("Query parameter 'limit' must be a non-negative integer"))
		}
		limit = parsed
	}

	filter := artifact.TestIssueFilter{
		Subsystem:    strings.TrimSpace(c.QueryParam("subsystem")),
		Category:     strings.TrimSpace(c.QueryParam("category")),
		TriageStatus: strings.TrimSpace(c.QueryParam("triageStatus")),
		CSP:          strings.TrimSpace(c.QueryParam("csp")),
		Limit:        limit,
	}
	issues, err := artifact.ListTestIssues(c.Request().Context(), filter)
	if err != nil {
		if errors.Is(err, artifact.ErrInvalidInput) {
			return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse(err.Error()))
		}
		return c.JSON(http.StatusInternalServerError, model.SimpleErrorResponse(err.Error()))
	}
	return c.JSON(http.StatusOK, model.SuccessListResponse(issues))
}

// GetTestRun godoc
// @ID GetTestRun
// @Summary Get a test run detail with its executed cases
// @Description Retrieves a recorded test run, all associated test cases, and pass/fail/skipped/orphan summary counts.
// @Tags [Testing] Verification & Issue Tracking
// @Produce json
// @Param runId path string true "Test Run ID"
// @Param X-Request-Id header string false "Unique request ID"
// @Success 200 {object} model.ApiResponse[artifact.TestRunDetail] "Test run detail"
// @Failure 404 {object} model.ApiResponse[any] "Test run not found"
// @Failure 500 {object} model.ApiResponse[any] "Internal repository error"
// @Router /testing/runs/{runId} [get]
func GetTestRun(c echo.Context) error {
	runID := strings.TrimSpace(c.Param("runId"))
	if runID == "" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("Path parameter 'runId' is required"))
	}

	detail, err := artifact.GetTestRunDetail(c.Request().Context(), runID)
	if err != nil {
		if errors.Is(err, artifact.ErrTestRunNotFound) {
			return c.JSON(http.StatusNotFound, model.SimpleErrorResponse(err.Error()))
		}
		return c.JSON(http.StatusInternalServerError, model.SimpleErrorResponse(err.Error()))
	}
	return c.JSON(http.StatusOK, model.SuccessResponse(detail))
}

// GetTestIssue godoc
// @ID GetTestIssue
// @Summary Get a 5W1H test issue detail with linked failing cases
// @Description Retrieves a deduplicated 5W1H test issue by fingerprint along with all linked failing test cases.
// @Tags [Testing] Verification & Issue Tracking
// @Produce json
// @Param fingerprint path string true "Issue fingerprint"
// @Param X-Request-Id header string false "Unique request ID"
// @Success 200 {object} model.ApiResponse[artifact.TestIssueDetail] "Test issue detail"
// @Failure 404 {object} model.ApiResponse[any] "Test issue not found"
// @Failure 500 {object} model.ApiResponse[any] "Internal repository error"
// @Router /testing/issues/{fingerprint} [get]
func GetTestIssue(c echo.Context) error {
	fingerprint := strings.TrimSpace(c.Param("fingerprint"))
	if fingerprint == "" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("Path parameter 'fingerprint' is required"))
	}

	detail, err := artifact.GetTestIssueDetail(c.Request().Context(), fingerprint)
	if err != nil {
		if errors.Is(err, artifact.ErrTestIssueNotFound) {
			return c.JSON(http.StatusNotFound, model.SimpleErrorResponse(err.Error()))
		}
		return c.JSON(http.StatusInternalServerError, model.SimpleErrorResponse(err.Error()))
	}
	return c.JSON(http.StatusOK, model.SuccessResponse(detail))
}

// UpdateTestIssueTriage godoc
// @ID UpdateTestIssueTriage
// @Summary Update triage status and tracking metadata for a test issue
// @Description Updates triageStatus (draft, confirmed, filed, resolved, dismissed), externalIssueUrl, triageNote, or resolvedInVersion for a 5W1H issue.
// @Tags [Testing] Verification & Issue Tracking
// @Accept json
// @Produce json
// @Param fingerprint path string true "Issue fingerprint"
// @Param Triage body artifact.UpdateTestIssueTriageReq true "Triage update payload"
// @Param X-Request-Id header string false "Unique request ID"
// @Success 200 {object} model.ApiResponse[artifact.TestIssue] "Updated test issue"
// @Failure 400 {object} model.ApiResponse[any] "Invalid triage payload"
// @Failure 404 {object} model.ApiResponse[any] "Test issue not found"
// @Failure 500 {object} model.ApiResponse[any] "Internal repository error"
// @Router /testing/issues/{fingerprint} [patch]
func UpdateTestIssueTriage(c echo.Context) error {
	fingerprint := strings.TrimSpace(c.Param("fingerprint"))
	if fingerprint == "" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("Path parameter 'fingerprint' is required"))
	}

	var req artifact.UpdateTestIssueTriageReq
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("Invalid request body: "+err.Error()))
	}

	updated, err := artifact.UpdateTestIssueTriage(c.Request().Context(), fingerprint, req)
	if err != nil {
		if errors.Is(err, artifact.ErrInvalidInput) {
			return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse(err.Error()))
		}
		if errors.Is(err, artifact.ErrTestIssueNotFound) {
			return c.JSON(http.StatusNotFound, model.SimpleErrorResponse(err.Error()))
		}
		return c.JSON(http.StatusInternalServerError, model.SimpleErrorResponse(err.Error()))
	}
	return c.JSON(http.StatusOK, model.SuccessResponse(updated))
}
