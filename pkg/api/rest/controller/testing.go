package controller

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
	"github.com/labstack/echo/v4"
)

// RecordTestRun godoc
// @ID RecordTestRun
// @Summary Record a diversity test run, its cases, and deduplicated 6W issue drafts
// @Description Persists a test run and its mutated cases into PostgreSQL, and upserts deduplicated 6W issue candidates by fingerprint.
// @Tags [Testing] Verification & Issue Tracking
// @Accept json
// @Produce json
// @Param TestRun body artifact.RecordTestRunReq true "Test run payload"
// @Param X-Request-Id header string false "Unique request ID"
// @Success 201 {object} model.ApiResponse[artifact.RecordTestRunResp] "Recorded test run summary"
// @Failure 400 {object} model.ApiResponse[any] "Invalid test run payload"
// @Router /testing/runs [post]
func RecordTestRun(c echo.Context) error {
	var req artifact.RecordTestRunReq
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("Invalid request body: "+err.Error()))
	}

	resp, err := artifact.RecordTestRun(c.Request().Context(), req)
	if err != nil {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse(err.Error()))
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
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse(err.Error()))
	}
	return c.JSON(http.StatusOK, model.SuccessListResponse(runs))
}

// ListTestIssues godoc
// @ID ListTestIssues
// @Summary List deduplicated 6W issue candidates
// @Description Lists deduplicated 6W issue drafts filtered by subsystem, category, triageStatus, csp, and limit.
// @Tags [Testing] Verification & Issue Tracking
// @Produce json
// @Param subsystem query string false "Subsystem attribution (cm-beetle, cb-tumblebug, cb-spider, csp-constraint, env-transient)"
// @Param category query string false "Issue category (code-bug, csp-policy, quota-or-rate-limit, timeout)"
// @Param triageStatus query string false "Triage status (draft, confirmed, filed, dismissed)"
// @Param csp query string false "Affected CSP filter (e.g., aws, azure)"
// @Param limit query int false "Maximum number of issues to return"
// @Param X-Request-Id header string false "Unique request ID"
// @Success 200 {object} model.ApiResponse[[]artifact.TestIssue] "Deduplicated 6W issue candidates"
// @Failure 400 {object} model.ApiResponse[any] "Invalid query parameters"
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
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse(err.Error()))
	}
	return c.JSON(http.StatusOK, model.SuccessListResponse(issues))
}
