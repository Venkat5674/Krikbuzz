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
