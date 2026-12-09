import { LogStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { getDayOfWeekFromDateStr, getLocalDateInfo, shiftDateStr } from '../utils/dateTime';

export interface UserStats {
  currentStreak: number;
  bestStreak: number;
  consistency7d: number;
  consistency30d: number;
  totalCompletedAllTime: number;
}

export async function calculateUserStats(userId: string, timezone: string): Promise<UserStats> {
  const localNow = getLocalDateInfo(timezone);
  const startDate90 = shiftDateStr(localNow.dateStr, -89);

  const [activeRoutines, logs90, totalCompletedAllTime] = await Promise.all([
    prisma.routine.findMany({
      where: { userId, isArchived: false },
      select: { id: true, daysOfWeek: true },
    }),
    prisma.dailyLog.findMany({
      where: {
        userId,
        logDate: { gte: startDate90, lte: localNow.dateStr },
      },
      select: { logDate: true, status: true },
    }),
    prisma.dailyLog.count({
      where: { userId, status: LogStatus.COMPLETED },
    }),
  ]);

  const logsByDate = new Map<string, { completed: number; skipped: number }>();
  for (const log of logs90) {
    const entry = logsByDate.get(log.logDate) ?? { completed: 0, skipped: 0 };
    if (log.status === LogStatus.COMPLETED) entry.completed += 1;
    if (log.status === LogStatus.SKIPPED) entry.skipped += 1;
    logsByDate.set(log.logDate, entry);
  }

  const expectedForDay = (dow: number) =>
    activeRoutines.filter((r) => r.daysOfWeek.includes(dow)).length;

  // Consistency over 7d and 30d (Skipped items do not penalize the denominator — research-backed grace!)
  const calcWindowConsistency = (days: number): number => {
    let totalCompleted = 0;
    let totalEffectiveExpected = 0;

    for (let i = 0; i < days; i++) {
      const dStr = shiftDateStr(localNow.dateStr, -i);
      const dow = getDayOfWeekFromDateStr(dStr);
      const counts = logsByDate.get(dStr) ?? { completed: 0, skipped: 0 };
      const scheduled = expectedForDay(dow);
      const effectiveExpected = Math.max(scheduled - counts.skipped, counts.completed);
      totalCompleted += counts.completed;
      totalEffectiveExpected += effectiveExpected;
    }

    if (totalEffectiveExpected === 0) return 0;
    return Math.min(100, Math.round((totalCompleted / totalEffectiveExpected) * 100));
  };

  // Forgiving streak: counts consecutive days with >= 1 completed (or all scheduled skipped/rest day)
  // If today hasn't had a completion yet, check starting from yesterday so streak isn't prematurely 0 at 8 AM
  let currentStreak = 0;
  let startedFrom = 0;
  const todayCounts = logsByDate.get(localNow.dateStr);
  if (!todayCounts || (todayCounts.completed === 0 && todayCounts.skipped === 0)) {
    startedFrom = 1;
  }

  for (let i = startedFrom; i < 90; i++) {
    const dStr = shiftDateStr(localNow.dateStr, -i);
    const dow = getDayOfWeekFromDateStr(dStr);
    const scheduled = expectedForDay(dow);
    const counts = logsByDate.get(dStr) ?? { completed: 0, skipped: 0 };

    if (counts.completed > 0) {
      currentStreak += 1;
    } else if (scheduled === 0 || counts.skipped > 0) {
      // Rest day or explicitly skipped day preserves streak (does not add, does not break)
      continue;
    } else {
      break;
    }
  }

  // Best streak within last 90 days
  let bestStreak = currentStreak;
  let running = 0;
  for (let i = 89; i >= 0; i--) {
    const dStr = shiftDateStr(localNow.dateStr, -i);
    const dow = getDayOfWeekFromDateStr(dStr);
    const scheduled = expectedForDay(dow);
    const counts = logsByDate.get(dStr) ?? { completed: 0, skipped: 0 };

    if (counts.completed > 0) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (scheduled === 0 || counts.skipped > 0) {
      continue;
    } else {
      running = 0;
    }
  }

  return {
    currentStreak,
    bestStreak,
    consistency7d: calcWindowConsistency(7),
    consistency30d: calcWindowConsistency(30),
    totalCompletedAllTime,
  };
}
