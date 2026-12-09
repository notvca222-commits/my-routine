import { prisma } from '../config/prisma';
import { getWebPush } from '../config/webPush';

export interface WebPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  routineId?: string;
  logDate?: string;
}

export async function sendWebPushToUser(
  userId: string,
  payload: WebPushPayload
): Promise<{ sent: number; failed: number; pruned: number; skippedReason?: string }> {
  const webpush = getWebPush();
  if (!webpush) {
    return { sent: 0, failed: 0, pruned: 0, skippedReason: 'VAPID keys not configured' };
  }

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId },
  });

  if (subscriptions.length === 0) {
    return { sent: 0, failed: 0, pruned: 0, skippedReason: 'No active subscriptions' };
  }

  let sent = 0;
  let failed = 0;
  let pruned = 0;

  const serialized = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || '/today',
    tag: payload.tag || 'my-routine',
    routineId: payload.routineId,
    logDate: payload.logDate,
  });

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          serialized,
          { TTL: 3600 }
        );
        sent += 1;
        await prisma.pushSubscription.update({
          where: { id: sub.id },
          data: { lastUsedAt: new Date() },
        });
      } catch (err: unknown) {
        failed += 1;
        const statusCode = (err as { statusCode?: number })?.statusCode;
        // Auto-prune dead or revoked browser subscriptions
        if (statusCode === 404 || statusCode === 410) {
          pruned += 1;
          await prisma.pushSubscription
            .delete({ where: { id: sub.id } })
            .catch(() => undefined);
        }
      }
    })
  );

  return { sent, failed, pruned };
}
