package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"

	"github.com/cloud-barista/cm-beetle/cmd/test-cli/internal/diversity"
	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
)

// CaseDiffRecord normalizes a case outcome from either local run-data.json or Beetle DB.
type CaseDiffRecord struct {
	CaseID       string
	CSP          string
	Region       string
	Zone         string
	Axis         string
	Pipeline     string
	Status       string
	OrphanCount  int
	ErrorMessage string
}

// CaseDiffItem describes a changed or persistent failure between two runs.
type CaseDiffItem struct {
	Key          string
	PrevCaseID   string
	CurrCaseID   string
	CSP          string
	Region       string
	Axis         string
	PrevStatus   string
	CurrStatus   string
	ErrorMessage string
}

// RunDiffSummary summarizes regressions, fixes, and orphan deltas between two runs.
type RunDiffSummary struct {
	PrevRunID          string
	CurrRunID          string
	NewFailures        []CaseDiffItem
	FixedCases         []CaseDiffItem
	PersistentFailures []CaseDiffItem
	PrevOrphans        int
	CurrOrphans        int
	OrphanDelta        int
}

// BuildVerifyIssueCases reconstructs deterministic replay cases for every failing case linked to an issue fingerprint.
func BuildVerifyIssueCases(
	ctx context.Context,
	client *BeetleClient,
	fingerprint string,
	baseCfg diversity.Config,
	discovered []diversity.TargetConfig,
) (artifact.TestIssueDetail, []diversity.GeneratedCase, error) {
	detail, err := client.GetTestIssueDetail(ctx, fingerprint)
	if err != nil {
		return artifact.TestIssueDetail{}, nil, err
	}
	if len(detail.Cases) == 0 {
		return detail, nil, fmt.Errorf("issue '%s' has no linked test cases to verify", fingerprint)
	}

	runCache := make(map[string]artifact.TestRunDetail)
	seen := make(map[string]struct{})
	var out []diversity.GeneratedCase

	for _, tc := range detail.Cases {
		parsedModes, seed, origRunID, shortCaseID := parseReplayCommand(tc.ReplayCommand)
		if origRunID == "" {
			origRunID = tc.RunId
		}
		if shortCaseID == "" {
			shortCaseID = stripRunPrefix(tc.CaseId, origRunID)
		}

		caseCfg := baseCfg
		if len(parsedModes) > 0 {
			caseCfg.Scenarios.Modes = parsedModes
		}
		if seed == 0 && origRunID != "" {
			rd, ok := runCache[origRunID]
			if !ok {
				fetched, fetchErr := client.GetTestRunDetail(ctx, origRunID)
				if fetchErr != nil {
					return detail, nil, fmt.Errorf("failed to resolve seed for run '%s': %w", origRunID, fetchErr)
				}
				rd = fetched
				runCache[origRunID] = rd
			}
			seed = rd.Run.Seed
			if strings.TrimSpace(rd.Run.Tier) != "" {
				caseCfg.Execution.Tier = rd.Run.Tier
			}
		}
		if seed == 0 || origRunID == "" || shortCaseID == "" {
			continue
		}

		dedupKey := fmt.Sprintf("%d|%s|%s", seed, origRunID, shortCaseID)
		if _, exists := seen[dedupKey]; exists {
			continue
		}
		seen[dedupKey] = struct{}{}

		caseCfg.Scenarios.Seed = seed
		gc, findErr := diversity.FindReplayCase(origRunID, shortCaseID, caseCfg, discovered)
		if findErr != nil {
			return detail, nil, fmt.Errorf("failed to reconstruct replay case '%s/%s' (seed=%d): %w", origRunID, shortCaseID, seed, findErr)
		}
		out = append(out, gc)
	}

	if len(out) == 0 {
		return detail, nil, fmt.Errorf("no replayable cases could be reconstructed for issue '%s'", fingerprint)
	}
	return detail, out, nil
}

// FinalizeVerifyIssue marks an issue resolved when all replayed cases pass with zero orphans.
func FinalizeVerifyIssue(
	ctx context.Context,
	client *BeetleClient,
	fingerprint, runID, beetleVersion string,
	results []CaseExecutionResult,
) (bool, error) {
	if len(results) == 0 {
		return false, nil
	}
	for _, r := range results {
		if r.Status != "pass" || r.OrphanCount > 0 {
			return false, nil
		}
	}

	note := fmt.Sprintf("Verified fixed by Varifier run %s (%d/%d cases passed, 0 orphans)", runID, len(results), len(results))
	ver := strings.TrimSpace(beetleVersion)
	req := artifact.UpdateTestIssueTriageReq{
		TriageStatus:      "resolved",
		ResolvedInVersion: &ver,
		TriageNote:        &note,
	}
	if _, err := client.UpdateTestIssueTriage(ctx, fingerprint, req); err != nil {
		return false, err
	}
	return true, nil
}

// LoadBaselineCases loads previous run cases from local run-data.json first, falling back to Beetle DB API.
func LoadBaselineCases(ctx context.Context, client *BeetleClient, outDir, prevRunID string) ([]CaseDiffRecord, error) {
	localPath := filepath.Join(outDir, filepath.Base(prevRunID), "run-data.json")
	raw, err := os.ReadFile(localPath)
	if err == nil {
		var dataset RunReportDataset
		if unmarshalErr := json.Unmarshal(raw, &dataset); unmarshalErr != nil {
			return nil, fmt.Errorf("failed to parse local baseline '%s': %w", localPath, unmarshalErr)
		}
		records := make([]CaseDiffRecord, 0, len(dataset.Results))
		for _, r := range dataset.Results {
			records = append(records, CaseDiffRecord{
				CaseID:       r.CaseID,
				CSP:          r.CSP,
				Region:       r.Region,
				Zone:         r.Zone,
				Axis:         r.Axis,
				Pipeline:     r.Pipeline,
				Status:       r.Status,
				OrphanCount:  r.OrphanCount,
				ErrorMessage: r.ErrorMessage,
			})
		}
		return records, nil
	}
	if !errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("failed to read baseline '%s': %w", localPath, err)
	}

	detail, apiErr := client.GetTestRunDetail(ctx, prevRunID)
	if apiErr != nil {
		return nil, fmt.Errorf("baseline run '%s' not found locally (%s) or in Beetle DB: %w", prevRunID, localPath, apiErr)
	}
	records := make([]CaseDiffRecord, 0, len(detail.Cases))
	for _, tc := range detail.Cases {
		records = append(records, CaseDiffRecord{
			CaseID:       stripRunPrefix(tc.CaseId, prevRunID),
			CSP:          tc.CSP,
			Region:       tc.Region,
			Zone:         tc.Zone,
			Axis:         tc.DiversityAxis,
			Status:       tc.Status,
			OrphanCount:  tc.OrphanCount,
			ErrorMessage: tc.ErrorMessage,
		})
	}
	return records, nil
}

// ComputeRunDiff compares current run results against a previous run baseline.
func ComputeRunDiff(prevRunID, currRunID string, prev []CaseDiffRecord, curr []CaseExecutionResult) RunDiffSummary {
	summary := RunDiffSummary{
		PrevRunID: prevRunID,
		CurrRunID: currRunID,
	}

	includePipeline := true
	for _, p := range prev {
		if strings.TrimSpace(p.Pipeline) == "" {
			includePipeline = false
			break
		}
	}

	prevCounts := make(map[string]int)
	prevMap := make(map[string]CaseDiffRecord, len(prev))
	for _, p := range prev {
		summary.PrevOrphans += p.OrphanCount
		k := buildCaseDiffKey(p.CSP, p.Region, p.Zone, p.Axis, p.Pipeline, includePipeline, prevCounts)
		prevMap[k] = p
	}

	currCounts := make(map[string]int)
	for _, c := range curr {
		summary.CurrOrphans += c.OrphanCount
		k := buildCaseDiffKey(c.CSP, c.Region, c.Zone, c.Axis, c.Pipeline, includePipeline, currCounts)
		p, existed := prevMap[k]
		prevStatus := "missing"
		prevCaseID := ""
		if existed {
			prevStatus = p.Status
			prevCaseID = p.CaseID
		}

		item := CaseDiffItem{
			Key:          k,
			PrevCaseID:   prevCaseID,
			CurrCaseID:   c.CaseID,
			CSP:          c.CSP,
			Region:       c.Region,
			Axis:         c.Axis,
			PrevStatus:   prevStatus,
			CurrStatus:   c.Status,
			ErrorMessage: c.ErrorMessage,
		}
		if c.Status == "fail" {
			if !existed || prevStatus != "fail" {
				summary.NewFailures = append(summary.NewFailures, item)
			} else {
				summary.PersistentFailures = append(summary.PersistentFailures, item)
			}
		} else if existed && prevStatus == "fail" && c.Status == "pass" {
			item.ErrorMessage = p.ErrorMessage
			summary.FixedCases = append(summary.FixedCases, item)
		}
	}

	summary.OrphanDelta = summary.CurrOrphans - summary.PrevOrphans
	sortDiffItems(summary.NewFailures)
	sortDiffItems(summary.FixedCases)
	sortDiffItems(summary.PersistentFailures)
	return summary
}

// WriteRunDiffReport writes a sanitized run-diff.md file inside runDir.
func WriteRunDiffReport(runDir string, diff RunDiffSummary) (string, error) {
	var b strings.Builder
	fmt.Fprintf(&b, "# Varifier Run Diff (`%s` vs `%s`)\n\n", diff.PrevRunID, diff.CurrRunID)
	fmt.Fprintf(&b, "- **New Failures**: `%d`\n", len(diff.NewFailures))
	fmt.Fprintf(&b, "- **Fixed Cases**: `%d`\n", len(diff.FixedCases))
	fmt.Fprintf(&b, "- **Persistent Failures**: `%d`\n", len(diff.PersistentFailures))
	fmt.Fprintf(&b, "- **Orphan Delta**: `%+d` (prev `%d` -> curr `%d`)\n\n", diff.OrphanDelta, diff.PrevOrphans, diff.CurrOrphans)

	writeDiffSection(&b, "New Failures", diff.NewFailures)
	writeDiffSection(&b, "Fixed Cases", diff.FixedCases)
	writeDiffSection(&b, "Persistent Failures", diff.PersistentFailures)

	outPath := filepath.Join(runDir, "run-diff.md")
	masked := artifact.MaskString(b.String())
	if err := os.WriteFile(outPath, []byte(masked), 0600); err != nil {
		return "", fmt.Errorf("failed to write run-diff.md: %w", err)
	}
	return outPath, nil
}

func writeDiffSection(b *strings.Builder, heading string, items []CaseDiffItem) {
	fmt.Fprintf(b, "## %s (%d)\n\n", heading, len(items))
	if len(items) == 0 {
		b.WriteString("_None_\n\n")
		return
	}
	b.WriteString("| Key | CSP / Region | Axis | Prev | Curr | Detail |\n")
	b.WriteString("| :--- | :--- | :--- | :---: | :---: | :--- |\n")
	for _, it := range items {
		detail := truncateOneLine(nonEmptyOr(it.ErrorMessage, "-"), 100)
		fmt.Fprintf(b, "| `%s` | %s/%s | %s | %s | %s | %s |\n",
			it.Key, it.CSP, it.Region, it.Axis, it.PrevStatus, it.CurrStatus, detail)
	}
	b.WriteString("\n")
}

func buildCaseDiffKey(csp, region, zone, axis, pipeline string, includePipeline bool, counts map[string]int) string {
	base := strings.Join([]string{
		strings.ToLower(strings.TrimSpace(csp)),
		strings.TrimSpace(region),
		strings.TrimSpace(zone),
		strings.ToLower(strings.TrimSpace(axis)),
	}, "|")
	if includePipeline {
		base += "|" + strings.ToLower(strings.TrimSpace(pipeline))
	}
	counts[base]++
	if counts[base] > 1 {
		return fmt.Sprintf("%s#%d", base, counts[base])
	}
	return base
}

func sortDiffItems(items []CaseDiffItem) {
	sort.Slice(items, func(i, j int) bool {
		return items[i].Key < items[j].Key
	})
}

func parseReplayCommand(cmd string) ([]string, int64, string, string) {
	fields := strings.Fields(cmd)
	var modes []string
	var seed int64
	var runID, caseID string
	for i := 0; i < len(fields); i++ {
		switch fields[i] {
		case "-modes":
			if i+1 < len(fields) {
				for _, m := range strings.Split(fields[i+1], ",") {
					if trimmed := strings.TrimSpace(m); trimmed != "" {
						modes = append(modes, trimmed)
					}
				}
				i++
			}
		case "-seed":
			if i+1 < len(fields) {
				if parsed, err := strconv.ParseInt(fields[i+1], 10, 64); err == nil {
					seed = parsed
				}
				i++
			}
		case "-replay":
			if i+1 < len(fields) {
				parts := strings.SplitN(fields[i+1], "/", 2)
				if len(parts) == 2 {
					runID = parts[0]
					caseID = parts[1]
				}
				i++
			}
		}
	}
	return modes, seed, runID, caseID
}

func stripRunPrefix(caseID, runID string) string {
	if runID != "" && strings.HasPrefix(caseID, runID+"-") {
		return strings.TrimPrefix(caseID, runID+"-")
	}
	return caseID
}
