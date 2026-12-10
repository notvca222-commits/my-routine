import crypto from 'crypto';
import { Router } from 'express';
import {
  AccessAttemptStatus,
  AdminActionType,
  LineAccessStatus,
  TicketStatus,
  UserRole,
} from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { getSupabaseAdmin } from '../config/supabase';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import {
  getDatabaseStorageOverview,
  runDatabaseRetentionCleanup,
} from '../services/maintenanceService';
import { ONLINE_WINDOW_MS } from './community';

const router = Router();
router.use(requireAuth, requireAdmin);

const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().trim().max(200).optional().nullable(),
});

const replyTicketSchema = z.object({
  adminReply: z.string().trim().min(1, 'กรุณากรอกข้อความตอบกลับ').max(1500),
  status: z.enum(['IN_PROGRESS', 'RESOLVED']).default('RESOLVED'),
});

const accessDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT', 'BLOCK']),
});

const createInviteLinkSchema = z.object({
  label: z.string().trim().max(80).optional().default(''),
});

const lineAccessDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT', 'REVOKE']),
});

router.get('/users', async (_req, res, next) => {
  try {
    const now = new Date();
    const onlineCutoff = new Date(now.getTime() - ONLINE_WINDOW_MS);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [users, openTicketsCount] = await Promise.all([
      prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          displayName: true,
          avatarUrl: true,
          fullName: true,
          contactInfo: true,
          registerReason: true,
          role: true,
          isActive: true,
          disabledAt: true,
          disabledReason: true,
          signupIp: true,
          signupUserAgent: true,
          lastSeenAt: true,
          timezone: true,
          lineUserId: true,
          lineAccessStatus: true,
          lineAccessReason: true,
          lineAccessRequestedAt: true,
          createdAt: true,
          _count: {
            select: {
              routines: true,
              hourlySlots: true,
              dailyLogs: true,
            },
          },
        },
      }),
      prisma.supportTicket.count({
        where: { status: { in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS] } },
      }),
    ]);

    const mappedUsers = users.map((u) => {
      const isOnline = u.isActive && u.lastSeenAt >= onlineCutoff;
      return {
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        avatarUrl: u.avatarUrl,
        fullName: u.fullName,
        contactInfo: u.contactInfo,
        registerReason: u.registerReason,
        role: u.role,
        isActive: u.isActive,
        isOnline,
        lastSeenAt: u.lastSeenAt,
        disabledAt: u.disabledAt,
        disabledReason: u.disabledReason,
        signupIp: u.signupIp,
        signupUserAgent: u.signupUserAgent,
        timezone: u.timezone,
        lineLinked: Boolean(u.lineUserId),
        lineAccessStatus:
          u.role === UserRole.ADMIN ? LineAccessStatus.APPROVED : u.lineAccessStatus,
        lineAccessReason: u.lineAccessReason,
        lineAccessRequestedAt: u.lineAccessRequestedAt,
        createdAt: u.createdAt,
        counts: u._count,
      };
    });

    const stats = {
      total: mappedUsers.length,
      active: mappedUsers.filter((u) => u.isActive).length,
      online: mappedUsers.filter((u) => u.isOnline).length,
      disabled: mappedUsers.filter((u) => !u.isActive).length,
      recent7d: mappedUsers.filter((u) => u.createdAt >= sevenDaysAgo).length,
      openTickets: openTicketsCount,
      pendingLineRequests: mappedUsers.filter(
        (u) => u.role !== UserRole.ADMIN && u.lineAccessStatus === LineAccessStatus.PENDING
      ).length,
    };

    res.json({
      stats,
      users: mappedUsers,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id/status', async (req, res, next) => {
  try {
    const admin = req.authUser!;
    const id = z.string().uuid('รหัสผู้ใช้ไม่ถูกต้อง').parse(req.params.id);
    const { isActive, reason } = updateUserStatusSchema.parse(req.body);

    if (id === admin.id && !isActive) {
      throw new AppError(400, 'ไม่สามารถปิดบัญชีแอดมินของตัวคุณเองได้');
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new AppError(404, 'ไม่พบผู้ใช้ที่ต้องการจัดการ');
    }
    if (target.role === UserRole.ADMIN && !isActive) {
      throw new AppError(400, 'ไม่สามารถระงับบัญชีผู้ดูแลระบบได้');
    }

    const finalReason = isActive ? null : reason || 'ระงับบัญชีโดยผู้ดูแลระบบ';
    let purgedSummary: {
      hourlySlots: number;
      dailyLogs: number;
      routines: number;
      supportMessages: number;
      tickets: number;
    } | null = null;

    let updated;
    if (!isActive) {
      // Atomic total data wipe for banned user ONLY (other accounts remain 100% untouched)
      const [
        delHourly,
        delLogs,
        delOverrides,
        delRoutines,
        delPush,
        delNotifs,
        delSupportMsgs,
        delTickets,
        bannedUser,
      ] = await prisma.$transaction([
        prisma.hourlySlot.deleteMany({ where: { userId: id } }),
        prisma.dailyLog.deleteMany({ where: { userId: id } }),
        prisma.routineDayOverride.deleteMany({ where: { userId: id } }),
        prisma.routine.deleteMany({ where: { userId: id } }),
        prisma.pushSubscription.deleteMany({ where: { userId: id } }),
        prisma.notificationLog.deleteMany({ where: { userId: id } }),
        prisma.supportMessage.deleteMany({ where: { userId: id } }),
        prisma.supportTicket.deleteMany({ where: { userId: id } }),
        prisma.user.update({
          where: { id },
          data: {
            isActive: false,
            disabledAt: new Date(),
            disabledReason: finalReason,
            avatarUrl: null,
            lineUserId: null,
            lineLinkCode: null,
            lineLinkCodeExpiresAt: null,
            lineNotifyEnabled: false,
            lineMorningDigestEnabled: false,
            lineAccessStatus: LineAccessStatus.NONE,
            lineAccessReason: null,
            lineAccessRequestedAt: null,
          },
        }),
      ]);
      updated = bannedUser;
      purgedSummary = {
        hourlySlots: delHourly.count,
        dailyLogs: delLogs.count,
        routines: delRoutines.count,
        supportMessages: delSupportMsgs.count,
        tickets: delTickets.count + delOverrides.count + delPush.count + delNotifs.count,
      };
    } else {
      updated = await prisma.user.update({
        where: { id },
        data: {
          isActive: true,
          disabledAt: null,
          disabledReason: null,
        },
      });
    }

    // Record transparent moderation action log visible to community
    await prisma.adminActionLog.create({
      data: {
        adminId: admin.id,
        adminName: admin.displayName,
        actionType: isActive ? AdminActionType.UNBAN_USER : AdminActionType.BAN_USER,
        targetDisplayName: target.displayName,
        summary: isActive
          ? `ปลดแบนและเปิดใช้งานบัญชี "${target.displayName}" อีกครั้ง`
          : `ระงับบัญชีและล้างข้อมูลทั้งหมดของ "${target.displayName}"`,
        detail: finalReason,
      },
    });

    // Mirror ban/unban directly inside Supabase Auth
    try {
      const supabaseAdmin = getSupabaseAdmin();
      await supabaseAdmin.auth.admin.updateUserById(id, {
        ban_duration: isActive ? 'none' : '876000h',
      });
    } catch (supaErr) {
      console.warn('Supabase Auth ban mirror warning:', supaErr);
    }

    res.json({
      message: isActive
        ? `เปิดใช้งานบัญชี "${updated.displayName}" อีกครั้งแล้ว`
        : `ระงับบัญชีและลบข้อมูลทั้งหมดของ "${updated.displayName}" เรียบร้อยแล้ว`,
      purged: purgedSummary,
      user: {
        id: updated.id,
        isActive: updated.isActive,
        disabledAt: updated.disabledAt,
        disabledReason: updated.disabledReason,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Approve / Reject / Revoke LINE Notification Access (Protects 300 msg/mo free quota)
router.patch('/users/:id/line-access', async (req, res, next) => {
  try {
    const admin = req.authUser!;
    const id = z.string().uuid('รหัสผู้ใช้ไม่ถูกต้อง').parse(req.params.id);
    const { decision } = lineAccessDecisionSchema.parse(req.body ?? {});

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new AppError(404, 'ไม่พบผู้ใช้ที่ต้องการจัดการ');
    }
    if (target.role === UserRole.ADMIN) {
      throw new AppError(400, 'บัญชีแอดมินมีสิทธิ์ใช้แจ้งเตือน LINE อัตโนมัติอยู่แล้ว');
    }

    const nextStatus =
      decision === 'APPROVE'
        ? LineAccessStatus.APPROVED
        : decision === 'REJECT'
          ? LineAccessStatus.REJECTED
          : LineAccessStatus.NONE;

    const updated = await prisma.user.update({
      where: { id },
      data: {
        lineAccessStatus: nextStatus,
        ...(decision !== 'APPROVE'
          ? {
              lineNotifyEnabled: false,
              lineMorningDigestEnabled: false,
              lineLinkCode: null,
              lineLinkCodeExpiresAt: null,
            }
          : {}),
      },
    });

    await prisma.adminActionLog
      .create({
        data: {
          adminId: admin.id,
          adminName: admin.displayName,
          actionType:
            decision === 'APPROVE'
              ? AdminActionType.APPROVE_ACCESS
              : AdminActionType.SECURITY_BLOCK,
          targetDisplayName: target.displayName,
          summary:
            decision === 'APPROVE'
              ? `อนุมัติสิทธิ์แจ้งเตือนผ่าน LINE ให้ "${target.displayName}"`
              : decision === 'REJECT'
                ? `ไม่อนุมัติคำขอแจ้งเตือน LINE ของ "${target.displayName}"`
                : `ยกเลิกสิทธิ์แจ้งเตือน LINE ของ "${target.displayName}"`,
          detail: target.lineAccessReason || null,
        },
      })
      .catch(() => undefined);

    res.json({
      message:
        decision === 'APPROVE'
          ? `อนุมัติให้ "${updated.displayName}" ใช้แจ้งเตือนผ่าน LINE แล้ว`
          : decision === 'REJECT'
            ? `ปฏิเสธคำขอแจ้งเตือน LINE ของ "${updated.displayName}" แล้ว`
            : `ยกเลิกสิทธิ์แจ้งเตือน LINE ของ "${updated.displayName}" แล้ว`,
      user: {
        id: updated.id,
        lineAccessStatus: updated.lineAccessStatus,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Permanent Delete Account: Wipes 100% of user data + removes User row & Supabase Auth account (0 bytes left)
router.delete('/users/:id', async (req, res, next) => {
  try {
    const admin = req.authUser!;
    const id = z.string().uuid('รหัสผู้ใช้ไม่ถูกต้อง').parse(req.params.id);

    if (id === admin.id) {
      throw new AppError(400, 'ไม่สามารถลบบัญชีแอดมินของตัวคุณเองได้');
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new AppError(404, 'ไม่พบผู้ใช้ที่ต้องการลบ');
    }
    if (target.role === UserRole.ADMIN) {
      throw new AppError(400, 'ไม่สามารถลบบัญชีผู้ดูแลระบบได้');
    }

    // Atomic full cascade purge for this user ONLY
    await prisma.$transaction([
      prisma.hourlySlot.deleteMany({ where: { userId: id } }),
      prisma.dailyLog.deleteMany({ where: { userId: id } }),
      prisma.routineDayOverride.deleteMany({ where: { userId: id } }),
      prisma.routine.deleteMany({ where: { userId: id } }),
      prisma.pushSubscription.deleteMany({ where: { userId: id } }),
      prisma.notificationLog.deleteMany({ where: { userId: id } }),
      prisma.supportMessage.deleteMany({ where: { userId: id } }),
      prisma.supportTicket.deleteMany({ where: { userId: id } }),
      prisma.user.delete({ where: { id } }),
    ]);

    // Remove completely from Supabase Auth as well
    try {
      const supabaseAdmin = getSupabaseAdmin();
      await supabaseAdmin.auth.admin.deleteUser(id);
    } catch (supaErr) {
      console.warn('Supabase Auth permanent delete warning:', supaErr);
    }

    await prisma.adminActionLog
      .create({
        data: {
          adminId: admin.id,
          adminName: admin.displayName,
          actionType: AdminActionType.BAN_USER,
          targetDisplayName: target.displayName,
          summary: `ลบบัญชี "${target.displayName}" และล้างข้อมูลทั้งหมดถาวร`,
          detail: 'ลบข้อมูลออกจากฐานข้อมูลครบทั้งหมดแล้ว (บัญชีอื่นไม่ถูกกระทบ)',
        },
      })
      .catch(() => undefined);

    res.json({
      message: `ลบบัญชี "${target.displayName}" และล้างข้อมูลทั้งหมดออกจากฐานข้อมูลถาวรแล้ว`,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/tickets', async (_req, res, next) => {
  try {
    const onlineCutoff = new Date(Date.now() - ONLINE_WINDOW_MS);
    const tickets = await prisma.supportTicket.findMany({
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: {
        user: {
          select: {
            id: true,
            displayName: true,
            fullName: true,
            email: true,
            contactInfo: true,
            isActive: true,
            lastSeenAt: true,
          },
        },
        repliedBy: {
          select: { displayName: true },
        },
      },
    });

    const stats = {
      total: tickets.length,
      open: tickets.filter((t) => t.status === TicketStatus.OPEN).length,
      inProgress: tickets.filter((t) => t.status === TicketStatus.IN_PROGRESS).length,
      resolved: tickets.filter((t) => t.status === TicketStatus.RESOLVED).length,
    };

    res.json({
      stats,
      tickets: tickets.map((t) => ({
        id: t.id,
        category: t.category,
        subject: t.subject,
        message: t.message,
        status: t.status,
        adminReply: t.adminReply,
        repliedByName: t.repliedBy?.displayName ?? null,
        repliedAt: t.repliedAt,
        createdAt: t.createdAt,
        sender: {
          id: t.user.id,
          displayName: t.user.displayName,
          fullName: t.user.fullName,
          email: t.user.email,
          contactInfo: t.user.contactInfo,
          isActive: t.user.isActive,
          isOnline: t.user.isActive && t.user.lastSeenAt >= onlineCutoff,
        },
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/tickets/:id/reply', async (req, res, next) => {
  try {
    const admin = req.authUser!;
    const id = z.string().uuid('รหัสคำร้องไม่ถูกต้อง').parse(req.params.id);
    const body = replyTicketSchema.parse(req.body);

    const existing = await prisma.supportTicket.findUnique({
      where: { id },
      include: { user: { select: { displayName: true } } },
    });

    if (!existing) {
      throw new AppError(404, 'ไม่พบเรื่องแจ้งปัญหาที่ต้องการตอบกลับ');
    }

    const nextStatus =
      body.status === 'RESOLVED' ? TicketStatus.RESOLVED : TicketStatus.IN_PROGRESS;

    const updated = await prisma.supportTicket.update({
      where: { id },
      data: {
        adminReply: body.adminReply,
        status: nextStatus,
        repliedById: admin.id,
        repliedAt: new Date(),
      },
    });

    // Log transparent resolution/reply in AdminActionLog
    await prisma.adminActionLog.create({
      data: {
        adminId: admin.id,
        adminName: admin.displayName,
        actionType:
          nextStatus === TicketStatus.RESOLVED
            ? AdminActionType.RESOLVE_TICKET
            : AdminActionType.REPLY_TICKET,
        targetDisplayName: existing.user.displayName,
        summary:
          nextStatus === TicketStatus.RESOLVED
            ? `แก้ไขปัญหา "${existing.subject}" ของ ${existing.user.displayName} เรียบร้อยแล้ว`
            : `ตอบกลับคำร้อง "${existing.subject}" ของ ${existing.user.displayName} (กำลังดำเนินการ)`,
        detail: body.adminReply,
      },
    });

    res.json({
      message:
        nextStatus === TicketStatus.RESOLVED
          ? 'ส่งคำตอบและปิดเคสว่าแก้ไขเรียบร้อยแล้ว'
          : 'ส่งคำตอบและอัปเดตสถานะเป็นกำลังดำเนินการแล้ว',
      ticket: updated,
    });
  } catch (err) {
    next(err);
  }
});

// Create a Single-Use Invite Link (1 link = 1 signup, immediately expires after use)
router.post('/invite-links', async (req, res, next) => {
  try {
    const admin = req.authUser!;
    const { label } = createInviteLinkSchema.parse(req.body ?? {});
    const unlockToken = `inv-${crypto.randomBytes(6).toString('hex')}`;
    const displayLabel = label || 'ลิงก์เชิญใช้ครั้งเดียว';

    const created = await prisma.accessAttempt.create({
      data: {
        ipAddress: null,
        userAgent: null,
        providedCode: null,
        hitCount: 0,
        status: AccessAttemptStatus.APPROVED,
        requesterName: displayLabel,
        requestNote: 'ลิงก์เชิญใช้ครั้งเดียว (สร้างโดยแอดมิน)',
        unlockToken,
        approvedByName: admin.displayName,
        approvedAt: new Date(),
        usedAt: null,
      },
    });

    await prisma.adminActionLog
      .create({
        data: {
          adminId: admin.id,
          adminName: admin.displayName,
          actionType: AdminActionType.APPROVE_ACCESS,
          targetDisplayName: displayLabel,
          summary: `สร้างลิงก์เชิญใช้ครั้งเดียว (${displayLabel})`,
          detail: `รหัสใช้ครั้งเดียว: ${unlockToken}`,
        },
      })
      .catch(() => undefined);

    res.status(201).json({
      message: 'สร้างลิงก์เชิญแบบใช้ครั้งเดียวเรียบร้อยแล้ว',
      token: unlockToken,
      attempt: created,
    });
  } catch (err) {
    next(err);
  }
});

// Unauthorized Access Attempts History & Single-Use Invite Links
router.get('/access-attempts', async (_req, res, next) => {
  try {
    const attempts = await prisma.accessAttempt.findMany({
      orderBy: { lastSeenAt: 'desc' },
      take: 150,
    });

    const visitors = attempts.filter((a) => a.hitCount > 0);
    const inviteLinks = attempts.filter((a) => a.hitCount === 0);

    const stats = {
      totalPeople: visitors.length,
      totalHits: visitors.reduce((sum, a) => sum + a.hitCount, 0),
      blocked: visitors.filter((a) => a.status === AccessAttemptStatus.BLOCKED).length,
      pending: visitors.filter((a) => a.status === AccessAttemptStatus.PENDING).length,
      approved: visitors.filter((a) => a.status === AccessAttemptStatus.APPROVED).length,
      rejected: visitors.filter((a) => a.status === AccessAttemptStatus.REJECTED).length,
      unusedLinks: inviteLinks.filter(
        (a) => a.status === AccessAttemptStatus.APPROVED && !a.usedAt
      ).length,
      usedLinks: inviteLinks.filter((a) => Boolean(a.usedAt)).length,
    };

    res.json({ stats, attempts });
  } catch (err) {
    next(err);
  }
});

router.patch('/access-attempts/:id/decision', async (req, res, next) => {
  try {
    const admin = req.authUser!;
    const id = z.string().uuid('รหัสรายการไม่ถูกต้อง').parse(req.params.id);
    const { decision } = accessDecisionSchema.parse(req.body ?? {});

    const existing = await prisma.accessAttempt.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, 'ไม่พบประวัติการเข้าถึงนี้');
    }

    const targetLabel =
      existing.requesterName || existing.requesterEmail || existing.ipAddress || 'ผู้เยี่ยมชม';

    if (decision === 'APPROVE') {
      const unlockToken =
        existing.unlockToken && !existing.usedAt
          ? existing.unlockToken
          : `ok-${crypto.randomBytes(6).toString('hex')}`;

      const updated = await prisma.accessAttempt.update({
        where: { id },
        data: {
          status: AccessAttemptStatus.APPROVED,
          unlockToken,
          approvedByName: admin.displayName,
          approvedAt: new Date(),
          usedAt: null,
        },
      });

      await prisma.adminActionLog
        .create({
          data: {
            adminId: admin.id,
            adminName: admin.displayName,
            actionType: AdminActionType.APPROVE_ACCESS,
            targetDisplayName: targetLabel,
            summary: `ปลดล็อกสิทธิ์การเข้าสมัครให้ "${targetLabel}"`,
            detail: existing.contactInfo
              ? `ติดต่อ: ${existing.contactInfo}`
              : `IP: ${existing.ipAddress || 'ไม่ทราบ'}`,
          },
        })
        .catch(() => undefined);

      return res.json({
        message: `ปลดล็อกสิทธิ์ให้ "${targetLabel}" เรียบร้อยแล้ว (รีเฟรชหน้าเว็บเข้าได้เลย หรือส่งลิงก์ปลดล็อก 1 ครั้ง)`,
        attempt: updated,
      });
    }

    const nextStatus =
      decision === 'REJECT' ? AccessAttemptStatus.REJECTED : AccessAttemptStatus.BLOCKED;
    const updated = await prisma.accessAttempt.update({
      where: { id },
      data: {
        status: nextStatus,
        unlockToken: null,
        approvedByName: admin.displayName,
        approvedAt: new Date(),
      },
    });

    await prisma.adminActionLog
      .create({
        data: {
          adminId: admin.id,
          adminName: admin.displayName,
          actionType: AdminActionType.SECURITY_BLOCK,
          targetDisplayName: targetLabel,
          summary:
            decision === 'REJECT'
              ? `ปฏิเสธคำขอเข้าใช้งานของ "${targetLabel}"`
              : `ยกเลิกการปลดล็อกและล็อก "${targetLabel}" กลับแล้ว`,
          detail: `IP: ${existing.ipAddress || 'ไม่ทราบ'}`,
        },
      })
      .catch(() => undefined);

    return res.json({
      message:
        decision === 'REJECT'
          ? `ปฏิเสธคำขอของ "${targetLabel}" แล้ว`
          : `ล็อกการเข้าถึงของ "${targetLabel}" กลับแล้ว`,
      attempt: updated,
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/access-attempts/:id', async (req, res, next) => {
  try {
    const id = z.string().uuid('รหัสรายการไม่ถูกต้อง').parse(req.params.id);
    const existing = await prisma.accessAttempt.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, 'ไม่พบประวัติการเข้าถึงนี้');
    }

    await prisma.accessAttempt.delete({ where: { id } });
    res.json({ message: 'ลบประวัติการเข้าถึงรายการนี้แล้ว' });
  } catch (err) {
    next(err);
  }
});

// Live Supabase Free Tier 500MB Storage Monitor & 2-Year Retention Cleanup
router.get('/storage', async (_req, res, next) => {
  try {
    const storage = await getDatabaseStorageOverview();
    res.json(storage);
  } catch (err) {
    next(err);
  }
});

router.post('/cleanup', async (_req, res, next) => {
  try {
    const result = await runDatabaseRetentionCleanup(new Date());
    const storage = await getDatabaseStorageOverview();
    res.json({
      message: 'ล้างข้อมูลเก่าเกิน 2 ปี และ Log เก่าเรียบร้อยแล้ว',
      result,
      storage,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
