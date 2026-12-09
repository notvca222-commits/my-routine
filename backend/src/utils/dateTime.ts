import crypto from 'crypto';

export interface LocalDateInfo {
  dateStr: string; // YYYY-MM-DD
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  hour: number;
  minute: number;
  totalMinutes: number; // 0..1439
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export const THAI_DAY_NAMES = [
  'อาทิตย์',
  'จันทร์',
  'อังคาร',
  'พุธ',
  'พฤหัสบดี',
  'ศุกร์',
  'เสาร์',
] as const;

export const THAI_SHORT_DAY_NAMES = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'] as const;

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function getLocalDateInfo(timezone = 'Asia/Bangkok', now = new Date()): LocalDateInfo {
  const tz = isValidTimezone(timezone) ? timezone : 'Asia/Bangkok';
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const rawHour = Number(map.hour);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.minute);
  const dayOfWeek = WEEKDAY_MAP[map.weekday] ?? 0;

  const dateStr = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    dateStr,
    year,
    month,
    day,
    dayOfWeek,
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
  };
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function getDurationMinutes(startTime: string, endTime: string): number {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (end >= start) return end - start;
  return 24 * 60 - start + end;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getDayOfWeekFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatMonthPrefix(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

export interface OverlapWarning {
  routineId: string;
  title: string;
  startTime: string;
  endTime: string;
  sharedDays: number[];
}

export function detectTimeOverlaps(
  candidate: {
    id?: string;
    startTime: string;
    endTime: string;
    daysOfWeek: number[];
  },
  existing: Array<{
    id: string;
    title: string;
    startTime: string;
    endTime: string;
    daysOfWeek: number[];
    isArchived: boolean;
  }>
): OverlapWarning[] {
  const cStart = timeToMinutes(candidate.startTime);
  const cEnd = timeToMinutes(candidate.endTime);
  const warnings: OverlapWarning[] = [];

  for (const item of existing) {
    if (item.isArchived || item.id === candidate.id) continue;
    const sharedDays = candidate.daysOfWeek.filter((d) => item.daysOfWeek.includes(d));
    if (sharedDays.length === 0) continue;

    const eStart = timeToMinutes(item.startTime);
    const eEnd = timeToMinutes(item.endTime);

    if (cStart < eEnd && cEnd > eStart) {
      warnings.push({
        routineId: item.id,
        title: item.title,
        startTime: item.startTime,
        endTime: item.endTime,
        sharedDays,
      });
    }
  }

  return warnings;
}

export function safeTimingCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateLinkCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `MR-${suffix}`;
}
