import { Router } from 'express';
import { z } from 'zod';
import { env, isWebPushConfigured } from '../config/env';
import { prisma } from '../config/prisma';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendWebPushToUser } from '../services/pushService';

const router = Router();

const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.push.services.mozilla.com',
  'fcm.googleapis.com',
  'android.googleapis.com',
  '.push.apple.com',
  '.notify.windows.com',
  '.push.samsungosp.com',
];

function isAllowedWebPushEndpoint(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) =>
      suffix.startsWith('.') ? host.endsWith(suffix) : host === suffix
    );
  } catch {
    return false;
  }
}

const subscribeSchema = z.object({
  endpoint: z
    .string()
    .url('Push endpoint ไม่ถูกต้อง')
    .refine(isAllowedWebPushEndpoint, 'Push endpoint ไม่ใช่ผู้ให้บริการแจ้งเตือนที่รองรับ'),
  keys: z.object({
    p256dh: z.string().min(1).max(300),
    auth: z.string().min(1).max(120),
  }),
  deviceLabel: z.string().max(100).optional(),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().url(),
});

router.get('/vapid-public-key', (_req, res) => {
  res.json({
    configured: isWebPushConfigured(),
    publicKey: env.VAPID_PUBLIC_KEY || null,
  });
});

router.post('/subscribe', requireAuth, async (req, res, next) => {
  try {
    const user = req.authUser!;
    const body = subscribeSchema.parse(req.body);

    const sub = await prisma.pushSubscription.upsert({
      where: { endpoint: body.endpoint },
      update: {
        userId: user.id,
        p256dh: body.keys.p256dh,
        auth: body.keys.auth,
        deviceLabel: body.deviceLabel || null,
        userAgent: req.headers['user-agent'] || null,
        lastUsedAt: new Date(),
      },
      create: {
        userId: user.id,
        endpoint: body.endpoint,
        p256dh: body.keys.p256dh,
        auth: body.keys.auth,
        deviceLabel: body.deviceLabel || null,
        userAgent: req.headers['user-agent'] || null,
      },
    });

    const totalDevices = await prisma.pushSubscription.count({
      where: { userId: user.id },
    });

    res.status(201).json({
      message: 'เปิดรับการแจ้งเตือนบนอุปกรณ์นี้เรียบร้อยแล้ว',
      subscriptionId: sub.id,
      totalDevices,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/subscribe', requireAuth, async (req, res, next) => {
  try {
    const user = req.authUser!;
    const { endpoint } = unsubscribeSchema.parse(req.body);

    await prisma.pushSubscription.deleteMany({
      where: { userId: user.id, endpoint },
    });

    res.json({ message: 'ปิดรับการแจ้งเตือนบนอุปกรณ์นี้แล้ว' });
  } catch (err) {
    next(err);
  }
});

router.post('/test', requireAuth, async (req, res, next) => {
  try {
    const user = req.authUser!;
    if (!isWebPushConfigured()) {
      throw new AppError(503, 'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า VAPID Keys สำหรับ Web Push');
    }

    const result = await sendWebPushToUser(user.id, {
      title: 'ทดสอบการแจ้งเตือน My Routine',
      body: `สวัสดี ${user.displayName}! อุปกรณ์นี้พร้อมรับแจ้งเตือนตารางประจำวันแล้ว`,
      url: '/today',
      tag: 'test-push',
    });

    if (result.sent === 0) {
      throw new AppError(
        400,
        result.skippedReason === 'No active subscriptions'
          ? 'ยังไม่ได้เปิดรับแจ้งเตือนบนอุปกรณ์นี้ กรุณากดปุ่ม "เปิดการแจ้งเตือน" ก่อน'
          : 'ส่งการแจ้งเตือนไม่สำเร็จ กรุณาลองปิดแล้วเปิดการแจ้งเตือนใหม่อีกครั้ง'
      );
    }

    res.json({
      message: `ส่งแจ้งเตือนทดสอบไปยัง ${result.sent} อุปกรณ์เรียบร้อยแล้ว`,
      result,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
