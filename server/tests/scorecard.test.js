import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOvers,
  computeRunRate,
  computeInningsScorecard,
  computeMatchScorecard,
} from '../src/services/scorecard.js';

describe('Scorecard Engine (M2)', () => {
  it('handles zero-ball innings without division by zero', () => {
    const scorecard = computeInningsScorecard([]);
    assert.deepEqual(scorecard, {
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      overs: '0.0',
      runRate: '0.00',
      extras: 0,
    });
    assert.equal(computeRunRate(0, 0), '0.00');
  });

  it('formats overs accurately for legal balls (e.g., 10 legal balls = 1.4)', () => {
    assert.equal(formatOvers(0), '0.0');
    assert.equal(formatOvers(1), '0.1');
    assert.equal(formatOvers(6), '1.0');
    assert.equal(formatOvers(10), '1.4');
    assert.equal(formatOvers(12), '2.0');
  });

  it('does not increment legal balls or overs for wides and no-balls', () => {
    const balls = [
      { runs: 1, extraRuns: 0, totalRuns: 1, extraType: 'none', isLegal: true, isWicket: false },
      { runs: 0, extraRuns: 1, totalRuns: 1, extraType: 'wide', isLegal: false, isWicket: false },
      { runs: 4, extraRuns: 1, totalRuns: 5, extraType: 'noball', isLegal: false, isWicket: false },
      { runs: 2, extraRuns: 0, totalRuns: 2, extraType: 'none', isLegal: true, isWicket: false },
      { runs: 0, extraRuns: 1, totalRuns: 1, extraType: 'legbye', isLegal: true, isWicket: false },
    ];

    const scorecard = computeInningsScorecard(balls);
    // 3 legal deliveries (1, 2, legbye), 2 illegal deliveries (wide, noball)
    // Total runs = 1 + 1 + 5 + 2 + 1 = 10; 10 / (3/6) = 20.00
    assert.equal(scorecard.runs, 10);
    assert.equal(scorecard.extras, 3);
    assert.equal(scorecard.legalBalls, 3);
    assert.equal(scorecard.overs, '0.3');
    assert.equal(scorecard.runRate, '20.00');
    assert.equal(scorecard.wickets, 0);
  });

  it('counts wickets on the final ball of an over and rolls over cleanly to 1.0', () => {
    const balls = [
      { runs: 0, extraRuns: 0, totalRuns: 0, extraType: 'none', isLegal: true, isWicket: false },
      { runs: 4, extraRuns: 0, totalRuns: 4, extraType: 'none', isLegal: true, isWicket: false },
      { runs: 1, extraRuns: 0, totalRuns: 1, extraType: 'none', isLegal: true, isWicket: false },
      { runs: 0, extraRuns: 1, totalRuns: 1, extraType: 'wide', isLegal: false, isWicket: false },
      { runs: 2, extraRuns: 0, totalRuns: 2, extraType: 'none', isLegal: true, isWicket: false },
      { runs: 0, extraRuns: 0, totalRuns: 0, extraType: 'none', isLegal: true, isWicket: false },
      {
        runs: 0,
        extraRuns: 0,
        totalRuns: 0,
        extraType: 'none',
        isLegal: true,
        isWicket: true,
        dismissalType: 'caught',
      },
    ];

    const scorecard = computeInningsScorecard(balls);
    assert.equal(scorecard.runs, 8);
    assert.equal(scorecard.wickets, 1);
    assert.equal(scorecard.legalBalls, 6);
    assert.equal(scorecard.overs, '1.0');
    assert.equal(scorecard.runRate, '8.00');
  });

  it('computes exact fractional run rate across 10 legal balls (1.4 overs)', () => {
    const balls = Array.from({ length: 10 }, (_, idx) => ({
      runs: idx % 2 === 0 ? 2 : 1,
      extraRuns: 0,
      totalRuns: idx % 2 === 0 ? 2 : 1,
      extraType: 'none',
      isLegal: true,
      isWicket: false,
    }));

    // 5*2 + 5*1 = 15 runs in 10 legal balls (1.4 overs) => 15 / (10/6) = 9.00
    const scorecard = computeInningsScorecard(balls);
    assert.equal(scorecard.runs, 15);
    assert.equal(scorecard.legalBalls, 10);
    assert.equal(scorecard.overs, '1.4');
    assert.equal(scorecard.runRate, '9.00');
  });

  it('aggregates multi-innings match scorecard while keeping active innings at top level', () => {
    const balls = [
      { innings: 1, runs: 6, extraRuns: 0, totalRuns: 6, extraType: 'none', isLegal: true, isWicket: false },
      { innings: 1, runs: 0, extraRuns: 0, totalRuns: 0, extraType: 'none', isLegal: true, isWicket: true },
      { innings: 2, runs: 4, extraRuns: 0, totalRuns: 4, extraType: 'none', isLegal: true, isWicket: false },
    ];

    const matchScorecard = computeMatchScorecard(balls, 2);
    assert.equal(matchScorecard.currentInnings, 2);
    assert.equal(matchScorecard.runs, 4);
    assert.equal(matchScorecard.overs, '0.1');
    assert.equal(matchScorecard.runRate, '24.00');
    assert.equal(matchScorecard.innings[1].runs, 6);
    assert.equal(matchScorecard.innings[1].wickets, 1);
    assert.equal(matchScorecard.innings[1].overs, '0.2');
    assert.equal(matchScorecard.innings[2].runs, 4);
  });
});
