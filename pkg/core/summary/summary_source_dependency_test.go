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

	if len(res.InternalEdges) != 2 {
		t.Fatalf("got %d InternalEdges, want 2", len(res.InternalEdges))
	}
	// Sorted deterministically by TargetMachineId ("m-cache-01" < "m-db-01")
	if res.InternalEdges[0].TargetMachineId != "m-cache-01" {
		t.Errorf("got TargetMachineId %q, want %q", res.InternalEdges[0].TargetMachineId, "m-cache-01")
	}
	if res.InternalEdges[0].TargetProcessName != "redis-server" {
		t.Errorf("got TargetProcessName %q, want %q", res.InternalEdges[0].TargetProcessName, "redis-server")
	}
	if res.InternalEdges[0].Protocol != "tcp" {
		t.Errorf("got Protocol %q, want %q", res.InternalEdges[0].Protocol, "tcp")
	}

	if res.InternalEdges[1].TargetMachineId != "m-db-01" {
		t.Errorf("got TargetMachineId %q, want %q", res.InternalEdges[1].TargetMachineId, "m-db-01")
	}
	if res.InternalEdges[1].TargetProcessName != "mysqld" {
		t.Errorf("got TargetProcessName %q, want %q", res.InternalEdges[1].TargetProcessName, "mysqld")
	}
	if res.InternalEdges[1].ConnectionCount != 18 {
		t.Errorf("got ConnectionCount %d, want 18", res.InternalEdges[1].ConnectionCount)
	}

	if len(res.ExternalDependencies) != 1 {
		t.Fatalf("got %d ExternalDependencies, want 1", len(res.ExternalDependencies))
	}
	if res.UnresolvedCount != 1 {
		t.Errorf("got UnresolvedCount %d, want 1", res.UnresolvedCount)
	}
	if res.ExternalDependencies[0].DstIP != "52.94.236.248" {
		t.Errorf("got DstIP %q, want %q", res.ExternalDependencies[0].DstIP, "52.94.236.248")
	}
	if res.ExternalDependencies[0].DstPort != 443 {
		t.Errorf("got DstPort %d, want 443", res.ExternalDependencies[0].DstPort)
	}
	if res.ExternalDependencies[0].Protocol != "tcp" {
		t.Errorf("got Protocol %q, want %q", res.ExternalDependencies[0].Protocol, "tcp")
	}

	// Empty input yields non-nil empty slices.
	empty := AnalyzeNodeDependencies(onpremisemodel.OnpremInfra{})
	if empty.InternalEdges == nil {
		t.Errorf("expected non-nil empty.InternalEdges")
	}
	if empty.ExternalDependencies == nil {
		t.Errorf("expected non-nil empty.ExternalDependencies")
	}
	if len(empty.InternalEdges) != 0 {
		t.Errorf("got %d InternalEdges, want 0", len(empty.InternalEdges))
	}
	if len(empty.ExternalDependencies) != 0 {
		t.Errorf("got %d ExternalDependencies, want 0", len(empty.ExternalDependencies))
	}
	if empty.UnresolvedCount != 0 {
		t.Errorf("got UnresolvedCount %d, want 0", empty.UnresolvedCount)
	}
}
