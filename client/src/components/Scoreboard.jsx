import CountryFlag from './CountryFlag.jsx';
import { getBallBadge } from './BallFeed.jsx';

function formatMatchStatus(status) {
  switch (status) {
    case 'live':
      return 'Live';
    case 'innings_break':
      return 'Innings Break';
    case 'completed':
      return 'Completed';
    default:
      return 'Scheduled';
  }
}

export default function Scoreboard({ match, scorecard, latestBall, recentBalls, wsStatus, loading }) {
  if (loading && !match) {
    return (
      <section
        aria-label="Live scoreboard loading"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:p-6 dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2.5">
            <div className="h-3.5 w-44 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
            <div className="h-9 w-64 max-w-full animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
          </div>
          <div className="space-y-2">
            <div className="h-3.5 w-40 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
            <div className="flex gap-1.5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-7 w-7 animate-pulse rounded-md bg-slate-200 dark:bg-zinc-800" />
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }

  const teamA = match?.teamA || match?.teams?.[0] || 'IND';
  const teamB = match?.teamB || match?.teams?.[1] || 'AUS';
  const currentInnings = scorecard?.currentInnings || match?.currentInnings || 1;
  const battingTeam = currentInnings === 1 ? teamA : teamB;
  const bowlingTeam = currentInnings === 1 ? teamB : teamA;

  const runs = scorecard?.runs ?? 0;
  const wickets = scorecard?.wickets ?? 0;
  const overs = scorecard?.overs ?? '0.0';
  const runRate = scorecard?.runRate ?? '0.00';
  const extras = scorecard?.extras ?? 0;
  const firstInnings = scorecard?.innings?.[1];
  const target = currentInnings === 2 && firstInnings ? firstInnings.runs + 1 : null;
  const runsNeeded = target !== null ? Math.max(0, target - runs) : null;

  const statusText = formatMatchStatus(match?.status || 'live');
  const activeOverNum = latestBall?.over || match?.currentOver || 1;
  const activeOverBalls = recentBalls
    .filter((b) => b.innings === currentInnings && b.over === activeOverNum)
    .slice()
    .sort((a, b) => a.seq - b.seq);

  const streamLabel =
    wsStatus === 'live'
      ? 'Stream connected'
      : wsStatus === 'disconnected'
        ? 'Offline'
        : 'Reconnecting';

  const streamColor =
    wsStatus === 'live'
      ? 'text-emerald-700 dark:text-emerald-400'
      : wsStatus === 'disconnected'
        ? 'text-rose-700 dark:text-rose-400'
        : 'text-amber-700 dark:text-amber-300';

  return (
    <section
      id="live-scoreboard"
      aria-label="Live match scoreboard"
      aria-live="polite"
      className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none overflow-hidden transition-colors"
    >
      {/* Top quiet metadata strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-xs dark:border-zinc-800/80 dark:bg-zinc-950 sm:px-5 lg:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-600 dark:text-zinc-400">
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">{statusText}</span>
          <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
          <span className="truncate font-medium text-slate-800 dark:text-zinc-200">
            {match?.title || `${teamA} vs ${teamB} — Live T5 Demo`}
          </span>
          <span aria-hidden="true" className="hidden text-slate-300 dark:text-zinc-700 sm:inline">·</span>
          <span className="hidden sm:inline">Innings {currentInnings} of 2</span>
        </div>

        <span className={`inline-flex shrink-0 items-center gap-1.5 font-medium whitespace-nowrap ${streamColor}`}>
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              wsStatus === 'live'
                ? 'bg-emerald-500 dark:bg-emerald-400'
                : wsStatus === 'disconnected'
                  ? 'bg-rose-500'
                  : 'bg-amber-500 animate-pulse'
            }`}
            aria-hidden="true"
          />
          {streamLabel}
        </span>
      </div>

      {/* Main responsive 3-zone broadcast grid */}
      <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 md:grid-cols-12 md:items-center lg:gap-6 lg:p-6">
        {/* Zone 1: Teams & Live Score */}
        <div className="md:col-span-7 lg:col-span-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="inline-flex items-center gap-2.5">
              <CountryFlag code={battingTeam} size="md" />
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-xl">
                    {battingTeam}
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">Batting</span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <span className="font-mono text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums sm:text-4xl">
                    {runs}/{wickets}
                  </span>
                  <span className="font-mono text-sm font-medium text-slate-600 dark:text-zinc-400 tabular-nums sm:text-base">
                    ({overs} ov)
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-zinc-300">
              <span className="text-slate-400 dark:text-zinc-500">vs</span>
              <CountryFlag code={bowlingTeam} size="sm" />
              <span>{bowlingTeam}</span>
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
            <span className="font-mono font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
              CRR {runRate}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
            <span className="font-mono tabular-nums">Extras {extras}</span>
          </div>

          {currentInnings === 2 && firstInnings && (
            <p className="mt-2 font-mono text-xs font-medium text-blue-800 dark:text-sky-300 tabular-nums">
              {teamA} {firstInnings.runs}/{firstInnings.wickets} ({firstInnings.overs}) · Target {target}
              {runsNeeded > 0 ? ` · Need ${runsNeeded} more` : ' · Target reached'}
            </p>
          )}
        </div>

        {/* Zone 2: Current Crease Matchup */}
        <div className="border-t border-slate-100 pt-3.5 md:col-span-5 md:border-l md:border-t-0 md:pl-5 md:pt-0 lg:col-span-3 lg:px-6 dark:border-zinc-800">
          {latestBall ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-1 md:gap-2.5">
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">On strike</p>
                <p className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-zinc-100">
                  {latestBall.batter}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Bowling</p>
                <p className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-zinc-100">
                  {latestBall.bowler}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Waiting for the opening delivery from the match feed.
            </p>
          )}
        </div>

        {/* Zone 3: This Over Strip */}
        <div className="border-t border-slate-100 pt-3.5 md:col-span-12 md:flex md:items-center md:justify-between lg:col-span-4 lg:block lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0 dark:border-zinc-800">
          <div className="flex items-center justify-between gap-2 lg:mb-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              Over {activeOverNum} timeline
            </span>
            {latestBall && (
              <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-500 tabular-nums md:ml-3">
                Last: {Math.max(0, (latestBall.over || 1) - 1)}.{latestBall.ballInOver || 1}
              </span>
            )}
          </div>

          {activeOverBalls.length > 0 ? (
            <div
              className="mt-2 flex flex-wrap items-center gap-1.5 md:mt-0 lg:mt-0"
              aria-label={`Deliveries in over ${activeOverNum}`}
            >
              {activeOverBalls.map((ball) => {
                const badge = getBallBadge(ball);
                return (
                  <span
                    key={ball.seq}
                    title={`Ball ${Math.max(0, (ball.over || 1) - 1)}.${ball.ballInOver || 1}: ${badge.title}`}
                    className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-1.5 font-mono text-xs font-bold tabular-nums ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                );
              })}
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-slate-500 dark:text-zinc-500 md:mt-0">
              No deliveries bowled in this over yet.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
