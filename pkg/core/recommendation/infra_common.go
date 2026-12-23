package recommendation

import (
	"context"
	"fmt"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	"github.com/cloud-barista/cm-beetle/pkg/disk"
	"github.com/rs/zerolog/log"
)

type infraSkeletonSpec struct {
	SkeletonDesc      string
	InfraName         string
	InfraDesc         string
	VNetName          string
	VNetDesc          string
	SubnetPrefix      string
	SubnetDesc        string
	SshKeyName        string
	SshKeyDesc        string
	AlwaysSetVNetMeta bool
	ReturnCtxErr      bool
	VNetWarnMsg       string
}

type candidateAssemblyResult struct {
	NodeGroups []cloudmodel.CreateNodeGroupReq
	Specs      []cloudmodel.SpecInfo
	Images     []cloudmodel.ImageInfo
	DataDisks  []cloudmodel.DataDiskReq
	Warnings   []string
}

// initInfraSkeleton builds the shared VNet, Subnet, and SSH key skeleton for a recommendation pipeline.
func initInfraSkeleton(
	ctx context.Context,
	csp string,
	region string,
	srcInfra onpremmodel.OnpremInfra,
	spec infraSkeletonSpec,
	recommendVNetFn func(context.Context, string, string, onpremmodel.OnpremInfra) ([]cloudmodel.VNetReq, error),
) (cloudmodel.RecommendedInfra, string, error) {
	connectionName := fmt.Sprintf("%s-%s", csp, region)
	skeleton := cloudmodel.RecommendedInfra{
		Description: spec.SkeletonDesc,
		TargetCloud: cloudmodel.CloudProperty{
			Csp:    csp,
			Region: region,
		},
		TargetInfra: cloudmodel.InfraReq{
			Name:        spec.InfraName,
			Description: spec.InfraDesc,
			NodeGroups:  []cloudmodel.CreateNodeGroupReq{},
		},
	}

	recommendedVNetList, err := recommendVNetFn(ctx, csp, region, srcInfra)
	if err != nil {
		if spec.ReturnCtxErr {
			if ctxErr := ctx.Err(); ctxErr != nil {
				return cloudmodel.RecommendedInfra{}, "", ctxErr
			}
		}
		log.Warn().Err(err).Msg(spec.VNetWarnMsg)
	}
	if len(recommendedVNetList) > 0 {
		skeleton.TargetVNet = recommendedVNetList[0]
	}

	if spec.AlwaysSetVNetMeta || len(recommendedVNetList) > 0 {
		skeleton.TargetVNet.Name = spec.VNetName
		skeleton.TargetVNet.Description = spec.VNetDesc
		for i := range skeleton.TargetVNet.SubnetInfoList {
			skeleton.TargetVNet.SubnetInfoList[i].Name = fmt.Sprintf("%s-%02d", spec.SubnetPrefix, i+1)
			skeleton.TargetVNet.SubnetInfoList[i].Description = spec.SubnetDesc
		}
	}

	firstSubnetId := ""
	if len(skeleton.TargetVNet.SubnetInfoList) > 0 {
		firstSubnetId = skeleton.TargetVNet.SubnetInfoList[0].Name
	}

	skeleton.TargetSshKey = cloudmodel.SshKeyReq{
		Name:           spec.SshKeyName,
		ConnectionName: connectionName,
		Description:    spec.SshKeyDesc,
	}

	return skeleton, firstSubnetId, nil
}

// determineMaxCandidates returns the highest compatible pair count across groups, capped at limit.
func determineMaxCandidates(pairsByGroup [][]CompatibleSpecImagePair, limit int) int {
	maxCandidates := 0
	for _, pairs := range pairsByGroup {
		if len(pairs) > maxCandidates {
			maxCandidates = len(pairs)
		}
	}
	if maxCandidates > limit {
		maxCandidates = limit
	}
	return maxCandidates
}

// assembleCandidateNodeGroups populates one candidate's specs, images, disks, and match-rate summaries.
func assembleCandidateNodeGroups(
	ctx context.Context,
	catalog disk.DiskCatalogProvider,
	csp string,
	skeletonNodeGroups []cloudmodel.CreateNodeGroupReq,
	sourceNodes []onpremmodel.NodeProperty,
	pairsByGroup [][]CompatibleSpecImagePair,
	candidateIdx int,
	descFn func(baseDesc string, node onpremmodel.NodeProperty, matchSummary string) string,
) (candidateAssemblyResult, error) {
	nodeGroups := make([]cloudmodel.CreateNodeGroupReq, len(skeletonNodeGroups))
	copy(nodeGroups, skeletonNodeGroups)

	var specList []cloudmodel.SpecInfo
	var imageList []cloudmodel.ImageInfo
	var dataDiskList []cloudmodel.DataDiskReq
	var diskWarnings []string

	for i := range sourceNodes {
		pairs := pairsByGroup[i]
		if len(pairs) == 0 {
			log.Warn().Str("machineId", sourceNodes[i].MachineId).
				Msgf("candidate %d: no compatible pairs available for NodeGroup", candidateIdx+1)
			continue
		}

		pairIdx := candidateIdx
		if pairIdx >= len(pairs) {
			pairIdx = 0 // Reuse best available pair when alternatives are exhausted
		}

		selectedPair := pairs[pairIdx]
		selectedSpec := selectedPair.Spec
		selectedImage := selectedPair.Image

		matchRateVec := calculateMatchRateVector(csp, sourceNodes[i], selectedSpec, selectedImage)
		nodeGroups[i].SpecId = selectedSpec.Id
		nodeGroups[i].ImageId = selectedImage.Id

		diskRes, diskErr := resolveAndApplyRootDisk(ctx, catalog, &nodeGroups[i], sourceNodes[i], selectedSpec.Id, selectedImage.Id, selectedImage.OSType)
		if diskErr != nil {
			return candidateAssemblyResult{}, diskErr
		}

		nodeGroups[i].Description = descFn(skeletonNodeGroups[i].Description, sourceNodes[i], matchRateVec.FormatMatchRateSummary())
		if diskRes.Clamped && diskRes.Warning != "" {
			nodeGroups[i].Description += " | " + diskRes.Warning
			diskWarnings = append(diskWarnings, fmt.Sprintf("%s: %s", sourceNodes[i].MachineId, diskRes.Warning))
		}

		ddReqs, ddWarnings, ddErr := resolveAndAttachNodeGroupDataDisks(ctx, catalog, &nodeGroups[i], sourceNodes[i], selectedSpec.Id, selectedImage.OSType)
		if ddErr != nil {
			return candidateAssemblyResult{}, ddErr
		}
		dataDiskList = append(dataDiskList, ddReqs...)
		for _, w := range ddWarnings {
			nodeGroups[i].Description += " | " + w
			diskWarnings = append(diskWarnings, fmt.Sprintf("%s: %s", sourceNodes[i].MachineId, w))
		}

		if !containsSpec(specList, selectedSpec) {
			specList = append(specList, selectedSpec)
		}
		if !containsImage(imageList, selectedImage) {
			imageList = append(imageList, selectedImage)
		}
	}

	return candidateAssemblyResult{
		NodeGroups: nodeGroups,
		Specs:      specList,
		Images:     imageList,
		DataDisks:  dataDiskList,
		Warnings:   diskWarnings,
	}, nil
}

// containsSpec checks spec membership by Id when set, falling back to CspSpecName.
func containsSpec(specs []cloudmodel.SpecInfo, target cloudmodel.SpecInfo) bool {
	for _, s := range specs {
		if target.Id != "" && s.Id != "" {
			if s.Id == target.Id {
				return true
			}
			continue
		}
		if s.CspSpecName == target.CspSpecName {
			return true
		}
	}
	return false
}

func containsImage(images []cloudmodel.ImageInfo, target cloudmodel.ImageInfo) bool {
	for _, img := range images {
		if img.CspImageName == target.CspImageName {
			return true
		}
	}
	return false
}
