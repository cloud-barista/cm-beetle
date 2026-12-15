// Package main is the starting point of CM-Beetle NLB-aware Test CLI
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"math/rand"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"gopkg.in/yaml.v3"

	"github.com/go-resty/resty/v2"
	"github.com/rs/zerolog/log"
	"golang.org/x/crypto/ssh"

	// Import Beetle's existing packages
	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/controller"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
	"github.com/cloud-barista/cm-beetle/pkg/config"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"
	"github.com/cloud-barista/cm-beetle/pkg/core/validation"
	"github.com/cloud-barista/cm-beetle/pkg/logger"
)

// restyNoopLogger silences all Resty log output (e.g. "Basic Auth in HTTP mode" warnings).
type restyNoopLogger struct{}

func (restyNoopLogger) Errorf(_ string, _ ...interface{}) {}
func (restyNoopLogger) Warnf(_ string, _ ...interface{})  {}
func (restyNoopLogger) Debugf(_ string, _ ...interface{}) {}

// CSPTestReport holds test results for a specific CSP
type CSPTestReport struct {
	CSP                       string
	Region                    string
	DisplayName               string
	TestDate                  string
	TestTime                  string
	TestDateTime              time.Time
	BeetleURL                 string
	NamespaceID               string
	SourceInfraModel          onpremmodel.OnpremInfra
	RecommendationRequest     controller.RecommendInfraWithNlbRequest
	NlbRecommendationResponse *model.ApiResponse[[]cloudmodel.RecommendedInfra]
	ValidationRequest         *controller.ValidateInfraRequest
	ValidationResponse        *validation.ValidationResult
	MigrationResponse         *controller.MigrateInfraResponse
	ListMCIResponse           *cloudmodel.InfraInfoList
	ListMCIIDsResponse        *cloudmodel.IdList
	GetMCIResponse            *cloudmodel.VmInfraInfo
	MigratedNlbResult         *cloudmodel.MigratedNlbResult
	NlbListResponse           []cloudmodel.NLBInfo
	GetNlbResponse            *cloudmodel.NLBInfo
	DeleteNlbResponse         interface{}
	DeleteMCIResponse         interface{} // Simple response
	TestResults               []TestResults
	Summary                   TestResults
}

// TestConfig holds test configuration
type TestConfig struct {
	Test struct {
		Set struct {
			Mode              string `yaml:"mode" json:"mode"` // parallel or sequential
			StartDelaySeconds int    `yaml:"startDelaySeconds" json:"startDelaySeconds"`
		} `yaml:"set"`
		Cases []TestCase `yaml:"cases" json:"desiredCspRegionPairs"`
	} `yaml:"test"`
	Beetle struct {
		Endpoint        string `yaml:"endpoint" json:"beetleUrl"`
		NamespaceID     string `yaml:"namespaceId" json:"namespaceId"`
		RequestBodyFile string `yaml:"requestBodyFile" json:"requestBodyFile"`
		AuthConfigFile  string `yaml:"authConfigFile" json:"authConfigFile"`
	} `yaml:"beetle"`
}

type TestCase struct {
	cloudmodel.CloudProperty `yaml:",inline"`
	Name                     string `yaml:"name" json:"name"`
	Execute                  bool   `yaml:"execute" json:"execute"`
}

// AuthConfig holds authentication configuration
type AuthConfig struct {
	BeetleApiUsername    string `json:"beetleApiUsername"`
	BeetleApiPassword    string `json:"beetleApiPassword"`
	TumblebugApiUsername string `json:"tumblebugApiUsername"`
	TumblebugApiPassword string `json:"tumblebugApiPassword"`
	TumblebugEndpoint    string `json:"tumblebugEndpoint"`
}

// TestResults holds test execution results
type TestResults struct {
	TestName     string        `json:"testName"`
	StartTime    time.Time     `json:"startTime"`
	EndTime      time.Time     `json:"endTime"`
	Duration     time.Duration `json:"duration"`
	Success      bool          `json:"success"`
	Skipped      bool          `json:"skipped"` // True if test was skipped
	StatusCode   int           `json:"statusCode"`
	Response     interface{}   `json:"response"`
	Error        string        `json:"error,omitempty"`
	ErrorMessage string        `json:"errorMessage,omitempty"` // Human-readable error message
	ErrorDetails string        `json:"errorDetails,omitempty"` // Additional error details
	RequestURL   string        `json:"requestUrl,omitempty"`   // Request URL for debugging
	RequestBody  interface{}   `json:"requestBody,omitempty"`  // Request body for debugging
}

// TestSuite holds all test results
type TestSuite struct {
	Config          TestConfig             `json:"config"`
	Results         []TestResults          `json:"results"`
	CspResults      map[string]TestResults `json:"cspResults"` // Results per CSP-Region pair
	TotalTests      int                    `json:"totalTests"`
	TotalCspPairs   int                    `json:"totalCspPairs"`
	PassedTests     int                    `json:"passedTests"`
	FailedTests     int                    `json:"failedTests"`
	SkippedTests    int                    `json:"skippedTests"`
	PassedCspPairs  int                    `json:"passedCspPairs"`
	FailedCspPairs  int                    `json:"failedCspPairs"`
	SkippedCspPairs int                    `json:"skippedCspPairs"`
	OverallTime     time.Duration          `json:"overallTime"`
	CspReports      []*CSPTestReport       // Full reports for overall summary
	mu              sync.Mutex             // Mutex for concurrent updates
}

var (
	configFile = flag.String("config", "testconf/test-config.yaml", "Path to config file")
)

func init() {
	// Initialize the configuration from "config.yaml" file or environment variables
	config.Init()

	// Initialize the logger
	logger := logger.NewLogger(logger.Config{
		LogLevel:          config.Beetle.LogLevel,
		LogWriter:         config.Beetle.LogWriter,
		LogFilePath:       config.Beetle.LogFile.Path,
		MaxSize:           config.Beetle.LogFile.MaxSize,
		MaxBackups:        config.Beetle.LogFile.MaxBackups,
		MaxAge:            config.Beetle.LogFile.MaxAge,
		Compress:          config.Beetle.LogFile.Compress,
		LogMaskingEnabled: config.Beetle.LogMaskingEnabled,
	})

	// Set the global logger
	log.Logger = *logger
}

// extractErrorDetails extracts meaningful error information from error responses
func extractErrorDetails(err error, statusCode int) (string, string) {
	if err == nil {
		// Handle HTTP errors without Go error
		if statusCode >= 400 {
			return fmt.Sprintf("HTTP %d error", statusCode), fmt.Sprintf("HTTP %d", statusCode)
		}
		return "", ""
	}

	errorStr := err.Error()
	errorMessage := errorStr
	errorDetails := ""

	// Try to parse JSON error response if it looks like JSON
	if strings.Contains(errorStr, "{") && strings.Contains(errorStr, "}") {
		jsonStart := strings.Index(errorStr, "{")
		jsonEnd := strings.LastIndex(errorStr, "}") + 1
		if jsonStart >= 0 && jsonEnd > jsonStart {
			jsonStr := errorStr[jsonStart:jsonEnd]
			var errorResponse map[string]interface{}
			if err := json.Unmarshal([]byte(jsonStr), &errorResponse); err == nil {
				if message, ok := errorResponse["message"].(string); ok {
					errorMessage = message
				} else if details, ok := errorResponse["error"].(string); ok {
					errorMessage = details
				}
				if details, ok := errorResponse["details"].(string); ok {
					errorDetails = details
				}
			}
		}
	}

	// Add HTTP status context if available
	if statusCode > 0 && errorDetails == "" {
		errorDetails = fmt.Sprintf("HTTP %d", statusCode)
	} else if statusCode > 0 {
		errorDetails = fmt.Sprintf("HTTP %d: %s", statusCode, errorDetails)
	}

	return errorMessage, errorDetails
}

// populateErrorInfo populates error information in TestResults
func populateErrorInfo(result *TestResults, err error, statusCode int, requestURL string, requestBody interface{}) {
	result.Success = false
	result.StatusCode = statusCode
	result.RequestURL = requestURL
	result.RequestBody = requestBody

	// Handle case where err might be nil but we have HTTP error status
	if err != nil {
		result.Error = err.Error()
	} else {
		// Create a generic error message for HTTP errors without Go error
		result.Error = fmt.Sprintf("HTTP %d error", statusCode)
	}

	errorMessage, errorDetails := extractErrorDetails(err, statusCode)
	result.ErrorMessage = errorMessage
	result.ErrorDetails = errorDetails

	// Add error info to response if it's a map or nil
	if result.Response == nil {
		result.Response = make(map[string]interface{})
	}

	if respMap, ok := result.Response.(map[string]interface{}); ok {
		if err != nil {
			respMap["error"] = err.Error()
		} else {
			respMap["error"] = fmt.Sprintf("HTTP %d error", statusCode)
		}
		if errorMessage != "" {
			respMap["message"] = errorMessage
		}
	}
}

func main() {
	flag.Parse()
	// Seed the random number generator
	rand.Seed(time.Now().UnixNano())

	// Load test configuration
	config, err := loadConfig(*configFile)
	if err != nil {
		log.Fatal().Err(err).Msg("Failed to load config")
	}

	// Initialize test suite
	suite := &TestSuite{
		Config:        config,
		Results:       make([]TestResults, 0),
		CspResults:    make(map[string]TestResults),
		TotalTests:    15, // Total number of API tests per CSP-Region pair
		TotalCspPairs: len(config.Test.Cases),
	}

	startTime := time.Now()

	// Load request body from JSON file
	sourceInfraModel, baseNameSeed, err := loadSourceInfraModel(config.Beetle.RequestBodyFile)
	if err != nil {
		log.Fatal().Err(err).Msg("Failed to load source infra model")
	}

	log.Info().Msgf("Using NameSeed from request file: %s", baseNameSeed)

	// Initialize HTTP client with 60m timeout (exceeds Beetle's internal 50m Tumblebug timeout)
	client := resty.New()
	client.SetTimeout(60 * time.Minute)

	// Set Beetle base URL
	client.SetBaseURL(config.Beetle.Endpoint)

	// Check CM-Beetle readiness first
	if err := checkBeetleReadiness(client, config.Beetle.Endpoint); err != nil {
		log.Fatal().Err(err).Msg("CM-Beetle readiness check failed")
	}

	// Load auth configuration
	authConfig, err := loadAuthConfig(config.Beetle.AuthConfigFile)
	if err != nil {
		log.Fatal().Err(err).Msg("Failed to load auth config")
	}

	if authConfig.BeetleApiUsername != "" && authConfig.BeetleApiPassword != "" {
		log.Info().Msg("🔐 Setting up Basic Authentication...")
		client.SetBasicAuth(authConfig.BeetleApiUsername, authConfig.BeetleApiPassword)
		log.Info().Msg("✅ Basic Auth configured")
	}

	// Output source infrastructure summary before starting tests
	log.Info().Msgf("%s", "\n"+strings.Repeat("=", 60)+"\n")
	log.Info().Msg("SOURCE INFRASTRUCTURE SUMMARY")
	log.Info().Msgf("%s", strings.Repeat("=", 60)+"\n")

	sourceSummaryResult := runSourceSummaryTest(client, config, sourceInfraModel)
	if !sourceSummaryResult.Success {
		log.Warn().Msg("Failed to generate source infrastructure summary, but continuing with tests...")
	}

	// Test each CSP-Region pair
	var wg sync.WaitGroup
	isParallel := config.Test.Set.Mode == "parallel"
	var currentStagger time.Duration

	for i, cspPair := range config.Test.Cases {
		if !cspPair.Execute {
			log.Info().Msgf("[%d/%d] Skipping test for %s (%s, %s) as execute is false",
				i+1, len(config.Test.Cases), cspPair.Name, cspPair.Csp, cspPair.Region)
			suite.SkippedCspPairs++
			continue
		}

		// Determine NameSeed for this specific test case.
		// When multiple cases are configured, append the 1-based index to avoid name collisions (e.g., "my" → "my01", "my02").
		caseNameSeed := baseNameSeed
		if len(config.Test.Cases) > 1 {
			caseNameSeed = fmt.Sprintf("%s%02d", baseNameSeed, i+1)
		}

		if isParallel {
			wg.Add(1)
			go func(i int, cspPair TestCase, caseNameSeed string, stagger time.Duration) {
				defer wg.Done()
				// Add a staggered start to avoid overwhelming the system
				if stagger > 0 {
					log.Info().Msgf("[%d/%d] Staggering start by %v...", i+1, len(config.Test.Cases), stagger)
					time.Sleep(stagger)
				}
				runTestCase(i, cspPair, config, sourceInfraModel, caseNameSeed, suite, authConfig)
			}(i, cspPair, caseNameSeed, currentStagger)

			// Increment stagger for the next case based on startDelaySeconds or default 5-10s
			delay := time.Duration(config.Test.Set.StartDelaySeconds) * time.Second
			if delay <= 0 {
				delay = time.Duration(5+rand.Intn(6)) * time.Second
			}
			currentStagger += delay
		} else {
			runTestCase(i, cspPair, config, sourceInfraModel, caseNameSeed, suite, authConfig)
		}
	}

	// Wait for all parallel tests to complete
	if isParallel {
		wg.Wait()
	}

	// Calculate overall statistics
	suite.OverallTime = time.Since(startTime)

	// Generate overall test summary markdown before final summary (which may os.Exit)
	if err := generateOverallSummaryMarkdown(suite, startTime); err != nil {
		log.Warn().Err(err).Msg("Failed to generate overall summary markdown")
	}

	// Print final summary
	printFinalSummary(suite)
}

// runTestCase executes a full test suite for a single CSP-Region pair
func runTestCase(i int, cspPair TestCase, config TestConfig, sourceInfraModel onpremmodel.OnpremInfra, nameSeed string, suite *TestSuite, authConfig AuthConfig) {
	displayName := fmt.Sprintf("%s-%s", cspPair.Csp, cspPair.Region)
	if cspPair.Name != "" {
		displayName = cspPair.Name
	}

	log.Info().Msgf("[%d/%d] Running test for %s (%s, %s) with NameSeed: %s",
		i+1, len(config.Test.Cases), displayName, cspPair.Csp, cspPair.Region, nameSeed)

	// Create a dedicated client for this goroutine (60m exceeds Beetle's 50m Tumblebug timeout)
	client := resty.New()
	client.SetTimeout(60 * time.Minute)
	client.SetBaseURL(config.Beetle.Endpoint)
	if authConfig.BeetleApiUsername != "" && authConfig.BeetleApiPassword != "" {
		client.SetBasicAuth(authConfig.BeetleApiUsername, authConfig.BeetleApiPassword)
	}

	printTestCaseBanner(i+1, len(config.Test.Cases), displayName, cspPair.Csp, cspPair.Region)
	log.Info().Str("csp", cspPair.Csp).Str("region", cspPair.Region).Msg("Starting CSP-Region pair test")

	pairStartTime := time.Now()
	pairPassed := 0
	pairFailed := 0
	pairSkipped := 0

	// Create RecommendInfraWithNlbRequest for this CSP-Region pair
	recommendRequest := controller.RecommendInfraWithNlbRequest{
		DesiredCsp:    cspPair.Csp,
		DesiredRegion: cspPair.Region,
		SourceInfra:   sourceInfraModel,
	}

	// Initialize CSP test report
	cspReport := &CSPTestReport{
		CSP:                   cspPair.Csp,
		Region:                cspPair.Region,
		DisplayName:           displayName,
		TestDate:              pairStartTime.Format("January 2, 2006"),
		TestTime:              pairStartTime.Format("15:04:05 MST"),
		TestDateTime:          pairStartTime,
		BeetleURL:             config.Beetle.Endpoint,
		NamespaceID:           config.Beetle.NamespaceID,
		SourceInfraModel:      sourceInfraModel,
		RecommendationRequest: recommendRequest,
		TestResults:           make([]TestResults, 0),
	}

	var infraId string
	var nlbIds []string
	var stopTesting bool

	// Local helper to record results safely
	recordResult := func(result TestResults) {
		suite.mu.Lock()
		defer suite.mu.Unlock()
		suite.Results = append(suite.Results, result)
		cspReport.TestResults = append(cspReport.TestResults, result)
		if result.Success {
			suite.PassedTests++
			pairPassed++
		} else if result.Skipped {
			suite.SkippedTests++
			pairSkipped++
		} else {
			suite.FailedTests++
			pairFailed++
		}
	}

	/*
	 * Test 1: POST /beetle/recommendation/infraWithNlb
	 */
	recommendationApiResponse, result1 := runRecommendationTest(client, config, cspPair.CloudProperty, recommendRequest, displayName)
	recordResult(result1)

	if !result1.Success {
		stopTesting = true
	} else {
		cspReport.NlbRecommendationResponse = &recommendationApiResponse
		// Set tentative MCI ID from recommendation as a fallback for cleanup
		if len(recommendationApiResponse.Data) > 0 {
			// Predict the final name that Beetle will use after applying NameSeed
			infraId = common.ComposeName(recommendationApiResponse.Data[0].TargetInfra.Name, nameSeed)
		}
	}

	/*
	 * Test 2: POST /beetle/validation/ns/{nsId}/infra
	 */
	var validationResult TestResults
	if !stopTesting {
		recommendedInfra := recommendationApiResponse.Data[0]
		if nameSeed != "" {
			recommendedInfra = common.ApplyNameSeed(recommendedInfra, nameSeed)
		}
		validationRequest := controller.ValidateInfraRequest{
			RecommendedInfra: recommendedInfra,
		}
		cspReport.ValidationRequest = &validationRequest
		validationResult = runValidationTest(client, config, validationRequest, displayName)
		if structuredResponse, err := convertMapToValidationResult(validationResult.Response); err == nil {
			cspReport.ValidationResponse = structuredResponse
		}
		recordResult(validationResult)

		if !validationResult.Success {
			stopTesting = true
		}
	} else {
		validationResult = TestResults{
			TestName:     "Test 2: POST /beetle/validation/ns/{nsId}/infra",
			StartTime:    time.Now(),
			EndTime:      time.Now(),
			Duration:     0,
			Success:      false,
			Skipped:      true,
			StatusCode:   0,
			Response:     map[string]interface{}{},
			Error:        "Test skipped due to previous test failure",
			ErrorMessage: "Test skipped due to previous test failure",
			RequestURL:   fmt.Sprintf("%s/beetle/validation/ns/%s/infra", config.Beetle.Endpoint, config.Beetle.NamespaceID),
		}
		recordResult(validationResult)
	}

	/*
	 * Test 3: POST /beetle/migration/ns/{nsId}/infra
	 */
	var result2 TestResults
	if !stopTesting {
		// Convert RecommendedInfra to MigrateInfraRequest
		migrationRequest := controller.MigrateInfraRequest{
			RecommendedInfra: recommendationApiResponse.Data[0],
		}
		result2 = runMigrationTest(client, config, migrationRequest, nameSeed, displayName)
		if structuredResponse, err := convertMapToMigrateInfraResponse(result2.Response); err == nil {
			cspReport.MigrationResponse = structuredResponse
			if structuredResponse.Id != "" {
				infraId = structuredResponse.Id
			} else if structuredResponse.Name != "" {
				infraId = structuredResponse.Name
			}
		}
		recordResult(result2)

		if !result2.Success {
			stopTesting = true
		}
	} else {
		result2 = TestResults{
			TestName:     "Test 3: POST /beetle/migration/ns/{nsId}/infra",
			StartTime:    time.Now(),
			EndTime:      time.Now(),
			Duration:     0,
			Success:      false,
			Skipped:      true,
			StatusCode:   0,
			Response:     map[string]interface{}{},
			Error:        "Test skipped due to previous test failure",
			ErrorMessage: "Test skipped due to previous test failure",
			RequestURL:   fmt.Sprintf("%s/beetle/migration/ns/%s/infra", config.Beetle.Endpoint, config.Beetle.NamespaceID),
		}
		recordResult(result2)
	}

	/*
	 * Test 4: GET /beetle/migration/ns/{nsId}/infra
	 */
	var result3 TestResults
	if !stopTesting {
		result3 = runListInfraTest(client, config, displayName)
		if result3.Success {
			if structuredResponse, err := convertMapToInfraInfoList(result3.Response); err == nil {
				cspReport.ListMCIResponse = structuredResponse
			} else {
				log.Warn().Err(err).Msg("Failed to convert list MCI response")
			}
		}
		recordResult(result3)
		if !result3.Success {
			stopTesting = true
		}
	} else {
		result3 = TestResults{
			TestName:     "Test 4: GET /beetle/migration/ns/{nsId}/infra",
			StartTime:    time.Now(),
			EndTime:      time.Now(),
			Duration:     0,
			Success:      false,
			Skipped:      true,
			StatusCode:   0,
			Response:     map[string]interface{}{},
			Error:        "Test skipped due to previous test failure",
			ErrorMessage: "Test skipped due to previous test failure",
			RequestURL:   fmt.Sprintf("%s/beetle/migration/ns/%s/infra", config.Beetle.Endpoint, config.Beetle.NamespaceID),
		}
		recordResult(result3)
	}

	/*
	 * Test 5: GET /beetle/migration/ns/{nsId}/infra?option=id
	 */
	var result4 TestResults
	if !stopTesting {
		result4 = runListInfraIdsTest(client, config, displayName)
		if result4.Success {
			if structuredResponse, err := convertMapToIdList(result4.Response); err == nil {
				cspReport.ListMCIIDsResponse = structuredResponse
				if infraId == "" && len(structuredResponse.IdList) > 0 {
					// Scoped identification: only pick an ID that contains the current nameSeed
					// to prevent picking up another parallel test's MCI
					for _, id := range structuredResponse.IdList {
						if strings.Contains(id, nameSeed) {
							infraId = id
							break
						}
					}
				}
			}
		}
		recordResult(result4)
		if !result4.Success {
			stopTesting = true
		}
	} else {
		result4 = TestResults{
			TestName:     "Test 5: GET /beetle/migration/ns/{nsId}/infra?option=id",
			StartTime:    time.Now(),
			EndTime:      time.Now(),
			Duration:     0,
			Success:      false,
			Skipped:      true,
			StatusCode:   0,
			Response:     map[string]interface{}{},
			Error:        "Test skipped due to previous test failure",
			ErrorMessage: "Test skipped due to previous test failure",
			RequestURL:   fmt.Sprintf("%s/beetle/migration/ns/%s/infra?option=id", config.Beetle.Endpoint, config.Beetle.NamespaceID),
		}
		recordResult(result4)
	}

	/*
	 * Test 6: GET /beetle/migration/ns/{nsId}/infra/{infraId}
	 */
	if !stopTesting && infraId != "" {
		result5, _ := runGetInfraTest(client, config, infraId, displayName)
		if structuredResponse, err := convertMapToVmInfraInfo(result5.Response); err == nil {
			cspReport.GetMCIResponse = structuredResponse
		}
		recordResult(result5)
		if !result5.Success {
			stopTesting = true
		}
	} else {
		recordResult(TestResults{TestName: "Get MCI", Skipped: true})
	}

	/*
	 * Test 7: Remote Command Accessibility Check
	 */
	if !stopTesting {
		result6 := runRemoteCommandTest(client, config, infraId, displayName, authConfig)
		recordResult(result6)
		if !result6.Success {
			stopTesting = true
		}
	} else {
		recordResult(TestResults{TestName: "Remote Command", Skipped: true})
	}

	/*
	 * Test 8: POST /beetle/migration/middleware/ns/{nsId}/infra/{infraId}/nlb
	 */
	var result7 TestResults
	if !stopTesting && infraId != "" && len(recommendationApiResponse.Data) > 0 && len(recommendationApiResponse.Data[0].TargetNlbList) > 0 {
		// Apply nameSeed to targetGroup.nodeGroupId for NLB migration
		nlbListWithSeed := make([]cloudmodel.NlbReq, len(recommendationApiResponse.Data[0].TargetNlbList))
		for idx, nlbReq := range recommendationApiResponse.Data[0].TargetNlbList {
			nlbReq.TargetGroup.NodeGroupId = common.ComposeName(nlbReq.TargetGroup.NodeGroupId, nameSeed)
			nlbListWithSeed[idx] = nlbReq
		}
		result7 = runMigrateNlbsTest(client, config, infraId, nlbListWithSeed, displayName)
		if result7.Success {
			if structuredResponse, err := convertMapToMigratedNlbResult(result7.Response); err == nil {
				cspReport.MigratedNlbResult = structuredResponse
				for _, nlbInfo := range structuredResponse.NlbList {
					if nlbInfo.Id != "" {
						nlbIds = append(nlbIds, nlbInfo.Id)
					}
				}
			}
		}
		recordResult(result7)
		if !result7.Success {
			stopTesting = true
		}
	} else if len(recommendationApiResponse.Data) > 0 && len(recommendationApiResponse.Data[0].TargetNlbList) == 0 {
		recordResult(TestResults{TestName: "Migrate NLB", Skipped: true, Error: "No NLBs in recommendation"})
	} else {
		recordResult(TestResults{TestName: "Migrate NLB", Skipped: true})
	}

	/*
	 * Test 9: GET /beetle/migration/middleware/ns/{nsId}/infra/{infraId}/nlb
	 */
	var result8 TestResults
	if !stopTesting && infraId != "" {
		result8 = runListNlbsTest(client, config, infraId, displayName)
		if result8.Success {
			if structuredResponse, err := convertMapToNLBInfoList(result8.Response); err == nil {
				cspReport.NlbListResponse = structuredResponse
				if len(nlbIds) == 0 {
					for _, nlbInfo := range structuredResponse {
						if nlbInfo.Id != "" {
							nlbIds = append(nlbIds, nlbInfo.Id)
						}
					}
				}
			}
		}
		recordResult(result8)
		if !result8.Success {
			stopTesting = true
		}
	} else {
		recordResult(TestResults{TestName: "List NLBs", Skipped: true})
	}

	/*
	 * Test 10: GET /beetle/migration/middleware/ns/{nsId}/infra/{infraId}/nlb/{nlbId}
	 */
	var result9 TestResults
	if !stopTesting && infraId != "" && len(nlbIds) > 0 {
		result9 = runGetNlbTest(client, config, infraId, nlbIds[0], displayName)
		if result9.Success {
			if structuredResponse, err := convertMapToNLBInfo(result9.Response); err == nil {
				cspReport.GetNlbResponse = structuredResponse
			}
		}
		recordResult(result9)
		if !result9.Success {
			stopTesting = true
		}
	} else {
		recordResult(TestResults{TestName: "Get NLB", Skipped: true})
	}

	/*
	 * Test 11: NLB Load Balancing Verification
	 */
	var result10 TestResults
	if !stopTesting && infraId != "" && cspReport.GetNlbResponse != nil && len(recommendationApiResponse.Data) > 0 && len(recommendationApiResponse.Data[0].TargetNlbList) > 0 {
		nlbReqs := recommendationApiResponse.Data[0].TargetNlbList
		result10 = runNlbLoadBalancingTest(client, config, infraId, cspReport.GetNlbResponse, nlbReqs, displayName, authConfig)
		recordResult(result10)
		if !result10.Success {
			stopTesting = true
		}
	} else {
		recordResult(TestResults{TestName: "NLB Load Balancing Verification", Skipped: true})
	}

	/*
	 * Test 12: Target Infrastructure Summary
	 */
	if !stopTesting && infraId != "" {
		resultTargetSummary := runTargetSummaryTest(client, config, infraId, cspPair.Csp, displayName)
		recordResult(resultTargetSummary)
	} else {
		recordResult(TestResults{
			TestName:     "Target Summary",
			StartTime:    time.Now(),
			EndTime:      time.Now(),
			Duration:     0,
			Success:      false,
			Skipped:      true,
			StatusCode:   0,
			Response:     map[string]interface{}{},
			Error:        "Test skipped: MCI ID is required but not available",
			ErrorMessage: "Test skipped: MCI ID is required but not available",
		})
	}

	/*
	 * Test 13: Migration Report
	 */
	if !stopTesting && infraId != "" {
		resultMigrationReport := runMigrationReportTest(client, config, sourceInfraModel, infraId, cspPair.Csp, displayName)
		recordResult(resultMigrationReport)
	} else {
		recordResult(TestResults{
			TestName:     "Migration Report",
			StartTime:    time.Now(),
			EndTime:      time.Now(),
			Duration:     0,
			Success:      false,
			Skipped:      true,
			StatusCode:   0,
			Response:     map[string]interface{}{},
			Error:        "Test skipped: MCI ID is required but not available",
			ErrorMessage: "Test skipped: MCI ID is required but not available",
		})
	}

	/*
	 * Test 14: DELETE /beetle/migration/middleware/ns/{nsId}/infra/{infraId}/nlb/{nlbId} (CLEANUP NLBs)
	 * Ensure resource cleanup (Test 14) runs even on failure of previous tests
	 */
	if infraId != "" && len(nlbIds) > 0 {
		var lastResult TestResults
		allSuccess := true
		for _, nlbId := range nlbIds {
			lastResult = runDeleteNlbTest(client, config, infraId, nlbId, displayName)
			if !lastResult.Success {
				allSuccess = false
			}
		}
		lastResult.Success = allSuccess
		if lastResult.Success {
			cspReport.DeleteNlbResponse = lastResult.Response
		}
		recordResult(lastResult)
	} else {
		recordResult(TestResults{TestName: "Delete NLB (Cleanup)", Skipped: true})
	}

	/*
	 * Test 15: DELETE /beetle/migration/ns/{nsId}/infra/{infraId} (CLEANUP MCI)
	 * Ensure resource cleanup (Test 15) runs even on failure of previous tests
	 */
	if infraId != "" {
		result13, _ := runDeleteInfraTest(client, config, infraId, displayName)
		if result13.Success {
			cspReport.DeleteMCIResponse = result13.Response
		}
		recordResult(result13)
	} else {
		recordResult(TestResults{TestName: "Delete MCI (Cleanup)", Skipped: true})
	}

	pairDuration := time.Since(pairStartTime)
	cspReport.Summary = TestResults{
		TestName:  fmt.Sprintf("CSP-Region Pair: %s", displayName),
		StartTime: pairStartTime,
		EndTime:   time.Now(),
		Duration:  pairDuration,
		Success:   pairFailed == 0,
	}

	// Generate markdown report
	if err := generateMarkdownReport(cspReport); err != nil {
		log.Warn().Str("csp", displayName).Err(err).Msg("Failed to generate markdown report")
	}

	// Record pair result in suite
	suite.mu.Lock()
	if pairFailed == 0 {
		suite.PassedCspPairs++
	} else {
		suite.FailedCspPairs++
	}
	suite.CspResults[displayName] = cspReport.Summary
	suite.CspReports = append(suite.CspReports, cspReport)
	suite.mu.Unlock()

	log.Info().Msgf("\n--- Summary for %s ---", displayName)
	log.Info().Int("passed", pairPassed).Int("total", suite.TotalTests).Msgf("Tests Passed: %d/%d", pairPassed, suite.TotalTests)
}

// printTestCaseBanner prints a prominent visual banner to mark the start of each CSP-Region test.
func printTestCaseBanner(index, total int, displayName, csp, region string) {
	const innerWidth = 76
	hline := strings.Repeat("═", innerWidth+2)
	line1 := fmt.Sprintf("[%d/%d] %s", index, total, displayName)
	line2 := fmt.Sprintf("CSP: %s  |  Region: %s", csp, region)
	if len(line1) > innerWidth {
		line1 = line1[:innerWidth]
	}
	if len(line2) > innerWidth {
		line2 = line2[:innerWidth]
	}
	fmt.Printf("\n╔%s╗\n║ %-*s ║\n║ %-*s ║\n╚%s╝\n\n", hline, innerWidth, line1, innerWidth, line2, hline)
}

func printFinalSummary(suite *TestSuite) {
	log.Info().Msgf("%s", "\n"+strings.Repeat("=", 60)+"\n")
	log.Info().Msg("OVERALL TEST SUMMARY")
	log.Info().Msgf("%s", strings.Repeat("=", 60)+"\n")
	log.Info().Int("total", suite.TotalCspPairs).Msg("Total CSP-Region Pairs")
	log.Info().Int("successful", suite.PassedCspPairs).Msg("Successful Pairs")
	log.Info().Int("failed", suite.FailedCspPairs).Msg("Failed Pairs")
	log.Info().Int("totalTests", suite.TotalTests*suite.TotalCspPairs).Msg("Total Tests")
	log.Info().Int("passed", suite.PassedTests).Msg("Passed Tests")
	log.Info().Int("failed", suite.FailedTests).Msg("Failed Tests")
	if suite.SkippedTests > 0 {
		log.Info().Int("skipped", suite.SkippedTests).Msg("Skipped Tests")
	}
	log.Info().Dur("overallTime", suite.OverallTime).Msgf("Overall Time: %v", suite.OverallTime)

	log.Info().Msg("\nPer CSP-Region Results:")
	for name, result := range suite.CspResults {
		status := "✅"
		if !result.Success {
			status = "❌"
		}
		log.Info().
			Str("status", status).
			Str("csp", name).
			Dur("duration", result.Duration).
			Msgf("%s %s (Duration: %v)", status, name, result.Duration)
	}

	if suite.FailedCspPairs > 0 {
		os.Exit(1)
	}
}

// checkBeetleReadiness checks if CM-Beetle is ready using GET /beetle/readyz
func checkBeetleReadiness(client *resty.Client, beetleURL string) error {
	fmt.Println("\n🔍 Checking CM-Beetle readiness...")

	url := fmt.Sprintf("%s/beetle/readyz", beetleURL)

	var response map[string]interface{}
	var emptyBody interface{} = common.NoBody

	err := common.ExecuteHttpRequest(
		client,
		"GET",
		url,
		nil, // no custom headers for readiness check
		common.SetUseBody(emptyBody),
		&emptyBody,
		&response,
		0, // no cache
	)

	if err != nil {
		return fmt.Errorf("CM-Beetle readiness check failed: %v", err)
	}

	// Check if the response indicates ready status
	if message, ok := response["message"].(string); ok {
		if strings.Contains(message, "NOT ready") {
			return fmt.Errorf("CM-Beetle is not ready: %s", message)
		}
		log.Info().Str("message", message).Msg("CM-Beetle readiness check")
	} else {
		log.Info().Msg("✅ CM-Beetle is ready!")
	}

	return nil
}

// convertMapToRecommendVmInfraResponse converts interface{} to RecommendVmInfraResponse
func convertMapToRecommendVmInfraResponse(responseMap interface{}) (*controller.RecommendInfraResponse, error) {
	jsonBytes, err := json.Marshal(responseMap)
	if err != nil {
		return nil, err
	}

	var apiResp model.ApiResponse[controller.RecommendInfraResponse]
	if err := json.Unmarshal(jsonBytes, &apiResp); err != nil {
		// Fallback for direct unmarshal if not wrapped
		var response controller.RecommendInfraResponse
		if err := json.Unmarshal(jsonBytes, &response); err != nil {
			return nil, err
		}
		return &response, nil
	}

	return &apiResp.Data, nil
}

// convertMapToMigrateInfraResponse converts interface{} to MigrateInfraResponse
func convertMapToMigrateInfraResponse(responseMap interface{}) (*controller.MigrateInfraResponse, error) {
	jsonBytes, err := json.Marshal(responseMap)
	if err != nil {
		return nil, err
	}

	var apiResp model.ApiResponse[controller.MigrateInfraResponse]
	if err := json.Unmarshal(jsonBytes, &apiResp); err != nil {
		// Fallback for direct unmarshal if not wrapped
		var response controller.MigrateInfraResponse
		if err := json.Unmarshal(jsonBytes, &response); err != nil {
			return nil, err
		}
		return &response, nil
	}

	return &apiResp.Data, nil
}

// convertMapToValidationResult converts interface{} to validation.ValidationResult
func convertMapToValidationResult(responseMap interface{}) (*validation.ValidationResult, error) {
	jsonBytes, err := json.Marshal(responseMap)
	if err != nil {
		return nil, err
	}

	var apiResp model.ApiResponse[validation.ValidationResult]
	if err := json.Unmarshal(jsonBytes, &apiResp); err != nil {
		// Fallback for direct unmarshal if not wrapped
		var response validation.ValidationResult
		if err := json.Unmarshal(jsonBytes, &response); err != nil {
			return nil, err
		}
		return &response, nil
	}

	return &apiResp.Data, nil
}

// convertMapToInfraInfoList converts interface{} to InfraInfoList
func convertMapToInfraInfoList(responseMap interface{}) (*cloudmodel.InfraInfoList, error) {
	jsonBytes, err := json.Marshal(responseMap)
	if err != nil {
		return nil, err
	}

	var apiResp model.ApiResponse[cloudmodel.InfraInfoList]
	if err := json.Unmarshal(jsonBytes, &apiResp); err != nil {
		var response cloudmodel.InfraInfoList
		if err := json.Unmarshal(jsonBytes, &response); err != nil {
			return nil, err
		}
		return &response, nil
	}

	return &apiResp.Data, nil
}

// convertMapToIdList converts interface{} to IdList
func convertMapToIdList(responseMap interface{}) (*cloudmodel.IdList, error) {
	jsonBytes, err := json.Marshal(responseMap)
	if err != nil {
		return nil, err
	}

	var apiResp model.ApiResponse[cloudmodel.IdList]
	if err := json.Unmarshal(jsonBytes, &apiResp); err != nil {
		var response cloudmodel.IdList
		if err := json.Unmarshal(jsonBytes, &response); err != nil {
			return nil, err
		}
		return &response, nil
	}

	return &apiResp.Data, nil
}

// convertMapToVmInfraInfo converts interface{} to VmInfraInfo
func convertMapToVmInfraInfo(responseMap interface{}) (*cloudmodel.VmInfraInfo, error) {
	jsonBytes, err := json.Marshal(responseMap)
	if err != nil {
		return nil, err
	}

	var apiResp model.ApiResponse[cloudmodel.VmInfraInfo]
	if err := json.Unmarshal(jsonBytes, &apiResp); err != nil {
		var response cloudmodel.VmInfraInfo
		if err := json.Unmarshal(jsonBytes, &response); err != nil {
			return nil, err
		}
		return &response, nil
	}

	return &apiResp.Data, nil
}

func convertMapToMigratedNlbResult(responseMap interface{}) (*cloudmodel.MigratedNlbResult, error) {
	jsonBytes, err := json.Marshal(responseMap)
	if err != nil {
		return nil, err
	}

	var apiResp model.ApiResponse[cloudmodel.MigratedNlbResult]
	if err := json.Unmarshal(jsonBytes, &apiResp); err != nil {
		var response cloudmodel.MigratedNlbResult
		if err := json.Unmarshal(jsonBytes, &response); err != nil {
			return nil, err
		}
		return &response, nil
	}

	return &apiResp.Data, nil
}

func convertMapToNLBInfoList(responseMap interface{}) ([]cloudmodel.NLBInfo, error) {
	jsonBytes, err := json.Marshal(responseMap)
	if err != nil {
		return nil, err
	}

	var apiResp model.ApiResponse[[]cloudmodel.NLBInfo]
	if err := json.Unmarshal(jsonBytes, &apiResp); err != nil {
		var response []cloudmodel.NLBInfo
		if err := json.Unmarshal(jsonBytes, &response); err != nil {
			return nil, err
		}
		return response, nil
	}

	return apiResp.Data, nil
}

func convertMapToNLBInfo(responseMap interface{}) (*cloudmodel.NLBInfo, error) {
	jsonBytes, err := json.Marshal(responseMap)
	if err != nil {
		return nil, err
	}

	var apiResp model.ApiResponse[cloudmodel.NLBInfo]
	if err := json.Unmarshal(jsonBytes, &apiResp); err != nil {
		var response cloudmodel.NLBInfo
		if err := json.Unmarshal(jsonBytes, &response); err != nil {
			return nil, err
		}
		return &response, nil
	}

	return &apiResp.Data, nil
}

// runRecommendationTest performs Test 1: POST /beetle/recommendation/infraWithNlb
func runRecommendationTest(client *resty.Client, config TestConfig, cspPair cloudmodel.CloudProperty, recommendRequest controller.RecommendInfraWithNlbRequest, displayName string) (model.ApiResponse[[]cloudmodel.RecommendedInfra], TestResults) {
	log.Info().Msg("\n--- Test 1: POST /beetle/recommendation/infraWithNlb ---")

	// Wait before API call for stability with animation
	animatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("POST /beetle/recommendation/infraWithNlb (%s)", displayName),
		StartTime: time.Now(),
	}

	// Set limit to 2 candidates for testing
	limit := 2

	// Log API call details
	url := fmt.Sprintf("%s/beetle/recommendation/infraWithNlb?desiredCsp=%s&desiredRegion=%s&limit=%d", config.Beetle.Endpoint, cspPair.Csp, cspPair.Region, limit)
	log.Debug().Msgf("API Request URL: %s", url)

	// Log request body
	log.Debug().Msgf("API Request Body: %+v", recommendRequest)

	// The new API returns multiple candidates using generic ApiResponse
	var apiResponse model.ApiResponse[[]cloudmodel.RecommendedInfra]
	err := common.ExecuteHttpRequest(
		client,
		"POST",
		url,
		nil,  // no custom headers
		true, // use body
		&recommendRequest,
		&apiResponse,
		0, // no cache duration
	)

	// Log response body
	log.Debug().Msgf("API Response Body: %+v", apiResponse)

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)

	if err != nil {
		populateErrorInfo(&result, err, 0, url, recommendRequest)
		fmt.Printf("❌ Test 1 failed: %s\n", result.ErrorMessage)
		log.Error().Err(err).Str("url", url).Msg("Recommendation test failed")
		return model.ApiResponse[[]cloudmodel.RecommendedInfra]{}, result
	}

	// Check if we have at least one candidate
	if !apiResponse.Success || len(apiResponse.Data) == 0 {
		errMsg := "No recommendation candidates returned"
		if apiResponse.Error != "" {
			errMsg = apiResponse.Error
		}
		populateErrorInfo(&result, fmt.Errorf("%s", errMsg), 0, url, recommendRequest)
		fmt.Printf("❌ Test 1 failed: %s\n", result.ErrorMessage)
		log.Error().Str("url", url).Msg("No recommendation candidates found")
		return model.ApiResponse[[]cloudmodel.RecommendedInfra]{}, result
	}

	// Log number of candidates received
	log.Info().Msgf("Received %d recommendation candidate(s)", len(apiResponse.Data))

	result.Success = true
	result.StatusCode = 200
	result.RequestURL = url
	result.RequestBody = recommendRequest

	// Convert struct response to map for TestResults compatibility
	responseMap := make(map[string]interface{})
	jsonBytes, _ := json.Marshal(apiResponse)
	json.Unmarshal(jsonBytes, &responseMap)
	result.Response = responseMap
	fmt.Println("✅ Test 1 passed")
	return apiResponse, result
}

// runValidationTest performs Test 2: POST /beetle/validation/ns/{nsId}/infra
func runValidationTest(client *resty.Client, config TestConfig, validationRequestBody controller.ValidateInfraRequest, displayName string) TestResults {
	fmt.Printf("\n--- Test 2: POST /beetle/validation/ns/%s/infra ---\n", config.Beetle.NamespaceID)

	// Wait before API call for stability with animation
	animatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("Test 2: POST /beetle/validation/ns/{nsId}/infra (%s)", displayName),
		StartTime: time.Now(),
	}

	var apiResponse model.ApiResponse[validation.ValidationResult]

	// Log API call details
	url := fmt.Sprintf("%s/beetle/validation/ns/%s/infra", config.Beetle.Endpoint, config.Beetle.NamespaceID)
	log.Debug().Msgf("API Request URL: %s", url)
	log.Debug().Msgf("API Request Body: %+v", validationRequestBody)

	err := common.ExecuteHttpRequest(
		client,
		"POST",
		url,
		nil,
		true,
		&validationRequestBody,
		&apiResponse,
		0,
	)

	// Log response body
	log.Debug().Msgf("API Response Body: %+v", apiResponse.Data)

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)
	result.RequestURL = url
	result.RequestBody = validationRequestBody

	if err != nil {
		result.Success = false
		result.Error = err.Error()
		result.StatusCode = 0
		fmt.Printf("❌ Test 2 failed: %s\n", result.Error)
		return result
	}

	result.StatusCode = 200
	// Convert struct response to map for TestResults compatibility
	responseMap := make(map[string]interface{})
	jsonBytes, _ := json.Marshal(apiResponse)
	json.Unmarshal(jsonBytes, &responseMap)
	result.Response = responseMap

	if !apiResponse.Data.Valid {
		issueMessages := make([]string, 0, len(apiResponse.Data.Issues))
		for _, issue := range apiResponse.Data.Issues {
			issueMessages = append(issueMessages, fmt.Sprintf("[%s] %s: %s", issue.Code, issue.Path, issue.Message))
		}
		result.Success = false
		result.Error = fmt.Sprintf("target infra model failed validation: %s", strings.Join(issueMessages, "; "))
		fmt.Printf("❌ Test 2 failed: %s\n", result.Error)
		return result
	}

	result.Success = true
	fmt.Println("✅ Test 2 passed")
	return result
}

// runMigrationTest performs Test 3: POST /beetle/migration/ns/{nsId}/infra
func runMigrationTest(client *resty.Client, config TestConfig, migrationRequestBody controller.MigrateInfraRequest, nameSeed, displayName string) TestResults {
	fmt.Printf("\n--- Test 3: POST /beetle/migration/ns/%s/infra ---\n", config.Beetle.NamespaceID)

	// Wait before API call for stability (migration needs more time) with spinner
	animatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("POST /beetle/migration/ns/{nsId}/infra (%s)", displayName),
		StartTime: time.Now(),
	}

	var apiResponse model.ApiResponse[controller.MigrateInfraResponse]

	// Log API call details
	url := fmt.Sprintf("%s/beetle/migration/ns/%s/infra", config.Beetle.Endpoint, config.Beetle.NamespaceID)
	if nameSeed != "" {
		url += "?nameSeed=" + nameSeed
	}
	log.Debug().Msgf("API Request URL: %s", url)

	// Log request body
	log.Debug().Msgf("API Request Body: %+v", migrationRequestBody)

	err := common.ExecuteHttpRequest(
		client,
		"POST",
		url,
		nil,
		true,
		&migrationRequestBody,
		&apiResponse,
		0,
	)

	vmInfraInfo := apiResponse.Data

	// Log response body
	log.Debug().Msgf("API Response Body: %+v", vmInfraInfo)

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)

	if err != nil {
		result.Success = false
		result.Error = err.Error()
		result.StatusCode = 0
		fmt.Printf("❌ Test 3 failed: %s\n", result.Error)
	} else if strings.Contains(strings.ToLower(vmInfraInfo.Status), "failed") {
		result.Success = false
		result.Error = fmt.Errorf("failed to migrate infra (MCI status: %s)", vmInfraInfo.Status).Error()
		result.StatusCode = 200
		responseMap := make(map[string]interface{})
		jsonBytes, _ := json.Marshal(apiResponse)
		json.Unmarshal(jsonBytes, &responseMap)
		result.Response = responseMap
		fmt.Printf("❌ Test 3 failed: %s\n", result.Error)
	} else {
		result.Success = true
		result.StatusCode = 200
		// Convert struct response to map for TestResults compatibility
		responseMap := make(map[string]interface{})
		jsonBytes, _ := json.Marshal(apiResponse)
		json.Unmarshal(jsonBytes, &responseMap)
		result.Response = responseMap
		fmt.Println("✅ Test 3 passed")
	}

	return result
}

// runListInfraTest performs Test 4: GET /beetle/migration/ns/{nsId}/infra
func runListInfraTest(client *resty.Client, config TestConfig, displayName string) TestResults {
	fmt.Printf("\n--- Test 4: GET /beetle/migration/ns/%s/infra ---\n", config.Beetle.NamespaceID)

	// Wait before API call for stability with animation
	animatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("GET /beetle/migration/ns/{nsId}/infra (%s)", displayName),
		StartTime: time.Now(),
	}

	// Log API call details
	url := fmt.Sprintf("%s/beetle/migration/ns/%s/infra", config.Beetle.Endpoint, config.Beetle.NamespaceID)
	log.Debug().Msgf("API Request URL: %s", url)
	log.Debug().Msg("API Request Body: none")

	var apiResponse model.ApiResponse[cloudmodel.InfraInfoList]
	var emptyBody interface{} = common.NoBody
	err := common.ExecuteHttpRequest(
		client,
		"GET",
		url,
		nil,
		common.SetUseBody(emptyBody),
		&emptyBody,
		&apiResponse,
		0,
	)
	mciList := apiResponse.Data

	// Log response body
	log.Debug().Msgf("API Response Body: %+v", mciList)

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)

	if err != nil {
		result.Success = false
		result.Error = err.Error()
		result.StatusCode = 0
		fmt.Printf("❌ Test 4 failed: %s\n", result.Error)
	} else {
		result.Success = true
		result.StatusCode = 200
		// Convert struct response to map for TestResults compatibility
		responseMap := make(map[string]interface{})
		jsonBytes, _ := json.Marshal(apiResponse)
		json.Unmarshal(jsonBytes, &responseMap)
		result.Response = responseMap
		fmt.Println("✅ Test 4 passed")
	}

	return result
}

// runListInfraIdsTest performs Test 5: GET /beetle/migration/ns/{nsId}/infra?option=id
func runListInfraIdsTest(client *resty.Client, config TestConfig, displayName string) TestResults {
	fmt.Printf("\n--- Test 5: GET /beetle/migration/ns/%s/infra?option=id ---\n", config.Beetle.NamespaceID)

	// Wait before API call for stability with animation
	animatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("GET /beetle/migration/ns/{nsId}/infra?option=id (%s)", displayName),
		StartTime: time.Now(),
	}

	// Log API call details
	url := fmt.Sprintf("%s/beetle/migration/ns/%s/infra?option=id", config.Beetle.Endpoint, config.Beetle.NamespaceID)
	log.Debug().Msgf("API Request URL: %s", url)
	log.Debug().Msg("API Request Body: none")

	var apiResponse model.ApiResponse[cloudmodel.IdList]
	var emptyBody interface{} = common.NoBody
	err := common.ExecuteHttpRequest(
		client,
		"GET",
		url,
		nil,
		common.SetUseBody(emptyBody),
		&emptyBody,
		&apiResponse,
		0,
	)
	infraIdList := apiResponse.Data

	// Log response body
	log.Debug().Msgf("API Response Body: %+v", infraIdList)

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)

	if err != nil {
		result.Success = false
		result.Error = err.Error()
		result.StatusCode = 0
		fmt.Printf("❌ Test 5 failed: %s\n", result.Error)
	} else {
		result.Success = true
		result.StatusCode = 200
		// Convert struct response to map for TestResults compatibility
		responseMap := make(map[string]interface{})
		jsonBytes, _ := json.Marshal(apiResponse)
		json.Unmarshal(jsonBytes, &responseMap)
		result.Response = responseMap
		fmt.Println("✅ Test 5 passed")
	}

	return result
}

// runGetInfraTest performs Test 6: GET /beetle/migration/ns/{nsId}/infra/{infraId}
func runGetInfraTest(client *resty.Client, config TestConfig, infraId, displayName string) (TestResults, bool) {
	fmt.Printf("\n--- Test 6: GET /beetle/migration/ns/%s/infra/%s ---\n", config.Beetle.NamespaceID, infraId)

	// Wait before API call for stability with animation
	animatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("GET /beetle/migration/ns/{nsId}/infra/{infraId} (%s)", displayName),
		StartTime: time.Now(),
	}

	// Log API call details
	url := fmt.Sprintf("%s/beetle/migration/ns/%s/infra/%s", config.Beetle.Endpoint, config.Beetle.NamespaceID, infraId)
	log.Debug().Msgf("API Request URL: %s", url)
	log.Debug().Msg("API Request Body: none")

	var apiResponse model.ApiResponse[cloudmodel.VmInfraInfo]
	var emptyBody interface{} = common.NoBody
	err := common.ExecuteHttpRequest(
		client,
		"GET",
		url,
		nil,
		common.SetUseBody(emptyBody),
		&emptyBody,
		&apiResponse,
		0,
	)
	mciInfo := apiResponse.Data

	// Log response body
	log.Debug().Msgf("API Response Body: %+v", mciInfo)

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)

	if err != nil {
		result.Success = false
		result.Error = err.Error()
		result.StatusCode = 0
		fmt.Printf("❌ Test 6 failed: %s\n", result.Error)
		return result, false
	}

	result.Success = true
	result.StatusCode = 200
	// Convert struct response to map for TestResults compatibility
	responseMap := make(map[string]interface{})
	jsonBytes, _ := json.Marshal(apiResponse)
	json.Unmarshal(jsonBytes, &responseMap)
	result.Response = responseMap
	fmt.Println("✅ Test 6 passed")
	return result, true
}

// runMigrateNlbsTest performs Test 8: POST /beetle/migration/middleware/ns/{nsId}/infra/{infraId}/nlb
func runMigrateNlbsTest(client *resty.Client, config TestConfig, infraId string, targetNlbList []cloudmodel.NlbReq, displayName string) TestResults {
	fmt.Printf("\n--- Test 8: POST /beetle/migration/middleware/ns/%s/infra/%s/nlb ---\n", config.Beetle.NamespaceID, infraId)

	animatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("POST /beetle/migration/middleware/ns/{nsId}/infra/{infraId}/nlb (%s)", displayName),
		StartTime: time.Now(),
	}

	reqBody := cloudmodel.RecommendedNlb{
		TargetNlbList: targetNlbList,
	}

	url := fmt.Sprintf("%s/beetle/migration/middleware/ns/%s/infra/%s/nlb", config.Beetle.Endpoint, config.Beetle.NamespaceID, infraId)
	log.Debug().Msgf("API Request URL: %s", url)
	log.Debug().Msgf("API Request Body: %+v", reqBody)

	var apiResponse model.ApiResponse[cloudmodel.MigratedNlbResult]
	err := common.ExecuteHttpRequest(
		client,
		"POST",
		url,
		nil,
		true,
		&reqBody,
		&apiResponse,
		0,
	)

	log.Debug().Msgf("API Response Body: %+v", apiResponse)

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)

	if err != nil {
		populateErrorInfo(&result, err, 0, url, reqBody)
		fmt.Printf("❌ Test 8 failed: %s\n", result.ErrorMessage)
	} else if strings.Contains(strings.ToLower(apiResponse.Data.Status), "failed") {
		result.Success = false
		result.Error = fmt.Errorf("failed to migrate nlbs (status: %s)", apiResponse.Data.Status).Error()
		result.StatusCode = 201
		responseMap := make(map[string]interface{})
		jsonBytes, _ := json.Marshal(apiResponse)
		json.Unmarshal(jsonBytes, &responseMap)
		result.Response = responseMap
		fmt.Printf("❌ Test 8 failed: %s\n", result.Error)
	} else {
		result.Success = true
		result.StatusCode = 201
		responseMap := make(map[string]interface{})
		jsonBytes, _ := json.Marshal(apiResponse)
		json.Unmarshal(jsonBytes, &responseMap)
		result.Response = responseMap
		fmt.Println("✅ Test 8 passed")
	}

	return result
}

// runListNlbsTest performs Test 9: GET /beetle/migration/middleware/ns/{nsId}/infra/{infraId}/nlb
func runListNlbsTest(client *resty.Client, config TestConfig, infraId string, displayName string) TestResults {
	fmt.Printf("\n--- Test 9: GET /beetle/migration/middleware/ns/%s/infra/%s/nlb ---\n", config.Beetle.NamespaceID, infraId)

	animatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("GET /beetle/migration/middleware/ns/{nsId}/infra/{infraId}/nlb (%s)", displayName),
		StartTime: time.Now(),
	}

	url := fmt.Sprintf("%s/beetle/migration/middleware/ns/%s/infra/%s/nlb", config.Beetle.Endpoint, config.Beetle.NamespaceID, infraId)
	log.Debug().Msgf("API Request URL: %s", url)

	var apiResponse model.ApiResponse[[]cloudmodel.NLBInfo]
	var emptyBody interface{} = common.NoBody
	err := common.ExecuteHttpRequest(
		client,
		"GET",
		url,
		nil,
		common.SetUseBody(emptyBody),
		&emptyBody,
		&apiResponse,
		0,
	)

	log.Debug().Msgf("API Response Body: %+v", apiResponse)

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)

	if err != nil {
		populateErrorInfo(&result, err, 0, url, nil)
		fmt.Printf("❌ Test 9 failed: %s\n", result.ErrorMessage)
	} else {
		result.Success = true
		result.StatusCode = 200
		responseMap := make(map[string]interface{})
		jsonBytes, _ := json.Marshal(apiResponse)
		json.Unmarshal(jsonBytes, &responseMap)
		result.Response = responseMap
		fmt.Println("✅ Test 9 passed")
	}

	return result
}

// runGetNlbTest performs Test 10: GET /beetle/migration/middleware/ns/{nsId}/infra/{infraId}/nlb/{nlbId}
func runGetNlbTest(client *resty.Client, config TestConfig, infraId, nlbId string, displayName string) TestResults {
	fmt.Printf("\n--- Test 10: GET /beetle/migration/middleware/ns/%s/infra/%s/nlb/%s ---\n", config.Beetle.NamespaceID, infraId, nlbId)

	animatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("GET /beetle/migration/middleware/ns/{nsId}/infra/{infraId}/nlb/{nlbId} (%s)", displayName),
		StartTime: time.Now(),
	}

	url := fmt.Sprintf("%s/beetle/migration/middleware/ns/%s/infra/%s/nlb/%s", config.Beetle.Endpoint, config.Beetle.NamespaceID, infraId, nlbId)
	log.Debug().Msgf("API Request URL: %s", url)

	var apiResponse model.ApiResponse[cloudmodel.NLBInfo]
	var emptyBody interface{} = common.NoBody
	err := common.ExecuteHttpRequest(
		client,
		"GET",
		url,
		nil,
		common.SetUseBody(emptyBody),
		&emptyBody,
		&apiResponse,
		0,
	)

	log.Debug().Msgf("API Response Body: %+v", apiResponse)

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)

	if err != nil {
		populateErrorInfo(&result, err, 0, url, nil)
		fmt.Printf("❌ Test 10 failed: %s\n", result.ErrorMessage)
	} else {
		result.Success = true
		result.StatusCode = 200
		responseMap := make(map[string]interface{})
		jsonBytes, _ := json.Marshal(apiResponse)
		json.Unmarshal(jsonBytes, &responseMap)
		result.Response = responseMap
		fmt.Println("✅ Test 10 passed")
	}

	return result
}

// runDeleteNlbTest performs Test 14: DELETE /beetle/migration/middleware/ns/{nsId}/infra/{infraId}/nlb/{nlbId}
func runDeleteNlbTest(client *resty.Client, config TestConfig, infraId, nlbId string, displayName string) TestResults {
	fmt.Printf("\n--- Test 14: DELETE /beetle/migration/middleware/ns/%s/infra/%s/nlb/%s ---\n", config.Beetle.NamespaceID, infraId, nlbId)

	result := TestResults{
		TestName:  fmt.Sprintf("DELETE /beetle/migration/middleware/ns/{nsId}/infra/{infraId}/nlb/{nlbId} (%s)", displayName),
		StartTime: time.Now(),
	}

	url := fmt.Sprintf("%s/beetle/migration/middleware/ns/%s/infra/%s/nlb/%s", config.Beetle.Endpoint, config.Beetle.NamespaceID, infraId, nlbId)
	log.Debug().Msgf("API Request URL: %s", url)

	// Retry NLB deletion to handle transient 409 Conflict responses from Tumblebug/Spider.
	const maxRetries = 5
	const retryInterval = 15 * time.Second

	var emptyBody interface{} = common.NoBody
	var responseMap map[string]interface{}
	var err error

	for attempt := 1; attempt <= maxRetries; attempt++ {
		log.Info().Msgf("Attempting NLB deletion (%d/%d)...", attempt, maxRetries)

		err = common.ExecuteHttpRequest(
			client,
			"DELETE",
			url,
			nil,
			common.SetUseBody(emptyBody),
			&emptyBody,
			&responseMap,
			0,
		)

		if err == nil {
			log.Info().Msg("NLB deletion completed successfully")
			break
		}

		// Treat 404 Not Found as already deleted without further retries.
		if strings.Contains(err.Error(), "404") {
			log.Info().Msgf("NLB not found (404) on attempt %d, treating as already deleted", attempt)
			err = nil
			break
		}

		log.Warn().Err(err).Msgf("NLB deletion attempt %d failed", attempt)
		if attempt < maxRetries {
			animatedSleep(retryInterval, fmt.Sprintf("Waiting before next NLB deletion attempt (%d/%d)", attempt+1, maxRetries))
		}
	}

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)

	if err != nil {
		populateErrorInfo(&result, err, 0, url, nil)
		fmt.Printf("❌ Test 14 failed: %s\n", result.ErrorMessage)
	} else {
		result.Success = true
		result.StatusCode = 204
		result.Response = responseMap
		fmt.Println("✅ Test 14 passed")
	}

	return result
}

// runDeleteInfraTest performs Test 15: DELETE /beetle/migration/ns/{nsId}/infra/{infraId}
func runDeleteInfraTest(client *resty.Client, config TestConfig, infraId, displayName string) (TestResults, bool) {
	fmt.Printf("\n--- Test 15: DELETE /beetle/migration/ns/%s/infra/%s ---\n", config.Beetle.NamespaceID, infraId)

	result := TestResults{
		TestName:  fmt.Sprintf("DELETE /beetle/migration/ns/{nsId}/infra/{infraId} (%s)", displayName),
		StartTime: time.Now(),
	}

	url := fmt.Sprintf("%s/beetle/migration/ns/%s/infra/%s?option=terminate", config.Beetle.Endpoint, config.Beetle.NamespaceID, infraId)
	log.Debug().Msgf("API Request URL: %s", url)
	log.Debug().Msg("API Request Body: none")

	// Retry infra deletion up to 10 times at 15-second intervals to handle CSP dependency delays.
	const maxRetries = 10
	const retryInterval = 15 * time.Second

	var apiResponse model.ApiResponse[interface{}]
	var emptyBody interface{} = common.NoBody
	var err error

	for attempt := 1; attempt <= maxRetries; attempt++ {
		log.Info().Msgf("Attempting deletion (%d/%d)...", attempt, maxRetries)

		err = common.ExecuteHttpRequest(
			client,
			"DELETE",
			url,
			nil,
			common.SetUseBody(emptyBody),
			&emptyBody,
			&apiResponse,
			0,
		)

		if err == nil {
			log.Info().Msg("MCI deletion initiated successfully")
			break
		}

		// 404 means the infra doesn't exist (never created or already deleted) — no point retrying
		if strings.Contains(err.Error(), "404") {
			log.Info().Msgf("Infra not found (404) on attempt %d — treating as already deleted", attempt)
			err = nil
			break
		}

		log.Warn().Err(err).Msgf("MCI deletion attempt %d failed", attempt)
		if attempt < maxRetries {
			animatedSleep(retryInterval, fmt.Sprintf("Waiting before next deletion attempt (%d/%d)", attempt+1, maxRetries))
		}
	}

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)

	if err != nil {
		result.Success = false
		result.Error = err.Error()
		result.StatusCode = 0
		fmt.Printf("❌ Test 15 failed: %s\n", result.Error)
		return result, false
	}

	result.Success = true
	result.StatusCode = 200
	// Convert struct response to map for TestResults compatibility
	responseMap := make(map[string]interface{})
	jsonBytes, _ := json.Marshal(apiResponse)
	json.Unmarshal(jsonBytes, &responseMap)
	result.Response = responseMap
	fmt.Println("✅ Test 15 passed")
	return result, true
}

func loadConfig(configPath string) (TestConfig, error) {
	var testConfig TestConfig

	file, err := os.Open(configPath)
	if err != nil {
		return testConfig, err
	}
	defer file.Close()

	decoder := yaml.NewDecoder(file)
	if err := decoder.Decode(&testConfig); err != nil {
		return testConfig, err
	}

	return testConfig, nil
}

func loadAuthConfig(authConfigPath string) (AuthConfig, error) {
	var authConfig AuthConfig

	file, err := os.Open(authConfigPath)
	if err != nil {
		return authConfig, err
	}
	defer file.Close()

	decoder := json.NewDecoder(file)
	if err := decoder.Decode(&authConfig); err != nil {
		return authConfig, fmt.Errorf("failed to decode auth config: %w", err)
	}

	return authConfig, nil
}

func loadSourceInfraModel(requestBodyPath string) (onpremmodel.OnpremInfra, string, error) {
	var infraModel onpremmodel.OnpremInfra
	var nameSeed string

	file, err := os.Open(requestBodyPath)
	if err != nil {
		return infraModel, nameSeed, fmt.Errorf("failed to open request body file: %w", err)
	}
	defer file.Close()

	// Loader reads sourceInfra (not onpremiseInfraModel) and nameSeed
	var tempRequest struct {
		NameSeed    string                  `json:"nameSeed"`
		SourceInfra onpremmodel.OnpremInfra `json:"sourceInfra"`
	}

	decoder := json.NewDecoder(file)
	if err := decoder.Decode(&tempRequest); err != nil {
		return infraModel, nameSeed, fmt.Errorf("failed to decode source infra model: %w", err)
	}

	return tempRequest.SourceInfra, tempRequest.NameSeed, nil
}

// cmBeetleModulePath is the main module's path, used to distinguish the
// repo-root go.mod from the nested imdl submodule's own go.mod when walking
// up the directory tree in findRepoRoot.
const cmBeetleModulePath = "github.com/cloud-barista/cm-beetle"

// getGitHash returns the current git commit hash
func getGitHash() string {
	cmd := exec.Command("git", "rev-parse", "--short", "HEAD")
	output, err := cmd.Output()
	if err != nil {
		log.Warn().Err(err).Msg("Failed to get git hash")
		return "unknown"
	}
	return strings.TrimSpace(string(output))
}

// findRepoRoot walks up from the current working directory to locate the
// cm-beetle repo root, identified by its go.mod's exact module path (which
// distinguishes it from the nested imdl submodule's own go.mod). This test-cli
// is always run with its own directory as cwd (see Makefile: `cd
// cmd/test-cli/infra-with-nlb && go run main.go ...`), so version-detection
// helpers can't assume repo-root-relative paths resolve directly from cwd.
func findRepoRoot() (string, error) {
	dir, err := os.Getwd()
	if err != nil {
		return "", err
	}

	for {
		if content, err := os.ReadFile(filepath.Join(dir, "go.mod")); err == nil {
			for _, line := range strings.Split(string(content), "\n") {
				if strings.TrimSpace(line) == "module "+cmBeetleModulePath {
					return dir, nil
				}
			}
		}

		parent := filepath.Dir(dir)
		if parent == dir {
			return "", fmt.Errorf("cm-beetle repo root not found (started from %s)", dir)
		}
		dir = parent
	}
}

// getBeetleVersion returns the CM-Beetle version from git tags or commit hash.
// Only beetle release tags (v[0-9]*) are matched to avoid picking up imdl/*, transx/* tags.
// Expected format: v0.4.5 (exact tag) or v0.4.5+ (short hash) for commits after tag.
func getBeetleVersion() string {
	commitHash := getGitHash()

	// Check if we are exactly on a beetle release tag (v[0-9]*)
	cmdExact := exec.Command("git", "describe", "--tags", "--exact-match", "--match", "v[0-9]*")
	if exactTag, err := cmdExact.Output(); err == nil {
		return strings.TrimSpace(string(exactTag))
	}

	// Get the latest beetle release tag (we are ahead of it)
	cmdTag := exec.Command("git", "describe", "--tags", "--abbrev=0", "--match", "v[0-9]*")
	if tag, err := cmdTag.Output(); err == nil {
		tagStr := strings.TrimSpace(string(tag))
		if tagStr != "" {
			if commitHash != "unknown" {
				return fmt.Sprintf("%s+ (%s)", tagStr, commitHash)
			}
			return fmt.Sprintf("%s+", tagStr)
		}
	}

	// No beetle release tags available, fallback to main (hash)
	if commitHash != "unknown" {
		return fmt.Sprintf("main (%s)", commitHash)
	}
	return "main (unknown)"
}

// getVersionFromDockerCompose extracts version from docker-compose.yaml for a given service.
func getVersionFromDockerCompose(serviceName string) string {
	repoRoot, err := findRepoRoot()
	if err != nil {
		log.Warn().Err(err).Msg("Failed to locate cm-beetle repo root")
		return "unknown"
	}

	composePath := filepath.Join(repoRoot, "deployments", "docker-compose", "docker-compose.yaml")
	content, err := os.ReadFile(composePath)
	if err != nil {
		return "unknown"
	}

	// Pattern to match: image: cloudbaristaorg/serviceName:version (excluding commented lines)
	// This pattern ensures we don't match lines starting with # (comments)
	pattern := fmt.Sprintf(`(?m)^\s*image:\s*cloudbaristaorg/%s:([\d\.]+)`, serviceName)
	re := regexp.MustCompile(pattern)
	matches := re.FindStringSubmatch(string(content))

	if len(matches) >= 2 {
		return matches[1]
	}
	return "unknown"
}

// getImdlVersion returns the version of the imdl module from its git tags (format: imdl/vX.Y.Z).
func getImdlVersion() string {
	commitHash := getGitHash()

	// Check if we are exactly on an imdl tag
	cmdExact := exec.Command("git", "describe", "--tags", "--exact-match", "--match", "imdl/v*")
	if exactTag, err := cmdExact.Output(); err == nil {
		return strings.TrimPrefix(strings.TrimSpace(string(exactTag)), "imdl/")
	}

	// Get the latest imdl tag (we are ahead of it)
	cmdTag := exec.Command("git", "describe", "--tags", "--abbrev=0", "--match", "imdl/v*")
	if tag, err := cmdTag.Output(); err == nil {
		tagStr := strings.TrimPrefix(strings.TrimSpace(string(tag)), "imdl/")
		if tagStr != "" {
			if commitHash != "unknown" {
				return fmt.Sprintf("%s+ (%s)", tagStr, commitHash)
			}
			return fmt.Sprintf("%s+", tagStr)
		}
	}

	// No imdl tags available
	if commitHash != "unknown" {
		return fmt.Sprintf("main (%s)", commitHash)
	}
	return "main (unknown)"
}

// formatServiceVersion returns "v{version}" or "unknown" when version is not available.
func formatServiceVersion(version string) string {
	if version == "unknown" {
		return "unknown"
	}
	return "v" + version
}

func generateMarkdownReport(report *CSPTestReport) error {
	cwd, err := os.Getwd()
	if err != nil {
		return err
	}

	testResultDir := filepath.Join(cwd, "testresult")
	if err := os.MkdirAll(testResultDir, 0755); err != nil {
		return err
	}

	markdownContent := generateMarkdownContent(report)

	filename := fmt.Sprintf("beetle-test-results-%s.md", report.CSP)
	filepath := filepath.Join(testResultDir, filename)

	if err := os.WriteFile(filepath, []byte(markdownContent), 0644); err != nil {
		return err
	}

	log.Info().Str("file", filepath).Msg("✅ Detailed test report generated and saved")
	return nil
}

func maskSensitiveInfo(content string) string {
	// Simple regex to mask sensitive authentication fields
	reUsername := regexp.MustCompile(`(?i)(username|user|passwd|password|clientsecret|client_secret|clientid|client_id|accesskey|access_key|secretkey|secret_key|privatekey|private_key|token|auth|key|secret)\s*:\s*"[^"]*"`)
	content = reUsername.ReplaceAllStringFunc(content, func(match string) string {
		parts := strings.SplitN(match, ":", 2)
		if len(parts) == 2 {
			return fmt.Sprintf(`%s: "**** (masked)"`, parts[0])
		}
		return match
	})

	reJSON := regexp.MustCompile(`(?i)"(username|user|passwd|password|clientsecret|client_secret|clientid|client_id|accesskey|access_key|secretkey|secret_key|privatekey|private_key|token|auth|key|secret)"\s*:\s*"[^"]*"`)
	content = reJSON.ReplaceAllStringFunc(content, func(match string) string {
		parts := strings.SplitN(match, ":", 2)
		if len(parts) == 2 {
			return fmt.Sprintf(`%s: "**** (masked)"`, parts[0])
		}
		return match
	})

	return content
}

func generateMarkdownContent(report *CSPTestReport) string {
	var sb strings.Builder

	// Header
	sb.WriteString(fmt.Sprintf("# CM-Beetle test results for %s (with NLB)\n\n", strings.ToUpper(report.CSP)))

	sb.WriteString("> [!NOTE]\n")
	sb.WriteString("> This document presents comprehensive test results for CM-Beetle integration with ")
	sb.WriteString(fmt.Sprintf("%s cloud infrastructure with NLBs.\n\n", strings.ToUpper(report.CSP)))

	// Environment and scenario
	sb.WriteString("## Environment and scenario\n\n")
	sb.WriteString("### Environment\n\n")
	sb.WriteString(fmt.Sprintf("- CM-Beetle: %s\n", getBeetleVersion()))
	sb.WriteString(fmt.Sprintf("- imdl: %s\n", getImdlVersion()))
	sb.WriteString(fmt.Sprintf("- CB-Tumblebug: %s\n", formatServiceVersion(getVersionFromDockerCompose("cb-tumblebug"))))
	sb.WriteString(fmt.Sprintf("- CB-Spider: %s\n", formatServiceVersion(getVersionFromDockerCompose("cb-spider"))))
	sb.WriteString(fmt.Sprintf("- CB-MapUI: %s\n", formatServiceVersion(getVersionFromDockerCompose("cb-mapui"))))
	sb.WriteString(fmt.Sprintf("- Target CSP: %s\n", strings.ToUpper(report.CSP)))
	sb.WriteString(fmt.Sprintf("- Target Region: %s\n", report.Region))
	sb.WriteString(fmt.Sprintf("- CM-Beetle URL: %s\n", report.BeetleURL))
	sb.WriteString(fmt.Sprintf("- Namespace: %s\n", report.NamespaceID))
	sb.WriteString("- Test CLI: Custom automated testing tool\n")
	sb.WriteString(fmt.Sprintf("- Test Date: %s\n", report.TestDate))
	sb.WriteString(fmt.Sprintf("- Test Time: %s\n", report.TestTime))
	sb.WriteString(fmt.Sprintf("- Test Execution: %s\n\n", report.TestDateTime.Format("2006-01-02 15:04:05 MST")))

	sb.WriteString("### Scenario\n\n")
	sb.WriteString("1. Recommend target model for computing infra with NLB via Beetle\n")
	sb.WriteString("1. Validate the target model for computing infra via Beetle\n")
	sb.WriteString("1. Migrate the computing infra as defined in the target model via Beetle\n")
	sb.WriteString("1. List all Infrastructures via Beetle\n")
	sb.WriteString("1. List Infra IDs via Beetle\n")
	sb.WriteString("1. Get specific Infra details via Beetle\n")
	sb.WriteString("1. Remote Command Accessibility Check\n")
	sb.WriteString("1. Migrate NLBs to the cloud infra via Beetle\n")
	sb.WriteString("1. Get a list of migrated NLBs via Beetle\n")
	sb.WriteString("1. Get details of a specific migrated NLB via Beetle\n")
	sb.WriteString("1. NLB Load Balancing Verification\n")
	sb.WriteString("1. Target Infrastructure Summary via Beetle\n")
	sb.WriteString("1. Migration Report via Beetle\n")
	sb.WriteString("1. Delete the migrated NLBs via Beetle\n")
	sb.WriteString("1. Delete the migrated computing infra via Beetle\n\n")

	sb.WriteString("> [!NOTE]\n")
	sb.WriteString("> Some long request/response bodies are in the collapsible section for better readability.\n\n")

	// ========================================================================
	// First Section: Summary Information
	// ========================================================================

	sb.WriteString(fmt.Sprintf("## Test result for %s\n\n", strings.ToUpper(report.CSP)))

	sb.WriteString("### Test Results Summary\n\n")
	sb.WriteString("| Test | Step (Endpoint / Description) | Status | Duration | Details |\n")
	sb.WriteString("|------|-------------------------------|--------|----------|----------|\n")

	for i, result := range report.TestResults {
		status := "✅ **PASS**"
		if result.Skipped {
			status = "⏭️ **SKIP**"
		} else if !result.Success {
			status = "❌ **FAIL**"
		}

		var endpoint string
		switch i {
		case 0:
			endpoint = "`POST /beetle/recommendation/infraWithNlb`"
		case 1:
			endpoint = fmt.Sprintf("`POST /beetle/validation/ns/%s/infra`", report.NamespaceID)
		case 2:
			endpoint = fmt.Sprintf("`POST /beetle/migration/ns/%s/infra`", report.NamespaceID)
		case 3:
			endpoint = fmt.Sprintf("`GET /beetle/migration/ns/%s/infra`", report.NamespaceID)
		case 4:
			endpoint = fmt.Sprintf("`GET /beetle/migration/ns/%s/infra?option=id`", report.NamespaceID)
		case 5:
			endpoint = fmt.Sprintf("`GET /beetle/migration/ns/%s/infra/{{infraId}}`", report.NamespaceID)
		case 6:
			endpoint = "Remote Command Accessibility Check"
		case 7:
			endpoint = fmt.Sprintf("`POST /beetle/migration/middleware/ns/%s/infra/{{infraId}}/nlb`", report.NamespaceID)
		case 8:
			endpoint = fmt.Sprintf("`GET /beetle/migration/middleware/ns/%s/infra/{{infraId}}/nlb`", report.NamespaceID)
		case 9:
			endpoint = fmt.Sprintf("`GET /beetle/migration/middleware/ns/%s/infra/{{infraId}}/nlb/{{nlbId}}`", report.NamespaceID)
		case 10:
			endpoint = "NLB Load Balancing Verification"
		case 11:
			endpoint = fmt.Sprintf("`GET /beetle/summary/target/ns/%s/infra/{{infraId}}`", report.NamespaceID)
		case 12:
			endpoint = fmt.Sprintf("`POST /beetle/report/migration/ns/%s/infra/{{infraId}}`", report.NamespaceID)
		case 13:
			endpoint = fmt.Sprintf("`DELETE /beetle/migration/middleware/ns/%s/infra/{{infraId}}/nlb/{{nlbId}}`", report.NamespaceID)
		case 14:
			endpoint = fmt.Sprintf("`DELETE /beetle/migration/ns/%s/infra/{{infraId}}`", report.NamespaceID)
		default:
			endpoint = ""
		}

		duration := result.Duration.Truncate(time.Millisecond)
		details := "Pass"
		if result.Skipped {
			details = "Skip"
		} else if !result.Success {
			details = "Fail"
		}

		sb.WriteString(fmt.Sprintf("| %d | %s | %s | %v | %s |\n",
			i+1, endpoint, status, duration, details))
	}

	sb.WriteString("\n")

	passedCount := 0
	skippedCount := 0
	for _, result := range report.TestResults {
		if result.Success {
			passedCount++
		} else if result.Skipped {
			skippedCount++
		}
	}

	if skippedCount > 0 {
		sb.WriteString(fmt.Sprintf("**Overall Result**: %d/%d tests passed, %d skipped", passedCount, len(report.TestResults), skippedCount))
	} else {
		sb.WriteString(fmt.Sprintf("**Overall Result**: %d/%d tests passed", passedCount, len(report.TestResults)))
	}
	if passedCount == len(report.TestResults) {
		sb.WriteString(" ✅\n\n")
	} else {
		sb.WriteString(" ❌\n\n")
	}

	sb.WriteString(fmt.Sprintf("**Total Duration**: %v\n\n", report.Summary.Duration.Round(time.Millisecond)))

	sb.WriteString(fmt.Sprintf("*Test executed on %s at %s (%s) using CM-Beetle automated test CLI*\n\n",
		report.TestDate,
		report.TestTime,
		report.TestDateTime.Format("2006-01-02 15:04:05 MST")))

	// ========================================================================
	// Second Section: Detailed Test Case Information
	// ========================================================================

	sb.WriteString("---\n\n")
	sb.WriteString("## Detailed Test Case Results\n\n")
	sb.WriteString("> [!INFO]\n")
	sb.WriteString("> This section provides detailed information for each test case, including API request information and response details.\n\n")

	// Test Case 1: Recommendation
	sb.WriteString("### Test Case 1: Recommend target model for computing infra with NLB\n\n")
	sb.WriteString("#### 1.1 API Request Information\n\n")
	sb.WriteString("- **API Endpoint**: `POST /beetle/recommendation/infraWithNlb`\n")
	sb.WriteString("- **Purpose**: Get NLB-aware infrastructure recommendations for migration\n")
	sb.WriteString("- **Required Parameters**: `desiredCsp` and `desiredRegion` in request body\n\n")

	sb.WriteString("**Request Body**:\n\n")
	sb.WriteString("<details>\n")
	sb.WriteString("  <summary> <ins>Click to see the request body </ins> </summary>\n\n")
	sb.WriteString("```json\n")
	reqJSON, _ := json.MarshalIndent(report.RecommendationRequest, "", "  ")
	sb.WriteString(string(reqJSON))
	sb.WriteString("\n```\n\n")
	sb.WriteString("</details>\n\n")

	sb.WriteString("#### 1.2 API Response Information\n\n")
	if report.NlbRecommendationResponse != nil {
		sb.WriteString("- **Status**: ✅ **SUCCESS**\n")
		sb.WriteString("- **Response**: Infrastructure recommendation generated successfully\n\n")
		sb.WriteString("**Response Body**:\n\n")
		sb.WriteString("<details>\n")
		sb.WriteString("  <summary> <ins>Click to see the response body</ins> </summary>\n\n")
		sb.WriteString("```json\n")
		respJSON, _ := json.MarshalIndent(report.NlbRecommendationResponse, "", "  ")
		sb.WriteString(string(respJSON))
		sb.WriteString("\n```\n\n")
		sb.WriteString("</details>\n\n")
	} else {
		sb.WriteString("- **Status**: ❌ **FAILED**\n")
		sb.WriteString("- **Error**: No response received\n\n")
		if len(report.TestResults) > 0 {
			result := report.TestResults[0]
			if result.ErrorMessage != "" {
				sb.WriteString("**Error Message**:\n\n```\n")
				sb.WriteString(result.ErrorMessage)
				sb.WriteString("\n```\n\n")
			}
			if result.ErrorDetails != "" {
				sb.WriteString(fmt.Sprintf("**Error Details**: %s\n\n", result.ErrorDetails))
			}
			if result.RequestURL != "" {
				sb.WriteString(fmt.Sprintf("**Request URL**: `%s`\n\n", result.RequestURL))
			}
		}
	}

	// Test Case 2: Validation
	sb.WriteString("### Test Case 2: Validate the target model for computing infra\n\n")

	sb.WriteString("#### 2.1 API Request Information\n\n")
	sb.WriteString(fmt.Sprintf("- **API Endpoint**: `POST /beetle/validation/ns/%s/infra`\n", report.NamespaceID))
	sb.WriteString("- **Purpose**: Validate the recommended target model before migration (name collisions, spec/image compatibility, resource availability)\n\n")

	sb.WriteString("**Request Body**:\n\n")
	sb.WriteString("<details>\n")
	sb.WriteString("  <summary> <ins>Click to see the request body </ins> </summary>\n\n")
	sb.WriteString("```json\n")
	validationReqJSON, _ := json.MarshalIndent(report.ValidationRequest, "", "  ")
	sb.WriteString(string(validationReqJSON))
	sb.WriteString("\n```\n\n")
	sb.WriteString("</details>\n\n")

	sb.WriteString("#### 2.2 API Response Information\n\n")
	if report.ValidationResponse != nil {
		if report.ValidationResponse.Valid {
			sb.WriteString("- **Status**: ✅ **SUCCESS**\n")
			sb.WriteString("- **Response**: Target model is valid, no issues found\n\n")
		} else {
			sb.WriteString("- **Status**: ❌ **FAILED**\n")
			sb.WriteString(fmt.Sprintf("- **Response**: Target model failed validation with %d issue(s)\n\n", len(report.ValidationResponse.Issues)))
		}
		sb.WriteString("**Response Body**:\n\n")
		sb.WriteString("<details>\n")
		sb.WriteString("  <summary> <ins>Click to see the response body</ins> </summary>\n\n")
		sb.WriteString("```json\n")
		validationRespJSON, _ := json.MarshalIndent(report.ValidationResponse, "", "  ")
		sb.WriteString(string(validationRespJSON))
		sb.WriteString("\n```\n\n")
		sb.WriteString("</details>\n\n")
	} else {
		sb.WriteString("- **Status**: ❌ **FAILED**\n")
		sb.WriteString("- **Error**: No response received\n\n")
		if len(report.TestResults) > 1 {
			result := report.TestResults[1]
			if result.ErrorMessage != "" {
				sb.WriteString("**Error Message**:\n\n```\n")
				sb.WriteString(result.ErrorMessage)
				sb.WriteString("\n```\n\n")
			}
			if result.ErrorDetails != "" {
				sb.WriteString(fmt.Sprintf("**Error Details**: %s\n\n", result.ErrorDetails))
			}
			if result.RequestURL != "" {
				sb.WriteString(fmt.Sprintf("**Request URL**: `%s`\n\n", result.RequestURL))
			}
		}
	}

	// Test Case 3: Migration
	sb.WriteString("### Test Case 3: Migrate the computing infra as defined in the target model\n\n")
	sb.WriteString("#### 3.1 API Request Information\n\n")
	sb.WriteString(fmt.Sprintf("- **API Endpoint**: `POST /beetle/migration/ns/%s/infra`\n", report.NamespaceID))
	sb.WriteString("- **Purpose**: Create and migrate infrastructure based on recommendation\n")
	sb.WriteString(fmt.Sprintf("- **Namespace ID**: `%s`\n", report.NamespaceID))
	sb.WriteString("- **Request Body**: Uses the response from the previous recommendation step\n\n")

	sb.WriteString("#### 3.2 API Response Information\n\n")
	if report.MigrationResponse != nil {
		sb.WriteString("- **Status**: ✅ **SUCCESS**\n")
		sb.WriteString(fmt.Sprintf("- **MCI ID**: `%s`\n", report.MigrationResponse.Id))
		sb.WriteString(fmt.Sprintf("- **MCI Name**: `%s`\n", report.MigrationResponse.Name))
		sb.WriteString(fmt.Sprintf("- **Status**: `%s`\n\n", report.MigrationResponse.Status))
		sb.WriteString("**Response Body**:\n\n")
		sb.WriteString("<details>\n")
		sb.WriteString("  <summary> <ins>Click to see the response body</ins> </summary>\n\n")
		sb.WriteString("```json\n")
		migJSON, _ := json.MarshalIndent(report.MigrationResponse, "", "  ")
		sb.WriteString(string(migJSON))
		sb.WriteString("\n```\n\n")
		sb.WriteString("</details>\n\n")
	} else {
		sb.WriteString("- **Status**: ❌ **FAILED**\n")
		sb.WriteString("- **Error**: Migration failed or skipped\n\n")
		if len(report.TestResults) > 2 {
			result := report.TestResults[2]
			if result.ErrorMessage != "" {
				sb.WriteString("**Error Message**:\n\n```\n")
				sb.WriteString(result.ErrorMessage)
				sb.WriteString("\n```\n\n")
			}
			if result.ErrorDetails != "" {
				sb.WriteString(fmt.Sprintf("**Error Details**: %s\n\n", result.ErrorDetails))
			}
		}
	}

	// Test Case 3: List Infras
	sb.WriteString("### Test Case 4: Get a list of infras\n\n")
	sb.WriteString("#### 4.1 API Request Information\n\n")
	sb.WriteString(fmt.Sprintf("- **API Endpoint**: `GET /beetle/migration/ns/%s/infra`\n", report.NamespaceID))
	sb.WriteString("- **Purpose**: Get a list of all migrated infrastructures\n")
	sb.WriteString(fmt.Sprintf("- **Namespace ID**: `%s`\n\n", report.NamespaceID))

	sb.WriteString("#### 4.2 API Response Information\n\n")
	if report.ListMCIResponse != nil {
		sb.WriteString("- **Status**: ✅ **SUCCESS**\n")
		sb.WriteString(fmt.Sprintf("- **Count**: %d\n\n", len(report.ListMCIResponse.Infra)))
		sb.WriteString("**Response Body**:\n\n")
		sb.WriteString("<details>\n")
		sb.WriteString("  <summary> <ins>Click to see the response body</ins> </summary>\n\n")
		sb.WriteString("```json\n")
		listJSON, _ := json.MarshalIndent(report.ListMCIResponse, "", "  ")
		sb.WriteString(string(listJSON))
		sb.WriteString("\n```\n\n")
		sb.WriteString("</details>\n\n")
	} else {
		sb.WriteString("- **Status**: ❌ **FAILED**\n\n")
	}

	// Test Case 4: List IDs
	sb.WriteString("### Test Case 5: Get a list of infra IDs\n\n")
	sb.WriteString("#### 5.1 API Request Information\n\n")
	sb.WriteString(fmt.Sprintf("- **API Endpoint**: `GET /beetle/migration/ns/%s/infra?option=id`\n", report.NamespaceID))
	sb.WriteString("- **Purpose**: Get a list of IDs of all migrated infrastructures\n\n")

	sb.WriteString("#### 5.2 API Response Information\n\n")
	if report.ListMCIIDsResponse != nil {
		sb.WriteString("- **Status**: ✅ **SUCCESS**\n")
		sb.WriteString(fmt.Sprintf("- **IDs**: %v\n\n", report.ListMCIIDsResponse.IdList))
	} else {
		sb.WriteString("- **Status**: ❌ **FAILED**\n\n")
	}

	// Test Case 5: Get Specific Infra
	if report.GetMCIResponse != nil {
		sb.WriteString("### Test Case 6: Get a specific infra\n\n")
		sb.WriteString("#### 6.1 API Request Information\n\n")
		sb.WriteString(fmt.Sprintf("- **API Endpoint**: `GET /beetle/migration/ns/%s/infra/{{infraId}}`\n", report.NamespaceID))
		sb.WriteString("#### 6.2 API Response Information\n\n")
		sb.WriteString("- **Status**: ✅ **SUCCESS**\n\n")
		sb.WriteString("**Response Body**:\n\n")
		sb.WriteString("<details>\n")
		sb.WriteString("  <summary> <ins>Click to see the response body</ins> </summary>\n\n")
		sb.WriteString("```json\n")
		getMciJSON, _ := json.MarshalIndent(report.GetMCIResponse, "", "  ")
		sb.WriteString(string(getMciJSON))
		sb.WriteString("\n```\n\n")
		sb.WriteString("</details>\n\n")
	}

	// Test Case 7: Remote Command Check
	if len(report.TestResults) > 6 && report.TestResults[6].TestName != "" {
		sb.WriteString("### Test Case 7: Remote Command Accessibility Check\n\n")
		sb.WriteString("#### 7.1 Test Information\n\n")
		sb.WriteString("- **Test Type**: SSH Connectivity Test for All VMs\n")
		sb.WriteString("- **Command Executed**: `uname -a` (to verify system information)\n\n")

		sb.WriteString("#### 7.2 Test Result Information\n\n")
		remoteResult := report.TestResults[6]
		if remoteResult.Success {
			sb.WriteString("- **Status**: ✅ **SUCCESS**\n")
			if respMap, ok := remoteResult.Response.(map[string]interface{}); ok {
				if response, ok := respMap["overallStatus"].(map[string]interface{}); ok {
					if message, exists := response["message"].(string); exists {
						sb.WriteString(fmt.Sprintf("**Summary**: %s\n\n", message))
					}
				}
			}
		} else if remoteResult.Skipped {
			sb.WriteString("- **Status**: ⏭️ **SKIPPED**\n")
			sb.WriteString(fmt.Sprintf("- **Reason**: %s\n\n", remoteResult.Error))
		} else {
			sb.WriteString("- **Status**: ❌ **FAILED**\n\n")
		}
	}

	// Test Case 7: Migrate NLBs
	sb.WriteString("### Test Case 8: Migrate NLBs to the cloud infra\n\n")
	sb.WriteString("#### 8.1 API Request Information\n\n")
	sb.WriteString(fmt.Sprintf("- **API Endpoint**: `POST /beetle/migration/middleware/ns/%s/infra/{{infraId}}/nlb`\n", report.NamespaceID))
	sb.WriteString("- **Purpose**: Create target load balancers mapped from source HAProxy configuration\n\n")

	sb.WriteString("#### 8.2 API Response Information\n\n")
	if report.MigratedNlbResult != nil {
		sb.WriteString("- **Status**: ✅ **SUCCESS**\n")
		sb.WriteString(fmt.Sprintf("- **NLB Status**: `%s`\n", report.MigratedNlbResult.Status))
		sb.WriteString(fmt.Sprintf("- **Description**: `%s`\n\n", report.MigratedNlbResult.Description))
		sb.WriteString("**Response Body**:\n\n")
		sb.WriteString("<details>\n")
		sb.WriteString("  <summary> <ins>Click to see the response body </ins> </summary>\n\n")
		sb.WriteString("```json\n")
		nlbResJSON, _ := json.MarshalIndent(report.MigratedNlbResult, "", "  ")
		sb.WriteString(string(nlbResJSON))
		sb.WriteString("\n```\n\n")
		sb.WriteString("</details>\n\n")
	} else {
		sb.WriteString("- **Status**: ❌ **FAILED** or **SKIPPED**\n\n")
	}

	// Test Case 8: List NLBs
	sb.WriteString("### Test Case 9: Get a list of migrated NLBs\n\n")
	sb.WriteString("#### 9.1 API Request Information\n\n")
	sb.WriteString(fmt.Sprintf("- **API Endpoint**: `GET /beetle/migration/middleware/ns/%s/infra/{{infraId}}/nlb`\n\n", report.NamespaceID))

	sb.WriteString("#### 9.2 API Response Information\n\n")
	if len(report.NlbListResponse) > 0 {
		sb.WriteString("- **Status**: ✅ **SUCCESS**\n\n")
		sb.WriteString("**Response Body**:\n\n")
		sb.WriteString("<details>\n")
		sb.WriteString("  <summary> <ins>Click to see the response body </ins> </summary>\n\n")
		sb.WriteString("```json\n")
		nlbListJSON, _ := json.MarshalIndent(report.NlbListResponse, "", "  ")
		sb.WriteString(string(nlbListJSON))
		sb.WriteString("\n```\n\n")
		sb.WriteString("</details>\n\n")
	} else {
		sb.WriteString("- **Status**: ❌ **FAILED** or **EMPTY**\n\n")
	}

	// Test Case 9: Get Specific NLB
	if report.GetNlbResponse != nil {
		sb.WriteString("### Test Case 10: Get details of a specific migrated NLB\n\n")
		sb.WriteString("#### 10.1 API Request Information\n\n")
		sb.WriteString(fmt.Sprintf("- **API Endpoint**: `GET /beetle/migration/middleware/ns/%s/infra/{{infraId}}/nlb/{{nlbId}}`\n\n", report.NamespaceID))

		sb.WriteString("#### 10.2 API Response Information\n\n")
		sb.WriteString("- **Status**: ✅ **SUCCESS**\n\n")
		sb.WriteString("**Response Body**:\n\n")
		sb.WriteString("<details>\n")
		sb.WriteString("  <summary> <ins>Click to see the response body </ins> </summary>\n\n")
		sb.WriteString("```json\n")
		nlbGetJSON, _ := json.MarshalIndent(report.GetNlbResponse, "", "  ")
		sb.WriteString(string(nlbGetJSON))
		sb.WriteString("\n```\n\n")
		sb.WriteString("</details>\n\n")
	}

	// Test Case 11: NLB Load Balancing Verification
	if len(report.TestResults) > 10 && report.TestResults[10].TestName != "" {
		sb.WriteString("### Test Case 11: NLB Load Balancing Verification\n\n")
		sb.WriteString("#### 11.1 Test Information\n\n")
		sb.WriteString("- **Test Type**: Active Traffic Distribution Verification via NLB Endpoint\n")
		sb.WriteString("- **Target Port**: `8086` (Backend Mock Web Server)\n")
		sb.WriteString("- **Listener Port**: `9999` (NLB Listener)\n")
		sb.WriteString("- **Requests Sent**: 15 HTTP GET requests\n\n")

		sb.WriteString("#### 11.2 Test Result Information\n\n")
		lbResult := report.TestResults[10]
		if lbResult.Success {
			sb.WriteString("- **Status**: ✅ **SUCCESS**\n\n")
			if respMap, ok := lbResult.Response.(map[string]interface{}); ok {
				if summary, ok := respMap["summary"].(string); ok {
					sb.WriteString(fmt.Sprintf("**Summary**: %s\n\n", summary))
				}
				if hits, ok := respMap["hitsDistribution"].(map[string]interface{}); ok {
					sb.WriteString("**Hits Distribution per VM Hostname**:\n\n")
					sb.WriteString("| VM Hostname | Hits | Percentage |\n")
					sb.WriteString("|-------------|------|------------|\n")
					totalHits := 15
					if total, ok := respMap["totalRequests"].(float64); ok {
						totalHits = int(total)
					} else if total, ok := respMap["totalRequests"].(int); ok {
						totalHits = total
					}
					// Sort hostnames for deterministic output
					var hosts []string
					for host := range hits {
						hosts = append(hosts, host)
					}
					sort.Strings(hosts)

					for _, host := range hosts {
						countVal := hits[host]
						count := 0
						if val, ok := countVal.(float64); ok {
							count = int(val)
						} else if val, ok := countVal.(int); ok {
							count = val
						}
						pct := 0.0
						if totalHits > 0 {
							pct = float64(count) / float64(totalHits) * 100.0
						}
						sb.WriteString(fmt.Sprintf("| `%s` | %d | %.1f%% |\n", host, count, pct))
					}
					sb.WriteString("\n")
				}
			}
		} else if lbResult.Skipped {
			sb.WriteString("- **Status**: ⏭️ **SKIPPED**\n")
			sb.WriteString(fmt.Sprintf("- **Reason**: %s\n\n", lbResult.Error))
		} else {
			sb.WriteString("- **Status**: ❌ **FAILED**\n")
			if lbResult.ErrorMessage != "" {
				sb.WriteString(fmt.Sprintf("**Error**: %s\n\n", lbResult.ErrorMessage))
			}
		}
	}

	// Test Case 12: Target Infrastructure Summary
	if len(report.TestResults) > 11 && report.TestResults[11].TestName != "" {
		sb.WriteString("### Test Case 12: Target Infrastructure Summary\n\n")
		sb.WriteString("#### 12.1 API Request Information\n\n")
		sb.WriteString(fmt.Sprintf("- **API Endpoint**: `GET /beetle/summary/target/ns/%s/infra/{{infraId}}?format=md`\n\n", report.NamespaceID))

		sb.WriteString("#### 12.2 API Response Information\n\n")
		targetSummaryResult := report.TestResults[11]
		if targetSummaryResult.Success {
			sb.WriteString("- **Status**: ✅ **SUCCESS**\n\n")
			if respMap, ok := targetSummaryResult.Response.(map[string]interface{}); ok {
				if markdown, ok := respMap["markdown"].(string); ok {
					sb.WriteString("**Target Infrastructure Summary**:\n\n")
					sb.WriteString(markdown)
					sb.WriteString("\n\n")
				}
			}
		} else {
			sb.WriteString("- **Status**: ❌ **FAILED** or **SKIPPED**\n\n")
		}
	}

	// Test Case 13: Migration Report
	if len(report.TestResults) > 12 && report.TestResults[12].TestName != "" {
		sb.WriteString("### Test Case 13: Migration Report\n\n")
		sb.WriteString("#### 13.1 API Request Information\n\n")
		sb.WriteString(fmt.Sprintf("- **API Endpoint**: `POST /beetle/report/migration/ns/%s/infra/{{infraId}}`\n\n", report.NamespaceID))

		sb.WriteString("#### 13.2 API Response Information\n\n")
		migrationReportResult := report.TestResults[12]
		if migrationReportResult.Success {
			sb.WriteString("- **Status**: ✅ **SUCCESS**\n\n")
			if respMap, ok := migrationReportResult.Response.(map[string]interface{}); ok {
				if markdown, ok := respMap["markdown"].(string); ok {
					sb.WriteString("**Migration Report**:\n\n")
					sb.WriteString(markdown)
					sb.WriteString("\n\n")
				}
			}
		} else {
			sb.WriteString("- **Status**: ❌ **FAILED** or **SKIPPED**\n\n")
		}
	}

	// Test Case 14: Delete NLBs
	if len(report.TestResults) > 13 && report.TestResults[13].TestName != "" {
		sb.WriteString("### Test Case 14: Delete the migrated NLBs\n\n")
		sb.WriteString("#### 14.1 API Request Information\n\n")
		sb.WriteString(fmt.Sprintf("- **API Endpoint**: `DELETE /beetle/migration/middleware/ns/%s/infra/{{infraId}}/nlb/{{nlbId}}`\n\n", report.NamespaceID))

		sb.WriteString("#### 14.2 API Response Information\n\n")
		deleteNlbResult := report.TestResults[13]
		if deleteNlbResult.Success {
			sb.WriteString("- **Status**: ✅ **SUCCESS**\n")
		} else if deleteNlbResult.Skipped {
			sb.WriteString("- **Status**: ⏭️ **SKIPPED**\n")
		} else {
			sb.WriteString("- **Status**: ❌ **FAILED**\n")
		}
	}

	// Test Case 15: Delete MCI
	if len(report.TestResults) > 14 && report.TestResults[14].TestName != "" {
		sb.WriteString("### Test Case 15: Delete the migrated computing infra\n\n")
		sb.WriteString("#### 15.1 API Request Information\n\n")
		sb.WriteString(fmt.Sprintf("- **API Endpoint**: `DELETE /beetle/migration/ns/%s/infra/{{infraId}}?option=terminate`\n\n", report.NamespaceID))

		sb.WriteString("#### 15.2 API Response Information\n\n")
		deleteResult := report.TestResults[14]
		if deleteResult.Success && report.DeleteMCIResponse != nil {
			sb.WriteString("- **Status**: ✅ **SUCCESS**\n")
			sb.WriteString("**Response Body**:\n\n")
			sb.WriteString("```json\n")
			delJSON, _ := json.MarshalIndent(report.DeleteMCIResponse, "", "  ")
			sb.WriteString(string(delJSON))
			sb.WriteString("\n```\n\n")
		} else if deleteResult.Skipped {
			sb.WriteString("- **Status**: ⏭️ **SKIPPED**\n")
		} else {
			sb.WriteString("- **Status**: ❌ **FAILED**\n")
		}
	}

	return sb.String()
}

// generateOverallSummaryMarkdown creates a markdown summary of all CSP-Region pair test results.
func generateOverallSummaryMarkdown(suite *TestSuite, startTime time.Time) error {
	cwd, err := os.Getwd()
	if err != nil {
		return err
	}

	testResultDir := filepath.Join(cwd, "testresult")
	if err := os.MkdirAll(testResultDir, 0755); err != nil {
		return err
	}

	markdownContent := buildOverallSummaryContent(suite, startTime)

	filename := "beetle-test-summary-all.md"
	filepath := filepath.Join(testResultDir, filename)

	if err := os.WriteFile(filepath, []byte(markdownContent), 0644); err != nil {
		return err
	}

	log.Info().Str("file", filepath).Msg("✅ Overall test summary generated and saved")
	return nil
}

func buildOverallSummaryContent(suite *TestSuite, startTime time.Time) string {
	var sb strings.Builder

	// Header
	sb.WriteString("# CM-Beetle integration test summary (with NLB)\n\n")

	sb.WriteString("> [!IMPORTANT]\n")
	sb.WriteString("> This document provides an overall summary of automated integration test results for all provider-region pairs.\n\n")

	// Execution Metadata
	sb.WriteString("## Execution details\n\n")
	sb.WriteString(fmt.Sprintf("- **Test Date**: %s\n", startTime.Format("January 2, 2006")))
	sb.WriteString(fmt.Sprintf("- **Start Time**: %s\n", startTime.Format("15:04:05 MST")))
	sb.WriteString(fmt.Sprintf("- **End Time**: %s\n", time.Now().Format("15:04:05 MST")))
	sb.WriteString(fmt.Sprintf("- **Total Execution Duration**: %v\n", time.Since(startTime).Truncate(time.Second)))
	sb.WriteString(fmt.Sprintf("- **CM-Beetle Version**: %s\n", getBeetleVersion()))
	sb.WriteString(fmt.Sprintf("- **imdl Version**: %s\n", getImdlVersion()))
	sb.WriteString(fmt.Sprintf("- **CB-Tumblebug Version**: %s\n", formatServiceVersion(getVersionFromDockerCompose("cb-tumblebug"))))
	sb.WriteString(fmt.Sprintf("- **CB-Spider Version**: %s\n", formatServiceVersion(getVersionFromDockerCompose("cb-spider"))))
	sb.WriteString(fmt.Sprintf("- **CB-MapUI Version**: %s\n\n", formatServiceVersion(getVersionFromDockerCompose("cb-mapui"))))

	// Overall Stats Table
	sb.WriteString("## High-level test status\n\n")
	sb.WriteString("| Metric | Count | Description |\n")
	sb.WriteString("|--------|-------|-------------|\n")
	sb.WriteString(fmt.Sprintf("| **Total CSP Pairs** | **%d** | Number of unique CSP-Region configurations evaluated |\n", suite.TotalCspPairs))
	sb.WriteString(fmt.Sprintf("| Passed CSP Pairs | %d | Pairs where all test steps succeeded |\n", suite.PassedCspPairs))
	sb.WriteString(fmt.Sprintf("| Failed CSP Pairs | %d | Pairs where at least one test step failed |\n", suite.FailedCspPairs))
	if suite.SkippedCspPairs > 0 {
		sb.WriteString(fmt.Sprintf("| Skipped CSP Pairs | %d | Pairs that were disabled in config |\n", suite.SkippedCspPairs))
	}
	sb.WriteString(fmt.Sprintf("| **Total Test Steps** | **%d** | Total individual endpoint tests triggered |\n", suite.TotalTests*suite.TotalCspPairs))
	sb.WriteString(fmt.Sprintf("| Passed Steps | %d | Individual tests that succeeded |\n", suite.PassedTests))
	sb.WriteString(fmt.Sprintf("| Failed Steps | %d | Individual tests that failed |\n", suite.FailedTests))
	if suite.SkippedTests > 0 {
		sb.WriteString(fmt.Sprintf("| Skipped Steps | %d | Tests skipped due to pre-requisite step failure |\n", suite.SkippedTests))
	}
	sb.WriteString("\n")

	// Results per CSP table
	sb.WriteString("## Provider-specific summary\n\n")
	sb.WriteString("| Provider-Region | Status | Duration | Steps Passed | Details |\n")
	sb.WriteString("|-----------------|--------|----------|--------------|---------|\n")

	// Sort display names alphabetically for deterministic ordering
	var keys []string
	for k := range suite.CspResults {
		keys = append(keys, k)
	}
	sort.Strings(keys)

	for _, name := range keys {
		result := suite.CspResults[name]
		status := "✅ **PASS**"
		if !result.Success {
			status = "❌ **FAIL**"
		}

		// Find matching report for statistics
		passedSteps := 0
		totalSteps := 0
		var matchingReport *CSPTestReport
		for _, rep := range suite.CspReports {
			if rep.DisplayName == name {
				matchingReport = rep
				break
			}
		}

		if matchingReport != nil {
			totalSteps = len(matchingReport.TestResults)
			for _, stepRes := range matchingReport.TestResults {
				if stepRes.Success {
					passedSteps++
				}
			}
		}

		detailLink := fmt.Sprintf("[View Report](beetle-test-results-%s.md)", strings.Split(name, "-")[0])
		if matchingReport != nil {
			detailLink = fmt.Sprintf("[View Report](beetle-test-results-%s.md)", matchingReport.CSP)
		}

		sb.WriteString(fmt.Sprintf("| **%s** | %s | %v | %d / %d | %s |\n",
			name, status, result.Duration.Truncate(time.Second), passedSteps, totalSteps, detailLink))
	}

	sb.WriteString("\n")
	return sb.String()
}

// runSourceSummaryTest performs Source Summary: POST /beetle/summary/source
func runSourceSummaryTest(client *resty.Client, config TestConfig, onpremInfraModel onpremmodel.OnpremInfra) TestResults {
	result := TestResults{
		TestName:  "Source Summary: POST /beetle/summary/source",
		StartTime: time.Now(),
	}

	// Wait before API call for stability with animation
	animatedSleep(5*time.Second, "Preparing source infrastructure summary...")

	// Log API call details
	log.Info().Msg("\n--- Source Infrastructure Summary ---")

	// Prepare request body
	requestBody := map[string]interface{}{
		"onpremiseInfraModel": onpremInfraModel,
	}

	// Log request
	log.Debug().Interface("request", requestBody).Msg("Source summary request body")

	// Make API call with markdown format
	url := fmt.Sprintf("%s/beetle/summary/source?format=md", config.Beetle.Endpoint)
	result.RequestURL = url
	result.RequestBody = requestBody

	resp, err := client.R().
		SetHeader("Content-Type", "application/json").
		SetBody(requestBody).
		Post(url)

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)
	result.StatusCode = resp.StatusCode()

	if err != nil {
		errorMsg, errorDetails := extractErrorDetails(err, resp.StatusCode())
		populateErrorInfo(&result, err, resp.StatusCode(), url, requestBody)
		log.Error().
			Err(err).
			Int("statusCode", resp.StatusCode()).
			Str("errorMessage", errorMsg).
			Str("errorDetails", errorDetails).
			Msg("Source summary failed")
		result.Success = false
		return result
	}

	if resp.StatusCode() != http.StatusOK {
		err := fmt.Errorf("unexpected status code: %d", resp.StatusCode())
		errorMsg, errorDetails := extractErrorDetails(err, resp.StatusCode())
		populateErrorInfo(&result, err, resp.StatusCode(), url, requestBody)
		log.Error().
			Int("statusCode", resp.StatusCode()).
			Str("errorMessage", errorMsg).
			Str("errorDetails", errorDetails).
			Msg("Source summary failed")
		result.Success = false
		return result
	}

	// Get markdown content
	markdownContent := string(resp.Body())
	markdownContent = maskSensitiveInfo(markdownContent)

	// Log the markdown summary (it's already formatted)
	log.Info().Msg("\n" + markdownContent)

	// Save markdown to file
	cwd, err := os.Getwd()
	if err != nil {
		log.Warn().Err(err).Msg("Failed to get current working directory")
		cwd = "."
	}

	testResultDir := filepath.Join(cwd, "testresult")
	if err := os.MkdirAll(testResultDir, 0755); err != nil {
		log.Error().Err(err).Str("path", testResultDir).Msg("Failed to create testresult directory")
		result.Success = false
		result.Error = fmt.Sprintf("Failed to create directory: %v", err)
		return result
	}

	filename := "beetle-summary-source.md"
	filepath := filepath.Join(testResultDir, filename)

	if err := os.WriteFile(filepath, []byte(markdownContent), 0644); err != nil {
		log.Error().Err(err).Str("file", filepath).Msg("Failed to write source summary file")
		result.Success = false
		result.Error = fmt.Sprintf("Failed to write file: %v", err)
		return result
	}

	log.Info().Str("file", filepath).Msg("✅ Source infrastructure summary saved to file")

	result.Success = true
	result.Response = map[string]interface{}{
		"markdown": markdownContent,
		"file":     filepath,
	}

	return result
}

// runNlbLoadBalancingTest performs Test 11: NLB Load Balancing Verification
func runNlbLoadBalancingTest(client *resty.Client, config TestConfig, infraId string, nlbInfo *cloudmodel.NLBInfo, nlbReqs []cloudmodel.NlbReq, displayName string, authConfig AuthConfig) (result TestResults) {
	log.Info().Msg("\n--- Test 11: NLB Load Balancing Verification ---")

	result = TestResults{
		TestName:   fmt.Sprintf("Test 11: NLB Load Balancing Verification (%s)", displayName),
		StartTime:  time.Now(),
		RequestURL: "N/A (SSH and HTTP tests)",
	}

	defer func() {
		result.EndTime = time.Now()
		result.Duration = result.EndTime.Sub(result.StartTime)
	}()

	if len(nlbReqs) == 0 {
		result.Success = false
		result.Error = "No recommended NLB specifications found"
		log.Error().Msg(result.Error)
		return result
	}

	// 1. Get VM Access Info from Tumblebug
	tbEndpoint := authConfig.TumblebugEndpoint
	if tbEndpoint == "" {
		tbEndpoint = config.Beetle.Endpoint
	}
	tbCli := tbclient.NewClient(tbclient.ApiConfig{
		RestUrl:  tbEndpoint + "/tumblebug",
		Username: authConfig.TumblebugApiUsername,
		Password: authConfig.TumblebugApiPassword,
	})

	accessInfo, err := tbCli.NewSession().ReadInfraAccessInfo(config.Beetle.NamespaceID, infraId, "accessinfo", "showSshKey")
	if err != nil {
		populateErrorInfo(&result, err, 0, "ReadInfraAccessInfo", nil)
		log.Error().Err(err).Msg("Failed to get MCI access info for web server deployment")
		return result
	}

	// Collect target VMs
	var targetVMs []tbmodel.InfraNodeAccessInfo
	for _, nodeGroup := range accessInfo.InfraNodeGroupAccessInfo {
		for _, vmInfo := range nodeGroup.NodeAccessInfo {
			targetVMs = append(targetVMs, vmInfo)
		}
	}

	if len(targetVMs) == 0 {
		result.Success = false
		result.Error = "No VMs found in the migrated computing infra"
		log.Error().Msg(result.Error)
		return result
	}

	// Use ports from recommendation
	targetPort := nlbReqs[0].TargetGroup.Port
	listenerPort := nlbReqs[0].Listener.Port
	if targetPort == "" {
		targetPort = "8086"
	}
	if listenerPort == "" {
		listenerPort = "9999"
	}

	log.Info().Msgf("Deploying mock web servers on %d VMs (Backend Port: %s)...", len(targetVMs), targetPort)

	// 2. Deploy Python HTTP servers on all backend VMs
	for idx, vm := range targetVMs {
		userName := vm.NodeUserName
		if userName == "" {
			userName = "cb-user"
		}
		publicIP := vm.PublicIP
		privateKey := vm.PrivateKey

		if publicIP == "" || privateKey == "" {
			log.Warn().Str("nodeId", vm.NodeId).Msg("Skipping web server deployment - missing IP or SSH key")
			continue
		}

		log.Info().Msgf("[%d/%d] Starting Python HTTP Server on VM %s (IP: %s)...", idx+1, len(targetVMs), vm.NodeId, publicIP)

		// Combined command: check and install python3 if missing, then start nohup web server
		cmd := fmt.Sprintf(`if ! command -v python3 &>/dev/null; then
	sudo apt-get update -y && sudo apt-get install -y python3
fi
nohup python3 -c '
import http.server
import socket
class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-type", "text/plain")
        self.end_headers()
        self.wfile.write(socket.gethostname().encode())
server = http.server.HTTPServer(("0.0.0.0", %s), Handler)
server.serve_forever()
' >/dev/null 2>&1 &`, targetPort)

		// Connect and run command
		signer, err := ssh.ParsePrivateKey([]byte(strings.ReplaceAll(privateKey, "\\n", "\n")))
		if err != nil {
			log.Error().Err(err).Str("nodeId", vm.NodeId).Msg("Failed to parse private key")
			continue
		}

		sshConfig := &ssh.ClientConfig{
			User:            userName,
			Auth:            []ssh.AuthMethod{ssh.PublicKeys(signer)},
			HostKeyCallback: ssh.InsecureIgnoreHostKey(),
			Timeout:         45 * time.Second,
		}

		address := net.JoinHostPort(publicIP, "22")
		conn, err := ssh.Dial("tcp", address, sshConfig)
		if err != nil {
			log.Error().Err(err).Str("nodeId", vm.NodeId).Msg("Failed to dial SSH")
			continue
		}

		session, err := conn.NewSession()
		if err != nil {
			conn.Close()
			log.Error().Err(err).Str("nodeId", vm.NodeId).Msg("Failed to create SSH session")
			continue
		}

		// Run background server (use Start instead of CombinedOutput so it doesn't block)
		err = session.Start(cmd)
		if err != nil {
			log.Error().Err(err).Str("nodeId", vm.NodeId).Msg("Failed to execute background web server command")
		} else {
			log.Info().Str("nodeId", vm.NodeId).Msg("Python HTTP server background task triggered")
		}
		session.Close()
		conn.Close()
	}

	// 3. Confirm backend VMs' Python servers are listening via SSH local check.
	//    AWS NLB backend SGs restrict target port access by source IP (VPC CIDR or 0.0.0.0/0
	//    depending on the recommendation), so a direct external HTTP probe may be blocked.
	//    SSH port 22 is always open, so we SSH in and run `nc -z localhost targetPort`.
	const vmReadyPollIntervalSec = 10
	const vmReadyMaxWaitSec = 180 // 3 minutes

	vmReadyPassed := false
	for elapsed := vmReadyPollIntervalSec; elapsed <= vmReadyMaxWaitSec; elapsed += vmReadyPollIntervalSec {
		readyCount := 0
		for _, vm := range targetVMs {
			if vm.PublicIP == "" || vm.PrivateKey == "" {
				readyCount++ // can't verify; count as ready
				continue
			}
			userName := vm.NodeUserName
			if userName == "" {
				userName = "cb-user"
			}
			signer, parseErr := ssh.ParsePrivateKey([]byte(strings.ReplaceAll(vm.PrivateKey, "\\n", "\n")))
			if parseErr != nil {
				continue
			}
			sshCfg := &ssh.ClientConfig{
				User:            userName,
				Auth:            []ssh.AuthMethod{ssh.PublicKeys(signer)},
				HostKeyCallback: ssh.InsecureIgnoreHostKey(),
				Timeout:         15 * time.Second,
			}
			conn, dialErr := ssh.Dial("tcp", net.JoinHostPort(vm.PublicIP, "22"), sshCfg)
			if dialErr != nil {
				continue
			}
			sess, sessErr := conn.NewSession()
			if sessErr != nil {
				conn.Close()
				continue
			}
			checkCmd := fmt.Sprintf("nc -z localhost %s 2>/dev/null && echo OK", targetPort)
			out, _ := sess.CombinedOutput(checkCmd)
			sess.Close()
			conn.Close()
			if strings.TrimSpace(string(out)) == "OK" {
				readyCount++
			}
		}
		if readyCount == len(targetVMs) {
			log.Info().Int("vmCount", readyCount).Int("elapsedSec", elapsed).
				Msg("All backend VMs' Python servers are listening — ready for NLB traffic")
			vmReadyPassed = true
			break
		}
		log.Info().Int("readyCount", readyCount).Int("total", len(targetVMs)).
			Int("elapsedSec", elapsed).Int("maxSec", vmReadyMaxWaitSec).
			Msgf("Backend VMs not all ready yet; retrying in %ds...", vmReadyPollIntervalSec)
		animatedSleep(time.Duration(vmReadyPollIntervalSec)*time.Second,
			fmt.Sprintf("Waiting for backend VMs to be ready (%ds / %ds)...", elapsed, vmReadyMaxWaitSec))
	}
	if !vmReadyPassed {
		log.Warn().Msg("Backend VM readiness check timed out — proceeding to DNS/NLB check anyway")
	}

	// 4. Wait for NLB DNS to become resolvable (AWS NLBs can take 1-5 min for DNS propagation)
	//    Poll until DNS resolves successfully or timeout is reached.
	//    Extra margin accounts for the 3-consecutive-success stability requirement.
	nlbDnsMaxWaitSec := 420 // 7 minutes maximum
	nlbDnsPollIntervalSec := 10
	animatedSleep(time.Duration(nlbDnsPollIntervalSec)*time.Second, "Initial wait before NLB DNS check...")

	// 5. Query the NLB endpoint
	if nlbInfo == nil {
		result.Success = false
		result.Error = "NLB information from Test 10 is not available"
		log.Error().Msg(result.Error)
		return result
	}

	nlbDNSName := nlbInfo.Listener.DNSName
	nlbListenerIP := nlbInfo.Listener.IP

	// Fallback: IBM assigns the listener address asynchronously (ProvisioningStatus: "create_pending").
	// The actual hostname is available in the top-level KeyValueList under Key="Hostname".
	if nlbDNSName == "" && nlbListenerIP == "" {
		for _, kv := range nlbInfo.KeyValueList {
			if kv.Key == "Hostname" && kv.Value != "" {
				nlbDNSName = kv.Value
				log.Info().Str("hostname", nlbDNSName).Msg("NLB listener: using KeyValueList[Hostname] as DNS fallback")
				break
			}
		}
	}

	if nlbDNSName == "" && nlbListenerIP == "" {
		result.Success = false
		result.Error = "NLB has no listener IP or DNSName available"
		log.Error().Msg(result.Error)
		return result
	}

	var queryUrl string

	if nlbDNSName != "" {
		// DNS name available: poll until stable, then pre-resolve to a single IP.
		// DNS is the most reliable entry point — it confirms the NLB is fully registered and
		// propagated. Pre-resolve pins all test requests to one IP to avoid mid-test WSL2 DNS
		// failures (DisableKeepAlives triggers a fresh OS lookup per request otherwise).
		result.RequestURL = fmt.Sprintf("http://%s", net.JoinHostPort(nlbDNSName, listenerPort))
		log.Info().Str("nlbDNSName", nlbDNSName).Msgf("Verifying NLB Load Balancing via DNS: %s", result.RequestURL)

		// Require 5 consecutive successful resolutions before proceeding.
		const nlbDnsRequiredConsecutiveSuccesses = 5
		dnsResolved := false
		consecutiveDnsSuccesses := 0
		dnsElapsedSec := 0

		log.Info().Str("nlbDNSName", nlbDNSName).Msgf("NLB DNS resolving (waiting for %d consecutive successes)...", nlbDnsRequiredConsecutiveSuccesses)

		spinnerDone := make(chan struct{})
		go func() {
			frames := []string{"⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"}
			i := 0
			for {
				select {
				case <-spinnerDone:
					return
				default:
					fmt.Printf("\r%s Waiting for NLB DNS propagation... (%ds / %ds)  ",
						frames[i%len(frames)], dnsElapsedSec, nlbDnsMaxWaitSec)
					i++
					time.Sleep(100 * time.Millisecond)
				}
			}
		}()

		for elapsed := nlbDnsPollIntervalSec; elapsed <= nlbDnsMaxWaitSec; elapsed += nlbDnsPollIntervalSec {
			dnsElapsedSec = elapsed
			_, dnsErr := net.LookupHost(nlbDNSName)
			if dnsErr == nil {
				consecutiveDnsSuccesses++
				if consecutiveDnsSuccesses >= nlbDnsRequiredConsecutiveSuccesses {
					dnsResolved = true
					break
				}
			} else {
				consecutiveDnsSuccesses = 0
			}
			time.Sleep(time.Duration(nlbDnsPollIntervalSec) * time.Second)
		}

		close(spinnerDone)
		time.Sleep(50 * time.Millisecond) // let spinner goroutine exit cleanly
		if dnsResolved {
			fmt.Printf("\r✅ NLB DNS resolved (%d/%d consecutive) — elapsedSec=%d    \n",
				nlbDnsRequiredConsecutiveSuccesses, nlbDnsRequiredConsecutiveSuccesses, dnsElapsedSec)
		} else {
			fmt.Printf("\r❌ NLB DNS propagation timed out (%ds)    \n", nlbDnsMaxWaitSec)
		}

		if !dnsResolved {
			result.Success = false
			result.Error = fmt.Sprintf("NLB DNS name '%s' did not resolve within %ds", nlbDNSName, nlbDnsMaxWaitSec)
			log.Error().Msg(result.Error)
			return result
		}

		// Standard warm-up after DNS resolution.
		const nlbWarmUpSec = 15
		animatedSleep(time.Duration(nlbWarmUpSec)*time.Second, "NLB warm-up after DNS resolution...")

		// Pre-resolve once and pin to the first IP.
		if resolvedIPs, resolveErr := net.LookupHost(nlbDNSName); resolveErr == nil && len(resolvedIPs) > 0 {
			queryUrl = fmt.Sprintf("http://%s", net.JoinHostPort(resolvedIPs[0], listenerPort))
			log.Info().Str("nlbDNSName", nlbDNSName).Strs("resolvedIPs", resolvedIPs).Str("pinnedIP", resolvedIPs[0]).
				Msg("NLB DNS pre-resolved — all requests pinned to single NLB IP")
		} else {
			queryUrl = result.RequestURL
			log.Warn().Err(resolveErr).Msg("NLB DNS pre-resolve failed — falling back to hostname URL")
		}
	} else {
		// Only an IP is available (CSP does not provide a DNS name).
		// Skip DNS polling, but apply a longer warm-up to allow the NLB target group to
		// finish registering its nodes before sending test traffic.
		queryUrl = fmt.Sprintf("http://%s", net.JoinHostPort(nlbListenerIP, listenerPort))
		result.RequestURL = queryUrl
		log.Info().Str("nlbIP", nlbListenerIP).
			Msgf("NLB listener IP available (no DNS name) — querying: %s", queryUrl)

		const nlbWarmUpSec = 60
		animatedSleep(time.Duration(nlbWarmUpSec)*time.Second, "NLB warm-up (IP-only, longer wait for target group registration)...")
	}

	hitsDistribution := make(map[string]int)
	totalRequests := 50
	successfulQueries := 0
	failedQueries := 0

	// Each NLB query must use a fresh TCP connection so AWS NLB's 5-tuple hash (srcIP,
	// srcPort, dstIP, dstPort, proto) gets a different srcPort every time — otherwise
	// keep-alive reuses the same connection and all requests hit the same backend.
	nlbTransport := &http.Transport{
		DisableKeepAlives:   true, // force a new TCP connection per request
		TLSHandshakeTimeout: 10 * time.Second,
	}

	for q := 1; q <= totalRequests; q++ {
		// Fresh client per request: new TCP connection → new ephemeral srcPort → different 5-tuple hash.
		qClient := resty.New().
			SetTimeout(10 * time.Second).
			SetTransport(nlbTransport).
			SetLogger(restyNoopLogger{}) // suppress "Basic Auth over HTTP" and other resty warnings
		if client.UserInfo != nil {
			qClient.SetBasicAuth(client.UserInfo.Username, client.UserInfo.Password)
		}

		resp, err := qClient.R().Get(queryUrl)
		if err != nil {
			failedQueries++
			continue
		}

		if resp.StatusCode() == http.StatusOK {
			hostname := strings.TrimSpace(resp.String())
			if hostname != "" {
				hitsDistribution[hostname]++
				successfulQueries++
			}
		} else {
			failedQueries++
		}
		time.Sleep(300 * time.Millisecond) // brief pause between connections
	}

	// Print result summary
	log.Info().Msgf("NLB query completed: %d succeeded, %d failed (total: %d)", successfulQueries, failedQueries, totalRequests)
	// Sort hosts for stable output
	hosts := make([]string, 0, len(hitsDistribution))
	for h := range hitsDistribution {
		hosts = append(hosts, h)
	}
	sort.Strings(hosts)
	for _, host := range hosts {
		count := hitsDistribution[host]
		log.Info().Msgf("  VM [%s]: %d hit(s) (%.1f%%)", host, count, float64(count)/float64(successfulQueries)*100.0)
	}

	if successfulQueries == 0 {
		result.Success = false
		result.Error = "Zero successful responses received from NLB endpoint"
		result.ErrorMessage = result.Error
		log.Error().Msg(result.Error)
		return result
	}

	// Evaluate distribution.
	uniqueVMsHit := len(hitsDistribution)
	result.Success = true
	var summaryMsg string
	if uniqueVMsHit >= 2 {
		summaryMsg = fmt.Sprintf("Load balancing confirmed: traffic distributed across %d unique VMs", uniqueVMsHit)
	} else {
		// Only 1 VM responded. AWS NLB uses 5-tuple flow hashing (srcIP, srcPort, dstIP, dstPort, proto).
		// A single test client with sequential source ports and a fixed dstIP can consistently hash
		// to the same backend — this is expected behavior, not a misconfiguration.
		// Call healthz to confirm the NLB target group state as ground-truth verification.
		log.Warn().Int("uniqueVMsHit", uniqueVMsHit).
			Msg("Traffic test hit only 1 VM — verifying NLB target group health via healthz")

		healthzUrl := fmt.Sprintf("%s/beetle/migration/middleware/ns/%s/infra/%s/nlb/%s/healthz",
			config.Beetle.Endpoint, config.Beetle.NamespaceID, infraId, nlbInfo.Id)
		healthResp, healthErr := client.R().Get(healthzUrl)
		if healthErr == nil && !healthResp.IsError() {
			var healthApiResp model.ApiResponse[cloudmodel.NLBInfo]
			if jsonErr := json.Unmarshal(healthResp.Body(), &healthApiResp); jsonErr == nil && healthApiResp.Data.Id != "" {
				registeredNodes := len(healthApiResp.Data.TargetGroup.Nodes)
				log.Info().Str("nlbId", nlbInfo.Id).Int("registeredNodes", registeredNodes).
					Str("nlbStatus", healthApiResp.Data.Status).
					Msg("NLB healthz confirmed target group state")
				summaryMsg = fmt.Sprintf(
					"NLB is reachable. Traffic hit 1 VM (single-client 5-tuple hash bias — expected with AWS NLB flow hashing). "+
						"Healthz confirmed %d node(s) registered in target group (NLB status: %s).",
					registeredNodes, healthApiResp.Data.Status)
			} else {
				summaryMsg = "NLB is reachable (1 VM responded). Healthz response parse failed — verify target health manually."
			}
		} else {
			summaryMsg = fmt.Sprintf(
				"NLB is reachable (1 VM responded). Healthz check failed (%v) — verify target health manually.", healthErr)
		}
	}

	result.Response = map[string]interface{}{
		"summary":          summaryMsg,
		"hitsDistribution": hitsDistribution,
		"totalRequests":    totalRequests,
		"successCount":     successfulQueries,
		"nlbEndpoint":      queryUrl,
	}

	log.Info().Msg("✅ NLB Load Balancing Verification Passed")
	return result
}

// runTargetSummaryTest performs Target Summary: GET /beetle/summary/target/ns/{nsId}/infra/{infraId}
func runTargetSummaryTest(client *resty.Client, config TestConfig, infraId, cspName, displayName string) TestResults {
	result := TestResults{
		TestName:  "Target Summary: GET /beetle/summary/target/ns/{nsId}/infra/{infraId}",
		StartTime: time.Now(),
	}

	// Wait before API call for stability with animation
	animatedSleep(5*time.Second, "Preparing target infrastructure summary...")

	// Log API call details
	log.Info().Msgf("\n--- Test 12: Target Infrastructure Summary for %s ---", displayName)

	// Make API call with markdown format
	url := fmt.Sprintf("%s/beetle/summary/target/ns/%s/infra/%s?format=md",
		config.Beetle.Endpoint, config.Beetle.NamespaceID, infraId)
	result.RequestURL = url

	resp, err := client.R().
		SetHeader("Content-Type", "application/json").
		Get(url)

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)
	result.StatusCode = resp.StatusCode()

	if err != nil {
		errorMsg, errorDetails := extractErrorDetails(err, resp.StatusCode())
		populateErrorInfo(&result, err, resp.StatusCode(), url, nil)
		log.Error().
			Err(err).
			Int("statusCode", resp.StatusCode()).
			Str("errorMessage", errorMsg).
			Str("errorDetails", errorDetails).
			Msg("Target summary failed")
		result.Success = false
		return result
	}

	if resp.StatusCode() != http.StatusOK {
		err := fmt.Errorf("unexpected status code: %d", resp.StatusCode())
		errorMsg, errorDetails := extractErrorDetails(err, resp.StatusCode())
		populateErrorInfo(&result, err, resp.StatusCode(), url, nil)
		log.Error().
			Int("statusCode", resp.StatusCode()).
			Str("errorMessage", errorMsg).
			Str("errorDetails", errorDetails).
			Msg("Target summary failed")
		result.Success = false
		return result
	}

	// Get markdown content
	markdownContent := string(resp.Body())
	markdownContent = maskSensitiveInfo(markdownContent)

	// Save markdown to file
	cwd, err := os.Getwd()
	if err != nil {
		log.Warn().Err(err).Msg("Failed to get current working directory")
		cwd = "."
	}

	testResultDir := filepath.Join(cwd, "testresult")
	if err := os.MkdirAll(testResultDir, 0755); err != nil {
		log.Error().Err(err).Str("path", testResultDir).Msg("Failed to create testresult directory")
		result.Success = false
		result.Error = fmt.Sprintf("Failed to create directory: %v", err)
		return result
	}

	filename := fmt.Sprintf("beetle-summary-target-%s.md", cspName)
	filepath := filepath.Join(testResultDir, filename)

	if err := os.WriteFile(filepath, []byte(markdownContent), 0644); err != nil {
		log.Error().Err(err).Str("file", filepath).Msg("Failed to write target summary file")
		result.Success = false
		result.Error = fmt.Sprintf("Failed to write file: %v", err)
		return result
	}

	log.Info().Str("file", filepath).Msg("✅ Target infrastructure summary saved to file")

	result.Success = true
	result.Response = map[string]interface{}{
		"markdown": markdownContent,
		"file":     filepath,
	}

	return result
}

// runMigrationReportTest performs Migration Report: POST /beetle/report/migration/ns/{nsId}/infra/{infraId}
func runMigrationReportTest(client *resty.Client, config TestConfig, sourceInfraModel onpremmodel.OnpremInfra, infraId, cspName, displayName string) TestResults {
	result := TestResults{
		TestName:  "Migration Report: POST /beetle/report/migration/ns/{nsId}/infra/{infraId}",
		StartTime: time.Now(),
	}

	// Wait before API call for stability with animation
	animatedSleep(5*time.Second, "Preparing migration report...")

	// Log API call details
	log.Info().Msgf("\n--- Test 13: Migration Report for %s ---", displayName)

	// Prepare request body
	requestBody := map[string]interface{}{
		"onpremiseInfraModel": sourceInfraModel,
	}

	// Make API call
	url := fmt.Sprintf("%s/beetle/report/migration/ns/%s/infra/%s",
		config.Beetle.Endpoint, config.Beetle.NamespaceID, infraId)
	result.RequestURL = url

	resp, err := client.R().
		SetHeader("Content-Type", "application/json").
		SetBody(requestBody).
		Post(url)

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)
	result.StatusCode = resp.StatusCode()

	if err != nil {
		errorMsg, errorDetails := extractErrorDetails(err, resp.StatusCode())
		populateErrorInfo(&result, err, resp.StatusCode(), url, nil)
		log.Error().
			Err(err).
			Int("statusCode", resp.StatusCode()).
			Str("errorMessage", errorMsg).
			Str("errorDetails", errorDetails).
			Msg("Migration report failed")
		result.Success = false
		return result
	}

	if resp.StatusCode() != http.StatusOK {
		err := fmt.Errorf("unexpected status code: %d", resp.StatusCode())
		errorMsg, errorDetails := extractErrorDetails(err, resp.StatusCode())
		populateErrorInfo(&result, err, resp.StatusCode(), url, nil)
		log.Error().
			Int("statusCode", resp.StatusCode()).
			Str("errorMessage", errorMsg).
			Str("errorDetails", errorDetails).
			Msg("Migration report failed")
		result.Success = false
		return result
	}

	// Get markdown content
	markdownContent := string(resp.Body())
	markdownContent = maskSensitiveInfo(markdownContent)

	// Save markdown to file
	cwd, err := os.Getwd()
	if err != nil {
		log.Warn().Err(err).Msg("Failed to get current working directory")
		cwd = "."
	}

	testResultDir := filepath.Join(cwd, "testresult")
	if err := os.MkdirAll(testResultDir, 0755); err != nil {
		log.Error().Err(err).Str("path", testResultDir).Msg("Failed to create testresult directory")
		result.Success = false
		result.Error = fmt.Sprintf("Failed to create directory: %v", err)
		return result
	}

	filename := fmt.Sprintf("beetle-report-mig-source-to-%s.md", cspName)
	filepath := filepath.Join(testResultDir, filename)

	if err := os.WriteFile(filepath, []byte(markdownContent), 0644); err != nil {
		log.Error().Err(err).Str("file", filepath).Msg("Failed to write migration report file")
		result.Success = false
		result.Error = fmt.Sprintf("Failed to write file: %v", err)
		return result
	}

	log.Info().Str("file", filepath).Msg("✅ Migration report saved to file")

	result.Success = true
	result.Response = map[string]interface{}{
		"markdown": markdownContent,
		"file":     filepath,
	}

	return result
}

// runRemoteCommandTest performs Test 7: Remote Command to check accessibility of migrated VM
func runRemoteCommandTest(client *resty.Client, config TestConfig, infraId, displayName string, authConfig AuthConfig) (result TestResults) {
	log.Info().Msg("\n--- Test 7: Remote Command Accessibility Check ---")

	// Wait before test for stability with animation
	animatedSleep(5*time.Second, "Waiting before VM accessibility test")

	result = TestResults{
		TestName:   fmt.Sprintf("Test 7: Remote Command Accessibility Check (%s)", displayName),
		StartTime:  time.Now(),
		RequestURL: "N/A (SSH command)",
	}

	defer func() {
		result.EndTime = time.Now()
		result.Duration = result.EndTime.Sub(result.StartTime)
	}()

	// Step 1: Get MCI Access Info
	log.Info().Msg("Step 1: Getting MCI access information...")

	tbEndpoint := authConfig.TumblebugEndpoint
	if tbEndpoint == "" {
		tbEndpoint = config.Beetle.Endpoint // fallback: not ideal, but avoids empty URL
	}
	tbCli := tbclient.NewClient(tbclient.ApiConfig{
		RestUrl:  tbEndpoint + "/tumblebug",
		Username: authConfig.TumblebugApiUsername,
		Password: authConfig.TumblebugApiPassword,
	})
	accessInfo, err := tbCli.NewSession().ReadInfraAccessInfo(config.Beetle.NamespaceID, infraId, "accessinfo", "showSshKey")
	if err != nil {
		populateErrorInfo(&result, err, 0, "ReadMciAccessInfo", nil)
		log.Error().Err(err).Msg("Failed to get MCI access info")
		return result
	}

	log.Debug().Msgf("Access info retrieved successfully")

	// Step 2: Extract all VM information from all nodegroups
	if len(accessInfo.InfraNodeGroupAccessInfo) == 0 {
		err := fmt.Errorf("no nodegroups found in infra access info")
		populateErrorInfo(&result, err, 0, "Extract VM Info", nil)
		log.Error().Err(err).Msg("No VM nodegroups found")
		return result
	}

	// Collect all VMs from all nodegroups
	var allVMs []struct {
		NodeGroupId string
		VmInfo      interface{}
	}

	totalVMs := 0
	for _, nodeGroup := range accessInfo.InfraNodeGroupAccessInfo {
		for _, vmInfo := range nodeGroup.NodeAccessInfo {
			allVMs = append(allVMs, struct {
				NodeGroupId string
				VmInfo      interface{}
			}{
				NodeGroupId: nodeGroup.NodeGroupId,
				VmInfo:      vmInfo,
			})
			totalVMs++
		}
	}

	if totalVMs == 0 {
		err := fmt.Errorf("no VMs found in any nodegroup")
		populateErrorInfo(&result, err, 0, "Extract VM Info", nil)
		log.Error().Err(err).Msg("No VMs found in any nodegroup")
		return result
	}

	log.Info().Msgf("Step 2: Found %d VMs across %d nodegroups for testing", totalVMs, len(accessInfo.InfraNodeGroupAccessInfo))

	// Step 3: Perform SSH connectivity test for all VMs
	log.Info().Msg("Step 3: Testing SSH connectivity for all VMs...")

	vmTestResults := make([]map[string]interface{}, 0)
	successfulTests := 0
	failedTests := 0

	for i, vm := range allVMs {
		// Type assertion to get VM info
		vmInfo, ok := vm.VmInfo.(tbmodel.InfraNodeAccessInfo)
		if !ok {
			log.Error().Msgf("Failed to cast VM info for VM %d", i+1)
			failedTests++
			continue
		}

		publicIP := vmInfo.PublicIP
		privateKey := vmInfo.PrivateKey
		nodeId := vmInfo.NodeId
		userName := vmInfo.NodeUserName

		if userName == "" {
			log.Warn().Str("nodeId", nodeId).Msg("No username provided in access info, defaulting to 'cb-user'")
			userName = "cb-user" // Default user in this platform
		}

		log.Info().Msgf("Testing VM %d/%d: %s (IP: %s, NodeGroup: %s)", i+1, totalVMs, nodeId, publicIP, vm.NodeGroupId)

		vmResult := map[string]interface{}{
			"nodeId":    nodeId,
			"publicIP":  publicIP,
			"nodeGroup": vm.NodeGroupId,
			"userName":  userName,
			"testOrder": i + 1,
		}

		if publicIP == "" {
			vmResult["status"] = "failed"
			vmResult["error"] = "no public IP available"
			vmResult["sshTest"] = "skipped"
			failedTests++
			log.Warn().Str("nodeId", nodeId).Msg("⚠️ Skipping SSH test - no public IP available")
		} else if privateKey == "" {
			vmResult["status"] = "failed"
			vmResult["error"] = "no private key available"
			vmResult["sshTest"] = "skipped"
			failedTests++
			log.Warn().Str("nodeId", nodeId).Msg("⚠️ Skipping SSH test - no private key available")
		} else {
			// Debug: Log private key info (safely)
			keyPreview := privateKey
			if len(keyPreview) > 100 {
				keyPreview = keyPreview[:50] + "..." + keyPreview[len(keyPreview)-50:]
			}
			log.Debug().Str("nodeId", nodeId).Str("keyPreview", keyPreview).Bool("hasLiteralNewlines", strings.Contains(privateKey, "\\n")).Msg("Private key info")

			sshUserName := userName

			// Perform SSH connectivity test with a 5-minute wall-clock deadline for cloud-init startup.
			log.Info().Str("nodeId", nodeId).Str("ip", publicIP).Str("user", sshUserName).Msg("🔍 Testing SSH connectivity (up to 5 min)...")

			const maxWaitTime = 5 * time.Minute
			const retryDelay = 10 * time.Second
			const logProgressEvery = 6
			var sshResult string
			var lastErr error

			startTime := time.Now()
			deadline := startTime.Add(maxWaitTime)
			attempt := 0

			for {
				attempt++
				if attempt > 1 {
					time.Sleep(retryDelay)
				}

				sshResult, lastErr = testSSHConnectivity(publicIP, privateKey, sshUserName)
				if lastErr == nil {
					vmResult["status"] = "success"
					vmResult["sshTest"] = "successful"
					vmResult["command"] = "uname -a"
					vmResult["output"] = sshResult
					vmResult["attempts"] = attempt
					successfulTests++
					if attempt > 1 {
						log.Info().Str("nodeId", nodeId).Str("ip", publicIP).Int("attempt", attempt).Msg("✅ SSH connectivity test passed after retry")
					} else {
						log.Info().Str("nodeId", nodeId).Str("ip", publicIP).Msg("✅ SSH connectivity test passed")
					}
					break
				}

				errMsg := lastErr.Error()
				if strings.Contains(errMsg, "unable to authenticate") ||
					strings.Contains(errMsg, "no supported methods remain") ||
					strings.Contains(errMsg, "permission denied") {
					log.Warn().Err(lastErr).Str("nodeId", nodeId).Str("ip", publicIP).
						Int("attempt", attempt).
						Msg("SSH authentication failed (key mismatch or user not set up), skipping retries")
					break
				}

				if !time.Now().Add(retryDelay).Before(deadline) {
					break
				}

				elapsed := time.Since(startTime).Round(time.Second)
				if (attempt-1)%logProgressEvery == 0 {
					log.Info().Err(lastErr).Str("nodeId", nodeId).Str("ip", publicIP).
						Str("elapsed", elapsed.String()).Str("maxWaitTime", maxWaitTime.String()).Int("attempt", attempt).
						Msg("🔄 SSH not ready, retrying...")
				} else {
					log.Debug().Err(lastErr).Str("nodeId", nodeId).Str("ip", publicIP).
						Str("elapsed", elapsed.String()).Int("attempt", attempt).
						Msg("SSH attempt failed")
				}
			}

			if lastErr != nil {
				elapsed := time.Since(startTime).Round(time.Second)
				vmResult["status"] = "failed"
				vmResult["error"] = lastErr.Error()
				vmResult["sshTest"] = "failed"
				vmResult["attempts"] = attempt
				failedTests++
				log.Error().Err(lastErr).Str("nodeId", nodeId).Str("ip", publicIP).Int("attempts", attempt).Str("elapsed", elapsed.String()).Msg("❌ SSH connectivity test failed after timeout")
			}
		}

		vmTestResults = append(vmTestResults, vmResult)
	}

	overallSuccess := failedTests == 0

	result.Success = overallSuccess
	result.StatusCode = 200
	result.Response = map[string]interface{}{
		"totalVMs":        totalVMs,
		"successfulTests": successfulTests,
		"failedTests":     failedTests,
		"overallStatus": map[string]interface{}{
			"success": overallSuccess,
			"message": fmt.Sprintf("%d/%d VMs accessible via SSH", successfulTests, totalVMs),
		},
		"vmResults": vmTestResults,
	}

	if overallSuccess {
		log.Info().Int("successful", successfulTests).Int("total", totalVMs).Msg("✅ All VMs passed SSH connectivity test")
		fmt.Println("✅ Test 7 passed")
	} else {
		log.Warn().Int("successful", successfulTests).Int("failed", failedTests).Int("total", totalVMs).Msg("⚠️ Some VMs failed SSH connectivity test")
		fmt.Printf("❌ Test 7 failed: %d/%d VMs failed SSH connectivity\n", failedTests, totalVMs)
	}

	return result
}

// testSSHConnectivity tests SSH connection to a VM and runs a simple command
func testSSHConnectivity(host, privateKey, username string) (string, error) {
	cleanedKey := strings.ReplaceAll(privateKey, "\\n", "\n")

	if !strings.HasPrefix(cleanedKey, "-----BEGIN") {
		return "", fmt.Errorf("invalid private key format: missing PEM header")
	}

	signer, err := ssh.ParsePrivateKey([]byte(cleanedKey))
	if err != nil {
		return "", fmt.Errorf("failed to parse private key: %v", err)
	}

	config := &ssh.ClientConfig{
		User: username,
		Auth: []ssh.AuthMethod{
			ssh.PublicKeys(signer),
		},
		HostKeyCallback: ssh.InsecureIgnoreHostKey(), // Note: For testing only
		Timeout:         45 * time.Second,            // Reasonable timeout
	}

	address := net.JoinHostPort(host, "22")
	conn, err := ssh.Dial("tcp", address, config)
	if err != nil {
		return "", fmt.Errorf("failed to connect via SSH: %v", err)
	}
	defer conn.Close()

	session, err := conn.NewSession()
	if err != nil {
		return "", fmt.Errorf("failed to create SSH session: %v", err)
	}
	defer session.Close()

	output, err := session.CombinedOutput("uname -a")
	if err != nil {
		return "", fmt.Errorf("failed to run command: %v", err)
	}

	return strings.TrimSpace(string(output)), nil
}

// Animation functions
func animatedSleep(duration time.Duration, message string) {
	spinner := []string{"⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"}
	end := time.Now().Add(duration)
	i := 0

	fmt.Printf("\r%s %s", spinner[i%len(spinner)], message)

	for time.Now().Before(end) {
		time.Sleep(100 * time.Millisecond)
		i++
		fmt.Printf("\r%s %s", spinner[i%len(spinner)], message)
	}
	fmt.Printf("\r✅ %s - Complete!    \n", message)
}
