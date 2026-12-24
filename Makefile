# Makefile for CM-Beetle in Cloud-Barista.

MODULE_NAME := cm-beetle
PROJECT_NAME := github.com/cloud-barista/$(MODULE_NAME)
PKG_LIST := $(shell go list $(PROJECT_NAME)/... 2>&1)

GOPROXY_OPTION := GOPROXY=direct # default: GOPROXY=https://proxy.golang.org,direct
GO := $(GOPROXY_OPTION) go
GOPATH := $(shell go env GOPATH)
SWAG := ~/go/bin/swag

.PHONY: all dependency tidy lint update swag swagger build arm prod run stop clean help up up-no-cache compose compose-no-cache test-infra test-rdbms test-infra-with-nlb test-os test-data test-async test-rate-limiting test-multi-infra-recommendation test-gpu-recommendation test-gpu-nlb-recommendation test-k8s-infra-recommendation test-k8s-infra-migration test-aimx test-aimx-kotaemon varifyx

all: swag build ## Default target: build the project

dependency: ## Get dependencies
	@echo "Checking dependencies..."
	@$(GO) mod tidy
	@echo "Checked!"

tidy: ## Run go mod tidy for all modules (root, imdl, transx, analyzer, deepdiffgo)
	@echo "Running go mod tidy for all modules..."
	@echo "  - Root module..."
	@$(GO) mod tidy
	@echo "  - imdl module..."
	@cd imdl && $(GO) mod tidy
	@echo "  - transx module..."
	@cd transx && $(GO) mod tidy
	@echo "  - analyzer module..."
	@cd analyzer && $(GO) mod tidy
	@echo "  - deepdiffgo module..."
	@cd deepdiffgo && $(GO) mod tidy
	@echo "All modules tidied!"

GOLANGCI_LINT_VERSION := v2.11.0

lint: dependency ## Lint the files
	@echo "Running linter..."
	@if ! command -v golangci-lint >/dev/null 2>&1 || ! golangci-lint --version 2>/dev/null | grep -qF '$(patsubst v%,%,$(GOLANGCI_LINT_VERSION))'; then \
		GOPROXY=https://proxy.golang.org,direct go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@$(GOLANGCI_LINT_VERSION); \
	fi
	@golangci-lint run
	@echo "Linter finished!"

update: ## Update all module dependencies
	@echo "Updating dependencies..."
	@cd cmd/$(MODULE_NAME) && $(GO) get -u
	@echo "Checking dependencies..."
	@$(GO) mod tidy
	@echo "Updated!"

swag swagger: ## Generate Swagger API documentation
	@echo ""
	@echo "This command requires swag binary."
	@echo "If you don't have it, please install swag first with the following command"
	@echo "- go install github.com/swaggo/swag/cmd/swag@latest"
	@echo ""
	@echo "Generating Swagger API documentation..."
	@ln -sf cmd/$(MODULE_NAME)/main.go ./main.go
	@-$(SWAG) i --parseDependency --generalInfo ./main.go --dir ./ --exclude deepdiffgo,transx/examples --output ./api
	@rm ./main.go
	@echo "Generated Swagger API documentation!"

api-guide: ## Generate API guide using AI (Usage: make api-guide API_PATH=/migration/ns/{nsId}/mci)
	@./scripts/ask-ai-api-guide.sh "$(API_PATH)"

# build: lint swag ## Build the binary file for amd64
build: ## Build the binary file for amd64
	@echo "Building the binary for amd64..."
	@cd cmd/$(MODULE_NAME) && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 $(GO) build -o $(MODULE_NAME) main.go
	@echo "Build finished!"

# arm: lint swag ## Build the binary file for ARM
arm: ## Build the binary file for ARM
	@echo "Building the binary for ARM..."
	@cd cmd/$(MODULE_NAME) && CGO_ENABLED=0 GOOS=linux GOARCH=arm $(GO) build -o $(MODULE_NAME)-arm main.go
	@echo "Build finished!"

# prod: lint swag ## Build the binary file for production
prod: ## Build the binary file for production
	@echo "Building the binary for amd64 production..."
# Note - Using cgo write normal Go code that imports a pseudo-package "C". I may not need on cross-compiling.
# Note - You can find possible platforms by 'go tool dist list' for GOOS and GOARCH
# Note - Using the -ldflags parameter can help set variable values at compile time.
# Note - Using the -s and -w linker flags can strip the debugging information.	
	@cd cmd/$(MODULE_NAME) && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 $(GO) build -ldflags '-s -w' -tags $(MODULE_NAME) -v -o $(MODULE_NAME) main.go
	@echo "Build finished!"

run: build ## Run the built binary
	@echo "Running the binary..."
	@source conf/setup.env; \
	cd cmd/$(MODULE_NAME) && \
	(./$(MODULE_NAME) || { echo "Trying with sudo..."; sudo ./$(MODULE_NAME); })

stop: ## Stop the built binary
	@echo "Stopping the binary..."
	@sudo killall $(MODULE_NAME) 2>/dev/null || true
	@echo "Stopped!"

clean: ## Remove previous build
	@echo "Cleaning build..."
	@rm -f coverage.out
	@rm -f api/docs.go api/swagger.*
	@cd cmd/$(MODULE_NAME) && $(GO) clean
	@cd cmd/test-cli/infra && $(GO) clean
	@cd cmd/test-cli/infra-with-data-disk && $(GO) clean
	@cd cmd/test-cli/infra-with-nlb && $(GO) clean
	@cd cmd/test-cli/object-storage && $(GO) clean
	@cd cmd/test-cli/data && $(GO) clean
	@cd cmd/test-cli/async && $(GO) clean
	@cd cmd/test-cli/rate-limiting && $(GO) clean
	@cd cmd/test-cli/multi-infra-recommendation && $(GO) clean
	@cd cmd/test-cli/gpu-recommendation && $(GO) clean
	@cd cmd/test-cli/gpu-nlb-recommendation && $(GO) clean
	@cd cmd/test-cli/k8s-infra && $(GO) clean
	@cd cmd/test-cli/rdbms && $(GO) clean
	@cd cmd/test-cli/varifyx && $(GO) clean
	@cd cmd/aimx && $(GO) clean
	@echo "Cleaned!"

test-infra: ## Run the infra migration test CLI for all CSP-Region pairs
	@echo "Running infra migration test CLI..."
	@if [ ! -f cmd/test-cli/infra/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/infra/testconf/template-test-config.yaml cmd/test-cli/infra/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template. Edit it before running."; \
	fi
	@cd cmd/test-cli/infra && $(GO) run main.go -config testconf/test-config.yaml

test-rdbms: ## Run the managed RDBMS test CLI for target CSPs
	@echo "Running managed RDBMS test CLI..."
	@if [ ! -f cmd/test-cli/rdbms/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/rdbms/testconf/template-test-config.yaml cmd/test-cli/rdbms/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template. Edit it before running."; \
	fi
	@cd cmd/test-cli/rdbms && $(GO) run main.go -config testconf/test-config.yaml

test-infra-with-nlb: ## Run the infra-with-nlb migration test CLI for all CSP-Region pairs
	@echo "Running infra-with-nlb migration test CLI..."
	@if [ ! -f cmd/test-cli/infra-with-nlb/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/infra-with-nlb/testconf/template-test-config.yaml cmd/test-cli/infra-with-nlb/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template. Edit it before running."; \
	fi
	@cd cmd/test-cli/infra-with-nlb && $(GO) run main.go -config testconf/test-config.yaml

test-infra-with-data-disk-readonly: ## Run Stage 0 read-only disk checks across all configured CSPs
	@echo "Running infra-with-data-disk read-only checks..."
	@if [ ! -f cmd/test-cli/infra-with-data-disk/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/infra-with-data-disk/testconf/template-test-config.yaml cmd/test-cli/infra-with-data-disk/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template."; \
	fi
	@cd cmd/test-cli/infra-with-data-disk && $(GO) run . -config testconf/test-config.yaml -readonly -all

test-infra-with-data-disk: ## Run the infra-with-data-disk migration E2E test CLI
	@echo "Running infra-with-data-disk migration test CLI..."
	@if [ ! -f cmd/test-cli/infra-with-data-disk/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/infra-with-data-disk/testconf/template-test-config.yaml cmd/test-cli/infra-with-data-disk/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template. Edit it before running."; \
	fi
	@cd cmd/test-cli/infra-with-data-disk && $(GO) run . -config testconf/test-config.yaml

varifyx: ## Run VarifyX (variation-based test verifier: Fixed, Vertical, Horizontal, Random + 5W1H issue drafts)
	@echo "Running VarifyX (variation-based test verifier)..."
	@if [ ! -f cmd/test-cli/varifyx/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/varifyx/testconf/template-test-config.yaml cmd/test-cli/varifyx/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template. Edit it before running."; \
	fi
	@if [ ! -f cmd/test-cli/varifyx/testconf/auth-config.json ]; then \
		cp cmd/test-cli/varifyx/testconf/template-auth-config.json cmd/test-cli/varifyx/testconf/auth-config.json; \
	fi
	@cd cmd/test-cli/varifyx && $(GO) run . -config testconf/test-config.yaml $(EXTRA_ARGS)

test-os: ## Run the object storage migration test CLI for all CSP-Region pairs
	@echo "Running object storage migration test CLI..."
	@if [ ! -f cmd/test-cli/object-storage/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/object-storage/testconf/template-test-config.yaml cmd/test-cli/object-storage/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template. Edit it before running."; \
	fi
	@if [ ! -f cmd/test-cli/object-storage/testconf/auth-config.json ]; then \
		cp cmd/test-cli/object-storage/testconf/template-auth-config.json cmd/test-cli/object-storage/testconf/auth-config.json; \
		echo "Created testconf/auth-config.json from template. Edit credentials before running if authentication is enabled."; \
	fi
	@cd cmd/test-cli/object-storage && $(GO) run main.go -config testconf/test-config.yaml

test-data: ## Run the data migration test CLI for all CSP-Region pairs
	@echo "Running data migration test CLI..."
	@if [ ! -f cmd/test-cli/data/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/data/testconf/template-test-config.yaml cmd/test-cli/data/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template. Edit it before running."; \
	fi
	@cd cmd/test-cli/data && $(GO) run main.go -config testconf/test-config.yaml

test-async: ## Run the async response test CLI (recommend -> poll -> get -> migrate -> poll -> get -> delete -> poll -> get)
	@echo "Running async response test CLI..."
	@if [ ! -f cmd/test-cli/async/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/async/testconf/template-test-config.yaml cmd/test-cli/async/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template. Edit it before running."; \
	fi
	@cd cmd/test-cli/async && $(GO) run main.go -config testconf/test-config.yaml

test-rate-limiting: ## Run the rate limiting test CLI (retrieval burst + concurrent deletion)
	@echo "Running rate limiting test CLI..."
	@if [ ! -f cmd/test-cli/rate-limiting/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/rate-limiting/testconf/template-test-config.yaml cmd/test-cli/rate-limiting/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template. Edit it before running."; \
	fi
	@cd cmd/test-cli/rate-limiting && $(GO) run main.go -config testconf/test-config.yaml

test-multi-infra-recommendation: ## Run the multi-target infra recommendation test CLI (multiInfra / multiInfraWithNlb)
	@echo "Running multi-infra recommendation test CLI..."
	@if [ ! -f cmd/test-cli/multi-infra-recommendation/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/multi-infra-recommendation/testconf/template-test-config.yaml cmd/test-cli/multi-infra-recommendation/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template. Edit it before running."; \
	fi
	@cd cmd/test-cli/multi-infra-recommendation && $(GO) run main.go -config testconf/test-config.yaml

test-gpu-recommendation: ## Run the GPU infrastructure recommendation test CLI for target CSPs
	@echo "Running GPU infrastructure recommendation test CLI..."
	@if [ ! -f cmd/test-cli/gpu-recommendation/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/gpu-recommendation/testconf/template-test-config.yaml cmd/test-cli/gpu-recommendation/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template. Edit it before running."; \
	fi
	@if [ ! -f cmd/test-cli/gpu-recommendation/testconf/auth-config.json ]; then \
		cp cmd/test-cli/gpu-recommendation/testconf/template-auth-config.json cmd/test-cli/gpu-recommendation/testconf/auth-config.json; \
	fi
	@cd cmd/test-cli/gpu-recommendation && $(GO) run main.go -config testconf/test-config.yaml

test-gpu-nlb-recommendation: ## Run the SW-absent GPU+NLB recommendation benchmark CLI
	@echo "Running GPU+NLB infrastructure recommendation benchmark CLI..."
	@if [ ! -f cmd/test-cli/gpu-nlb-recommendation/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/gpu-nlb-recommendation/testconf/template-test-config.yaml cmd/test-cli/gpu-nlb-recommendation/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template. Edit it before running."; \
	fi
	@if [ ! -f cmd/test-cli/gpu-nlb-recommendation/testconf/auth-config.json ]; then \
		cp cmd/test-cli/gpu-nlb-recommendation/testconf/template-auth-config.json cmd/test-cli/gpu-nlb-recommendation/testconf/auth-config.json; \
	fi
	@cd cmd/test-cli/gpu-nlb-recommendation && $(GO) run main.go -config testconf/test-config.yaml

test-k8s-infra: ## Run the unified K8s infra test CLI (recommendation, validation, or migration mode)
	@echo "Running K8s infra test CLI..."
	@if [ ! -f cmd/test-cli/k8s-infra/testconf/test-config.yaml ]; then \
		cp cmd/test-cli/k8s-infra/testconf/template-test-config.yaml cmd/test-cli/k8s-infra/testconf/test-config.yaml; \
		echo "Created testconf/test-config.yaml from template. Edit it before running."; \
	fi
	@cd cmd/test-cli/k8s-infra && $(GO) run . -config testconf/test-config.yaml $(EXTRA_ARGS)

test-k8s-infra-recommendation: ## Run the K8s infra test CLI in recommendation mode (alias)
	@$(MAKE) test-k8s-infra EXTRA_ARGS="-mode recommendation"

test-k8s-infra-migration: ## Run the K8s infra test CLI in migration mode (alias)
	@$(MAKE) test-k8s-infra EXTRA_ARGS="-mode migration"

test-aimx: ## Run AIMX (AI Migration X) GPU & AI service migration prototype CLI (Usage: make test-aimx EXTRA_ARGS="-config testconf/kotaemon-config.yaml -mode setup-source")
	@echo "Running AIMX (AI Migration X) CLI..."
	@if [ ! -f cmd/aimx/testconf/auth-config.json ]; then \
		cp cmd/aimx/testconf/template-auth-config.json cmd/aimx/testconf/auth-config.json; \
		echo "Created cmd/aimx/testconf/auth-config.json from template."; \
	fi
	@if [ ! -f cmd/aimx/testconf/test-config.yaml ]; then \
		cp cmd/aimx/testconf/template-test-config.yaml cmd/aimx/testconf/test-config.yaml; \
		echo "Created cmd/aimx/testconf/test-config.yaml from template."; \
	fi
	@if [ ! -f cmd/aimx/testconf/kotaemon-config.yaml ]; then \
		cp cmd/aimx/testconf/template-kotaemon-config.yaml cmd/aimx/testconf/kotaemon-config.yaml; \
		echo "Created cmd/aimx/testconf/kotaemon-config.yaml from template."; \
	fi
	@cd cmd/aimx && $(GO) run . -config testconf/test-config.yaml $(EXTRA_ARGS)

test-aimx-kotaemon: ## Run AIMX CLI with Kotaemon + Ollama (gemma4:e2b + bge-m3) preset (Usage: make test-aimx-kotaemon EXTRA_ARGS="-mode setup-source")
	@$(MAKE) test-aimx EXTRA_ARGS="-config testconf/kotaemon-config.yaml $(EXTRA_ARGS)"

test-data-clean: ## Clean up data migration test artifacts
	@echo "Cleaning data migration test artifacts..."
	@rm -rf cmd/test-cli/data/dummydata
	@rm -rf cmd/test-cli/data/test-result
	@rm -rf cmd/test-cli/data/log
	@echo "Cleaned!"

prepare-volumes: ## Create bind-mount directories with correct ownership
	@echo "Preparing container-volume directories in deployments/docker-compose/data/..."
	@mkdir -p \
		deployments/docker-compose/data/cb-tumblebug-container/meta_db \
		deployments/docker-compose/data/cb-tumblebug-container/log \
		deployments/docker-compose/data/cb-spider-container/meta_db \
		deployments/docker-compose/data/cb-spider-container/log \
		deployments/docker-compose/data/etcd/data \
		deployments/docker-compose/data/openbao-data \
		deployments/docker-compose/data/openbao-honeybee-data \
		deployments/docker-compose/data/cm-honeybee-container/data \
		deployments/docker-compose/data/cm-honeybee-container/db \
		deployments/docker-compose/data/mc-terrarium-container/.terrarium \
		deployments/docker-compose/data/cm-beetle-container/db/artifacts \
		deployments/docker-compose/data/cm-beetle-container/postgres \
		deployments/docker-compose/data/cm-beetle-container/log \
		2>/dev/null || \
	sudo mkdir -p \
		deployments/docker-compose/data/cb-tumblebug-container/meta_db \
		deployments/docker-compose/data/cb-tumblebug-container/log \
		deployments/docker-compose/data/cb-spider-container/meta_db \
		deployments/docker-compose/data/cb-spider-container/log \
		deployments/docker-compose/data/etcd/data \
		deployments/docker-compose/data/openbao-data \
		deployments/docker-compose/data/openbao-honeybee-data \
		deployments/docker-compose/data/cm-honeybee-container/data \
		deployments/docker-compose/data/cm-honeybee-container/db \
		deployments/docker-compose/data/mc-terrarium-container/.terrarium \
		deployments/docker-compose/data/cm-beetle-container/db/artifacts \
		deployments/docker-compose/data/cm-beetle-container/postgres \
		deployments/docker-compose/data/cm-beetle-container/log
	@# Fix ownership for mc-terrarium volume (container runs as appuser, uid 1000)
	@if [ "$$(stat -c '%u' deployments/docker-compose/data/mc-terrarium-container/.terrarium 2>/dev/null)" != "$$(id -u)" ]; then \
		echo "Fixing ownership of mc-terrarium volume..."; \
		sudo chown -R $$(id -u):$$(id -g) deployments/docker-compose/data/mc-terrarium-container/.terrarium; \
	fi
	@# Ensure deployments/docker-compose/.env exists
	@if [ ! -f deployments/docker-compose/.env ]; then \
		echo "Creating deployments/docker-compose/.env from .env.example..."; \
		cp deployments/docker-compose/.env.example deployments/docker-compose/.env; \
	fi
	@echo "Prepared!"

up: compose # Build and up services by docker compose

up-no-cache: compose-no-cache ## Build all services with no-cache and up by docker compose

dev-ui: ## Run UI dev server locally with hot-reload (run 'make up' first to start backends)
	@echo "Stopping containerised UI if running..."
	@docker stop cm-beetle-ui 2>/dev/null || true
	@echo "Installing UI dependencies (if needed)..."
	@cd ui && npm install
	@echo "Starting Next.js dev server with hot-reload at http://localhost:3000"
	@echo "  (reads ui/.env.local — backends expected on localhost ports)"
	@cd ui && CHOKIDAR_USEPOLLING=true WATCHPACK_POLLING=true TURBOPACK_ROOT=$$(pwd) npm run dev

down: compose-down # Down services by docker compose

# ===== Initialization =====
SHELL := /bin/bash

init: ## Run initialization sequence (credential registration for OpenBao and Tumblebug)
	@chmod +x ./deployments/docker-compose/scripts/multi-init.sh 2>/dev/null || true
	@./deployments/docker-compose/scripts/multi-init.sh

init-openbao: ## Initialize OpenBao (one-time setup: generate unseal key + root token)
	@echo "Initializing OpenBao..."
	@chmod +x ./deployments/docker-compose/openbao/openbao-init.sh 2>/dev/null || true
	@./deployments/docker-compose/openbao/openbao-init.sh

unseal: ## Unseal OpenBao (needed after every container restart)
	@echo "Trying to unseal OpenBao (if not already unsealed)..."
	@chmod +x ./deployments/docker-compose/openbao/openbao-unseal.sh 2>/dev/null || true
	@./deployments/docker-compose/openbao/openbao-unseal.sh || true

logs: ## Follow Docker Compose logs (docker compose logs -f)
	@cd deployments/docker-compose && docker compose logs -f

status: ## Show status of Docker Compose services (docker compose ps)
	@cd deployments/docker-compose && docker compose ps --format "table {{.Name}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}"

ps: status ## Alias for status

compose: prepare-volumes ## Build and up services by docker compose
	@echo "Starting OpenBao..."
	@cd deployments/docker-compose && docker compose up -d openbao
	@if [ ! -f deployments/docker-compose/.env ] || ! grep -qE '^VAULT_TOKEN=.+' deployments/docker-compose/.env 2>/dev/null; then \
		echo "VAULT_TOKEN not found: running first-time OpenBao initialization..."; \
		bash deployments/docker-compose/openbao/openbao-init.sh; \
	fi
	@$(MAKE) unseal
	@echo "Building and starting all services by docker compose..."
	@cd deployments/docker-compose && DOCKER_BUILDKIT=1 docker compose up --build

compose-no-cache: prepare-volumes ## Build all services with no-cache and up by docker compose
	@echo "Starting OpenBao..."
	@cd deployments/docker-compose && docker compose up -d openbao
	@if [ ! -f deployments/docker-compose/.env ] || ! grep -qE '^VAULT_TOKEN=.+' deployments/docker-compose/.env 2>/dev/null; then \
		echo "VAULT_TOKEN not found: running first-time OpenBao initialization..."; \
		bash deployments/docker-compose/openbao/openbao-init.sh; \
	fi
	@$(MAKE) unseal
	@echo "Building all services with no-cache..."
	@cd deployments/docker-compose && DOCKER_BUILDKIT=1 docker compose build --no-cache
	@echo "Starting all services by docker compose..."
	@cd deployments/docker-compose && docker compose up

compose-down: ## Down services by docker compose
	@echo "Removing services by docker compose..."
	@cd deployments/docker-compose && docker compose down	

clean-db: compose-down ## Clean all database metadata and persistent data (excluding OpenBao)
	@echo "Running cleanDB script..."
	@chmod +x ./deployments/docker-compose/scripts/cleanDB.sh 2>/dev/null || true
	@./deployments/docker-compose/scripts/cleanDB.sh

clean-all: compose-down clean-db ## Full reset including OpenBao (requires re-init)
	@echo "Cleaning OpenBao configuration and secrets..."
	@sudo rm -rf deployments/docker-compose/data/openbao-data/ deployments/docker-compose/data/openbao-honeybee-data/
	@find deployments/docker-compose/openbao/secrets -type f ! -name ".gitkeep" -delete
	@sed -i 's/^VAULT_TOKEN=.*/VAULT_TOKEN=/' deployments/docker-compose/.env 2>/dev/null || true
	@echo "Cleaned! Run 'make up' to re-initialize."

apidiff: ## Compare Swagger API differences (Usage: make apidiff <old_ver> [new_ver] [OPTS="..."])
	@OLD_VER=$(word 2,$(MAKECMDGOALS)); \
	NEW_VER=$(word 3,$(MAKECMDGOALS)); \
	if [ -z "$$OLD_VER" ]; then \
		echo "Error: Please specify at least the old version"; \
		echo "Usage: make apidiff <old_ver> [new_ver] [OPTS=\"...\"]"; \
		echo "Example 1: make apidiff v0.4.0 (Compare v0.4.0 with local)"; \
		echo "Example 2: make apidiff v0.4.0 v0.4.1 (Compare v0.4.0 with v0.4.1)"; \
		echo "Example 3: make apidiff v0.4.0 OPTS=\"-f markdown -o api/diff.md\""; \
		exit 1; \
	fi; \
	OLD_URL="https://raw.githubusercontent.com/cloud-barista/cm-beetle/$$OLD_VER/api/swagger.yaml"; \
	if [ -z "$$NEW_VER" ]; then \
		NEW_SPEC="api/swagger.yaml"; \
		echo "Comparing $$OLD_VER (remote) with local api/swagger.yaml..."; \
	else \
		NEW_SPEC="https://raw.githubusercontent.com/cloud-barista/cm-beetle/$$NEW_VER/api/swagger.yaml"; \
		echo "Comparing $$OLD_VER (remote) with $$NEW_VER (remote)..."; \
	fi; \
	echo "Running deepdiffgo..."; \
	go run deepdiffgo/cmd/deepdiffgo/main.go $$OLD_URL $$NEW_SPEC $(OPTS)

# Dummy targets to prevent make from interpreting branch names as targets
%:
	@:

help: ## Display this help screen
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-30s\033[0m %s\n", $$1, $$2}'
