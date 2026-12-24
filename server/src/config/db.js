import mongoose from 'mongoose';
import { env } from './env.js';
import { setInMemoryMode, isInMemoryMode, seedInMemoryDefaults } from './inMemoryDb.js';

const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_DELAY_MS = 1000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isPlaceholderMongoUri(uri) {
  const trimmed = String(uri || '').trim();
  if (!trimmed) return true;
  if (trimmed === 'placeholder' || trimmed.startsWith('your-')) return true;
  // Detect template URIs containing angle-bracket placeholders such as <cluster>, <username>, <password>.
  return /<[^>]+>/.test(trimmed);
}

function isNonRetryableMongoError(error) {
  const msg = String(error?.message || error || '');
  return (
    msg.includes('EBADNAME') ||
    msg.includes('ENOTFOUND') ||
    msg.includes('Invalid scheme') ||
    msg.includes('URI must include hostname')
  );
}

/**
 * Connects to MongoDB when configured and reachable.
 * Falls back cleanly to an in-memory store in environments without MongoDB access.
 */
export async function connectDatabase({
  maxRetries = DEFAULT_MAX_RETRIES,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
} = {}) {
  mongoose.set('strictQuery', true);
  mongoose.set('bufferCommands', false);

  const uri = env.mongodbUri.trim();
  if (!uri || isPlaceholderMongoUri(uri)) {
    setInMemoryMode(true);
    console.warn(
      uri
        ? '[db] MONGODB_URI appears to be a placeholder — using in-memory fallback store'
        : '[db] MongoDB URI not configured — using in-memory fallback store'
    );
    await seedInMemoryDefaults();
    return null;
  }

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      console.log(`[db] Connecting to MongoDB (attempt ${attempt}/${maxRetries})...`);
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 5000,
      });
      setInMemoryMode(false);
      console.log(`[db] Connected to MongoDB database: "${mongoose.connection.name}"`);
      return mongoose.connection;
    } catch (error) {
      if (isNonRetryableMongoError(error)) {
        console.warn(`[db] Unable to resolve MongoDB URI (${error.message}) — using in-memory fallback store`);
        break;
      }
      console.warn(`[db] Connection attempt ${attempt} failed: ${error.message}`);
      if (attempt < maxRetries) {
        console.log(`[db] Retrying in ${retryDelayMs}ms...`);
        await sleep(retryDelayMs);
      }
    }
  }

  setInMemoryMode(true);
  console.warn('[db] MongoDB not connected — falling back to in-memory store');
  await seedInMemoryDefaults();
  return null;
}

export async function disconnectDatabase() {
  if (!isInMemoryMode() && mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log('[db] Disconnected from MongoDB');
  }
}
