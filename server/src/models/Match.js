import mongoose from 'mongoose';
import { createHybridModel } from '../config/inMemoryDb.js';

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    teamA: {
      type: String,
      required: true,
      trim: true,
    },
    teamB: {
      type: String,
      required: true,
      trim: true,
    },
    teams: {
      type: [String],
      default: undefined,
    },
    status: {
      type: String,
      enum: ['live', 'innings_break', 'completed'],
      default: 'live',
    },
    currentInnings: {
      type: Number,
      default: 1,
    },
    currentOver: {
      type: Number,
      default: 1,
    },
    lastSeq: {
      type: Number,
      default: 0,
    },
    loopCount: {
      type: Number,
      default: 0,
    },
    inningsSummaries: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Keep teams array synchronized when teamA/teamB are supplied.
matchSchema.pre('save', function syncTeams(next) {
  if ((!this.teams || this.teams.length === 0) && this.teamA && this.teamB) {
    this.teams = [this.teamA, this.teamB];
  }
  next();
});

const MatchModel = mongoose.model('Match', matchSchema);
export const Match = createHybridModel(MatchModel, 'matches', {
  defaults: () => ({
    status: 'live',
    currentInnings: 1,
    currentOver: 1,
    lastSeq: 0,
    loopCount: 0,
    inningsSummaries: [],
  }),
  uniqueIndexes: [['matchId']],
  onBeforeSave(doc) {
    if ((!doc.teams || doc.teams.length === 0) && doc.teamA && doc.teamB) {
      doc.teams = [doc.teamA, doc.teamB];
    }
  },
});
