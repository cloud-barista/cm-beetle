package diversity

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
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
	require.NoError(t, cfg.Validate())

	badPoll := cfg
	badPoll.Execution.PollIntervalSeconds = 5
	require.Error(t, badPoll.Validate())

	badAutoLive := cfg
	badAutoLive.Execution.Tier = TierLive
	badAutoLive.Scenarios.AutoDiscoverRegions = true
	require.Error(t, badAutoLive.Validate())

	badRanges := cfg
	badRanges.Scenarios.Ranges.VCPU = RangeBound{Min: 8, Max: 4}
	require.Error(t, badRanges.Validate())

	badMode := cfg
	badMode.Scenarios.Modes = []string{"unknown-mode"}
	require.Error(t, badMode.Validate())

	emptyModes := cfg
	emptyModes.Scenarios.Modes = nil
	require.Error(t, emptyModes.Validate())
}

func TestGenerateCases_DeterministicBudgetAndReplay(t *testing.T) {
	cfg := sampleValidConfig()

	c1, err := GenerateCases("run-test", cfg, nil)
	require.NoError(t, err)
	c2, err := GenerateCases("run-test", cfg, nil)
	require.NoError(t, err)

	require.NotEmpty(t, c1)
	assert.LessOrEqual(t, len(c1), cfg.Execution.Budget.MaxTotalCases)
	assert.Equal(t, c1, c2)

	for _, c := range c1 {
		assert.LessOrEqual(t, c.TotalVCPU, cfg.Execution.Budget.MaxTotalVcpuPerCase)
		assert.GreaterOrEqual(t, c.NodeCount, cfg.Scenarios.Ranges.Nodes.Min)
		assert.LessOrEqual(t, c.NodeCount, cfg.Scenarios.Ranges.Nodes.Max)
		assert.Contains(t, c.ReplayCommand, "./cmd/test-cli/varifyx")
		assert.Contains(t, c.Infra.Nodes[0].Hostname, "varifyx-")
		assert.Contains(t, c.Infra.Nodes[0].MachineId, "varifyx-")
	}

	replayed, err := FindReplayCase("run-test", c1[0].CaseID, cfg, nil)
	require.NoError(t, err)
	assert.Equal(t, c1[0], replayed)
}

func TestGenerateCases_LiveBlocksExpensiveWithoutOptIn(t *testing.T) {
	cfg := sampleValidConfig()
	cfg.Execution.Tier = TierLive
	cfg.Execution.AllowExpensiveLive = false

	cases, err := GenerateCases("run-live", cfg, nil)
	require.NoError(t, err)
	for _, c := range cases {
		assert.NotEqual(t, PipelineGPU, c.Pipeline)
		assert.NotEqual(t, PipelineK8s, c.Pipeline)
		assert.Empty(t, c.Infra.Nodes[0].GPUCards)
		assert.Nil(t, c.Infra.K8sCluster)
	}
}

func TestGenerateCases_FixedModeLoadsBaseRequestFile(t *testing.T) {
	fixturePath := filepath.Join(t.TempDir(), "base-req.json")
	fixture := `{"onpremiseInfraModel":{"nodes":[{"hostname":"fixture-node-01","machineId":"fx-1","cpu":{"cpus":2,"cores":4,"threads":8},"memory":{"totalSize":32}}]}}`
	require.NoError(t, os.WriteFile(fixturePath, []byte(fixture), 0600))

	cfg := sampleValidConfig()
	cfg.Scenarios.Modes = []string{ModeFixed}
	cfg.Scenarios.BaseRequestFile = fixturePath

	cases, err := GenerateCases("run-fixed", cfg, nil)
	require.NoError(t, err)
	require.Len(t, cases, 3)
	assert.Equal(t, ModeFixed, cases[0].Axis)
	assert.Equal(t, "fixture-node-01", cases[0].Infra.Nodes[0].Hostname)
	assert.Equal(t, 16, cases[0].TotalVCPU)

	cfg.Scenarios.BaseRequestFile = filepath.Join(t.TempDir(), "missing.json")
	_, err = GenerateCases("run-fixed-missing", cfg, nil)
	require.Error(t, err)
}

func TestGenerateCases_FixedCombinedWithVariableModes(t *testing.T) {
	fixturePath := filepath.Join(t.TempDir(), "base-req.json")
	fixture := `{"onpremiseInfraModel":{"nodes":[{"hostname":"fixture-node-01","machineId":"fx-1","cpu":{"cpus":1,"cores":2,"threads":2},"memory":{"totalSize":4}}]}}`
	require.NoError(t, os.WriteFile(fixturePath, []byte(fixture), 0600))

	cfg := sampleValidConfig()
	cfg.Scenarios.Modes = []string{ModeFixed, ModeVertical, ModeRandom}
	cfg.Scenarios.BaseRequestFile = fixturePath
	cfg.Scenarios.RandomCases = 2

	cases, err := GenerateCases("run-mixed", cfg, nil)
	require.NoError(t, err)
	require.Greater(t, len(cases), 4)
	assert.Equal(t, ModeFixed, cases[0].Axis)

	seenAxes := map[string]bool{}
	for _, c := range cases {
		seenAxes[c.Axis] = true
	}
	assert.True(t, seenAxes[ModeFixed])
	assert.True(t, seenAxes[ModeVertical])
	assert.True(t, seenAxes[ModeRandom])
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
	require.NoError(t, err)
	var seenRDBMS, seenStorage bool
	for _, c := range dryCases {
		if c.Pipeline == PipelineRDBMS {
			seenRDBMS = true
			require.NotNil(t, c.RDBMS)
			require.NotEmpty(t, c.RDBMS.SourceRDBMSInstances)
		}
		if c.Pipeline == PipelineObjectStorage {
			seenStorage = true
			require.NotNil(t, c.ObjectStorage)
			require.NotEmpty(t, c.ObjectStorage.SourceObjectStorages)
		}
	}
	assert.True(t, seenRDBMS)
	assert.True(t, seenStorage)

	cfg.Execution.Tier = TierLive
	liveCases, err := GenerateCases("run-mw-live", cfg, nil)
	require.NoError(t, err)
	for _, c := range liveCases {
		assert.NotEqual(t, PipelineRDBMS, c.Pipeline)
		assert.NotEqual(t, PipelineObjectStorage, c.Pipeline)
	}
}
