/*
Copyright 2019 The Cloud-Barista Authors.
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

// Package server is to handle REST API
package server

import (
	"bytes"
	"context"
	"io"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	rest_common "github.com/cloud-barista/cm-beetle/pkg/api/rest/common"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/controller"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/docs"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/middlewares"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/config"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"

	"crypto/subtle"
	"fmt"
	"os"
	"path/filepath"

	"net/http"
	"net/url"

	// REST API (echo)
	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"

	// echo-swagger middleware
	apiDocs "github.com/cloud-barista/cm-beetle/api"
	echoSwagger "github.com/swaggo/echo-swagger"

	"github.com/rs/zerolog/log"
)

//var masterConfigInfos confighandler.MASTERCONFIGTYPE

const (
	infoColor    = "\033[1;34m%s\033[0m"
	noticeColor  = "\033[1;36m%s\033[0m"
	warningColor = "\033[1;33m%s\033[0m"
	errorColor   = "\033[1;31m%s\033[0m"
	debugColor   = "\033[0;36m%s\033[0m"
)

const (
	website = " https://github.com/cloud-barista/cm-beetle"
	banner  = `    

 ██████╗ ███████╗ █████╗ ██████╗ ██╗   ██╗
 ██╔══██╗██╔════╝██╔══██╗██╔══██╗╚██╗ ██╔╝
 ██████╔╝█████╗  ███████║██║  ██║ ╚████╔╝ 
 ██╔══██╗██╔══╝  ██╔══██║██║  ██║  ╚██╔╝  
 ██║  ██║███████╗██║  ██║██████╔╝   ██║   
 ╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═════╝    ╚═╝   

 ██████╗ ███████╗███████╗████████╗██╗     ███████╗
 ██╔══██╗██╔════╝██╔════╝╚══██╔══╝██║     ██╔════╝
 ██████╔╝█████╗  █████╗     ██║   ██║     █████╗  
 ██╔══██╗██╔══╝  ██╔══╝     ██║   ██║     ██╔══╝  
 ██████╔╝███████╗███████╗   ██║   ███████╗███████╗
 ╚═════╝ ╚══════╝╚══════╝   ╚═╝   ╚══════╝╚══════╝

 Computing Infrastructure Migration Technology
 ________________________________________________`
)

// RunServer func start Rest API server
func RunServer(port string) {

	log.Info().Msg("CM-Beetle REST API server is starting...")

	e := echo.New()

	// Set dynamically Swagger info
	apiDocs.SwaggerInfo.Host = config.Beetle.Self.Endpoint
	apiDocs.SwaggerInfo.Version = "latest"

	// Middleware
	// e.Use(middleware.Logger()) // default logger middleware in echo

	APILogSkipPatterns := [][]string{
		{"/beetle/api"},
		{"/tumblebug/api"},
		{"/.well-known/appspecific/com.chrome.devtools.json"},
		{"/favicon.ico"},
		// {"/infra", "option=status"},
	}

	// Custom logger middleware with zerolog
	e.Use(middlewares.Zerologger(APILogSkipPatterns))

	e.Use(middleware.Recover())
	// limit the application to 20 requests/sec using the default in-memory store
	rateLimiterConfig := middleware.RateLimiterConfig{
		Store: middleware.NewRateLimiterMemoryStore(20),
		DenyHandler: func(c echo.Context, identifier string, err error) error {
			c.Response().Header().Set("Retry-After", "3") // Fixed 3-second retry window for global rate limit
			return c.JSON(http.StatusTooManyRequests, model.SimpleErrorResponse("Rate limit exceeded"))
		},
	}
	e.Use(middleware.RateLimiterWithConfig(rateLimiterConfig))

	// Custom middleware to issue request ID and details
	e.Use(middlewares.RequestIdAndDetailsIssuer)

	// Custom middleware for tracing
	e.Use(middlewares.TracingMiddleware)

	// Custom middleware to dump response body and update request details
	e.Use(middlewares.ResponseBodyDump())

	e.HideBanner = true
	//e.colorer.Printf(banner, e.colorer.Red("v"+Version), e.colorer.Blue(website))

	allowedOrigins := parseAllowedOrigins(config.Beetle.API.Allow.Origins)
	if len(allowedOrigins) == 0 {
		log.Fatal().Msg("ALLOW_ORIGINS env variable for CORS is " + config.Beetle.API.Allow.Origins +
			". Please provide a proper value and source setup.env again. EXITING...")
	}

	e.Use(middleware.CORSWithConfig(middleware.CORSConfig{
		AllowOrigins: allowedOrigins,
		AllowMethods: []string{http.MethodGet, http.MethodHead, http.MethodPut, http.MethodPost, http.MethodDelete},
	}))

	// Conditions to prevent abnormal operation due to typos (e.g., ture, falss, etc.)
	enableAuth := config.Beetle.API.Auth.Enabled
	authMode := config.Beetle.API.Auth.Mode
	log.Debug().Msgf("API Auth Enabled: %v, Mode: %s", enableAuth, authMode)

	apiUser := config.Beetle.API.Username
	apiPass := config.Beetle.API.Password

	if enableAuth {
		switch authMode {
		case "basic":
			e.Use(middleware.BasicAuthWithConfig(middleware.BasicAuthConfig{
				// Skip authentication for some routes that do not require authentication
				Skipper: func(c echo.Context) bool {

					if strings.HasSuffix(c.Request().URL.Path, "/beetle/readyz") ||
						strings.HasSuffix(c.Request().URL.Path, "/beetle/httpVersion") ||
						// strings.HasPrefix(c.Request().URL.Path, "/beetle/docs") ||
						strings.HasSuffix(c.Request().URL.Path, "/beetle/swagger.json") || // Allow access to swagger.json for tool compatibility
						strings.HasSuffix(c.Request().URL.Path, "/beetle/swagger.yaml") || // Allow access to swagger.yaml for tool compatibility
						strings.Contains(c.Request().URL.Path, "/favicon.ico") ||
						strings.HasPrefix(c.Request().URL.Path, "/.well-known") ||
						strings.HasPrefix(c.Request().URL.Path, "/beetle/api") ||
						strings.HasPrefix(c.Request().URL.Path, "/tumblebug") {
						// log.Debug().Msgf("Skip authentication for %s", c.Path())
						return true
					}
					return false
				},
				Validator: func(username, password string, c echo.Context) (bool, error) {
					// Be careful to use constant time comparison to prevent timing attacks
					if subtle.ConstantTimeCompare([]byte(username), []byte(apiUser)) == 1 &&
						subtle.ConstantTimeCompare([]byte(password), []byte(apiPass)) == 1 {
						return true, nil
					}
					log.Debug().Msgf("Invalid Basic Auth credentials for user: %s", username)
					return false, echo.NewHTTPError(http.StatusUnauthorized, "Invalid credentials")
				},
			}))
		case "jwt":
			//TBD

		default:
			log.Fatal().Msgf("AUTH_MODE env variable for API authentication is set to an invalid value: %s. ", authMode)
		}

		// TODO: Add security validation for default credentials
		// Call validation function to warn about default credentials in production
		// if err := validateAuthSecurity(apiUser, apiPass); err != nil {
		// 	log.Warn().Err(err).Msg("Security warning detected")
		// }
	}

	// TODO: Implement security headers middleware
	// addSecurityHeaders(e)

	fmt.Println("\n ")
	fmt.Print(banner)
	fmt.Println("\n ")
	fmt.Printf(infoColor, website)
	fmt.Println("\n \n ")

	// The router group for Tumblebug wrapper, which has /tumblebug as prefix
	gTumblebug := e.Group("/tumblebug")

	// Set the target server for the proxy
	target := config.Tumblebug.Endpoint
	url, err := url.Parse(target)
	if err != nil {
		e.Logger.Fatal(err)
	}

	// proxy middleware to forward the specified requests to the target server
	gTumblebug.Use(middlewares.Proxy(middlewares.ProxyConfig{
		URL: url,
		Rewrite: map[string]string{
			"/*": "/$1",
		},
		ModifyResponse: func(res *http.Response) error {
			resBytes, err := io.ReadAll(res.Body)
			if err != nil {
				return err
			}

			resBody := strings.TrimSuffix(string(resBytes), "\n")
			log.Debug().Msgf("[Proxy] response from %s", res.Request.URL)
			log.Trace().Msgf("[Proxy] response body: %s", resBody)

			res.Body = io.NopCloser(bytes.NewReader(resBytes))
			return nil
		},
	}))

	// Beetle API group which has /beetle as prefix
	gBeetle := e.Group("/beetle")

	// UI static file serving (when enabled)
	if config.Beetle.UI.Enabled {
		uiDistPath := filepath.Join(config.Beetle.Root, config.Beetle.UI.Path)
		gBeetle.Static("/ui", uiDistPath)
		// SPA fallback: serve index.html for any sub-routes under /ui
		gBeetle.GET("/ui/*", func(c echo.Context) error {
			return c.File(filepath.Join(uiDistPath, "index.html"))
		})
		log.Info().Msgf("CM-Beetle UI Dashboard is enabled at /beetle/ui (Source: %s)", uiDistPath)
	}

	// Swagger API docs
	swaggerRedirect := func(c echo.Context) error {
		return c.Redirect(http.StatusMovedPermanently, "/beetle/api/index.html")
	}
	gBeetle.GET("/api", swaggerRedirect)
	gBeetle.GET("/api/", swaggerRedirect)
	gBeetle.GET("/api/*", echoSwagger.WrapHandler)

	// API Explorer handler (Scalar UI)
	authDesc := ""
	if enableAuth {
		switch authMode {
		case "basic":
			authDesc = "Authentication is generally required. Method: <b>Basic Auth</b>."
		case "jwt":
			authDesc = "Authentication is generally required. Method: <b>Bearer JWT</b>."
		default:
			log.Warn().Msgf("AUTH_MODE env variable for API authentication is set to an invalid value: %s. ", authMode)
		}
	}

	// TODO: To be uncommented when replacing Swagger UI with Scalar UI
	// * Serve API spec files
	// Compatible with other subsystems that try to access "api/doc.yaml" or "api/doc.json"
	// gBeetle.File("/api/doc.yaml", filepath.Join(config.Beetle.Root, "api/swagger.yaml"))
	// gBeetle.File("/api/doc.json", filepath.Join(config.Beetle.Root, "api/swagger.json"))
	// Compatible with tools that conventionally look for it
	gBeetle.File("/swagger.json", filepath.Join(config.Beetle.Root, "api/swagger.json"))
	gBeetle.File("/swagger.yaml", filepath.Join(config.Beetle.Root, "api/swagger.yaml"))

	gBeetle.GET("/api/explorer", docs.ScalarHandler(docs.ScalarConfig{
		Title:           "CM-Beetle API Explorer",
		SpecURL:         "/beetle/swagger.yaml",
		AuthEnabled:     enableAuth,
		AuthDescription: authDesc,
		SidebarWidth:    "500px",
	}))

	// System management APIs
	gBeetle.GET("/readyz", rest_common.GetReadyz)
	gBeetle.GET("/httpVersion", controller.CheckHTTPVersion)

	// Test utility APIs
	gBeetle.GET("/test/tracing", controller.TestTracing)
	gBeetle.GET("/test/streaming", controller.TestStreamingResponse)
	gBeetle.GET("/test/auth", controller.TestAuth)

	// API Request Management APIs
	gBeetle.GET("/request/:reqId", controller.RestGetRequest)
	gBeetle.GET("/requests", controller.RestGetAllRequests)
	gBeetle.DELETE("/request/:reqId", controller.RestDeleteRequest)
	gBeetle.DELETE("/requests", controller.RestDeleteAllRequests)

	// Migration Artifact Management APIs
	gArtifacts := gBeetle.Group("/artifacts")
	gArtifacts.POST("", controller.CreateArtifact)
	gArtifacts.GET("", controller.ListArtifacts)
	gArtifacts.GET("/archives", controller.ListArtifactArchives)
	gArtifacts.GET("/:id", controller.GetArtifact)
	gArtifacts.PUT("/:id", controller.UpdateArtifact)
	gArtifacts.DELETE("/:id", controller.DeleteArtifact)
	gArtifacts.GET("/:id/lineage", controller.GetArtifactLineage)

	// Diversity Testing & Issue Tracking APIs
	gTesting := gBeetle.Group("/testing")
	gTesting.POST("/runs", controller.RecordTestRun)
	gTesting.GET("/runs", controller.ListTestRuns)
	gTesting.GET("/runs/:runId", controller.GetTestRun)
	gTesting.GET("/issues", controller.ListTestIssues)
	gTesting.GET("/issues/:fingerprint", controller.GetTestIssue)
	gTesting.PATCH("/issues/:fingerprint", controller.UpdateTestIssueTriage)

	/*
	 * API group for computing infra recommendation
	 */
	gRecommendation := gBeetle.Group("/recommendation")
	// Custom middleware to check if the Tumblebug is initialized
	gRecommendation.Use(middlewares.TumblebugInitChecker)

	// Recommendation APIs for infrastructure
	gRecommendation.POST("/infra", controller.RecommendInfraCandidates)
	gRecommendation.POST("/infraWithDefaults", controller.RecommendInfraWithDefaults)

	// Recommendation APIs for infrastructure across multiple target clouds (cross-CSP comparison)
	gRecommendation.POST("/multiInfra", controller.RecommendMultiInfraCandidates)
	gRecommendation.POST("/multiInfraWithNlb", controller.RecommendMultiInfraWithNlbCandidates)

	// Naming and validation utility APIs
	gNaming := gBeetle.Group("/naming")
	gNaming.POST("/alignment", controller.AlignNames)
	gNaming.POST("/validation", controller.ValidateNames)
	gNaming.POST("/preview", controller.PreviewInfra)

	/*
	 * API group for pre-migration validation of target models
	 * (name collisions, spec/image compatibility, resource availability, etc.)
	 */
	gValidation := gBeetle.Group("/validation")
	// Custom middleware to check if the Tumblebug is initialized
	gValidation.Use(middlewares.TumblebugInitChecker)

	gValidationNs := gValidation.Group("/ns/:nsId")
	gValidationNs.POST("/infra", controller.ValidateInfra)
	gValidationNs.POST("/k8sCluster", controller.ValidateK8sInfra)

	// Recommendation APIs for K8s infrastructure
	gRecommendation.POST("/k8sCluster", controller.RecommendK8sInfra)

	// Recommendation APIs for resources for K8s infrastructure
	gRecommendation.POST("/resources/k8sNodeGroupSpecs", controller.RecommendK8sNodeGroupSpecs)
	gRecommendation.POST("/resources/k8sNodeGroupImages", controller.RecommendK8sNodeGroupImages)

	// Recommendation APIs for resources for VM infrastructure
	gRecommendation.POST("/resources/vNet", controller.RecommendVNet)
	gRecommendation.POST("/resources/securityGroups", controller.RecommendSecurityGroups)
	gRecommendation.POST("/resources/osImages", controller.RecommendVmOsImages)
	gRecommendation.POST("/resources/specs", controller.RecommendVmSpecs)

	// Recommendation API for NLB-aware infrastructure (infraWithNlb)
	gRecommendation.POST("/infraWithNlb", controller.RecommendInfraWithNlbCandidates)

	// Recommendation APIs for CSP disk support and spec disk options
	gRecommendation.GET("/disk/support", controller.GetDiskSupport)
	gRecommendation.GET("/disk/specs/:specId/options", controller.GetSpecDiskOptions)

	/*
	 * API group for managed middleware recommendation
	 */
	gRecommendationMiddleware := gRecommendation.Group("/middleware")

	// Recommendation APIs for object storage
	gRecommendationMiddleware.POST("/objectStorage", controller.RecommendObjectStorage)
	gRecommendationMiddleware.GET("/objectStorage/support", controller.GetObjectStorageSupport)

	// Recommendation APIs for managed RDBMS
	gRecommendationMiddleware.POST("/rdbms", controller.RecommendRDBMS)
	gRecommendationMiddleware.GET("/rdbms/support", controller.GetRDBMSSupport)
	gRecommendationMiddleware.GET("/rdbms/capability", controller.GetRDBMSCapability)
	gRecommendationMiddleware.POST("/rdbms/validate", controller.ValidateRDBMS)

	/*
	 * API group for computing infra migration
	 */
	gMigration := gBeetle.Group("/migration")
	// Custom middleware to check if the Tumblebug is initialized
	gMigration.Use(middlewares.TumblebugInitChecker)

	// Namespace APIs
	// gNamespace := gBeetle.Group("/ns")
	// gNamespace.POST("", controller.RestPostNs)
	// gNamespace.GET("", controller.RestGetAllNs)
	// gNamespace.GET("/:nsId", controller.RestGetNs)
	// gNamespace.DELETE("/:nsId", controller.RestDeleteNs)

	// Migration APIs for infrastructure
	gMigration.POST("/ns/:nsId/infraWithDefaults", controller.MigrateInfraWithDefaults)
	gMigration.POST("/ns/:nsId/infra", controller.MigrateInfra)
	gMigration.GET("/ns/:nsId/infra", controller.ListInfra)
	gMigration.GET("/ns/:nsId/infra/:infraId", controller.GetInfra)
	gMigration.DELETE("/ns/:nsId/infra/:infraId", controller.DeleteInfra)

	// SSH readiness check API (for IBM Cloud VPC and other CSPs with delayed SSH setup)
	// Route-level cooldown, independent of the server-wide rate limiter: each check opens
	// real SSH connections to every node.
	gMigration.GET("/ns/:nsId/infra/:infraId/ssh-ready", controller.CheckSSHReady, middlewares.SSHCheckCooldown())

	// Migration APIs for K8s infrastructure
	gMigration.POST("/ns/:nsId/k8sCluster", controller.MigrateK8sInfra)
	gMigration.GET("/ns/:nsId/k8sCluster", controller.ListK8sClusters)
	gMigration.GET("/ns/:nsId/k8sCluster/:k8sClusterId", controller.GetK8sCluster)
	gMigration.DELETE("/ns/:nsId/k8sCluster/:k8sClusterId", controller.DeleteK8sCluster)

	// Migration APIs for resources for VM infrastructure
	// APIs for the VM spec resources
	// gMigration.GET("/ns/:nsId/resources/spec", controller.ListMigratedSpec)
	// gMigration.POST("/ns/:nsId/resources/spec", controller.CreateMigratedSpec)
	// gMigration.GET("/ns/:nsId/resources/spec/:specId", controller.GetMigratedSpec)
	// gMigration.DELETE("/ns/:nsId/resources/spec/:specId", controller.DeleteMigratedSpec)

	// APIs for the VM image resources
	// gMigration.GET("/ns/:nsId/resources/image", controller.ListMigratedImage)
	// gMigration.POST("/ns/:nsId/resources/image", controller.CreateMigratedImage)
	// gMigration.GET("/ns/:nsId/resources/image/:imageId", controller.GetMigratedImage)
	// gMigration.DELETE("/ns/:nsId/resources/image/:imageId", controller.DeleteMigratedVMImage)

	// APIs for the vNet resource
	gMigration.GET("/ns/:nsId/resources/vNet", controller.ListMigratedVNets)
	gMigration.POST("/ns/:nsId/resources/vNet", controller.CreateVNet)
	gMigration.GET("/ns/:nsId/resources/vNet/:vNetId", controller.GetMigratedVNet)
	gMigration.DELETE("/ns/:nsId/resources/vNet/:vNetId", controller.DeleteMigratedVNet)
	gMigration.DELETE("/ns/:nsId/resources/vNet", controller.DeleteMigratedVNets)

	// APIs for the security group resources
	gMigration.GET("/ns/:nsId/resources/securityGroup", controller.ListMigratedSecurityGroups)
	gMigration.POST("/ns/:nsId/resources/securityGroup", controller.CreateMigratedSecurityGroup)
	gMigration.GET("/ns/:nsId/resources/securityGroup/:sgId", controller.GetMigratedSecurityGroup)
	gMigration.DELETE("/ns/:nsId/resources/securityGroup/:sgId", controller.DeleteMigratedSecurityGroup)
	gMigration.DELETE("/ns/:nsId/resources/securityGroup", controller.DeleteMigratedSecurityGroups)

	// APIs for the SSH key resources
	gMigration.GET("/ns/:nsId/resources/sshKey", controller.ListMigratedSSHKeys)
	gMigration.POST("/ns/:nsId/resources/sshKey", controller.CreateMigratedSSHKey)
	gMigration.GET("/ns/:nsId/resources/sshKey/:sshKeyId", controller.GetMigratedSSHKey)
	gMigration.DELETE("/ns/:nsId/resources/sshKey/:sshKeyId", controller.DeleteMigratedSSHKey)
	gMigration.DELETE("/ns/:nsId/resources/sshKey", controller.DeleteMigratedSSHKeys)

	// APIs for the DataDisk resources and Node DataDisk attachment
	gMigration.POST("/ns/:nsId/resources/dataDisk", controller.CreateDataDisk)
	gMigration.GET("/ns/:nsId/resources/dataDisk", controller.ListDataDisks)
	gMigration.GET("/ns/:nsId/resources/dataDisk/:dataDiskId", controller.GetDataDisk)
	gMigration.PUT("/ns/:nsId/resources/dataDisk/:dataDiskId", controller.UpsizeDataDisk)
	gMigration.DELETE("/ns/:nsId/resources/dataDisk/:dataDiskId", controller.DeleteDataDisk)
	gMigration.GET("/ns/:nsId/infra/:infraId/node/:nodeId/dataDisk", controller.ListAvailableNodeDataDisks)
	gMigration.POST("/ns/:nsId/infra/:infraId/node/:nodeId/dataDisk", controller.ProvisionNodeDataDisk)
	gMigration.PUT("/ns/:nsId/infra/:infraId/node/:nodeId/dataDisk", controller.AttachDetachNodeDataDisk)

	// APIs for data migration
	// - GET /data/encryptionKey: Get one-time public key for encrypting sensitive fields
	// - POST /data: Migrate data (supports plaintext or encrypted requests)
	// - POST /data/test/encrypt: [TEST] Encrypt model server-side (for testing only)
	// - POST /data/test/decrypt: [TEST] Test decryption without executing migration
	gMigration.GET("/data/encryptionKey", controller.GetDataMigrationEncryptionKey)
	gMigration.POST("/data", controller.MigrateData)
	gMigration.POST("/data/test/encrypt", controller.TestEncryptData)
	gMigration.POST("/data/test/decrypt", controller.TestDecryptData)

	// Test-only client helper APIs (isolated in controller/test_client_helper.go; non-production)
	gMigration.GET("/security/publicKey", controller.GetSecurityPublicKey)

	/*
	 * API group for managed middleware migration
	 */
	gMigrationMiddleware := gMigration.Group("/middleware")

	// Test-only client helper APIs for source Object Storage scan and inspect (non-production)
	gMigrationMiddleware.POST("/objectStorage/scan", controller.ScanObjectStorage)
	gMigrationMiddleware.POST("/objectStorage/inspect", controller.InspectObjectStorage)

	// Migration APIs for NLB
	gMigrationMiddleware.POST("/ns/:nsId/infra/:infraId/nlb", controller.MigrateNlbs)
	gMigrationMiddleware.GET("/ns/:nsId/infra/:infraId/nlb", controller.ListNlbs)
	gMigrationMiddleware.GET("/ns/:nsId/infra/:infraId/nlb/:nlbId", controller.GetNlb)
	gMigrationMiddleware.GET("/ns/:nsId/infra/:infraId/nlb/:nlbId/healthz", controller.GetNlbHealth)
	gMigrationMiddleware.DELETE("/ns/:nsId/infra/:infraId/nlb/:nlbId", controller.DeleteNlb)

	// Migration APIs for object storage
	gMigrationMiddleware.POST("/ns/:nsId/objectStorage", controller.MigrateObjectStorage)
	gMigrationMiddleware.GET("/ns/:nsId/objectStorage", controller.ListObjectStorages)
	gMigrationMiddleware.GET("/ns/:nsId/objectStorage/:osId", controller.GetObjectStorage)
	gMigrationMiddleware.GET("/ns/:nsId/objectStorage/:osId/object", controller.ListObjectStorageObjects)
	gMigrationMiddleware.HEAD("/ns/:nsId/objectStorage/:osId/object/:objectKey", controller.GetStorageObject)
	gMigrationMiddleware.DELETE("/ns/:nsId/objectStorage/:osId/object/:objectKey", controller.DeleteStorageObject)
	gMigrationMiddleware.HEAD("/ns/:nsId/objectStorage/:osId", controller.ExistObjectStorage)
	gMigrationMiddleware.DELETE("/ns/:nsId/objectStorage/:osId", controller.DeleteObjectStorage)

	// Migration APIs for managed RDBMS
	gMigrationMiddleware.POST("/ns/:nsId/rdbms", controller.MigrateRDBMS)
	gMigrationMiddleware.POST("/ns/:nsId/rdbms/validate", controller.ValidateMigrateRDBMS)
	gMigrationMiddleware.GET("/ns/:nsId/rdbms", controller.ListRDBMS)
	gMigrationMiddleware.GET("/ns/:nsId/rdbms/:rdbmsId", controller.GetRDBMS)
	gMigrationMiddleware.DELETE("/ns/:nsId/rdbms/:rdbmsId", controller.DeleteRDBMS)
	gMigrationMiddleware.POST("/ns/:nsId/rdbms/:rdbmsId/database", controller.CreateRDBMSDatabase)
	gMigrationMiddleware.GET("/ns/:nsId/rdbms/:rdbmsId/database", controller.ListRDBMSDatabases)
	gMigrationMiddleware.DELETE("/ns/:nsId/rdbms/:rdbmsId/database/:dbName", controller.DeleteRDBMSDatabase)
	gMigrationMiddleware.GET("/ns/:nsId/rdbms/:rdbmsId/secure-transport", controller.GetRDBMSSecureTransport)

	/*
	 * API group for migration reports
	 */
	gReport := gBeetle.Group("/report")
	// Custom middleware to check if the Tumblebug is initialized
	gReport.Use(middlewares.TumblebugInitChecker)

	// Report APIs for migration analysis
	gReport.POST("/migration/ns/:nsId/infra/:infraId", controller.GenerateMigrationReport)
	gReport.POST("/migration/ns/:nsId/k8sCluster/:clusterId", controller.GenerateK8sMigrationReport)

	/*
	 * API group for infrastructure summary
	 */
	gSummary := gBeetle.Group("/summary")
	// Custom middleware to check if the Tumblebug is initialized
	gSummary.Use(middlewares.TumblebugInitChecker)

	// Summary APIs for target infrastructure
	gSummary.GET("/target/ns/:nsId/infra/:infraId", controller.GenerateTargetInfraSummary)
	gSummary.GET("/target/ns/:nsId/k8sCluster/:clusterId", controller.GenerateTargetK8sInfraSummary)

	// Summary APIs for source infrastructure
	gSummary.POST("/source", controller.GenerateSourceInfraSummary)
	gSummary.POST("/source/dependencies", controller.AnalyzeSourceDependencies)

	// Start API server
	selfEndpoint := config.Beetle.Self.Endpoint
	apiDoc := "http://" + selfEndpoint + "/beetle/api" // To be deprecated
	apiExplorer := "http://" + selfEndpoint + "/beetle/api/explorer"

	fmt.Print(" API Documentation (Swagger UI): ") // To be deprecated
	fmt.Printf(noticeColor, apiDoc)                // To be deprecated
	fmt.Println()                                  // To be deprecated
	fmt.Print(" API Explorer      (Scalar UI):  ")
	fmt.Printf(noticeColor, apiExplorer)
	fmt.Println()

	if enableAuth {
		fmt.Println(" Note - Basic Auth Credentials for development:")
		fmt.Printf("   - Username: %s\n", apiUser)
		fmt.Printf("   - Password: %s\n", apiPass)
		fmt.Println()
	}

	// A context for graceful shutdown (It is based on the signal package)
	// NOTE: The signal.NotifyContext will listen for the specified OS signals and cancel the context when any of those signals are received, allowing for graceful shutdown of the server.
	// Use syscall.KILL for Kill(can't be caught or ignored) (POSIX)
	// Use syscall.SIGTERM for Termination (ANSI)
	// Use syscall.SIGINT for Terminal interrupt (ANSI)
	// Use syscall.SIGQUIT for Terminal quit (POSIX)
	gracefulShutdownContext, stop := signal.NotifyContext(context.TODO(),
		os.Interrupt, syscall.SIGKILL, syscall.SIGTERM, syscall.SIGINT, syscall.SIGQUIT)
	defer stop()

	// Wait graceful shutdown (and then main thread will be finished)
	var wg sync.WaitGroup

	wg.Add(1)
	go func(wg *sync.WaitGroup) {
		defer wg.Done()

		// Block until a signal is triggered
		<-gracefulShutdownContext.Done()

		log.Info().Msg("Stopping CM-Beetle REST API server")
		ctx, cancel := context.WithTimeout(context.TODO(), 3*time.Second)
		defer cancel()

		if err := e.Shutdown(ctx); err != nil {
			log.Error().Err(err).Msg("Error when graceful shutting down CM-Beetle API server")
			e.Logger.Panic(err)
		}
	}(&wg)

	port = fmt.Sprintf(":%s", port)
	common.SystemReady = true
	if err := e.Start(port); err != nil && err != http.ErrServerClosed {
		log.Error().Err(err).Msg("Error when starting CM-Beetle API server")
		e.Logger.Panic("Shuttig down the server: ", err)
	}

	log.Info().Msg("CM-Beetle REST API server is started.")

	wg.Wait()
}

// parseAllowedOrigins splits a comma-separated CORS origin string and omits empty entries.
func parseAllowedOrigins(raw string) []string {
	var origins []string
	for _, entry := range strings.Split(raw, ",") {
		trimmed := strings.TrimSpace(entry)
		if trimmed != "" {
			origins = append(origins, trimmed)
		}
	}
	return origins
}

// TODO: Implement authentication security validation
// validateAuthSecurity checks for security issues with authentication configuration
// func validateAuthSecurity(username, password string) error {
// 	// Check if using default credentials
// 	if username == "default" && password == "default" {
// 		return errors.New("using default credentials in production environment")
// 	}
//
// 	// Check password strength
// 	if len(password) < 8 {
// 		return errors.New("password is too short, minimum 8 characters required")
// 	}
//
// 	// Check for common weak passwords
// 	weakPasswords := []string{"password", "123456", "admin", "test"}
// 	for _, weak := range weakPasswords {
// 		if password == weak {
// 			return errors.New("password is too weak")
// 		}
// 	}
//
// 	return nil
// }

// TODO: Implement security headers middleware
// addSecurityHeaders adds security-related HTTP headers to all responses
// func addSecurityHeaders(e *echo.Echo) {
// 	e.Use(func(next echo.HandlerFunc) echo.HandlerFunc {
// 		return func(c echo.Context) error {
// 			// Security headers
// 			c.Response().Header().Set("X-Content-Type-Options", "nosniff")
// 			c.Response().Header().Set("X-Frame-Options", "DENY")
// 			c.Response().Header().Set("X-XSS-Protection", "1; mode=block")
// 			c.Response().Header().Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
// 			c.Response().Header().Set("Content-Security-Policy", "default-src 'self'")
// 			c.Response().Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
//
// 			return next(c)
// 		}
// 	})
// }

// TODO: Implement rate limiting middleware
// addRateLimiting adds rate limiting to prevent abuse
// func addRateLimiting(e *echo.Echo) {
// 	// Implement rate limiting logic
// 	// Consider using middleware like echo rate limiter
// 	// Set appropriate limits for different endpoints
// }

// TODO: Implement request logging with security context
// addSecurityLogging adds detailed logging for security-relevant events
// func addSecurityLogging(e *echo.Echo) {
// 	e.Use(func(next echo.HandlerFunc) echo.HandlerFunc {
// 		return func(c echo.Context) error {
// 			// Log authentication attempts
// 			// Log suspicious request patterns
// 			// Log failed authorization attempts
// 			return next(c)
// 		}
// 	})
// }
