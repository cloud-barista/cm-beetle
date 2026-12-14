/*
Copyright 2019 The Cloud-Barista Authors.
Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at
    http://www.apache.org/licenses/LICENSE-2.0
Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

// Package report provides migration report generation logic
package report

import (
	"context"
	"fmt"
	"strings"
	"time"

	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	"github.com/cloud-barista/cm-beetle/pkg/core/summary"
	"github.com/rs/zerolog/log"
)

// GenerateMigrationReport generates a comprehensive migration report
func GenerateMigrationReport(ctx context.Context, nsId, infraId string, sourceInfra onpremmodel.OnpremInfra) (*MigrationReport, error) {
	log.Info().Msgf("Generating migration report (nsId: %s, infraId: %s)", nsId, infraId)

	// Step 1: Generate source infrastructure summary
	sourceInfraName := fmt.Sprintf("infra-%d-servers", len(sourceInfra.Nodes))
	sourceSummary, err := summary.GenerateSourceInfraSummary(sourceInfraName, sourceInfra)
	if err != nil {
		log.Error().Err(err).Msg("Failed to generate source infrastructure summary")
		return nil, fmt.Errorf("failed to generate source infrastructure summary: %w", err)
	}

	// Step 2: Generate target infrastructure summary
	targetSummary, err := summary.GenerateInfraSummary(ctx, nsId, infraId)
	if err != nil {
		log.Error().Err(err).Msg("Failed to generate target infrastructure summary")
		return nil, fmt.Errorf("failed to generate target infrastructure summary: %w", err)
	}

	// Step 3: Build report metadata
	metadata := ReportMetadata{
		GeneratedAt:   time.Now(),
		MigrationID:   fmt.Sprintf("%s/%s", nsId, infraId),
		Namespace:     nsId,
		InfraID:       infraId,
		ReportVersion: "1.0",
	}

	// Step 4: Build executive summary
	executiveSummary := buildExecutiveSummary(sourceSummary, targetSummary)

	// Step 5: Build migration mappings (match source servers to target VMs)
	migrationMappings := buildMigrationMappings(sourceSummary, targetSummary)

	// Step 5.1: Build NLB migration mappings
	nlbMappings := buildNlbMigrationMappings(sourceSummary, targetSummary)
	nlbStatus, totalNLBs, migratedNLBs, failedNLBs := computeNlbMigrationStatus(nlbMappings)
	executiveSummary.NlbMigrationStatus = nlbStatus
	executiveSummary.TotalNLBs = totalNLBs
	executiveSummary.MigratedNLBs = migratedNLBs
	executiveSummary.FailedNLBs = failedNLBs

	// Step 6: Build network analysis
	networkAnalysis := buildNetworkAnalysis(sourceSummary, targetSummary)

	// Step 7: Build security analysis
	securityAnalysis := buildSecurityAnalysis(sourceSummary, targetSummary, migrationMappings)

	// Step 8: Build cost summary
	costSummary := buildCostSummary(targetSummary, migrationMappings)

	// Step 9: Generate recommendations
	recommendations := generateRecommendations(sourceSummary, targetSummary, migrationMappings)

	// Step 10: Assemble final report
	report := &MigrationReport{
		Metadata:          metadata,
		ExecutiveSummary:  executiveSummary,
		MigrationMappings: migrationMappings,
		NlbMappings:       nlbMappings,
		NetworkAnalysis:   networkAnalysis,
		SecurityAnalysis:  securityAnalysis,
		CostSummary:       costSummary,
		Recommendations:   recommendations,
		SourceDetails:     sourceSummary,
		TargetDetails:     targetSummary,
	}

	log.Info().Msgf("Successfully generated migration report (nsId: %s, infraId: %s)", nsId, infraId)
	return report, nil
}

// buildExecutiveSummary builds the executive summary section
func buildExecutiveSummary(sourceSummary *summary.SourceInfraSummary, targetSummary *summary.TargetInfraSummary) ExecutiveSummary {
	totalServers := sourceSummary.Overview.TotalServerCount
	migratedServers := targetSummary.Overview.TotalVmCount
	failedServers := totalServers - migratedServers
	if failedServers < 0 {
		failedServers = 0
	}

	migrationStatus := "Completed"
	if failedServers > 0 {
		migrationStatus = "Partially Completed"
	}
	if migratedServers == 0 {
		migrationStatus = "Failed"
	}

	return ExecutiveSummary{
		MigrationStatus: migrationStatus,
		TotalServers:    totalServers,
		MigratedServers: migratedServers,
		FailedServers:   failedServers,
		TotalSourceGPUs: sourceSummary.Overview.TotalGPUs,
		TotalTargetGPUs: targetSummary.Overview.TotalGpuCount,
		TargetCloud:     targetSummary.Overview.TargetCloud,
		TargetRegion:    targetSummary.Overview.TargetRegion,
		MonthlyCostUSD:  float64(targetSummary.CostEstimation.TotalCostPerMonth),
	}
}

// buildMigrationMappings builds source-to-target mappings
func buildMigrationMappings(sourceSummary *summary.SourceInfraSummary, targetSummary *summary.TargetInfraSummary) []SourceTargetMapping {
	var mappings []SourceTargetMapping

	// Build a source-machine-ID to target VMs slice index using the lineage label.
	vmsByMachineID := make(map[string][]*summary.SummaryVmInfo)
	for i, vm := range targetSummary.ComputeResources.Vms {
		if machineID := resolveSourceMachineID(vm); machineID != "" {
			vmsByMachineID[machineID] = append(vmsByMachineID[machineID], &targetSummary.ComputeResources.Vms[i])
		}
	}

	// Match source servers to target VMs (supports 1:1, N:1, and 1:N decomposed servers).
	mappingID := 1
	for _, sourceNode := range sourceSummary.ComputeResources.Servers {
		machineID := sourceNode.MachineId
		targetVMs := vmsByMachineID[machineID]

		if len(targetVMs) == 0 && machineID != "" {
			// Fallback for VMs without a lineage label: match by machine ID substring.
			for i, vm := range targetSummary.ComputeResources.Vms {
				if strings.Contains(vm.Name, machineID) {
					targetVMs = append(targetVMs, &targetSummary.ComputeResources.Vms[i])
				}
			}
		}

		if len(targetVMs) == 0 {
			log.Warn().Msgf("No matching target VM found for source node: %s (MachineId: %s)", sourceNode.Hostname, machineID)
			continue
		}

		// Build source node brief
		sourceFirewallRules := 0
		for _, serverFirewall := range sourceSummary.SecurityResources.ServerFirewalls {
			if serverFirewall.Hostname == sourceNode.Hostname {
				sourceFirewallRules = len(serverFirewall.FirewallRules)
				break
			}
		}

		sourceGPUSummary := formatSourceGPUSummary(sourceNode.GPUCards)
		sourceBrief := SourceServerBrief{
			Hostname:      sourceNode.Hostname,
			MachineID:     machineID,
			CPUModel:      sourceNode.CPU.Model,
			CPUs:          sourceNode.CPU.CPUs,
			CPUThreads:    sourceNode.CPU.Threads,
			MemoryGB:      sourceNode.Memory.TotalGB,
			DiskGB:        sourceNode.Disk.TotalGB,
			DiskType:      sourceNode.Disk.Type,
			OSName:        fmt.Sprintf("%s %s", sourceNode.OS.Name, sourceNode.OS.Version),
			PrimaryIP:     sourceNode.Network.IPAddress,
			FirewallRules: sourceFirewallRules,
			GPUCount:      len(sourceNode.GPUCards),
			GPUSummary:    sourceGPUSummary,
		}

		for _, targetVM := range targetVMs {
			targetGPUSummary := formatTargetGPUSummary(targetVM.Spec)
			// Build target VM brief
			targetBrief := TargetVMBrief{
				InstanceName:    targetVM.Name,
				InstanceID:      targetVM.CspVmId,
				SourceMachineID: machineID,
				Status:          targetVM.Status,
				SpecName:        targetVM.Spec.Name,
				VCPUs:           targetVM.Spec.VCpus,
				MemoryGB:        targetVM.Spec.MemoryGiB,
				RootDiskGB:      targetVM.RootDiskSize,
				RootDiskType:    targetVM.RootDiskType,
				DataDiskCount:   len(targetVM.DataDiskIds),
				DataDiskTotalGB: targetVM.TotalDataDiskGB,
				PublicIP:        targetVM.Misc.PublicIp,
				PrivateIP:       targetVM.Misc.PrivateIp,
				SecurityGroups:  targetVM.Misc.SecurityGroups,
				GPUCount:        targetVM.Spec.AcceleratorCount,
				GPUSummary:      targetGPUSummary,
			}

			// Analyze resource changes
			resourceChanges := analyzeResourceChanges(sourceNode, *targetVM)

			// Calculate cost for this VM
			costPerMonth := 0.0
			for _, vmCost := range targetSummary.CostEstimation.ByVm {
				if vmCost.VmName == targetVM.Name {
					costPerMonth = float64(vmCost.CostPerMonth)
					break
				}
			}

			mapping := SourceTargetMapping{
				MappingID:       mappingID,
				SourceServer:    sourceBrief,
				TargetVM:        targetBrief,
				ResourceChanges: resourceChanges,
				MigrationStatus: "Success",
				CostPerMonth:    costPerMonth,
			}

			mappings = append(mappings, mapping)
			mappingID++
		}
	}

	return mappings
}

// safeRatio divides target by source, returning 0 when source is non-positive.
func safeRatio(target, source float64) float64 {
	if source <= 0 {
		return 0
	}
	return target / source
}

// analyzeResourceChanges analyzes changes between source and target resources
func analyzeResourceChanges(sourceNode summary.SourceServerInfo, targetVM summary.SummaryVmInfo) ResourceChangeAnalysis {
	// CPU Change
	cpuRatio := safeRatio(float64(targetVM.Spec.VCpus), float64(sourceNode.CPU.Cores))
	cpuChange := ResourceChange{
		ResourceType: "CPU",
		SourceValue:  fmt.Sprintf("%d cores", sourceNode.CPU.Cores),
		TargetValue:  fmt.Sprintf("%d vCPU", targetVM.Spec.VCpus),
		ChangeType:   determineChangeType(float64(sourceNode.CPU.Cores), float64(targetVM.Spec.VCpus)),
		ChangeRatio:  cpuRatio,
		Description:  fmt.Sprintf("%+d cores (%.1fx)", targetVM.Spec.VCpus-sourceNode.CPU.Cores, cpuRatio),
	}

	// Memory Change
	memoryChange := ResourceChange{
		ResourceType: "Memory",
		SourceValue:  fmt.Sprintf("%d GB", sourceNode.Memory.TotalGB),
		TargetValue:  fmt.Sprintf("%.1f GB", targetVM.Spec.MemoryGiB),
		ChangeType:   determineChangeType(float64(sourceNode.Memory.TotalGB), float64(targetVM.Spec.MemoryGiB)),
		ChangeRatio:  safeRatio(float64(targetVM.Spec.MemoryGiB), float64(sourceNode.Memory.TotalGB)),
		Description:  "Same",
	}
	if sourceNode.Memory.TotalGB != int(targetVM.Spec.MemoryGiB) {
		memoryChange.Description = fmt.Sprintf("%+.1f GB", float64(targetVM.Spec.MemoryGiB)-float64(sourceNode.Memory.TotalGB))
	}

	// Storage Change
	targetStorageGB := targetVM.RootDiskSize + targetVM.TotalDataDiskGB
	targetStorageVal := fmt.Sprintf("%d GB (root disk)", targetVM.RootDiskSize)
	if targetVM.TotalDataDiskGB > 0 {
		targetStorageVal = fmt.Sprintf("%d GB (root %d GB + data %d GB)", targetStorageGB, targetVM.RootDiskSize, targetVM.TotalDataDiskGB)
	}
	storageChange := ResourceChange{
		ResourceType: "Storage",
		SourceValue:  fmt.Sprintf("%d GB %s", sourceNode.Disk.TotalGB, sourceNode.Disk.Type),
		TargetValue:  targetStorageVal,
		ChangeType:   determineChangeType(float64(sourceNode.Disk.TotalGB), float64(targetStorageGB)),
		ChangeRatio:  safeRatio(float64(targetStorageGB), float64(sourceNode.Disk.TotalGB)),
		Description:  fmt.Sprintf("%+d GB", targetStorageGB-sourceNode.Disk.TotalGB),
	}

	// Network Change
	networkChange := NetworkChange{
		SourceIP:        sourceNode.Network.IPAddress,
		TargetPrivateIP: targetVM.Misc.PrivateIp,
		TargetPublicIP:  targetVM.Misc.PublicIp,
		ChangeType:      "Public IP Added",
		Description:     "Added public IP for internet access",
	}
	if targetVM.Misc.PublicIp == "" {
		networkChange.ChangeType = "Private Only"
		networkChange.Description = "Private IP only, no public IP assigned"
	}

	// Security Change (placeholder - will be populated from security analysis)
	securityChange := SecurityChange{
		SourceRules:      0, // Will be updated from source firewall rules
		TargetRules:      0, // Will be updated from target security groups
		ConversionStatus: "Converted",
		Description:      "Security rules converted to cloud-native format",
	}

	var gpuChange *ResourceChange
	if len(sourceNode.GPUCards) > 0 || targetVM.Spec.AcceleratorCount > 0 {
		sourceGPUVal := "None"
		if len(sourceNode.GPUCards) > 0 {
			sourceGPUVal = formatSourceGPUSummary(sourceNode.GPUCards)
		}
		targetGPUVal := "None"
		if targetVM.Spec.AcceleratorCount > 0 {
			targetGPUVal = formatTargetGPUSummary(targetVM.Spec)
		}
		changeType := determineChangeType(float64(len(sourceNode.GPUCards)), float64(targetVM.Spec.AcceleratorCount))
		if len(sourceNode.GPUCards) == 0 && targetVM.Spec.AcceleratorCount > 0 {
			changeType = "Added"
		} else if len(sourceNode.GPUCards) > 0 && targetVM.Spec.AcceleratorCount == 0 {
			changeType = "Removed"
		}
		ratio := 1.0
		if len(sourceNode.GPUCards) > 0 {
			ratio = float64(targetVM.Spec.AcceleratorCount) / float64(len(sourceNode.GPUCards))
		}
		gpuChange = &ResourceChange{
			ResourceType: "GPU",
			SourceValue:  sourceGPUVal,
			TargetValue:  targetGPUVal,
			ChangeType:   changeType,
			ChangeRatio:  ratio,
			Description:  fmt.Sprintf("%s to %s", sourceGPUVal, targetGPUVal),
		}
	}

	return ResourceChangeAnalysis{
		CPUChange:      cpuChange,
		MemoryChange:   memoryChange,
		StorageChange:  storageChange,
		GPUChange:      gpuChange,
		NetworkChange:  networkChange,
		SecurityChange: securityChange,
	}
}

func formatSourceGPUSummary(cards []summary.SourceGPUInfo) string {
	if len(cards) == 0 {
		return ""
	}
	var parts []string
	for _, card := range cards {
		name := card.Model
		if name == "" {
			name = card.Vendor
		}
		if card.MemoryTotalGB > 0 {
			name = fmt.Sprintf("%s (%.0f GB)", name, card.MemoryTotalGB)
		}
		parts = append(parts, name)
	}
	return fmt.Sprintf("%d card(s): %s", len(cards), strings.Join(parts, ", "))
}

func formatTargetGPUSummary(spec summary.SummaryVmSpecInfo) string {
	if spec.AcceleratorCount <= 0 {
		return ""
	}
	model := spec.AcceleratorModel
	if model == "" {
		model = spec.AcceleratorType
	}
	if spec.AcceleratorMemoryGB > 0 {
		return fmt.Sprintf("%d x %s (%.0f GB)", spec.AcceleratorCount, model, spec.AcceleratorMemoryGB)
	}
	return fmt.Sprintf("%d x %s", spec.AcceleratorCount, model)
}

// determineChangeType determines if a change is an upgrade, downgrade, or same
func determineChangeType(sourceValue, targetValue float64) string {
	if targetValue > sourceValue*1.1 { // More than 10% increase
		return "Upgrade"
	} else if targetValue < sourceValue*0.9 { // More than 10% decrease
		return "Downgrade"
	}
	return "Same"
}

// buildNetworkAnalysis builds network migration analysis
func buildNetworkAnalysis(sourceSummary *summary.SourceInfraSummary, targetSummary *summary.TargetInfraSummary) NetworkMigrationAnalysis {
	// Extract source network info
	sourceNetwork := SourceNetworkInfo{
		CIDR:             "",
		Gateway:          "",
		ConnectedServers: sourceSummary.Overview.TotalServerCount,
	}

	if len(sourceSummary.NetworkResources.Networks) > 0 {
		sourceNetwork.CIDR = sourceSummary.NetworkResources.Networks[0].NetworkCIDR
		sourceNetwork.Gateway = sourceSummary.NetworkResources.Networks[0].Gateway
	}

	// Extract target network info
	targetNetwork := TargetNetworkInfo{}
	if len(targetSummary.NetworkResources.VNets) > 0 {
		vnet := targetSummary.NetworkResources.VNets[0]
		targetNetwork.VNetName = vnet.Name
		targetNetwork.VNetCIDR = vnet.CidrBlock
		targetNetwork.CSPVNetID = vnet.CspVNetId
		if len(vnet.Subnets) > 0 {
			targetNetwork.SubnetCIDR = vnet.Subnets[0].CidrBlock
		}
	}

	// Build IP mappings using lineage label resolution with VM name substring fallback.
	vmsByMachineID := make(map[string][]summary.SummaryVmInfo)
	for _, vm := range targetSummary.ComputeResources.Vms {
		if mid := resolveSourceMachineID(vm); mid != "" {
			vmsByMachineID[mid] = append(vmsByMachineID[mid], vm)
		}
	}

	var ipMappings []IPMapping
	for _, node := range sourceSummary.ComputeResources.Servers {
		machineID := node.MachineId

		if vms, ok := vmsByMachineID[machineID]; ok && len(vms) > 0 {
			for _, vm := range vms {
				ipMappings = append(ipMappings, IPMapping{
					SourceIP:        node.Network.IPAddress,
					SourceHostname:  node.Hostname,
					TargetPrivateIP: vm.Misc.PrivateIp,
					TargetPublicIP:  vm.Misc.PublicIp,
				})
			}
			continue
		}

		for _, vm := range targetSummary.ComputeResources.Vms {
			if machineID != "" && strings.Contains(vm.Name, machineID) {
				ipMappings = append(ipMappings, IPMapping{
					SourceIP:        node.Network.IPAddress,
					SourceHostname:  node.Hostname,
					TargetPrivateIP: vm.Misc.PrivateIp,
					TargetPublicIP:  vm.Misc.PublicIp,
				})
			}
		}
	}

	// Check if CIDR is preserved
	cidrPreserved := strings.Contains(targetNetwork.SubnetCIDR, sourceNetwork.CIDR) ||
		strings.Contains(sourceNetwork.CIDR, targetNetwork.SubnetCIDR)

	description := "Network configuration successfully migrated to cloud VNet/Subnet"
	if cidrPreserved {
		description = "Network CIDR preserved in target subnet"
	}

	return NetworkMigrationAnalysis{
		SourceNetwork: sourceNetwork,
		TargetNetwork: targetNetwork,
		IPMappings:    ipMappings,
		CIDRPreserved: cidrPreserved,
		Description:   description,
	}
}

// buildSecurityAnalysis builds security migration analysis
func buildSecurityAnalysis(sourceSummary *summary.SourceInfraSummary, targetSummary *summary.TargetInfraSummary, mappings []SourceTargetMapping) SecurityMigrationAnalysis {
	var conversions []SecurityConversion

	for _, mapping := range mappings {
		sourceHostname := mapping.SourceServer.Hostname
		sourceRules := mapping.SourceServer.FirewallRules

		// Find target security groups for this VM
		targetSGs := mapping.TargetVM.SecurityGroups
		totalTargetRules := 0

		for _, sgName := range targetSGs {
			for _, sg := range targetSummary.SecurityResources.SecurityGroups {
				if sg.Name == sgName {
					totalTargetRules += len(sg.Rules)
				}
			}
		}

		if sourceRules > 0 || len(targetSGs) > 0 {
			conversion := SecurityConversion{
				SourceHostname: sourceHostname,
				SourceRules:    sourceRules,
				TargetSGName:   strings.Join(targetSGs, ", "),
				TargetRules:    totalTargetRules,
				ConversionType: "iptables to Cloud Security Group",
				Status:         "Converted",
			}

			if sourceRules == 0 {
				conversion.Status = "Added"
				conversion.ConversionType = "New Security Group"
			}

			conversions = append(conversions, conversion)
		}
	}

	summary := fmt.Sprintf("Converted %d node firewall configurations to cloud-native security groups", len(conversions))

	return SecurityMigrationAnalysis{
		Conversions: conversions,
		Summary:     summary,
	}
}

// buildCostSummary builds cost summary
func buildCostSummary(targetSummary *summary.TargetInfraSummary, mappings []SourceTargetMapping) CostSummary {
	totalMonthlyCost := float64(targetSummary.CostEstimation.TotalCostPerMonth)

	var costByComponent []ComponentCost
	for _, mapping := range mappings {
		percentage := 0.0
		if totalMonthlyCost > 0 {
			percentage = (mapping.CostPerMonth / totalMonthlyCost) * 100
		}

		component := ComponentCost{
			ComponentName:  fmt.Sprintf("%s (migrated)", mapping.SourceServer.Hostname),
			SpecName:       mapping.TargetVM.SpecName,
			MonthlyCost:    mapping.CostPerMonth,
			CostPercentage: percentage,
		}
		costByComponent = append(costByComponent, component)
	}

	return CostSummary{
		TotalHourlyCost:  float64(targetSummary.CostEstimation.TotalCostPerHour),
		TotalDailyCost:   float64(targetSummary.CostEstimation.TotalCostPerDay),
		TotalMonthlyCost: totalMonthlyCost,
		TotalYearlyCost:  totalMonthlyCost * 12,
		CostByComponent:  costByComponent,
	}
}

// generateRecommendations generates recommendations based on the migration
func generateRecommendations(sourceSummary *summary.SourceInfraSummary, targetSummary *summary.TargetInfraSummary, mappings []SourceTargetMapping) []Recommendation {
	var recommendations []Recommendation

	// Storage recommendation
	totalSourceDisk := sourceSummary.Overview.TotalDiskGB
	totalTargetDisk := 0
	for _, vm := range targetSummary.ComputeResources.Vms {
		totalTargetDisk += vm.RootDiskSize + vm.TotalDataDiskGB
	}

	if totalSourceDisk > totalTargetDisk*2 {
		recommendations = append(recommendations, Recommendation{
			Category:    "Storage Optimization",
			Priority:    "High",
			Title:       "Consider adding additional EBS volumes",
			Description: fmt.Sprintf("Source infrastructure has %d GB total disk, but target only has %d GB. Consider attaching additional volumes for data storage.", totalSourceDisk, totalTargetDisk),
			ActionItems: []string{
				"Review data storage requirements",
				"Attach additional EBS volumes as needed",
				"Set up automated backups",
			},
		})
	}

	// Cost optimization recommendation
	if targetSummary.CostEstimation.TotalCostPerMonth > 300 {
		savingsEstimate := float64(targetSummary.CostEstimation.TotalCostPerMonth) * 0.35
		recommendations = append(recommendations, Recommendation{
			Category:    "Cost Optimization",
			Priority:    "Medium",
			Title:       "Consider Reserved Instances for cost savings",
			Description: fmt.Sprintf("Reserved Instances can save up to 35%% (~$%.2f/month)", savingsEstimate),
			ActionItems: []string{
				"Analyze usage patterns",
				"Compare Reserved Instance pricing",
				"Plan for 1 or 3 year commitment",
			},
		})
	}

	// Performance monitoring recommendation
	recommendations = append(recommendations, Recommendation{
		Category:    "Monitoring",
		Priority:    "High",
		Title:       "Set up comprehensive monitoring",
		Description: "Configure CloudWatch monitoring and alerts for the migrated infrastructure",
		ActionItems: []string{
			"Enable detailed CloudWatch monitoring",
			"Set up CPU and memory alerts",
			"Configure log aggregation",
			"Create operational dashboards",
		},
	})

	// Security recommendation
	recommendations = append(recommendations, Recommendation{
		Category:    "Security",
		Priority:    "High",
		Title:       "Review and optimize security group rules",
		Description: "Ensure security groups follow the principle of least privilege",
		ActionItems: []string{
			"Review all security group rules",
			"Remove overly permissive rules (0.0.0.0/0)",
			"Implement network segmentation",
			"Enable VPC flow logs",
		},
	})

	recommendations = append(recommendations, buildUtilizationRecommendations(sourceSummary)...)

	return recommendations
}

func buildUtilizationRecommendations(sourceSummary *summary.SourceInfraSummary) []Recommendation {
	if sourceSummary == nil {
		return nil
	}
	var recs []Recommendation

	rightSizedCount := 0
	var lowGpuServers []string
	var diskPerfServers []string
	totalEgressGB := 0.0
	hasEgress := false

	for _, srv := range sourceSummary.ComputeResources.Servers {
		if srv.Utilization == nil {
			continue
		}
		u := srv.Utilization
		provVCPU := srv.CPU.CPUs * max(1, srv.CPU.Threads)
		if (u.EffectiveVCPUs > 0 && u.EffectiveVCPUs != provVCPU) || (u.EffectiveMemoryGB > 0 && u.EffectiveMemoryGB != srv.Memory.TotalGB) {
			rightSizedCount++
		}
		if u.GPU != nil && u.GPU.P95Percent > 0 && u.GPU.P95Percent < 30.0 {
			lowGpuServers = append(lowGpuServers, fmt.Sprintf("%s (%.1f%%)", srv.Hostname, u.GPU.P95Percent))
		}
		if u.Disk != nil && (u.Disk.IopsP95 > 0 || u.Disk.ThroughputMBpsP95 > 0) {
			diskPerfServers = append(diskPerfServers, fmt.Sprintf("%s (%.0f IOPS, %.1f MB/s)", srv.Hostname, u.Disk.IopsP95, u.Disk.ThroughputMBpsP95))
		}
		if u.NetEgressGBPerMonth != nil && *u.NetEgressGBPerMonth > 0 {
			totalEgressGB += *u.NetEgressGBPerMonth
			hasEgress = true
		}
	}

	if rightSizedCount > 0 {
		recs = append(recs, Recommendation{
			Category:    "Right-Sizing Summary",
			Priority:    "Medium",
			Title:       "Utilization-based right-sizing applied to compute recommendations",
			Description: fmt.Sprintf("%d server(s) used P95 utilization with 20%% headroom for CPU/memory right-sizing.", rightSizedCount),
			ActionItems: []string{
				"Validate target VM performance under peak load after migration",
				"Adjust instance sizes post-cutover if workload patterns shift",
			},
		})
	}
	if len(lowGpuServers) > 0 {
		recs = append(recs, Recommendation{
			Category:    "GPU Optimization",
			Priority:    "Medium",
			Title:       "Review underutilized GPU workloads post-migration",
			Description: fmt.Sprintf("GPU VRAM floor was preserved to prevent OOM despite low P95 GPU compute utilization on: %s.", strings.Join(lowGpuServers, ", ")),
			ActionItems: []string{
				"Evaluate model quantization or MIG partitioning on Day-2",
				"Consider sharing GPU nodes across inference services if VRAM permits",
			},
		})
	}
	if len(diskPerfServers) > 0 {
		recs = append(recs, Recommendation{
			Category:    "Storage Performance",
			Priority:    "Low",
			Title:       "Align cloud volume IOPS and throughput tiers with observed P95 demand",
			Description: fmt.Sprintf("Observed P95 disk demand: %s.", strings.Join(diskPerfServers, ", ")),
			ActionItems: []string{
				"Verify provisioned IOPS/throughput limits on target block storage",
			},
		})
	}
	if hasEgress {
		recs = append(recs, Recommendation{
			Category:    "Network Egress Cost",
			Priority:    "Medium",
			Title:       "Include monthly network egress in cloud TCO budgeting",
			Description: fmt.Sprintf("Reported source outbound data transfer totals %.1f GB/month across servers.", totalEgressGB),
			ActionItems: []string{
				"Estimate CSP data transfer charges for internet and cross-region egress",
				"Use private endpoints or CDN caching where applicable",
			},
		})
	}
	return recs
}
