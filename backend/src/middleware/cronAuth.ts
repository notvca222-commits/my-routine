import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { safeTimingCompare } from '../utils/dateTime';
import { AppError } from './errorHandler';

export function requireCronSecret(req: Request, _res: Response, next: NextFunction) {
  if (!env.CRON_SECRET) {
    return next(new AppError(500, 'CRON_SECRET is not configured on the server'));
  }

  const headerSecret = req.headers['x-cron-secret'];
  const authHeader = req.headers.authorization;

  let provided = '';
  if (typeof headerSecret === 'string') {
    provided = headerSecret.trim();
  } else if (authHeader && authHeader.startsWith('Bearer ')) {
    provided = authHeader.slice(7).trim();
  }

  if (!provided || !safeTimingCompare(provided, env.CRON_SECRET)) {
    return next(new AppError(401, 'Unauthorized cron request'));
  }

  return next();
}
