import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, RotateCw, Repeat } from 'lucide-react';
import type { TimeSegment } from '../types/transcript';
import { formatPreciseTime, formatShortTime } from '../utils/formatters';

interface WaveformPlayerProps {
  audioUrl: string;
  durationSec: number;
  currentTime: number;
  isPlaying: boolean;
  playbackRate: number;
  loopSegment: boolean;
  segments: TimeSegment[];
  activeSegment: TimeSegment | null;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onChangeRate: (rate: number) => void;
  onToggleLoop: () => void;
}

const NUM_BARS = 104;

function buildFallbackPeaks(count: number): number[] {
  const peaks: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const envelope =
      Math.sin(t * Math.PI) * 0.45 +
      Math.abs(Math.sin(t * 23.0)) * 0.35 +
      Math.abs(Math.cos(t * 41.0)) * 0.2;
    peaks.push(Math.min(0.95, Math.max(0.14, envelope)));
  }
  return peaks;
}

export const WaveformPlayer: React.FC<WaveformPlayerProps> = ({
  audioUrl,
  durationSec,
  currentTime,
  isPlaying,
  playbackRate,
  loopSegment,
  segments,
  activeSegment,
  onTogglePlay,
  onSeek,
  onChangeRate,
  onToggleLoop,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [peaks, setPeaks] = useState<number[]>(() => buildFallbackPeaks(NUM_BARS));
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverX, setHoverX] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;

    async function decodeWaveform() {
      try {
        const response = await fetch(audioUrl);
        if (!response.ok) return;
        const arrayBuffer = await response.arrayBuffer();
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        try {
          const decoded = await ctx.decodeAudioData(arrayBuffer);
          if (cancelled) return;
          const channel = decoded.getChannelData(0);
          const blockSize = Math.max(1, Math.floor(channel.length / NUM_BARS));
          const computed: number[] = [];
          let maxVal = 0.001;

          for (let i = 0; i < NUM_BARS; i++) {
            const start = i * blockSize;
            let sum = 0;
            for (let j = 0; j < blockSize; j++) {
              const idx = start + j;
              if (idx < channel.length) {
                sum += Math.abs(channel[idx]);
              }
            }
            const avg = sum / blockSize;
            if (avg > maxVal) maxVal = avg;
            computed.push(avg);
          }

          const normalized = computed.map((v) => Math.max(0.1, Math.min(1, v / maxVal)));
          if (!cancelled) {
            setPeaks(normalized);
          }
        } finally {
          await ctx.close();
        }
      } catch {
        // Fallback waveform remains active if codec decoding is unavailable
      }
    }

    decodeWaveform();
    return () => {
      cancelled = true;
    };
  }, [audioUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = window.devicePixelRatio || 1;
    const width = container.clientWidth;
    const height = 84;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const safeDuration = Math.max(0.1, durationSec);
    const progressRatio = Math.min(1, Math.max(0, currentTime / safeDuration));

    if (activeSegment) {
      const segStartX = (activeSegment.startSec / safeDuration) * width;
      const segEndX = (activeSegment.endSec / safeDuration) * width;
      ctx.fillStyle = 'rgba(251, 146, 60, 0.12)';
      ctx.fillRect(segStartX, 0, Math.max(2, segEndX - segStartX), height);
    }

    ctx.strokeStyle = 'rgba(255, 180, 140, 0.18)';
    ctx.lineWidth = 1;
    segments.forEach((seg) => {
      const x = Math.round((seg.startSec / safeDuration) * width) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 4);
      ctx.lineTo(x, height - 4);
      ctx.stroke();
    });

    const totalBars = peaks.length;
    const gap = Math.max(2, Math.floor(width / totalBars / 3));
    const barWidth = Math.max(2, (width - gap * (totalBars - 1)) / totalBars);
    const centerY = height / 2;
    const maxBarHeight = height - 18;

    peaks.forEach((amp, i) => {
      const x = i * (barWidth + gap);
      const barCenterRatio = (x + barWidth / 2) / width;
      const barHeight = Math.max(4, amp * maxBarHeight);
      const y = centerY - barHeight / 2;

      if (barCenterRatio <= progressRatio) {
        ctx.fillStyle = '#fb923c';
      } else if (hoverTime !== null && barCenterRatio <= hoverTime / safeDuration) {
        ctx.fillStyle = '#fda4af';
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
      }

      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, 1.5);
      ctx.fill();
    });

    const playX = Math.min(width - 1, Math.max(1, progressRatio * width));
    ctx.strokeStyle = '#ff7a45';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playX, 0);
    ctx.lineTo(playX, height);
    ctx.stroke();
  }, [peaks, currentTime, durationSec, segments, activeSegment, hoverTime]);

  const handlePointerSeek = (clientX: number) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onSeek(ratio * durationSec);
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const x = Math.min(rect.width, Math.max(0, e.clientX - rect.left));
    setHoverX(x);
    setHoverTime((x / rect.width) * durationSec);
  };

  const rulerTicks = [0, 5, 10, 15, 20, Math.round(durationSec)].filter(
    (v, idx, arr) => v <= Math.ceil(durationSec) && arr.indexOf(v) === idx
  );

  const rates = [0.75, 1, 1.25];

  return (
    <section
      id="waveform"
      className="bg-white/10 border border-white/15 backdrop-blur-xl rounded-2xl p-5 sm:p-6 shadow-[0_8px_32px_rgba(0,0,0,0.25)]"
      aria-label="Audio waveform and playback controls"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-gradient-to-r from-orange-500 to-red-600 text-white text-sm font-semibold hover:from-orange-400 hover:to-red-500 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-lg shadow-red-950/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Pause' : 'Play Voice'}</span>
          </button>

          <button
            type="button"
            onClick={() => onSeek(Math.max(0, currentTime - 2))}
            title="Rewind 2 seconds"
            aria-label="Rewind 2 seconds"
            className="inline-flex items-center justify-center gap-1.5 h-11 px-3 rounded-xl border border-white/15 bg-white/5 text-orange-50 text-xs font-medium hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>-2s</span>
          </button>

          <button
            type="button"
            onClick={() => onSeek(Math.min(durationSec, currentTime + 2))}
            title="Forward 2 seconds"
            aria-label="Forward 2 seconds"
            className="inline-flex items-center justify-center gap-1.5 h-11 px-3 rounded-xl border border-white/15 bg-white/5 text-orange-50 text-xs font-medium hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>+2s</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="inline-flex items-center p-1 bg-black/20 border border-white/10 rounded-xl"
            role="group"
            aria-label="Playback speed"
          >
            {rates.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onChangeRate(r)}
                className={`px-2.5 h-8 text-xs font-mono-tabular rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  playbackRate === r
                    ? 'bg-gradient-to-r from-orange-500 to-red-600 text-white font-medium'
                    : 'text-orange-100/70 hover:text-white'
                }`}
              >
                {r}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleLoop}
            className={`inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              loopSegment
                ? 'border-orange-300/40 bg-orange-500/20 text-orange-100'
                : 'border-white/15 bg-white/5 text-orange-100/70 hover:text-white hover:bg-white/10'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>Loop Cue</span>
          </button>

          <div className="font-mono-tabular text-sm pl-2">
            <span className="font-medium text-orange-300">{formatPreciseTime(currentTime)}</span>
            <span className="text-orange-100/35 mx-1">/</span>
            <span className="text-orange-100/70">{formatPreciseTime(durationSec)}</span>
          </div>
        </div>
      </div>

      <div
        ref={containerRef}
        onClick={(e) => handlePointerSeek(e.clientX)}
        onMouseMove={handlePointerMove}
        onMouseLeave={() => setHoverTime(null)}
        role="slider"
        tabIndex={0}
        aria-label="Audio timeline scrubber"
        aria-valuemin={0}
        aria-valuemax={durationSec}
        aria-valuenow={Number(currentTime.toFixed(1))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onSeek(Math.max(0, currentTime - 1));
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            onSeek(Math.min(durationSec, currentTime + 1));
          }
        }}
        className="relative w-full h-[84px] cursor-pointer select-none rounded-xl bg-black/20 border border-white/10 overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400"
      >
        <canvas ref={canvasRef} className="block w-full h-full" />
        {hoverTime !== null && (
          <div
            className="pointer-events-none absolute top-1.5 -translate-x-1/2 px-1.5 py-0.5 rounded bg-black/70 border border-white/10 text-white text-[11px] font-mono-tabular"
            style={{ left: `${Math.min(Math.max(hoverX, 24), (containerRef.current?.clientWidth || 300) - 24)}px` }}
          >
            {formatPreciseTime(hoverTime)}
          </div>
        )}
      </div>

      <div className="relative h-5 mt-2 flex items-center justify-between text-[11px] font-mono-tabular text-orange-100/55">
        {rulerTicks.map((tick) => (
          <button
            key={tick}
            type="button"
            onClick={() => onSeek(tick)}
            className="hover:text-orange-100 transition-colors cursor-pointer"
          >
            {formatShortTime(tick)}
          </button>
        ))}
      </div>

      <div className="mt-4 pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 min-h-[3.25rem]">
        {activeSegment ? (
          <>
            <div className="flex items-baseline gap-3 min-w-0">
              <span className="font-mono-tabular text-xs font-medium text-orange-300 shrink-0">
                [{formatShortTime(activeSegment.startSec)} – {formatShortTime(activeSegment.endSec)}]
              </span>
              <p className="font-bengali text-base font-medium text-white leading-snug">
                {activeSegment.text}
              </p>
            </div>
            {activeSegment.englishTranslation && (
              <p className="text-xs text-orange-100/60 sm:text-right shrink-0 sm:max-w-xs truncate">
                {activeSegment.englishTranslation}
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-orange-100/60">
            Press Play or click any timestamp below to listen and follow the synchronized script.
          </p>
        )}
      </div>
    </section>
  );
};
