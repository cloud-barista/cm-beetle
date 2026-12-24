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

package controller

import (
	"fmt"
	"net/http"
	"net/url"
	"strings"

	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/disk"
	"github.com/cloud-barista/cm-beetle/pkg/ratelimit"
	"github.com/labstack/echo/v4"
	"github.com/rs/zerolog/log"
)

func handleDiskCatalogError(c echo.Context, err error) error {
	if retryAfter, ok := ratelimit.RetryAfter(err); ok {
		c.Response().Header().Set("Retry-After", fmt.Sprintf("%d", ratelimit.RetryAfterSeconds(retryAfter)))
		return c.JSON(http.StatusServiceUnavailable, model.SimpleErrorResponse(
			"Too many requests to CB-Tumblebug; retry after the given time"))
	}
	msg := err.Error()
	lower := strings.ToLower(msg)
	if strings.Contains(lower, "404") || strings.Contains(lower, "not found") {
		return c.JSON(http.StatusNotFound, model.SimpleErrorResponse(msg))
	}
	log.Error().Err(err).Msg("disk catalog request failed")
	return c.JSON(http.StatusInternalServerError, model.SimpleErrorResponse(msg))
}

// GetDiskSupport godoc
// @ID GetDiskSupport
// @Summary Get CSP disk type and size support rules
// @Description Query CB-Tumblebug CSP disk support constraints (root disk and data disk types and size rules).
// @Tags [Recommendation] Infrastructure
// @Produce  json
// @Param provider query string false "Cloud provider name (e.g., aws, azure, gcp)"
// @Param region query string false "Region name"
// @Param view query string false "Filter view (e.g., available)"
// @Success 200 {object} model.ApiResponse[any] "Successfully retrieved CSP disk support rules"
// @Failure 500 {object} model.ApiResponse[any] "Failed to query disk support"
// @Router /recommendation/disk/support [get]
func GetDiskSupport(c echo.Context) error {
	provider := strings.TrimSpace(c.QueryParam("provider"))
	if provider == "" {
		provider = strings.TrimSpace(c.QueryParam("providerName"))
	}
	region := strings.TrimSpace(c.QueryParam("region"))
	if region == "" {
		region = strings.TrimSpace(c.QueryParam("regionName"))
	}
	view := strings.TrimSpace(c.QueryParam("view"))

	resp, err := disk.DefaultCatalog().GetDiskSupport(c.Request().Context(), provider, region, view)
	if err != nil {
		return handleDiskCatalogError(c, err)
	}
	return c.JSON(http.StatusOK, model.SuccessResponse(resp))
}

// GetSpecDiskOptions godoc
// @ID GetSpecDiskOptions
// @Summary Get spec-scoped disk options
// @Description Query CB-Tumblebug disk type and size options scoped to a specific VM spec and optional OS image.
// @Tags [Recommendation] Infrastructure
// @Produce  json
// @Param specId path string true "VM Spec ID (URL-encoded if containing +)"
// @Param nsId query string false "Namespace ID" default(system)
// @Param imageId query string false "Optional OS Image ID"
// @Param osType query string false "Optional OS type hint"
// @Success 200 {object} model.ApiResponse[any] "Successfully retrieved spec disk options"
// @Failure 400 {object} model.ApiResponse[any] "Invalid request parameters"
// @Failure 404 {object} model.ApiResponse[any] "Spec or diskOptions API not found"
// @Router /recommendation/disk/specs/{specId}/options [get]
func GetSpecDiskOptions(c echo.Context) error {
	rawSpecId := c.Param("specId")
	specId, err := url.PathUnescape(rawSpecId)
	if err != nil {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("invalid URL encoding in specId"))
	}
	specId = strings.TrimSpace(specId)
	if specId == "" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("specId is required"))
	}

	nsId := strings.TrimSpace(c.QueryParam("nsId"))
	if nsId == "" {
		nsId = "system"
	}
	imageId := strings.TrimSpace(c.QueryParam("imageId"))
	osType := strings.TrimSpace(c.QueryParam("osType"))

	resp, err := disk.DefaultCatalog().GetSpecDiskOptions(c.Request().Context(), nsId, specId, imageId, osType)
	if err != nil {
		return handleDiskCatalogError(c, err)
	}
	return c.JSON(http.StatusOK, model.SuccessResponse(resp))
}
