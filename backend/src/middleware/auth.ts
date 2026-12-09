import { NextFunction, Request, Response } from 'express';
import { User, UserRole } from '@prisma/client';
import { isAdminEmail } from '../config/env';
import { prisma } from '../config/prisma';
import { getSupabaseAuthClient } from '../config/supabase';
import { AppError } from './errorHandler';

declare global {
  namespace Express {
    interface Request {
      authUser?: User;
      rawBody?: Buffer;
    }
  }
}

const lastSeenWriteCache = new Map<string, number>();
const HEARTBEAT_THROTTLE_MS = 45_000;

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'กรุณาเข้าสู่ระบบก่อนใช้งาน');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError(401, 'ไม่พบ Token สำหรับยืนยันตัวตน');
    }

    const supabase = getSupabaseAuthClient();
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      throw new AppError(401, 'เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่');
    }

    const supaUser = data.user;
    const email = (supaUser.email ?? `${supaUser.id}@local.user`).toLowerCase();
    const metaName =
      typeof supaUser.user_metadata?.displayName === 'string' &&
      supaUser.user_metadata.displayName.trim()
        ? supaUser.user_metadata.displayName.trim()
        : email.split('@')[0];

    const shouldBeAdmin = isAdminEmail(email);

    let user = await prisma.user.findUnique({ where: { id: supaUser.id } });
    if (!user) {
      const existingCount = await prisma.user.count();
      user = await prisma.user.create({
        data: {
          id: supaUser.id,
          email,
          displayName: metaName,
          fullName:
            typeof supaUser.user_metadata?.fullName === 'string'
              ? supaUser.user_metadata.fullName
              : null,
          contactInfo:
            typeof supaUser.user_metadata?.contactInfo === 'string'
              ? supaUser.user_metadata.contactInfo
              : null,
          registerReason:
            typeof supaUser.user_metadata?.registerReason === 'string'
              ? supaUser.user_metadata.registerReason
              : null,
          role: shouldBeAdmin || existingCount === 0 ? UserRole.ADMIN : UserRole.USER,
          timezone: 'Asia/Bangkok',
        },
      });
    } else if (shouldBeAdmin && user.role !== UserRole.ADMIN) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { role: UserRole.ADMIN },
      });
    }

    if (!user.isActive) {
      throw new AppError(
        403,
        user.disabledReason
          ? `บัญชีของคุณถูกปิดการใช้งาน: ${user.disabledReason}`
          : 'บัญชีของคุณถูกปิดการใช้งานโดยผู้ดูแลระบบ'
      );
    }

    req.authUser = user;

    // Lightweight free-tier online presence tracking (throttled to 1 DB write per 45s per user)
    const nowMs = Date.now();
    const prevWrite = lastSeenWriteCache.get(user.id) ?? 0;
    if (nowMs - prevWrite >= HEARTBEAT_THROTTLE_MS) {
      lastSeenWriteCache.set(user.id, nowMs);
      prisma.user
        .update({ where: { id: user.id }, data: { lastSeenAt: new Date(nowMs) } })
        .catch(() => undefined);
    }

    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.authUser || req.authUser.role !== UserRole.ADMIN) {
    return next(new AppError(403, 'หน้านี้สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น'));
  }
  return next();
}
