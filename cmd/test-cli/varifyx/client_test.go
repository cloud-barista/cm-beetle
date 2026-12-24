package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"reflect"
	"sync/atomic"
	"testing"

	"github.com/cloud-barista/cm-beetle/cmd/test-cli/internal/diversity"
)

func TestDiscoverDryRunTargets_DeterministicSortingAndEmptyEndpoint(t *testing.T) {
	var hits atomic.Int32
	tbSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		if r.URL.Path != "/tumblebug/provider/aws/region" {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"regions": [
				{"regionId": "us-east-1", "regionName": "us-east-1", "zones": ["us-east-1c", "us-east-1a"]},
				{"regionId": "ap-northeast-2", "regionName": "ap-northeast-2", "zones": ["ap-northeast-2c", "ap-northeast-2a"]},
				{"regionId": "ap-northeast-2", "regionName": "ap-northeast-2", "zones": ["ap-northeast-2a"]}
			]
		}`))
	}))
	defer tbSrv.Close()

	baseTargets := []diversity.TargetConfig{
		{CSP: "aws", Regions: []string{"ap-northeast-2"}, Enabled: true},
		{CSP: "azure", Regions: []string{"koreasouth"}, Enabled: false},
	}

	client, err := NewBeetleClient("http://localhost:8056", "", 10)
	if err != nil {
		t.Fatalf("NewBeetleClient failed: %v", err)
	}

	// Empty tumblebugEndpoint returns baseTargets without hitting the network.
	unchanged := client.DiscoverDryRunTargets(context.Background(), baseTargets)
	if got := hits.Load(); got != 0 {
		t.Errorf("expected 0 hits, got %d", got)
	}
	if !reflect.DeepEqual(unchanged[0].Regions, []string{"ap-northeast-2"}) {
		t.Errorf("expected unchanged regions [ap-northeast-2], got %v", unchanged[0].Regions)
	}

	// Configured tumblebugEndpoint discovers, deduplicates, and sorts regions and zones.
	client.SetTumblebugEndpoint(tbSrv.URL + "/tumblebug")
	discovered := client.DiscoverDryRunTargets(context.Background(), baseTargets)
	if got := hits.Load(); got != 1 {
		t.Errorf("expected 1 hit, got %d", got)
	}
	if !reflect.DeepEqual(discovered[0].Regions, []string{"ap-northeast-2", "us-east-1"}) {
		t.Errorf("expected discovered regions [ap-northeast-2 us-east-1], got %v", discovered[0].Regions)
	}
	if !reflect.DeepEqual(discovered[0].Zones, []string{"ap-northeast-2a", "ap-northeast-2c"}) {
		t.Errorf("expected discovered zones [ap-northeast-2a ap-northeast-2c], got %v", discovered[0].Zones)
	}
	if !reflect.DeepEqual(discovered[1].Regions, []string{"koreasouth"}) {
		t.Errorf("expected disabled target regions [koreasouth], got %v", discovered[1].Regions)
	}
}
