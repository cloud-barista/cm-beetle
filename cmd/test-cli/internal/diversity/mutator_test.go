package diversity

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func sampleValidConfig() Config {
	return Config{
		Beetle: BeetleConfig{
			Endpoint:    "http://127.0.0.1:8056",
			NamespaceID: "mig01",
		},
		Execution: ExecutionConfig{
			Tier:                   TierDryRun,
			AbortCspOnOrphan:       true,
			PollIntervalSeconds:    10,
			MaxConsecutiveFailures: 5,
			Budget: BudgetConfig{
				MaxTotalCases:       20,
				MaxTotalVcpuPerCase: 16,
			},
		},
		Targets: []TargetConfig{
			{CSP: "aws", Regions: []string{"ap-northeast-2", "us-east-1"}, Enabled: true},
			{CSP: "azure", Regions: []string{"koreasouth"}, Enabled: true},
		},
		Scenarios: ScenariosConfig{
			Modes:       []string{ModeVertical, ModeHorizontal, ModeRandom},
			Seed:        20261209,
			RandomCases: 5,
			Ranges: RangesConfig{
				Nodes:         RangeBound{Min: 1, Max: 3},
				VCPU:          RangeBound{Min: 1, Max: 8},
				MemoryGB:      RangeBound{Min: 2, Max: 16},
				RootDiskGB:    RangeBound{Min: 30, Max: 100},
				DataDiskCount: RangeBound{Min: 0, Max: 2},
				DataDiskGB:    RangeBound{Min: 10, Max: 50},
			},
		},
	}
}

func TestConfig_ValidationGuardrails(t *testing.T) {
	cfg := sampleValidConfig()
	if err := cfg.Validate(); err != nil {
		t.Fatalf("unexpected validation error: %v", err)
	}

	badPoll := cfg
	badPoll.Execution.PollIntervalSeconds = 5
	if err := badPoll.Validate(); err == nil {
		t.Fatalf("expected error for PollIntervalSeconds=5")
	}

	badAutoLive := cfg
	badAutoLive.Execution.Tier = TierLive
	badAutoLive.Scenarios.AutoDiscoverRegions = true
	if err := badAutoLive.Validate(); err == nil {
		t.Fatalf("expected error for AutoDiscoverRegions in live tier")
	}

	badRanges := cfg
	badRanges.Scenarios.Ranges.VCPU = RangeBound{Min: 8, Max: 4}
	if err := badRanges.Validate(); err == nil {
		t.Fatalf("expected error for inverted VCPU range")
	}

	badMode := cfg
	badMode.Scenarios.Modes = []string{"unknown-mode"}
	if err := badMode.Validate(); err == nil {
		t.Fatalf("expected error for unknown mode")
	}

	emptyModes := cfg
	emptyModes.Scenarios.Modes = nil
	if err := emptyModes.Validate(); err == nil {
		t.Fatalf("expected error for empty modes")
	}
}

func TestGenerateCases_DeterministicBudgetAndReplay(t *testing.T) {
	cfg := sampleValidConfig()

	c1, err := GenerateCases("run-test", cfg, nil)
	if err != nil {
		t.Fatalf("GenerateCases c1 failed: %v", err)
	}
	c2, err := GenerateCases("run-test", cfg, nil)
	if err != nil {
		t.Fatalf("GenerateCases c2 failed: %v", err)
	}

	if len(c1) == 0 {
		t.Fatalf("expected non-empty generated cases")
	}
	if len(c1) > cfg.Execution.Budget.MaxTotalCases {
		t.Errorf("expected len(c1) <= %d, got %d", cfg.Execution.Budget.MaxTotalCases, len(c1))
	}
	if !reflect.DeepEqual(c1, c2) {
		t.Errorf("expected deterministic cases, got mismatch between runs")
	}

	for _, c := range c1 {
		if c.TotalVCPU > cfg.Execution.Budget.MaxTotalVcpuPerCase {
			t.Errorf("expected TotalVCPU <= %d, got %d", cfg.Execution.Budget.MaxTotalVcpuPerCase, c.TotalVCPU)
		}
		if c.NodeCount < cfg.Scenarios.Ranges.Nodes.Min {
			t.Errorf("expected NodeCount >= %d, got %d", cfg.Scenarios.Ranges.Nodes.Min, c.NodeCount)
		}
		if c.NodeCount > cfg.Scenarios.Ranges.Nodes.Max {
			t.Errorf("expected NodeCount <= %d, got %d", cfg.Scenarios.Ranges.Nodes.Max, c.NodeCount)
		}
		if !strings.Contains(c.ReplayCommand, "./cmd/test-cli/varifyx") {
			t.Errorf("expected ReplayCommand to contain ./cmd/test-cli/varifyx, got %q", c.ReplayCommand)
		}
		if !strings.Contains(c.Infra.Nodes[0].Hostname, "varifyx-") {
			t.Errorf("expected Hostname to contain varifyx-, got %q", c.Infra.Nodes[0].Hostname)
		}
		if !strings.Contains(c.Infra.Nodes[0].MachineId, "varifyx-") {
			t.Errorf("expected MachineId to contain varifyx-, got %q", c.Infra.Nodes[0].MachineId)
		}
	}

	replayed, err := FindReplayCase("run-test", c1[0].CaseID, cfg, nil)
	if err != nil {
		t.Fatalf("FindReplayCase failed: %v", err)
	}
	if !reflect.DeepEqual(c1[0], replayed) {
		t.Errorf("replayed case mismatch: got %+v, want %+v", replayed, c1[0])
	}
}

func TestGenerateCases_LiveBlocksExpensiveWithoutOptIn(t *testing.T) {
	cfg := sampleValidConfig()
	cfg.Execution.Tier = TierLive
	cfg.Execution.AllowExpensiveLive = false

	cases, err := GenerateCases("run-live", cfg, nil)
	if err != nil {
		t.Fatalf("GenerateCases failed: %v", err)
	}
	for _, c := range cases {
		if c.Pipeline == PipelineGPU {
			t.Errorf("unexpected GPU pipeline in live tier without opt-in")
		}
		if c.Pipeline == PipelineK8s {
			t.Errorf("unexpected K8s pipeline in live tier without opt-in")
		}
		if len(c.Infra.Nodes[0].GPUCards) != 0 {
			t.Errorf("expected empty GPUCards, got %+v", c.Infra.Nodes[0].GPUCards)
		}
		if c.Infra.K8sCluster != nil {
			t.Errorf("expected nil K8sCluster, got %+v", c.Infra.K8sCluster)
		}
	}
}

func TestGenerateCases_FixedModeLoadsBaseRequestFile(t *testing.T) {
	fixturePath := filepath.Join(t.TempDir(), "base-req.json")
	fixture := `{"onpremiseInfraModel":{"nodes":[{"hostname":"fixture-node-01","machineId":"fx-1","cpu":{"cpus":2,"cores":4,"threads":8},"memory":{"totalSize":32}}]}}`
	if err := os.WriteFile(fixturePath, []byte(fixture), 0600); err != nil {
		t.Fatalf("WriteFile failed: %v", err)
	}

	cfg := sampleValidConfig()
	cfg.Scenarios.Modes = []string{ModeFixed}
	cfg.Scenarios.BaseRequestFile = fixturePath

	cases, err := GenerateCases("run-fixed", cfg, nil)
	if err != nil {
		t.Fatalf("GenerateCases failed: %v", err)
	}
	if len(cases) != 3 {
		t.Fatalf("expected 3 cases, got %d", len(cases))
	}
	if cases[0].Axis != ModeFixed {
		t.Errorf("expected Axis %q, got %q", ModeFixed, cases[0].Axis)
	}
	if cases[0].Infra.Nodes[0].Hostname != "fixture-node-01" {
		t.Errorf("expected Hostname %q, got %q", "fixture-node-01", cases[0].Infra.Nodes[0].Hostname)
	}
	if cases[0].TotalVCPU != 16 {
		t.Errorf("expected TotalVCPU 16, got %d", cases[0].TotalVCPU)
	}

	cfg.Scenarios.BaseRequestFile = filepath.Join(t.TempDir(), "missing.json")
	_, err = GenerateCases("run-fixed-missing", cfg, nil)
	if err == nil {
		t.Fatalf("expected error for missing BaseRequestFile")
	}
}

func TestGenerateCases_FixedCombinedWithVariableModes(t *testing.T) {
	fixturePath := filepath.Join(t.TempDir(), "base-req.json")
	fixture := `{"onpremiseInfraModel":{"nodes":[{"hostname":"fixture-node-01","machineId":"fx-1","cpu":{"cpus":1,"cores":2,"threads":2},"memory":{"totalSize":4}}]}}`
	if err := os.WriteFile(fixturePath, []byte(fixture), 0600); err != nil {
		t.Fatalf("WriteFile failed: %v", err)
	}

	cfg := sampleValidConfig()
	cfg.Scenarios.Modes = []string{ModeFixed, ModeVertical, ModeRandom}
	cfg.Scenarios.BaseRequestFile = fixturePath
	cfg.Scenarios.RandomCases = 2

	cases, err := GenerateCases("run-mixed", cfg, nil)
	if err != nil {
		t.Fatalf("GenerateCases failed: %v", err)
	}
	if len(cases) <= 4 {
		t.Fatalf("expected len(cases) > 4, got %d", len(cases))
	}
	if cases[0].Axis != ModeFixed {
		t.Errorf("expected Axis %q, got %q", ModeFixed, cases[0].Axis)
	}

	seenAxes := map[string]bool{}
	for _, c := range cases {
		seenAxes[c.Axis] = true
	}
	if !seenAxes[ModeFixed] {
		t.Errorf("expected ModeFixed in seenAxes")
	}
	if !seenAxes[ModeVertical] {
		t.Errorf("expected ModeVertical in seenAxes")
	}
	if !seenAxes[ModeRandom] {
		t.Errorf("expected ModeRandom in seenAxes")
	}
}

func TestGenerateCases_MiddlewarePipelinesInDryRunAndLive(t *testing.T) {
	cfg := sampleValidConfig()
	cfg.Scenarios.Modes = []string{ModeVertical}
	cfg.Targets = []TargetConfig{
		{CSP: "aws", Regions: []string{"ap-northeast-2", "us-east-1"}, Enabled: true},
		{CSP: "azure", Regions: []string{"koreasouth", "koreacentral"}, Enabled: true},
		{CSP: "gcp", Regions: []string{"asia-northeast3", "us-central1"}, Enabled: true},
		{CSP: "alibaba", Regions: []string{"ap-northeast-2", "ap-southeast-1"}, Enabled: true},
	}

	dryCases, err := GenerateCases("run-mw-dry", cfg, nil)
	if err != nil {
		t.Fatalf("GenerateCases dry failed: %v", err)
	}
	var seenRDBMS, seenStorage bool
	for _, c := range dryCases {
		if c.Pipeline == PipelineRDBMS {
			seenRDBMS = true
			if c.RDBMS == nil {
				t.Fatalf("expected non-nil RDBMS")
			}
			if len(c.RDBMS.SourceRDBMSInstances) == 0 {
				t.Fatalf("expected non-empty SourceRDBMSInstances")
			}
		}
		if c.Pipeline == PipelineObjectStorage {
			seenStorage = true
			if c.ObjectStorage == nil {
				t.Fatalf("expected non-nil ObjectStorage")
			}
			if len(c.ObjectStorage.SourceObjectStorages) == 0 {
				t.Fatalf("expected non-empty SourceObjectStorages")
			}
		}
	}
	if !seenRDBMS {
		t.Errorf("expected PipelineRDBMS in dryCases")
	}
	if !seenStorage {
		t.Errorf("expected PipelineObjectStorage in dryCases")
	}

	cfg.Execution.Tier = TierLive
	liveCases, err := GenerateCases("run-mw-live", cfg, nil)
	if err != nil {
		t.Fatalf("GenerateCases live failed: %v", err)
	}
	for _, c := range liveCases {
		if c.Pipeline == PipelineRDBMS {
			t.Errorf("unexpected PipelineRDBMS in liveCases")
		}
		if c.Pipeline == PipelineObjectStorage {
			t.Errorf("unexpected PipelineObjectStorage in liveCases")
		}
	}
}
