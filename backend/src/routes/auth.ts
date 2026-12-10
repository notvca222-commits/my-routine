import crypto from 'crypto';
import { Router } from 'express';
import { AccessAttemptStatus, AdminActionType, UserRole } from '@prisma/client';
import { z } from 'zod';
import { env, isAdminEmail, isInviteGateEnabled } from '../config/env';
import { prisma } from '../config/prisma';
import { getSupabaseAdmin } from '../config/supabase';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { isValidTimezone, safeTimingCompare } from '../utils/dateTime';

const router = Router();

const checkInviteSchema = z.object({
  inviteCode: z.string().optional().default(''),
});

const requestAccessSchema = z.object({
  requesterName: z.string().trim().min(1, 'กรุณาระบุชื่อของคุณ').max(80),
  contactInfo: z.string().trim().min(1, 'กรุณาระบุช่องทางติดต่อ (LINE หรือเบอร์โทร)').max(100),
  requesterEmail: z
    .string()
    .trim()
    .email('รูปแบบอีเมลไม่ถูกต้อง')
    .or(z.literal(''))
    .optional()
    .default(''),
  requestNote: z.string().trim().max(250).optional().default(''),
});

const checkOwnerVerifySchema = z.object({
  email: z.string().trim().email(),
});

const verifyOwnerCodeSchema = z.object({
  code: z.string().trim().min(4, 'กรุณากรอกรหัสยืนยันตัวตน'),
});

const registerSchema = z.object({
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง'),
  password: z.string().min(6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'),
  displayName: z.string().trim().min(1, 'กรุณาระบุชื่อเล่น / ชื่อที่แสดง').max(60),
  fullName: z.string().trim().min(1, 'กรุณากรอกชื่อ-นามสกุล').max(100),
  contactInfo: z.string().trim().min(1, 'กรุณากรอกช่องทางติดต่อ (LINE ID หรือเบอร์โทร)').max(100),
  registerReason: z.string().trim().max(200).optional().default(''),
  inviteCode: z.string().optional().default(''),
  timezone: z
    .string()
    .refine((tz) => isValidTimezone(tz), 'โซนเวลาไม่ถูกต้อง')
    .optional()
    .default('Asia/Bangkok'),
});

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function getClientIp(req: { headers: Record<string, unknown>; ip?: string }): string | null {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') return forwarded.split(',')[0].trim();
  return req.ip || null;
}

function extractInviteCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('://') || trimmed.includes('invite=')) {
      const normalized = trimmed.includes('://')
        ? trimmed
        : `https://local.invalid/${trimmed.replace(/^\/+/, '')}`;
      const url = new URL(normalized);
      const fromParam = url.searchParams.get('invite');
      if (fromParam) return fromParam.trim();
    }
  } catch {
    // fallback to raw match below
  }
  const match = trimmed.match(/[?&]invite=([^&\s#]+)/i);
  if (match && match[1]) {
    return decodeURIComponent(match[1]).trim();
  }
  return trimmed;
}

function getUserAgent(req: { headers: Record<string, unknown> }): string | null {
  const ua = req.headers['user-agent'];
  return typeof ua === 'string' ? ua.slice(0, 240) : null;
}

async function recordUnauthorizedAttempt(params: {
  ipAddress: string | null;
  userAgent: string | null;
  providedCode: string;
}) {
  try {
    const safeCode = params.providedCode ? params.providedCode.slice(0, 60) : null;
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    if (params.ipAddress) {
      const existing = await prisma.accessAttempt.findFirst({
        where: {
          ipAddress: params.ipAddress,
          status: {
            in: [
              AccessAttemptStatus.BLOCKED,
              AccessAttemptStatus.PENDING,
              AccessAttemptStatus.REJECTED,
            ],
          },
          lastSeenAt: { gte: oneDayAgo },
        },
        orderBy: { lastSeenAt: 'desc' },
      });

      if (existing) {
        return await prisma.accessAttempt.update({
          where: { id: existing.id },
          data: {
            hitCount: { increment: 1 },
            lastSeenAt: new Date(),
            userAgent: params.userAgent || existing.userAgent,
            ...(safeCode ? { providedCode: safeCode } : {}),
          },
        });
      }
    }

    return await prisma.accessAttempt.create({
      data: {
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        providedCode: safeCode,
        hitCount: 1,
        status: AccessAttemptStatus.BLOCKED,
      },
    });
  } catch {
    return null;
  }
}

router.post('/check-invite', async (req, res, next) => {
  try {
    const { inviteCode } = checkInviteSchema.parse(req.body ?? {});
    const required = isInviteGateEnabled();
    const extracted = extractInviteCode(inviteCode);
    const ipAddress = getClientIp(req);
    const userAgent = getUserAgent(req);

    // 1. Invite gate disabled globally
    if (!required) {
      return res.json({
        inviteRequired: false,
        valid: true,
        unlockType: 'open',
      });
    }

    // 2. Single-use token created by Admin (inv-... or ok-...)
    if (extracted && (extracted.startsWith('inv-') || extracted.startsWith('ok-'))) {
      const tokenRecord = await prisma.accessAttempt
        .findUnique({ where: { unlockToken: extracted } })
        .catch(() => null);

      if (tokenRecord && tokenRecord.status === AccessAttemptStatus.APPROVED) {
        if (!tokenRecord.usedAt) {
          return res.json({
            inviteRequired: true,
            valid: true,
            unlockType: extracted.startsWith('inv-') ? 'single_use_invite' : 'approved_token',
            unlockCode: tokenRecord.unlockToken,
            requesterName: tokenRecord.hitCount > 0 ? tokenRecord.requesterName : null,
            requesterEmail: tokenRecord.requesterEmail,
          });
        }

        // Token was already used once -> record attempt and inform visitor clearly
        const recordedUsed = await recordUnauthorizedAttempt({
          ipAddress,
          userAgent,
          providedCode: `${extracted} (ใช้แล้ว)`,
        });
        return res.json({
          inviteRequired: true,
          valid: false,
          usedAlready: true,
          requestStatus: recordedUsed?.status ?? AccessAttemptStatus.BLOCKED,
        });
      }
    }

    // 3. Auto-unlock if Admin approved this visitor's IP and it hasn't been used yet
    if (ipAddress) {
      const approvedByIp = await prisma.accessAttempt
        .findFirst({
          where: {
            ipAddress,
            status: AccessAttemptStatus.APPROVED,
            usedAt: null,
          },
          orderBy: { approvedAt: 'desc' },
        })
        .catch(() => null);

      if (approvedByIp && approvedByIp.unlockToken) {
        return res.json({
          inviteRequired: true,
          valid: true,
          unlockType: 'approved_ip',
          unlockCode: approvedByIp.unlockToken,
          requesterName: approvedByIp.requesterName,
          requesterEmail: approvedByIp.requesterEmail,
        });
      }
    }

    // 4. Unauthorized access attempt — record/increment for Admin audit panel
    const recorded = await recordUnauthorizedAttempt({
      ipAddress,
      userAgent,
      providedCode: extracted,
    });

    return res.json({
      inviteRequired: true,
      valid: false,
      usedAlready: false,
      requestStatus: recorded?.status ?? AccessAttemptStatus.BLOCKED,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/request-access', async (req, res, next) => {
  try {
    const body = requestAccessSchema.parse(req.body ?? {});
    const ipAddress = getClientIp(req);
    const userAgent = getUserAgent(req);
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    if (ipAddress) {
      const alreadyApproved = await prisma.accessAttempt.findFirst({
        where: {
          ipAddress,
          status: AccessAttemptStatus.APPROVED,
          usedAt: null,
        },
        orderBy: { approvedAt: 'desc' },
      });

      if (alreadyApproved && alreadyApproved.unlockToken) {
        return res.json({
          ok: true,
          status: AccessAttemptStatus.APPROVED,
          unlockCode: alreadyApproved.unlockToken,
          message: 'แอดมินปลดล็อกสิทธิ์ให้คุณแล้ว สามารถสมัครสมาชิกได้ทันที',
        });
      }

      const existing = await prisma.accessAttempt.findFirst({
        where: {
          ipAddress,
          status: {
            in: [
              AccessAttemptStatus.BLOCKED,
              AccessAttemptStatus.PENDING,
              AccessAttemptStatus.REJECTED,
            ],
          },
          lastSeenAt: { gte: oneDayAgo },
        },
        orderBy: { lastSeenAt: 'desc' },
      });

      if (existing?.status === AccessAttemptStatus.REJECTED) {
        throw new AppError(403, 'คำขอเข้าใช้งานของคุณไม่ได้รับการอนุมัติจากเจ้าของเว็บ');
      }

      if (existing) {
        await prisma.accessAttempt.update({
          where: { id: existing.id },
          data: {
            status: AccessAttemptStatus.PENDING,
            requesterName: body.requesterName,
            contactInfo: body.contactInfo,
            requesterEmail: body.requesterEmail ? body.requesterEmail.toLowerCase() : null,
            requestNote: body.requestNote || null,
            userAgent: userAgent || existing.userAgent,
            lastSeenAt: new Date(),
          },
        });

        return res.status(200).json({
          ok: true,
          status: AccessAttemptStatus.PENDING,
          message: 'ส่งคำขออนุญาตถึงเจ้าของเว็บเรียบร้อยแล้ว รอแอดมินปลดล็อกได้เลยครับ',
        });
      }
    }

    await prisma.accessAttempt.create({
      data: {
        ipAddress,
        userAgent,
        status: AccessAttemptStatus.PENDING,
        requesterName: body.requesterName,
        contactInfo: body.contactInfo,
        requesterEmail: body.requesterEmail ? body.requesterEmail.toLowerCase() : null,
        requestNote: body.requestNote || null,
        hitCount: 1,
      },
    });

    return res.status(201).json({
      ok: true,
      status: AccessAttemptStatus.PENDING,
      message: 'ส่งคำขออนุญาตถึงเจ้าของเว็บเรียบร้อยแล้ว รอแอดมินปลดล็อกได้เลยครับ',
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/check-owner-verify', (req, res, next) => {
  try {
    const { email } = checkOwnerVerifySchema.parse(req.body ?? {});
    const normalized = email.toLowerCase();
    const isOwner = isAdminEmail(normalized);
    const hasPin = env.ADMIN_VERIFY_CODE.trim().length > 0;

    res.json({
      requireVerifyCode: isOwner && hasPin,
      isOwnerEmail: isOwner,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/verify-owner-code', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const user = req.authUser!;
    const { code } = verifyOwnerCodeSchema.parse(req.body ?? {});

    if (!env.ADMIN_VERIFY_CODE.trim()) {
      return res.json({ verified: true });
    }

    const ok = safeTimingCompare(code.trim(), env.ADMIN_VERIFY_CODE.trim());
    if (!ok) {
      await prisma.adminActionLog
        .create({
          data: {
            adminName: 'ระบบความปลอดภัย',
            actionType: AdminActionType.SECURITY_BLOCK,
            targetDisplayName: user.displayName,
            summary: `บล็อกความพยายามยืนยันตัวตนบัญชีเจ้าของ (${user.email}) — รหัสยืนยันไม่ถูกต้อง`,
            detail: `IP: ${getClientIp(req) || 'unknown'}`,
          },
        })
        .catch(() => undefined);

      throw new AppError(403, 'รหัสยืนยันตัวตนเจ้าของระบบไม่ถูกต้อง ระบบไม่อนุญาตให้เข้าใช้งาน');
    }

    return res.json({ verified: true, message: 'ยืนยันตัวตนเจ้าของระบบสำเร็จ!' });
  } catch (err) {
    return next(err);
  }
});

router.post('/register', async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const normalizedEmail = body.email.toLowerCase();
    const signupIp = getClientIp(req);

    let claimedAttemptId: string | null = null;

    if (isInviteGateEnabled()) {
      const provided = extractInviteCode(body.inviteCode);
      let approvedAttempt = null;

      if (provided && (provided.startsWith('inv-') || provided.startsWith('ok-'))) {
        approvedAttempt = await prisma.accessAttempt.findUnique({
          where: { unlockToken: provided },
        });
      } else if (signupIp) {
        approvedAttempt = await prisma.accessAttempt.findFirst({
          where: {
            ipAddress: signupIp,
            status: AccessAttemptStatus.APPROVED,
            usedAt: null,
          },
          orderBy: { approvedAt: 'desc' },
        });
      }

      if (
        !approvedAttempt ||
        approvedAttempt.status !== AccessAttemptStatus.APPROVED ||
        approvedAttempt.usedAt
      ) {
        const alreadyUsed = Boolean(approvedAttempt?.usedAt);
        await recordUnauthorizedAttempt({
          ipAddress: signupIp,
          userAgent: getUserAgent(req),
          providedCode: alreadyUsed ? `${provided} (ใช้แล้ว)` : provided,
        });
        throw new AppError(
          403,
          alreadyUsed
            ? 'ลิงก์เชิญนี้ถูกใช้งานไปแล้ว (ใช้ได้เพียง 1 ครั้ง) กรุณากดขออนุญาตจากแอดมิน'
            : 'ลิงก์เชิญไม่ถูกต้องหรือยังไม่ได้รับอนุญาต กรุณาขอลิงก์ใหม่หรือกดขออนุญาตจากแอดมิน'
        );
      }

      // Atomically claim the single-use invite token BEFORE creating user (prevents double-use race!)
      const claim = await prisma.accessAttempt.updateMany({
        where: {
          id: approvedAttempt.id,
          status: AccessAttemptStatus.APPROVED,
          usedAt: null,
        },
        data: {
          usedAt: new Date(),
          requesterEmail: normalizedEmail,
        },
      });

      if (claim.count !== 1) {
        throw new AppError(
          403,
          'ลิงก์เชิญนี้ถูกใช้งานไปแล้ว (ใช้ได้เพียง 1 ครั้ง) กรุณากดขออนุญาตจากแอดมิน'
        );
      }

      claimedAttemptId = approvedAttempt.id;
    }

    const releaseClaimIfNeeded = async () => {
      if (!claimedAttemptId) return;
      await prisma.accessAttempt
        .update({
          where: { id: claimedAttemptId },
          data: { usedAt: null },
        })
        .catch(() => undefined);
    };

    // Security Guard 1: Public registration is strictly for regular USER accounts only.
    // Admin accounts MUST be pre-provisioned ahead of time on the server via `npm run seed:owner`.
    if (isAdminEmail(normalizedEmail)) {
      await releaseClaimIfNeeded();
      await prisma.adminActionLog
        .create({
          data: {
            adminName: 'ระบบความปลอดภัย',
            actionType: AdminActionType.SECURITY_BLOCK,
            targetDisplayName: body.displayName,
            summary: `บล็อกความพยายามสมัครสมาชิกผ่านหน้าเว็บด้วยอีเมลแอดมิน (${normalizedEmail})`,
            detail: `IP: ${signupIp || 'unknown'} • ชื่อที่กรอก: ${body.fullName}`,
          },
        })
        .catch(() => undefined);

      throw new AppError(
        403,
        'อีเมลนี้ถูกสงวนสิทธิ์สำหรับผู้ดูแลระบบ (แอดมินต้องสร้างล่วงหน้าจากฝั่งเซิร์ฟเวอร์ ไม่สามารถสมัครผ่านหน้าเว็บได้)'
      );
    }

    // Security Guard 2: Block anyone else trying to register using the Owner's reserved password hash
    if (env.OWNER_PASSWORD_HASH.trim() && !isAdminEmail(normalizedEmail)) {
      const candidateHash = sha256Hex(body.password);
      if (safeTimingCompare(candidateHash, env.OWNER_PASSWORD_HASH.trim().toLowerCase())) {
        await releaseClaimIfNeeded();
        await prisma.adminActionLog
          .create({
            data: {
              adminName: 'ระบบความปลอดภัย',
              actionType: AdminActionType.SECURITY_BLOCK,
              targetDisplayName: body.displayName,
              summary: `บล็อกการสมัครจาก ${normalizedEmail} เนื่องจากพยายามใช้รหัสผ่านที่สงวนสิทธิ์ของเจ้าของระบบ`,
              detail: `IP: ${signupIp || 'unknown'} • ชื่อที่กรอก: ${body.fullName}`,
            },
          })
          .catch(() => undefined);

        throw new AppError(
          403,
          'รหัสผ่านนี้ถูกสงวนสิทธิ์และป้องกันโดยเจ้าของระบบ กรุณาตั้งรหัสผ่านอื่นเพื่อสมัครใช้งาน'
        );
      }
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password: body.password,
      email_confirm: true,
      user_metadata: {
        displayName: body.displayName,
        fullName: body.fullName,
        contactInfo: body.contactInfo,
        registerReason: body.registerReason,
      },
    });

    if (error || !data.user) {
      await releaseClaimIfNeeded();
      const message = error?.message?.toLowerCase() ?? '';
      if (message.includes('already') || message.includes('registered') || message.includes('exists')) {
        throw new AppError(409, 'อีเมลนี้ถูกสมัครใช้งานไปแล้ว กรุณาเข้าสู่ระบบ');
      }
      throw new AppError(400, error?.message || 'ไม่สามารถสร้างบัญชีผู้ใช้ได้');
    }

    // Public signup always assigns USER role (Admin accounts are created exclusively on the server via seed:owner)
    const assignedRole = UserRole.USER;

    const signupUserAgent = req.headers['user-agent']?.slice(0, 240) || null;

    const user = await prisma.user.upsert({
      where: { id: data.user.id },
      update: {
        email: normalizedEmail,
        displayName: body.displayName,
        fullName: body.fullName,
        contactInfo: body.contactInfo,
        registerReason: body.registerReason || null,
        timezone: body.timezone || 'Asia/Bangkok',
      },
      create: {
        id: data.user.id,
        email: normalizedEmail,
        displayName: body.displayName,
        fullName: body.fullName,
        contactInfo: body.contactInfo,
        registerReason: body.registerReason || null,
        role: assignedRole,
        isActive: true,
        signupIp,
        signupUserAgent,
        timezone: body.timezone || 'Asia/Bangkok',
      },
    });

    res.status(201).json({
      message: 'สมัครสมาชิกสำเร็จ',
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        fullName: user.fullName,
        role: user.role,
        timezone: user.timezone,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
