'use client';

import React, { useState } from 'react';
import { ArrowDownCircle, ChevronDown, Globe, Lock } from 'lucide-react';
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
  const [tzDrawerOpen, setTzDrawerOpen] = useState(false);

  const secAngle = clock.second * 6;
  const minAngle = clock.minute * 6 + clock.second * 0.1;
  const hourAngle = (clock.hour % 12) * 30 + clock.minute * 0.5;
  const currentRangeLabel = `${String(clock.hour).padStart(2, '0')}:00–${String(
    clock.hour + 1
  ).padStart(2, '0')}:00`;
  const fillPct = Math.round((filledCount / 24) * 100);
  const currentTzLabel = TIMEZONE_OPTIONS.find((t) => t.value === timezone)?.label || timezone;

  return (
    <section className="surface-card relative overflow-hidden p-4 sm:p-6 lg:p-7">
      {/* Subtle decorative glow inside card */}
      <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-indigo-500/15 blur-3xl" />

      <div className="relative flex flex-col gap-3.5 md:flex-row md:items-center md:justify-between md:gap-6">
        {/* Left: Compact Horizontal Clock on Phone, Showcase Clock on Tablet/Desktop */}
        <div className="flex items-center gap-3.5 sm:gap-5">
          {/* Sleek Live SVG Analog Clock */}
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-indigo-500/30 bg-slate-100/80 shadow-glow dark:bg-slate-950/90 sm:h-28 sm:w-28 lg:h-32 lg:w-32">
            <svg viewBox="0 0 120 120" className="h-full w-full">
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
              <circle cx="60" cy="60" r="4" className="fill-indigo-500" />
              <circle cx="60" cy="60" r="1.8" className="fill-white" />
            </svg>
          </div>

          {/* Digital Clock & Live Date */}
          <div className="min-w-0 flex-1 text-left">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/12 px-2.5 py-0.5 text-[11px] font-bold text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300 sm:px-3 sm:py-1 sm:text-xs">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              <span>LIVE • {clock.offsetLabel}</span>
              <span className="hidden sm:inline">• {timezone}</span>
            </div>

            <div
              suppressHydrationWarning
              className="mt-1 font-mono text-3xl font-bold leading-none tracking-tight tabular-nums text-slate-900 dark:text-white sm:mt-1.5 sm:text-5xl md:text-6xl"
            >
              {clock.timeStr}
            </div>

            <p
              suppressHydrationWarning
              className="mt-1 truncate text-xs font-semibold text-slate-600 dark:text-slate-300 sm:text-base"
            >
              {formatThaiFullDate(clock.dateStr)}
            </p>
          </div>
        </div>

        {/* Right: Side-by-Side Compact Bar on Phone, Stacked Card on Desktop */}
        <div className="grid w-full grid-cols-2 gap-2.5 md:flex md:w-64 md:flex-col md:gap-3">
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60 sm:p-3.5">
            <div className="flex items-center justify-between text-[11px] font-semibold sm:text-xs">
              <span className="text-slate-500 dark:text-slate-400">บันทึกวันนี้</span>
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                {filledCount}/24 ชม.
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800 sm:mt-2 sm:h-2.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-500"
                style={{ width: `${fillPct}%` }}
              />
            </div>
            <p className="mt-1 truncate text-[10px] font-medium text-emerald-600 dark:text-emerald-400 sm:mt-1.5 sm:text-[11px]">
              ติ๊กเสร็จ {doneCount} ช่วงเวลา
            </p>
          </div>

          <button
            type="button"
            onClick={onJumpToCurrentHour}
            className="flex min-h-[52px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl bg-indigo-600 px-3 py-2 text-white shadow-glow transition hover:bg-indigo-500 active:scale-95 sm:min-h-[48px] sm:flex-row sm:gap-2 sm:px-4"
          >
            <span className="flex items-center gap-1.5 text-xs font-bold sm:text-sm">
              <ArrowDownCircle className="h-4 w-4 shrink-0" />
              <span>ไปชั่วโมงนี้</span>
            </span>
            <span className="font-mono text-[11px] font-semibold text-indigo-100 sm:text-xs">
              ({currentRangeLabel})
            </span>
          </button>
        </div>
      </div>

      {/* Time Zone Switcher Bar: Collapsible Drawer on Mobile, Always Open on Tablet/Desktop */}
      <div className="mt-3.5 border-t border-slate-200/80 pt-3 dark:border-slate-800 sm:mt-5 sm:pt-4">
        {/* Mobile Toggle Row */}
        <button
          type="button"
          onClick={() => setTzDrawerOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-2 rounded-xl bg-slate-100/80 px-3 py-2 text-left text-xs font-bold text-slate-700 transition hover:bg-slate-200/70 dark:bg-slate-950/60 dark:text-slate-200 sm:hidden"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Globe className="h-4 w-4 shrink-0 text-indigo-500" />
            <span className="truncate">{currentTzLabel}</span>
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
              <Lock className="h-2.5 w-2.5" />
              ล็อก
            </span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
              tzDrawerOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {/* Expanded Controls (Always visible on sm+, toggled on mobile) */}
        <div
          className={`${
            tzDrawerOpen ? 'mt-2.5 flex' : 'hidden'
          } flex-col gap-2.5 sm:flex sm:flex-row sm:items-center sm:justify-between sm:gap-3`}
        >
          <div className="hidden items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 sm:flex">
            <Globe className="h-4 w-4 text-indigo-500" />
            <span>เลือก Time Zone</span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              <Lock className="h-3 w-3" />
              ล็อกตรงกับหน้าประวัติ & การเงิน
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {QUICK_ZONES.map((z) => (
              <button
                key={z.value}
                type="button"
                onClick={() => {
                  onChangeTimezone(z.value);
                  setTzDrawerOpen(false);
                }}
                className={`h-9 flex-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-bold transition sm:flex-none sm:px-3 ${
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
              onChange={(e) => {
                onChangeTimezone(e.target.value);
                setTzDrawerOpen(false);
              }}
              className="h-10 w-full max-w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:h-9 sm:w-auto sm:text-xs"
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
