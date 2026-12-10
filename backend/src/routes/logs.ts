import { Router } from 'express';
import { LogStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { getLocalDateInfo } from '../utils/dateTime';

const router = Router();
router.use(requireAuth);

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const toggleLogSchema = z.object({
  routineId: z.string().uuid('รหัสกิจกรรมไม่ถูกต้อง'),
  logDate: z.string().regex(dateRegex, 'วันที่ต้องเป็นรูปแบบ YYYY-MM-DD').optional(),
  status: z.enum(['COMPLETED', 'SKIPPED', 'UNCHECKED']),
  note: z.string().trim().max(300).optional().nullable(),
});

const updateNoteSchema = z.object({
  note: z.string().trim().max(300).nullable(),
});

router.post('/toggle', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const body = toggleLogSchema.parse(req.body);
    const local = getLocalDateInfo(user.timezone);
    const targetDate = body.logDate || local.dateStr;

    const routine = await prisma.routine.findFirst({
      where: { id: body.routineId, userId: user.id },
    });

    if (!routine) {
      throw new AppError(404, 'ไม่พบกิจกรรมนี้ในบัญชีของคุณ');
    }

    const existing = await prisma.dailyLog.findFirst({
      where: {
        userId: user.id,
        routineId: routine.id,
        logDate: targetDate,
      },
    });

    if (body.status === 'UNCHECKED') {
      if (existing) {
        await prisma.dailyLog.delete({ where: { id: existing.id } });
      }
      return res.json({
        status: 'UNCHECKED',
        logDate: targetDate,
        routineId: routine.id,
        log: null,
      });
    }

    const prismaStatus = body.status === 'SKIPPED' ? LogStatus.SKIPPED : LogStatus.COMPLETED;

    const log = existing
      ? await prisma.dailyLog.update({
          where: { id: existing.id },
          data: {
            status: prismaStatus,
            note: body.note !== undefined ? body.note : existing.note,
            completedAt: new Date(),
          },
        })
      : await prisma.dailyLog.create({
          data: {
            userId: user.id,
            routineId: routine.id,
            logDate: targetDate,
            status: prismaStatus,
            note: body.note ?? null,
            titleSnapshot: routine.title,
            categorySnapshot: routine.category,
            colorSnapshot: routine.color,
            iconSnapshot: routine.icon,
            startTimeSnapshot: routine.startTime,
            endTimeSnapshot: routine.endTime,
            completedAt: new Date(),
          },
        });

    return res.json({
      status: log.status,
      logDate: targetDate,
      routineId: routine.id,
      log,
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/note', async (req, res, next) => {
  try {
    const user = req.authUser!;
    const id = z.string().uuid('รหัสบันทึกไม่ถูกต้อง').parse(req.params.id);
    const { note } = updateNoteSchema.parse(req.body);

    const existing = await prisma.dailyLog.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing) {
      throw new AppError(404, 'ไม่พบบันทึกที่ต้องการแก้ไข');
    }

    const updated = await prisma.dailyLog.update({
      where: { id },
      data: { note },
    });

    res.json({ log: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
