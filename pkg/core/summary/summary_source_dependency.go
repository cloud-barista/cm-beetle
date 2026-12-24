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
	"net"
	"sort"
	"strings"

	onpremisemodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
)

// DependencyAnalysisResult captures resolved internal server-to-server edges and external dependencies.
type DependencyAnalysisResult struct {
	InternalEdges        []InternalDependencyEdge `json:"internalEdges"`
	ExternalDependencies []ExternalDependency     `json:"externalDependencies"`
	UnresolvedCount      int                      `json:"unresolvedCount"`
}

// InternalDependencyEdge describes an outbound dependency between two known on-premise nodes.
type InternalDependencyEdge struct {
	SourceMachineId   string `json:"sourceMachineId"`
	SourceHostname    string `json:"sourceHostname"`
	TargetMachineId   string `json:"targetMachineId"`
	TargetHostname    string `json:"targetHostname"`
	Protocol          string `json:"protocol"`
	ProcessName       string `json:"processName,omitempty"`
	DstIP             string `json:"dstIP"`
	DstPort           int    `json:"dstPort"`
	TargetProcessName string `json:"targetProcessName,omitempty"`
	ConnectionCount   int    `json:"connectionCount"`
}

// ExternalDependency describes an outbound dependency targeting an external or unresolved IP endpoint.
type ExternalDependency struct {
	SourceMachineId string `json:"sourceMachineId"`
	SourceHostname  string `json:"sourceHostname"`
	Protocol        string `json:"protocol"`
	ProcessName     string `json:"processName,omitempty"`
	DstIP           string `json:"dstIP"`
	DstPort         int    `json:"dstPort"`
	ConnectionCount int    `json:"connectionCount"`
}

func parseCanonicalIP(raw string) (net.IP, bool) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || strings.EqualFold(trimmed, "localhost") {
		return nil, false
	}
	if strings.Contains(trimmed, "/") {
		ip, _, err := net.ParseCIDR(trimmed)
		if err != nil || ip == nil {
			return nil, false
		}
		return ip, true
	}
	ip := net.ParseIP(trimmed)
	if ip == nil {
		return nil, false
	}
	return ip, true
}

func matchTargetListeningProcess(target onpremisemodel.NodeProperty, protocol string, port int) string {
	for _, lp := range target.ListeningPorts {
		if lp.Port != port {
			continue
		}
		lpProto := strings.ToLower(strings.TrimSpace(lp.Protocol))
		if lpProto == "" || protocol == "" || lpProto == protocol {
			return strings.TrimSpace(lp.ProcessName)
		}
	}
	return ""
}

// AnalyzeNodeDependencies resolves OutboundPeers against known node IPs and ListeningPorts.
func AnalyzeNodeDependencies(srcInfra onpremisemodel.OnpremInfra) DependencyAnalysisResult {
	ipToNode := make(map[string]*onpremisemodel.NodeProperty)
	for i := range srcInfra.Nodes {
		node := &srcInfra.Nodes[i]
		for _, nic := range node.Interfaces {
			for _, cidr := range nic.IPv4CidrBlocks {
				if ip, ok := parseCanonicalIP(cidr); ok && !ip.IsLoopback() && !ip.IsUnspecified() {
					ipToNode[ip.String()] = node
				}
			}
			for _, cidr := range nic.IPv6CidrBlocks {
				if ip, ok := parseCanonicalIP(cidr); ok && !ip.IsLoopback() && !ip.IsUnspecified() {
					ipToNode[ip.String()] = node
				}
			}
		}
	}

	result := DependencyAnalysisResult{
		InternalEdges:        []InternalDependencyEdge{},
		ExternalDependencies: []ExternalDependency{},
	}

	for _, src := range srcInfra.Nodes {
		for _, peer := range src.OutboundPeers {
			ip, ok := parseCanonicalIP(peer.DstIP)
			if !ok {
				if !strings.EqualFold(strings.TrimSpace(peer.DstIP), "localhost") && strings.TrimSpace(peer.DstIP) != "" {
					proto := strings.ToLower(strings.TrimSpace(peer.Protocol))
					result.ExternalDependencies = append(result.ExternalDependencies, ExternalDependency{
						SourceMachineId: src.MachineId,
						SourceHostname:  src.Hostname,
						Protocol:        proto,
						ProcessName:     strings.TrimSpace(peer.ProcessName),
						DstIP:           strings.TrimSpace(peer.DstIP),
						DstPort:         peer.DstPort,
						ConnectionCount: peer.ConnectionCount,
					})
				}
				continue
			}
			if ip.IsLoopback() || ip.IsUnspecified() {
				continue
			}

			proto := strings.ToLower(strings.TrimSpace(peer.Protocol))
			canonicalDst := ip.String()
			target, found := ipToNode[canonicalDst]
			if found && target.MachineId == src.MachineId {
				// Exclude intra-node self connections.
				continue
			}

			if found {
				result.InternalEdges = append(result.InternalEdges, InternalDependencyEdge{
					SourceMachineId:   src.MachineId,
					SourceHostname:    src.Hostname,
					TargetMachineId:   target.MachineId,
					TargetHostname:    target.Hostname,
					Protocol:          proto,
					ProcessName:       strings.TrimSpace(peer.ProcessName),
					DstIP:             canonicalDst,
					DstPort:           peer.DstPort,
					TargetProcessName: matchTargetListeningProcess(*target, proto, peer.DstPort),
					ConnectionCount:   peer.ConnectionCount,
				})
			} else {
				result.ExternalDependencies = append(result.ExternalDependencies, ExternalDependency{
					SourceMachineId: src.MachineId,
					SourceHostname:  src.Hostname,
					Protocol:        proto,
					ProcessName:     strings.TrimSpace(peer.ProcessName),
					DstIP:           canonicalDst,
					DstPort:         peer.DstPort,
					ConnectionCount: peer.ConnectionCount,
				})
			}
		}
	}

	sort.Slice(result.InternalEdges, func(i, j int) bool {
		a, b := result.InternalEdges[i], result.InternalEdges[j]
		if a.SourceMachineId != b.SourceMachineId {
			return a.SourceMachineId < b.SourceMachineId
		}
		if a.TargetMachineId != b.TargetMachineId {
			return a.TargetMachineId < b.TargetMachineId
		}
		if a.DstPort != b.DstPort {
			return a.DstPort < b.DstPort
		}
		if a.Protocol != b.Protocol {
			return a.Protocol < b.Protocol
		}
		return a.ProcessName < b.ProcessName
	})

	sort.Slice(result.ExternalDependencies, func(i, j int) bool {
		a, b := result.ExternalDependencies[i], result.ExternalDependencies[j]
		if a.SourceMachineId != b.SourceMachineId {
			return a.SourceMachineId < b.SourceMachineId
		}
		if a.DstIP != b.DstIP {
			return a.DstIP < b.DstIP
		}
		if a.DstPort != b.DstPort {
			return a.DstPort < b.DstPort
		}
		if a.Protocol != b.Protocol {
			return a.Protocol < b.Protocol
		}
		return a.ProcessName < b.ProcessName
	})

	result.UnresolvedCount = len(result.ExternalDependencies)
	return result
}
