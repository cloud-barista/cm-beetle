// Package diversity provides bounded Vertical, Horizontal, and Random test case generation.
package diversity

import (
	"fmt"
	"os"
	"strings"

	"gopkg.in/yaml.v3"
)

// Execution tier constants.
const (
	TierDryRun = "dry-run"
	TierLive   = "live"
)

// Scenario mode constants.
const (
	ModeFixed      = "fixed"
	ModeVertical   = "vertical"
	ModeHorizontal = "horizontal"
	ModeRandom     = "random"
)

// Config holds the Varifier scenario test configuration.
type Config struct {
	Beetle    BeetleConfig    `yaml:"beetle" json:"beetle"`
	Execution ExecutionConfig `yaml:"execution" json:"execution"`
	Targets   []TargetConfig  `yaml:"targets" json:"targets"`
	Scenarios ScenariosConfig `yaml:"scenarios" json:"scenarios"`
	Report    ReportConfig    `yaml:"report" json:"report"`
}

// BeetleConfig configures CM-Beetle and CB-Tumblebug API connectivity.
type BeetleConfig struct {
	Endpoint          string `yaml:"endpoint" json:"endpoint"`
	TumblebugEndpoint string `yaml:"tumblebugEndpoint,omitempty" json:"tumblebugEndpoint,omitempty"`
	NamespaceID       string `yaml:"namespaceId" json:"namespaceId"`
	AuthConfigFile    string `yaml:"authConfigFile" json:"authConfigFile"`
}

// ExecutionConfig controls execution tier, parallelism, polling guardrails, and cost budgets.
type ExecutionConfig struct {
	Tier                   string         `yaml:"tier" json:"tier"`
	ValidateInDryRun       bool           `yaml:"validateInDryRun" json:"validateInDryRun"`
	AllowExpensiveLive     bool           `yaml:"allowExpensiveLive" json:"allowExpensiveLive"`
	AbortCspOnOrphan       bool           `yaml:"abortCspOnOrphan" json:"abortCspOnOrphan"`
	Parallel               ParallelConfig `yaml:"parallel" json:"parallel"`
	PollIntervalSeconds    int            `yaml:"pollIntervalSeconds" json:"pollIntervalSeconds"`
	MaxConsecutiveFailures int            `yaml:"maxConsecutiveFailures" json:"maxConsecutiveFailures"`
	Budget                 BudgetConfig   `yaml:"budget" json:"budget"`
}

// ParallelConfig controls concurrent CSP/case execution.
type ParallelConfig struct {
	Enabled           bool `yaml:"enabled" json:"enabled"`
	MaxWorkers        int  `yaml:"maxWorkers" json:"maxWorkers"`
	StartDelaySeconds int  `yaml:"startDelaySeconds" json:"startDelaySeconds"`
}

// BudgetConfig enforces hard upper bounds on case count and vCPU per case.
type BudgetConfig struct {
	MaxTotalCases       int `yaml:"maxTotalCases" json:"maxTotalCases"`
	MaxTotalVcpuPerCase int `yaml:"maxTotalVcpuPerCase" json:"maxTotalVcpuPerCase"`
}

// TargetConfig specifies a CSP and its candidate regions and zones.
type TargetConfig struct {
	CSP     string   `yaml:"csp" json:"csp"`
	Regions []string `yaml:"regions" json:"regions"`
	Zones   []string `yaml:"zones" json:"zones"`
	Enabled bool     `yaml:"enabled" json:"enabled"`
}

// ScenariosConfig controls fixed and variable scenario modes, deterministic seed, and resource ranges.
type ScenariosConfig struct {
	Modes               []string     `yaml:"modes" json:"modes"`
	BaseRequestFile     string       `yaml:"baseRequestFile,omitempty" json:"baseRequestFile,omitempty"`
	AutoDiscoverRegions bool         `yaml:"autoDiscoverRegions" json:"autoDiscoverRegions"`
	Seed                int64        `yaml:"seed" json:"seed"`
	RandomCases         int          `yaml:"randomCases" json:"randomCases"`
	Ranges              RangesConfig `yaml:"ranges" json:"ranges"`
}

// RangeBound defines an inclusive [Min, Max] integer bound.
type RangeBound struct {
	Min int `yaml:"min" json:"min"`
	Max int `yaml:"max" json:"max"`
}

// RangesConfig constrains scenario resource generation across modes.
type RangesConfig struct {
	Nodes         RangeBound `yaml:"nodes" json:"nodes"`
	VCPU          RangeBound `yaml:"vcpu" json:"vcpu"`
	MemoryGB      RangeBound `yaml:"memoryGb" json:"memoryGb"`
	RootDiskGB    RangeBound `yaml:"rootDiskGb" json:"rootDiskGb"`
	DataDiskCount RangeBound `yaml:"dataDiskCount" json:"dataDiskCount"`
	DataDiskGB    RangeBound `yaml:"dataDiskGb" json:"dataDiskGb"`
}

// ReportConfig configures Markdown/JSON output and optional Beetle DB persistence.
type ReportConfig struct {
	OutputDir           string `yaml:"outputDir" json:"outputDir"`
	GenerateIssueDrafts bool   `yaml:"generateIssueDrafts" json:"generateIssueDrafts"`
	SaveToBeetleDb      bool   `yaml:"saveToBeetleDb" json:"saveToBeetleDb"`
	SaveArtifactsOnFail bool   `yaml:"saveArtifactsOnFail" json:"saveArtifactsOnFail"`
}

// LoadConfig reads and validates a diversity test YAML configuration file.
func LoadConfig(path string) (Config, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return Config{}, fmt.Errorf("failed to read config '%s': %w", path, err)
	}
	var cfg Config
	if err := yaml.Unmarshal(data, &cfg); err != nil {
		return Config{}, fmt.Errorf("failed to parse config '%s': %w", path, err)
	}
	if err := cfg.Validate(); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

// Validate enforces explicit configuration invariants and hard safety guardrails.
func (c Config) Validate() error {
	if strings.TrimSpace(c.Beetle.Endpoint) == "" {
		return fmt.Errorf("beetle.endpoint is required")
	}
	if strings.TrimSpace(c.Beetle.NamespaceID) == "" {
		return fmt.Errorf("beetle.namespaceId is required")
	}
	tier := strings.ToLower(strings.TrimSpace(c.Execution.Tier))
	if tier != TierDryRun && tier != TierLive {
		return fmt.Errorf("execution.tier must be '%s' or '%s', got '%s'", TierDryRun, TierLive, c.Execution.Tier)
	}
	if c.Execution.PollIntervalSeconds < 10 {
		return fmt.Errorf("execution.pollIntervalSeconds must be >= 10 (got %d) to protect circuit breakers", c.Execution.PollIntervalSeconds)
	}
	if c.Execution.Budget.MaxTotalCases <= 0 {
		return fmt.Errorf("execution.budget.maxTotalCases must be > 0")
	}
	if c.Execution.Budget.MaxTotalVcpuPerCase <= 0 {
		return fmt.Errorf("execution.budget.maxTotalVcpuPerCase must be > 0")
	}
	if c.Execution.Parallel.Enabled && c.Execution.Parallel.MaxWorkers <= 0 {
		return fmt.Errorf("execution.parallel.maxWorkers must be > 0 when parallel is enabled")
	}
	if c.Scenarios.AutoDiscoverRegions && tier == TierLive {
		return fmt.Errorf("scenarios.autoDiscoverRegions is only allowed in '%s' tier", TierDryRun)
	}

	enabledTargets := 0
	for _, t := range c.Targets {
		if !t.Enabled {
			continue
		}
		enabledTargets++
		if strings.TrimSpace(t.CSP) == "" {
			return fmt.Errorf("enabled target has empty csp")
		}
		if len(t.Regions) == 0 && !c.Scenarios.AutoDiscoverRegions {
			return fmt.Errorf("target '%s' requires at least one region unless autoDiscoverRegions is enabled", t.CSP)
		}
	}
	if enabledTargets == 0 {
		return fmt.Errorf("at least one target must have enabled: true")
	}

	if len(c.Scenarios.Modes) == 0 {
		return fmt.Errorf("scenarios.modes must include at least one mode (fixed, vertical, horizontal, random)")
	}
	needsRanges := strings.TrimSpace(c.Scenarios.BaseRequestFile) == ""
	for _, m := range c.Scenarios.Modes {
		norm := strings.ToLower(strings.TrimSpace(m))
		switch norm {
		case ModeFixed:
		case ModeVertical, ModeHorizontal, ModeRandom:
			needsRanges = true
		default:
			return fmt.Errorf("unsupported scenario mode '%s'", m)
		}
	}

	if needsRanges {
		r := c.Scenarios.Ranges
		for name, rb := range map[string]RangeBound{
			"nodes":         r.Nodes,
			"vcpu":          r.VCPU,
			"memoryGb":      r.MemoryGB,
			"rootDiskGb":    r.RootDiskGB,
			"dataDiskCount": r.DataDiskCount,
			"dataDiskGb":    r.DataDiskGB,
		} {
			if rb.Min < 0 || rb.Max < rb.Min {
				return fmt.Errorf("scenarios.ranges.%s is invalid (min=%d, max=%d)", name, rb.Min, rb.Max)
			}
		}
		if r.Nodes.Min < 1 || r.VCPU.Min < 1 || r.MemoryGB.Min < 1 || r.RootDiskGB.Min < 1 {
			return fmt.Errorf("scenarios.ranges nodes, vcpu, memoryGb, and rootDiskGb min values must be >= 1")
		}
	}
	return nil
}
