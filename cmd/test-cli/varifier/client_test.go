package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"github.com/cloud-barista/cm-beetle/cmd/test-cli/internal/diversity"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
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
		{CSP: "aws", Regions: []string{"ap-northeast-2"}, Execute: true},
		{CSP: "azure", Regions: []string{"koreasouth"}, Execute: false},
	}

	client, err := NewBeetleClient("http://localhost:8056", "", 10)
	require.NoError(t, err)

	// Empty tumblebugEndpoint returns baseTargets without hitting the network.
	unchanged := client.DiscoverDryRunTargets(context.Background(), baseTargets)
	assert.Equal(t, int32(0), hits.Load())
	assert.Equal(t, []string{"ap-northeast-2"}, unchanged[0].Regions)

	// Configured tumblebugEndpoint discovers, deduplicates, and sorts regions and zones.
	client.SetTumblebugEndpoint(tbSrv.URL + "/tumblebug")
	discovered := client.DiscoverDryRunTargets(context.Background(), baseTargets)
	assert.Equal(t, int32(1), hits.Load())
	assert.Equal(t, []string{"ap-northeast-2", "us-east-1"}, discovered[0].Regions)
	assert.Equal(t, []string{"ap-northeast-2a", "ap-northeast-2c"}, discovered[0].Zones)
	assert.Equal(t, []string{"koreasouth"}, discovered[1].Regions)
}
