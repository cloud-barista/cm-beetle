package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/cloud-barista/cm-beetle/cmd/test-cli/internal/diversity"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
)

type infraRecommendationRequest struct {
	DesiredCspAndRegionPair cloudmodel.CloudProperty `json:"desiredCspAndRegionPair"`
	OnpremiseInfraModel     onpremmodel.OnpremInfra  `json:"onpremiseInfraModel"`
}

type nlbRecommendationRequest struct {
	DesiredCsp    string                  `json:"desiredCsp"`
	DesiredRegion string                  `json:"desiredRegion"`
	SourceInfra   onpremmodel.OnpremInfra `json:"sourceInfra"`
}

type k8sRecommendationRequest struct {
	Csp                 string                  `json:"csp"`
	Region              string                  `json:"region"`
	OnpremiseInfraModel onpremmodel.OnpremInfra `json:"onpremiseInfraModel"`
}

// RunSuite executes generated diversity cases sequentially or in bounded parallel workers.
func RunSuite(ctx context.Context, cfg diversity.Config, client *BeetleClient, cases []diversity.GeneratedCase) []CaseExecutionResult {
	results := make([]CaseExecutionResult, len(cases))
	var abortedCSPs sync.Map
	var consecutiveFailures int
	var failMu sync.Mutex

	execOne := func(idx int, c diversity.GeneratedCase) {
		if _, aborted := abortedCSPs.Load(c.CSP); aborted {
			results[idx] = CaseExecutionResult{
				CaseID: c.CaseID, RunID: c.RunID, CSP: c.CSP, Region: c.Region, Zone: c.Zone,
				Axis: c.Axis, Pipeline: c.Pipeline, Status: "skipped",
				ErrorMessage: "skipped after orphan resource detected in earlier case for CSP",
				ReplayCommand: c.ReplayCommand, ExecutedAt: time.Now().UTC(),
			}
			return
		}

		failMu.Lock()
		reachedFailCap := cfg.Execution.MaxConsecutiveFailures > 0 && consecutiveFailures >= cfg.Execution.MaxConsecutiveFailures
		failMu.Unlock()
		if reachedFailCap {
			results[idx] = CaseExecutionResult{
				CaseID: c.CaseID, RunID: c.RunID, CSP: c.CSP, Region: c.Region, Zone: c.Zone,
				Axis: c.Axis, Pipeline: c.Pipeline, Status: "skipped",
				ErrorMessage: "skipped after maxConsecutiveFailures reached",
				ReplayCommand: c.ReplayCommand, ExecutedAt: time.Now().UTC(),
			}
			return
		}

		res := executeCase(ctx, cfg, client, c)
		results[idx] = res

		if res.OrphanCount > 0 && cfg.Execution.AbortCspOnOrphan {
			abortedCSPs.Store(c.CSP, true)
			fmt.Printf("[ORPHAN ALERT] CSP=%s case=%s left %d orphan resource(s): %v. Halting further %s cases.\n",
				c.CSP, c.CaseID, res.OrphanCount, res.OrphanIDs, c.CSP)
		}

		failMu.Lock()
		if res.Status == "fail" {
			consecutiveFailures++
		} else if res.Status == "pass" {
			consecutiveFailures = 0
		}
		failMu.Unlock()
	}

	if !cfg.Execution.Parallel.Enabled || cfg.Execution.Parallel.MaxWorkers <= 1 {
		for i, c := range cases {
			execOne(i, c)
		}
		return results
	}

	sem := make(chan struct{}, cfg.Execution.Parallel.MaxWorkers)
	var wg sync.WaitGroup
	delay := time.Duration(cfg.Execution.Parallel.StartDelaySeconds) * time.Second

	for i, c := range cases {
		wg.Add(1)
		go func(idx int, gc diversity.GeneratedCase) {
			defer wg.Done()
			if delay > 0 && idx > 0 {
				select {
				case <-ctx.Done():
					return
				case <-time.After(time.Duration(idx) * delay):
				}
			}
			sem <- struct{}{}
			defer func() { <-sem }()
			execOne(idx, gc)
		}(i, c)
	}
	wg.Wait()
	return results
}

func executeCase(ctx context.Context, cfg diversity.Config, client *BeetleClient, c diversity.GeneratedCase) CaseExecutionResult {
	start := time.Now()
	endpoint, reqBody := buildRecommendationRequest(c)

	status, body, reqID, err := client.DoJSON(ctx, http.MethodPost, endpoint, reqBody)
	res := CaseExecutionResult{
		CaseID:        c.CaseID,
		RunID:         c.RunID,
		CSP:           c.CSP,
		Region:        c.Region,
		Zone:          c.Zone,
		Axis:          c.Axis,
		Pipeline:      c.Pipeline,
		HTTPStatus:    status,
		Endpoint:      endpoint,
		RequestID:     reqID,
		ReplayCommand: c.ReplayCommand,
		ExecutedAt:    time.Now().UTC(),
	}

	if err != nil {
		res.Status = "fail"
		res.ErrorMessage = err.Error()
		res.DurationMs = int(time.Since(start).Milliseconds())
		return res
	}
	if status >= 400 {
		res.Status = "fail"
		res.ErrorMessage = extractAPIError(body, status)
		res.SubRequests = client.FetchSubRequests(ctx, reqID)
		res.DurationMs = int(time.Since(start).Milliseconds())
		return res
	}

	if cfg.Execution.Tier == diversity.TierDryRun {
		res.Status = "pass"
		res.DurationMs = int(time.Since(start).Milliseconds())
		return res
	}

	// Live tier: migrate recommended infra and guarantee 2-stage cleanup via defer.
	var recResp struct {
		Data json.RawMessage `json:"data"`
	}
	_ = json.Unmarshal(body, &recResp)
	infraName := fmt.Sprintf("div-%s-%s", c.CSP, strings.ToLower(c.CaseID))
	migrated := false

	defer func() {
		if !migrated {
			return
		}
		delPath := fmt.Sprintf("/beetle/migration/ns/%s/infra/%s", cfg.Beetle.NamespaceID, infraName)
		delStatus, delBody, _, delErr := client.DoJSON(context.Background(), http.MethodDelete, delPath, nil)
		if delErr != nil || delStatus >= 400 {
			res.OrphanCount = 1
			res.OrphanIDs = append(res.OrphanIDs, fmt.Sprintf("%s (%s)", infraName, extractAPIError(delBody, delStatus)))
		}
	}()

	migPath := fmt.Sprintf("/beetle/migration/ns/%s/infra", cfg.Beetle.NamespaceID)
	migStatus, migBody, migReqID, migErr := client.DoJSON(ctx, http.MethodPost, migPath, recResp.Data)
	migrated = true
	res.Endpoint = migPath
	res.RequestID = migReqID
	res.HTTPStatus = migStatus
	if migErr != nil || migStatus >= 400 {
		res.Status = "fail"
		if migErr != nil {
			res.ErrorMessage = migErr.Error()
		} else {
			res.ErrorMessage = extractAPIError(migBody, migStatus)
		}
		res.SubRequests = client.FetchSubRequests(ctx, migReqID)
		res.DurationMs = int(time.Since(start).Milliseconds())
		return res
	}

	res.Status = "pass"
	res.DurationMs = int(time.Since(start).Milliseconds())
	return res
}

func buildRecommendationRequest(c diversity.GeneratedCase) (string, any) {
	switch c.Pipeline {
	case diversity.PipelineNLB:
		return "/beetle/recommendation/infraWithNlb", nlbRecommendationRequest{
			DesiredCsp:    c.CSP,
			DesiredRegion: c.Region,
			SourceInfra:   c.Infra,
		}
	case diversity.PipelineK8s:
		return "/beetle/recommendation/k8sCluster", k8sRecommendationRequest{
			Csp:                 c.CSP,
			Region:              c.Region,
			OnpremiseInfraModel: c.Infra,
		}
	default:
		return "/beetle/recommendation/infra", infraRecommendationRequest{
			DesiredCspAndRegionPair: cloudmodel.CloudProperty{
				Csp:    c.CSP,
				Region: c.Region,
			},
			OnpremiseInfraModel: c.Infra,
		}
	}
}

func extractAPIError(body []byte, status int) string {
	var m map[string]any
	if err := json.Unmarshal(body, &m); err == nil {
		if msg, ok := m["error"].(string); ok && msg != "" {
			return msg
		}
		if msg, ok := m["message"].(string); ok && msg != "" {
			return msg
		}
	}
	if len(body) > 0 {
		return string(body)
	}
	return fmt.Sprintf("HTTP %d", status)
}
