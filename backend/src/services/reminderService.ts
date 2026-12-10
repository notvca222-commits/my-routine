import {
  LineAccessStatus,
  NotificationChannel,
  NotificationStatus,
  NotificationType,
  UserRole,
} from '@prisma/client';
import { env, isLineConfigured } from '../config/env';
import { prisma } from '../config/prisma';
import { getLocalDateInfo, THAI_DAY_NAMES, timeToMinutes } from '../utils/dateTime';
import {
  buildRoutineReminderFlex,
  buildTodaySummaryFlex,
  getMonthlyLinePushCount,
  sendLinePushMessage,
} from './lineService';
import { sendWebPushToUser } from './pushService';

export interface CronRunReport {
  checkedAtUtc: string;
  usersChecked: number;
  routinesEvaluated: number;
  webPushSent: number;
  linePushSent: number;
  lineQuotaUsed: number;
  lineQuotaLimit: number;
  skippedDueToDedupe: number;
  skippedAlreadyCompleted: number;
}

const CRON_WINDOW_MINUTES = 6;

function isWithinTriggerWindow(nowMinutes: number, targetMinutes: number): boolean {
  const normalizedTarget = ((targetMinutes % 1440) + 1440) % 1440;
  let diff = nowMinutes - normalizedTarget;
  if (diff < -720) diff += 1440;
  return diff >= 0 && diff <= CRON_WINDOW_MINUTES;
}

async function hasNotificationBeenSent(reminderKey: string): Promise<boolean> {
  const existing = await prisma.notificationLog.findUnique({
    where: { reminderKey },
    select: { id: true },
  });
  return Boolean(existing);
}

async function recordNotification(params: {
  userId: string;
  routineId?: string;
  logDate: string;
  channel: NotificationChannel;
  type: NotificationType;
  reminderKey: string;
  status: NotificationStatus;
  errorDetail?: string;
}) {
  await prisma.notificationLog
    .create({
      data: {
        userId: params.userId,
        routineId: params.routineId,
        logDate: params.logDate,
        channel: params.channel,
        type: params.type,
        reminderKey: params.reminderKey,
        status: params.status,
        errorDetail: params.errorDetail,
      },
    })
    .catch(() => undefined);
}

export async function runReminderCheck(now = new Date()): Promise<CronRunReport> {
  const users = await prisma.user.findMany({
    where: { isActive: true },
    include: {
      routines: {
        where: { isArchived: false },
        orderBy: { startTime: 'asc' },
      },
      pushSubscriptions: {
        select: { id: true },
      },
    },
  });

  let lineQuotaUsed = await getMonthlyLinePushCount();
  const lineSafeCap = Math.max(0, env.LINE_MONTHLY_PUSH_LIMIT - 2);
  const lineEnabledGlobally = isLineConfigured();

  let routinesEvaluated = 0;
  let webPushSent = 0;
  let linePushSent = 0;
  let skippedDueToDedupe = 0;
  let skippedAlreadyCompleted = 0;

  for (const user of users) {
    const local = getLocalDateInfo(user.timezone, now);
    const todayRoutines = user.routines.filter((r) => r.daysOfWeek.includes(local.dayOfWeek));

    const [todayLogs, todayOverrides] = await Promise.all([
      prisma.dailyLog.findMany({
        where: { userId: user.id, logDate: local.dateStr },
        select: { routineId: true, status: true },
      }),
      prisma.routineDayOverride.findMany({
        where: { userId: user.id, logDate: local.dateStr },
      }),
    ]);

    const logStatusByRoutine = new Map<string, string>();
    for (const log of todayLogs) {
      if (log.routineId) logStatusByRoutine.set(log.routineId, log.status);
    }

    const overrideByRoutine = new Map(todayOverrides.map((o) => [o.routineId, o]));

    const canUseLine =
      user.role === UserRole.ADMIN || user.lineAccessStatus === LineAccessStatus.APPROVED;

    // 1. Optional LINE Morning Digest (Admin or Admin-approved users only!)
    if (
      lineEnabledGlobally &&
      canUseLine &&
      user.lineUserId &&
      user.lineMorningDigestEnabled &&
      todayRoutines.length > 0 &&
      lineQuotaUsed < lineSafeCap
    ) {
      const digestTarget = timeToMinutes(user.lineDigestTime);
      if (isWithinTriggerWindow(local.totalMinutes, digestTarget)) {
        const digestKey = `digest:${user.id}:${local.dateStr}:LINE`;
        if (!(await hasNotificationBeenSent(digestKey))) {
          const digestItems = todayRoutines
            .filter((r) => !overrideByRoutine.get(r.id)?.isCancelled)
            .map((r) => {
              const ov = overrideByRoutine.get(r.id);
              return {
                id: r.id,
                title: ov?.overrideTitle || r.title,
                startTime: ov?.overrideStartTime || r.startTime,
                endTime: ov?.overrideEndTime || r.endTime,
                status:
                  (logStatusByRoutine.get(r.id) as 'COMPLETED' | 'SKIPPED' | undefined) ??
                  ('PENDING' as const),
              };
            });

          const flex = buildTodaySummaryFlex({
            dateLabel: `วัน${THAI_DAY_NAMES[local.dayOfWeek]}ที่ ${local.day}`,
            logDate: local.dateStr,
            items: digestItems,
          });
          const res = await sendLinePushMessage(user.lineUserId, [flex]);
          if (res.ok) {
            linePushSent += 1;
            lineQuotaUsed += 1;
          }
          await recordNotification({
            userId: user.id,
            logDate: local.dateStr,
            channel: NotificationChannel.LINE,
            type: NotificationType.MORNING_DIGEST,
            reminderKey: digestKey,
            status: res.ok ? NotificationStatus.SENT : NotificationStatus.FAILED,
            errorDetail: res.error,
          });
        } else {
          skippedDueToDedupe += 1;
        }
      }
    }

    // 2. Per-routine Pre-Reminders (with Per-Day Override Fallback!) & Follow-Up Nudges
    for (const routine of todayRoutines) {
      const ov = overrideByRoutine.get(routine.id);
      if (ov?.isCancelled) continue;

      const effectiveNotifyEnabled =
        ov?.overrideNotifyEnabled !== undefined && ov.overrideNotifyEnabled !== null
          ? ov.overrideNotifyEnabled
          : routine.notifyEnabled;

      if (!effectiveNotifyEnabled) continue;
      routinesEvaluated += 1;

      if (logStatusByRoutine.has(routine.id)) {
        skippedAlreadyCompleted += 1;
        continue;
      }

      const effectiveTitle = ov?.overrideTitle || routine.title;
      const effectiveStartTime = ov?.overrideStartTime || routine.startTime;
      const effectiveEndTime = ov?.overrideEndTime || routine.endTime;
      const effectiveLineNotify =
        ov?.overrideLineNotifyEnabled !== undefined && ov.overrideLineNotifyEnabled !== null
          ? ov.overrideLineNotifyEnabled
          : routine.lineNotifyEnabled;

      const startMinutes = timeToMinutes(effectiveStartTime);

      // Exact Priority: Today's Custom Notify Time -> Shifted Today's Start Time -> Standard Default Notify Time -> Standard Start - Before
      const preTarget = ov?.overrideNotifyTime
        ? timeToMinutes(ov.overrideNotifyTime)
        : ov?.overrideStartTime
          ? startMinutes - routine.notifyBeforeMinutes
          : routine.defaultNotifyTime
            ? timeToMinutes(routine.defaultNotifyTime)
            : startMinutes - routine.notifyBeforeMinutes;

      const triggers: Array<{ type: NotificationType; isFollowUp: boolean }> = [];

      if (isWithinTriggerWindow(local.totalMinutes, preTarget)) {
        triggers.push({ type: NotificationType.PRE_REMINDER, isFollowUp: false });
      }

      if (routine.followUpEnabled) {
        const followUpTarget = startMinutes + routine.followUpAfterMinutes;
        if (isWithinTriggerWindow(local.totalMinutes, followUpTarget)) {
          triggers.push({ type: NotificationType.FOLLOW_UP, isFollowUp: true });
        }
      }

      for (const trigger of triggers) {
        // 2a. Web Push (Unlimited Free)
        if (user.pushSubscriptions.length > 0) {
          const webKey = `${routine.id}:${local.dateStr}:${trigger.type}:WEB_PUSH`;
          if (await hasNotificationBeenSent(webKey)) {
            skippedDueToDedupe += 1;
          } else {
            const cueSuffix = routine.cueText ? ` • ${routine.cueText}` : '';
            const title = trigger.isFollowUp
              ? `เตือนซ้ำ: ${effectiveTitle}`
              : `ถึงเวลาแจ้งเตือน: ${effectiveTitle}`;
            const body = trigger.isFollowUp
              ? `เลยเวลา ${effectiveStartTime} น. แล้วยังไม่ได้ติ๊ก อย่าลืมทำนะ!${cueSuffix}`
              : `${effectiveStartTime} – ${effectiveEndTime} น. (${routine.category})${cueSuffix}`;

            const pushRes = await sendWebPushToUser(user.id, {
              title,
              body,
              url: '/today',
              tag: `routine-${routine.id}-${trigger.type}`,
              routineId: routine.id,
              logDate: local.dateStr,
            });

            if (pushRes.sent > 0) {
              webPushSent += pushRes.sent;
              await recordNotification({
                userId: user.id,
                routineId: routine.id,
                logDate: local.dateStr,
                channel: NotificationChannel.WEB_PUSH,
                type: trigger.type,
                reminderKey: webKey,
                status: NotificationStatus.SENT,
              });
            }
          }
        }

        // 2b. LINE Push (Strictly Admin or Admin-approved users + monthly free quota cap)
        if (
          lineEnabledGlobally &&
          canUseLine &&
          user.lineUserId &&
          user.lineNotifyEnabled &&
          effectiveLineNotify &&
          lineQuotaUsed < lineSafeCap
        ) {
          const lineKey = `${routine.id}:${local.dateStr}:${trigger.type}:LINE`;
          if (await hasNotificationBeenSent(lineKey)) {
            skippedDueToDedupe += 1;
          } else {
            const flex = buildRoutineReminderFlex({
              routineId: routine.id,
              title: effectiveTitle,
              startTime: effectiveStartTime,
              endTime: effectiveEndTime,
              category: routine.category,
              color: routine.color,
              cueText: routine.cueText,
              logDate: local.dateStr,
              isFollowUp: trigger.isFollowUp,
            });
            const res = await sendLinePushMessage(user.lineUserId, [flex]);
            if (res.ok) {
              linePushSent += 1;
              lineQuotaUsed += 1;
            }
            await recordNotification({
              userId: user.id,
              routineId: routine.id,
              logDate: local.dateStr,
              channel: NotificationChannel.LINE,
              type: trigger.type,
              reminderKey: lineKey,
              status: res.ok ? NotificationStatus.SENT : NotificationStatus.FAILED,
              errorDetail: res.error,
            });
          }
        }
      }
    }
  }

  return {
    checkedAtUtc: now.toISOString(),
    usersChecked: users.length,
    routinesEvaluated,
    webPushSent,
    linePushSent,
    lineQuotaUsed,
    lineQuotaLimit: env.LINE_MONTHLY_PUSH_LIMIT,
    skippedDueToDedupe,
    skippedAlreadyCompleted,
  };
}
