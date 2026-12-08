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

package summary

import (
	"testing"

	onpremisemodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestAnalyzeNodeDependencies(t *testing.T) {
	infra := onpremisemodel.OnpremInfra{
		Nodes: []onpremisemodel.NodeProperty{
			{
				Hostname:  "app-01",
				MachineId: "m-app-01",
				Interfaces: []onpremisemodel.NetworkInterfaceProperty{
					{Name: "lo", IPv4CidrBlocks: []string{"127.0.0.1/8"}},
					{Name: "eth0", IPv4CidrBlocks: []string{"10.0.1.10/24"}},
				},
				OutboundPeers: []onpremisemodel.OutboundPeerProperty{
					// Internal edge matching target ListeningPorts (with CIDR-mapped IP & uppercase proto)
					{Protocol: "TCP", ProcessName: "java", DstIP: "10.0.1.20", DstPort: 3306, ConnectionCount: 18},
					// Internal edge matching IPv6
					{Protocol: "tcp", ProcessName: "envoy", DstIP: "2001:db8::30", DstPort: 6379, ConnectionCount: 4},
					// Loopback & self edges should be filtered out
					{Protocol: "tcp", ProcessName: "java", DstIP: "127.0.0.1", DstPort: 8080, ConnectionCount: 2},
					{Protocol: "tcp", ProcessName: "java", DstIP: "10.0.1.10", DstPort: 9090, ConnectionCount: 1},
					// External dependency
					{Protocol: "TCP", ProcessName: "curl", DstIP: "52.94.236.248", DstPort: 443, ConnectionCount: 5},
				},
			},
			{
				Hostname:  "db-01",
				MachineId: "m-db-01",
				Interfaces: []onpremisemodel.NetworkInterfaceProperty{
					{Name: "eth0", IPv4CidrBlocks: []string{"10.0.1.20/24"}},
				},
				ListeningPorts: []onpremisemodel.ListeningPortProperty{
					{Protocol: "tcp", BindAddress: "0.0.0.0", Port: 3306, ProcessName: "mysqld"},
				},
			},
			{
				Hostname:  "cache-01",
				MachineId: "m-cache-01",
				Interfaces: []onpremisemodel.NetworkInterfaceProperty{
					{Name: "eth0", IPv6CidrBlocks: []string{"2001:db8::30/64"}},
				},
				ListeningPorts: []onpremisemodel.ListeningPortProperty{
					{Protocol: "tcp", BindAddress: "::", Port: 6379, ProcessName: "redis-server"},
				},
			},
		},
	}

	res := AnalyzeNodeDependencies(infra)

	require.Len(t, res.InternalEdges, 2)
	// Sorted deterministically by TargetMachineId ("m-cache-01" < "m-db-01")
	assert.Equal(t, "m-cache-01", res.InternalEdges[0].TargetMachineId)
	assert.Equal(t, "redis-server", res.InternalEdges[0].TargetProcessName)
	assert.Equal(t, "tcp", res.InternalEdges[0].Protocol)

	assert.Equal(t, "m-db-01", res.InternalEdges[1].TargetMachineId)
	assert.Equal(t, "mysqld", res.InternalEdges[1].TargetProcessName)
	assert.Equal(t, 18, res.InternalEdges[1].ConnectionCount)

	require.Len(t, res.ExternalDependencies, 1)
	assert.Equal(t, 1, res.UnresolvedCount)
	assert.Equal(t, "52.94.236.248", res.ExternalDependencies[0].DstIP)
	assert.Equal(t, 443, res.ExternalDependencies[0].DstPort)
	assert.Equal(t, "tcp", res.ExternalDependencies[0].Protocol)

	// Empty input yields non-nil empty slices.
	empty := AnalyzeNodeDependencies(onpremisemodel.OnpremInfra{})
	assert.NotNil(t, empty.InternalEdges)
	assert.NotNil(t, empty.ExternalDependencies)
	assert.Empty(t, empty.InternalEdges)
	assert.Empty(t, empty.ExternalDependencies)
	assert.Equal(t, 0, empty.UnresolvedCount)
}
