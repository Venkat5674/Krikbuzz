import { Sparkles, X, CheckCircle2 } from 'lucide-react';

export default function InningsSummaryCard({ summary, onDismiss }) {
  if (!summary || !Array.isArray(summary.highlights) || summary.highlights.length === 0) {
    return null;
  }

  const inningsNumber = summary.innings || 1;
  const heading = summary.title || `Innings ${inningsNumber} Summary`;
  const isGemini = summary.source === 'gemini';

  return (
    <section
      aria-label={`Innings ${inningsNumber} summary`}
      className="kb-enter rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm sm:p-5 dark:border-emerald-500/35 dark:bg-[#0A0A0A] dark:shadow-none"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-400">
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{isGemini ? 'AI Innings Recap' : 'Innings Recap'}</span>
            <span aria-hidden="true" className="text-emerald-300 dark:text-zinc-700">·</span>
            <span className="font-medium text-emerald-700/80 dark:text-zinc-400">
              Grounded match highlights
            </span>
          </div>
          <h3 className="mt-1 text-sm font-bold tracking-tight text-slate-900 dark:text-white sm:text-base">
            {heading}
          </h3>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={`Dismiss innings ${inningsNumber} summary`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-emerald-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <ul className="mt-3.5 space-y-2">
        {summary.highlights.slice(0, 3).map((point, idx) => (
          <li
            key={`${inningsNumber}-${idx}`}
            className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-800 sm:text-sm dark:text-zinc-200"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>{point}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
