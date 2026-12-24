import { Trophy } from 'lucide-react';

function getInitials(name) {
  const clean = String(name || 'Fan').trim();
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export default function Leaderboard({ entries, loading, error, currentUserId, expanded = false }) {
  return (
    <section
      aria-label="Prediction leaderboard"
      className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5 sm:px-5 dark:border-zinc-800 dark:bg-zinc-950">
        <div>
          <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-zinc-100 sm:text-base">
            Live Leaderboard
          </h2>
          {expanded && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              Scores recalculate automatically at the end of every completed over.
            </p>
          )}
        </div>
        <span className="font-mono text-xs text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
          {entries.length} {entries.length === 1 ? 'fan' : 'fans'}
        </span>
      </div>

      <div className="p-4 sm:p-5">
        {error && (
          <div
            role="alert"
            className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/10 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {loading && entries.length === 0 ? (
          <div className="space-y-3" aria-label="Loading leaderboard">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex items-center justify-between py-1">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 animate-pulse rounded-full bg-slate-200 dark:bg-zinc-800" />
                  <div className="h-4 w-28 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
                </div>
                <div className="h-4 w-12 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
              </div>
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <Trophy className="h-8 w-8 text-slate-400 dark:text-zinc-600" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-zinc-200">
              No scored predictions yet
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-zinc-500">
              Lock in an over prediction before play starts. Rankings appear automatically after the over finishes.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th scope="col" className="pb-2.5 pr-2">Rank</th>
                  <th scope="col" className="pb-2.5 pr-3">Fan</th>
                  <th scope="col" className="pb-2.5 text-right">Points</th>
                  <th scope="col" className="pb-2.5 pl-3 text-right">Exact</th>
                  <th scope="col" className="pb-2.5 pl-3 text-right">Picks</th>
                  {expanded && (
                    <th scope="col" className="hidden pb-2.5 pl-4 text-right sm:table-cell">Hit rate</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-900">
                {entries.map((row, idx) => {
                  const isMe = currentUserId && row.userId === currentUserId;
                  const exactCount = row.exactHits ?? row.correct ?? 0;
                  const picks = row.predictions ?? 0;
                  const hitPct = picks > 0 ? Math.round((exactCount / picks) * 100) : 0;

                  return (
                    <tr
                      key={row.userId || `${row.name}-${idx}`}
                      className={
                        isMe
                          ? 'bg-emerald-50/80 text-emerald-950 dark:bg-emerald-500/10 dark:text-emerald-100'
                          : 'text-slate-700 dark:text-zinc-200'
                      }
                    >
                      <td className="py-3 pr-2 font-mono text-xs font-bold tabular-nums text-slate-500 dark:text-zinc-400">
                        <span
                          className={
                            idx === 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : idx === 1
                                ? 'text-slate-600 dark:text-zinc-300'
                                : idx === 2
                                  ? 'text-orange-700 dark:text-orange-400'
                                  : ''
                          }
                        >
                          #{idx + 1}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                              isMe
                                ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-black'
                                : 'bg-slate-100 text-slate-700 dark:bg-zinc-900 dark:text-zinc-300'
                            }`}
                          >
                            {getInitials(row.name)}
                          </span>
                          <span className="max-w-[160px] truncate font-semibold">
                            {row.name || 'Fan'}
                            {isMe ? ' (You)' : ''}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 text-right font-mono text-sm font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {row.points ?? 0}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono text-slate-600 dark:text-zinc-400 tabular-nums">
                        {exactCount}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono text-slate-600 dark:text-zinc-400 tabular-nums">
                        {picks}
                      </td>
                      {expanded && (
                        <td className="hidden py-3 pl-4 text-right sm:table-cell">
                          <div className="inline-flex items-center gap-2">
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                              <div
                                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                                style={{ width: `${hitPct}%` }}
                              />
                            </div>
                            <span className="w-9 text-right font-mono text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                              {hitPct}%
                            </span>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
