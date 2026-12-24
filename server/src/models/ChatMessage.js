import mongoose from 'mongoose';
import { createHybridModel } from '../config/inMemoryDb.js';

const chatMessageSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    userName: {
      type: String,
      required: true,
      trim: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Optimizes recent chat history queries per match.
chatMessageSchema.index({ matchId: 1, createdAt: -1 });

const ChatMessageModel = mongoose.model('ChatMessage', chatMessageSchema);
export const ChatMessage = createHybridModel(ChatMessageModel, 'chatmessages', {
  includeIdInJson: true,
});
