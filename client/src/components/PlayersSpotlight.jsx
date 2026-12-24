import { useMemo } from 'react';
import CountryFlag from './CountryFlag.jsx';
import { FEATURED_PLAYERS, getPlayerVisual } from '../data/cricketContent.js';

function computeLivePlayerStats(balls = []) {
  const batters = new Map();
  const bowlers = new Map();

  for (const ball of balls) {
    const batterName = ball.batter;
    if (batterName) {
      if (!batters.has(batterName)) {
        batters.set(batterName, { runs: 0, balls: 0, fours: 0, sixes: 0, innings: ball.innings || 1 });
      }
      const b = batters.get(batterName);
      const batRuns = Number(ball.runs || 0);
      b.runs += batRuns;
      if (ball.extraType !== 'wide') b.balls += 1;
      if (batRuns === 4) b.fours += 1;
      if (batRuns === 6) b.sixes += 1;
    }

    const bowlerName = ball.bowler;
    if (bowlerName) {
      if (!bowlers.has(bowlerName)) {
        bowlers.set(bowlerName, { runs: 0, legalBalls: 0, wickets: 0, innings: ball.innings || 1 });
      }
      const bw = bowlers.get(bowlerName);
      const batRuns = Number(ball.runs || 0);
      const extraRuns =
        ball.extraType === 'wide' || ball.extraType === 'noball'
          ? Number(ball.extraRuns || 0)
          : 0;
      bw.runs += batRuns + extraRuns;
      if (ball.isLegal) bw.legalBalls += 1;
      if (ball.isWicket) bw.wickets += 1;
    }
  }

  return { batters, bowlers };
}

function formatOvers(legalBalls) {
  const safe = Math.max(0, legalBalls || 0);
  return `${Math.floor(safe / 6)}.${safe % 6}`;
}

export default function PlayersSpotlight({ balls, latestBall, currentInnings = 1 }) {
  const { batters, bowlers } = useMemo(() => computeLivePlayerStats(balls), [balls]);

  const battingCountry = currentInnings === 1 ? 'IND' : 'AUS';
  const bowlingCountry = currentInnings === 1 ? 'AUS' : 'IND';

  const activeBatter = latestBall
    ? getPlayerVisual(latestBall.batter, battingCountry)
    : FEATURED_PLAYERS[0];
  const activeBowler = latestBall
    ? getPlayerVisual(latestBall.bowler, bowlingCountry)
    : FEATURED_PLAYERS[2];

  const batterStat = batters.get(activeBatter.name) || { runs: 0, balls: 0, fours: 0, sixes: 0 };
  const bowlerStat = bowlers.get(activeBowler.name) || { runs: 0, legalBalls: 0, wickets: 0 };
  const batterSR = batterStat.balls > 0 ? ((batterStat.runs / batterStat.balls) * 100).toFixed(1) : '0.0';
  const bowlerEcon =
    bowlerStat.legalBalls > 0 ? (bowlerStat.runs / (bowlerStat.legalBalls / 6)).toFixed(2) : '0.00';

  return (
    <section id="players" aria-label="Featured players and live crease duel" className="space-y-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-zinc-50 sm:text-lg">
          Players in Focus
        </h2>
        <span className="text-xs text-slate-500 dark:text-zinc-400">Live match stats synced in real time</span>
      </div>

      {/* Active crease duel cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <article className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none sm:p-5">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-zinc-700 dark:bg-black sm:h-24 sm:w-24">
            <img
              src={activeBatter.image}
              alt={activeBatter.fullName}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs text-blue-700 dark:text-sky-400">
              <CountryFlag code={activeBatter.country} size="sm" />
              <span className="font-semibold">On Strike</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
              <span className="text-slate-500 dark:text-zinc-400">{activeBatter.role}</span>
            </div>
            <h3 className="mt-1 truncate text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              {activeBatter.fullName}
            </h3>
            <div className="mt-2.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 font-mono text-xs tabular-nums">
              <span>
                <strong className="text-xl font-bold text-emerald-700 dark:text-emerald-400">{batterStat.runs}</strong>
                <span className="ml-1 text-slate-500 dark:text-zinc-400">({batterStat.balls}b)</span>
              </span>
              <span className="text-slate-700 dark:text-zinc-300">SR {batterSR}</span>
              <span className="text-amber-700 dark:text-amber-300">4s: {batterStat.fours}</span>
              <span className="text-violet-700 dark:text-violet-300">6s: {batterStat.sixes}</span>
            </div>
          </div>
        </article>

        <article className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none sm:p-5">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-zinc-700 dark:bg-black sm:h-24 sm:w-24">
            <img
              src={activeBowler.image}
              alt={activeBowler.fullName}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
              <CountryFlag code={activeBowler.country} size="sm" />
              <span className="font-semibold">Bowling</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
              <span className="text-slate-500 dark:text-zinc-400">{activeBowler.role}</span>
            </div>
            <h3 className="mt-1 truncate text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              {activeBowler.fullName}
            </h3>
            <div className="mt-2.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 font-mono text-xs tabular-nums">
              <span>
                <strong className="text-xl font-bold text-amber-700 dark:text-amber-300">
                  {bowlerStat.wickets}/{bowlerStat.runs}
                </strong>
              </span>
              <span className="text-slate-700 dark:text-zinc-300">{formatOvers(bowlerStat.legalBalls)} ov</span>
              <span className="text-slate-700 dark:text-zinc-300">Econ {bowlerEcon}</span>
            </div>
          </div>
        </article>
      </div>

      {/* Squad Strip */}
      <div className="kb-no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-6 lg:gap-3.5 lg:overflow-visible lg:px-0">
        {FEATURED_PLAYERS.map((player) => {
          const bStat = batters.get(player.name);
          const bwStat = bowlers.get(player.name);
          return (
            <div
              key={player.name}
              className={`min-w-[160px] rounded-2xl border border-slate-200 bg-gradient-to-b p-3.5 shadow-sm dark:border-zinc-800 dark:shadow-none lg:min-w-0 ${player.accent}`}
            >
              <div className="flex items-center gap-3">
                {player.image ? (
                  <img
                    src={player.image}
                    alt={player.fullName}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 shrink-0 rounded-full object-cover object-top ring-1 ring-slate-200 dark:ring-zinc-700"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono text-sm font-bold text-slate-800 ring-1 ring-slate-200 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-zinc-700">
                    {player.initials}
                  </div>
                )}
                <div className="min-w-0">
                  <CountryFlag code={player.country} size="sm" />
                  <p className="mt-1 truncate text-xs font-bold text-slate-900 dark:text-zinc-100">{player.fullName}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate text-slate-500 dark:text-zinc-400">{player.role}</span>
                {bStat ? (
                  <span className="shrink-0 font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {bStat.runs} ({bStat.balls})
                  </span>
                ) : bwStat ? (
                  <span className="shrink-0 font-mono font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                    {bwStat.wickets}/{bwStat.runs}
                  </span>
                ) : (
                  <span className="shrink-0 font-mono text-slate-400 dark:text-zinc-600">—</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
