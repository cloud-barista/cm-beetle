'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FlaskConical,
  GitBranch,
  RefreshCw,
  RotateCcw,
  Save,
} from 'lucide-react';
import { artifactApi, testingApi } from '../../api/client';
import {
  ArtifactLineageGraph,
  TestIssue,
  TestIssueDetail,
  TestRun,
  TestRunDetail,
  TriageStatus,
} from '../../types/testing';
import { ArtifactLineageDAG } from '../common/ArtifactLineageDAG';

type DashboardView = 'issues' | 'runs';

const SUBSYSTEM_OPTIONS = ['', 'cm-beetle', 'cb-tumblebug', 'cb-spider', 'csp-constraint', 'env-transient'] as const;
const TRIAGE_STATUS_OPTIONS: TriageStatus[] = ['draft', 'confirmed', 'filed', 'resolved', 'dismissed'];

export const VarifierTestingDashboard: React.FC = () => {
  const [view, setView] = React.useState<DashboardView>('issues');
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [runs, setRuns] = React.useState<TestRun[]>([]);
  const [issues, setIssues] = React.useState<TestIssue[]>([]);

  // Issue filters
  const [subsystemFilter, setSubsystemFilter] = React.useState<string>('');
  const [triageFilter, setTriageFilter] = React.useState<string>('');
  const [cspFilter, setCspFilter] = React.useState<string>('');
  const [minOccurrences, setMinOccurrences] = React.useState<number>(1);

  // Run filters
  const [tierFilter, setTierFilter] = React.useState<string>('');
  const [runStatusFilter, setRunStatusFilter] = React.useState<string>('');

  // Selected detail states
  const [selectedFingerprint, setSelectedFingerprint] = React.useState<string | null>(null);
  const [issueDetail, setIssueDetail] = React.useState<TestIssueDetail | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);

  const [selectedRunId, setSelectedRunId] = React.useState<string | null>(null);
  const [runDetail, setRunDetail] = React.useState<TestRunDetail | null>(null);

  // Triage form states
  const [formStatus, setFormStatus] = React.useState<TriageStatus>('draft');
  const [formIssueUrl, setFormIssueUrl] = React.useState<string>('');
  const [formResolvedVersion, setFormResolvedVersion] = React.useState<string>('');
  const [formNote, setFormNote] = React.useState<string>('');
  const [savingTriage, setSavingTriage] = React.useState(false);
  const [triageFeedback, setTriageFeedback] = React.useState<string | null>(null);

  // Copy feedback + inline Artifact DAG viewer
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [activeDag, setActiveDag] = React.useState<ArtifactLineageGraph | null>(null);
  const [dagError, setDagError] = React.useState<string | null>(null);

  const fetchAll = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [fetchedRuns, fetchedIssues] = await Promise.all([
        testingApi.listRuns({
          tier: tierFilter || undefined,
          status: runStatusFilter || undefined,
          limit: 50,
        }),
        testingApi.listIssues({
          subsystem: subsystemFilter || undefined,
          triageStatus: triageFilter || undefined,
          csp: cspFilter.trim() || undefined,
          limit: 100,
        }),
      ]);
      setRuns(fetchedRuns);
      setIssues(fetchedIssues);

      if (fetchedIssues.length > 0) {
        setSelectedFingerprint((curr) => curr ?? fetchedIssues[0].fingerprint);
      }
      if (fetchedRuns.length > 0) {
        setSelectedRunId((curr) => curr ?? fetchedRuns[0].runId);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to load Varifier testing data');
    } finally {
      setLoading(false);
    }
  }, [tierFilter, runStatusFilter, subsystemFilter, triageFilter, cspFilter]);

  React.useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  React.useEffect(() => {
    if (!selectedFingerprint) {
      setIssueDetail(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    setTriageFeedback(null);
    setActiveDag(null);
    setDagError(null);
    testingApi
      .getIssueDetail(selectedFingerprint)
      .then((detail) => {
        if (cancelled) return;
        setIssueDetail(detail);
        const st = (detail.issue.triageStatus || 'draft') as TriageStatus;
        setFormStatus(TRIAGE_STATUS_OPTIONS.includes(st) ? st : 'draft');
        setFormIssueUrl(detail.issue.externalIssueUrl || '');
        setFormResolvedVersion(detail.issue.resolvedInVersion || '');
        setFormNote(detail.issue.triageNote || '');
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to load issue detail');
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedFingerprint]);

  React.useEffect(() => {
    if (!selectedRunId || view !== 'runs') return;
    let cancelled = false;
    setDetailLoading(true);
    setActiveDag(null);
    setDagError(null);
    testingApi
      .getRunDetail(selectedRunId)
      .then((detail) => {
        if (!cancelled) setRunDetail(detail);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to load run detail');
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedRunId, view]);

  const handleCopy = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      setErrorMsg('Clipboard access denied');
    }
  };

  const handleInspectArtifact = async (artifactId?: string) => {
    if (!artifactId) return;
    setDagError(null);
    try {
      const graph = await artifactApi.getArtifactLineage(artifactId);
      setActiveDag(graph);
    } catch (err: any) {
      setDagError(err?.response?.data?.message || err?.message || `Failed to load lineage for ${artifactId}`);
      setActiveDag(null);
    }
  };

  const handleSaveTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFingerprint) return;
    setSavingTriage(true);
    setTriageFeedback(null);
    try {
      const updated = await testingApi.updateIssueTriage(selectedFingerprint, {
        triageStatus: formStatus,
        externalIssueUrl: formIssueUrl.trim(),
        triageNote: formNote.trim(),
        resolvedInVersion: formResolvedVersion.trim(),
      });
      setIssueDetail((prev) => (prev ? { ...prev, issue: updated } : prev));
      setIssues((prev) => prev.map((it) => (it.fingerprint === updated.fingerprint ? updated : it)));
      setTriageFeedback('Triage metadata saved');
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to update issue triage');
    } finally {
      setSavingTriage(false);
    }
  };

  const visibleIssues = React.useMemo(
    () => issues.filter((iss) => (iss.occurrenceCount ?? 1) >= minOccurrences),
    [issues, minOccurrences]
  );

  const reopenedTotal = issues.filter((iss) => (iss.reopenedCount ?? 0) > 0).length;
  const resolvedTotal = issues.filter((iss) => iss.triageStatus === 'resolved').length;

  const getTriageBadgeClass = (status?: string) => {
    switch ((status || 'draft').toLowerCase()) {
      case 'resolved':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
      case 'confirmed':
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
      case 'filed':
        return 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30';
      case 'dismissed':
        return 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30';
      default:
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
    }
  };

  const sampleReplayCmd = issueDetail?.cases.find((c) => c.replayCommand)?.replayCommand || '';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel p-6 rounded-2xl border border-emerald-500/30 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
            <FlaskConical className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-text-main">Varifier Quality Feedback Loop</h1>
            <p className="text-sm text-text-muted">
              Track diversity-driven Varifier runs, inspect 5W1H issue drafts, and trace failing Artifact DAG lineage.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-xl border border-border-main bg-bg-input p-1">
            <button
              type="button"
              onClick={() => setView('issues')}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-extrabold transition cursor-pointer ${
                view === 'issues'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-text-muted hover:text-text-main'
              }`}
            >
              5W1H Issue Triage ({visibleIssues.length})
            </button>
            <button
              type="button"
              onClick={() => setView('runs')}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-extrabold transition cursor-pointer ${
                view === 'runs'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-text-muted hover:text-text-main'
              }`}
            >
              Varifier Runs ({runs.length})
            </button>
          </div>

          <button
            type="button"
            onClick={fetchAll}
            disabled={loading}
            className="px-4 py-2 rounded-xl border border-border-input bg-bg-panel hover:border-emerald-500/50 text-sm font-extrabold text-text-main flex items-center gap-2 cursor-pointer transition"
          >
            <RefreshCw className={`w-4 h-4 text-emerald-500 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-extrabold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel p-4 rounded-2xl border border-border-main space-y-1">
          <span className="text-sm font-normal text-text-muted block">Total Runs</span>
          <span className="text-2xl font-extrabold text-text-main block">{runs.length}</span>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-border-main space-y-1">
          <span className="text-sm font-normal text-text-muted block">Tracked 5W1H Issues</span>
          <span className="text-2xl font-extrabold text-text-main block">{issues.length}</span>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-border-main space-y-1">
          <span className="text-sm font-normal text-text-muted block">Reopened Regressions</span>
          <span className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 block">{reopenedTotal}</span>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-border-main space-y-1">
          <span className="text-sm font-normal text-text-muted block">Resolved Issues</span>
          <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 block">{resolvedTotal}</span>
        </div>
      </div>

      {view === 'issues' ? (
        <div className="space-y-4">
          {/* Issue Filters */}
          <div className="glass-panel p-4 rounded-2xl border border-border-main grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="space-y-1 block">
              <span className="text-sm font-normal text-text-muted block">Subsystem</span>
              <select
                value={subsystemFilter}
                onChange={(e) => setSubsystemFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-bg-input border border-border-input text-sm font-extrabold text-slate-800 dark:text-text-main"
              >
                <option value="">All Subsystems</option>
                {SUBSYSTEM_OPTIONS.filter(Boolean).map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="text-sm font-normal text-text-muted block">Triage Status</span>
              <select
                value={triageFilter}
                onChange={(e) => setTriageFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-bg-input border border-border-input text-sm font-extrabold text-slate-800 dark:text-text-main"
              >
                <option value="">All Statuses</option>
                {TRIAGE_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="text-sm font-normal text-text-muted block">Affected CSP</span>
              <input
                type="text"
                placeholder="e.g. aws, azure, gcp"
                value={cspFilter}
                onChange={(e) => setCspFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-bg-input border border-border-input text-sm font-extrabold text-slate-800 dark:text-text-main"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-sm font-normal text-text-muted block">Min Occurrences</span>
              <input
                type="number"
                min={1}
                value={minOccurrences}
                onChange={(e) => setMinOccurrences(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 rounded-xl bg-bg-input border border-border-input text-sm font-extrabold text-slate-800 dark:text-text-main"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Issue List */}
            <div className="lg:col-span-5 glass-panel p-4 rounded-2xl border border-border-main space-y-3 max-h-[760px] overflow-y-auto">
              {visibleIssues.length === 0 ? (
                <div className="p-6 text-center text-sm text-text-muted">
                  No 5W1H issues match the selected filters.
                </div>
              ) : (
                visibleIssues.map((iss) => {
                  const selected = iss.fingerprint === selectedFingerprint;
                  return (
                    <button
                      key={iss.fingerprint}
                      type="button"
                      onClick={() => setSelectedFingerprint(iss.fingerprint)}
                      className={`w-full text-left p-4 rounded-xl border transition cursor-pointer space-y-2 ${
                        selected
                          ? 'border-emerald-500 bg-emerald-500/10 shadow-sm'
                          : 'border-border-main bg-bg-main/30 hover:border-teal-500/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`px-2 py-0.5 text-xs font-extrabold uppercase rounded-md border ${getTriageBadgeClass(iss.triageStatus)}`}>
                          {iss.triageStatus || 'draft'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {(iss.reopenedCount ?? 0) > 0 && (
                            <span className="px-2 py-0.5 text-xs font-extrabold uppercase rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1">
                              <RotateCcw className="w-3 h-3" />
                              <span>Reopened {iss.reopenedCount}x</span>
                            </span>
                          )}
                          <span className="px-2 py-0.5 text-xs font-extrabold rounded-md bg-bg-input border border-border-main text-text-main">
                            {iss.occurrenceCount ?? 1}x
                          </span>
                        </div>
                      </div>

                      <div className="text-sm font-extrabold text-text-main line-clamp-2">{iss.title}</div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 font-extrabold uppercase">
                          {iss.subsystem}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-bg-input border border-border-main text-text-muted font-extrabold">
                          {iss.category}
                        </span>
                        {(iss.affectedCsps ?? []).map((csp) => (
                          <span
                            key={csp}
                            className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-extrabold uppercase"
                          >
                            {csp}
                          </span>
                        ))}
                      </div>

                      <div className="text-xs font-mono text-text-muted truncate">{iss.fingerprint}</div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Issue Detail & Triage Panel */}
            <div className="lg:col-span-7 glass-panel p-5 rounded-2xl border border-border-main space-y-5">
              {detailLoading ? (
                <div className="p-8 text-center text-sm text-text-muted">Loading issue details...</div>
              ) : !issueDetail ? (
                <div className="p-8 text-center text-sm text-text-muted">Select a 5W1H issue to inspect and triage.</div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-main pb-4">
                    <div className="space-y-1 min-w-0">
                      <h2 className="text-base font-extrabold text-text-main">{issueDetail.issue.title}</h2>
                      <div className="flex flex-wrap items-center gap-3 text-sm">
                        <span className="font-normal text-text-muted">Fingerprint:</span>
                        <span className="font-extrabold font-mono text-text-main">{issueDetail.issue.fingerprint}</span>
                        {issueDetail.issue.lastSeenVersion && (
                          <>
                            <span className="font-normal text-text-muted">Last Seen Version:</span>
                            <span className="font-extrabold text-teal-600 dark:text-teal-400">
                              {issueDetail.issue.lastSeenVersion}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {sampleReplayCmd && (
                        <button
                          type="button"
                          onClick={() => handleCopy('replay', sampleReplayCmd)}
                          className="px-3 py-1.5 rounded-xl border border-border-input bg-bg-input hover:border-emerald-500/50 text-sm font-extrabold text-slate-800 dark:text-text-main flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedKey === 'replay' ? (
                            <ClipboardCheck className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <Copy className="w-4 h-4 text-emerald-500" />
                          )}
                          <span>{copiedKey === 'replay' ? 'Copied' : 'Copy Replay Command'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy('markdown', issueDetail.issue.issueMarkdown)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedKey === 'markdown' ? <ClipboardCheck className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        <span>{copiedKey === 'markdown' ? 'Copied' : 'Copy 5W1H Markdown'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Triage Form */}
                  <form onSubmit={handleSaveTriage} className="p-4 rounded-xl bg-bg-main/40 border border-border-main space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-sm font-normal text-text-muted block">Triage Status</span>
                        <select
                          value={formStatus}
                          onChange={(e) => setFormStatus(e.target.value as TriageStatus)}
                          className="w-full px-3 py-2 rounded-xl bg-bg-input border border-border-input text-sm font-extrabold text-slate-800 dark:text-text-main"
                        >
                          {TRIAGE_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1 block">
                        <span className="text-sm font-normal text-text-muted block">External Issue URL</span>
                        <input
                          type="url"
                          placeholder="https://github.com/..."
                          value={formIssueUrl}
                          onChange={(e) => setFormIssueUrl(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-bg-input border border-border-input text-sm font-extrabold text-slate-800 dark:text-text-main"
                        />
                      </label>

                      <label className="space-y-1 block">
                        <span className="text-sm font-normal text-text-muted block">Resolved In Version</span>
                        <input
                          type="text"
                          placeholder="e.g. v0.6.8"
                          value={formResolvedVersion}
                          onChange={(e) => setFormResolvedVersion(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-bg-input border border-border-input text-sm font-extrabold text-slate-800 dark:text-text-main"
                        />
                      </label>
                    </div>

                    <label className="space-y-1 block">
                      <span className="text-sm font-normal text-text-muted block">Triage Note</span>
                      <textarea
                        rows={2}
                        placeholder="Root cause notes, owner, or verification comments..."
                        value={formNote}
                        onChange={(e) => setFormNote(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-bg-input border border-border-input text-sm font-extrabold text-slate-800 dark:text-text-main"
                      />
                    </label>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm text-emerald-600 dark:text-emerald-400 font-extrabold">
                        {triageFeedback || ''}
                      </span>
                      <button
                        type="submit"
                        disabled={savingTriage}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-extrabold flex items-center gap-2 cursor-pointer"
                      >
                        <Save className="w-4 h-4" />
                        <span>{savingTriage ? 'Saving...' : 'Save Triage'}</span>
                      </button>
                    </div>
                  </form>

                  {/* 5W1H Markdown Preview */}
                  <div className="space-y-2">
                    <span className="text-sm font-normal text-text-muted block">5W1H Issue Draft</span>
                    <pre className="p-4 rounded-xl bg-bg-input/70 border border-border-input text-sm font-mono text-slate-800 dark:text-text-main whitespace-pre-wrap overflow-x-auto max-h-[280px]">
                      {issueDetail.issue.issueMarkdown}
                    </pre>
                  </div>

                  {/* Linked Failing Cases & Artifact DAG Trace */}
                  <div className="space-y-2">
                    <span className="text-sm font-normal text-text-muted block">
                      Linked Failing Cases ({issueDetail.cases.length})
                    </span>
                    <div className="space-y-2 max-h-[240px] overflow-y-auto">
                      {issueDetail.cases.map((tc) => (
                        <div
                          key={tc.caseId}
                          className="p-3 rounded-xl border border-border-main bg-bg-main/30 flex flex-wrap items-center justify-between gap-2 text-sm"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-extrabold font-mono text-text-main">{tc.caseId}</span>
                              <span className="px-2 py-0.5 text-xs font-extrabold uppercase rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                                {tc.csp}
                              </span>
                              <span className="text-xs font-mono text-text-muted">{tc.region}</span>
                            </div>
                            {tc.errorMessage && (
                              <div className="text-xs text-rose-600 dark:text-rose-400 truncate max-w-[460px]">
                                {tc.errorMessage}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {tc.inputArtifactId && (
                              <button
                                type="button"
                                onClick={() => handleInspectArtifact(tc.inputArtifactId)}
                                className="px-2.5 py-1 rounded-lg border border-teal-500/40 bg-teal-500/10 text-xs font-extrabold text-teal-700 dark:text-teal-300 flex items-center gap-1 cursor-pointer"
                              >
                                <GitBranch className="w-3.5 h-3.5" />
                                <span>Input DAG</span>
                              </button>
                            )}
                            {tc.outputArtifactId && (
                              <button
                                type="button"
                                onClick={() => handleInspectArtifact(tc.outputArtifactId)}
                                className="px-2.5 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1 cursor-pointer"
                              >
                                <GitBranch className="w-3.5 h-3.5" />
                                <span>Output DAG</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Run Filters */}
          <div className="glass-panel p-4 rounded-2xl border border-border-main grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1 block">
              <span className="text-sm font-normal text-text-muted block">Execution Tier</span>
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-bg-input border border-border-input text-sm font-extrabold text-slate-800 dark:text-text-main"
              >
                <option value="">All Tiers</option>
                <option value="dry-run">dry-run</option>
                <option value="live">live</option>
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="text-sm font-normal text-text-muted block">Run Status</span>
              <select
                value={runStatusFilter}
                onChange={(e) => setRunStatusFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-bg-input border border-border-input text-sm font-extrabold text-slate-800 dark:text-text-main"
              >
                <option value="">All Statuses</option>
                <option value="completed">completed</option>
                <option value="aborted">aborted</option>
                <option value="running">running</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Runs List */}
            <div className="lg:col-span-4 glass-panel p-4 rounded-2xl border border-border-main space-y-2.5 max-h-[720px] overflow-y-auto">
              {runs.length === 0 ? (
                <div className="p-6 text-center text-sm text-text-muted">No Varifier runs recorded yet.</div>
              ) : (
                runs.map((run) => {
                  const selected = run.runId === selectedRunId;
                  return (
                    <button
                      key={run.runId}
                      type="button"
                      onClick={() => setSelectedRunId(run.runId)}
                      className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer space-y-1.5 ${
                        selected
                          ? 'border-emerald-500 bg-emerald-500/10'
                          : 'border-border-main bg-bg-main/30 hover:border-teal-500/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold font-mono text-text-main truncate">{run.runId}</span>
                        <span className="px-2 py-0.5 text-xs font-extrabold uppercase rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                          {run.tier}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span className="font-normal text-text-muted">Seed:</span>
                        <span className="font-extrabold font-mono text-text-main">{run.seed}</span>
                        <span className="font-normal text-text-muted">Status:</span>
                        <span className="font-extrabold uppercase text-emerald-600 dark:text-emerald-400">{run.status}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Run Detail */}
            <div className="lg:col-span-8 glass-panel p-5 rounded-2xl border border-border-main space-y-4">
              {detailLoading ? (
                <div className="p-8 text-center text-sm text-text-muted">Loading run details...</div>
              ) : !runDetail ? (
                <div className="p-8 text-center text-sm text-text-muted">Select a Varifier run to inspect cases.</div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="p-3 rounded-xl bg-bg-input/60 border border-border-main">
                      <span className="text-xs font-normal text-text-muted block">Total</span>
                      <span className="text-lg font-extrabold text-text-main">{runDetail.summary.total}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                      <span className="text-xs font-normal text-text-muted block">Pass</span>
                      <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                        {runDetail.summary.pass}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30">
                      <span className="text-xs font-normal text-text-muted block">Fail</span>
                      <span className="text-lg font-extrabold text-rose-600 dark:text-rose-400">
                        {runDetail.summary.fail}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-bg-input/60 border border-border-main">
                      <span className="text-xs font-normal text-text-muted block">Skipped</span>
                      <span className="text-lg font-extrabold text-text-main">{runDetail.summary.skipped}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
                      <span className="text-xs font-normal text-text-muted block">Orphans</span>
                      <span className="text-lg font-extrabold text-amber-600 dark:text-amber-400">
                        {runDetail.summary.orphans}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2 max-h-[520px] overflow-y-auto">
                    {runDetail.cases.map((tc) => (
                      <div
                        key={tc.caseId}
                        className="p-3 rounded-xl border border-border-main bg-bg-main/30 flex flex-wrap items-center justify-between gap-2 text-sm"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {tc.status === 'pass' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                            )}
                            <span className="font-extrabold font-mono text-text-main">{tc.caseId}</span>
                            <span className="px-2 py-0.5 text-xs font-extrabold uppercase rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                              {tc.csp}
                            </span>
                            <span className="text-xs font-mono text-text-muted">
                              {tc.region} ({tc.diversityAxis})
                            </span>
                          </div>
                          {tc.errorMessage && (
                            <div className="text-xs text-rose-600 dark:text-rose-400 truncate max-w-[540px]">
                              {tc.errorMessage}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {tc.replayCommand && (
                            <button
                              type="button"
                              onClick={() => handleCopy('run-replay-' + tc.caseId, tc.replayCommand || '')}
                              className="px-2.5 py-1 rounded-lg border border-border-input bg-bg-input text-xs font-extrabold text-slate-800 dark:text-text-main inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedKey === 'run-replay-' + tc.caseId ? (
                                <ClipboardCheck className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-emerald-500" />
                              )}
                              <span>{copiedKey === 'run-replay-' + tc.caseId ? 'Copied' : 'Copy Replay'}</span>
                            </button>
                          )}
                          {tc.inputArtifactId && (
                            <button
                              type="button"
                              onClick={() => handleInspectArtifact(tc.inputArtifactId)}
                              className="px-2.5 py-1 rounded-lg border border-teal-500/40 bg-teal-500/10 text-xs font-extrabold text-teal-700 dark:text-teal-300 cursor-pointer"
                            >
                              Input DAG
                            </button>
                          )}
                          {tc.outputArtifactId && (
                            <button
                              type="button"
                              onClick={() => handleInspectArtifact(tc.outputArtifactId)}
                              className="px-2.5 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                            >
                              Output DAG
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inline Artifact DAG Viewer */}
      {(activeDag || dagError) && (
        <div className="glass-panel p-5 rounded-2xl border border-emerald-500/30 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-text-main">Linked Artifact DAG Lineage</h3>
            <button
              type="button"
              onClick={() => {
                setActiveDag(null);
                setDagError(null);
              }}
              className="text-xs font-extrabold text-text-muted hover:text-text-main cursor-pointer"
            >
              Close
            </button>
          </div>
          {dagError ? (
            <div className="text-sm text-rose-600 dark:text-rose-400">{dagError}</div>
          ) : (
            activeDag && <ArtifactLineageDAG graph={activeDag} />
          )}
        </div>
      )}
    </div>
  );
};
