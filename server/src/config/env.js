import fs from 'node:fs';
import path from 'node:path';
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

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parsePositiveInt(process.env.PORT, 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModelFast: process.env.GEMINI_MODEL_FAST || 'gemini-3.5-flash-lite',
  geminiModelQa: process.env.GEMINI_MODEL_QA || 'gemini-3.5-flash-lite',
  simulatorIntervalMs: parsePositiveInt(process.env.SIMULATOR_INTERVAL_MS, 3000),
};

/**
 * Validates required runtime environment variables without ever supplying hardcoded secrets.
 */
export function validateEnv({ requireMongo = true, requireJwt = true } = {}) {
  const missing = [];

  if (requireMongo && !env.mongodbUri.trim()) {
    missing.push('MONGODB_URI');
  }
  if (requireJwt && !env.jwtSecret.trim()) {
    missing.push('JWT_SECRET');
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(', ')}. ` +
        'Copy .env.example to .env and provide valid values.'
    );
  }

  console.log(
    `[env] Configuration loaded (PORT=${env.port}, CLIENT_ORIGIN=${env.clientOrigin}, SIMULATOR_INTERVAL_MS=${env.simulatorIntervalMs})`
  );
}
