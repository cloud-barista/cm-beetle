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
	"strings"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/migration"
	"github.com/cloud-barista/cm-beetle/pkg/ratelimit"
	"github.com/labstack/echo/v4"
	"github.com/rs/zerolog/log"
)

// AttachDetachDataDiskReq holds the DataDisk ID for attach or detach node operations.
type AttachDetachDataDiskReq struct {
	DataDiskId string `json:"dataDiskId" validate:"required"`
}

func parseBoolQueryParam(c echo.Context, name string, defaultVal bool) (bool, error) {
	raw := strings.TrimSpace(c.QueryParam(name))
	if raw == "" {
		return defaultVal, nil
	}
	switch strings.ToLower(raw) {
	case "true":
		return true, nil
	case "false":
		return false, nil
	default:
		return false, fmt.Errorf("query parameter '%s' must be 'true' or 'false' (got: %s)", name, raw)
	}
}

func handleDataDiskError(c echo.Context, action string, err error) error {
	if retryAfter, ok := ratelimit.RetryAfter(err); ok {
		c.Response().Header().Set("Retry-After", fmt.Sprintf("%d", ratelimit.RetryAfterSeconds(retryAfter)))
		return c.JSON(http.StatusServiceUnavailable, model.SimpleErrorResponse(
			"Too many requests to the underlying infrastructure provider; retry after the given time"))
	}

	msg := err.Error()
	lower := strings.ToLower(msg)
	if strings.Contains(lower, "not found") || strings.Contains(lower, "does not exist") || strings.Contains(lower, "failed to find") || strings.Contains(lower, "404") {
		return c.JSON(http.StatusNotFound, model.SimpleErrorResponse(msg))
	}
	if strings.Contains(lower, "currently attached") || strings.Contains(lower, "force=true") {
		return c.JSON(http.StatusConflict, model.SimpleErrorResponse(msg))
	}
	if strings.Contains(lower, "must be") || strings.Contains(lower, "does not support") || strings.Contains(lower, "invalid") {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse(msg))
	}

	log.Error().Err(err).Msgf("failed to %s", action)
	return c.JSON(http.StatusInternalServerError, model.SimpleErrorResponse(msg))
}

// CreateDataDisk godoc
// @ID CreateDataDisk
// @Summary Create or register a DataDisk
// @Description Create or register a standalone DataDisk in the given namespace.
// @Tags [Migration] Infrastructure Resources
// @Accept  json
// @Produce  json
// @Param nsId path string true "Namespace ID" default(mig01)
// @Param option query string false "Option (register for existing CSP disk)" Enums(register)
// @Param dataDiskReq body cloudmodel.DataDiskReq true "DataDisk creation or registration specification"
// @Success 201 {object} model.ApiResponse[cloudmodel.DataDiskInfo] "Successfully created or registered DataDisk"
// @Failure 400 {object} model.ApiResponse[any] "Invalid request parameters"
// @Failure 500 {object} model.ApiResponse[any] "Internal server error"
// @Router /migration/ns/{nsId}/resources/dataDisk [post]
func CreateDataDisk(c echo.Context) error {
	nsId := strings.TrimSpace(c.Param("nsId"))
	if nsId == "" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("nsId is required"))
	}
	option := strings.TrimSpace(c.QueryParam("option"))
	if option != "" && option != "register" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("option must be empty or 'register'"))
	}

	var req cloudmodel.DataDiskReq
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("Invalid request format"))
	}
	if strings.TrimSpace(req.Name) == "" || strings.TrimSpace(req.ConnectionName) == "" || req.DiskSize <= 0 {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("name, connectionName, and positive diskSize are required"))
	}

	info, err := migration.CreateDataDisk(c.Request().Context(), nsId, option, req)
	if err != nil {
		return handleDataDiskError(c, "create dataDisk", err)
	}
	return c.JSON(http.StatusCreated, model.SuccessResponse(info))
}

// ListDataDisks godoc
// @ID ListDataDisks
// @Summary List DataDisks
// @Description List all DataDisks in a namespace.
// @Tags [Migration] Infrastructure Resources
// @Produce  json
// @Param nsId path string true "Namespace ID" default(mig01)
// @Success 200 {object} model.ApiResponse[[]cloudmodel.DataDiskInfo] "Successfully listed DataDisks"
// @Failure 400 {object} model.ApiResponse[any] "Invalid request parameters"
// @Failure 500 {object} model.ApiResponse[any] "Internal server error"
// @Router /migration/ns/{nsId}/resources/dataDisk [get]
func ListDataDisks(c echo.Context) error {
	nsId := strings.TrimSpace(c.Param("nsId"))
	if nsId == "" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("nsId is required"))
	}

	items, err := migration.ListDataDisks(c.Request().Context(), nsId)
	if err != nil {
		return handleDataDiskError(c, "list dataDisks", err)
	}
	return c.JSON(http.StatusOK, model.SuccessResponse(items))
}

// GetDataDisk godoc
// @ID GetDataDisk
// @Summary Get DataDisk details
// @Description Retrieve details for a specific DataDisk in a namespace.
// @Tags [Migration] Infrastructure Resources
// @Produce  json
// @Param nsId path string true "Namespace ID" default(mig01)
// @Param dataDiskId path string true "DataDisk ID"
// @Success 200 {object} model.ApiResponse[cloudmodel.DataDiskInfo] "Successfully retrieved DataDisk"
// @Failure 404 {object} model.ApiResponse[any] "DataDisk not found"
// @Router /migration/ns/{nsId}/resources/dataDisk/{dataDiskId} [get]
func GetDataDisk(c echo.Context) error {
	nsId := strings.TrimSpace(c.Param("nsId"))
	dataDiskId := strings.TrimSpace(c.Param("dataDiskId"))
	if nsId == "" || dataDiskId == "" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("nsId and dataDiskId are required"))
	}

	info, err := migration.GetDataDisk(c.Request().Context(), nsId, dataDiskId)
	if err != nil {
		return handleDataDiskError(c, "get dataDisk", err)
	}
	return c.JSON(http.StatusOK, model.SuccessResponse(info))
}

// UpsizeDataDisk godoc
// @ID UpsizeDataDisk
// @Summary Upsize a DataDisk
// @Description Expand a DataDisk to a larger size after CSP and size validation.
// @Tags [Migration] Infrastructure Resources
// @Accept  json
// @Produce  json
// @Param nsId path string true "Namespace ID" default(mig01)
// @Param dataDiskId path string true "DataDisk ID"
// @Param dataDiskUpsizeReq body cloudmodel.DataDiskUpsizeReq true "Upsize request"
// @Success 200 {object} model.ApiResponse[cloudmodel.DataDiskInfo] "Successfully upsized DataDisk"
// @Failure 400 {object} model.ApiResponse[any] "Invalid request or unsupported upsize"
// @Failure 404 {object} model.ApiResponse[any] "DataDisk not found"
// @Router /migration/ns/{nsId}/resources/dataDisk/{dataDiskId} [put]
func UpsizeDataDisk(c echo.Context) error {
	nsId := strings.TrimSpace(c.Param("nsId"))
	dataDiskId := strings.TrimSpace(c.Param("dataDiskId"))
	if nsId == "" || dataDiskId == "" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("nsId and dataDiskId are required"))
	}

	var req cloudmodel.DataDiskUpsizeReq
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("Invalid request format"))
	}
	if req.DiskSize <= 0 {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("diskSize must be greater than 0"))
	}

	info, err := migration.UpsizeDataDisk(c.Request().Context(), nsId, dataDiskId, req)
	if err != nil {
		return handleDataDiskError(c, "upsize dataDisk", err)
	}
	return c.JSON(http.StatusOK, model.SuccessResponse(info))
}

// DeleteDataDisk godoc
// @ID DeleteDataDisk
// @Summary Delete a DataDisk
// @Description Delete a DataDisk (blocks if attached unless force=true is supplied).
// @Tags [Migration] Infrastructure Resources
// @Produce  json
// @Param nsId path string true "Namespace ID" default(mig01)
// @Param dataDiskId path string true "DataDisk ID"
// @Param force query bool false "Force detach and delete if currently attached" default(false)
// @Success 200 {object} model.ApiResponse[any] "Successfully deleted DataDisk"
// @Failure 400 {object} model.ApiResponse[any] "Invalid request parameters"
// @Failure 409 {object} model.ApiResponse[any] "DataDisk is currently attached"
// @Router /migration/ns/{nsId}/resources/dataDisk/{dataDiskId} [delete]
func DeleteDataDisk(c echo.Context) error {
	nsId := strings.TrimSpace(c.Param("nsId"))
	dataDiskId := strings.TrimSpace(c.Param("dataDiskId"))
	if nsId == "" || dataDiskId == "" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("nsId and dataDiskId are required"))
	}

	force, err := parseBoolQueryParam(c, "force", false)
	if err != nil {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse(err.Error()))
	}

	msg, err := migration.DeleteDataDisk(c.Request().Context(), nsId, dataDiskId, force)
	if err != nil {
		return handleDataDiskError(c, "delete dataDisk", err)
	}
	return c.JSON(http.StatusOK, model.SuccessResponseWithMessage(msg, msg.Message))
}

// ListAvailableNodeDataDisks godoc
// @ID ListAvailableNodeDataDisks
// @Summary List available DataDisks for a Node
// @Description List DataDisks that can be attached to the target Node.
// @Tags [Migration] Infrastructure Resources
// @Produce  json
// @Param nsId path string true "Namespace ID" default(mig01)
// @Param infraId path string true "Infra ID"
// @Param nodeId path string true "Node ID"
// @Success 200 {object} model.ApiResponse[[]cloudmodel.DataDiskInfo] "Successfully listed attachable DataDisks"
// @Router /migration/ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk [get]
func ListAvailableNodeDataDisks(c echo.Context) error {
	nsId := strings.TrimSpace(c.Param("nsId"))
	infraId := strings.TrimSpace(c.Param("infraId"))
	nodeId := strings.TrimSpace(c.Param("nodeId"))
	if nsId == "" || infraId == "" || nodeId == "" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("nsId, infraId, and nodeId are required"))
	}

	items, err := migration.ListAvailableNodeDataDisks(c.Request().Context(), nsId, infraId, nodeId)
	if err != nil {
		return handleDataDiskError(c, "list available node dataDisks", err)
	}
	return c.JSON(http.StatusOK, model.SuccessResponse(items))
}

// ProvisionNodeDataDisk godoc
// @ID ProvisionNodeDataDisk
// @Summary Provision and attach a new DataDisk to a Node
// @Description Dynamically create a new DataDisk and attach it to the target Node.
// @Tags [Migration] Infrastructure Resources
// @Accept  json
// @Produce  json
// @Param nsId path string true "Namespace ID" default(mig01)
// @Param infraId path string true "Infra ID"
// @Param nodeId path string true "Node ID"
// @Param dataDiskNodeReq body cloudmodel.DataDiskNodeReq true "Node DataDisk provisioning request"
// @Success 201 {object} model.ApiResponse[cloudmodel.NodeInfo] "Successfully provisioned and attached DataDisk"
// @Router /migration/ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk [post]
func ProvisionNodeDataDisk(c echo.Context) error {
	nsId := strings.TrimSpace(c.Param("nsId"))
	infraId := strings.TrimSpace(c.Param("infraId"))
	nodeId := strings.TrimSpace(c.Param("nodeId"))
	if nsId == "" || infraId == "" || nodeId == "" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("nsId, infraId, and nodeId are required"))
	}

	var req cloudmodel.DataDiskNodeReq
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("Invalid request format"))
	}
	if strings.TrimSpace(req.Name) == "" || req.DiskSize <= 0 {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("name and positive diskSize are required"))
	}

	node, err := migration.ProvisionNodeDataDisk(c.Request().Context(), nsId, infraId, nodeId, req)
	if err != nil {
		return handleDataDiskError(c, "provision node dataDisk", err)
	}
	return c.JSON(http.StatusCreated, model.SuccessResponse(node))
}

// AttachDetachNodeDataDisk godoc
// @ID AttachDetachNodeDataDisk
// @Summary Attach or detach a DataDisk on a Node
// @Description Attach or detach an existing DataDisk to or from the target Node.
// @Tags [Migration] Infrastructure Resources
// @Accept  json
// @Produce  json
// @Param nsId path string true "Namespace ID" default(mig01)
// @Param infraId path string true "Infra ID"
// @Param nodeId path string true "Node ID"
// @Param option query string true "Action option (attach or detach)" Enums(attach,detach)
// @Param force query bool false "Force detach if applicable" default(false)
// @Param attachDetachReq body AttachDetachDataDiskReq true "DataDisk ID payload"
// @Success 200 {object} model.ApiResponse[cloudmodel.NodeInfo] "Successfully updated Node DataDisk attachment"
// @Router /migration/ns/{nsId}/infra/{infraId}/node/{nodeId}/dataDisk [put]
func AttachDetachNodeDataDisk(c echo.Context) error {
	nsId := strings.TrimSpace(c.Param("nsId"))
	infraId := strings.TrimSpace(c.Param("infraId"))
	nodeId := strings.TrimSpace(c.Param("nodeId"))
	if nsId == "" || infraId == "" || nodeId == "" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("nsId, infraId, and nodeId are required"))
	}

	option := strings.ToLower(strings.TrimSpace(c.QueryParam("option")))
	if option != "attach" && option != "detach" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("option query parameter must be 'attach' or 'detach'"))
	}

	force, err := parseBoolQueryParam(c, "force", false)
	if err != nil {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse(err.Error()))
	}

	var req AttachDetachDataDiskReq
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("Invalid request format"))
	}
	if strings.TrimSpace(req.DataDiskId) == "" {
		return c.JSON(http.StatusBadRequest, model.SimpleErrorResponse("dataDiskId is required"))
	}

	node, err := migration.AttachDetachNodeDataDisk(c.Request().Context(), nsId, infraId, nodeId, option, force, req.DataDiskId)
	if err != nil {
		return handleDataDiskError(c, option+" node dataDisk", err)
	}
	return c.JSON(http.StatusOK, model.SuccessResponse(node))
}
