package modelconv

import (
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
)

func TestValidateTypeCompatibilityEmbeddedAndTags(t *testing.T) {
	type innerSrc struct {
		Shared   string `json:"shared"`
		Shadowed string `json:"shadowed"`
	}
	type outerSrc struct {
		innerSrc
		Shadowed   int    `json:"shadowed"`
		Optional   string `json:",omitempty"`
		Ignored    string `json:"-"`
		unexported string
	}
	type flattenedDst struct {
		Shared   string `json:"shared"`
		Shadowed int    `json:"shadowed"`
		Optional string `json:"Optional,omitempty"`
	}
	type missingFieldDst struct {
		Ignored string `json:"ignored"`
	}

	if err := ValidateTypeCompatibility[outerSrc, flattenedDst](); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := ValidateTypeCompatibility[outerSrc, outerSrc](); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := ValidateTypeCompatibility[outerSrc, missingFieldDst](); err == nil {
		t.Fatalf("expected error, got nil")
	}

	// Verify copied Tumblebug models with embedded structs and json:"-" fields validate cleanly.
	if err := ValidateTypeCompatibility[cloudmodel.InfraReq, tbmodel.InfraReq](); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := ValidateTypeCompatibility[tbmodel.InfraInfo, cloudmodel.VmInfraInfo](); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	// Verify DataDisk models stay compatible with CB-Tumblebug structs.
	if err := ValidateTypeCompatibility[cloudmodel.DataDiskReq, tbmodel.DataDiskReq](); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := ValidateTypeCompatibility[cloudmodel.DataDiskNodeReq, tbmodel.DataDiskNodeReq](); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := ValidateTypeCompatibility[tbmodel.DataDiskInfo, cloudmodel.DataDiskInfo](); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := ValidateTypeCompatibility[cloudmodel.DataDiskUpsizeReq, tbmodel.DataDiskUpsizeReq](); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
}
