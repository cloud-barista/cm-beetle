package recommendation

import (
	"testing"

	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
)

func TestSanitizeSourceNode_MissingOrZeroValues(t *testing.T) {
	rawNode := onpremmodel.NodeProperty{
		Hostname:  "test-zero-node",
		MachineId: "machine-zero-01",
		CPU: onpremmodel.CpuProperty{
			Architecture: "x86_64",
			Cpus:         0,
			Cores:        0,
			Threads:      0,
		},
		Memory: onpremmodel.MemoryProperty{
			Type:      "DDR4",
			TotalSize: 0,
		},
		RootDisk: onpremmodel.DiskProperty{
			Label:     "/",
			Type:      "SSD",
			TotalSize: 0,
		},
	}

	sanitized := SanitizeSourceNode(rawNode)

	// Verify that zero values are safely mitigated to minimum defaults.
	if sanitized.CPU.Cpus != uint32(1) {
		t.Errorf("got CPU.Cpus %d, want 1", sanitized.CPU.Cpus)
	}
	if sanitized.CPU.Cores != uint32(1) {
		t.Errorf("got CPU.Cores %d, want 1", sanitized.CPU.Cores)
	}
	if sanitized.CPU.Threads != uint32(1) {
		t.Errorf("got CPU.Threads %d, want 1", sanitized.CPU.Threads)
	}
	if sanitized.Memory.TotalSize != uint64(1) {
		t.Errorf("got Memory.TotalSize %d, want 1", sanitized.Memory.TotalSize)
	}
	if sanitized.RootDisk.TotalSize != uint64(0) {
		t.Errorf("got RootDisk.TotalSize %d, want 0 (leave unset for CSP image default)", sanitized.RootDisk.TotalSize)
	}
	if sanitized.Hostname != "test-zero-node" {
		t.Errorf("got Hostname %q, want %q", sanitized.Hostname, "test-zero-node")
	}
	if sanitized.MachineId != "machine-zero-01" {
		t.Errorf("got MachineId %q, want %q", sanitized.MachineId, "machine-zero-01")
	}
}

func TestSanitizeSourceNode_ValidValuesPreserved(t *testing.T) {
	validNode := onpremmodel.NodeProperty{
		Hostname:  "valid-worker-01",
		MachineId: "machine-valid-01",
		CPU: onpremmodel.CpuProperty{
			Architecture: "x86_64",
			Cpus:         2,
			Cores:        8,
			Threads:      16,
		},
		Memory: onpremmodel.MemoryProperty{
			Type:      "DDR4",
			TotalSize: 64,
		},
		RootDisk: onpremmodel.DiskProperty{
			Label:     "/",
			Type:      "SSD",
			TotalSize: 500,
		},
	}

	sanitized := SanitizeSourceNode(validNode)

	// Verify that valid node specifications are preserved without change.
	if sanitized.CPU.Cpus != uint32(2) {
		t.Errorf("got CPU.Cpus %d, want 2", sanitized.CPU.Cpus)
	}
	if sanitized.CPU.Cores != uint32(8) {
		t.Errorf("got CPU.Cores %d, want 8", sanitized.CPU.Cores)
	}
	if sanitized.CPU.Threads != uint32(16) {
		t.Errorf("got CPU.Threads %d, want 16", sanitized.CPU.Threads)
	}
	if sanitized.Memory.TotalSize != uint64(64) {
		t.Errorf("got Memory.TotalSize %d, want 64", sanitized.Memory.TotalSize)
	}
	if sanitized.RootDisk.TotalSize != uint64(500) {
		t.Errorf("got RootDisk.TotalSize %d, want 500", sanitized.RootDisk.TotalSize)
	}
}

func TestSanitizeSourceInfra(t *testing.T) {
	srcInfra := onpremmodel.OnpremInfra{
		Nodes: []onpremmodel.NodeProperty{
			{
				MachineId: "node-1",
				Memory:    onpremmodel.MemoryProperty{TotalSize: 0},
				CPU:       onpremmodel.CpuProperty{Cpus: 0},
			},
			{
				MachineId: "node-2",
				Memory:    onpremmodel.MemoryProperty{TotalSize: 32},
				CPU:       onpremmodel.CpuProperty{Cpus: 4, Cores: 4, Threads: 8},
				RootDisk:  onpremmodel.DiskProperty{TotalSize: 100},
			},
		},
	}

	sanitizedInfra := SanitizeSourceInfra(srcInfra)

	// Verify all nodes are properly processed in the infra.
	if len(sanitizedInfra.Nodes) != 2 {
		t.Errorf("got %d nodes, want 2", len(sanitizedInfra.Nodes))
	}
	if sanitizedInfra.Nodes[0].Memory.TotalSize != uint64(1) {
		t.Errorf("got Nodes[0].Memory.TotalSize %d, want 1", sanitizedInfra.Nodes[0].Memory.TotalSize)
	}
	if sanitizedInfra.Nodes[0].CPU.Cpus != uint32(1) {
		t.Errorf("got Nodes[0].CPU.Cpus %d, want 1", sanitizedInfra.Nodes[0].CPU.Cpus)
	}
	if sanitizedInfra.Nodes[1].Memory.TotalSize != uint64(32) {
		t.Errorf("got Nodes[1].Memory.TotalSize %d, want 32", sanitizedInfra.Nodes[1].Memory.TotalSize)
	}
	if sanitizedInfra.Nodes[1].CPU.Cpus != uint32(4) {
		t.Errorf("got Nodes[1].CPU.Cpus %d, want 4", sanitizedInfra.Nodes[1].CPU.Cpus)
	}
}

func TestSanitizeSourceInfra_EmptyNodes(t *testing.T) {
	emptyInfra := onpremmodel.OnpremInfra{
		Nodes: []onpremmodel.NodeProperty{},
	}

	sanitized := SanitizeSourceInfra(emptyInfra)

	// Verify that empty nodes slice is handled gracefully.
	if len(sanitized.Nodes) != 0 {
		t.Errorf("expected empty sanitized.Nodes, got %d", len(sanitized.Nodes))
	}
}

func TestSanitizeSourceNode_CrossRestore(t *testing.T) {
	// Threads are 0, Cores are 4: Threads should be restored to 4.
	nodeWithCoresOnly := onpremmodel.NodeProperty{
		CPU: onpremmodel.CpuProperty{Cores: 4, Threads: 0},
	}
	sanitized1 := SanitizeSourceNode(nodeWithCoresOnly)
	if sanitized1.CPU.Threads != uint32(4) {
		t.Errorf("got Threads %d, want 4", sanitized1.CPU.Threads)
	}
	if sanitized1.CPU.Cores != uint32(4) {
		t.Errorf("got Cores %d, want 4", sanitized1.CPU.Cores)
	}
	if sanitized1.CPU.Cpus != uint32(1) {
		t.Errorf("got Cpus %d, want 1", sanitized1.CPU.Cpus)
	}

	// Cores are 0, Threads are 8: Cores should be restored to 8.
	nodeWithThreadsOnly := onpremmodel.NodeProperty{
		CPU: onpremmodel.CpuProperty{Cores: 0, Threads: 8},
	}
	sanitized2 := SanitizeSourceNode(nodeWithThreadsOnly)
	if sanitized2.CPU.Cores != uint32(8) {
		t.Errorf("got Cores %d, want 8", sanitized2.CPU.Cores)
	}
	if sanitized2.CPU.Threads != uint32(8) {
		t.Errorf("got Threads %d, want 8", sanitized2.CPU.Threads)
	}
	if sanitized2.CPU.Cpus != uint32(1) {
		t.Errorf("got Cpus %d, want 1", sanitized2.CPU.Cpus)
	}
}

func TestBuildNodeGroupNameAndSrcMachineId(t *testing.T) {
	nodes := []onpremmodel.NodeProperty{
		{
			Hostname:  "ai-gpu-01",
			MachineId: "c1fb45d7-f1a0-465c-96f9-269c172d84df",
		},
		{
			Hostname:  "ubuntu",
			MachineId: "11111111-2222-3333-4444-aaaa55556666",
		},
		{
			Hostname:  "ubuntu",
			MachineId: "99999999-8888-7777-6666-bbbb55556666",
		},
		{
			Hostname:  "",
			MachineId: "00000000-0000-0000-0000-1234abcd5678",
		},
		{
			Hostname:  "web-01.corp.internal",
			MachineId: "abcdef12-3456-7890-abcd-ef1234567890",
		},
	}

	shortIds := buildShortMachineIdMap(nodes)
	usedNames := make(map[string]bool)

	// 1:1 standalone node with hostname and UUID
	name1, orig1 := buildNodeGroupNameAndSrcMachineId(nodes[0], shortIds, usedNames)
	if name1 != "ng-ai-gpu-01-172d84df" {
		t.Errorf("got name1 %q, want %q", name1, "ng-ai-gpu-01-172d84df")
	}
	if orig1 != "c1fb45d7-f1a0-465c-96f9-269c172d84df" {
		t.Errorf("got orig1 %q, want %q", orig1, "c1fb45d7-f1a0-465c-96f9-269c172d84df")
	}

	// Duplicate hostname "ubuntu" disambiguated by 8-char short ID
	name2, orig2 := buildNodeGroupNameAndSrcMachineId(nodes[1], shortIds, usedNames)
	if name2 != "ng-ubuntu-55556666" {
		t.Errorf("got name2 %q, want %q", name2, "ng-ubuntu-55556666")
	}
	if orig2 != "11111111-2222-3333-4444-aaaa55556666" {
		t.Errorf("got orig2 %q, want %q", orig2, "11111111-2222-3333-4444-aaaa55556666")
	}

	// Second node shares the last 8 chars ("55556666") so shortIds falls back to first 8 chars ("99999999")
	name3, orig3 := buildNodeGroupNameAndSrcMachineId(nodes[2], shortIds, usedNames)
	if name3 != "ng-ubuntu-99999999" {
		t.Errorf("got name3 %q, want %q", name3, "ng-ubuntu-99999999")
	}
	if orig3 != "99999999-8888-7777-6666-bbbb55556666" {
		t.Errorf("got orig3 %q, want %q", orig3, "99999999-8888-7777-6666-bbbb55556666")
	}

	// Empty hostname falls back to ng-{shortId8}
	name4, orig4 := buildNodeGroupNameAndSrcMachineId(nodes[3], shortIds, usedNames)
	if name4 != "ng-abcd5678" {
		t.Errorf("got name4 %q, want %q", name4, "ng-abcd5678")
	}
	if orig4 != "00000000-0000-0000-0000-1234abcd5678" {
		t.Errorf("got orig4 %q, want %q", orig4, "00000000-0000-0000-0000-1234abcd5678")
	}

	// FQDN strips domain suffix
	name5, orig5 := buildNodeGroupNameAndSrcMachineId(nodes[4], shortIds, usedNames)
	if name5 != "ng-web-01-34567890" {
		t.Errorf("got name5 %q, want %q", name5, "ng-web-01-34567890")
	}
	if orig5 != "abcdef12-3456-7890-abcd-ef1234567890" {
		t.Errorf("got orig5 %q, want %q", orig5, "abcdef12-3456-7890-abcd-ef1234567890")
	}

	// 1:N decomposed GPU nodes use ng-{hostname}-{gpuModel} and restore physical MachineId
	decomposedNode1 := onpremmodel.NodeProperty{
		Hostname:  "ai-gpu-01",
		MachineId: "c1fb45d7-f1a0-465c-96f9-269c172d84df-primary-a100",
	}
	decomposedNode2 := onpremmodel.NodeProperty{
		Hostname:  "ai-gpu-01",
		MachineId: "c1fb45d7-f1a0-465c-96f9-269c172d84df-gpu-t4",
	}

	gpuName1, gpuOrig1 := buildNodeGroupNameAndSrcMachineId(decomposedNode1, shortIds, usedNames)
	if gpuName1 != "ng-ai-gpu-01-a100" {
		t.Errorf("got gpuName1 %q, want %q", gpuName1, "ng-ai-gpu-01-a100")
	}
	if gpuOrig1 != "c1fb45d7-f1a0-465c-96f9-269c172d84df" {
		t.Errorf("got gpuOrig1 %q, want %q", gpuOrig1, "c1fb45d7-f1a0-465c-96f9-269c172d84df")
	}

	gpuName2, gpuOrig2 := buildNodeGroupNameAndSrcMachineId(decomposedNode2, shortIds, usedNames)
	if gpuName2 != "ng-ai-gpu-01-t4" {
		t.Errorf("got gpuName2 %q, want %q", gpuName2, "ng-ai-gpu-01-t4")
	}
	if gpuOrig2 != "c1fb45d7-f1a0-465c-96f9-269c172d84df" {
		t.Errorf("got gpuOrig2 %q, want %q", gpuOrig2, "c1fb45d7-f1a0-465c-96f9-269c172d84df")
	}
}

func TestSanitizeSourceNode_DataDisks(t *testing.T) {
	rawNode := onpremmodel.NodeProperty{
		Hostname:  "data-node-01",
		MachineId: "machine-data-01",
		CPU:       onpremmodel.CpuProperty{Cpus: 4, Cores: 4, Threads: 8},
		Memory:    onpremmodel.MemoryProperty{TotalSize: 16},
		RootDisk:  onpremmodel.DiskProperty{Label: "/", Type: "SSD", TotalSize: 50},
		DataDisks: []onpremmodel.DiskProperty{
			{Label: "  /data1 ", Type: " SSD ", TotalSize: 200},
			{Label: " ", Type: " HDD ", TotalSize: 0},
		},
	}

	sanitized := SanitizeSourceNode(rawNode)

	if len(sanitized.DataDisks) != 2 {
		t.Errorf("got %d DataDisks, want 2", len(sanitized.DataDisks))
	}
	if sanitized.DataDisks[0].Label != "/data1" {
		t.Errorf("got DataDisks[0].Label %q, want %q", sanitized.DataDisks[0].Label, "/data1")
	}
	if sanitized.DataDisks[0].Type != "SSD" {
		t.Errorf("got DataDisks[0].Type %q, want %q", sanitized.DataDisks[0].Type, "SSD")
	}
	if sanitized.DataDisks[0].TotalSize != uint64(200) {
		t.Errorf("got DataDisks[0].TotalSize %d, want 200", sanitized.DataDisks[0].TotalSize)
	}

	if sanitized.DataDisks[1].Label != "disk-2" {
		t.Errorf("got DataDisks[1].Label %q, want %q", sanitized.DataDisks[1].Label, "disk-2")
	}
	if sanitized.DataDisks[1].Type != "HDD" {
		t.Errorf("got DataDisks[1].Type %q, want %q", sanitized.DataDisks[1].Type, "HDD")
	}
	if sanitized.DataDisks[1].TotalSize != uint64(1) {
		t.Errorf("got DataDisks[1].TotalSize %d, want 1", sanitized.DataDisks[1].TotalSize)
	}

	// Verify input slice was not mutated in place.
	if rawNode.DataDisks[0].Label != "  /data1 " {
		t.Errorf("got rawNode.DataDisks[0].Label %q, want %q", rawNode.DataDisks[0].Label, "  /data1 ")
	}
	if rawNode.DataDisks[1].TotalSize != uint64(0) {
		t.Errorf("got rawNode.DataDisks[1].TotalSize %d, want 0", rawNode.DataDisks[1].TotalSize)
	}
}
