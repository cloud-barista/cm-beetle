'use client';

import React from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';
import { sanitizeSummaryHtml, SourceSummaryFormat } from './refinementUtils';

interface SourceSummaryModalProps {
  isOpen: boolean;
  format: SourceSummaryFormat;
  content: string;
  isLoading: boolean;
  onFormatChange: (fmt: SourceSummaryFormat) => void;
  onDownload: () => void;
  onClose: () => void;
}

export const SourceSummaryModal: React.FC<SourceSummaryModalProps> = ({
  isOpen,
  format,
  content,
  isLoading,
  onFormatChange,
  onDownload,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass-panel p-6 rounded-2xl w-full max-w-5xl border border-border-main animate-scale-up space-y-4 max-h-[90vh] flex flex-col">
        <div className="flex flex-wrap justify-between items-center gap-3 border-b border-border-main/20 pb-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base font-extrabold text-text-main flex items-center gap-2">
              <FileText className="w-5 h-5 text-emerald-500" />
              <span>Source Infrastructure Summary (POST /summary/source)</span>
            </h3>
            <div className="flex items-center bg-bg-panel/80 p-0.5 rounded-lg border border-border-main text-xs font-mono">
              {(['html', 'md', 'json'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onFormatChange(fmt)}
                  className={`px-2.5 py-1 rounded-md font-extrabold uppercase transition cursor-pointer ${
                    format === fmt
                      ? 'bg-emerald-500 text-slate-950 shadow-sm'
                      : 'text-text-muted hover:text-text-main'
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
              onClick={onDownload}
              disabled={!content || isLoading}
              className="px-3.5 py-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download ({format.toUpperCase()})</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-text-muted hover:text-text-main transition p-1 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto rounded-xl border border-border-main/40 bg-white min-h-[450px]">
          {isLoading ? (
            <div className="p-12 text-center space-y-2 bg-bg-input h-full flex flex-col items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
              <p className="text-sm font-mono text-text-muted">
                Generating Source Infrastructure Summary ({format.toUpperCase()})...
              </p>
            </div>
          ) : format === 'html' ? (
            <iframe
              title="Source Infrastructure Summary"
              srcDoc={sanitizeSummaryHtml(content)}
              className="w-full h-[650px] border-0 bg-white"
              sandbox="allow-same-origin"
            />
          ) : (
            <div className="p-5 bg-slate-50 h-full overflow-y-auto">
              <pre className="text-xs font-mono text-slate-800 whitespace-pre-wrap break-words leading-relaxed">
                {content}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
