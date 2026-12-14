package diversity

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"os"
	"strings"

	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	rdbmsmodel "github.com/cloud-barista/cm-beetle/imdl/rdbms-model"
	storagemodel "github.com/cloud-barista/cm-beetle/imdl/storage-model"
)

// Pipeline constants identify which CM-Beetle recommendation/migration path a case exercises.
const (
	PipelineInfra         = "infra"
	PipelineNLB           = "nlb"
	PipelineGPU           = "gpu"
	PipelineK8s           = "k8s"
	PipelineRDBMS         = "rdbms"
	PipelineObjectStorage = "object-storage"
)

// GeneratedCase describes one deterministic mutated test case ready for execution.
type GeneratedCase struct {
	CaseID        string                            `json:"caseId"`
	RunID         string                            `json:"runId"`
	CSP           string                            `json:"csp"`
	Region        string                            `json:"region"`
	Zone          string                            `json:"zone,omitempty"`
	Axis          string                            `json:"axis"`
	Pipeline      string                            `json:"pipeline"`
	Seed          int64                             `json:"seed"`
	NodeCount     int                               `json:"nodeCount"`
	TotalVCPU     int                               `json:"totalVcpu"`
	ReplayCommand string                            `json:"replayCommand"`
	Infra         onpremmodel.OnpremInfra           `json:"infra"`
	RDBMS         *rdbmsmodel.SourceRDBMS           `json:"rdbms,omitempty"`
	ObjectStorage *storagemodel.SourceObjectStorage `json:"objectStorage,omitempty"`
}

// GenerateCases deterministically creates bounded Vertical, Horizontal, and Random test cases.
func GenerateCases(runID string, cfg Config, discoveredTargets []TargetConfig) ([]GeneratedCase, error) {
	if err := cfg.Validate(); err != nil {
		return nil, err
	}

	targets := cfg.Targets
	if len(discoveredTargets) > 0 {
		targets = discoveredTargets
	}
	activeTargets := expandTargets(targets)
	if len(activeTargets) == 0 {
		return nil, fmt.Errorf("no active csp/region targets to execute")
	}

	rng := rand.New(rand.NewSource(cfg.Scenarios.Seed))
	maxCases := cfg.Execution.Budget.MaxTotalCases
	cases := make([]GeneratedCase, 0, min(maxCases, 32))
	caseNum := 0
	modesCSV := strings.Join(normalizedModes(cfg.Scenarios.Modes), ",")

	appendCase := func(t targetPoint, axis, pipeline string, nodes, vcpu, memGB, rootGB, dataDiskCnt, dataDiskGB int, withNLB, withGPU, withK8s bool) bool {
		if len(cases) >= maxCases {
			return false
		}
		if cfg.Execution.Tier == TierLive && (!cfg.Execution.AllowExpensiveLive && (withGPU || withK8s) || pipeline == PipelineRDBMS || pipeline == PipelineObjectStorage) {
			return true
		}
		if withK8s && nodes < 2 {
			nodes = 2
		}
		// Cap node count so nodes * vcpu stays within maxTotalVcpuPerCase.
		maxNodesAllowed := max(1, cfg.Execution.Budget.MaxTotalVcpuPerCase/max(1, vcpu))
		nodes = min(nodes, maxNodesAllowed)
		totalVCPU := nodes * vcpu
		if totalVCPU > cfg.Execution.Budget.MaxTotalVcpuPerCase {
			return true
		}

		caseNum++
		caseID := fmt.Sprintf("case-%03d", caseNum)
		infra := buildOnpremInfra(rng, nodes, vcpu, memGB, rootGB, dataDiskCnt, dataDiskGB, withNLB, withGPU, withK8s)
		var rdbmsModel *rdbmsmodel.SourceRDBMS
		if pipeline == PipelineRDBMS {
			rdbmsModel = buildSourceRDBMS(rng, t.csp, vcpu, memGB, max(20, dataDiskGB))
		}
		var storageModel *storagemodel.SourceObjectStorage
		if pipeline == PipelineObjectStorage {
			storageModel = buildSourceObjectStorage(rng)
		}
		cases = append(cases, GeneratedCase{
			CaseID:        caseID,
			RunID:         runID,
			CSP:           t.csp,
			Region:        t.region,
			Zone:          t.zone,
			Axis:          axis,
			Pipeline:      pipeline,
			Seed:          cfg.Scenarios.Seed,
			NodeCount:     nodes,
			TotalVCPU:     totalVCPU,
			ReplayCommand: fmt.Sprintf("go run ./cmd/test-cli/varifyx -config testconf/test-config.yaml -modes %s -seed %d -replay %s/%s", modesCSV, cfg.Scenarios.Seed, runID, caseID),
			Infra:         infra,
			RDBMS:         rdbmsModel,
			ObjectStorage: storageModel,
		})
		return len(cases) < maxCases
	}

	modes := makeModeSet(cfg.Scenarios.Modes)
	b := cfg.Scenarios.Ranges

	// 0. Fixed axis: execute unmutated baseRequestFile fixture or minimal range baseline.
	if modes[ModeFixed] {
		if strings.TrimSpace(cfg.Scenarios.BaseRequestFile) != "" {
			baseInfra, err := loadBaseInfraFixture(cfg.Scenarios.BaseRequestFile)
			if err != nil {
				return nil, err
			}
			pipeline := detectFixturePipeline(baseInfra)
			vcpuSum := sumFixtureVCPU(baseInfra)
			for _, t := range activeTargets {
				if len(cases) >= maxCases {
					return cases, nil
				}
				caseNum++
				caseID := fmt.Sprintf("case-%03d", caseNum)
				cases = append(cases, GeneratedCase{
					CaseID:        caseID,
					RunID:         runID,
					CSP:           t.csp,
					Region:        t.region,
					Zone:          t.zone,
					Axis:          ModeFixed,
					Pipeline:      pipeline,
					Seed:          cfg.Scenarios.Seed,
					NodeCount:     len(baseInfra.Nodes),
					TotalVCPU:     vcpuSum,
					ReplayCommand: fmt.Sprintf("go run ./cmd/test-cli/varifyx -config testconf/test-config.yaml -modes %s -seed %d -replay %s/%s", modesCSV, cfg.Scenarios.Seed, runID, caseID),
					Infra:         baseInfra,
				})
			}
		} else {
			for _, t := range activeTargets {
				if !appendCase(t, ModeFixed, PipelineInfra, b.Nodes.Min, b.VCPU.Min, b.MemoryGB.Min, b.RootDiskGB.Min, b.DataDiskCount.Min, b.DataDiskGB.Min, false, false, false) {
					return cases, nil
				}
			}
		}
	}

	// 1. Vertical axis: scale specs down/mid/up and vary DataDisk, NLB, GPU, and K8s profiles.
	if modes[ModeVertical] {
		midVCPU := (b.VCPU.Min + b.VCPU.Max) / 2
		midMem := (b.MemoryGB.Min + b.MemoryGB.Max) / 2
		midRoot := (b.RootDiskGB.Min + b.RootDiskGB.Max) / 2

		profiles := []struct {
			pipeline string
			vcpu     int
			mem      int
			root     int
			ddCnt    int
			ddSize   int
			nlb      bool
			gpu      bool
			k8s      bool
		}{
			{PipelineInfra, b.VCPU.Min, b.MemoryGB.Min, b.RootDiskGB.Min, b.DataDiskCount.Min, b.DataDiskGB.Min, false, false, false},
			{PipelineInfra, midVCPU, midMem, midRoot, b.DataDiskCount.Max, b.DataDiskGB.Max, false, false, false},
			{PipelineInfra, b.VCPU.Max, b.MemoryGB.Max, b.RootDiskGB.Max, min(1, b.DataDiskCount.Max), b.DataDiskGB.Min, false, false, false},
			{PipelineNLB, midVCPU, midMem, midRoot, 0, 0, true, false, false},
			{PipelineGPU, midVCPU, b.MemoryGB.Max, midRoot, 0, 0, false, true, false},
			{PipelineK8s, midVCPU, midMem, midRoot, 0, 0, false, false, true},
			{PipelineRDBMS, midVCPU, midMem, midRoot, 0, max(20, b.DataDiskGB.Min), false, false, false},
			{PipelineObjectStorage, b.VCPU.Min, b.MemoryGB.Min, b.RootDiskGB.Min, 0, 0, false, false, false},
		}

		for idx, t := range activeTargets {
			p := profiles[idx%len(profiles)]
			if !appendCase(t, ModeVertical, p.pipeline, b.Nodes.Min, p.vcpu, p.mem, p.root, p.ddCnt, p.ddSize, p.nlb, p.gpu, p.k8s) {
				return cases, nil
			}
		}
	}

	// 2. Horizontal axis: sweep node counts across CSP/region/zone combinations.
	if modes[ModeHorizontal] {
		nodeSteps := []int{b.Nodes.Min, max(b.Nodes.Min, (b.Nodes.Min+b.Nodes.Max)/2), b.Nodes.Max}
		for _, t := range activeTargets {
			for _, nc := range nodeSteps {
				if !appendCase(t, ModeHorizontal, PipelineInfra, nc, b.VCPU.Min, b.MemoryGB.Min, b.RootDiskGB.Min, min(1, b.DataDiskCount.Max), b.DataDiskGB.Min, false, false, false) {
					return cases, nil
				}
			}
		}
	}

	// 3. Random axis: seeded bounded combinations across active targets.
	if modes[ModeRandom] {
		count := cfg.Scenarios.RandomCases
		if count <= 0 {
			count = 5
		}
		for i := 0; i < count; i++ {
			t := activeTargets[rng.Intn(len(activeTargets))]
			nodes := randRange(rng, b.Nodes)
			vcpu := randRange(rng, b.VCPU)
			mem := randRange(rng, b.MemoryGB)
			root := randRange(rng, b.RootDiskGB)
			ddCnt := randRange(rng, b.DataDiskCount)
			ddSize := randRange(rng, b.DataDiskGB)
			withNLB := rng.Intn(4) == 0
			withGPU := rng.Intn(6) == 0
			withK8s := !withGPU && rng.Intn(6) == 0
			pipeline := PipelineInfra
			switch {
			case cfg.Execution.Tier == TierDryRun && rng.Intn(7) == 0:
				pipeline = PipelineRDBMS
			case cfg.Execution.Tier == TierDryRun && rng.Intn(7) == 0:
				pipeline = PipelineObjectStorage
			case withK8s:
				pipeline = PipelineK8s
			case withGPU:
				pipeline = PipelineGPU
			case withNLB:
				pipeline = PipelineNLB
			}
			if !appendCase(t, ModeRandom, pipeline, nodes, vcpu, mem, root, ddCnt, ddSize, withNLB, withGPU, withK8s) {
				break
			}
		}
	}

	return cases, nil
}

// FindReplayCase regenerates cases deterministically and extracts the matching caseID.
func FindReplayCase(runID, caseID string, cfg Config, discoveredTargets []TargetConfig) (GeneratedCase, error) {
	cases, err := GenerateCases(runID, cfg, discoveredTargets)
	if err != nil {
		return GeneratedCase{}, err
	}
	for _, c := range cases {
		if c.CaseID == caseID {
			return c, nil
		}
	}
	return GeneratedCase{}, fmt.Errorf("replay case '%s' not found under seed %d", caseID, cfg.Scenarios.Seed)
}

type targetPoint struct {
	csp    string
	region string
	zone   string
}

func expandTargets(targets []TargetConfig) []targetPoint {
	var out []targetPoint
	for _, t := range targets {
		if !t.Enabled {
			continue
		}
		csp := strings.ToLower(strings.TrimSpace(t.CSP))
		for _, r := range t.Regions {
			reg := strings.TrimSpace(r)
			if reg == "" {
				continue
			}
			if len(t.Zones) == 0 {
				out = append(out, targetPoint{csp: csp, region: reg})
				continue
			}
			for _, z := range t.Zones {
				out = append(out, targetPoint{csp: csp, region: reg, zone: strings.TrimSpace(z)})
			}
		}
	}
	return out
}

func makeModeSet(modes []string) map[string]bool {
	if len(modes) == 0 {
		return map[string]bool{ModeVertical: true, ModeHorizontal: true, ModeRandom: true}
	}
	out := make(map[string]bool, len(modes))
	for _, m := range modes {
		out[strings.ToLower(strings.TrimSpace(m))] = true
	}
	return out
}

func normalizedModes(modes []string) []string {
	out := make([]string, 0, len(modes))
	for _, m := range modes {
		if norm := strings.ToLower(strings.TrimSpace(m)); norm != "" {
			out = append(out, norm)
		}
	}
	return out
}

func randRange(rng *rand.Rand, rb RangeBound) int {
	if rb.Max <= rb.Min {
		return rb.Min
	}
	return rb.Min + rng.Intn(rb.Max-rb.Min+1)
}

func loadBaseInfraFixture(path string) (onpremmodel.OnpremInfra, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return onpremmodel.OnpremInfra{}, fmt.Errorf("failed to read baseRequestFile '%s': %w", path, err)
	}
	var wrapped struct {
		OnpremiseInfraModel *onpremmodel.OnpremInfra `json:"onpremiseInfraModel"`
	}
	if err := json.Unmarshal(raw, &wrapped); err == nil && wrapped.OnpremiseInfraModel != nil && len(wrapped.OnpremiseInfraModel.Nodes) > 0 {
		return *wrapped.OnpremiseInfraModel, nil
	}
	var bare onpremmodel.OnpremInfra
	if err := json.Unmarshal(raw, &bare); err != nil {
		return onpremmodel.OnpremInfra{}, fmt.Errorf("failed to parse baseRequestFile '%s': %w", path, err)
	}
	if len(bare.Nodes) == 0 {
		return onpremmodel.OnpremInfra{}, fmt.Errorf("baseRequestFile '%s' contains no nodes", path)
	}
	return bare, nil
}

func detectFixturePipeline(infra onpremmodel.OnpremInfra) string {
	if infra.K8sCluster != nil {
		return PipelineK8s
	}
	for _, n := range infra.Nodes {
		if len(n.GPUCards) > 0 {
			return PipelineGPU
		}
	}
	if len(infra.NLBs) > 0 {
		return PipelineNLB
	}
	return PipelineInfra
}

func sumFixtureVCPU(infra onpremmodel.OnpremInfra) int {
	total := 0
	for _, n := range infra.Nodes {
		threads := int(n.CPU.Threads)
		if threads == 0 {
			threads = int(n.CPU.Cores)
		}
		if threads == 0 {
			threads = 1
		}
		cpus := int(n.CPU.Cpus)
		if cpus == 0 {
			cpus = 1
		}
		total += cpus * threads
	}
	return total
}

func buildOnpremInfra(rng *rand.Rand, nodes, vcpu, memGB, rootGB, dataDiskCnt, dataDiskGB int, withNLB, withGPU, withK8s bool) onpremmodel.OnpremInfra {
	nodeList := make([]onpremmodel.NodeProperty, 0, nodes)
	gateways := make([]onpremmodel.GatewayProperty, 0, nodes)
	nlbServers := make([]onpremmodel.NlbServerProperty, 0, nodes)

	for i := 0; i < nodes; i++ {
		subnetOctet := (i % 2) + 1
		hostOctet := (i % 200) + 10
		ipAddr := fmt.Sprintf("10.0.%d.%d", subnetOctet, hostOctet)
		gwIP := fmt.Sprintf("10.0.%d.1", subnetOctet)
		machineID := fmt.Sprintf("varifyx-%04x-%04x-%04d", rng.Intn(0xffff), rng.Intn(0xffff), i+1)
		role := "worker"
		if withK8s && i == 0 {
			role = "control-plane"
		} else if i == 0 {
			role = "web"
		}

		dataDisks := make([]onpremmodel.DiskProperty, 0, dataDiskCnt)
		for d := 0; d < dataDiskCnt; d++ {
			dataDisks = append(dataDisks, onpremmodel.DiskProperty{
				Label:     fmt.Sprintf("/dev/sd%c", 'b'+d),
				Type:      "SSD",
				TotalSize: uint64(max(10, dataDiskGB)),
			})
		}

		var gpus []onpremmodel.GpuCardProperty
		if withGPU {
			gpus = append(gpus, onpremmodel.GpuCardProperty{
				DriverIndex:   "0",
				Vendor:        "NVIDIA",
				Model:         "NVIDIA T4",
				Type:          "GPU",
				MemoryTotalGB: 16,
			})
		}

		nodeList = append(nodeList, onpremmodel.NodeProperty{
			Hostname:  fmt.Sprintf("varifyx-%s-%02d", role, i+1),
			MachineId: machineID,
			Role:      role,
			CPU: onpremmodel.CpuProperty{
				Architecture: "x86_64",
				Cpus:         1,
				Cores:        uint32(max(1, vcpu/2)),
				Threads:      uint32(max(1, vcpu)),
				MaxSpeed:     2.6,
				Vendor:       "GenuineIntel",
			},
			Memory: onpremmodel.MemoryProperty{
				Type:      "DDR4",
				TotalSize: uint64(memGB),
			},
			RootDisk: onpremmodel.DiskProperty{
				Label:     "/dev/sda1",
				Type:      "SSD",
				TotalSize: uint64(rootGB),
			},
			DataDisks: dataDisks,
			GPUCards:  gpus,
			Interfaces: []onpremmodel.NetworkInterfaceProperty{
				{Name: "ens5", IPv4CidrBlocks: []string{ipAddr + "/24"}, Mtu: 1500, State: "UP"},
			},
			RoutingTable: []onpremmodel.RouteProperty{
				{Destination: "0.0.0.0/0", Gateway: gwIP, Interface: "ens5", Metric: 100, Protocol: "dhcp", Scope: "global", LinkState: "UP"},
			},
			FirewallTable: []onpremmodel.FirewallRuleProperty{
				{Action: "allow", Direction: "inbound", DstCIDR: "0.0.0.0/0", DstPorts: "22", Protocol: "tcp", SrcCIDR: "0.0.0.0/0", SrcPorts: "*"},
				{Action: "allow", Direction: "inbound", DstCIDR: "0.0.0.0/0", DstPorts: "80", Protocol: "tcp", SrcCIDR: "0.0.0.0/0", SrcPorts: "*"},
			},
			OS: onpremmodel.OsProperty{
				PrettyName: "Ubuntu 22.04.3 LTS",
				Name:       "Ubuntu",
				VersionID:  "22.04",
				ID:         "ubuntu",
			},
		})
		gateways = append(gateways, onpremmodel.GatewayProperty{InterfaceName: "ens5", IP: gwIP, MachineId: machineID})
		nlbServers = append(nlbServers, onpremmodel.NlbServerProperty{Name: fmt.Sprintf("web-%02d", i+1), IP: ipAddr, Port: 80})
	}

	infra := onpremmodel.OnpremInfra{
		Network: onpremmodel.NetworkProperty{
			IPv4Networks: onpremmodel.NetworkDetail{
				CidrBlocks:      []string{"10.0.1.0/24", "10.0.2.0/24"},
				DefaultGateways: gateways,
			},
		},
		Nodes: nodeList,
	}
	if withNLB && len(nodeList) > 0 {
		infra.NLBs = []onpremmodel.NlbProperty{
			{
				HostMachineId: nodeList[0].MachineId,
				Software:      "haproxy",
				Listener:      onpremmodel.NlbListenerProperty{BindAddress: "*", Port: 80, Protocol: "tcp"},
				Backend:       onpremmodel.NlbBackendProperty{Name: "varifyx-http-backend", Balance: "roundrobin", Protocol: "tcp", Servers: nlbServers},
				HealthCheck:   onpremmodel.NlbHealthCheckProperty{Enabled: true, Protocol: "tcp", Port: 80, Interval: 10, Timeout: 10, Threshold: 3},
			},
		}
	}
	if withK8s {
		infra.K8sCluster = &onpremmodel.K8sClusterProperty{
			Name:      "varifyx-k8s",
			Version:   "1.29.3",
			PodCIDR:   "10.244.0.0/16",
			CNIPlugin: "cilium",
		}
	}
	return infra
}

func buildSourceRDBMS(rng *rand.Rand, cspName string, vcpu, memGB, diskGB int) *rdbmsmodel.SourceRDBMS {
	engine := "mysql"
	version := "8.0"
	port := 3306
	if !strings.EqualFold(strings.TrimSpace(cspName), "ncp") && rng.Intn(2) == 1 {
		engine = "mariadb"
		version = "10.11"
	}
	return &rdbmsmodel.SourceRDBMS{
		Description: "VarifyX synthetic source RDBMS",
		SourceRDBMSInstances: []rdbmsmodel.SourceRDBMSProperty{
			{
				DisplayName: fmt.Sprintf("varifyx-db-%02d", rng.Intn(90)+10),
				DBNode: rdbmsmodel.DBNodeProperty{
					Hostname:  "varifyx-db-01",
					MachineId: "varifyx-db-m01",
					CPU: rdbmsmodel.CpuProperty{
						Architecture: "x86_64",
						Cpus:         1,
						Cores:        uint32(max(1, vcpu/2)),
						Threads:      uint32(max(1, vcpu)),
					},
					Memory: rdbmsmodel.MemoryProperty{
						Type:      "DDR4",
						TotalSize: uint64(max(2, memGB)),
					},
					RootDisk: rdbmsmodel.DiskProperty{
						Label:     "/",
						Type:      "SSD",
						TotalSize: uint64(max(20, diskGB)),
					},
				},
				DBEngine: rdbmsmodel.DBEngineProperty{
					Engine:        engine,
					EngineVersion: version,
					Port:          port,
					Role:          "standalone",
				},
				InnerDatabases: []rdbmsmodel.InnerDatabaseProperty{
					{
						DatabaseName: "sampledb",
						CharacterSet: "utf8mb4",
						Collation:    "utf8mb4_unicode_ci",
					},
				},
			},
		},
	}
}

func buildSourceObjectStorage(rng *rand.Rand) *storagemodel.SourceObjectStorage {
	return &storagemodel.SourceObjectStorage{
		Description: "VarifyX synthetic source object storage",
		SourceObjectStorages: []storagemodel.SourceObjectStorageProperty{
			{
				BucketName: fmt.Sprintf("varifyx-bucket-%04d", rng.Intn(9000)+1000),
				BucketFeatureProperty: storagemodel.BucketFeatureProperty{
					VersioningEnabled:  rng.Intn(2) == 0,
					CORSEnabled:        rng.Intn(2) == 0,
					EncryptionEnabled: true,
					IsPublic:          false,
				},
			},
		},
	}
}
