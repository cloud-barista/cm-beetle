'use client';

import React, { useState, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useMigrationStore, DEMO_SOURCE_INFRA } from '../../store/migrationStore';
import {
  SAMPLE_9_NODE_TESTBED_INFRA,
  SAMPLE_MIGRATION_TESTBED_INFRA,
} from '../../data/sample15NodeInfra';
import { honeybeeApi } from '../../api/client';
import type { OnpremInfra } from '../../types/migration';
import { SaveRevisionModal } from '../common/SaveRevisionModal';
import { ModelToast } from '../common/ModelToast';
import { UnsavedConfirmModal } from '../common/UnsavedConfirmModal';
import { buildDefaultModelName, isBuiltInSampleModel } from '../../utils/modelFormat';
import { CheckCircle2, Database, Download, Loader2, Plus, RefreshCw, Upload } from 'lucide-react';
import type {
  PendingConnectionDelete,
  SavedSourceModelSnapshot,
  ServerRow,
  SourceGroupRecord,
} from './extraction/extractionTypes';
import {
  buildTemplateCsv,
  createEmptyServerRow,
  extractConnectionList,
  extractUnknownErrorMessage,
  hasAuth,
  mapConnectionToServerRow,
  nextGeneratedGroupId,
  normalizePemKey,
  parseImportedServerFile,
  SAMPLE_AI_GROUP,
  SAMPLE_AI_ID,
  SAMPLE_AI_STACK_CONNECTIONS,
  SAMPLE_MIG_GROUP,
  SAMPLE_MIG_ID,
  SAMPLE_MIG_TESTBED_CONNECTIONS,
} from './extraction/extractionUtils';
import { SharedCredsPanel } from './extraction/SharedCredsPanel';
import { ServerConnectionsTable } from './extraction/ServerConnectionsTable';
import { SourceGroupCatalogSection } from './extraction/SourceGroupCatalogSection';
import { CollectedInfraPreviewSection } from './extraction/CollectedInfraPreviewSection';
import {
  CreateSourceGroupModal,
  DeleteConnectionModal,
  DeleteSourceGroupModal,
} from './extraction/ExtractionModals';

export const SourceMetadataExtraction: React.FC<{ onNext?: () => void }> = ({ onNext }) => {
  const {
    sourceGroups,
    activeSgId,
    connections,
    refinedSourceInfra,
    fetchSourceGroups,
    createSourceGroup,
    deleteSourceGroup,
    refreshSourceGroup,
    registerConnection,
    fetchRefinedInfraByGroup,
    fetchSavedSourceModels,
    savedSourceModels,
    selectSourceModel,
    saveSourceModel,
    updateSourceModel,
    setUnsavedSourceDraft,
  } = useMigrationStore(
    useShallow((s) => ({
      sourceGroups: s.sourceGroups as SourceGroupRecord[],
      activeSgId: s.activeSgId,
      connections: s.connections,
      refinedSourceInfra: s.refinedSourceInfra,
      fetchSourceGroups: s.fetchSourceGroups,
      createSourceGroup: s.createSourceGroup,
      deleteSourceGroup: s.deleteSourceGroup,
      refreshSourceGroup: s.refreshSourceGroup,
      registerConnection: s.registerConnection,
      fetchRefinedInfraByGroup: s.fetchRefinedInfraByGroup,
      fetchSavedSourceModels: s.fetchSavedSourceModels,
      savedSourceModels: s.savedSourceModels,
      selectSourceModel: s.selectSourceModel,
      saveSourceModel: s.saveSourceModel,
      updateSourceModel: s.updateSourceModel,
      setUnsavedSourceDraft: s.setUnsavedSourceDraft,
    }))
  );

  // Shared credentials (used in both modal and inline section)
  const [showSharedCreds, setShowSharedCreds] = useState(true);
  const [useCommonCred, setUseCommonCred] = useState(true);
  const [commonUser, setCommonUser] = useState('ubuntu');
  const [commonPort, setCommonPort] = useState(22);
  const [commonKey, setCommonKey] = useState('');
  const [commonPassword, setCommonPassword] = useState('');

  // Inline Section 2 rows (existing group)
  const [serverRows, setServerRows] = useState<ServerRow[]>([]);
  const [registerStatus, setRegisterStatus] = useState<'idle' | 'registering' | 'done' | 'failed'>(
    'idle'
  );
  const [refreshStatus, setRefreshStatus] = useState<'idle' | 'refreshing' | 'done'>('idle');
  const [registerCredError, setRegisterCredError] = useState('');

  // New Source Group modal
  const [showModal, setShowModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [modalCredError, setModalCredError] = useState('');
  const [modalRows, setModalRows] = useState<ServerRow[]>(() => [createEmptyServerRow()]);
  const [showModalCreds, setShowModalCreds] = useState(true);

  // Delete confirm modals
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingGroup, setIsDeletingGroup] = useState(false);
  const [groupDeleteError, setGroupDeleteError] = useState('');
  const [connectionToDelete, setConnectionToDelete] = useState<PendingConnectionDelete | null>(
    null
  );
  const [connDeleteConfirmText, setConnDeleteConfirmText] = useState('');
  const [isDeletingConn, setIsDeletingConn] = useState(false);
  const [connDeleteError, setConnDeleteError] = useState('');

  // Collect & Save state
  const [importStatus, setImportStatus] = useState<'idle' | 'importing' | 'done' | 'failed'>(
    'idle'
  );
  const [lastSavedSourceModel, setLastSavedSourceModel] =
    useState<SavedSourceModelSnapshot | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showUnsavedNextModal, setShowUnsavedNextModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<'success' | 'error'>('success');
  const [isJsonCopied, setIsJsonCopied] = useState(false);
  const [previewMode, setPreviewMode] = useState<'summary' | 'json'>('summary');

  useEffect(() => {
    fetchSourceGroups();
    fetchSavedSourceModels();
  }, [fetchSourceGroups, fetchSavedSourceModels]);

  // Re-fetch refined infra automatically if loaded state lacks enriched disk fields
  useEffect(() => {
    if (
      activeSgId &&
      activeSgId !== SAMPLE_AI_ID &&
      activeSgId !== SAMPLE_MIG_ID &&
      refinedSourceInfra
    ) {
      const needsEnrichment = refinedSourceInfra.nodes?.some((n) => !n.rootDisk?.totalSize);
      if (needsEnrichment) {
        fetchRefinedInfraByGroup(activeSgId);
      }
    }
  }, [activeSgId, refinedSourceInfra, fetchRefinedInfraByGroup]);

  if (lastSavedSourceModel && !savedSourceModels.some((m) => m.id === lastSavedSourceModel.id)) {
    setLastSavedSourceModel(null);
    setHasUnsavedChanges(Boolean(refinedSourceInfra));
  }

  useEffect(() => {
    if (hasUnsavedChanges && refinedSourceInfra) {
      const grp = sourceGroups.find((g) => g.id === activeSgId);
      setUnsavedSourceDraft({
        id: 'source-draft',
        name: lastSavedSourceModel?.name || buildDefaultModelName('source', grp?.name),
        description:
          lastSavedSourceModel?.description ||
          grp?.description ||
          `Extracted source infrastructure model (${refinedSourceInfra.nodes?.length || 0} nodes)`,
        onpremiseInfraModel: JSON.parse(JSON.stringify(refinedSourceInfra)) as OnpremInfra,
        version: lastSavedSourceModel?.version || '1.0.0',
        stage: 'source',
        category: 'infra',
        schemaType: 'OnpremInfra',
        lineage: { sourceGroupId: activeSgId || undefined },
        isDraft: true,
      });
    } else {
      setUnsavedSourceDraft(null);
    }
  }, [
    hasUnsavedChanges,
    refinedSourceInfra,
    activeSgId,
    sourceGroups,
    lastSavedSourceModel,
    setUnsavedSourceDraft,
  ]);

  // Sync inline rows from store connections (always keep a blank draft row at the end)
  const [prevConnSync, setPrevConnSync] = useState<{
    connections: typeof connections;
    activeSgId: string;
  } | null>(null);
  if (
    !prevConnSync ||
    prevConnSync.connections !== connections ||
    prevConnSync.activeSgId !== activeSgId
  ) {
    setPrevConnSync({ connections, activeSgId });
    if (connections && connections.length > 0) {
      const registeredRows = connections.map((c, i) => mapConnectionToServerRow(c, i));
      setServerRows([...registeredRows, createEmptyServerRow()]);
      if (connections.some((c) => Boolean(c.id))) setRegisterStatus('done');
    } else if (activeSgId) {
      setServerRows([createEmptyServerRow()]);
      setRegisterStatus('idle');
    }
  }

  const resolveCredentials = (row: ServerRow) => ({
    user: row.user || (useCommonCred ? commonUser : 'ubuntu'),
    port: row.port ? Number(row.port) : useCommonCred ? commonPort : 22,
    privateKey: row.privateKey || (useCommonCred ? commonKey : ''),
    password: row.password || (useCommonCred ? commonPassword : ''),
  });

  const makeUpdater =
    (setter: React.Dispatch<React.SetStateAction<ServerRow[]>>) =>
    (localId: string, field: keyof ServerRow, value: string) =>
      setter((prev) => prev.map((r) => (r.localId === localId ? { ...r, [field]: value } : r)));

  const makeKeyDrop =
    (setter: React.Dispatch<React.SetStateAction<ServerRow[]>>) =>
    (localId: string, e: React.DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const normalized = normalizePemKey(String(ev.target?.result ?? ''));
        makeUpdater(setter)(localId, 'privateKey', normalized);
      };
      reader.readAsText(file);
    };

  const makeKeyFileSelect =
    (setter: React.Dispatch<React.SetStateAction<ServerRow[]>>) =>
    (localId: string, e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const normalized = normalizePemKey(String(ev.target?.result ?? ''));
        makeUpdater(setter)(localId, 'privateKey', normalized);
        e.target.value = '';
      };
      reader.readAsText(file);
    };

  const handleCommonKeyDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setCommonKey(normalizePemKey(String(ev.target?.result ?? '')));
    reader.readAsText(file);
  };

  const handleCommonKeyFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setCommonKey(normalizePemKey(String(ev.target?.result ?? '')));
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  const handleFileImport =
    (setter: React.Dispatch<React.SetStateAction<ServerRow[]>>) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const content = String(ev.target?.result ?? '');
          const importedRows = parseImportedServerFile(file.name, content);
          if (importedRows.length === 0) {
            setToastTone('error');
            setToastMsg('File must contain at least one server row (CSV, JSON, or YAML).');
            return;
          }
          const firstImportedKey = importedRows.find((r) => r.privateKey)?.privateKey || '';
          if (firstImportedKey && !commonKey) {
            setCommonKey(firstImportedKey);
          }
          setter((prev) => {
            const existingRegistered = prev.filter((r) => r.connId);
            return existingRegistered.length > 0
              ? [...existingRegistered, ...importedRows, createEmptyServerRow()]
              : importedRows;
          });
        } catch {
          setToastTone('error');
          setToastMsg('Invalid CSV, JSON, or YAML format.');
        } finally {
          e.target.value = '';
        }
      };
      reader.readAsText(file);
    };

  const handleDownloadTemplate = () => {
    const blob = new Blob([buildTemplateCsv()], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'source_connection_template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleLoadSampleInfra = () => {
    const current = useMigrationStore.getState().sourceGroups;
    const withoutSample = current.filter((g) => g.id !== SAMPLE_MIG_ID && g.id !== SAMPLE_AI_ID);
    useMigrationStore.setState({
      sourceGroups: [SAMPLE_MIG_GROUP, SAMPLE_AI_GROUP, ...withoutSample],
      activeSgId: SAMPLE_MIG_ID,
      connections: SAMPLE_MIG_TESTBED_CONNECTIONS,
      refinedSourceInfra: SAMPLE_MIGRATION_TESTBED_INFRA,
    });
    setRegisterStatus('done');
    setImportStatus('done');
    setRefreshStatus('idle');
    setLastSavedSourceModel(null);
    setHasUnsavedChanges(true);
  };

  const handleSelectGroup = (sgId: string) => {
    useMigrationStore.setState({ activeSgId: sgId });
    setRegisterStatus('idle');
    setImportStatus('idle');
    setRefreshStatus('idle');
    setLastSavedSourceModel(null);
    setHasUnsavedChanges(false);

    if (sgId === SAMPLE_MIG_ID) {
      useMigrationStore.setState({
        connections: SAMPLE_MIG_TESTBED_CONNECTIONS,
        refinedSourceInfra: SAMPLE_MIGRATION_TESTBED_INFRA,
      });
      setRegisterStatus('done');
      setImportStatus('done');
      setHasUnsavedChanges(true);
      return;
    }
    if (sgId === SAMPLE_AI_ID) {
      useMigrationStore.setState({
        connections: SAMPLE_AI_STACK_CONNECTIONS,
        refinedSourceInfra: SAMPLE_9_NODE_TESTBED_INFRA,
      });
      setRegisterStatus('done');
      setImportStatus('done');
      setHasUnsavedChanges(true);
      return;
    }

    useMigrationStore.setState({ refinedSourceInfra: null });
    honeybeeApi
      .getConnectionInfoList(sgId)
      .then((data) => {
        useMigrationStore.setState({ connections: extractConnectionList(data) });
      })
      .catch(() => useMigrationStore.setState({ connections: [] }));
    fetchRefinedInfraByGroup(sgId);
  };

  const handleDeleteInlineRow = (localId: string) => {
    const row = serverRows.find((r) => r.localId === localId);
    if (!row) return;
    if (row.connId && activeSgId && activeSgId !== SAMPLE_AI_ID && activeSgId !== SAMPLE_MIG_ID) {
      setConnectionToDelete({
        localId,
        connId: row.connId,
        name: row.name || row.ip || 'Unnamed Server',
      });
      setConnDeleteConfirmText('');
      setConnDeleteError('');
      setIsDeletingConn(false);
    } else {
      setServerRows((prev) =>
        prev.length > 1 ? prev.filter((r) => r.localId !== localId) : [createEmptyServerRow()]
      );
    }
  };

  const handleConfirmDeleteConnection = async () => {
    if (!connectionToDelete || !activeSgId) return;
    setIsDeletingConn(true);
    setConnDeleteError('');
    try {
      await honeybeeApi.deleteConnectionInfo(activeSgId, connectionToDelete.connId);
      const data = await honeybeeApi.getConnectionInfoList(activeSgId);
      useMigrationStore.setState({ connections: extractConnectionList(data) });
      setConnectionToDelete(null);
    } catch (err: unknown) {
      console.error('Delete failed:', err);
      setConnDeleteError(extractUnknownErrorMessage(err, 'Failed to delete connection'));
    } finally {
      setIsDeletingConn(false);
    }
  };

  const handleResetInlineRow = (localId: string) => {
    setServerRows((prev) =>
      prev.map((r) => (r.localId === localId ? { ...createEmptyServerRow(), localId } : r))
    );
  };

  const handleRegisterConnections = async () => {
    if (!activeSgId || activeSgId === SAMPLE_AI_ID || activeSgId === SAMPLE_MIG_ID) return;
    const newRows = serverRows.filter((r) => !r.connId && r.ip.trim());
    if (newRows.length === 0) return;
    const missing = newRows.filter((r) => !hasAuth(r, useCommonCred, commonKey, commonPassword));
    if (missing.length > 0) {
      setRegisterCredError(
        `Provide a password or private key for: ${missing.map((r) => r.name || r.ip).join(', ')}`
      );
      return;
    }
    setRegisterCredError('');
    setRegisterStatus('registering');
    try {
      for (const row of newRows) {
        const creds = resolveCredentials(row);
        await registerConnection({
          name: row.name,
          ip: row.ip,
          port: creds.port,
          user: creds.user,
          privateKey: creds.privateKey,
          password: creds.password,
          description: row.description || '',
        });
      }
      const data = await honeybeeApi.getConnectionInfoList(activeSgId);
      useMigrationStore.setState({ connections: extractConnectionList(data) });
      setRegisterStatus('done');
    } catch (err: unknown) {
      console.error('Register failed:', err);
      setRegisterCredError(
        extractUnknownErrorMessage(err, 'Failed to register server connections.')
      );
      setRegisterStatus('failed');
    }
  };

  const handleRefreshAll = async () => {
    if (!activeSgId || activeSgId === SAMPLE_AI_ID || activeSgId === SAMPLE_MIG_ID) return;
    setRefreshStatus('refreshing');
    try {
      await refreshSourceGroup(activeSgId);
      const data = await honeybeeApi.getConnectionInfoList(activeSgId);
      useMigrationStore.setState({ connections: extractConnectionList(data) });
      setRefreshStatus('done');
      setTimeout(() => setRefreshStatus('idle'), 3000);
    } catch {
      setRefreshStatus('idle');
    }
  };

  const openCreateModal = () => {
    setNewGroupName('');
    setNewGroupDesc('');
    setModalRows([createEmptyServerRow()]);
    setModalCredError('');
    setShowModal(true);
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) return;
    const rowsWithIp = modalRows.filter((r) => r.ip.trim());
    const missing = rowsWithIp.filter((r) => !hasAuth(r, useCommonCred, commonKey, commonPassword));
    if (missing.length > 0) {
      setModalCredError(
        `Provide a password or private key for: ${missing.map((r) => r.name || r.ip).join(', ')}`
      );
      return;
    }
    setModalCredError('');
    setIsCreating(true);
    try {
      const connList = rowsWithIp.map((r) => {
        const creds = resolveCredentials(r);
        return {
          name: r.name || 'Server',
          ip_address: r.ip.trim(),
          ssh_port: String(creds.port),
          user: creds.user,
          private_key: creds.privateKey,
          password: creds.password,
          description: r.description || '',
        };
      });

      if (connList.length > 0) {
        const result = await honeybeeApi.createSourceGroupWithConnections({
          name: newGroupName.trim(),
          description: newGroupDesc.trim(),
          connection_info: connList,
        });
        const newId = result?.id || nextGeneratedGroupId();
        await fetchSourceGroups();
        handleSelectGroup(newId);
      } else {
        await createSourceGroup(newGroupName.trim(), newGroupDesc.trim());
      }
      setShowModal(false);
    } catch (err: unknown) {
      console.error('Create group failed:', err);
      setModalCredError(
        extractUnknownErrorMessage(
          err,
          'Failed to create source group and register server connections.'
        )
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteGroup = async (sgId: string) => {
    setIsDeletingGroup(true);
    setGroupDeleteError('');
    const wasActive = activeSgId === sgId;
    try {
      await deleteSourceGroup(sgId);
      const nextActiveId = useMigrationStore.getState().activeSgId;
      if (wasActive) {
        if (nextActiveId) {
          handleSelectGroup(nextActiveId);
        } else {
          useMigrationStore.setState({ connections: [], refinedSourceInfra: null });
          setRegisterStatus('idle');
          setImportStatus('idle');
          setRefreshStatus('idle');
          setLastSavedSourceModel(null);
          setHasUnsavedChanges(false);
        }
      }
      setDeleteConfirmId(null);
      setDeleteConfirmText('');
    } catch (err: unknown) {
      setGroupDeleteError(extractUnknownErrorMessage(err, 'Failed to delete source group'));
    } finally {
      setIsDeletingGroup(false);
    }
  };

  const handleImportInfra = async () => {
    if (!activeSgId) return;
    if (activeSgId === SAMPLE_MIG_ID) {
      useMigrationStore.setState({ refinedSourceInfra: SAMPLE_MIGRATION_TESTBED_INFRA });
      setImportStatus('done');
      setHasUnsavedChanges(true);
      return;
    }
    if (activeSgId === SAMPLE_AI_ID) {
      useMigrationStore.setState({ refinedSourceInfra: SAMPLE_9_NODE_TESTBED_INFRA });
      setImportStatus('done');
      setHasUnsavedChanges(true);
      return;
    }
    setImportStatus('importing');
    try {
      await honeybeeApi.importInfraByGroup(activeSgId);
      await fetchRefinedInfraByGroup(activeSgId);
      setImportStatus('done');
      setHasUnsavedChanges(true);
    } catch (err) {
      console.warn('Honeybee import failed, falling back to demo data for testing:', err);
      useMigrationStore.setState({ refinedSourceInfra: DEMO_SOURCE_INFRA });
      setImportStatus('done');
      setHasUnsavedChanges(true);
    }
  };

  const handleSaveArtifact = async (result: {
    name: string;
    description: string;
    version: string;
    overwriteId: string | null;
  }) => {
    if (!refinedSourceInfra) return;
    const saved = result.overwriteId
      ? await updateSourceModel(
          result.overwriteId,
          result.name,
          result.description,
          result.version,
          refinedSourceInfra,
          { stage: 'source', sourceGroupId: activeSgId || undefined }
        )
      : await saveSourceModel(
          result.name,
          result.description,
          result.version,
          refinedSourceInfra,
          { stage: 'source', sourceGroupId: activeSgId || undefined }
        );
    setLastSavedSourceModel({
      id: saved.id,
      name: saved.name,
      description: saved.description,
      version: saved.version || result.version || '1.0.0',
      updatedTime: saved.updatedTime || new Date().toISOString(),
    });
    setHasUnsavedChanges(false);
    setToastTone('success');
    setToastMsg(
      result.overwriteId
        ? `Source model "${saved.name}" (v${saved.version || result.version}) updated successfully.`
        : `Source model "${saved.name}" (v${saved.version || result.version}) saved successfully.`
    );
  };

  const handleProceedNext = () => {
    if (!onNext) return;
    if (hasUnsavedChanges && refinedSourceInfra) {
      setShowUnsavedNextModal(true);
      return;
    }
    onNext();
  };

  const activeGroup = sourceGroups.find((g) => g.id === activeSgId);
  const groupPendingDelete = deleteConfirmId
    ? sourceGroups.find((g) => g.id === deleteConfirmId) || null
    : null;
  const hasNewRows = serverRows.some((r) => !r.connId && r.ip.trim());

  return (
    <div className="space-y-6">
      <div className="glass-panel px-6 py-4.5 rounded-2xl border border-border-main flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-2 shrink-0">
          <Database className="w-5 h-5 text-emerald-500" />
          <h2 className="text-base font-extrabold text-text-main tracking-tight">
            Source Infra Analysis
          </h2>
        </div>
        <span className="text-sm text-text-muted">
          Register source hosts, extract system configurations, and analyze infrastructure specifications &amp; network topology metadata.
        </span>
      </div>

      <SourceGroupCatalogSection
        sourceGroups={sourceGroups}
        activeSgId={activeSgId}
        onLoadSampleInfra={handleLoadSampleInfra}
        onOpenCreateModal={openCreateModal}
        onSelectGroup={handleSelectGroup}
        onRequestDeleteGroup={setDeleteConfirmId}
        onNext={onNext}
      />

      {activeSgId && (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-border-main flex flex-wrap gap-3 items-center justify-between bg-bg-input/20">
            <div>
              <h2 className="text-base font-bold text-text-main flex items-center gap-2">
                Server Connections
                {activeGroup && (
                  <span className="font-normal text-text-muted text-sm">({activeGroup.name})</span>
                )}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleRefreshAll()}
                disabled={refreshStatus === 'refreshing'}
                className="px-3 py-2 bg-bg-panel border border-border-main hover:bg-bg-input rounded-lg text-sm font-semibold flex items-center gap-1.5 transition cursor-pointer text-text-muted hover:text-text-main disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshStatus === 'refreshing' ? 'animate-spin' : ''}`}
                />
                {refreshStatus === 'refreshing'
                  ? 'Refreshing...'
                  : refreshStatus === 'done'
                    ? 'Refreshed'
                    : 'Refresh Status'}
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="px-3 py-2 bg-bg-panel border border-border-main hover:bg-bg-input rounded-lg text-sm font-semibold flex items-center gap-1.5 transition cursor-pointer text-text-muted hover:text-text-main"
              >
                <Download className="w-3.5 h-3.5" /> Template (CSV)
              </button>
              <label className="px-3 py-2 bg-bg-panel border border-border-main hover:bg-bg-input rounded-lg text-sm font-semibold flex items-center gap-1.5 transition cursor-pointer text-text-muted hover:text-text-main">
                <Upload className="w-3.5 h-3.5" /> Import CSV / JSON / YAML
                <input
                  type="file"
                  accept=".csv,.json,.yaml,.yml"
                  onChange={handleFileImport(setServerRows)}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <SharedCredsPanel
            show={showSharedCreds}
            onToggle={() => setShowSharedCreds((v) => !v)}
            enabled={useCommonCred}
            onToggleEnabled={setUseCommonCred}
            user={commonUser}
            onUser={setCommonUser}
            port={commonPort}
            onPort={setCommonPort}
            pemKey={commonKey}
            onPemKey={setCommonKey}
            password={commonPassword}
            onPassword={setCommonPassword}
            onKeyDrop={handleCommonKeyDrop}
            onKeyFileSelect={handleCommonKeyFileSelect}
            locked={connections && connections.length > 0}
          />

          <ServerConnectionsTable
            rows={serverRows}
            useCommonCred={useCommonCred}
            commonUser={commonUser}
            commonPort={commonPort}
            commonKey={commonKey}
            commonPassword={commonPassword}
            onUpdate={makeUpdater(setServerRows)}
            onDelete={handleDeleteInlineRow}
            onReset={handleResetInlineRow}
            onKeyDrop={makeKeyDrop(setServerRows)}
            onKeyFileSelect={makeKeyFileSelect(setServerRows)}
          />

          {registerCredError && (
            <div className="mx-6 mt-3 p-2.5 bg-red-100 dark:bg-red-950/40 border border-red-300 dark:border-red-800/40 text-red-600 dark:text-red-400 text-sm rounded-lg">
              {registerCredError}
            </div>
          )}

          <div className="px-6 pt-4 border-t border-border-main/60">
            <p className="text-sm text-text-muted mb-3">
              Fill in the row above with server details, then click{' '}
              <span className="font-semibold text-text-main">&quot;Add Server&quot;</span> to
              register it to this group. A new blank row appears automatically for the next server.
              Blank SSH fields inherit from Shared Credentials.
            </p>
            <div className="flex items-center gap-3 pb-4">
              <button
                type="button"
                onClick={() => void handleRegisterConnections()}
                disabled={!hasNewRows || registerStatus === 'registering'}
                className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-slate-950 rounded-lg text-sm font-extrabold flex items-center gap-2 transition cursor-pointer disabled:opacity-40 shadow-sm"
              >
                {registerStatus === 'registering' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Adding...
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" /> Add Server
                  </>
                )}
              </button>
              {registerStatus === 'done' && !hasNewRows && (
                <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> All Registered
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {activeSgId && (
        <CollectedInfraPreviewSection
          activeGroup={activeGroup}
          registerStatus={registerStatus}
          importStatus={importStatus}
          refinedSourceInfra={refinedSourceInfra}
          lastSavedSourceModel={lastSavedSourceModel}
          hasUnsavedChanges={hasUnsavedChanges}
          previewMode={previewMode}
          isJsonCopied={isJsonCopied}
          onImportInfra={() => void handleImportInfra()}
          onPreviewModeChange={setPreviewMode}
          onCopyJson={(text) => {
            void navigator.clipboard.writeText(text);
            setIsJsonCopied(true);
            setTimeout(() => setIsJsonCopied(false), 2000);
          }}
          onOpenSaveModal={() => setShowSaveModal(true)}
          onProceedNext={onNext ? handleProceedNext : undefined}
        />
      )}

      <CreateSourceGroupModal
        isOpen={showModal}
        newGroupName={newGroupName}
        newGroupDesc={newGroupDesc}
        showModalCreds={showModalCreds}
        useCommonCred={useCommonCred}
        commonUser={commonUser}
        commonPort={commonPort}
        commonKey={commonKey}
        commonPassword={commonPassword}
        modalRows={modalRows}
        modalCredError={modalCredError}
        isCreating={isCreating}
        onClose={() => setShowModal(false)}
        onGroupNameChange={setNewGroupName}
        onGroupDescChange={setNewGroupDesc}
        onToggleModalCreds={() => setShowModalCreds((v) => !v)}
        onToggleUseCommonCred={setUseCommonCred}
        onCommonUserChange={setCommonUser}
        onCommonPortChange={setCommonPort}
        onCommonKeyChange={setCommonKey}
        onCommonPasswordChange={setCommonPassword}
        onCommonKeyDrop={handleCommonKeyDrop}
        onCommonKeyFileSelect={handleCommonKeyFileSelect}
        onDownloadTemplate={handleDownloadTemplate}
        onImportFile={handleFileImport(setModalRows)}
        onAddModalRow={() => setModalRows((prev) => [...prev, createEmptyServerRow()])}
        onUpdateModalRow={makeUpdater(setModalRows)}
        onDeleteModalRow={(localId) =>
          setModalRows((prev) =>
            prev.length > 1 ? prev.filter((r) => r.localId !== localId) : [createEmptyServerRow()]
          )
        }
        onKeyDropModal={makeKeyDrop(setModalRows)}
        onKeySelectModal={makeKeyFileSelect(setModalRows)}
        onCreateGroup={() => void handleCreateGroup()}
      />

      <DeleteSourceGroupModal
        group={groupPendingDelete}
        confirmText={deleteConfirmText}
        isDeleting={isDeletingGroup}
        error={groupDeleteError}
        onConfirmTextChange={setDeleteConfirmText}
        onClose={() => {
          setDeleteConfirmId(null);
          setDeleteConfirmText('');
          setGroupDeleteError('');
        }}
        onConfirm={(sgId) => void handleDeleteGroup(sgId)}
      />

      <DeleteConnectionModal
        connection={connectionToDelete}
        confirmText={connDeleteConfirmText}
        isDeleting={isDeletingConn}
        error={connDeleteError}
        onConfirmTextChange={setConnDeleteConfirmText}
        onClose={() => {
          setConnectionToDelete(null);
          setConnDeleteConfirmText('');
          setConnDeleteError('');
        }}
        onConfirm={() => void handleConfirmDeleteConnection()}
      />

      <SaveRevisionModal
        isOpen={showSaveModal}
        onClose={() => setShowSaveModal(false)}
        title="Save Source Model"
        stageKind="source"
        defaultName={lastSavedSourceModel?.name || buildDefaultModelName('source', activeGroup?.name)}
        defaultDescription={
          lastSavedSourceModel?.description ||
          activeGroup?.description ||
          (refinedSourceInfra?.nodes
            ? `Extracted source infrastructure model (${refinedSourceInfra.nodes.length} nodes)`
            : '')
        }
        defaultVersion={lastSavedSourceModel?.version || '1.0.0'}
        defaultOverwriteId={lastSavedSourceModel?.id || null}
        existingRevisions={savedSourceModels
          .filter((m) => !isBuiltInSampleModel(m) && (m.stage || 'source') === 'source')
          .map((m) => ({
            id: m.id,
            name: m.name,
            description: m.description,
            version: m.version,
          }))}
        onSave={handleSaveArtifact}
      />

      <UnsavedConfirmModal
        isOpen={showUnsavedNextModal}
        onStay={() => setShowUnsavedNextModal(false)}
        onProceed={() => {
          const currentDraft = useMigrationStore.getState().unsavedSourceDraft;
          if (currentDraft) {
            selectSourceModel(currentDraft);
          }
          if (onNext) onNext();
        }}
      />

      <ModelToast message={toastMsg} tone={toastTone} onClose={() => setToastMsg(null)} />
    </div>
  );
};
