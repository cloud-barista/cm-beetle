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
	"strings"
	"time"

	"github.com/cloud-barista/cm-beetle/cmd/test-cli/internal/diversity"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"
	"github.com/rs/xid"
)

// AuthConfig holds HTTP Basic Auth credentials for CM-Beetle.
type AuthConfig struct {
	BeetleAPIUsername string `json:"beetleApiUsername"`
	BeetleAPIPassword string `json:"beetleApiPassword"`
}

// BeetleClient wraps HTTP communication with CM-Beetle APIs.
type BeetleClient struct {
	baseURL      string
	username     string
	password     string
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
	return &BeetleClient{
		baseURL:      strings.TrimRight(endpoint, "/"),
		username:     auth.BeetleAPIUsername,
		password:     auth.BeetleAPIPassword,
		pollInterval: interval,
		httpClient:   &http.Client{Timeout: 15 * time.Minute},
	}, nil
}

// DoJSON sends a JSON HTTP request with an explicit X-Request-Id and returns status, body, and request ID.
func (c *BeetleClient) DoJSON(ctx context.Context, method, path string, payload any) (int, []byte, string, error) {
	reqID := "varify-" + xid.New().String()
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
			reqID = "varify-" + xid.New().String()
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

// DiscoverDryRunTargets optionally expands regions and zones for enabled CSPs in dry-run mode.
func (c *BeetleClient) DiscoverDryRunTargets(ctx context.Context, baseTargets []diversity.TargetConfig) []diversity.TargetConfig {
	status, body, _, err := c.DoJSON(ctx, http.MethodGet, "/tumblebug/region", nil)
	if err != nil || status >= 400 {
		return baseTargets
	}
	var parsed struct {
		Region []struct {
			ProviderName string   `json:"ProviderName"`
			RegionName   string   `json:"RegionName"`
			Zones        []string `json:"Zones"`
		} `json:"region"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil || len(parsed.Region) == 0 {
		return baseTargets
	}

	byCSP := make(map[string][]string)
	zonesByCSP := make(map[string]map[string]struct{})
	for _, r := range parsed.Region {
		csp := strings.ToLower(strings.TrimSpace(r.ProviderName))
		if csp == "" || r.RegionName == "" {
			continue
		}
		byCSP[csp] = append(byCSP[csp], r.RegionName)
		if zonesByCSP[csp] == nil {
			zonesByCSP[csp] = make(map[string]struct{})
		}
		for _, z := range r.Zones {
			if zClean := strings.TrimSpace(z); zClean != "" {
				zonesByCSP[csp][zClean] = struct{}{}
			}
		}
	}

	out := make([]diversity.TargetConfig, len(baseTargets))
	copy(out, baseTargets)
	for i := range out {
		if !out[i].Execute {
			continue
		}
		csp := strings.ToLower(strings.TrimSpace(out[i].CSP))
		if len(byCSP[csp]) > 0 {
			out[i].Regions = byCSP[csp]
		}
		if len(out[i].Zones) == 0 && len(zonesByCSP[csp]) > 0 {
			for z := range zonesByCSP[csp] {
				out[i].Zones = append(out[i].Zones, z)
				if len(out[i].Zones) >= 2 {
					break
				}
			}
		}
	}
	return out
}
