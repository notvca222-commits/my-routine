import { Router } from 'express';
import { LineAccessStatus, UserRole } from '@prisma/client';
import { z } from 'zod';
import {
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

const lineRequestSchema = z.object({
  reason: z.string().trim().max(200).optional().default(''),
});

function hasLinePermission(user: { role: UserRole; lineAccessStatus: LineAccessStatus }): boolean {
  return user.role === UserRole.ADMIN || user.lineAccessStatus === LineAccessStatus.APPROVED;
}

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

    // Invite links are single-use only (generated on-demand by Admin via POST /api/admin/invite-links)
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
        canUseLine: hasLinePermission(user),
        lineAccessStatus:
          user.role === UserRole.ADMIN ? LineAccessStatus.APPROVED : user.lineAccessStatus,
        lineAccessReason: user.lineAccessReason,
        lineAccessRequestedAt: user.lineAccessRequestedAt,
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
        code: null,
        shareUrl: null,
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

    const wantsEnableLine =
      Boolean(body.lineUserId) ||
      body.lineNotifyEnabled === true ||
      body.lineMorningDigestEnabled === true;

    if (wantsEnableLine && !hasLinePermission(user)) {
      throw new AppError(
        403,
        'แจ้งเตือนผ่าน LINE ต้องได้รับอนุมัติจากแอดมินก่อน (แนะนำให้เปิดแจ้งเตือนผ่านเบราว์เซอร์แทน ฟรีไม่จำกัด)'
      );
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

router.post('/line-access-request', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const { reason } = lineRequestSchema.parse(req.body ?? {});

    if (hasLinePermission(user)) {
      return res.json({
        status: LineAccessStatus.APPROVED,
        message: 'บัญชีของคุณได้รับสิทธิ์ใช้แจ้งเตือนผ่าน LINE เรียบร้อยแล้ว',
      });
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        lineAccessStatus: LineAccessStatus.PENDING,
        lineAccessReason: reason || 'ขอใช้แจ้งเตือนผ่าน LINE',
        lineAccessRequestedAt: new Date(),
      },
    });

    return res.json({
      status: updated.lineAccessStatus,
      message:
        'ส่งคำขออนุญาตใช้แจ้งเตือน LINE ถึงแอดมินแล้ว ระหว่างรอแนะนำเปิดแจ้งเตือนผ่าน Chrome/เบราว์เซอร์ก่อนได้เลย (ฟรีไม่จำกัด)',
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/line-link-code', async (req, res, next) => {
  try {
    const user = req.authUser!;
    if (!hasLinePermission(user)) {
      throw new AppError(
        403,
        'การเชื่อมต่อ LINE สงวนสิทธิ์เฉพาะผู้ที่แอดมินอนุมัติแล้ว กรุณากดขออนุญาตก่อน หรือใช้แจ้งเตือนผ่าน Chrome/เบราว์เซอร์ (ฟรีไม่จำกัด)'
      );
    }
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
