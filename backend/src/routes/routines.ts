import { Router } from 'express';
import { LogStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { calculateUserStats } from '../services/statsService';
import {
  detectTimeOverlaps,
  getDurationMinutes,
  getLocalDateInfo,
  isValidTimezone,
  THAI_DAY_NAMES,
  timeToMinutes,
} from '../utils/dateTime';

const router = Router();
router.use(requireAuth);

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const hexColorRegex = /^#[0-9a-fA-F]{6}$/;
const uuidParamSchema = z.string().uuid('รหัสกิจกรรมไม่ถูกต้อง');

const routineBodySchema = z.object({
  title: z.string().trim().min(1, 'กรุณากรอกชื่อกิจกรรม').max(100),
  description: z.string().trim().max(300).optional().nullable(),
  cueText: z.string().trim().max(150).optional().nullable(),
  category: z.string().trim().min(1).max(40).default('ทั่วไป'),
  color: z.string().regex(hexColorRegex, 'รหัสสีไม่ถูกต้อง').default('#6366f1'),
  icon: z.string().trim().min(1).max(30).default('sparkles'),
  startTime: z.string().regex(timeRegex, 'เวลาเริ่มต้องเป็น HH:mm'),
  endTime: z.string().regex(timeRegex, 'เวลาจบต้องเป็น HH:mm'),
  daysOfWeek: z
    .array(z.number().int().min(0).max(6))
    .min(1, 'กรุณาเลือกอย่างน้อย 1 วันในสัปดาห์')
    .transform((arr) => Array.from(new Set(arr)).sort((a, b) => a - b)),
  notifyEnabled: z.boolean().default(true),
  defaultNotifyTime: z.string().regex(timeRegex).nullable().optional(),
  notifyBeforeMinutes: z.number().int().min(0).max(120).default(5),
  followUpEnabled: z.boolean().default(true),
  followUpAfterMinutes: z.number().int().min(5).max(120).default(15),
  lineNotifyEnabled: z.boolean().default(true),
});

const routineUpdateSchema = routineBodySchema.partial();

const todayOverrideSchema = z.object({
  logDate: z.string().regex(dateRegex, 'วันที่ต้องเป็น YYYY-MM-DD').optional(),
  timezone: z.string().optional(),
  overrideTitle: z.string().trim().min(1).max(100).nullable().optional(),
  overrideStartTime: z.string().regex(timeRegex).nullable().optional(),
  overrideEndTime: z.string().regex(timeRegex).nullable().optional(),
  overrideNotifyTime: z.string().regex(timeRegex).nullable().optional(),
  overrideNotifyEnabled: z.boolean().nullable().optional(),
  overrideLineNotifyEnabled: z.boolean().nullable().optional(),
  isCancelled: z.boolean().optional(),
});

function minutesToHHMM(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function computeStandardNotifyTime(routine: {
  startTime: string;
  defaultNotifyTime: string | null;
  notifyBeforeMinutes: number;
}): string {
  if (routine.defaultNotifyTime) return routine.defaultNotifyTime;
  return minutesToHHMM(timeToMinutes(routine.startTime) - routine.notifyBeforeMinutes);
}

router.get('/', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const includeArchived = req.query.includeArchived === 'true';

    const routines = await prisma.routine.findMany({
      where: {
        userId: user.id,
        ...(includeArchived ? {} : { isArchived: false }),
      },
      orderBy: [{ isArchived: 'asc' }, { startTime: 'asc' }, { createdAt: 'asc' }],
    });

    res.json({ routines });
  } catch (err) {
    next(err);
  }
});

router.get('/today', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const reqTz = typeof req.query.timezone === 'string' ? req.query.timezone.trim() : '';
    const activeTz = reqTz && isValidTimezone(reqTz) ? reqTz : user.timezone;
    const local = getLocalDateInfo(activeTz);

    const [allActive, todayLogs, todayOverrides, stats] = await Promise.all([
      prisma.routine.findMany({
        where: { userId: user.id, isArchived: false },
        orderBy: [{ startTime: 'asc' }, { sortOrder: 'asc' }],
      }),
      prisma.dailyLog.findMany({
        where: { userId: user.id, logDate: local.dateStr },
      }),
      prisma.routineDayOverride.findMany({
        where: { userId: user.id, logDate: local.dateStr },
      }),
      calculateUserStats(user.id, activeTz),
    ]);

    const todayRoutines = allActive.filter((r) => r.daysOfWeek.includes(local.dayOfWeek));
    const logMap = new Map(todayLogs.filter((l) => l.routineId).map((l) => [l.routineId!, l]));
    const overrideMap = new Map(todayOverrides.map((o) => [o.routineId, o]));

    const items = todayRoutines
      .map((routine) => {
        const log = logMap.get(routine.id);
        const ov = overrideMap.get(routine.id);
        const standardNotifyTime = computeStandardNotifyTime(routine);

        const effectiveTitle = ov?.overrideTitle || routine.title;
        const effectiveStartTime = ov?.overrideStartTime || routine.startTime;
        const effectiveEndTime = ov?.overrideEndTime || routine.endTime;
        const effectiveNotifyEnabled =
          ov?.overrideNotifyEnabled !== undefined && ov.overrideNotifyEnabled !== null
            ? ov.overrideNotifyEnabled
            : routine.notifyEnabled;
        const effectiveLineNotifyEnabled =
          ov?.overrideLineNotifyEnabled !== undefined && ov.overrideLineNotifyEnabled !== null
            ? ov.overrideLineNotifyEnabled
            : routine.lineNotifyEnabled;

        // If user did NOT set a custom notify time today, fall back cleanly to standard (or shifted startTime - before)
        const effectiveNotifyTime = ov?.overrideNotifyTime
          ? ov.overrideNotifyTime
          : ov?.overrideStartTime
            ? minutesToHHMM(timeToMinutes(ov.overrideStartTime) - routine.notifyBeforeMinutes)
            : standardNotifyTime;

        return {
          ...routine,
          standardNotifyTime,
          effectiveTitle,
          effectiveStartTime,
          effectiveEndTime,
          effectiveNotifyTime,
          effectiveNotifyEnabled,
          effectiveLineNotifyEnabled,
          isOverriddenToday: Boolean(ov),
          isCancelled: ov?.isCancelled ?? false,
          override: ov
            ? {
                id: ov.id,
                overrideTitle: ov.overrideTitle,
                overrideStartTime: ov.overrideStartTime,
                overrideEndTime: ov.overrideEndTime,
                overrideNotifyTime: ov.overrideNotifyTime,
                overrideNotifyEnabled: ov.overrideNotifyEnabled,
                overrideLineNotifyEnabled: ov.overrideLineNotifyEnabled,
                isCancelled: ov.isCancelled,
              }
            : null,
          durationMinutes: getDurationMinutes(effectiveStartTime, effectiveEndTime),
          log: log
            ? {
                id: log.id,
                status: log.status,
                note: log.note,
                completedAt: log.completedAt,
              }
            : null,
        };
      })
      .sort((a, b) => a.effectiveStartTime.localeCompare(b.effectiveStartTime));

    const activeItems = items.filter((i) => !i.isCancelled);
    const completedCount = activeItems.filter((i) => i.log?.status === LogStatus.COMPLETED).length;
    const skippedCount = activeItems.filter((i) => i.log?.status === LogStatus.SKIPPED).length;
    const totalCount = activeItems.length;
    const effectiveTotal = Math.max(0, totalCount - skippedCount);
    const progressPct =
      totalCount === 0
        ? 0
        : effectiveTotal === 0
          ? 100
          : Math.round((completedCount / effectiveTotal) * 100);

    res.json({
      date: local.dateStr,
      year: local.year,
      month: local.month,
      day: local.day,
      dayOfWeek: local.dayOfWeek,
      dayNameThai: THAI_DAY_NAMES[local.dayOfWeek],
      timezone: activeTz,
      currentMinutes: local.totalMinutes,
      summary: {
        totalCount,
        completedCount,
        skippedCount,
        pendingCount: totalCount - completedCount - skippedCount,
        progressPct,
      },
      stats,
      items,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id/today-override', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const id = uuidParamSchema.parse(req.params.id);
    const body = todayOverrideSchema.parse(req.body);

    const routine = await prisma.routine.findFirst({ where: { id, userId: user.id } });
    if (!routine) {
      throw new AppError(404, 'ไม่พบกิจกรรมที่ต้องการปรับเวลาวันนี้');
    }

    const tz = body.timezone && isValidTimezone(body.timezone) ? body.timezone : user.timezone;
    const targetDate = body.logDate || getLocalDateInfo(tz).dateStr;

    const override = await prisma.routineDayOverride.upsert({
      where: {
        userId_routineId_logDate: {
          userId: user.id,
          routineId: routine.id,
          logDate: targetDate,
        },
      },
      update: {
        ...(body.overrideTitle !== undefined ? { overrideTitle: body.overrideTitle } : {}),
        ...(body.overrideStartTime !== undefined
          ? { overrideStartTime: body.overrideStartTime }
          : {}),
        ...(body.overrideEndTime !== undefined ? { overrideEndTime: body.overrideEndTime } : {}),
        ...(body.overrideNotifyTime !== undefined
          ? { overrideNotifyTime: body.overrideNotifyTime }
          : {}),
        ...(body.overrideNotifyEnabled !== undefined
          ? { overrideNotifyEnabled: body.overrideNotifyEnabled }
          : {}),
        ...(body.overrideLineNotifyEnabled !== undefined
          ? { overrideLineNotifyEnabled: body.overrideLineNotifyEnabled }
          : {}),
        ...(body.isCancelled !== undefined ? { isCancelled: body.isCancelled } : {}),
      },
      create: {
        userId: user.id,
        routineId: routine.id,
        logDate: targetDate,
        overrideTitle: body.overrideTitle ?? null,
        overrideStartTime: body.overrideStartTime ?? null,
        overrideEndTime: body.overrideEndTime ?? null,
        overrideNotifyTime: body.overrideNotifyTime ?? null,
        overrideNotifyEnabled: body.overrideNotifyEnabled ?? null,
        overrideLineNotifyEnabled: body.overrideLineNotifyEnabled ?? null,
        isCancelled: body.isCancelled ?? false,
      },
    });

    // Clear any previously sent dedupe lock if user rescheduled reminder time for today
    await prisma.notificationLog.deleteMany({
      where: {
        userId: user.id,
        routineId: routine.id,
        logDate: targetDate,
      },
    });

    res.json({
      message: 'ปรับเวลากิจกรรมและแจ้งเตือนเฉพาะวันนี้เรียบร้อยแล้ว',
      override,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/today-override', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const id = uuidParamSchema.parse(req.params.id);
    const reqDate = typeof req.query.date === 'string' ? req.query.date : '';
    const reqTz = typeof req.query.timezone === 'string' ? req.query.timezone : user.timezone;
    const targetDate = dateRegex.test(reqDate) ? reqDate : getLocalDateInfo(reqTz).dateStr;

    await prisma.routineDayOverride.deleteMany({
      where: {
        userId: user.id,
        routineId: id,
        logDate: targetDate,
      },
    });

    res.json({ message: 'รีเซ็ตกลับเป็นเวลามาตรฐานเรียบร้อยแล้ว' });
  } catch (err) {
    next(err);
  }
});

router.get('/weekly', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const local = getLocalDateInfo(user.timezone);

    const routines = await prisma.routine.findMany({
      where: { userId: user.id, isArchived: false },
      orderBy: [{ startTime: 'asc' }, { sortOrder: 'asc' }],
    });

    const days = [1, 2, 3, 4, 5, 6, 0].map((dow) => {
      const dayItems = routines
        .filter((r) => r.daysOfWeek.includes(dow))
        .map((r) => ({
          ...r,
          durationMinutes: getDurationMinutes(r.startTime, r.endTime),
        }));

      const totalMinutes = dayItems.reduce((sum, item) => sum + item.durationMinutes, 0);

      return {
        dayOfWeek: dow,
        dayNameThai: THAI_DAY_NAMES[dow],
        isToday: dow === local.dayOfWeek,
        count: dayItems.length,
        totalMinutes,
        items: dayItems,
      };
    });

    res.json({
      todayDayOfWeek: local.dayOfWeek,
      days,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const body = routineBodySchema.parse(req.body);

    const existing = await prisma.routine.findMany({
      where: { userId: user.id, isArchived: false },
      select: {
        id: true,
        title: true,
        startTime: true,
        endTime: true,
        daysOfWeek: true,
        isArchived: true,
      },
    });

    const overlaps = detectTimeOverlaps(body, existing);

    const routine = await prisma.routine.create({
      data: {
        userId: user.id,
        title: body.title,
        description: body.description || null,
        cueText: body.cueText || null,
        category: body.category,
        color: body.color,
        icon: body.icon,
        startTime: body.startTime,
        endTime: body.endTime,
        daysOfWeek: body.daysOfWeek,
        notifyEnabled: body.notifyEnabled,
        defaultNotifyTime: body.defaultNotifyTime || null,
        notifyBeforeMinutes: body.notifyBeforeMinutes,
        followUpEnabled: body.followUpEnabled,
        followUpAfterMinutes: body.followUpAfterMinutes,
        lineNotifyEnabled: body.lineNotifyEnabled,
      },
    });

    res.status(201).json({
      routine,
      overlaps,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/presets', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const presets = [
      {
        title: 'ดื่มน้ำ & เตรียมตัวก่อนเริ่มวัน',
        cueText: 'ทันทีที่ตื่นนอนและล้างหน้าเสร็จ',
        category: 'สุขภาพ',
        color: '#06b6d4',
        icon: 'droplets',
        startTime: '07:30',
        endTime: '08:00',
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        notifyEnabled: true,
        notifyBeforeMinutes: 5,
        followUpEnabled: true,
        followUpAfterMinutes: 15,
        lineNotifyEnabled: true,
      },
      {
        title: 'เรียนหนังสือ / โฟกัสงานหลัก',
        cueText: 'นั่งโต๊ะเปิดโน้ตบุ๊กแล้วปิดเสียงมือถือ',
        category: 'เรียน',
        color: '#6366f1',
        icon: 'book-open',
        startTime: '09:00',
        endTime: '11:30',
        daysOfWeek: [1, 2, 3, 4, 5],
        notifyEnabled: true,
        notifyBeforeMinutes: 10,
        followUpEnabled: true,
        followUpAfterMinutes: 15,
        lineNotifyEnabled: true,
      },
      {
        title: 'ออกกำลังกาย / เดินยืดเส้น',
        cueText: 'หลังเลิกเรียนหรือเลิกงาน เปลี่ยนรองเท้าทันที',
        category: 'ออกกำลังกาย',
        color: '#10b981',
        icon: 'dumbbell',
        startTime: '17:30',
        endTime: '18:15',
        daysOfWeek: [1, 3, 5, 6],
        notifyEnabled: true,
        notifyBeforeMinutes: 15,
        followUpEnabled: true,
        followUpAfterMinutes: 15,
        lineNotifyEnabled: true,
      },
      {
        title: 'อ่านภาษาอังกฤษ / ทบทวนศัพท์',
        cueText: 'หลังอาบน้ำตอนเย็น ก่อนเปิดโซเชียล',
        category: 'ภาษา',
        color: '#f59e0b',
        icon: 'languages',
        startTime: '20:30',
        endTime: '21:15',
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        notifyEnabled: true,
        notifyBeforeMinutes: 5,
        followUpEnabled: true,
        followUpAfterMinutes: 15,
        lineNotifyEnabled: true,
      },
    ];

    const created = await prisma.$transaction(
      presets.map((p, index) =>
        prisma.routine.create({
          data: {
            ...p,
            userId: user.id,
            sortOrder: index,
          },
        })
      )
    );

    res.status(201).json({
      message: `เพิ่มตารางตัวอย่าง ${created.length} รายการเรียบร้อยแล้ว`,
      routines: created,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const id = uuidParamSchema.parse(req.params.id);
    const body = routineUpdateSchema.parse(req.body);

    const current = await prisma.routine.findFirst({
      where: { id, userId: user.id },
    });
    if (!current) {
      throw new AppError(404, 'ไม่พบกิจกรรมที่ต้องการแก้ไข');
    }

    const existing = await prisma.routine.findMany({
      where: { userId: user.id, isArchived: false },
      select: {
        id: true,
        title: true,
        startTime: true,
        endTime: true,
        daysOfWeek: true,
        isArchived: true,
      },
    });

    const overlaps = detectTimeOverlaps(
      {
        id,
        startTime: body.startTime ?? current.startTime,
        endTime: body.endTime ?? current.endTime,
        daysOfWeek: body.daysOfWeek ?? current.daysOfWeek,
      },
      existing
    );

    const routine = await prisma.routine.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.cueText !== undefined ? { cueText: body.cueText } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.color !== undefined ? { color: body.color } : {}),
        ...(body.icon !== undefined ? { icon: body.icon } : {}),
        ...(body.startTime !== undefined ? { startTime: body.startTime } : {}),
        ...(body.endTime !== undefined ? { endTime: body.endTime } : {}),
        ...(body.daysOfWeek !== undefined ? { daysOfWeek: body.daysOfWeek } : {}),
        ...(body.notifyEnabled !== undefined ? { notifyEnabled: body.notifyEnabled } : {}),
        ...(body.defaultNotifyTime !== undefined
          ? { defaultNotifyTime: body.defaultNotifyTime }
          : {}),
        ...(body.notifyBeforeMinutes !== undefined
          ? { notifyBeforeMinutes: body.notifyBeforeMinutes }
          : {}),
        ...(body.followUpEnabled !== undefined ? { followUpEnabled: body.followUpEnabled } : {}),
        ...(body.followUpAfterMinutes !== undefined
          ? { followUpAfterMinutes: body.followUpAfterMinutes }
          : {}),
        ...(body.lineNotifyEnabled !== undefined
          ? { lineNotifyEnabled: body.lineNotifyEnabled }
          : {}),
      },
    });

    res.json({ routine, overlaps });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/archive', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const id = uuidParamSchema.parse(req.params.id);

    const current = await prisma.routine.findFirst({ where: { id, userId: user.id } });
    if (!current) {
      throw new AppError(404, 'ไม่พบกิจกรรม');
    }

    const routine = await prisma.routine.update({
      where: { id },
      data: { isArchived: !current.isArchived },
    });

    res.json({
      routine,
      message: routine.isArchived
        ? 'พักกิจกรรมชั่วคราวแล้ว (ประวัติเก่ายังอยู่ครบ)'
        : 'เปิดใช้งานกิจกรรมอีกครั้งแล้ว',
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const id = uuidParamSchema.parse(req.params.id);

    const current = await prisma.routine.findFirst({ where: { id, userId: user.id } });
    if (!current) {
      throw new AppError(404, 'ไม่พบกิจกรรมที่ต้องการลบ');
    }

    await prisma.routine.delete({ where: { id } });

    res.json({
      message: 'ลบกิจกรรมเรียบร้อยแล้ว (ประวัติการติ๊กย้อนหลังยังคงถูกเก็บไว้ครบถ้วน)',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
