import { Router } from 'express';
import { z } from 'zod';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { requireAuth } from '../middleware/auth.js';
import { buildMatchStatsSnapshot } from '../services/scorecard.js';
import { answerMatchQuestion } from '../services/ai.js';

const router = Router();

const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, 'Question is required')
    .max(300, 'Question cannot exceed 300 characters'),
});

/**
 * POST /api/matches/:id/ask
 * Aggregates exact match stats deterministically from MongoDB first, then passes ONLY
 * that compact JSON snapshot to Gemini so the model cannot fabricate stats.
 */
router.post('/:id/ask', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { question } = askSchema.parse(req.body);

    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${id}" not found` });
    }

    const balls = await Ball.find({ matchId: id })
      .sort({ seq: 1 })
      .select('-_id -__v')
      .lean();

    const statsSnapshot = buildMatchStatsSnapshot(match, balls);
    const answer = await answerMatchQuestion(question, statsSnapshot);

    return res.status(200).json({ answer });
  } catch (error) {
    return next(error);
  }
});

export default router;
