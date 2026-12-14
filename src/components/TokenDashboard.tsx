import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Calendar, TrendingUp, User } from 'lucide-react';

export interface UsageSnapshot {
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
}

interface UsageStore {
  daily: Record<string, number>;
  yearly: Record<string, number>;
  total: number;
}

const STORAGE_KEY = 'timescript_usage_v1';

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dayOfYear() {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const diff = now.getTime() - start.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

function daysInYear() {
  const y = new Date().getFullYear();
  return (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 366 : 365;
}

function loadStore(): UsageStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { daily: {}, yearly: {}, total: 0 };
    const parsed = JSON.parse(raw);
    return {
      daily: parsed.daily || {},
      yearly: parsed.yearly || {},
      total: Number(parsed.total || 0),
    };
  } catch {
    return { daily: {}, yearly: {}, total: 0 };
  }
}

function saveStore(store: UsageStore) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function recordUsage(tokens: number): UsageStore {
  const store = loadStore();
  const t = todayKey();
  const y = String(new Date().getFullYear());
  store.daily[t] = (store.daily[t] || 0) + tokens;
  store.yearly[y] = (store.yearly[y] || 0) + tokens;
  store.total = (store.total || 0) + tokens;
  saveStore(store);
  return store;
}

function formatNumber(n: number) {
  return n.toLocaleString('en-US');
}

export const TokenDashboard: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [store, setStore] = useState<UsageStore>(() => loadStore());

  useEffect(() => {
    setStore(loadStore());
  }, [refreshKey]);

  const stats = useMemo(() => {
    const tKey = todayKey();
    const yKey = String(new Date().getFullYear());
    const today = store.daily[tKey] || 0;
    const year = store.yearly[yKey] || 0;
    const doy = Math.max(1, dayOfYear());
    const projected = year > 0 ? Math.round((year / doy) * daysInYear()) : 0;
    return { today, year, projected, total: store.total || 0 };
  }, [store]);

  const cards = [
    {
      label: 'Today Tokens',
      value: stats.today,
      sub: 'আজকের ব্যবহার',
      icon: Activity,
      accent: 'from-orange-400 to-red-500',
    },
    {
      label: 'This Year',
      value: stats.year,
      sub: 'এই বছরে ব্যবহৃত',
      icon: Calendar,
      accent: 'from-red-400 to-rose-500',
    },
    {
      label: 'Projected Year',
      value: stats.projected,
      sub: 'সারা বছরে আনুমানিক',
      icon: TrendingUp,
      accent: 'from-amber-400 to-orange-500',
    },
  ];

  return (
    <section aria-label="Token usage dashboard" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-orange-200 text-xs font-medium">
            <User className="w-3.5 h-3.5" />
            <span>Operator: <span className="text-white font-semibold tracking-wide">SHANTO978</span></span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Usage Dashboard
          </h2>
          <p className="text-sm text-orange-100/70">
            Token tracking for TimeScript — today & yearly projection.
          </p>
        </div>
        <div className="text-xs text-orange-100/60 font-mono-tabular bg-white/5 border border-white/10 rounded-lg px-3 py-2 backdrop-blur-md">
          Total lifetime: <span className="text-orange-200 font-medium">{formatNumber(stats.total)}</span> tokens
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="group relative overflow-hidden rounded-2xl border border-white/15 bg-white/10 backdrop-blur-xl p-5 shadow-[0_8px_32px_rgba(0,0,0,0.25)] transition-transform duration-200 hover:-translate-y-1"
            >
              <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${card.accent}`} />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-widest text-orange-100/70">
                    {card.label}
                  </p>
                  <p className="mt-2 text-3xl font-semibold text-white font-mono-tabular tracking-tight">
                    {formatNumber(card.value)}
                  </p>
                  <p className="mt-1 text-xs text-orange-100/60">{card.sub}</p>
                </div>
                <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${card.accent} flex items-center justify-center shadow-lg shadow-black/20`}>
                  <Icon className="w-5 h-5 text-white" />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
