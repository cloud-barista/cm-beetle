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

package validation

import (
	"fmt"
	"net"
	"strings"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	"github.com/cloud-barista/cm-beetle/pkg/core/recommendation"
)

type parsedSubnetEntry struct {
	index int
	cidr  string
	net   *net.IPNet
}

// validateVNetCidrs validates VNet and subnet CIDRs against syntax, containment, overlap, and CSP constraints.
func validateVNetCidrs(cspName string, vnet cloudmodel.VNetReq) []ValidationIssue {
	var issues []ValidationIssue

	vnetCidr := strings.TrimSpace(vnet.CidrBlock)
	if vnetCidr == "" {
		return []ValidationIssue{requiredFieldIssue("targetVNet.cidrBlock", "target VNet CIDR block is required")}
	}

	_, vNetNet, err := net.ParseCIDR(vnetCidr)
	if err != nil {
		return []ValidationIssue{{
			Code:     CodeInvalidCidrBlock,
			Severity: SeverityError,
			Path:     "targetVNet.cidrBlock",
			Message:  fmt.Sprintf("invalid VNet CIDR block %q: %s", vnetCidr, err.Error()),
		}}
	}
	vNetPrefix, _ := vNetNet.Mask.Size()

	cspCfg, hasCspCfg := recommendation.GetCspNetworkConfig(cspName)
	if hasCspCfg {
		if len(cspCfg.AvailableCidrBlocks) > 0 && !isCidrInAvailableBlocks(vNetNet, cspCfg.AvailableCidrBlocks) {
			issues = append(issues, ValidationIssue{
				Code:     CodeInvalidCidrBlock,
				Severity: SeverityError,
				Path:     "targetVNet.cidrBlock",
				Message:  fmt.Sprintf("VNet CIDR %q is outside permitted address blocks for CSP %q", vnetCidr, cspName),
			})
		}

		if cspCfg.VNet != nil {
			vMin := cspCfg.VNet.PrefixLength.Min
			vMax := cspCfg.VNet.PrefixLength.Max
			if (vMin > 0 && vNetPrefix < vMin) || (vMax > 0 && vNetPrefix > vMax) {
				issues = append(issues, ValidationIssue{
					Code:     CodeInvalidCidrBlock,
					Severity: SeverityError,
					Path:     "targetVNet.cidrBlock",
					Message:  fmt.Sprintf("VNet CIDR %q (prefix /%d) is outside CSP %q allowed range [/%d, /%d]", vnetCidr, vNetPrefix, cspName, vMin, vMax),
				})
			}
		}

		if overlap, desc := findReservedCidrOverlap(vNetNet, cspCfg.ReservedCidrBlocks); overlap != "" {
			issues = append(issues, ValidationIssue{
				Code:     CodeReservedCidrOverlap,
				Severity: SeverityWarning,
				Path:     "targetVNet.cidrBlock",
				Message:  fmt.Sprintf("VNet CIDR %q overlaps with CSP %q reserved range %s (%s)", vnetCidr, cspName, overlap, desc),
			})
		}
	}

	parsedSubnets := make([]parsedSubnetEntry, 0, len(vnet.SubnetInfoList))
	for i, sub := range vnet.SubnetInfoList {
		subPath := fmt.Sprintf("targetVNet.subnetInfoList[%d].ipv4_CIDR", i)
		subCidr := strings.TrimSpace(sub.IPv4_CIDR)
		if subCidr == "" {
			issues = append(issues, requiredFieldIssue(subPath, fmt.Sprintf("subnet[%d] IPv4 CIDR is required", i)))
			continue
		}

		_, subNet, err := net.ParseCIDR(subCidr)
		if err != nil {
			issues = append(issues, ValidationIssue{
				Code:     CodeInvalidCidrBlock,
				Severity: SeverityError,
				Path:     subPath,
				Message:  fmt.Sprintf("invalid subnet CIDR block %q: %s", subCidr, err.Error()),
			})
			continue
		}
		subPrefix, _ := subNet.Mask.Size()

		// Mirror CB-Tumblebug IsAvailableForUseInCSP strict containment (vNetPrefix < subPrefix)
		if !vNetNet.Contains(subNet.IP) || vNetPrefix >= subPrefix {
			issues = append(issues, ValidationIssue{
				Code:     CodeInvalidCidrBlock,
				Severity: SeverityError,
				Path:     subPath,
				Message:  fmt.Sprintf("subnet CIDR %q is not strictly contained within VNet CIDR %q", subCidr, vnetCidr),
			})
		}

		if hasCspCfg && cspCfg.Subnet != nil {
			sMin := cspCfg.Subnet.PrefixLength.Min
			sMax := cspCfg.Subnet.PrefixLength.Max
			if (sMin > 0 && subPrefix < sMin) || (sMax > 0 && subPrefix > sMax) {
				issues = append(issues, ValidationIssue{
					Code:     CodeInvalidCidrBlock,
					Severity: SeverityError,
					Path:     subPath,
					Message:  fmt.Sprintf("subnet CIDR %q (prefix /%d) is outside CSP %q allowed range [/%d, /%d]", subCidr, subPrefix, cspName, sMin, sMax),
				})
			}
		}

		if hasCspCfg {
			if overlap, desc := findReservedCidrOverlap(subNet, cspCfg.ReservedCidrBlocks); overlap != "" {
				issues = append(issues, ValidationIssue{
					Code:     CodeReservedCidrOverlap,
					Severity: SeverityWarning,
					Path:     subPath,
					Message:  fmt.Sprintf("subnet CIDR %q overlaps with CSP %q reserved range %s (%s)", subCidr, cspName, overlap, desc),
				})
			}
		}

		for _, prev := range parsedSubnets {
			if subNet.Contains(prev.net.IP) || prev.net.Contains(subNet.IP) {
				issues = append(issues, ValidationIssue{
					Code:     CodeInvalidCidrBlock,
					Severity: SeverityError,
					Path:     subPath,
					Message:  fmt.Sprintf("subnet CIDR %q overlaps with subnet[%d] CIDR %q", subCidr, prev.index, prev.cidr),
				})
				break
			}
		}

		parsedSubnets = append(parsedSubnets, parsedSubnetEntry{index: i, cidr: subCidr, net: subNet})
	}

	return issues
}

// isCidrInAvailableBlocks reports whether targetNet fits inside at least one permitted CIDR block.
func isCidrInAvailableBlocks(targetNet *net.IPNet, blocks []recommendation.CidrBlockConfig) bool {
	targetPrefix, _ := targetNet.Mask.Size()
	for _, block := range blocks {
		_, availNet, err := net.ParseCIDR(block.CidrBlock)
		if err != nil {
			continue
		}
		availPrefix, _ := availNet.Mask.Size()
		if availNet.Contains(targetNet.IP) && availPrefix <= targetPrefix {
			return true
		}
	}
	return false
}

// findReservedCidrOverlap returns the first reserved CIDR block overlapping checkNet, if any.
func findReservedCidrOverlap(checkNet *net.IPNet, reserved []recommendation.CidrBlockConfig) (string, string) {
	for _, res := range reserved {
		_, resNet, err := net.ParseCIDR(res.CidrBlock)
		if err != nil {
			continue
		}
		if checkNet.Contains(resNet.IP) || resNet.Contains(checkNet.IP) {
			return res.CidrBlock, res.Description
		}
	}
	return "", ""
}
