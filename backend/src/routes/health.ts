import { Router } from 'express';
import { prisma } from '../config/prisma';
import { isInviteGateEnabled, isLineConfigured, isWebPushConfigured } from '../config/env';

const router = Router();

router.get('/', async (_req, res) => {
  let dbStatus: 'connected' | 'disconnected' = 'connected';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbStatus = 'disconnected';
  }

  res.json({
    status: dbStatus === 'connected' ? 'ok' : 'degraded',
    service: 'my-routine-backend',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    db: dbStatus,
    features: {
      inviteGate: isInviteGateEnabled(),
      webPush: isWebPushConfigured(),
      lineMessaging: isLineConfigured(),
    },
  });
});

export default router;
