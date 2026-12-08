package validation

import (
	"context"
	"net/http"
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	"github.com/cloud-barista/cm-beetle/pkg/disk"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func init() {
	fixtures["/ns/system/resources/spec/ibm+bx2-2x8"] = fixture{
		status: http.StatusOK,
		body: tbmodel.SpecInfo{
			Id: "ibm+bx2-2x8", CspSpecName: "bx2-2x8", Architecture: "x86_64",
		},
	}
	fixtures["/ns/system/resources/image/ibm+ubuntu-2204"] = fixture{
		status: http.StatusOK,
		body: tbmodel.ImageInfo{
			Id: "ibm+ubuntu-2204", CspImageName: "ubuntu-2204", OSArchitecture: tbmodel.X86_64,
		},
	}
	fixtures["/ns/system/resources/spec/ibm+bx2-2x8/diskOptions"] = fixture{
		status: http.StatusOK,
		body: tbmodel.SpecDiskOptionsResponse{
			SpecId:       "ibm+bx2-2x8",
			ProviderName: "ibm",
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DefaultRootDiskType: "general-purpose",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType:  "general-purpose",
						Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk:       true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 100, Max: 250},
						},
					},
				},
			},
		},
	}

	fixtures["/ns/system/resources/spec/kt+d1-std"] = fixture{
		status: http.StatusOK,
		body: tbmodel.SpecInfo{
			Id: "kt+d1-std", CspSpecName: "d1-std", Architecture: "x86_64",
		},
	}
	fixtures["/ns/system/resources/image/kt+ubuntu-2204"] = fixture{
		status: http.StatusOK,
		body: tbmodel.ImageInfo{
			Id: "kt+ubuntu-2204", CspImageName: "ubuntu-2204", OSArchitecture: tbmodel.X86_64,
		},
	}
	fixtures["/ns/system/resources/spec/kt+d1-std/diskOptions"] = fixture{
		status: http.StatusOK,
		body: tbmodel.SpecDiskOptionsResponse{
			SpecId:       "kt+d1-std",
			ProviderName: "kt",
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DefaultRootDiskType: "SSD",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType:  "SSD",
						Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk:       true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Allowed: []int{50, 100}},
						},
					},
				},
			},
		},
	}

	fixtures["/ns/system/resources/spec/ncp+c2-g3"] = fixture{
		status: http.StatusOK,
		body: tbmodel.SpecInfo{
			Id: "ncp+c2-g3", CspSpecName: "c2-g3", Architecture: "x86_64",
		},
	}
	fixtures["/ns/system/resources/image/ncp+ubuntu-2204"] = fixture{
		status: http.StatusOK,
		body: tbmodel.ImageInfo{
			Id: "ncp+ubuntu-2204", CspImageName: "ubuntu-2204", OSArchitecture: tbmodel.X86_64,
		},
	}
	fixtures["/ns/system/resources/spec/ncp+c2-g3/diskOptions"] = fixture{
		status: http.StatusOK,
		body: tbmodel.SpecDiskOptionsResponse{
			SpecId:       "ncp+c2-g3",
			ProviderName: "ncp",
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DefaultRootDiskType: "CB1",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType:  "CB1",
						Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk:       true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 2000, Step: 10},
						},
					},
				},
			},
		},
	}

	fixtures["/ns/system/resources/spec/aws+no-disk-opts"] = fixture{
		status: http.StatusOK,
		body: tbmodel.SpecInfo{
			Id: "aws+no-disk-opts", CspSpecName: "t3.medium", Architecture: "x86_64",
		},
	}

	fixtures["/ns/system/resources/spec/aws+t3.medium-dd"] = fixture{
		status: http.StatusOK,
		body: tbmodel.SpecInfo{
			Id: "aws+t3.medium-dd", CspSpecName: "t3.medium", Architecture: "x86_64",
		},
	}
	fixtures["/ns/system/resources/spec/aws+t3.medium-dd/diskOptions"] = fixture{
		status: http.StatusOK,
		body: tbmodel.SpecDiskOptionsResponse{
			SpecId:       "aws+t3.medium-dd",
			ProviderName: "aws",
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DataDiskSelectable:  true,
				DefaultRootDiskType: "gp3",
				DefaultDataDiskType: "gp3",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType:  "gp3",
						Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk:       true,
							DataDisk:       true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 8, Max: 16384},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 1, Max: 16384},
						},
					},
				},
			},
		},
	}

	fixtures["/ns/"+testNsId+"/resources/dataDisk/ext-disk-avail-a"] = fixture{
		status: http.StatusOK,
		body: tbmodel.DataDiskInfo{
			Id:             "ext-disk-avail-a",
			Name:           "ext-disk-avail-a",
			ConnectionName: "aws-ap-northeast-2",
			Zone:           "ap-northeast-2a",
			DiskType:       "gp3",
			DiskSize:       100,
			Status:         tbmodel.DiskAvailable,
		},
	}
	fixtures["/ns/"+testNsId+"/resources/dataDisk/ext-disk-zone-b"] = fixture{
		status: http.StatusOK,
		body: tbmodel.DataDiskInfo{
			Id:             "ext-disk-zone-b",
			Name:           "ext-disk-zone-b",
			ConnectionName: "aws-ap-northeast-2",
			Zone:           "ap-northeast-2b",
			DiskType:       "gp3",
			DiskSize:       100,
			Status:         tbmodel.DiskAvailable,
		},
	}
}

func diskTarget(connName, specId, imageId, rootType string, rootSize int) *cloudmodel.RecommendedInfra {
	return &cloudmodel.RecommendedInfra{
		TargetInfra: cloudmodel.InfraReq{
			Name: "infra-disk-new",
			NodeGroups: []cloudmodel.CreateNodeGroupReq{
				{
					Name:             "ng1",
					ConnectionName:   connName,
					SpecId:           specId,
					ImageId:          imageId,
					VNetId:           "vnet-new",
					SubnetId:         "subnet-a",
					SecurityGroupIds: []string{"sg-new"},
					SshKeyId:         "sshkey-new",
					RootDiskType:     rootType,
					RootDiskSize:     rootSize,
				},
			},
		},
		TargetVNet: cloudmodel.VNetReq{
			Name:           "vnet-new",
			ConnectionName: connName,
			CidrBlock:      "10.0.0.0/16",
			SubnetInfoList: []cloudmodel.SubnetReq{{Name: "subnet-a", IPv4_CIDR: "10.0.1.0/24"}},
		},
		TargetSshKey: cloudmodel.SshKeyReq{Name: "sshkey-new", ConnectionName: connName},
		TargetSecurityGroupList: []cloudmodel.SecurityGroupReq{
			{Name: "sg-new", ConnectionName: connName, VNetId: "vnet-new"},
		},
	}
}

func TestValidateTargetInfra_RootDiskRules(t *testing.T) {
	disk.ClearDefaultCatalogCache()
	t.Cleanup(disk.ClearDefaultCatalogCache)
	ctx := context.Background()

	t.Run("valid AWS root disk passes", func(t *testing.T) {
		res := ValidateTargetInfra(ctx, testNsId, diskTarget("aws-ap-northeast-2", "aws+t3.medium", "aws+ami-ubuntu", "gp3", 100), false)
		assert.True(t, res.Valid)
		assert.Empty(t, res.Issues)
	})

	t.Run("invalid RootDiskType rejected", func(t *testing.T) {
		res := ValidateTargetInfra(ctx, testNsId, diskTarget("aws-ap-northeast-2", "aws+t3.medium", "aws+ami-ubuntu", "invalid-disk", 50), false)
		assert.False(t, res.Valid)
		require.NotEmpty(t, res.Issues)
		assert.Equal(t, CodeInvalidRootDiskType, res.Issues[0].Code)
	})

	t.Run("IBM exceeding 250GB max rejected", func(t *testing.T) {
		res := ValidateTargetInfra(ctx, testNsId, diskTarget("ibm-jp-tok", "ibm+bx2-2x8", "ibm+ubuntu-2204", "general-purpose", 300), false)
		assert.False(t, res.Valid)
		require.NotEmpty(t, res.Issues)
		assert.Equal(t, CodeInvalidRootDiskSize, res.Issues[0].Code)
	})

	t.Run("KT Linux 150GB discrete mismatch rejected", func(t *testing.T) {
		res := ValidateTargetInfra(ctx, testNsId, diskTarget("kt-kr-md2", "kt+d1-std", "kt+ubuntu-2204", "SSD", 150), false)
		assert.False(t, res.Valid)
		require.NotEmpty(t, res.Issues)
		assert.Equal(t, CodeInvalidRootDiskSize, res.Issues[0].Code)
	})

	t.Run("NCP non-step-10 size rejected", func(t *testing.T) {
		res := ValidateTargetInfra(ctx, testNsId, diskTarget("ncp-kr", "ncp+c2-g3", "ncp+ubuntu-2204", "CB1", 55), false)
		assert.False(t, res.Valid)
		require.NotEmpty(t, res.Issues)
		assert.Equal(t, CodeInvalidRootDiskSize, res.Issues[0].Code)
	})

	t.Run("missing diskOptions endpoint fails fast", func(t *testing.T) {
		res := ValidateTargetInfra(ctx, testNsId, diskTarget("aws-ap-northeast-2", "aws+no-disk-opts", "aws+ami-ubuntu", "gp3", 50), false)
		assert.False(t, res.Valid)
		require.NotEmpty(t, res.Issues)
		assert.Equal(t, CodeSpecOrImageLookupFailed, res.Issues[0].Code)
	})
}

func TestValidateTargetInfra_DataDiskRules(t *testing.T) {
	disk.ClearDefaultCatalogCache()
	t.Cleanup(disk.ClearDefaultCatalogCache)
	ctx := context.Background()

	t.Run("valid managed dataDisk with NodeGroupSize > 1 passes", func(t *testing.T) {
		target := diskTarget("aws-ap-northeast-2", "aws+t3.medium-dd", "aws+ami-ubuntu", "gp3", 50)
		target.TargetInfra.NodeGroups[0].NodeGroupSize = 2
		target.TargetInfra.NodeGroups[0].DataDiskIds = []string{"ng1-dd-1"}
		target.TargetDataDiskList = []cloudmodel.DataDiskReq{
			{Name: "ng1-dd-1", ConnectionName: "aws-ap-northeast-2", DiskType: "gp3", DiskSize: 200},
		}

		res := ValidateTargetInfra(ctx, testNsId, target, false)
		assert.True(t, res.Valid, res.Issues)
		assert.Empty(t, res.Issues)
	})

	t.Run("invalid managed dataDisk type and size rejected", func(t *testing.T) {
		target := diskTarget("aws-ap-northeast-2", "aws+t3.medium-dd", "aws+ami-ubuntu", "gp3", 50)
		target.TargetInfra.NodeGroups[0].DataDiskIds = []string{"ng1-dd-1"}
		target.TargetDataDiskList = []cloudmodel.DataDiskReq{
			{Name: "ng1-dd-1", ConnectionName: "aws-ap-northeast-2", DiskType: "invalid-dd-type", DiskSize: 200},
		}

		res := ValidateTargetInfra(ctx, testNsId, target, false)
		assert.False(t, res.Valid)
		require.NotEmpty(t, res.Issues)
		assert.Equal(t, CodeInvalidDataDiskType, res.Issues[0].Code)

		targetSize := diskTarget("aws-ap-northeast-2", "aws+t3.medium-dd", "aws+ami-ubuntu", "gp3", 50)
		targetSize.TargetInfra.NodeGroups[0].DataDiskIds = []string{"ng1-dd-1"}
		targetSize.TargetDataDiskList = []cloudmodel.DataDiskReq{
			{Name: "ng1-dd-1", ConnectionName: "aws-ap-northeast-2", DiskType: "gp3", DiskSize: 999999},
		}
		resSize := ValidateTargetInfra(ctx, testNsId, targetSize, false)
		assert.False(t, resSize.Valid)
		require.NotEmpty(t, resSize.Issues)
		assert.Equal(t, CodeInvalidDataDiskSize, resSize.Issues[0].Code)
	})

	t.Run("KT explicit dataDisk zone rejected", func(t *testing.T) {
		target := diskTarget("kt-kr-md2", "kt+d1-std", "kt+ubuntu-2204", "SSD", 50)
		target.TargetInfra.NodeGroups[0].DataDiskIds = []string{"ng1-dd-1"}
		target.TargetDataDiskList = []cloudmodel.DataDiskReq{
			{Name: "ng1-dd-1", ConnectionName: "kt-kr-md2", DiskType: "SSD", DiskSize: 100, Zone: "kr-md2-a"},
		}
		res := ValidateTargetInfra(ctx, testNsId, target, false)
		assert.False(t, res.Valid)
		assert.Contains(t, issueCodes(res.Issues), CodeDataDiskZoneMismatch)
	})

	t.Run("external dataDisk zone mismatch and multi-node conflict rejected", func(t *testing.T) {
		targetZone := diskTarget("aws-ap-northeast-2", "aws+t3.medium", "aws+ami-ubuntu", "gp3", 50)
		targetZone.TargetVNet.SubnetInfoList[0].Zone = "ap-northeast-2a"
		targetZone.TargetInfra.NodeGroups[0].DataDiskIds = []string{"ext-disk-zone-b"}
		resZone := ValidateTargetInfra(ctx, testNsId, targetZone, false)
		assert.False(t, resZone.Valid)
		assert.Contains(t, issueCodes(resZone.Issues), CodeDataDiskZoneMismatch)

		targetMulti := diskTarget("aws-ap-northeast-2", "aws+t3.medium", "aws+ami-ubuntu", "gp3", 50)
		targetMulti.TargetVNet.SubnetInfoList[0].Zone = "ap-northeast-2a"
		targetMulti.TargetInfra.NodeGroups[0].NodeGroupSize = 2
		targetMulti.TargetInfra.NodeGroups[0].DataDiskIds = []string{"ext-disk-avail-a"}
		resMulti := ValidateTargetInfra(ctx, testNsId, targetMulti, false)
		assert.False(t, resMulti.Valid)
		assert.Contains(t, issueCodes(resMulti.Issues), CodeDataDiskMultiNodeConflict)
	})
}

func issueCodes(issues []ValidationIssue) []string {
	codes := make([]string, 0, len(issues))
	for _, iss := range issues {
		codes = append(codes, iss.Code)
	}
	return codes
}

