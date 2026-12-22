package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/cloud-barista/cm-beetle/cmd/test-cli/internal/diversity"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	rdbmsmodel "github.com/cloud-barista/cm-beetle/imdl/rdbms-model"
	storagemodel "github.com/cloud-barista/cm-beetle/imdl/storage-model"
	restmodel "github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/artifact"
	corecommon "github.com/cloud-barista/cm-beetle/pkg/core/common"
	"github.com/cloud-barista/cm-beetle/pkg/core/validation"
)

type infraRecommendationRequest struct {
	DesiredCspAndRegionPair cloudmodel.CloudProperty `json:"desiredCspAndRegionPair"`
	OnpremiseInfraModel     onpremmodel.OnpremInfra  `json:"onpremiseInfraModel"`
}

type nlbRecommendationRequest struct {
	DesiredCsp    string                  `json:"desiredCsp"`
	DesiredRegion string                  `json:"desiredRegion"`
	SourceInfra   onpremmodel.OnpremInfra `json:"sourceInfra"`
}

type k8sRecommendationRequest struct {
	Csp                 string                  `json:"csp"`
	Region              string                  `json:"region"`
	OnpremiseInfraModel onpremmodel.OnpremInfra `json:"onpremiseInfraModel"`
}

type rdbmsRecommendationRequest struct {
	DesiredCloud           rdbmsmodel.CloudProperty         `json:"desiredCloud"`
	AutoFillSourceDefaults bool                             `json:"autoFillSourceDefaults"`
	SourceRDBMSInstances   []rdbmsmodel.SourceRDBMSProperty `json:"sourceRDBMSInstances"`
}

type objectStorageRecommendationRequest struct {
	DesiredCloud         storagemodel.CloudProperty                 `json:"desiredCloud"`
	SourceObjectStorages []storagemodel.SourceObjectStorageProperty `json:"sourceObjectStorages"`
}

// RunSuite executes generated diversity cases sequentially or in bounded parallel workers.
func RunSuite(ctx context.Context, cfg diversity.Config, client *BeetleClient, cases []diversity.GeneratedCase) []CaseExecutionResult {
	results := make([]CaseExecutionResult, len(cases))
	var abortedCSPs sync.Map
	var consecutiveFailures int
	var failMu sync.Mutex

	execOne := func(idx int, c diversity.GeneratedCase) {
		if _, aborted := abortedCSPs.Load(c.CSP); aborted {
			results[idx] = CaseExecutionResult{
				CaseID: c.CaseID, RunID: c.RunID, CSP: c.CSP, Region: c.Region, Zone: c.Zone,
				Axis: c.Axis, Pipeline: c.Pipeline, Status: "skipped",
				ErrorMessage: "skipped after orphan resource detected in earlier case for CSP",
				ReplayCommand: c.ReplayCommand, ExecutedAt: time.Now().UTC(),
			}
			return
		}

		failMu.Lock()
		reachedFailCap := cfg.Execution.MaxConsecutiveFailures > 0 && consecutiveFailures >= cfg.Execution.MaxConsecutiveFailures
		failMu.Unlock()
		if reachedFailCap {
			results[idx] = CaseExecutionResult{
				CaseID: c.CaseID, RunID: c.RunID, CSP: c.CSP, Region: c.Region, Zone: c.Zone,
				Axis: c.Axis, Pipeline: c.Pipeline, Status: "skipped",
				ErrorMessage: "skipped after maxConsecutiveFailures reached",
				ReplayCommand: c.ReplayCommand, ExecutedAt: time.Now().UTC(),
			}
			return
		}

		res := executeCase(ctx, cfg, client, c)
		results[idx] = res

		if res.OrphanCount > 0 && cfg.Execution.AbortCspOnOrphan {
			abortedCSPs.Store(c.CSP, true)
			fmt.Printf("[ORPHAN ALERT] CSP=%s case=%s left %d orphan resource(s): %v. Halting further %s cases.\n",
				c.CSP, c.CaseID, res.OrphanCount, res.OrphanIDs, c.CSP)
		}

		failMu.Lock()
		if res.Status == "fail" {
			consecutiveFailures++
		} else if res.Status == "pass" {
			consecutiveFailures = 0
		}
		failMu.Unlock()
	}

	if !cfg.Execution.Parallel.Enabled || cfg.Execution.Parallel.MaxWorkers <= 1 {
		for i, c := range cases {
			execOne(i, c)
		}
		return results
	}

	sem := make(chan struct{}, cfg.Execution.Parallel.MaxWorkers)
	var wg sync.WaitGroup
	delay := time.Duration(cfg.Execution.Parallel.StartDelaySeconds) * time.Second

	for i, c := range cases {
		wg.Add(1)
		go func(idx int, gc diversity.GeneratedCase) {
			defer wg.Done()
			if delay > 0 && idx > 0 {
				select {
				case <-ctx.Done():
					return
				case <-time.After(time.Duration(idx) * delay):
				}
			}
			sem <- struct{}{}
			defer func() { <-sem }()
			execOne(idx, gc)
		}(i, c)
	}
	wg.Wait()
	return results
}

func executeCase(ctx context.Context, cfg diversity.Config, client *BeetleClient, c diversity.GeneratedCase) (res CaseExecutionResult) {
	start := time.Now()
	endpoint, reqBody := buildRecommendationRequest(c)

	status, body, reqID, err := client.DoJSON(ctx, http.MethodPost, endpoint, reqBody)
	res = CaseExecutionResult{
		CaseID:        c.CaseID,
		RunID:         c.RunID,
		CSP:           c.CSP,
		Region:        c.Region,
		Zone:          c.Zone,
		Axis:          c.Axis,
		Pipeline:      c.Pipeline,
		HTTPStatus:    status,
		Endpoint:      endpoint,
		RequestID:     reqID,
		ReplayCommand: c.ReplayCommand,
		ExecutedAt:    time.Now().UTC(),
	}

	var recCandidate *cloudmodel.RecommendedInfra
	defer func() {
		if res.Status == "fail" && (cfg.Report.SaveArtifactsOnFail || cfg.Report.SaveToBeetleDb) {
			persistFailureArtifacts(ctx, cfg, client, c, recCandidate, &res)
		}
		res.DurationMs = int(time.Since(start).Milliseconds())
	}()

	if err != nil {
		res.Status = "fail"
		res.ErrorMessage = err.Error()
		return res
	}
	if status >= 400 {
		res.Status = "fail"
		res.ErrorMessage = extractAPIError(body, status)
		res.SubRequests = client.FetchSubRequests(ctx, reqID)
		return res
	}

	nameSeed := buildCaseNameSeed(c.RunID, c.CaseID)
	if cfg.Execution.Tier == diversity.TierDryRun {
		if cfg.Execution.ValidateInDryRun {
			recCandidate = validateDryRunRecommendation(ctx, cfg, client, c, body, nameSeed, &res)
			return res
		}
		res.Status = "pass"
		return res
	}

	// Live tier: migrate recommended infra per pipeline and guarantee cleanup via defer.
	if c.Pipeline == diversity.PipelineK8s {
		recCandidate = executeLiveK8s(ctx, cfg, client, c, body, nameSeed, &res)
	} else {
		recCandidate = executeLiveInfra(ctx, cfg, client, c, body, nameSeed, &res)
	}
	return res
}

func validateDryRunRecommendation(ctx context.Context, cfg diversity.Config, client *BeetleClient, c diversity.GeneratedCase, recBody []byte, nameSeed string, res *CaseExecutionResult) *cloudmodel.RecommendedInfra {
	if c.Pipeline == diversity.PipelineRDBMS {
		validateDryRunRDBMS(ctx, cfg, client, c, recBody, nameSeed, res)
		return nil
	}
	if c.Pipeline == diversity.PipelineObjectStorage {
		validateDryRunObjectStorage(recBody, res)
		return nil
	}

	var cand cloudmodel.RecommendedInfra
	if c.Pipeline == diversity.PipelineK8s {
		var recAPI restmodel.ApiResponse[cloudmodel.RecommendedInfra]
		if err := json.Unmarshal(recBody, &recAPI); err != nil {
			res.Status = "fail"
			res.ErrorMessage = fmt.Sprintf("failed to decode K8s recommendation response: %v", err)
			return nil
		}
		cand = recAPI.Data
	} else {
		var recAPI restmodel.ApiResponse[[]cloudmodel.RecommendedInfra]
		if err := json.Unmarshal(recBody, &recAPI); err != nil {
			res.Status = "fail"
			res.ErrorMessage = fmt.Sprintf("failed to decode recommendation response: %v", err)
			return nil
		}
		if len(recAPI.Data) == 0 {
			res.Status = "fail"
			res.ErrorMessage = "recommendation returned 0 candidates"
			return nil
		}
		cand = recAPI.Data[0]
	}

	seeded := corecommon.ApplyNameSeed(cand, nameSeed)
	valPath := fmt.Sprintf("/beetle/validation/ns/%s/infra?useExisting=true", cfg.Beetle.NamespaceID)
	if c.Pipeline == diversity.PipelineK8s {
		valPath = fmt.Sprintf("/beetle/validation/ns/%s/k8sCluster", cfg.Beetle.NamespaceID)
	}

	valStatus, valBody, valReqID, valErr := client.DoJSON(ctx, http.MethodPost, valPath, seeded)
	res.Endpoint = valPath
	res.RequestID = valReqID
	res.HTTPStatus = valStatus
	if valErr != nil || valStatus >= 400 {
		res.Status = "fail"
		if valErr != nil {
			res.ErrorMessage = valErr.Error()
		} else {
			res.ErrorMessage = extractAPIError(valBody, valStatus)
		}
		res.SubRequests = client.FetchSubRequests(ctx, valReqID)
		return &seeded
	}

	var valResp restmodel.ApiResponse[validation.ValidationResult]
	if err := json.Unmarshal(valBody, &valResp); err == nil && !valResp.Data.Valid && len(valResp.Data.Issues) > 0 {
		res.Status = "fail"
		res.ErrorMessage = fmt.Sprintf("validation failed: %s", valResp.Data.Issues[0].Message)
		res.SubRequests = client.FetchSubRequests(ctx, valReqID)
		return &seeded
	}

	res.Status = "pass"
	return &seeded
}

func validateDryRunRDBMS(ctx context.Context, cfg diversity.Config, client *BeetleClient, c diversity.GeneratedCase, recBody []byte, nameSeed string, res *CaseExecutionResult) {
	var recAPI restmodel.ApiResponse[rdbmsmodel.RecommendedRDBMS]
	if err := json.Unmarshal(recBody, &recAPI); err != nil {
		res.Status = "fail"
		res.ErrorMessage = fmt.Sprintf("failed to decode RDBMS recommendation response: %v", err)
		return
	}
	if strings.EqualFold(recAPI.Data.Status, "failed") || len(recAPI.Data.TargetRDBMSInstances) == 0 {
		res.Status = "fail"
		res.ErrorMessage = fmt.Sprintf("RDBMS recommendation returned no usable instances (status=%s)", recAPI.Data.Status)
		return
	}

	inst := recAPI.Data.TargetRDBMSInstances[0]
	vNetID := strings.TrimSpace(inst.VNetId)
	if vNetID == "" {
		// Dry-run recommendations without a provisioned VNet cannot pass Tumblebug's live VNet resolution check.
		if strings.TrimSpace(inst.DBEngine) == "" || strings.TrimSpace(inst.DBInstanceSpec) == "" {
			res.Status = "fail"
			res.ErrorMessage = "RDBMS recommendation missing required dbEngine or dbInstanceSpec"
			return
		}
		res.Status = "pass"
		return
	}

	connName := strings.ToLower(strings.TrimSpace(c.CSP)) + "-" + strings.ToLower(strings.TrimSpace(c.Region))
	adminUser := strings.TrimSpace(inst.AdminUserName)
	if adminUser == "" {
		adminUser = "dbadmin"
	}
	adminPass := strings.TrimSpace(inst.AdminUserPassword)
	if adminPass == "" {
		adminPass = "VarifyXPass123!"
	}

	valReq := rdbmsmodel.RDBMSCreateRequest{
		Name:                      nameSeed + "-db",
		ConnectionName:            connName,
		VNetId:                    vNetID,
		SubnetIds:                 inst.SubnetIds,
		SecurityGroupIds:          inst.SecurityGroupIds,
		DBEngine:                  inst.DBEngine,
		DBEngineVersion:           inst.DBEngineVersion,
		DBInstanceSpec:            inst.DBInstanceSpec,
		StorageType:               inst.StorageType,
		StorageSize:               inst.StorageSize,
		Iops:                      inst.Iops,
		AdminUserName:             adminUser,
		AdminUserPassword:         adminPass,
		HighAvailability:          inst.HighAvailability,
		BackupRetentionDays:       inst.BackupRetentionDays,
		PublicAccess:              inst.PublicAccess,
		NHNDBSGToAllowAllInbound:  inst.NHNDBSGToAllowAllInbound,
		NCPDBACGToAllowAllInbound: inst.NCPDBACGToAllowAllInbound,
		DeletionProtection:        inst.DeletionProtection,
		AutoFillDefaults:          false,
	}

	valPath := fmt.Sprintf("/beetle/recommendation/middleware/rdbms/validate?nsId=%s", cfg.Beetle.NamespaceID)
	valStatus, valBody, valReqID, valErr := client.DoJSON(ctx, http.MethodPost, valPath, valReq)
	res.Endpoint = valPath
	res.RequestID = valReqID
	res.HTTPStatus = valStatus
	if valErr != nil || valStatus >= 400 {
		res.Status = "fail"
		if valErr != nil {
			res.ErrorMessage = valErr.Error()
		} else {
			res.ErrorMessage = extractAPIError(valBody, valStatus)
		}
		res.SubRequests = client.FetchSubRequests(ctx, valReqID)
		return
	}
	res.Status = "pass"
}

func validateDryRunObjectStorage(recBody []byte, res *CaseExecutionResult) {
	var recAPI restmodel.ApiResponse[storagemodel.RecommendedObjectStorage]
	if err := json.Unmarshal(recBody, &recAPI); err != nil {
		res.Status = "fail"
		res.ErrorMessage = fmt.Sprintf("failed to decode object storage recommendation response: %v", err)
		return
	}
	if strings.EqualFold(recAPI.Data.Status, "failed") || len(recAPI.Data.TargetObjectStorages) == 0 {
		res.Status = "fail"
		res.ErrorMessage = fmt.Sprintf("object storage recommendation returned no usable targets (status=%s)", recAPI.Data.Status)
		return
	}
	res.Status = "pass"
}

func persistFailureArtifacts(ctx context.Context, cfg diversity.Config, client *BeetleClient, c diversity.GeneratedCase, rec *cloudmodel.RecommendedInfra, res *CaseExecutionResult) {
	var srcPayload any = c.Infra
	category := artifact.CategoryInfra
	schemaType := "OnpremInfra"
	switch c.Pipeline {
	case diversity.PipelineRDBMS:
		if c.RDBMS != nil {
			srcPayload = c.RDBMS
			category = artifact.CategorySoftware
			schemaType = "SourceRDBMS"
		}
	case diversity.PipelineObjectStorage:
		if c.ObjectStorage != nil {
			srcPayload = c.ObjectStorage
			schemaType = "SourceObjectStorage"
		}
	}

	srcBytes, err := json.Marshal(srcPayload)
	if err != nil {
		return
	}
	srcID, err := client.CreateArtifact(ctx, artifact.CreateReq{
		Name:          fmt.Sprintf("%s-%s-source", c.RunID, c.CaseID),
		Description:   fmt.Sprintf("VarifyX failed input (%s/%s/%s)", c.CSP, c.Region, c.Pipeline),
		Category:      category,
		Stage:         artifact.StageSource,
		SchemaType:    schemaType,
		SourceGroupId: c.RunID,
		Payload:       srcBytes,
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "[artifact warning] failed to persist source artifact for %s: %v\n", c.CaseID, err)
		return
	}
	res.InputArtifactID = srcID

	if rec == nil {
		return
	}
	recBytes, err := json.Marshal(*rec)
	if err != nil {
		return
	}
	outID, err := client.CreateArtifact(ctx, artifact.CreateReq{
		Name:          fmt.Sprintf("%s-%s-plan", c.RunID, c.CaseID),
		Description:   fmt.Sprintf("VarifyX recommended target (%s/%s/%s)", c.CSP, c.Region, c.Pipeline),
		Category:      artifact.CategoryInfra,
		Stage:         artifact.StagePlanning,
		SchemaType:    "RecommendedInfra",
		ParentId:      srcID,
		SourceGroupId: c.RunID,
		Payload:       recBytes,
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "[artifact warning] failed to persist planning artifact for %s: %v\n", c.CaseID, err)
		return
	}
	res.OutputArtifactID = outID
}

func buildCaseNameSeed(runID, caseID string) string {
	sum := sha256.Sum256([]byte(strings.TrimSpace(runID)))
	runHash := hex.EncodeToString(sum[:2])

	rawCase := strings.TrimPrefix(strings.ToLower(strings.TrimSpace(caseID)), "case-")
	var suffix strings.Builder
	for _, r := range rawCase {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			suffix.WriteRune(r)
		}
	}
	if suffix.Len() == 0 {
		suffix.WriteString("000")
	}
	return "vr" + runHash + suffix.String()
}

func executeLiveK8s(ctx context.Context, cfg diversity.Config, client *BeetleClient, c diversity.GeneratedCase, recBody []byte, nameSeed string, res *CaseExecutionResult) *cloudmodel.RecommendedInfra {
	var recAPI restmodel.ApiResponse[cloudmodel.RecommendedInfra]
	if err := json.Unmarshal(recBody, &recAPI); err != nil {
		res.Status = "fail"
		res.ErrorMessage = fmt.Sprintf("failed to decode K8s recommendation response: %v", err)
		return nil
	}

	seeded := corecommon.ApplyNameSeed(recAPI.Data, nameSeed)
	clusterName := strings.TrimSpace(seeded.TargetK8sCluster.Name)
	if clusterName == "" {
		res.Status = "fail"
		res.ErrorMessage = "seeded candidate missing targetK8sCluster.name"
		return &seeded
	}
	migrated := false

	//nolint:contextcheck // Intentional detached context for cleanup after migration attempt.
	defer func() {
		if !migrated {
			return
		}
		delPath := fmt.Sprintf("/beetle/migration/ns/%s/k8sCluster/%s", cfg.Beetle.NamespaceID, clusterName)
		delStatus, delBody, _, delErr := client.DoJSON(context.Background(), http.MethodDelete, delPath, nil)
		if delErr != nil || (delStatus >= 400 && delStatus != http.StatusNotFound) {
			res.OrphanCount++
			res.OrphanIDs = append(res.OrphanIDs, fmt.Sprintf("%s (%s)", clusterName, extractAPIError(delBody, delStatus)))
		}
		if res.OrphanCount > 0 {
			res.Status = "fail"
			orphanMsg := fmt.Sprintf("orphan resources remaining: %v", res.OrphanIDs)
			if res.ErrorMessage == "" {
				res.ErrorMessage = orphanMsg
			} else {
				res.ErrorMessage += "; " + orphanMsg
			}
		}
	}()

	migPath := fmt.Sprintf("/beetle/migration/ns/%s/k8sCluster", cfg.Beetle.NamespaceID)
	migrated = true
	migStatus, migBody, migReqID, migErr := client.DoJSON(ctx, http.MethodPost, migPath, seeded)
	res.Endpoint = migPath
	res.RequestID = migReqID
	res.HTTPStatus = migStatus
	if migErr != nil || migStatus >= 400 {
		res.Status = "fail"
		if migErr != nil {
			res.ErrorMessage = migErr.Error()
		} else {
			res.ErrorMessage = extractAPIError(migBody, migStatus)
		}
		res.SubRequests = client.FetchSubRequests(ctx, migReqID)
		return &seeded
	}
	res.Status = "pass"
	return &seeded
}

func executeLiveInfra(ctx context.Context, cfg diversity.Config, client *BeetleClient, c diversity.GeneratedCase, recBody []byte, nameSeed string, res *CaseExecutionResult) *cloudmodel.RecommendedInfra {
	var recAPI restmodel.ApiResponse[[]cloudmodel.RecommendedInfra]
	if err := json.Unmarshal(recBody, &recAPI); err != nil {
		res.Status = "fail"
		res.ErrorMessage = fmt.Sprintf("failed to decode recommendation response: %v", err)
		return nil
	}
	if len(recAPI.Data) == 0 {
		res.Status = "fail"
		res.ErrorMessage = "recommendation returned 0 candidates"
		return nil
	}

	seeded := corecommon.ApplyNameSeed(recAPI.Data[0], nameSeed)
	infraName := strings.TrimSpace(seeded.TargetInfra.Name)
	if infraName == "" {
		res.Status = "fail"
		res.ErrorMessage = "seeded candidate missing targetInfra.name"
		return &seeded
	}
	migrated := false
	nlbMigrated := false
	var nlbIDs []string
	for _, nlb := range seeded.TargetNlbList {
		if id := strings.TrimSpace(nlb.TargetGroup.NodeGroupId); id != "" {
			nlbIDs = append(nlbIDs, id)
		}
	}

	//nolint:contextcheck // Intentional detached context for cleanup after migration attempt.
	defer func() {
		if !migrated {
			return
		}
		if nlbMigrated {
			for _, nlbID := range nlbIDs {
				delNlbPath := fmt.Sprintf("/beetle/migration/middleware/ns/%s/infra/%s/nlb/%s", cfg.Beetle.NamespaceID, infraName, nlbID)
				delStatus, delBody, _, delErr := client.DoJSON(context.Background(), http.MethodDelete, delNlbPath, nil)
				if delErr != nil || (delStatus >= 400 && delStatus != http.StatusNotFound) {
					res.OrphanCount++
					res.OrphanIDs = append(res.OrphanIDs, fmt.Sprintf("nlb:%s (%s)", nlbID, extractAPIError(delBody, delStatus)))
				}
			}
		}
		delPath := fmt.Sprintf("/beetle/migration/ns/%s/infra/%s?option=terminate&deleteDataDisks=true", cfg.Beetle.NamespaceID, infraName)
		delStatus, delBody, _, delErr := client.DoJSON(context.Background(), http.MethodDelete, delPath, nil)
		if delErr != nil || (delStatus >= 400 && delStatus != http.StatusNotFound) {
			res.OrphanCount++
			res.OrphanIDs = append(res.OrphanIDs, fmt.Sprintf("%s (%s)", infraName, extractAPIError(delBody, delStatus)))
		}
		listStatus, listBody, _, listErr := client.DoJSON(context.Background(), http.MethodGet, fmt.Sprintf("/beetle/migration/ns/%s/resources/dataDisk", cfg.Beetle.NamespaceID), nil)
		if listErr == nil && listStatus == http.StatusOK {
			var diskAPI restmodel.ApiResponse[[]cloudmodel.DataDiskInfo]
			if json.Unmarshal(listBody, &diskAPI) == nil {
				prefix := nameSeed + "-"
				for _, dd := range diskAPI.Data {
					if strings.HasPrefix(dd.Name, prefix) || strings.HasPrefix(dd.Id, prefix) {
						res.OrphanCount++
						res.OrphanIDs = append(res.OrphanIDs, dd.Id)
					}
				}
			}
		}
		if res.OrphanCount > 0 {
			res.Status = "fail"
			orphanMsg := fmt.Sprintf("orphan resources remaining: %v", res.OrphanIDs)
			if res.ErrorMessage == "" {
				res.ErrorMessage = orphanMsg
			} else {
				res.ErrorMessage += "; " + orphanMsg
			}
		}
	}()

	migPath := fmt.Sprintf("/beetle/migration/ns/%s/infra?useExisting=true", cfg.Beetle.NamespaceID)
	migrated = true
	migStatus, migBody, migReqID, migErr := client.DoJSON(ctx, http.MethodPost, migPath, seeded)
	res.Endpoint = migPath
	res.RequestID = migReqID
	res.HTTPStatus = migStatus
	if migErr != nil || migStatus >= 400 {
		res.Status = "fail"
		if migErr != nil {
			res.ErrorMessage = migErr.Error()
		} else {
			res.ErrorMessage = extractAPIError(migBody, migStatus)
		}
		res.SubRequests = client.FetchSubRequests(ctx, migReqID)
		return &seeded
	}

	if c.Pipeline == diversity.PipelineNLB && len(seeded.TargetNlbList) > 0 {
		nlbPath := fmt.Sprintf("/beetle/migration/middleware/ns/%s/infra/%s/nlb?useExisting=true", cfg.Beetle.NamespaceID, infraName)
		nlbMigrated = true
		nlbStatus, nlbBody, nlbReqID, nlbErr := client.DoJSON(ctx, http.MethodPost, nlbPath, cloudmodel.RecommendedNlb{TargetNlbList: seeded.TargetNlbList})
		res.Endpoint = nlbPath
		res.RequestID = nlbReqID
		res.HTTPStatus = nlbStatus
		if nlbErr != nil || nlbStatus >= 400 {
			res.Status = "fail"
			if nlbErr != nil {
				res.ErrorMessage = nlbErr.Error()
			} else {
				res.ErrorMessage = extractAPIError(nlbBody, nlbStatus)
			}
			res.SubRequests = client.FetchSubRequests(ctx, nlbReqID)
			return &seeded
		}
	}

	res.Status = "pass"
	return &seeded
}

func buildRecommendationRequest(c diversity.GeneratedCase) (string, any) {
	switch c.Pipeline {
	case diversity.PipelineNLB:
		return "/beetle/recommendation/infraWithNlb", nlbRecommendationRequest{
			DesiredCsp:    c.CSP,
			DesiredRegion: c.Region,
			SourceInfra:   c.Infra,
		}
	case diversity.PipelineK8s:
		return "/beetle/recommendation/k8sCluster", k8sRecommendationRequest{
			Csp:                 c.CSP,
			Region:              c.Region,
			OnpremiseInfraModel: c.Infra,
		}
	case diversity.PipelineRDBMS:
		var instances []rdbmsmodel.SourceRDBMSProperty
		if c.RDBMS != nil {
			instances = c.RDBMS.SourceRDBMSInstances
		}
		return "/beetle/recommendation/middleware/rdbms", rdbmsRecommendationRequest{
			DesiredCloud:           rdbmsmodel.CloudProperty{Csp: c.CSP, Region: c.Region},
			AutoFillSourceDefaults: true,
			SourceRDBMSInstances:   instances,
		}
	case diversity.PipelineObjectStorage:
		var buckets []storagemodel.SourceObjectStorageProperty
		if c.ObjectStorage != nil {
			buckets = c.ObjectStorage.SourceObjectStorages
		}
		return "/beetle/recommendation/middleware/objectStorage", objectStorageRecommendationRequest{
			DesiredCloud:         storagemodel.CloudProperty{Csp: c.CSP, Region: c.Region},
			SourceObjectStorages: buckets,
		}
	default:
		return "/beetle/recommendation/infra", infraRecommendationRequest{
			DesiredCspAndRegionPair: cloudmodel.CloudProperty{
				Csp:    c.CSP,
				Region: c.Region,
			},
			OnpremiseInfraModel: c.Infra,
		}
	}
}

func extractAPIError(body []byte, status int) string {
	var m map[string]any
	if err := json.Unmarshal(body, &m); err == nil {
		if msg, ok := m["error"].(string); ok && msg != "" {
			return msg
		}
		if msg, ok := m["message"].(string); ok && msg != "" {
			return msg
		}
	}
	if len(body) > 0 {
		return string(body)
	}
	return fmt.Sprintf("HTTP %d", status)
}
