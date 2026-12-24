import { Router } from 'express';
import { z } from 'zod';
import { Match } from '../models/Match.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { requireAuth } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { moderateChatMessage } from '../services/ai.js';
import { broadcastToMatch } from '../ws/hub.js';

const chatBodySchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Chat message text is required')
    .max(300, 'Chat message cannot exceed 300 characters'),
});

export function createChatRouter() {
  const router = Router();
  const chatRateLimiter = createRateLimiter({ maxRequests: 5, windowMs: 10_000 });

  /**
   * GET /api/matches/:id/chat
   * Returns the latest 50 moderated chat messages sorted ascending by createdAt.
   */
  router.get('/:id/chat', async (req, res, next) => {
    try {
      const { id } = req.params;
      const matchExists = await Match.exists({ matchId: id });
      if (!matchExists) {
        return res.status(404).json({ error: `Match "${id}" not found` });
      }

      const recentDocs = await ChatMessage.find({ matchId: id })
        .sort({ createdAt: -1 })
        .limit(50);

      const messages = recentDocs.reverse().map((doc) => doc.toJSON());
      return res.status(200).json({ messages });
    } catch (error) {
      return next(error);
    }
  });

  /**
   * POST /api/matches/:id/chat
   * Enforces Bearer JWT, 5 msgs / 10s sliding-window rate limit (429), and AI moderation (422)
   * before persisting to MongoDB and broadcasting to the match WS room.
   */
  router.post('/:id/chat', requireAuth, chatRateLimiter, async (req, res, next) => {
    try {
      const { id } = req.params;
      const { text } = chatBodySchema.parse(req.body);

      const matchExists = await Match.exists({ matchId: id });
      if (!matchExists) {
        return res.status(404).json({ error: `Match "${id}" not found` });
      }

      const moderation = await moderateChatMessage(text);
      if (!moderation.allowed) {
        return res.status(422).json({
          error: moderation.reason || 'Message rejected by moderation',
        });
      }

      const chatDoc = await ChatMessage.create({
        matchId: id,
        userId: req.user.id,
        userName: req.user.name,
        text,
      });

      const message = chatDoc.toJSON();
      broadcastToMatch(id, {
        type: 'chat',
        matchId: id,
        message,
      });

      return res.status(201).json({ message });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

export default createChatRouter();
