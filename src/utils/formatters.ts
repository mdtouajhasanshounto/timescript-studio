import type { ExportFormat, TimeSegment } from '../types/transcript';

export function formatShortTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatPreciseTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function formatSrtTimestamp(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const ms = Math.round((clamped % 1) * 1000);
  const safeMs = ms === 1000 ? 999 : ms;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(safeMs).padStart(3, '0')}`;
}

function formatVttTimestamp(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const ms = Math.round((clamped % 1) * 1000);
  const safeMs = ms === 1000 ? 999 : ms;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(safeMs).padStart(3, '0')}`;
}

function formatLrcTimestamp(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const hundredths = Math.round((clamped % 1) * 100);
  const safeHundredths = hundredths === 100 ? 99 : hundredths;
  return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(safeHundredths).padStart(2, '0')}]`;
}

export function buildFormattedExport(
  segments: TimeSegment[],
  format: ExportFormat,
  includeEnglish: boolean
): string {
  if (segments.length === 0) return '';

  switch (format) {
    case 'timestamped':
      return segments
        .map((seg) => {
          const range = `[${formatShortTime(seg.startSec)} - ${formatShortTime(seg.endSec)}]`;
          if (includeEnglish && seg.englishTranslation) {
            return `${range} ${seg.text}\n${' '.repeat(range.length + 1)}${seg.englishTranslation}`;
          }
          return `${range} ${seg.text}`;
        })
        .join('\n\n');

    case 'srt':
      return segments
        .map((seg, idx) => {
          const textLine =
            includeEnglish && seg.englishTranslation
              ? `${seg.text}\n${seg.englishTranslation}`
              : seg.text;
          return `${idx + 1}\n${formatSrtTimestamp(seg.startSec)} --> ${formatSrtTimestamp(seg.endSec)}\n${textLine}`;
        })
        .join('\n\n');

    case 'vtt': {
      const cues = segments
        .map((seg) => {
          const textLine =
            includeEnglish && seg.englishTranslation
              ? `${seg.text}\n${seg.englishTranslation}`
              : seg.text;
          return `${formatVttTimestamp(seg.startSec)} --> ${formatVttTimestamp(seg.endSec)}\n${textLine}`;
        })
        .join('\n\n');
      return `WEBVTT\n\n${cues}`;
    }

    case 'lrc':
      return segments
        .map((seg) => {
          const line = `${formatLrcTimestamp(seg.startSec)} ${seg.text}`;
          if (includeEnglish && seg.englishTranslation) {
            return `${line} — ${seg.englishTranslation}`;
          }
          return line;
        })
        .join('\n');

    case 'plain': {
      const bengali = segments.map((s) => s.text.trim()).join(' ');
      if (includeEnglish) {
        const english = segments
          .map((s) => s.englishTranslation.trim())
          .filter(Boolean)
          .join(' ');
        return `${bengali}\n\n${english}`;
      }
      return bengali;
    }
  }
}

export function getExportExtension(format: ExportFormat): string {
  switch (format) {
    case 'srt':
      return 'srt';
    case 'vtt':
      return 'vtt';
    case 'lrc':
      return 'lrc';
    case 'timestamped':
    case 'plain':
      return 'txt';
  }
}
