package main

import (
	"testing"
	"time"

	"github.com/cloud-barista/cm-beetle/pkg/core/common"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestClassifyFailure_AllFiveSubsystems(t *testing.T) {
	now := time.Now().UTC()

	// 1. cm-beetle (no SubRequests, internal error)
	a1 := ClassifyFailure(CaseExecutionResult{
		CaseID: "c1", CSP: "aws", Region: "ap-northeast-2", Status: "fail",
		HTTPStatus: 500, Endpoint: "/beetle/recommendation/infra",
		ErrorMessage: "nil pointer in candidate ranker", ExecutedAt: now,
	})
	assert.Equal(t, SubsystemBeetle, a1.Subsystem)
	assert.Equal(t, CategoryCodeBug, a1.Category)

	// 2. cb-tumblebug (failing non-spider TB SubRequest or TB 404)
	a2 := ClassifyFailure(CaseExecutionResult{
		CaseID: "c2", CSP: "aws", Region: "ap-northeast-2", Status: "fail",
		HTTPStatus: 500, Endpoint: "/beetle/migration/ns/mig01/infra",
		SubRequests: []common.SubRequest{
			{Seq: 1, Method: "GET", TargetPath: "/tumblebug/ns/mig01/infra/i1", Status: "Error", StatusCode: 404, ErrorMessage: "404 page not found"},
		},
		ExecutedAt: now,
	})
	assert.Equal(t, SubsystemTumblebug, a2.Subsystem)

	// 3. cb-spider (/spider/ path error)
	a3 := ClassifyFailure(CaseExecutionResult{
		CaseID: "c3", CSP: "tencent", Region: "ap-seoul", Status: "fail",
		HTTPStatus: 500, Endpoint: "/beetle/migration/ns/mig01/infra",
		SubRequests: []common.SubRequest{
			{Seq: 2, Method: "POST", TargetPath: "/tumblebug/spider/vm", Status: "Error", StatusCode: 500, ErrorMessage: "cb-spider driver failed"},
		},
		ExecutedAt: now,
	})
	assert.Equal(t, SubsystemSpider, a3.Subsystem)

	// 4. csp-constraint
	a4 := ClassifyFailure(CaseExecutionResult{
		CaseID: "c4", CSP: "azure", Region: "koreasouth", Status: "fail",
		HTTPStatus: 500, Endpoint: "/beetle/migration/ns/mig01/infra/disk/upsize",
		SubRequests: []common.SubRequest{
			{Seq: 1, Method: "PUT", TargetPath: "/tumblebug/ns/mig01/disk", Status: "Error", StatusCode: 400, ErrorMessage: "disk must be unattached to resize"},
		},
		ExecutedAt: now,
	})
	assert.Equal(t, SubsystemCSPConstraint, a4.Subsystem)
	assert.Equal(t, CategoryCSPPolicy, a4.Category)

	// 5. env-transient (429 / circuit breaker)
	a5 := ClassifyFailure(CaseExecutionResult{
		CaseID: "c5", CSP: "gcp", Region: "asia-northeast3", Status: "fail",
		HTTPStatus: 503, Endpoint: "/beetle/recommendation/infra",
		SubRequests: []common.SubRequest{
			{Seq: 1, Method: "GET", TargetPath: "/tumblebug/spec", Status: "Error", StatusCode: 429, ErrorMessage: "circuit breaker open"},
		},
		ExecutedAt: now,
	})
	assert.Equal(t, SubsystemEnvTransient, a5.Subsystem)
	assert.Equal(t, CategoryQuotaRateLimit, a5.Category)
}

func TestDeduplicateIssues_NormalizesDynamicTokens(t *testing.T) {
	now := time.Now().UTC()
	results := []CaseExecutionResult{
		{
			CaseID: "case-001", CSP: "aws", Region: "ap-northeast-2", Status: "fail",
			HTTPStatus: 500, Endpoint: "/beetle/migration/ns/mig01/infra",
			ErrorMessage:  "failed for id 'vm-1111' from 203.0.113.10 at 2026-12-09T10:00:00Z",
			ReplayCommand: "go run ./cmd/test-cli/varifier -replay run-1/case-001",
			ExecutedAt:    now,
		},
		{
			CaseID: "case-002", CSP: "gcp", Region: "asia-northeast3", Status: "fail",
			HTTPStatus: 500, Endpoint: "/beetle/migration/ns/mig01/infra",
			ErrorMessage:  "failed for id 'vm-9999' from 198.51.100.44 at 2026-12-09T10:05:00Z",
			ReplayCommand: "go run ./cmd/test-cli/varifier -replay run-1/case-002",
			ExecutedAt:    now.Add(5 * time.Minute),
		},
	}

	issues := DeduplicateIssues("run-1", "v0.6.7", results)
	require.Len(t, issues, 1)
	assert.Equal(t, 2, issues[0].Occurrences)
	assert.Equal(t, []string{"aws", "gcp"}, issues[0].AffectedCSPs)
	assert.Contains(t, issues[0].Markdown, "## 5W1H Summary")
	assert.Contains(t, issues[0].Markdown, "`aws/ap-northeast-2`")
	assert.NotContains(t, issues[0].Markdown, "`gcp/asia-northeast3`")
	assert.Contains(t, issues[0].Markdown, "case-001")
	assert.Contains(t, issues[0].Markdown, "case-002")
	assert.NotContains(t, issues[0].Markdown, "203.0.113.10")
	assert.NotContains(t, issues[0].Markdown, "198.51.100.44")
	assert.NotContains(t, issues[0].Markdown, "gh issue create")
}

func TestClassifyFailure_OrphanLeakAndPrecisionNormalization(t *testing.T) {
	now := time.Now().UTC()

	orphanAttr := ClassifyFailure(CaseExecutionResult{
		CaseID: "c-orphan", CSP: "aws", Region: "ap-northeast-2", Status: "fail",
		HTTPStatus: 200, Endpoint: "/beetle/migration/ns/mig01/infra",
		OrphanCount: 2, OrphanIDs: []string{"vr1a2b001-vnet", "vr1a2b001-sg"},
		ExecutedAt: now,
	})
	assert.Equal(t, CategoryOrphanLeak, orphanAttr.Category)
	assert.Contains(t, orphanAttr.NormalizedCore, "orphan resources leaked (2)")

	a1 := ClassifyFailure(CaseExecutionResult{
		CaseID: "c-norm-1", CSP: "aws", Region: "ap-northeast-2", Status: "fail",
		HTTPStatus: 500, Endpoint: "/beetle/migration/ns/mig01/infra",
		SubRequests: []common.SubRequest{
			{
				Seq: 1, Method: "POST", TargetPath: "/tumblebug/ns/mig01/vnet",
				Status: "Error", StatusCode: 400,
				ErrorMessage: `vnet "alpha-vnet" (varify001-vnet / vr1a2b001-vnet) id 12345678901234 failed`,
			},
		},
		ExecutedAt: now,
	})
	a2 := ClassifyFailure(CaseExecutionResult{
		CaseID: "c-norm-2", CSP: "azure", Region: "koreasouth", Status: "fail",
		HTTPStatus: 502, Endpoint: "/beetle/migration/ns/mig01/infra",
		SubRequests: []common.SubRequest{
			{
				Seq: 2, Method: "POST", TargetPath: "/tumblebug/ns/mig01/vnet",
				Status: "Error", StatusCode: 400,
				ErrorMessage: `vnet "beta-vnet" (varify002-vnet / vr9f8e002-vnet) id 98765432109876 failed`,
			},
		},
		ExecutedAt: now,
	})
	assert.Equal(t, a1.NormalizedCore, a2.NormalizedCore)
	assert.Equal(t, a1.Fingerprint, a2.Fingerprint)

	a3 := ClassifyFailure(CaseExecutionResult{
		CaseID: "c-norm-3", CSP: "azure", Region: "koreasouth", Status: "fail",
		HTTPStatus: 502, Endpoint: "/beetle/migration/ns/mig01/infra",
		SubRequests: []common.SubRequest{
			{
				Seq: 2, Method: "POST", TargetPath: "/tumblebug/ns/mig01/vnet",
				Status: "Error", StatusCode: 409,
				ErrorMessage: `vnet "beta-vnet" (varify002-vnet / vr9f8e002-vnet) id 98765432109876 failed`,
			},
		},
		ExecutedAt: now,
	})
	assert.NotEqual(t, a1.Fingerprint, a3.Fingerprint)
}
