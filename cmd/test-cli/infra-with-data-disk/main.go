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
	"flag"
	"fmt"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/cloud-barista/cm-beetle/pkg/config"
	"github.com/cloud-barista/cm-beetle/pkg/logger"
	"github.com/go-resty/resty/v2"
	"github.com/rs/zerolog/log"
)

var (
	configFile   = flag.String("config", "testconf/test-config.yaml", "Path to test config YAML file")
	readOnlyFlag = flag.Bool("readonly", false, "Run Stage 0 only (Steps 1-4, zero CSP provisioning cost)")
	cspFlag      = flag.String("csp", "", "Comma-separated CSP filter (e.g. aws or aws,azure)")
	allFlag      = flag.Bool("all", false, "Run all configured CSP cases regardless of execute flag")
	nameSeedFlag = flag.String("nameseed", "", "Optional base nameSeed override")
)

func init() {
	config.Init()
	l := logger.NewLogger(logger.Config{
		LogLevel:          config.Beetle.LogLevel,
		LogWriter:         config.Beetle.LogWriter,
		LogFilePath:       config.Beetle.LogFile.Path,
		MaxSize:           config.Beetle.LogFile.MaxSize,
		MaxBackups:        config.Beetle.LogFile.MaxBackups,
		MaxAge:            config.Beetle.LogFile.MaxAge,
		Compress:          config.Beetle.LogFile.Compress,
		LogMaskingEnabled: config.Beetle.LogMaskingEnabled,
	})
	log.Logger = *l
}

func checkBeetleReadiness(client *resty.Client, endpoint string) error {
	resp, err := client.R().Get("/beetle/readyz")
	if err != nil {
		return fmt.Errorf("cannot reach Beetle at %s: %w", endpoint, err)
	}
	if resp.StatusCode() != http.StatusOK {
		return fmt.Errorf("Beetle readiness check at %s returned HTTP %d: %s", endpoint, resp.StatusCode(), resp.String())
	}
	return nil
}

func main() {
	flag.Parse()

	cfg, err := loadConfig(*configFile)
	if err != nil {
		log.Fatal().Err(err).Msg("Failed to load test config")
	}

	sourceInfra, baseSeed, err := loadRecommendationRequest(cfg.Beetle.RequestBodyFile)
	if err != nil {
		log.Fatal().Err(err).Msg("Failed to load recommendation request fixture")
	}
	if strings.TrimSpace(*nameSeedFlag) != "" {
		baseSeed = strings.TrimSpace(*nameSeedFlag)
	}

	cases := filterCases(cfg.Test.Cases, *cspFlag, *allFlag)
	if len(cases) == 0 {
		log.Fatal().Msg("No CSP test cases selected (set execute: true in config, or pass -csp / -all)")
	}

	client := resty.New()
	client.SetTimeout(60 * time.Minute)
	client.SetBaseURL(cfg.Beetle.Endpoint)

	if err := checkBeetleReadiness(client, cfg.Beetle.Endpoint); err != nil {
		log.Fatal().Err(err).Msg("CM-Beetle readiness check failed")
	}

	authCfg, hasAuth, err := loadAuthConfig(cfg.Beetle.AuthConfigFile)
	if err != nil {
		log.Fatal().Err(err).Msg("Failed to load auth config")
	}
	if hasAuth {
		client.SetBasicAuth(authCfg.BeetleApiUsername, authCfg.BeetleApiPassword)
		log.Info().Msg("Basic Auth configured for Beetle API")
	}

	runner := &Runner{
		Client:      client,
		NamespaceID: cfg.Beetle.NamespaceID,
		ReadOnly:    *readOnlyFlag,
	}

	runStart := time.Now()
	reports := make([]*CaseReport, len(cases))
	isParallel := strings.EqualFold(cfg.Test.Set.Mode, "parallel")
	stagger := time.Duration(cfg.Test.Set.StartDelaySeconds) * time.Second

	if isParallel {
		var wg sync.WaitGroup
		for i, tc := range cases {
			wg.Add(1)
			go func(idx int, target TestCase, delay time.Duration) {
				defer wg.Done()
				if delay > 0 {
					time.Sleep(delay)
				}
				seed := fmt.Sprintf("%s%02d", baseSeed, idx+1)
				log.Info().Msgf("[%d/%d] Starting %s (%s/%s, readOnly=%v, nameSeed=%s)",
					idx+1, len(cases), target.Name, target.Csp, target.Region, *readOnlyFlag, seed)
				reports[idx] = runner.RunCase(target, seed, sourceInfra)
			}(i, tc, time.Duration(i)*stagger)
		}
		wg.Wait()
	} else {
		for i, tc := range cases {
			seed := fmt.Sprintf("%s%02d", baseSeed, i+1)
			log.Info().Msgf("[%d/%d] Starting %s (%s/%s, readOnly=%v, nameSeed=%s)",
				i+1, len(cases), tc.Name, tc.Csp, tc.Region, *readOnlyFlag, seed)
			reports[i] = runner.RunCase(tc, seed, sourceInfra)
		}
	}

	totalDuration := time.Since(runStart)
	failedCases := 0
	for _, rep := range reports {
		if rep == nil {
			continue
		}
		if !rep.Success {
			failedCases++
		}
		path, err := writeCaseReport("testresult", rep)
		if err != nil {
			log.Error().Err(err).Msgf("Failed to write report for %s", rep.Case.Csp)
		} else {
			log.Info().Msgf("Report written: %s (success=%v)", path, rep.Success)
		}
	}

	summaryPath, err := writeSummaryReport("testresult", reports, totalDuration)
	if err != nil {
		log.Error().Err(err).Msg("Failed to write summary report")
	} else {
		log.Info().Msgf("Summary written: %s", summaryPath)
	}

	if failedCases > 0 {
		log.Error().Msgf("Test suite completed with %d/%d failed case(s)", failedCases, len(cases))
		os.Exit(1)
	}
	log.Info().Msgf("All %d case(s) PASSED in %s", len(cases), totalDuration.Round(time.Millisecond))
}
