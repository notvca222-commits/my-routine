import { Router } from 'express';
import {
  LineAccessStatus,
  LogStatus,
  NotificationChannel,
  NotificationStatus,
  NotificationType,
  UserRole,
} from '@prisma/client';
import { env, isLineConfigured } from '../config/env';
import { prisma } from '../config/prisma';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import {
  buildTodaySummaryFlex,
  getMonthlyLinePushCount,
  sendLinePushMessage,
  sendLineReplyMessage,
  verifyLineSignature,
} from '../services/lineService';
import { getLocalDateInfo, THAI_DAY_NAMES } from '../utils/dateTime';

const router = Router();

router.post('/test', requireAuth, async (req, res, next) => {
  try {
    const user = req.authUser!;
    if (user.role !== UserRole.ADMIN && user.lineAccessStatus !== LineAccessStatus.APPROVED) {
      throw new AppError(403, 'บัญชีของคุณยังไม่ได้รับอนุมัติสิทธิ์ใช้แจ้งเตือนผ่าน LINE');
    }
    if (!isLineConfigured()) {
      throw new AppError(503, 'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า LINE Messaging API');
    }
    if (!user.lineUserId) {
      throw new AppError(400, 'กรุณาเชื่อมต่อบัญชี LINE ก่อนส่งข้อความทดสอบ');
    }

    const used = await getMonthlyLinePushCount();
    if (used >= env.LINE_MONTHLY_PUSH_LIMIT) {
      throw new AppError(429, `โควตา LINE Push ฟรีประจำเดือน (${env.LINE_MONTHLY_PUSH_LIMIT} ข้อความ) เต็มแล้ว`);
    }

    const result = await sendLinePushMessage(user.lineUserId, [
      {
        type: 'text',
        text: `✅ ทดสอบแจ้งเตือน My Routine สำเร็จ!\nสวัสดีคุณ ${user.displayName} คุณสามารถพิมพ์ "วันนี้" ในแชทนี้เพื่อดูและติ๊กตารางได้ฟรีไม่อั้นครับ`,
      },
    ]);

    if (!result.ok) {
      throw new AppError(502, result.error || 'ส่งข้อความ LINE ไม่สำเร็จ');
    }

    const local = getLocalDateInfo(user.timezone);
    await prisma.notificationLog.create({
      data: {
        userId: user.id,
        logDate: local.dateStr,
        channel: NotificationChannel.LINE,
        type: NotificationType.TEST,
        reminderKey: `test:${user.id}:${Date.now()}:LINE`,
        status: NotificationStatus.SENT,
      },
    });

    res.json({
      message: 'ส่งข้อความทดสอบเข้า LINE เรียบร้อยแล้ว',
      lineQuotaUsed: used + 1,
      lineQuotaLimit: env.LINE_MONTHLY_PUSH_LIMIT,
    });
  } catch (err) {
    next(err);
  }
});

interface LineWebhookEvent {
  type: string;
  replyToken?: string;
  source?: {
    type?: string;
    userId?: string;
  };
  message?: {
    type?: string;
    text?: string;
  };
  postback?: {
    data?: string;
  };
}

// LINE Messaging API Webhook (Fail-closed when unconfigured + strict HMAC-SHA256 verification)
router.post('/webhook', async (req, res) => {
  if (!isLineConfigured()) {
    return res.status(503).json({ error: 'LINE Messaging API ยังไม่ได้ตั้งค่าบนเซิร์ฟเวอร์' });
  }

  const signature = req.headers['x-line-signature'] as string | undefined;
  const rawBody = req.rawBody;

  if (!rawBody || !verifyLineSignature(rawBody, signature)) {
    return res.status(401).json({ error: 'Invalid LINE signature' });
  }

  const events: LineWebhookEvent[] = Array.isArray(req.body?.events) ? req.body.events : [];

  for (const event of events) {
    try {
      const replyToken = event.replyToken;
      const lineUserId = event.source?.userId;
      if (!replyToken || !lineUserId) continue;

      // 1. Handle Postback button ("ติ๊กเสร็จแล้ว" inside Flex Message)
      if (event.type === 'postback' && event.postback?.data) {
        const params = new URLSearchParams(event.postback.data);
        const action = params.get('action');
        const routineId = params.get('routineId');
        const logDate = params.get('date');

        if (action === 'complete' && routineId && logDate) {
          const user = await prisma.user.findUnique({ where: { lineUserId } });
          if (!user || !user.isActive) {
            await sendLineReplyMessage(replyToken, [
              { type: 'text', text: 'ยังไม่พบการเชื่อมต่อบัญชี กรุณาสร้างรหัสเชื่อม LINE ในเว็บ My Routine ก่อนครับ' },
            ]);
            continue;
          }

          const routine = await prisma.routine.findFirst({
            where: { id: routineId, userId: user.id },
          });

          if (!routine) {
            await sendLineReplyMessage(replyToken, [
              { type: 'text', text: 'ไม่พบกิจกรรมนี้ในระบบแล้วครับ' },
            ]);
            continue;
          }

          const existing = await prisma.dailyLog.findFirst({
            where: { userId: user.id, routineId: routine.id, logDate },
          });

          if (!existing) {
            await prisma.dailyLog.create({
              data: {
                userId: user.id,
                routineId: routine.id,
                logDate,
                status: LogStatus.COMPLETED,
                titleSnapshot: routine.title,
                categorySnapshot: routine.category,
                colorSnapshot: routine.color,
                iconSnapshot: routine.icon,
                startTimeSnapshot: routine.startTime,
                endTimeSnapshot: routine.endTime,
              },
            });
          } else if (existing.status !== LogStatus.COMPLETED) {
            await prisma.dailyLog.update({
              where: { id: existing.id },
              data: { status: LogStatus.COMPLETED, completedAt: new Date() },
            });
          }

          const local = getLocalDateInfo(user.timezone);
          const todayRoutines = await prisma.routine.findMany({
            where: { userId: user.id, isArchived: false },
          });
          const scheduledCount = todayRoutines.filter((r) =>
            r.daysOfWeek.includes(local.dayOfWeek)
          ).length;
          const completedCount = await prisma.dailyLog.count({
            where: { userId: user.id, logDate, status: LogStatus.COMPLETED },
          });

          await sendLineReplyMessage(replyToken, [
            {
              type: 'text',
              text: `🎉 เยี่ยมมาก! บันทึก "${routine.title}" เสร็จเรียบร้อยแล้ว (${completedCount}/${scheduledCount} รายการ)`,
            },
          ]);
        }
        continue;
      }

      // 2. Handle Text Messages (Account linking "MR-XXXXXX" or "วันนี้")
      if (event.type === 'message' && event.message?.type === 'text' && event.message.text) {
        const text = event.message.text.trim();
        const upper = text.toUpperCase();

        if (/^MR-[A-Z0-9]{6}$/.test(upper)) {
          const matchedUser = await prisma.user.findUnique({
            where: { lineLinkCode: upper },
          });

          if (
            !matchedUser ||
            !matchedUser.isActive ||
            (matchedUser.role !== UserRole.ADMIN &&
              matchedUser.lineAccessStatus !== LineAccessStatus.APPROVED) ||
            !matchedUser.lineLinkCodeExpiresAt ||
            matchedUser.lineLinkCodeExpiresAt < new Date()
          ) {
            await sendLineReplyMessage(replyToken, [
              {
                type: 'text',
                text: '❌ รหัสเชื่อมต่อไม่ถูกต้องหรือหมดอายุแล้ว กรุณากดสร้างรหัสใหม่ในหน้าตั้งค่าของ My Routine ครับ',
              },
            ]);
            continue;
          }

          // Detach any old link on another user for this LINE ID
          await prisma.user.updateMany({
            where: { lineUserId, NOT: { id: matchedUser.id } },
            data: { lineUserId: null, lineNotifyEnabled: false },
          });

          await prisma.user.update({
            where: { id: matchedUser.id },
            data: {
              lineUserId,
              lineNotifyEnabled: true,
              lineLinkCode: null,
              lineLinkCodeExpiresAt: null,
            },
          });

          await sendLineReplyMessage(replyToken, [
            {
              type: 'text',
              text: `✅ เชื่อมต่อบัญชี My Routine ของคุณ ${matchedUser.displayName} สำเร็จแล้ว!\n\nลองพิมพ์ "วันนี้" เพื่อดูตารางและกดติ๊กได้ฟรีไม่อั้นเลยครับ`,
            },
          ]);
          continue;
        }

        if (['วันนี้', 'ตาราง', 'เช็ก', 'today'].includes(text.toLowerCase())) {
          const user = await prisma.user.findUnique({ where: { lineUserId } });
          if (!user || !user.isActive) {
            await sendLineReplyMessage(replyToken, [
              {
                type: 'text',
                text: 'ยังไม่ได้เชื่อมต่อบัญชีครับ เข้าไปที่หน้า "จัดการ" ในเว็บ My Routine แล้วกดสร้างรหัสเชื่อมต่อส่งมาในแชทนี้ได้เลย',
              },
            ]);
            continue;
          }

          const local = getLocalDateInfo(user.timezone);
          const [routines, logs] = await Promise.all([
            prisma.routine.findMany({
              where: { userId: user.id, isArchived: false },
              orderBy: { startTime: 'asc' },
            }),
            prisma.dailyLog.findMany({
              where: { userId: user.id, logDate: local.dateStr },
            }),
          ]);

          const logMap = new Map(logs.filter((l) => l.routineId).map((l) => [l.routineId!, l.status]));
          const todayItems = routines
            .filter((r) => r.daysOfWeek.includes(local.dayOfWeek))
            .map((r) => ({
              id: r.id,
              title: r.title,
              startTime: r.startTime,
              endTime: r.endTime,
              status: (logMap.get(r.id) ?? 'PENDING') as 'COMPLETED' | 'SKIPPED' | 'PENDING',
            }));

          const flex = buildTodaySummaryFlex({
            dateLabel: `วัน${THAI_DAY_NAMES[local.dayOfWeek]}ที่ ${local.day}`,
            logDate: local.dateStr,
            items: todayItems,
          });

          await sendLineReplyMessage(replyToken, [flex]);
          continue;
        }
      }
    } catch (err) {
      console.error('LINE webhook event handling error:', err);
    }
  }

  return res.status(200).json({ ok: true });
});

export default router;
