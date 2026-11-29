import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from './env.ts';
import { logger } from '../utils/logger.ts';

let memoryServer: MongoMemoryServer | null = null;
let usingMemoryServer = false;

export async function connectDatabase(): Promise<{ uri: string; isMemoryServer: boolean }> {
  if (mongoose.connection.readyState === 1) {
    return {
      uri: mongoose.connection.host,
      isMemoryServer: usingMemoryServer,
    };
  }

  if (env.mongodbUri) {
    try {
      await mongoose.connect(env.mongodbUri, {
        serverSelectionTimeoutMS: 4000,
      });
      usingMemoryServer = false;
      logger.info('Connected to MongoDB via MONGODB_URI');
      return { uri: env.mongodbUri, isMemoryServer: false };
    } catch (err) {
      logger.warn('Failed to connect to MONGODB_URI, falling back to mongodb-memory-server', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    logger.info('MONGODB_URI not set; starting mongodb-memory-server fallback');
  }

  memoryServer = await MongoMemoryServer.create();
  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri);
  usingMemoryServer = true;
  logger.info('Connected to mongodb-memory-server', { uri: memUri });
  return { uri: memUri, isMemoryServer: true };
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

export function isUsingMemoryServer(): boolean {
  return usingMemoryServer;
}
