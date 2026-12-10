package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/cloud-barista/cm-beetle/cmd/test-cli/internal/diversity"
	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
)

// RunReportDataset is the versioned JSON payload saved in run-data.json.
type RunReportDataset struct {
	SchemaVersion string                `json:"schemaVersion"`
	RunID         string                `json:"runId"`
	Tier          string                `json:"tier"`
	Seed          int64                 `json:"seed"`
	Modes         []string              `json:"modes"`
	BeetleVersion string                `json:"beetleVersion,omitempty"`
	StartedAt     time.Time             `json:"startedAt"`
	FinishedAt    time.Time             `json:"finishedAt"`
	Config        diversity.Config      `json:"config"`
	Results       []CaseExecutionResult `json:"results"`
	Issues        []IssueDraft          `json:"issues"`
}

// WriteRunArtifacts writes masked run-data.json, run-summary.md, and pure 5W1H issues/*.md files.
func WriteRunArtifacts(baseDir string, dataset RunReportDataset) (string, error) {
	runDir := filepath.Join(baseDir, filepath.Base(dataset.RunID))
	issuesDir := filepath.Join(runDir, "issues")
	if err := os.MkdirAll(issuesDir, 0750); err != nil {
		return "", fmt.Errorf("failed to create report directory: %w", err)
	}

	rawJSON, err := json.MarshalIndent(dataset, "", "  ")
	if err != nil {
		return "", fmt.Errorf("failed to marshal run dataset: %w", err)
	}
	maskedJSON, err := artifact.MaskJSONBytes(rawJSON)
	if err != nil {
		return "", fmt.Errorf("failed to mask run dataset (fail-close): %w", err)
	}
	var prettyBuf json.RawMessage = maskedJSON
	prettyJSON, err := json.MarshalIndent(prettyBuf, "", "  ")
	if err != nil {
		prettyJSON = maskedJSON
	}

	if err := os.WriteFile(filepath.Join(runDir, "run-data.json"), prettyJSON, 0600); err != nil {
		return "", fmt.Errorf("failed to write run-data.json: %w", err)
	}

	summaryMD := artifact.MaskString(renderRunSummaryMarkdown(dataset))
	if err := os.WriteFile(filepath.Join(runDir, "run-summary.md"), []byte(summaryMD), 0600); err != nil {
		return "", fmt.Errorf("failed to write run-summary.md: %w", err)
	}

	for _, iss := range dataset.Issues {
		safeName := strings.ReplaceAll(filepath.Base(iss.Fingerprint), ":", "_") + ".md"
		maskedMD := artifact.MaskString(iss.Markdown)
		if err := os.WriteFile(filepath.Join(issuesDir, safeName), []byte(maskedMD), 0600); err != nil {
			return "", fmt.Errorf("failed to write issue draft '%s': %w", safeName, err)
		}
	}

	return runDir, nil
}

func renderRunSummaryMarkdown(d RunReportDataset) string {
	passCount, failCount, skipCount, orphanTotal := 0, 0, 0, 0
	for _, r := range d.Results {
		switch r.Status {
		case "pass":
			passCount++
		case "fail":
			failCount++
		default:
			skipCount++
		}
		orphanTotal += r.OrphanCount
	}

	var b strings.Builder
	fmt.Fprintf(&b, "# Varifier Run Summary (%s)\n\n", d.RunID)
	fmt.Fprintf(&b, "- **Tier**: `%s` | **Seed**: `%d` | **Modes**: `%s`\n", d.Tier, d.Seed, strings.Join(d.Modes, ", "))
	fmt.Fprintf(&b, "- **Results**: Pass `%d`, Fail `%d`, Skipped `%d` | **Total Orphans**: `%d`\n", passCount, failCount, skipCount, orphanTotal)
	fmt.Fprintf(&b, "- **Deduplicated 5W1H Issue Candidates**: `%d`\n\n", len(d.Issues))

	b.WriteString("## Case Matrix\n\n")
	b.WriteString("| Case ID | CSP | Region | Axis | Pipeline | Status | HTTP | Orphans | Duration (ms) |\n")
	b.WriteString("| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: |\n")
	for _, r := range d.Results {
		fmt.Fprintf(&b, "| `%s` | %s | %s | %s | %s | %s | %d | %d | %d |\n",
			r.CaseID, r.CSP, r.Region, r.Axis, r.Pipeline, r.Status, r.HTTPStatus, r.OrphanCount, r.DurationMs)
	}

	if len(d.Issues) > 0 {
		b.WriteString("\n## Deduplicated 5W1H Issue Drafts\n\n")
		for _, iss := range d.Issues {
			fname := strings.ReplaceAll(iss.Fingerprint, ":", "_") + ".md"
			fmt.Fprintf(&b, "- [%s](issues/%s) (%s, %s, occurrences: %d, CSPs: `%s`)\n",
				iss.Title, fname, iss.Subsystem, iss.Category, iss.Occurrences, strings.Join(iss.AffectedCSPs, ", "))
		}
	}
	return b.String()
}

// BuildRecordTestRunReq converts a local dataset into the POST /beetle/testing/runs API payload.
func BuildRecordTestRunReq(d RunReportDataset) artifact.RecordTestRunReq {
	cfgBytes, _ := json.Marshal(d.Config)
	finished := d.FinishedAt
	runStatus := "completed"
	for _, r := range d.Results {
		if r.OrphanCount > 0 {
			runStatus = "aborted"
			break
		}
	}

	cases := make([]artifact.TestCase, 0, len(d.Results))
	for _, r := range d.Results {
		subSummaryBytes, _ := json.Marshal(r.SubRequests)
		cases = append(cases, artifact.TestCase{
			CaseId:            fmt.Sprintf("%s-%s", d.RunID, r.CaseID),
			CSP:               r.CSP,
			Region:            r.Region,
			Zone:              r.Zone,
			DiversityAxis:     r.Axis,
			Status:            r.Status,
			RequestId:         r.RequestID,
			InputArtifactId:   r.InputArtifactID,
			OutputArtifactId:  r.OutputArtifactID,
			SubrequestSummary: subSummaryBytes,
			ErrorMessage:      r.ErrorMessage,
			ReplayCommand:     r.ReplayCommand,
			DurationMs:        r.DurationMs,
			OrphanCount:       r.OrphanCount,
		})
	}

	issues := make([]artifact.TestIssue, 0, len(d.Issues))
	for _, iss := range d.Issues {
		prefixedCaseIDs := make([]string, 0, len(iss.CaseIDs))
		for _, cid := range iss.CaseIDs {
			prefixedCaseIDs = append(prefixedCaseIDs, fmt.Sprintf("%s-%s", d.RunID, cid))
		}
		issues = append(issues, artifact.TestIssue{
			Fingerprint:     iss.Fingerprint,
			Subsystem:       iss.Subsystem,
			Category:        iss.Category,
			TriageStatus:    "draft",
			Title:           iss.Title,
			IssueMarkdown:   iss.Markdown,
			AffectedCSPs:    iss.AffectedCSPs,
			OccurrenceCount: iss.Occurrences,
			CaseIds:         prefixedCaseIDs,
		})
	}

	return artifact.RecordTestRunReq{
		Run: artifact.TestRun{
			RunId:          d.RunID,
			Tier:           d.Tier,
			Modes:          strings.Join(d.Modes, ","),
			Seed:           d.Seed,
			BeetleVersion:  d.BeetleVersion,
			Status:         runStatus,
			ConfigSnapshot: cfgBytes,
			StartedAt:      d.StartedAt,
			FinishedAt:     &finished,
		},
		Cases:  cases,
		Issues: issues,
	}
}
