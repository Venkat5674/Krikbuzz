import { useState, useEffect, useMemo } from 'react';
import { Lock, CheckCircle2, AlertCircle, Loader2, Clock } from 'lucide-react';
import { submitPrediction } from '../services/api.js';

const BUCKETS = [
  { id: '0-5', title: '0–5 runs', hint: 'Tight defensive over' },
  { id: '6-10', title: '6–10 runs', hint: 'Balanced scoring over' },
  { id: '11+', title: '11+ runs', hint: 'Explosive boundary over' },
];

export default function PredictionsPanel({
  match,
  balls,
  user,
  token,
  onRequireAuth,
  onPredictionSubmitted,
  lastOverScored,
  expanded = false,
}) {
  const currentInnings = match?.currentInnings || 1;
  const currentOver = match?.currentOver || 1;
  const matchStatus = match?.status || 'live';

  const suggestedTarget = useMemo(() => {
    if (matchStatus === 'completed') {
      return { innings: currentInnings, over: currentOver };
    }
    if (matchStatus === 'innings_break' && currentInnings === 1) {
      return { innings: 2, over: 1 };
    }
    const currentOverHasBall = balls.some(
      (b) => b.innings === currentInnings && b.over === currentOver
    );
    if (!currentOverHasBall && currentOver <= 5) {
      return { innings: currentInnings, over: currentOver };
    }
    if (currentOver < 5) {
      return { innings: currentInnings, over: currentOver + 1 };
    }
    if (currentInnings === 1) {
      return { innings: 2, over: 1 };
    }
    return { innings: 2, over: 5 };
  }, [balls, currentInnings, currentOver, matchStatus]);

  const [innings, setInnings] = useState(suggestedTarget.innings);
  const [over, setOver] = useState(suggestedTarget.over);
  const [bucket, setBucket] = useState('6-10');
  const [submittedKeys, setSubmittedKeys] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (balls.length === 0) {
      setSubmittedKeys({});
      setError('');
      setSuccessMsg('');
    }
  }, [balls.length]);

  useEffect(() => {
    if (matchStatus === 'innings_break' && innings === 1) {
      setInnings(2);
      setOver(1);
      return;
    }
    if (innings < currentInnings) {
      setInnings(currentInnings);
      setOver(suggestedTarget.over);
      return;
    }
    const hasBall = balls.some((b) => b.innings === innings && b.over === over);
    if (hasBall && over < 5 && innings === suggestedTarget.innings) {
      setOver(suggestedTarget.over);
    }
  }, [balls, currentInnings, innings, over, matchStatus, suggestedTarget.innings, suggestedTarget.over]);

  const getOverState = (inn, ov) => {
    if (matchStatus === 'completed') return 'locked';
    if (matchStatus === 'innings_break' && inn <= currentInnings) return 'locked';
    if (inn < currentInnings) return 'locked';
    if (inn === currentInnings && ov < currentOver) return 'locked';
    const hasBall = balls.some((b) => b.innings === inn && b.over === ov);
    if (hasBall) return 'live';
    return 'open';
  };

  const predictionKey = `${innings}:${over}`;
  const alreadyPredictedBucket = submittedKeys[predictionKey] || null;
  const activeOverState = getOverState(innings, over);
  const isLocked = activeOverState !== 'open';

  const submittedList = useMemo(
    () =>
      Object.entries(submittedKeys)
        .map(([key, value]) => {
          const [inn, ov] = key.split(':').map(Number);
          return { key, innings: inn, over: ov, bucket: value };
        })
        .sort((a, b) => a.innings - b.innings || a.over - b.over),
    [submittedKeys]
  );

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!user || !token) {
      onRequireAuth();
      return;
    }

    if (isLocked || alreadyPredictedBucket) return;

    setSubmitting(true);
    try {
      await submitPrediction(match?.matchId || 'demo', { innings, over, bucket }, token);
      setSubmittedKeys((prev) => ({ ...prev, [predictionKey]: bucket }));
      setSuccessMsg(`Locked in "${bucket}" runs for Innings ${innings}, Over ${over}.`);
      onPredictionSubmitted?.();
    } catch (err) {
      if (err.status === 401) {
        onRequireAuth();
        return;
      }
      setError(err.message || 'Could not submit prediction.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-label="Over predictions"
      className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none overflow-hidden"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5 sm:px-5 dark:border-zinc-800 dark:bg-zinc-950">
        <div>
          <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-zinc-100 sm:text-base">
            Over Predictions
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            10 pts exact · 3 pts adjacent bucket
          </p>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1 text-xs font-semibold whitespace-nowrap ${
            isLocked
              ? 'text-amber-700 dark:text-amber-300'
              : 'text-emerald-700 dark:text-emerald-400'
          }`}
        >
          {isLocked ? (
            <>
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Locked</span>
            </>
          ) : (
            <>
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open</span>
            </>
          )}
        </span>
      </div>

      <div className="p-4 sm:p-5">
        {lastOverScored && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
            Over {lastOverScored.over} (Inn {lastOverScored.innings}) finished at{' '}
            <strong className="font-mono tabular-nums">{lastOverScored.actualRuns} runs</strong> (
            <span className="font-mono font-semibold">{lastOverScored.actualBucket}</span>). Rankings updated.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Segmented Innings Switch */}
          <div>
            <p className="text-xs font-medium text-slate-600 dark:text-zinc-400">Select innings</p>
            <div
              role="radiogroup"
              aria-label="Innings selector"
              className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-black"
            >
              {[
                { val: 1, label: `Innings 1 · ${match?.teamA || 'IND'}` },
                { val: 2, label: `Innings 2 · ${match?.teamB || 'AUS'}` },
              ].map((item) => {
                const selected = innings === item.val;
                return (
                  <button
                    key={item.val}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setInnings(item.val);
                      setError('');
                      setSuccessMsg('');
                    }}
                    className={`h-9 rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                      selected
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Over availability tiles */}
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-zinc-400">Choose target over</span>
              <span className="text-[11px] text-slate-500 dark:text-zinc-500">Pick any open over</span>
            </div>
            <div className="mt-1.5 grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((ov) => {
                const state = getOverState(innings, ov);
                const selected = over === ov;
                const picked = submittedKeys[`${innings}:${ov}`];
                return (
                  <button
                    key={ov}
                    type="button"
                    onClick={() => {
                      setOver(ov);
                      setError('');
                      setSuccessMsg('');
                    }}
                    aria-pressed={selected}
                    className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-center transition-colors cursor-pointer ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-200'
                        : state === 'open'
                          ? 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400 dark:border-zinc-800 dark:bg-black dark:text-zinc-200 dark:hover:border-zinc-600'
                          : 'border-slate-200/70 bg-slate-50/50 text-slate-400 dark:border-zinc-900 dark:bg-black/60 dark:text-zinc-600'
                    }`}
                  >
                    <span className="font-mono text-xs font-bold tabular-nums">Ov {ov}</span>
                    <span className="mt-0.5 text-[10px] font-medium">
                      {picked ? picked : state === 'open' ? 'Open' : state === 'live' ? 'Live' : 'Done'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Run bucket picker */}
          <fieldset>
            <legend className="text-xs font-medium text-slate-600 dark:text-zinc-400">
              Projected runs in Innings {innings}, Over {over}
            </legend>
            <div className={`mt-1.5 grid gap-2.5 ${expanded ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-3'}`}>
              {BUCKETS.map((item) => {
                const selected = bucket === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isLocked || Boolean(alreadyPredictedBucket)}
                    onClick={() => {
                      setBucket(item.id);
                      setError('');
                    }}
                    aria-pressed={selected}
                    className={`flex min-h-[60px] flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-200'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400 hover:text-slate-900 dark:border-zinc-800 dark:bg-black dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white'
                    }`}
                  >
                    <span className="font-mono text-sm font-bold tabular-nums">{item.id}</span>
                    <span className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                      {expanded ? item.hint : item.title.split(' ')[1]}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-500/10 dark:text-emerald-200"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          {alreadyPredictedBucket ? (
            <div className="flex h-11 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Pick locked: {alreadyPredictedBucket} runs</span>
            </div>
          ) : (
            <button
              type="submit"
              disabled={submitting || (Boolean(user) && isLocked)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:bg-emerald-500 dark:text-black dark:hover:bg-emerald-400 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500 cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {!user
                ? 'Sign in to predict'
                : isLocked
                  ? `Over ${over} is locked`
                  : `Lock prediction (${bucket} runs)`}
            </button>
          )}
        </form>

        {expanded && submittedList.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-zinc-800">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-zinc-300">Your session picks</h3>
            <ul className="mt-2 divide-y divide-slate-100 text-xs dark:divide-zinc-900">
              {submittedList.map((item) => (
                <li key={item.key} className="flex items-center justify-between py-2">
                  <span className="text-slate-600 dark:text-zinc-400">
                    Innings {item.innings} · Over {item.over}
                  </span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {item.bucket} runs
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
