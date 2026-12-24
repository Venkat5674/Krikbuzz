import mongoose from 'mongoose';
import { createHybridModel } from '../config/inMemoryDb.js';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['fan', 'admin'],
      default: 'fan',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      },
    },
  }
);

const UserModel = mongoose.model('User', userSchema);
export const User = createHybridModel(UserModel, 'users', {
  defaults: () => ({ role: 'fan' }),
  hiddenFields: ['passwordHash'],
  uniqueIndexes: [['email']],
  includeIdInJson: true,
});
