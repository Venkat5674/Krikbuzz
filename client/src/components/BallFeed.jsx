import { Radio } from 'lucide-react';

export function getBallBadge(ball) {
  if (ball?.isWicket) {
    return {
      label: 'W',
      title: `Wicket (${ball.dismissalType || 'out'})`,
      className:
        'bg-rose-100 text-rose-800 ring-1 ring-inset ring-rose-300 dark:bg-[#EF4444]/20 dark:text-rose-300 dark:ring-[#EF4444]/50',
    };
  }
  if (ball?.extraType === 'wide') {
    return {
      label: 'WD',
      title: `Wide (+${ball.totalRuns || ball.extraRuns || 1})`,
      className:
        'bg-sky-100 text-sky-800 ring-1 ring-inset ring-sky-300 dark:bg-sky-500/20 dark:text-sky-300 dark:ring-sky-500/40',
    };
  }
  if (ball?.extraType === 'noball') {
    return {
      label: 'NB',
      title: `No-ball (+${ball.totalRuns || 1})`,
      className:
        'bg-orange-100 text-orange-800 ring-1 ring-inset ring-orange-300 dark:bg-orange-500/20 dark:text-orange-300 dark:ring-orange-500/40',
    };
  }
  if (ball?.runs === 6) {
    return {
      label: '6',
      title: 'Six runs',
      className:
        'bg-violet-100 text-violet-800 ring-1 ring-inset ring-violet-300 dark:bg-[#8B5CF6]/25 dark:text-violet-200 dark:ring-[#8B5CF6]/55',
    };
  }
  if (ball?.runs === 4) {
    return {
      label: '4',
      title: 'Four runs',
      className:
        'bg-amber-100 text-amber-800 ring-1 ring-inset ring-amber-300 dark:bg-[#F59E0B]/20 dark:text-amber-300 dark:ring-[#F59E0B]/50',
    };
  }
  if ((ball?.totalRuns ?? ball?.runs ?? 0) === 0) {
    return {
      label: '•',
      title: 'Dot ball',
      className:
        'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-300 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700',
    };
  }
  const runLabel = String(
    ball?.extraType === 'bye' || ball?.extraType === 'legbye' ? ball.totalRuns : ball?.runs ?? 0
  );
  return {
    label: runLabel,
    title: `${runLabel} run${runLabel === '1' ? '' : 's'}`,
    className:
      'bg-slate-200/80 text-slate-900 ring-1 ring-inset ring-slate-300 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-zinc-700',
  };
}

export default function BallFeed({ balls, loading, error }) {
  return (
    <section
      aria-label="Ball-by-ball commentary feed"
      className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3.5 dark:border-zinc-800 dark:bg-zinc-950 sm:px-5">
        <div>
          <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-zinc-100 sm:text-base">
            Ball-by-Ball Commentary
          </h2>
          <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
            {balls.length} {balls.length === 1 ? 'delivery' : 'deliveries'} · Latest first
          </p>
        </div>
      </div>

      <div className="kb-scroll flex-1 overflow-y-auto px-4 py-2 sm:px-5 max-h-[600px] lg:max-h-[680px]">
        {error && (
          <div
            role="alert"
            className="my-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/10 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {loading && balls.length === 0 ? (
          <div className="space-y-4 py-3" aria-label="Loading deliveries">
            {[0, 1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="flex items-start gap-3 border-b border-slate-100 pb-4 last:border-b-0 dark:border-zinc-900"
              >
                <div className="h-9 w-9 shrink-0 animate-pulse rounded-lg bg-slate-200 dark:bg-zinc-800" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-32 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
                  <div className="h-4 w-4/5 animate-pulse rounded bg-slate-100 dark:bg-zinc-900" />
                </div>
              </div>
            ))}
          </div>
        ) : balls.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <Radio className="h-8 w-8 text-slate-400 dark:text-zinc-600" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-slate-700 dark:text-zinc-300">
              Waiting for the next delivery
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-zinc-500">
              Live balls and AI commentary stream here automatically as soon as play begins.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-zinc-900">
            {balls.map((ball, index) => {
              const badge = getBallBadge(ball);
              const overDisplay = `${Math.max(0, (ball.over || 1) - 1)}.${ball.ballInOver || 1}`;
              const isEndOfOver = Boolean(ball.isLegal && ball.ballInOver === 6);
              const prevBall = index > 0 ? balls[index - 1] : null;
              const showInningsBreak = prevBall && prevBall.innings !== ball.innings;

              return (
                <li key={`${ball.matchId || 'demo'}-${ball.seq}`} className="kb-enter py-3.5">
                  {showInningsBreak && (
                    <div className="mb-3 flex items-center gap-3 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <span className="h-px flex-1 bg-slate-200 dark:bg-zinc-800" aria-hidden="true" />
                      <span>End of Innings {ball.innings}</span>
                      <span className="h-px flex-1 bg-slate-200 dark:bg-zinc-800" aria-hidden="true" />
                    </div>
                  )}

                  {isEndOfOver && (
                    <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-zinc-500">
                      <span>End of Over {ball.over} · Innings {ball.innings}</span>
                      <span className="font-mono tabular-nums">Seq #{ball.seq}</span>
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    <div className="flex shrink-0 flex-col items-center gap-1">
                      <span
                        title={badge.title}
                        aria-label={badge.title}
                        className={`inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-1.5 font-mono text-sm font-bold tabular-nums ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                        {overDisplay}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">
                          {ball.bowler} to {ball.batter}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {ball.totalRuns ?? ball.runs ?? 0} run{(ball.totalRuns ?? ball.runs ?? 0) === 1 ? '' : 's'}
                        </span>
                        {ball.extraType && ball.extraType !== 'none' && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
                            <span className="text-[11px] font-medium capitalize text-sky-700 dark:text-sky-300">
                              {ball.extraType}
                            </span>
                          </>
                        )}
                      </div>

                      <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
                        {ball.commentary || 'Live commentary incoming...'}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
