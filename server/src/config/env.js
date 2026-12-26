import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from server/.env first, then fall back to repo root .env.
const candidateEnvPaths = [
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../.env'),
];

for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const resolvedJwtSecret = process.env.JWT_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const usingEphemeralJwtSecret = !process.env.JWT_SECRET?.trim();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parsePositiveInt(process.env.PORT, 3000),
  clientOrigin: process.env.CLIENT_ORIGIN || '*',
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: resolvedJwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModelFast: process.env.GEMINI_MODEL_FAST || 'gemini-3.5-flash-lite',
  geminiModelQa: process.env.GEMINI_MODEL_QA || 'gemini-3.5-flash-lite',
  simulatorIntervalMs: parsePositiveInt(process.env.SIMULATOR_INTERVAL_MS, 3000),
  redisUrl: (process.env.REDIS_URL || '').trim().replace(/^["']|["']$/g, ''),
  serverId:
    (process.env.SERVER_ID || '').trim().replace(/^["']|["']$/g, '') ||
    `krikbuzz-${process.pid}-${crypto.randomBytes(4).toString('hex')}`,
};

/**
 * Validates runtime environment variables and warns when running with ephemeral/fallback defaults.
 */
export function validateEnv({ requireMongo = true, requireJwt = true } = {}) {
  if (requireMongo && !env.mongodbUri.trim()) {
    console.warn('[env] MONGODB_URI is not set — in-memory database fallback will be used');
  }
  if (requireJwt && usingEphemeralJwtSecret) {
    console.warn('[env] JWT_SECRET is not set — using an ephemeral random secret for this process');
  }

  console.log(
    `[env] Configuration loaded (PORT=${env.port}, CLIENT_ORIGIN=${env.clientOrigin}, SIMULATOR_INTERVAL_MS=${env.simulatorIntervalMs})`
  );
}
