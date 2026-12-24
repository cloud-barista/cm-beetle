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
	"fmt"
	"slices"
	"strings"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
)

const (
	ErrCodeInvalidRootDiskType = "INVALID_ROOT_DISK_TYPE"
	ErrCodeInvalidRootDiskSize = "INVALID_ROOT_DISK_SIZE"
	ErrCodeInvalidDataDiskType = "INVALID_DATA_DISK_TYPE"
	ErrCodeInvalidDataDiskSize = "INVALID_DATA_DISK_SIZE"
)

// DiskValidationError represents a single root or data disk rule violation.
type DiskValidationError struct {
	Code     string
	Field    string
	Message  string
	Severity string
}

// ValidateRootDiskSpec validates rootDiskType and rootDiskSize against Tumblebug spec disk options.
func ValidateRootDiskSpec(opts tbmodel.SpecDiskOptionsResponse, diskType string, diskSize int) []DiskValidationError {
	if !opts.Supported {
		return nil
	}

	var errs []DiskValidationError
	trimmedType := strings.TrimSpace(diskType)
	var matchedType *tbmodel.DiskTypeInfo

	if trimmedType != "" && !strings.EqualFold(trimmedType, "default") {
		info, found, available, rootCapable, reason := lookupDiskType(opts.DiskTypes, trimmedType, RoleRoot)
		if !found {
			errs = append(errs, DiskValidationError{
				Code:     ErrCodeInvalidRootDiskType,
				Field:    "rootDiskType",
				Severity: "error",
				Message:  fmt.Sprintf("unsupported rootDiskType '%s' for spec '%s' (provider: %s)", trimmedType, opts.SpecId, opts.ProviderName),
			})
		} else if !rootCapable {
			errs = append(errs, DiskValidationError{
				Code:     ErrCodeInvalidRootDiskType,
				Field:    "rootDiskType",
				Severity: "error",
				Message:  fmt.Sprintf("disk type '%s' cannot be used as root disk on provider '%s'", trimmedType, opts.ProviderName),
			})
		} else if !available {
			msg := fmt.Sprintf("rootDiskType '%s' is not available for spec '%s'", trimmedType, opts.SpecId)
			if reason != "" {
				msg = fmt.Sprintf("%s (%s)", msg, reason)
			}
			errs = append(errs, DiskValidationError{
				Code:     ErrCodeInvalidRootDiskType,
				Field:    "rootDiskType",
				Severity: "error",
				Message:  msg,
			})
		} else {
			matchedType = &info
		}
	}

	if diskSize <= 0 {
		return errs
	}

	if !opts.RootDiskSelectable && len(opts.DiskTypes) == 0 {
		return errs
	}

	if matchedType == nil {
		effectiveName := opts.DefaultRootDiskType
		if info, found, available, rootCapable, _ := lookupDiskType(opts.DiskTypes, effectiveName, RoleRoot); found && available && rootCapable {
			matchedType = &info
		} else {
			for i := range opts.DiskTypes {
				dt := opts.DiskTypes[i]
				if dt.Available && dt.RootDisk {
					matchedType = &dt
					break
				}
			}
		}
	}

	if matchedType == nil {
		return errs
	}

	osHint := strings.TrimSpace(opts.ImageOSPlatform + " " + opts.ImageOSType)
	constraint := effectiveRootConstraint(*matchedType, osHint)
	if msg := validateSizeAgainstConstraint(diskSize, constraint, opts.ImageMinRootDiskSizeGB); msg != "" {
		errs = append(errs, DiskValidationError{
			Code:     ErrCodeInvalidRootDiskSize,
			Field:    "rootDiskSize",
			Severity: "error",
			Message:  fmt.Sprintf("invalid rootDiskSize %d GB for type '%s' on spec '%s': %s", diskSize, matchedType.DiskType, opts.SpecId, msg),
		})
	}

	return errs
}

// ValidateDataDiskSpec validates a data disk's type and size against Tumblebug spec disk options.
func ValidateDataDiskSpec(opts tbmodel.SpecDiskOptionsResponse, diskType string, diskSize int) []DiskValidationError {
	var errs []DiskValidationError

	if diskSize <= 0 {
		errs = append(errs, DiskValidationError{
			Code:     ErrCodeInvalidDataDiskSize,
			Field:    "diskSize",
			Severity: "error",
			Message:  fmt.Sprintf("data disk size must be greater than 0 GB (got %d)", diskSize),
		})
	}

	if !opts.Supported {
		return errs
	}

	trimmedType := strings.TrimSpace(diskType)
	var matchedType *tbmodel.DiskTypeInfo

	if trimmedType != "" && !strings.EqualFold(trimmedType, "default") {
		info, found, available, dataCapable, reason := lookupDiskType(opts.DiskTypes, trimmedType, RoleData)
		if !found {
			errs = append(errs, DiskValidationError{
				Code:     ErrCodeInvalidDataDiskType,
				Field:    "diskType",
				Severity: "error",
				Message:  fmt.Sprintf("unsupported data diskType '%s' for spec '%s' (provider: %s)", trimmedType, opts.SpecId, opts.ProviderName),
			})
		} else if !dataCapable {
			errs = append(errs, DiskValidationError{
				Code:     ErrCodeInvalidDataDiskType,
				Field:    "diskType",
				Severity: "error",
				Message:  fmt.Sprintf("disk type '%s' cannot be used as a data disk on provider '%s'", trimmedType, opts.ProviderName),
			})
		} else if !available {
			msg := fmt.Sprintf("data diskType '%s' is not available for spec '%s'", trimmedType, opts.SpecId)
			if reason != "" {
				msg = fmt.Sprintf("%s (%s)", msg, reason)
			}
			errs = append(errs, DiskValidationError{
				Code:     ErrCodeInvalidDataDiskType,
				Field:    "diskType",
				Severity: "error",
				Message:  msg,
			})
		} else {
			matchedType = &info
		}
	}

	if diskSize <= 0 {
		return errs
	}

	if matchedType == nil {
		if info, found, available, dataCapable, _ := lookupDiskType(opts.DiskTypes, opts.DefaultDataDiskType, RoleData); found && available && dataCapable {
			matchedType = &info
		} else {
			for i := range opts.DiskTypes {
				dt := opts.DiskTypes[i]
				if dt.Available && dt.DataDisk {
					matchedType = &dt
					break
				}
			}
		}
	}

	if matchedType == nil {
		return errs
	}

	if msg := validateSizeAgainstConstraint(diskSize, matchedType.DataDiskSizeGB, 0); msg != "" {
		errs = append(errs, DiskValidationError{
			Code:     ErrCodeInvalidDataDiskSize,
			Field:    "diskSize",
			Severity: "error",
			Message:  fmt.Sprintf("invalid data diskSize %d GB for type '%s': %s", diskSize, matchedType.DiskType, msg),
		})
	}

	return errs
}

// ValidateDataDiskUpsize validates CSP upsize capability, strict growth, and max/step constraints.
func ValidateDataDiskUpsize(providerName string, currentSize, targetSize int, opts *tbmodel.SpecDiskOptionsResponse, diskType string) []DiskValidationError {
	var errs []DiskValidationError

	if !SupportsDataDiskUpsize(providerName) {
		errs = append(errs, DiskValidationError{
			Code:     ErrCodeInvalidDataDiskSize,
			Field:    "diskSize",
			Severity: "error",
			Message:  fmt.Sprintf("provider '%s' does not support data disk resize/upsize", providerName),
		})
		return errs
	}

	if targetSize <= currentSize {
		errs = append(errs, DiskValidationError{
			Code:     ErrCodeInvalidDataDiskSize,
			Field:    "diskSize",
			Severity: "error",
			Message:  fmt.Sprintf("target diskSize (%d GB) must be strictly greater than current size (%d GB)", targetSize, currentSize),
		})
		return errs
	}

	if opts == nil || !opts.Supported {
		return errs
	}

	trimmedType := strings.TrimSpace(diskType)
	if trimmedType == "" || strings.EqualFold(trimmedType, "default") {
		trimmedType = opts.DefaultDataDiskType
	}
	info, found, available, dataCapable, _ := lookupDiskType(opts.DiskTypes, trimmedType, RoleData)
	if !found || !available || !dataCapable {
		return errs
	}

	if msg := validateSizeAgainstConstraint(targetSize, info.DataDiskSizeGB, 0); msg != "" {
		errs = append(errs, DiskValidationError{
			Code:     ErrCodeInvalidDataDiskSize,
			Field:    "diskSize",
			Severity: "error",
			Message:  fmt.Sprintf("invalid upsize target %d GB for type '%s': %s", targetSize, info.DiskType, msg),
		})
	}

	return errs
}

func lookupDiskType(types []tbmodel.DiskTypeInfo, name string, role DiskRole) (info tbmodel.DiskTypeInfo, found, available, roleCapable bool, reason string) {
	for _, dt := range types {
		if strings.EqualFold(dt.DiskType, name) || (dt.CBSpiderName != "" && strings.EqualFold(dt.CBSpiderName, name)) {
			capable := dt.RootDisk
			if role == RoleData {
				capable = dt.DataDisk
			}
			return dt, true, dt.Available, capable, dt.UnavailableReason
		}
	}
	return tbmodel.DiskTypeInfo{}, false, false, false, ""
}

func validateSizeAgainstConstraint(sizeGB int, constraint *tbmodel.DiskSizeConstraint, extraMinGB int) string {
	if constraint == nil {
		if extraMinGB > 0 && sizeGB < extraMinGB {
			return fmt.Sprintf("must be >= image minimum %d GB", extraMinGB)
		}
		return ""
	}

	if len(constraint.Allowed) > 0 {
		allowed := slices.Clone(constraint.Allowed)
		slices.Sort(allowed)
		if !slices.Contains(allowed, sizeGB) {
			return fmt.Sprintf("must be one of allowed discrete sizes %v", allowed)
		}
		if extraMinGB > 0 && sizeGB < extraMinGB {
			return fmt.Sprintf("must be >= image minimum %d GB", extraMinGB)
		}
		return ""
	}

	effMin := constraint.Min
	if extraMinGB > effMin {
		effMin = extraMinGB
	}
	if effMin > 0 && sizeGB < effMin {
		return fmt.Sprintf("must be >= %d GB", effMin)
	}
	if constraint.Max > 0 && sizeGB > constraint.Max {
		return fmt.Sprintf("exceeds maximum %d GB", constraint.Max)
	}
	if constraint.Step > 1 && sizeGB%constraint.Step != 0 {
		return fmt.Sprintf("must be a multiple of %d GB", constraint.Step)
	}
	return ""
}
