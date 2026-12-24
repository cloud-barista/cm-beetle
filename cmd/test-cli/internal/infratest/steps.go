package infratest

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/go-resty/resty/v2"
	"github.com/rs/zerolog/log"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/controller"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"
	"github.com/cloud-barista/cm-beetle/pkg/core/validation"
)

// RunValidationTest performs POST /beetle/validation/ns/{nsId}/infra.
func RunValidationTest(client *resty.Client, cfg TestConfig, validationRequestBody controller.ValidateInfraRequest, displayName string) TestResults {
	fmt.Printf("\n--- Test 2: POST /beetle/validation/ns/%s/infra ---\n", cfg.Beetle.NamespaceID)
	AnimatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("Test 2: POST /beetle/validation/ns/{nsId}/infra (%s)", displayName),
		StartTime: time.Now(),
	}

	var apiResponse model.ApiResponse[validation.ValidationResult]
	url := fmt.Sprintf("%s/beetle/validation/ns/%s/infra", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID)
	log.Debug().Msgf("API Request URL: %s", url)
	log.Debug().Msgf("API Request Body: %+v", validationRequestBody)

	err := common.ExecuteHttpRequest(client, "POST", url, nil, true, &validationRequestBody, &apiResponse, 0)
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
	result.Response = ResponseToMap(apiResponse)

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

// RunMigrationTest performs POST /beetle/migration/ns/{nsId}/infra.
func RunMigrationTest(client *resty.Client, cfg TestConfig, migrationRequestBody controller.MigrateInfraRequest, nameSeed, displayName string) TestResults {
	fmt.Printf("\n--- Test 3: POST /beetle/migration/ns/%s/infra ---\n", cfg.Beetle.NamespaceID)
	AnimatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("POST /beetle/migration/ns/{nsId}/infra (%s)", displayName),
		StartTime: time.Now(),
	}

	var apiResponse model.ApiResponse[controller.MigrateInfraResponse]
	url := fmt.Sprintf("%s/beetle/migration/ns/%s/infra", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID)
	if nameSeed != "" {
		url += "?nameSeed=" + nameSeed
	}
	log.Debug().Msgf("API Request URL: %s", url)
	log.Debug().Msgf("API Request Body: %+v", migrationRequestBody)

	err := common.ExecuteHttpRequest(client, "POST", url, nil, true, &migrationRequestBody, &apiResponse, 0)
	vmInfraInfo := apiResponse.Data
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
		result.Response = ResponseToMap(apiResponse)
		fmt.Printf("❌ Test 3 failed: %s\n", result.Error)
	} else {
		result.Success = true
		result.StatusCode = 200
		result.Response = ResponseToMap(apiResponse)
		fmt.Println("✅ Test 3 passed")
	}
	return result
}

// RunListInfraTest performs GET /beetle/migration/ns/{nsId}/infra.
func RunListInfraTest(client *resty.Client, cfg TestConfig, displayName string) TestResults {
	fmt.Printf("\n--- Test 4: GET /beetle/migration/ns/%s/infra ---\n", cfg.Beetle.NamespaceID)
	AnimatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("GET /beetle/migration/ns/{nsId}/infra (%s)", displayName),
		StartTime: time.Now(),
	}

	url := fmt.Sprintf("%s/beetle/migration/ns/%s/infra", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID)
	log.Debug().Msgf("API Request URL: %s", url)

	var apiResponse model.ApiResponse[cloudmodel.InfraInfoList]
	var emptyBody any = common.NoBody
	err := common.ExecuteHttpRequest(client, "GET", url, nil, common.SetUseBody(emptyBody), &emptyBody, &apiResponse, 0)
	log.Debug().Msgf("API Response Body: %+v", apiResponse.Data)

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
		result.Response = ResponseToMap(apiResponse)
		fmt.Println("✅ Test 4 passed")
	}
	return result
}

// RunListInfraIDsTest performs GET /beetle/migration/ns/{nsId}/infra?option=id.
func RunListInfraIDsTest(client *resty.Client, cfg TestConfig, displayName string) TestResults {
	fmt.Printf("\n--- Test 5: GET /beetle/migration/ns/%s/infra?option=id ---\n", cfg.Beetle.NamespaceID)
	AnimatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("GET /beetle/migration/ns/{nsId}/infra?option=id (%s)", displayName),
		StartTime: time.Now(),
	}

	url := fmt.Sprintf("%s/beetle/migration/ns/%s/infra?option=id", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID)
	log.Debug().Msgf("API Request URL: %s", url)

	var apiResponse model.ApiResponse[cloudmodel.IdList]
	var emptyBody any = common.NoBody
	err := common.ExecuteHttpRequest(client, "GET", url, nil, common.SetUseBody(emptyBody), &emptyBody, &apiResponse, 0)
	log.Debug().Msgf("API Response Body: %+v", apiResponse.Data)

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
		result.Response = ResponseToMap(apiResponse)
		fmt.Println("✅ Test 5 passed")
	}
	return result
}

// RunGetInfraTest performs GET /beetle/migration/ns/{nsId}/infra/{infraId}.
func RunGetInfraTest(client *resty.Client, cfg TestConfig, infraID, displayName string) (TestResults, bool) {
	if infraID == "" {
		fmt.Println("⚠️  Test 6 skipped: No Infra ID available")
		return TestResults{
			TestName: fmt.Sprintf("GET /beetle/migration/ns/{nsId}/infra/{infraId} (%s)", displayName),
			Success:  false,
			Skipped:  true,
			Error:    "Infra ID not available from previous tests",
		}, false
	}

	fmt.Printf("\n--- Test 6: GET /beetle/migration/ns/%s/infra/%s ---\n", cfg.Beetle.NamespaceID, infraID)
	AnimatedSleep(5*time.Second, "Waiting for a while for the previous task to be completed safely")

	result := TestResults{
		TestName:  fmt.Sprintf("GET /beetle/migration/ns/{nsId}/infra/{infraId} (%s)", displayName),
		StartTime: time.Now(),
	}

	url := fmt.Sprintf("%s/beetle/migration/ns/%s/infra/%s", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID, infraID)
	log.Debug().Msgf("API Request URL: %s", url)

	var apiResponse model.ApiResponse[cloudmodel.VmInfraInfo]
	var emptyBody any = common.NoBody
	err := common.ExecuteHttpRequest(client, "GET", url, nil, common.SetUseBody(emptyBody), &emptyBody, &apiResponse, 0)
	log.Debug().Msgf("API Response Body: %+v", apiResponse.Data)

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)

	if err != nil {
		result.Success = false
		result.Error = err.Error()
		result.StatusCode = 0
		fmt.Printf("❌ Test 6 failed: %s\n", result.Error)
	} else {
		result.Success = true
		result.StatusCode = 200
		result.Response = ResponseToMap(apiResponse)
		fmt.Println("✅ Test 6 passed")
	}
	return result, true
}

func runMarkdownReportStep(
	client *resty.Client,
	method string,
	url string,
	requestBody any,
	testName string,
	waitMsg string,
	banner string,
	failLog string,
	outputFilename string,
	saveLog string,
	logBody bool,
) TestResults {
	result := TestResults{
		TestName:    testName,
		StartTime:   time.Now(),
		RequestURL:  url,
		RequestBody: requestBody,
	}

	AnimatedSleep(5*time.Second, waitMsg)
	log.Info().Msg(banner)

	req := client.R().SetHeader("Content-Type", "application/json")
	if requestBody != nil {
		req.SetBody(requestBody)
	}

	var resp *resty.Response
	var err error
	if method == http.MethodGet {
		resp, err = req.Get(url)
	} else {
		resp, err = req.Post(url)
	}

	result.EndTime = time.Now()
	result.Duration = result.EndTime.Sub(result.StartTime)
	if resp != nil {
		result.StatusCode = resp.StatusCode()
	}

	if err != nil {
		errorMsg, errorDetails := ExtractErrorDetails(err, result.StatusCode)
		PopulateErrorInfo(&result, err, result.StatusCode, url, requestBody)
		log.Error().Err(err).Int("statusCode", result.StatusCode).Str("errorMessage", errorMsg).Str("errorDetails", errorDetails).Msg(failLog)
		result.Success = false
		return result
	}

	if resp.StatusCode() != http.StatusOK {
		statusErr := fmt.Errorf("unexpected status code: %d", resp.StatusCode())
		errorMsg, errorDetails := ExtractErrorDetails(statusErr, resp.StatusCode())
		PopulateErrorInfo(&result, statusErr, resp.StatusCode(), url, requestBody)
		log.Error().Int("statusCode", resp.StatusCode()).Str("errorMessage", errorMsg).Str("errorDetails", errorDetails).Msg(failLog)
		result.Success = false
		return result
	}

	markdownContent := MaskSensitiveInfo(string(resp.Body()))
	if logBody {
		log.Info().Msg("\n" + markdownContent)
	}

	cwd, cwdErr := os.Getwd()
	if cwdErr != nil {
		log.Warn().Err(cwdErr).Msg("Failed to get current working directory")
		cwd = "."
	}
	testResultDir := filepath.Join(cwd, "testresult")
	if mkErr := os.MkdirAll(testResultDir, 0755); mkErr != nil {
		log.Error().Err(mkErr).Str("path", testResultDir).Msg("Failed to create testresult directory")
		result.Success = false
		result.Error = fmt.Sprintf("Failed to create directory: %v", mkErr)
		return result
	}

	outPath := filepath.Join(testResultDir, outputFilename)
	if writeErr := os.WriteFile(outPath, []byte(markdownContent), 0644); writeErr != nil {
		log.Error().Err(writeErr).Str("file", outPath).Msg("Failed to write markdown report file")
		result.Success = false
		result.Error = fmt.Sprintf("Failed to write file: %v", writeErr)
		return result
	}

	log.Info().Str("file", outPath).Msg(saveLog)
	result.Success = true
	result.Response = map[string]any{
		"markdown": markdownContent,
		"file":     outPath,
	}
	return result
}

// RunSourceSummaryTest performs POST /beetle/summary/source?format=md and writes beetle-summary-source.md.
func RunSourceSummaryTest(client *resty.Client, cfg TestConfig, sourceInfra onpremmodel.OnpremInfra) TestResults {
	requestBody := map[string]any{"onpremiseInfraModel": sourceInfra}
	url := fmt.Sprintf("%s/beetle/summary/source?format=md", cfg.Beetle.Endpoint)
	return runMarkdownReportStep(
		client, http.MethodPost, url, requestBody,
		"Source Summary: POST /beetle/summary/source",
		"Preparing source infrastructure summary...",
		"\n--- Source Infrastructure Summary ---",
		"Source summary failed",
		"beetle-summary-source.md",
		"✅ Source infrastructure summary saved to file",
		true,
	)
}

// RunTargetSummaryTest performs GET /beetle/summary/target/ns/{nsId}/infra/{infraId}?format=md.
func RunTargetSummaryTest(client *resty.Client, cfg TestConfig, infraID, cspName, displayName string) TestResults {
	url := fmt.Sprintf("%s/beetle/summary/target/ns/%s/infra/%s?format=md", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID, infraID)
	return runMarkdownReportStep(
		client, http.MethodGet, url, nil,
		"Target Summary: GET /beetle/summary/target/ns/{nsId}/infra/{infraId}",
		"Preparing target infrastructure summary...",
		fmt.Sprintf("\n--- Target Infrastructure Summary for %s ---", displayName),
		"Target summary failed",
		fmt.Sprintf("beetle-summary-target-%s.md", cspName),
		"✅ Target infrastructure summary saved to file",
		false,
	)
}

// RunMigrationReportTest performs POST /beetle/report/migration/ns/{nsId}/infra/{infraId}.
func RunMigrationReportTest(client *resty.Client, cfg TestConfig, sourceInfra onpremmodel.OnpremInfra, infraID, cspName, displayName string) TestResults {
	requestBody := map[string]any{"onpremiseInfraModel": sourceInfra}
	url := fmt.Sprintf("%s/beetle/report/migration/ns/%s/infra/%s", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID, infraID)
	return runMarkdownReportStep(
		client, http.MethodPost, url, requestBody,
		"Migration Report: POST /beetle/report/migration/ns/{nsId}/infra/{infraId}",
		"Preparing migration report...",
		fmt.Sprintf("\n--- Migration Report for %s ---", displayName),
		"Migration report failed",
		fmt.Sprintf("beetle-report-mig-source-to-%s.md", cspName),
		"✅ Migration report saved to file",
		false,
	)
}
