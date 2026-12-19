import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { disconnectPrisma } from './config/prisma.js';

const app = createApp();

const server = app.listen(env.BACKEND_PORT, () => {
  logger.info(
    { port: env.BACKEND_PORT, env: env.NODE_ENV, tz: env.APP_TIMEZONE },
    `Smart Sugar Factory Backend API listening on http://localhost:${env.BACKEND_PORT}`
  );
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Gracefully shutting down backend server...');
  server.close(async () => {
    await disconnectPrisma();
    process.exit(0);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
