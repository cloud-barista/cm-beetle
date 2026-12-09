package recommendation

import (
	"context"
	"fmt"
	"strings"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
	"github.com/cloud-barista/cm-beetle/pkg/disk"
	"github.com/rs/zerolog/log"
)

// CspProvisioningPrecheck is the result of a POST /specImagePairReview call.
type CspProvisioningPrecheck struct {
	// ResolvedCspImageName is the latest CSP image name set on CreateNodeGroupReq.CspImageName.
	ResolvedCspImageName string

	// IsAvailable reports whether the image is currently available on the CSP.
	IsAvailable bool

	// SuggestedSystemDisk is the disk category confirmed available for the spec+zone.
	SuggestedSystemDisk string
}

// PreflightCheckFn abstracts POST /specImagePairReview calls for testing.
type PreflightCheckFn func(ctx context.Context, specId, imageId, currentCspImageName, rootDiskType, zone string) (CspProvisioningPrecheck, error)

// PreflightCheckCspProvisioning calls POST /specImagePairReview and returns image availability,
// the resolved latest CSP image name, and the suggested system disk for the spec, disk type, and zone.
func PreflightCheckCspProvisioning(ctx context.Context, specId, imageId, currentCspImageName, rootDiskType, zone string) (CspProvisioningPrecheck, error) {
	empty := CspProvisioningPrecheck{ResolvedCspImageName: currentCspImageName}

	result, err := tbclient.NewSession().SetContext(ctx).ReviewSpecImagePair(tbmodel.SpecImagePairReviewReq{
		SpecId:       specId,
		ImageId:      imageId,
		RootDiskType: rootDiskType,
		Zone:         zone,
	})
	if err != nil {
		return empty, err
	}

	for _, w := range result.Warnings {
		log.Warn().Msgf("spec-image review warning (specId: %s, imageId: %s): %s", specId, imageId, w)
	}

	if !result.ImageValidation.IsAvailable {
		return CspProvisioningPrecheck{
			ResolvedCspImageName: currentCspImageName,
			IsAvailable:          false,
			SuggestedSystemDisk:  result.SuggestedSystemDisk,
		}, nil
	}

	resolvedName := currentCspImageName
	if result.ImageValidation.CspResourceId != "" && result.ImageValidation.CspResourceId != currentCspImageName {
		log.Info().Msgf("CSP image resolved to latest: %s -> %s (specId: %s)",
			currentCspImageName, result.ImageValidation.CspResourceId, specId)
		resolvedName = result.ImageValidation.CspResourceId
	}

	return CspProvisioningPrecheck{
		ResolvedCspImageName: resolvedName,
		IsAvailable:          true,
		SuggestedSystemDisk:  result.SuggestedSystemDisk,
	}, nil
}

// resolveSubnetZone returns the availability zone assigned to subnetId in vNet, or empty string if unset.
func resolveSubnetZone(vNet cloudmodel.VNetReq, subnetId string) string {
	trimmed := strings.TrimSpace(subnetId)
	for _, sub := range vNet.SubnetInfoList {
		if trimmed != "" && sub.Name == trimmed {
			return strings.TrimSpace(sub.Zone)
		}
	}
	if trimmed == "" && len(vNet.SubnetInfoList) > 0 {
		return strings.TrimSpace(vNet.SubnetInfoList[0].Zone)
	}
	return ""
}

// resolveAndApplyRootDisk resolves CSP-compliant root disk type and size onto ng using the disk catalog.
func resolveAndApplyRootDisk(
	ctx context.Context,
	catalog disk.DiskCatalogProvider,
	ng *cloudmodel.CreateNodeGroupReq,
	sourceNode onpremmodel.NodeProperty,
	specId, imageId, osType string,
) (disk.RootDiskResolution, error) {
	if ng == nil {
		return disk.RootDiskResolution{}, fmt.Errorf("target node group must not be nil")
	}
	if catalog == nil {
		catalog = disk.DefaultCatalog()
	}
	res, err := disk.ResolveRootDisk(ctx, catalog, "system", specId, imageId, osType, sourceNode.RootDisk, hasGpu(sourceNode))
	if err != nil {
		return disk.RootDiskResolution{}, err
	}
	ng.RootDiskType = res.DiskType
	ng.RootDiskSize = res.DiskSizeGB
	return res, nil
}

// applyCandidatePreflightChecks runs spec-image preflight checks with each NodeGroup's RootDiskType and subnet zone.
func applyCandidatePreflightChecks(ctx context.Context, candidate *cloudmodel.RecommendedInfra, preflightFn PreflightCheckFn) {
	if candidate == nil || preflightFn == nil {
		return
	}

	imageById := make(map[string]cloudmodel.ImageInfo, len(candidate.TargetOsImageList))
	for _, img := range candidate.TargetOsImageList {
		imageById[img.Id] = img
	}

	for i := range candidate.TargetInfra.NodeGroups {
		ng := &candidate.TargetInfra.NodeGroups[i]
		if ng.SpecId == "" || ng.ImageId == "" {
			continue
		}

		currentCspImage := ng.CspImageName
		if currentCspImage == "" {
			if img, ok := imageById[ng.ImageId]; ok {
				currentCspImage = img.CspImageName
			}
		}

		zone := resolveSubnetZone(candidate.TargetVNet, ng.SubnetId)
		precheck, err := preflightFn(ctx, ng.SpecId, ng.ImageId, currentCspImage, ng.RootDiskType, zone)
		if err != nil {
			log.Warn().Err(err).Str("nodeGroup", ng.Name).Msg("preflight check failed; using cached image")
			continue
		}
		if !precheck.IsAvailable {
			log.Warn().Str("nodeGroup", ng.Name).Str("imageId", ng.ImageId).Msg("image may be unavailable; using cached image")
			continue
		}
		if precheck.SuggestedSystemDisk != "" && (ng.RootDiskType == "" || (!disk.IsHDDDiskType(precheck.SuggestedSystemDisk, "") && !strings.EqualFold(ng.RootDiskType, precheck.SuggestedSystemDisk))) {
			log.Debug().Str("nodeGroup", ng.Name).Str("diskType", precheck.SuggestedSystemDisk).Msg("using suggested system disk")
			ng.RootDiskType = precheck.SuggestedSystemDisk
		}
		if precheck.ResolvedCspImageName != "" && precheck.ResolvedCspImageName != currentCspImage {
			ng.CspImageName = precheck.ResolvedCspImageName
		}
	}
}
