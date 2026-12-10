package artifact

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/rs/xid"
)

// Repository defines storage operations for artifacts, DAG lineage, archives, and testing feedback.
type Repository interface {
	SaveArtifact(ctx context.Context, art RawArtifact, relations []ArtifactRelation, replaceEdges bool) error
	GetArtifact(ctx context.Context, id string) (RawArtifact, error)
	ListArtifacts(ctx context.Context, filter Filter) ([]RawArtifact, error)
	DeleteArtifactWithArchive(ctx context.Context, id string) error
	ListArtifactArchives(ctx context.Context, filter ArchiveFilter) ([]ArchivedArtifactRecord, error)
	GetDAGLineage(ctx context.Context, id string) ([]LineageNode, []LineageEdge, error)
	ImportLegacyDir(ctx context.Context, dirPath string) (int, error)
	RecordTestRun(ctx context.Context, req RecordTestRunReq) (RecordTestRunResp, error)
	ListTestRuns(ctx context.Context, filter TestRunFilter) ([]TestRun, error)
	GetTestRunDetail(ctx context.Context, runID string) (TestRunDetail, error)
	ListTestIssues(ctx context.Context, filter TestIssueFilter) ([]TestIssue, error)
	GetTestIssueDetail(ctx context.Context, fingerprint string) (TestIssueDetail, error)
	UpdateTestIssueTriage(ctx context.Context, fingerprint string, req UpdateTestIssueTriageReq) (TestIssue, error)
}

var (
	defaultRepoMu sync.RWMutex
	defaultRepo   Repository
)

// SetDefaultRepository sets the active package-level artifact repository.
func SetDefaultRepository(repo Repository) {
	defaultRepoMu.Lock()
	defaultRepo = repo
	defaultRepoMu.Unlock()
}

// InitMemoryStore initializes a thread-safe in-memory repository for unit tests.
func InitMemoryStore() *MemoryRepository {
	repo := NewMemoryRepository()
	SetDefaultRepository(repo)
	return repo
}

// GetDefaultRepository returns the active repository, falling back to the legacy store adapter if initialized.
func GetDefaultRepository() (Repository, error) {
	defaultRepoMu.RLock()
	repo := defaultRepo
	defaultRepoMu.RUnlock()
	if repo != nil {
		return repo, nil
	}

	st, err := GetDefaultStore()
	if err != nil {
		return nil, err
	}
	return &legacyStoreRepoAdapter{store: st}, nil
}

// normalizeRelations validates and deduplicates explicit and parentId relations.
func normalizeRelations(childId, parentId string, relations []ArtifactRelation) []ArtifactRelation {
	seen := make(map[string]struct{})
	out := make([]ArtifactRelation, 0, len(relations)+1)

	add := func(pid, relType string, meta json.RawMessage) {
		pid = strings.TrimSpace(pid)
		if pid == "" || pid == childId {
			return
		}
		rt := strings.TrimSpace(relType)
		if rt == "" {
			rt = RelationDerivedFrom
		}
		key := pid + "|" + rt
		if _, exists := seen[key]; exists {
			return
		}
		seen[key] = struct{}{}
		out = append(out, ArtifactRelation{ParentId: pid, RelationType: rt, Metadata: meta})
	}

	if parentId != "" {
		add(parentId, RelationDerivedFrom, nil)
	}
	for _, rel := range relations {
		add(rel.ParentId, rel.RelationType, rel.Metadata)
	}
	return out
}

// MemoryRepository provides an in-memory Repository implementation for unit tests.
type MemoryRepository struct {
	mu         sync.RWMutex
	items      map[string]RawArtifact
	edges      map[string][]LineageEdge
	archives   []ArchivedArtifactRecord
	testRuns   map[string]TestRun
	testCases  map[string]TestCase
	testIssues map[string]TestIssue
	caseIssues map[string]map[string]struct{}
}

// NewMemoryRepository creates an empty in-memory Repository.
func NewMemoryRepository() *MemoryRepository {
	return &MemoryRepository{
		items:      make(map[string]RawArtifact),
		edges:      make(map[string][]LineageEdge),
		testRuns:   make(map[string]TestRun),
		testCases:  make(map[string]TestCase),
		testIssues: make(map[string]TestIssue),
		caseIssues: make(map[string]map[string]struct{}),
	}
}

// Archives returns a snapshot of archived artifacts stored in memory.
func (m *MemoryRepository) Archives() []ArchivedArtifactRecord {
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := make([]ArchivedArtifactRecord, len(m.archives))
	copy(out, m.archives)
	return out
}

func (m *MemoryRepository) SaveArtifact(_ context.Context, art RawArtifact, relations []ArtifactRelation, replaceEdges bool) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.items[art.Id] = art

	if replaceEdges {
		for parentId, list := range m.edges {
			filtered := list[:0]
			for _, e := range list {
				if e.ChildId != art.Id {
					filtered = append(filtered, e)
				}
			}
			m.edges[parentId] = filtered
		}
	}

	for _, rel := range relations {
		edge := LineageEdge{
			ParentId:     rel.ParentId,
			ChildId:      art.Id,
			RelationType: rel.RelationType,
			Metadata:     rel.Metadata,
		}
		list := m.edges[rel.ParentId]
		found := false
		for _, existing := range list {
			if existing.ChildId == edge.ChildId && existing.RelationType == edge.RelationType {
				found = true
				break
			}
		}
		if !found {
			m.edges[rel.ParentId] = append(list, edge)
		}
	}
	return nil
}

func (m *MemoryRepository) GetArtifact(_ context.Context, id string) (RawArtifact, error) {
	m.mu.RLock()
	art, exists := m.items[id]
	m.mu.RUnlock()
	if !exists {
		return RawArtifact{}, fmt.Errorf("%w: %s", ErrArtifactNotFound, id)
	}
	return art, nil
}

func (m *MemoryRepository) ListArtifacts(_ context.Context, filter Filter) ([]RawArtifact, error) {
	m.mu.RLock()
	result := make([]RawArtifact, 0, len(m.items))
	for _, item := range m.items {
		if filter.Category != "" && item.Category != filter.Category {
			continue
		}
		if filter.Stage != "" && item.Stage != filter.Stage {
			continue
		}
		if filter.SchemaType != "" && !strings.EqualFold(item.SchemaType, filter.SchemaType) {
			continue
		}
		if filter.SourceGroupId != "" && item.Lineage.SourceGroupId != filter.SourceGroupId {
			continue
		}
		result = append(result, item)
	}
	m.mu.RUnlock()

	sortArtifactsNewestFirst(result)
	return result, nil
}

func (m *MemoryRepository) DeleteArtifactWithArchive(_ context.Context, id string) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	art, exists := m.items[id]
	if !exists {
		return fmt.Errorf("%w: %s", ErrArtifactNotFound, id)
	}

	maskedPayload, err := MaskArtifactForArchive(art)
	if err != nil {
		return err
	}
	var adjacentEdges []LineageEdge
	for _, list := range m.edges {
		for _, e := range list {
			if e.ParentId == id || e.ChildId == id {
				adjacentEdges = append(adjacentEdges, e)
			}
		}
	}
	lineageBytes, err := json.Marshal(ArchiveLineageSnapshot{
		Legacy: art.Lineage,
		Edges:  adjacentEdges,
	})
	if err != nil {
		return fmt.Errorf("failed to marshal lineage snapshot: %w", err)
	}

	m.archives = append(m.archives, ArchivedArtifactRecord{
		ArchiveId:       "arc-" + xid.New().String(),
		ArtifactId:      art.Id,
		Name:            art.Name,
		Category:        art.Category,
		Stage:           art.Stage,
		SchemaType:      art.SchemaType,
		SchemaVersion:   art.SchemaVersion,
		MaskingVersion:  CurrentMaskingVersion,
		MaskedPayload:   maskedPayload,
		LineageSnapshot: lineageBytes,
		ArchivedAt:      time.Now().UTC(),
	})
	delete(m.items, id)
	delete(m.edges, id)
	for parentId, list := range m.edges {
		filtered := list[:0]
		for _, e := range list {
			if e.ChildId != id {
				filtered = append(filtered, e)
			}
		}
		m.edges[parentId] = filtered
	}
	return nil
}

func (m *MemoryRepository) GetDAGLineage(_ context.Context, id string) ([]LineageNode, []LineageEdge, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	root, exists := m.items[id]
	if !exists {
		return nil, nil, fmt.Errorf("%w: %s", ErrArtifactNotFound, id)
	}

	visited := map[string]int{root.Id: 0}
	nodes := []LineageNode{toLineageNode(root, 0)}
	edgeSet := make(map[string]LineageEdge)

	// Walk descendants using BFS from root.
	queue := []string{root.Id}
	for len(queue) > 0 {
		curr := queue[0]
		queue = queue[1:]
		depth := visited[curr]
		if depth >= 16 {
			continue
		}
		for _, edge := range m.edges[curr] {
			key := edge.ParentId + "|" + edge.ChildId + "|" + edge.RelationType
			edgeSet[key] = edge
			if _, seen := visited[edge.ChildId]; !seen {
				if child, ok := m.items[edge.ChildId]; ok {
					visited[edge.ChildId] = depth + 1
					nodes = append(nodes, toLineageNode(child, depth+1))
					queue = append(queue, edge.ChildId)
				}
			}
		}
	}

	// Walk ancestors using reverse scan (capped at depth -16 to match PostgreSQL WITH RECURSIVE).
	ancQueue := []string{root.Id}
	for len(ancQueue) > 0 {
		curr := ancQueue[0]
		ancQueue = ancQueue[1:]
		depth := visited[curr]
		if depth <= -16 {
			continue
		}
		for _, list := range m.edges {
			for _, edge := range list {
				if edge.ChildId != curr {
					continue
				}
				key := edge.ParentId + "|" + edge.ChildId + "|" + edge.RelationType
				edgeSet[key] = edge
				if _, seen := visited[edge.ParentId]; !seen {
					if parent, ok := m.items[edge.ParentId]; ok {
						visited[edge.ParentId] = depth - 1
						nodes = append(nodes, toLineageNode(parent, depth-1))
						ancQueue = append(ancQueue, edge.ParentId)
					}
				}
			}
		}
	}

	edges := make([]LineageEdge, 0, len(edgeSet))
	for _, e := range edgeSet {
		edges = append(edges, e)
	}
	sort.Slice(nodes, func(i, j int) bool {
		if nodes[i].Depth == nodes[j].Depth {
			return nodes[i].Id < nodes[j].Id
		}
		return nodes[i].Depth < nodes[j].Depth
	})
	sort.Slice(edges, func(i, j int) bool {
		return edges[i].ParentId+edges[i].ChildId < edges[j].ParentId+edges[j].ChildId
	})
	return nodes, edges, nil
}

func (m *MemoryRepository) ImportLegacyDir(ctx context.Context, dirPath string) (int, error) {
	items, err := readLegacyArtifactFiles(dirPath)
	if err != nil {
		return 0, err
	}
	imported := 0
	for _, item := range items {
		m.mu.RLock()
		_, exists := m.items[item.Id]
		m.mu.RUnlock()
		if exists {
			continue
		}
		var rels []ArtifactRelation
		if item.Lineage.PlanningModelId != "" && item.Lineage.PlanningModelId != item.Id {
			rels = append(rels, ArtifactRelation{ParentId: item.Lineage.PlanningModelId, RelationType: RelationDerivedFrom})
		} else if item.Lineage.SourceModelId != "" && item.Lineage.SourceModelId != item.Id {
			rels = append(rels, ArtifactRelation{ParentId: item.Lineage.SourceModelId, RelationType: RelationDerivedFrom})
		}
		if err := m.SaveArtifact(ctx, item, rels, false); err != nil {
			return imported, err
		}
		imported++
	}
	return imported, nil
}

func (m *MemoryRepository) RecordTestRun(_ context.Context, req RecordTestRunReq) (RecordTestRunResp, error) {
	sanitized, err := sanitizeTestRunReq(req)
	if err != nil {
		return RecordTestRunResp{}, err
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	now := time.Now().UTC()
	if sanitized.Run.StartedAt.IsZero() {
		sanitized.Run.StartedAt = now
	}
	m.testRuns[sanitized.Run.RunId] = sanitized.Run

	for _, tc := range sanitized.Cases {
		tc.RunId = sanitized.Run.RunId
		if tc.CreatedAt.IsZero() {
			tc.CreatedAt = now
		}
		m.testCases[tc.CaseId] = tc
	}

	for _, iss := range sanitized.Issues {
		for _, cid := range iss.CaseIds {
			if m.caseIssues[iss.Fingerprint] == nil {
				m.caseIssues[iss.Fingerprint] = make(map[string]struct{})
			}
			m.caseIssues[iss.Fingerprint][cid] = struct{}{}
		}

		linkedCount := len(m.caseIssues[iss.Fingerprint])
		existing, ok := m.testIssues[iss.Fingerprint]
		addCount := iss.OccurrenceCount
		if addCount <= 0 {
			addCount = max(1, len(iss.CaseIds))
		}
		if ok {
			if linkedCount > 0 {
				existing.OccurrenceCount = linkedCount
			} else {
				existing.OccurrenceCount = max(existing.OccurrenceCount, addCount)
			}
			existing.AffectedCSPs = mergeDistinctStrings(existing.AffectedCSPs, iss.AffectedCSPs)
			if existing.TriageStatus == "resolved" {
				existing.TriageStatus = "confirmed"
				existing.ReopenedCount++
			}
			if existing.TriageStatus == "" || existing.TriageStatus == "draft" {
				existing.Title = iss.Title
				existing.IssueMarkdown = iss.IssueMarkdown
			}
			if strings.TrimSpace(sanitized.Run.BeetleVersion) != "" {
				existing.LastSeenVersion = sanitized.Run.BeetleVersion
			}
			existing.LastSeenAt = now
			m.testIssues[iss.Fingerprint] = existing
		} else {
			iss.OccurrenceCount = max(addCount, linkedCount)
			if iss.TriageStatus == "" {
				iss.TriageStatus = "draft"
			}
			if strings.TrimSpace(sanitized.Run.BeetleVersion) != "" {
				iss.LastSeenVersion = sanitized.Run.BeetleVersion
			}
			iss.FirstSeenAt = now
			iss.LastSeenAt = now
			iss.AffectedCSPs = mergeDistinctStrings(nil, iss.AffectedCSPs)
			m.testIssues[iss.Fingerprint] = iss
		}
	}

	return RecordTestRunResp{
		RunId:          sanitized.Run.RunId,
		CasesStored:    len(sanitized.Cases),
		IssuesUpserted: len(sanitized.Issues),
	}, nil
}

func (m *MemoryRepository) ListTestRuns(_ context.Context, filter TestRunFilter) ([]TestRun, error) {
	m.mu.RLock()
	out := make([]TestRun, 0, len(m.testRuns))
	for _, r := range m.testRuns {
		if filter.Tier != "" && !strings.EqualFold(r.Tier, filter.Tier) {
			continue
		}
		if filter.Status != "" && !strings.EqualFold(r.Status, filter.Status) {
			continue
		}
		out = append(out, r)
	}
	m.mu.RUnlock()

	sort.Slice(out, func(i, j int) bool {
		return out[i].StartedAt.After(out[j].StartedAt)
	})
	if filter.Limit > 0 && len(out) > filter.Limit {
		out = out[:filter.Limit]
	}
	return out, nil
}

func (m *MemoryRepository) ListTestIssues(_ context.Context, filter TestIssueFilter) ([]TestIssue, error) {
	m.mu.RLock()
	out := make([]TestIssue, 0, len(m.testIssues))
	for _, iss := range m.testIssues {
		if filter.Subsystem != "" && !strings.EqualFold(iss.Subsystem, filter.Subsystem) {
			continue
		}
		if filter.Category != "" && !strings.EqualFold(iss.Category, filter.Category) {
			continue
		}
		if filter.TriageStatus != "" && !strings.EqualFold(iss.TriageStatus, filter.TriageStatus) {
			continue
		}
		if filter.CSP != "" && !containsFold(iss.AffectedCSPs, filter.CSP) {
			continue
		}
		out = append(out, iss)
	}
	m.mu.RUnlock()

	sort.Slice(out, func(i, j int) bool {
		if out[i].OccurrenceCount == out[j].OccurrenceCount {
			return out[i].LastSeenAt.After(out[j].LastSeenAt)
		}
		return out[i].OccurrenceCount > out[j].OccurrenceCount
	})
	if filter.Limit > 0 && len(out) > filter.Limit {
		out = out[:filter.Limit]
	}
	return out, nil
}

func (m *MemoryRepository) ListArtifactArchives(_ context.Context, filter ArchiveFilter) ([]ArchivedArtifactRecord, error) {
	m.mu.RLock()
	out := make([]ArchivedArtifactRecord, 0, len(m.archives))
	for _, a := range m.archives {
		if filter.ArtifactId != "" && a.ArtifactId != filter.ArtifactId {
			continue
		}
		out = append(out, a)
	}
	m.mu.RUnlock()

	sort.Slice(out, func(i, j int) bool {
		return out[i].ArchivedAt.After(out[j].ArchivedAt)
	})
	if filter.Limit > 0 && len(out) > filter.Limit {
		out = out[:filter.Limit]
	}
	return out, nil
}

func (m *MemoryRepository) GetTestRunDetail(_ context.Context, runID string) (TestRunDetail, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	run, ok := m.testRuns[runID]
	if !ok {
		return TestRunDetail{}, fmt.Errorf("%w: %s", ErrTestRunNotFound, runID)
	}

	var cases []TestCase
	var summary TestRunCaseSummary
	for _, tc := range m.testCases {
		if tc.RunId != runID {
			continue
		}
		cases = append(cases, tc)
		summary.Total++
		summary.Orphans += tc.OrphanCount
		switch tc.Status {
		case "pass":
			summary.Pass++
		case "fail":
			summary.Fail++
		default:
			summary.Skipped++
		}
	}
	sort.Slice(cases, func(i, j int) bool {
		return cases[i].CaseId < cases[j].CaseId
	})
	return TestRunDetail{Run: run, Cases: cases, Summary: summary}, nil
}

func (m *MemoryRepository) GetTestIssueDetail(_ context.Context, fingerprint string) (TestIssueDetail, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	iss, ok := m.testIssues[fingerprint]
	if !ok {
		return TestIssueDetail{}, fmt.Errorf("%w: %s", ErrTestIssueNotFound, fingerprint)
	}

	var caseIDs []string
	var cases []TestCase
	for cid := range m.caseIssues[fingerprint] {
		caseIDs = append(caseIDs, cid)
		if tc, exists := m.testCases[cid]; exists {
			cases = append(cases, tc)
		}
	}
	sort.Strings(caseIDs)
	sort.Slice(cases, func(i, j int) bool {
		return cases[i].CaseId < cases[j].CaseId
	})
	iss.CaseIds = caseIDs
	return TestIssueDetail{Issue: iss, Cases: cases}, nil
}

func (m *MemoryRepository) UpdateTestIssueTriage(_ context.Context, fingerprint string, req UpdateTestIssueTriageReq) (TestIssue, error) {
	status := strings.ToLower(strings.TrimSpace(req.TriageStatus))
	if !IsValidTriageStatus(status) {
		return TestIssue{}, fmt.Errorf("%w: invalid triageStatus '%s'", ErrInvalidInput, req.TriageStatus)
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	iss, ok := m.testIssues[fingerprint]
	if !ok {
		return TestIssue{}, fmt.Errorf("%w: %s", ErrTestIssueNotFound, fingerprint)
	}
	iss.TriageStatus = status
	if req.ExternalIssueURL != nil {
		iss.ExternalIssueURL = strings.TrimSpace(*req.ExternalIssueURL)
	}
	if req.TriageNote != nil {
		iss.TriageNote = strings.TrimSpace(*req.TriageNote)
	}
	if req.ResolvedInVersion != nil {
		iss.ResolvedInVersion = strings.TrimSpace(*req.ResolvedInVersion)
	}
	m.testIssues[fingerprint] = iss
	return iss, nil
}

// legacyStoreRepoAdapter preserves backward compatibility when tests call InitStore(tmpDir).
type legacyStoreRepoAdapter struct {
	store *Store
}

func (a *legacyStoreRepoAdapter) SaveArtifact(_ context.Context, art RawArtifact, _ []ArtifactRelation, _ bool) error {
	return a.store.Save(art)
}

func (a *legacyStoreRepoAdapter) GetArtifact(_ context.Context, id string) (RawArtifact, error) {
	return a.store.Get(id)
}

func (a *legacyStoreRepoAdapter) ListArtifacts(_ context.Context, filter Filter) ([]RawArtifact, error) {
	return a.store.List(filter), nil
}

func (a *legacyStoreRepoAdapter) DeleteArtifactWithArchive(_ context.Context, id string) error {
	return a.store.Delete(id)
}

func (a *legacyStoreRepoAdapter) GetDAGLineage(_ context.Context, _ string) ([]LineageNode, []LineageEdge, error) {
	return nil, nil, nil
}

func (a *legacyStoreRepoAdapter) ImportLegacyDir(_ context.Context, _ string) (int, error) {
	return 0, nil
}

func (a *legacyStoreRepoAdapter) RecordTestRun(_ context.Context, _ RecordTestRunReq) (RecordTestRunResp, error) {
	return RecordTestRunResp{}, fmt.Errorf("testing store requires postgres or memory repository")
}

func (a *legacyStoreRepoAdapter) ListTestRuns(_ context.Context, _ TestRunFilter) ([]TestRun, error) {
	return nil, fmt.Errorf("testing store requires postgres or memory repository")
}

func (a *legacyStoreRepoAdapter) ListTestIssues(_ context.Context, _ TestIssueFilter) ([]TestIssue, error) {
	return nil, fmt.Errorf("testing store requires postgres or memory repository")
}

func (a *legacyStoreRepoAdapter) ListArtifactArchives(_ context.Context, _ ArchiveFilter) ([]ArchivedArtifactRecord, error) {
	return []ArchivedArtifactRecord{}, nil
}

func (a *legacyStoreRepoAdapter) GetTestRunDetail(_ context.Context, _ string) (TestRunDetail, error) {
	return TestRunDetail{}, fmt.Errorf("testing store requires postgres or memory repository")
}

func (a *legacyStoreRepoAdapter) GetTestIssueDetail(_ context.Context, _ string) (TestIssueDetail, error) {
	return TestIssueDetail{}, fmt.Errorf("testing store requires postgres or memory repository")
}

func (a *legacyStoreRepoAdapter) UpdateTestIssueTriage(_ context.Context, _ string, _ UpdateTestIssueTriageReq) (TestIssue, error) {
	return TestIssue{}, fmt.Errorf("testing store requires postgres or memory repository")
}

func toLineageNode(art RawArtifact, depth int) LineageNode {
	return LineageNode{
		Id:            art.Id,
		Name:          art.Name,
		Category:      art.Category,
		Stage:         art.Stage,
		SchemaType:    art.SchemaType,
		SchemaVersion: art.SchemaVersion,
		SourceGroupId: art.Lineage.SourceGroupId,
		Depth:         depth,
	}
}

func sortArtifactsNewestFirst(result []RawArtifact) {
	sort.Slice(result, func(i, j int) bool {
		ti := result[i].UpdateTime
		if ti == "" {
			ti = result[i].CreateTime
		}
		tj := result[j].UpdateTime
		if tj == "" {
			tj = result[j].CreateTime
		}
		if ti == tj {
			return result[i].Id < result[j].Id
		}
		return ti > tj
	})
}

func readLegacyArtifactFiles(dirPath string) ([]RawArtifact, error) {
	cleanDir := strings.TrimSpace(dirPath)
	if cleanDir == "" {
		return nil, nil
	}
	info, err := os.Stat(cleanDir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	if !info.IsDir() {
		return nil, nil
	}
	entries, err := os.ReadDir(cleanDir)
	if err != nil {
		return nil, err
	}
	items := make([]RawArtifact, 0, len(entries))
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".json") {
			continue
		}
		data, err := os.ReadFile(filepath.Join(cleanDir, entry.Name()))
		if err != nil {
			continue
		}
		art, err := parseStoredArtifactBytes(data, strings.TrimSuffix(entry.Name(), ".json"))
		if err != nil {
			continue
		}
		items = append(items, art)
	}
	return items, nil
}

func sanitizeTestRunReq(req RecordTestRunReq) (RecordTestRunReq, error) {
	if strings.TrimSpace(req.Run.RunId) == "" {
		return RecordTestRunReq{}, fmt.Errorf("%w: runId is required", ErrInvalidInput)
	}
	if len(req.Run.ConfigSnapshot) == 0 {
		req.Run.ConfigSnapshot = json.RawMessage(`{}`)
	}
	maskedCfg, err := MaskJSONBytes(req.Run.ConfigSnapshot)
	if err != nil {
		return RecordTestRunReq{}, fmt.Errorf("%w: failed to mask configSnapshot: %v", ErrInvalidInput, err)
	}
	req.Run.ConfigSnapshot = maskedCfg

	for i := range req.Cases {
		if len(req.Cases[i].SubrequestSummary) == 0 {
			req.Cases[i].SubrequestSummary = json.RawMessage(`{}`)
		}
		maskedSub, err := MaskJSONBytes(req.Cases[i].SubrequestSummary)
		if err != nil {
			return RecordTestRunReq{}, fmt.Errorf("%w: failed to mask subrequestSummary for case '%s': %v", ErrInvalidInput, req.Cases[i].CaseId, err)
		}
		req.Cases[i].SubrequestSummary = maskedSub
		req.Cases[i].ErrorMessage = MaskString(req.Cases[i].ErrorMessage)
	}

	for i := range req.Issues {
		req.Issues[i].Title = MaskString(req.Issues[i].Title)
		req.Issues[i].IssueMarkdown = MaskString(req.Issues[i].IssueMarkdown)
	}
	return req, nil
}

func mergeDistinctStrings(base, extra []string) []string {
	seen := make(map[string]struct{}, len(base)+len(extra))
	out := make([]string, 0, len(base)+len(extra))
	for _, s := range base {
		v := strings.ToLower(strings.TrimSpace(s))
		if v == "" {
			continue
		}
		if _, ok := seen[v]; !ok {
			seen[v] = struct{}{}
			out = append(out, v)
		}
	}
	for _, s := range extra {
		v := strings.ToLower(strings.TrimSpace(s))
		if v == "" {
			continue
		}
		if _, ok := seen[v]; !ok {
			seen[v] = struct{}{}
			out = append(out, v)
		}
	}
	sort.Strings(out)
	return out
}

func containsFold(items []string, target string) bool {
	for _, item := range items {
		if strings.EqualFold(item, target) {
			return true
		}
	}
	return false
}
