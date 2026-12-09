package diversity

import (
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
			{CSP: "aws", Regions: []string{"ap-northeast-2", "us-east-1"}, Execute: true},
			{CSP: "azure", Regions: []string{"koreasouth"}, Execute: true},
		},
		Diversity: DiversityConfig{
			Enabled:     true,
			Modes:       []string{ModeVertical, ModeHorizontal, ModeRandom},
			Seed:        20261209,
			RandomCases: 5,
			Bounds: BoundsConfig{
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
	badAutoLive.Diversity.AutoDiscoverRegions = true
	require.Error(t, badAutoLive.Validate())

	badBounds := cfg
	badBounds.Diversity.Bounds.VCPU = RangeBound{Min: 8, Max: 4}
	require.Error(t, badBounds.Validate())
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
		assert.GreaterOrEqual(t, c.NodeCount, cfg.Diversity.Bounds.Nodes.Min)
		assert.LessOrEqual(t, c.NodeCount, cfg.Diversity.Bounds.Nodes.Max)
		assert.Contains(t, c.ReplayCommand, "./cmd/test-cli/varifier")
		assert.Contains(t, c.Infra.Nodes[0].Hostname, "varify-")
		assert.Contains(t, c.Infra.Nodes[0].MachineId, "varify-")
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
