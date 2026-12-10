import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import {
  formatMonthPrefix,
  getDayOfWeekFromDateStr,
  getDaysInMonth,
  getLocalDateInfo,
  isValidTimezone,
  THAI_DAY_NAMES,
} from '../utils/dateTime';

const router = Router();
router.use(requireAuth);

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const hexColorRegex = /^#[0-9a-fA-F]{6}$/;

const dayQuerySchema = z.object({
  date: z.string().regex(dateRegex, 'รูปแบบวันที่ต้องเป็น YYYY-MM-DD').optional(),
  timezone: z.string().trim().optional(),
});

const overviewQuerySchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  timezone: z.string().trim().optional(),
});

const upsertSlotSchema = z.object({
  logDate: z.string().regex(dateRegex, 'รูปแบบวันที่ต้องเป็น YYYY-MM-DD'),
  timezone: z.string().trim().min(1),
  hour: z.number().int().min(0).max(23),
  activity: z.string().trim().max(240).optional().default(''),
  isDone: z.boolean().optional().default(false),
  tag: z.string().trim().max(40).nullable().optional(),
  color: z.string().regex(hexColorRegex).optional().default('#6366f1'),
  incomeAmount: z.number().min(0).max(100_000_000).optional().default(0),
  expenseAmount: z.number().min(0).max(100_000_000).optional().default(0),
  financeNote: z.string().trim().max(160).nullable().optional(),
});

function resolveTimezone(requested: string | undefined, fallback: string): string {
  const tz = requested && requested.trim() ? requested.trim() : fallback;
  if (!isValidTimezone(tz)) {
    throw new AppError(400, `Timezone ไม่ถูกต้อง: ${tz}`);
  }
  return tz;
}

function formatHourRange(hour: number): { startLabel: string; endLabel: string } {
  const startLabel = `${String(hour).padStart(2, '0')}:00`;
  const endLabel = `${String(hour + 1).padStart(2, '0')}:00`;
  return { startLabel, endLabel };
}

router.get('/day', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const parsed = dayQuerySchema.parse(req.query);
    const timezone = resolveTimezone(parsed.timezone, user.timezone);
    const localNow = getLocalDateInfo(timezone);
    const targetDate = parsed.date || localNow.dateStr;
    const dow = getDayOfWeekFromDateStr(targetDate);

    const [savedSlots, routines] = await Promise.all([
      prisma.hourlySlot.findMany({
        where: {
          userId: user.id,
          logDate: targetDate,
          timezone,
        },
        orderBy: { hour: 'asc' },
      }),
      prisma.routine.findMany({
        where: { userId: user.id, isArchived: false },
        orderBy: { startTime: 'asc' },
      }),
    ]);

    const slotByHour = new Map(savedSlots.map((s) => [s.hour, s]));
    const dayRoutines = routines.filter((r) => r.daysOfWeek.includes(dow));

    const slots = Array.from({ length: 24 }, (_, hour) => {
      const saved = slotByHour.get(hour);
      const { startLabel, endLabel } = formatHourRange(hour);
      const routineHints = dayRoutines
        .filter((r) => Number(r.startTime.split(':')[0]) === hour)
        .map((r) => ({
          id: r.id,
          title: r.title,
          startTime: r.startTime,
          endTime: r.endTime,
          color: r.color,
          category: r.category,
        }));

      return {
        hour,
        startLabel,
        endLabel,
        id: saved?.id ?? null,
        activity: saved?.activity ?? '',
        isDone: saved?.isDone ?? false,
        tag: saved?.tag ?? null,
        color: saved?.color ?? '#6366f1',
        incomeAmount: saved?.incomeAmount ?? 0,
        expenseAmount: saved?.expenseAmount ?? 0,
        financeNote: saved?.financeNote ?? null,
        updatedAt: saved?.updatedAt ?? null,
        routineHints,
      };
    });

    const filledCount = slots.filter(
      (s) => s.activity.trim().length > 0 || s.incomeAmount > 0 || s.expenseAmount > 0
    ).length;
    const doneCount = slots.filter((s) => s.isDone).length;
    const totalIncome = slots.reduce((sum, s) => sum + s.incomeAmount, 0);
    const totalExpense = slots.reduce((sum, s) => sum + s.expenseAmount, 0);

    res.json({
      date: targetDate,
      today: localNow.dateStr,
      timezone,
      currentHour: localNow.hour,
      dayOfWeek: dow,
      dayNameThai: THAI_DAY_NAMES[dow],
      isToday: targetDate === localNow.dateStr,
      isFuture: targetDate > localNow.dateStr,
      summary: {
        totalSlots: 24,
        filledCount,
        doneCount,
        totalIncome,
        totalExpense,
        netBalance: totalIncome - totalExpense,
      },
      slots,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/slot', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const body = upsertSlotSchema.parse(req.body);
    const timezone = resolveTimezone(body.timezone, user.timezone);

    const incomeVal = Math.round(body.incomeAmount * 100) / 100;
    const expenseVal = Math.round(body.expenseAmount * 100) / 100;

    // Delete row cleanly only if activity, checkbox, AND finance are all empty
    if (body.activity.length === 0 && !body.isDone && incomeVal === 0 && expenseVal === 0) {
      await prisma.hourlySlot.deleteMany({
        where: {
          userId: user.id,
          logDate: body.logDate,
          timezone,
          hour: body.hour,
        },
      });

      return res.json({
        cleared: true,
        slot: {
          hour: body.hour,
          ...formatHourRange(body.hour),
          id: null,
          activity: '',
          isDone: false,
          tag: null,
          color: '#6366f1',
          incomeAmount: 0,
          expenseAmount: 0,
          financeNote: null,
          updatedAt: null,
        },
      });
    }

    const slot = await prisma.hourlySlot.upsert({
      where: {
        userId_logDate_timezone_hour: {
          userId: user.id,
          logDate: body.logDate,
          timezone,
          hour: body.hour,
        },
      },
      update: {
        activity: body.activity,
        isDone: body.isDone,
        tag: body.tag ?? null,
        color: body.color,
        incomeAmount: incomeVal,
        expenseAmount: expenseVal,
        financeNote: body.financeNote ?? null,
      },
      create: {
        userId: user.id,
        logDate: body.logDate,
        timezone,
        hour: body.hour,
        activity: body.activity,
        isDone: body.isDone,
        tag: body.tag ?? null,
        color: body.color,
        incomeAmount: incomeVal,
        expenseAmount: expenseVal,
        financeNote: body.financeNote ?? null,
      },
    });

    return res.json({
      cleared: false,
      slot: {
        hour: slot.hour,
        ...formatHourRange(slot.hour),
        id: slot.id,
        activity: slot.activity,
        isDone: slot.isDone,
        tag: slot.tag,
        color: slot.color,
        incomeAmount: slot.incomeAmount,
        expenseAmount: slot.expenseAmount,
        financeNote: slot.financeNote,
        updatedAt: slot.updatedAt,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/overview', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const parsed = overviewQuerySchema.parse(req.query);
    const timezone = resolveTimezone(parsed.timezone, user.timezone);
    const localNow = getLocalDateInfo(timezone);

    const year = parsed.year ?? localNow.year;
    const month = parsed.month ?? localNow.month;
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;

    const [yearSlots, earliestSlot, distinctTzRows, totalAllHours] = await Promise.all([
      prisma.hourlySlot.findMany({
        where: {
          userId: user.id,
          timezone,
          logDate: { gte: yearStart, lte: yearEnd },
        },
        select: {
          logDate: true,
          activity: true,
          isDone: true,
          incomeAmount: true,
          expenseAmount: true,
        },
      }),
      prisma.hourlySlot.findFirst({
        where: { userId: user.id, timezone },
        orderBy: { logDate: 'asc' },
        select: { logDate: true },
      }),
      prisma.hourlySlot.findMany({
        where: { userId: user.id },
        distinct: ['timezone'],
        select: { timezone: true },
      }),
      prisma.hourlySlot.count({
        where: {
          userId: user.id,
          timezone,
          NOT: { activity: '' },
        },
      }),
    ]);

    const minYear = Math.min(
      localNow.year - 1,
      user.createdAt.getUTCFullYear(),
      earliestSlot ? Number(earliestSlot.logDate.slice(0, 4)) : localNow.year
    );
    const maxYear = Math.max(localNow.year, year);
    const availableYears: number[] = [];
    for (let y = minYear; y <= maxYear; y++) {
      availableYears.push(y);
    }

    const recordedTimezones = Array.from(
      new Set([timezone, user.timezone, ...distinctTzRows.map((r) => r.timezone)])
    );

    const monthMap = new Map<number, { filledHours: number; doneHours: number; daySet: Set<string> }>();
    for (let m = 1; m <= 12; m++) {
      monthMap.set(m, { filledHours: 0, doneHours: 0, daySet: new Set() });
    }

    const dayMap = new Map<string, { filledHours: number; doneHours: number }>();

    for (const row of yearSlots) {
      const hasContent =
        row.activity.trim().length > 0 || row.incomeAmount > 0 || row.expenseAmount > 0;
      if (!hasContent && !row.isDone) continue;

      const m = Number(row.logDate.slice(5, 7));
      const mEntry = monthMap.get(m);
      if (mEntry) {
        if (hasContent) mEntry.filledHours += 1;
        if (row.isDone) mEntry.doneHours += 1;
        mEntry.daySet.add(row.logDate);
      }

      const dEntry = dayMap.get(row.logDate) ?? { filledHours: 0, doneHours: 0 };
      if (hasContent) dEntry.filledHours += 1;
      if (row.isDone) dEntry.doneHours += 1;
      dayMap.set(row.logDate, dEntry);
    }

    const monthsSummary = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const entry = monthMap.get(m)!;
      return {
        month: m,
        filledHours: entry.filledHours,
        doneHours: entry.doneHours,
        activeDays: entry.daySet.size,
      };
    });

    const daysInMonth = getDaysInMonth(year, month);
    const monthPrefix = formatMonthPrefix(year, month);

    const daysSummary = Array.from({ length: daysInMonth }, (_, idx) => {
      const day = idx + 1;
      const dateStr = `${monthPrefix}-${String(day).padStart(2, '0')}`;
      const dow = getDayOfWeekFromDateStr(dateStr);
      const counts = dayMap.get(dateStr) ?? { filledHours: 0, doneHours: 0 };
      return {
        date: dateStr,
        day,
        dayOfWeek: dow,
        filledHours: counts.filledHours,
        doneHours: counts.doneHours,
        isToday: dateStr === localNow.dateStr,
        isFuture: dateStr > localNow.dateStr,
      };
    });

    const activeDaysInMonth = daysSummary.filter((d) => d.filledHours > 0 || d.doneHours > 0).length;
    const totalHoursInMonth = daysSummary.reduce((acc, d) => acc + d.filledHours, 0);
    const totalDoneInMonth = daysSummary.reduce((acc, d) => acc + d.doneHours, 0);

    res.json({
      today: localNow.dateStr,
      timezone,
      selectedYear: year,
      selectedMonth: month,
      availableYears,
      recordedTimezones,
      monthsSummary,
      daysSummary,
      stats: {
        activeDaysInMonth,
        totalHoursInMonth,
        totalDoneInMonth,
        totalHoursAllTime: totalAllHours,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
