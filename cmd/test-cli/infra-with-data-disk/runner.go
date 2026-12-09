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

package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	restmodel "github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"
	"github.com/cloud-barista/cm-beetle/pkg/core/report"
	"github.com/cloud-barista/cm-beetle/pkg/core/summary"
	"github.com/cloud-barista/cm-beetle/pkg/core/validation"
	"github.com/cloud-barista/cm-beetle/pkg/disk"
	"github.com/go-resty/resty/v2"
	"github.com/rs/zerolog/log"
)

const (
	statusPass = "PASS"
	statusFail = "FAIL"
	statusSkip = "SKIP"
	// Enforce >=10s polling/retry interval to avoid CB-Tumblebug/Spider circuit breaker lockouts.
	defaultPollInterval = 10 * time.Second
)

// StepResult captures the outcome of one test step.
type StepResult struct {
	Name       string        `json:"name"`
	Status     string        `json:"status"`
	HTTPStatus int           `json:"httpStatus,omitempty"`
	Duration   time.Duration `json:"duration"`
	Detail     string        `json:"detail,omitempty"`
	Error      string        `json:"error,omitempty"`
}

// CaseReport captures all step results for one CSP and region test case.
type CaseReport struct {
	Case      TestCase      `json:"case"`
	NameSeed  string        `json:"nameSeed"`
	ReadOnly  bool          `json:"readOnly"`
	StartTime time.Time     `json:"startTime"`
	EndTime   time.Time     `json:"endTime"`
	Duration  time.Duration `json:"duration"`
	InfraID   string        `json:"infraId,omitempty"`
	Steps     []StepResult  `json:"steps"`
	Success   bool          `json:"success"`
}

// Runner executes the data-disk test pipeline against a Beetle REST endpoint.
type Runner struct {
	Client       *resty.Client
	NamespaceID  string
	ReadOnly     bool
	PollInterval time.Duration
}

func (r *Runner) pollInterval() time.Duration {
	if r.PollInterval >= defaultPollInterval {
		return r.PollInterval
	}
	return defaultPollInterval
}

type recommendInfraPayload struct {
	DesiredCspAndRegionPair cloudmodel.CloudProperty `json:"desiredCspAndRegionPair"`
	OnpremiseInfraModel     onpremmodel.OnpremInfra  `json:"onpremiseInfraModel"`
}

// RunCase runs Stage 0 (Steps 1-4) and optionally Stage 1-2 (Steps 5-12) for one CSP.
func (r *Runner) RunCase(tc TestCase, nameSeed string, sourceInfra onpremmodel.OnpremInfra) *CaseReport {
	rep := &CaseReport{
		Case:      tc,
		NameSeed:  nameSeed,
		ReadOnly:  r.ReadOnly,
		StartTime: time.Now(),
		Success:   true,
	}

	var createdInfraID string
	var trackedDiskIDs []string

	defer func() {
		if !r.ReadOnly && (createdInfraID != "" || len(trackedDiskIDs) > 0) {
			cleanupStep := r.runCleanup(createdInfraID, nameSeed, trackedDiskIDs)
			rep.Steps = append(rep.Steps, cleanupStep)
			if cleanupStep.Status == statusFail {
				rep.Success = false
			}
		}
		rep.EndTime = time.Now()
		rep.Duration = rep.EndTime.Sub(rep.StartTime)
	}()

	addStep := func(s StepResult) bool {
		rep.Steps = append(rep.Steps, s)
		if s.Status == statusFail {
			rep.Success = false
			return false
		}
		return true
	}

	// Step 1: GET /beetle/recommendation/disk/support
	s1, diskSupport := r.stepDiskSupport(tc)
	if !addStep(s1) {
		return rep
	}

	// Step 2: POST /beetle/summary/source/dependencies (#610)
	s2 := r.stepSourceDependencies(sourceInfra)
	if !addStep(s2) {
		return rep
	}

	// Step 3: POST /beetle/recommendation/infra + GET spec disk options
	s3, candidate := r.stepRecommendInfraAndSpecOptions(tc, sourceInfra)
	if !addStep(s3) {
		return rep
	}

	// Step 4: POST /beetle/validation/ns/{nsId}/infra (positive + negative)
	seeded := common.ApplyNameSeed(candidate, nameSeed)
	s4 := r.stepValidateInfra(candidate, seeded, nameSeed)
	if !addStep(s4) {
		return rep
	}

	if r.ReadOnly {
		return rep
	}

	// Step 5: POST /beetle/migration/ns/{nsId}/infra
	if strings.TrimSpace(seeded.TargetInfra.Name) != "" {
		createdInfraID = seeded.TargetInfra.Name
	}
	s5, infraInfo := r.stepMigrateInfra(seeded)
	if infraInfo.Id != "" {
		createdInfraID = infraInfo.Id
		rep.InfraID = infraInfo.Id
	}
	if !addStep(s5) {
		return rep
	}

	// Step 6: Verify Infra and 1:1 attached DataDisks
	s6, targetNodeID := r.stepVerifyInfraAndDisks(createdInfraID, seeded)
	if !addStep(s6) {
		return rep
	}

	// Step 7: Provision and attach an extra DataDisk dynamically
	extraDiskName := fmt.Sprintf("%s-extra-dd", nameSeed)
	s7, extraDisk := r.stepProvisionNodeDataDisk(createdInfraID, targetNodeID, extraDiskName, seeded)
	if extraDisk.Id != "" {
		trackedDiskIDs = append(trackedDiskIDs, extraDisk.Id)
	} else {
		trackedDiskIDs = append(trackedDiskIDs, extraDiskName)
	}
	if !addStep(s7) {
		return rep
	}

	// Step 8: Detach and verify disk appears in available node DataDisks
	s8 := r.stepDetachAndVerifyAvailable(createdInfraID, targetNodeID, extraDisk.Id)
	if !addStep(s8) {
		return rep
	}

	// Step 9: Upsize detached DataDisk (with same-size guard) and re-attach
	s9 := r.stepUpsizeAndReAttachDataDisk(tc.Csp, createdInfraID, targetNodeID, extraDisk, diskSupport)
	if !addStep(s9) {
		return rep
	}

	// Step 10: Verify 409 attached-delete guard, then force delete
	s10 := r.stepDeleteGuardAndForceDelete(extraDisk.Id)
	if !addStep(s10) {
		return rep
	}

	// Step 11: Verify Target Summary and Migration Report disk metrics
	s11 := r.stepSummaryAndReport(createdInfraID, sourceInfra)
	addStep(s11)

	return rep
}

func (r *Runner) stepDiskSupport(tc TestCase) (StepResult, tbmodel.DiskSupportResponse) {
	start := time.Now()
	var out tbmodel.DiskSupportResponse
	step := StepResult{Name: "1. Disk Support"}

	resp, err := r.Client.R().
		SetQueryParams(map[string]string{
			"provider": tc.Csp,
			"region":   tc.Region,
		}).
		Get("/beetle/recommendation/disk/support")
	step.Duration = time.Since(start)
	if resp != nil {
		step.HTTPStatus = resp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step, out
	}
	if resp.StatusCode() != http.StatusOK {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 200, got %d: %s", resp.StatusCode(), resp.String())
		return step, out
	}

	var apiResp restmodel.ApiResponse[tbmodel.DiskSupportResponse]
	if err := json.Unmarshal(resp.Body(), &apiResp); err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("failed to decode disk support response: %v", err)
		return step, out
	}
	out = apiResp.Data

	if _, ok := findProviderSupport(out, tc.Csp); !ok {
		step.Status = statusFail
		step.Error = fmt.Sprintf("disk support response missing entry for provider '%s'", tc.Csp)
		return step, out
	}

	step.Status = statusPass
	step.Detail = fmt.Sprintf("provider=%s supports entries=%d", tc.Csp, len(out.Supports))
	return step, out
}

func (r *Runner) stepSourceDependencies(sourceInfra onpremmodel.OnpremInfra) StepResult {
	start := time.Now()
	step := StepResult{Name: "2. Source Dependencies (#610)"}

	resp, err := r.Client.R().
		SetBody(map[string]any{"onpremiseInfraModel": sourceInfra}).
		Post("/beetle/summary/source/dependencies")
	step.Duration = time.Since(start)
	if resp != nil {
		step.HTTPStatus = resp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step
	}
	if resp.StatusCode() != http.StatusOK {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 200, got %d: %s", resp.StatusCode(), resp.String())
		return step
	}

	var apiResp restmodel.ApiResponse[summary.DependencyAnalysisResult]
	if err := json.Unmarshal(resp.Body(), &apiResp); err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("failed to decode source dependencies response: %v", err)
		return step
	}

	if len(apiResp.Data.InternalEdges) < 2 || len(apiResp.Data.ExternalDependencies) < 1 {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected >=2 internalEdges and >=1 externalDependencies, got %d and %d",
			len(apiResp.Data.InternalEdges), len(apiResp.Data.ExternalDependencies))
		return step
	}

	step.Status = statusPass
	step.Detail = fmt.Sprintf("internalEdges=%d externalDeps=%d",
		len(apiResp.Data.InternalEdges), len(apiResp.Data.ExternalDependencies))
	return step
}

func (r *Runner) stepRecommendInfraAndSpecOptions(tc TestCase, sourceInfra onpremmodel.OnpremInfra) (StepResult, cloudmodel.RecommendedInfra) {
	start := time.Now()
	var empty cloudmodel.RecommendedInfra
	step := StepResult{Name: "3. Recommend Infra + Spec Disk Options"}

	payload := recommendInfraPayload{
		DesiredCspAndRegionPair: cloudmodel.CloudProperty{
			Csp:    tc.Csp,
			Region: tc.Region,
		},
		OnpremiseInfraModel: sourceInfra,
	}

	resp, err := r.Client.R().
		SetBody(payload).
		Post("/beetle/recommendation/infra")
	step.Duration = time.Since(start)
	if resp != nil {
		step.HTTPStatus = resp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step, empty
	}
	if resp.StatusCode() != http.StatusOK {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 200 from /recommendation/infra, got %d: %s", resp.StatusCode(), resp.String())
		return step, empty
	}

	var apiResp restmodel.ApiResponse[[]cloudmodel.RecommendedInfra]
	if err := json.Unmarshal(resp.Body(), &apiResp); err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("failed to decode recommendation response: %v", err)
		return step, empty
	}
	if len(apiResp.Data) == 0 {
		step.Status = statusFail
		step.Error = "recommendation returned 0 candidates"
		return step, empty
	}

	candidate := apiResp.Data[0]
	if len(candidate.TargetInfra.NodeGroups) == 0 {
		step.Status = statusFail
		step.Error = "candidate #0 has 0 nodeGroups"
		return step, empty
	}

	dataDiskRefs := 0
	for _, ng := range candidate.TargetInfra.NodeGroups {
		if strings.TrimSpace(ng.RootDiskType) == "" || ng.RootDiskSize <= 0 {
			step.Status = statusFail
			step.Error = fmt.Sprintf("nodeGroup '%s' missing rootDiskType or rootDiskSize", ng.Name)
			return step, empty
		}
		dataDiskRefs += len(ng.DataDiskIds)
	}
	if len(candidate.TargetDataDiskList) < 3 || dataDiskRefs < 3 {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected >=3 targetDataDisks and refs, got %d disks and %d refs",
			len(candidate.TargetDataDiskList), dataDiskRefs)
		return step, empty
	}

	specID := candidate.TargetInfra.NodeGroups[0].SpecId
	optResp, err := r.Client.R().
		SetQueryParam("nsId", "system").
		Get(fmt.Sprintf("/beetle/recommendation/disk/specs/%s/options", url.PathEscape(specID)))
	if err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("spec disk options request failed: %v", err)
		return step, empty
	}
	if optResp.StatusCode() != http.StatusOK {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 200 from spec disk options for '%s', got %d: %s",
			specID, optResp.StatusCode(), optResp.String())
		return step, empty
	}

	step.Duration = time.Since(start)
	step.Status = statusPass
	step.Detail = fmt.Sprintf("candidates=%d nodeGroups=%d dataDisks=%d specId=%s",
		len(apiResp.Data), len(candidate.TargetInfra.NodeGroups), len(candidate.TargetDataDiskList), specID)
	return step, candidate
}

func (r *Runner) stepValidateInfra(rawCandidate, seeded cloudmodel.RecommendedInfra, nameSeed string) StepResult {
	start := time.Now()
	step := StepResult{Name: "4. Validate Infra (Positive + Negative)"}

	posResp, err := r.Client.R().
		SetQueryParam("useExisting", "true").
		SetBody(seeded).
		Post(fmt.Sprintf("/beetle/validation/ns/%s/infra", r.NamespaceID))
	step.Duration = time.Since(start)
	if posResp != nil {
		step.HTTPStatus = posResp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step
	}
	if posResp.StatusCode() != http.StatusOK {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 200, got %d: %s", posResp.StatusCode(), posResp.String())
		return step
	}

	var posAPI restmodel.ApiResponse[validation.ValidationResult]
	if err := json.Unmarshal(posResp.Body(), &posAPI); err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("failed to decode validation response: %v", err)
		return step
	}
	if !posAPI.Data.Valid {
		step.Status = statusFail
		step.Error = fmt.Sprintf("positive validation failed with issues: %+v", posAPI.Data.Issues)
		return step
	}

	// Mutate a deep copy to verify invalid diskType is caught by validation.
	invalidCandidate := common.ApplyNameSeed(rawCandidate, nameSeed)
	if len(invalidCandidate.TargetDataDiskList) > 0 {
		invalidCandidate.TargetDataDiskList[0].DiskType = "invalid-disk-type-xyz"
	}

	negResp, err := r.Client.R().
		SetQueryParam("useExisting", "true").
		SetBody(invalidCandidate).
		Post(fmt.Sprintf("/beetle/validation/ns/%s/infra", r.NamespaceID))
	step.Duration = time.Since(start)
	if err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("negative validation request failed: %v", err)
		return step
	}
	if negResp.StatusCode() != http.StatusOK {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 200 on negative validation, got %d", negResp.StatusCode())
		return step
	}

	var negAPI restmodel.ApiResponse[validation.ValidationResult]
	if err := json.Unmarshal(negResp.Body(), &negAPI); err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("failed to decode negative validation response: %v", err)
		return step
	}
	if negAPI.Data.Valid || !hasIssueCode(negAPI.Data.Issues, validation.CodeInvalidDataDiskType) {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected valid=false with %s, got valid=%v issues=%+v",
			validation.CodeInvalidDataDiskType, negAPI.Data.Valid, negAPI.Data.Issues)
		return step
	}

	step.Status = statusPass
	step.Detail = fmt.Sprintf("positive=valid (warnings=%d) negative=caught(%s)",
		len(posAPI.Data.Issues), validation.CodeInvalidDataDiskType)
	return step
}

func (r *Runner) stepMigrateInfra(seeded cloudmodel.RecommendedInfra) (StepResult, cloudmodel.VmInfraInfo) {
	start := time.Now()
	var empty cloudmodel.VmInfraInfo
	step := StepResult{Name: "5. Migrate Infra (1:1 DataDisks)"}

	resp, err := r.Client.R().
		SetQueryParam("useExisting", "true").
		SetBody(seeded).
		Post(fmt.Sprintf("/beetle/migration/ns/%s/infra", r.NamespaceID))
	step.Duration = time.Since(start)
	if resp != nil {
		step.HTTPStatus = resp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step, empty
	}
	if resp.StatusCode() != http.StatusCreated {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 201, got %d: %s", resp.StatusCode(), resp.String())
		return step, empty
	}

	var apiResp restmodel.ApiResponse[cloudmodel.VmInfraInfo]
	if err := json.Unmarshal(resp.Body(), &apiResp); err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("failed to decode migration response: %v", err)
		return step, empty
	}
	if strings.TrimSpace(apiResp.Data.Id) == "" {
		step.Status = statusFail
		step.Error = "migrated infra response missing id"
		return step, empty
	}

	step.Status = statusPass
	step.Detail = fmt.Sprintf("infraId=%s nodes=%d", apiResp.Data.Id, len(apiResp.Data.Node))
	return step, apiResp.Data
}

func (r *Runner) stepVerifyInfraAndDisks(infraID string, seeded cloudmodel.RecommendedInfra) (StepResult, string) {
	start := time.Now()
	step := StepResult{Name: "6. Verify Infra & Attached DataDisks"}

	infraResp, err := r.Client.R().
		Get(fmt.Sprintf("/beetle/migration/ns/%s/infra/%s", r.NamespaceID, infraID))
	step.Duration = time.Since(start)
	if infraResp != nil {
		step.HTTPStatus = infraResp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step, ""
	}
	if infraResp.StatusCode() != http.StatusOK {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 200 getting infra, got %d: %s", infraResp.StatusCode(), infraResp.String())
		return step, ""
	}

	var infraAPI restmodel.ApiResponse[cloudmodel.VmInfraInfo]
	if err := json.Unmarshal(infraResp.Body(), &infraAPI); err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("failed to decode infra info: %v", err)
		return step, ""
	}

	diskResp, err := r.Client.R().
		Get(fmt.Sprintf("/beetle/migration/ns/%s/resources/dataDisk", r.NamespaceID))
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step, ""
	}
	if diskResp.StatusCode() != http.StatusOK {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 200 listing dataDisks, got %d", diskResp.StatusCode())
		return step, ""
	}

	var diskAPI restmodel.ApiResponse[[]cloudmodel.DataDiskInfo]
	if err := json.Unmarshal(diskResp.Body(), &diskAPI); err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("failed to decode dataDisk list: %v", err)
		return step, ""
	}

	attachedCount := 0
	targetNodeID := ""
	for _, node := range infraAPI.Data.Node {
		attachedCount += len(node.DataDiskIds)
		if targetNodeID == "" && len(node.DataDiskIds) > 0 {
			targetNodeID = node.Id
		}
	}
	if targetNodeID == "" && len(infraAPI.Data.Node) > 0 {
		targetNodeID = infraAPI.Data.Node[0].Id
	}

	if attachedCount < len(seeded.TargetDataDiskList) {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected >=%d attached dataDiskIds across nodes, got %d",
			len(seeded.TargetDataDiskList), attachedCount)
		return step, targetNodeID
	}
	if targetNodeID == "" {
		step.Status = statusFail
		step.Error = "no target node found in migrated infra"
		return step, ""
	}

	step.Duration = time.Since(start)
	step.Status = statusPass
	step.Detail = fmt.Sprintf("attachedDisks=%d nsDisks=%d targetNode=%s", attachedCount, len(diskAPI.Data), targetNodeID)
	return step, targetNodeID
}

func (r *Runner) stepProvisionNodeDataDisk(infraID, nodeID, diskName string, seeded cloudmodel.RecommendedInfra) (StepResult, cloudmodel.DataDiskInfo) {
	start := time.Now()
	var empty cloudmodel.DataDiskInfo
	step := StepResult{Name: "7. Provision & Attach Extra DataDisk"}

	diskType := "default"
	diskSize := 20
	if len(seeded.TargetDataDiskList) > 0 {
		diskType = seeded.TargetDataDiskList[0].DiskType
		diskSize = seeded.TargetDataDiskList[0].DiskSize
	}

	reqBody := cloudmodel.DataDiskNodeReq{
		Name:        diskName,
		DiskType:    diskType,
		DiskSize:    diskSize,
		Description: "test-cli dynamic dataDisk",
	}

	resp, err := r.Client.R().
		SetBody(reqBody).
		Post(fmt.Sprintf("/beetle/migration/ns/%s/infra/%s/node/%s/dataDisk", r.NamespaceID, infraID, nodeID))
	step.Duration = time.Since(start)
	if resp != nil {
		step.HTTPStatus = resp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step, empty
	}
	if resp.StatusCode() != http.StatusCreated {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 201, got %d: %s", resp.StatusCode(), resp.String())
		return step, empty
	}

	getResp, err := r.Client.R().
		Get(fmt.Sprintf("/beetle/migration/ns/%s/resources/dataDisk/%s", r.NamespaceID, diskName))
	if err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("failed to read back provisioned dataDisk '%s': %v", diskName, err)
		return step, empty
	}
	if getResp.StatusCode() != http.StatusOK {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 200 reading dataDisk '%s', got %d", diskName, getResp.StatusCode())
		return step, empty
	}

	var diskAPI restmodel.ApiResponse[cloudmodel.DataDiskInfo]
	if err := json.Unmarshal(getResp.Body(), &diskAPI); err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("failed to decode dataDisk info: %v", err)
		return step, empty
	}

	step.Duration = time.Since(start)
	step.Status = statusPass
	step.Detail = fmt.Sprintf("diskId=%s type=%s size=%dGB", diskAPI.Data.Id, diskAPI.Data.DiskType, diskAPI.Data.DiskSize)
	return step, diskAPI.Data
}

func (r *Runner) stepDetachAndVerifyAvailable(infraID, nodeID, diskID string) StepResult {
	start := time.Now()
	step := StepResult{Name: "8. Detach -> Verify Available"}
	endpoint := fmt.Sprintf("/beetle/migration/ns/%s/infra/%s/node/%s/dataDisk", r.NamespaceID, infraID, nodeID)

	detachResp, err := r.Client.R().
		SetQueryParam("option", "detach").
		SetBody(map[string]string{"dataDiskId": diskID}).
		Put(endpoint)
	step.Duration = time.Since(start)
	if detachResp != nil {
		step.HTTPStatus = detachResp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step
	}
	if detachResp.StatusCode() != http.StatusOK {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 200 on detach, got %d: %s", detachResp.StatusCode(), detachResp.String())
		return step
	}

	var availAPI restmodel.ApiResponse[[]cloudmodel.DataDiskInfo]
	var rawAvail string
	found := false
	for attempt := 0; attempt < 3; attempt++ {
		if attempt > 0 {
			time.Sleep(r.pollInterval())
		}
		availResp, err := r.Client.R().Get(endpoint)
		if err != nil {
			step.Duration = time.Since(start)
			step.Status = statusFail
			step.Error = fmt.Sprintf("failed to list available node dataDisks: %v", err)
			return step
		}
		if availResp.StatusCode() != http.StatusOK {
			step.Duration = time.Since(start)
			step.Status = statusFail
			step.Error = fmt.Sprintf("expected HTTP 200 listing available dataDisks, got %d", availResp.StatusCode())
			return step
		}
		rawAvail = availResp.String()
		if err := json.Unmarshal(availResp.Body(), &availAPI); err != nil {
			step.Duration = time.Since(start)
			step.Status = statusFail
			step.Error = fmt.Sprintf("failed to decode available dataDisks: %v", err)
			return step
		}
		if containsDiskID(availAPI.Data, diskID) {
			found = true
			break
		}
	}

	step.Duration = time.Since(start)
	if !found {
		diagMsg := r.collectDetachDiagnostics(infraID, nodeID, diskID, rawAvail)
		step.Status = statusFail
		step.Error = fmt.Sprintf("detached disk '%s' not listed in available node dataDisks (%s)", diskID, diagMsg)
		return step
	}

	step.Status = statusPass
	step.Detail = fmt.Sprintf("diskId=%s detached -> listed(%d)", diskID, len(availAPI.Data))
	return step
}

// requiresAttachedUpsize reports CSPs whose default volumes must be attached to expand (e.g., IBM VPC Gen 1).
func requiresAttachedUpsize(csp string) bool {
	return strings.EqualFold(strings.TrimSpace(csp), "ibm")
}

func (r *Runner) stepUpsizeAndReAttachDataDisk(csp, infraID, nodeID string, dd cloudmodel.DataDiskInfo, supportResp tbmodel.DiskSupportResponse) StepResult {
	start := time.Now()
	step := StepResult{Name: "9. Upsize (Detached) + Guard -> Re-Attach"}
	if requiresAttachedUpsize(csp) {
		step.Name = "9. Re-Attach -> Upsize (Attached) + Guard"
	}

	// Same-size upsize must fail with HTTP 400.
	negResp, err := r.Client.R().
		SetBody(cloudmodel.DataDiskUpsizeReq{DiskSize: dd.DiskSize}).
		Put(fmt.Sprintf("/beetle/migration/ns/%s/resources/dataDisk/%s", r.NamespaceID, dd.Id))
	step.Duration = time.Since(start)
	if negResp != nil {
		step.HTTPStatus = negResp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step
	}
	if negResp.StatusCode() != http.StatusBadRequest {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 400 for non-increasing upsize, got %d", negResp.StatusCode())
		return step
	}

	reAttach := func() bool {
		attachEndpoint := fmt.Sprintf("/beetle/migration/ns/%s/infra/%s/node/%s/dataDisk", r.NamespaceID, infraID, nodeID)
		attachResp, attachErr := r.Client.R().
			SetQueryParam("option", "attach").
			SetBody(map[string]string{"dataDiskId": dd.Id}).
			Put(attachEndpoint)
		step.Duration = time.Since(start)
		if attachResp != nil {
			step.HTTPStatus = attachResp.StatusCode()
		}
		if attachErr != nil {
			step.Status = statusFail
			step.Error = fmt.Sprintf("re-attach failed: %v", attachErr)
			return false
		}
		if attachResp.StatusCode() != http.StatusOK {
			step.Status = statusFail
			step.Error = fmt.Sprintf("expected HTTP 200 on re-attach, got %d: %s", attachResp.StatusCode(), attachResp.String())
			return false
		}
		return true
	}

	if requiresAttachedUpsize(csp) && !reAttach() {
		return step
	}

	targetSize := computeUpsizeTarget(csp, dd, supportResp)
	posResp, err := r.Client.R().
		SetBody(cloudmodel.DataDiskUpsizeReq{DiskSize: targetSize}).
		Put(fmt.Sprintf("/beetle/migration/ns/%s/resources/dataDisk/%s", r.NamespaceID, dd.Id))
	step.Duration = time.Since(start)
	if posResp != nil {
		step.HTTPStatus = posResp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step
	}

	upsizeDetail := ""
	if !disk.SupportsDataDiskUpsize(csp) {
		if posResp.StatusCode() != http.StatusBadRequest {
			step.Status = statusFail
			step.Error = fmt.Sprintf("expected HTTP 400 for unsupported upsize on '%s', got %d", csp, posResp.StatusCode())
			return step
		}
		upsizeDetail = fmt.Sprintf("sameSize=400 unsupportedCsp=%s rejected=400", csp)
	} else {
		if posResp.StatusCode() != http.StatusOK {
			step.Status = statusFail
			step.Error = fmt.Sprintf("expected HTTP 200 upsizing disk to %dGB, got %d: %s", targetSize, posResp.StatusCode(), posResp.String())
			return step
		}
		var updated restmodel.ApiResponse[cloudmodel.DataDiskInfo]
		if err := json.Unmarshal(posResp.Body(), &updated); err != nil {
			step.Status = statusFail
			step.Error = fmt.Sprintf("failed to decode upsized dataDisk response: %v", err)
			return step
		}
		if updated.Data.DiskSize < targetSize {
			step.Status = statusFail
			step.Error = fmt.Sprintf("expected updated size >= %dGB, got %dGB", targetSize, updated.Data.DiskSize)
			return step
		}
		upsizeDetail = fmt.Sprintf("old=%dGB new=%dGB sameSizeGuard=400", dd.DiskSize, updated.Data.DiskSize)
	}

	if requiresAttachedUpsize(csp) {
		step.Status = statusPass
		step.Detail = "re-attached -> " + upsizeDetail
		return step
	}

	if !reAttach() {
		return step
	}

	step.Status = statusPass
	step.Detail = upsizeDetail + " -> re-attached"
	return step
}

func (r *Runner) collectDetachDiagnostics(infraID, nodeID, diskID, rawAvail string) string {
	diskStatus, diskZone, diskConn, diskAssoc := "unknown", "unknown", "unknown", "[]"
	if resp, err := r.Client.R().Get(fmt.Sprintf("/beetle/migration/ns/%s/resources/dataDisk/%s", r.NamespaceID, diskID)); err == nil && resp.StatusCode() == http.StatusOK {
		var dAPI restmodel.ApiResponse[cloudmodel.DataDiskInfo]
		if json.Unmarshal(resp.Body(), &dAPI) == nil {
			diskStatus = string(dAPI.Data.Status)
			diskZone = dAPI.Data.Zone
			diskConn = dAPI.Data.ConnectionName
			diskAssoc = fmt.Sprintf("%v", dAPI.Data.AssociatedObjectList)
		}
	}
	nodeZone, nodeConn := "unknown", "unknown"
	if resp, err := r.Client.R().Get(fmt.Sprintf("/beetle/migration/ns/%s/infra/%s", r.NamespaceID, infraID)); err == nil && resp.StatusCode() == http.StatusOK {
		var iAPI restmodel.ApiResponse[cloudmodel.VmInfraInfo]
		if json.Unmarshal(resp.Body(), &iAPI) == nil {
			for _, n := range iAPI.Data.Node {
				if n.Id == nodeID {
					nodeZone = n.Region.Zone
					nodeConn = n.ConnectionName
					break
				}
			}
		}
	}
	return fmt.Sprintf("disk.status=%s disk.zone=%q disk.conn=%s disk.assoc=%s node.zone=%q node.conn=%s availRaw=%s",
		diskStatus, diskZone, diskConn, diskAssoc, nodeZone, nodeConn, rawAvail)
}

func (r *Runner) stepDeleteGuardAndForceDelete(diskID string) StepResult {
	start := time.Now()
	step := StepResult{Name: "10. Attached Delete Guard -> Force Delete"}
	endpoint := fmt.Sprintf("/beetle/migration/ns/%s/resources/dataDisk/%s", r.NamespaceID, diskID)

	guardResp, err := r.Client.R().Delete(endpoint)
	step.Duration = time.Since(start)
	if guardResp != nil {
		step.HTTPStatus = guardResp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step
	}
	if guardResp.StatusCode() != http.StatusConflict {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 409 attached-delete guard, got %d: %s", guardResp.StatusCode(), guardResp.String())
		return step
	}

	delResp, err := r.Client.R().SetQueryParam("force", "true").Delete(endpoint)
	step.Duration = time.Since(start)
	if delResp != nil {
		step.HTTPStatus = delResp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("force delete failed: %v", err)
		return step
	}
	if delResp.StatusCode() != http.StatusOK {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 200 on force delete, got %d: %s", delResp.StatusCode(), delResp.String())
		return step
	}

	getResp, err := r.Client.R().Get(endpoint)
	if err == nil && getResp != nil && getResp.StatusCode() != http.StatusNotFound {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 404 after deleting '%s', got %d", diskID, getResp.StatusCode())
		return step
	}

	step.Status = statusPass
	step.Detail = fmt.Sprintf("guard=409 forceDelete=200 verifiedAbsent=404")
	return step
}

func (r *Runner) stepSummaryAndReport(infraID string, sourceInfra onpremmodel.OnpremInfra) StepResult {
	start := time.Now()
	step := StepResult{Name: "11. Target Summary & Migration Report"}

	sumResp, err := r.Client.R().
		SetQueryParam("format", "json").
		Get(fmt.Sprintf("/beetle/summary/target/ns/%s/infra/%s", r.NamespaceID, infraID))
	step.Duration = time.Since(start)
	if sumResp != nil {
		step.HTTPStatus = sumResp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step
	}
	if sumResp.StatusCode() != http.StatusOK {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 200 from target summary, got %d: %s", sumResp.StatusCode(), sumResp.String())
		return step
	}

	var sumAPI restmodel.ApiResponse[summary.TargetInfraSummary]
	if err := json.Unmarshal(sumResp.Body(), &sumAPI); err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("failed to decode target summary: %v", err)
		return step
	}
	for _, vm := range sumAPI.Data.ComputeResources.Vms {
		if vm.RootDiskSize <= 0 || strings.TrimSpace(vm.RootDiskType) == "" {
			step.Status = statusFail
			step.Error = fmt.Sprintf("target summary VM '%s' has missing root disk info", vm.Name)
			return step
		}
	}

	repResp, err := r.Client.R().
		SetQueryParam("format", "json").
		SetBody(map[string]any{"onpremiseInfraModel": sourceInfra}).
		Post(fmt.Sprintf("/beetle/report/migration/ns/%s/infra/%s", r.NamespaceID, infraID))
	step.Duration = time.Since(start)
	if repResp != nil {
		step.HTTPStatus = repResp.StatusCode()
	}
	if err != nil {
		step.Status = statusFail
		step.Error = err.Error()
		return step
	}
	if repResp.StatusCode() != http.StatusOK {
		step.Status = statusFail
		step.Error = fmt.Sprintf("expected HTTP 200 from migration report, got %d: %s", repResp.StatusCode(), repResp.String())
		return step
	}

	var repAPI restmodel.ApiResponse[report.MigrationReport]
	if err := json.Unmarshal(repResp.Body(), &repAPI); err != nil {
		step.Status = statusFail
		step.Error = fmt.Sprintf("failed to decode migration report: %v", err)
		return step
	}

	withDataDisks := 0
	for _, m := range repAPI.Data.MigrationMappings {
		if m.TargetVM.RootDiskGB <= 0 || strings.TrimSpace(m.TargetVM.RootDiskType) == "" {
			step.Status = statusFail
			step.Error = fmt.Sprintf("migration report VM '%s' has missing root disk info", m.TargetVM.InstanceName)
			return step
		}
		if m.TargetVM.DataDiskCount > 0 && m.TargetVM.DataDiskTotalGB > 0 {
			withDataDisks++
		}
	}
	if withDataDisks == 0 {
		step.Status = statusFail
		step.Error = "migration report reported 0 VMs with dataDiskCount > 0"
		return step
	}

	step.Status = statusPass
	step.Detail = fmt.Sprintf("summaryVMs=%d reportMappingsWithDataDisks=%d",
		len(sumAPI.Data.ComputeResources.Vms), withDataDisks)
	return step
}

func (r *Runner) runCleanup(infraID, nameSeed string, trackedDiskIDs []string) StepResult {
	start := time.Now()
	step := StepResult{Name: "12. Cleanup Infra + Managed DataDisks"}
	var errs []string

	if infraID != "" {
		resp, err := r.Client.R().
			SetQueryParams(map[string]string{
				"option":          "terminate",
				"deleteDataDisks": "true",
			}).
			Delete(fmt.Sprintf("/beetle/migration/ns/%s/infra/%s", r.NamespaceID, infraID))
		if resp != nil {
			step.HTTPStatus = resp.StatusCode()
		}
		if err != nil {
			errs = append(errs, fmt.Sprintf("delete infra error: %v", err))
		} else if resp.StatusCode() != http.StatusOK && resp.StatusCode() != http.StatusNotFound {
			errs = append(errs, fmt.Sprintf("delete infra HTTP %d: %s", resp.StatusCode(), resp.String()))
		}
	}

	for _, id := range trackedDiskIDs {
		if id == "" {
			continue
		}
		resp, err := r.Client.R().
			SetQueryParam("force", "true").
			Delete(fmt.Sprintf("/beetle/migration/ns/%s/resources/dataDisk/%s", r.NamespaceID, id))
		if err != nil {
			log.Warn().Err(err).Msgf("cleanup disk '%s' failed", id)
			continue
		}
		if resp.StatusCode() != http.StatusOK && resp.StatusCode() != http.StatusNotFound {
			errs = append(errs, fmt.Sprintf("cleanup disk '%s' HTTP %d", id, resp.StatusCode()))
		}
	}

	// Verify zero orphan disks matching this test run's nameSeed remain.
	listResp, err := r.Client.R().Get(fmt.Sprintf("/beetle/migration/ns/%s/resources/dataDisk", r.NamespaceID))
	if err != nil {
		errs = append(errs, fmt.Sprintf("orphan check failed: %v", err))
	} else if listResp.StatusCode() == http.StatusOK {
		var diskAPI restmodel.ApiResponse[[]cloudmodel.DataDiskInfo]
		if err := json.Unmarshal(listResp.Body(), &diskAPI); err == nil {
			var orphans []string
			prefix := nameSeed + "-"
			for _, dd := range diskAPI.Data {
				if strings.HasPrefix(dd.Name, prefix) || strings.HasPrefix(dd.Id, prefix) {
					orphans = append(orphans, dd.Id)
				}
			}
			if len(orphans) > 0 {
				errs = append(errs, fmt.Sprintf("orphan dataDisks remaining: %v", orphans))
			}
		}
	}

	step.Duration = time.Since(start)
	if len(errs) > 0 {
		step.Status = statusFail
		step.Error = strings.Join(errs, "; ")
		return step
	}
	step.Status = statusPass
	step.Detail = fmt.Sprintf("deleteDataDisks=true orphans=0")
	return step
}

func findProviderSupport(resp tbmodel.DiskSupportResponse, csp string) (tbmodel.DiskCSPSupportInfo, bool) {
	for k, v := range resp.Supports {
		if strings.EqualFold(k, csp) {
			return v, true
		}
	}
	return tbmodel.DiskCSPSupportInfo{}, false
}

func computeUpsizeTarget(csp string, dd cloudmodel.DataDiskInfo, supportResp tbmodel.DiskSupportResponse) int {
	target := dd.DiskSize + 20
	if cs, ok := findProviderSupport(supportResp, csp); ok {
		for _, dt := range cs.DiskTypes {
			if strings.EqualFold(dt.DiskType, dd.DiskType) && dt.DataDiskSizeGB != nil {
				return disk.AlignDiskSize(target, dt.DataDiskSizeGB, dd.DiskSize+1).SizeGB
			}
		}
	}
	return target
}

func hasIssueCode(issues []validation.ValidationIssue, code string) bool {
	for _, issue := range issues {
		if issue.Code == code {
			return true
		}
	}
	return false
}

func containsDiskID(items []cloudmodel.DataDiskInfo, id string) bool {
	for _, item := range items {
		if item.Id == id || item.Name == id {
			return true
		}
	}
	return false
}
