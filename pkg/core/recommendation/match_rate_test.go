package recommendation

import (
	"math"
	"testing"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
)

func TestMatchRateVector_CpuOnlyNode_3Dimensions(t *testing.T) {
	node := onpremmodel.NodeProperty{
		MachineId: "cpu-srv-01",
		CPU: onpremmodel.CpuProperty{
			Cpus:         8,
			Threads:      1,
			Architecture: "amd64",
		},
		Memory: onpremmodel.MemoryProperty{
			TotalSize: 32,
		},
		OS: onpremmodel.OsProperty{
			ID:              "ubuntu",
			VersionID:       "22.04",
			VersionCodename: "jammy",
		},
	}

	spec := cloudmodel.SpecInfo{
		Id:          "aws+ap-northeast-2+m6i.2xlarge",
		CspSpecName: "m6i.2xlarge",
		VCPU:        8,
		MemoryGiB:   32,
	}

	image := cloudmodel.ImageInfo{
		Id:             "ami-ubuntu-2204",
		CspImageName:   "ubuntu/images/hvm-ssd/ubuntu-jammy-22.04-amd64-server",
		OSType:         "ubuntu 22.04",
		OSArchitecture: "amd64",
		OSDistribution: "ubuntu jammy 22.04",
		IsGPUImage:     false,
	}

	vec := calculateMatchRateVector("aws", node, spec, image)

	if vec.HasGPU {
		t.Errorf("expected vec.HasGPU to be false")
	}
	if len(vec.ActiveDimensions()) != 3 {
		t.Fatalf("got %d active dimensions, want 3", len(vec.ActiveDimensions()))
	}
	if math.Abs(vec.CPU-100.0) > 0.01 {
		t.Errorf("got vec.CPU %v, want ~100.0", vec.CPU)
	}
	if math.Abs(vec.Memory-100.0) > 0.01 {
		t.Errorf("got vec.Memory %v, want ~100.0", vec.Memory)
	}
	if math.Abs(vec.Image-100.0) > 0.01 {
		t.Errorf("got vec.Image %v, want ~100.0", vec.Image)
	}
	if math.Abs(vec.MinMatchRate()-100.0) > 0.01 {
		t.Errorf("got MinMatchRate %v, want ~100.0", vec.MinMatchRate())
	}
	if math.Abs(vec.MaxMatchRate()-100.0) > 0.01 {
		t.Errorf("got MaxMatchRate %v, want ~100.0", vec.MaxMatchRate())
	}
	if math.Abs(vec.AverageMatchRate()-100.0) > 0.01 {
		t.Errorf("got AverageMatchRate %v, want ~100.0", vec.AverageMatchRate())
	}
	if !vec.IsMatched(90.0) {
		t.Errorf("expected vec.IsMatched(90.0) to be true")
	}
	if got, want := vec.FormatMatchRateSummary(), "Match Rate: CPU=100.0% Memory=100.0% Image=100.0%"; got != want {
		t.Errorf("got %q, want %q", got, want)
	}
}

func TestMatchRateVector_GpuNode_6Dimensions_HighlyMatched(t *testing.T) {
	node := onpremmodel.NodeProperty{
		MachineId: "gpu-srv-01",
		CPU: onpremmodel.CpuProperty{
			Cpus:         16,
			Threads:      2,
			Architecture: "amd64",
		},
		Memory: onpremmodel.MemoryProperty{
			TotalSize: 128,
		},
		OS: onpremmodel.OsProperty{
			ID:              "ubuntu",
			VersionID:       "22.04",
			VersionCodename: "jammy",
		},
		GPUCards: []onpremmodel.GpuCardProperty{
			{
				DriverIndex:   "0",
				Vendor:        "NVIDIA",
				Model:         "NVIDIA A100-PCIE-40GB",
				MemoryTotalGB: 40.2,
			},
		},
	}

	spec := cloudmodel.SpecInfo{
		Id:                  "gcp+asia-northeast3+a2-highgpu-1g",
		CspSpecName:         "a2-highgpu-1g",
		VCPU:                32,
		MemoryGiB:           128,
		AcceleratorCount:    1,
		AcceleratorMemoryGB: 40,
		AcceleratorModel:    "NVIDIA A100 40GB",
	}

	// Note: vmImage does not contain "A100-PCIE-40GB", only IsGPUImage=true and Ubuntu 22.04 metadata.
	image := cloudmodel.ImageInfo{
		Id:             "gcp-ubuntu-2204-gpu",
		CspImageName:   "ubuntu-2204-jammy-v20260731",
		OSType:         "ubuntu 22.04",
		OSArchitecture: "amd64",
		OSDistribution: "Ubuntu 22.04 jammy",
		IsGPUImage:     true,
	}

	vec := calculateMatchRateVector("gcp", node, spec, image)

	if !vec.HasGPU {
		t.Errorf("expected vec.HasGPU to be true")
	}
	if len(vec.ActiveDimensions()) != 6 {
		t.Fatalf("got %d active dimensions, want 6", len(vec.ActiveDimensions()))
	}
	if math.Abs(vec.CPU-100.0) > 0.01 {
		t.Errorf("got vec.CPU %v, want ~100.0", vec.CPU)
	}
	if math.Abs(vec.Memory-100.0) > 0.01 {
		t.Errorf("got vec.Memory %v, want ~100.0", vec.Memory)
	}
	if math.Abs(vec.Image-100.0) > 0.01 {
		t.Errorf("got vec.Image %v, want ~100.0", vec.Image)
	}
	if math.Abs(vec.GPUCount-100.0) > 0.01 {
		t.Errorf("got vec.GPUCount %v, want ~100.0", vec.GPUCount)
	}
	if math.Abs(vec.GPUVRAM-100.0) > 0.01 {
		t.Errorf("got vec.GPUVRAM %v, want ~100.0", vec.GPUVRAM)
	}
	if math.Abs(vec.GPUModel-100.0) > 0.01 {
		t.Errorf("got vec.GPUModel %v, want ~100.0", vec.GPUModel)
	}
	if !vec.IsMatched(90.0) {
		t.Errorf("expected vec.IsMatched(90.0) to be true")
	}
	wantSummary := "Match Rate: CPU=100.0% Memory=100.0% Image=100.0% GPUCount=100.0% GPUVRAM=100.0% GPUModel=100.0%"
	if got := vec.FormatMatchRateSummary(); got != wantSummary {
		t.Errorf("got %q, want %q", got, wantSummary)
	}
}

func TestCalculateGpuModelMatchRate_4Tiers(t *testing.T) {
	node := onpremmodel.NodeProperty{
		MachineId: "gpu-node",
		GPUCards: []onpremmodel.GpuCardProperty{
			{Vendor: "NVIDIA", Model: "NVIDIA L4", MemoryTotalGB: 24},
		},
	}

	tests := []struct {
		name     string
		spec     cloudmodel.SpecInfo
		expected float64
	}{
		{
			name: "Tier 1: Same vendor and same canonical chip model (100%)",
			spec: cloudmodel.SpecInfo{
				AcceleratorCount:    1,
				AcceleratorMemoryGB: 24,
				AcceleratorModel:    "NVIDIA L4",
			},
			expected: 100.0,
		},
		{
			name: "Tier 2: Same vendor but different chip model (75%)",
			spec: cloudmodel.SpecInfo{
				AcceleratorCount:    1,
				AcceleratorMemoryGB: 24,
				AcceleratorModel:    "NVIDIA A10G",
			},
			expected: 75.0,
		},
		{
			name: "Tier 3: Cross-vendor GPU allocated (50%, non-zero)",
			spec: cloudmodel.SpecInfo{
				AcceleratorCount:    1,
				AcceleratorMemoryGB: 192,
				AcceleratorModel:    "AMD Instinct MI300X",
			},
			expected: 50.0,
		},
		{
			name: "Tier 4: No GPU allocated on target spec (0%)",
			spec: cloudmodel.SpecInfo{
				AcceleratorCount:    0,
				AcceleratorMemoryGB: 0,
				AcceleratorModel:    "",
			},
			expected: 0.0,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			score := calculateGpuModelMatchRate(node, tc.spec)
			if math.Abs(score-tc.expected) > 0.01 {
				t.Errorf("got score %v, want ~%v", score, tc.expected)
			}
		})
	}
}

func TestCalculateGpuVramMatchRate_ToleranceAndRelative(t *testing.T) {
	node := onpremmodel.NodeProperty{
		MachineId: "gpu-vram-node",
		GPUCards: []onpremmodel.GpuCardProperty{
			{Vendor: "NVIDIA", Model: "NVIDIA L4", MemoryTotalGB: 24.2},
		},
	}

	// Within 0.5 GB rounding tolerance (24.2 GB vs 24.0 GB) -> 100%
	specExactTier := cloudmodel.SpecInfo{AcceleratorCount: 1, AcceleratorMemoryGB: 24.0}
	if got := calculateGpuVramMatchRate(node, specExactTier); math.Abs(got-100.0) > 0.01 {
		t.Errorf("got %v, want ~100.0", got)
	}

	// Target upsizing (24.0 GB source vs 48.0 GB target) -> 100.0% (satisfies VRAM requirement)
	nodeExact24 := onpremmodel.NodeProperty{
		GPUCards: []onpremmodel.GpuCardProperty{{Vendor: "NVIDIA", Model: "L4", MemoryTotalGB: 24.0}},
	}
	spec48 := cloudmodel.SpecInfo{AcceleratorCount: 1, AcceleratorMemoryGB: 48.0}
	if got := calculateGpuVramMatchRate(nodeExact24, spec48); math.Abs(got-100.0) > 0.01 {
		t.Errorf("got %v, want ~100.0", got)
	}

	// Target downsizing (24.0 GB source vs 12.0 GB target) -> 50.0% relative match
	spec12 := cloudmodel.SpecInfo{AcceleratorCount: 1, AcceleratorMemoryGB: 12.0}
	if got := calculateGpuVramMatchRate(nodeExact24, spec12); math.Abs(got-50.0) > 0.01 {
		t.Errorf("got %v, want ~50.0", got)
	}
}

func TestCalculateImageMatchRateScore_CpuVsGpuNodes(t *testing.T) {
	gpuNode := onpremmodel.NodeProperty{
		MachineId: "gpu-srv",
		CPU:       onpremmodel.CpuProperty{Architecture: "amd64"},
		OS:        onpremmodel.OsProperty{ID: "ubuntu", VersionID: "22.04", VersionCodename: "jammy"},
		GPUCards: []onpremmodel.GpuCardProperty{
			{Vendor: "NVIDIA", Model: "NVIDIA H100-80GB-HBM3", MemoryTotalGB: 80},
		},
	}

	nonGpuBasicImage := cloudmodel.ImageInfo{
		CspImageName:   "ubuntu-22.04-server-standard",
		OSType:         "ubuntu 22.04",
		OSArchitecture: "amd64",
		OSDistribution: "Ubuntu 22.04 jammy",
		IsGPUImage:     false,
	}

	gpuEnabledImage := cloudmodel.ImageInfo{
		CspImageName:   "ubuntu-22.04-server-gpu",
		OSType:         "ubuntu 22.04",
		OSArchitecture: "amd64",
		OSDistribution: "Ubuntu 22.04 jammy",
		IsGPUImage:     true,
	}

	// Standard basic OS image scores 100% based on pure OS match (no artificial penalty)
	scoreNonGpuImg := calculateImageMatchRateScore("aws", gpuNode, nonGpuBasicImage) * 100.0
	if math.Abs(scoreNonGpuImg-100.0) > 0.01 {
		t.Errorf("got scoreNonGpuImg %v, want ~100.0", scoreNonGpuImg)
	}

	// GPU-enabled image also scores 100% without penalty
	scoreGpuImg := calculateImageMatchRateScore("aws", gpuNode, gpuEnabledImage) * 100.0
	if math.Abs(scoreGpuImg-100.0) > 0.01 {
		t.Errorf("got scoreGpuImg %v, want ~100.0", scoreGpuImg)
	}
}

func TestCalculateCandidateMatchRateWithDetails_MixedCpuAndGpuNodes(t *testing.T) {
	// Composite infrastructure with 1 CPU-only node (3 dims) and 1 GPU node (6 dims) = 9 total dimensions
	cpuNode := onpremmodel.NodeProperty{
		MachineId: "web-cpu-01",
		CPU:       onpremmodel.CpuProperty{Cpus: 4, Threads: 1, Architecture: "amd64"},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 16},
		OS:        onpremmodel.OsProperty{ID: "ubuntu", VersionID: "22.04", VersionCodename: "jammy"},
	}
	gpuNode := onpremmodel.NodeProperty{
		MachineId: "ai-gpu-01",
		CPU:       onpremmodel.CpuProperty{Cpus: 8, Threads: 1, Architecture: "amd64"},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 32},
		OS:        onpremmodel.OsProperty{ID: "ubuntu", VersionID: "22.04", VersionCodename: "jammy"},
		GPUCards: []onpremmodel.GpuCardProperty{
			{Vendor: "NVIDIA", Model: "NVIDIA L4", MemoryTotalGB: 24},
		},
	}

	srcInfra := onpremmodel.OnpremInfra{
		Nodes: []onpremmodel.NodeProperty{cpuNode, gpuNode},
	}

	specs := []cloudmodel.SpecInfo{
		{
			Id:          "spec-cpu-exact",
			CspSpecName: "m6i.xlarge",
			VCPU:        4,
			MemoryGiB:   16,
		},
		{
			Id:                  "spec-gpu-a10g",
			CspSpecName:         "g5.2xlarge",
			VCPU:                8,
			MemoryGiB:           32,
			AcceleratorCount:    1,
			AcceleratorMemoryGB: 24,
			AcceleratorModel:    "NVIDIA A10G", // Same vendor, different chip model -> GPUModel = 75%
		},
	}

	images := []cloudmodel.ImageInfo{
		{
			Id:             "img-cpu",
			CspImageName:   "ubuntu-22.04-amd64",
			OSType:         "ubuntu 22.04",
			OSArchitecture: "amd64",
			OSDistribution: "ubuntu jammy 22.04",
			IsGPUImage:     false,
		},
		{
			Id:             "img-gpu",
			CspImageName:   "ubuntu-22.04-gpu-amd64",
			OSType:         "ubuntu 22.04",
			OSArchitecture: "amd64",
			OSDistribution: "ubuntu jammy 22.04",
			IsGPUImage:     true,
		},
	}

	nodeGroups := []cloudmodel.CreateNodeGroupReq{
		{Name: "ng-web", SpecId: "spec-cpu-exact", ImageId: "img-cpu"},
		{Name: "ng-ai", SpecId: "spec-gpu-a10g", ImageId: "img-gpu"},
	}

	status, desc, summary := calculateCandidateMatchRateWithDetails(
		"aws", nodeGroups, srcInfra, specs, images, 90.0,
	)

	// CPU node is 100% across 3 dims (sum = 300).
	// GPU node has 100% on 5 dims and 75% on GPUModel (sum = 575).
	// Total across 9 active dimensions = 875 / 9 = 97.222%.
	// Because GPUModel (75%) < 90%, GPU node is not matched -> overall status must be "partially-matched".
	if status != "partially-matched" {
		t.Errorf("got status %q, want %q", status, "partially-matched")
	}
	if desc != "VMs: 2 total, 1 matched, 1 acceptable" {
		t.Errorf("got desc %q, want %q", desc, "VMs: 2 total, 1 matched, 1 acceptable")
	}
	if summary.TotalVMs != 2 {
		t.Errorf("got TotalVMs %d, want 2", summary.TotalVMs)
	}
	if math.Abs(summary.MinMatchRate-75.0) > 0.01 {
		t.Errorf("got MinMatchRate %v, want ~75.0", summary.MinMatchRate)
	}
	if math.Abs(summary.MaxMatchRate-100.0) > 0.01 {
		t.Errorf("got MaxMatchRate %v, want ~100.0", summary.MaxMatchRate)
	}
	if math.Abs(summary.AvgMatchRate-875.0/9.0) > 0.01 {
		t.Errorf("got AvgMatchRate %v, want ~%v", summary.AvgMatchRate, 875.0/9.0)
	}
	if math.Abs(summary.BestEffortRate-50.0) > 0.01 {
		t.Errorf("got BestEffortRate %v, want ~50.0", summary.BestEffortRate)
	}
}

func TestMatchRateVector_GpuNode_StrictAllDimensionParity(t *testing.T) {
	gpuNode := onpremmodel.NodeProperty{
		MachineId: "gpu-strict-node",
		CPU:       onpremmodel.CpuProperty{Cpus: 8, Threads: 1, Architecture: "amd64"},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 32},
		OS:        onpremmodel.OsProperty{ID: "ubuntu", VersionID: "22.04", VersionCodename: "jammy"},
		GPUCards: []onpremmodel.GpuCardProperty{
			{Vendor: "NVIDIA", Model: "NVIDIA L4", MemoryTotalGB: 24},
		},
	}

	gpuImage := cloudmodel.ImageInfo{
		Id:             "img-gpu",
		CspImageName:   "ubuntu-22.04-gpu",
		OSType:         "ubuntu 22.04",
		OSArchitecture: "amd64",
		OSDistribution: "ubuntu jammy 22.04",
		IsGPUImage:     true,
	}

	// Host Memory mismatch (32 GiB vs 64 GiB = 50%) despite 100% GPU match must be partially-matched
	specHostMemMismatch := cloudmodel.SpecInfo{
		Id:                  "spec-mem-64",
		CspSpecName:         "g6.4xlarge",
		VCPU:                8,
		MemoryGiB:           64,
		AcceleratorCount:    1,
		AcceleratorMemoryGB: 24,
		AcceleratorModel:    "NVIDIA L4",
	}
	vecMem := calculateMatchRateVector("aws", gpuNode, specHostMemMismatch, gpuImage)
	if math.Abs(vecMem.Memory-50.0) > 0.01 {
		t.Errorf("got vecMem.Memory %v, want ~50.0", vecMem.Memory)
	}
	if math.Abs(vecMem.GPUCount-100.0) > 0.01 {
		t.Errorf("got vecMem.GPUCount %v, want ~100.0", vecMem.GPUCount)
	}
	if math.Abs(vecMem.GPUVRAM-100.0) > 0.01 {
		t.Errorf("got vecMem.GPUVRAM %v, want ~100.0", vecMem.GPUVRAM)
	}
	if math.Abs(vecMem.GPUModel-100.0) > 0.01 {
		t.Errorf("got vecMem.GPUModel %v, want ~100.0", vecMem.GPUModel)
	}
	if vecMem.IsMatched(90.0) {
		t.Errorf("expected vecMem.IsMatched(90.0) to be false")
	}

	// Cross-vendor GPU (AMD instead of NVIDIA = 50% GPUModel) keeps MinMatchRate >= 50% (never 0%)
	specCrossVendor := cloudmodel.SpecInfo{
		Id:                  "spec-amd",
		CspSpecName:         "g4ad.2xlarge",
		VCPU:                8,
		MemoryGiB:           32,
		AcceleratorCount:    1,
		AcceleratorMemoryGB: 24,
		AcceleratorModel:    "AMD Radeon Pro V520",
	}
	vecCross := calculateMatchRateVector("aws", gpuNode, specCrossVendor, gpuImage)
	if math.Abs(vecCross.GPUModel-50.0) > 0.01 {
		t.Errorf("got vecCross.GPUModel %v, want ~50.0", vecCross.GPUModel)
	}
	if math.Abs(vecCross.MinMatchRate()-50.0) > 0.01 {
		t.Errorf("got vecCross.MinMatchRate() %v, want ~50.0", vecCross.MinMatchRate())
	}
	if vecCross.IsMatched(90.0) {
		t.Errorf("expected vecCross.IsMatched(90.0) to be false")
	}
}

func TestSynthesizeGroupRepresentativeNode_GpuUpsizing(t *testing.T) {
	// cpu-heavy has 16 vCPU (no GPU), gpu-member has 8 vCPU and 2x A100 80GB
	nodeByMachineId := map[string]onpremmodel.NodeProperty{
		"cpu-heavy": {
			MachineId: "cpu-heavy",
			CPU:       onpremmodel.CpuProperty{Cpus: 16, Threads: 1, Architecture: "amd64"},
			Memory:    onpremmodel.MemoryProperty{TotalSize: 64},
		},
		"gpu-member": {
			MachineId: "gpu-member",
			CPU:       onpremmodel.CpuProperty{Cpus: 8, Threads: 1, Architecture: "amd64"},
			Memory:    onpremmodel.MemoryProperty{TotalSize: 128},
			GPUCards: []onpremmodel.GpuCardProperty{
				{Vendor: "NVIDIA", Model: "A100", MemoryTotalGB: 80},
				{Vendor: "NVIDIA", Model: "A100", MemoryTotalGB: 80},
			},
		},
	}

	synth := synthesizeGroupRepresentativeNode([]string{"cpu-heavy", "gpu-member"}, nodeByMachineId)
	if synth.CPU.Cpus != uint32(16) {
		t.Errorf("got synth.CPU.Cpus %d, want 16", synth.CPU.Cpus)
	}
	if synth.Memory.TotalSize != uint64(128) {
		t.Errorf("got synth.Memory.TotalSize %d, want 128", synth.Memory.TotalSize)
	}
	if len(synth.GPUCards) != 2 {
		t.Fatalf("got %d GPUCards, want 2", len(synth.GPUCards))
	}
	if synth.GPUCards[0].Model != "A100" {
		t.Errorf("got GPUCards[0].Model %q, want %q", synth.GPUCards[0].Model, "A100")
	}
	if synth.GPUCards[0].MemoryTotalGB != float32(80) {
		t.Errorf("got GPUCards[0].MemoryTotalGB %v, want 80", synth.GPUCards[0].MemoryTotalGB)
	}
}

func TestCalculateGpuVramMatchRate_UpsizingAndDownsizing(t *testing.T) {
	node16GB := onpremmodel.NodeProperty{
		MachineId: "gpu-node-16gb",
		GPUCards: []onpremmodel.GpuCardProperty{
			{Vendor: "NVIDIA", Model: "T4", MemoryTotalGB: 16},
		},
	}

	// Case 1: Exact match -> 100%
	spec16GB := cloudmodel.SpecInfo{AcceleratorCount: 1, AcceleratorMemoryGB: 16}
	if got := calculateGpuVramMatchRate(node16GB, spec16GB); math.Abs(got-100.0) > 0.01 {
		t.Errorf("got %v, want ~100.0", got)
	}

	// Case 2: Upsizing (16GB -> 24GB) -> 100% (sufficient VRAM to prevent OOM)
	spec24GB := cloudmodel.SpecInfo{AcceleratorCount: 1, AcceleratorMemoryGB: 24}
	if got := calculateGpuVramMatchRate(node16GB, spec24GB); math.Abs(got-100.0) > 0.01 {
		t.Errorf("got %v, want ~100.0", got)
	}

	// Case 3: Downsizing (24GB -> 16GB) -> 66.67%
	node24GB := onpremmodel.NodeProperty{
		MachineId: "gpu-node-24gb",
		GPUCards: []onpremmodel.GpuCardProperty{
			{Vendor: "NVIDIA", Model: "L4", MemoryTotalGB: 24},
		},
	}
	if got := calculateGpuVramMatchRate(node24GB, spec16GB); math.Abs(got-66.67) > 0.01 {
		t.Errorf("got %v, want ~66.67", got)
	}

	// Case 4: No GPU in target spec -> 0%
	spec0GB := cloudmodel.SpecInfo{AcceleratorCount: 0, AcceleratorMemoryGB: 0}
	if got := calculateGpuVramMatchRate(node24GB, spec0GB); math.Abs(got-0.0) > 0.01 {
		t.Errorf("got %v, want ~0.0", got)
	}
}

func TestFindAndSortVmOsImageInfoListBySimilarity_GpuSuitabilityPriority(t *testing.T) {
	gpuNode := onpremmodel.NodeProperty{
		MachineId: "gpu-worker",
		OS: onpremmodel.OsProperty{
			ID:              "ubuntu",
			VersionID:       "22.04",
			VersionCodename: "jammy",
		},
		CPU: onpremmodel.CpuProperty{Architecture: "amd64"},
		GPUCards: []onpremmodel.GpuCardProperty{
			{Vendor: "NVIDIA", Model: "L4", MemoryTotalGB: 24},
		},
	}

	standardImg := cloudmodel.ImageInfo{
		Id:             "img-standard",
		CspImageName:   "ubuntu/images/hvm-ssd/ubuntu-jammy-22.04-amd64-server",
		OSType:         "ubuntu 22.04",
		OSArchitecture: "amd64",
		OSDistribution: "ubuntu jammy 22.04",
		IsGPUImage:     false,
	}

	gpuImg := cloudmodel.ImageInfo{
		Id:             "img-gpu-driver",
		CspImageName:   "Deep Learning OSS Nvidia Driver AMI GPU PyTorch (Ubuntu 22.04)",
		OSType:         "ubuntu 22.04",
		OSArchitecture: "amd64",
		OSDistribution: "ubuntu jammy 22.04 nvidia cuda",
		IsGPUImage:     true,
	}

	keywords, kwDelimiters, imgDelimiters := SetKeywordsAndDelimeters(gpuNode)

	// Clean canonical base OS image is prioritized over bloated GPU image for GPU nodes.
	sortedForGpu := FindAndSortVmOsImageInfoListBySimilarity("aws", keywords, kwDelimiters, []cloudmodel.ImageInfo{standardImg, gpuImg}, imgDelimiters, gpuNode)
	if len(sortedForGpu) != 2 {
		t.Fatalf("got %d sortedForGpu, want 2", len(sortedForGpu))
	}
	if sortedForGpu[0].Id != "img-standard" {
		t.Errorf("got sortedForGpu[0].Id %q, want %q", sortedForGpu[0].Id, "img-standard")
	}

	// For CPU-only node, canonical shorter standard base image is also preferred.
	cpuNode := gpuNode
	cpuNode.GPUCards = nil
	sortedForCpu := FindAndSortVmOsImageInfoListBySimilarity("aws", keywords, kwDelimiters, []cloudmodel.ImageInfo{standardImg, gpuImg}, imgDelimiters, cpuNode)
	if len(sortedForCpu) != 2 {
		t.Fatalf("got %d sortedForCpu, want 2", len(sortedForCpu))
	}
	if sortedForCpu[0].Id != "img-standard" {
		t.Errorf("got sortedForCpu[0].Id %q, want %q", sortedForCpu[0].Id, "img-standard")
	}
}

func TestCalculateCandidateMatchRateWithDetails_InstanceWeightedAverage(t *testing.T) {
	cpuNode := onpremmodel.NodeProperty{
		MachineId: "web-cpu",
		CPU:       onpremmodel.CpuProperty{Cpus: 4, Threads: 1, Architecture: "amd64"},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 16},
		OS:        onpremmodel.OsProperty{ID: "ubuntu", VersionID: "22.04", VersionCodename: "jammy"},
	}
	gpuNode := onpremmodel.NodeProperty{
		MachineId: "ai-gpu",
		CPU:       onpremmodel.CpuProperty{Cpus: 8, Threads: 1, Architecture: "amd64"},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 32},
		OS:        onpremmodel.OsProperty{ID: "ubuntu", VersionID: "22.04", VersionCodename: "jammy"},
		GPUCards:  []onpremmodel.GpuCardProperty{{Vendor: "NVIDIA", Model: "NVIDIA L4", MemoryTotalGB: 24}},
	}

	srcInfra := onpremmodel.OnpremInfra{Nodes: []onpremmodel.NodeProperty{cpuNode, gpuNode}}
	specs := []cloudmodel.SpecInfo{
		{Id: "spec-cpu", CspSpecName: "m6i.xlarge", VCPU: 4, MemoryGiB: 16, CostPerHour: 0.192},
		{Id: "spec-gpu", CspSpecName: "g5.2xlarge", VCPU: 8, MemoryGiB: 32, AcceleratorCount: 1, AcceleratorMemoryGB: 24, AcceleratorModel: "NVIDIA A10G", CostPerHour: 1.212},
	}
	images := []cloudmodel.ImageInfo{
		{Id: "img-ubuntu", CspImageName: "ubuntu-22.04-amd64", OSType: "ubuntu 22.04", OSArchitecture: "amd64", OSDistribution: "ubuntu jammy 22.04"},
	}
	nodeGroups := []cloudmodel.CreateNodeGroupReq{
		{Name: "ng-web", SpecId: "spec-cpu", ImageId: "img-ubuntu", NodeGroupSize: 3},
		{Name: "ng-ai", SpecId: "spec-gpu", ImageId: "img-ubuntu", NodeGroupSize: 1},
	}

	status, _, summary := calculateCandidateMatchRateWithDetails("aws", nodeGroups, srcInfra, specs, images, 90.0)
	// 3 CPU instances (3 dims each @ 100% -> 9*100 = 900) + 1 GPU instance (5*100 + 75 = 575) => 1475 / 15 = 98.333%
	if status != "partially-matched" {
		t.Errorf("got status %q, want %q", status, "partially-matched")
	}
	if summary.TotalVMs != 4 {
		t.Errorf("got TotalVMs %d, want 4", summary.TotalVMs)
	}
	if math.Abs(summary.BestEffortRate-75.0) > 0.01 {
		t.Errorf("got BestEffortRate %v, want ~75.0", summary.BestEffortRate)
	}
	if math.Abs(summary.AvgMatchRate-1475.0/15.0) > 0.01 {
		t.Errorf("got AvgMatchRate %v, want ~%v", summary.AvgMatchRate, 1475.0/15.0)
	}

	costSummary := CalculateCandidateHourlyCost(cloudmodel.RecommendedInfra{
		TargetInfra:    cloudmodel.InfraReq{NodeGroups: nodeGroups},
		TargetSpecList: specs,
		TargetNlbList:  []cloudmodel.NlbReq{{Description: "nlb-1"}},
	})
	if costSummary.TotalVmCount != 4 {
		t.Errorf("got TotalVmCount %d, want 4", costSummary.TotalVmCount)
	}
	if costSummary.CpuVmCount != 3 {
		t.Errorf("got CpuVmCount %d, want 3", costSummary.CpuVmCount)
	}
	if costSummary.GpuVmCount != 1 {
		t.Errorf("got GpuVmCount %d, want 1", costSummary.GpuVmCount)
	}
	if costSummary.NlbCount != 1 {
		t.Errorf("got NlbCount %d, want 1", costSummary.NlbCount)
	}
	if wantCost := 3*0.192 + 1.212; math.Abs(costSummary.TotalHourlyCostUSD-wantCost) > 0.0001 {
		t.Errorf("got TotalHourlyCostUSD %v, want ~%v", costSummary.TotalHourlyCostUSD, wantCost)
	}
}

func TestCalculateMemberWeightedMatchRate_PenalizesCpuOnGpuSpec(t *testing.T) {
	cpuNode := onpremmodel.NodeProperty{
		MachineId: "web-cpu",
		CPU:       onpremmodel.CpuProperty{Cpus: 4, Threads: 1, Architecture: "amd64"},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 16},
		OS:        onpremmodel.OsProperty{ID: "ubuntu", VersionID: "22.04", VersionCodename: "jammy"},
	}
	gpuNode := onpremmodel.NodeProperty{
		MachineId: "ai-gpu",
		CPU:       onpremmodel.CpuProperty{Cpus: 8, Threads: 1, Architecture: "amd64"},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 32},
		OS:        onpremmodel.OsProperty{ID: "ubuntu", VersionID: "22.04", VersionCodename: "jammy"},
		GPUCards:  []onpremmodel.GpuCardProperty{{Vendor: "NVIDIA", Model: "NVIDIA T4", MemoryTotalGB: 16}},
	}

	specs := []cloudmodel.SpecInfo{
		{Id: "spec-cpu", CspSpecName: "m6i.xlarge", VCPU: 4, MemoryGiB: 16, CostPerHour: 0.192},
		{Id: "spec-gpu", CspSpecName: "g4dn.2xlarge", VCPU: 8, MemoryGiB: 32, AcceleratorCount: 1, AcceleratorMemoryGB: 16, AcceleratorModel: "NVIDIA T4", CostPerHour: 0.752},
	}
	images := []cloudmodel.ImageInfo{
		{Id: "img-ubuntu", CspImageName: "ubuntu-22.04-amd64", OSType: "ubuntu 22.04", OSArchitecture: "amd64", OSDistribution: "ubuntu jammy 22.04"},
	}

	consBps := []nodeGroupBlueprint{{representativeNode: gpuNode, memberNodes: []onpremmodel.NodeProperty{cpuNode, gpuNode}}}
	consNgs := []cloudmodel.CreateNodeGroupReq{{Name: "ng-cons", SpecId: "spec-gpu", ImageId: "img-ubuntu", NodeGroupSize: 2}}
	_, _, consSummary := calculateMemberWeightedMatchRateWithDetails("aws", consNgs, consBps, specs, images, 85.0)

	divBps := []nodeGroupBlueprint{
		{representativeNode: cpuNode, memberNodes: []onpremmodel.NodeProperty{cpuNode}},
		{representativeNode: gpuNode, memberNodes: []onpremmodel.NodeProperty{gpuNode}},
	}
	divNgs := []cloudmodel.CreateNodeGroupReq{
		{Name: "ng-cpu", SpecId: "spec-cpu", ImageId: "img-ubuntu", NodeGroupSize: 1},
		{Name: "ng-gpu", SpecId: "spec-gpu", ImageId: "img-ubuntu", NodeGroupSize: 1},
	}
	divStatus, _, divSummary := calculateMemberWeightedMatchRateWithDetails("aws", divNgs, divBps, specs, images, 85.0)

	if divStatus != "highly-matched" {
		t.Errorf("got divStatus %q, want %q", divStatus, "highly-matched")
	}
	if !(consSummary.AvgMatchRate < divSummary.AvgMatchRate) {
		t.Errorf("expected consSummary.AvgMatchRate (%v) < divSummary.AvgMatchRate (%v)", consSummary.AvgMatchRate, divSummary.AvgMatchRate)
	}
}

func TestCalculateCandidateHourlyCost_IncludesDiskTotals(t *testing.T) {
	candidate := cloudmodel.RecommendedInfra{
		TargetInfra: cloudmodel.InfraReq{
			NodeGroups: []cloudmodel.CreateNodeGroupReq{
				{
					Name:          "ng-web",
					SpecId:        "spec-cpu",
					NodeGroupSize: 3,
					RootDiskSize:  50,
					DataDiskIds:   []string{"ng-web-dd-1", "ng-web-dd-2"},
				},
				{
					Name:          "ng-ai",
					SpecId:        "spec-gpu",
					NodeGroupSize: 1,
					RootDiskSize:  100,
					DataDiskIds:   []string{"ng-ai-dd-1"},
				},
			},
		},
		TargetSpecList: []cloudmodel.SpecInfo{
			{Id: "spec-cpu", CostPerHour: 0.2},
			{Id: "spec-gpu", CostPerHour: 1.5, AcceleratorCount: 1},
		},
		TargetDataDiskList: []cloudmodel.DataDiskReq{
			{Name: "ng-web-dd-1", DiskType: "gp3", DiskSize: 200},
			{Name: "ng-web-dd-2", DiskType: "st1", DiskSize: 500},
			{Name: "ng-ai-dd-1", DiskType: "gp3", DiskSize: 1000},
		},
	}

	cost := CalculateCandidateHourlyCost(candidate)
	if cost.TotalVmCount != 4 {
		t.Errorf("got TotalVmCount %d, want 4", cost.TotalVmCount)
	}
	if cost.CpuVmCount != 3 {
		t.Errorf("got CpuVmCount %d, want 3", cost.CpuVmCount)
	}
	if cost.GpuVmCount != 1 {
		t.Errorf("got GpuVmCount %d, want 1", cost.GpuVmCount)
	}
	if cost.TotalRootDiskGB != 3*50+1*100 {
		t.Errorf("got TotalRootDiskGB %d, want %d", cost.TotalRootDiskGB, 3*50+1*100)
	}
	if cost.TotalDataDiskGB != 3*(200+500)+1*1000 {
		t.Errorf("got TotalDataDiskGB %d, want %d", cost.TotalDataDiskGB, 3*(200+500)+1*1000)
	}
	if cost.DataDiskCount != 3*2+1*1 {
		t.Errorf("got DataDiskCount %d, want %d", cost.DataDiskCount, 3*2+1*1)
	}
}
