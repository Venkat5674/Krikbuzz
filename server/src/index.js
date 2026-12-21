import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { env, validateEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import matchesRouter from './routes/matches.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { startSimulator, stopSimulator } from './services/simulator.js';

export function createApp() {
  const app = express();

  const allowedOrigins = env.clientOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: allowedOrigins.length === 1 && allowedOrigins[0] === '*' ? '*' : allowedOrigins,
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/matches', matchesRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export async function startServer() {
  validateEnv({ requireMongo: true, requireJwt: true });
  await connectDatabase();

  const app = createApp();
  // Create an explicit HTTP server so Day 2 can attach the `ws` WebSocketServer to the same port.
  const server = http.createServer(app);

  server.listen(env.port, () => {
    console.log(`[server] Krikbuzz Live API listening on http://localhost:${env.port}`);
  });

  startSimulator();

  const shutdown = async (signal) => {
    console.log(`\n[server] Received ${signal}, shutting down gracefully...`);
    stopSimulator();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  return { app, server };
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectEntry) {
  startServer().catch((error) => {
    console.error('[server] Fatal startup error:', error.message);
    process.exit(1);
  });
}
