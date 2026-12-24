import React from 'react';
import { Sparkles, RefreshCw, Activity, Clock, AlertCircle, TrendingUp } from 'lucide-react';

function formatPulseTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function LiveGamePulse({
  pulse,
  loading,
  refreshing,
  error,
  onRefresh,
}) {
  const isGemini = pulse?.source === 'gemini';
  const updates = Array.isArray(pulse?.updates) ? pulse.updates : [];
  const timeLabel = formatPulseTime(pulse?.updatedAt);

  return (
    <section
      aria-label="Live game updates"
      aria-live="polite"
      className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-emerald-500/10 text-emerald-700 border border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30 shrink-0">
            {isGemini ? <Sparkles className="w-4 h-4" /> : <Activity className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 leading-tight truncate">
              Live Game Updates
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 mt-0.5">
              <span
                className={`inline-block w-1.5 h-1.5 rounded-full ${
                  isGemini ? 'bg-emerald-500 animate-pulse' : 'bg-blue-600 dark:bg-sky-400'
                }`}
                aria-hidden="true"
              />
              <span>
                {isGemini ? `Gemini AI · ${pulse.model || 'gemini-helium'}` : 'Live Stats Pulse'}
              </span>
              {timeLabel && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
                  <Clock className="w-3 h-3 inline shrink-0" />
                  <span className="tabular-nums">{timeLabel}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading || refreshing}
          aria-label="Refresh live game updates"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 transition-colors cursor-pointer dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Updating' : 'Refresh'}</span>
        </button>
      </div>

      <div className="p-4 sm:p-5">
        {loading && !pulse ? (
          <div className="space-y-3" aria-busy="true">
            <div className="h-5 w-3/4 rounded-md bg-slate-200 dark:bg-zinc-800 animate-pulse" />
            <div className="h-4 w-full rounded-md bg-slate-100 dark:bg-zinc-900 animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-20 rounded-xl border border-slate-200 bg-slate-50 dark:border-zinc-800 dark:bg-black animate-pulse"
                />
              ))}
            </div>
          </div>
        ) : error && !pulse ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <span>{error}</span>
          </div>
        ) : pulse ? (
          <div className="space-y-4">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white leading-snug">
                {pulse.headline}
              </h3>
              {pulse.summary && (
                <p className="mt-1 text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">
                  {pulse.summary}
                </p>
              )}
            </div>

            {updates.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {updates.map((item, idx) => (
                  <div
                    key={`${item.label}-${idx}`}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition-colors hover:border-emerald-500/40 dark:border-zinc-800 dark:bg-black dark:hover:border-emerald-500/40"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-emerald-400">
                      <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </div>
                    <p className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-slate-700 dark:text-zinc-300">
                      {item.text}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {pulse.notice && (
              <p className="text-[11px] text-slate-500 dark:text-zinc-500 border-t border-slate-100 dark:border-zinc-900 pt-2.5">
                {pulse.notice}
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Live match updates will appear as soon as the demo feed starts.
          </p>
        )}
      </div>
    </section>
  );
}
