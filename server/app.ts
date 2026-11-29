import compression from 'compression';
import cors from 'cors';
import express from 'express';
import fs from 'fs';
import helmet from 'helmet';
import mongoose from 'mongoose';
import path from 'path';
import { isUsingMemoryServer } from './config/db.ts';
import { env } from './config/env.ts';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.ts';
import { apiLimiter } from './middleware/rateLimiter.ts';
import adminRoutes from './routes/adminRoutes.ts';
import analyticsRoutes from './routes/analyticsRoutes.ts';
import authRoutes from './routes/authRoutes.ts';
import candidateRoutes from './routes/candidateRoutes.ts';
import chatRoutes from './routes/chatRoutes.ts';
import companyRoutes from './routes/companyRoutes.ts';
import consentRoutes from './routes/consentRoutes.ts';
import hrRoutes from './routes/hrRoutes.ts';
import offerRoutes from './routes/offerRoutes.ts';
import resumeRoutes from './routes/resumeRoutes.ts';
import { getPublicKeyInfo } from './services/signatureService.ts';
import { sanitizeRequest } from './utils/sanitize.ts';

let databaseInitPromise: Promise<void> | null = null;

export function setDatabaseInitPromise(promise: Promise<void>) {
  databaseInitPromise = promise;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(compression({ threshold: 1024 }));

  const allowedOrigins = new Set(
    [
      env.clientUrl,
      env.appUrl,
      ...env.corsOrigins,
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]
      .filter(Boolean)
      .map((u) => u.replace(/\/$/, ''))
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/$/, '');
        if (
          allowedOrigins.has(normalized) ||
          normalized.endsWith('.run.app') ||
          (env.allowVercelPreviews && normalized.endsWith('.vercel.app'))
        ) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`), false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(sanitizeRequest);

  const buildHealthPayload = async () => {
    let rsaKeyId = 'sg-rsa-active';
    try {
      const keyInfo = await getPublicKeyInfo();
      rsaKeyId = keyInfo.keyId;
    } catch {
      // fallback while initializing
    }
    return {
      success: true,
      status: 'ok',
      service: 'Signet OfferTrust API',
      tagline: 'Sealed. Verified. Trusted.',
      dbConnected: mongoose.connection.readyState === 1,
      dbMode: isUsingMemoryServer() ? 'mongodb-memory-server' : 'mongodb',
      rsaKeyId,
      timestamp: new Date().toISOString(),
    };
  };

  app.get('/health', async (_req, res) => {
    res.json(await buildHealthPayload());
  });

  // Await background database connection before dispatching data-bound /api routes
  app.use('/api', async (req, _res, next) => {
    if (req.path === '/health') return next();
    if (mongoose.connection.readyState !== 1 && databaseInitPromise) {
      try {
        await databaseInitPromise;
      } catch (err) {
        return next(err);
      }
    }
    next();
  });

  app.use('/api', apiLimiter);

  app.get('/api/health', async (_req, res) => {
    res.json(await buildHealthPayload());
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/candidate', candidateRoutes);
  app.use('/api/hr', hrRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/companies', companyRoutes);
  app.use('/api/offers', offerRoutes);
  app.use('/api/consent', consentRoutes);
  app.use('/api/chat', chatRoutes);
  app.use('/api/resume', resumeRoutes);
  app.use('/api', adminRoutes);

  if (env.isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get(/^(?!\/(?:api|health)).*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
