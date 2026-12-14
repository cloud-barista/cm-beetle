package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"sort"
	"strings"
	"time"

	"github.com/cloud-barista/cm-beetle/cmd/test-cli/internal/diversity"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"
	"github.com/rs/xid"
)

// AuthConfig holds HTTP Basic Auth credentials for CM-Beetle and optional CB-Tumblebug overrides.
type AuthConfig struct {
	BeetleAPIUsername    string `json:"beetleApiUsername"`
	BeetleAPIPassword    string `json:"beetleApiPassword"`
	TumblebugAPIUsername string `json:"tumblebugApiUsername,omitempty"`
	TumblebugAPIPassword string `json:"tumblebugApiPassword,omitempty"`
}

// BeetleClient wraps HTTP communication with CM-Beetle APIs.
type BeetleClient struct {
	baseURL      string
	tumblebugURL string
	username     string
	password     string
	tbUsername   string
	tbPassword   string
	pollInterval time.Duration
	httpClient   *http.Client
}

// NewBeetleClient builds a BeetleClient enforcing a minimum 10s polling interval.
func NewBeetleClient(endpoint, authFile string, pollIntervalSec int) (*BeetleClient, error) {
	interval := time.Duration(pollIntervalSec) * time.Second
	if interval < 10*time.Second {
		interval = 10 * time.Second
	}
	var auth AuthConfig
	if strings.TrimSpace(authFile) != "" {
		raw, err := os.ReadFile(authFile)
		if err != nil {
			return nil, fmt.Errorf("failed to read authConfigFile '%s': %w", authFile, err)
		}
		if err := json.Unmarshal(raw, &auth); err != nil {
			return nil, fmt.Errorf("failed to parse authConfigFile '%s': %w", authFile, err)
		}
	}
	tbUser := auth.TumblebugAPIUsername
	if strings.TrimSpace(tbUser) == "" {
		tbUser = auth.BeetleAPIUsername
	}
	tbPass := auth.TumblebugAPIPassword
	if strings.TrimSpace(tbPass) == "" {
		tbPass = auth.BeetleAPIPassword
	}
	return &BeetleClient{
		baseURL:      strings.TrimRight(endpoint, "/"),
		username:     auth.BeetleAPIUsername,
		password:     auth.BeetleAPIPassword,
		tbUsername:   tbUser,
		tbPassword:   tbPass,
		pollInterval: interval,
		httpClient:   &http.Client{Timeout: 15 * time.Minute},
	}, nil
}

// SetTumblebugEndpoint configures the base CB-Tumblebug URL used by DiscoverDryRunTargets.
func (c *BeetleClient) SetTumblebugEndpoint(endpoint string) {
	trimmed := strings.TrimRight(strings.TrimSpace(endpoint), "/")
	trimmed = strings.TrimSuffix(trimmed, "/tumblebug")
	c.tumblebugURL = trimmed
}

// DoJSON sends a JSON HTTP request with an explicit X-Request-Id and returns status, body, and request ID.
func (c *BeetleClient) DoJSON(ctx context.Context, method, path string, payload any) (int, []byte, string, error) {
	reqID := "varifyx-" + xid.New().String()
	for attempt := 0; attempt < 3; attempt++ {
		var bodyReader io.Reader
		if payload != nil {
			raw, err := json.Marshal(payload)
			if err != nil {
				return 0, nil, reqID, err
			}
			bodyReader = bytes.NewReader(raw)
		}

		req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, bodyReader)
		if err != nil {
			return 0, nil, reqID, err
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Request-Id", reqID)
		if c.username != "" {
			req.SetBasicAuth(c.username, c.password)
		}

		resp, err := c.httpClient.Do(req)
		if err != nil {
			return 0, nil, reqID, err
		}
		respBytes, readErr := io.ReadAll(resp.Body)
		_ = resp.Body.Close()
		if readErr != nil {
			return resp.StatusCode, nil, reqID, readErr
		}

		if resp.StatusCode == http.StatusTooManyRequests && attempt < 2 {
			select {
			case <-ctx.Done():
				return resp.StatusCode, respBytes, reqID, ctx.Err()
			case <-time.After(c.pollInterval):
			}
			reqID = "varifyx-" + xid.New().String()
			continue
		}
		return resp.StatusCode, respBytes, reqID, nil
	}
	return 0, nil, reqID, fmt.Errorf("request exhausted retries")
}

// FetchSubRequests retrieves recorded SubRequests from GET /beetle/request/{reqId}.
func (c *BeetleClient) FetchSubRequests(ctx context.Context, reqID string) []common.SubRequest {
	if strings.TrimSpace(reqID) == "" {
		return nil
	}
	status, body, _, err := c.DoJSON(ctx, http.MethodGet, "/beetle/request/"+reqID+"?withSubRequests=true", nil)
	if err != nil || status >= 400 {
		return nil
	}
	var details common.RequestDetails
	if err := json.Unmarshal(body, &details); err != nil {
		return nil
	}
	return details.SubRequests
}

// RecordTestRun submits the run, cases, and deduplicated 5W1H issues to POST /beetle/testing/runs.
func (c *BeetleClient) RecordTestRun(ctx context.Context, req artifact.RecordTestRunReq) (artifact.RecordTestRunResp, error) {
	status, body, _, err := c.DoJSON(ctx, http.MethodPost, "/beetle/testing/runs", req)
	if err != nil {
		return artifact.RecordTestRunResp{}, err
	}
	if status >= 400 {
		return artifact.RecordTestRunResp{}, fmt.Errorf("POST /beetle/testing/runs failed (HTTP %d): %s", status, string(body))
	}
	var apiResp model.ApiResponse[artifact.RecordTestRunResp]
	if err := json.Unmarshal(body, &apiResp); err != nil {
		return artifact.RecordTestRunResp{}, err
	}
	return apiResp.Data, nil
}

// GetTestRunDetail retrieves a persisted TestRun and its cases from GET /beetle/testing/runs/{runId}.
func (c *BeetleClient) GetTestRunDetail(ctx context.Context, runID string) (artifact.TestRunDetail, error) {
	status, body, _, err := c.DoJSON(ctx, http.MethodGet, "/beetle/testing/runs/"+url.PathEscape(runID), nil)
	if err != nil {
		return artifact.TestRunDetail{}, err
	}
	if status >= 400 {
		return artifact.TestRunDetail{}, fmt.Errorf("GET /beetle/testing/runs/%s failed (HTTP %d): %s", runID, status, string(body))
	}
	var apiResp model.ApiResponse[artifact.TestRunDetail]
	if err := json.Unmarshal(body, &apiResp); err != nil {
		return artifact.TestRunDetail{}, err
	}
	return apiResp.Data, nil
}

// GetTestIssueDetail retrieves a persisted TestIssue and its linked cases from GET /beetle/testing/issues/{fingerprint}.
func (c *BeetleClient) GetTestIssueDetail(ctx context.Context, fingerprint string) (artifact.TestIssueDetail, error) {
	status, body, _, err := c.DoJSON(ctx, http.MethodGet, "/beetle/testing/issues/"+url.PathEscape(fingerprint), nil)
	if err != nil {
		return artifact.TestIssueDetail{}, err
	}
	if status >= 400 {
		return artifact.TestIssueDetail{}, fmt.Errorf("GET /beetle/testing/issues/%s failed (HTTP %d): %s", fingerprint, status, string(body))
	}
	var apiResp model.ApiResponse[artifact.TestIssueDetail]
	if err := json.Unmarshal(body, &apiResp); err != nil {
		return artifact.TestIssueDetail{}, err
	}
	return apiResp.Data, nil
}

// UpdateTestIssueTriage updates triage metadata via PATCH /beetle/testing/issues/{fingerprint}.
func (c *BeetleClient) UpdateTestIssueTriage(ctx context.Context, fingerprint string, req artifact.UpdateTestIssueTriageReq) (artifact.TestIssue, error) {
	status, body, _, err := c.DoJSON(ctx, http.MethodPatch, "/beetle/testing/issues/"+url.PathEscape(fingerprint), req)
	if err != nil {
		return artifact.TestIssue{}, err
	}
	if status >= 400 {
		return artifact.TestIssue{}, fmt.Errorf("PATCH /beetle/testing/issues/%s failed (HTTP %d): %s", fingerprint, status, string(body))
	}
	var apiResp model.ApiResponse[artifact.TestIssue]
	if err := json.Unmarshal(body, &apiResp); err != nil {
		return artifact.TestIssue{}, err
	}
	return apiResp.Data, nil
}

// FetchBeetleVersion queries GET /beetle/readyz for an optional version string.
func (c *BeetleClient) FetchBeetleVersion(ctx context.Context) string {
	status, body, _, err := c.DoJSON(ctx, http.MethodGet, "/beetle/readyz", nil)
	if err != nil || status >= 400 {
		return ""
	}
	var parsed struct {
		Version string `json:"version"`
		Data    struct {
			Version string `json:"version"`
		} `json:"data"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		return ""
	}
	if strings.TrimSpace(parsed.Version) != "" {
		return strings.TrimSpace(parsed.Version)
	}
	return strings.TrimSpace(parsed.Data.Version)
}

// CreateArtifact persists an input or planning artifact via POST /beetle/artifacts and returns its ID.
func (c *BeetleClient) CreateArtifact(ctx context.Context, req artifact.CreateReq) (string, error) {
	status, body, _, err := c.DoJSON(ctx, http.MethodPost, "/beetle/artifacts", req)
	if err != nil {
		return "", err
	}
	if status >= 400 {
		return "", fmt.Errorf("POST /beetle/artifacts failed (HTTP %d): %s", status, string(body))
	}
	var apiResp model.ApiResponse[artifact.RawArtifact]
	if err := json.Unmarshal(body, &apiResp); err != nil {
		return "", err
	}
	return apiResp.Data.Id, nil
}

// DiscoverDryRunTargets optionally expands regions and zones for enabled CSPs via CB-Tumblebug.
func (c *BeetleClient) DiscoverDryRunTargets(ctx context.Context, baseTargets []diversity.TargetConfig) []diversity.TargetConfig {
	if strings.TrimSpace(c.tumblebugURL) == "" {
		fmt.Println("[discover warning] autoDiscoverRegions is enabled but beetle.tumblebugEndpoint is empty; keeping configured regions")
		return baseTargets
	}

	out := make([]diversity.TargetConfig, len(baseTargets))
	copy(out, baseTargets)

	for i := range out {
		if !out[i].Enabled {
			continue
		}
		csp := strings.ToLower(strings.TrimSpace(out[i].CSP))
		if csp == "" {
			continue
		}

		regions, zones, err := c.fetchProviderRegions(ctx, csp)
		if err != nil {
			fmt.Printf("[discover warning] failed to discover regions for csp=%s: %v\n", csp, err)
			continue
		}
		if len(regions) > 0 {
			out[i].Regions = regions
		}
		if len(out[i].Zones) == 0 && len(zones) > 0 {
			limit := 2
			if len(zones) < limit {
				limit = len(zones)
			}
			out[i].Zones = zones[:limit]
		}
	}
	return out
}

func (c *BeetleClient) fetchProviderRegions(ctx context.Context, csp string) ([]string, []string, error) {
	reqURL := fmt.Sprintf("%s/tumblebug/provider/%s/region", c.tumblebugURL, url.PathEscape(csp))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, reqURL, nil)
	if err != nil {
		return nil, nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if c.tbUsername != "" {
		req.SetBasicAuth(c.tbUsername, c.tbPassword)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, nil, err
	}
	body, readErr := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	if readErr != nil {
		return nil, nil, readErr
	}
	if resp.StatusCode >= 400 {
		return nil, nil, fmt.Errorf("HTTP %d from %s", resp.StatusCode, reqURL)
	}

	var parsed struct {
		Regions []struct {
			RegionID   string   `json:"regionId"`
			RegionName string   `json:"regionName"`
			Zones      []string `json:"zones"`
		} `json:"regions"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		return nil, nil, err
	}

	regionSet := make(map[string]struct{})
	zoneSet := make(map[string]struct{})
	for _, r := range parsed.Regions {
		name := strings.TrimSpace(r.RegionName)
		if name == "" {
			name = strings.TrimSpace(r.RegionID)
		}
		if name != "" {
			regionSet[name] = struct{}{}
		}
		for _, z := range r.Zones {
			if zClean := strings.TrimSpace(z); zClean != "" {
				zoneSet[zClean] = struct{}{}
			}
		}
	}

	regions := make([]string, 0, len(regionSet))
	for r := range regionSet {
		regions = append(regions, r)
	}
	sort.Strings(regions)

	zones := make([]string, 0, len(zoneSet))
	for z := range zoneSet {
		zones = append(zones, z)
	}
	sort.Strings(zones)
	return regions, zones, nil
}
