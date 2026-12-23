import { Prediction } from '../models/Prediction.js';
import { Ball } from '../models/Ball.js';
import { getOverBucket } from './scorecard.js';

export const BUCKETS = ['0-5', '6-10', '11+'];

/**
 * Pure bucket scoring math:
 * - Exact bucket match (idxDiff === 0) => 10 points
 * - Adjacent bucket (idxDiff === 1)    => 3 points
 * - Otherwise                          => 0 points
 */
export function calculatePoints(predictedBucket, actualBucket) {
  const predictedIdx = BUCKETS.indexOf(predictedBucket);
  const actualIdx = BUCKETS.indexOf(actualBucket);

  if (predictedIdx === -1 || actualIdx === -1) {
    return 0;
  }

  const idxDiff = Math.abs(predictedIdx - actualIdx);
  if (idxDiff === 0) return 10;
  if (idxDiff === 1) return 3;
  return 0;
}

/**
 * Determines whether predictions for (targetInnings, targetOver) are locked.
 * Once the match completes, an innings ends, or at least one ball is bowled in that over,
 * predictions for that over must be rejected.
 */
export function isOverLocked({
  matchStatus,
  currentInnings,
  currentOver,
  targetInnings,
  targetOver,
  hasBallsInTargetOver,
}) {
  if (matchStatus === 'completed') {
    return true;
  }
  if (matchStatus === 'innings_break' && targetInnings <= currentInnings) {
    return true;
  }
  if (targetInnings < currentInnings) {
    return true;
  }
  if (targetInnings === currentInnings && targetOver < currentOver) {
    return true;
  }
  if (hasBallsInTargetOver) {
    return true;
  }
  return false;
}

export async function checkOverStarted(match, targetInnings, targetOver) {
  const hasBallsInTargetOver = Boolean(
    await Ball.exists({
      matchId: match.matchId,
      innings: targetInnings,
      over: targetOver,
    })
  );

  return isOverLocked({
    matchStatus: match.status,
    currentInnings: match.currentInnings || 1,
    currentOver: match.currentOver || 1,
    targetInnings,
    targetOver,
    hasBallsInTargetOver,
  });
}

/**
 * Aggregates ranked fan scores for a match from MongoDB without exposing email/passwordHash.
 */
export async function getLeaderboard(matchId) {
  return Prediction.aggregate([
    { $match: { matchId } },
    {
      $group: {
        _id: '$userId',
        points: { $sum: '$pointsAwarded' },
        predictions: { $sum: 1 },
        correct: {
          $sum: {
            $cond: [{ $eq: ['$pointsAwarded', 10] }, 1, 0],
          },
        },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user',
      },
    },
    {
      $unwind: {
        path: '$user',
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $project: {
        _id: 0,
        userId: { $toString: '$_id' },
        name: { $ifNull: ['$user.name', 'Fan'] },
        points: 1,
        correct: 1,
        predictions: 1,
      },
    },
    {
      $sort: {
        points: -1,
        correct: -1,
        predictions: -1,
        name: 1,
      },
    },
  ]);
}

/**
 * Scores all unscored predictions for a completed over and returns the refreshed leaderboard.
 */
export async function scoreCompletedOver(matchId, innings, over, actualRuns) {
  const actualBucket = getOverBucket(actualRuns);
  let scoredCount = 0;

  // Update each predicted bucket in bulk (at most 3 queries for all fans in the over).
  for (const predictedBucket of BUCKETS) {
    const pointsAwarded = calculatePoints(predictedBucket, actualBucket);
    const result = await Prediction.updateMany(
      {
        matchId,
        innings,
        over,
        bucket: predictedBucket,
        scored: false,
      },
      {
        $set: {
          pointsAwarded,
          scored: true,
        },
      }
    );
    scoredCount += result.modifiedCount || 0;
  }

  const leaderboard = await getLeaderboard(matchId);

  return {
    actualRuns,
    actualBucket,
    scoredCount,
    leaderboard,
  };
}
