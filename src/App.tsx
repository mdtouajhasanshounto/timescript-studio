import { useEffect, useMemo, useRef, useState } from 'react';
import { Upload, Sparkles, KeyRound } from 'lucide-react';
import { DEFAULT_AUDIO_PROJECT } from './data/defaultTranscript';
import type { AudioProject, SegmentGranularity, TimeSegment } from './types/transcript';
import { formatShortTime } from './utils/formatters';
import { WaveformPlayer } from './components/WaveformPlayer';
import { TranscriptList } from './components/TranscriptList';
import { ExportPanel } from './components/ExportPanel';
import { UploadModal } from './components/UploadModal';
import { MeshBackground } from './components/MeshBackground';
import { TokenDashboard } from './components/TokenDashboard';
import { ApiSettingsModal } from './components/ApiSettingsModal';

export default function App() {
  const [project, setProject] = useState<AudioProject>(DEFAULT_AUDIO_PROJECT);
  const [granularity, setGranularity] = useState<SegmentGranularity>('phrases');
  const [showEnglish, setShowEnglish] = useState<boolean>(true);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [loopSegment, setLoopSegment] = useState<boolean>(false);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [durationSec, setDurationSec] = useState<number>(DEFAULT_AUDIO_PROJECT.durationSec);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [lockedSegmentId, setLockedSegmentId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [apiKeyConfigured, setApiKeyConfigured] = useState<boolean | null>(null);
  const [usageRefreshKey, setUsageRefreshKey] = useState<number>(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setApiKeyConfigured(Boolean(data.hasKey));
      })
      .catch(() => {
        // Settings endpoint unavailable; keep the banner hidden.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const segments = useMemo(
    () => (granularity === 'phrases' ? project.phraseSegments : project.sentenceSegments),
    [project, granularity]
  );

  const activeSegment = useMemo(() => {
    const byTime = segments.find(
      (s) => currentTime >= s.startSec - 0.05 && currentTime < s.endSec
    );
    if (byTime) return byTime;
    if (lockedSegmentId) {
      return segments.find((s) => s.id === lockedSegmentId) ?? null;
    }
    return null;
  }, [segments, currentTime, lockedSegmentId]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const tick = () => {
      const audio = audioRef.current;
      if (audio) {
        const t = audio.currentTime;
        setCurrentTime(t);

        if (loopSegment && lockedSegmentId) {
          const target = segments.find((s) => s.id === lockedSegmentId);
          if (target && t >= target.endSec) {
            audio.currentTime = target.startSec;
            setCurrentTime(target.startSec);
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [isPlaying, loopSegment, lockedSegmentId, segments]);

  const handleTogglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      if (audio.currentTime >= durationSec - 0.05) {
        audio.currentTime = 0;
        setCurrentTime(0);
      }
      audio.play().catch(() => setIsPlaying(false));
      setIsPlaying(true);
    }
  };

  const handleSeek = (timeSec: number) => {
    const audio = audioRef.current;
    const clamped = Math.max(0, Math.min(durationSec, timeSec));
    if (audio) {
      audio.currentTime = clamped;
    }
    setCurrentTime(clamped);
    const matching = segments.find((s) => clamped >= s.startSec && clamped < s.endSec);
    setLockedSegmentId(matching ? matching.id : null);
  };

  const handlePlaySegment = (segment: TimeSegment) => {
    const audio = audioRef.current;
    if (!audio) return;

    if (activeSegment?.id === segment.id && isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    setLockedSegmentId(segment.id);
    audio.currentTime = segment.startSec;
    setCurrentTime(segment.startSec);
    audio.play().catch(() => setIsPlaying(false));
    setIsPlaying(true);
  };

  const handleUpdateSegmentText = (
    id: string,
    field: 'text' | 'englishTranslation',
    value: string
  ) => {
    setProject((prev) => {
      const key = granularity === 'phrases' ? 'phraseSegments' : 'sentenceSegments';
      return {
        ...prev,
        [key]: prev[key].map((seg) => (seg.id === id ? { ...seg, [field]: value } : seg)),
      };
    });
  };

  const handleNudgeSegmentTime = (
    id: string,
    edge: 'startSec' | 'endSec',
    delta: number
  ) => {
    setProject((prev) => {
      const key = granularity === 'phrases' ? 'phraseSegments' : 'sentenceSegments';
      return {
        ...prev,
        [key]: prev[key].map((seg) => {
          if (seg.id !== id) return seg;
          const nextVal = Number(Math.max(0, Math.min(durationSec, seg[edge] + delta)).toFixed(1));
          if (edge === 'startSec' && nextVal >= seg.endSec - 0.2) return seg;
          if (edge === 'endSec' && nextVal <= seg.startSec + 0.2) return seg;
          return { ...seg, [edge]: nextVal };
        }),
      };
    });
  };

  const handleProjectLoaded = (nextProject: AudioProject) => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setLockedSegmentId(null);
    setProject(nextProject);
    setDurationSec(nextProject.durationSec);
    setGranularity('phrases');
  };

  const handleRestoreDefault = () => {
    handleProjectLoaded(DEFAULT_AUDIO_PROJECT);
  };

  const isDefaultProject = project.audioUrl === DEFAULT_AUDIO_PROJECT.audioUrl;

  return (
    <div id="top" className="min-h-screen text-orange-50 flex flex-col relative overflow-x-hidden">
      <MeshBackground />
      <div className="relative z-10 flex flex-col min-h-screen">
        <audio
          ref={audioRef}
          src={project.audioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) {
              setDurationSec(Number(d.toFixed(1)));
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
          }}
        />

        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#1a0b08]/55 backdrop-blur-xl">
          <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
            <a
              href="#top"
              className="flex items-center gap-3 whitespace-nowrap shrink-0"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center shadow-lg shadow-red-950/40">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="leading-tight">
                <div className="font-display text-xl font-semibold tracking-tight text-white">
                  TimeScript
                </div>
                <div className="text-[10px] uppercase tracking-[0.22em] text-orange-200/70">
                  by SHANTO978
                </div>
              </div>
            </a>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-orange-100/70">
              <a href="#dashboard" className="hover:text-white transition-colors whitespace-nowrap shrink-0">Dashboard</a>
              <a href="#waveform" className="hover:text-white transition-colors whitespace-nowrap shrink-0">Waveform</a>
              <a href="#script" className="hover:text-white transition-colors whitespace-nowrap shrink-0">Time-Script</a>
              <a href="#export" className="hover:text-white transition-colors whitespace-nowrap shrink-0">Export</a>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Gemini API settings"
                title="Gemini API settings"
                className="inline-flex items-center gap-2 h-10 px-3 rounded-xl border border-white/15 bg-white/5 text-orange-100 text-xs font-semibold hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">API Key</span>
              </button>

              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-gradient-to-r from-orange-500 to-red-600 text-white text-xs font-semibold hover:from-orange-400 hover:to-red-500 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-lg shadow-red-950/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Audio</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 sm:py-10 space-y-8">
          {apiKeyConfigured === false && (
            <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-amber-100">Gemini API key is not set</p>
                  <p className="text-xs text-amber-100/75 mt-0.5">
                    Add your key once from the web UI to enable audio transcription — no restart needed.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-amber-400/90 text-[#2a120d] text-xs font-semibold hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Add API key
              </button>
            </div>
          )}

          <div id="dashboard">
            <TokenDashboard refreshKey={usageRefreshKey} />
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-[0.25em] text-orange-300/80">Voice Time-Coded Studio</p>
              <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-white text-balance">
                {project.title}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-orange-100/65">
                <span className="truncate max-w-[260px]" title={project.fileName}>
                  {project.fileName}
                </span>
                <span aria-hidden="true">•</span>
                <span className="font-mono-tabular">{formatShortTime(durationSec)} Duration</span>
                <span aria-hidden="true">•</span>
                <span>{project.language}</span>
                <span aria-hidden="true">•</span>
                <span className="font-mono-tabular">{segments.length} Time Cues</span>
              </div>
            </div>

            {!isDefaultProject && (
              <button
                type="button"
                onClick={handleRestoreDefault}
                className="text-xs font-medium text-orange-200 hover:text-white hover:underline self-start md:self-auto cursor-pointer whitespace-nowrap shrink-0"
              >
                Return to 26s Voice Clip
              </button>
            )}
          </div>

          <WaveformPlayer
            audioUrl={project.audioUrl}
            durationSec={durationSec}
            currentTime={currentTime}
            isPlaying={isPlaying}
            playbackRate={playbackRate}
            loopSegment={loopSegment}
            segments={segments}
            activeSegment={activeSegment}
            onTogglePlay={handleTogglePlay}
            onSeek={handleSeek}
            onChangeRate={setPlaybackRate}
            onToggleLoop={() => setLoopSegment((prev) => !prev)}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7">
              <TranscriptList
                segments={segments}
                granularity={granularity}
                onChangeGranularity={setGranularity}
                showEnglish={showEnglish}
                onToggleEnglish={() => setShowEnglish((prev) => !prev)}
                autoScroll={autoScroll}
                onToggleAutoScroll={() => setAutoScroll((prev) => !prev)}
                activeSegmentId={activeSegment?.id ?? null}
                isPlaying={isPlaying}
                onPlaySegment={handlePlaySegment}
                onUpdateSegmentText={handleUpdateSegmentText}
                onNudgeSegmentTime={handleNudgeSegmentTime}
              />
            </div>

            <div className="lg:col-span-5 lg:sticky lg:top-24">
              <ExportPanel segments={segments} fileName={project.fileName} />
            </div>
          </div>

          <section
            id="reflection"
            className="pt-8 border-t border-white/10 grid grid-cols-1 md:grid-cols-2 gap-8"
            aria-label="Complete prose transcript"
          >
            <div className="space-y-3">
              <h2 className="text-xs font-medium uppercase tracking-widest text-orange-200/70">
                Complete Bengali Transcript
              </h2>
              <p className="font-bengali text-lg leading-loose text-orange-50/90 max-w-prose">
                {project.sentenceSegments.map((s) => s.text).join(' ')}
              </p>
            </div>

            <div className="space-y-3">
              <h2 className="text-xs font-medium uppercase tracking-widest text-orange-200/70">
                English Meaning
              </h2>
              <p className="font-display text-lg leading-relaxed text-orange-100/80 italic max-w-prose">
                {project.sentenceSegments
                  .map((s) => s.englishTranslation)
                  .filter(Boolean)
                  .join(' ')}
              </p>
            </div>
          </section>
        </main>

        <footer className="border-t border-white/10 mt-12 bg-black/10 backdrop-blur-sm">
          <div className="max-w-6xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-orange-100/60">
            <span>TimeScript Studio • Built for <span className="text-orange-200 font-medium">SHANTO978</span></span>
            <span className="font-mono-tabular">00:00 – {formatShortTime(durationSec)}</span>
          </div>
        </footer>

        <UploadModal
          isOpen={uploadOpen}
          onClose={() => setUploadOpen(false)}
          onProjectLoaded={handleProjectLoaded}
          onRestoreDefault={handleRestoreDefault}
          isDefaultProject={isDefaultProject}
          onUsageRecorded={() => setUsageRefreshKey((k) => k + 1)}
          onOpenSettings={() => {
            setUploadOpen(false);
            setSettingsOpen(true);
          }}
        />

        <ApiSettingsModal
          isOpen={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onStatusChange={(hasKey) => setApiKeyConfigured(hasKey)}
        />
      </div>
    </div>
  );
}
