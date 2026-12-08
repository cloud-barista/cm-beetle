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

package recommendation

import (
	"context"
	"fmt"
	"strings"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	"github.com/cloud-barista/cm-beetle/pkg/disk"
)

const (
	dataDiskMaxBaseLen = 58
	dataDiskMaxNameLen = 63
)

// buildDataDiskName builds a Tumblebug-compliant DataDisk name from NodeGroup name and 0-based index.
func buildDataDiskName(ngName string, idx int) string {
	var b strings.Builder
	prevHyphen := false
	for _, r := range strings.ToLower(strings.TrimSpace(ngName)) {
		isAlnum := (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9')
		if isAlnum {
			b.WriteRune(r)
			prevHyphen = false
		} else if r == '-' && b.Len() > 0 && !prevHyphen {
			b.WriteRune('-')
			prevHyphen = true
		}
	}
	base := strings.Trim(b.String(), "-")
	if base == "" {
		base = "disk"
	}

	suffix := fmt.Sprintf("-dd-%d", idx+1)
	maxBase := dataDiskMaxBaseLen
	if remaining := dataDiskMaxNameLen - len(suffix); remaining < maxBase {
		maxBase = remaining
	}
	if len(base) > maxBase {
		base = strings.TrimRight(base[:maxBase], "-")
		if base == "" {
			base = "d"
		}
	}
	name := base + suffix
	if len(name) < 3 {
		name = "dd" + name
	}
	return name
}

// resolveAndAttachNodeGroupDataDisks resolves source DataDisks and attaches DataDiskIds to ng.
func resolveAndAttachNodeGroupDataDisks(
	ctx context.Context,
	catalog disk.DiskCatalogProvider,
	ng *cloudmodel.CreateNodeGroupReq,
	sourceNode onpremmodel.NodeProperty,
	specId, osType string,
) ([]cloudmodel.DataDiskReq, []string, error) {
	if ng == nil {
		return nil, nil, fmt.Errorf("target node group must not be nil")
	}
	if len(sourceNode.DataDisks) == 0 {
		ng.DataDiskIds = nil
		return nil, nil, nil
	}
	if catalog == nil {
		catalog = disk.DefaultCatalog()
	}

	resolved, err := disk.ResolveDataDisks(ctx, catalog, "system", specId, osType, sourceNode.DataDisks)
	if err != nil {
		return nil, nil, err
	}

	reqs := make([]cloudmodel.DataDiskReq, 0, len(resolved))
	ids := make([]string, 0, len(resolved))
	var warnings []string

	for i, r := range resolved {
		name := buildDataDiskName(ng.Name, i)
		label := strings.TrimSpace(r.Label)
		if label == "" {
			label = fmt.Sprintf("disk-%d", i+1)
		}
		reqs = append(reqs, cloudmodel.DataDiskReq{
			Name:           name,
			ConnectionName: ng.ConnectionName,
			DiskType:       r.DiskType,
			DiskSize:       r.DiskSizeGB,
			Description:    fmt.Sprintf("Recommended data disk for %s (%s)", ng.Name, label),
			// Zone stays empty at recommendation time; migration binds VM subnet zone before creation.
			Zone: "",
		})
		ids = append(ids, name)
		if r.Clamped && r.Warning != "" {
			warnings = append(warnings, fmt.Sprintf("DataDisk %s: %s", name, r.Warning))
		}
	}

	ng.DataDiskIds = ids
	return reqs, warnings, nil
}
