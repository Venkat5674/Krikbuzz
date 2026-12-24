import mongoose from 'mongoose';
import { createHybridModel } from '../config/inMemoryDb.js';

const predictionSchema = new mongoose.Schema(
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
    innings: {
      type: Number,
      required: true,
    },
    over: {
      type: Number,
      required: true,
    },
    bucket: {
      type: String,
      enum: ['0-5', '6-10', '11+'],
      required: true,
    },
    pointsAwarded: {
      type: Number,
      default: 0,
    },
    scored: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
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

// Allows at most one prediction per user per over per innings in a match.
predictionSchema.index({ matchId: 1, userId: 1, innings: 1, over: 1 }, { unique: true });

const PredictionModel = mongoose.model('Prediction', predictionSchema);
export const Prediction = createHybridModel(PredictionModel, 'predictions', {
  defaults: () => ({
    pointsAwarded: 0,
    scored: false,
  }),
  uniqueIndexes: [['matchId', 'userId', 'innings', 'over']],
  includeIdInJson: true,
});
