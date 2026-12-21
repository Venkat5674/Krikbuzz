import mongoose from 'mongoose';
import { env } from './env.js';

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_DELAY_MS = 2000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Connects to MongoDB with retry logging so startup failures are transparent.
 */
export async function connectDatabase({
  maxRetries = DEFAULT_MAX_RETRIES,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
} = {}) {
  if (!env.mongodbUri.trim()) {
    throw new Error('MONGODB_URI is not configured. Add it to your .env file before booting.');
  }

  mongoose.set('strictQuery', true);

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      console.log(`[db] Connecting to MongoDB (attempt ${attempt}/${maxRetries})...`);
      await mongoose.connect(env.mongodbUri, {
        serverSelectionTimeoutMS: 5000,
      });
      console.log(`[db] Connected to MongoDB database: "${mongoose.connection.name}"`);
      return mongoose.connection;
    } catch (error) {
      console.error(`[db] Connection attempt ${attempt} failed: ${error.message}`);
      if (attempt === maxRetries) {
        throw error;
      }
      console.log(`[db] Retrying in ${retryDelayMs}ms...`);
      await sleep(retryDelayMs);
    }
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log('[db] Disconnected from MongoDB');
  }
}
