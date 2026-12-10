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

// Diversity mode constants.
const (
	ModeVertical   = "vertical"
	ModeHorizontal = "horizontal"
	ModeRandom     = "random"
)

// Config holds the equal-depth diversity test configuration.
type Config struct {
	Beetle    BeetleConfig    `yaml:"beetle" json:"beetle"`
	Execution ExecutionConfig `yaml:"execution" json:"execution"`
	Targets   []TargetConfig  `yaml:"targets" json:"targets"`
	Diversity DiversityConfig `yaml:"diversity" json:"diversity"`
	Report    ReportConfig    `yaml:"report" json:"report"`
}

// BeetleConfig configures CM-Beetle API connectivity and base request fixture.
type BeetleConfig struct {
	Endpoint          string `yaml:"endpoint" json:"endpoint"`
	TumblebugEndpoint string `yaml:"tumblebugEndpoint,omitempty" json:"tumblebugEndpoint,omitempty"`
	NamespaceID       string `yaml:"namespaceId" json:"namespaceId"`
	AuthConfigFile    string `yaml:"authConfigFile" json:"authConfigFile"`
	BaseRequestFile   string `yaml:"baseRequestFile" json:"baseRequestFile"`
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
	Execute bool     `yaml:"execute" json:"execute"`
}

// DiversityConfig controls mutation modes, deterministic seed, and resource bounds.
type DiversityConfig struct {
	Enabled             bool         `yaml:"enabled" json:"enabled"`
	Modes               []string     `yaml:"modes" json:"modes"`
	AutoDiscoverRegions bool         `yaml:"autoDiscoverRegions" json:"autoDiscoverRegions"`
	Seed                int64        `yaml:"seed" json:"seed"`
	RandomCases         int          `yaml:"randomCases" json:"randomCases"`
	Bounds              BoundsConfig `yaml:"bounds" json:"bounds"`
}

// RangeBound defines an inclusive [Min, Max] integer bound.
type RangeBound struct {
	Min int `yaml:"min" json:"min"`
	Max int `yaml:"max" json:"max"`
}

// BoundsConfig constrains Vertical, Horizontal, and Random resource generation.
type BoundsConfig struct {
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
	if c.Diversity.AutoDiscoverRegions && tier == TierLive {
		return fmt.Errorf("diversity.autoDiscoverRegions is only allowed in '%s' tier", TierDryRun)
	}

	enabledTargets := 0
	for _, t := range c.Targets {
		if !t.Execute {
			continue
		}
		enabledTargets++
		if strings.TrimSpace(t.CSP) == "" {
			return fmt.Errorf("enabled target has empty csp")
		}
		if len(t.Regions) == 0 && !c.Diversity.AutoDiscoverRegions {
			return fmt.Errorf("target '%s' requires at least one region unless autoDiscoverRegions is enabled", t.CSP)
		}
	}
	if enabledTargets == 0 {
		return fmt.Errorf("at least one target must have execute: true")
	}

	b := c.Diversity.Bounds
	for name, rb := range map[string]RangeBound{
		"nodes":         b.Nodes,
		"vcpu":          b.VCPU,
		"memoryGb":      b.MemoryGB,
		"rootDiskGb":    b.RootDiskGB,
		"dataDiskCount": b.DataDiskCount,
		"dataDiskGb":    b.DataDiskGB,
	} {
		if rb.Min < 0 || rb.Max < rb.Min {
			return fmt.Errorf("diversity.bounds.%s is invalid (min=%d, max=%d)", name, rb.Min, rb.Max)
		}
	}
	if b.Nodes.Min < 1 || b.VCPU.Min < 1 || b.MemoryGB.Min < 1 || b.RootDiskGB.Min < 1 {
		return fmt.Errorf("diversity.bounds nodes, vcpu, memoryGb, and rootDiskGb min values must be >= 1")
	}

	for _, m := range c.Diversity.Modes {
		norm := strings.ToLower(strings.TrimSpace(m))
		if norm != ModeVertical && norm != ModeHorizontal && norm != ModeRandom {
			return fmt.Errorf("unsupported diversity mode '%s'", m)
		}
	}
	return nil
}
