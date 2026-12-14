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
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	restmodel "github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/pkg/core/report"
	"github.com/cloud-barista/cm-beetle/pkg/core/summary"
	"github.com/cloud-barista/cm-beetle/pkg/core/validation"
	"github.com/go-resty/resty/v2"
)

type mockBeetleState struct {
	mu                 sync.Mutex
	calls              []string
	failProvisionDisk  bool
	deletedInfra       bool
	deletedDataDisksQS string
	extraDiskAttached  bool
	extraDiskDeleted   bool
	extraDiskSize      int
}

func newMockBeetleServer(t *testing.T, st *mockBeetleState) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		st.mu.Lock()
		st.calls = append(st.calls, r.Method+" "+r.URL.Path+"?"+r.URL.RawQuery)
		st.mu.Unlock()

		w.Header().Set("Content-Type", "application/json")
		writeJSON := func(code int, v any) {
			w.WriteHeader(code)
			_ = json.NewEncoder(w).Encode(v)
		}

		path := r.URL.Path
		switch {
		case r.Method == http.MethodGet && path == "/beetle/recommendation/disk/support":
			writeJSON(http.StatusOK, restmodel.SuccessResponse(tbmodel.DiskSupportResponse{
				Supports: map[string]tbmodel.DiskCSPSupportInfo{
					"aws": {
						DiskTypes: []tbmodel.DiskTypeInfo{
							{
								DiskType: "gp3",
								DiskTypeRule: tbmodel.DiskTypeRule{
									DataDisk:       true,
									DataDiskSizeGB: &tbmodel.DiskSizeConstraint{Min: 1, Max: 16384},
								},
							},
						},
					},
				},
			}))

		case r.Method == http.MethodPost && path == "/beetle/summary/source/dependencies":
			writeJSON(http.StatusOK, restmodel.SuccessResponse(summary.DependencyAnalysisResult{
				InternalEdges: []summary.InternalDependencyEdge{
					{SourceHostname: "web-01", TargetHostname: "app-01", DstPort: 8080, Protocol: "tcp"},
					{SourceHostname: "app-01", TargetHostname: "db-01", DstPort: 5432, Protocol: "tcp"},
				},
				ExternalDependencies: []summary.ExternalDependency{
					{SourceHostname: "app-01", DstIP: "203.0.113.10", DstPort: 443, Protocol: "tcp"},
				},
			}))

		case r.Method == http.MethodPost && path == "/beetle/recommendation/infra":
			cand := cloudmodel.RecommendedInfra{
				TargetInfra: cloudmodel.InfraReq{
					Name: "infra-01",
					NodeGroups: []cloudmodel.CreateNodeGroupReq{
						{Name: "ng-web", SpecId: "aws+ap-northeast-2+t3.small", RootDiskType: "gp3", RootDiskSize: 50},
						{Name: "ng-app", SpecId: "aws+ap-northeast-2+t3.medium", RootDiskType: "gp3", RootDiskSize: 50, DataDiskIds: []string{"dd-app"}},
						{Name: "ng-db", SpecId: "aws+ap-northeast-2+t3.large", RootDiskType: "gp3", RootDiskSize: 50, DataDiskIds: []string{"dd-pg", "dd-arch"}},
					},
				},
				TargetDataDiskList: []cloudmodel.DataDiskReq{
					{Name: "dd-app", DiskType: "gp3", DiskSize: 50, ConnectionName: "aws-ap-northeast-2"},
					{Name: "dd-pg", DiskType: "gp3", DiskSize: 100, ConnectionName: "aws-ap-northeast-2"},
					{Name: "dd-arch", DiskType: "st1", DiskSize: 200, ConnectionName: "aws-ap-northeast-2"},
				},
			}
			writeJSON(http.StatusOK, restmodel.SuccessResponse([]cloudmodel.RecommendedInfra{cand}))

		case r.Method == http.MethodGet && strings.HasPrefix(path, "/beetle/recommendation/disk/specs/") && strings.HasSuffix(path, "/options"):
			writeJSON(http.StatusOK, restmodel.SuccessResponse(tbmodel.SpecDiskOptionsResponse{
				ProviderName: "aws",
			}))

		case r.Method == http.MethodPost && path == "/beetle/validation/ns/mig01/infra":
			var req cloudmodel.RecommendedInfra
			_ = json.NewDecoder(r.Body).Decode(&req)
			for _, dd := range req.TargetDataDiskList {
				if dd.DiskType == "invalid-disk-type-xyz" {
					writeJSON(http.StatusOK, restmodel.SuccessResponse(validation.ValidationResult{
						Valid: false,
						Issues: []validation.ValidationIssue{
							{Code: validation.CodeInvalidDataDiskType, Severity: validation.SeverityError, Message: "invalid diskType"},
						},
					}))
					return
				}
			}
			writeJSON(http.StatusOK, restmodel.SuccessResponse(validation.ValidationResult{Valid: true}))

		case r.Method == http.MethodPost && path == "/beetle/migration/ns/mig01/infra":
			writeJSON(http.StatusCreated, restmodel.SuccessResponse(cloudmodel.VmInfraInfo{
				InfraInfo: cloudmodel.InfraInfo{
					Id:   "dd01-infra-01",
					Name: "dd01-infra-01",
					Node: []cloudmodel.NodeInfo{
						{Id: "node-app-1", DataDiskIds: []string{"dd01-dd-app"}},
						{Id: "node-db-1", DataDiskIds: []string{"dd01-dd-pg", "dd01-dd-arch"}},
					},
				},
			}))

		case r.Method == http.MethodGet && path == "/beetle/migration/ns/mig01/infra/dd01-infra-01":
			writeJSON(http.StatusOK, restmodel.SuccessResponse(cloudmodel.VmInfraInfo{
				InfraInfo: cloudmodel.InfraInfo{
					Id: "dd01-infra-01",
					Node: []cloudmodel.NodeInfo{
						{Id: "node-app-1", DataDiskIds: []string{"dd01-dd-app"}},
						{Id: "node-db-1", DataDiskIds: []string{"dd01-dd-pg", "dd01-dd-arch"}},
					},
				},
			}))

		case r.Method == http.MethodGet && path == "/beetle/migration/ns/mig01/resources/dataDisk":
			st.mu.Lock()
			deleted := st.deletedInfra
			extraDeleted := st.extraDiskDeleted
			st.mu.Unlock()
			if deleted {
				writeJSON(http.StatusOK, restmodel.SuccessResponse([]cloudmodel.DataDiskInfo{}))
				return
			}
			items := []cloudmodel.DataDiskInfo{
				{Id: "dd01-dd-app", Name: "dd01-dd-app", DiskType: "gp3", DiskSize: 50},
			}
			if !extraDeleted && st.extraDiskSize > 0 {
				items = append(items, cloudmodel.DataDiskInfo{Id: "dd01-extra-dd", Name: "dd01-extra-dd", DiskType: "gp3", DiskSize: st.extraDiskSize})
			}
			writeJSON(http.StatusOK, restmodel.SuccessResponse(items))

		case r.Method == http.MethodPost && path == "/beetle/migration/ns/mig01/infra/dd01-infra-01/node/node-app-1/dataDisk":
			st.mu.Lock()
			fail := st.failProvisionDisk
			if !fail {
				st.extraDiskAttached = true
				st.extraDiskSize = 50
			}
			st.mu.Unlock()
			if fail {
				writeJSON(http.StatusInternalServerError, restmodel.SimpleErrorResponse("simulated provision failure"))
				return
			}
			writeJSON(http.StatusCreated, restmodel.SuccessResponse(cloudmodel.NodeInfo{Id: "node-app-1"}))

		case r.Method == http.MethodGet && path == "/beetle/migration/ns/mig01/resources/dataDisk/dd01-extra-dd":
			st.mu.Lock()
			deleted := st.extraDiskDeleted
			sz := st.extraDiskSize
			st.mu.Unlock()
			if deleted {
				writeJSON(http.StatusNotFound, restmodel.SimpleErrorResponse("not found"))
				return
			}
			writeJSON(http.StatusOK, restmodel.SuccessResponse(cloudmodel.DataDiskInfo{
				Id: "dd01-extra-dd", Name: "dd01-extra-dd", DiskType: "gp3", DiskSize: sz,
			}))

		case r.Method == http.MethodPut && path == "/beetle/migration/ns/mig01/resources/dataDisk/dd01-extra-dd":
			var req cloudmodel.DataDiskUpsizeReq
			_ = json.NewDecoder(r.Body).Decode(&req)
			st.mu.Lock()
			cur := st.extraDiskSize
			if req.DiskSize <= cur {
				st.mu.Unlock()
				writeJSON(http.StatusBadRequest, restmodel.SimpleErrorResponse("diskSize must be greater than current size"))
				return
			}
			st.extraDiskSize = req.DiskSize
			st.mu.Unlock()
			writeJSON(http.StatusOK, restmodel.SuccessResponse(cloudmodel.DataDiskInfo{
				Id: "dd01-extra-dd", Name: "dd01-extra-dd", DiskType: "gp3", DiskSize: req.DiskSize,
			}))

		case r.Method == http.MethodPut && path == "/beetle/migration/ns/mig01/infra/dd01-infra-01/node/node-app-1/dataDisk":
			opt := r.URL.Query().Get("option")
			st.mu.Lock()
			if opt == "detach" {
				st.extraDiskAttached = false
			} else if opt == "attach" {
				st.extraDiskAttached = true
			}
			st.mu.Unlock()
			writeJSON(http.StatusOK, restmodel.SuccessResponse(cloudmodel.NodeInfo{Id: "node-app-1"}))

		case r.Method == http.MethodGet && path == "/beetle/migration/ns/mig01/infra/dd01-infra-01/node/node-app-1/dataDisk":
			writeJSON(http.StatusOK, restmodel.SuccessResponse([]cloudmodel.DataDiskInfo{
				{Id: "dd01-extra-dd", Name: "dd01-extra-dd", DiskType: "gp3", DiskSize: st.extraDiskSize},
			}))

		case r.Method == http.MethodDelete && path == "/beetle/migration/ns/mig01/resources/dataDisk/dd01-extra-dd":
			force := r.URL.Query().Get("force") == "true"
			st.mu.Lock()
			attached := st.extraDiskAttached
			if attached && !force {
				st.mu.Unlock()
				writeJSON(http.StatusConflict, restmodel.SimpleErrorResponse("dataDisk is currently attached; pass force=true"))
				return
			}
			st.extraDiskAttached = false
			st.extraDiskDeleted = true
			st.mu.Unlock()
			writeJSON(http.StatusOK, restmodel.SimpleSuccessResponse("deleted"))

		case r.Method == http.MethodGet && path == "/beetle/summary/target/ns/mig01/infra/dd01-infra-01":
			writeJSON(http.StatusOK, restmodel.SuccessResponse(summary.TargetInfraSummary{
				ComputeResources: summary.SummaryComputeResources{
					Vms: []summary.SummaryVmInfo{
						{Name: "vm-1", RootDiskType: "gp3", RootDiskSize: 50},
					},
				},
			}))

		case r.Method == http.MethodPost && path == "/beetle/report/migration/ns/mig01/infra/dd01-infra-01":
			writeJSON(http.StatusOK, restmodel.SuccessResponse(report.MigrationReport{
				MigrationMappings: []report.SourceTargetMapping{
					{TargetVM: report.TargetVMBrief{InstanceName: "vm-1", RootDiskGB: 50, RootDiskType: "gp3", DataDiskCount: 1, DataDiskTotalGB: 50}},
				},
			}))

		case r.Method == http.MethodDelete && path == "/beetle/migration/ns/mig01/infra/dd01-infra-01":
			st.mu.Lock()
			st.deletedInfra = true
			st.deletedDataDisksQS = r.URL.Query().Get("deleteDataDisks")
			st.mu.Unlock()
			writeJSON(http.StatusOK, restmodel.SimpleSuccessResponse("deleted"))

		default:
			writeJSON(http.StatusNotFound, restmodel.SimpleErrorResponse("unhandled mock route: "+r.Method+" "+path))
		}
	}))
}

func TestRunnerReadOnlyFlow(t *testing.T) {
	st := &mockBeetleState{}
	srv := newMockBeetleServer(t, st)
	defer srv.Close()

	client := resty.New().SetBaseURL(srv.URL)
	runner := &Runner{Client: client, NamespaceID: "mig01", ReadOnly: true}
	rep := runner.RunCase(TestCase{Csp: "aws", Region: "ap-northeast-2", Name: "AWS-Seoul"}, "dd01", onpremmodel.OnpremInfra{})

	if !rep.Success {
		t.Fatalf("expected read-only run to pass, steps=%+v", rep.Steps)
	}
	if len(rep.Steps) != 4 {
		t.Fatalf("expected 4 steps, got %d", len(rep.Steps))
	}
	if st.deletedInfra {
		t.Errorf("read-only mode must not call migration or cleanup")
	}
}

func TestRunnerFullLifecycleFlow(t *testing.T) {
	st := &mockBeetleState{}
	srv := newMockBeetleServer(t, st)
	defer srv.Close()

	client := resty.New().SetBaseURL(srv.URL)
	runner := &Runner{Client: client, NamespaceID: "mig01", ReadOnly: false}
	rep := runner.RunCase(TestCase{Csp: "aws", Region: "ap-northeast-2", Name: "AWS-Seoul"}, "dd01", onpremmodel.OnpremInfra{})

	if !rep.Success {
		t.Fatalf("expected full lifecycle run to pass, steps=%+v", rep.Steps)
	}
	if len(rep.Steps) != 12 {
		t.Fatalf("expected 12 steps, got %d", len(rep.Steps))
	}
	if !st.deletedInfra {
		t.Errorf("expected deletedInfra to be true")
	}
	if st.deletedDataDisksQS != "true" {
		t.Errorf("expected deleteDataDisks=\"true\", got %q", st.deletedDataDisksQS)
	}
	if !st.extraDiskDeleted {
		t.Errorf("expected extraDiskDeleted to be true")
	}
}

func TestRunnerCleanupOnMidPipelineFailure(t *testing.T) {
	st := &mockBeetleState{failProvisionDisk: true}
	srv := newMockBeetleServer(t, st)
	defer srv.Close()

	client := resty.New().SetBaseURL(srv.URL)
	runner := &Runner{Client: client, NamespaceID: "mig01", ReadOnly: false}
	rep := runner.RunCase(TestCase{Csp: "aws", Region: "ap-northeast-2", Name: "AWS-Seoul"}, "dd01", onpremmodel.OnpremInfra{})

	if rep.Success {
		t.Errorf("expected rep.Success to be false")
	}
	if !st.deletedInfra {
		t.Errorf("defer cleanup must still terminate infra when Step 7 fails")
	}
	if st.deletedDataDisksQS != "true" {
		t.Errorf("expected deleteDataDisks=\"true\", got %q", st.deletedDataDisksQS)
	}
}
