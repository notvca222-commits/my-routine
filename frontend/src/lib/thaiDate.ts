import { THAI_DAY_FULL_BY_INDEX, THAI_MONTHS_FULL, THAI_MONTHS_SHORT } from './constants';

export function formatThaiFullDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const thaiYear = y + 543;
  return `วัน${THAI_DAY_FULL_BY_INDEX[dow]}ที่ ${d} ${THAI_MONTHS_FULL[m - 1]} ${thaiYear}`;
}

export function formatThaiShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${d} ${THAI_MONTHS_SHORT[m - 1]} ${y + 543}`;
}

export function formatDurationThai(minutes: number): string {
  if (minutes <= 0) return '0 นาที';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins} นาที`;
  if (mins === 0) return `${hrs} ชม.`;
  return `${hrs} ชม. ${mins} นาที`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatTimestampThai(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
}

export function getTimeBucket(startTime: string): 'morning' | 'afternoon' | 'evening' {
  const hour = Number(startTime.split(':')[0] || 0);
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

export function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

export interface TimezoneClockInfo {
  dateStr: string; // YYYY-MM-DD
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  dayOfWeek: number; // 0..6
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
  timeStr: string; // HH:mm:ss
  offsetLabel: string; // e.g. GMT+7
}

const SHORT_WEEKDAYS: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getTimezoneClockInfo(timezone: string, now = new Date()): TimezoneClockInfo {
  const safeTz = (() => {
    try {
      Intl.DateTimeFormat('en-US', { timeZone: timezone });
      return timezone;
    } catch {
      return 'Asia/Bangkok';
    }
  })();

  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZoneName: 'shortOffset',
  });

  const parts = fmt.formatToParts(now);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const rawHour = Number(map.hour);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.minute);
  const second = Number(map.second);
  const dayOfWeek = SHORT_WEEKDAYS[map.weekday] ?? 0;

  return {
    dateStr: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    year,
    month,
    day,
    dayOfWeek,
    hour,
    minute,
    second,
    timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`,
    offsetLabel: map.timeZoneName || safeTz,
  };
}
