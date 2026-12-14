import React, { useEffect, useRef, useState } from 'react';
import { Upload, X, Loader2, RotateCcw, AudioLines, Cpu, FileText, CheckCircle2 } from 'lucide-react';
import type { AudioProject } from '../types/transcript';
import { recordUsage } from './TokenDashboard';

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProjectLoaded: (project: AudioProject) => void;
  onRestoreDefault: () => void;
  isDefaultProject: boolean;
  onUsageRecorded?: () => void;
  onOpenSettings?: () => void;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected audio file.'));
    reader.readAsDataURL(file);
  });
}

const LOADING_STEPS = [
  { icon: AudioLines, label: 'Audio file prepare হচ্ছে...', hint: 'File read & encode করা হচ্ছে' },
  { icon: Cpu, label: 'AI model audio শুনছে...', hint: 'Gemini transcription চলছে (বড় file হলে সময় লাগতে পারে)' },
  { icon: FileText, label: 'Timestamp script বানানো হচ্ছে...', hint: 'Segments এবং translation সাজানো হচ্ছে' },
];

export const UploadModal: React.FC<UploadModalProps> = ({
  isOpen,
  onClose,
  onProjectLoaded,
  onRestoreDefault,
  isDefaultProject,
  onUsageRecorded,
  onOpenSettings,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastFileRef = useRef<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyMissing, setKeyMissing] = useState(false);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [stage, setStage] = useState(0);

  useEffect(() => {
    if (!loading) {
      setElapsedSec(0);
      setStage(0);
      return;
    }
    const started = Date.now();
    const t = window.setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setElapsedSec(s);
      // move stages over time so user sees progress is alive
      if (s < 4) setStage(0);
      else if (s < 18) setStage(1);
      else setStage(2);
    }, 500);
    return () => window.clearInterval(t);
  }, [loading]);

  if (!isOpen) return null;

  const formatClientError = (raw: string): string => {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error?.message) {
        return parsed.error.message;
      }
    } catch {
      // Already plain text
    }
    return raw;
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    lastFileRef.current = file;
    setError(null);
    setKeyMissing(false);
    setSelectedName(file.name);
    setLoading(true);
    setElapsedSec(0);
    setStage(0);

    try {
      if (file.size > 18 * 1024 * 1024) {
        throw new Error('Please choose an audio clip under 18 MB.');
      }

      const base64 = await fileToBase64(file);
      const mimeType = file.type || 'audio/mpeg';
      setStage(1);

      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType,
          fileName: file.name,
        }),
      });

      setStage(2);
      const data = await res.json();
      if (!res.ok) {
        if (data.needsApiKey) setKeyMissing(true);
        throw new Error(data.error || 'Transcription request failed.');
      }

      if (data.usage?.totalTokens) {
        recordUsage(Number(data.usage.totalTokens) || 0);
        onUsageRecorded?.();
      }

      const rawSegments = Array.isArray(data.segments) ? data.segments : [];
      const phraseSegments = rawSegments.map(
        (
          seg: {
            startSec?: number;
            endSec?: number;
            text?: string;
            englishTranslation?: string;
          },
          idx: number
        ) => ({
          id: `u-p-${idx + 1}`,
          startSec: Number(seg.startSec ?? 0),
          endSec: Number(seg.endSec ?? 0),
          text: String(seg.text ?? '').trim(),
          englishTranslation: String(seg.englishTranslation ?? '').trim(),
        })
      );

      const sentenceSegments = [];
      for (let i = 0; i < phraseSegments.length; i += 3) {
        const chunk = phraseSegments.slice(i, i + 3);
        sentenceSegments.push({
          id: `u-s-${sentenceSegments.length + 1}`,
          startSec: chunk[0].startSec,
          endSec: chunk[chunk.length - 1].endSec,
          text: chunk.map((c: { text: string }) => c.text).join(' '),
          englishTranslation: chunk
            .map((c: { englishTranslation: string }) => c.englishTranslation)
            .filter(Boolean)
            .join(' '),
        });
      }

      const audioUrl = URL.createObjectURL(file);
      onProjectLoaded({
        title: data.title || file.name,
        fileName: file.name,
        audioUrl,
        language: data.language || 'Detected Audio',
        durationSec: Number(data.durationSec) || (phraseSegments.at(-1)?.endSec ?? 30),
        phraseSegments,
        sentenceSegments,
      });
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to process audio file.';
      setError(formatClientError(msg));
    } finally {
      setLoading(false);
    }
  };

  const activeStep = LOADING_STEPS[Math.min(stage, LOADING_STEPS.length - 1)];
  const ActiveIcon = activeStep.icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-dialog-title"
    >
      <div className="w-full max-w-lg bg-[#2a120d]/85 border border-white/15 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.45)] overflow-hidden backdrop-blur-2xl">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <h2 id="upload-dialog-title" className="text-base font-semibold text-white">
            Extract Time-Script from Audio
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close modal"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-orange-100/70 hover:text-white hover:bg-white/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-orange-100/75 leading-relaxed">
            Select an MP3, MPEG, WAV, M4A, or OGG voice clip to generate a new timestamped transcript and English translation.
          </p>

          <input
            ref={inputRef}
            type="file"
            accept="audio/*,.mpeg,.mp3,.wav,.m4a,.ogg"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />

          {!loading ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="w-full py-8 px-4 rounded-xl border border-dashed border-orange-300/30 bg-white/5 hover:border-orange-300/60 hover:bg-orange-500/10 transition-colors flex flex-col items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-6 h-6 text-orange-300" />
              <span className="text-sm font-medium text-white">Choose Audio File</span>
              <span className="text-xs text-orange-100/60">MP3, MPEG, WAV, M4A, OGG up to 18 MB</span>
            </button>
          ) : (
            <div className="rounded-xl border border-orange-300/20 bg-black/20 p-5 space-y-5">
              {/* Advanced animation: equalizer + orbit ring */}
              <div className="flex items-center justify-center gap-6">
                <div className="relative w-20 h-20 flex items-center justify-center">
                  <div className="absolute inset-0 rounded-full border-2 border-orange-400/20" />
                  <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-orange-400 border-r-red-400 animate-spin" />
                  <div className="absolute inset-2 rounded-full border-2 border-transparent border-b-amber-300 border-l-orange-500 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '1.4s' }} />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <ActiveIcon className="w-7 h-7 text-orange-300 animate-pulse" />
                  </div>
                </div>

                <div className="flex items-end gap-1.5 h-16" aria-hidden="true">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <span
                      key={i}
                      className="w-2 rounded-full bg-gradient-to-t from-red-500 to-orange-300"
                      style={{
                        height: `${20 + (i % 4) * 12}px`,
                        animation: `ts-eq 0.9s ease-in-out ${i * 0.07}s infinite`,
                        transformOrigin: 'bottom',
                        opacity: 0.9,
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="text-center space-y-1">
                <p className="text-sm font-semibold text-white">{activeStep.label}</p>
                <p className="text-xs text-orange-100/65">{activeStep.hint}</p>
                <p className="text-xs text-orange-200/80 font-mono-tabular pt-1">
                  Processing time: {elapsedSec}s {elapsedSec >= 15 ? '• still working, please wait...' : '• working...'}
                </p>
              </div>

              {/* Indeterminate progress bar */}
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full w-1/3 rounded-full bg-gradient-to-r from-orange-500 via-amber-400 to-red-500"
                  style={{ animation: 'ts-slide 1.2s ease-in-out infinite' }}
                />
              </div>

              {/* Steps */}
              <div className="space-y-2">
                {LOADING_STEPS.map((s, i) => {
                  const Icon = s.icon;
                  const done = i < stage;
                  const active = i === stage;
                  return (
                    <div key={s.label} className="flex items-center gap-3 text-xs">
                      <div className={`w-6 h-6 rounded-full flex items-center justify-center border ${
                        done ? 'bg-orange-500/20 border-orange-400/40 text-orange-300' :
                        active ? 'bg-orange-500/15 border-orange-400/30 text-orange-200' :
                        'bg-white/5 border-white/10 text-orange-100/35'
                      }`}>
                        {done ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Icon className={`w-3.5 h-3.5 ${active ? 'animate-pulse' : ''}`} />}
                      </div>
                      <span className={done ? 'text-orange-100/80' : active ? 'text-white' : 'text-orange-100/40'}>
                        {s.label}
                      </span>
                      {active && <Loader2 className="w-3 h-3 ml-auto text-orange-300 animate-spin" />}
                    </div>
                  );
                })}
              </div>

              <p className="text-[11px] text-orange-100/50 text-center">
                File: {selectedName} • বড় audio হলে model response নিতে কিছুক্ষণ সময় লাগতে পারে। এই window বন্ধ করবেন না।
              </p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-red-400/30 bg-red-500/10 text-xs text-red-100 space-y-2"
            >
              <p>{error}</p>
              {keyMissing && onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1.5 font-medium text-orange-200 underline cursor-pointer"
                >
                  <Cpu className="w-3 h-3" />
                  <span>Open API Settings and add a Gemini key</span>
                </button>
              )}
              {lastFileRef.current && !loading && !keyMissing && (
                <button
                  type="button"
                  onClick={() => handleFileSelected(lastFileRef.current ?? undefined)}
                  className="inline-flex items-center gap-1.5 font-medium text-orange-200 underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Try Again with {selectedName}</span>
                </button>
              )}
            </div>
          )}

          {!isDefaultProject && !loading && (
            <div className="pt-2 border-t border-white/10 flex justify-between items-center">
              <span className="text-xs text-orange-100/60">Want to return to your original clip?</span>
              <button
                type="button"
                onClick={() => {
                  onRestoreDefault();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-200 hover:text-white cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore 26s Voice</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <style>{`
        @keyframes ts-eq {
          0%, 100% { transform: scaleY(0.35); opacity: 0.6; }
          50% { transform: scaleY(1); opacity: 1; }
        }
        @keyframes ts-slide {
          0% { transform: translateX(-120%); }
          100% { transform: translateX(320%); }
        }
      `}</style>
    </div>
  );
};
