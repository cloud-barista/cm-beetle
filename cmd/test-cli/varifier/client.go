package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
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

// RecordTestRun submits the run, cases, and deduplicated 6W issues to POST /beetle/testing/runs.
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

// DiscoverDryRunTargets optionally expands regions for enabled CSPs in dry-run mode.
func (c *BeetleClient) DiscoverDryRunTargets(ctx context.Context, baseTargets []diversity.TargetConfig) []diversity.TargetConfig {
	status, body, _, err := c.DoJSON(ctx, http.MethodGet, "/tumblebug/region", nil)
	if err != nil || status >= 400 {
		return baseTargets
	}
	var parsed struct {
		Region []struct {
			ProviderName string `json:"ProviderName"`
			RegionName   string `json:"RegionName"`
		} `json:"region"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil || len(parsed.Region) == 0 {
		return baseTargets
	}

	byCSP := make(map[string][]string)
	for _, r := range parsed.Region {
		csp := strings.ToLower(strings.TrimSpace(r.ProviderName))
		if csp == "" || r.RegionName == "" {
			continue
		}
		byCSP[csp] = append(byCSP[csp], r.RegionName)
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
	}
	return out
}
