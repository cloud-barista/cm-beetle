package artifact

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
	"time"

	"github.com/cloud-barista/cm-beetle/imdl/lineage"
	"github.com/cloud-barista/cm-beetle/pkg/modelconv"
	"github.com/rs/xid"
)

// Create validates, upcasts, and persists a new artifact in the active repository.
func Create(req CreateReq) (*RawArtifact, error) {
	return CreateWithContext(context.Background(), req)
}

// CreateWithContext validates, upcasts, and persists a new artifact using the caller context.
func CreateWithContext(ctx context.Context, req CreateReq) (*RawArtifact, error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return nil, err
	}
	return CreateInRepo(ctx, repo, req)
}

// CreateInStore validates, upcasts, and persists a new artifact in the given store.
func CreateInStore(st *Store, req CreateReq) (*RawArtifact, error) {
	return CreateInRepo(context.Background(), &legacyStoreRepoAdapter{store: st}, req)
}

// CreateInRepo validates, upcasts, and persists a new artifact in the given Repository.
func CreateInRepo(ctx context.Context, repo Repository, req CreateReq) (*RawArtifact, error) {
	if err := req.Normalize(); err != nil {
		return nil, err
	}

	_, resolvedSchemaType, resolvedCategory, resolvedStage := ResolveSchema(
		req.SchemaType,
		req.Category,
		req.Stage,
		req.Payload,
	)

	if !resolvedCategory.IsValid() {
		return nil, fmt.Errorf("invalid or missing category '%s': must be one of 'infra', 'software', 'data'", resolvedCategory)
	}
	if !resolvedStage.IsValid() {
		return nil, fmt.Errorf("invalid or missing stage '%s': must be one of 'source', 'planning', 'target'", resolvedStage)
	}

	id := strings.TrimSpace(req.Id)
	if id == "" {
		id = "art-" + xid.New().String()
	}

	lin, err := resolveLineageRepo(ctx, repo, id, resolvedStage, req.ParentId, req.SourceGroupId, req.Lineage)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC().Format(time.RFC3339)
	version := strings.TrimSpace(req.Version)
	if version == "" {
		version = "1.0.0"
	}

	art := RawArtifact{
		Id:            id,
		Name:          strings.TrimSpace(req.Name),
		Description:   strings.TrimSpace(req.Description),
		Version:       version,
		Category:      resolvedCategory,
		Stage:         resolvedStage,
		SchemaType:    resolvedSchemaType,
		SchemaVersion: CurrentSchemaVersion,
		Lineage:       lin,
		Payload:       req.Payload,
		CreateTime:    now,
		UpdateTime:    now,
	}

	normalized, err := normalizeAndUpcastArtifact(art)
	if err != nil {
		return nil, err
	}

	rels := normalizeRelations(id, req.ParentId, req.Relations)
	if err := validateParentArtifacts(ctx, repo, rels); err != nil {
		return nil, err
	}
	if err := repo.SaveArtifact(ctx, normalized, rels, false); err != nil {
		return nil, err
	}
	return &normalized, nil
}

// Get retrieves an artifact by ID and ensures its payload is upcasted to the latest registered schema.
func Get(id string) (*RawArtifact, error) {
	return GetWithContext(context.Background(), id)
}

// GetWithContext retrieves an artifact by ID using the caller context.
func GetWithContext(ctx context.Context, id string) (*RawArtifact, error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return nil, err
	}
	return GetFromRepo(ctx, repo, id)
}

// GetFromStore retrieves an artifact by ID from the given store and ensures latest schema normalization.
func GetFromStore(st *Store, id string) (*RawArtifact, error) {
	return GetFromRepo(context.Background(), &legacyStoreRepoAdapter{store: st}, id)
}

// GetFromRepo retrieves an artifact by ID from the given Repository and applies lazy schema upcasting.
func GetFromRepo(ctx context.Context, repo Repository, id string) (*RawArtifact, error) {
	art, err := repo.GetArtifact(ctx, id)
	if err != nil {
		return nil, err
	}
	normalized, err := normalizeAndUpcastArtifact(art)
	if err != nil {
		return nil, err
	}
	return &normalized, nil
}

// List returns all artifacts matching Filter from the active repository.
func List(filter Filter) ([]RawArtifact, error) {
	return ListWithContext(context.Background(), filter)
}

// ListWithContext returns all artifacts matching Filter using the caller context.
func ListWithContext(ctx context.Context, filter Filter) ([]RawArtifact, error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return nil, err
	}
	return ListFromRepo(ctx, repo, filter)
}

// ListFromStore returns all artifacts matching Filter from the given store.
func ListFromStore(st *Store, filter Filter) ([]RawArtifact, error) {
	return ListFromRepo(context.Background(), &legacyStoreRepoAdapter{store: st}, filter)
}

// ListFromRepo returns all artifacts matching Filter from the given Repository.
func ListFromRepo(ctx context.Context, repo Repository, filter Filter) ([]RawArtifact, error) {
	if filter.Category != "" && !filter.Category.IsValid() {
		return nil, fmt.Errorf("invalid category filter '%s': must be one of 'infra', 'software', 'data'", filter.Category)
	}
	if filter.Stage != "" && !filter.Stage.IsValid() {
		return nil, fmt.Errorf("invalid stage filter '%s': must be one of 'source', 'planning', 'target'", filter.Stage)
	}
	items, err := repo.ListArtifacts(ctx, filter)
	if err != nil {
		return nil, err
	}
	out := make([]RawArtifact, 0, len(items))
	for _, item := range items {
		norm, err := normalizeAndUpcastArtifact(item)
		if err != nil {
			out = append(out, item)
			continue
		}
		out = append(out, norm)
	}
	return out, nil
}

// Update modifies an existing artifact in-place, upcasts the updated payload, and persists it atomically.
func Update(id string, req UpdateReq) (*RawArtifact, error) {
	return UpdateWithContext(context.Background(), id, req)
}

// UpdateWithContext modifies an existing artifact in-place using the caller context.
func UpdateWithContext(ctx context.Context, id string, req UpdateReq) (*RawArtifact, error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return nil, err
	}
	return UpdateInRepo(ctx, repo, id, req)
}

// UpdateInStore modifies an existing artifact in the given store.
func UpdateInStore(st *Store, id string, req UpdateReq) (*RawArtifact, error) {
	return UpdateInRepo(context.Background(), &legacyStoreRepoAdapter{store: st}, id, req)
}

// UpdateInRepo modifies an existing artifact in the given Repository.
func UpdateInRepo(ctx context.Context, repo Repository, id string, req UpdateReq) (*RawArtifact, error) {
	req.Normalize()

	existing, err := repo.GetArtifact(ctx, id)
	if err != nil {
		return nil, err
	}

	if strings.TrimSpace(req.Name) != "" {
		existing.Name = strings.TrimSpace(req.Name)
	}
	if req.Description != "" {
		existing.Description = strings.TrimSpace(req.Description)
	}
	if strings.TrimSpace(req.Version) != "" {
		existing.Version = strings.TrimSpace(req.Version)
	}
	if req.Category != "" {
		if !req.Category.IsValid() {
			return nil, fmt.Errorf("invalid category '%s': must be one of 'infra', 'software', 'data'", req.Category)
		}
		existing.Category = req.Category
	}
	if req.Stage != "" {
		if !req.Stage.IsValid() {
			return nil, fmt.Errorf("invalid stage '%s': must be one of 'source', 'planning', 'target'", req.Stage)
		}
		existing.Stage = req.Stage
	}
	if strings.TrimSpace(req.SchemaType) != "" {
		existing.SchemaType = strings.TrimSpace(req.SchemaType)
	}
	if len(bytes.TrimSpace(req.Payload)) > 0 {
		existing.Payload = req.Payload
	}

	mergedLineage := existing.Lineage
	if req.Lineage.SourceGroupId != "" {
		mergedLineage.SourceGroupId = req.Lineage.SourceGroupId
	}
	if req.Lineage.SourceModelId != "" {
		mergedLineage.SourceModelId = req.Lineage.SourceModelId
	}
	if req.Lineage.PlanningModelId != "" {
		mergedLineage.PlanningModelId = req.Lineage.PlanningModelId
	}
	if req.Lineage.TargetModelId != "" {
		mergedLineage.TargetModelId = req.Lineage.TargetModelId
	}

	lin, err := resolveLineageRepo(ctx, repo, existing.Id, existing.Stage, req.ParentId, req.SourceGroupId, mergedLineage)
	if err != nil {
		return nil, err
	}
	existing.Lineage = lin
	existing.UpdateTime = time.Now().UTC().Format(time.RFC3339)

	normalized, err := normalizeAndUpcastArtifact(existing)
	if err != nil {
		return nil, err
	}

	rels := normalizeRelations(existing.Id, req.ParentId, req.Relations)
	replaceEdges := len(req.Relations) > 0 || strings.TrimSpace(req.ParentId) != ""
	if replaceEdges {
		if err := validateParentArtifacts(ctx, repo, rels); err != nil {
			return nil, err
		}
	}
	if err := repo.SaveArtifact(ctx, normalized, rels, replaceEdges); err != nil {
		return nil, err
	}
	return &normalized, nil
}

func validateParentArtifacts(ctx context.Context, repo Repository, rels []ArtifactRelation) error {
	for _, rel := range rels {
		if _, err := repo.GetArtifact(ctx, rel.ParentId); err != nil {
			return fmt.Errorf("%w: parent artifact '%s' not found", ErrInvalidInput, rel.ParentId)
		}
	}
	return nil
}

// ListArchivesWithContext retrieves archived artifact snapshots matching filter.
func ListArchivesWithContext(ctx context.Context, filter ArchiveFilter) ([]ArchivedArtifactRecord, error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return nil, err
	}
	return repo.ListArtifactArchives(ctx, filter)
}

// Delete removes an artifact by ID (archiving masked snapshot when supported by active repository).
func Delete(id string) error {
	return DeleteWithContext(context.Background(), id)
}

// DeleteWithContext removes an artifact by ID using the caller context.
func DeleteWithContext(ctx context.Context, id string) error {
	repo, err := GetDefaultRepository()
	if err != nil {
		return err
	}
	return repo.DeleteArtifactWithArchive(ctx, id)
}

// GetLineageGraph builds the full derivation chain and DAG graph for an artifact ID.
func GetLineageGraph(id string) (*LineageGraph, error) {
	return GetLineageGraphWithContext(context.Background(), id)
}

// GetLineageGraphWithContext builds the full derivation chain and DAG graph using the caller context.
func GetLineageGraphWithContext(ctx context.Context, id string) (*LineageGraph, error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return nil, err
	}
	return GetLineageGraphFromRepo(ctx, repo, id)
}

// GetLineageGraphFromStore builds the full derivation chain from the given store.
func GetLineageGraphFromStore(st *Store, id string) (*LineageGraph, error) {
	return GetLineageGraphFromRepo(context.Background(), &legacyStoreRepoAdapter{store: st}, id)
}

// GetLineageGraphFromRepo builds the backward-compatible derivation chain plus optional DAG nodes and edges.
func GetLineageGraphFromRepo(ctx context.Context, repo Repository, id string) (*LineageGraph, error) {
	art, err := GetFromRepo(ctx, repo, id)
	if err != nil {
		return nil, err
	}

	graph := &LineageGraph{
		ArtifactId:    art.Id,
		SourceGroupId: art.Lineage.SourceGroupId,
		Lineage:       art.Lineage,
	}

	if art.Lineage.SourceModelId != "" {
		if src, err := GetFromRepo(ctx, repo, art.Lineage.SourceModelId); err == nil {
			graph.SourceArtifact = src
		}
	}
	if art.Lineage.PlanningModelId != "" {
		if plan, err := GetFromRepo(ctx, repo, art.Lineage.PlanningModelId); err == nil {
			graph.PlanningArtifact = plan
		}
	}
	if art.Lineage.TargetModelId != "" {
		if tgt, err := GetFromRepo(ctx, repo, art.Lineage.TargetModelId); err == nil {
			graph.TargetArtifact = tgt
		}
	}

	if art.Lineage.SourceGroupId != "" {
		groupItems, err := ListFromRepo(ctx, repo, Filter{SourceGroupId: art.Lineage.SourceGroupId})
		if err == nil {
			graph.GroupArtifacts = groupItems
		}
	}

	if nodes, edges, err := repo.GetDAGLineage(ctx, id); err == nil {
		graph.Nodes = nodes
		graph.Edges = edges
	}
	return graph, nil
}

// CreateAs stores a typed payload T as a normalized Artifact and returns the typed Artifact[T].
func CreateAs[T any](meta CreateMetadata, payload T) (*Artifact[T], error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return nil, err
	}
	return CreateAsInRepo[T](context.Background(), repo, meta, payload)
}

// CreateAsInStore stores a typed payload T in the specified store and returns the typed Artifact[T].
func CreateAsInStore[T any](st *Store, meta CreateMetadata, payload T) (*Artifact[T], error) {
	return CreateAsInRepo[T](context.Background(), &legacyStoreRepoAdapter{store: st}, meta, payload)
}

// CreateAsInRepo stores a typed payload T in the specified Repository and returns the typed Artifact[T].
func CreateAsInRepo[T any](ctx context.Context, repo Repository, meta CreateMetadata, payload T) (*Artifact[T], error) {
	tType := reflect.TypeOf((*T)(nil)).Elem()
	for tType.Kind() == reflect.Ptr {
		tType = tType.Elem()
	}

	schemaType := strings.TrimSpace(meta.SchemaType)
	if schemaType == "" && tType.Name() != "" && tType.Name() != "RawMessage" {
		schemaType = tType.Name()
	}

	rawBytes, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal typed payload: %w", err)
	}

	rawArt, err := CreateInRepo(ctx, repo, CreateReq{
		Id:            meta.Id,
		Name:          meta.Name,
		Description:   meta.Description,
		Version:       meta.Version,
		Category:      meta.Category,
		Stage:         meta.Stage,
		SchemaType:    schemaType,
		ParentId:      meta.ParentId,
		Relations:     meta.Relations,
		SourceGroupId: meta.SourceGroupId,
		Lineage:       meta.Lineage,
		Payload:       rawBytes,
	})
	if err != nil {
		return nil, err
	}
	return CastPayload[T](rawArt)
}

// GetAs retrieves an artifact by ID and casts/upcasts its payload into target struct T using reflect.
func GetAs[T any](id string) (*Artifact[T], error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return nil, err
	}
	return GetAsFromRepo[T](context.Background(), repo, id)
}

// GetAsFromStore retrieves an artifact by ID from the given store and casts/upcasts its payload into T.
func GetAsFromStore[T any](st *Store, id string) (*Artifact[T], error) {
	return GetAsFromRepo[T](context.Background(), &legacyStoreRepoAdapter{store: st}, id)
}

// GetAsFromRepo retrieves an artifact by ID from the given Repository and casts/upcasts its payload into T.
func GetAsFromRepo[T any](ctx context.Context, repo Repository, id string) (*Artifact[T], error) {
	rawArt, err := GetFromRepo(ctx, repo, id)
	if err != nil {
		return nil, err
	}
	return CastPayload[T](rawArt)
}

// RecordTestRun persists a diversity test run, its cases, and deduplicated 5W1H issue drafts.
func RecordTestRun(ctx context.Context, req RecordTestRunReq) (RecordTestRunResp, error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return RecordTestRunResp{}, err
	}
	return repo.RecordTestRun(ctx, req)
}

// ListTestRuns retrieves recorded diversity test runs matching filter.
func ListTestRuns(ctx context.Context, filter TestRunFilter) ([]TestRun, error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return nil, err
	}
	return repo.ListTestRuns(ctx, filter)
}

// ListTestIssues retrieves deduplicated 5W1H issue candidates matching filter.
func ListTestIssues(ctx context.Context, filter TestIssueFilter) ([]TestIssue, error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return nil, err
	}
	return repo.ListTestIssues(ctx, filter)
}

// GetTestRunDetail retrieves a single test run with its executed cases and summary counts.
func GetTestRunDetail(ctx context.Context, runID string) (TestRunDetail, error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return TestRunDetail{}, err
	}
	return repo.GetTestRunDetail(ctx, runID)
}

// GetTestIssueDetail retrieves a single test issue with all linked failing test cases.
func GetTestIssueDetail(ctx context.Context, fingerprint string) (TestIssueDetail, error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return TestIssueDetail{}, err
	}
	return repo.GetTestIssueDetail(ctx, fingerprint)
}

// UpdateTestIssueTriage updates triage metadata for a test issue.
func UpdateTestIssueTriage(ctx context.Context, fingerprint string, req UpdateTestIssueTriageReq) (TestIssue, error) {
	repo, err := GetDefaultRepository()
	if err != nil {
		return TestIssue{}, err
	}
	return repo.UpdateTestIssueTriage(ctx, fingerprint, req)
}

// CastPayload validates schemaType compatibility and upcasts a RawArtifact into a typed Artifact[T].
func CastPayload[T any](raw *RawArtifact) (*Artifact[T], error) {
	if raw == nil {
		return nil, fmt.Errorf("cannot cast nil RawArtifact")
	}

	targetType := reflect.TypeOf((*T)(nil)).Elem()
	if err := ValidateTypeGuard(raw.SchemaType, targetType); err != nil {
		return nil, err
	}

	typedPayload, report, err := modelconv.UpcastTo[T](raw.Payload)
	if err != nil {
		return nil, err
	}

	finalReport := raw.ConversionReport
	if report != nil && report.Upcasted {
		finalReport = report
	}

	return &Artifact[T]{
		Id:               raw.Id,
		Name:             raw.Name,
		Description:      raw.Description,
		Version:          raw.Version,
		Category:         raw.Category,
		Stage:            raw.Stage,
		SchemaType:       raw.SchemaType,
		SchemaVersion:    raw.SchemaVersion,
		Lineage:          raw.Lineage,
		Payload:          typedPayload,
		ConversionReport: finalReport,
		CreateTime:       raw.CreateTime,
		UpdateTime:       raw.UpdateTime,
	}, nil
}

func resolveLineageRepo(
	ctx context.Context,
	repo Repository,
	selfId string,
	stage Stage,
	parentId string,
	sourceGroupId string,
	explicit lineage.MigrationLineage,
) (lineage.MigrationLineage, error) {
	result := explicit

	if strings.TrimSpace(parentId) != "" {
		cleanParentId := strings.TrimSpace(parentId)
		if parent, err := repo.GetArtifact(ctx, cleanParentId); err == nil {
			if result.SourceGroupId == "" {
				result.SourceGroupId = parent.Lineage.SourceGroupId
			}
			if result.SourceModelId == "" {
				result.SourceModelId = parent.Lineage.SourceModelId
			}
			if result.PlanningModelId == "" {
				result.PlanningModelId = parent.Lineage.PlanningModelId
			}
			if result.TargetModelId == "" {
				result.TargetModelId = parent.Lineage.TargetModelId
			}

			switch parent.Stage {
			case StageSource:
				if result.SourceModelId == "" {
					result.SourceModelId = parent.Id
				}
			case StagePlanning:
				if result.PlanningModelId == "" {
					result.PlanningModelId = parent.Id
				}
			case StageTarget:
				if result.TargetModelId == "" {
					result.TargetModelId = parent.Id
				}
			}
		} else if result.SourceModelId == "" {
			result.SourceModelId = cleanParentId
		}
	}

	if strings.TrimSpace(sourceGroupId) != "" {
		result.SourceGroupId = strings.TrimSpace(sourceGroupId)
	}

	switch stage {
	case StageSource:
		result.SourceModelId = selfId
	case StagePlanning:
		result.PlanningModelId = selfId
	case StageTarget:
		result.TargetModelId = selfId
	}

	return result, nil
}

func normalizeAndUpcastArtifact(art RawArtifact) (RawArtifact, error) {
	targetType, schemaType, category, stage := ResolveSchema(art.SchemaType, art.Category, art.Stage, art.Payload)
	if schemaType != "" {
		art.SchemaType = schemaType
	}
	if category != "" {
		art.Category = category
	}
	if stage != "" {
		art.Stage = stage
	}
	if art.SchemaVersion == "" {
		art.SchemaVersion = CurrentSchemaVersion
	}

	if targetType != nil {
		canonicalBytes, report, err := modelconv.UpcastJSON(art.Payload, targetType)
		if err != nil {
			return RawArtifact{}, err
		}
		art.Payload = canonicalBytes
		if report != nil && report.Upcasted {
			art.ConversionReport = report
		}
		return art, nil
	}

	// For custom or software payloads without a registered struct, ensure valid JSON formatting.
	var check any
	if err := json.Unmarshal(art.Payload, &check); err != nil {
		return RawArtifact{}, fmt.Errorf("invalid JSON payload: %w", err)
	}
	return art, nil
}
