// Package infratest provides shared harness types, helpers, and API test steps for infra test CLIs.
package infratest

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"regexp"
	"strings"
	"time"

	"github.com/go-resty/resty/v2"
	"github.com/rs/zerolog/log"
	"gopkg.in/yaml.v3"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/config"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"
	"github.com/cloud-barista/cm-beetle/pkg/logger"
)

// RestyNoopLogger silences Resty log output during CLI runs.
type RestyNoopLogger struct{}

func (RestyNoopLogger) Errorf(_ string, _ ...any) {}
func (RestyNoopLogger) Warnf(_ string, _ ...any)  {}
func (RestyNoopLogger) Debugf(_ string, _ ...any) {}

// TestConfig holds test runner configuration loaded from YAML.
type TestConfig struct {
	Test struct {
		Set struct {
			Mode              string `yaml:"mode" json:"mode"`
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

// TestCase describes one target CSP/region execution entry.
type TestCase struct {
	cloudmodel.CloudProperty `yaml:",inline"`
	Name                     string `yaml:"name" json:"name"`
	Execute                  bool   `yaml:"execute" json:"execute"`
}

// AuthConfig holds authentication credentials for Beetle and Tumblebug.
type AuthConfig struct {
	BeetleApiUsername    string `json:"beetleApiUsername"`
	BeetleApiPassword    string `json:"beetleApiPassword"`
	TumblebugApiUsername string `json:"tumblebugApiUsername"`
	TumblebugApiPassword string `json:"tumblebugApiPassword"`
	TumblebugEndpoint    string `json:"tumblebugEndpoint"`
}

// TestResults stores the outcome and timing for a single test step or CSP pair.
type TestResults struct {
	TestName     string        `json:"testName"`
	StartTime    time.Time     `json:"startTime"`
	EndTime      time.Time     `json:"endTime"`
	Duration     time.Duration `json:"duration"`
	Success      bool          `json:"success"`
	Skipped      bool          `json:"skipped"`
	StatusCode   int           `json:"statusCode"`
	Response     any           `json:"response"`
	Error        string        `json:"error,omitempty"`
	ErrorMessage string        `json:"errorMessage,omitempty"`
	ErrorDetails string        `json:"errorDetails,omitempty"`
	RequestURL   string        `json:"requestUrl,omitempty"`
	RequestBody  any           `json:"requestBody,omitempty"`
}

// InitLogger initializes Beetle configuration and the global zerolog logger.
func InitLogger() {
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

// LoadConfig reads a YAML test configuration file into TestConfig.
func LoadConfig(configPath string) (TestConfig, error) {
	var cfg TestConfig
	file, err := os.Open(configPath)
	if err != nil {
		return cfg, fmt.Errorf("failed to open config file: %w", err)
	}
	defer file.Close()

	if err := yaml.NewDecoder(file).Decode(&cfg); err != nil {
		return cfg, fmt.Errorf("failed to decode config: %w", err)
	}
	return cfg, nil
}

// LoadAuthConfig reads an optional JSON auth config file; missing files return an empty AuthConfig.
func LoadAuthConfig(authConfigPath string) (AuthConfig, error) {
	var authConfig AuthConfig
	if authConfigPath == "" {
		return authConfig, nil
	}

	file, err := os.Open(authConfigPath)
	if err != nil {
		if os.IsNotExist(err) {
			return authConfig, nil
		}
		return authConfig, fmt.Errorf("failed to open auth config file: %w", err)
	}
	defer file.Close()

	if err := json.NewDecoder(file).Decode(&authConfig); err != nil {
		return authConfig, fmt.Errorf("failed to decode auth config: %w", err)
	}
	return authConfig, nil
}

// CheckBeetleReadiness calls GET /beetle/readyz and verifies the server is ready.
func CheckBeetleReadiness(client *resty.Client, beetleURL string) error {
	fmt.Println("\n🔍 Checking CM-Beetle readiness...")
	url := fmt.Sprintf("%s/beetle/readyz", beetleURL)

	var response map[string]any
	var emptyBody any = common.NoBody
	err := common.ExecuteHttpRequest(
		client,
		"GET",
		url,
		nil,
		common.SetUseBody(emptyBody),
		&emptyBody,
		&response,
		0,
	)
	if err != nil {
		return fmt.Errorf("CM-Beetle readiness check failed: %v", err)
	}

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

// ExtractErrorDetails parses JSON message/details from error strings and attaches HTTP status context.
func ExtractErrorDetails(err error, statusCode int) (string, string) {
	if err == nil {
		if statusCode >= 400 {
			return fmt.Sprintf("HTTP %d error", statusCode), fmt.Sprintf("HTTP %d", statusCode)
		}
		return "", ""
	}

	errorStr := err.Error()
	errorMessage := errorStr
	errorDetails := ""

	if strings.Contains(errorStr, "{") && strings.Contains(errorStr, "}") {
		jsonStart := strings.Index(errorStr, "{")
		jsonEnd := strings.LastIndex(errorStr, "}") + 1
		if jsonStart >= 0 && jsonEnd > jsonStart {
			var errorResponse map[string]any
			if unmarshalErr := json.Unmarshal([]byte(errorStr[jsonStart:jsonEnd]), &errorResponse); unmarshalErr == nil {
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

	if statusCode > 0 && errorDetails == "" {
		errorDetails = fmt.Sprintf("HTTP %d", statusCode)
	} else if statusCode > 0 {
		errorDetails = fmt.Sprintf("HTTP %d: %s", statusCode, errorDetails)
	}
	return errorMessage, errorDetails
}

// PopulateErrorInfo writes normalized failure fields into result.
func PopulateErrorInfo(result *TestResults, err error, statusCode int, requestURL string, requestBody any) {
	result.Success = false
	result.StatusCode = statusCode
	result.RequestURL = requestURL
	result.RequestBody = requestBody

	if err != nil {
		result.Error = err.Error()
	} else {
		result.Error = fmt.Sprintf("HTTP %d error", statusCode)
	}

	errorMessage, errorDetails := ExtractErrorDetails(err, statusCode)
	result.ErrorMessage = errorMessage
	result.ErrorDetails = errorDetails

	if result.Response == nil {
		result.Response = make(map[string]any)
	}
	if respMap, ok := result.Response.(map[string]any); ok {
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

// ConvertMapTo decodes an ApiResponse-wrapped or raw map value into *T.
func ConvertMapTo[T any](responseMap any) (*T, error) {
	jsonBytes, err := json.Marshal(responseMap)
	if err != nil {
		return nil, err
	}

	var apiResp model.ApiResponse[T]
	if err := json.Unmarshal(jsonBytes, &apiResp); err != nil {
		var direct T
		if err := json.Unmarshal(jsonBytes, &direct); err != nil {
			return nil, err
		}
		return &direct, nil
	}
	return &apiResp.Data, nil
}

// MaskSensitiveInfo redacts Azure subscription IDs, GCP project IDs, and email addresses.
func MaskSensitiveInfo(content string) string {
	reSub := regexp.MustCompile(`(?i)/subscriptions/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}`)
	content = reSub.ReplaceAllString(content, "/subscriptions/AZURE_SUBSCRIPTION_ID")

	reGCP := regexp.MustCompile(`projects/([a-z0-9\-]+)/`)
	content = reGCP.ReplaceAllStringFunc(content, func(match string) string {
		parts := strings.Split(match, "/")
		if len(parts) >= 2 {
			projectID := parts[1]
			if projectID == "compute" || projectID == "v1" {
				return match
			}
			return "projects/GCP_PROJECT_ID/"
		}
		return match
	})

	reEmail := regexp.MustCompile(`[a-zA-Z0-9+_.-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,4}`)
	return reEmail.ReplaceAllString(content, "MASKED_EMAIL")
}

// PrintTestCaseBanner prints a framed banner for the active CSP/region test case.
func PrintTestCaseBanner(index, total int, displayName, csp, region string) {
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

// AnimatedSleep waits for duration while displaying a progress spinner.
func AnimatedSleep(duration time.Duration, message string) {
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

// GetGitHash returns the current short git commit hash or "unknown".
func GetGitHash() string {
	output, err := exec.Command("git", "rev-parse", "--short", "HEAD").Output()
	if err != nil {
		return "unknown"
	}
	return strings.TrimSpace(string(output))
}

// GetBeetleVersion returns the CM-Beetle version from release tags (v[0-9]*) or commit hash.
func GetBeetleVersion() string {
	return resolveTagVersion("v[0-9]*", "")
}

// GetImdlVersion returns the imdl module version from imdl/v* git tags.
func GetImdlVersion() string {
	return resolveTagVersion("imdl/v*", "imdl/")
}

func resolveTagVersion(matchPattern, stripPrefix string) string {
	commitHash := GetGitHash()
	if exactTag, err := exec.Command("git", "describe", "--tags", "--exact-match", "--match", matchPattern).Output(); err == nil {
		return strings.TrimPrefix(strings.TrimSpace(string(exactTag)), stripPrefix)
	}
	if tag, err := exec.Command("git", "describe", "--tags", "--abbrev=0", "--match", matchPattern).Output(); err == nil {
		tagStr := strings.TrimPrefix(strings.TrimSpace(string(tag)), stripPrefix)
		if tagStr != "" {
			if commitHash != "unknown" {
				return fmt.Sprintf("%s+ (%s)", tagStr, commitHash)
			}
			return tagStr + "+"
		}
	}
	if commitHash != "unknown" {
		return fmt.Sprintf("main (%s)", commitHash)
	}
	return "main (unknown)"
}

// GetVersionFromDockerCompose extracts the image tag version for a service from docker-compose.yaml.
func GetVersionFromDockerCompose(serviceName string) string {
	dockerComposePath := "../../../deployments/docker-compose/docker-compose.yaml"
	if _, err := os.Stat(dockerComposePath); os.IsNotExist(err) {
		dockerComposePath = "deployments/docker-compose/docker-compose.yaml"
	}
	content, err := os.ReadFile(dockerComposePath)
	if err != nil {
		return "unknown"
	}
	pattern := fmt.Sprintf(`(?m)^\s*image:\s*cloudbaristaorg/%s:([\d\.]+)`, serviceName)
	matches := regexp.MustCompile(pattern).FindStringSubmatch(string(content))
	if len(matches) >= 2 {
		return matches[1]
	}
	return "unknown"
}

// FormatServiceVersion returns "v{version}" or "unknown".
func FormatServiceVersion(version string) string {
	if version == "unknown" {
		return "unknown"
	}
	return "v" + version
}

// ResponseToMap converts a typed API response into a generic map for TestResults storage.
func ResponseToMap(v any) map[string]any {
	responseMap := make(map[string]any)
	jsonBytes, _ := json.Marshal(v)
	_ = json.Unmarshal(jsonBytes, &responseMap)
	return responseMap
}
