package recommendation

import (
	"context"
	"fmt"
	"sort"
	"strings"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
	"github.com/cloud-barista/cm-beetle/pkg/compat"
	"github.com/cloud-barista/cm-beetle/pkg/modelconv"
	"github.com/rs/zerolog/log"
)

// Recommendation limits constants for VM specs
const (
	defaultSpecsLimit = 30
)

// GetDefaultSpecsLimit returns the default VM specs recommendation limit
func GetDefaultSpecsLimit() int {
	return defaultSpecsLimit
}

// defaultArchitecture is the fallback CPU architecture when not specified.
const defaultArchitecture = "x86_64"

// filterNcpKvmTbSpecs filters Tumblebug NCP specs to KVM hypervisor and zone-available specs only.
func filterNcpKvmTbSpecs(region string, specs []tbmodel.SpecInfo) []tbmodel.SpecInfo {
	kvmSpecs := make([]tbmodel.SpecInfo, 0, len(specs))
	for _, spec := range specs {
		if !compat.IsNcpSpecAvailableInZone(region, spec.CspSpecName) {
			log.Debug().Msgf("NCP: excluded unavailable spec %s for zone/region %s", spec.CspSpecName, region)
			continue
		}
		for _, detail := range spec.Details {
			if strings.EqualFold(detail.Key, "HypervisorType") && strings.Contains(strings.ToLower(detail.Value), "kvm") {
				kvmSpecs = append(kvmSpecs, spec)
				break
			}
		}
	}
	return kvmSpecs
}

// RecommendNodeSpecs recommends appropriate node specs (VM specs) for the given node.
// It delegates to specialized recommendation pipelines based on GPU presence:
// - recommendGpuNodeSpec for nodes with GPU accelerators
// - recommendCpuNodeSpec for general-purpose CPU nodes
func RecommendNodeSpecs(ctx context.Context, csp string, region string, node onpremmodel.NodeProperty, limit int) (vmSpecList []cloudmodel.SpecInfo, length int, err error) {
	node = SanitizeSourceNode(node)
	if err := ValidateNodeUtilization(node); err != nil {
		return nil, -1, err
	}

	if limit <= 0 {
		log.Warn().Msgf("Invalid limit value: %d, setting to default: %d", limit, defaultSpecsLimit)
		limit = defaultSpecsLimit
	}

	if hasGpu(node) {
		return recommendGpuNodeSpec(ctx, csp, region, node, limit)
	}

	return recommendCpuNodeSpec(ctx, csp, region, node, limit)
}

// recommendCpuNodeSpec recommends appropriate general-purpose CPU node specs for the given node.
func recommendCpuNodeSpec(ctx context.Context, csp string, region string, node onpremmodel.NodeProperty, limit int) (vmSpecList []cloudmodel.SpecInfo, length int, err error) {
	var emptyResp = []cloudmodel.SpecInfo{}

	// Extract effective resource demand (right-sized if Utilization is provided).
	demand := ComputeEffectiveNodeDemand(node)
	vcpusCalculated := demand.EffectiveVCPUs
	memory := demand.EffectiveMemory

	providerName := strings.ToLower(csp)
	regionName := strings.ToLower(region)

	architecture := node.CPU.Architecture
	if architecture == "" || architecture == "amd64" {
		architecture = defaultArchitecture
	}

	// Iterative search with increasing rangeWeight to find suitable node specs
	const (
		initialRangeWeight = 1
		maxRangeWeight     = 5
	)

	var (
		nodeSpecInfoList []tbmodel.SpecInfo
	)

	// Retry loop: increase rangeWeight if no specs are found
	for rangeWeight := initialRangeWeight; rangeWeight <= maxRangeWeight; rangeWeight++ {
		planToSearchProperNode, vcpusMin, vcpusMax, memoryMin, memoryMax := buildCpuDeploymentPlan(
			node, csp, region, architecture, vcpusCalculated, memory, rangeWeight, limit,
		)

		log.Debug().
			Str("machineId", node.MachineId).
			Int("rangeWeight", rangeWeight).
			Uint32("originalCpu*Threads", vcpusCalculated).
			Uint32("originalMemory", memory).
			Uint32("vcpuRange", vcpusMax-vcpusMin).
			Uint32("memoryRange", memoryMax-memoryMin).
			Str("provider", providerName).
			Str("region", regionName).
			Str("architecture", architecture).
			Msgf("Calculating CPU node spec recommendations for machine: %s (attempt %d/%d)", node.MachineId, rangeWeight, maxRangeWeight)

		log.Debug().Msgf("Deployment plan for machine %s: %s", node.MachineId, planToSearchProperNode)

		// Call Tumblebug API to get recommended node specs
		var err error
		nodeSpecInfoList, err = tbclient.NewSession().SetContext(ctx).InfraRecommendSpec(planToSearchProperNode)
		if err != nil {
			log.Error().Err(err).
				Str("machineId", node.MachineId).
				Str("provider", providerName).
				Str("region", regionName).
				Int("rangeWeight", rangeWeight).
				Msg("Failed to get node spec recommendations from Tumblebug")
			return emptyResp, -1, fmt.Errorf("failed to get node spec recommendations for machine %s: %w", node.MachineId, err)
		}

		// Filter NCP specs to KVM hypervisor and zone availability before cost filtering
		if strings.Contains(providerName, "ncp") {
			log.Debug().
				Str("machineId", node.MachineId).
				Int("rangeWeight", rangeWeight).
				Msg("Filtering node specs for KVM hypervisor and zone availability (NCP)")

			nodeSpecInfoList = filterNcpKvmTbSpecs(region, nodeSpecInfoList)
			if len(nodeSpecInfoList) == 0 {
				log.Warn().
					Str("machineId", node.MachineId).
					Int("rangeWeight", rangeWeight).
					Msg("No KVM-compatible specs found for NCP in this attempt")
			}
		}

		// Exclude unprovisionable specs based on runtime availability metadata.
		nodeSpecInfoList = filterAvailableTbSpecs(providerName, nodeSpecInfoList)

		// Filter specs with valid cost, relaxing only if all remaining candidates have unknown pricing (-1)
		nodeSpecInfoList = filterPricedSpecs(nodeSpecInfoList)

		// If specs are found, break the retry loop
		if len(nodeSpecInfoList) > 0 {
			log.Debug().
				Str("machineId", node.MachineId).
				Int("rangeWeight", rangeWeight).
				Uint32("vcpusCalculated", vcpusCalculated).
				Uint32("memory", memory).
				Msgf("Found %d node spec recommendations for machine: %s with rangeWeight: %d", len(nodeSpecInfoList), node.MachineId, rangeWeight)
			break
		}

		log.Warn().
			Str("machineId", node.MachineId).
			Int("rangeWeight", rangeWeight).
			Int("maxRangeWeight", maxRangeWeight).
			Msgf("No node specs found for machine %s with rangeWeight %d, retrying with increased range...", node.MachineId, rangeWeight)
	}

	// Final check after all retry attempts
	numOfNodeSpecs := len(nodeSpecInfoList)
	if numOfNodeSpecs == 0 {
		err := fmt.Errorf("no node specs recommended for machine %s after %d attempts (vcpusCalculated: %d, memory: %d GiB)",
			node.MachineId, maxRangeWeight, vcpusCalculated, memory)
		log.Warn().Err(err).
			Str("machineId", node.MachineId).
			Uint32("vcpusCalculated", vcpusCalculated).
			Uint32("memory", memory).
			Msg("No node specifications found")
		return emptyResp, -1, err
	}

	// Convert all candidate specs before ranking
	convertedNodeSpecList, err := modelconv.ConvertWithValidation[[]tbmodel.SpecInfo, []cloudmodel.SpecInfo](nodeSpecInfoList)
	if err != nil {
		log.Error().Err(err).
			Str("machineId", node.MachineId).
			Msg("Failed to convert node spec list model")
		return emptyResp, -1, fmt.Errorf("failed to convert node spec list model for machine %s: %w", node.MachineId, err)
	}

	// Rank candidate specs by CPU vendor match, proximity, and cost
	sortByProximityWithCost(convertedNodeSpecList, vcpusCalculated, memory, providerName, extractCpuVendor(node.CPU.Vendor, node.CPU.Model))

	// Apply requested limit after ranking so top-ranked specs are preserved
	if limit > 0 && len(convertedNodeSpecList) > limit {
		convertedNodeSpecList = convertedNodeSpecList[:limit]
	}

	log.Debug().
		Str("machineId", node.MachineId).
		Int("finalSpecCount", len(convertedNodeSpecList)).
		Msg("Finalized node spec recommendations")

	log.Info().
		Str("machineId", node.MachineId).
		Int("recommendedSpecs", len(convertedNodeSpecList)).
		Msgf("Successfully recommended %d CPU node specifications for machine: %s", len(convertedNodeSpecList), node.MachineId)

	return convertedNodeSpecList, numOfNodeSpecs, nil
}

// buildCpuDeploymentPlan constructs the deployment plan JSON for CPU-centric node spec recommendation.
func buildCpuDeploymentPlan(
	node onpremmodel.NodeProperty,
	csp string,
	region string,
	architecture string,
	vcpusCalculated uint32,
	memory uint32,
	rangeWeight int,
	limit int,
) (string, uint32, uint32, uint32, uint32) {
	const planTemplate = `{
		"filter": {
			"policy": [
				{
					"condition": [
						{"operand": "%d", "operator": ">="},
						{"operand": "%d", "operator": "<="}
					],
					"metric": "vCPU"
				},
				{
					"condition": [
						{"operand": "%d", "operator": ">="},
						{"operand": "%d", "operator": "<="}
					],
					"metric": "memoryGiB"
				},
				{
					"condition": [{"operand": "%s"}],
					"metric": "providerName"
				},
				{
					"condition": [{"operand": "%s"}],
					"metric": "regionName"
				},
				{
					"condition": [{"operand": "%s"}],
					"metric": "architecture"
				}
			]
		},
		"limit": %d,
		"priority": {
			"policy": [{"metric": "cost"}]
		}
	}`

	vcpusMin, vcpusMax, memoryMin, memoryMax := calculateOptimalRange(vcpusCalculated, memory, rangeWeight)

	providerName := strings.ToLower(csp)
	regionName := strings.ToLower(region)

	plan := fmt.Sprintf(planTemplate,
		vcpusMin, vcpusMax,
		memoryMin, memoryMax,
		providerName, regionName, architecture,
		limit,
	)

	return plan, vcpusMin, vcpusMax, memoryMin, memoryMax
}

// specRankingContext carries whatever inputs the ranking criteria below need.
type specRankingContext struct {
	vcpus        uint32
	memory       uint32
	csp          string
	cpuVendor    string
	vendorByName map[string]string // precomputed once per call, keyed by CspSpecName
}

// specCriterion compares two specs on one ranking dimension: negative if a ranks first, positive
// if b does, zero if tied (falls through to the next criterion in the chain).
type specCriterion func(ctx specRankingContext, a, b cloudmodel.SpecInfo) int

// byAvailability prefers verified Available specs over Unverified ones at equal suitability.
func byAvailability(ctx specRankingContext, a, b cloudmodel.SpecInfo) int {
	return availabilityPriority(a) - availabilityPriority(b)
}

// byCost ranks the cheaper spec first.
func byCost(ctx specRankingContext, a, b cloudmodel.SpecInfo) int {
	switch {
	case a.CostPerHour < b.CostPerHour:
		return -1
	case a.CostPerHour > b.CostPerHour:
		return 1
	default:
		return 0
	}
}

// rankSpecs sorts vmSpecs in place: the first criterion that isn't tied decides the order; ties
// cascade to the next criterion in the list.
func rankSpecs(ctx specRankingContext, vmSpecs []cloudmodel.SpecInfo, criteria ...specCriterion) {
	sort.Slice(vmSpecs, func(i, j int) bool {
		for _, c := range criteria {
			if d := c(ctx, vmSpecs[i], vmSpecs[j]); d != 0 {
				return d < 0
			}
		}
		return false
	})
}

// sortByProximityWithCost sorts VM specs by CPU vendor match with the source server (when known),
// then by proximity to the desired resource allocation, then by cost. When the source vendor is
// unknown, vendorMatch always ties (see vendorRank) and this reduces to proximity-then-cost.
func sortByProximityWithCost(vmSpecs []cloudmodel.SpecInfo, vcpus, memory uint32, csp string, cpuVendor string) {

	// Derive node's spec type (i.e. compute intensive type, memory intensive type, general purpose type)
	machineType := deriveMachineType(vcpus, memory)

	log.Debug().Msgf("Sorting VM specs for machine type: %s (vcpus: %d, memory: %d GiB)", machineType, vcpus, memory)

	ctx := specRankingContext{vcpus: vcpus, memory: memory, csp: csp, cpuVendor: cpuVendor}
	if cpuVendor != "" {
		ctx.vendorByName = make(map[string]string, len(vmSpecs))
		for _, s := range vmSpecs {
			ctx.vendorByName[s.CspSpecName] = compat.GetCpuVendor(csp, s)
		}
	}

	// Sort based on the machine type; within each type, vendor match dominates when the source
	// vendor is known, then proximity, then cost as the final tie-break.
	switch machineType {
	case "compute-intensive":
		rankSpecs(ctx, vmSpecs, vendorMatch, vcpuProximity, memoryProximity, byAvailability, byCost)
	case "memory-intensive":
		rankSpecs(ctx, vmSpecs, vendorMatch, memoryProximity, vcpuProximity, byAvailability, byCost)
	default: // "general-purpose"
		rankSpecs(ctx, vmSpecs, vendorMatch, manhattanProximity, byAvailability, byCost)
	}
}

// sortK8sSpecsByProximity sorts K8s worker specs by proximity to the source size, then by cost.
//
// Unlike the VM path (sortByProximityWithCost), CPU vendor match is deliberately NOT a ranking
// criterion. Every candidate reaching here is already >= the source, because the K8s spec search
// clamps its lower bound to the source size (see RecommendK8sNodeSpecs) — so promoting a
// vendor match can only mean paying for a node larger than the workload needs. Concretely, for a
// source of 8 vCPU / 16 GiB on Intel, vendorMatch ranks an Intel 8 vCPU / 32 GiB spec above an
// exact-fit AMD 8 vCPU / 16 GiB one, doubling the memory bill. A lifted-and-shifted VM may care
// about CPU vendor parity; containers on a K8s worker generally do not.
func sortK8sSpecsByProximity(k8sSpecs []cloudmodel.SpecInfo, vcpus, memory uint32) {

	machineType := deriveMachineType(vcpus, memory)

	log.Debug().Msgf("Sorting K8s node specs for machine type: %s (vcpus: %d, memory: %d GiB)", machineType, vcpus, memory)

	ctx := specRankingContext{vcpus: vcpus, memory: memory}

	switch machineType {
	case "compute-intensive":
		rankSpecs(ctx, k8sSpecs, vcpuProximity, memoryProximity, byCost)
	case "memory-intensive":
		rankSpecs(ctx, k8sSpecs, memoryProximity, vcpuProximity, byCost)
	default: // "general-purpose"
		rankSpecs(ctx, k8sSpecs, manhattanProximity, byCost)
	}
}

// vcpuProximity ranks the spec whose vCPU count is closer to the target first.
func vcpuProximity(ctx specRankingContext, a, b cloudmodel.SpecInfo) int {
	return int(abs(int32(a.VCPU)-int32(ctx.vcpus))) - int(abs(int32(b.VCPU)-int32(ctx.vcpus)))
}

// memoryProximity ranks the spec whose memory size is closer to the target first.
func memoryProximity(ctx specRankingContext, a, b cloudmodel.SpecInfo) int {
	return int(abs(int32(a.MemoryGiB)-int32(ctx.memory))) - int(abs(int32(b.MemoryGiB)-int32(ctx.memory)))
}

// manhattanProximity ranks by combined vCPU+memory distance (L1 norm).
func manhattanProximity(ctx specRankingContext, a, b cloudmodel.SpecInfo) int {
	da := abs(int32(a.VCPU)-int32(ctx.vcpus)) + abs(int32(a.MemoryGiB)-int32(ctx.memory))
	db := abs(int32(b.VCPU)-int32(ctx.vcpus)) + abs(int32(b.MemoryGiB)-int32(ctx.memory))
	return int(da - db)
}

// vendorMatch ranks the spec matching the source server's CPU vendor first.
func vendorMatch(ctx specRankingContext, a, b cloudmodel.SpecInfo) int {
	return vendorRank(ctx.cpuVendor, ctx.vendorByName, a) - vendorRank(ctx.cpuVendor, ctx.vendorByName, b)
}

// vendorRank returns 0 if spec's vendor matches sourceVendor, 1 otherwise.
func vendorRank(sourceVendor string, vendorByName map[string]string, spec cloudmodel.SpecInfo) int {
	if sourceVendor == "" || vendorByName == nil {
		return 0
	}
	if vendorByName[spec.CspSpecName] == sourceVendor {
		return 0
	}
	return 1
}

// cpuVendorAliases maps a lowercase substring to its canonical vendor name.
var cpuVendorAliases = []struct {
	substring string
	vendor    string
}{
	{"intel", "intel"},
	{"amd", "amd"},
	{"ampere", "arm"},
	{"arm", "arm"},
}

// extractCpuVendor extracts a canonical vendor ("intel"/"amd"/"arm"/"") from on-prem CPU vendor and model strings.
func extractCpuVendor(vendor, model string) string {
	for _, text := range []string{vendor, model} {
		v := strings.ToLower(strings.TrimSpace(text))
		if v == "" {
			continue
		}
		for _, alias := range cpuVendorAliases {
			if strings.Contains(v, alias.substring) {
				return alias.vendor
			}
		}
	}
	return ""
}

// deriveMachineType derives the machine type based on vCPU and memory.
func deriveMachineType(vcpus uint32, memory uint32) (machineType string) {
	const (
		computeIntensiveRatioThreshold = 3.0 // 1:2 ratio instances
		memoryIntensiveRatioThreshold  = 7.0 // 1:8 ratio instances
	)

	memoryToVcpuRatio := float64(memory) / float64(vcpus)

	switch {
	case memoryToVcpuRatio <= computeIntensiveRatioThreshold:
		return "compute-intensive"
	case memoryToVcpuRatio >= memoryIntensiveRatioThreshold:
		return "memory-intensive"
	default:
		return "general-purpose"
	}
}

// calculateOptimalRange calculates optimal vCPU and memory ranges based on instance patterns.
func calculateOptimalRange(vcpus uint32, memory uint32, rangeWeight int) (vcpusMin, vcpusMax, memoryMin, memoryMax uint32) {
	const (
		computeIntensiveRatioThreshold = 3.0
		memoryIntensiveRatioThreshold  = 7.0
	)

	memoryToVcpuRatio := float64(memory) / float64(vcpus)

	switch {
	case memoryToVcpuRatio <= computeIntensiveRatioThreshold:
		return calculateComputeIntensiveRange(vcpus, memory, rangeWeight)
	case memoryToVcpuRatio >= memoryIntensiveRatioThreshold:
		return calculateMemoryIntensiveRange(vcpus, memory, rangeWeight)
	default:
		return calculateGeneralPurposeRange(vcpus, memory, rangeWeight)
	}
}

func calculateComputeIntensiveRange(vcpus, memory uint32, rangeWeight int) (vcpusRangeMin, vcpusRangeMax, memoryRangeMin, memoryRangeMax uint32) {
	log.Debug().Msgf("Classified as Compute Intensive workload (vcpus: %d, memory: %d GiB)", vcpus, memory)

	const (
		memoryMultiplier             = 4
		primeNumSearchIterationCount = 2
	)

	vcpusRangeMin = vcpus
	vcpusRangeMax = vcpus
	for i := 0; i < primeNumSearchIterationCount*rangeWeight; i++ {
		vcpusRangeMin = findPreviousPrimeOrDecrementOne(vcpusRangeMin)
		vcpusRangeMax = findNextPrimeNumber(vcpusRangeMax)
	}

	if vcpusRangeMax-vcpus < 4 {
		vcpusRangeMax = findNextPrimeNumber(vcpusRangeMax)
	}

	memoryRangeMin = 0
	memoryRangeMax = vcpusRangeMax * memoryMultiplier

	return vcpusRangeMin, vcpusRangeMax, memoryRangeMin, memoryRangeMax
}

func calculateMemoryIntensiveRange(vcpus, memory uint32, rangeWeight int) (vcpusMin, vcpusMax, memoryRangeMin, memoryRangeMax uint32) {
	log.Debug().Msgf("Classified as Memory Intensive workload (vcpus: %d, memory: %d GiB)", vcpus, memory)

	const (
		memoryToCpuRatio             = 7
		primeNumSearchIterationCount = 2
	)

	memoryRangeMin = memory
	memoryRangeMax = memory
	for i := 0; i < primeNumSearchIterationCount*rangeWeight; i++ {
		memoryRangeMin = findPreviousPrimeOrDecrementOne(memoryRangeMin)
		memoryRangeMax = findNextPrimeNumber(memoryRangeMax)
	}

	if memoryRangeMax-memory < 4 {
		memoryRangeMax = findNextPrimeNumber(memoryRangeMax)
	}

	vcpusMin = 0
	vcpusMax = memoryRangeMax / memoryToCpuRatio

	return vcpusMin, vcpusMax, memoryRangeMin, memoryRangeMax
}

func calculateGeneralPurposeRange(vcpus, memory uint32, rangeWeight int) (vcpusMin, vcpusMax, memoryMin, memoryMax uint32) {
	log.Debug().Msgf("Classified as General Purpose workload (vcpus: %d, memory: %d GiB)", vcpus, memory)

	const primeNumSearchIterationCount = 2

	vcpusMin = vcpus
	vcpusMax = vcpus
	for i := 0; i < primeNumSearchIterationCount*rangeWeight; i++ {
		vcpusMin = findPreviousPrimeOrDecrementOne(vcpusMin)
		vcpusMax = findNextPrimeNumber(vcpusMax)
	}

	if vcpusMax-vcpus < 4 {
		vcpusMax = findNextPrimeNumber(vcpusMax)
	}

	memoryMin = memory
	memoryMax = memory
	for i := 0; i < primeNumSearchIterationCount*rangeWeight; i++ {
		memoryMin = findPreviousPrimeOrDecrementOne(memoryMin)
		memoryMax = findNextPrimeNumber(memoryMax)
	}
	if memoryMax-memory < 4 {
		memoryMax = findNextPrimeNumber(memoryMax)
	}

	return vcpusMin, vcpusMax, memoryMin, memoryMax
}

// isPrimeNumber checks if a number is prime
func isPrimeNumber(n uint32) bool {
	if n <= 1 {
		return false
	}
	if n <= 3 {
		return true
	}
	if n%2 == 0 || n%3 == 0 {
		return false
	}
	for i := uint32(5); i*i <= n; i += 6 {
		if n%i == 0 || n%(i+2) == 0 {
			return false
		}
	}
	return true
}

// findPreviousPrimeOrDecrementOne finds the largest prime number smaller than n
func findPreviousPrimeOrDecrementOne(n uint32) uint32 {
	if n == 2 {
		return 1
	}
	if n <= 1 {
		return 0
	}
	for i := n - 1; i >= 2; i-- {
		if isPrimeNumber(i) {
			return i
		}
	}
	return 0
}

// findNextPrimeNumber finds the smallest prime number larger than n
func findNextPrimeNumber(n uint32) uint32 {
	candidate := n + 1
	for {
		if isPrimeNumber(candidate) {
			return candidate
		}
		candidate++
	}
}

// abs returns the absolute value of x
func abs(x int32) int32 {
	if x < 0 {
		return -x
	}
	return x
}

// MBtoGiB converts megabytes to gibibytes
func MBtoGiB(mb float64) uint32 {
	const bytesInMB = 1000000.0
	const bytesInGiB = 1073741824.0
	gib := (mb * bytesInMB) / bytesInGiB
	return uint32(gib)
}
