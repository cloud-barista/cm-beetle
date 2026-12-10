package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/cloud-barista/cm-beetle/cmd/test-cli/internal/diversity"
)

func main() {
	cfgPath := flag.String("config", "testconf/template-test-config.yaml", "path to Varifier test-config.yaml")
	tierFlag := flag.String("tier", "", "override execution tier (dry-run or live)")
	modesFlag := flag.String("modes", "", "override scenario modes (comma-separated: fixed,vertical,horizontal,random)")
	seedFlag := flag.Int64("seed", 0, "override deterministic scenario seed")
	replayFlag := flag.String("replay", "", "replay a specific <runId>/<caseId> case deterministically")
	cspFlag := flag.String("csp", "", "optional comma-separated CSP filter (e.g., aws,azure)")
	maxCasesFlag := flag.Int("max-cases", 0, "override execution.budget.maxTotalCases")
	saveDBFlag := flag.Bool("save-db", false, "persist run, cases, and 5W1H issues to Beetle PostgreSQL API")
	beetleVersionFlag := flag.String("beetle-version", "", "override CM-Beetle version recorded in run and 5W1H drafts")
	verifyIssueFlag := flag.String("verify-issue", "", "re-run failing cases for an issue fingerprint and mark resolved if all pass")
	diffWithFlag := flag.String("diff-with", "", "compare current run results against a previous runId and write run-diff.md")
	flag.Parse()

	if strings.TrimSpace(*replayFlag) != "" && strings.TrimSpace(*verifyIssueFlag) != "" {
		fmt.Fprintln(os.Stderr, "Flags -replay and -verify-issue cannot be used together")
		os.Exit(1)
	}

	cfg, err := diversity.LoadConfig(*cfgPath)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Configuration error: %v\n", err)
		os.Exit(1)
	}
	if strings.TrimSpace(*tierFlag) != "" {
		cfg.Execution.Tier = strings.TrimSpace(*tierFlag)
	}
	if strings.TrimSpace(*modesFlag) != "" {
		var parsedModes []string
		for _, item := range strings.Split(*modesFlag, ",") {
			if m := strings.TrimSpace(item); m != "" {
				parsedModes = append(parsedModes, m)
			}
		}
		cfg.Scenarios.Modes = parsedModes
	}
	if *seedFlag != 0 {
		cfg.Scenarios.Seed = *seedFlag
	}
	if *saveDBFlag {
		cfg.Report.SaveToBeetleDb = true
	}
	if *maxCasesFlag > 0 {
		cfg.Execution.Budget.MaxTotalCases = *maxCasesFlag
	}
	if strings.TrimSpace(*cspFlag) != "" {
		allowed := make(map[string]bool)
		for _, item := range strings.Split(*cspFlag, ",") {
			allowed[strings.ToLower(strings.TrimSpace(item))] = true
		}
		for i := range cfg.Targets {
			cfg.Targets[i].Enabled = allowed[strings.ToLower(strings.TrimSpace(cfg.Targets[i].CSP))]
		}
	}
	if err := cfg.Validate(); err != nil {
		fmt.Fprintf(os.Stderr, "Invalid configuration after flag overrides: %v\n", err)
		os.Exit(1)
	}

	client, err := NewBeetleClient(cfg.Beetle.Endpoint, cfg.Beetle.AuthConfigFile, cfg.Execution.PollIntervalSeconds)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Client initialization error: %v\n", err)
		os.Exit(1)
	}
	client.SetTumblebugEndpoint(cfg.Beetle.TumblebugEndpoint)

	ctx := context.Background()
	var discovered []diversity.TargetConfig
	if cfg.Scenarios.AutoDiscoverRegions && cfg.Execution.Tier == diversity.TierDryRun {
		discovered = client.DiscoverDryRunTargets(ctx, cfg.Targets)
	}

	runID := fmt.Sprintf("run-%s", time.Now().UTC().Format("20060102-150405"))
	var cases []diversity.GeneratedCase
	verifyFP := strings.TrimSpace(*verifyIssueFlag)
	switch {
	case verifyFP != "":
		runID = fmt.Sprintf("verify-%s", time.Now().UTC().Format("20060102-150405"))
		detail, verifyCases, err := BuildVerifyIssueCases(ctx, client, verifyFP, cfg, discovered)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Verify-issue error: %v\n", err)
			os.Exit(1)
		}
		fmt.Printf("Verifying issue %s (%s) across %d linked case(s)\n", detail.Issue.Fingerprint, detail.Issue.TriageStatus, len(verifyCases))
		cases = verifyCases
	case strings.TrimSpace(*replayFlag) != "":
		parts := strings.SplitN(strings.TrimSpace(*replayFlag), "/", 2)
		if len(parts) != 2 {
			fmt.Fprintf(os.Stderr, "Invalid -replay format '%s': expected <runId>/<caseId>\n", *replayFlag)
			os.Exit(1)
		}
		runID = parts[0] + "-replay"
		c, err := diversity.FindReplayCase(parts[0], parts[1], cfg, discovered)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Replay error: %v\n", err)
			os.Exit(1)
		}
		cases = []diversity.GeneratedCase{c}
	default:
		cases, err = diversity.GenerateCases(runID, cfg, discovered)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Case generation error: %v\n", err)
			os.Exit(1)
		}
	}

	startedAt := time.Now().UTC()
	beetleVersion := strings.TrimSpace(*beetleVersionFlag)
	if beetleVersion == "" {
		beetleVersion = client.FetchBeetleVersion(ctx)
	}
	fmt.Printf("Starting Varifier %s (tier=%s, seed=%d, cases=%d)\n", runID, cfg.Execution.Tier, cfg.Scenarios.Seed, len(cases))
	results := RunSuite(ctx, cfg, client, cases)
	finishedAt := time.Now().UTC()

	issues := DeduplicateIssues(runID, beetleVersion, results)
	dataset := RunReportDataset{
		SchemaVersion: "v1",
		RunID:         runID,
		Tier:          cfg.Execution.Tier,
		Seed:          cfg.Scenarios.Seed,
		Modes:         cfg.Scenarios.Modes,
		BeetleVersion: beetleVersion,
		StartedAt:     startedAt,
		FinishedAt:    finishedAt,
		Config:        cfg,
		Results:       results,
		Issues:        issues,
	}

	outDir := cfg.Report.OutputDir
	if strings.TrimSpace(outDir) == "" {
		outDir = "testresult"
	}
	runDir, err := WriteRunArtifacts(outDir, dataset)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Report generation error: %v\n", err)
		os.Exit(1)
	}
	fmt.Printf("Saved run artifacts and %d 5W1H issue draft(s) to %s\n", len(issues), runDir)

	if cfg.Report.SaveToBeetleDb {
		resp, err := client.RecordTestRun(ctx, BuildRecordTestRunReq(dataset))
		if err != nil {
			fmt.Fprintf(os.Stderr, "Failed to save run to Beetle DB: %v\n", err)
			os.Exit(1)
		}
		fmt.Printf("Recorded run %s in Beetle PostgreSQL (cases=%d, issues=%d)\n", resp.RunId, resp.CasesStored, resp.IssuesUpserted)
	}

	if prevRunID := strings.TrimSpace(*diffWithFlag); prevRunID != "" {
		baseline, err := LoadBaselineCases(ctx, client, outDir, prevRunID)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Run diff error: %v\n", err)
			os.Exit(1)
		}
		diff := ComputeRunDiff(prevRunID, runID, baseline, results)
		diffPath, err := WriteRunDiffReport(runDir, diff)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Run diff report error: %v\n", err)
			os.Exit(1)
		}
		fmt.Printf("Saved run diff report to %s (newFailures=%d, fixed=%d, persistent=%d, orphanDelta=%+d)\n",
			diffPath, len(diff.NewFailures), len(diff.FixedCases), len(diff.PersistentFailures), diff.OrphanDelta)
	}

	if verifyFP != "" {
		resolved, err := FinalizeVerifyIssue(ctx, client, verifyFP, runID, beetleVersion, results)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Failed to finalize issue '%s': %v\n", verifyFP, err)
			os.Exit(1)
		}
		if resolved {
			fmt.Printf("Issue %s passed all %d verification case(s) and is now resolved\n", verifyFP, len(results))
		} else {
			fmt.Printf("Issue %s still has failing or orphan cases and remains open\n", verifyFP)
		}
	}
}
