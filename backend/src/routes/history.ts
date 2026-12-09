import { Router } from 'express';
import { LogStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth } from '../middleware/auth';
import { calculateUserStats } from '../services/statsService';
import {
  formatMonthPrefix,
  getDayOfWeekFromDateStr,
  getDaysInMonth,
  getLocalDateInfo,
  THAI_DAY_NAMES,
} from '../utils/dateTime';

const router = Router();
router.use(requireAuth);

const overviewQuerySchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
});

const dayQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'รูปแบบวันที่ต้องเป็น YYYY-MM-DD'),
});

router.get('/overview', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const local = getLocalDateInfo(user.timezone);
    const parsed = overviewQuerySchema.parse(req.query);

    const year = parsed.year ?? local.year;
    const month = parsed.month ?? local.month;
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;

    const [activeRoutines, yearLogs, earliestLog, stats] = await Promise.all([
      prisma.routine.findMany({
        where: { userId: user.id, isArchived: false },
        select: { id: true, daysOfWeek: true },
      }),
      prisma.dailyLog.findMany({
        where: {
          userId: user.id,
          logDate: { gte: yearStart, lte: yearEnd },
        },
        select: { logDate: true, status: true },
      }),
      prisma.dailyLog.findFirst({
        where: { userId: user.id },
        orderBy: { logDate: 'asc' },
        select: { logDate: true },
      }),
      calculateUserStats(user.id, user.timezone),
    ]);

    // Build available years list (at least previous year + current year, plus any earlier years with data)
    const minYear = Math.min(
      local.year - 1,
      user.createdAt.getUTCFullYear(),
      earliestLog ? Number(earliestLog.logDate.slice(0, 4)) : local.year
    );
    const maxYear = Math.max(local.year, year);
    const availableYears: number[] = [];
    for (let y = minYear; y <= maxYear; y++) {
      availableYears.push(y);
    }

    // Aggregate month summaries (1..12) for the selected year
    const monthMap = new Map<
      number,
      { completedCount: number; skippedCount: number; activeDateSet: Set<string> }
    >();
    for (let m = 1; m <= 12; m++) {
      monthMap.set(m, { completedCount: 0, skippedCount: 0, activeDateSet: new Set() });
    }

    const dayLogMap = new Map<string, { completed: number; skipped: number }>();

    for (const log of yearLogs) {
      const m = Number(log.logDate.slice(5, 7));
      const mEntry = monthMap.get(m);
      if (mEntry) {
        if (log.status === LogStatus.COMPLETED) {
          mEntry.completedCount += 1;
          mEntry.activeDateSet.add(log.logDate);
        } else if (log.status === LogStatus.SKIPPED) {
          mEntry.skippedCount += 1;
        }
      }

      const dEntry = dayLogMap.get(log.logDate) ?? { completed: 0, skipped: 0 };
      if (log.status === LogStatus.COMPLETED) dEntry.completed += 1;
      if (log.status === LogStatus.SKIPPED) dEntry.skipped += 1;
      dayLogMap.set(log.logDate, dEntry);
    }

    const monthsSummary = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const entry = monthMap.get(m)!;
      return {
        month: m,
        completedCount: entry.completedCount,
        skippedCount: entry.skippedCount,
        activeDays: entry.activeDateSet.size,
      };
    });

    // Build daily summary for the selected year + month
    const daysInMonth = getDaysInMonth(year, month);
    const monthPrefix = formatMonthPrefix(year, month);

    const daysSummary = Array.from({ length: daysInMonth }, (_, idx) => {
      const day = idx + 1;
      const dateStr = `${monthPrefix}-${String(day).padStart(2, '0')}`;
      const dow = getDayOfWeekFromDateStr(dateStr);
      const counts = dayLogMap.get(dateStr) ?? { completed: 0, skipped: 0 };
      const scheduledCount = activeRoutines.filter((r) => r.daysOfWeek.includes(dow)).length;
      const effectiveExpected = Math.max(scheduledCount - counts.skipped, counts.completed);
      const completionRate =
        effectiveExpected === 0
          ? counts.completed > 0
            ? 100
            : 0
          : Math.min(100, Math.round((counts.completed / effectiveExpected) * 100));

      return {
        date: dateStr,
        day,
        dayOfWeek: dow,
        completedCount: counts.completed,
        skippedCount: counts.skipped,
        expectedCount: Math.max(scheduledCount, counts.completed + counts.skipped),
        completionRate,
        isToday: dateStr === local.dateStr,
        isFuture: dateStr > local.dateStr,
      };
    });

    const totalCompletedInMonth = daysSummary.reduce((acc, d) => acc + d.completedCount, 0);
    const activeDaysInMonth = daysSummary.filter((d) => d.completedCount > 0).length;

    res.json({
      today: local.dateStr,
      selectedYear: year,
      selectedMonth: month,
      availableYears,
      monthsSummary,
      daysSummary,
      monthTotals: {
        totalCompleted: totalCompletedInMonth,
        activeDays: activeDaysInMonth,
      },
      stats,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/day', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const local = getLocalDateInfo(user.timezone);
    const { date } = dayQuerySchema.parse(req.query);
    const dow = getDayOfWeekFromDateStr(date);

    const [logs, activeRoutines] = await Promise.all([
      prisma.dailyLog.findMany({
        where: { userId: user.id, logDate: date },
        orderBy: [{ startTimeSnapshot: 'asc' }, { completedAt: 'asc' }],
      }),
      prisma.routine.findMany({
        where: { userId: user.id, isArchived: false },
        orderBy: [{ startTime: 'asc' }, { sortOrder: 'asc' }],
      }),
    ]);

    const loggedRoutineIds = new Set(logs.filter((l) => l.routineId).map((l) => l.routineId!));

    const loggedItems = logs.map((log) => ({
      key: log.id,
      logId: log.id,
      routineId: log.routineId,
      title: log.titleSnapshot,
      category: log.categorySnapshot,
      color: log.colorSnapshot,
      icon: log.iconSnapshot,
      startTime: log.startTimeSnapshot,
      endTime: log.endTimeSnapshot,
      status: log.status as 'COMPLETED' | 'SKIPPED' | 'PENDING',
      note: log.note,
      completedAt: log.completedAt,
      isHistoricalSnapshotOnly: log.routineId === null,
      canToggle: log.routineId !== null,
    }));

    const scheduledUnlogged = activeRoutines
      .filter((r) => r.daysOfWeek.includes(dow) && !loggedRoutineIds.has(r.id))
      .map((r) => ({
        key: `routine-${r.id}`,
        logId: null as string | null,
        routineId: r.id,
        title: r.title,
        category: r.category,
        color: r.color,
        icon: r.icon,
        startTime: r.startTime,
        endTime: r.endTime,
        status: 'PENDING' as const,
        note: null as string | null,
        completedAt: null as Date | null,
        isHistoricalSnapshotOnly: false,
        canToggle: true,
      }));

    const items = [...loggedItems, ...scheduledUnlogged].sort((a, b) =>
      a.startTime.localeCompare(b.startTime)
    );

    const completedCount = items.filter((i) => i.status === 'COMPLETED').length;
    const skippedCount = items.filter((i) => i.status === 'SKIPPED').length;
    const totalCount = items.length;
    const effectiveTotal = Math.max(0, totalCount - skippedCount);
    const completionRate =
      totalCount === 0
        ? 0
        : effectiveTotal === 0
          ? 100
          : Math.round((completedCount / effectiveTotal) * 100);

    res.json({
      date,
      dayOfWeek: dow,
      dayNameThai: THAI_DAY_NAMES[dow],
      isToday: date === local.dateStr,
      isFuture: date > local.dateStr,
      summary: {
        totalCount,
        completedCount,
        skippedCount,
        pendingCount: totalCount - completedCount - skippedCount,
        completionRate,
      },
      items,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
