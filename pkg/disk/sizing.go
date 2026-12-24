/*
Copyright 2024 The Cloud-Barista Authors.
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

package disk

import (
	"context"
	"fmt"
	"slices"
	"strings"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
)

const (
	// GPUMinRootDiskSizeGB sets the baseline root disk floor for GPU driver and CUDA workloads.
	GPUMinRootDiskSizeGB = 100
	MediaClassSSD        = "SSD"
	MediaClassHDD        = "HDD"
)

// DiskRole distinguishes boot root disks from attached data volumes.
type DiskRole string

const (
	RoleRoot DiskRole = "root"
	RoleData DiskRole = "data"
)

// SizeAlignmentResult describes how a requested size was aligned to CSP constraints.
type SizeAlignmentResult struct {
	SizeGB        int
	Clamped       bool
	ClampedFromGB int
	RaisedFromGB  int
	Warning       string
}

// RootDiskResolution holds the resolved cloud root disk type, size, and warning notes.
type RootDiskResolution struct {
	DiskType   string
	DiskSizeGB int
	Clamped    bool
	Warning    string
	Selectable bool
	Supported  bool
}

// DataDiskResolution holds the resolved cloud data disk type, size, and warning notes.
type DataDiskResolution struct {
	Label      string
	DiskType   string
	DiskSizeGB int
	Clamped    bool
	Warning    string
	Selectable bool
	Supported  bool
}

// NormalizeMediaClass maps on-premise disk type labels into MediaClassSSD or MediaClassHDD.
func NormalizeMediaClass(rawType string) string {
	lower := strings.ToLower(strings.TrimSpace(rawType))
	switch {
	case strings.Contains(lower, "hdd"),
		strings.Contains(lower, "sata"),
		strings.Contains(lower, "magnetic"),
		lower == "standard",
		lower == "st1",
		lower == "sc1":
		return MediaClassHDD
	default:
		return MediaClassSSD
	}
}

// IsHDDDiskType reports whether a cloud disk type represents magnetic or HDD-tier storage.
func IsHDDDiskType(diskType, displayName string) bool {
	t := strings.ToLower(strings.TrimSpace(diskType))
	d := strings.ToLower(strings.TrimSpace(displayName))
	switch t {
	case "standard", "st1", "sc1",
		"standard_lrs", "standardhdd",
		"pd-standard",
		"cloud",
		"general hdd", "general_hdd",
		"hdd":
		return true
	}
	return strings.Contains(d, "(hdd)") || strings.Contains(d, "standard hdd") || strings.Contains(d, "cold hdd") || strings.Contains(d, "throughput optimized hdd") || strings.Contains(d, "magnetic")
}

// isPhasedOutDiskType reports legacy disk types being phased out (e.g., Alibaba "cloud").
func isPhasedOutDiskType(dt tbmodel.DiskTypeInfo) bool {
	return strings.EqualFold(strings.TrimSpace(dt.DiskType), "cloud") ||
		strings.Contains(strings.ToLower(dt.Description), "phased out")
}

// SelectDiskType chooses the best available disk type for a role and media class.
func SelectDiskType(support tbmodel.DiskCSPSupportInfo, role DiskRole, desiredMediaClass string, requestedSizeGB int) (tbmodel.DiskTypeInfo, bool) {
	if !support.Supported {
		return tbmodel.DiskTypeInfo{}, false
	}

	var candidates []tbmodel.DiskTypeInfo
	for _, dt := range support.DiskTypes {
		if !dt.Available {
			continue
		}
		if role == RoleRoot && dt.RootDisk {
			candidates = append(candidates, dt)
		} else if role == RoleData && dt.DataDisk {
			candidates = append(candidates, dt)
		}
	}
	if len(candidates) == 0 {
		return tbmodel.DiskTypeInfo{}, false
	}

	if role == RoleRoot {
		if !support.RootDiskSelectable {
			return tbmodel.DiskTypeInfo{}, false
		}
		return selectRootCandidate(support.DefaultRootDiskType, candidates), true
	}

	if !support.DataDiskSelectable {
		// Unselectable deployments (e.g. OpenStack) still accept DataDisks using DefaultDataDiskType.
		if def, ok := findByTypeName(candidates, support.DefaultDataDiskType); ok {
			return def, true
		}
		return candidates[0], true
	}

	if NormalizeMediaClass(desiredMediaClass) == MediaClassHDD {
		for _, c := range candidates {
			if IsHDDDiskType(c.DiskType, c.DisplayName) && !isPhasedOutDiskType(c) && fitsDataMin(c.DataDiskSizeGB, requestedSizeGB) {
				return c, true
			}
		}
	}

	return selectSSDCandidate(support.DefaultDataDiskType, candidates), true
}

func selectRootCandidate(defaultType string, candidates []tbmodel.DiskTypeInfo) tbmodel.DiskTypeInfo {
	var ssds []tbmodel.DiskTypeInfo
	for _, c := range candidates {
		if !IsHDDDiskType(c.DiskType, c.DisplayName) {
			ssds = append(ssds, c)
		}
	}
	if len(ssds) > 0 {
		if def, ok := findByTypeName(ssds, defaultType); ok {
			return def
		}
		return ssds[0]
	}
	if def, ok := findByTypeName(candidates, defaultType); ok {
		return def
	}
	return candidates[0]
}

func selectSSDCandidate(defaultType string, candidates []tbmodel.DiskTypeInfo) tbmodel.DiskTypeInfo {
	// Guard against AWS "standard" and GCP "pd-standard" HDD defaults when SSD is desired.
	if def, ok := findByTypeName(candidates, defaultType); ok && !IsHDDDiskType(def.DiskType, def.DisplayName) {
		return def
	}
	for _, c := range candidates {
		if !IsHDDDiskType(c.DiskType, c.DisplayName) {
			return c
		}
	}
	if def, ok := findByTypeName(candidates, defaultType); ok {
		return def
	}
	return candidates[0]
}

func fitsDataMin(c *tbmodel.DiskSizeConstraint, requestedSizeGB int) bool {
	if c == nil || c.Min <= 0 || requestedSizeGB <= 0 {
		return true
	}
	return requestedSizeGB >= c.Min
}

func findByTypeName(list []tbmodel.DiskTypeInfo, name string) (tbmodel.DiskTypeInfo, bool) {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" {
		return tbmodel.DiskTypeInfo{}, false
	}
	for _, item := range list {
		if strings.EqualFold(item.DiskType, trimmed) || (item.CBSpiderName != "" && strings.EqualFold(item.CBSpiderName, trimmed)) {
			return item, true
		}
	}
	return tbmodel.DiskTypeInfo{}, false
}

// AlignDiskSize aligns requestedGB to the disk size constraint (allowed list, min, max, step).
func AlignDiskSize(requestedGB int, constraint *tbmodel.DiskSizeConstraint, extraMinGB int) SizeAlignmentResult {
	effMin := extraMinGB
	if constraint != nil && constraint.Min > effMin {
		effMin = constraint.Min
	}

	target := requestedGB
	if target < effMin {
		target = effMin
	}

	if constraint == nil {
		res := SizeAlignmentResult{SizeGB: target}
		if requestedGB > 0 && target > requestedGB {
			res.RaisedFromGB = requestedGB
		}
		return res
	}

	if len(constraint.Allowed) > 0 {
		allowed := slices.Clone(constraint.Allowed)
		slices.Sort(allowed)
		for _, a := range allowed {
			if a >= target {
				res := SizeAlignmentResult{SizeGB: a}
				if requestedGB > 0 && a > requestedGB {
					res.RaisedFromGB = requestedGB
				}
				return res
			}
		}
		maxAllowed := allowed[len(allowed)-1]
		return SizeAlignmentResult{
			SizeGB:        maxAllowed,
			Clamped:       requestedGB > maxAllowed,
			ClampedFromGB: requestedGB,
			Warning:       fmt.Sprintf("disk size clamped from %d GB to CSP maximum allowed %d GB", requestedGB, maxAllowed),
		}
	}

	if constraint.Step > 1 && target > 0 {
		rem := target % constraint.Step
		if rem != 0 {
			target += constraint.Step - rem
		}
	}

	if constraint.Max > 0 && target > constraint.Max {
		clamped := constraint.Max
		if constraint.Step > 1 {
			clamped -= clamped % constraint.Step
		}
		return SizeAlignmentResult{
			SizeGB:        clamped,
			Clamped:       true,
			ClampedFromGB: requestedGB,
			Warning:       fmt.Sprintf("disk size clamped from %d GB to CSP maximum %d GB", requestedGB, clamped),
		}
	}

	res := SizeAlignmentResult{SizeGB: target}
	if requestedGB > 0 && target > requestedGB {
		res.RaisedFromGB = requestedGB
	}
	return res
}

// ResolveRootDisk determines the target root disk type and size from Tumblebug spec disk options.
func ResolveRootDisk(
	ctx context.Context,
	catalog DiskCatalogProvider,
	nsId, specId, imageId, osType string,
	sourceRootDisk onpremmodel.DiskProperty,
	isGPU bool,
) (RootDiskResolution, error) {
	if catalog == nil {
		return RootDiskResolution{}, fmt.Errorf("disk catalog provider must not be nil")
	}
	opts, err := catalog.GetSpecDiskOptions(ctx, nsId, specId, imageId, osType)
	if err != nil {
		return RootDiskResolution{}, err
	}
	if !opts.Supported || !opts.RootDiskSelectable {
		return RootDiskResolution{
			Selectable: opts.RootDiskSelectable,
			Supported:  opts.Supported,
		}, nil
	}

	normalizedSupport := normalizeSpecDiskSupport(opts.ProviderName, opts.CspSpecName, opts.DiskCSPSupportInfo)
	selected, ok := SelectDiskType(normalizedSupport, RoleRoot, MediaClassSSD, int(sourceRootDisk.TotalSize))
	if !ok {
		return RootDiskResolution{}, fmt.Errorf("no root-capable disk type available for spec '%s' (provider: %s)", opts.SpecId, opts.ProviderName)
	}

	effectiveOS := osType
	if effectiveOS == "" {
		effectiveOS = strings.TrimSpace(opts.ImageOSPlatform + " " + opts.ImageOSType)
	}
	constraint := effectiveRootConstraint(selected, effectiveOS)

	extraMin := opts.ImageMinRootDiskSizeGB
	if isGPU && extraMin < GPUMinRootDiskSizeGB {
		extraMin = GPUMinRootDiskSizeGB
	}

	requestedGB := int(sourceRootDisk.TotalSize)
	if requestedGB <= 0 && extraMin <= 0 {
		// Leave size unset so the CSP uses the boot image default instead of constraint.Min (e.g., 1 GB on AWS).
		return RootDiskResolution{
			DiskType:   selected.DiskType,
			DiskSizeGB: 0,
			Selectable: true,
			Supported:  true,
		}, nil
	}

	aligned := AlignDiskSize(requestedGB, constraint, extraMin)
	return RootDiskResolution{
		DiskType:   selected.DiskType,
		DiskSizeGB: aligned.SizeGB,
		Clamped:    aligned.Clamped,
		Warning:    aligned.Warning,
		Selectable: true,
		Supported:  true,
	}, nil
}

// ResolveDataDisks resolves each on-premise data disk into target cloud disk types and aligned sizes.
func ResolveDataDisks(
	ctx context.Context,
	catalog DiskCatalogProvider,
	nsId, specId, osType string,
	sourceDataDisks []onpremmodel.DiskProperty,
) ([]DataDiskResolution, error) {
	if len(sourceDataDisks) == 0 {
		return nil, nil
	}
	if catalog == nil {
		return nil, fmt.Errorf("disk catalog provider must not be nil")
	}
	opts, err := catalog.GetSpecDiskOptions(ctx, nsId, specId, "", osType)
	if err != nil {
		return nil, err
	}

	normalizedSupport := normalizeSpecDiskSupport(opts.ProviderName, opts.CspSpecName, opts.DiskCSPSupportInfo)
	results := make([]DataDiskResolution, 0, len(sourceDataDisks))
	for _, src := range sourceDataDisks {
		if !opts.Supported {
			results = append(results, DataDiskResolution{
				Label:      src.Label,
				DiskType:   "default",
				DiskSizeGB: int(src.TotalSize),
				Selectable: false,
				Supported:  false,
			})
			continue
		}

		reqGB := int(src.TotalSize)
		selected, ok := SelectDiskType(normalizedSupport, RoleData, src.Type, reqGB)
		if !ok {
			return nil, fmt.Errorf("no data-capable disk type available for spec '%s' (provider: %s)", opts.SpecId, opts.ProviderName)
		}

		aligned := AlignDiskSize(reqGB, selected.DataDiskSizeGB, 0)
		results = append(results, DataDiskResolution{
			Label:      src.Label,
			DiskType:   selected.DiskType,
			DiskSizeGB: aligned.SizeGB,
			Clamped:    aligned.Clamped,
			Warning:    aligned.Warning,
			Selectable: opts.DataDiskSelectable,
			Supported:  true,
		})
	}
	return results, nil
}

func isTencentAllSSDSpec(cspSpecName string) bool {
	upper := strings.ToUpper(strings.TrimSpace(cspSpecName))
	for _, prefix := range []string{"SA4.", "SA5.", "S7.", "S8.", "C7.", "M7."} {
		if strings.HasPrefix(upper, prefix) {
			return true
		}
	}
	return false
}

// normalizeSpecDiskSupport removes legacy hybrid/SSD CBS types for Tencent all-SSD families.
func normalizeSpecDiskSupport(providerName, cspSpecName string, support tbmodel.DiskCSPSupportInfo) tbmodel.DiskCSPSupportInfo {
	if normalizeProvider(providerName) != "tencent" || !isTencentAllSSDSpec(cspSpecName) {
		return support
	}

	filtered := make([]tbmodel.DiskTypeInfo, 0, len(support.DiskTypes))
	hasBSSD := false
	for _, dt := range support.DiskTypes {
		if strings.EqualFold(dt.DiskType, "CLOUD_PREMIUM") || strings.EqualFold(dt.DiskType, "CLOUD_SSD") {
			continue
		}
		if strings.EqualFold(dt.DiskType, "CLOUD_BSSD") {
			hasBSSD = true
		}
		filtered = append(filtered, dt)
	}
	out := support
	out.DiskTypes = filtered
	if hasBSSD {
		if strings.EqualFold(out.DefaultRootDiskType, "CLOUD_PREMIUM") || strings.EqualFold(out.DefaultRootDiskType, "CLOUD_SSD") {
			out.DefaultRootDiskType = "CLOUD_BSSD"
		}
		if strings.EqualFold(out.DefaultDataDiskType, "CLOUD_PREMIUM") || strings.EqualFold(out.DefaultDataDiskType, "CLOUD_SSD") {
			out.DefaultDataDiskType = "CLOUD_BSSD"
		}
	}
	return out
}

func effectiveRootConstraint(dt tbmodel.DiskTypeInfo, osType string) *tbmodel.DiskSizeConstraint {
	if len(dt.ByOS) > 0 && strings.TrimSpace(osType) != "" {
		osLower := strings.ToLower(osType)
		for family, override := range dt.ByOS {
			if strings.Contains(osLower, strings.ToLower(family)) {
				c := override
				return &c
			}
		}
	}
	return dt.RootDiskSizeGB
}
