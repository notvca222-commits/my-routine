'use client';

import React from 'react';
import { ArrowDownCircle, Globe, Lock } from 'lucide-react';
import { TIMEZONE_OPTIONS } from '@/lib/constants';
import { formatThaiFullDate, TimezoneClockInfo } from '@/lib/thaiDate';

interface LiveClockHeaderProps {
  clock: TimezoneClockInfo;
  timezone: string;
  onChangeTimezone: (tz: string) => void;
  filledCount: number;
  doneCount: number;
  onJumpToCurrentHour: () => void;
}

const QUICK_ZONES = [
  { value: 'Asia/Bangkok', label: 'ไทย (+7)' },
  { value: 'Asia/Tokyo', label: 'ญี่ปุ่น (+9)' },
  { value: 'Europe/London', label: 'ลอนดอน' },
  { value: 'America/New_York', label: 'นิวยอร์ก' },
];

export function LiveClockHeader({
  clock,
  timezone,
  onChangeTimezone,
  filledCount,
  doneCount,
  onJumpToCurrentHour,
}: LiveClockHeaderProps) {
  const secAngle = clock.second * 6;
  const minAngle = clock.minute * 6 + clock.second * 0.1;
  const hourAngle = (clock.hour % 12) * 30 + clock.minute * 0.5;
  const currentRangeLabel = `${String(clock.hour).padStart(2, '0')}:00 – ${String(
    clock.hour + 1
  ).padStart(2, '0')}:00`;
  const fillPct = Math.round((filledCount / 24) * 100);

  return (
    <section className="surface-card relative overflow-hidden p-5 sm:p-7">
      {/* Subtle decorative glow inside card */}
      <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-indigo-500/15 blur-3xl" />

      <div className="relative flex flex-col items-center gap-6 md:flex-row md:items-center md:justify-between">
        {/* Left: Live Analog + Digital Clock */}
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          {/* Sleek Live SVG Analog Clock */}
          <div className="relative flex h-28 w-28 shrink-0 items-center justify-center rounded-full border-2 border-indigo-500/30 bg-slate-100/80 shadow-glow dark:bg-slate-950/90 sm:h-32 sm:w-32">
            <svg viewBox="0 0 120 120" className="h-full w-full">
              {/* 12 Hour Markers */}
              {Array.from({ length: 12 }).map((_, i) => {
                const angle = (i * 30 * Math.PI) / 180;
                const isMajor = i % 3 === 0;
                const r1 = isMajor ? 45 : 48;
                const r2 = 53;
                return (
                  <line
                    key={i}
                    x1={60 + r1 * Math.sin(angle)}
                    y1={60 - r1 * Math.cos(angle)}
                    x2={60 + r2 * Math.sin(angle)}
                    y2={60 - r2 * Math.cos(angle)}
                    strokeWidth={isMajor ? 2.5 : 1.3}
                    strokeLinecap="round"
                    className={
                      isMajor
                        ? 'stroke-indigo-500 dark:stroke-indigo-400'
                        : 'stroke-slate-400/70 dark:stroke-slate-600'
                    }
                  />
                );
              })}
              {/* Hour Hand */}
              <line
                x1="60"
                y1="60"
                x2="60"
                y2="32"
                strokeWidth="4"
                strokeLinecap="round"
                transform={`rotate(${hourAngle} 60 60)`}
                className="stroke-slate-900 dark:stroke-white"
              />
              {/* Minute Hand */}
              <line
                x1="60"
                y1="60"
                x2="60"
                y2="21"
                strokeWidth="2.8"
                strokeLinecap="round"
                transform={`rotate(${minAngle} 60 60)`}
                className="stroke-indigo-600 dark:stroke-indigo-400"
              />
              {/* Second Hand */}
              <line
                x1="60"
                y1="68"
                x2="60"
                y2="16"
                strokeWidth="1.6"
                strokeLinecap="round"
                transform={`rotate(${secAngle} 60 60)`}
                className="stroke-emerald-500"
              />
              {/* Center Pin */}
              <circle cx="60" cy="60" r="4" className="fill-indigo-500" />
              <circle cx="60" cy="60" r="1.8" className="fill-white" />
            </svg>
          </div>

          {/* Digital Clock & Live Date */}
          <div className="text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/12 px-3 py-1 text-xs font-bold text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              <span>LIVE • {clock.offsetLabel}</span>
              <span className="hidden sm:inline">• {timezone}</span>
            </div>

            <div
              suppressHydrationWarning
              className="mt-1.5 font-mono text-4xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white sm:text-5xl md:text-6xl"
            >
              {clock.timeStr}
            </div>

            <p
              suppressHydrationWarning
              className="mt-1 text-base font-semibold text-slate-600 dark:text-slate-300"
            >
              {formatThaiFullDate(clock.dateStr)}
            </p>
          </div>
        </div>

        {/* Right: Quick Stats + Jump to Current Hour */}
        <div className="flex w-full flex-col gap-3 md:w-64">
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-500 dark:text-slate-400">บันทึกวันนี้</span>
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                {filledCount} / 24 ชม.
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-500"
                style={{ width: `${fillPct}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              ติ๊กเสร็จแล้ว {doneCount} ช่วงเวลา
            </p>
          </div>

          <button
            type="button"
            onClick={onJumpToCurrentHour}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 text-sm font-bold text-white shadow-glow transition hover:bg-indigo-500 active:scale-95"
          >
            <ArrowDownCircle className="h-4 w-4" />
            <span>ไปชั่วโมงนี้ ({currentRangeLabel})</span>
          </button>
        </div>
      </div>

      {/* Time Zone Switcher Bar (Locked to History!) */}
      <div className="mt-6 border-t border-slate-200/80 pt-4 dark:border-slate-800">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
            <Globe className="h-4 w-4 text-indigo-500" />
            <span>เลือก Time Zone</span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              <Lock className="h-3 w-3" />
              ล็อกตรงกับหน้าประวัติ
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {QUICK_ZONES.map((z) => (
              <button
                key={z.value}
                type="button"
                onClick={() => onChangeTimezone(z.value)}
                className={`h-9 rounded-xl px-3 text-xs font-bold transition ${
                  timezone === z.value
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {z.label}
              </button>
            ))}

            <select
              aria-label="เลือก Time Zone อื่นๆ"
              value={timezone}
              onChange={(e) => onChangeTimezone(e.target.value)}
              className="h-9 w-full max-w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:w-auto"
            >
              {TIMEZONE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </section>
  );
}
