import crypto from 'crypto';
import { NotificationChannel, NotificationStatus } from '@prisma/client';
import { env, isLineConfigured } from '../config/env';
import { prisma } from '../config/prisma';
import { allowedOrigins } from '../config/env';

const LINE_API_BASE = 'https://api.line.me/v2/bot/message';

export function verifyLineSignature(rawBody: Buffer, signature: string | undefined): boolean {
  if (!signature || !env.LINE_CHANNEL_SECRET) return false;
  const expected = crypto
    .createHmac('sha256', env.LINE_CHANNEL_SECRET)
    .update(rawBody)
    .digest('base64');
  const bufA = Buffer.from(expected);
  const bufB = Buffer.from(signature);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function getMonthlyLinePushCount(): Promise<number> {
  const now = new Date();
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
  return prisma.notificationLog.count({
    where: {
      channel: NotificationChannel.LINE,
      status: NotificationStatus.SENT,
      sentAt: { gte: startOfMonth },
    },
  });
}

export async function sendLinePushMessage(
  to: string,
  messages: Record<string, unknown>[]
): Promise<{ ok: boolean; error?: string }> {
  if (!isLineConfigured()) {
    return { ok: false, error: 'LINE Messaging API is not configured' };
  }

  const res = await fetch(`${LINE_API_BASE}/push`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`,
    },
    body: JSON.stringify({ to, messages }),
  });

  if (!res.ok) {
    const text = await res.text();
    return { ok: false, error: `LINE push failed (${res.status}): ${text}` };
  }

  return { ok: true };
}

export async function sendLineReplyMessage(
  replyToken: string,
  messages: Record<string, unknown>[]
): Promise<{ ok: boolean; error?: string }> {
  if (!isLineConfigured()) {
    return { ok: false, error: 'LINE Messaging API is not configured' };
  }

  const res = await fetch(`${LINE_API_BASE}/reply`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`,
    },
    body: JSON.stringify({ replyToken, messages }),
  });

  if (!res.ok) {
    const text = await res.text();
    return { ok: false, error: `LINE reply failed (${res.status}): ${text}` };
  }

  return { ok: true };
}

function getAppUrl(): string {
  return allowedOrigins[0] || 'http://localhost:3000';
}

export function buildRoutineReminderFlex(params: {
  routineId: string;
  title: string;
  startTime: string;
  endTime: string;
  category: string;
  color: string;
  cueText?: string | null;
  logDate: string;
  isFollowUp: boolean;
}) {
  const badgeText = params.isFollowUp ? 'เตือนซ้ำ • ยังไม่ได้ติ๊ก' : 'ถึงเวลากิจวัตรแล้ว';
  const headerColor = params.isFollowUp ? '#f59e0b' : params.color || '#6366f1';

  const bodyContents: Record<string, unknown>[] = [
    {
      type: 'text',
      text: params.title,
      weight: 'bold',
      size: 'xl',
      wrap: true,
      color: '#111827',
    },
    {
      type: 'text',
      text: `เวลา ${params.startTime} – ${params.endTime} น. • ${params.category}`,
      size: 'sm',
      color: '#6b7280',
      margin: 'sm',
      wrap: true,
    },
  ];

  if (params.cueText) {
    bodyContents.push({
      type: 'box',
      layout: 'vertical',
      margin: 'md',
      paddingAll: '10px',
      backgroundColor: '#f3f4f6',
      cornerRadius: '8px',
      contents: [
        {
          type: 'text',
          text: `ทริกเกอร์: ${params.cueText}`,
          size: 'xs',
          color: '#374151',
          wrap: true,
        },
      ],
    });
  }

  return {
    type: 'flex',
    altText: `${badgeText}: ${params.title} (${params.startTime}-${params.endTime})`,
    contents: {
      type: 'bubble',
      size: 'kilo',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: headerColor,
        paddingAll: '14px',
        contents: [
          {
            type: 'text',
            text: `MY ROUTINE • ${badgeText}`,
            color: '#ffffff',
            size: 'xs',
            weight: 'bold',
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '16px',
        contents: bodyContents,
      },
      footer: {
        type: 'box',
        layout: 'horizontal',
        spacing: 'sm',
        paddingAll: '12px',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#10b981',
            height: 'sm',
            action: {
              type: 'postback',
              label: 'ติ๊กเสร็จแล้ว',
              data: `action=complete&routineId=${params.routineId}&date=${params.logDate}`,
              displayText: `ติ๊กเสร็จแล้ว: ${params.title}`,
            },
          },
          {
            type: 'button',
            style: 'secondary',
            height: 'sm',
            action: {
              type: 'uri',
              label: 'เปิดแอป',
              uri: `${getAppUrl()}/today`,
            },
          },
        ],
      },
    },
  };
}

export function buildTodaySummaryFlex(params: {
  dateLabel: string;
  logDate: string;
  items: Array<{
    id: string;
    title: string;
    startTime: string;
    endTime: string;
    status: 'COMPLETED' | 'SKIPPED' | 'PENDING';
  }>;
}) {
  const completedCount = params.items.filter((i) => i.status === 'COMPLETED').length;
  const totalCount = params.items.length;

  const rows: Record<string, unknown>[] =
    params.items.length === 0
      ? [
          {
            type: 'text',
            text: 'วันนี้ไม่มีกิจกรรมในตาราง พักผ่อนได้เต็มที่!',
            size: 'sm',
            color: '#6b7280',
            wrap: true,
          },
        ]
      : params.items.slice(0, 10).map((item) => {
          const icon = item.status === 'COMPLETED' ? '✅' : item.status === 'SKIPPED' ? '⏭️' : '⬜';
          return {
            type: 'box',
            layout: 'horizontal',
            spacing: 'sm',
            margin: 'sm',
            alignItems: 'center',
            contents: [
              {
                type: 'text',
                text: `${icon} ${item.startTime}`,
                size: 'xs',
                color: '#6b7280',
                flex: 0,
              },
              {
                type: 'text',
                text: item.title,
                size: 'sm',
                color: item.status === 'COMPLETED' ? '#9ca3af' : '#111827',
                decoration: item.status === 'COMPLETED' ? 'line-through' : 'none',
                wrap: true,
                flex: 1,
              },
            ],
          };
        });

  const nextPending = params.items.find((i) => i.status === 'PENDING');
  const footerButtons: Record<string, unknown>[] = [];

  if (nextPending) {
    footerButtons.push({
      type: 'button',
      style: 'primary',
      color: '#10b981',
      height: 'sm',
      action: {
        type: 'postback',
        label: `ติ๊ก: ${nextPending.title.slice(0, 12)}`,
        data: `action=complete&routineId=${nextPending.id}&date=${params.logDate}`,
        displayText: `ติ๊กเสร็จแล้ว: ${nextPending.title}`,
      },
    });
  }

  footerButtons.push({
    type: 'button',
    style: 'secondary',
    height: 'sm',
    action: {
      type: 'uri',
      label: 'เปิด My Routine',
      uri: `${getAppUrl()}/today`,
    },
  });

  return {
    type: 'flex',
    altText: `ตารางวันนี้ (${completedCount}/${totalCount}) • ${params.dateLabel}`,
    contents: {
      type: 'bubble',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#4f46e5',
        paddingAll: '14px',
        contents: [
          {
            type: 'text',
            text: `MY ROUTINE • ${params.dateLabel}`,
            color: '#c7d2fe',
            size: 'xs',
            weight: 'bold',
          },
          {
            type: 'text',
            text: `ทำไปแล้ว ${completedCount} / ${totalCount} รายการ`,
            color: '#ffffff',
            size: 'lg',
            weight: 'bold',
            margin: 'xs',
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '16px',
        contents: rows,
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '12px',
        contents: footerButtons,
      },
    },
  };
}
