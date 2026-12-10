import { Router } from 'express';
import { requireCronSecret } from '../middleware/cronAuth';
import { maybeRunDailyCleanup } from '../services/maintenanceService';
import { runReminderCheck } from '../services/reminderService';

const router = Router();

router.post('/check-reminders', requireCronSecret, async (_req, res, next) => {
  try {
    const now = new Date();
    const [report, cleanup] = await Promise.all([
      runReminderCheck(now),
      maybeRunDailyCleanup(now),
    ]);
    res.json({
      ok: true,
      report,
      cleanup,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
