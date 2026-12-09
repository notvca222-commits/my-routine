import { Router } from 'express';
import { requireCronSecret } from '../middleware/cronAuth';
import { runReminderCheck } from '../services/reminderService';

const router = Router();

router.post('/check-reminders', requireCronSecret, async (_req, res, next) => {
  try {
    const report = await runReminderCheck(new Date());
    res.json({
      ok: true,
      report,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
