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
	"context"
	"testing"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
)

func TestValidateVNetCidrs(t *testing.T) {
	tests := []struct {
		name         string
		csp          string
		vnet         cloudmodel.VNetReq
		wantValid    bool
		wantCode     string
		wantSeverity Severity
	}{
		{
			name: "valid ncp vnet and subnet",
			csp:  "ncp",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "10.0.0.0/21",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "10.0.1.0/24"}},
			},
			wantValid: true,
		},
		{
			name: "valid aws, azure, gcp, nhn vnet and subnet",
			csp:  "nhn",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "10.0.0.0/21",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "10.0.1.0/24"}},
			},
			wantValid: true,
		},
		{
			name: "issue 631: ncp equal /28 vnet and subnet rejected",
			csp:  "ncp",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "10.0.1.0/28",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "10.0.1.0/28"}},
			},
			wantValid:    false,
			wantCode:     CodeInvalidCidrBlock,
			wantSeverity: SeverityError,
		},
		{
			name: "issue 631: aws equal /28 vnet and subnet rejected",
			csp:  "aws",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "10.0.1.0/28",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "10.0.1.0/28"}},
			},
			wantValid:    false,
			wantCode:     CodeInvalidCidrBlock,
			wantSeverity: SeverityError,
		},
		{
			name: "empty vnet cidr",
			csp:  "ncp",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "10.0.1.0/24"}},
			},
			wantValid:    false,
			wantCode:     CodeRequiredFieldMissing,
			wantSeverity: SeverityError,
		},
		{
			name: "empty subnet cidr",
			csp:  "ncp",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "10.0.0.0/16",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: ""}},
			},
			wantValid:    false,
			wantCode:     CodeRequiredFieldMissing,
			wantSeverity: SeverityError,
		},
		{
			name: "invalid vnet cidr syntax",
			csp:  "ncp",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "not-a-cidr",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "10.0.1.0/24"}},
			},
			wantValid:    false,
			wantCode:     CodeInvalidCidrBlock,
			wantSeverity: SeverityError,
		},
		{
			name: "invalid subnet cidr syntax",
			csp:  "ncp",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "10.0.0.0/16",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "bad-subnet"}},
			},
			wantValid:    false,
			wantCode:     CodeInvalidCidrBlock,
			wantSeverity: SeverityError,
		},
		{
			name: "vnet outside ncp available blocks",
			csp:  "ncp",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "8.8.0.0/16",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "8.8.1.0/24"}},
			},
			wantValid:    false,
			wantCode:     CodeInvalidCidrBlock,
			wantSeverity: SeverityError,
		},
		{
			name: "vnet prefix too wide for ncp (/14 < /16)",
			csp:  "ncp",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "10.0.0.0/14",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "10.0.1.0/24"}},
			},
			wantValid:    false,
			wantCode:     CodeInvalidCidrBlock,
			wantSeverity: SeverityError,
		},
		{
			name: "vnet prefix too narrow for nhn (/26 > /24)",
			csp:  "nhn",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "10.0.1.0/26",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "10.0.1.0/28"}},
			},
			wantValid:    false,
			wantCode:     CodeInvalidCidrBlock,
			wantSeverity: SeverityError,
		},
		{
			name: "subnet prefix too narrow for ncp (/29 > /28)",
			csp:  "ncp",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "10.0.0.0/16",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "10.0.1.0/29"}},
			},
			wantValid:    false,
			wantCode:     CodeInvalidCidrBlock,
			wantSeverity: SeverityError,
		},
		{
			name: "subnet outside vnet range",
			csp:  "ncp",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "10.0.0.0/16",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "192.168.1.0/24"}},
			},
			wantValid:    false,
			wantCode:     CodeInvalidCidrBlock,
			wantSeverity: SeverityError,
		},
		{
			name: "overlapping subnets inside vnet",
			csp:  "ncp",
			vnet: cloudmodel.VNetReq{
				CidrBlock: "10.0.0.0/16",
				SubnetInfoList: []cloudmodel.SubnetReq{
					{Name: "s1", IPv4_CIDR: "10.0.1.0/24"},
					{Name: "s2", IPv4_CIDR: "10.0.1.0/25"},
				},
			},
			wantValid:    false,
			wantCode:     CodeInvalidCidrBlock,
			wantSeverity: SeverityError,
		},
		{
			name: "aws reserved cidr overlap produces non-blocking warning",
			csp:  "aws",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "172.17.0.0/16",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "172.17.1.0/24"}},
			},
			wantValid:    true,
			wantCode:     CodeReservedCidrOverlap,
			wantSeverity: SeverityWarning,
		},
		{
			name: "unknown csp enforces strict containment on valid cidr",
			csp:  "testcsp",
			vnet: cloudmodel.VNetReq{
				CidrBlock:      "10.0.1.0/28",
				SubnetInfoList: []cloudmodel.SubnetReq{{Name: "s1", IPv4_CIDR: "10.0.1.0/28"}},
			},
			wantValid:    false,
			wantCode:     CodeInvalidCidrBlock,
			wantSeverity: SeverityError,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			issues := validateVNetCidrs(tc.csp, tc.vnet)
			res := newResult(issues)
			if res.Valid != tc.wantValid {
				t.Fatalf("Valid = %v, want %v; issues = %+v", res.Valid, tc.wantValid, issues)
			}
			if tc.wantCode != "" {
				matched := false
				for _, issue := range issues {
					if issue.Code == tc.wantCode && (tc.wantSeverity == "" || issue.Severity == tc.wantSeverity) {
						matched = true
						break
					}
				}
				if !matched {
					t.Fatalf("expected issue code %q (severity %q), got %+v", tc.wantCode, tc.wantSeverity, issues)
				}
			}
		})
	}
}

func TestValidateTargetInfra_VNetCidrChecks(t *testing.T) {
	t.Run("fresh creation with equal /28 vnet and subnet fails validation", func(t *testing.T) {
		target := baseTarget()
		target.TargetCloud.Csp = "ncp"
		target.TargetVNet.CidrBlock = "10.0.1.0/28"
		target.TargetVNet.SubnetInfoList[0].IPv4_CIDR = "10.0.1.0/28"

		res := ValidateTargetInfra(context.Background(), testNsId, target, false)
		if res.Valid {
			t.Fatalf("expected invalid result for equal /28 vNet and subnet, got valid")
		}
		found := false
		for _, issue := range res.Issues {
			if issue.Code == CodeInvalidCidrBlock {
				found = true
				break
			}
		}
		if !found {
			t.Fatalf("expected %s issue, got %+v", CodeInvalidCidrBlock, res.Issues)
		}
	})

	t.Run("reuse existing vnet skips creation cidr check even when cidrBlock empty", func(t *testing.T) {
		target := baseTarget()
		withVNetName("vnet-exists")(target)
		withSshKeyName("sshkey-exists")(target)
		withSecurityGroupName("sg-exists")(target)
		target.TargetVNet.CidrBlock = ""

		res := ValidateTargetInfra(context.Background(), testNsId, target, true)
		if !res.Valid {
			t.Fatalf("expected valid result when reusing existing vnet, got issues: %+v", res.Issues)
		}
	})

	t.Run("reuse existing with missing vnet and equal /28 cidr fails validation", func(t *testing.T) {
		target := baseTarget()
		withVNetName("vnet-does-not-exist")(target)
		withSshKeyName("sshkey-exists")(target)
		withSecurityGroupName("sg-exists")(target)
		target.TargetCloud.Csp = "ncp"
		target.TargetVNet.CidrBlock = "10.0.1.0/28"
		target.TargetVNet.SubnetInfoList[0].IPv4_CIDR = "10.0.1.0/28"

		res := ValidateTargetInfra(context.Background(), testNsId, target, true)
		if res.Valid {
			t.Fatalf("expected invalid result for fallback vnet creation with equal /28 cidr, got valid")
		}
		found := false
		for _, issue := range res.Issues {
			if issue.Code == CodeInvalidCidrBlock {
				found = true
				break
			}
		}
		if !found {
			t.Fatalf("expected %s issue, got %+v", CodeInvalidCidrBlock, res.Issues)
		}
	})
}
