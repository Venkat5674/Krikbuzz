/**
 * Pure deterministic cricket scorecard calculation engine.
 * Overs count legal deliveries only; wides and no-balls never increment legal ball count.
 */

const ILLEGAL_EXTRA_TYPES = new Set(['wide', 'noball']);

export function isLegalDelivery(ball) {
  if (!ball) return false;
  if (ILLEGAL_EXTRA_TYPES.has(ball.extraType)) {
    return false;
  }
  if (typeof ball.isLegal === 'boolean') {
    return ball.isLegal;
  }
  return true;
}

export function getBallTotalRuns(ball) {
  if (!ball) return 0;
  if (typeof ball.totalRuns === 'number') {
    return ball.totalRuns;
  }
  const batRuns = Number(ball.runs || 0);
  const extraRuns = Number(ball.extraRuns ?? ball.extras ?? 0);
  return batRuns + extraRuns;
}

/**
 * Formats legal ball count as cricket overs string `X.Y` (e.g., 10 legal balls = "1.4").
 */
export function formatOvers(legalBalls) {
  const safeBalls = Math.max(0, Math.floor(Number(legalBalls) || 0));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInCurrentOver = safeBalls % 6;
  return `${completedOvers}.${ballsInCurrentOver}`;
}

/**
 * Computes exact run rate `runs / (legalBalls / 6)` rounded to 2 decimal places.
 * Returns "0.00" when legalBalls === 0 to avoid division by zero.
 */
export function computeRunRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) {
    return '0.00';
  }
  const oversPlayed = legalBalls / 6;
  return (runs / oversPlayed).toFixed(2);
}

/**
 * Computes runs, wickets, legal balls, formatted overs, run rate, and extras for a single innings.
 */
export function computeInningsScorecard(balls = []) {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extras = 0;

  for (const ball of balls) {
    runs += getBallTotalRuns(ball);
    extras += Number(ball.extraRuns ?? ball.extras ?? 0);

    if (ball.isWicket) {
      wickets += 1;
    }
    if (isLegalDelivery(ball)) {
      legalBalls += 1;
    }
  }

  return {
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: computeRunRate(runs, legalBalls),
    extras,
  };
}

/**
 * Computes a match-level scorecard from all match balls, preserving per-innings breakdowns.
 */
export function computeMatchScorecard(balls = [], currentInnings = 1) {
  const ballsByInnings = new Map();

  for (const ball of balls) {
    const inningsNumber = Number(ball.innings || 1);
    if (!ballsByInnings.has(inningsNumber)) {
      ballsByInnings.set(inningsNumber, []);
    }
    ballsByInnings.get(inningsNumber).push(ball);
  }

  const innings = {};
  for (const [inningsNumber, inningsBalls] of ballsByInnings.entries()) {
    innings[inningsNumber] = computeInningsScorecard(inningsBalls);
  }

  if (!innings[currentInnings]) {
    innings[currentInnings] = computeInningsScorecard([]);
  }

  const active = innings[currentInnings];

  return {
    currentInnings,
    runs: active.runs,
    wickets: active.wickets,
    legalBalls: active.legalBalls,
    overs: active.overs,
    runRate: active.runRate,
    extras: active.extras,
    innings,
  };
}

/**
 * Maps total runs conceded in an over to its prediction bucket.
 */
export function getOverBucket(runs) {
  const safeRuns = Math.max(0, Number(runs) || 0);
  if (safeRuns <= 5) return '0-5';
  if (safeRuns <= 10) return '6-10';
  return '11+';
}

/**
 * Deterministically aggregates exact match statistics from persisted balls into a compact
 * JSON snapshot for grounded "Ask the Match" Q&A (never sends raw ball-by-ball logs to LLM).
 */
export function buildMatchStatsSnapshot(match, balls = []) {
  const currentInnings = match?.currentInnings || 1;
  const scorecard = computeMatchScorecard(balls, currentInnings);

  const battersMap = new Map();
  const bowlersMap = new Map();
  const phasesMap = new Map();

  for (const ball of balls) {
    const innings = Number(ball.innings || 1);
    const over = Number(ball.over || 1);
    const totalRuns = getBallTotalRuns(ball);
    const batRuns = Number(ball.runs || 0);
    const legal = isLegalDelivery(ball);

    // Batter stats (wides are not balls faced; bat runs come from ball.runs).
    const batterKey = `${innings}:${ball.batter}`;
    if (!battersMap.has(batterKey)) {
      battersMap.set(batterKey, {
        innings,
        name: ball.batter,
        runs: 0,
        ballsFaced: 0,
        fours: 0,
        sixes: 0,
        dismissed: false,
      });
    }
    const batterStats = battersMap.get(batterKey);
    batterStats.runs += batRuns;
    if (ball.extraType !== 'wide') {
      batterStats.ballsFaced += 1;
    }
    if (batRuns === 4) batterStats.fours += 1;
    if (batRuns === 6) batterStats.sixes += 1;
    if (ball.isWicket) {
      batterStats.dismissed = true;
      batterStats.dismissalType = ball.dismissalType || 'out';
    }

    // Bowler stats (wides and noballs count against bowler runs; byes/legbyes do not).
    const bowlerKey = `${innings}:${ball.bowler}`;
    if (!bowlersMap.has(bowlerKey)) {
      bowlersMap.set(bowlerKey, {
        innings,
        name: ball.bowler,
        legalBalls: 0,
        runsConceded: 0,
        wickets: 0,
      });
    }
    const bowlerStats = bowlersMap.get(bowlerKey);
    const bowlerExtra =
      ball.extraType === 'wide' || ball.extraType === 'noball'
        ? Number(ball.extraRuns ?? ball.extras ?? 0)
        : 0;
    bowlerStats.runsConceded += batRuns + bowlerExtra;
    if (legal) bowlerStats.legalBalls += 1;
    if (ball.isWicket) bowlerStats.wickets += 1;

    // Phase totals (Over 1-2: Powerplay, 3-4: Middle, 5+: Death for T5 demo; scales to T20 too).
    const phaseName = over <= 2 ? 'early_overs_1_2' : over <= 4 ? 'middle_overs_3_4' : 'death_overs_5_plus';
    const phaseKey = `${innings}:${phaseName}`;
    if (!phasesMap.has(phaseKey)) {
      phasesMap.set(phaseKey, { innings, phase: phaseName, runs: 0, wickets: 0, legalBalls: 0 });
    }
    const phaseStats = phasesMap.get(phaseKey);
    phaseStats.runs += totalRuns;
    if (ball.isWicket) phaseStats.wickets += 1;
    if (legal) phaseStats.legalBalls += 1;
  }

  const batters = Array.from(battersMap.values())
    .map((b) => ({
      ...b,
      strikeRate: b.ballsFaced > 0 ? ((b.runs / b.ballsFaced) * 100).toFixed(2) : '0.00',
    }))
    .sort((a, b) => b.runs - a.runs || a.ballsFaced - b.ballsFaced);

  const bowlers = Array.from(bowlersMap.values())
    .map((bw) => ({
      innings: bw.innings,
      name: bw.name,
      overs: formatOvers(bw.legalBalls),
      runsConceded: bw.runsConceded,
      wickets: bw.wickets,
      economy: computeRunRate(bw.runsConceded, bw.legalBalls),
    }))
    .sort((a, b) => b.wickets - a.wickets || Number(a.economy) - Number(b.economy));

  const phaseTotals = Array.from(phasesMap.values()).map((p) => ({
    innings: p.innings,
    phase: p.phase,
    runs: p.runs,
    wickets: p.wickets,
    overs: formatOvers(p.legalBalls),
    runRate: computeRunRate(p.runs, p.legalBalls),
  }));

  return {
    matchId: match?.matchId || 'demo',
    title: match?.title || 'Live Match',
    teams: match?.teams?.length ? match.teams : [match?.teamA, match?.teamB].filter(Boolean),
    status: match?.status || 'live',
    currentInnings,
    currentOver: match?.currentOver || 1,
    totalDeliveriesRecorded: balls.length,
    scorecard,
    topScorer: batters[0] || null,
    batters,
    bowlers,
    phaseTotals,
  };
}

/**
 * Builds a deterministic single-innings JSON snapshot (runs, wickets, overs, top batter,
 * top bowler, and total boundaries) strictly from persisted ball records for G2 AI summaries.
 */
export function buildInningsSummarySnapshot(match, balls = [], targetInnings = 1) {
  const innings = Number(targetInnings || 1);
  const inningsBalls = balls.filter((b) => Number(b.innings || 1) === innings);
  const fullSnapshot = buildMatchStatsSnapshot(match, inningsBalls);
  const teams =
    match?.teams?.length >= 2
      ? match.teams
      : [match?.teamA || 'IND', match?.teamB || 'AUS'];

  const sc = fullSnapshot.scorecard?.innings?.[innings] || fullSnapshot.scorecard;
  const innBatters = fullSnapshot.batters.filter((b) => b.innings === innings);
  const innBowlers = fullSnapshot.bowlers.filter((b) => b.innings === innings);

  let fours = 0;
  let sixes = 0;
  for (const ball of inningsBalls) {
    const batRuns = Number(ball.runs || 0);
    if (batRuns === 4) fours += 1;
    if (batRuns === 6) sixes += 1;
  }

  return {
    matchId: match?.matchId || 'demo',
    innings,
    battingTeam: innings === 1 ? teams[0] : teams[1],
    bowlingTeam: innings === 1 ? teams[1] : teams[0],
    runs: sc.runs,
    wickets: sc.wickets,
    overs: sc.overs,
    runRate: sc.runRate,
    extras: sc.extras || 0,
    topBatter: innBatters[0]
      ? {
          name: innBatters[0].name,
          runs: innBatters[0].runs,
          ballsFaced: innBatters[0].ballsFaced,
          strikeRate: innBatters[0].strikeRate,
          fours: innBatters[0].fours,
          sixes: innBatters[0].sixes,
        }
      : null,
    topBowler: innBowlers[0]
      ? {
          name: innBowlers[0].name,
          wickets: innBowlers[0].wickets,
          runsConceded: innBowlers[0].runsConceded,
          overs: innBowlers[0].overs,
          economy: innBowlers[0].economy,
        }
      : null,
    boundaries: {
      fours,
      sixes,
      total: fours + sixes,
    },
  };
}

