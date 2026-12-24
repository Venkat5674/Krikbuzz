import mongoose from 'mongoose';
import { createHybridModel } from '../config/inMemoryDb.js';

const ballSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    seq: {
      type: Number,
      required: true,
    },
    innings: {
      type: Number,
      required: true,
      default: 1,
    },
    over: {
      type: Number,
      required: true,
    },
    ballInOver: {
      type: Number,
      required: true,
    },
    runs: {
      type: Number,
      required: true,
      min: 0,
    },
    extraRuns: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalRuns: {
      type: Number,
      required: true,
      min: 0,
    },
    extraType: {
      type: String,
      enum: ['none', 'wide', 'noball', 'bye', 'legbye'],
      default: 'none',
    },
    isLegal: {
      type: Boolean,
      required: true,
    },
    isWicket: {
      type: Boolean,
      default: false,
    },
    dismissalType: {
      type: String,
      default: null,
    },
    batter: {
      type: String,
      required: true,
      trim: true,
    },
    bowler: {
      type: String,
      required: true,
      trim: true,
    },
    commentary: {
      type: String,
      default: '',
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    toJSON: {
      transform(_doc, ret) {
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Enforces strictly unique delivery sequence numbers per match for deterministic replay.
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });

const BallModel = mongoose.model('Ball', ballSchema);
export const Ball = createHybridModel(BallModel, 'balls', {
  defaults: () => ({
    innings: 1,
    extraRuns: 0,
    extraType: 'none',
    isWicket: false,
    dismissalType: null,
    commentary: '',
  }),
  uniqueIndexes: [['matchId', 'seq']],
});
