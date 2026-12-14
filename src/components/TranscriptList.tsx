import React, { useEffect, useRef } from 'react';
import { Play, Pause, Minus, Plus } from 'lucide-react';
import type { SegmentGranularity, TimeSegment } from '../types/transcript';
import { formatPreciseTime } from '../utils/formatters';

interface TranscriptListProps {
  segments: TimeSegment[];
  granularity: SegmentGranularity;
  onChangeGranularity: (mode: SegmentGranularity) => void;
  showEnglish: boolean;
  onToggleEnglish: () => void;
  autoScroll: boolean;
  onToggleAutoScroll: () => void;
  activeSegmentId: string | null;
  isPlaying: boolean;
  onPlaySegment: (segment: TimeSegment) => void;
  onUpdateSegmentText: (id: string, field: 'text' | 'englishTranslation', value: string) => void;
  onNudgeSegmentTime: (id: string, edge: 'startSec' | 'endSec', delta: number) => void;
}

export const TranscriptList: React.FC<TranscriptListProps> = ({
  segments,
  granularity,
  onChangeGranularity,
  showEnglish,
  onToggleEnglish,
  autoScroll,
  onToggleAutoScroll,
  activeSegmentId,
  isPlaying,
  onPlaySegment,
  onUpdateSegmentText,
  onNudgeSegmentTime,
}) => {
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!autoScroll || !activeSegmentId) return;
    const el = rowRefs.current[activeSegmentId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [activeSegmentId, autoScroll]);

  return (
    <section
      id="script"
      className="bg-white/10 border border-white/15 backdrop-blur-xl rounded-2xl overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.25)]"
      aria-label="Synchronized time-script lines"
    >
      <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-black/15">
        <div
          className="inline-flex items-center p-1 bg-black/20 border border-white/10 rounded-xl"
          role="tablist"
          aria-label="Time-script granularity"
        >
          <button
            type="button"
            role="tab"
            aria-selected={granularity === 'phrases'}
            onClick={() => onChangeGranularity('phrases')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              granularity === 'phrases'
                ? 'bg-gradient-to-r from-orange-500 to-red-600 text-white shadow'
                : 'text-orange-100/70 hover:text-white'
            }`}
          >
            Phrase Cues
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={granularity === 'sentences'}
            onClick={() => onChangeGranularity('sentences')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              granularity === 'sentences'
                ? 'bg-gradient-to-r from-orange-500 to-red-600 text-white shadow'
                : 'text-orange-100/70 hover:text-white'
            }`}
          >
            Full Sentences
          </button>
        </div>

        <div className="flex items-center gap-4 text-xs text-orange-100/75">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={showEnglish}
              onChange={onToggleEnglish}
              className="w-4 h-4 rounded border-white/20 accent-orange-500 cursor-pointer"
            />
            <span>English Translation</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={onToggleAutoScroll}
              className="w-4 h-4 rounded border-white/20 accent-orange-500 cursor-pointer"
            />
            <span>Auto-Follow</span>
          </label>
        </div>
      </div>

      <div className="divide-y divide-white/10 max-h-[620px] overflow-y-auto">
        {segments.length === 0 ? (
          <div className="p-8 text-center text-sm text-orange-100/60">
            No transcript cues available.
          </div>
        ) : (
          segments.map((seg, idx) => {
            const isActive = seg.id === activeSegmentId;
            return (
              <div
                key={seg.id}
                ref={(el) => {
                  rowRefs.current[seg.id] = el;
                }}
                className={`px-5 py-4 transition-colors duration-150 ${
                  isActive ? 'bg-orange-500/10' : 'hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div className="flex items-center gap-2.5 pt-0.5 shrink-0">
                    <span className="font-mono-tabular text-xs text-orange-100/40 w-5 text-right">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onPlaySegment(seg)}
                      aria-label={`Play cue ${idx + 1} from ${formatPreciseTime(seg.startSec)}`}
                      className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-all cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400 ${
                        isActive
                          ? 'bg-gradient-to-br from-orange-500 to-red-600 border-orange-300/30 text-white shadow-lg shadow-red-950/30'
                          : 'bg-white/5 border-white/15 text-orange-100/80 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {isActive && isPlaying ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <button
                        type="button"
                        onClick={() => onPlaySegment(seg)}
                        className={`font-mono-tabular text-xs font-medium cursor-pointer transition-colors ${
                          isActive ? 'text-orange-300' : 'text-orange-100/60 hover:text-orange-100'
                        }`}
                      >
                        {formatPreciseTime(seg.startSec)} → {formatPreciseTime(seg.endSec)}
                      </button>

                      <div className="flex items-center gap-3 text-[11px] font-mono-tabular text-orange-100/55">
                        <div className="inline-flex items-center gap-1">
                          <span className="text-orange-100/35">Start</span>
                          <button
                            type="button"
                            onClick={() => onNudgeSegmentTime(seg.id, 'startSec', -0.2)}
                            aria-label="Nudge start earlier by 0.2 seconds"
                            className="p-1 rounded hover:bg-white/10 text-orange-100/70 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onNudgeSegmentTime(seg.id, 'startSec', 0.2)}
                            aria-label="Nudge start later by 0.2 seconds"
                            className="p-1 rounded hover:bg-white/10 text-orange-100/70 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="inline-flex items-center gap-1">
                          <span className="text-orange-100/35">End</span>
                          <button
                            type="button"
                            onClick={() => onNudgeSegmentTime(seg.id, 'endSec', -0.2)}
                            aria-label="Nudge end earlier by 0.2 seconds"
                            className="p-1 rounded hover:bg-white/10 text-orange-100/70 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onNudgeSegmentTime(seg.id, 'endSec', 0.2)}
                            aria-label="Nudge end later by 0.2 seconds"
                            className="p-1 rounded hover:bg-white/10 text-orange-100/70 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={seg.text}
                      onChange={(e) => onUpdateSegmentText(seg.id, 'text', e.target.value)}
                      aria-label={`Transcript line ${idx + 1}`}
                      className={`w-full bg-transparent font-bengali text-[17px] leading-relaxed rounded px-1.5 py-0.5 -mx-1.5 focus:outline-none focus:bg-white/10 focus:ring-1 focus:ring-orange-400/60 transition-colors ${
                        isActive ? 'text-white font-medium' : 'text-orange-50/90'
                      }`}
                    />

                    {showEnglish && (
                      <input
                        type="text"
                        value={seg.englishTranslation}
                        onChange={(e) =>
                          onUpdateSegmentText(seg.id, 'englishTranslation', e.target.value)
                        }
                        aria-label={`English translation line ${idx + 1}`}
                        className="w-full mt-1 bg-transparent text-sm text-orange-100/60 leading-relaxed rounded px-1.5 py-0.5 -mx-1.5 focus:outline-none focus:bg-white/10 focus:text-orange-50 focus:ring-1 focus:ring-orange-400/60 transition-colors"
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
