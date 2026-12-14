package controller

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
	"github.com/cloud-barista/cm-beetle/pkg/config"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"
	"github.com/labstack/echo/v4"
)

func TestRestGetRequest_ProjectionAndTumblebugEnrichment(t *testing.T) {
	e := echo.New()
	reqID := "req-get-projection-001"
	common.RemoveAllRequests()
	t.Cleanup(common.RemoveAllRequests)

	if err := common.SetRequest(reqID, common.RequestDetails{
		ReqId:           reqID,
		StartTime:       time.Now().Add(-5 * time.Second),
		Status:          common.RequestStatusHandling,
		TumblebugSource: common.FormatTumblebugSource(reqID),
		RequestInfo: common.RequestInfo{
			Method: http.MethodPost,
			URL:    "/beetle/migration/ns/mig01/infra",
			Body:   map[string]any{"large": "request-payload"},
		},
		ResponseData: map[string]any{"large": "response-payload"},
	}); err != nil {
		t.Fatalf("common.SetRequest() error = %v", err)
	}

	subID, _ := common.StartSubRequest(reqID, http.MethodPost, "/ns/mig01/infra", "infra", "mig-infra-01")
	if subID != reqID+"-1" {
		t.Fatalf("subID = %q, want %q", subID, reqID+"-1")
	}

	t.Run("brief=true omits bodies while keeping subRequestSummary and subRequests", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/beetle/request/"+reqID+"?brief=true", nil)
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)
		c.SetParamNames("reqId")
		c.SetParamValues(reqID)

		if err := RestGetRequest(c); err != nil {
			t.Fatalf("RestGetRequest() error = %v", err)
		}
		if rec.Code != http.StatusOK {
			t.Fatalf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
		}

		var resp model.ApiResponse[common.RequestDetails]
		if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
			t.Fatalf("json.Unmarshal() error = %v", err)
		}
		if !resp.Success {
			t.Errorf("resp.Success = false, want true")
		}
		if resp.Data.RequestInfo.Body != nil {
			t.Errorf("RequestInfo.Body = %v, want nil", resp.Data.RequestInfo.Body)
		}
		if resp.Data.ResponseData != nil {
			t.Errorf("ResponseData = %v, want nil", resp.Data.ResponseData)
		}
		if resp.Data.SubRequestSummary == nil {
			t.Fatalf("SubRequestSummary = nil, want non-nil")
		}
		if resp.Data.SubRequestSummary.Total != 1 {
			t.Errorf("SubRequestSummary.Total = %d, want 1", resp.Data.SubRequestSummary.Total)
		}
		if resp.Data.SubRequestSummary.Handling != 1 {
			t.Errorf("SubRequestSummary.Handling = %d, want 1", resp.Data.SubRequestSummary.Handling)
		}
		if len(resp.Data.SubRequests) != 1 {
			t.Fatalf("len(SubRequests) = %d, want 1", len(resp.Data.SubRequests))
		}
		if resp.Data.SubRequests[0].SubReqId != subID {
			t.Errorf("SubRequests[0].SubReqId = %q, want %q", resp.Data.SubRequests[0].SubReqId, subID)
		}
	})

	t.Run("withSubRequests=false omits subRequests list while retaining summary", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/beetle/request/"+reqID+"?withSubRequests=false", nil)
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)
		c.SetParamNames("reqId")
		c.SetParamValues(reqID)

		if err := RestGetRequest(c); err != nil {
			t.Fatalf("RestGetRequest() error = %v", err)
		}
		if rec.Code != http.StatusOK {
			t.Fatalf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
		}

		var resp model.ApiResponse[common.RequestDetails]
		if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
			t.Fatalf("json.Unmarshal() error = %v", err)
		}
		if resp.Data.SubRequestSummary == nil {
			t.Fatalf("SubRequestSummary = nil, want non-nil")
		}
		if len(resp.Data.SubRequests) != 0 {
			t.Errorf("len(SubRequests) = %d, want 0", len(resp.Data.SubRequests))
		}
	})

	t.Run("withTumblebug=true enriches live upstreamStatus and upstreamProgress without new subRequests", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodGet {
				t.Errorf("r.Method = %q, want %q", r.Method, http.MethodGet)
			}
			if r.URL.Path != "/request/"+subID {
				t.Errorf("r.URL.Path = %q, want %q", r.URL.Path, "/request/"+subID)
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbclient.TumblebugRequestSummary{
				Status: "Handling",
				ResponseData: []map[string]any{
					{"title": "Provisioning node 1/2"},
				},
			})
		}))
		restore := tbclient.SetClient(tbclient.NewClient(tbclient.ApiConfig{
			RestUrl:  srv.URL,
			Username: "default",
			Password: "default",
		}))
		t.Cleanup(func() {
			restore()
			srv.Close()
		})

		req := httptest.NewRequest(http.MethodGet, "/beetle/request/"+reqID+"?brief=true&withTumblebug=true", nil)
		req = req.WithContext(common.WithRequestID(req.Context(), "req-poll-observer"))
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)
		c.SetParamNames("reqId")
		c.SetParamValues(reqID)

		if err := RestGetRequest(c); err != nil {
			t.Fatalf("RestGetRequest() error = %v", err)
		}
		if rec.Code != http.StatusOK {
			t.Fatalf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
		}

		var resp model.ApiResponse[common.RequestDetails]
		if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
			t.Fatalf("json.Unmarshal() error = %v", err)
		}
		if len(resp.Data.SubRequests) != 1 {
			t.Fatalf("len(SubRequests) = %d, want 1", len(resp.Data.SubRequests))
		}
		if resp.Data.SubRequests[0].UpstreamStatus != "Handling" {
			t.Errorf("UpstreamStatus = %q, want %q", resp.Data.SubRequests[0].UpstreamStatus, "Handling")
		}
		if resp.Data.SubRequests[0].UpstreamProgress == nil {
			t.Errorf("UpstreamProgress = nil, want non-nil")
		}

		// Verify GET enrichment did not record any sub-request on either parent or observer.
		obsSubs, _ := common.SnapshotSubRequests("req-poll-observer")
		if len(obsSubs) != 0 {
			t.Errorf("len(obsSubs) = %d, want 0", len(obsSubs))
		}
	})
}

func TestRestGetAllRequests_SortingFilteringAndValidation(t *testing.T) {
	e := echo.New()
	common.RemoveAllRequests()
	t.Cleanup(common.RemoveAllRequests)

	baseTime := time.Now().Add(-10 * time.Minute)
	if err := common.SetRequest("req-older", common.RequestDetails{
		ReqId:           "req-older",
		StartTime:       baseTime,
		Status:          common.RequestStatusSuccess,
		TumblebugSource: common.FormatTumblebugSource("req-older"),
		RequestInfo: common.RequestInfo{
			Method: http.MethodPost,
			URL:    "/beetle/recommendation/infra",
			Header: map[string]string{"X-Request-Source": "beetle-ux-lab"},
			Body:   map[string]any{"heavy": true},
		},
		ResponseData: map[string]any{"candidates": 3},
	}); err != nil {
		t.Fatalf("common.SetRequest() error = %v", err)
	}
	if err := common.SetRequest("req-newer", common.RequestDetails{
		ReqId:           "req-newer",
		StartTime:       baseTime.Add(5 * time.Minute),
		Status:          common.RequestStatusHandling,
		TumblebugSource: common.FormatTumblebugSource("req-newer"),
		RequestInfo: common.RequestInfo{
			Method: http.MethodPost,
			URL:    "/beetle/migration/ns/mig01/infra",
			Header: map[string]string{"X-Request-Source": "cm-butterfly"},
			Body:   map[string]any{"heavy": true},
		},
	}); err != nil {
		t.Fatalf("common.SetRequest() error = %v", err)
	}

	t.Run("Sorts by startTime descending and applies brief and limit", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/beetle/requests?brief=true&limit=1", nil)
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)

		if err := RestGetAllRequests(c); err != nil {
			t.Fatalf("RestGetAllRequests() error = %v", err)
		}
		if rec.Code != http.StatusOK {
			t.Fatalf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
		}

		var resp model.ApiResponse[GetAllRequestsResponse]
		if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
			t.Fatalf("json.Unmarshal() error = %v", err)
		}
		if !resp.Success {
			t.Errorf("resp.Success = false, want true")
		}
		items := resp.Data.Requests
		if len(items) != 1 {
			t.Fatalf("len(items) = %d, want 1", len(items))
		}
		if items[0].ReqId != "req-newer" {
			t.Errorf("items[0].ReqId = %q, want %q", items[0].ReqId, "req-newer")
		}
		if items[0].RequestInfo.Body != nil {
			t.Errorf("items[0].RequestInfo.Body = %v, want nil", items[0].RequestInfo.Body)
		}
	})

	t.Run("Filters by source header or tumblebugSource", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/beetle/requests?source=cm-beetle:req-older", nil)
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)

		if err := RestGetAllRequests(c); err != nil {
			t.Fatalf("RestGetAllRequests() error = %v", err)
		}
		if rec.Code != http.StatusOK {
			t.Fatalf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
		}

		var resp model.ApiResponse[GetAllRequestsResponse]
		if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
			t.Fatalf("json.Unmarshal() error = %v", err)
		}
		items := resp.Data.Requests
		if len(items) != 1 {
			t.Fatalf("len(items) = %d, want 1", len(items))
		}
		if items[0].ReqId != "req-older" {
			t.Errorf("items[0].ReqId = %q, want %q", items[0].ReqId, "req-older")
		}
	})

	t.Run("Saves filtered requests to file with ApiResponse envelope", func(t *testing.T) {
		tmpRoot := t.TempDir()
		if err := os.MkdirAll(filepath.Join(tmpRoot, "log"), 0o755); err != nil {
			t.Fatalf("os.MkdirAll() error = %v", err)
		}
		prevRoot := config.Beetle.Root
		config.Beetle.Root = tmpRoot
		t.Cleanup(func() { config.Beetle.Root = prevRoot })

		req := httptest.NewRequest(http.MethodGet, "/beetle/requests?savefile=true", nil)
		rec := httptest.NewRecorder()
		c := e.NewContext(req, rec)

		if err := RestGetAllRequests(c); err != nil {
			t.Fatalf("RestGetAllRequests() error = %v", err)
		}
		if rec.Code != http.StatusOK {
			t.Fatalf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
		}

		var resp model.ApiResponse[SaveRequestsFileResult]
		if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
			t.Fatalf("json.Unmarshal() error = %v", err)
		}
		if !resp.Success {
			t.Errorf("resp.Success = false, want true")
		}
		if resp.Message != "Filtered requests saved successfully" {
			t.Errorf("resp.Message = %q, want %q", resp.Message, "Filtered requests saved successfully")
		}
		if resp.Data.Count != 2 {
			t.Errorf("resp.Data.Count = %d, want 2", resp.Data.Count)
		}
		info, err := os.Stat(resp.Data.FilePath)
		if err != nil {
			t.Errorf("os.Stat(%q) error = %v", resp.Data.FilePath, err)
		} else if info.IsDir() {
			t.Errorf("%q is a directory, want file", resp.Data.FilePath)
		}
	})

	t.Run("Rejects negative or non-integer limit with 400", func(t *testing.T) {
		for _, badLimit := range []string{"-1", "abc"} {
			req := httptest.NewRequest(http.MethodGet, "/beetle/requests?limit="+badLimit, nil)
			rec := httptest.NewRecorder()
			c := e.NewContext(req, rec)

			if err := RestGetAllRequests(c); err != nil {
				t.Fatalf("RestGetAllRequests() error = %v", err)
			}
			if rec.Code != http.StatusBadRequest {
				t.Errorf("rec.Code = %d, want %d", rec.Code, http.StatusBadRequest)
			}
		}
	})
}

func TestRestDeleteRequest_ReturnsSuccessEnvelope(t *testing.T) {
	e := echo.New()
	common.RemoveAllRequests()
	t.Cleanup(common.RemoveAllRequests)

	reqID := "req-delete-001"
	if err := common.SetRequest(reqID, common.RequestDetails{
		ReqId:     reqID,
		StartTime: time.Now(),
		Status:    common.RequestStatusSuccess,
	}); err != nil {
		t.Fatalf("common.SetRequest() error = %v", err)
	}

	req := httptest.NewRequest(http.MethodDelete, "/beetle/request/"+reqID, nil)
	rec := httptest.NewRecorder()
	c := e.NewContext(req, rec)
	c.SetParamNames("reqId")
	c.SetParamValues(reqID)

	if err := RestDeleteRequest(c); err != nil {
		t.Fatalf("RestDeleteRequest() error = %v", err)
	}
	if rec.Code != http.StatusOK {
		t.Fatalf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
	}

	var resp model.ApiResponse[any]
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("json.Unmarshal() error = %v", err)
	}
	if !resp.Success {
		t.Errorf("resp.Success = false, want true")
	}
	if common.HasRequest(reqID) {
		t.Errorf("common.HasRequest(%q) = true, want false", reqID)
	}
}

func TestRestGetRequest_WithTumblebugSkipsCompletedSubRequests(t *testing.T) {
	e := echo.New()
	reqID := "req-get-with-tb-active-only"
	common.RemoveAllRequests()
	t.Cleanup(common.RemoveAllRequests)

	if err := common.SetRequest(reqID, common.RequestDetails{
		ReqId:           reqID,
		StartTime:       time.Now().Add(-5 * time.Second),
		Status:          common.RequestStatusHandling,
		TumblebugSource: common.FormatTumblebugSource(reqID),
		RequestInfo: common.RequestInfo{
			Method: http.MethodPost,
			URL:    "/beetle/migration/ns/mig01/infra",
		},
	}); err != nil {
		t.Fatalf("common.SetRequest() error = %v", err)
	}

	completedSubID, seq1 := common.StartSubRequest(reqID, http.MethodPost, "/ns/mig01/resources/vNet", "vNet", "mig-vnet-01")
	common.FinishSubRequest(reqID, seq1, http.StatusCreated, "")
	activeSubID, _ := common.StartSubRequest(reqID, http.MethodPost, "/ns/mig01/infra", "infra", "mig-infra-01")

	var requestedPaths []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requestedPaths = append(requestedPaths, r.URL.Path)
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(tbclient.TumblebugRequestSummary{
			Status: "Handling",
			ResponseData: []map[string]any{
				{"title": "Creating VM", "info": "node 1/2"},
			},
		})
	}))
	restore := tbclient.SetClient(tbclient.NewClient(tbclient.ApiConfig{
		RestUrl:  srv.URL,
		Username: "default",
		Password: "default",
	}))
	t.Cleanup(func() {
		restore()
		srv.Close()
	})

	req := httptest.NewRequest(http.MethodGet, "/beetle/request/"+reqID+"?brief=true&withTumblebug=true", nil)
	rec := httptest.NewRecorder()
	c := e.NewContext(req, rec)
	c.SetParamNames("reqId")
	c.SetParamValues(reqID)

	if err := RestGetRequest(c); err != nil {
		t.Fatalf("RestGetRequest() error = %v", err)
	}
	if rec.Code != http.StatusOK {
		t.Fatalf("rec.Code = %d, want %d", rec.Code, http.StatusOK)
	}

	var resp model.ApiResponse[common.RequestDetails]
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("json.Unmarshal() error = %v", err)
	}
	if len(resp.Data.SubRequests) != 2 {
		t.Fatalf("len(SubRequests) = %d, want 2", len(resp.Data.SubRequests))
	}

	if wantPaths := []string{"/request/" + activeSubID}; !slices.Equal(requestedPaths, wantPaths) {
		t.Errorf("requestedPaths = %v, want %v", requestedPaths, wantPaths)
	}
	if resp.Data.SubRequests[0].SubReqId != completedSubID {
		t.Errorf("SubRequests[0].SubReqId = %q, want %q", resp.Data.SubRequests[0].SubReqId, completedSubID)
	}
	if resp.Data.SubRequests[0].UpstreamStatus != "" {
		t.Errorf("SubRequests[0].UpstreamStatus = %q, want empty", resp.Data.SubRequests[0].UpstreamStatus)
	}
	if resp.Data.SubRequests[0].UpstreamProgress != nil {
		t.Errorf("SubRequests[0].UpstreamProgress = %v, want nil", resp.Data.SubRequests[0].UpstreamProgress)
	}

	if resp.Data.SubRequests[1].SubReqId != activeSubID {
		t.Errorf("SubRequests[1].SubReqId = %q, want %q", resp.Data.SubRequests[1].SubReqId, activeSubID)
	}
	if resp.Data.SubRequests[1].UpstreamStatus != "Handling" {
		t.Errorf("SubRequests[1].UpstreamStatus = %q, want %q", resp.Data.SubRequests[1].UpstreamStatus, "Handling")
	}
	if resp.Data.SubRequests[1].UpstreamProgress == nil {
		t.Errorf("SubRequests[1].UpstreamProgress = nil, want non-nil")
	}
}
