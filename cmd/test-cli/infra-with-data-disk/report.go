/*
Copyright 2024 The Cloud-Barista Authors.
Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at
    http://www.apache.org/licenses/LICENSE-2.0
Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
)

func writeCaseReport(outDir string, rep *CaseReport) (string, error) {
	if err := os.MkdirAll(outDir, 0755); err != nil {
		return "", fmt.Errorf("failed to create report directory '%s': %w", outDir, err)
	}

	mode := "Full E2E"
	if rep.ReadOnly {
		mode = "Read-Only (Stage 0)"
	}
	overall := statusPass
	if !rep.Success {
		overall = statusFail
	}

	var b strings.Builder
	fmt.Fprintf(&b, "# Infra with DataDisk Test Report: %s (%s)\n\n", rep.Case.Name, rep.Case.Csp)
	fmt.Fprintf(&b, "- **CSP / Region**: `%s` / `%s`\n", rep.Case.Csp, rep.Case.Region)
	fmt.Fprintf(&b, "- **Mode**: %s\n", mode)
	fmt.Fprintf(&b, "- **NameSeed**: `%s`\n", rep.NameSeed)
	if rep.InfraID != "" {
		fmt.Fprintf(&b, "- **Infra ID**: `%s`\n", rep.InfraID)
	}
	fmt.Fprintf(&b, "- **Overall Status**: **%s**\n", overall)
	fmt.Fprintf(&b, "- **Duration**: %s\n", rep.Duration.Round(time.Millisecond))
	fmt.Fprintf(&b, "- **Timestamp**: %s\n\n", rep.EndTime.Format(time.RFC3339))

	b.WriteString("| Step | Status | HTTP | Duration | Detail / Error |\n")
	b.WriteString("| :--- | :--- | :---: | :---: | :--- |\n")
	for _, s := range rep.Steps {
		info := s.Detail
		if s.Error != "" {
			if info != "" {
				info += " | "
			}
			info += "ERROR: " + strings.ReplaceAll(s.Error, "\n", " ")
		}
		httpStr := "-"
		if s.HTTPStatus > 0 {
			httpStr = fmt.Sprintf("%d", s.HTTPStatus)
		}
		fmt.Fprintf(&b, "| %s | %s | %s | %s | %s |\n",
			s.Name, s.Status, httpStr, s.Duration.Round(time.Millisecond), info)
	}

	filename := fmt.Sprintf("infra-with-data-disk-%s.md", strings.ToLower(rep.Case.Csp))
	path := filepath.Join(outDir, filename)
	if err := os.WriteFile(path, []byte(b.String()), 0644); err != nil {
		return "", fmt.Errorf("failed to write report '%s': %w", path, err)
	}
	return path, nil
}

func writeSummaryReport(outDir string, reports []*CaseReport, totalDuration time.Duration) (string, error) {
	if err := os.MkdirAll(outDir, 0755); err != nil {
		return "", fmt.Errorf("failed to create report directory '%s': %w", outDir, err)
	}

	var b strings.Builder
	b.WriteString("# Multi-CSP Infra with DataDisk Test Summary\n\n")
	fmt.Fprintf(&b, "- **Generated At**: %s\n", time.Now().Format(time.RFC3339))
	fmt.Fprintf(&b, "- **Total Cases Executed**: %d\n", len(reports))
	fmt.Fprintf(&b, "- **Total Duration**: %s\n\n", totalDuration.Round(time.Millisecond))

	b.WriteString("| # | CSP | Region | Mode | Pass | Fail | Duration | Status |\n")
	b.WriteString("| :---: | :--- | :--- | :--- | :---: | :---: | :---: | :---: |\n")

	for i, rep := range reports {
		passCnt, failCnt := 0, 0
		for _, s := range rep.Steps {
			switch s.Status {
			case statusPass:
				passCnt++
			case statusFail:
				failCnt++
			}
		}
		mode := "Full E2E"
		if rep.ReadOnly {
			mode = "Read-Only"
		}
		overall := statusPass
		if !rep.Success {
			overall = statusFail
		}
		fmt.Fprintf(&b, "| %d | %s | %s | %s | %d | %d | %s | **%s** |\n",
			i+1, rep.Case.Csp, rep.Case.Region, mode, passCnt, failCnt,
			rep.Duration.Round(time.Millisecond), overall)
	}

	path := filepath.Join(outDir, "summary.md")
	if err := os.WriteFile(path, []byte(b.String()), 0644); err != nil {
		return "", fmt.Errorf("failed to write summary '%s': %w", path, err)
	}
	return path, nil
}
