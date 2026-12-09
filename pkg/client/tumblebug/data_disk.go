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

package tbclient

import (
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	"github.com/cloud-barista/cm-beetle/pkg/ratelimit"
	"github.com/go-resty/resty/v2"
)

type dataDiskListResponse struct {
	DataDisk []tbmodel.DataDiskInfo `json:"dataDisk"`
}

func checkDataDiskResponse(resp *resty.Response, err error, action string) error {
	if err != nil {
		return fmt.Errorf("failed to %s via CB-Tumblebug: %w", action, err)
	}
	if resp.IsError() {
		if resp.StatusCode() == http.StatusTooManyRequests {
			return &ratelimit.ErrLimited{RetryAfter: 2 * time.Second}
		}
		return newAPIError(resp)
	}
	return nil
}

func requireNonEmptyParam(name, val string) (string, error) {
	trimmed := strings.TrimSpace(val)
	if trimmed == "" {
		return "", fmt.Errorf("%s must not be empty", name)
	}
	return trimmed, nil
}

// CreateDataDisk creates or registers a DataDisk in CB-Tumblebug (POST /ns/{nsId}/resources/dataDisk).
func (s *Session) CreateDataDisk(nsId string, req tbmodel.DataDiskReq, option string) (tbmodel.DataDiskInfo, error) {
	var resBody tbmodel.DataDiskInfo
	ns, err := requireNonEmptyParam("nsId", nsId)
	if err != nil {
		return resBody, err
	}

	endpoint := fmt.Sprintf("/ns/%s/resources/dataDisk", url.PathEscape(ns))
	r := s.SetBody(&req).SetResult(&resBody)
	if opt := strings.TrimSpace(option); opt != "" {
		r = r.SetQueryParam("option", opt)
	}

	resp, err := r.Post(endpoint)
	if err := checkDataDiskResponse(resp, err, "create dataDisk"); err != nil {
		return resBody, err
	}
	return resBody, nil
}

// ReadDataDisk retrieves a DataDisk by ID from CB-Tumblebug (GET /ns/{nsId}/resources/dataDisk/{dataDiskId}).
func (s *Session) ReadDataDisk(nsId, dataDiskId string) (tbmodel.DataDiskInfo, error) {
	var resBody tbmodel.DataDiskInfo
	ns, err := requireNonEmptyParam("nsId", nsId)
	if err != nil {
		return resBody, err
	}
	diskId, err := requireNonEmptyParam("dataDiskId", dataDiskId)
	if err != nil {
		return resBody, err
	}

	endpoint := fmt.Sprintf("/ns/%s/resources/dataDisk/%s", url.PathEscape(ns), url.PathEscape(diskId))
	resp, err := s.SetResult(&resBody).Get(endpoint)
	if err := checkDataDiskResponse(resp, err, "read dataDisk"); err != nil {
		return resBody, err
	}
	return resBody, nil
}

// ReadAllDataDisk lists all DataDisks in a namespace from CB-Tumblebug (GET /ns/{nsId}/resources/dataDisk).
func (s *Session) ReadAllDataDisk(nsId string) ([]tbmodel.DataDiskInfo, error) {
	ns, err := requireNonEmptyParam("nsId", nsId)
	if err != nil {
		return nil, err
	}

	var resBody dataDiskListResponse
	endpoint := fmt.Sprintf("/ns/%s/resources/dataDisk", url.PathEscape(ns))
	resp, err := s.SetResult(&resBody).Get(endpoint)
	if err := checkDataDiskResponse(resp, err, "list dataDisks"); err != nil {
		return nil, err
	}
	return resBody.DataDisk, nil
}

// UpsizeDataDisk expands a DataDisk in CB-Tumblebug (PUT /ns/{nsId}/resources/dataDisk/{dataDiskId}).
func (s *Session) UpsizeDataDisk(nsId, dataDiskId string, req tbmodel.DataDiskUpsizeReq) (tbmodel.DataDiskInfo, error) {
	var resBody tbmodel.DataDiskInfo
	ns, err := requireNonEmptyParam("nsId", nsId)
	if err != nil {
		return resBody, err
	}
	diskId, err := requireNonEmptyParam("dataDiskId", dataDiskId)
	if err != nil {
		return resBody, err
	}

	endpoint := fmt.Sprintf("/ns/%s/resources/dataDisk/%s", url.PathEscape(ns), url.PathEscape(diskId))
	resp, err := s.SetBody(&req).SetResult(&resBody).Put(endpoint)
	if err := checkDataDiskResponse(resp, err, "upsize dataDisk"); err != nil {
		return resBody, err
	}
	return resBody, nil
}

// DeleteDataDisk deletes a DataDisk from CB-Tumblebug (DELETE /ns/{nsId}/resources/dataDisk/{dataDiskId}).
func (s *Session) DeleteDataDisk(nsId, dataDiskId string) (tbmodel.SimpleMsg, error) {
	var resBody tbmodel.SimpleMsg
	ns, err := requireNonEmptyParam("nsId", nsId)
	if err != nil {
		return resBody, err
	}
	diskId, err := requireNonEmptyParam("dataDiskId", dataDiskId)
	if err != nil {
		return resBody, err
	}

	endpoint := fmt.Sprintf("/ns/%s/resources/dataDisk/%s", url.PathEscape(ns), url.PathEscape(diskId))
	resp, err := s.SetResult(&resBody).Delete(endpoint)
	if err := checkDataDiskResponse(resp, err, "delete dataDisk"); err != nil {
		return resBody, err
	}
	return resBody, nil
}

// ReadAvailableNodeDataDisks lists attachable DataDisks for a Node (GET /ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk).
func (s *Session) ReadAvailableNodeDataDisks(nsId, infraId, nodeId string) ([]tbmodel.DataDiskInfo, error) {
	ns, err := requireNonEmptyParam("nsId", nsId)
	if err != nil {
		return nil, err
	}
	infra, err := requireNonEmptyParam("infraId", infraId)
	if err != nil {
		return nil, err
	}
	node, err := requireNonEmptyParam("nodeId", nodeId)
	if err != nil {
		return nil, err
	}

	var resBody dataDiskListResponse
	endpoint := fmt.Sprintf("/ns/%s/infra/%s/node/%s/dataDisk", url.PathEscape(ns), url.PathEscape(infra), url.PathEscape(node))
	resp, err := s.SetResult(&resBody).Get(endpoint)
	if err := checkDataDiskResponse(resp, err, "read available node dataDisks"); err != nil {
		return nil, err
	}
	return resBody.DataDisk, nil
}

// ProvisionNodeDataDisk creates and attaches a DataDisk to a Node (POST /ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk).
func (s *Session) ProvisionNodeDataDisk(nsId, infraId, nodeId string, req tbmodel.DataDiskNodeReq) (tbmodel.NodeInfo, error) {
	var resBody tbmodel.NodeInfo
	ns, err := requireNonEmptyParam("nsId", nsId)
	if err != nil {
		return resBody, err
	}
	infra, err := requireNonEmptyParam("infraId", infraId)
	if err != nil {
		return resBody, err
	}
	node, err := requireNonEmptyParam("nodeId", nodeId)
	if err != nil {
		return resBody, err
	}

	endpoint := fmt.Sprintf("/ns/%s/infra/%s/node/%s/dataDisk", url.PathEscape(ns), url.PathEscape(infra), url.PathEscape(node))
	resp, err := s.SetBody(&req).SetResult(&resBody).Post(endpoint)
	if err := checkDataDiskResponse(resp, err, "provision node dataDisk"); err != nil {
		return resBody, err
	}
	return resBody, nil
}

// AttachDetachNodeDataDisk attaches or detaches a DataDisk on a Node (PUT /ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk).
func (s *Session) AttachDetachNodeDataDisk(nsId, infraId, nodeId, option string, force bool, dataDiskId string) (tbmodel.NodeInfo, error) {
	var resBody tbmodel.NodeInfo
	ns, err := requireNonEmptyParam("nsId", nsId)
	if err != nil {
		return resBody, err
	}
	infra, err := requireNonEmptyParam("infraId", infraId)
	if err != nil {
		return resBody, err
	}
	node, err := requireNonEmptyParam("nodeId", nodeId)
	if err != nil {
		return resBody, err
	}
	diskId, err := requireNonEmptyParam("dataDiskId", dataDiskId)
	if err != nil {
		return resBody, err
	}
	opt := strings.ToLower(strings.TrimSpace(option))
	if opt != "attach" && opt != "detach" {
		return resBody, fmt.Errorf("option must be 'attach' or 'detach', got %q", option)
	}

	params := map[string]string{"option": opt}
	if force {
		params["force"] = "true"
	}

	endpoint := fmt.Sprintf("/ns/%s/infra/%s/node/%s/dataDisk", url.PathEscape(ns), url.PathEscape(infra), url.PathEscape(node))
	reqBody := tbmodel.AttachDetachDataDiskReq{DataDiskId: diskId}
	resp, err := s.SetQueryParams(params).SetBody(&reqBody).SetResult(&resBody).Put(endpoint)
	if err := checkDataDiskResponse(resp, err, fmt.Sprintf("%s node dataDisk", opt)); err != nil {
		return resBody, err
	}
	return resBody, nil
}
