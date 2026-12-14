import React, { useMemo, useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import type { ExportFormat, TimeSegment } from '../types/transcript';
import { buildFormattedExport, getExportExtension } from '../utils/formatters';

interface ExportPanelProps {
  segments: TimeSegment[];
  fileName: string;
}

const FORMAT_OPTIONS: { id: ExportFormat; label: string }[] = [
  { id: 'timestamped', label: 'Time-Script' },
  { id: 'srt', label: 'SRT' },
  { id: 'vtt', label: 'VTT' },
  { id: 'lrc', label: 'LRC' },
  { id: 'plain', label: 'Plain Text' },
];

export const ExportPanel: React.FC<ExportPanelProps> = ({ segments, fileName }) => {
  const [format, setFormat] = useState<ExportFormat>('timestamped');
  const [includeEnglish, setIncludeEnglish] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const formattedOutput = useMemo(
    () => buildFormattedExport(segments, format, includeEnglish),
    [segments, format, includeEnglish]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedOutput);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = formattedOutput;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    const ext = getExportExtension(format);
    const base = fileName.replace(/\.[^/.]+$/, '') || 'timescript';
    const blob = new Blob([formattedOutput], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${base}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <aside
      id="export"
      className="bg-white/10 border border-white/15 backdrop-blur-xl rounded-2xl overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.25)]"
      aria-label="Formatted time-script export"
    >
      <div className="px-5 py-4 border-b border-white/10 bg-black/15 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-white">Export Time-Script</h2>
          <label className="inline-flex items-center gap-2 text-xs text-orange-100/75 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={includeEnglish}
              onChange={(e) => setIncludeEnglish(e.target.checked)}
              className="w-4 h-4 rounded border-white/20 accent-orange-500 cursor-pointer"
            />
            <span>Include English</span>
          </label>
        </div>

        <div
          className="flex items-center gap-1 p-1 bg-black/20 border border-white/10 rounded-xl overflow-x-auto"
          role="tablist"
          aria-label="Export format"
        >
          {FORMAT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={format === opt.id}
              onClick={() => setFormat(opt.id)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                format === opt.id
                  ? 'bg-gradient-to-r from-orange-500 to-red-600 text-white shadow'
                  : 'text-orange-100/70 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-5">
        <pre className="w-full h-[340px] overflow-y-auto p-4 rounded-xl bg-black/25 border border-white/10 font-mono-tabular text-xs leading-relaxed text-orange-50/90 whitespace-pre-wrap break-words select-all">
          {formattedOutput}
        </pre>

        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-gradient-to-r from-orange-500 to-red-600 text-white text-sm font-semibold hover:from-orange-400 hover:to-red-500 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-lg shadow-red-950/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied' : 'Copy Script'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-white/15 bg-white/5 text-orange-50 text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>.{getExportExtension(format).toUpperCase()}</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
