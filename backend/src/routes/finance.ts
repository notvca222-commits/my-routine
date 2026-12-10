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
  shiftDateStr,
  THAI_DAY_NAMES,
} from '../utils/dateTime';

const router = Router();
router.use(requireAuth);

const tzQuerySchema = z.object({
  timezone: z.string().trim().optional(),
});

const twoYearQuerySchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  timezone: z.string().trim().optional(),
});

const dayQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'รูปแบบวันที่ต้องเป็น YYYY-MM-DD'),
  timezone: z.string().trim().optional(),
});

function resolveTimezone(requested: string | undefined, fallback: string): string {
  const tz = requested && requested.trim() ? requested.trim() : fallback;
  if (!isValidTimezone(tz)) {
    throw new AppError(400, `Timezone ไม่ถูกต้อง: ${tz}`);
  }
  return tz;
}

function formatHourRange(hour: number) {
  return {
    startLabel: `${String(hour).padStart(2, '0')}:00`,
    endLabel: `${String(hour + 1).padStart(2, '0')}:00`,
  };
}

// View 1: Last 7 Days Income & Expense Chart + Daily Items
router.get('/7days', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const parsed = tzQuerySchema.parse(req.query);
    const timezone = resolveTimezone(parsed.timezone, user.timezone);
    const localNow = getLocalDateInfo(timezone);

    const startDate = shiftDateStr(localNow.dateStr, -6);
    const endDate = localNow.dateStr;

    const slots = await prisma.hourlySlot.findMany({
      where: {
        userId: user.id,
        timezone,
        logDate: { gte: startDate, lte: endDate },
        OR: [{ incomeAmount: { gt: 0 } }, { expenseAmount: { gt: 0 } }],
      },
      orderBy: [{ logDate: 'asc' }, { hour: 'asc' }],
    });

    const days = Array.from({ length: 7 }, (_, idx) => {
      const dateStr = shiftDateStr(startDate, idx);
      const day = Number(dateStr.slice(8, 10));
      const dow = getDayOfWeekFromDateStr(dateStr);
      const daySlots = slots.filter((s) => s.logDate === dateStr);
      const income = daySlots.reduce((sum, s) => sum + s.incomeAmount, 0);
      const expense = daySlots.reduce((sum, s) => sum + s.expenseAmount, 0);

      return {
        date: dateStr,
        day,
        dayOfWeek: dow,
        dayNameThai: THAI_DAY_NAMES[dow],
        isToday: dateStr === localNow.dateStr,
        income,
        expense,
        net: income - expense,
        entryCount: daySlots.length,
        entries: daySlots.map((s) => ({
          id: s.id,
          hour: s.hour,
          ...formatHourRange(s.hour),
          activity: s.activity,
          financeNote: s.financeNote,
          incomeAmount: s.incomeAmount,
          expenseAmount: s.expenseAmount,
          tag: s.tag,
          color: s.color,
        })),
      };
    });

    const totalIncome = days.reduce((s, d) => s + d.income, 0);
    const totalExpense = days.reduce((s, d) => s + d.expense, 0);

    res.json({
      today: localNow.dateStr,
      timezone,
      startDate,
      endDate,
      totals: {
        income: totalIncome,
        expense: totalExpense,
        net: totalIncome - totalExpense,
      },
      days,
    });
  } catch (err) {
    next(err);
  }
});

// View 2: 2-Year Income & Expense History (Charts + Big Year/Month/Day Filters)
router.get('/2years', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const parsed = twoYearQuerySchema.parse(req.query);
    const timezone = resolveTimezone(parsed.timezone, user.timezone);
    const localNow = getLocalDateInfo(timezone);

    const currentYear = localNow.year;
    const prevYear = currentYear - 1;
    const selectedYear = parsed.year ?? currentYear;
    const selectedMonth = parsed.month ?? localNow.month;

    const minRangeYear = Math.min(prevYear, selectedYear);
    const maxRangeYear = Math.max(currentYear, selectedYear);

    const slots = await prisma.hourlySlot.findMany({
      where: {
        userId: user.id,
        timezone,
        logDate: { gte: `${minRangeYear}-01-01`, lte: `${maxRangeYear}-12-31` },
        OR: [{ incomeAmount: { gt: 0 } }, { expenseAmount: { gt: 0 } }],
      },
      select: {
        logDate: true,
        incomeAmount: true,
        expenseAmount: true,
      },
    });

    // 24-month series across the 2-year window [prevYear .. currentYear]
    const twoYearMonths: Array<{
      year: number;
      month: number;
      key: string;
      income: number;
      expense: number;
      net: number;
      activeDays: number;
    }> = [];

    for (const yr of [prevYear, currentYear]) {
      for (let m = 1; m <= 12; m++) {
        const prefix = formatMonthPrefix(yr, m);
        const rows = slots.filter((s) => s.logDate.startsWith(prefix));
        const income = rows.reduce((sum, r) => sum + r.incomeAmount, 0);
        const expense = rows.reduce((sum, r) => sum + r.expenseAmount, 0);
        twoYearMonths.push({
          year: yr,
          month: m,
          key: prefix,
          income,
          expense,
          net: income - expense,
          activeDays: new Set(rows.map((r) => r.logDate)).size,
        });
      }
    }

    // 12-month breakdown for the currently selected year
    const monthsSummary = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const prefix = formatMonthPrefix(selectedYear, m);
      const rows = slots.filter((s) => s.logDate.startsWith(prefix));
      const income = rows.reduce((sum, r) => sum + r.incomeAmount, 0);
      const expense = rows.reduce((sum, r) => sum + r.expenseAmount, 0);
      return {
        month: m,
        income,
        expense,
        net: income - expense,
        activeDays: new Set(rows.map((r) => r.logDate)).size,
      };
    });

    // Day-by-day summary (1..31) for selectedYear + selectedMonth
    const daysInMonth = getDaysInMonth(selectedYear, selectedMonth);
    const monthPrefix = formatMonthPrefix(selectedYear, selectedMonth);
    const daysSummary = Array.from({ length: daysInMonth }, (_, idx) => {
      const day = idx + 1;
      const dateStr = `${monthPrefix}-${String(day).padStart(2, '0')}`;
      const dow = getDayOfWeekFromDateStr(dateStr);
      const rows = slots.filter((s) => s.logDate === dateStr);
      const income = rows.reduce((sum, r) => sum + r.incomeAmount, 0);
      const expense = rows.reduce((sum, r) => sum + r.expenseAmount, 0);
      return {
        date: dateStr,
        day,
        dayOfWeek: dow,
        income,
        expense,
        net: income - expense,
        entryCount: rows.length,
        isToday: dateStr === localNow.dateStr,
        isFuture: dateStr > localNow.dateStr,
      };
    });

    const totals2YearsIncome = twoYearMonths.reduce((s, m) => s + m.income, 0);
    const totals2YearsExpense = twoYearMonths.reduce((s, m) => s + m.expense, 0);
    const totalsYearIncome = monthsSummary.reduce((s, m) => s + m.income, 0);
    const totalsYearExpense = monthsSummary.reduce((s, m) => s + m.expense, 0);

    res.json({
      today: localNow.dateStr,
      timezone,
      selectedYear,
      selectedMonth,
      availableYears: [prevYear, currentYear],
      totals2Years: {
        income: totals2YearsIncome,
        expense: totals2YearsExpense,
        net: totals2YearsIncome - totals2YearsExpense,
      },
      totalsSelectedYear: {
        income: totalsYearIncome,
        expense: totalsYearExpense,
        net: totalsYearIncome - totalsYearExpense,
      },
      twoYearMonths,
      monthsSummary,
      daysSummary,
    });
  } catch (err) {
    next(err);
  }
});

// Single Day Detailed Hourly Finance Entries
router.get('/day', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const parsed = dayQuerySchema.parse(req.query);
    const timezone = resolveTimezone(parsed.timezone, user.timezone);
    const localNow = getLocalDateInfo(timezone);
    const dow = getDayOfWeekFromDateStr(parsed.date);

    const slots = await prisma.hourlySlot.findMany({
      where: {
        userId: user.id,
        timezone,
        logDate: parsed.date,
        OR: [{ incomeAmount: { gt: 0 } }, { expenseAmount: { gt: 0 } }],
      },
      orderBy: { hour: 'asc' },
    });

    const income = slots.reduce((sum, s) => sum + s.incomeAmount, 0);
    const expense = slots.reduce((sum, s) => sum + s.expenseAmount, 0);

    res.json({
      date: parsed.date,
      timezone,
      dayOfWeek: dow,
      dayNameThai: THAI_DAY_NAMES[dow],
      isToday: parsed.date === localNow.dateStr,
      totals: {
        income,
        expense,
        net: income - expense,
      },
      entries: slots.map((s) => ({
        id: s.id,
        hour: s.hour,
        ...formatHourRange(s.hour),
        activity: s.activity,
        isDone: s.isDone,
        financeNote: s.financeNote,
        incomeAmount: s.incomeAmount,
        expenseAmount: s.expenseAmount,
        tag: s.tag,
        color: s.color,
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
