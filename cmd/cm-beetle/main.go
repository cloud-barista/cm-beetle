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

// Package main is the starting point of CM-Beetle
package main

import (
	"context"
	"flag"
	"strconv"
	"sync"
	"time"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
	"github.com/cloud-barista/cm-beetle/pkg/config"
	"github.com/cloud-barista/cm-beetle/pkg/lkvstore"
	"github.com/cloud-barista/cm-beetle/pkg/logger"
	"github.com/cloud-barista/cm-beetle/pkg/postgres"
	"github.com/go-resty/resty/v2"
	"github.com/rs/zerolog/log"

	"github.com/fsnotify/fsnotify"
	"github.com/spf13/viper"

	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"

	restServer "github.com/cloud-barista/cm-beetle/pkg/api/rest"
	"github.com/cloud-barista/cm-beetle/transx"
)

// NoOpLogger is an implementation of resty.Logger that discards all logs.
type NoOpLogger struct{}

func (n *NoOpLogger) Errorf(format string, v ...interface{}) {}
func (n *NoOpLogger) Warnf(format string, v ...interface{})  {}
func (n *NoOpLogger) Debugf(format string, v ...interface{}) {}

func init() {

	common.SystemReady = false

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

	// Initialize PostgreSQL connection pool (2s x 15 = 30s retry, fail-fast on error)
	pgCfg := postgres.Config{
		Endpoint: config.Beetle.Postgres.Endpoint,
		Host:     config.Beetle.Postgres.Host,
		Port:     config.Beetle.Postgres.Port,
		Database: config.Beetle.Postgres.Database,
		User:     config.Beetle.Postgres.User,
		Password: config.Beetle.Postgres.Password,
		SSLMode:  config.Beetle.Postgres.SSLMode,
	}
	pgCtx, pgCancel := context.WithTimeout(context.Background(), 45*time.Second)
	pgPool, err := postgres.ConnectWithRetry(pgCtx, pgCfg, 15, 2*time.Second)
	if err != nil {
		pgCancel()
		log.Fatal().Err(err).Msg("PostgreSQL is not ready. Exiting...")
	}
	if err := postgres.ApplyMigrations(pgCtx, pgPool); err != nil {
		pgCancel()
		log.Fatal().Err(err).Msg("Failed to apply PostgreSQL migrations. Exiting...")
	}
	postgres.InitDefault(pgPool)

	// Initialize PostgreSQL artifact store and auto-import legacy JSON files once
	repo, err := artifact.InitPostgresStore(pgPool)
	if err != nil {
		pgCancel()
		log.Fatal().Err(err).Msg("Failed to initialize PostgreSQL artifact store. Exiting...")
	}
	if _, err := repo.ImportLegacyDir(pgCtx, config.Beetle.Artifact.Path); err != nil {
		log.Warn().Err(err).Str("path", config.Beetle.Artifact.Path).Msg("Failed to import legacy JSON artifacts")
	}
	pgCancel()
	if err := common.InitPostgresRequestStore(pgPool); err != nil {
		log.Fatal().Err(err).Msg("Failed to initialize PostgreSQL request store. Exiting...")
	}
	log.Info().Msg("Initialized PostgreSQL artifact repository and request tracking store")

	// Check Tumblebug readiness
	apiUrl := config.Tumblebug.RestUrl + "/readyz"
	isReady, err := checkReadiness(apiUrl)

	if err != nil || !isReady {
		log.Fatal().Err(err).Msg("Tumblebug is not ready. Exiting...")
	}

	log.Info().Msg("Tumblebug is ready. Initializing Beetle...")
}

func checkReadiness(url string) (bool, error) {
	// Create a new resty client
	client := resty.New()

	// Disable Resty default logging by setting a no-op logger
	client.SetLogger(&NoOpLogger{})

	// Set for retries (every 10 seconds, up to 2 hours = 720 attempts)
	retryMaxAttempts := 720
	retryWaitTime := 10 * time.Second
	retryMaxWaitTime := 2 * time.Hour
	// Configure retries
	client.
		// Set retry count to non zero to enable retries
		SetRetryCount(retryMaxAttempts).
		// You can override initial retry wait time.
		// Default is 100 milliseconds.
		SetRetryWaitTime(retryWaitTime).
		// MaxWaitTime can be overridden as well.
		// Default is 2 seconds.
		SetRetryMaxWaitTime(retryMaxWaitTime).
		// SetRetryAfter sets callback to calculate wait time between retries.
		// Default (nil) implies exponential backoff with jitter
		SetRetryAfter(func(client *resty.Client, resp *resty.Response) (time.Duration, error) {
			attempt := resp.Request.Attempt // Current attempt number
			maxAttempts := retryMaxAttempts // Maximum attempt number
			elapsed := time.Duration(attempt) * retryWaitTime

			log.Info().Msgf("Waiting for Tumblebug to be ready (%s)... Attempt %d/%d (elapsed: %s / max: 2h).",
				resp.Request.URL, attempt, maxAttempts, elapsed.String())

			// Always retry after the calculated wait time (10 seconds)
			return retryWaitTime, nil
		})

	resp, err := client.R().Get(url)

	if err != nil || resp.IsError() {
		return false, err
	}

	return true, nil
}

// @title CM-Beetle API
// @version latest
// @description CM-Beetle recommends optimal target cloud infrastructure and executes migration.
// // @termsOfService none

// @contact.name API Support
// @contact.url https://github.com/cloud-barista/cm-beetle/issues/new/choose

// @license.name Apache 2.0
// @license.url http://www.apache.org/licenses/LICENSE-2.0.html

// @host localhost:8056
// @BasePath /beetle

// @securityDefinitions.basic BasicAuth

// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization
// @description Enter your bearer token in the format **Bearer &lt;token&gt;**

// @Security BasicAuth
// @Security BearerAuth

// @externalDocs.description ▶▶▶ CB-Tumblebug REST API (access via Beetle's reverse proxy)
// @externalDocs.url http://localhost:8056/tumblebug/api/index.html

//// Order of tags in Swagger UI
// 1. Admin & System Management
// @tag.name [Admin] System management
// @tag.description APIs for system management (health check, metrics, etc.)

// @tag.name [Admin] API Request Management
// @tag.description APIs for managing API requests (list, cancel, etc.)

// @tag.name [Artifact] Migration Artifact Management
// @tag.description APIs for storing, normalizing, and tracking lineage of migration artifacts across source, planning, and target stages

// 2. Computing Infrastructure & NLB (Recommendation -> Validation -> Migration)
// @tag.name [Recommendation] Infrastructure
// @tag.description APIs for recommending optimal cloud infrastructure (node specs, OS images, etc.) and NLBs (Managed Network Load Balancers)

// @tag.name [Recommendation] Resources for infrastructure
// @tag.description APIs for recommending resources for infrastructure (VNet, Security Group, etc.)

// @tag.name [Validation] Target Cloud Configuration (Preview)
// @tag.description APIs for validating target cloud configuration and feasibility before migration

// @tag.name [Infrastructure] Resource Naming
// @tag.description APIs for aligning and validating multi-cloud resource names

// @tag.name [Migration] Infrastructure
// @tag.description APIs for migrating on-premise infrastructure to cloud (nodes, VNets, etc.)

// @tag.name [Migration] Resources for infrastructure
// @tag.description APIs for migrating resources for infrastructure (VNet, Security Group, etc.)

// @tag.name [Migration] Managed Network Load Balancer (NLB)
// @tag.description APIs for migrating managed network load balancers (NLB)

// 3. Kubernetes (K8s) Infrastructure (Recommendation -> Migration)
// @tag.name [Recommendation] K8s Infrastructure
// @tag.description APIs for recommending optimal Kubernetes cluster configuration for cloud migration

// @tag.name [Recommendation] Resources for K8s cluster
// @tag.description APIs for recommending resources for K8s cluster (node group specs, node images, etc.)

// @tag.name [Migration] K8s Infrastructure
// @tag.description APIs for migrating on-premise Kubernetes clusters to managed K8s services (EKS, AKS, GKE)

// 4. Managed Services & Middleware (Object Storage, RDBMS, Data)
// @tag.name [Recommendation] Managed Object Storage
// @tag.description APIs for recommending managed object storage (e.g., AWS S3)

// @tag.name [Migration] Managed Object Storage
// @tag.description APIs for migrating managed object storage (e.g., AWS S3)

// @tag.name [Recommendation] Managed RDBMS
// @tag.description APIs for recommending managed relational database services (e.g., AWS RDS)

// @tag.name [Migration] Managed RDBMS
// @tag.description APIs for migrating managed relational database services (e.g., AWS RDS)

// @tag.name [Migration] Data (incubating)
// @tag.description APIs for migrating data (Rsync, etc.)

// 5. Summary & Analysis Report
// @tag.name [Summary/Report] Infrastructure Analysis for Migration
// @tag.description APIs for summarizing and reporting infrastructure analysis results

// 6. Test & Utilities
// @tag.name [Test] Utilities
// @tag.description Utility APIs for testing and debugging

// @tag.name [Test] Client Helper (Non-Production)
// @tag.description Test-only helper APIs for local evaluation of credential encryption and S3 bucket scanning (do not use in production)

// @tag.name [Testing] Verification & Issue Tracking
// @tag.description APIs for recording diversity test runs and querying deduplicated 5W1H issue drafts

func main() {

	log.Info().Msg("preparing to run CM-Beetle server...")

	// Initialize encryption key store for data migration
	// Keys are one-time use and automatically deleted after decryption
	transx.InitKeyStore(30*time.Minute, 10*time.Minute)
	log.Info().Msg("Initialized data migration encryption key store")

	// Start the request cleanup scheduler (cleanup every 24 hours, remove requests older than 1 week)
	cleanupCtx, cleanupCancel := context.WithCancel(context.Background())
	defer cleanupCancel()
	common.StartRequestCleanupScheduler(cleanupCtx, 24*time.Hour, common.DefaultRequestRetentionPeriod)

	if !common.IsPostgresRequestStoreEnabled() {
		dbFilePath := config.Beetle.LKVStore.Path
		lkvstore.Init(lkvstore.Config{DbFilePath: dbFilePath})
		if err := lkvstore.LoadLkvStore(); err != nil {
			log.Warn().Err(err).Msgf("note - the lkvstore (file) may not exist at the initial startup.")
		}
		defer func() {
			if err := lkvstore.SaveLkvStore(); err != nil {
				log.Error().Err(err).Msgf("error saving data to the lkvstore (file).")
			}
		}()
	}

	log.Info().Msg("Setting CM-Beetle REST API server...")

	// Set the default port number "8056" for the REST API server to listen on
	port := flag.String("port", "8056", "port number for the restapiserver to listen to")
	flag.Parse()

	// Validate port
	if portInt, err := strconv.Atoi(*port); err != nil || portInt < 1 || portInt > 65535 {
		log.Fatal().Msgf("%s is not a valid port number. Please retry with a valid port number (ex: -port=[1-65535]).", *port)
	}
	log.Debug().Msgf("port number: %s", *port)

	// Watch config file changes
	go func() {
		viper.WatchConfig()
		viper.OnConfigChange(func(e fsnotify.Event) {
			log.Debug().Str("file", e.Name).Msg("config file changed")
			err := viper.ReadInConfig()
			if err != nil { // Handle errors reading the config file
				log.Fatal().Err(err).Msg("fatal error in config file")
			}
			err = viper.Unmarshal(&config.RuntimeConfig)
			if err != nil {
				log.Panic().Err(err).Msg("error unmarshaling runtime configuration")
			}
			config.Beetle = config.RuntimeConfig.Beetle
			config.Beetle.Tumblebug.RestUrl = config.Beetle.Tumblebug.Endpoint + "/tumblebug"
			config.Tumblebug = config.Beetle.Tumblebug
		})
	}()

	// Initialize the global Tumblebug client
	apiConfig := tbclient.ApiConfig{
		RestUrl:  config.Tumblebug.RestUrl,
		Username: config.Tumblebug.API.Username,
		Password: config.Tumblebug.API.Password,
	}
	tbclient.Init(apiConfig)

	// Create the default namespace
	log.Debug().Msgf("creating the default namespace (%s)", common.DefaultNamespaceId)

	nsInfo, err := tbclient.NewSession().ReadNamespace(common.DefaultNamespaceId)
	if err != nil {
		log.Debug().Msgf("not found the default namespace (nsId: %s)", common.DefaultNamespaceId)
		nsReq := tbmodel.NsReq{
			Name:        common.DefaultNamespaceId,
			Description: "Default namespace for computing infra migration",
		}
		nsInfo, err = tbclient.NewSession().CreateNamespace(nsReq)
		if err != nil {
			log.Error().Err(err).Msg("failed to create a namespace")
		}
	}
	log.Info().Msgf("created the default namespace (nsId: %s)", nsInfo.Id)

	// Launch API servers (REST)
	wg := new(sync.WaitGroup)
	wg.Add(1)

	// Start REST Server
	go func() {
		restServer.RunServer(*port)
		wg.Done()
	}()

	wg.Wait()
}
