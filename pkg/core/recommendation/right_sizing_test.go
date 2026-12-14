package recommendation

import (
	"math"
	"testing"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
)

func TestComputeEffectiveNodeDemand_NilUtilizationUntouched(t *testing.T) {
	node := onpremmodel.NodeProperty{
		MachineId: "node-01",
		CPU:       onpremmodel.CpuProperty{Cpus: 2, Threads: 8},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 64},
		GPUCards:  []onpremmodel.GpuCardProperty{{Vendor: "NVIDIA", Model: "L4", MemoryTotalGB: 24}},
	}
	d := ComputeEffectiveNodeDemand(node)
	if d.ProvisionedVCPUs != uint32(16) {
		t.Errorf("got ProvisionedVCPUs %d, want 16", d.ProvisionedVCPUs)
	}
	if d.EffectiveVCPUs != uint32(16) {
		t.Errorf("got EffectiveVCPUs %d, want 16", d.EffectiveVCPUs)
	}
	if d.CPURightSized {
		t.Errorf("expected CPURightSized to be false")
	}
	if d.ProvisionedMemory != uint32(64) {
		t.Errorf("got ProvisionedMemory %d, want 64", d.ProvisionedMemory)
	}
	if d.EffectiveMemory != uint32(64) {
		t.Errorf("got EffectiveMemory %d, want 64", d.EffectiveMemory)
	}
	if d.MemoryRightSized {
		t.Errorf("expected MemoryRightSized to be false")
	}
	if d.ProvisionedGpuVram != float32(24) {
		t.Errorf("got ProvisionedGpuVram %v, want 24", d.ProvisionedGpuVram)
	}
	if d.EffectiveGpuVram != float32(24) {
		t.Errorf("got EffectiveGpuVram %v, want 24", d.EffectiveGpuVram)
	}
	if d.GPUScaledUp {
		t.Errorf("expected GPUScaledUp to be false")
	}
}

func TestComputeEffectiveNodeDemand_CpuMemoryBidirectionalAndFloor(t *testing.T) {
	node := onpremmodel.NodeProperty{
		MachineId: "node-down",
		CPU:       onpremmodel.CpuProperty{Cpus: 1, Threads: 16},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 64},
		Utilization: &onpremmodel.UtilizationProperty{
			CPU:    &onpremmodel.UtilizationStats{Avg: 0.15, P95: 0.40, Max: 0.55},
			Memory: &onpremmodel.UtilizationStats{Avg: 0.30, P95: 0.50, Max: 0.65},
		},
	}
	d := ComputeEffectiveNodeDemand(node)
	// ceil(16 * 0.40 * 1.2) = ceil(7.68) = 8
	if d.EffectiveVCPUs != uint32(8) {
		t.Errorf("got EffectiveVCPUs %d, want 8", d.EffectiveVCPUs)
	}
	if !d.CPURightSized {
		t.Errorf("expected CPURightSized to be true")
	}
	// ceil(64 * 0.50 * 1.2) = ceil(38.4) = 39
	if d.EffectiveMemory != uint32(39) {
		t.Errorf("got EffectiveMemory %d, want 39", d.EffectiveMemory)
	}
	if !d.MemoryRightSized {
		t.Errorf("expected MemoryRightSized to be true")
	}

	// Minimum floor clamp (4 vCPU @ 0.05 -> 1 vCPU)
	tiny := onpremmodel.NodeProperty{
		MachineId: "node-floor",
		CPU:       onpremmodel.CpuProperty{Cpus: 4, Threads: 1},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 4},
		Utilization: &onpremmodel.UtilizationProperty{
			CPU:    &onpremmodel.UtilizationStats{P95: 0.05},
			Memory: &onpremmodel.UtilizationStats{P95: 0.05},
		},
	}
	dt := ComputeEffectiveNodeDemand(tiny)
	if dt.EffectiveVCPUs != uint32(1) {
		t.Errorf("got tiny EffectiveVCPUs %d, want 1", dt.EffectiveVCPUs)
	}
	if dt.EffectiveMemory != uint32(1) {
		t.Errorf("got tiny EffectiveMemory %d, want 1", dt.EffectiveMemory)
	}

	// Scale up when saturated (16 vCPU @ 0.90 * 1.2 = 18)
	hot := onpremmodel.NodeProperty{
		MachineId: "node-hot",
		CPU:       onpremmodel.CpuProperty{Cpus: 16, Threads: 1},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 32},
		Utilization: &onpremmodel.UtilizationProperty{
			CPU: &onpremmodel.UtilizationStats{P95: 0.90},
		},
	}
	dh := ComputeEffectiveNodeDemand(hot)
	if dh.EffectiveVCPUs != uint32(18) {
		t.Errorf("got hot EffectiveVCPUs %d, want 18", dh.EffectiveVCPUs)
	}
	if !dh.CPURightSized {
		t.Errorf("expected hot CPURightSized to be true")
	}
}

func TestComputeEffectiveNodeDemand_GpuScaleUpOnlyFloorPreserving(t *testing.T) {
	lowGpu := onpremmodel.NodeProperty{
		MachineId: "gpu-low",
		CPU:       onpremmodel.CpuProperty{Cpus: 8, Threads: 1},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 32},
		GPUCards:  []onpremmodel.GpuCardProperty{{Vendor: "NVIDIA", Model: "L4", MemoryTotalGB: 24}},
		Utilization: &onpremmodel.UtilizationProperty{
			GPU: &onpremmodel.UtilizationStats{P95: 0.25},
		},
	}
	dl := ComputeEffectiveNodeDemand(lowGpu)
	if dl.EffectiveGpuVram != float32(24) {
		t.Errorf("got lowGpu EffectiveGpuVram %v, want 24", dl.EffectiveGpuVram)
	}
	if dl.GPUScaledUp {
		t.Errorf("expected lowGpu GPUScaledUp to be false")
	}

	hotGpu := lowGpu
	hotGpu.Utilization = &onpremmodel.UtilizationProperty{
		GPU: &onpremmodel.UtilizationStats{P95: 0.90},
	}
	dh := ComputeEffectiveNodeDemand(hotGpu)
	// ceil(24 * 0.90 * 1.2) = ceil(25.92) = 26
	if dh.EffectiveGpuVram != float32(26) {
		t.Errorf("got hotGpu EffectiveGpuVram %v, want 26", dh.EffectiveGpuVram)
	}
	if !dh.GPUScaledUp {
		t.Errorf("expected hotGpu GPUScaledUp to be true")
	}
}

func TestValidateNodeUtilization_NoFallbackErrors(t *testing.T) {
	neg := -1.0
	cases := []struct {
		name string
		util *onpremmodel.UtilizationProperty
	}{
		{"cpu p95 zero", &onpremmodel.UtilizationProperty{CPU: &onpremmodel.UtilizationStats{Avg: 0.2, P95: 0, Max: 0.5}}},
		{"cpu p95 > 1", &onpremmodel.UtilizationProperty{CPU: &onpremmodel.UtilizationStats{P95: 1.2}}},
		{"mem avg > 1", &onpremmodel.UtilizationProperty{Memory: &onpremmodel.UtilizationStats{Avg: 1.5, P95: 0.5}}},
		{"gpu max < 0", &onpremmodel.UtilizationProperty{GPU: &onpremmodel.UtilizationStats{P95: 0.5, Max: -0.1}}},
		{"cpu p95 NaN", &onpremmodel.UtilizationProperty{CPU: &onpremmodel.UtilizationStats{P95: math.NaN()}}},
		{"disk negative iops", &onpremmodel.UtilizationProperty{Disk: &onpremmodel.DiskUtilizationProperty{Iops: &onpremmodel.UtilizationStats{P95: -5}}}},
		{"negative net egress", &onpremmodel.UtilizationProperty{NetEgressGBPerMonth: &neg}},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := ValidateNodeUtilization(onpremmodel.NodeProperty{
				MachineId:   "m1",
				Utilization: tc.util,
			})
			if err == nil {
				t.Fatalf("expected error, got nil")
			}
		})
	}
}

func TestMatchRateVector_UsesEffectiveDemand(t *testing.T) {
	node := onpremmodel.NodeProperty{
		MachineId: "m-rs",
		CPU:       onpremmodel.CpuProperty{Cpus: 16, Threads: 1},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 64},
		OS:        onpremmodel.OsProperty{Name: "Ubuntu", Version: "22.04"},
		Utilization: &onpremmodel.UtilizationProperty{
			CPU:    &onpremmodel.UtilizationStats{P95: 0.40},
			Memory: &onpremmodel.UtilizationStats{P95: 0.50},
		},
	}
	spec := cloudmodel.SpecInfo{
		Id:        "c6i.2xlarge",
		VCPU:      8,
		MemoryGiB: 39,
	}
	img := cloudmodel.ImageInfo{
		Id:             "ami-ubuntu-22",
		OSType:         "Ubuntu 22.04",
		OSArchitecture: "x86_64",
	}
	vec := calculateMatchRateVector("aws", node, spec, img)
	if math.Abs(vec.CPU-100.0) > 0.01 {
		t.Errorf("got vec.CPU %v, want ~100.0", vec.CPU)
	}
	if math.Abs(vec.Memory-100.0) > 0.01 {
		t.Errorf("got vec.Memory %v, want ~100.0", vec.Memory)
	}

	gpuNode := onpremmodel.NodeProperty{
		MachineId: "g-rs",
		CPU:       onpremmodel.CpuProperty{Cpus: 8, Threads: 1},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 32},
		GPUCards:  []onpremmodel.GpuCardProperty{{Vendor: "NVIDIA", Model: "L4", MemoryTotalGB: 24}},
		Utilization: &onpremmodel.UtilizationProperty{
			GPU: &onpremmodel.UtilizationStats{P95: 0.90},
		},
	}
	gpuSpec := cloudmodel.SpecInfo{AcceleratorCount: 1, AcceleratorMemoryGB: 26}
	if got := calculateGpuVramMatchRate(gpuNode, gpuSpec); math.Abs(got-100.0) > 0.01 {
		t.Errorf("got gpu VRAM match rate %v, want ~100.0", got)
	}
}

func TestBuildNodeProfileCacheKey_DistinguishesUtilization(t *testing.T) {
	base := onpremmodel.NodeProperty{
		CPU:    onpremmodel.CpuProperty{Cpus: 16, Threads: 1, Architecture: "x86_64"},
		Memory: onpremmodel.MemoryProperty{TotalSize: 64},
		OS:     onpremmodel.OsProperty{ID: "ubuntu", VersionID: "22.04"},
	}
	withUtil := base
	withUtil.Utilization = &onpremmodel.UtilizationProperty{
		CPU: &onpremmodel.UtilizationStats{P95: 0.40},
	}
	kBase := buildNodeProfileCacheKey("aws", "ap-northeast-2", base)
	kWithUtil := buildNodeProfileCacheKey("aws", "ap-northeast-2", withUtil)
	if kBase == kWithUtil {
		t.Errorf("expected distinct cache keys, both got %q", kBase)
	}
}

func TestSynthesizeGroupRepresentativeNode_WithUtilization(t *testing.T) {
	n1 := onpremmodel.NodeProperty{
		MachineId: "m1",
		CPU:       onpremmodel.CpuProperty{Cpus: 16, Threads: 1},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 64},
		Utilization: &onpremmodel.UtilizationProperty{
			CPU:    &onpremmodel.UtilizationStats{P95: 0.25},
			Memory: &onpremmodel.UtilizationStats{P95: 0.25},
		},
	}
	n2 := onpremmodel.NodeProperty{
		MachineId: "m2",
		CPU:       onpremmodel.CpuProperty{Cpus: 8, Threads: 1},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 32},
		Utilization: &onpremmodel.UtilizationProperty{
			CPU:    &onpremmodel.UtilizationStats{P95: 0.60},
			Memory: &onpremmodel.UtilizationStats{P95: 0.70},
		},
	}
	byId := map[string]onpremmodel.NodeProperty{"m1": n1, "m2": n2}
	syn := synthesizeGroupRepresentativeNode([]string{"m1", "m2"}, byId)
	// m1 eff: cpu=ceil(16*0.25*1.2)=5, mem=ceil(64*0.25*1.2)=20
	// m2 eff: cpu=ceil(8*0.60*1.2)=6, mem=ceil(32*0.70*1.2)=27
	if syn.CPU.Cpus != uint32(6) {
		t.Errorf("got syn.CPU.Cpus %d, want 6", syn.CPU.Cpus)
	}
	if syn.CPU.Threads != uint32(1) {
		t.Errorf("got syn.CPU.Threads %d, want 1", syn.CPU.Threads)
	}
	if syn.Memory.TotalSize != uint64(27) {
		t.Errorf("got syn.Memory.TotalSize %d, want 27", syn.Memory.TotalSize)
	}
	if syn.Utilization != nil {
		t.Errorf("expected nil syn.Utilization, got %v", syn.Utilization)
	}
}
