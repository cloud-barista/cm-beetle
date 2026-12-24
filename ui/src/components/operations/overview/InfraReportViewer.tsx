'use client';

import React from 'react';
import { Download, FileText, Loader2, RefreshCw } from 'lucide-react';
import { SAMPLE_INFRA_ID } from './overviewUtils';

export interface InfraReportViewerProps {
  selectedInfraId: string;
  reportDocType: 'migration' | 'target-summary';
  reportFormat: 'html' | 'md' | 'json';
  reportContent: string;
  infraReportHtml: string;
  liveReportHtml: string;
  isLoadingReport: boolean;
  onChangeDocType: (docType: 'migration' | 'target-summary') => void;
  onChangeFormat: (fmt: 'html' | 'md' | 'json') => void;
  onRefresh: () => void;
}

export const InfraReportViewer: React.FC<InfraReportViewerProps> = ({
  selectedInfraId,
  reportDocType,
  reportFormat,
  reportContent,
  infraReportHtml,
  liveReportHtml,
  isLoadingReport,
  onChangeDocType,
  onChangeFormat,
  onRefresh,
}) => {
  const activeText = reportContent || infraReportHtml || liveReportHtml;
  const shouldRender = Boolean(selectedInfraId !== SAMPLE_INFRA_ID || activeText);
  if (!shouldRender) return null;

  const handleDownloadReport = () => {
    if (!activeText) return;
    const mimeType =
      reportFormat === 'json'
        ? 'application/json'
        : reportFormat === 'md'
          ? 'text/markdown'
          : 'text/html';
    const prefix = reportDocType === 'target-summary' ? 'target_summary' : 'migration_report';
    const blob = new Blob([activeText], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${prefix}_${selectedInfraId || 'infra'}.${reportFormat}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
      <div className="px-6 py-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-500" />
            <span>Migration Report &amp; Target Infra Summary</span>
          </h3>

          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-300 text-xs font-mono">
            <button
              type="button"
              onClick={() => onChangeDocType('migration')}
              className={`px-2.5 py-1 rounded-md font-bold transition cursor-pointer ${
                reportDocType === 'migration'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Migration Report (POST /report/migration)
            </button>
            <button
              type="button"
              onClick={() => onChangeDocType('target-summary')}
              className={`px-2.5 py-1 rounded-md font-bold transition cursor-pointer ${
                reportDocType === 'target-summary'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Target Summary (GET /summary/target)
            </button>
          </div>

          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-300 text-xs font-mono">
            {(['html', 'md', 'json'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => onChangeFormat(fmt)}
                className={`px-2.5 py-1 rounded-md font-extrabold uppercase transition cursor-pointer ${
                  reportFormat === fmt
                    ? 'bg-teal-500 text-slate-950 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoadingReport || selectedInfraId === SAMPLE_INFRA_ID}
            className="px-3 py-1.5 bg-slate-100 border border-slate-300 hover:bg-emerald-50 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingReport ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadReport}
            disabled={!activeText}
            className="px-3.5 py-1.5 bg-slate-100 border border-slate-300 hover:bg-emerald-50 hover:border-emerald-500/30 text-emerald-700 rounded-lg text-xs font-extrabold flex items-center transition cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 mr-1" />
            <span>Download ({reportFormat.toUpperCase()})</span>
          </button>
        </div>
      </div>

      {isLoadingReport ? (
        <div className="p-12 text-center bg-white space-y-2">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-500 mx-auto" />
          <p className="text-xs font-mono text-slate-600">
            Generating {reportDocType === 'migration' ? 'Migration Report' : 'Target Summary'} (
            {reportFormat.toUpperCase()})...
          </p>
        </div>
      ) : reportFormat === 'html' ? (
        activeText ? (
          <div className="w-full h-[1650px] bg-white rounded-b-2xl overflow-hidden">
            <iframe
              title="Post-Migration Compliance Report"
              srcDoc={activeText
                .replace(/background-color:\s*#f5f5f5/gi, 'background-color: #ffffff')
                .replace(/background:\s*#f5f5f5/gi, 'background: #ffffff')}
              className="w-full h-full border-0 bg-white"
              sandbox="allow-same-origin"
            />
          </div>
        ) : (
          <div className="p-8 text-center text-xs font-mono text-slate-600 bg-white">
            Click &quot;Load Detail&quot; or &quot;Refresh&quot; on a migrated infrastructure to view the report.
          </div>
        )
      ) : (
        <div className="p-6 bg-slate-50 max-h-[850px] overflow-y-auto">
          <pre className="text-xs font-mono text-slate-800 whitespace-pre-wrap break-words leading-relaxed">
            {reportContent || 'No report content fetched yet. Click Refresh to generate.'}
          </pre>
        </div>
      )}
    </div>
  );
};
