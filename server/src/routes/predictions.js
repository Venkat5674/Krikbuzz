import { Router } from 'express';
import { z } from 'zod';
import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { requireAuth } from '../middleware/auth.js';
import { BUCKETS, checkOverStarted, getLeaderboard } from '../services/predictions.js';

const router = Router();

const createPredictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.enum(BUCKETS),
});

/**
 * POST /api/matches/:id/predictions
 * Submits a fan's run-range prediction for an upcoming over.
 * Enforces over locking (409) and one prediction per user per over (409).
 */
router.post('/:id/predictions', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { innings, over, bucket } = createPredictionSchema.parse(req.body);

    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${id}" not found` });
    }

    const locked = await checkOverStarted(match, innings, over);
    if (locked) {
      return res.status(409).json({
        error: `Over ${over} (Innings ${innings}) has already started or completed; predictions are locked`,
      });
    }

    const prediction = await Prediction.create({
      matchId: id,
      userId: req.user.id,
      innings,
      over,
      bucket,
    });

    return res.status(201).json({
      prediction: prediction.toJSON(),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        error: 'Duplicate prediction: you have already predicted this over',
      });
    }
    return next(error);
  }
});

/**
 * GET /api/matches/:id/leaderboard
 * Public ranked fan leaderboard aggregated from scored predictions.
 */
router.get('/:id/leaderboard', async (req, res, next) => {
  try {
    const { id } = req.params;
    const matchExists = await Match.exists({ matchId: id });
    if (!matchExists) {
      return res.status(404).json({ error: `Match "${id}" not found` });
    }

    const leaderboard = await getLeaderboard(id);
    return res.status(200).json({ leaderboard });
  } catch (error) {
    return next(error);
  }
});

export default router;
