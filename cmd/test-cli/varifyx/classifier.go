package main

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"
)

// Subsystem attribution constants.
const (
	SubsystemBeetle        = "cm-beetle"
	SubsystemTumblebug     = "cb-tumblebug"
	SubsystemSpider        = "cb-spider"
	SubsystemCSPConstraint = "csp-constraint"
	SubsystemEnvTransient  = "env-transient"
)

// Issue category constants.
const (
	CategoryCodeBug        = "code-bug"
	CategoryCSPPolicy      = "csp-policy"
	CategoryQuotaRateLimit = "quota-or-rate-limit"
	CategoryTimeout        = "timeout"
	CategoryOrphanLeak     = "orphan-leak"
)

var (
	uuidNormRegex           = regexp.MustCompile(`[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}`)
	hexNormRegex            = regexp.MustCompile(`\b[0-9a-f]{12,}\b`)
	longNumIDNormRegex      = regexp.MustCompile(`\b\d{12,}\b`)
	varifyxResourceNormRegex = regexp.MustCompile(`\b(?:varifyx?(?:-[a-z0-9-]+|\d{3}[a-z0-9-]*)|vr[0-9a-f]{4}\d{3}(?:-[a-z0-9-]+)?)\b`)
	timestampNormRegex      = regexp.MustCompile(`\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?`)
	ipv4NormRegex           = regexp.MustCompile(`\b(?:\d{1,3}\.){3}\d{1,3}\b`)
	doubleQuotedNormRegex   = regexp.MustCompile(`"[^"]{1,64}"`)
	quotedNormRegex         = regexp.MustCompile(`'[^']{1,64}'`)
)

// CaseExecutionResult captures the outcome and SubRequest evidence of one diversity test case.
type CaseExecutionResult struct {
	CaseID        string              `json:"caseId"`
	RunID         string              `json:"runId"`
	CSP           string              `json:"csp"`
	Region        string              `json:"region"`
	Zone          string              `json:"zone,omitempty"`
	Axis          string              `json:"axis"`
	Pipeline      string              `json:"pipeline"`
	Status        string              `json:"status"`
	HTTPStatus       int                 `json:"httpStatus,omitempty"`
	Endpoint         string              `json:"endpoint,omitempty"`
	RequestID        string              `json:"requestId,omitempty"`
	InputArtifactID  string              `json:"inputArtifactId,omitempty"`
	OutputArtifactID string              `json:"outputArtifactId,omitempty"`
	ErrorMessage     string              `json:"errorMessage,omitempty"`
	ReplayCommand string              `json:"replayCommand"`
	DurationMs    int                 `json:"durationMs"`
	OrphanCount   int                 `json:"orphanCount"`
	OrphanIDs     []string            `json:"orphanIds,omitempty"`
	SubRequests   []common.SubRequest `json:"subRequests,omitempty"`
	ExecutedAt    time.Time           `json:"executedAt"`
}

// Attribution describes subsystem ownership and failure fingerprint for a failed case.
type Attribution struct {
	Subsystem      string `json:"subsystem"`
	Category       string `json:"category"`
	Confidence     string `json:"confidence"`
	Fingerprint    string `json:"fingerprint"`
	FailedTarget   string `json:"failedTarget,omitempty"`
	FailedSubSeq   uint64 `json:"failedSubSeq,omitempty"`
	NormalizedCore string `json:"normalizedCore"`
}

// IssueDraft represents a deduplicated 5W1H issue candidate merged across cases and CSPs.
type IssueDraft struct {
	Fingerprint  string    `json:"fingerprint"`
	Subsystem    string    `json:"subsystem"`
	Category     string    `json:"category"`
	Title        string    `json:"title"`
	Markdown     string    `json:"markdown"`
	AffectedCSPs []string  `json:"affectedCsps"`
	CaseIDs      []string  `json:"caseIds"`
	SampleReqID  string    `json:"sampleRequestId,omitempty"`
	SampleReplay string    `json:"sampleReplay,omitempty"`
	FailedTarget string    `json:"failedTarget,omitempty"`
	Occurrences  int       `json:"occurrences"`
	FirstSeenAt  time.Time `json:"firstSeenAt"`
	LastSeenAt   time.Time `json:"lastSeenAt"`
}

// ClassifyFailure inspects SubRequests, HTTP status, and error patterns to attribute subsystem ownership.
func ClassifyFailure(res CaseExecutionResult) Attribution {
	errLower := strings.ToLower(res.ErrorMessage)

	// 1. Find the earliest failing SubRequest as primary evidence.
	var failedSub *common.SubRequest
	for i := range res.SubRequests {
		sr := &res.SubRequests[i]
		if sr.Status == "Error" || sr.StatusCode >= 400 || sr.ErrorMessage != "" {
			failedSub = sr
			break
		}
	}

	subsystem := SubsystemBeetle
	category := CategoryCodeBug
	confidence := "medium"
	failedTarget := res.Endpoint
	var failedSeq uint64
	rawError := res.ErrorMessage

	if failedSub != nil {
		failedSeq = failedSub.Seq
		failedTarget = fmt.Sprintf("%s %s", failedSub.Method, failedSub.TargetPath)
		if failedSub.ErrorMessage != "" {
			rawError = failedSub.ErrorMessage
		}
		errLower = strings.ToLower(rawError)
		confidence = "high"

		switch {
		case isTransientError(errLower, failedSub.StatusCode):
			subsystem = SubsystemEnvTransient
			category = classifyTransientCategory(errLower, failedSub.StatusCode)
		case isCSPConstraintError(errLower):
			subsystem = SubsystemCSPConstraint
			category = CategoryCSPPolicy
		case isSpiderError(errLower, failedSub.TargetPath):
			subsystem = SubsystemSpider
			category = CategoryCodeBug
		default:
			subsystem = SubsystemTumblebug
			category = CategoryCodeBug
		}
	} else {
		switch {
		case isTransientError(errLower, res.HTTPStatus):
			subsystem = SubsystemEnvTransient
			category = classifyTransientCategory(errLower, res.HTTPStatus)
			confidence = "high"
		case isCSPConstraintError(errLower):
			subsystem = SubsystemCSPConstraint
			category = CategoryCSPPolicy
			confidence = "high"
		case isSpiderError(errLower, ""):
			subsystem = SubsystemSpider
			category = CategoryCodeBug
		case strings.Contains(errLower, "tumblebug"):
			subsystem = SubsystemTumblebug
			category = CategoryCodeBug
		}
	}

	if res.OrphanCount > 0 {
		category = CategoryOrphanLeak
		if strings.TrimSpace(rawError) == "" {
			rawError = fmt.Sprintf("orphan resources leaked (%d)", res.OrphanCount)
		}
	}

	effectiveStatus := res.HTTPStatus
	if failedSub != nil && failedSub.StatusCode > 0 {
		effectiveStatus = failedSub.StatusCode
	}

	normCore := normalizeErrorCore(rawError)
	normPath := normalizeEndpointPath(failedTarget)
	fpInput := fmt.Sprintf("%s|%s|%d|%s", subsystem, normPath, effectiveStatus, normCore)
	sum := sha256.Sum256([]byte(fpInput))

	return Attribution{
		Subsystem:      subsystem,
		Category:       category,
		Confidence:     confidence,
		Fingerprint:    "sha256:" + hex.EncodeToString(sum[:8]),
		FailedTarget:   failedTarget,
		FailedSubSeq:   failedSeq,
		NormalizedCore: normCore,
	}
}

type sampleEvidence struct {
	res       CaseExecutionResult
	attr      Attribution
	maskedErr string
}

// DeduplicateIssues groups failed results by Fingerprint into consolidated 5W1H IssueDraft candidates.
func DeduplicateIssues(runID, beetleVersion string, results []CaseExecutionResult) []IssueDraft {
	grouped := make(map[string]*IssueDraft)
	samples := make(map[string]sampleEvidence)

	for _, res := range results {
		if res.Status != "fail" {
			continue
		}
		attr := ClassifyFailure(res)
		maskedErr := artifact.MaskString(res.ErrorMessage)
		draft, exists := grouped[attr.Fingerprint]
		if !exists {
			draft = &IssueDraft{
				Fingerprint:  attr.Fingerprint,
				Subsystem:    attr.Subsystem,
				Category:     attr.Category,
				Title:        fmt.Sprintf("[Draft][%s] %s", attr.Subsystem, truncateOneLine(attr.NormalizedCore, 72)),
				AffectedCSPs: []string{strings.ToLower(res.CSP)},
				CaseIDs:      []string{res.CaseID},
				SampleReqID:  res.RequestID,
				SampleReplay: res.ReplayCommand,
				FailedTarget: attr.FailedTarget,
				Occurrences:  1,
				FirstSeenAt:  res.ExecutedAt,
				LastSeenAt:   res.ExecutedAt,
			}
			grouped[attr.Fingerprint] = draft
			samples[attr.Fingerprint] = sampleEvidence{res: res, attr: attr, maskedErr: maskedErr}
		} else {
			draft.Occurrences++
			if !containsString(draft.CaseIDs, res.CaseID) {
				draft.CaseIDs = append(draft.CaseIDs, res.CaseID)
			}
			if !containsString(draft.AffectedCSPs, strings.ToLower(res.CSP)) {
				draft.AffectedCSPs = append(draft.AffectedCSPs, strings.ToLower(res.CSP))
			}
			if res.ExecutedAt.Before(draft.FirstSeenAt) {
				draft.FirstSeenAt = res.ExecutedAt
			}
			if res.ExecutedAt.After(draft.LastSeenAt) {
				draft.LastSeenAt = res.ExecutedAt
			}
		}
	}

	out := make([]IssueDraft, 0, len(grouped))
	for fp, d := range grouped {
		sort.Strings(d.AffectedCSPs)
		sort.Strings(d.CaseIDs)
		ev := samples[fp]
		d.Markdown = render5W1HMarkdown(runID, beetleVersion, d, ev.res, ev.attr, ev.maskedErr)
		out = append(out, *d)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Occurrences == out[j].Occurrences {
			return out[i].Fingerprint < out[j].Fingerprint
		}
		return out[i].Occurrences > out[j].Occurrences
	})
	return out
}

func render5W1HMarkdown(runID, beetleVersion string, d *IssueDraft, sample CaseExecutionResult, attr Attribution, maskedErr string) string {
	var b strings.Builder
	fmt.Fprintf(&b, "# %s\n\n", d.Title)
	fmt.Fprintf(&b, "- **Fingerprint**: `%s` | **Category**: `%s` | **Status**: `draft`\n", d.Fingerprint, d.Category)
	fmt.Fprintf(&b, "- **Occurrences**: %d case(s) across CSP(s): `%s`\n", d.Occurrences, strings.Join(d.AffectedCSPs, "`, `"))
	if d.Occurrences > 1 {
		fmt.Fprintf(&b, "- **Affected Cases**: `%s`\n", strings.Join(d.CaseIDs, "`, `"))
	}
	b.WriteString("\n## 5W1H Summary\n")
	fmt.Fprintf(&b, "- **Who (Subsystem)**: `%s` (confidence: `%s`, observed via `cm-beetle` `%s`)\n", d.Subsystem, attr.Confidence, nonEmptyOr(beetleVersion, "dev"))
	fmt.Fprintf(&b, "- **What (Symptom)**: HTTP `%d` on `%s` (`%s`)\n", sample.HTTPStatus, nonEmptyOr(sample.Endpoint, "unknown"), truncateOneLine(maskedErr, 120))
	fmt.Fprintf(&b, "- **When (Occurrence)**: First `%s`, Last `%s` (`%s`)\n", d.FirstSeenAt.UTC().Format(time.RFC3339), d.LastSeenAt.UTC().Format(time.RFC3339), runID)
	fmt.Fprintf(&b, "- **Where (Target & Path)**: `%s/%s` -> `%s`\n", sample.CSP, sample.Region, nonEmptyOr(d.FailedTarget, sample.Endpoint))
	fmt.Fprintf(&b, "- **Why (Evidence-Based Cause)**: SubRequest `#%d` failed (`%s`)\n", attr.FailedSubSeq, truncateOneLine(attr.NormalizedCore, 140))
	b.WriteString("- **How (Reproduce)**:\n")
	fmt.Fprintf(&b, "  - Replay: `%s`\n", d.SampleReplay)
	if d.SampleReqID != "" {
		fmt.Fprintf(&b, "  - Request ID: `%s`\n", d.SampleReqID)
	}
	fmt.Fprintf(&b, "  - Expected HTTP `2xx` vs Actual HTTP `%d`\n", sample.HTTPStatus)
	return b.String()
}

func isTransientError(errLower string, statusCode int) bool {
	if statusCode == 429 || statusCode == 503 || statusCode == 504 {
		return true
	}
	for _, kw := range []string{"circuit breaker", "rate limit", "too many requests", "timeout", "deadline exceeded", "quota exceeded"} {
		if strings.Contains(errLower, kw) {
			return true
		}
	}
	return false
}

func classifyTransientCategory(errLower string, statusCode int) string {
	if strings.Contains(errLower, "timeout") || strings.Contains(errLower, "deadline exceeded") || statusCode == 504 {
		return CategoryTimeout
	}
	return CategoryQuotaRateLimit
}

func isCSPConstraintError(errLower string) bool {
	for _, kw := range []string{"must be unattached", "deallocated", "subnet_zone_unavailable", "zone unavailable", "capacity", "unsupported in zone", "insufficient", "attach state"} {
		if strings.Contains(errLower, kw) {
			return true
		}
	}
	return false
}

func isSpiderError(errLower, targetPath string) bool {
	if strings.Contains(strings.ToLower(targetPath), "/spider/") && !strings.Contains(errLower, "404 page not found") {
		return true
	}
	for _, kw := range []string{"cb-spider", "spider driver", "csp driver", "calllog"} {
		if strings.Contains(errLower, kw) {
			return true
		}
	}
	return false
}

func normalizeErrorCore(raw string) string {
	masked := artifact.MaskString(strings.TrimSpace(raw))
	s := uuidNormRegex.ReplaceAllString(masked, "<uuid>")
	s = timestampNormRegex.ReplaceAllString(s, "<ts>")
	s = ipv4NormRegex.ReplaceAllString(s, "<ip>")
	s = varifyxResourceNormRegex.ReplaceAllString(s, "<varifyx-res>")
	s = longNumIDNormRegex.ReplaceAllString(s, "<id>")
	s = hexNormRegex.ReplaceAllString(s, "<hex>")
	s = doubleQuotedNormRegex.ReplaceAllString(s, `"<val>"`)
	s = quotedNormRegex.ReplaceAllString(s, "'<val>'")
	return strings.Join(strings.Fields(s), " ")
}

func normalizeEndpointPath(p string) string {
	s := uuidNormRegex.ReplaceAllString(p, "{id}")
	return hexNormRegex.ReplaceAllString(s, "{id}")
}

func truncateOneLine(s string, maxLen int) string {
	s = strings.Join(strings.Fields(s), " ")
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen-3] + "..."
}

func containsString(items []string, target string) bool {
	for _, item := range items {
		if item == target {
			return true
		}
	}
	return false
}

func nonEmptyOr(val, fallback string) string {
	if strings.TrimSpace(val) == "" {
		return fallback
	}
	return val
}
