import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import {
  allowedOrigins,
  env,
  isInviteGateEnabled,
  isLineConfigured,
  isWebPushConfigured,
} from '../config/env';
import { prisma } from '../config/prisma';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { getMonthlyLinePushCount } from '../services/lineService';
import { generateLinkCode, isValidTimezone } from '../utils/dateTime';

const router = Router();
router.use(requireAuth);

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const avatarDataUrlRegex = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(60).optional(),
  avatarUrl: z
    .string()
    .max(120_000, 'ขนาดไฟล์รูปโปรไฟล์ใหญ่เกินไป กรุณาเลือกรูปใหม่')
    .regex(avatarDataUrlRegex, 'รูปแบบรูปโปรไฟล์ไม่ถูกต้อง (รองรับ JPG, PNG, WebP)')
    .nullable()
    .optional(),
  timezone: z.string().trim().optional(),
  lineUserId: z.string().trim().max(80).nullable().optional(),
  lineNotifyEnabled: z.boolean().optional(),
  lineMorningDigestEnabled: z.boolean().optional(),
  lineDigestTime: z.string().regex(timeRegex, 'รูปแบบเวลาต้องเป็น HH:mm').optional(),
});

router.get('/', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const [pushCount, lineQuotaUsed] = await Promise.all([
      prisma.pushSubscription.count({ where: { userId: user.id } }),
      getMonthlyLinePushCount(),
    ]);

    // Restrict private invite code & share link strictly to ADMIN only
    const isAdmin = user.role === UserRole.ADMIN;
    const inviteBase = allowedOrigins[0] || '';
    const inviteLink =
      isAdmin && isInviteGateEnabled() && inviteBase
        ? `${inviteBase.replace(/\/$/, '')}/register?invite=${encodeURIComponent(env.INVITE_CODE)}`
        : null;

    res.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        fullName: user.fullName,
        contactInfo: user.contactInfo,
        role: user.role,
        isActive: user.isActive,
        timezone: user.timezone,
        lineLinked: Boolean(user.lineUserId),
        lineUserIdMasked: user.lineUserId
          ? `${user.lineUserId.slice(0, 6)}••••${user.lineUserId.slice(-4)}`
          : null,
        lineNotifyEnabled: user.lineNotifyEnabled,
        lineMorningDigestEnabled: user.lineMorningDigestEnabled,
        lineDigestTime: user.lineDigestTime,
        lineLinkCode:
          user.lineLinkCode &&
          user.lineLinkCodeExpiresAt &&
          user.lineLinkCodeExpiresAt > new Date()
            ? user.lineLinkCode
            : null,
        createdAt: user.createdAt,
      },
      notifications: {
        webPushConfigured: isWebPushConfigured(),
        pushDevicesCount: pushCount,
        lineConfigured: isLineConfigured(),
        lineBotAddFriendUrl: env.LINE_BOT_ADD_FRIEND_URL || null,
        lineQuotaUsed,
        lineQuotaLimit: env.LINE_MONTHLY_PUSH_LIMIT,
      },
      invite: {
        enabled: isInviteGateEnabled(),
        code: isAdmin && isInviteGateEnabled() ? env.INVITE_CODE : null,
        shareUrl: inviteLink,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const body = updateProfileSchema.parse(req.body);

    if (body.timezone && !isValidTimezone(body.timezone)) {
      throw new AppError(400, 'Timezone ไม่ถูกต้อง');
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(body.displayName !== undefined ? { displayName: body.displayName } : {}),
        ...(body.avatarUrl !== undefined ? { avatarUrl: body.avatarUrl } : {}),
        ...(body.timezone !== undefined ? { timezone: body.timezone } : {}),
        ...(body.lineUserId !== undefined
          ? { lineUserId: body.lineUserId ? body.lineUserId : null }
          : {}),
        ...(body.lineNotifyEnabled !== undefined
          ? { lineNotifyEnabled: body.lineNotifyEnabled }
          : {}),
        ...(body.lineMorningDigestEnabled !== undefined
          ? { lineMorningDigestEnabled: body.lineMorningDigestEnabled }
          : {}),
        ...(body.lineDigestTime !== undefined ? { lineDigestTime: body.lineDigestTime } : {}),
      },
    });

    res.json({
      message: 'บันทึกการตั้งค่าเรียบร้อยแล้ว',
      user: {
        id: updated.id,
        email: updated.email,
        displayName: updated.displayName,
        avatarUrl: updated.avatarUrl,
        timezone: updated.timezone,
        lineLinked: Boolean(updated.lineUserId),
        lineNotifyEnabled: updated.lineNotifyEnabled,
        lineMorningDigestEnabled: updated.lineMorningDigestEnabled,
        lineDigestTime: updated.lineDigestTime,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/line-link-code', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const code = generateLinkCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        lineLinkCode: code,
        lineLinkCodeExpiresAt: expiresAt,
      },
    });

    res.json({
      code,
      expiresAt: expiresAt.toISOString(),
      instruction: `เพิ่มเพื่อน LINE Official Account ของคุณ แล้วพิมพ์รหัส "${code}" ส่งเข้าไปในแชทเพื่อเชื่อมต่อบัญชีอัตโนมัติ`,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/line-link', async (req, res, next) => {
  try {
    const user = req.authUser!;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        lineUserId: null,
        lineNotifyEnabled: false,
        lineMorningDigestEnabled: false,
        lineLinkCode: null,
        lineLinkCodeExpiresAt: null,
      },
    });

    res.json({ message: 'ยกเลิกการเชื่อมต่อ LINE เรียบร้อยแล้ว' });
  } catch (err) {
    next(err);
  }
});

export default router;
