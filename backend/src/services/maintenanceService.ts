import { TicketStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { shiftDateStr } from '../utils/dateTime';

const FREE_TIER_LIMIT_MB = 500;
const RETENTION_DAYS_HISTORY = 760; // Keep full 2 calendar years + buffer (~25 months)
const RETENTION_DAYS_NOTIF_LOG = 60;
const RETENTION_DAYS_ADMIN_LOG = 180;
const RETENTION_DAYS_ACCESS_ATTEMPTS = 90;
const MAX_ACCESS_ATTEMPTS_KEPT = 200; // Caps unauthorized visit logs under ~40 KB total
const MAX_SUPPORT_IMAGES_KEPT = 50; // Keeps total user encouragement photos < ~1 MB

let lastAutoCleanupMs = 0;
const AUTO_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface StorageCleanupResult {
  cutoffHistoryDate: string;
  deletedHourlySlots: number;
  deletedDailyLogs: number;
  deletedOverrides: number;
  deletedNotificationLogs: number;
  deletedAdminLogs: number;
  deletedResolvedTickets: number;
  deletedAccessAttempts: number;
  trimmedSupportImages: number;
}

export async function runDatabaseRetentionCleanup(
  now: Date = new Date()
): Promise<StorageCleanupResult> {
  const todayUtc = now.toISOString().slice(0, 10);
  const cutoffHistoryDate = shiftDateStr(todayUtc, -RETENTION_DAYS_HISTORY);
  const notifCutoff = new Date(now.getTime() - RETENTION_DAYS_NOTIF_LOG * 86400_000);
  const adminLogCutoff = new Date(now.getTime() - RETENTION_DAYS_ADMIN_LOG * 86400_000);
  const accessCutoff = new Date(now.getTime() - RETENTION_DAYS_ACCESS_ATTEMPTS * 86400_000);

  const [hourlyDel, dailyDel, overrideDel, notifDel, adminLogDel, ticketDel, oldAccessDel] =
    await Promise.all([
      prisma.hourlySlot.deleteMany({ where: { logDate: { lt: cutoffHistoryDate } } }),
      prisma.dailyLog.deleteMany({ where: { logDate: { lt: cutoffHistoryDate } } }),
      prisma.routineDayOverride.deleteMany({ where: { logDate: { lt: cutoffHistoryDate } } }),
      prisma.notificationLog.deleteMany({ where: { sentAt: { lt: notifCutoff } } }),
      prisma.adminActionLog.deleteMany({ where: { createdAt: { lt: adminLogCutoff } } }),
      prisma.supportTicket.deleteMany({
        where: { status: TicketStatus.RESOLVED, updatedAt: { lt: adminLogCutoff } },
      }),
      prisma.accessAttempt.deleteMany({
        where: { lastSeenAt: { lt: accessCutoff } },
      }),
    ]);

  // Also cap total AccessAttempt rows at latest 200 so bots can never bloat the DB
  let cappedAccessDeleted = 0;
  const overflowAttempts = await prisma.accessAttempt.findMany({
    orderBy: { lastSeenAt: 'desc' },
    skip: MAX_ACCESS_ATTEMPTS_KEPT,
    select: { id: true },
  });
  if (overflowAttempts.length > 0) {
    const delOverflow = await prisma.accessAttempt.deleteMany({
      where: { id: { in: overflowAttempts.map((a) => a.id) } },
    });
    cappedAccessDeleted = delOverflow.count;
  }

  // Keep encouragement text forever, but trim images beyond the latest 50 photo posts to protect 500MB free tier
  let trimmedSupportImages = 0;
  const oldPhotoMessages = await prisma.supportMessage.findMany({
    where: { imageUrl: { not: null } },
    orderBy: { createdAt: 'desc' },
    skip: MAX_SUPPORT_IMAGES_KEPT,
    select: { id: true },
  });

  if (oldPhotoMessages.length > 0) {
    const res = await prisma.supportMessage.updateMany({
      where: { id: { in: oldPhotoMessages.map((m) => m.id) } },
      data: { imageUrl: null },
    });
    trimmedSupportImages = res.count;
  }

  return {
    cutoffHistoryDate,
    deletedHourlySlots: hourlyDel.count,
    deletedDailyLogs: dailyDel.count,
    deletedOverrides: overrideDel.count,
    deletedNotificationLogs: notifDel.count,
    deletedAdminLogs: adminLogDel.count,
    deletedResolvedTickets: ticketDel.count,
    deletedAccessAttempts: oldAccessDel.count + cappedAccessDeleted,
    trimmedSupportImages,
  };
}

/**
 * Throttled daily auto-cleanup invoked cheaply inside the free external cron job.
 */
export async function maybeRunDailyCleanup(now: Date = new Date()): Promise<StorageCleanupResult | null> {
  if (now.getTime() - lastAutoCleanupMs < AUTO_CLEANUP_INTERVAL_MS) {
    return null;
  }
  lastAutoCleanupMs = now.getTime();
  try {
    return await runDatabaseRetentionCleanup(now);
  } catch (err) {
    console.warn('Auto retention cleanup skipped:', err);
    return null;
  }
}

export async function getDatabaseStorageOverview() {
  const [
    sizeRow,
    hourlyCount,
    dailyLogCount,
    supportCount,
    supportPhotoCount,
    notifLogCount,
    accessAttemptsCount,
  ] = await Promise.all([
    prisma
      .$queryRaw<Array<{ size_bytes: bigint }>>`SELECT pg_database_size(current_database()) AS size_bytes`
      .catch(() => [{ size_bytes: BigInt(0) }]),
    prisma.hourlySlot.count(),
    prisma.dailyLog.count(),
    prisma.supportMessage.count(),
    prisma.supportMessage.count({ where: { imageUrl: { not: null } } }),
    prisma.notificationLog.count(),
    prisma.accessAttempt.count(),
  ]);

  const bytes = Number(sizeRow[0]?.size_bytes ?? 0);
  const usedMb = Math.round((bytes / (1024 * 1024)) * 100) / 100;
  const usedPct = Math.min(100, Math.round((usedMb / FREE_TIER_LIMIT_MB) * 1000) / 10);

  return {
    usedMb,
    limitMb: FREE_TIER_LIMIT_MB,
    usedPct,
    retentionYears: 2,
    counts: {
      hourlySlots: hourlyCount,
      dailyLogs: dailyLogCount,
      supportMessages: supportCount,
      supportPhotos: supportPhotoCount,
      notificationLogs: notifLogCount,
      accessAttempts: accessAttemptsCount,
    },
  };
}
