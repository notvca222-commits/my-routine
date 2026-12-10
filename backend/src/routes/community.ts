import { Router } from 'express';
import { TicketStatus, UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();
router.use(requireAuth);

export const ONLINE_WINDOW_MS = 3 * 60 * 1000; // Active within last 3 minutes = Online

const createTicketSchema = z.object({
  category: z.string().trim().min(1).max(60).default('แจ้งปัญหาทั่วไป'),
  subject: z.string().trim().min(2, 'กรุณาระบุหัวข้อปัญหา').max(120),
  message: z.string().trim().min(4, 'กรุณาอธิบายรายละเอียดอย่างน้อย 4 ตัวอักษร').max(1500),
});

const createSupportMessageSchema = z
  .object({
    message: z.string().trim().max(300, 'ข้อความต้องไม่เกิน 300 ตัวอักษร').optional().default(''),
    imageUrl: z
      .string()
      .max(38_000, 'รูปภาพมีขนาดใหญ่เกินกำหนด กรุณาเลือกรูปใหม่')
      .refine(
        (val) => /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val),
        'รูปแบบไฟล์รูปภาพไม่ถูกต้อง'
      )
      .nullable()
      .optional(),
  })
  .refine((data) => Boolean(data.message.trim() || data.imageUrl), {
    message: 'กรุณาพิมพ์ข้อความ หรือแนบรูปอย่างน้อย 1 อย่าง',
  });

router.post('/heartbeat', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const now = new Date();
    const onlineCutoff = new Date(now.getTime() - ONLINE_WINDOW_MS);

    await prisma.user.update({
      where: { id: user.id },
      data: { lastSeenAt: now },
    });

    const onlineCount = await prisma.user.count({
      where: {
        isActive: true,
        lastSeenAt: { gte: onlineCutoff },
      },
    });

    res.json({
      ok: true,
      onlineCount,
      serverTime: now.toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/overview', async (req, res, next) => {
  try {
    const me = req.authUser!;
    const now = new Date();
    const onlineCutoff = new Date(now.getTime() - ONLINE_WINDOW_MS);

    // Ensure current caller is marked online right away
    await prisma.user
      .update({ where: { id: me.id }, data: { lastSeenAt: now } })
      .catch(() => undefined);

    const [allUsers, adminActions, myTickets, resolvedTicketsCount, supportMessages] =
      await Promise.all([
        prisma.user.findMany({
          orderBy: [{ lastSeenAt: 'desc' }, { createdAt: 'desc' }],
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
            role: true,
            isActive: true,
            lastSeenAt: true,
            createdAt: true,
          },
        }),
        prisma.adminActionLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 30,
        }),
        prisma.supportTicket.findMany({
          where: { userId: me.id },
          orderBy: { createdAt: 'desc' },
          include: {
            repliedBy: {
              select: { displayName: true },
            },
          },
        }),
        prisma.supportTicket.count({
          where: { status: TicketStatus.RESOLVED },
        }),
        prisma.supportMessage.findMany({
          orderBy: { createdAt: 'desc' },
          take: 40,
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                avatarUrl: true,
                role: true,
              },
            },
          },
        }),
      ]);

    const members = allUsers.map((u) => {
      const isOnline = u.isActive && (u.id === me.id || u.lastSeenAt >= onlineCutoff);
      return {
        id: u.id,
        displayName: u.displayName,
        avatarUrl: u.avatarUrl,
        role: u.role,
        isActive: u.isActive,
        isOnline,
        isMe: u.id === me.id,
        lastSeenAt: u.lastSeenAt,
        createdAt: u.createdAt,
      };
    });

    const onlineUsers = members.filter((m) => m.isOnline);
    const bannedCount = members.filter((m) => !m.isActive).length;
    const activeUsersCount = members.filter((m) => m.isActive).length;

    res.json({
      stats: {
        totalUsers: members.length,
        activeUsers: activeUsersCount,
        onlineCount: onlineUsers.length,
        bannedCount,
        resolvedTicketsCount,
      },
      onlineUsers,
      members,
      adminActions: adminActions.map((a) => ({
        id: a.id,
        adminName: a.adminName,
        actionType: a.actionType,
        targetDisplayName: a.targetDisplayName,
        summary: a.summary,
        detail: a.detail,
        createdAt: a.createdAt,
      })),
      myTickets: myTickets.map((t) => ({
        id: t.id,
        category: t.category,
        subject: t.subject,
        message: t.message,
        status: t.status,
        adminReply: t.adminReply,
        repliedByName: t.repliedBy?.displayName ?? null,
        repliedAt: t.repliedAt,
        createdAt: t.createdAt,
      })),
      supportMessages: supportMessages.map((sm) => ({
        id: sm.id,
        userId: sm.userId,
        displayName: sm.user.displayName,
        avatarUrl: sm.user.avatarUrl,
        role: sm.user.role,
        message: sm.message,
        imageUrl: sm.imageUrl,
        isMine: sm.userId === me.id,
        createdAt: sm.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/tickets', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const body = createTicketSchema.parse(req.body);

    const ticket = await prisma.supportTicket.create({
      data: {
        userId: user.id,
        category: body.category,
        subject: body.subject,
        message: body.message,
        status: TicketStatus.OPEN,
      },
    });

    res.status(201).json({
      message: 'ส่งเรื่องแจ้งปัญหาถึงแอดมินเรียบร้อยแล้ว แอดมินจะตรวจสอบและตอบกลับโดยเร็วครับ',
      ticket: {
        id: ticket.id,
        category: ticket.category,
        subject: ticket.subject,
        message: ticket.message,
        status: ticket.status,
        adminReply: null,
        repliedByName: null,
        repliedAt: null,
        createdAt: ticket.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Encouragement Wall & Optional Tiny Slip/Photo Attachment
router.post('/support', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const body = createSupportMessageSchema.parse(req.body);

    const created = await prisma.supportMessage.create({
      data: {
        userId: user.id,
        message: body.message.trim(),
        imageUrl: body.imageUrl ?? null,
      },
    });

    // Keep at most 50 attached photos in DB so Supabase Free Tier 500MB stays lean forever
    if (body.imageUrl) {
      const overflowPhotos = await prisma.supportMessage.findMany({
        where: { imageUrl: { not: null } },
        orderBy: { createdAt: 'desc' },
        skip: 50,
        select: { id: true },
      });
      if (overflowPhotos.length > 0) {
        await prisma.supportMessage
          .updateMany({
            where: { id: { in: overflowPhotos.map((m) => m.id) } },
            data: { imageUrl: null },
          })
          .catch(() => undefined);
      }
    }

    res.status(201).json({
      message: 'ขอบคุณสำหรับกำลังใจครับ!',
      supportMessage: {
        id: created.id,
        userId: user.id,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        role: user.role,
        message: created.message,
        imageUrl: created.imageUrl,
        isMine: true,
        createdAt: created.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/support/:id', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const id = z.string().uuid('รหัสข้อความไม่ถูกต้อง').parse(req.params.id);
    const existing = await prisma.supportMessage.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, 'ไม่พบข้อความนี้');
    }
    if (existing.userId !== user.id && user.role !== UserRole.ADMIN) {
      throw new AppError(403, 'คุณไม่มีสิทธิ์ลบข้อความของผู้อื่น');
    }

    await prisma.supportMessage.delete({ where: { id } });
    res.json({ message: 'ลบข้อความเรียบร้อยแล้ว' });
  } catch (err) {
    next(err);
  }
});

export default router;
