import { createApp, setDatabaseInitPromise } from './app.ts';
import { connectDatabase, disconnectDatabase } from './config/db.ts';
import { env } from './config/env.ts';
import { seedDatabase } from './seeds/seedData.ts';
import { startOfferExpirationCron, stopOfferExpirationCron } from './services/cronService.ts';
import { ensureStorageDir } from './services/encryptionService.ts';
import { initSignatureKeys } from './services/signatureService.ts';
import { logger } from './utils/logger.ts';

async function bootstrap() {
  const app = createApp();
  const server = app.listen(env.port, '0.0.0.0', () => {
    logger.info(`Signet API server listening on http://0.0.0.0:${env.port}`, {
      env: env.nodeEnv,
    });
  });

  const initPromise = (async () => {
    await ensureStorageDir();
    await initSignatureKeys();
    await connectDatabase();
    if (process.env.AUTO_SEED !== 'false') {
      await seedDatabase({ forceReset: false, silent: false });
    }
    startOfferExpirationCron();
    logger.info('Signet services and database initialization completed');
  })();

  setDatabaseInitPromise(initPromise);

  initPromise.catch((err) => {
    logger.error('Failed during Signet background initialization', {
      error: err instanceof Error ? err.message : String(err),
    });
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    stopOfferExpirationCron();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Failed to start Signet server', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
