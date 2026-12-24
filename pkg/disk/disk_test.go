package disk

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
)

type stubCatalog struct {
	options map[string]tbmodel.SpecDiskOptionsResponse
	support tbmodel.DiskSupportResponse
	err     error
}

func (s *stubCatalog) GetDiskSupport(_ context.Context, _, _, _ string) (tbmodel.DiskSupportResponse, error) {
	if s.err != nil {
		return tbmodel.DiskSupportResponse{}, s.err
	}
	return s.support, nil
}

func (s *stubCatalog) GetSpecDiskOptions(_ context.Context, _, specId, _, _ string) (tbmodel.SpecDiskOptionsResponse, error) {
	if s.err != nil {
		return tbmodel.SpecDiskOptionsResponse{}, s.err
	}
	if opts, ok := s.options[specId]; ok {
		return opts, nil
	}
	return tbmodel.SpecDiskOptionsResponse{}, errors.New("spec not found")
}

func diskFixtures() map[string]tbmodel.SpecDiskOptionsResponse {
	return map[string]tbmodel.SpecDiskOptionsResponse{
		"aws+t3.medium": {
			SpecId:                 "aws+t3.medium",
			ProviderName:           "aws",
			RegionName:             "ap-northeast-2",
			CspSpecName:            "t3.medium",
			ImageMinRootDiskSizeGB: 8,
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DataDiskSelectable:  true,
				DefaultRootDiskType: "",
				DefaultDataDiskType: "standard",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType: "gp3", DisplayName: "General Purpose SSD (gp3)", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 8, Max: 65536},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 1, Max: 65536},
						},
					},
					{
						DiskType: "st1", DisplayName: "Throughput Optimized HDD (st1)", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: false, DataDisk: true,
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 125, Max: 16384},
						},
					},
					{
						DiskType: "standard", DisplayName: "Magnetic (standard)", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 8, Max: 1024},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 1, Max: 1024},
						},
					},
				},
			},
		},
		"aws+t3.unspecified": {
			SpecId:                 "aws+t3.unspecified",
			ProviderName:           "aws",
			RegionName:             "ap-northeast-2",
			CspSpecName:            "t3.small",
			ImageMinRootDiskSizeGB: 0,
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:          true,
				RootDiskSelectable: true,
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType: "gp3", DisplayName: "General Purpose SSD (gp3)", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk:       true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 1, Max: 65536},
						},
					},
				},
			},
		},
		"azure+standard_b2s": {
			SpecId:                 "azure+standard_b2s",
			ProviderName:           "azure",
			RegionName:             "koreacentral",
			CspSpecName:            "Standard_B2s",
			ImageMinRootDiskSizeGB: 30,
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DataDiskSelectable:  true,
				DefaultRootDiskType: "Premium_LRS",
				DefaultDataDiskType: "Premium_LRS",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType: "Premium_LRS", DisplayName: "Premium SSD", CBSpiderName: "PremiumSSD", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 30, Max: 4095},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 4, Max: 32767},
						},
					},
					{
						DiskType: "Standard_LRS", DisplayName: "Standard HDD", CBSpiderName: "StandardHDD", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 30, Max: 4095},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 32, Max: 32767},
						},
					},
				},
			},
		},
		"gcp+n4-standard-4": {
			SpecId:       "gcp+n4-standard-4",
			ProviderName: "gcp",
			RegionName:   "asia-northeast3",
			CspSpecName:  "n4-standard-4",
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DataDiskSelectable:  true,
				DefaultRootDiskType: "",
				DefaultDataDiskType: "pd-standard",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType: "pd-balanced", DisplayName: "Balanced Persistent Disk", Available: false,
						UnavailableReason: "not compatible with spec 'n4-standard-4'",
						DiskTypeRule:      tbmodel.DiskTypeRule{RootDisk: true, DataDisk: true},
					},
					{
						DiskType: "hyperdisk-balanced", DisplayName: "Hyperdisk Balanced", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 4, Max: 65536},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 4, Max: 65536},
						},
					},
				},
			},
		},
		"gcp+e2-medium": {
			SpecId:       "gcp+e2-medium",
			ProviderName: "gcp",
			RegionName:   "asia-northeast3",
			CspSpecName:  "e2-medium",
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DataDiskSelectable:  true,
				DefaultRootDiskType: "",
				DefaultDataDiskType: "pd-standard",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType: "pd-balanced", DisplayName: "Balanced Persistent Disk", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 65536},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 65536},
						},
					},
					{
						DiskType: "pd-standard", DisplayName: "Standard Persistent Disk (HDD)", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 65536},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 65536},
						},
					},
					{
						DiskType: "hyperdisk-balanced", DisplayName: "Hyperdisk Balanced", Available: false,
						UnavailableReason: "not compatible with spec 'e2-medium'",
						DiskTypeRule:      tbmodel.DiskTypeRule{RootDisk: true, DataDisk: true},
					},
				},
			},
		},
		"alibaba+ecs.g7.large": {
			SpecId:       "alibaba+ecs.g7.large",
			ProviderName: "alibaba",
			RegionName:   "ap-northeast-2",
			CspSpecName:  "ecs.g7.large",
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DataDiskSelectable:  true,
				DefaultRootDiskType: "cloud_essd",
				DefaultDataDiskType: "cloud_essd",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType: "cloud_essd", DisplayName: "Enhanced SSD (ESSD)", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 20, Max: 2048},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 20, Max: 65536},
						},
					},
				},
			},
		},
		"tencent+s5.medium4": {
			SpecId:       "tencent+s5.medium4",
			ProviderName: "tencent",
			RegionName:   "ap-seoul",
			CspSpecName:  "S5.MEDIUM4",
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DataDiskSelectable:  true,
				DefaultRootDiskType: "CLOUD_PREMIUM",
				DefaultDataDiskType: "CLOUD_PREMIUM",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType: "CLOUD_PREMIUM", DisplayName: "Premium Cloud Storage", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 50},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 32000, Step: 10},
						},
					},
				},
			},
		},
		"ibm+bx2-2x8": {
			SpecId:                 "ibm+bx2-2x8",
			ProviderName:           "ibm",
			RegionName:             "jp-tok",
			CspSpecName:            "bx2-2x8",
			ImageMinRootDiskSizeGB: 100,
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DataDiskSelectable:  true,
				DefaultRootDiskType: "general-purpose",
				DefaultDataDiskType: "general-purpose",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType: "general-purpose", DisplayName: "General Purpose (3 IOPS/GB)", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 100, Max: 250},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 16000},
						},
					},
				},
			},
		},
		"ncp+g3": {
			SpecId:       "ncp+g3",
			ProviderName: "ncp",
			RegionName:   "kr",
			CspSpecName:  "c2-g3",
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DataDiskSelectable:  true,
				DefaultRootDiskType: "CB1",
				DefaultDataDiskType: "FB1",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType: "CB1", DisplayName: "Common Block (CB1)", CBSpiderName: "HDD", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 2000, Step: 10},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 16380, Step: 10},
						},
					},
					{
						DiskType: "FB1", DisplayName: "Fixed Block (FB1)", CBSpiderName: "SSD", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: false, DataDisk: true,
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 100, Max: 16380, Step: 10},
						},
					},
				},
			},
		},
		"nhn+u2": {
			SpecId:          "nhn+u2",
			ProviderName:    "nhn",
			RegionName:      "kr1",
			CspSpecName:     "u2.c2m4",
			ImageOSPlatform: "Windows",
			ImageOSType:     "windows 2022",
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DataDiskSelectable:  true,
				DefaultRootDiskType: "General HDD",
				DefaultDataDiskType: "General HDD",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType: "General SSD", CBSpiderName: "General_SSD", Available: false,
						UnavailableReason: "not compatible with spec 'u2.c2m4'",
						DiskTypeRule:      tbmodel.DiskTypeRule{RootDisk: true, DataDisk: true},
					},
					{
						DiskType: "General HDD", CBSpiderName: "General_HDD", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 20, Max: 2000},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 2048},
							ByOS: map[string]tbmodel.DiskSizeConstraint{
								"windows": {Min: 50, Max: 2000},
							},
						},
					},
				},
			},
		},
		"kt+d1": {
			SpecId:       "kt+d1",
			ProviderName: "kt",
			RegionName:   "kr-md2",
			CspSpecName:  "standard",
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  true,
				DataDiskSelectable:  true,
				DefaultRootDiskType: "SSD",
				DefaultDataDiskType: "SSD",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType: "HDD", DisplayName: "HDD", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Allowed: []int{50, 100}},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 2000, Step: 10},
						},
					},
					{
						DiskType: "SSD", DisplayName: "SSD", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: true, DataDisk: true,
							RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Allowed: []int{50, 100}},
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 2000, Step: 10},
						},
					},
				},
			},
		},
		"openstack+m1": {
			SpecId:       "openstack+m1",
			ProviderName: "openstack",
			RegionName:   "RegionOne",
			CspSpecName:  "m1.medium",
			DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
				Supported:           true,
				RootDiskSelectable:  false,
				DataDiskSelectable:  false,
				DefaultDataDiskType: "default",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{
						DiskType: "default", DisplayName: "Deployment default volume type", Available: true,
						DiskTypeRule: tbmodel.DiskTypeRule{
							RootDisk: false, DataDisk: true,
							DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 1, Max: 1000},
						},
					},
				},
			},
		},
	}
}

func TestResolveRootDisk_All10CSPs(t *testing.T) {
	cat := &stubCatalog{options: diskFixtures()}
	ctx := context.Background()

	cases := []struct {
		name        string
		specId      string
		source      onpremmodel.DiskProperty
		isGPU       bool
		wantType    string
		wantSize    int
		wantClamped bool
		wantSelect  bool
	}{
		{
			name:       "AWS prefers gp3 over default and avoids standard HDD",
			specId:     "aws+t3.medium",
			source:     onpremmodel.DiskProperty{Type: "HDD", TotalSize: 50},
			wantType:   "gp3",
			wantSize:   50,
			wantSelect: true,
		},
		{
			name:       "AWS GPU applies 100GB floor",
			specId:     "aws+t3.medium",
			source:     onpremmodel.DiskProperty{Type: "SSD", TotalSize: 40},
			isGPU:      true,
			wantType:   "gp3",
			wantSize:   100,
			wantSelect: true,
		},
		{
			name:       "GCP n4 forces hyperdisk-balanced",
			specId:     "gcp+n4-standard-4",
			source:     onpremmodel.DiskProperty{Type: "SSD", TotalSize: 50},
			wantType:   "hyperdisk-balanced",
			wantSize:   50,
			wantSelect: true,
		},
		{
			name:       "GCP e2 selects pd-balanced",
			specId:     "gcp+e2-medium",
			source:     onpremmodel.DiskProperty{Type: "HDD", TotalSize: 50},
			wantType:   "pd-balanced",
			wantSize:   50,
			wantSelect: true,
		},
		{
			name:        "IBM clamps oversized root disk to 250GB with warning",
			specId:      "ibm+bx2-2x8",
			source:      onpremmodel.DiskProperty{Type: "SSD", TotalSize: 400},
			wantType:    "general-purpose",
			wantSize:    250,
			wantClamped: true,
			wantSelect:  true,
		},
		{
			name:        "Alibaba clamps root disk at 2048GB",
			specId:      "alibaba+ecs.g7.large",
			source:      onpremmodel.DiskProperty{Type: "SSD", TotalSize: 3000},
			wantType:    "cloud_essd",
			wantSize:    2048,
			wantClamped: true,
			wantSelect:  true,
		},
		{
			name:        "Azure clamps root disk at 4095GB",
			specId:      "azure+standard_b2s",
			source:      onpremmodel.DiskProperty{Type: "SSD", TotalSize: 5000},
			wantType:    "Premium_LRS",
			wantSize:    4095,
			wantClamped: true,
			wantSelect:  true,
		},
		{
			name:       "Tencent enforces 50GB root min",
			specId:     "tencent+s5.medium4",
			source:     onpremmodel.DiskProperty{Type: "SSD", TotalSize: 20},
			wantType:   "CLOUD_PREMIUM",
			wantSize:   50,
			wantSelect: true,
		},
		{
			name:       "NCP aligns root size to step 10 and selects CB1",
			specId:     "ncp+g3",
			source:     onpremmodel.DiskProperty{Type: "SSD", TotalSize: 55},
			wantType:   "CB1",
			wantSize:   60,
			wantSelect: true,
		},
		{
			name:       "NHN u2 selects General HDD when SSD is unavailable and applies Windows byOS min 50GB",
			specId:     "nhn+u2",
			source:     onpremmodel.DiskProperty{Type: "SSD", TotalSize: 30},
			wantType:   "General HDD",
			wantSize:   50,
			wantSelect: true,
		},
		{
			name:       "KT Linux prefers SSD and rounds discrete 60GB up to 100GB",
			specId:     "kt+d1",
			source:     onpremmodel.DiskProperty{Type: "HDD", TotalSize: 60},
			wantType:   "SSD",
			wantSize:   100,
			wantSelect: true,
		},
		{
			name:        "KT Linux clamps 150GB down to discrete max 100GB",
			specId:      "kt+d1",
			source:      onpremmodel.DiskProperty{Type: "SSD", TotalSize: 150},
			wantType:    "SSD",
			wantSize:    100,
			wantClamped: true,
			wantSelect:  true,
		},
		{
			name:       "OpenStack non-selectable root returns empty type and zero size",
			specId:     "openstack+m1",
			source:     onpremmodel.DiskProperty{Type: "SSD", TotalSize: 50},
			wantType:   "",
			wantSize:   0,
			wantSelect: false,
		},
		{
			name:       "Unspecified source root size without image minimum returns zero to use image default",
			specId:     "aws+t3.unspecified",
			source:     onpremmodel.DiskProperty{Type: "", TotalSize: 0},
			wantType:   "gp3",
			wantSize:   0,
			wantSelect: true,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			res, err := ResolveRootDisk(ctx, cat, "system", tc.specId, "", "", tc.source, tc.isGPU)
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if res.DiskType != tc.wantType {
				t.Errorf("got DiskType %q, want %q", res.DiskType, tc.wantType)
			}
			if res.DiskSizeGB != tc.wantSize {
				t.Errorf("got DiskSizeGB %d, want %d", res.DiskSizeGB, tc.wantSize)
			}
			if res.Clamped != tc.wantClamped {
				t.Errorf("got Clamped %v, want %v", res.Clamped, tc.wantClamped)
			}
			if res.Selectable != tc.wantSelect {
				t.Errorf("got Selectable %v, want %v", res.Selectable, tc.wantSelect)
			}
			if tc.wantClamped && res.Warning == "" {
				t.Errorf("expected non-empty Warning when clamped")
			}
		})
	}
}

func TestResolveDataDisks_Option1MediaMapping(t *testing.T) {
	cat := &stubCatalog{options: diskFixtures()}
	ctx := context.Background()

	// AWS DataDisk: SSD -> gp3 (avoids standard), small HDD (<125GB) -> st1 doesn't fit min so selects magnetic or SSD; wait: "standard" fits 50GB!
	awsRes, err := ResolveDataDisks(ctx, cat, "system", "aws+t3.medium", "", []onpremmodel.DiskProperty{
		{Label: "/data-ssd", Type: "SSD", TotalSize: 100},
		{Label: "/data-large-hdd", Type: "HDD", TotalSize: 500},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(awsRes) != 2 {
		t.Fatalf("got len(awsRes) = %d, want 2", len(awsRes))
	}
	if awsRes[0].DiskType != "gp3" {
		t.Errorf("got awsRes[0].DiskType %q, want %q", awsRes[0].DiskType, "gp3")
	}
	if awsRes[0].DiskSizeGB != 100 {
		t.Errorf("got awsRes[0].DiskSizeGB %d, want 100", awsRes[0].DiskSizeGB)
	}
	if awsRes[1].DiskType != "st1" {
		t.Errorf("got awsRes[1].DiskType %q, want %q", awsRes[1].DiskType, "st1")
	}
	if awsRes[1].DiskSizeGB != 500 {
		t.Errorf("got awsRes[1].DiskSizeGB %d, want 500", awsRes[1].DiskSizeGB)
	}

	// GCP e2 DataDisk: unspecified -> pd-balanced (not pd-standard), HDD -> pd-standard.
	gcpRes, err := ResolveDataDisks(ctx, cat, "system", "gcp+e2-medium", "", []onpremmodel.DiskProperty{
		{Label: "/fast", Type: "", TotalSize: 100},
		{Label: "/archive", Type: "HDD", TotalSize: 200},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if gcpRes[0].DiskType != "pd-balanced" {
		t.Errorf("got gcpRes[0].DiskType %q, want %q", gcpRes[0].DiskType, "pd-balanced")
	}
	if gcpRes[1].DiskType != "pd-standard" {
		t.Errorf("got gcpRes[1].DiskType %q, want %q", gcpRes[1].DiskType, "pd-standard")
	}

	// GCP n4 DataDisk: no HDD type available -> falls back to hyperdisk-balanced (available SSD).
	n4Res, err := ResolveDataDisks(ctx, cat, "system", "gcp+n4-standard-4", "", []onpremmodel.DiskProperty{
		{Label: "/archive", Type: "HDD", TotalSize: 200},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if n4Res[0].DiskType != "hyperdisk-balanced" {
		t.Errorf("got n4Res[0].DiskType %q, want %q", n4Res[0].DiskType, "hyperdisk-balanced")
	}

	// Tencent step 10 rounding
	tcRes, err := ResolveDataDisks(ctx, cat, "system", "tencent+s5.medium4", "", []onpremmodel.DiskProperty{
		{Label: "/data", Type: "SSD", TotalSize: 55},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tcRes[0].DiskSizeGB != 60 {
		t.Errorf("got tcRes[0].DiskSizeGB %d, want 60", tcRes[0].DiskSizeGB)
	}

	// Unsupported CSP fails cleanly on unknown spec error, while Supported=false returns non-supported marker
	cat.options["custom+spec"] = tbmodel.SpecDiskOptionsResponse{
		SpecId:             "custom+spec",
		ProviderName:       "custom",
		DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{Supported: false},
	}
	customRes, err := ResolveRootDisk(ctx, cat, "system", "custom+spec", "", "", onpremmodel.DiskProperty{TotalSize: 50}, false)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if customRes.Supported {
		t.Errorf("expected Supported to be false")
	}
	if customRes.DiskType != "" {
		t.Errorf("got DiskType %q, want empty", customRes.DiskType)
	}
	if customRes.DiskSizeGB != 0 {
		t.Errorf("got DiskSizeGB %d, want 0", customRes.DiskSizeGB)
	}
}

func TestValidateDiskAndUpsizeRules(t *testing.T) {
	fixtures := diskFixtures()

	// GCP e2 rejects hyperdisk-balanced with unavailable reason
	errs := ValidateRootDiskSpec(fixtures["gcp+e2-medium"], "hyperdisk-balanced", 50)
	if len(errs) != 1 {
		t.Fatalf("got len(errs) = %d, want 1", len(errs))
	}
	if errs[0].Code != ErrCodeInvalidRootDiskType {
		t.Errorf("got Code %q, want %q", errs[0].Code, ErrCodeInvalidRootDiskType)
	}
	if !strings.Contains(errs[0].Message, "e2-medium") {
		t.Errorf("expected Message to contain %q, got %q", "e2-medium", errs[0].Message)
	}

	// IBM rejects root > 250GB
	errs = ValidateRootDiskSpec(fixtures["ibm+bx2-2x8"], "general-purpose", 300)
	if len(errs) != 1 {
		t.Fatalf("got len(errs) = %d, want 1", len(errs))
	}
	if errs[0].Code != ErrCodeInvalidRootDiskSize {
		t.Errorf("got Code %q, want %q", errs[0].Code, ErrCodeInvalidRootDiskSize)
	}

	// KT rejects Linux 150GB root disk
	errs = ValidateRootDiskSpec(fixtures["kt+d1"], "SSD", 150)
	if len(errs) != 1 {
		t.Fatalf("got len(errs) = %d, want 1", len(errs))
	}
	if errs[0].Code != ErrCodeInvalidRootDiskSize {
		t.Errorf("got Code %q, want %q", errs[0].Code, ErrCodeInvalidRootDiskSize)
	}

	// NCP rejects non-step-10 size
	errs = ValidateDataDiskSpec(fixtures["ncp+g3"], "FB1", 105)
	if len(errs) != 1 {
		t.Fatalf("got len(errs) = %d, want 1", len(errs))
	}
	if errs[0].Code != ErrCodeInvalidDataDiskSize {
		t.Errorf("got Code %q, want %q", errs[0].Code, ErrCodeInvalidDataDiskSize)
	}

	// Upsize validation: KT rejects ChangeDiskSize, shrinks rejected, AWS growth accepted
	errs = ValidateDataDiskUpsize("kt", 100, 200, nil, "SSD")
	if len(errs) != 1 {
		t.Fatalf("got len(errs) = %d, want 1", len(errs))
	}
	if !strings.Contains(errs[0].Message, "does not support") {
		t.Errorf("expected Message to contain %q, got %q", "does not support", errs[0].Message)
	}

	errs = ValidateDataDiskUpsize("aws", 200, 100, nil, "gp3")
	if len(errs) != 1 {
		t.Fatalf("got len(errs) = %d, want 1", len(errs))
	}
	if !strings.Contains(errs[0].Message, "strictly greater") {
		t.Errorf("expected Message to contain %q, got %q", "strictly greater", errs[0].Message)
	}

	awsOpts := fixtures["aws+t3.medium"]
	errs = ValidateDataDiskUpsize("aws", 100, 200, &awsOpts, "gp3")
	if len(errs) != 0 {
		t.Errorf("expected empty errs, got %v", errs)
	}

	// Capability helpers
	if SupportsZoneBasedDiskControl("kt") {
		t.Errorf("expected SupportsZoneBasedDiskControl(kt) to be false")
	}
	if !SupportsZoneBasedDiskControl("aws") {
		t.Errorf("expected SupportsZoneBasedDiskControl(aws) to be true")
	}
	if SupportsDataDiskUpsize("ktvpc") {
		t.Errorf("expected SupportsDataDiskUpsize(ktvpc) to be false")
	}
	if SupportsDataDiskUpsize("ncp") {
		t.Errorf("expected SupportsDataDiskUpsize(ncp) to be false")
	}
	if !SupportsDataDiskUpsize("gcp") {
		t.Errorf("expected SupportsDataDiskUpsize(gcp) to be true")
	}
	if !RequiresDetachBeforeTerminateVM("ncp") {
		t.Errorf("expected RequiresDetachBeforeTerminateVM(ncp) to be true")
	}
	if RequiresDetachBeforeTerminateVM("aws") {
		t.Errorf("expected RequiresDetachBeforeTerminateVM(aws) to be false")
	}
	if SupportsDataDiskAtStartVM("ncp") {
		t.Errorf("expected SupportsDataDiskAtStartVM(ncp) to be false")
	}
	if SupportsDataDiskAtStartVM("kt") {
		t.Errorf("expected SupportsDataDiskAtStartVM(kt) to be false")
	}
	if SupportsDataDiskAtStartVM("oracle") {
		t.Errorf("expected SupportsDataDiskAtStartVM(oracle) to be false")
	}
	if !SupportsDataDiskAtStartVM("aws") {
		t.Errorf("expected SupportsDataDiskAtStartVM(aws) to be true")
	}
}

func TestTumblebugDiskCatalog_CacheCoalescingAndNoErrorCache(t *testing.T) {
	var calls atomic.Int64
	var failNext atomic.Bool
	failNext.Store(true)

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		if failNext.Swap(false) {
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(`{"message":"transient failure"}`))
			return
		}
		time.Sleep(25 * time.Millisecond)
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(diskFixtures()["aws+t3.medium"])
	}))
	defer srv.Close()

	cli := tbclient.NewClient(tbclient.ApiConfig{
		RestUrl:       srv.URL,
		Username:      "test",
		Password:      "test",
		HttpTransport: http.DefaultTransport,
	})
	restore := tbclient.SetClient(cli)
	defer restore()

	cat := NewTumblebugDiskCatalog(5 * time.Minute)
	ctx := context.Background()

	// 1. Failed response is NOT cached (Fail Fast).
	_, err := cat.GetSpecDiskOptions(ctx, "system", "aws+t3.medium", "", "")
	if err == nil {
		t.Fatalf("expected error, got nil")
	}
	if calls.Load() != int64(1) {
		t.Errorf("got calls %d, want 1", calls.Load())
	}

	// 2. Concurrent identical lookups coalesce into 1 HTTP request and populate TTL cache.
	var wg sync.WaitGroup
	for i := 0; i < 6; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			opts, getErr := cat.GetSpecDiskOptions(ctx, "system", "aws+t3.medium", "", "")
			if getErr != nil {
				t.Errorf("unexpected error: %v", getErr)
			}
			if opts.ProviderName != "aws" {
				t.Errorf("got ProviderName %q, want %q", opts.ProviderName, "aws")
			}
		}()
	}
	wg.Wait()
	if calls.Load() != int64(2) {
		t.Errorf("got calls %d, want 2", calls.Load())
	}

	// 3. Subsequent cached lookup hits memory without HTTP call.
	_, err = cat.GetSpecDiskOptions(ctx, "system", "aws+t3.medium", "", "")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if calls.Load() != int64(2) {
		t.Errorf("got calls %d, want 2", calls.Load())
	}
}

func TestSelectDiskTypeSkipsPhasedOutHDD(t *testing.T) {
	alibabaSupport := tbmodel.DiskCSPSupportInfo{
		Supported:           true,
		RootDiskSelectable:  true,
		DataDiskSelectable:  true,
		DefaultRootDiskType: "cloud_essd",
		DefaultDataDiskType: "cloud_essd",
		DiskTypes: []tbmodel.DiskTypeInfo{
			{
				DiskType: "cloud_essd", DisplayName: "Enhanced SSD (ESSD)", Available: true,
				DiskTypeRule: tbmodel.DiskTypeRule{
					RootDisk: true, DataDisk: true,
					DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 20, Max: 65536},
				},
			},
			{
				DiskType: "cloud_auto", DisplayName: "ESSD AutoPL", Available: true,
				DiskTypeRule: tbmodel.DiskTypeRule{
					RootDisk: true, DataDisk: true,
					DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 1, Max: 65536},
				},
			},
			{
				DiskType: "cloud_efficiency", DisplayName: "Ultra Disk", Description: "Previous-generation disk; being phased out in some regions", Available: true,
				DiskTypeRule: tbmodel.DiskTypeRule{
					RootDisk: true, DataDisk: true,
					DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 20, Max: 32768},
				},
			},
			{
				DiskType: "cloud_ssd", DisplayName: "Standard SSD", Description: "Previous-generation SSD; being phased out in some regions", Available: true,
				DiskTypeRule: tbmodel.DiskTypeRule{
					RootDisk: true, DataDisk: true,
					DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 20, Max: 32768},
				},
			},
			{
				DiskType: "cloud", DisplayName: "Basic Disk", Description: "Legacy basic disk; being phased out in some regions", Available: true,
				DiskTypeRule: tbmodel.DiskTypeRule{
					RootDisk: true, DataDisk: true,
					DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 5, Max: 2000},
				},
			},
		},
	}

	got, ok := SelectDiskType(alibabaSupport, RoleData, MediaClassHDD, 200)
	if !ok {
		t.Fatalf("expected SelectDiskType to return true")
	}
	if got.DiskType != "cloud_essd" {
		t.Errorf("got DiskType %q, want %q", got.DiskType, "cloud_essd")
	}

	activeCases := []struct {
		name     string
		support  tbmodel.DiskCSPSupportInfo
		sizeGB   int
		wantType string
	}{
		{
			name: "aws st1",
			support: tbmodel.DiskCSPSupportInfo{
				Supported: true, DataDiskSelectable: true, DefaultDataDiskType: "gp3",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{DiskType: "gp3", Available: true, DiskTypeRule: tbmodel.DiskTypeRule{DataDisk: true, DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 1, Max: 65536}}},
					{DiskType: "st1", DisplayName: "Throughput Optimized HDD (st1)", Available: true, DiskTypeRule: tbmodel.DiskTypeRule{DataDisk: true, DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 125, Max: 16384}}},
				},
			},
			sizeGB:   200,
			wantType: "st1",
		},
		{
			name: "azure Standard_LRS",
			support: tbmodel.DiskCSPSupportInfo{
				Supported: true, DataDiskSelectable: true, DefaultDataDiskType: "Premium_LRS",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{DiskType: "Premium_LRS", Available: true, DiskTypeRule: tbmodel.DiskTypeRule{DataDisk: true, DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 4, Max: 32767}}},
					{DiskType: "Standard_LRS", DisplayName: "Standard HDD", Available: true, DiskTypeRule: tbmodel.DiskTypeRule{DataDisk: true, DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 32, Max: 32767}}},
				},
			},
			sizeGB:   200,
			wantType: "Standard_LRS",
		},
		{
			name: "gcp pd-standard",
			support: tbmodel.DiskCSPSupportInfo{
				Supported: true, DataDiskSelectable: true, DefaultDataDiskType: "pd-balanced",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{DiskType: "pd-balanced", Available: true, DiskTypeRule: tbmodel.DiskTypeRule{DataDisk: true, DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 65536}}},
					{DiskType: "pd-standard", DisplayName: "Standard Persistent Disk (HDD)", Available: true, DiskTypeRule: tbmodel.DiskTypeRule{DataDisk: true, DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 65536}}},
				},
			},
			sizeGB:   200,
			wantType: "pd-standard",
		},
		{
			name: "nhn General HDD",
			support: tbmodel.DiskCSPSupportInfo{
				Supported: true, DataDiskSelectable: true, DefaultDataDiskType: "General SSD",
				DiskTypes: []tbmodel.DiskTypeInfo{
					{DiskType: "General SSD", Available: true, DiskTypeRule: tbmodel.DiskTypeRule{DataDisk: true, DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 2048}}},
					{DiskType: "General HDD", DisplayName: "General HDD", Available: true, DiskTypeRule: tbmodel.DiskTypeRule{DataDisk: true, DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 2048}}},
				},
			},
			sizeGB:   200,
			wantType: "General HDD",
		},
	}

	for _, tc := range activeCases {
		t.Run(tc.name, func(t *testing.T) {
			gotActive, okActive := SelectDiskType(tc.support, RoleData, MediaClassHDD, tc.sizeGB)
			if !okActive {
				t.Fatalf("expected SelectDiskType to return true")
			}
			if gotActive.DiskType != tc.wantType {
				t.Errorf("got DiskType %q, want %q", gotActive.DiskType, tc.wantType)
			}
		})
	}
}

func TestTencentAllSSDSpecSkipsCloudPremium(t *testing.T) {
	tencentSupport := tbmodel.DiskCSPSupportInfo{
		Supported:           true,
		RootDiskSelectable:  true,
		DataDiskSelectable:  true,
		DefaultRootDiskType: "CLOUD_PREMIUM",
		DefaultDataDiskType: "CLOUD_PREMIUM",
		DiskTypes: []tbmodel.DiskTypeInfo{
			{
				DiskType: "CLOUD_PREMIUM", DisplayName: "Premium Cloud Storage", Available: true,
				DiskTypeRule: tbmodel.DiskTypeRule{
					RootDisk: true, DataDisk: true,
					RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 50},
					DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 10, Max: 32000, Step: 10},
				},
			},
			{
				DiskType: "CLOUD_SSD", DisplayName: "SSD Cloud Storage", Available: true,
				DiskTypeRule: tbmodel.DiskTypeRule{
					RootDisk: true, DataDisk: true,
					RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 50},
					DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 20, Max: 32000, Step: 10},
				},
			},
			{
				DiskType: "CLOUD_HSSD", DisplayName: "Enhanced SSD", Available: true,
				DiskTypeRule: tbmodel.DiskTypeRule{
					RootDisk: true, DataDisk: true,
					RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 50},
					DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 20, Max: 32000, Step: 10},
				},
			},
			{
				DiskType: "CLOUD_BSSD", DisplayName: "Balanced SSD", Available: true,
				DiskTypeRule: tbmodel.DiskTypeRule{
					RootDisk: true, DataDisk: true,
					RootDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 50},
					DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 20, Max: 32000, Step: 10},
				},
			},
		},
	}

	sa5Norm := normalizeSpecDiskSupport("tencent", "SA5.MEDIUM4", tencentSupport)
	rootSA5, ok := SelectDiskType(sa5Norm, RoleRoot, MediaClassSSD, 50)
	if !ok {
		t.Fatalf("expected SelectDiskType to return true")
	}
	if rootSA5.DiskType != "CLOUD_BSSD" {
		t.Errorf("got DiskType %q, want %q", rootSA5.DiskType, "CLOUD_BSSD")
	}

	ssdSA5, ok := SelectDiskType(sa5Norm, RoleData, MediaClassSSD, 100)
	if !ok {
		t.Fatalf("expected SelectDiskType to return true")
	}
	if ssdSA5.DiskType != "CLOUD_BSSD" {
		t.Errorf("got DiskType %q, want %q", ssdSA5.DiskType, "CLOUD_BSSD")
	}

	hddSA5, ok := SelectDiskType(sa5Norm, RoleData, MediaClassHDD, 200)
	if !ok {
		t.Fatalf("expected SelectDiskType to return true")
	}
	if hddSA5.DiskType != "CLOUD_BSSD" {
		t.Errorf("got DiskType %q, want %q", hddSA5.DiskType, "CLOUD_BSSD")
	}

	s5Norm := normalizeSpecDiskSupport("tencent", "S5.MEDIUM4", tencentSupport)
	rootS5, ok := SelectDiskType(s5Norm, RoleRoot, MediaClassSSD, 50)
	if !ok {
		t.Fatalf("expected SelectDiskType to return true")
	}
	if rootS5.DiskType != "CLOUD_PREMIUM" {
		t.Errorf("got DiskType %q, want %q", rootS5.DiskType, "CLOUD_PREMIUM")
	}
}
