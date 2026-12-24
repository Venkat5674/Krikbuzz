import CountryFlag from './CountryFlag.jsx';
import { INTERNATIONAL_FIXTURES } from '../data/cricketContent.js';

export default function MatchesStrip({ liveScorecard, liveMatch, onSelectLiveMatch }) {
  const runs = liveScorecard?.runs ?? 0;
  const wickets = liveScorecard?.wickets ?? 0;
  const overs = liveScorecard?.overs ?? '0.0';
  const currentInnings = liveScorecard?.currentInnings || liveMatch?.currentInnings || 1;
  const battingTeam = currentInnings === 1 ? 'IND' : 'AUS';

  return (
    <section id="matches" aria-label="Current international cricket matches">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-zinc-50 sm:text-lg">
          Live &amp; Upcoming International Matches
        </h2>
        <span className="text-xs text-slate-500 dark:text-zinc-400">December 2026</span>
      </div>

      <div className="kb-no-scrollbar -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-5 lg:gap-4 lg:overflow-visible lg:px-0 lg:pb-0">
        {INTERNATIONAL_FIXTURES.map((fixture) => {
          const isLive = fixture.isLiveStream;
          return (
            <button
              key={fixture.id}
              type="button"
              onClick={() => {
                if (isLive) {
                  onSelectLiveMatch?.();
                } else {
                  document.getElementById('articles')?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
              className={`group flex min-w-[248px] flex-col justify-between rounded-2xl border p-4 text-left transition-colors cursor-pointer lg:min-w-0 ${
                isLive
                  ? 'border-emerald-400 bg-emerald-50/70 shadow-sm hover:border-emerald-600 dark:border-emerald-500/45 dark:bg-[#0A1610] dark:shadow-none dark:hover:border-emerald-400'
                  : 'border-slate-200 bg-white shadow-sm hover:border-blue-400 dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none dark:hover:border-zinc-600'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span
                    className={
                      isLive
                        ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                        : 'font-medium text-slate-500 dark:text-zinc-400'
                    }
                  >
                    {isLive ? 'Live Stream' : fixture.statusLabel} · {fixture.format}
                  </span>
                </div>

                <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-zinc-400">{fixture.series}</p>

                <div className="mt-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2.5">
                      <CountryFlag code={fixture.teamA} size="sm" />
                      <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100">{fixture.teamAName}</span>
                    </span>
                    {isLive && battingTeam === fixture.teamA ? (
                      <span className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                        {runs}/{wickets}
                      </span>
                    ) : isLive ? (
                      <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                        {liveScorecard?.innings?.[1]
                          ? `${liveScorecard.innings[1].runs}/${liveScorecard.innings[1].wickets}`
                          : 'Yet to bat'}
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] text-slate-400 dark:text-zinc-600">—</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2.5">
                      <CountryFlag code={fixture.teamB} size="sm" />
                      <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100">{fixture.teamBName}</span>
                    </span>
                    {isLive && battingTeam === fixture.teamB ? (
                      <span className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                        {runs}/{wickets}
                      </span>
                    ) : isLive ? (
                      <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">Bowling</span>
                    ) : (
                      <span className="font-mono text-[11px] text-slate-400 dark:text-zinc-600">—</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-[11px] dark:border-zinc-800">
                <span className="truncate text-slate-500 dark:text-zinc-400">{fixture.venue}</span>
                <span
                  className={`shrink-0 font-mono tabular-nums ${
                    isLive
                      ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {isLive ? `${overs} ov` : fixture.dateLabel}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
