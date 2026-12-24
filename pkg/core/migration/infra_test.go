package migration

import (
	"context"
	"encoding/json"
	"net/http"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
)

func TestCheckSSHReadinessWithDetails_InvalidParamsAndNoBusyLoop(t *testing.T) {
	ctx := context.Background()

	if _, err := CheckSSHReadinessWithDetails(ctx, "mig01", "infra-01", 0, time.Second); err == nil || !strings.Contains(err.Error(), "must be positive") {
		t.Fatalf("expected error for non-positive maxWaitTime, got: %v", err)
	}
	if _, err := CheckSSHReadinessWithDetails(ctx, "mig01", "infra-01", time.Second, 0); err == nil || !strings.Contains(err.Error(), "must be positive") {
		t.Fatalf("expected error for non-positive checkInterval, got: %v", err)
	}

	canceledCtx, cancel := context.WithCancel(ctx)
	cancel()
	if _, err := CheckSSHReadinessWithDetails(canceledCtx, "mig01", "infra-01", 100*time.Millisecond, 50*time.Millisecond); err == nil {
		t.Fatalf("expected canceled context to return error")
	}
}

func TestDeleteInfra_RefinePreservesSharedResources(t *testing.T) {
	var (
		mu             sync.Mutex
		calledRequests []string
	)
	withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		calledRequests = append(calledRequests, r.Method+" "+r.URL.RequestURI())
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/ns/mig01/infra/infra01":
			_ = json.NewEncoder(w).Encode(tbmodel.InfraInfo{
				Id: "infra01",
				Node: []tbmodel.NodeInfo{
					{
						Id:               "ng-1-1",
						VNetId:           "vnet-01",
						SshKeyId:         "ssh-01",
						SecurityGroupIds: []string{"sg-01"},
						DataDiskIds:      []string{"dd-01"},
					},
				},
			})
		case r.Method == http.MethodDelete && r.URL.Path == "/ns/mig01/infra/infra01":
			if gotOpt := r.URL.Query().Get("option"); gotOpt != "refine" {
				t.Errorf("got option %q, want %q", gotOpt, "refine")
			}
			_ = json.NewEncoder(w).Encode(tbmodel.IdList{IdList: []string{"ng-1-2"}})
		default:
			t.Fatalf("unexpected Tumblebug call during refine: %s %s", r.Method, r.URL.RequestURI())
		}
	})

	msg, err := DeleteInfra(context.Background(), "mig01", "infra01", "refine", true)
	if err != nil {
		t.Fatalf("DeleteInfra failed: %v", err)
	}
	if !strings.Contains(msg.Message, "refined successfully") {
		t.Errorf("got Message %q, want substring %q", msg.Message, "refined successfully")
	}

	mu.Lock()
	defer mu.Unlock()
	wantCalls := []string{
		"GET /ns/mig01/infra/infra01",
		"DELETE /ns/mig01/infra/infra01?option=refine",
	}
	if !reflect.DeepEqual(calledRequests, wantCalls) {
		t.Errorf("got calledRequests=%v, want %v", calledRequests, wantCalls)
	}
}

func TestCreateSecurityGroup_TencentSplitFailureCleansUpHalfCreatedSG(t *testing.T) {
	var (
		mu             sync.Mutex
		calledRequests []string
	)
	withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		calledRequests = append(calledRequests, r.Method+" "+r.URL.Path)
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/ns/mig01/resources/securityGroup":
			_ = json.NewEncoder(w).Encode(tbmodel.SecurityGroupInfo{Id: "sg-half-01"})
		case r.Method == http.MethodPost && r.URL.Path == "/ns/mig01/resources/securityGroup/sg-half-01/rules":
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(`{"message":"outbound rule rejected"}`))
		case r.Method == http.MethodDelete && r.URL.Path == "/ns/mig01/resources/securityGroup/sg-half-01":
			_ = json.NewEncoder(w).Encode(tbmodel.SimpleMsg{Message: "deleted"})
		default:
			t.Fatalf("unexpected Tumblebug call: %s %s", r.Method, r.URL.Path)
		}
	})

	rules := []tbmodel.FirewallRuleReq{
		{Direction: "inbound", Protocol: "tcp", Ports: "22", CIDR: "0.0.0.0/0"},
		{Direction: "outbound", Protocol: "tcp", Ports: "443", CIDR: "0.0.0.0/0"},
	}
	_, err := createSecurityGroup(context.Background(), "mig01", "tencent", tbmodel.SecurityGroupReq{
		Name:           "sg-half-01",
		ConnectionName: "tencent-ap-seoul",
		FirewallRules:  &rules,
	})
	if err == nil {
		t.Fatalf("expected error from createSecurityGroup")
	}
	if !strings.Contains(err.Error(), "incomplete SG cleaned up: true") {
		t.Errorf("got error %q, want substring %q", err.Error(), "incomplete SG cleaned up: true")
	}

	mu.Lock()
	defer mu.Unlock()
	wantCalls := []string{
		"POST /ns/mig01/resources/securityGroup",
		"POST /ns/mig01/resources/securityGroup/sg-half-01/rules",
		"DELETE /ns/mig01/resources/securityGroup/sg-half-01",
	}
	if !reflect.DeepEqual(calledRequests, wantCalls) {
		t.Errorf("got calledRequests=%v, want %v", calledRequests, wantCalls)
	}
}

func TestProvisionTargetDataDisks_ErrorIncludesInfraIdAndRecoveryHint(t *testing.T) {
	withMockTumblebug(t, func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
		_, _ = w.Write([]byte(`{"message":"disk quota exceeded"}`))
	})

	infraInfo := tbmodel.InfraInfo{
		Id: "infra01",
		Node: []tbmodel.NodeInfo{
			{Id: "ng-1-1", NodeGroupId: "ng-1", ConnectionName: "aws-ap-northeast-2"},
		},
	}
	targetDisks := []cloudmodel.DataDiskReq{
		{Name: "ng-1-dd-1", DiskType: "gp3", DiskSize: 100, ConnectionName: "aws-ap-northeast-2"},
	}
	ngManagedDisks := map[string][]string{"ng-1": {"ng-1-dd-1"}}

	err := provisionTargetDataDisks(context.Background(), "mig01", "infra01", infraInfo, targetDisks, ngManagedDisks)
	if err == nil {
		t.Fatalf("expected error from provisionTargetDataDisks")
	}
	for _, substr := range []string{
		"infra01",
		"ng-1-1",
		"ng-1-dd-1",
		"POST /migration/ns/mig01/infra/infra01/node/ng-1-1/dataDisk",
		"DELETE /migration/ns/mig01/infra/infra01",
	} {
		if !strings.Contains(err.Error(), substr) {
			t.Errorf("got error %q, want substring %q", err.Error(), substr)
		}
	}
}
