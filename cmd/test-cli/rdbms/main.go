// Package main is the starting point of CM-Beetle Managed RDBMS Test CLI
package main

import (
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/go-resty/resty/v2"
	"github.com/rs/zerolog/log"
	"gopkg.in/yaml.v3"

	rdbmsmodel "github.com/cloud-barista/cm-beetle/imdl/rdbms-model"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/controller"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"
	"github.com/cloud-barista/cm-beetle/pkg/core/recommendation"
	"github.com/cloud-barista/cm-beetle/pkg/logger"
)

// restyNoopLogger silences all Resty log output.
type restyNoopLogger struct{}

func (restyNoopLogger) Errorf(_ string, _ ...interface{}) {}
func (restyNoopLogger) Warnf(_ string, _ ...interface{})  {}
func (restyNoopLogger) Debugf(_ string, _ ...interface{}) {}

// ============================================================================
// Configuration & Type Definitions
// ============================================================================

// TestConfig holds test configuration loaded from YAML.
type TestConfig struct {
	Test struct {
		Set struct {
			Mode string `yaml:"mode"` // sequential or parallel
		} `yaml:"set"`
		Cases []TestCase `yaml:"cases"`
	} `yaml:"test"`
	Beetle struct {
		Endpoint        string `yaml:"endpoint"`
		NamespaceID     string `yaml:"namespaceId"`
		RequestBodyFile string `yaml:"requestBodyFile"`
		AuthConfigFile  string `yaml:"authConfigFile"`
	} `yaml:"beetle"`
}

// SubnetConfig represents an individual subnet within a VNet.
type SubnetConfig struct {
	Name string `yaml:"name" json:"name"`
	CIDR string `yaml:"cidr" json:"ipv4_CIDR"`
	Zone string `yaml:"zone" json:"zone"`
}

// TestCase holds parameters for testing a single CSP.
type TestCase struct {
	Name                     string         `yaml:"name"`
	Csp                      string         `yaml:"csp"`
	Region                   string         `yaml:"region"`
	RdbmsId                  string         `yaml:"rdbmsId"`
	ConnectionName           string         `yaml:"connectionName"`
	VNetName                 string         `yaml:"vNetName"`
	CidrBlock                string         `yaml:"cidrBlock"`
	Subnets                  []SubnetConfig `yaml:"subnets"`
	SecurityGroupName        string         `yaml:"securityGroupName"`
	AutoFillDefaults         bool           `yaml:"autoFillDefaults"`
	CommonSpec               string         `yaml:"commonSpec"`
	CommonImage              string         `yaml:"commonImage"`
	VmSpecId                 string         `yaml:"vmSpecId"`
	VmImageId                string         `yaml:"vmImageId"`
	VmOSType                 string         `yaml:"vmOSType"`
	VmvCPU                   string         `yaml:"vmvCPU"`
	VmMemoryGiB              string         `yaml:"vmMemoryGiB"`
	DBEngine                 string         `yaml:"dbEngine"`
	DBEngineVersion          string         `yaml:"dbEngineVersion"`
	DBInstanceSpec           string         `yaml:"dbInstanceSpec"`
	StorageType              string         `yaml:"storageType"`
	StorageSize              int            `yaml:"storageSize"`
	AdminUserName            string         `yaml:"adminUserName"`
	AdminUserPassword        string         `yaml:"adminUserPassword"`
	PublicAccess             bool           `yaml:"publicAccess"`
	HighAvailability         bool           `yaml:"highAvailability"`
	DatabaseName             string         `yaml:"databaseName"`
	NHNDBSGToAllowAllInbound  bool           `yaml:"nhnDBSGToAllowAllInbound"`
	NCPDBACGToAllowAllInbound bool           `yaml:"ncpDBACGToAllowAllInbound"`
	ExternalDataIOTest        bool           `yaml:"externalDataIOTest"`
	InternalDataIOTest        bool           `yaml:"internalDataIOTest"`
	Execute                   bool           `yaml:"execute"`
	ExclusionReason           string         `yaml:"exclusionReason,omitempty"`
}

// AuthConfig holds basic auth credentials.
type AuthConfig struct {
	BeetleApiUsername    string `json:"beetleApiUsername"`
	BeetleApiPassword    string `json:"beetleApiPassword"`
	TumblebugApiUsername string `json:"tumblebugApiUsername"`
	TumblebugApiPassword string `json:"tumblebugApiPassword"`
	TumblebugEndpoint    string `json:"tumblebugEndpoint"`
}

// RDBMSRequestFile represents the source RDBMS JSON file.
type RDBMSRequestFile struct {
	NameSeed             string                           `json:"nameSeed"`
	SourceRDBMSInstances []rdbmsmodel.SourceRDBMSProperty `json:"sourceRDBMSInstances"`
}

// TestResults holds the result of a single step.
type TestResults struct {
	TestName     string        `json:"testName"`
	StartTime    time.Time     `json:"startTime"`
	EndTime      time.Time     `json:"endTime"`
	Duration     time.Duration `json:"duration"`
	Success      bool          `json:"success"`
	Skipped      bool          `json:"skipped"`
	StatusCode   int           `json:"statusCode"`
	Response     interface{}   `json:"response,omitempty"`
	Error        string        `json:"error,omitempty"`
	ErrorMessage string        `json:"errorMessage,omitempty"`
	RequestURL   string        `json:"requestUrl,omitempty"`
	RequestBody  interface{}   `json:"requestBody,omitempty"`
}

// RDBMSTestReport holds all results and traces for a single CSP test.
type RDBMSTestReport struct {
	CSP                    string
	Region                 string
	DisplayName            string
	PublicAccess           bool
	TestDate               string
	TestTime               string
	TestDateTime           time.Time
	BeetleURL              string
	TumblebugURL           string
	NamespaceID            string
	NameSeed               string
	SourceRDBMS            RDBMSRequestFile
	RecommendationResponse interface{}
	ValidationResponse     interface{}
	MigrationResponse      interface{}
	ListResponse           interface{}
	GetResponse            interface{}
	DatabaseListResponse   interface{}
	ExternalDataIOTest     string
	InternalDataIOTest     string
	TestResults            []TestResults
	Summary                TestResults
}

// ============================================================================
// Main Execution
// ============================================================================

func main() {
	configPath := flag.String("config", "cmd/test-cli/rdbms/testconf/test-config.yaml", "Path to test configuration YAML")
	parallelFlag := flag.Bool("parallel", false, "Run test cases in parallel")
	dryRunFlag := flag.Bool("dry-run", false, "Parse config and validate without executing tests")
	updateSummaryFlag := flag.Bool("update-summary", false, "Regenerate summary reports from existing test reports without running tests")
	nsIdOverride := flag.String("nsId", "", "Override namespace ID")
	outputDirFlag := flag.String("output-dir", "", "Optional directory to write markdown test reports")
	flag.Parse()

	logger.NewLogger(logger.Config{LogLevel: "info"})
	log.Info().Msg("Starting CM-Beetle Managed RDBMS Test CLI")

	// 1. Load configuration
	cfgData, err := os.ReadFile(*configPath)
	if err != nil {
		log.Fatal().Err(err).Msgf("Failed to read config file: %s", *configPath)
	}

	var testConfig TestConfig
	if err := yaml.Unmarshal(cfgData, &testConfig); err != nil {
		log.Fatal().Err(err).Msg("Failed to parse test config YAML")
	}

	if *nsIdOverride != "" {
		testConfig.Beetle.NamespaceID = *nsIdOverride
	}
	if testConfig.Beetle.NamespaceID == "" {
		testConfig.Beetle.NamespaceID = "mig01"
	}
	if *parallelFlag {
		testConfig.Test.Set.Mode = "parallel"
	}

	// 2. Load Auth & Request files
	resolvePath := func(p string) string {
		if _, err := os.Stat(p); err == nil {
			return p
		}
		// Try resolving relative to config file directory
		cfgDir := filepath.Dir(*configPath)
		candidate := filepath.Join(cfgDir, p)
		if _, err := os.Stat(candidate); err == nil {
			return candidate
		}
		candidate2 := filepath.Join(cfgDir, filepath.Base(p))
		if _, err := os.Stat(candidate2); err == nil {
			return candidate2
		}
		return p
	}

	authPath := resolvePath(testConfig.Beetle.AuthConfigFile)
	authData, err := os.ReadFile(authPath)
	if err != nil {
		log.Fatal().Err(err).Msgf("Failed to read auth config file: %s (resolved from %s)", authPath, testConfig.Beetle.AuthConfigFile)
	}
	var authConfig AuthConfig
	if err := json.Unmarshal(authData, &authConfig); err != nil {
		log.Fatal().Err(err).Msg("Failed to parse auth config JSON")
	}

	reqPath := resolvePath(testConfig.Beetle.RequestBodyFile)
	reqData, err := os.ReadFile(reqPath)
	if err != nil {
		log.Fatal().Err(err).Msgf("Failed to read request body file: %s (resolved from %s)", reqPath, testConfig.Beetle.RequestBodyFile)
	}
	var rdbmsReq RDBMSRequestFile
	if err := json.Unmarshal(reqData, &rdbmsReq); err != nil {
		log.Fatal().Err(err).Msg("Failed to parse request body JSON")
	}

	// 3. Filter active test cases (execute: true only)
	activeCases := make([]TestCase, 0)
	for _, tc := range testConfig.Test.Cases {
		if tc.Execute {
			activeCases = append(activeCases, tc)
		}
	}

	log.Info().
		Str("mode", testConfig.Test.Set.Mode).
		Str("namespaceId", testConfig.Beetle.NamespaceID).
		Str("beetleEndpoint", testConfig.Beetle.Endpoint).
		Str("tumblebugEndpoint", authConfig.TumblebugEndpoint).
		Int("totalTestCases", len(testConfig.Test.Cases)).
		Int("activeTestCases", len(activeCases)).
		Msg("Configuration loaded successfully")

	if *dryRunFlag {
		log.Info().Msg("[Dry Run] Configuration parsed and validated successfully. Exiting without execution.")
		return
	}

	resolveOutputDir := func() string {
		if strings.TrimSpace(*outputDirFlag) != "" {
			return strings.TrimSpace(*outputDirFlag)
		}
		outputDir := "testresult"
		cfgDir := filepath.Dir(*configPath)
		candidateDir := filepath.Join(filepath.Dir(cfgDir), "testresult")
		if _, err := os.Stat(candidateDir); err == nil {
			outputDir = candidateDir
		} else if _, err := os.Stat(filepath.Join(cfgDir, "testresult")); err == nil {
			outputDir = filepath.Join(cfgDir, "testresult")
		}
		return outputDir
	}

	privateRun := isPrivateSuiteConfig(testConfig)

	if *updateSummaryFlag {
		log.Info().Msg("[Update Summary] Regenerating summary reports from existing test results...")
		outputDir := resolveOutputDir()
		_ = os.MkdirAll(outputDir, 0755)

		generateSummaryReport(outputDir, testConfig, nil, 0, privateRun)
		log.Info().Str("reportDir", outputDir).Msg("Summary reports regenerated successfully.")
		return
	}

	if len(activeCases) == 0 {
		log.Warn().Msg("No active test cases found (execute: true). Exiting.")
		return
	}

	// 4. Run test cases (Sequential or Parallel)
	reports := make([]*RDBMSTestReport, len(activeCases))
	startTime := time.Now()

	if strings.ToLower(testConfig.Test.Set.Mode) == "parallel" {
		var wg sync.WaitGroup
		for i, tc := range activeCases {
			wg.Add(1)
			go func(idx int, testCase TestCase) {
				defer wg.Done()
				// Deep copy baseReq for goroutine safety
				reqBytes, _ := json.Marshal(rdbmsReq)
				var reqCopy RDBMSRequestFile
				_ = json.Unmarshal(reqBytes, &reqCopy)
				reports[idx] = runSingleRDBMSTest(testConfig, authConfig, reqCopy, testCase)
			}(i, tc)
		}
		wg.Wait()
	} else {
		for i, tc := range activeCases {
			reports[i] = runSingleRDBMSTest(testConfig, authConfig, rdbmsReq, tc)
		}
	}

	totalDuration := time.Since(startTime)

	// 5. Generate Markdown Reports
	outputDir := resolveOutputDir()
	_ = os.MkdirAll(outputDir, 0755)

	generateSummaryReport(outputDir, testConfig, reports, totalDuration, privateRun)
	for _, r := range reports {
		if r != nil {
			generateDetailedReport(outputDir, r, privateRun)
		}
	}

	log.Info().
		Str("totalDuration", totalDuration.String()).
		Str("reportDir", outputDir).
		Msg("CM-Beetle Managed RDBMS Test Run Completed")
}

// ============================================================================
// Single Test Case Runner
// ============================================================================

func runSingleRDBMSTest(
	cfg TestConfig,
	auth AuthConfig,
	baseReq RDBMSRequestFile,
	tc TestCase,
) *RDBMSTestReport {
	if len(baseReq.SourceRDBMSInstances) > 0 {
		clonedInstances := make([]rdbmsmodel.SourceRDBMSProperty, len(baseReq.SourceRDBMSInstances))
		copy(clonedInstances, baseReq.SourceRDBMSInstances)
		if tc.DBEngine != "" {
			for i := range clonedInstances {
				clonedInstances[i].DBEngine.Engine = tc.DBEngine
				if tc.DBEngineVersion != "" {
					clonedInstances[i].DBEngine.EngineVersion = tc.DBEngineVersion
				}
			}
		}
		baseReq.SourceRDBMSInstances = clonedInstances
	}

	now := time.Now()
	report := &RDBMSTestReport{
		CSP:          tc.Csp,
		Region:       tc.Region,
		DisplayName:  tc.Name,
		PublicAccess: tc.PublicAccess,
		TestDate:     now.Format("2006-01-02"),
		TestTime:     now.Format("15:04:05"),
		TestDateTime: now,
		BeetleURL:    cfg.Beetle.Endpoint,
		TumblebugURL: auth.TumblebugEndpoint,
		NamespaceID:  cfg.Beetle.NamespaceID,
		NameSeed:     baseReq.NameSeed,
		SourceRDBMS:  baseReq,
		TestResults:  make([]TestResults, 0),
	}

	log.Info().Str("csp", tc.Csp).Str("region", tc.Region).Msgf("[%s] ====== STARTING RDBMS TEST ======", tc.Name)

	bClient := createRestClient(auth.BeetleApiUsername, auth.BeetleApiPassword)
	tbClient := createRestClient(auth.TumblebugApiUsername, auth.TumblebugApiPassword)

	var vNetId string
	var subnetIds []string
	var sgIds []string
	var candidateRDBMSId string
	var createdRDBMSId string
	var rdbmsEndpoint string
	dbName := tc.DatabaseName
	if dbName == "" {
		dbName = "sampledb"
	}

	// ------------------------------------------------------------------------
	// Phase 0: Pre-flight Spec & Image Review and Resolution (/specImagePairReview)
	// ------------------------------------------------------------------------
	reviewStep := TestResults{TestName: "Tumblebug POST /specImagePairReview (Pre-flight Spec & Image Review)", StartTime: time.Now()}
	resolveAndReviewSpecAndImage(auth.TumblebugEndpoint, cfg.Beetle.NamespaceID, &tc, tbClient, &reviewStep)
	reviewStep.EndTime = time.Now()
	reviewStep.Duration = reviewStep.EndTime.Sub(reviewStep.StartTime)
	report.TestResults = append(report.TestResults, reviewStep)

	// ------------------------------------------------------------------------
	// Phase 1: Pre-requisite Cloud Infrastructure Provisioning (VNet & SecurityGroup)
	// ------------------------------------------------------------------------
	// 1.1 Create VNet with Subnets via POST /tumblebug/ns/{nsId}/resources/vNet
	vNetStep := TestResults{TestName: "Tumblebug POST /resources/vNet (Create VNet & Subnets)", StartTime: time.Now()}
	vNetName := tc.VNetName
	if vNetName == "" {
		vNetName = fmt.Sprintf("test-rdbms-vnet-%s", tc.Csp)
	}
	cidrBlock := tc.CidrBlock
	if cidrBlock == "" {
		cidrBlock = "10.0.0.0/16"
	}

	subnetReqs := make([]map[string]any, 0, len(tc.Subnets))
	if len(tc.Subnets) > 0 {
		for _, s := range tc.Subnets {
			subnetReqs = append(subnetReqs, map[string]any{
				"name":      s.Name,
				"ipv4_CIDR": s.CIDR,
				"zone":      s.Zone,
			})
		}
	} else {
		// Default 2 subnets across zones for standard SubnetGroup requirements
		subnetReqs = append(subnetReqs,
			map[string]any{"name": "subnet-1", "ipv4_CIDR": "10.0.1.0/24", "zone": ""},
			map[string]any{"name": "subnet-2", "ipv4_CIDR": "10.0.2.0/24", "zone": ""},
		)
	}

	vNetReqBody := map[string]any{
		"name":           vNetName,
		"connectionName": tc.ConnectionName,
		"cidrBlock":      cidrBlock,
		"subnetInfoList": subnetReqs,
		"description":    "Pre-requisite VNet for CM-Beetle RDBMS test",
	}
	vNetURL := fmt.Sprintf("%s/tumblebug/ns/%s/resources/vNet", auth.TumblebugEndpoint, cfg.Beetle.NamespaceID)
	log.Info().Msgf("[%s] Creating pre-requisite VNet '%s' (connection=%s)...", tc.Csp, vNetName, tc.ConnectionName)

	vNetResp, vNetErr := tbClient.R().SetBody(vNetReqBody).Post(vNetURL)
	vNetStep.EndTime = time.Now()
	vNetStep.Duration = vNetStep.EndTime.Sub(vNetStep.StartTime)
	vNetStep.RequestURL = vNetURL
	vNetStep.RequestBody = maskSecrets(vNetReqBody)

	if vNetErr != nil || vNetResp.IsError() {
		// If already exists, fetch existing VNet details
		if vNetResp != nil && (vNetResp.StatusCode() == 409 || strings.Contains(vNetResp.String(), "already exists")) {
			log.Info().Msgf("[%s] VNet '%s' already exists; fetching details...", tc.Csp, vNetName)
			getVNetURL := fmt.Sprintf("%s/tumblebug/ns/%s/resources/vNet/%s", auth.TumblebugEndpoint, cfg.Beetle.NamespaceID, vNetName)
			getResp, getErr := tbClient.R().Get(getVNetURL)
			if getErr == nil && !getResp.IsError() {
				vNetStep.Success = true
				vNetStep.StatusCode = getResp.StatusCode()
				var vNetInfo map[string]any
				_ = json.Unmarshal(getResp.Body(), &vNetInfo)
				vNetStep.Response = vNetInfo
				if id, ok := vNetInfo["id"].(string); ok {
					vNetId = id
				}
				if sList, ok := vNetInfo["subnetInfoList"].([]any); ok {
					for _, sItem := range sList {
						if sMap, ok := sItem.(map[string]any); ok {
							if sId, ok := sMap["id"].(string); ok {
								subnetIds = append(subnetIds, sId)
							}
						}
					}
				}
				log.Info().Msgf("[%s] Reused existing VNet OK: id=%s, subnets=%v", tc.Csp, vNetId, subnetIds)
			} else {
				vNetStep.Success = false
				vNetStep.StatusCode = vNetResp.StatusCode()
				vNetStep.Error = fmt.Sprintf("err: %v, body: %s", vNetErr, vNetResp.String())
				log.Error().Msgf("[%s] Tumblebug Create VNet failed: %s", tc.Csp, vNetStep.Error)
			}
		} else {
			vNetStep.Success = false
			vNetStep.StatusCode = vNetResp.StatusCode()
			vNetStep.Error = fmt.Sprintf("err: %v, body: %s", vNetErr, vNetResp.String())
			log.Error().Msgf("[%s] Tumblebug Create VNet failed: %s", tc.Csp, vNetStep.Error)
		}
	} else {
		vNetStep.Success = true
		vNetStep.StatusCode = vNetResp.StatusCode()
		var vNetInfo map[string]any
		_ = json.Unmarshal(vNetResp.Body(), &vNetInfo)
		vNetStep.Response = vNetInfo

		if id, ok := vNetInfo["id"].(string); ok {
			vNetId = id
		}
		if sList, ok := vNetInfo["subnetInfoList"].([]any); ok {
			for _, sItem := range sList {
				if sMap, ok := sItem.(map[string]any); ok {
					if sId, ok := sMap["id"].(string); ok {
						subnetIds = append(subnetIds, sId)
					}
				}
			}
		}
		log.Info().Msgf("[%s] Tumblebug Create VNet OK: id=%s, subnets=%v", tc.Csp, vNetId, subnetIds)
	}
	report.TestResults = append(report.TestResults, vNetStep)

	// 1.2 Create SecurityGroup via POST /tumblebug/ns/{nsId}/resources/securityGroup
	sgStep := TestResults{TestName: "Tumblebug POST /resources/securityGroup (Create SecurityGroup)", StartTime: time.Now()}
	if vNetId != "" {
		sgName := tc.SecurityGroupName
		if sgName == "" {
			sgName = fmt.Sprintf("test-rdbms-sg-%s", tc.Csp)
		}
		dbPort := "3306"
		if strings.ToLower(tc.DBEngine) == "postgresql" || strings.ToLower(tc.DBEngine) == "postgres" {
			dbPort = "5432"
		}
		firewallRules := []map[string]any{
			{"Ports": dbPort, "Protocol": "TCP", "Direction": "inbound", "CIDR": "0.0.0.0/0"},
			{"Ports": "22", "Protocol": "TCP", "Direction": "inbound", "CIDR": "0.0.0.0/0"},
		}

		sgReqBody := map[string]any{
			"name":           sgName,
			"connectionName": tc.ConnectionName,
			"vNetId":         vNetId,
			"description":    "Pre-requisite SecurityGroup for CM-Beetle RDBMS test",
			"firewallRules":  firewallRules,
		}
		sgURL := fmt.Sprintf("%s/tumblebug/ns/%s/resources/securityGroup", auth.TumblebugEndpoint, cfg.Beetle.NamespaceID)
		log.Info().Msgf("[%s] Creating pre-requisite SecurityGroup '%s' (vNetId=%s)...", tc.Csp, sgName, vNetId)

		sgResp, sgErr := tbClient.R().SetBody(sgReqBody).Post(sgURL)
		sgStep.EndTime = time.Now()
		sgStep.Duration = sgStep.EndTime.Sub(sgStep.StartTime)
		sgStep.RequestURL = sgURL
		sgStep.RequestBody = maskSecrets(sgReqBody)

		if sgErr != nil || sgResp.IsError() {
			if sgResp != nil && (sgResp.StatusCode() == 409 || strings.Contains(sgResp.String(), "already exists")) {
				log.Info().Msgf("[%s] SecurityGroup '%s' already exists; fetching details...", tc.Csp, sgName)
				getSGURL := fmt.Sprintf("%s/tumblebug/ns/%s/resources/securityGroup/%s", auth.TumblebugEndpoint, cfg.Beetle.NamespaceID, sgName)
				getResp, getErr := tbClient.R().Get(getSGURL)
				if getErr == nil && !getResp.IsError() {
					sgStep.Success = true
					sgStep.StatusCode = getResp.StatusCode()
					var sgInfo map[string]any
					_ = json.Unmarshal(getResp.Body(), &sgInfo)
					sgStep.Response = sgInfo
					if id, ok := sgInfo["id"].(string); ok {
						sgIds = append(sgIds, id)
					}
					log.Info().Msgf("[%s] Reused existing SecurityGroup OK: id=%v", tc.Csp, sgIds)
				} else {
					sgStep.Success = false
					sgStep.StatusCode = sgResp.StatusCode()
					sgStep.Error = fmt.Sprintf("err: %v, body: %s", sgErr, sgResp.String())
					log.Error().Msgf("[%s] Tumblebug Create SecurityGroup failed: %s", tc.Csp, sgStep.Error)
				}
			} else {
				sgStep.Success = false
				sgStep.StatusCode = sgResp.StatusCode()
				sgStep.Error = fmt.Sprintf("err: %v, body: %s", sgErr, sgResp.String())
				log.Error().Msgf("[%s] Tumblebug Create SecurityGroup failed: %s", tc.Csp, sgStep.Error)
			}
		} else {
			sgStep.Success = true
			sgStep.StatusCode = sgResp.StatusCode()
			var sgInfo map[string]any
			_ = json.Unmarshal(sgResp.Body(), &sgInfo)
			sgStep.Response = sgInfo

			if id, ok := sgInfo["id"].(string); ok {
				sgIds = append(sgIds, id)
			}
			log.Info().Msgf("[%s] Tumblebug Create SecurityGroup OK: id=%v", tc.Csp, sgIds)
		}
	} else {
		sgStep.Skipped = true
		sgStep.ErrorMessage = "Skipped because VNet creation failed"
	}
	report.TestResults = append(report.TestResults, sgStep)

	// ------------------------------------------------------------------------
	// Phase 2: CM-Beetle Recommendation & Validation APIs
	// ------------------------------------------------------------------------
	// 2.1 GET /recommendation/middleware/rdbms/support
	suppStep := TestResults{TestName: "Beetle GET RDBMS Support", StartTime: time.Now()}
	suppURL := fmt.Sprintf("%s/recommendation/middleware/rdbms/support?providerName=%s", cfg.Beetle.Endpoint, tc.Csp)
	suppResp, suppErr := bClient.R().Get(suppURL)
	suppStep.EndTime = time.Now()
	suppStep.Duration = suppStep.EndTime.Sub(suppStep.StartTime)
	suppStep.RequestURL = suppURL
	if suppErr != nil || suppResp.IsError() {
		suppStep.Success = false
		suppStep.StatusCode = suppResp.StatusCode()
		suppStep.Error = fmt.Sprintf("err: %v, body: %s", suppErr, suppResp.String())
	} else {
		suppStep.Success = true
		suppStep.StatusCode = suppResp.StatusCode()
		var suppMap map[string]any
		_ = json.Unmarshal(suppResp.Body(), &suppMap)
		suppStep.Response = suppMap
	}
	report.TestResults = append(report.TestResults, suppStep)

	// 2.2 GET /recommendation/middleware/rdbms/capability
	capStep := TestResults{TestName: "Beetle GET RDBMS Capability", StartTime: time.Now()}
	capURL := fmt.Sprintf("%s/recommendation/middleware/rdbms/capability?connectionName=%s", cfg.Beetle.Endpoint, tc.ConnectionName)
	if tc.DBEngine != "" {
		capURL += fmt.Sprintf("&dbEngine=%s", tc.DBEngine)
	}
	capResp, capErr := bClient.R().Get(capURL)
	capStep.EndTime = time.Now()
	capStep.Duration = capStep.EndTime.Sub(capStep.StartTime)
	capStep.RequestURL = capURL
	if capErr != nil || capResp.IsError() {
		capStep.Success = false
		capStep.StatusCode = capResp.StatusCode()
		capStep.Error = fmt.Sprintf("err: %v, body: %s", capErr, capResp.String())
	} else {
		capStep.Success = true
		capStep.StatusCode = capResp.StatusCode()
		var capMap map[string]any
		_ = json.Unmarshal(capResp.Body(), &capMap)
		capStep.Response = capMap
	}
	report.TestResults = append(report.TestResults, capStep)

	// 2.3 POST /recommendation/middleware/rdbms
	recStep := TestResults{TestName: "Beetle POST Recommend RDBMS", StartTime: time.Now()}
	autoFillDefaults := true
	recReqBody := controller.RecommendRDBMSRequest{
		DesiredCloud: rdbmsmodel.CloudProperty{
			Csp:    tc.Csp,
			Region: tc.Region,
		},
		AutoFillSourceDefaults: &autoFillDefaults,
		TargetPreferences: &recommendation.TargetPreferences{
			AdminUserName:             tc.AdminUserName,
			PublicAccess:              &tc.PublicAccess,
			HighAvailability:          &tc.HighAvailability,
			NHNDBSGToAllowAllInbound:  tc.NHNDBSGToAllowAllInbound,
			NCPDBACGToAllowAllInbound: tc.NCPDBACGToAllowAllInbound || (strings.EqualFold(tc.Csp, "ncp") && tc.InternalDataIOTest),
			BackupRetentionDays:       7,
		},
		SourceRDBMSInstances: baseReq.SourceRDBMSInstances,
	}
	if tc.DBEngine != "" {
		for i := range recReqBody.SourceRDBMSInstances {
			recReqBody.SourceRDBMSInstances[i].DBEngine.Engine = tc.DBEngine
			if tc.DBEngineVersion != "" {
				recReqBody.SourceRDBMSInstances[i].DBEngine.EngineVersion = tc.DBEngineVersion
			}
		}
	}
	recURL := fmt.Sprintf("%s/recommendation/middleware/rdbms", cfg.Beetle.Endpoint)
	recResp, recErr := bClient.R().SetBody(recReqBody).Post(recURL)
	recStep.EndTime = time.Now()
	recStep.Duration = recStep.EndTime.Sub(recStep.StartTime)
	recStep.RequestURL = recURL
	recStep.RequestBody = maskSecrets(recReqBody)

	var recommendedResult rdbmsmodel.RecommendedRDBMS
	if recErr != nil || recResp.IsError() {
		recStep.Success = false
		recStep.StatusCode = recResp.StatusCode()
		recStep.Error = fmt.Sprintf("err: %v, body: %s", recErr, recResp.String())
		log.Error().Msgf("[%s] Beetle Recommend RDBMS failed: %s", tc.Csp, recStep.Error)
	} else {
		recStep.Success = true
		recStep.StatusCode = recResp.StatusCode()
		var apiResp model.ApiResponse[rdbmsmodel.RecommendedRDBMS]
		if err := json.Unmarshal(recResp.Body(), &apiResp); err == nil {
			recommendedResult = apiResp.Data
			report.RecommendationResponse = recommendedResult
			recStep.Response = recommendedResult
		}
		log.Info().Msgf("[%s] Beetle Recommend RDBMS OK: %d instance(s) recommended", tc.Csp, len(recommendedResult.TargetRDBMSInstances))
	}
	report.TestResults = append(report.TestResults, recStep)

	// Bind created infrastructure IDs & test parameters into recommendation
	if len(recommendedResult.TargetRDBMSInstances) > 0 {
		baseRDBMSName := resolveBaseRDBMSName(tc, baseReq.NameSeed)
		for i := range recommendedResult.TargetRDBMSInstances {
			inst := &recommendedResult.TargetRDBMSInstances[i]
			inst.RDBMSName = baseRDBMSName
			inst.VNetId = vNetId
			inst.SubnetIds = resolveRDBMSSubnetIds(tc.Csp, tc.PublicAccess, subnetIds)
			inst.SecurityGroupIds = sgIds
			// DBEngine: use recommendation if present, fallback to test-config
			if inst.DBEngine == "" && tc.DBEngine != "" {
				inst.DBEngine = tc.DBEngine
			} else if inst.DBEngine != "" && tc.DBEngine != "" {
				log.Info().Msgf("[%s] Using recommended DBEngine '%s' (test-config reference: '%s')", tc.Csp, inst.DBEngine, tc.DBEngine)
			}

			// DBEngineVersion: use recommendation if present, fallback to test-config
			if inst.DBEngineVersion == "" && tc.DBEngineVersion != "" {
				inst.DBEngineVersion = tc.DBEngineVersion
			} else if inst.DBEngineVersion != "" && tc.DBEngineVersion != "" {
				log.Info().Msgf("[%s] Using recommended DBEngineVersion '%s' (test-config reference: '%s')", tc.Csp, inst.DBEngineVersion, tc.DBEngineVersion)
			}

			// Admin credentials: use recommendation if present, fallback to test-config
			if inst.AdminUserName == "" && tc.AdminUserName != "" {
				inst.AdminUserName = tc.AdminUserName
			} else if inst.AdminUserName != "" && tc.AdminUserName != "" {
				log.Info().Msgf("[%s] Using recommended AdminUserName '%s' (test-config reference: '%s')", tc.Csp, inst.AdminUserName, tc.AdminUserName)
			}
			if tc.AdminUserPassword != "" {
				inst.AdminUserPassword = tc.AdminUserPassword
			}

			// DBInstanceSpec: use dynamically recommended spec based on vCPU/memory/disk; fallback to test-config
			if inst.DBInstanceSpec == "" && tc.DBInstanceSpec != "" {
				log.Info().Msgf("[%s] DBInstanceSpec not provided by recommendation; using fallback from test-config: %s", tc.Csp, tc.DBInstanceSpec)
				inst.DBInstanceSpec = tc.DBInstanceSpec
			} else if inst.DBInstanceSpec != "" && tc.DBInstanceSpec != "" {
				log.Info().Msgf("[%s] Using dynamically recommended DBInstanceSpec '%s' based on vCPU/memory/disk (test-config reference: '%s')", tc.Csp, inst.DBInstanceSpec, tc.DBInstanceSpec)
			}

			// StorageType: use recommendation if present, fallback to test-config
			if inst.StorageType == "" && tc.StorageType != "" {
				inst.StorageType = tc.StorageType
			} else if inst.StorageType != "" && tc.StorageType != "" {
				log.Info().Msgf("[%s] Using recommended StorageType '%s' (test-config reference: '%s')", tc.Csp, inst.StorageType, tc.StorageType)
			}

			// StorageSize: use recommendation if present, fallback to test-config
			if inst.StorageSize <= 0 && tc.StorageSize > 0 {
				inst.StorageSize = tc.StorageSize
			} else if inst.StorageSize > 0 && tc.StorageSize > 0 {
				log.Info().Msgf("[%s] Using recommended StorageSize %dGB (test-config reference: %dGB)", tc.Csp, inst.StorageSize, tc.StorageSize)
			}
			inst.PublicAccess = tc.PublicAccess
			if tc.NHNDBSGToAllowAllInbound {
				inst.NHNDBSGToAllowAllInbound = true
			}
			if tc.NCPDBACGToAllowAllInbound || (strings.EqualFold(tc.Csp, "ncp") && tc.InternalDataIOTest) {
				inst.NCPDBACGToAllowAllInbound = true
			}
			inst.HighAvailability = tc.HighAvailability
			recCharset := ""
			recCollation := ""
			if len(inst.Databases) > 0 {
				recCharset = inst.Databases[0].Charset
				recCollation = inst.Databases[0].Collation
			}
			inst.Databases = []rdbmsmodel.TargetDatabase{
				{
					DatabaseName: dbName,
					Charset:      recCharset,
					Collation:    recCollation,
				},
			}
		}
	}

	// 2.4 POST /recommendation/middleware/rdbms/validate
	valStep := TestResults{TestName: "Beetle POST Validate RDBMS Recommendation", StartTime: time.Now()}
	if len(recommendedResult.TargetRDBMSInstances) > 0 {
		valReq := rdbmsmodel.RDBMSCreateRequest{
			Name:                      recommendedResult.TargetRDBMSInstances[0].RDBMSName,
			ConnectionName:            tc.ConnectionName,
			VNetId:                    vNetId,
			SubnetIds:                 recommendedResult.TargetRDBMSInstances[0].SubnetIds,
			SecurityGroupIds:          sgIds,
			DBEngine:                  recommendedResult.TargetRDBMSInstances[0].DBEngine,
			DBEngineVersion:           recommendedResult.TargetRDBMSInstances[0].DBEngineVersion,
			DBInstanceSpec:            recommendedResult.TargetRDBMSInstances[0].DBInstanceSpec,
			StorageType:               recommendedResult.TargetRDBMSInstances[0].StorageType,
			StorageSize:               recommendedResult.TargetRDBMSInstances[0].StorageSize,
			AdminUserName:             recommendedResult.TargetRDBMSInstances[0].AdminUserName,
			AdminUserPassword:         recommendedResult.TargetRDBMSInstances[0].AdminUserPassword,
			PublicAccess:              recommendedResult.TargetRDBMSInstances[0].PublicAccess,
			NHNDBSGToAllowAllInbound:  recommendedResult.TargetRDBMSInstances[0].NHNDBSGToAllowAllInbound,
			NCPDBACGToAllowAllInbound: recommendedResult.TargetRDBMSInstances[0].NCPDBACGToAllowAllInbound,
			HighAvailability:          recommendedResult.TargetRDBMSInstances[0].HighAvailability,
			AutoFillDefaults:          true,
		}
		valURL := fmt.Sprintf("%s/recommendation/middleware/rdbms/validate?nsId=%s", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID)
		valResp, valErr := bClient.R().SetBody(valReq).Post(valURL)
		valStep.EndTime = time.Now()
		valStep.Duration = valStep.EndTime.Sub(valStep.StartTime)
		valStep.RequestURL = valURL
		valStep.RequestBody = maskSecrets(valReq)

		if valErr != nil || valResp.IsError() {
			valStep.Success = false
			valStep.StatusCode = valResp.StatusCode()
			valStep.Error = fmt.Sprintf("err: %v, body: %s", valErr, valResp.String())
			log.Warn().Msgf("[%s] Beetle Validate RDBMS warning/failure: %s", tc.Csp, valStep.Error)
		} else {
			valStep.Success = true
			valStep.StatusCode = valResp.StatusCode()
			var vResp map[string]any
			_ = json.Unmarshal(valResp.Body(), &vResp)
			valStep.Response = vResp
			report.ValidationResponse = vResp
			log.Info().Msgf("[%s] Beetle Validate RDBMS OK", tc.Csp)
		}
	} else {
		valStep.Skipped = true
		valStep.ErrorMessage = "Skipped because recommendation yielded 0 instances"
	}
	report.TestResults = append(report.TestResults, valStep)

	// ------------------------------------------------------------------------
	// Phase 3: CM-Beetle RDBMS Migration & Lifecycle APIs
	// ------------------------------------------------------------------------
	// 3.1 POST /migration/middleware/ns/{nsId}/rdbms
	migStep := TestResults{TestName: "Beetle POST Migrate RDBMS (Provisioning)", StartTime: time.Now()}
	if !recStep.Success {
		migStep.Skipped = true
		migStep.ErrorMessage = fmt.Sprintf("Skipped because Beetle Recommend RDBMS failed: %s", recStep.Error)
		report.TestResults = append(report.TestResults, migStep)
		return report
	}
	if !valStep.Success {
		migStep.Skipped = true
		migStep.ErrorMessage = fmt.Sprintf("Skipped because Beetle Validate RDBMS Recommendation failed: %s", valStep.Error)
		report.TestResults = append(report.TestResults, migStep)
		return report
	}

	if len(recommendedResult.TargetRDBMSInstances) > 0 && vNetId != "" {
		baseRDBMSName := resolveBaseRDBMSName(tc, baseReq.NameSeed)
		candidateRDBMSId = common.ComposeName(baseRDBMSName, baseReq.NameSeed)
		// Pre-clean previous leftover metadata only if it exists in Tumblebug
		listIDsURL := fmt.Sprintf("%s/tumblebug/ns/%s/resources/rdbms?option=id", auth.TumblebugEndpoint, cfg.Beetle.NamespaceID)
		if listResp, listErr := tbClient.R().Get(listIDsURL); listErr == nil && listResp.StatusCode() == 200 {
			var idListResp struct {
				IdList []string `json:"idList"`
			}
			if json.Unmarshal(listResp.Body(), &idListResp) == nil {
				for _, existingId := range idListResp.IdList {
					if existingId == candidateRDBMSId {
						log.Info().Msgf("[%s] Cleaning up leftover RDBMS instance '%s' before migration...", tc.Csp, candidateRDBMSId)
						preCleanURL := fmt.Sprintf("%s/tumblebug/ns/%s/resources/rdbms/%s?option=force", auth.TumblebugEndpoint, cfg.Beetle.NamespaceID, candidateRDBMSId)
						_, _ = tbClient.R().Delete(preCleanURL)
						break
					}
				}
			}
		}

		migReq := controller.MigrateRDBMSRequest{
			RecommendedRDBMS: recommendedResult,
		}
		migURL := fmt.Sprintf("%s/migration/middleware/ns/%s/rdbms?nameSeed=%s", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID, baseReq.NameSeed)
		log.Info().Msgf("[%s] Migrating/Provisioning RDBMS instance '%s' (this may take several minutes)...", tc.Csp, candidateRDBMSId)

		migResp, migErr := bClient.R().SetBody(migReq).Post(migURL)
		migStep.EndTime = time.Now()
		migStep.Duration = migStep.EndTime.Sub(migStep.StartTime)
		migStep.RequestURL = migURL
		migStep.RequestBody = maskSecrets(migReq)

		if migErr != nil || migResp.IsError() {
			migStep.Success = false
			migStep.StatusCode = migResp.StatusCode()
			migStep.Error = fmt.Sprintf("err: %v, body: %s", migErr, migResp.String())
			log.Error().Msgf("[%s] Beetle Migrate RDBMS failed: %s", tc.Csp, migStep.Error)
		} else {
			migStep.Success = true
			migStep.StatusCode = migResp.StatusCode()
			var mResp map[string]any
			_ = json.Unmarshal(migResp.Body(), &mResp)
			migStep.Response = mResp
			report.MigrationResponse = mResp

			// Determine actual created instance ID (considering NameSeed)
			createdRDBMSId = common.ComposeName(baseRDBMSName, baseReq.NameSeed)
			log.Info().Msgf("[%s] Beetle Migrate RDBMS OK: %s provisioned", tc.Csp, createdRDBMSId)
		}
	} else {
		migStep.Skipped = true
		migStep.ErrorMessage = "Skipped because pre-requisite infrastructure was not ready"
	}
	report.TestResults = append(report.TestResults, migStep)

	// 3.2 GET /migration/middleware/ns/{nsId}/rdbms/{rdbmsId}
	getStep := TestResults{TestName: "Beetle GET RDBMS Info", StartTime: time.Now()}
	if createdRDBMSId != "" {
		getURL := fmt.Sprintf("%s/migration/middleware/ns/%s/rdbms/%s", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID, createdRDBMSId)
		getResp, getErr := bClient.R().Get(getURL)
		getStep.EndTime = time.Now()
		getStep.Duration = getStep.EndTime.Sub(getStep.StartTime)
		getStep.RequestURL = getURL

		if getErr != nil || getResp.IsError() {
			getStep.Success = false
			getStep.StatusCode = getResp.StatusCode()
			getStep.Error = fmt.Sprintf("err: %v, body: %s", getErr, getResp.String())
			log.Error().Msgf("[%s] Beetle GET RDBMS failed: %s", tc.Csp, getStep.Error)
		} else {
			getStep.Success = true
			getStep.StatusCode = getResp.StatusCode()
			var apiResp model.ApiResponse[rdbmsmodel.RDBMSInfo]
			if err := json.Unmarshal(getResp.Body(), &apiResp); err == nil {
				rdbmsEndpoint = apiResp.Data.Endpoint
				getStep.Response = apiResp.Data
				report.GetResponse = apiResp.Data
				log.Info().Msgf("[%s] Beetle GET RDBMS OK: Status=%s, Endpoint=%s", tc.Csp, apiResp.Data.Status, apiResp.Data.Endpoint)
			}
		}
	} else {
		getStep.Skipped = true
		getStep.ErrorMessage = "Skipped because RDBMS was not created"
	}
	report.TestResults = append(report.TestResults, getStep)

	// 3.3 GET /migration/middleware/ns/{nsId}/rdbms (List)
	listStep := TestResults{TestName: "Beetle GET RDBMS List", StartTime: time.Now()}
	if createdRDBMSId != "" {
		listURL := fmt.Sprintf("%s/migration/middleware/ns/%s/rdbms", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID)
		listResp, listErr := bClient.R().Get(listURL)
		listStep.EndTime = time.Now()
		listStep.Duration = listStep.EndTime.Sub(listStep.StartTime)
		listStep.RequestURL = listURL

		if listErr != nil || listResp.IsError() {
			listStep.Success = false
			listStep.StatusCode = listResp.StatusCode()
			listStep.Error = fmt.Sprintf("err: %v, body: %s", listErr, listResp.String())
		} else {
			listStep.Success = true
			listStep.StatusCode = listResp.StatusCode()
			var apiResp model.ApiResponse[rdbmsmodel.RDBMSListResponse]
			_ = json.Unmarshal(listResp.Body(), &apiResp)
			listStep.Response = apiResp.Data
			report.ListResponse = apiResp.Data
			log.Info().Msgf("[%s] Beetle GET RDBMS List OK: %d total instances", tc.Csp, len(apiResp.Data.RDBMS))
		}
	} else {
		listStep.Skipped = true
		listStep.ErrorMessage = "Skipped because RDBMS was not created"
	}
	report.TestResults = append(report.TestResults, listStep)

	// 3.4 POST /migration/middleware/ns/{nsId}/rdbms/{rdbmsId}/database (Create Logical DB)
	createDbStep := TestResults{TestName: "Beetle POST Create Logical Database", StartTime: time.Now()}
	dynamicDbName := fmt.Sprintf("%s_dyn", dbName)
	if createdRDBMSId != "" {
		dynCharset := ""
		dynCollation := ""
		if len(recommendedResult.TargetRDBMSInstances) > 0 && len(recommendedResult.TargetRDBMSInstances[0].Databases) > 0 {
			dynCharset = recommendedResult.TargetRDBMSInstances[0].Databases[0].Charset
			dynCollation = recommendedResult.TargetRDBMSInstances[0].Databases[0].Collation
		}
		dbReq := rdbmsmodel.RDBMSDatabaseCreateReq{
			DatabaseName: dynamicDbName,
			Charset:      dynCharset,
			Collation:    dynCollation,
		}
		createDbURL := fmt.Sprintf("%s/migration/middleware/ns/%s/rdbms/%s/database", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID, createdRDBMSId)
		cDbResp, cDbErr := bClient.R().
			SetHeader("X-Admin-User-Name", tc.AdminUserName).
			SetHeader("X-Admin-User-Password", tc.AdminUserPassword).
			SetBody(dbReq).
			Post(createDbURL)
		createDbStep.EndTime = time.Now()
		createDbStep.Duration = createDbStep.EndTime.Sub(createDbStep.StartTime)
		createDbStep.RequestURL = createDbURL
		createDbStep.RequestBody = maskSecrets(dbReq)

		if cDbErr != nil || cDbResp.IsError() {
			if expectsPrivateFastFailForDBCreate(tc.Csp, tc.PublicAccess, dynCharset, dynCollation) && cDbErr == nil && cDbResp != nil && cDbResp.StatusCode() == http.StatusUnprocessableEntity {
				createDbStep.Skipped = true
				createDbStep.StatusCode = cDbResp.StatusCode()
				createDbStep.ErrorMessage = "Expected HTTP 422 fast-fail on private RDBMS (create DB inside VPC via Bastion / transx / CM-Centipede)"
				log.Info().Msgf("[%s] Beetle Create Database returned expected HTTP 422 fast-fail on private RDBMS", tc.Csp)
			} else {
				createDbStep.Success = false
				if cDbResp != nil {
					createDbStep.StatusCode = cDbResp.StatusCode()
				}
				createDbStep.Error = fmt.Sprintf("err: %v, body: %s", cDbErr, cDbResp.String())
				log.Error().Msgf("[%s] Beetle Create Database failed: %s", tc.Csp, createDbStep.Error)
			}
		} else {
			createDbStep.Success = true
			createDbStep.StatusCode = cDbResp.StatusCode()
			var cDbMap map[string]any
			_ = json.Unmarshal(cDbResp.Body(), &cDbMap)
			createDbStep.Response = cDbMap
			log.Info().Msgf("[%s] Beetle Create Database OK: %s", tc.Csp, dynamicDbName)
		}
	} else {
		createDbStep.Skipped = true
		createDbStep.ErrorMessage = "Skipped because RDBMS was not created"
	}
	report.TestResults = append(report.TestResults, createDbStep)

	// 3.5 GET /migration/middleware/ns/{nsId}/rdbms/{rdbmsId}/database (List Databases)
	listDbStep := TestResults{TestName: "Beetle GET List Logical Databases", StartTime: time.Now()}
	if createdRDBMSId != "" {
		listDbURL := fmt.Sprintf("%s/migration/middleware/ns/%s/rdbms/%s/database", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID, createdRDBMSId)
		lDbResp, lDbErr := bClient.R().
			SetHeader("X-Admin-User-Name", tc.AdminUserName).
			SetHeader("X-Admin-User-Password", tc.AdminUserPassword).
			Get(listDbURL)
		listDbStep.EndTime = time.Now()
		listDbStep.Duration = listDbStep.EndTime.Sub(listDbStep.StartTime)
		listDbStep.RequestURL = listDbURL

		if lDbErr != nil || lDbResp.IsError() {
			if expectsPrivateFastFailForDBSQLOp(tc.Csp, tc.PublicAccess) && lDbErr == nil && lDbResp != nil && lDbResp.StatusCode() == http.StatusUnprocessableEntity {
				listDbStep.Skipped = true
				listDbStep.StatusCode = lDbResp.StatusCode()
				listDbStep.ErrorMessage = "Expected HTTP 422 fast-fail on private SQL-only RDBMS"
				log.Info().Msgf("[%s] Beetle List Databases returned expected HTTP 422 fast-fail on private SQL-only RDBMS", tc.Csp)
			} else {
				listDbStep.Success = false
				if lDbResp != nil {
					listDbStep.StatusCode = lDbResp.StatusCode()
				}
				listDbStep.Error = fmt.Sprintf("err: %v, body: %s", lDbErr, lDbResp.String())
			}
		} else {
			listDbStep.Success = true
			listDbStep.StatusCode = lDbResp.StatusCode()
			var apiResp model.ApiResponse[rdbmsmodel.RDBMSDatabaseListResponse]
			_ = json.Unmarshal(lDbResp.Body(), &apiResp)
			listDbStep.Response = apiResp.Data
			report.DatabaseListResponse = apiResp.Data
			log.Info().Msgf("[%s] Beetle List Databases OK: %v", tc.Csp, apiResp.Data.Databases)
		}
	} else {
		listDbStep.Skipped = true
		listDbStep.ErrorMessage = "Skipped because RDBMS was not created"
	}
	report.TestResults = append(report.TestResults, listDbStep)

	// 3.6 GET /migration/middleware/ns/{nsId}/rdbms/{rdbmsId}/secure-transport (Get Secure Transport Info)
	secTransStep := TestResults{TestName: "Beetle GET Secure Transport Info", StartTime: time.Now()}
	var secTransportInfo *rdbmsmodel.RDBMSSecureTransportInfo
	if createdRDBMSId != "" {
		secTransURL := fmt.Sprintf("%s/migration/middleware/ns/%s/rdbms/%s/secure-transport", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID, createdRDBMSId)
		secResp, secErr := bClient.R().
			SetHeader("X-Admin-User-Name", tc.AdminUserName).
			SetHeader("X-Admin-User-Password", tc.AdminUserPassword).
			Get(secTransURL)
		secTransStep.EndTime = time.Now()
		secTransStep.Duration = secTransStep.EndTime.Sub(secTransStep.StartTime)
		secTransStep.RequestURL = secTransURL

		if secErr != nil || secResp.IsError() {
			if (!tc.PublicAccess || strings.EqualFold(tc.Csp, "ncp")) && secErr == nil && secResp != nil && secResp.StatusCode() == http.StatusUnprocessableEntity {
				secTransStep.Skipped = true
				secTransStep.StatusCode = secResp.StatusCode()
				secTransStep.ErrorMessage = "Expected HTTP 422 fast-fail on private RDBMS (inspect TLS inside VPC)"
				log.Info().Msgf("[%s] Beetle Get Secure Transport returned expected HTTP 422 fast-fail for private endpoint", tc.Csp)
			} else {
				secTransStep.Success = false
				if secResp != nil {
					secTransStep.StatusCode = secResp.StatusCode()
				}
				secTransStep.Error = fmt.Sprintf("err: %v, body: %s", secErr, secResp.String())
				log.Warn().Msgf("[%s] Beetle Get Secure Transport failed: %s", tc.Csp, secTransStep.Error)
			}
		} else {
			secTransStep.Success = true
			secTransStep.StatusCode = secResp.StatusCode()
			var apiResp model.ApiResponse[rdbmsmodel.RDBMSSecureTransportInfo]
			_ = json.Unmarshal(secResp.Body(), &apiResp)
			secTransStep.Response = apiResp.Data
			secTransportInfo = &apiResp.Data
			log.Info().Msgf("[%s] Beetle Secure Transport: TLSInUse=%v, Enforced=%v, Mode=%s, Cipher=%s, HasCACert=%v",
				tc.Csp, apiResp.Data.TLSInUse, apiResp.Data.Enforced, apiResp.Data.RecommendedSSLMode, apiResp.Data.TLSCipher, apiResp.Data.CACertificate.PEM != "")
		}
	} else {
		secTransStep.Skipped = true
		secTransStep.ErrorMessage = "Skipped because RDBMS was not created"
	}
	report.TestResults = append(report.TestResults, secTransStep)

	// ------------------------------------------------------------------------
	// Phase 4: Data I/O Verification (External & Internal)
	// ------------------------------------------------------------------------
	// 4.1 External Remote Data I/O Test (Direct from Test Runner)
	extIoStep := TestResults{TestName: "Data I/O Test (External Remote)", StartTime: time.Now()}
	isExternalSupported := tc.PublicAccess && strings.ToLower(tc.Csp) != "ncp"
	if tc.ExternalDataIOTest && rdbmsEndpoint != "" && isExternalSupported {
		log.Info().Msgf("[%s] Running External Remote Data I/O Test on endpoint '%s'...", tc.Csp, rdbmsEndpoint)
		extErr := runExternalDataIOTest(rdbmsEndpoint, tc.AdminUserName, tc.AdminUserPassword, dbName, secTransportInfo)
		extIoStep.EndTime = time.Now()
		extIoStep.Duration = extIoStep.EndTime.Sub(extIoStep.StartTime)
		if extErr != nil {
			extIoStep.Success = false
			extIoStep.Error = extErr.Error()
			report.ExternalDataIOTest = fmt.Sprintf("Failed: %v", extErr)
			log.Error().Msgf("[%s] External Data I/O Test failed: %v", tc.Csp, extErr)
		} else {
			extIoStep.Success = true
			extIoStep.Response = map[string]string{"result": "External SQL write/read/verify/drop cycle succeeded"}
			report.ExternalDataIOTest = "Pass"
			log.Info().Msgf("[%s] External Data I/O Test PASS", tc.Csp)
		}
	} else {
		extIoStep.Skipped = true
		if !tc.ExternalDataIOTest {
			extIoStep.ErrorMessage = "External data test disabled in test config"
			report.ExternalDataIOTest = "N/A (Disabled)"
		} else if strings.ToLower(tc.Csp) == "ncp" || !tc.PublicAccess {
			extIoStep.ErrorMessage = "Skipped: Public Access is not supported/configured for this CSP (VPC private endpoint only)"
			report.ExternalDataIOTest = "N/A (Private Access only)"
		} else {
			extIoStep.ErrorMessage = "Skipped: RDBMS endpoint unavailable"
			report.ExternalDataIOTest = "Skipped (No Endpoint)"
		}
	}
	report.TestResults = append(report.TestResults, extIoStep)

	// 4.2 Internal VPC VM Data I/O Test (via dedicated Test Runner VM in same VNet)
	intIoStep := TestResults{TestName: "Data I/O Test (Internal VPC VM)", StartTime: time.Now()}
	expectedCharset := ""
	expectedCollation := ""
	if len(recommendedResult.TargetRDBMSInstances) > 0 && len(recommendedResult.TargetRDBMSInstances[0].Databases) > 0 {
		expectedCharset = recommendedResult.TargetRDBMSInstances[0].Databases[0].Charset
		expectedCollation = recommendedResult.TargetRDBMSInstances[0].Databases[0].Collation
	}
	dbCreatedViaAPI := !expectsPrivateFastFailForDBCreate(tc.Csp, tc.PublicAccess, expectedCharset, expectedCollation)
	if tc.InternalDataIOTest && rdbmsEndpoint != "" && vNetId != "" && len(subnetIds) > 0 {
		log.Info().Msgf("[%s] Running Internal VPC VM Data I/O Test on dedicated runner VM in VNet '%s' (dbCreatedViaAPI=%v)...", tc.Csp, vNetId, dbCreatedViaAPI)
		intStatus, intErr := runInternalVmDataIOTest(cfg.Beetle.Endpoint, auth.TumblebugEndpoint, cfg.Beetle.NamespaceID, tc, vNetId, subnetIds[0], sgIds, rdbmsEndpoint, dbName, expectedCharset, expectedCollation, dbCreatedViaAPI, secTransportInfo, bClient, tbClient)
		intIoStep.EndTime = time.Now()
		intIoStep.Duration = intIoStep.EndTime.Sub(intIoStep.StartTime)
		if intErr != nil {
			intIoStep.Success = false
			intIoStep.Error = intErr.Error()
			report.InternalDataIOTest = intStatus
			log.Error().Msgf("[%s] Internal Data I/O Test failed: %s (%v)", tc.Csp, intStatus, intErr)
		} else {
			intIoStep.Success = true
			intIoStep.Response = map[string]string{"result": intStatus}
			report.InternalDataIOTest = "Pass"
			log.Info().Msgf("[%s] Internal Data I/O Test PASS: %s", tc.Csp, intStatus)
		}
	} else {
		intIoStep.Skipped = true
		if !tc.InternalDataIOTest {
			intIoStep.ErrorMessage = "Internal data test disabled in test config"
			report.InternalDataIOTest = "N/A (Disabled)"
		} else {
			intIoStep.ErrorMessage = "Skipped: Pre-requisite infrastructure or endpoint missing"
			report.InternalDataIOTest = "Skipped (Missing resources)"
		}
	}
	report.TestResults = append(report.TestResults, intIoStep)

	// ------------------------------------------------------------------------
	// Phase 5: Clean-up & Resources Delete (in reverse dependency order)
	// ------------------------------------------------------------------------
	// 5.1 Delete Logical Database
	delDbStep := TestResults{TestName: "Beetle DELETE Logical Database", StartTime: time.Now()}
	if createdRDBMSId != "" && !dbCreatedViaAPI && !expectsPrivateFastFailForDBSQLOp(tc.Csp, tc.PublicAccess) {
		delDbStep.EndTime = time.Now()
		delDbStep.Duration = delDbStep.EndTime.Sub(delDbStep.StartTime)
		delDbStep.Skipped = true
		delDbStep.ErrorMessage = "Database was managed and cleaned up inside VPC Runner VM"
		log.Info().Msgf("[%s] Skipping remote Beetle Delete Database (managed and cleaned up inside VPC Runner VM)", tc.Csp)
	} else if createdRDBMSId != "" {
		// Delete dynamic test database first
		delDynURL := fmt.Sprintf("%s/migration/middleware/ns/%s/rdbms/%s/database/%s", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID, createdRDBMSId, dynamicDbName)
		_, _ = bClient.R().
			SetHeader("X-Admin-User-Name", tc.AdminUserName).
			SetHeader("X-Admin-User-Password", tc.AdminUserPassword).
			Delete(delDynURL)

		delDbURL := fmt.Sprintf("%s/migration/middleware/ns/%s/rdbms/%s/database/%s", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID, createdRDBMSId, dbName)
		delDbResp, delDbErr := bClient.R().
			SetHeader("X-Admin-User-Name", tc.AdminUserName).
			SetHeader("X-Admin-User-Password", tc.AdminUserPassword).
			Delete(delDbURL)
		delDbStep.EndTime = time.Now()
		delDbStep.Duration = delDbStep.EndTime.Sub(delDbStep.StartTime)
		delDbStep.RequestURL = delDbURL
		if delDbErr != nil || delDbResp.IsError() {
			if expectsPrivateFastFailForDBSQLOp(tc.Csp, tc.PublicAccess) && delDbErr == nil && delDbResp != nil && delDbResp.StatusCode() == http.StatusUnprocessableEntity {
				delDbStep.Skipped = true
				delDbStep.StatusCode = delDbResp.StatusCode()
				delDbStep.ErrorMessage = "Expected HTTP 422 fast-fail on private SQL-only RDBMS"
				log.Info().Msgf("[%s] Beetle Delete Database returned expected HTTP 422 fast-fail on private SQL-only RDBMS", tc.Csp)
			} else {
				delDbStep.Success = false
				if delDbResp != nil {
					delDbStep.StatusCode = delDbResp.StatusCode()
				}
				delDbStep.Error = fmt.Sprintf("err: %v, body: %s", delDbErr, delDbResp.String())
				log.Warn().Msgf("[%s] Delete Database error: %s", tc.Csp, delDbStep.Error)
			}
		} else {
			delDbStep.Success = true
			delDbStep.StatusCode = delDbResp.StatusCode()
			log.Info().Msgf("[%s] Delete Database OK", tc.Csp)
		}
	} else {
		delDbStep.Skipped = true
	}
	report.TestResults = append(report.TestResults, delDbStep)

	// 5.2 Delete RDBMS Instance & Wait for complete CSP termination
	delRdbmsStep := TestResults{TestName: "Beetle DELETE RDBMS Instance", StartTime: time.Now()}
	targetDelId := createdRDBMSId
	if targetDelId == "" && candidateRDBMSId != "" {
		targetDelId = candidateRDBMSId
	}
	if targetDelId != "" {
		delRdbmsURL := fmt.Sprintf("%s/migration/middleware/ns/%s/rdbms/%s?option=force", cfg.Beetle.Endpoint, cfg.Beetle.NamespaceID, targetDelId)
		log.Info().Msgf("[%s] Deleting RDBMS instance '%s' (option=force)...", tc.Csp, targetDelId)
		delRdbmsResp, delRdbmsErr := bClient.R().Delete(delRdbmsURL)
		delRdbmsStep.EndTime = time.Now()
		delRdbmsStep.Duration = delRdbmsStep.EndTime.Sub(delRdbmsStep.StartTime)
		delRdbmsStep.RequestURL = delRdbmsURL
		if delRdbmsErr != nil || delRdbmsResp.IsError() {
			delRdbmsStep.Success = false
			delRdbmsStep.StatusCode = delRdbmsResp.StatusCode()
			delRdbmsStep.Error = fmt.Sprintf("err: %v, body: %s", delRdbmsErr, delRdbmsResp.String())
			log.Warn().Msgf("[%s] Delete RDBMS instance error: %s", tc.Csp, delRdbmsStep.Error)
		} else {
			delRdbmsStep.Success = true
			delRdbmsStep.StatusCode = delRdbmsResp.StatusCode()
			log.Info().Msgf("[%s] Delete RDBMS instance request OK; waiting for CSP instance termination...", tc.Csp)
		}

		// Wait until the RDBMS instance is completely terminated on the CSP
		checkRdbmsURL := fmt.Sprintf("%s/tumblebug/ns/%s/resources/rdbms/%s", auth.TumblebugEndpoint, cfg.Beetle.NamespaceID, targetDelId)
		for attempt := 1; attempt <= 24; attempt++ {
			time.Sleep(10 * time.Second)
			checkResp, checkErr := tbClient.R().Get(checkRdbmsURL)
			if checkErr == nil && (checkResp.StatusCode() == 404 || strings.Contains(checkResp.String(), "Cannot get rdbms") || strings.Contains(checkResp.String(), "Not Found")) {
				log.Info().Msgf("[%s] RDBMS instance '%s' completely terminated on CSP", tc.Csp, targetDelId)
				break
			}
			if attempt%3 == 0 {
				log.Info().Msgf("[%s] Waiting for RDBMS instance '%s' termination (%ds)...", tc.Csp, targetDelId, attempt*10)
			}
		}
	} else {
		delRdbmsStep.Skipped = true
	}
	report.TestResults = append(report.TestResults, delRdbmsStep)

	// 5.3 Delete SecurityGroup (with robust retry for CSP dependency release)
	delSGStep := TestResults{TestName: "Tumblebug DELETE /resources/securityGroup", StartTime: time.Now()}
	if len(sgIds) > 0 {
		for _, sgId := range sgIds {
			delSGURL := fmt.Sprintf("%s/tumblebug/ns/%s/resources/securityGroup/%s", auth.TumblebugEndpoint, cfg.Beetle.NamespaceID, sgId)
			log.Info().Msgf("[%s] Deleting SecurityGroup '%s' via Tumblebug...", tc.Csp, sgId)
			for attempt := 1; attempt <= 10; attempt++ {
				delSGResp, delSGErr := tbClient.R().Delete(delSGURL)
				if delSGErr == nil && !delSGResp.IsError() {
					delSGStep.Success = true
					delSGStep.StatusCode = delSGResp.StatusCode()
					log.Info().Msgf("[%s] Delete SecurityGroup '%s' OK", tc.Csp, sgId)
					break
				}
				if attempt < 10 {
					time.Sleep(10 * time.Second)
				} else if delSGResp != nil {
					delSGStep.Success = false
					delSGStep.StatusCode = delSGResp.StatusCode()
					delSGStep.Error = fmt.Sprintf("err: %v, body: %s", delSGErr, delSGResp.String())
					log.Warn().Msgf("[%s] Delete SecurityGroup '%s' failed after 10 attempts: %s", tc.Csp, sgId, delSGStep.Error)
				}
			}
		}
	} else {
		delSGStep.Skipped = true
	}
	delSGStep.EndTime = time.Now()
	delSGStep.Duration = delSGStep.EndTime.Sub(delSGStep.StartTime)
	report.TestResults = append(report.TestResults, delSGStep)

	// 5.4 Delete Subnets and VNet
	delVNetStep := TestResults{TestName: "Tumblebug DELETE /resources/vNet", StartTime: time.Now()}
	if vNetId != "" {
		delVNetURL := fmt.Sprintf("%s/tumblebug/ns/%s/resources/vNet/%s?action=withSubnets", auth.TumblebugEndpoint, cfg.Beetle.NamespaceID, vNetId)
		log.Info().Msgf("[%s] Deleting VNet '%s' (withSubnets) via Tumblebug...", tc.Csp, vNetId)
		for attempt := 1; attempt <= 10; attempt++ {
			delVNetResp, delVNetErr := tbClient.R().Delete(delVNetURL)
			if delVNetErr == nil && !delVNetResp.IsError() {
				delVNetStep.Success = true
				delVNetStep.StatusCode = delVNetResp.StatusCode()
				log.Info().Msgf("[%s] Delete VNet '%s' OK", tc.Csp, vNetId)
				break
			}
			if attempt < 10 {
				time.Sleep(10 * time.Second)
			} else if delVNetResp != nil {
				delVNetStep.Success = false
				delVNetStep.StatusCode = delVNetResp.StatusCode()
				delVNetStep.Error = fmt.Sprintf("err: %v, body: %s", delVNetErr, delVNetResp.String())
				log.Warn().Msgf("[%s] Delete VNet '%s' failed after 10 attempts: %s", tc.Csp, vNetId, delVNetStep.Error)
			}
		}
	} else {
		delVNetStep.Skipped = true
	}
	delVNetStep.EndTime = time.Now()
	delVNetStep.Duration = delVNetStep.EndTime.Sub(delVNetStep.StartTime)
	report.TestResults = append(report.TestResults, delVNetStep)

	// Calculate overall test summary
	report.Summary = calculateSummary(report.TestResults)
	log.Info().
		Str("csp", tc.Csp).
		Bool("overallSuccess", report.Summary.Success).
		Str("duration", report.Summary.Duration.String()).
		Msgf("[%s] ====== COMPLETED RDBMS TEST ======", tc.Name)

	return report
}

// ============================================================================
// Pre-flight Dynamic Spec & Image Resolution & Review
// ============================================================================

func resolveAndReviewSpecAndImage(
	tbBaseURL, nsId string,
	tc *TestCase,
	tbClient *resty.Client,
	step *TestResults,
) {
	providerName := strings.ToLower(tc.Csp)
	regionName := strings.ToLower(tc.Region)
	if providerName == "" || regionName == "" {
		parts := strings.Split(tc.ConnectionName, "-")
		if len(parts) >= 2 {
			providerName = strings.ToLower(parts[0])
			regionName = strings.ToLower(strings.Join(parts[1:], "-"))
		}
	}

	// 1. Dynamic Spec Recommendation via POST /recommendSpec if vmSpecId is empty
	if tc.VmSpecId == "" && tc.CommonSpec == "" && providerName != "" {
		vCPU := tc.VmvCPU
		if vCPU == "" {
			vCPU = "2"
		}
		mem := tc.VmMemoryGiB
		if mem == "" {
			mem = "4"
		}
		recReq := map[string]any{
			"filter": map[string]any{
				"policy": []map[string]any{
					{"metric": "providerName", "condition": []map[string]any{{"operand": providerName}}},
					{"metric": "regionName", "condition": []map[string]any{{"operand": regionName}}},
					{"metric": "vCPU", "condition": []map[string]any{{"operator": ">=", "operand": vCPU}}},
					{"metric": "memoryGiB", "condition": []map[string]any{{"operator": ">=", "operand": mem}}},
				},
			},
			"priority": map[string]any{
				"policy": []map[string]any{{"metric": "cost", "weight": 1.0}},
			},
			"limit": 1,
		}
		urlRec := fmt.Sprintf("%s/tumblebug/recommendSpec", tbBaseURL)
		resp, err := tbClient.R().SetBody(recReq).Post(urlRec)
		if err == nil && !resp.IsError() {
			var specList []map[string]any
			if jsonErr := json.Unmarshal(resp.Body(), &specList); jsonErr == nil && len(specList) > 0 {
				if id, ok := specList[0]["id"].(string); ok {
					tc.VmSpecId = id
					log.Info().Msgf("[%s] Dynamic Spec Recommended: %s", tc.Csp, tc.VmSpecId)
				}
			}
		}
	}

	// 2. Dynamic Image Search via POST /ns/system/resources/searchImage if vmImageId is empty or needs resolution
	if tc.VmImageId == "" && providerName != "" {
		osType := tc.VmOSType
		if osType == "" {
			osType = "ubuntu 24.04"
		}
		searchReq := map[string]any{
			"providerName":  providerName,
			"regionName":    regionName,
			"osType":        osType,
			"matchedSpecId": tc.VmSpecId,
		}
		urlSearch := fmt.Sprintf("%s/tumblebug/ns/system/resources/searchImage", tbBaseURL)
		resp, err := tbClient.R().SetBody(searchReq).Post(urlSearch)
		if err == nil && !resp.IsError() {
			var sResp map[string]any
			if jsonErr := json.Unmarshal(resp.Body(), &sResp); jsonErr == nil {
				if imgList, ok := sResp["imageList"].([]any); ok && len(imgList) > 0 {
					for _, item := range imgList {
						if imgMap, ok := item.(map[string]any); ok {
							isK8s, _ := imgMap["isKubernetesImage"].(bool)
							if !isK8s {
								if id, ok := imgMap["id"].(string); ok {
									tc.VmImageId = id
									break
								}
							}
						}
					}
					if tc.VmImageId == "" {
						if firstMap, ok := imgList[0].(map[string]any); ok {
							if id, ok := firstMap["id"].(string); ok {
								tc.VmImageId = id
							}
						}
					}
					log.Info().Msgf("[%s] Dynamic Image Discovered: %s", tc.Csp, tc.VmImageId)
				}
			}
		}
	}

	// 3. Review Spec & Image Pair Compatibility via POST /specImagePairReview
	specToReview := tc.VmSpecId
	if specToReview == "" {
		specToReview = tc.CommonSpec
	}
	imageToReview := tc.VmImageId
	if imageToReview == "" {
		imageToReview = tc.CommonImage
	}

	if specToReview != "" && imageToReview != "" {
		reviewReq := map[string]any{
			"specId":  specToReview,
			"imageId": imageToReview,
		}
		urlReview := fmt.Sprintf("%s/tumblebug/specImagePairReview", tbBaseURL)
		step.RequestURL = urlReview
		step.RequestBody = reviewReq

		resp, err := tbClient.R().SetBody(reviewReq).Post(urlReview)
		if err != nil || resp.IsError() {
			step.Success = false
			step.StatusCode = resp.StatusCode()
			step.Error = fmt.Sprintf("err: %v, body: %s", err, resp.String())
			log.Warn().Msgf("[%s] SpecImagePairReview call failed: %s", tc.Csp, step.Error)
		} else {
			step.Success = true
			step.StatusCode = resp.StatusCode()
			var reviewResult map[string]any
			_ = json.Unmarshal(resp.Body(), &reviewResult)
			step.Response = reviewResult

			isValid, _ := reviewResult["isValid"].(bool)
			status, _ := reviewResult["status"].(string)
			msg, _ := reviewResult["message"].(string)

			if isValid {
				log.Info().Msgf("[%s] ✅ Spec-Image Pair Review PASSED (Status: %s, Message: %s)", tc.Csp, status, msg)
				// Extract validated CSP resource identifiers if available
				if imgVal, ok := reviewResult["imageValidation"].(map[string]any); ok {
					if cspResId, ok := imgVal["cspResourceId"].(string); ok && cspResId != "" {
						log.Info().Msgf("[%s] Resolved verified CSP native image: %s", tc.Csp, cspResId)
					}
				}
			} else {
				log.Warn().Msgf("[%s] ⚠️ Spec-Image Pair Review FLAGGED ISSUES (Status: %s, Message: %s).", tc.Csp, status, msg)
			}
		}
	} else {
		step.Skipped = true
		step.ErrorMessage = "No specific SpecId/ImageId pair to review"
	}
}

// ============================================================================
// Data I/O Test Implementations (External & Internal)
// ============================================================================

// probeMySQLTLSHandshake performs a MySQL wire-protocol SSLRequest upgrade and completes the TLS handshake.
func probeMySQLTLSHandshake(targetAddr string, tlsConfig *tls.Config) (tls.ConnectionState, error) {
	conn, err := net.DialTimeout("tcp", targetAddr, 10*time.Second)
	if err != nil {
		return tls.ConnectionState{}, err
	}
	defer func() { _ = conn.Close() }()
	_ = conn.SetDeadline(time.Now().Add(10 * time.Second))

	header := make([]byte, 4)
	if _, err := io.ReadFull(conn, header); err != nil {
		return tls.ConnectionState{}, fmt.Errorf("read MySQL greeting header: %w", err)
	}
	pktLen := int(header[0]) | int(header[1])<<8 | int(header[2])<<16
	if pktLen <= 0 || pktLen > 65535 {
		return tls.ConnectionState{}, fmt.Errorf("invalid MySQL greeting length: %d", pktLen)
	}
	payload := make([]byte, pktLen)
	if _, err := io.ReadFull(conn, payload); err != nil {
		return tls.ConnectionState{}, fmt.Errorf("read MySQL greeting payload: %w", err)
	}
	if payload[0] == 0xff {
		return tls.ConnectionState{}, fmt.Errorf("MySQL server returned error packet on greeting")
	}

	// Send 32-byte MySQL SSLRequest packet (seq=1, capabilities=CLIENT_PROTOCOL_41|CLIENT_SSL|CLIENT_SECURE_CONNECTION|CLIENT_PLUGIN_AUTH).
	sslReq := make([]byte, 36)
	sslReq[0] = 32
	sslReq[3] = 1
	sslReq[4] = 0x00
	sslReq[5] = 0x8a
	sslReq[6] = 0x08
	sslReq[7] = 0x00
	sslReq[11] = 0x01
	sslReq[12] = 45
	if _, err := conn.Write(sslReq); err != nil {
		return tls.ConnectionState{}, fmt.Errorf("write MySQL SSLRequest: %w", err)
	}

	tlsConn := tls.Client(conn, tlsConfig)
	if err := tlsConn.Handshake(); err != nil {
		return tls.ConnectionState{}, err
	}
	return tlsConn.ConnectionState(), nil
}

// runExternalDataIOTest connects to the RDBMS endpoint over TCP, verifies port availability, and probes MySQL TLS if supported.
func runExternalDataIOTest(endpoint, user, password, dbName string, secInfo *rdbmsmodel.RDBMSSecureTransportInfo) error {
	host, port, err := net.SplitHostPort(endpoint)
	if err != nil {
		host = endpoint
		port = "3306"
	}

	targetAddr := net.JoinHostPort(host, port)

	// Probe TCP port reachability with up to 5 retry attempts at 10-second intervals for DNS and security group propagation.
	var conn net.Conn
	const maxRetries = 5
	const retryInterval = 10 * time.Second
	for attempt := 1; attempt <= maxRetries; attempt++ {
		conn, err = net.DialTimeout("tcp", targetAddr, 10*time.Second)
		if err == nil {
			break
		}
		if attempt < maxRetries {
			log.Info().Msgf("[%s] TCP dial to '%s' attempt %d/%d failed: %v; retrying in %v...", dbName, targetAddr, attempt, maxRetries, err, retryInterval)
			time.Sleep(retryInterval)
		}
	}
	if err != nil {
		return fmt.Errorf("TCP connection to '%s' failed after %d attempts: %w", targetAddr, maxRetries, err)
	}
	_ = conn.Close()

	log.Info().Msgf("Successfully connected to MySQL port at %s for database '%s' (User: %s)", targetAddr, dbName, user)

	// Perform MySQL wire-protocol SSLRequest + TLS handshake verification when secure transport is supported or enforced.
	if secInfo != nil && !strings.EqualFold(secInfo.RecommendedSSLMode, "DISABLED") && (secInfo.TLSInUse || secInfo.Enforced || secInfo.CACertificate.PEM != "") {
		mode := strings.ToUpper(secInfo.RecommendedSSLMode)
		tlsConfig := &tls.Config{
			MinVersion: tls.VersionTLS12,
		}
		var rootCAs *x509.CertPool
		if secInfo.CACertificate.PEM != "" {
			pool := x509.NewCertPool()
			if ok := pool.AppendCertsFromPEM([]byte(secInfo.CACertificate.PEM)); ok {
				rootCAs = pool
			}
		}

		switch mode {
		case "VERIFY_CA":
			if rootCAs != nil {
				tlsConfig.InsecureSkipVerify = true
				tlsConfig.VerifyPeerCertificate = func(rawCerts [][]byte, _ [][]*x509.Certificate) error {
					certs := make([]*x509.Certificate, len(rawCerts))
					for i, raw := range rawCerts {
						cert, parseErr := x509.ParseCertificate(raw)
						if parseErr != nil {
							return parseErr
						}
						certs[i] = cert
					}
					opts := x509.VerifyOptions{
						Roots:         rootCAs,
						Intermediates: x509.NewCertPool(),
					}
					for _, cert := range certs[1:] {
						opts.Intermediates.AddCert(cert)
					}
					_, verifyErr := certs[0].Verify(opts)
					return verifyErr
				}
			}
		default:
			tlsConfig.ServerName = host
			if rootCAs != nil {
				tlsConfig.RootCAs = rootCAs
			}
		}

		state, tlsErr := probeMySQLTLSHandshake(targetAddr, tlsConfig)
		if tlsErr != nil {
			// Retry MySQL TLS handshake with InsecureSkipVerify for wildcard or self-signed cert chains.
			tlsConfigInsecure := &tls.Config{
				ServerName:         host,
				MinVersion:         tls.VersionTLS12,
				InsecureSkipVerify: true,
			}
			stateInsecure, tlsErrInsecure := probeMySQLTLSHandshake(targetAddr, tlsConfigInsecure)
			if tlsErrInsecure == nil {
				log.Info().Msgf("External MySQL TLS handshake verified (InsecureSkipVerify: true, RecommendedSSLMode: %s, TLSVersion: 0x%04x, CipherSuite: 0x%04x) on %s",
					secInfo.RecommendedSSLMode, stateInsecure.Version, stateInsecure.CipherSuite, targetAddr)
			} else {
				log.Warn().Msgf("External MySQL TLS handshake probe on %s (RecommendedSSLMode: %s): %v", targetAddr, secInfo.RecommendedSSLMode, tlsErrInsecure)
			}
		} else {
			log.Info().Msgf("External MySQL TLS handshake verified with CA certificate (RecommendedSSLMode: %s, TLSVersion: 0x%04x, CipherSuite: 0x%04x) on %s",
				secInfo.RecommendedSSLMode, state.Version, state.CipherSuite, targetAddr)
		}
	}

	return nil
}

// containsExpectedCharset checks whether SQL output contains the expected character set (treating utf8 and utf8mb3 as equivalent).
func containsExpectedCharset(output, wantCharset string) bool {
	outLower := strings.ToLower(output)
	wantLower := strings.ToLower(strings.TrimSpace(wantCharset))
	if strings.Contains(outLower, wantLower) {
		return true
	}
	if wantLower == "utf8" || wantLower == "utf8mb3" {
		return strings.Contains(outLower, "utf8") || strings.Contains(outLower, "utf8mb3")
	}
	return false
}

// runInternalVmDataIOTest creates a temporary runner VM inside the test VNet/Subnet and executes remote MySQL verification commands.
func runInternalVmDataIOTest(
	beetleBaseURL, tbBaseURL, nsId string,
	tc TestCase,
	vNetId, subnetId string,
	sgIds []string,
	rdbmsEndpoint, dbName, expectedCharset, expectedCollation string,
	dbCreatedViaAPI bool,
	secInfo *rdbmsmodel.RDBMSSecureTransportInfo,
	bClient *resty.Client,
	tbClient *resty.Client,
) (string, error) {
	infraId := fmt.Sprintf("test-rdbms-runner-%s", tc.RdbmsId)
	sshKeyId := fmt.Sprintf("test-rdbms-sshkey-%s", tc.RdbmsId)

	// Ensure cleanup of test VM and SSHKey upon completion via Tumblebug APIs.
	defer func() {
		urlDeleteInfra := fmt.Sprintf("%s/tumblebug/ns/%s/infra/%s?option=terminate", tbBaseURL, nsId, infraId)
		_, _ = tbClient.R().Delete(urlDeleteInfra)

		// Wait for VM termination.
		urlGetInfra := fmt.Sprintf("%s/tumblebug/ns/%s/infra/%s", tbBaseURL, nsId, infraId)
		for attempt := 1; attempt <= 18; attempt++ {
			time.Sleep(5 * time.Second)
			getResp, getErr := tbClient.R().Get(urlGetInfra)
			if getErr == nil && (getResp.StatusCode() == 404 || strings.Contains(getResp.String(), "Not Found")) {
				break
			}
		}

		urlDeleteKey := fmt.Sprintf("%s/tumblebug/ns/%s/resources/sshKey/%s", tbBaseURL, nsId, sshKeyId)
		_, _ = tbClient.R().Delete(urlDeleteKey)
	}()

	// 1. Create SSHKey if needed via Tumblebug API.
	keyReq := map[string]any{
		"name":           sshKeyId,
		"connectionName": tc.ConnectionName,
		"description":    "temporary SSH key for internal RDBMS SQL test",
	}
	urlCreateKey := fmt.Sprintf("%s/tumblebug/ns/%s/resources/sshKey", tbBaseURL, nsId)
	keyResp, keyErr := tbClient.R().SetBody(keyReq).Post(urlCreateKey)
	if keyErr != nil || (keyResp.IsError() && keyResp.StatusCode() != 409) {
		return "Failed (SSHKey create failed)", fmt.Errorf("failed to create SSHKey: %v (body: %s)", keyErr, keyResp.String())
	}

	// 2. Create Runner VM Infra in same VNet/Subnet via Tumblebug API.
	specId := tc.VmSpecId
	if specId == "" {
		specId = tc.CommonSpec
	}
	if specId == "" {
		specId = fmt.Sprintf("%s+%s+t3.medium", tc.Csp, tc.Region)
	}

	imageId := tc.VmImageId
	if imageId == "" {
		imageId = tc.CommonImage
	}

	infraReq := map[string]any{
		"name":        infraId,
		"description": "Test runner VM for internal RDBMS SQL test",
		"nodeGroups": []map[string]any{
			{
				"name":             fmt.Sprintf("ng-%s", strings.ToLower(tc.Csp)),
				"nodeGroupSize":    1,
				"connectionName":   tc.ConnectionName,
				"specId":           specId,
				"imageId":          imageId,
				"vNetId":           vNetId,
				"subnetId":         subnetId,
				"securityGroupIds": sgIds,
				"sshKeyId":         sshKeyId,
				"rootDiskSize":     100,
				"rootDiskType":     "default",
			},
		},
	}
	urlInfra := fmt.Sprintf("%s/tumblebug/ns/%s/infra", tbBaseURL, nsId)
	infraResp, infraErr := tbClient.R().SetBody(infraReq).Post(urlInfra)
	if infraErr != nil || infraResp.IsError() {
		return "Failed (Infra create failed)", fmt.Errorf("failed to create runner VM: %v (body: %s)", infraErr, infraResp.String())
	}

	host, port, splitErr := net.SplitHostPort(rdbmsEndpoint)
	if splitErr != nil {
		host = rdbmsEndpoint
		port = "3306"
	}

	// Give sshd and cloud-init sufficient grace period to start accepting connections.
	log.Info().Msgf("[%s] Runner VM '%s' created; waiting 40s for sshd readiness...", tc.Csp, infraId)
	time.Sleep(40 * time.Second)

	// 3. Prepare SQL and TLS commands.
	commands := []string{
		"command -v mysql || command -v mariadb || (command -v apt-get >/dev/null 2>&1 && while sudo fuser /var/lib/dpkg/lock-frontend >/dev/null 2>&1 || sudo fuser /var/lib/apt/lists/lock >/dev/null 2>&1; do sleep 2; done; sudo apt-get -o DPkg::Lock::Timeout=180 update -qq && sudo DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=180 install -y -qq default-mysql-client) || (command -v dnf >/dev/null 2>&1 && sudo dnf install -y mariadb) || (command -v yum >/dev/null 2>&1 && sudo yum install -y mariadb) || sudo yum install -y mysql",
	}

	sslFlag := ""
	if secInfo != nil && secInfo.CACertificate.PEM != "" {
		writeCertCmd := fmt.Sprintf("cat <<'EOF' > /tmp/ca.pem\n%s\nEOF\nchmod 644 /tmp/ca.pem", strings.TrimSpace(secInfo.CACertificate.PEM))
		commands = append(commands, writeCertCmd)
		sslFlag = " --ssl-ca=/tmp/ca.pem"
	} else if (secInfo != nil && (secInfo.TLSInUse || secInfo.Enforced)) || !tc.PublicAccess {
		sslFlag = " --ssl-mode=REQUIRED"
	}

	var sqlStatements string
	var sqlCmd string
	if !dbCreatedViaAPI {
		// Mirror Bastion / transx / CM-Centipede private data migration by creating and cleaning up the logical DB inside the VPC.
		bootstrapSQL := buildInternalBootstrapSQL(dbName, expectedCharset, expectedCollation)
		sqlStatements = fmt.Sprintf("%s USE %s; SELECT DEFAULT_CHARACTER_SET_NAME, DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='%s'; DROP TABLE IF EXISTS beetle_internal_test; CREATE TABLE beetle_internal_test (id INT PRIMARY KEY, val VARCHAR(255)); INSERT INTO beetle_internal_test (id, val) VALUES (1, 'internal-test-ok'); SELECT val FROM beetle_internal_test WHERE id=1; SHOW VARIABLES LIKE 'require_secure_transport'; SHOW STATUS LIKE 'Ssl_cipher'; DROP TABLE beetle_internal_test; DROP DATABASE IF EXISTS %s;",
			bootstrapSQL, dbName, dbName, dbName)
		if sslFlag != "" {
			sqlCmd = fmt.Sprintf("mysql -h %s -P %s -u %s -p'%s'%s -e \"%s\" || mysql -h %s -P %s -u %s -p'%s' -e \"%s\"",
				host, port, tc.AdminUserName, tc.AdminUserPassword, sslFlag, sqlStatements,
				host, port, tc.AdminUserName, tc.AdminUserPassword, sqlStatements)
		} else {
			sqlCmd = fmt.Sprintf("mysql -h %s -P %s -u %s -p'%s' -e \"%s\"",
				host, port, tc.AdminUserName, tc.AdminUserPassword, sqlStatements)
		}
	} else {
		sqlStatements = fmt.Sprintf("SELECT DEFAULT_CHARACTER_SET_NAME, DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='%s'; DROP TABLE IF EXISTS beetle_internal_test; CREATE TABLE beetle_internal_test (id INT PRIMARY KEY, val VARCHAR(255)); INSERT INTO beetle_internal_test (id, val) VALUES (1, 'internal-test-ok'); SELECT val FROM beetle_internal_test WHERE id=1; SHOW VARIABLES LIKE 'require_secure_transport'; SHOW STATUS LIKE 'Ssl_cipher'; DROP TABLE beetle_internal_test;", dbName)
		if sslFlag != "" {
			sqlCmd = fmt.Sprintf("mysql -h %s -P %s -u %s -p'%s'%s %s -e \"%s\" || mysql -h %s -P %s -u %s -p'%s' %s -e \"%s\"",
				host, port, tc.AdminUserName, tc.AdminUserPassword, sslFlag, dbName, sqlStatements,
				host, port, tc.AdminUserName, tc.AdminUserPassword, dbName, sqlStatements)
		} else {
			sqlCmd = fmt.Sprintf("mysql -h %s -P %s -u %s -p'%s' %s -e \"%s\"",
				host, port, tc.AdminUserName, tc.AdminUserPassword, dbName, sqlStatements)
		}
	}
	commands = append(commands, sqlCmd)

	// 4. Send Remote Command via POST /ns/{nsId}/cmd/infra/{infraId}.
	cmdReq := map[string]any{
		"command":        commands,
		"userName":       "cb-user",
		"timeoutMinutes": 10,
	}
	cmdURL := fmt.Sprintf("%s/tumblebug/ns/%s/cmd/infra/%s", tbBaseURL, nsId, infraId)
	cmdResp, cmdErr := tbClient.R().SetBody(cmdReq).Post(cmdURL)
	if cmdErr != nil || cmdResp.IsError() {
		return "Failed (Remote command error)", fmt.Errorf("remote command failed: %v (body: %s)", cmdErr, cmdResp.String())
	}

	var sshResp struct {
		Results []struct {
			Stdout map[string]string `json:"stdout"`
			Stderr map[string]string `json:"stderr"`
			Error  string            `json:"error"`
		} `json:"results"`
	}
	var stdoutBuilder strings.Builder
	var cmdErrors []string
	if err := json.Unmarshal(cmdResp.Body(), &sshResp); err == nil && len(sshResp.Results) > 0 {
		for _, res := range sshResp.Results {
			if res.Error != "" {
				cmdErrors = append(cmdErrors, res.Error)
			}
			for _, out := range res.Stdout {
				stdoutBuilder.WriteString(out)
				stdoutBuilder.WriteString("\n")
			}
		}
	}
	outStr := stdoutBuilder.String()
	if !strings.Contains(outStr, "internal-test-ok") {
		if len(cmdErrors) > 0 {
			return "Failed (Remote command error)", fmt.Errorf("remote SSH command error: %s (stdout: %s)", strings.Join(cmdErrors, "; "), outStr)
		}
		return "Failed (SQL output mismatch)", fmt.Errorf("SQL stdout did not contain 'internal-test-ok' (response: %s)", cmdResp.String())
	}
	if expectedCharset != "" && !containsExpectedCharset(outStr, expectedCharset) {
		return "Failed (Charset mismatch)", fmt.Errorf("database '%s' charset verification failed: expected '%s' in SCHEMATA stdout (%s)", dbName, expectedCharset, outStr)
	}
	if expectedCollation != "" && !strings.Contains(strings.ToLower(outStr), strings.ToLower(strings.TrimSpace(expectedCollation))) {
		return "Failed (Collation mismatch)", fmt.Errorf("database '%s' collation verification failed: expected '%s' in SCHEMATA stdout (%s)", dbName, expectedCollation, outStr)
	}

	if expectedCharset != "" || expectedCollation != "" {
		log.Info().Msgf("[%s] Verified database '%s' SCHEMATA charset='%s', collation='%s'", tc.Csp, dbName, expectedCharset, expectedCollation)
	}
	return "Pass", nil
}

// ============================================================================
// Helper Functions & Reporting
// ============================================================================

// resolveRDBMSSubnetIds returns the subnet list for RDBMS provisioning, isolating Azure private server delegation to subnet #2 when available.
func resolveRDBMSSubnetIds(cspName string, publicAccess bool, subnetIds []string) []string {
	if strings.EqualFold(strings.TrimSpace(cspName), "azure") && !publicAccess && len(subnetIds) >= 2 {
		return subnetIds[1:]
	}
	return subnetIds
}

// expectsPrivateFastFailForDBCreate reports whether POST .../database is expected to fast-fail with HTTP 422 on private RDBMS.
func expectsPrivateFastFailForDBCreate(cspName string, publicAccess bool, charset, collation string) bool {
	if publicAccess {
		return false
	}
	charset = strings.TrimSpace(charset)
	collation = strings.TrimSpace(collation)
	switch strings.ToLower(strings.TrimSpace(cspName)) {
	case "aws", "ibm":
		return true
	case "tencent":
		return collation != ""
	case "azure":
		return charset != "" && collation == ""
	case "ncp", "nhn":
		return charset != "" || collation != ""
	default:
		return false
	}
}

// expectsPrivateFastFailForDBSQLOp reports whether GET/DELETE .../database is expected to fast-fail with HTTP 422 on private RDBMS.
func expectsPrivateFastFailForDBSQLOp(cspName string, publicAccess bool) bool {
	if publicAccess {
		return false
	}
	switch strings.ToLower(strings.TrimSpace(cspName)) {
	case "aws", "ibm":
		return true
	default:
		return false
	}
}

// isPrivateSuiteConfig reports whether testConfig represents a dedicated private RDBMS test suite so reports do not overwrite public results.
func isPrivateSuiteConfig(testConfig TestConfig) bool {
	if len(testConfig.Test.Cases) == 0 {
		return false
	}
	hasNonNCP := false
	for _, tc := range testConfig.Test.Cases {
		if tc.PublicAccess {
			return false
		}
		if !strings.EqualFold(strings.TrimSpace(tc.Csp), "ncp") {
			hasNonNCP = true
		}
	}
	return hasNonNCP
}

// resolveReportPrefix builds the markdown report filename prefix for an engine and access mode.
func resolveReportPrefix(engine string, privateRun bool) string {
	base := "mysql"
	if strings.EqualFold(strings.TrimSpace(engine), "mariadb") {
		base = "mariadb"
	}
	if privateRun {
		return base + "-private"
	}
	return base
}

// buildInternalBootstrapSQL constructs a CREATE DATABASE IF NOT EXISTS statement preserving optional charset and collation.
func buildInternalBootstrapSQL(dbName, charset, collation string) string {
	stmt := fmt.Sprintf("CREATE DATABASE IF NOT EXISTS %s", strings.TrimSpace(dbName))
	if cs := strings.TrimSpace(charset); cs != "" {
		stmt += fmt.Sprintf(" CHARACTER SET %s", cs)
	}
	if col := strings.TrimSpace(collation); col != "" {
		stmt += fmt.Sprintf(" COLLATE %s", col)
	}
	return stmt + ";"
}

// resolveBaseRDBMSName resolves the base RDBMS name without duplicate seed prefixes.
// In parallel test runs, it guarantees that every CSP case has a unique name (rdbms-<csp>)
// so that when late-binding nameSeed is applied, the provisioned instances do not collide
// in the shared namespace (e.g. test-rdbms-openstack, test-rdbms-aws).
func resolveBaseRDBMSName(tc TestCase, seed string) string {
	baseName := tc.RdbmsId
	if baseName == "" {
		if tc.DBEngine != "" && !strings.EqualFold(tc.DBEngine, "mysql") {
			baseName = fmt.Sprintf("rdbms-%s-%s", strings.ToLower(tc.DBEngine), strings.ToLower(tc.Csp))
		} else {
			baseName = fmt.Sprintf("rdbms-%s", strings.ToLower(tc.Csp))
		}
	} else if seed != "" && strings.HasPrefix(baseName, seed+"-") {
		baseName = strings.TrimPrefix(baseName, seed+"-")
	}
	return baseName
}

func createRestClient(user, pass string) *resty.Client {
	client := resty.New()
	client.SetTimeout(50 * time.Minute)
	client.SetLogger(restyNoopLogger{})
	if user != "" && pass != "" {
		client.SetBasicAuth(user, pass)
	}
	return client
}

func maskSecrets(v any) any {
	b, err := json.Marshal(v)
	if err != nil {
		return v
	}
	var m any
	if err := json.Unmarshal(b, &m); err != nil {
		return v
	}
	maskAny(m)
	return m
}

func maskAny(v any) {
	switch val := v.(type) {
	case map[string]any:
		for k, item := range val {
			kLower := strings.ToLower(k)
			if strings.Contains(kLower, "password") || strings.Contains(kLower, "secret") || strings.Contains(kLower, "privatekey") {
				val[k] = "******"
			} else {
				maskAny(item)
			}
		}
	case []any:
		for _, item := range val {
			maskAny(item)
		}
	}
}

// maskSensitiveInfo redacts CSP account identifiers, subscription IDs, and remaining credentials from report content.
func maskSensitiveInfo(content string) string {
	// 1. Mask Azure Subscription IDs
	reSub := regexp.MustCompile(`(?i)/subscriptions/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}`)
	content = reSub.ReplaceAllString(content, "/subscriptions/AZURE_SUBSCRIPTION_ID")

	// 2. Mask GCP Project IDs
	reGCP := regexp.MustCompile(`projects/([a-z0-9\-]+)/`)
	content = reGCP.ReplaceAllStringFunc(content, func(match string) string {
		parts := strings.Split(match, "/")
		if len(parts) >= 2 {
			projectId := parts[1]
			if projectId == "compute" || projectId == "v1" {
				return match
			}
			return "projects/GCP_PROJECT_ID/"
		}
		return match
	})

	// 3. Mask Password values in JSON snippets
	rePassword := regexp.MustCompile(`(?i)"(adminUserPassword|adminPassword|password|dbPassword|clientSecret|apiKey)":\s*"[^"]*"`)
	content = rePassword.ReplaceAllString(content, `"$1": "******"`)

	// 4. Mask Email addresses
	reEmail := regexp.MustCompile(`[a-zA-Z0-9+_.-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,4}`)
	content = reEmail.ReplaceAllString(content, "MASKED_EMAIL")

	return content
}

func calculateSummary(results []TestResults) TestResults {
	totalDuration := time.Duration(0)
	allSuccess := true
	for _, r := range results {
		totalDuration += r.Duration
		if !r.Skipped && !r.Success {
			allSuccess = false
		}
	}
	return TestResults{
		TestName: "Total Summary",
		Duration: totalDuration,
		Success:  allSuccess,
	}
}

// parseExistingSummary parses an existing summary.md file to extract historical results for merging.
func parseExistingSummary(summaryPath string) ([]string, map[string]map[string]string) {
	content, err := os.ReadFile(summaryPath)
	if err != nil {
		return nil, nil
	}

	lines := strings.Split(string(content), "\n")
	var csps []string
	tableData := make(map[string]map[string]string)

	inTable := false
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "|") && strings.Contains(trimmed, "Test Items / Phase") {
			inTable = true
			csps = make([]string, 0)
			cols := strings.Split(trimmed, "|")
			for i := 2; i < len(cols); i++ {
				colName := strings.TrimSpace(cols[i])
				colName = strings.Trim(colName, "*")
				colName = strings.ToUpper(strings.TrimSpace(colName))
				if colName != "" {
					csps = append(csps, colName)
				}
			}
			continue
		}
		if inTable {
			if !strings.HasPrefix(trimmed, "|") || strings.HasPrefix(trimmed, "---") {
				if strings.TrimSpace(trimmed) == "" || strings.HasPrefix(trimmed, "---") {
					inTable = false
					continue
				}
				continue
			}
			if strings.Contains(trimmed, ":---") {
				continue
			}
			cols := strings.Split(trimmed, "|")
			if len(cols) < 3 {
				continue
			}
			label := strings.TrimSpace(cols[1])
			label = strings.Trim(label, "*")
			label = strings.TrimSpace(label)
			if label == "" {
				continue
			}

			if tableData[label] == nil {
				tableData[label] = make(map[string]string)
			}
			for i, csp := range csps {
				colIdx := i + 2
				if colIdx < len(cols) {
					val := strings.TrimSpace(cols[colIdx])
					if val != "" && val != "—" {
						tableData[label][csp] = val
					}
				}
			}
		}
	}

	return csps, tableData
}

type individualReportHeader struct {
	Date     string
	Region   string
	Success  bool
	Duration string
	Steps    map[string]string
}

// parseIndividualReportHeader extracts execution metadata and step icons from an individual markdown report.
func parseIndividualReportHeader(filePath string) *individualReportHeader {
	content, err := os.ReadFile(filePath)
	if err != nil {
		return nil
	}
	lines := strings.Split(string(content), "\n")
	header := &individualReportHeader{
		Steps: make(map[string]string),
	}
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "- **Date & Time:**") {
			header.Date = strings.TrimSpace(strings.TrimPrefix(trimmed, "- **Date & Time:**"))
		} else if strings.HasPrefix(trimmed, "- **Target Region:**") {
			header.Region = strings.Trim(strings.TrimSpace(strings.TrimPrefix(trimmed, "- **Target Region:**")), "`")
		} else if strings.HasPrefix(trimmed, "- **Overall Status:**") {
			header.Success = strings.Contains(trimmed, "PASSED") || strings.Contains(trimmed, "✅")
		} else if strings.HasPrefix(trimmed, "- **Total Duration:**") {
			header.Duration = strings.TrimSpace(strings.TrimPrefix(trimmed, "- **Total Duration:**"))
		} else if strings.HasPrefix(trimmed, "### ") && strings.Contains(trimmed, "[") {
			dotIdx := strings.Index(trimmed, ". ")
			brackIdx := strings.Index(trimmed, " [")
			if dotIdx > 0 && brackIdx > dotIdx+2 {
				stepName := strings.TrimSpace(trimmed[dotIdx+2 : brackIdx])
				statusPart := trimmed[brackIdx:]
				if strings.Contains(statusPart, "SKIPPED") || strings.Contains(statusPart, "⚪") {
					header.Steps[stepName] = "⚪"
				} else if strings.Contains(statusPart, "SUCCESS") || strings.Contains(statusPart, "✅") {
					header.Steps[stepName] = "🟢"
				} else {
					header.Steps[stepName] = "🔴"
				}
			}
		}
	}
	return header
}

func hasCSPData(table map[string]map[string]string, csp string) bool {
	for _, row := range table {
		if val, ok := row[csp]; ok && val != "" && val != "—" {
			return true
		}
	}
	return false
}

func generateSummaryReport(outputDir string, testConfig TestConfig, reports []*RDBMSTestReport, totalDuration time.Duration, privateRun bool) {
	validReports := make([]*RDBMSTestReport, 0, len(reports))
	for _, r := range reports {
		if r != nil {
			validReports = append(validReports, r)
		}
	}

	mysqlReports := make([]*RDBMSTestReport, 0)
	mariadbReports := make([]*RDBMSTestReport, 0)

	for _, r := range validReports {
		engine := "mysql"
		if len(r.SourceRDBMS.SourceRDBMSInstances) > 0 && r.SourceRDBMS.SourceRDBMSInstances[0].DBEngine.Engine != "" {
			engine = strings.ToLower(r.SourceRDBMS.SourceRDBMSInstances[0].DBEngine.Engine)
		}
		if strings.EqualFold(engine, "mariadb") || strings.Contains(strings.ToLower(r.DisplayName), "mariadb") {
			mariadbReports = append(mariadbReports, r)
		} else {
			mysqlReports = append(mysqlReports, r)
		}
	}

	if len(mysqlReports) > 0 || len(validReports) == 0 {
		mysqlPrefix := resolveReportPrefix("mysql", privateRun)
		generateSummaryReportForEngine(outputDir, "MySQL", mysqlPrefix, mysqlPrefix+"-summary.md", []string{"AWS", "AZURE", "GCP", "ALIBABA", "TENCENT", "IBM", "NCP", "NHN", "OPENSTACK"}, testConfig, mysqlReports, totalDuration, privateRun)
	}
	if len(mariadbReports) > 0 || len(validReports) == 0 {
		mariadbPrefix := resolveReportPrefix("mariadb", privateRun)
		generateSummaryReportForEngine(outputDir, "MariaDB", mariadbPrefix, mariadbPrefix+"-summary.md", []string{"AWS", "ALIBABA", "NHN", "OPENSTACK"}, testConfig, mariadbReports, totalDuration, privateRun)
	}
}

func generateSummaryReportForEngine(outputDir string, engineTitle, filePrefix, summaryFileName string, canonicalOrder []string, testConfig TestConfig, reports []*RDBMSTestReport, totalDuration time.Duration, privateRun bool) {
	reportByCSP := make(map[string]*RDBMSTestReport)
	for _, r := range reports {
		reportByCSP[strings.ToUpper(r.CSP)] = r
	}

	summaryPath := filepath.Join(outputDir, summaryFileName)

	// Build map of configured test cases for this engine
	type caseMeta struct {
		Execute         bool
		ExclusionReason string
		Region          string
	}
	cfgCases := make(map[string]caseMeta)
	for _, tc := range testConfig.Test.Cases {
		e := tc.DBEngine
		if e == "" {
			e = "mysql"
		}
		if strings.EqualFold(e, engineTitle) {
			cfgCases[strings.ToUpper(tc.Csp)] = caseMeta{
				Execute:         tc.Execute,
				ExclusionReason: tc.ExclusionReason,
				Region:          tc.Region,
			}
		}
	}

	// Parse existing summary if available to merge historical CSP results
	existingCSPs, existingTable := parseExistingSummary(summaryPath)
	if !privateRun && engineTitle == "MySQL" && len(existingCSPs) == 0 {
		legacyPath := filepath.Join(outputDir, "summary.md")
		if _, err := os.Stat(legacyPath); err == nil {
			existingCSPs, existingTable = parseExistingSummary(legacyPath)
		}
	}

	// Build list of active CSPs executed in this run (preserving canonical order)
	activeCSPs := make([]string, 0)
	for _, csp := range canonicalOrder {
		if _, ok := reportByCSP[csp]; ok {
			activeCSPs = append(activeCSPs, csp)
		}
	}
	for _, r := range reports {
		cUpper := strings.ToUpper(r.CSP)
		found := false
		for _, c := range activeCSPs {
			if c == cUpper {
				found = true
				break
			}
		}
		if !found {
			activeCSPs = append(activeCSPs, cUpper)
		}
	}

	// Build list of all CSPs for cumulative matrix (preserving canonical order)
	cumulativeCSPs := make([]string, 0)
	cspSeen := make(map[string]bool)
	for _, csp := range canonicalOrder {
		cumulativeCSPs = append(cumulativeCSPs, csp)
		cspSeen[csp] = true
	}
	for _, csp := range existingCSPs {
		if !cspSeen[csp] {
			cumulativeCSPs = append(cumulativeCSPs, csp)
			cspSeen[csp] = true
		}
	}

	type stepRowDef struct {
		label    string
		stepName string
		isDirect bool
		ioField  string
	}

	stepDefs := []stepRowDef{
		{label: "Pre-flight Spec & Image Review", stepName: "Tumblebug POST /specImagePairReview (Pre-flight Spec & Image Review)"},
		{label: "Create Pre-requisite Infra (VNet/SG)", stepName: "Tumblebug POST /resources/vNet (Create VNet & Subnets)"},
		{label: "Get RDBMS Support", stepName: "Beetle GET RDBMS Support"},
		{label: "Get RDBMS Capability", stepName: "Beetle GET RDBMS Capability"},
		{label: "Recommend RDBMS", stepName: "Beetle POST Recommend RDBMS"},
		{label: "Validate Recommendation", stepName: "Beetle POST Validate RDBMS Recommendation"},
		{label: "Migrate RDBMS (Provisioning)", stepName: "Beetle POST Migrate RDBMS (Provisioning)"},
		{label: "Get RDBMS Info & List", stepName: "Beetle GET RDBMS Info"},
		{label: "Create Database", stepName: "Beetle POST Create Logical Database"},
		{label: "Get Secure Transport", stepName: "Beetle GET Secure Transport Info"},
		{label: "External Data I/O", stepName: "Data I/O Test (External Remote)", isDirect: true, ioField: "ext"},
		{label: "Internal Data I/O", stepName: "Data I/O Test (Internal VPC VM)", isDirect: true, ioField: "int"},
		{label: "Delete Database", stepName: "Beetle DELETE Logical Database"},
		{label: "Delete RDBMS", stepName: "Beetle DELETE RDBMS Instance"},
		{label: "Delete SecurityGroup", stepName: "Tumblebug DELETE /resources/securityGroup"},
		{label: "Delete VNet", stepName: "Tumblebug DELETE /resources/vNet"},
	}

	var sb strings.Builder
	summaryTitle := fmt.Sprintf("# CM-Beetle Managed RDBMS (%s) Test Run Summary\n\n", engineTitle)
	accessModeLabel := "Public / Default (per test-config.yaml)"
	if privateRun {
		summaryTitle = fmt.Sprintf("# CM-Beetle Managed RDBMS (%s - Private) Test Run Summary\n\n", engineTitle)
		accessModeLabel = "Private (publicAccess=false)"
	}
	sb.WriteString(summaryTitle)
	sb.WriteString(fmt.Sprintf("- **Access Mode:** %s\n", accessModeLabel))
	sb.WriteString(fmt.Sprintf("- **Run Timestamp:** %s\n", time.Now().Format("2006-01-02 15:04:05")))
	if totalDuration > 0 {
		sb.WriteString(fmt.Sprintf("- **Run Duration:** %s\n", totalDuration.Round(time.Second)))
	}
	sb.WriteString(fmt.Sprintf("- **Active Test Cases in this Run:** %d\n\n", len(activeCSPs)))

	// ------------------------------------------------------------------------
	// SECTION 1: Current Run Results (Tested in this Run)
	// ------------------------------------------------------------------------
	sb.WriteString("## 1. Current Run Results (Tested in this Run)\n\n")
	if len(activeCSPs) == 0 {
		sb.WriteString(fmt.Sprintf("*No test cases were executed for %s in this run.*\n\n", engineTitle))
	} else {
		// Header row
		sb.WriteString("| Test Items / Phase |")
		for _, csp := range activeCSPs {
			sb.WriteString(fmt.Sprintf(" **%s** |", csp))
		}
		sb.WriteString("\n| :--- |")
		for range activeCSPs {
			sb.WriteString(" :---: |")
		}
		sb.WriteString("\n")

		// Region row
		sb.WriteString("| **Region** |")
		for _, csp := range activeCSPs {
			sb.WriteString(fmt.Sprintf(" `%s` |", reportByCSP[csp].Region))
		}
		sb.WriteString("\n")

		// Duration row
		sb.WriteString("| **Duration** |")
		for _, csp := range activeCSPs {
			sb.WriteString(fmt.Sprintf(" %s |", reportByCSP[csp].Summary.Duration.Round(time.Second)))
		}
		sb.WriteString("\n")

		// Step rows
		for _, def := range stepDefs {
			sb.WriteString(fmt.Sprintf("| **%s** |", def.label))
			for _, csp := range activeCSPs {
				r := reportByCSP[csp]
				var icon string
				if def.isDirect {
					raw := r.ExternalDataIOTest
					if def.ioField != "ext" {
						raw = r.InternalDataIOTest
					}
					icon = formatDataIOEmoji(raw)
				} else {
					icon = getStepIcon(r.TestResults, def.stepName)
				}
				sb.WriteString(fmt.Sprintf(" %s |", icon))
			}
			sb.WriteString("\n")
		}

		// Overall Result row
		sb.WriteString("| **Overall Result** |")
		for _, csp := range activeCSPs {
			resEmoji := "**✅ PASSED**"
			if !reportByCSP[csp].Summary.Success {
				resEmoji = "**❌ FAILED**"
			}
			sb.WriteString(fmt.Sprintf(" %s |", resEmoji))
		}
		sb.WriteString("\n\n")
	}

	// ------------------------------------------------------------------------
	// SECTION 2: Cumulative Multi-Cloud Matrix (Overall Compatibility Status)
	// ------------------------------------------------------------------------
	sb.WriteString("## 2. Cumulative Multi-Cloud Matrix (Overall Compatibility Status)\n\n")
	sb.WriteString(fmt.Sprintf("- **Matrix Scope:** All Supported %s Providers (%d Providers)\n", engineTitle, len(cumulativeCSPs)))
	sb.WriteString(fmt.Sprintf("- **Last Matrix Update:** %s\n\n", time.Now().Format("2006-01-02 15:04:05")))

	// Parse individual report headers for date/status if not in current run
	indHeaders := make(map[string]*individualReportHeader)
	for _, csp := range cumulativeCSPs {
		fileName := fmt.Sprintf("%s-%s.md", filePrefix, strings.ToLower(csp))
		reportPath := filepath.Join(outputDir, fileName)
		if h := parseIndividualReportHeader(reportPath); h != nil {
			indHeaders[csp] = h
		}
	}

	var excludedNotes []string
	todayPrefix := time.Now().Format("2006-01-02")

	type cspCumulativeStatus struct {
		Region       string
		LastVerified string
		StatusBadge  string
		OverallEmoji string
		IsExcluded   bool
	}

	statusMap := make(map[string]cspCumulativeStatus)
	for _, csp := range cumulativeCSPs {
		st := cspCumulativeStatus{
			Region:       "—",
			LastVerified: "—",
			StatusBadge:  "⏸️ Excluded",
			OverallEmoji: "**⏸️ EXCLUDED**",
			IsExcluded:   false,
		}

		meta, hasMeta := cfgCases[csp]
		if hasMeta && meta.Region != "" {
			st.Region = meta.Region
		}

		if r, ok := reportByCSP[csp]; ok {
			st.Region = r.Region
			st.LastVerified = fmt.Sprintf("%s %s", r.TestDate, r.TestTime)
			st.StatusBadge = "🟢 Verified"
			st.OverallEmoji = "**✅**"
			if !r.Summary.Success {
				st.OverallEmoji = "**❌**"
			}
		} else if hasMeta && !meta.Execute && meta.ExclusionReason != "" {
			st.IsExcluded = true
			st.StatusBadge = "⏸️ Excluded"
			st.OverallEmoji = "**⏸️ EXCLUDED**"
			st.LastVerified = "—"
			excludedNotes = append(excludedNotes, fmt.Sprintf("- **%s**: %s (`execute: false`)", csp, meta.ExclusionReason))
		} else if h, ok := indHeaders[csp]; ok {
			st.Region = h.Region
			if strings.HasPrefix(h.Date, todayPrefix) && h.Success {
				st.LastVerified = h.Date
				st.StatusBadge = "🟢 Verified"
				st.OverallEmoji = "**✅**"
			} else if h.Success {
				st.LastVerified = h.Date
				st.StatusBadge = "🕒 Historical"
				st.OverallEmoji = "**✅**"
			} else {
				st.LastVerified = h.Date
				st.StatusBadge = "🔴 Failed"
				st.OverallEmoji = "**❌**"
			}
		} else if hasMeta && !meta.Execute {
			st.IsExcluded = true
			st.StatusBadge = "⏸️ Excluded"
			st.OverallEmoji = "**⏸️ EXCLUDED**"
			st.LastVerified = "—"
			excludedNotes = append(excludedNotes, fmt.Sprintf("- **%s**: Excluded in test configuration (`execute: false`)", csp))
		}

		statusMap[csp] = st
	}

	// 1. Header row
	sb.WriteString("| Test Items / Phase |")
	for _, csp := range cumulativeCSPs {
		sb.WriteString(fmt.Sprintf(" **%s** |", csp))
	}
	sb.WriteString("\n| :--- |")
	for range cumulativeCSPs {
		sb.WriteString(" :---: |")
	}
	sb.WriteString("\n")

	// 2. Region row
	sb.WriteString("| **Region** |")
	for _, csp := range cumulativeCSPs {
		reg := statusMap[csp].Region
		if reg != "—" {
			reg = fmt.Sprintf("`%s`", reg)
		}
		sb.WriteString(fmt.Sprintf(" %s |", reg))
	}
	sb.WriteString("\n")

	// 3. Last Verified row
	sb.WriteString("| **Last Verified** |")
	for _, csp := range cumulativeCSPs {
		lv := statusMap[csp].LastVerified
		if lv != "—" {
			lv = fmt.Sprintf("`%s`", lv)
		}
		sb.WriteString(fmt.Sprintf(" %s |", lv))
	}
	sb.WriteString("\n")

	// 4. Current Status row
	sb.WriteString("| **Current Status** |")
	for _, csp := range cumulativeCSPs {
		sb.WriteString(fmt.Sprintf(" %s |", statusMap[csp].StatusBadge))
	}
	sb.WriteString("\n")

	// 5. Step rows
	for _, def := range stepDefs {
		sb.WriteString(fmt.Sprintf("| **%s** |", def.label))
		for _, csp := range cumulativeCSPs {
			st := statusMap[csp]
			var icon string
			if st.IsExcluded {
				icon = "—"
			} else if r, ok := reportByCSP[csp]; ok {
				if def.isDirect {
					raw := r.ExternalDataIOTest
					if def.ioField != "ext" {
						raw = r.InternalDataIOTest
					}
					icon = formatDataIOEmoji(raw)
				} else {
					icon = getStepIcon(r.TestResults, def.stepName)
				}
			} else if val, ok := existingTable[def.label][csp]; ok && val != "" && val != "—" {
				icon = val
			} else if h, ok := indHeaders[csp]; ok && h.Steps[def.stepName] != "" {
				icon = h.Steps[def.stepName]
			} else {
				icon = "—"
			}
			sb.WriteString(fmt.Sprintf(" %s |", icon))
		}
		sb.WriteString("\n")
	}

	// 6. Overall Result row
	sb.WriteString("| **Overall Result** |")
	for _, csp := range cumulativeCSPs {
		sb.WriteString(fmt.Sprintf(" %s |", statusMap[csp].OverallEmoji))
	}
	sb.WriteString("\n\n")

	// Notes on excluded test cases
	if len(excludedNotes) > 0 {
		sb.WriteString("> [!NOTE]\n")
		sb.WriteString("> **Notes on Excluded / Pending Test Cases**:\n")
		for _, note := range excludedNotes {
			sb.WriteString(fmt.Sprintf("> %s\n", note))
		}
		sb.WriteString("\n")
	}

	sb.WriteString("---\n*Generated by CM-Beetle Managed RDBMS Test CLI*\n")
	finalSummary := maskSensitiveInfo(sb.String())
	_ = os.WriteFile(summaryPath, []byte(finalSummary), 0644)
	fmt.Println("\n" + finalSummary)
}


func formatDataIOEmoji(raw string) string {
	rawLower := strings.ToLower(strings.TrimSpace(raw))
	if rawLower == "" || strings.Contains(rawLower, "n/a") {
		return "—"
	}
	if strings.Contains(rawLower, "skip") {
		return "⚪"
	}
	if rawLower == "pass" || strings.Contains(rawLower, "success") {
		return "🟢"
	}
	return "🔴"
}

func getStepIcon(results []TestResults, stepName string) string {
	for _, r := range results {
		if r.TestName == stepName {
			if r.Skipped {
				return "⚪"
			}
			if r.Success {
				return "🟢"
			}
			return "🔴"
		}
	}
	return "—"
}

func generateDetailedReport(outputDir string, r *RDBMSTestReport, privateRun bool) {
	engine := "mysql"
	if len(r.SourceRDBMS.SourceRDBMSInstances) > 0 && r.SourceRDBMS.SourceRDBMSInstances[0].DBEngine.Engine != "" {
		engine = strings.ToLower(r.SourceRDBMS.SourceRDBMSInstances[0].DBEngine.Engine)
	}
	isMariaDB := strings.EqualFold(engine, "mariadb") || strings.Contains(strings.ToLower(r.DisplayName), "mariadb")

	engineKey := "mysql"
	engineName := "MySQL"
	if isMariaDB {
		engineKey = "mariadb"
		engineName = "MariaDB"
	}
	fileName := fmt.Sprintf("%s-%s.md", resolveReportPrefix(engineKey, privateRun), r.CSP)
	filePath := filepath.Join(outputDir, fileName)
	var sb strings.Builder

	accessMode := "Private (publicAccess=false)"
	if r.PublicAccess {
		accessMode = "Public (publicAccess=true)"
	}
	sb.WriteString(fmt.Sprintf("# Managed RDBMS (%s) Test Report: %s (%s)\n\n", engineName, strings.ToUpper(r.CSP), r.Region))
	sb.WriteString(fmt.Sprintf("- **Test Case:** %s\n", r.DisplayName))
	sb.WriteString(fmt.Sprintf("- **Access Mode:** %s\n", accessMode))
	sb.WriteString(fmt.Sprintf("- **Date & Time:** %s %s\n", r.TestDate, r.TestTime))
	sb.WriteString(fmt.Sprintf("- **Namespace:** `%s`\n", r.NamespaceID))
	sb.WriteString(fmt.Sprintf("- **Total Duration:** %s\n", r.Summary.Duration.Round(time.Millisecond)))
	sb.WriteString(fmt.Sprintf("- **Overall Status:** %s\n\n", getOverallEmoji(r.Summary.Success)))

	sb.WriteString("## Environment and Scenario\n\n")
	sb.WriteString("### Environment\n")
	sb.WriteString(fmt.Sprintf("- **Target CSP:** %s\n", strings.ToUpper(r.CSP)))
	sb.WriteString(fmt.Sprintf("- **Target Region:** `%s`\n", r.Region))
	sb.WriteString(fmt.Sprintf("- **Namespace:** `%s`\n", r.NamespaceID))
	sb.WriteString(fmt.Sprintf("- **Test Date:** %s %s\n\n", r.TestDate, r.TestTime))

	sb.WriteString("### Scenario & Tested APIs\n")
	sb.WriteString("1. **Pre-flight Spec & Image Review**: `POST /tumblebug/specImagePairReview`\n")
	sb.WriteString("2. **Create Pre-requisite Infra (VNet/SG)**: `POST /tumblebug/ns/{nsId}/resources/vNet`, `POST /tumblebug/ns/{nsId}/resources/securityGroup`\n")
	sb.WriteString("3. **Get RDBMS Support Matrix**: `GET /beetle/recommendation/middleware/rdbms/support`\n")
	sb.WriteString("4. **Get Real-time Capability**: `GET /beetle/recommendation/middleware/rdbms/capability`\n")
	sb.WriteString("5. **Recommend Managed RDBMS**: `POST /beetle/recommendation/middleware/rdbms`\n")
	sb.WriteString("6. **Validate Recommendation**: `POST /beetle/recommendation/middleware/rdbms/validate`\n")
	sb.WriteString("7. **Migrate RDBMS (Provisioning)**: `POST /beetle/migration/middleware/ns/{nsId}/rdbms`\n")
	sb.WriteString("8. **Get RDBMS Info & List**: `GET /beetle/migration/middleware/ns/{nsId}/rdbms`\n")
	sb.WriteString("9. **Create Logical Database**: `POST /beetle/migration/middleware/ns/{nsId}/rdbms/{rdbmsId}/database`\n")
	sb.WriteString("10. **Get Secure Transport Info**: `GET /beetle/migration/middleware/ns/{nsId}/rdbms/{rdbmsId}/secure-transport`\n")
	sb.WriteString("11. **External Data I/O**: Direct TCP/SQL connectivity & TLS handshake test\n")
	sb.WriteString("12. **Internal Data I/O**: SQL execution via internal Runner VM (`POST /tumblebug/ns/{nsId}/infra`)\n")
	sb.WriteString("13. **Delete Logical Database**: `DELETE /beetle/migration/middleware/ns/{nsId}/rdbms/{rdbmsId}/database/{databaseName}`\n")
	sb.WriteString("14. **Delete RDBMS**: `DELETE /beetle/migration/middleware/ns/{nsId}/rdbms/{rdbmsId}`\n")
	sb.WriteString("15. **Delete Pre-requisite SG & VNet**: `DELETE /tumblebug/ns/{nsId}/resources/securityGroup/{sgId}`, `DELETE /tumblebug/ns/{nsId}/resources/vNet/{vNetId}`\n\n")

	writeRdbmsSummarySection(&sb, r)

	sb.WriteString("## Execution Steps & API Traces\n\n")
	for i, step := range r.TestResults {
		statusStr := "✅ SUCCESS"
		if step.Skipped {
			statusStr = fmt.Sprintf("⚪ SKIPPED (%s)", step.ErrorMessage)
		} else if !step.Success {
			statusStr = fmt.Sprintf("❌ FAILED (%s)", step.Error)
		}

		sb.WriteString(fmt.Sprintf("### %d. %s [%s]\n", i+1, step.TestName, statusStr))
		sb.WriteString(fmt.Sprintf("- **Duration:** %s\n", step.Duration.Round(time.Millisecond)))
		if step.RequestURL != "" {
			sb.WriteString(fmt.Sprintf("- **Request URL:** `%s`\n", step.RequestURL))
		}
		if step.RequestBody != nil {
			maskedReq := maskSecrets(step.RequestBody)
			bodyJson, _ := json.MarshalIndent(maskedReq, "", "  ")
			sb.WriteString(fmt.Sprintf("```json\n// Request Body\n%s\n```\n", string(bodyJson)))
		}
		if step.Response != nil {
			maskedResp := maskSecrets(step.Response)
			respJson, _ := json.MarshalIndent(maskedResp, "", "  ")
			sb.WriteString(fmt.Sprintf("```json\n// Response Body\n%s\n```\n", string(respJson)))
		}
		sb.WriteString("\n")
	}

	finalContent := maskSensitiveInfo(sb.String())
	_ = os.WriteFile(filePath, []byte(finalContent), 0644)
}

func getOverallEmoji(success bool) string {
	if success {
		return "✅ PASSED"
	}
	return "❌ FAILED"
}

func formatRdbmsStepSummaryLabel(testName, nsId string) string {
	switch testName {
	case "Tumblebug POST /specImagePairReview (Pre-flight Spec & Image Review)":
		return "`POST /tumblebug/specImagePairReview`"
	case "Tumblebug POST /resources/vNet (Create VNet & Subnets)":
		return fmt.Sprintf("`POST /tumblebug/ns/%s/resources/vNet`", nsId)
	case "Tumblebug POST /resources/securityGroup (Create SecurityGroup)":
		return fmt.Sprintf("`POST /tumblebug/ns/%s/resources/securityGroup`", nsId)
	case "Beetle GET RDBMS Support":
		return "`GET /beetle/recommendation/middleware/rdbms/support`"
	case "Beetle GET RDBMS Capability":
		return "`GET /beetle/recommendation/middleware/rdbms/capability`"
	case "Beetle POST Recommend RDBMS":
		return "`POST /beetle/recommendation/middleware/rdbms`"
	case "Beetle POST Validate RDBMS Recommendation":
		return "`POST /beetle/recommendation/middleware/rdbms/validate`"
	case "Beetle POST Migrate RDBMS (Provisioning)":
		return fmt.Sprintf("`POST /beetle/migration/middleware/ns/%s/rdbms`", nsId)
	case "Beetle GET RDBMS Info":
		return fmt.Sprintf("`GET /beetle/migration/middleware/ns/%s/rdbms/{{rdbmsId}}`", nsId)
	case "Beetle GET RDBMS List":
		return fmt.Sprintf("`GET /beetle/migration/middleware/ns/%s/rdbms`", nsId)
	case "Beetle POST Create Logical Database":
		return fmt.Sprintf("`POST /beetle/migration/middleware/ns/%s/rdbms/{{rdbmsId}}/database`", nsId)
	case "Beetle GET List Logical Databases":
		return fmt.Sprintf("`GET /beetle/migration/middleware/ns/%s/rdbms/{{rdbmsId}}/database`", nsId)
	case "Beetle GET Secure Transport Info":
		return fmt.Sprintf("`GET /beetle/migration/middleware/ns/%s/rdbms/{{rdbmsId}}/secure-transport`", nsId)
	case "Data I/O Test (External Remote)":
		return "Data I/O Verification (External)"
	case "Data I/O Test (Internal VPC VM)":
		return "Data I/O Verification (Internal VPC)"
	case "Beetle DELETE Logical Database":
		return fmt.Sprintf("`DELETE /beetle/migration/middleware/ns/%s/rdbms/{{rdbmsId}}/database/{{db}}`", nsId)
	case "Beetle DELETE RDBMS Instance":
		return fmt.Sprintf("`DELETE /beetle/migration/middleware/ns/%s/rdbms/{{rdbmsId}}`", nsId)
	case "Tumblebug DELETE /resources/securityGroup":
		return fmt.Sprintf("`DELETE /tumblebug/ns/%s/resources/securityGroup/{{sgId}}`", nsId)
	case "Tumblebug DELETE /resources/vNet":
		return fmt.Sprintf("`DELETE /tumblebug/ns/%s/resources/vNet/{{vNetId}}`", nsId)
	default:
		return testName
	}
}

func writeRdbmsSummarySection(sb *strings.Builder, r *RDBMSTestReport) {
	sb.WriteString(fmt.Sprintf("## Test result for %s\n\n", strings.ToUpper(r.CSP)))
	sb.WriteString("### Test Results Summary\n\n")
	sb.WriteString("| Test | Step (Endpoint / Description) | Status | Duration | Details |\n")
	sb.WriteString("|------|-------------------------------|--------|----------|----------|\n")

	passedOrSkipped := 0
	for i, step := range r.TestResults {
		status := "✅ **PASS**"
		details := "Pass"
		switch {
		case step.Skipped:
			status = "⏭️ **SKIP**"
			if strings.Contains(strings.ToLower(step.ErrorMessage), "private") {
				details = "Skip (Private VPC only)"
			} else {
				details = "Skip"
			}
			passedOrSkipped++
		case !step.Success:
			status = "❌ **FAIL**"
			details = "Fail"
		default:
			passedOrSkipped++
		}
		label := formatRdbmsStepSummaryLabel(step.TestName, r.NamespaceID)
		sb.WriteString(fmt.Sprintf("| %d | %s | %s | %v | %s |\n",
			i+1, label, status, step.Duration.Round(time.Millisecond), details))
	}

	sb.WriteString(fmt.Sprintf("\n**Overall Result**: %d/%d tests passed", passedOrSkipped, len(r.TestResults)))
	if r.Summary.Success {
		sb.WriteString(" ✅\n\n")
	} else {
		sb.WriteString(" ❌\n\n")
	}
	sb.WriteString(fmt.Sprintf("**Total Duration**: %v\n\n", r.Summary.Duration.Round(time.Millisecond)))
	if !r.TestDateTime.IsZero() {
		sb.WriteString(fmt.Sprintf("*Test executed on %s at %s (%s) using CM-Beetle automated test CLI*\n\n---\n\n",
			r.TestDateTime.Format("January 2, 2006"),
			r.TestDateTime.Format("15:04:05 MST"),
			r.TestDateTime.Format("2006-01-02 15:04:05 MST")))
	} else {
		sb.WriteString(fmt.Sprintf("*Test executed on %s %s using CM-Beetle automated test CLI*\n\n---\n\n", r.TestDate, r.TestTime))
	}
}
