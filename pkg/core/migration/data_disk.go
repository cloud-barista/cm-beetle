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

package migration

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"time"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
	"github.com/cloud-barista/cm-beetle/pkg/core/common"
	"github.com/cloud-barista/cm-beetle/pkg/disk"
	"github.com/cloud-barista/cm-beetle/pkg/modelconv"
	"github.com/rs/zerolog/log"
)

const dataDiskMaxNameLen = 63

// stripManagedDataDiskIdsForCreateInfra removes TargetDataDiskList IDs from NodeGroups before CreateInfra.
func stripManagedDataDiskIdsForCreateInfra(infraReq *cloudmodel.InfraReq, managedDisks []cloudmodel.DataDiskReq) map[string][]string {
	result := make(map[string][]string)
	if infraReq == nil || len(managedDisks) == 0 {
		return result
	}

	managedSet := make(map[string]bool, len(managedDisks))
	for _, dd := range managedDisks {
		if dd.Name != "" {
			managedSet[dd.Name] = true
		}
	}

	// Copy NodeGroups slice so caller's targetInfraModel is not mutated.
	ngsCopy := slices.Clone(infraReq.NodeGroups)
	for i := range ngsCopy {
		if len(ngsCopy[i].DataDiskIds) == 0 {
			continue
		}
		var managed []string
		var external []string
		for _, id := range ngsCopy[i].DataDiskIds {
			if managedSet[id] {
				managed = append(managed, id)
			} else {
				external = append(external, id)
			}
		}
		if len(managed) > 0 {
			result[ngsCopy[i].Name] = managed
		}
		ngsCopy[i].DataDiskIds = external
	}
	infraReq.NodeGroups = ngsCopy
	return result
}

// attachManagedDisksAndRefreshInfra provisions 1:1 DataDisks per VM and reloads InfraInfo on success.
func attachManagedDisksAndRefreshInfra(
	ctx context.Context,
	nsId string,
	infraInfo *tbmodel.InfraInfo,
	targetDisks []cloudmodel.DataDiskReq,
	ngManagedDisks map[string][]string,
) error {
	if len(ngManagedDisks) == 0 || infraInfo == nil {
		return nil
	}
	if err := provisionTargetDataDisks(ctx, nsId, infraInfo.Id, *infraInfo, targetDisks, ngManagedDisks); err != nil {
		return err
	}
	refreshed, err := tbclient.NewSession().SetContext(ctx).ReadInfra(nsId, infraInfo.Id)
	if err != nil {
		return fmt.Errorf("dataDisks attached to infra '%s', but failed to refresh infra state (verify via GET /migration/ns/%s/infra/%s): %w", infraInfo.Id, nsId, infraInfo.Id, err)
	}
	*infraInfo = refreshed
	return nil
}

// provisionTargetDataDisks creates and attaches managed DataDisks 1:1 to every VM in matching NodeGroups.
func provisionTargetDataDisks(
	ctx context.Context,
	nsId, infraId string,
	infraInfo tbmodel.InfraInfo,
	targetDisks []cloudmodel.DataDiskReq,
	ngManagedDisks map[string][]string,
) error {
	if len(ngManagedDisks) == 0 {
		return nil
	}

	diskByName := make(map[string]cloudmodel.DataDiskReq, len(targetDisks))
	for _, dd := range targetDisks {
		if dd.Name != "" {
			diskByName[dd.Name] = dd
		}
	}

	groupNodeCount := make(map[string]int)
	nodeGroups := make([]string, len(infraInfo.Node))
	for i, node := range infraInfo.Node {
		ngName := resolveNodeGroupKey(node, ngManagedDisks)
		nodeGroups[i] = ngName
		if ngName != "" {
			groupNodeCount[ngName]++
		}
	}

	groupOrdinal := make(map[string]int)
	sess := tbclient.NewSession().SetContext(ctx)

	for i, node := range infraInfo.Node {
		ngName := nodeGroups[i]
		diskNames := ngManagedDisks[ngName]
		if len(diskNames) == 0 {
			continue
		}
		groupOrdinal[ngName]++
		ordinal := groupOrdinal[ngName]
		multiNode := groupNodeCount[ngName] > 1

		for _, diskName := range diskNames {
			ddReq, ok := diskByName[diskName]
			if !ok {
				return fmt.Errorf("managed dataDisk '%s' missing from targetDataDiskList for node '%s'", diskName, node.Id)
			}

			instanceName := ddReq.Name
			if multiNode {
				instanceName = buildIndexedDataDiskName(ddReq.Name, ordinal)
			}

			provider := extractDataDiskProvider(node.ConnectionConfig.ProviderName, ddReq.ConnectionName, node.ConnectionName)
			zone := ""
			if disk.SupportsZoneBasedDiskControl(provider) {
				zone = strings.TrimSpace(ddReq.Zone)
				if zone == "" {
					zone = strings.TrimSpace(node.Region.Zone)
				}
			}

			nodeReq := tbmodel.DataDiskNodeReq{
				Name:        instanceName,
				DiskType:    ddReq.DiskType,
				DiskSize:    ddReq.DiskSize,
				Description: ddReq.Description,
				Zone:        zone,
			}

			if _, err := sess.ProvisionNodeDataDisk(nsId, infraId, node.Id, nodeReq); err != nil {
				return fmt.Errorf(
					"failed to provision dataDisk '%s' for node '%s' in infra '%s' (infra '%s' and prerequisite resources remain preserved; retry via POST /migration/ns/%s/infra/%s/node/%s/dataDisk or delete via DELETE /migration/ns/%s/infra/%s): %w",
					instanceName, node.Id, infraId, infraId, nsId, infraId, node.Id, nsId, infraId, err,
				)
			}
		}
	}

	return nil
}

func resolveNodeGroupKey(node tbmodel.NodeInfo, ngManagedDisks map[string][]string) string {
	if node.NodeGroupId != "" {
		if _, ok := ngManagedDisks[node.NodeGroupId]; ok {
			return node.NodeGroupId
		}
	}
	best := ""
	for ngName := range ngManagedDisks {
		if node.Id == ngName || strings.HasPrefix(node.Id, ngName+"-") {
			if len(ngName) > len(best) {
				best = ngName
			}
		}
	}
	return best
}

func buildIndexedDataDiskName(base string, idx int) string {
	suffix := fmt.Sprintf("-%d", idx)
	if len(base)+len(suffix) <= dataDiskMaxNameLen {
		return base + suffix
	}
	maxBase := dataDiskMaxNameLen - len(suffix)
	if maxBase < 1 {
		maxBase = 1
	}
	trimmed := strings.TrimRight(base[:maxBase], "-")
	if trimmed == "" {
		trimmed = "d"
	}
	return trimmed + suffix
}

func extractDataDiskProvider(providerName, reqConn, nodeConn string) string {
	if p := strings.ToLower(strings.TrimSpace(providerName)); p != "" {
		return p
	}
	for _, c := range []string{reqConn, nodeConn} {
		parts := strings.SplitN(strings.TrimSpace(c), "-", 2)
		if len(parts) == 2 && parts[0] != "" {
			return strings.ToLower(parts[0])
		}
	}
	return ""
}

// collectInfraDataDiskIds extracts unique attached DataDisk IDs across all nodes of an Infra.
func collectInfraDataDiskIds(infraInfo tbmodel.InfraInfo) []string {
	seen := make(map[string]struct{})
	var ids []string
	for _, node := range infraInfo.Node {
		for _, id := range node.DataDiskIds {
			trimmed := strings.TrimSpace(id)
			if trimmed == "" {
				continue
			}
			if _, ok := seen[trimmed]; !ok {
				seen[trimmed] = struct{}{}
				ids = append(ids, trimmed)
			}
		}
	}
	return ids
}

func detachRequiredDataDisksBeforeDeleteInfra(ctx context.Context, nsId, infraId string, infraInfo tbmodel.InfraInfo) error {
	for _, node := range infraInfo.Node {
		provider := extractDataDiskProvider(node.ConnectionConfig.ProviderName, node.ConnectionName, "")
		if !disk.RequiresDetachBeforeTerminateVM(provider) || len(node.DataDiskIds) == 0 {
			continue
		}
		for _, rawID := range node.DataDiskIds {
			diskId := strings.TrimSpace(rawID)
			if diskId == "" {
				continue
			}
			_, err := tbclient.NewSession().SetContext(ctx).AttachDetachNodeDataDisk(nsId, infraId, node.Id, "detach", true, diskId)
			if err == nil {
				continue
			}
			lower := strings.ToLower(err.Error())
			if strings.Contains(lower, "not found") || strings.Contains(lower, "does not exist") ||
				strings.Contains(lower, "404") || strings.Contains(lower, "not attached") {
				continue
			}
			return fmt.Errorf("failed to detach dataDisk '%s' from node '%s' before terminating infra '%s': %w", diskId, node.Id, infraId, err)
		}
	}
	return nil
}

var ddDeleteRetryInterval = 10 * time.Second // Retry wait between failed DataDisk deletions

func deleteCollectedDataDisks(ctx context.Context, nsId string, diskIds []string) {
	if len(diskIds) == 0 {
		return
	}
	const ddDeleteMaxRetries = 10

	for _, diskId := range diskIds {
		var lastErr error
		for attempt := 1; attempt <= ddDeleteMaxRetries; attempt++ {
			if ctx.Err() != nil {
				log.Error().Err(ctx.Err()).Msgf("Context canceled while deleting dataDisk '%s' (nsId: %s)", diskId, nsId)
				return
			}
			_, err := tbclient.NewSession().SetContext(ctx).DeleteDataDisk(nsId, diskId)
			if err == nil || strings.Contains(strings.ToLower(err.Error()), "not found") || strings.Contains(strings.ToLower(err.Error()), "does not exist") || strings.Contains(err.Error(), "404") {
				lastErr = nil
				break
			}
			lastErr = err
			if attempt < ddDeleteMaxRetries {
				log.Warn().Err(err).Msgf("DataDisk deletion failed (nsId: %s, dataDiskId: %s, attempt: %d/%d); retrying in %s...",
					nsId, diskId, attempt, ddDeleteMaxRetries, ddDeleteRetryInterval)
				if err := common.SleepWithContext(ctx, ddDeleteRetryInterval); err != nil {
					return
				}
			}
		}
		if lastErr != nil {
			log.Error().Err(lastErr).Msgf("Failed to delete dataDisk '%s' during DeleteInfra (nsId: %s)", diskId, nsId)
		}
	}
}

// CreateDataDisk creates or registers a standalone DataDisk in CB-Tumblebug.
func CreateDataDisk(ctx context.Context, nsId, option string, req cloudmodel.DataDiskReq) (cloudmodel.DataDiskInfo, error) {
	var emptyRet cloudmodel.DataDiskInfo
	tbReq, err := modelconv.ConvertWithValidation[cloudmodel.DataDiskReq, tbmodel.DataDiskReq](req)
	if err != nil {
		return emptyRet, err
	}
	info, err := tbclient.NewSession().SetContext(ctx).CreateDataDisk(nsId, tbReq, option)
	if err != nil {
		return emptyRet, err
	}
	return modelconv.ConvertWithValidation[tbmodel.DataDiskInfo, cloudmodel.DataDiskInfo](info)
}

// ListDataDisks lists all DataDisks in a namespace.
func ListDataDisks(ctx context.Context, nsId string) ([]cloudmodel.DataDiskInfo, error) {
	items, err := tbclient.NewSession().SetContext(ctx).ReadAllDataDisk(nsId)
	if err != nil {
		return nil, err
	}
	result := make([]cloudmodel.DataDiskInfo, 0, len(items))
	for _, item := range items {
		converted, err := modelconv.ConvertWithValidation[tbmodel.DataDiskInfo, cloudmodel.DataDiskInfo](item)
		if err != nil {
			return nil, err
		}
		result = append(result, converted)
	}
	return result, nil
}

// GetDataDisk retrieves a DataDisk by ID.
func GetDataDisk(ctx context.Context, nsId, dataDiskId string) (cloudmodel.DataDiskInfo, error) {
	var emptyRet cloudmodel.DataDiskInfo
	info, err := tbclient.NewSession().SetContext(ctx).ReadDataDisk(nsId, dataDiskId)
	if err != nil {
		return emptyRet, err
	}
	return modelconv.ConvertWithValidation[tbmodel.DataDiskInfo, cloudmodel.DataDiskInfo](info)
}

// UpsizeDataDisk expands an existing DataDisk after validating CSP support and size growth rules.
func UpsizeDataDisk(ctx context.Context, nsId, dataDiskId string, req cloudmodel.DataDiskUpsizeReq) (cloudmodel.DataDiskInfo, error) {
	var emptyRet cloudmodel.DataDiskInfo
	sess := tbclient.NewSession().SetContext(ctx)

	current, err := sess.ReadDataDisk(nsId, dataDiskId)
	if err != nil {
		return emptyRet, err
	}

	provider := extractDataDiskProvider(current.ConnectionConfig.ProviderName, current.ConnectionName, "")
	var opts *tbmodel.SpecDiskOptionsResponse
	if provider != "" && disk.SupportsDataDiskUpsize(provider) {
		supportResp, supErr := disk.DefaultCatalog().GetDiskSupport(ctx, provider, current.ConnectionConfig.RegionDetail.RegionName, "")
		if supErr != nil {
			return emptyRet, supErr
		}
		if cs, ok := supportResp.Supports[provider]; ok {
			opts = &tbmodel.SpecDiskOptionsResponse{
				ProviderName:       provider,
				DiskCSPSupportInfo: cs,
			}
		}
	}

	if valErrs := disk.ValidateDataDiskUpsize(provider, current.DiskSize, req.DiskSize, opts, current.DiskType); len(valErrs) > 0 {
		return emptyRet, fmt.Errorf("%s", valErrs[0].Message)
	}

	tbReq, err := modelconv.ConvertWithValidation[cloudmodel.DataDiskUpsizeReq, tbmodel.DataDiskUpsizeReq](req)
	if err != nil {
		return emptyRet, err
	}
	updated, err := sess.UpsizeDataDisk(nsId, dataDiskId, tbReq)
	if err != nil {
		return emptyRet, err
	}
	return modelconv.ConvertWithValidation[tbmodel.DataDiskInfo, cloudmodel.DataDiskInfo](updated)
}

// DeleteDataDisk deletes a DataDisk, blocking when attached unless force=true.
func DeleteDataDisk(ctx context.Context, nsId, dataDiskId string, force bool) (common.SimpleMsg, error) {
	sess := tbclient.NewSession().SetContext(ctx)
	current, err := sess.ReadDataDisk(nsId, dataDiskId)
	if err != nil {
		return common.SimpleMsg{}, err
	}

	isAttached := current.Status == tbmodel.DiskAttached || len(current.AssociatedObjectList) > 0
	if isAttached && !force {
		return common.SimpleMsg{}, fmt.Errorf("dataDisk '%s' is currently attached (%v); detach it first or pass force=true", dataDiskId, current.AssociatedObjectList)
	}

	if isAttached && force {
		for _, assoc := range current.AssociatedObjectList {
			refNs, infraId, nodeId, ok := parseAssociatedNodePath(assoc)
			if !ok {
				continue
			}
			if refNs == "" {
				refNs = nsId
			}
			if _, err := sess.AttachDetachNodeDataDisk(refNs, infraId, nodeId, "detach", true, dataDiskId); err != nil {
				return common.SimpleMsg{}, fmt.Errorf("failed to force-detach dataDisk '%s' from node '%s': %w", dataDiskId, nodeId, err)
			}
		}
	}

	msg, err := sess.DeleteDataDisk(nsId, dataDiskId)
	if err != nil {
		return common.SimpleMsg{}, err
	}
	return common.SimpleMsg{Message: msg.Message}, nil
}

func parseAssociatedNodePath(assoc string) (nsId, infraId, nodeId string, ok bool) {
	parts := strings.Split(strings.Trim(assoc, "/"), "/")
	// Expected Tumblebug resource key format: /ns/{nsId}/infra/{infraId}/node/{nodeId}
	for i := 0; i+5 < len(parts); i++ {
		if parts[i] == "ns" && parts[i+2] == "infra" && parts[i+4] == "node" {
			return parts[i+1], parts[i+3], parts[i+5], true
		}
	}
	return "", "", "", false
}

// ListAvailableNodeDataDisks lists DataDisks eligible to attach to a specific Node.
func ListAvailableNodeDataDisks(ctx context.Context, nsId, infraId, nodeId string) ([]cloudmodel.DataDiskInfo, error) {
	// TODO: delegate to ReadAvailableNodeDataDisks once CB-Tumblebug > v0.14.0 is integrated.
	sess := tbclient.NewSession().SetContext(ctx)
	infra, err := sess.ReadInfra(nsId, infraId)
	if err != nil {
		return nil, err
	}

	var targetNode *tbmodel.NodeInfo
	for i := range infra.Node {
		if infra.Node[i].Id == nodeId {
			targetNode = &infra.Node[i]
			break
		}
	}
	if targetNode == nil {
		return nil, fmt.Errorf("node '%s' not found in infra '%s'", nodeId, infraId)
	}

	allDisks, err := sess.ReadAllDataDisk(nsId)
	if err != nil {
		return nil, err
	}

	result := make([]cloudmodel.DataDiskInfo, 0, len(allDisks))
	for _, item := range allDisks {
		if !isNodeAttachableDataDisk(item, *targetNode) {
			continue
		}
		converted, err := modelconv.ConvertWithValidation[tbmodel.DataDiskInfo, cloudmodel.DataDiskInfo](item)
		if err != nil {
			return nil, err
		}
		result = append(result, converted)
	}
	return result, nil
}

func isNodeAttachableDataDisk(d tbmodel.DataDiskInfo, node tbmodel.NodeInfo) bool {
	if d.ConnectionName != node.ConnectionName {
		return false
	}
	if d.Status != tbmodel.DiskAvailable || len(d.AssociatedObjectList) > 0 || strings.TrimSpace(d.DeletionRequestedAt) != "" {
		return false
	}
	diskZone := strings.TrimSpace(d.Zone)
	nodeZone := strings.TrimSpace(node.Region.Zone)
	return diskZone == "" || nodeZone == "" || diskZone == nodeZone
}

// ProvisionNodeDataDisk dynamically creates and attaches a DataDisk to a running Node.
func ProvisionNodeDataDisk(ctx context.Context, nsId, infraId, nodeId string, req cloudmodel.DataDiskNodeReq) (cloudmodel.NodeInfo, error) {
	var emptyRet cloudmodel.NodeInfo
	tbReq, err := modelconv.ConvertWithValidation[cloudmodel.DataDiskNodeReq, tbmodel.DataDiskNodeReq](req)
	if err != nil {
		return emptyRet, err
	}
	node, err := tbclient.NewSession().SetContext(ctx).ProvisionNodeDataDisk(nsId, infraId, nodeId, tbReq)
	if err != nil {
		return emptyRet, err
	}
	return modelconv.ConvertWithValidation[tbmodel.NodeInfo, cloudmodel.NodeInfo](node)
}

// AttachDetachNodeDataDisk attaches or detaches a DataDisk on an existing Node.
func AttachDetachNodeDataDisk(ctx context.Context, nsId, infraId, nodeId, option string, force bool, dataDiskId string) (cloudmodel.NodeInfo, error) {
	var emptyRet cloudmodel.NodeInfo
	opt := strings.ToLower(strings.TrimSpace(option))
	if opt != "attach" && opt != "detach" {
		return emptyRet, fmt.Errorf("option must be 'attach' or 'detach', got %q", option)
	}
	node, err := tbclient.NewSession().SetContext(ctx).AttachDetachNodeDataDisk(nsId, infraId, nodeId, opt, force, dataDiskId)
	if err != nil {
		return emptyRet, err
	}
	return modelconv.ConvertWithValidation[tbmodel.NodeInfo, cloudmodel.NodeInfo](node)
}
