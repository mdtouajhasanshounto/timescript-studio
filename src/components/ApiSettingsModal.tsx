import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';

export interface ApiKeyStatus {
  hasKey: boolean;
  maskedKey: string;
  source: 'env-file' | 'environment' | 'none';
  envFile?: string;
}

interface ApiSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStatusChange: (hasKey: boolean) => void;
}

type Feedback = { type: 'success' | 'error'; text: string } | null;

const AI_STUDIO_KEYS_URL = 'https://aistudio.google.com/app/apikey';

export const ApiSettingsModal: React.FC<ApiSettingsModalProps> = ({
  isOpen,
  onClose,
  onStatusChange,
}) => {
  const [status, setStatus] = useState<ApiKeyStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const loadStatus = async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/settings');
      if (!res.ok) throw new Error('Could not load API key status.');
      const data = (await res.json()) as ApiKeyStatus;
      setStatus(data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not load API key status.',
      });
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setApiKey('');
    setShowKey(false);
    setFeedback(null);
    setConfirmRemove(false);
    void loadStatus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !testing) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, testing, onClose]);

  if (!isOpen) return null;

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const key = apiKey.trim();
    if (!key) {
      setFeedback({ type: 'error', text: 'Paste your Gemini API key first.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: key }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save the API key.');

      setStatus({
        hasKey: true,
        maskedKey: data.maskedKey ?? '',
        source: 'env-file',
        envFile: status?.envFile,
      });
      setApiKey('');
      setShowKey(false);
      setConfirmRemove(false);
      setFeedback({
        type: 'success',
        text: 'API key saved. New transcriptions will use it right away — no restart needed.',
      });
      onStatusChange(true);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not save the API key.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/settings/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKey.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'The key test failed.');
      setFeedback({
        type: 'success',
        text: `Connection works — tested with ${data.model}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'The key test failed.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleRemove = async () => {
    setRemoving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/settings', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not remove the API key.');
      setStatus({ hasKey: false, maskedKey: '', source: 'none', envFile: status?.envFile });
      setConfirmRemove(false);
      setFeedback({ type: 'success', text: 'API key removed. Transcribing is now disabled.' });
      onStatusChange(false);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not remove the API key.',
      });
    } finally {
      setRemoving(false);
    }
  };

  const sourceLabel = loadingStatus
    ? 'Checking...'
    : status?.source === 'env-file'
      ? `Saved in ${status.envFile ?? '.env'}`
      : status?.source === 'environment'
        ? 'Loaded from the system environment'
        : 'Not configured yet';

  const busy = saving || testing || removing;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm px-4 py-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-settings-title"
    >
      <div className="w-full max-w-lg bg-[#2a120d]/90 border border-white/15 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.45)] overflow-hidden backdrop-blur-2xl">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <h2
            id="api-settings-title"
            className="text-base font-semibold text-white inline-flex items-center gap-2"
          >
            <KeyRound className="w-4 h-4 text-orange-300" />
            Gemini API Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close settings"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-orange-100/70 hover:text-white hover:bg-white/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="rounded-xl border border-white/10 bg-white/5 p-4 flex items-start gap-3">
            <div
              className={`mt-0.5 w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                status?.hasKey
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                  : 'bg-orange-500/15 text-orange-300 border border-orange-400/30'
              }`}
            >
              {loadingStatus ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : status?.hasKey ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <AlertCircle className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">
                {loadingStatus
                  ? 'Checking API key...'
                  : status?.hasKey
                    ? 'A Gemini API key is configured'
                    : 'No Gemini API key configured'}
              </p>
              <p className="text-xs text-orange-100/65 mt-0.5">{sourceLabel}</p>
              {status?.hasKey && status.maskedKey && (
                <p className="text-xs font-mono-tabular text-orange-200/85 mt-1 break-all">
                  {status.maskedKey}
                </p>
              )}
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-3">
            <label
              htmlFor="gemini-api-key"
              className="block text-xs font-medium uppercase tracking-widest text-orange-100/70"
            >
              {status?.hasKey ? 'Replace API key' : 'Add API key'}
            </label>

            <div className="relative">
              <input
                id="gemini-api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="Paste your Gemini API key (AIza... or AQ....)"
                disabled={busy}
                className="w-full h-11 pl-3 pr-12 rounded-xl bg-black/25 border border-white/15 text-sm text-white placeholder:text-orange-100/35 font-mono-tabular focus:outline-none focus:border-orange-400/60 focus:ring-2 focus:ring-orange-500/20 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-1 top-1 w-9 h-9 inline-flex items-center justify-center rounded-lg text-orange-100/60 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <p className="text-[11px] text-orange-100/50 leading-relaxed">
              The key is stored locally in the <span className="font-mono-tabular">.env</span> file on
              this computer and never sent anywhere except Google&apos;s Gemini API. Get a free key
              from{' '}
              <a
                href={AI_STUDIO_KEYS_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 text-orange-300 underline hover:text-orange-200"
              >
                Google AI Studio
                <ExternalLink className="w-3 h-3" />
              </a>
              .
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={busy || !apiKey.trim()}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-gradient-to-r from-orange-500 to-red-600 text-white text-xs font-semibold hover:from-orange-400 hover:to-red-500 transition-all cursor-pointer shadow-lg shadow-red-950/30 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                <span>{saving ? 'Saving...' : 'Save key'}</span>
              </button>

              <button
                type="button"
                onClick={handleTest}
                disabled={busy || (!apiKey.trim() && !status?.hasKey)}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-white/15 bg-white/5 text-orange-100 text-xs font-semibold hover:bg-white/10 hover:text-white transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{testing ? 'Testing...' : 'Test connection'}</span>
              </button>
            </div>
          </form>

          {feedback && (
            <div
              role="status"
              className={`p-3 rounded-lg border text-xs leading-relaxed ${
                feedback.type === 'success'
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                  : 'border-red-400/30 bg-red-500/10 text-red-100'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {status?.hasKey && (
            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-orange-100/55">
                Remove the key to disable transcription.
              </span>
              {confirmRemove ? (
                <span className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRemove}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-200 hover:text-red-100 cursor-pointer disabled:opacity-45"
                  >
                    {removing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>Yes, remove</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRemove(false)}
                    disabled={busy}
                    className="text-xs text-orange-100/60 hover:text-white cursor-pointer disabled:opacity-45"
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmRemove(true)}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-200 hover:text-red-200 cursor-pointer disabled:opacity-45"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove key</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
