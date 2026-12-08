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
	"strings"
	"time"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	"github.com/cloud-barista/cm-beetle/pkg/ratelimit"
	"github.com/rs/zerolog/log"
)

// ReadDiskSupport retrieves static CSP disk support rules from CB-Tumblebug (GET /disk/support).
func (s *Session) ReadDiskSupport(providerName, regionName, view string) (tbmodel.DiskSupportResponse, error) {
	var emptyRet tbmodel.DiskSupportResponse
	var resBody tbmodel.DiskSupportResponse

	params := make(map[string]string)
	if v := strings.TrimSpace(providerName); v != "" {
		params["providerName"] = v
	}
	if v := strings.TrimSpace(regionName); v != "" {
		params["regionName"] = v
	}
	if v := strings.TrimSpace(view); v != "" {
		params["view"] = v
	}

	req := s.SetResult(&resBody)
	if len(params) > 0 {
		req = req.SetQueryParams(params)
	}

	resp, err := req.Get("/disk/support")
	if err != nil {
		log.Error().Err(err).Msg("Failed to read CSP disk support")
		return emptyRet, fmt.Errorf("failed to read CSP disk support from CB-Tumblebug: %w", err)
	}
	if resp.IsError() {
		if resp.StatusCode() == http.StatusTooManyRequests {
			return emptyRet, &ratelimit.ErrLimited{RetryAfter: 2 * time.Second}
		}
		if resp.StatusCode() == http.StatusNotFound {
			return emptyRet, fmt.Errorf("CB-Tumblebug disk support API unavailable (status: 404, requires CB-Tumblebug >= v0.14.0): %s", resp.String())
		}
		return emptyRet, fmt.Errorf("API request failed with status: %d, body: %s", resp.StatusCode(), resp.String())
	}

	return resBody, nil
}

// ReadSpecDiskOptions retrieves spec-scoped disk options from CB-Tumblebug (GET /ns/{nsId}/resources/spec/{specId}/diskOptions).
func (s *Session) ReadSpecDiskOptions(nsId, specId, imageId, osType, view string) (tbmodel.SpecDiskOptionsResponse, error) {
	var emptyRet tbmodel.SpecDiskOptionsResponse

	trimmedNs := strings.TrimSpace(nsId)
	trimmedSpec := strings.TrimSpace(specId)
	if trimmedNs == "" {
		return emptyRet, fmt.Errorf("nsId must not be empty when reading spec disk options")
	}
	if trimmedSpec == "" {
		return emptyRet, fmt.Errorf("specId must not be empty when reading spec disk options")
	}

	var resBody tbmodel.SpecDiskOptionsResponse
	endpoint := fmt.Sprintf("/ns/%s/resources/spec/%s/diskOptions", trimmedNs, trimmedSpec)

	params := make(map[string]string)
	if v := strings.TrimSpace(imageId); v != "" {
		params["imageId"] = v
	}
	if v := strings.TrimSpace(osType); v != "" {
		params["osType"] = v
	}
	if v := strings.TrimSpace(view); v != "" {
		params["view"] = v
	}

	req := s.SetResult(&resBody)
	if len(params) > 0 {
		req = req.SetQueryParams(params)
	}

	resp, err := req.Get(endpoint)
	if err != nil {
		log.Error().Err(err).Str("specId", trimmedSpec).Msg("Failed to read spec disk options")
		return emptyRet, fmt.Errorf("failed to read spec disk options (specId: %s): %w", trimmedSpec, err)
	}
	if resp.IsError() {
		if resp.StatusCode() == http.StatusTooManyRequests {
			return emptyRet, &ratelimit.ErrLimited{RetryAfter: 2 * time.Second}
		}
		if resp.StatusCode() == http.StatusNotFound {
			return emptyRet, fmt.Errorf("spec disk options not found for spec '%s' (404, verify spec/image existence or CB-Tumblebug >= v0.14.0): %s", trimmedSpec, resp.String())
		}
		return emptyRet, fmt.Errorf("API request failed with status: %d, body: %s", resp.StatusCode(), resp.String())
	}

	return resBody, nil
}
