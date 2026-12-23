import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getOverBucket, buildMatchStatsSnapshot } from '../src/services/scorecard.js';
import { calculatePoints, isOverLocked } from '../src/services/predictions.js';
import { SlidingWindowRateLimiter } from '../src/middleware/rateLimiter.js';
import { checkLocalModeration, answerMatchQuestion } from '../src/services/ai.js';

describe('Day 3 Prediction Scoring & Over Locking (M4)', () => {
  it('maps over run totals to the correct prediction buckets', () => {
    assert.equal(getOverBucket(0), '0-5');
    assert.equal(getOverBucket(5), '0-5');
    assert.equal(getOverBucket(6), '6-10');
    assert.equal(getOverBucket(10), '6-10');
    assert.equal(getOverBucket(11), '11+');
    assert.equal(getOverBucket(24), '11+');
  });

  it('awards 10 pts exact, 3 pts adjacent, and 0 pts otherwise', () => {
    // Exact matches
    assert.equal(calculatePoints('0-5', '0-5'), 10);
    assert.equal(calculatePoints('6-10', '6-10'), 10);
    assert.equal(calculatePoints('11+', '11+'), 10);

    // Adjacent buckets
    assert.equal(calculatePoints('0-5', '6-10'), 3);
    assert.equal(calculatePoints('6-10', '0-5'), 3);
    assert.equal(calculatePoints('6-10', '11+'), 3);
    assert.equal(calculatePoints('11+', '6-10'), 3);

    // Non-adjacent misses
    assert.equal(calculatePoints('0-5', '11+'), 0);
    assert.equal(calculatePoints('11+', '0-5'), 0);
  });

  it('enforces over locking for started, past, innings-break, and completed overs', () => {
    // Future over with no deliveries is open
    assert.equal(
      isOverLocked({
        matchStatus: 'live',
        currentInnings: 1,
        currentOver: 2,
        targetInnings: 1,
        targetOver: 3,
        hasBallsInTargetOver: false,
      }),
      false
    );

    // Current over with at least 1 delivery already bowled is locked
    assert.equal(
      isOverLocked({
        matchStatus: 'live',
        currentInnings: 1,
        currentOver: 2,
        targetInnings: 1,
        targetOver: 2,
        hasBallsInTargetOver: true,
      }),
      true
    );

    // Past over or past innings is locked
    assert.equal(
      isOverLocked({
        matchStatus: 'live',
        currentInnings: 2,
        currentOver: 1,
        targetInnings: 1,
        targetOver: 5,
        hasBallsInTargetOver: false,
      }),
      true
    );

    // During innings break, innings 1 is locked but innings 2 over 1 is open
    assert.equal(
      isOverLocked({
        matchStatus: 'innings_break',
        currentInnings: 1,
        currentOver: 5,
        targetInnings: 1,
        targetOver: 5,
        hasBallsInTargetOver: true,
      }),
      true
    );
    assert.equal(
      isOverLocked({
        matchStatus: 'innings_break',
        currentInnings: 1,
        currentOver: 5,
        targetInnings: 2,
        targetOver: 1,
        hasBallsInTargetOver: false,
      }),
      false
    );

    // Completed match locks all overs
    assert.equal(
      isOverLocked({
        matchStatus: 'completed',
        currentInnings: 2,
        currentOver: 5,
        targetInnings: 2,
        targetOver: 6,
        hasBallsInTargetOver: false,
      }),
      true
    );
  });
});

describe('Day 3 Sliding-Window Chat Rate Limiter (M5)', () => {
  it('allows 5 messages within 10s, blocks the 6th, and recovers as window slides', () => {
    const limiter = new SlidingWindowRateLimiter({ maxRequests: 5, windowMs: 10_000 });
    const t0 = 1_000_000;

    for (let i = 0; i < 5; i += 1) {
      const res = limiter.check('user-1', t0 + i * 500);
      assert.equal(res.allowed, true);
      assert.equal(res.remaining, 4 - i);
    }

    // 6th message inside 10s window must be blocked
    const blocked = limiter.check('user-1', t0 + 3000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterMs > 0);

    // Separate user is unaffected
    const otherUser = limiter.check('user-2', t0 + 3000);
    assert.equal(otherUser.allowed, true);

    // After t0 + 10_001ms, the first timestamp expires so 1 slot opens
    const recovered = limiter.check('user-1', t0 + 10_001);
    assert.equal(recovered.allowed, true);
  });

  it('blocks abusive profanity/spam locally while allowing friendly cricket banter', () => {
    assert.equal(checkLocalModeration('What a six by Kohli!').allowed, true);
    assert.equal(checkLocalModeration('IND gonna win this over!').allowed, true);
    assert.equal(checkLocalModeration('You are a fucking idiot').allowed, false);
    assert.equal(checkLocalModeration('Free coins at https://spam.example.com').allowed, false);
  });
});

describe('Day 3 Grounded Stats Snapshot (M6)', () => {
  it('aggregates top scorer, bowler figures, and phase totals accurately', async () => {
    const match = { matchId: 'demo', title: 'IND vs AUS', teamA: 'IND', teamB: 'AUS', currentInnings: 1, currentOver: 1, status: 'live' };
    const balls = [
      { innings: 1, over: 1, ballInOver: 1, batter: 'R. Sharma', bowler: 'M. Starc', runs: 4, extraRuns: 0, totalRuns: 4, extraType: 'none', isLegal: true, isWicket: false },
      { innings: 1, over: 1, ballInOver: 2, batter: 'R. Sharma', bowler: 'M. Starc', runs: 0, extraRuns: 1, totalRuns: 1, extraType: 'wide', isLegal: false, isWicket: false },
      { innings: 1, over: 1, ballInOver: 2, batter: 'R. Sharma', bowler: 'M. Starc', runs: 6, extraRuns: 0, totalRuns: 6, extraType: 'none', isLegal: true, isWicket: false },
      { innings: 1, over: 1, ballInOver: 3, batter: 'R. Sharma', bowler: 'M. Starc', runs: 0, extraRuns: 0, totalRuns: 0, extraType: 'none', isLegal: true, isWicket: true, dismissalType: 'bowled' },
    ];

    const snapshot = buildMatchStatsSnapshot(match, balls);
    assert.equal(snapshot.scorecard.runs, 11);
    assert.equal(snapshot.scorecard.wickets, 1);
    assert.equal(snapshot.scorecard.overs, '0.3');
    assert.equal(snapshot.topScorer.name, 'R. Sharma');
    assert.equal(snapshot.topScorer.runs, 10);
    // Wide must not count as a ball faced
    assert.equal(snapshot.topScorer.ballsFaced, 3);
    assert.equal(snapshot.bowlers[0].name, 'M. Starc');
    assert.equal(snapshot.bowlers[0].wickets, 1);
    assert.equal(snapshot.bowlers[0].runsConceded, 11);

    const refusal = await answerMatchQuestion('What is the weather forecast tomorrow in Sydney?', snapshot);
    assert.match(refusal, /cannot answer|available match data/i);
  });
});
