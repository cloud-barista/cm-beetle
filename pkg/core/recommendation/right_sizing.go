package recommendation

import (
	"fmt"
	"math"

	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
)

const (
	// RightSizingHeadroomFactor applies a 20% safety headroom on top of P95 utilization.
	RightSizingHeadroomFactor = 1.20
	// MinRightSizedVCPU enforces a minimum floor of 1 vCPU after right-sizing.
	MinRightSizedVCPU uint32 = 1
	// MinRightSizedMemoryGiB enforces a minimum floor of 1 GiB memory after right-sizing.
	MinRightSizedMemoryGiB uint32 = 1
)

// EffectiveNodeDemand captures provisioned vs utilization-adjusted resource targets for a node.
type EffectiveNodeDemand struct {
	ProvisionedVCPUs   uint32
	EffectiveVCPUs     uint32
	CPURightSized      bool
	ProvisionedMemory  uint32
	EffectiveMemory    uint32
	MemoryRightSized   bool
	ProvisionedGpuVram float32
	EffectiveGpuVram   float32
	GPUScaledUp        bool
}

// ValidateInfraUtilization validates user-supplied utilization summaries across all source nodes.
func ValidateInfraUtilization(srcInfra onpremmodel.OnpremInfra) error {
	for _, node := range srcInfra.Nodes {
		if err := ValidateNodeUtilization(node); err != nil {
			return err
		}
	}
	return nil
}

// ValidateNodeUtilization enforces valid [0.0, 1.0] bounds and requires P95 > 0 when compute stats are present.
func ValidateNodeUtilization(node onpremmodel.NodeProperty) error {
	if node.Utilization == nil {
		return nil
	}
	u := node.Utilization
	label := node.MachineId
	if label == "" {
		label = node.Hostname
	}

	if err := validateRatioStats(label, "cpu", u.CPU); err != nil {
		return err
	}
	if err := validateRatioStats(label, "memory", u.Memory); err != nil {
		return err
	}
	if err := validateRatioStats(label, "gpu", u.GPU); err != nil {
		return err
	}
	if u.Disk != nil {
		if err := validateNonNegativeStats(label, "disk.iops", u.Disk.Iops); err != nil {
			return err
		}
		if err := validateNonNegativeStats(label, "disk.throughputMBps", u.Disk.ThroughputMBps); err != nil {
			return err
		}
	}
	if u.NetEgressGBPerMonth != nil {
		v := *u.NetEgressGBPerMonth
		if math.IsNaN(v) || math.IsInf(v, 0) || v < 0 {
			return fmt.Errorf("invalid utilization.netEgressGBPerMonth (%v) for node %q: must be finite and >= 0", v, label)
		}
	}
	return nil
}

func validateRatioStats(nodeLabel, metric string, stats *onpremmodel.UtilizationStats) error {
	if stats == nil {
		return nil
	}
	for _, item := range []struct {
		name string
		val  float64
	}{
		{"avg", stats.Avg},
		{"p95", stats.P95},
		{"max", stats.Max},
	} {
		if math.IsNaN(item.val) || math.IsInf(item.val, 0) || item.val < 0.0 || item.val > 1.0 {
			return fmt.Errorf("invalid utilization.%s.%s (%v) for node %q: must be within [0.0, 1.0]", metric, item.name, item.val, nodeLabel)
		}
	}
	if stats.P95 <= 0 {
		return fmt.Errorf("invalid utilization.%s.p95 (%v) for node %q: p95 must be > 0 when utilization.%s is provided", metric, stats.P95, nodeLabel, metric)
	}
	return nil
}

func validateNonNegativeStats(nodeLabel, metric string, stats *onpremmodel.UtilizationStats) error {
	if stats == nil {
		return nil
	}
	for _, item := range []struct {
		name string
		val  float64
	}{
		{"avg", stats.Avg},
		{"p95", stats.P95},
		{"max", stats.Max},
	} {
		if math.IsNaN(item.val) || math.IsInf(item.val, 0) || item.val < 0 {
			return fmt.Errorf("invalid utilization.%s.%s (%v) for node %q: must be finite and >= 0", metric, item.name, item.val, nodeLabel)
		}
	}
	return nil
}

// ComputeEffectiveNodeDemand calculates right-sized CPU/Memory (bidirectional) and GPU VRAM (scale-up only).
func ComputeEffectiveNodeDemand(node onpremmodel.NodeProperty) EffectiveNodeDemand {
	threads := node.CPU.Threads
	if threads == 0 {
		threads = 1
	}
	provVCPUs := uint32(node.CPU.Cpus * threads)
	provMemory := uint32(node.Memory.TotalSize)

	var provGpuVram float32
	if clusters := clusterGpuCards(node.GPUCards); len(clusters) > 0 {
		provGpuVram = clusters[0].MemoryTotalGB
	}

	demand := EffectiveNodeDemand{
		ProvisionedVCPUs:   provVCPUs,
		EffectiveVCPUs:     provVCPUs,
		ProvisionedMemory:  provMemory,
		EffectiveMemory:    provMemory,
		ProvisionedGpuVram: provGpuVram,
		EffectiveGpuVram:   provGpuVram,
	}
	if node.Utilization == nil {
		return demand
	}

	if node.Utilization.CPU != nil && node.Utilization.CPU.P95 > 0 && provVCPUs > 0 {
		eff := uint32(math.Ceil(float64(provVCPUs) * node.Utilization.CPU.P95 * RightSizingHeadroomFactor))
		if eff < MinRightSizedVCPU {
			eff = MinRightSizedVCPU
		}
		demand.EffectiveVCPUs = eff
		demand.CPURightSized = eff != provVCPUs
	}

	if node.Utilization.Memory != nil && node.Utilization.Memory.P95 > 0 && provMemory > 0 {
		eff := uint32(math.Ceil(float64(provMemory) * node.Utilization.Memory.P95 * RightSizingHeadroomFactor))
		if eff < MinRightSizedMemoryGiB {
			eff = MinRightSizedMemoryGiB
		}
		demand.EffectiveMemory = eff
		demand.MemoryRightSized = eff != provMemory
	}

	if node.Utilization.GPU != nil && node.Utilization.GPU.P95 > 0 && provGpuVram > 0 {
		scaled := float32(math.Ceil(float64(provGpuVram) * node.Utilization.GPU.P95 * RightSizingHeadroomFactor))
		if scaled > provGpuVram {
			demand.EffectiveGpuVram = scaled
			demand.GPUScaledUp = true
		}
	}

	return demand
}
