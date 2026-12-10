'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  History as HistoryIcon,
  Lock,
  Save,
  Sparkles,
} from 'lucide-react';
import { HourlyFinanceBox } from '@/components/finance/HourlyFinanceBox';
import { useTimezone } from '@/context/TimezoneContext';
import { useToast } from '@/context/ToastContext';
import { apiFetch, ApiError } from '@/lib/api';
import {
  THAI_DAY_SHORT_BY_INDEX,
  THAI_MONTHS_FULL,
  THAI_MONTHS_SHORT,
  TIMEZONE_OPTIONS,
} from '@/lib/constants';
import { formatThaiFullDate, getTimezoneClockInfo, shiftDateStr } from '@/lib/thaiDate';
import { HourlyDayResponse, HourlyOverviewResponse, HourlySlotItem } from '@/lib/types';

export default function HistoryPage() {
  const { timezone, setTimezone } = useTimezone();
  const { showToast } = useToast();

  const initialClock = useMemo(() => getTimezoneClockInfo(timezone), [timezone]);

  const [selectedYear, setSelectedYear] = useState<number>(initialClock.year);
  const [selectedMonth, setSelectedMonth] = useState<number>(initialClock.month);
  const [selectedDate, setSelectedDate] = useState<string>(initialClock.dateStr);
  const [showAll24Hours, setShowAll24Hours] = useState<boolean>(false);

  const [overview, setOverview] = useState<HourlyOverviewResponse | null>(null);
  const [dayData, setDayData] = useState<HourlyDayResponse | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingDay, setLoadingDay] = useState(true);
  const inspectorRef = useRef<HTMLElement | null>(null);

  const scrollToInspectorOnMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768 && inspectorRef.current) {
      window.setTimeout(() => {
        inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  // Sync today's date cleanly when user switches Time Zone
  useEffect(() => {
    const tzNow = getTimezoneClockInfo(timezone);
    setSelectedYear(tzNow.year);
    setSelectedMonth(tzNow.month);
    setSelectedDate(tzNow.dateStr);
  }, [timezone]);

  const loadOverview = useCallback(
    async (year: number, month: number, tz: string) => {
      setLoadingOverview(true);
      try {
        const res = await apiFetch<HourlyOverviewResponse>(
          `/api/hourly/overview?year=${year}&month=${month}&timezone=${encodeURIComponent(tz)}`
        );
        setOverview(res);
      } catch (err) {
        showToast({
          message: err instanceof ApiError ? err.message : 'โหลดภาพรวมประวัติไม่สำเร็จ',
          type: 'error',
        });
      } finally {
        setLoadingOverview(false);
      }
    },
    [showToast]
  );

  const loadDayDetail = useCallback(
    async (dateStr: string, tz: string) => {
      setLoadingDay(true);
      try {
        const res = await apiFetch<HourlyDayResponse>(
          `/api/hourly/day?date=${encodeURIComponent(dateStr)}&timezone=${encodeURIComponent(tz)}`
        );
        setDayData(res);
        const nextDrafts: Record<number, string> = {};
        for (const s of res.slots) {
          nextDrafts[s.hour] = s.activity;
        }
        setDrafts(nextDrafts);
      } catch (err) {
        showToast({
          message: err instanceof ApiError ? err.message : 'โหลดรายละเอียดวันไม่สำเร็จ',
          type: 'error',
        });
      } finally {
        setLoadingDay(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadOverview(selectedYear, selectedMonth, timezone);
  }, [selectedYear, selectedMonth, timezone, loadOverview]);

  useEffect(() => {
    loadDayDetail(selectedDate, timezone);
  }, [selectedDate, timezone, loadDayDetail]);

  const jumpToDate = (dateStr: string) => {
    const [y, m] = dateStr.split('-').map(Number);
    if (y && m) {
      setSelectedYear(y);
      setSelectedMonth(m);
    }
    setSelectedDate(dateStr);
  };

  const handleSelectYear = (yr: number) => {
    setSelectedYear(yr);
    const currentDay = Number(selectedDate.split('-')[2] || 1);
    const maxDay = new Date(Date.UTC(yr, selectedMonth, 0)).getUTCDate();
    const clampedDay = Math.min(currentDay, maxDay);
    setSelectedDate(
      `${yr}-${String(selectedMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`
    );
  };

  const handleSelectMonth = (m: number) => {
    setSelectedMonth(m);
    const currentDay = Number(selectedDate.split('-')[2] || 1);
    const maxDay = new Date(Date.UTC(selectedYear, m, 0)).getUTCDate();
    const clampedDay = Math.min(currentDay, maxDay);
    setSelectedDate(
      `${selectedYear}-${String(m).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`
    );
  };

  const handleRetroSave = async (
    slot: HourlySlotItem,
    override?: {
      activity?: string;
      isDone?: boolean;
      incomeAmount?: number;
      expenseAmount?: number;
      financeNote?: string | null;
    }
  ) => {
    const nextActivity = (override?.activity ?? drafts[slot.hour] ?? '').trim();
    const nextIsDone = override?.isDone ?? slot.isDone;
    const nextIncome = override?.incomeAmount ?? slot.incomeAmount ?? 0;
    const nextExpense = override?.expenseAmount ?? slot.expenseAmount ?? 0;
    const nextNote =
      override?.financeNote !== undefined ? override.financeNote : (slot.financeNote ?? null);

    if (
      nextActivity === slot.activity &&
      nextIsDone === slot.isDone &&
      nextIncome === (slot.incomeAmount ?? 0) &&
      nextExpense === (slot.expenseAmount ?? 0) &&
      nextNote === (slot.financeNote ?? null)
    ) {
      return;
    }

    try {
      await apiFetch('/api/hourly/slot', {
        method: 'PUT',
        body: JSON.stringify({
          logDate: selectedDate,
          timezone,
          hour: slot.hour,
          activity: nextActivity,
          isDone: nextIsDone,
          tag: slot.tag,
          color: slot.color,
          incomeAmount: nextIncome,
          expenseAmount: nextExpense,
          financeNote: nextNote,
        }),
      });
      showToast({
        message: `อัปเดตช่วง ${slot.startLabel}–${slot.endLabel} น. เรียบร้อยแล้ว`,
        type: 'success',
      });
      await Promise.all([
        loadDayDetail(selectedDate, timezone),
        loadOverview(selectedYear, selectedMonth, timezone),
      ]);
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'อัปเดตบันทึกย้อนหลังไม่สำเร็จ',
        type: 'error',
      });
    }
  };

  const todayStr = overview?.today || initialClock.dateStr;
  const quickJumps = [
    { label: 'วันนี้', date: todayStr },
    { label: 'เมื่อวาน', date: shiftDateStr(todayStr, -1) },
    { label: '3 วันก่อน', date: shiftDateStr(todayStr, -3) },
    { label: '7 วันก่อน', date: shiftDateStr(todayStr, -7) },
  ];

  const getDayTileStyle = (
    filledHours: number,
    doneHours: number,
    isSelected: boolean,
    isFuture: boolean
  ) => {
    if (isSelected) {
      return 'border-indigo-500 bg-indigo-600 text-white shadow-glow ring-4 ring-indigo-500/25 scale-[1.03]';
    }
    if (isFuture) {
      return 'border-slate-200/60 bg-slate-100/50 text-slate-400 dark:border-slate-800/60 dark:bg-slate-900/40 dark:text-slate-600';
    }
    if (filledHours >= 6 || doneHours >= 4) {
      return 'border-emerald-500/50 bg-emerald-500/18 text-emerald-800 hover:border-emerald-500 dark:bg-emerald-500/20 dark:text-emerald-200';
    }
    if (filledHours >= 3) {
      return 'border-teal-500/40 bg-teal-500/12 text-teal-800 hover:border-teal-500 dark:bg-teal-500/15 dark:text-teal-200';
    }
    if (filledHours > 0 || doneHours > 0) {
      return 'border-amber-500/40 bg-amber-500/12 text-amber-800 hover:border-amber-500 dark:bg-amber-500/15 dark:text-amber-200';
    }
    return 'border-slate-200/80 bg-white text-slate-700 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200';
  };

  const displayedSlots = useMemo(() => {
    if (!dayData) return [];
    if (showAll24Hours) return dayData.slots;
    return dayData.slots.filter(
      (s) =>
        s.activity.trim().length > 0 ||
        s.isDone ||
        (s.incomeAmount || 0) > 0 ||
        (s.expenseAmount || 0) > 0
    );
  }, [dayData, showAll24Hours]);

  return (
    <div className="space-y-6">
      {/* Header + Locked Time Zone Bar */}
      <section className="space-y-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            <HistoryIcon className="h-7 w-7 text-indigo-500" />
            <span>ประวัติย้อนหลัง (รายวัน & รายปี)</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            เลือกปี เดือน และวันด้วยปุ่มใหญ่ — ดูย้อนหลังได้ว่าแต่ละชั่วโมง (00:00–24:00) ทำอะไรไปบ้าง
          </p>
        </div>

        {/* Locked Time Zone Banner */}
        <div className="surface-card flex flex-col gap-3 border-emerald-500/30 bg-emerald-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                ล็อกประวัติตาม Time Zone
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {TIMEZONE_OPTIONS.find((t) => t.value === timezone)?.label || timezone}
              </p>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-2">
            <Globe className="h-4 w-4 shrink-0 text-slate-400" />
            <select
              aria-label="เปลี่ยน Time Zone ของประวัติ"
              value={timezone}
              onChange={(e) => {
                setTimezone(e.target.value);
                showToast({
                  message: `เปลี่ยนประวัติและนาฬิกาเป็น Time Zone: ${e.target.value}`,
                  type: 'info',
                });
              }}
              className="h-11 w-full min-w-0 max-w-full flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:w-auto sm:flex-none sm:text-sm"
            >
              {TIMEZONE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Monthly Overview Stats */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="surface-card p-3 sm:p-4">
            <p className="flex items-center gap-1 text-[11px] font-semibold text-indigo-500 sm:text-xs">
              <CalendarCheck2 className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="truncate">บันทึกเดือนนี้</span>
            </p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white sm:text-2xl">
              {overview?.stats.activeDaysInMonth ?? 0}{' '}
              <span className="font-sans text-[11px] font-medium text-slate-500 sm:text-xs">วัน</span>
            </p>
          </div>
          <div className="surface-card p-3 sm:p-4">
            <p className="flex items-center gap-1 text-[11px] font-semibold text-emerald-500 sm:text-xs">
              <Clock className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="truncate">กรอกเดือนนี้</span>
            </p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white sm:text-2xl">
              {overview?.stats.totalHoursInMonth ?? 0}{' '}
              <span className="font-sans text-[11px] font-medium text-slate-500 sm:text-xs">ชม.</span>
            </p>
          </div>
          <div className="surface-card p-3 sm:p-4">
            <p className="flex items-center gap-1 text-[11px] font-semibold text-violet-500 sm:text-xs">
              <Sparkles className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="truncate">สะสมทั้งหมด</span>
            </p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white sm:text-2xl">
              {overview?.stats.totalHoursAllTime ?? 0}{' '}
              <span className="font-sans text-[11px] font-medium text-slate-500 sm:text-xs">ชม.</span>
            </p>
          </div>
        </div>
      </section>

      {/* BIG THUMB-FRIENDLY FILTER CONSOLE (NO TINY CALENDAR!) */}
      <section className="surface-card space-y-6 p-5 sm:p-6">
        {/* 1. Big Quick Jump Pills */}
        <div>
          <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            ทางลัดด่วน (Quick Jump)
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {quickJumps.map((q) => {
              const active = selectedDate === q.date;
              return (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => jumpToDate(q.date)}
                  className={`flex h-12 items-center justify-center rounded-2xl text-base font-bold transition-all active:scale-95 ${
                    active
                      ? 'bg-indigo-600 text-white shadow-glow'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200'
                  }`}
                >
                  {q.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Big Year Selector Buttons */}
        <div>
          <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            เลือกปี (Year)
          </p>
          <div className="flex flex-wrap gap-3">
            {(overview?.availableYears ?? [selectedYear - 1, selectedYear]).map((yr) => {
              const active = yr === selectedYear;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => handleSelectYear(yr)}
                  className={`flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl px-3 text-base font-bold transition-all active:scale-95 sm:h-14 sm:min-w-[140px] sm:flex-none sm:px-5 sm:text-lg ${
                    active
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-glow'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200'
                  }`}
                >
                  <span>ปี {yr + 543}</span>
                  <span className={`text-sm font-medium ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                    ({yr})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Big 12-Month Grid */}
        <div>
          <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            เลือกเดือน (Month) — ปี {selectedYear + 543}
          </p>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
            {THAI_MONTHS_SHORT.map((label, idx) => {
              const monthNum = idx + 1;
              const active = monthNum === selectedMonth;
              const summary = overview?.monthsSummary.find((m) => m.month === monthNum);
              const activeDays = summary?.activeDays ?? 0;

              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => handleSelectMonth(monthNum)}
                  className={`flex min-h-[70px] flex-col items-center justify-center rounded-2xl border p-2.5 transition-all active:scale-95 ${
                    active
                      ? 'border-indigo-500 bg-indigo-600 text-white shadow-glow'
                      : 'border-slate-200/80 bg-white text-slate-800 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-100'
                  }`}
                >
                  <span className="text-base font-bold">{label}</span>
                  <span
                    className={`mt-0.5 text-[11px] font-medium ${
                      active
                        ? 'text-indigo-100'
                        : activeDays > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-400'
                    }`}
                  >
                    {activeDays > 0 ? `${activeDays} วัน` : 'ยังไม่มี'}
                  </span>
                  {activeDays > 0 && !active && (
                    <span className="mt-1 h-1 w-8 rounded-full bg-emerald-500/80" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Big Tactile Day Tiles (1 - 31) */}
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              เลือกวันที่ (Day) — {THAI_MONTHS_FULL[selectedMonth - 1]} {selectedYear + 543}
            </p>
            <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-3 w-3 rounded bg-emerald-500/70" /> 6+ ชม.
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-3 w-3 rounded bg-teal-500/50" /> 3–5 ชม.
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-3 w-3 rounded bg-amber-500/50" /> 1–2 ชม.
              </span>
            </div>
          </div>

          {loadingOverview && !overview ? (
            <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-7 sm:gap-2.5">
              {Array.from({ length: 15 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[64px] animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 sm:h-[70px]"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-7 sm:gap-2.5">
              {(overview?.daysSummary ?? []).map((d) => {
                const isSelected = d.date === selectedDate;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => {
                      setSelectedDate(d.date);
                      scrollToInspectorOnMobile();
                    }}
                    className={`relative flex min-h-[64px] flex-col items-center justify-center rounded-2xl border px-1 py-1.5 transition-all active:scale-95 sm:min-h-[70px] sm:px-2 sm:py-2 ${getDayTileStyle(
                      d.filledHours,
                      d.doneHours,
                      isSelected,
                      d.isFuture
                    )}`}
                  >
                    {d.isToday && (
                      <span
                        className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ${
                          isSelected ? 'bg-white' : 'bg-indigo-500'
                        }`}
                      />
                    )}
                    <span
                      className={`text-[11px] font-semibold ${
                        isSelected ? 'text-indigo-100' : 'opacity-70'
                      }`}
                    >
                      {THAI_DAY_SHORT_BY_INDEX[d.dayOfWeek]}
                    </span>
                    <span className="font-mono text-2xl font-bold leading-tight tabular-nums">
                      {d.day}
                    </span>
                    <span
                      className={`mt-0.5 text-[10px] font-semibold ${
                        isSelected ? 'text-indigo-100' : 'opacity-80'
                      }`}
                    >
                      {d.filledHours > 0 ? `${d.filledHours} ชม.` : d.isToday ? 'วันนี้' : '–'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* SELECTED DAY 24-HOUR HISTORY INSPECTOR */}
      <section ref={inspectorRef} className="surface-card scroll-mt-20 p-4 sm:p-6">
        <div className="mb-5 flex flex-col gap-4 border-b border-slate-200/80 pb-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-indigo-500/12 px-2.5 py-1 text-xs font-bold text-indigo-600 dark:text-indigo-300">
                บันทึก 24 ชั่วโมงของวันที่เลือก
              </span>
              <span className="rounded-lg bg-emerald-500/12 px-2.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                {timezone}
              </span>
            </div>
            <h2 className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
              {formatThaiFullDate(selectedDate)}
            </h2>
            {dayData && (
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                บันทึกไว้{' '}
                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                  {dayData.summary.filledCount} / 24 ชม.
                </span>{' '}
                • ติ๊กเสร็จ{' '}
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {dayData.summary.doneCount} ชม.
                </span>
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => jumpToDate(shiftDateStr(selectedDate, -1))}
              className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm font-bold text-slate-700 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 sm:flex-none"
            >
              <ChevronLeft className="h-5 w-5" />
              <span>วันก่อน</span>
            </button>
            <button
              type="button"
              onClick={() => jumpToDate(shiftDateStr(selectedDate, 1))}
              className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm font-bold text-slate-700 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 sm:flex-none"
            >
              <span>วันถัดไป</span>
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Toggle: Filled Hours Only vs Full 00:00 - 24:00 */}
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setShowAll24Hours(false)}
            className={`h-11 rounded-xl px-2 text-xs font-bold transition sm:text-sm ${
              !showAll24Hours
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300'
            }`}
          >
            ที่บันทึก ({dayData?.summary.filledCount ?? 0} ชม.)
          </button>
          <button
            type="button"
            onClick={() => setShowAll24Hours(true)}
            className={`h-11 rounded-xl px-2 text-xs font-bold transition sm:text-sm ${
              showAll24Hours
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300'
            }`}
          >
            ครบ 00:00–24:00
          </button>
        </div>

        {loadingDay ? (
          <div className="space-y-3">
            <div className="h-16 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
            <div className="h-16 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
          </div>
        ) : displayedSlots.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center dark:border-slate-700">
            <p className="text-base font-bold text-slate-700 dark:text-slate-200">
              ยังไม่ได้กรอกบันทึกในวันที่เลือก ({timezone})
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              กดปุ่ม &ldquo;ดูครบ 00:00 – 24:00&rdquo; ด้านบน เพื่อกรอกบันทึกย้อนหลังของวันนี้ได้เลยครับ
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {displayedSlots.map((slot) => {
              const draft = drafts[slot.hour] ?? '';
              const isDirty = draft.trim() !== slot.activity;

              return (
                <div
                  key={slot.hour}
                  className={`relative overflow-hidden rounded-2xl border p-3.5 transition ${
                    slot.isDone
                      ? 'border-emerald-500/35 bg-emerald-50/45 dark:border-emerald-500/25 dark:bg-emerald-950/15'
                      : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-950/40'
                  }`}
                >
                  <div
                    className="absolute inset-y-0 left-0 w-1.5"
                    style={{
                      backgroundColor: slot.isDone
                        ? '#10b981'
                        : slot.activity
                          ? slot.color
                          : 'transparent',
                    }}
                  />

                  <div className="flex flex-col gap-3 pl-2 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-2 sm:w-32 sm:shrink-0 sm:flex-col sm:items-start">
                      <span className="font-mono text-base font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                        {slot.startLabel} – {slot.endLabel}
                      </span>
                      {slot.tag && (
                        <span
                          className="rounded-lg px-2 py-0.5 text-[11px] font-semibold text-white"
                          style={{ backgroundColor: slot.color }}
                        >
                          {slot.tag}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <input
                        type="text"
                        value={draft}
                        onChange={(e) =>
                          setDrafts((prev) => ({ ...prev, [slot.hour]: e.target.value }))
                        }
                        onBlur={() => handleRetroSave(slot)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur();
                        }}
                        placeholder={`บันทึกย้อนหลังช่วง ${slot.startLabel} – ${slot.endLabel} น.`}
                        className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700/80 dark:bg-slate-900 dark:text-white"
                      />
                      <HourlyFinanceBox
                        incomeAmount={slot.incomeAmount || 0}
                        expenseAmount={slot.expenseAmount || 0}
                        financeNote={slot.financeNote ?? null}
                        onSave={(patch) => handleRetroSave(slot, patch)}
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2 sm:shrink-0">
                      {isDirty && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleRetroSave(slot)}
                          className="flex h-11 items-center gap-1 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white"
                        >
                          <Save className="h-4 w-4" />
                          <span>บันทึก</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleRetroSave(slot, {
                            activity: draft.trim() || slot.activity || 'ทำกิจกรรมแล้ว',
                            isDone: !slot.isDone,
                          })
                        }
                        title={slot.isDone ? 'ยกเลิกติ๊กเสร็จ' : 'ติ๊กเสร็จย้อนหลัง'}
                        className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 transition active:scale-90 ${
                          slot.isDone
                            ? 'border-emerald-500 bg-emerald-500 text-white shadow-glow-emerald'
                            : 'border-slate-300 bg-slate-50 text-transparent hover:border-indigo-500 dark:border-slate-700 dark:bg-slate-900'
                        }`}
                      >
                        <Check className="h-5 w-5 stroke-[3]" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
