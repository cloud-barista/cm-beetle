package recommendation

import (
	"testing"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
)

func TestIsDuplicateInfraCandidate(t *testing.T) {
	c1 := cloudmodel.RecommendedInfra{
		TargetInfra: cloudmodel.InfraReq{
			NodeGroups: []cloudmodel.CreateNodeGroupReq{
				{SpecId: "m2-g3", ImageId: "img-01"},
				{SpecId: "s2-g3", ImageId: "img-01"},
			},
		},
	}
	c2 := cloudmodel.RecommendedInfra{
		TargetInfra: cloudmodel.InfraReq{
			NodeGroups: []cloudmodel.CreateNodeGroupReq{
				{SpecId: "m2-g3a", ImageId: "img-01"},
				{SpecId: "s2-g3", ImageId: "img-01"},
			},
		},
	}
	cDuplicateOfC1 := cloudmodel.RecommendedInfra{
		TargetInfra: cloudmodel.InfraReq{
			NodeGroups: []cloudmodel.CreateNodeGroupReq{
				{SpecId: "m2-g3", ImageId: "img-01"},
				{SpecId: "s2-g3", ImageId: "img-01"},
			},
		},
	}

	existing := []cloudmodel.RecommendedInfra{c1, c2}

	// c1 duplicate should be detected
	if !isDuplicateInfraCandidate(existing, cDuplicateOfC1) {
		t.Errorf("expected cDuplicateOfC1 to be detected as duplicate")
	}

	// c3 with different spec should not be detected as duplicate
	c3 := cloudmodel.RecommendedInfra{
		TargetInfra: cloudmodel.InfraReq{
			NodeGroups: []cloudmodel.CreateNodeGroupReq{
				{SpecId: "m2-g3", ImageId: "img-01"},
				{SpecId: "c2-g3", ImageId: "img-01"},
			},
		},
	}
	if isDuplicateInfraCandidate(existing, c3) {
		t.Errorf("expected c3 not to be detected as duplicate")
	}
}
