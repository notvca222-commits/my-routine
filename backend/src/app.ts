import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { allowedOrigins } from './config/env';
import { AppError, errorHandler } from './middleware/errorHandler';
import adminRoutes from './routes/admin';
import authRoutes from './routes/auth';
import communityRoutes from './routes/community';
import cronRoutes from './routes/cron';
import financeRoutes from './routes/finance';
import healthRoutes from './routes/health';
import historyRoutes from './routes/history';
import hourlyRoutes from './routes/hourly';
import lineRoutes from './routes/line';
import logsRoutes from './routes/logs';
import profileRoutes from './routes/profile';
import pushRoutes from './routes/push';
import routinesRoutes from './routes/routines';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'no-referrer' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
          return callback(null, true);
        }
        return callback(new AppError(403, `Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-cron-secret', 'x-line-signature'],
    })
  );

  // Strict 200kb body cap prevents payload-bloat DoS while supporting compressed avatars/photos
  app.use(
    express.json({
      limit: '200kb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    })
  );

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่' },
  });

  const strictOwnerVerifyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 8,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'ลองยืนยันตัวตนถี่เกินไป กรุณารอ 15 นาที' },
  });

  const strictRegisterLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'ส่งคำขอสมัครสมาชิกถี่เกินไป กรุณารอสักครู่' },
  });

  const strictRequestAccessLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'ส่งคำขออนุญาตถี่เกินไป กรุณารอสักครู่แล้วลองใหม่' },
  });

  app.use('/api/auth/verify-owner-code', strictOwnerVerifyLimiter);
  app.use('/api/auth/register', strictRegisterLimiter);
  app.use('/api/auth/request-access', strictRequestAccessLimiter);
  app.use(
    '/api/auth',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 30,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่' },
    })
  );
  app.use('/api', apiLimiter);

  app.get('/', (_req, res) => {
    res.json({
      name: 'My Routine API',
      status: 'running',
      health: '/api/health',
    });
  });

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/community', communityRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/routines', routinesRoutes);
  app.use('/api/logs', logsRoutes);
  app.use('/api/history', historyRoutes);
  app.use('/api/hourly', hourlyRoutes);
  app.use('/api/finance', financeRoutes);
  app.use('/api/push', pushRoutes);
  app.use('/api/line', lineRoutes);
  app.use('/api/cron', cronRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'ไม่พบ API Endpoint ที่ร้องขอ' });
  });

  app.use(errorHandler);

  return app;
}
