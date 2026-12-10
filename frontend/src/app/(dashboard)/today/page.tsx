'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  BarChart3,
  Check,
  Clock,
  ListChecks,
  Loader2,
  Save,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { formatBaht, HourlyFinanceBox } from '@/components/finance/HourlyFinanceBox';
import { LiveClockHeader } from '@/components/today/LiveClockHeader';
import { TodayActivitiesPanel } from '@/components/today/TodayActivitiesPanel';
import { useTimezone } from '@/context/TimezoneContext';
import { useToast } from '@/context/ToastContext';
import { apiFetch, ApiError } from '@/lib/api';
import { HOURLY_QUICK_TAGS } from '@/lib/constants';
import { getTimezoneClockInfo, TimezoneClockInfo } from '@/lib/thaiDate';
import { HourlyDayResponse, HourlySlotItem, TodayResponse } from '@/lib/types';

type PeriodFilter = 'all' | 'night' | 'morning' | 'afternoon' | 'evening';
type MobileSection = 'activities' | 'hourly';

const PERIOD_FILTERS: Array<{ id: PeriodFilter; label: string; range: [number, number] }> = [
  { id: 'all', label: 'ครบ 24 ชม.', range: [0, 23] },
  { id: 'night', label: 'ดึก 00–05', range: [0, 5] },
  { id: 'morning', label: 'เช้า 06–11', range: [6, 11] },
  { id: 'afternoon', label: 'บ่าย 12–17', range: [12, 17] },
  { id: 'evening', label: 'ค่ำ 18–23', range: [18, 23] },
];

export default function TodayPage() {
  const { timezone, setTimezone } = useTimezone();
  const { showToast } = useToast();

  const [clock, setClock] = useState<TimezoneClockInfo>(() => getTimezoneClockInfo(timezone));
  const [slots, setSlots] = useState<HourlySlotItem[]>([]);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [todayActivities, setTodayActivities] = useState<TodayResponse | null>(null);
  const [loadingActivities, setLoadingActivities] = useState(true);
  const [savingHour, setSavingHour] = useState<number | null>(null);
  const [savedHour, setSavedHour] = useState<number | null>(null);
  const [focusedHour, setFocusedHour] = useState<number | null>(null);
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all');
  const [mobileSection, setMobileSection] = useState<MobileSection>('activities');
  const [loadingHourly, setLoadingHourly] = useState(true);

  const slotRefs = useRef<Record<number, HTMLDivElement | null>>({});

  // Tick real-time clock every second locked to active Time Zone
  useEffect(() => {
    const tick = () => setClock(getTimezoneClockInfo(timezone, new Date()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [timezone]);

  const activeDate = clock.dateStr;

  const loadDaySlots = useCallback(
    async (dateStr: string, tz: string) => {
      setLoadingHourly(true);
      try {
        const res = await apiFetch<HourlyDayResponse>(
          `/api/hourly/day?date=${encodeURIComponent(dateStr)}&timezone=${encodeURIComponent(tz)}`
        );
        setSlots(res.slots);
        const nextDrafts: Record<number, string> = {};
        for (const s of res.slots) {
          nextDrafts[s.hour] = s.activity;
        }
        setDrafts(nextDrafts);
      } catch (err) {
        showToast({
          message: err instanceof ApiError ? err.message : 'โหลดสล็อต 24 ชม. ไม่สำเร็จ',
          type: 'error',
        });
      } finally {
        setLoadingHourly(false);
      }
    },
    [showToast]
  );

  const loadTodayActivities = useCallback(
    async (tz: string) => {
      setLoadingActivities(true);
      try {
        const res = await apiFetch<TodayResponse>(
          `/api/routines/today?timezone=${encodeURIComponent(tz)}`
        );
        setTodayActivities(res);
      } catch (err) {
        showToast({
          message: err instanceof ApiError ? err.message : 'โหลดกิจกรรมวันนี้ไม่สำเร็จ',
          type: 'error',
        });
      } finally {
        setLoadingActivities(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadDaySlots(activeDate, timezone);
    loadTodayActivities(timezone);
  }, [activeDate, timezone, loadDaySlots, loadTodayActivities]);

  const saveSlot = async (
    hour: number,
    override?: {
      activity?: string;
      isDone?: boolean;
      tag?: string | null;
      color?: string;
      incomeAmount?: number;
      expenseAmount?: number;
      financeNote?: string | null;
    }
  ) => {
    const current = slots.find((s) => s.hour === hour);
    const nextActivity = (override?.activity ?? drafts[hour] ?? '').trim();
    const nextIsDone = override?.isDone ?? current?.isDone ?? false;
    const nextTag = override?.tag !== undefined ? override.tag : (current?.tag ?? null);
    const nextColor = override?.color ?? current?.color ?? '#6366f1';
    const nextIncome = override?.incomeAmount ?? current?.incomeAmount ?? 0;
    const nextExpense = override?.expenseAmount ?? current?.expenseAmount ?? 0;
    const nextFinanceNote =
      override?.financeNote !== undefined ? override.financeNote : (current?.financeNote ?? null);

    if (override?.activity !== undefined) {
      setDrafts((prev) => ({ ...prev, [hour]: nextActivity }));
    }

    if (
      current &&
      current.activity === nextActivity &&
      current.isDone === nextIsDone &&
      current.tag === nextTag &&
      current.color === nextColor &&
      current.incomeAmount === nextIncome &&
      current.expenseAmount === nextExpense &&
      current.financeNote === nextFinanceNote
    ) {
      return;
    }

    setSavingHour(hour);
    setSlots((prev) =>
      prev.map((s) =>
        s.hour === hour
          ? {
              ...s,
              activity: nextActivity,
              isDone: nextIsDone,
              tag: nextTag,
              color: nextColor,
              incomeAmount: nextIncome,
              expenseAmount: nextExpense,
              financeNote: nextFinanceNote,
            }
          : s
      )
    );
    setDrafts((prev) => ({ ...prev, [hour]: nextActivity }));

    try {
      const res = await apiFetch<{ cleared: boolean; slot: HourlySlotItem }>('/api/hourly/slot', {
        method: 'PUT',
        body: JSON.stringify({
          logDate: activeDate,
          timezone,
          hour,
          activity: nextActivity,
          isDone: nextIsDone,
          tag: nextTag,
          color: nextColor,
          incomeAmount: nextIncome,
          expenseAmount: nextExpense,
          financeNote: nextFinanceNote,
        }),
      });

      setSlots((prev) =>
        prev.map((s) =>
          s.hour === hour
            ? {
                ...s,
                ...res.slot,
                routineHints: s.routineHints,
              }
            : s
        )
      );
      setSavedHour(hour);
      window.setTimeout(() => {
        setSavedHour((curr) => (curr === hour ? null : curr));
      }, 1500);
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'บันทึกชั่วโมงนี้ไม่สำเร็จ',
        type: 'error',
      });
      await loadDaySlots(activeDate, timezone);
    } finally {
      setSavingHour((curr) => (curr === hour ? null : curr));
    }
  };

  const handleJumpToCurrentHour = () => {
    setMobileSection('hourly');
    setPeriodFilter('all');
    window.setTimeout(() => {
      const el = slotRefs.current[clock.hour];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
  };

  const handleTimezoneChange = (tz: string) => {
    setTimezone(tz);
    showToast({ message: `เปลี่ยน Time Zone เป็น ${tz} (ล็อกกับหน้าประวัติแล้ว)`, type: 'info' });
  };

  const visibleSlots = useMemo(() => {
    const def = PERIOD_FILTERS.find((p) => p.id === periodFilter) ?? PERIOD_FILTERS[0];
    return slots.filter((s) => s.hour >= def.range[0] && s.hour <= def.range[1]);
  }, [slots, periodFilter]);

  const filledCount = useMemo(
    () =>
      slots.filter(
        (s) =>
          (drafts[s.hour] ?? s.activity).trim().length > 0 ||
          s.incomeAmount > 0 ||
          s.expenseAmount > 0
      ).length,
    [slots, drafts]
  );
  const doneCount = useMemo(() => slots.filter((s) => s.isDone).length, [slots]);
  const todayIncome = useMemo(() => slots.reduce((sum, s) => sum + (s.incomeAmount || 0), 0), [slots]);
  const todayExpense = useMemo(() => slots.reduce((sum, s) => sum + (s.expenseAmount || 0), 0), [slots]);
  const todayNet = todayIncome - todayExpense;

  return (
    <div className="space-y-5">
      {/* Live Analog + Digital Clock + Time Zone Bar */}
      <LiveClockHeader
        clock={clock}
        timezone={timezone}
        onChangeTimezone={handleTimezoneChange}
        filledCount={filledCount}
        doneCount={doneCount}
        onJumpToCurrentHour={handleJumpToCurrentHour}
      />

      {/* Sticky Mobile & iPad Portrait Section Switcher */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 -mx-3 bg-[#f7f4ee]/95 px-3 py-1.5 backdrop-blur-md dark:bg-[#0c1320]/95 sm:top-[calc(4rem+env(safe-area-inset-top))] lg:hidden">
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#e3ddd3] bg-[#fffefb]/95 p-1.5 shadow-sm dark:border-[#213048] dark:bg-[#121c2d]/95">
          <button
            type="button"
            onClick={() => setMobileSection('activities')}
            className={`flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-all sm:h-12 sm:text-sm ${
              mobileSection === 'activities'
                ? 'bg-indigo-600 text-white shadow-glow'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ListChecks className="h-4 w-4 shrink-0" />
            <span className="truncate">กิจกรรมวันนี้ ({todayActivities?.summary.totalCount ?? 0})</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileSection('hourly')}
            className={`flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-all sm:h-12 sm:text-sm ${
              mobileSection === 'hourly'
                ? 'bg-indigo-600 text-white shadow-glow'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Clock className="h-4 w-4 shrink-0" />
            <span className="truncate">สล็อต 00:00–24:00</span>
          </button>
        </div>
      </div>

      {/* Responsive Grid: Stacked with toggle on Phone/iPad Portrait, 2-Column Bento on iPad Landscape/Laptop/Desktop */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN (5 cols on lg+): Today's Activities with Per-Day Time & LINE Notification Overrides */}
        <div
          className={`lg:col-span-5 lg:sticky lg:top-20 ${
            mobileSection === 'activities' ? 'block' : 'hidden lg:block'
          }`}
        >
          <TodayActivitiesPanel
            data={todayActivities}
            loading={loadingActivities}
            timezone={timezone}
            onRefresh={() => loadTodayActivities(timezone)}
          />
        </div>

        {/* RIGHT COLUMN (7 cols on lg+): 24-Hour Interactive Slots (00:00 – 24:00) + Hourly Finance */}
        <div
          className={`space-y-4 lg:col-span-7 ${
            mobileSection === 'hourly' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* Today's Cashflow Summary Strip (Balanced Grid on Mobile, Compact Bar on Desktop) */}
          <div className="surface-card flex flex-col gap-2.5 p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-bold sm:flex sm:flex-wrap sm:items-center sm:gap-2 sm:text-left sm:text-xs">
              <span className="flex flex-col items-center justify-center gap-0.5 rounded-xl bg-emerald-500/12 px-2 py-1.5 font-mono text-emerald-700 dark:text-emerald-300 sm:flex-row sm:gap-1 sm:px-2.5">
                <span className="inline-flex items-center gap-1 font-sans text-[10px] opacity-80 sm:text-xs">
                  <ArrowUpCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  รับ
                </span>
                <span className="tabular-nums">+{formatBaht(todayIncome)}</span>
              </span>
              <span className="flex flex-col items-center justify-center gap-0.5 rounded-xl bg-rose-500/12 px-2 py-1.5 font-mono text-rose-600 dark:text-rose-300 sm:flex-row sm:gap-1 sm:px-2.5">
                <span className="inline-flex items-center gap-1 font-sans text-[10px] opacity-80 sm:text-xs">
                  <ArrowDownCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  จ่าย
                </span>
                <span className="tabular-nums">-{formatBaht(todayExpense)}</span>
              </span>
              <span
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 font-mono sm:flex-row sm:gap-1 sm:px-2.5 ${
                  todayNet >= 0
                    ? 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                <span className="inline-flex items-center gap-1 font-sans text-[10px] opacity-80 sm:text-xs">
                  <Wallet className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  สุทธิ
                </span>
                <span className="tabular-nums">
                  {todayNet >= 0 ? '+' : '-'}
                  {formatBaht(todayNet)}
                </span>
              </span>
            </div>

            <Link
              href="/finance"
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-500 sm:h-9 sm:w-auto"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>ดูกราฟ 7 วัน / 2 ปี</span>
            </Link>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex w-full gap-2 overflow-x-auto pb-1 no-scrollbar sm:w-auto">
              {PERIOD_FILTERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriodFilter(p.id)}
                  className={`h-11 shrink-0 rounded-2xl px-3.5 text-xs font-bold transition-all active:scale-95 sm:text-sm ${
                    periodFilter === p.id
                      ? 'bg-indigo-600 text-white shadow-glow'
                      : 'border border-slate-200/80 bg-white text-slate-600 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {loadingHourly ? (
            <div className="space-y-2.5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-20 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60"
                />
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleSlots.map((slot) => {
                const isCurrentHour = slot.hour === clock.hour;
                const draftVal = drafts[slot.hour] ?? '';
                const hasContent = draftVal.trim().length > 0;
                const isDirty = draftVal.trim() !== slot.activity;
                const isSaving = savingHour === slot.hour;
                const isJustSaved = savedHour === slot.hour;
                const isFocused = focusedHour === slot.hour;

                return (
                  <div
                    key={slot.hour}
                    ref={(el) => {
                      slotRefs.current[slot.hour] = el;
                    }}
                    className={`surface-card relative overflow-hidden p-3.5 transition-all ${
                      isCurrentHour
                        ? 'border-indigo-500 ring-2 ring-indigo-500/25 dark:border-indigo-400'
                        : slot.isDone
                          ? 'border-emerald-500/35 bg-emerald-50/45 dark:border-emerald-500/25 dark:bg-emerald-950/15'
                          : hasContent
                            ? 'border-slate-300/90 dark:border-slate-700'
                            : 'opacity-90 hover:opacity-100'
                    }`}
                  >
                    <div
                      className="absolute inset-y-0 left-0 w-1.5"
                      style={{
                        backgroundColor: isCurrentHour
                          ? '#6366f1'
                          : slot.isDone
                            ? '#10b981'
                            : hasContent
                              ? slot.color
                              : 'transparent',
                      }}
                    />

                    <div className="flex flex-col gap-3 pl-2 sm:flex-row sm:items-center">
                      {/* Time Label */}
                      <div className="flex items-center justify-between sm:w-28 sm:shrink-0 sm:flex-col sm:items-start">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-mono text-base font-bold tabular-nums ${
                              isCurrentHour
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {slot.startLabel}
                          </span>
                          <span className="font-mono text-xs text-slate-400">–{slot.endLabel}</span>
                        </div>

                        {isCurrentHour ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
                            ชั่วโมงนี้
                          </span>
                        ) : slot.tag ? (
                          <span
                            className="rounded-lg px-2 py-0.5 text-[10px] font-semibold text-white"
                            style={{ backgroundColor: slot.color }}
                          >
                            {slot.tag}
                          </span>
                        ) : null}
                      </div>

                      {/* Activity Input */}
                      <div className="min-w-0 flex-1">
                        <div className="relative flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={240}
                            value={draftVal}
                            onFocus={() => setFocusedHour(slot.hour)}
                            onChange={(e) =>
                              setDrafts((prev) => ({ ...prev, [slot.hour]: e.target.value }))
                            }
                            onBlur={() => {
                              saveSlot(slot.hour);
                              window.setTimeout(() => {
                                setFocusedHour((curr) => (curr === slot.hour ? null : curr));
                              }, 180);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') e.currentTarget.blur();
                            }}
                            placeholder={`ทำอะไรในช่วง ${slot.startLabel} – ${slot.endLabel} น.`}
                            className={`h-11 w-full rounded-xl border px-3.5 pr-9 text-sm font-medium outline-none transition ${
                              slot.isDone
                                ? 'border-emerald-500/30 bg-white/80 text-slate-500 line-through dark:bg-slate-950/50 dark:text-slate-400'
                                : 'border-slate-200 bg-slate-50 text-slate-900 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-white dark:focus:bg-slate-950'
                            }`}
                          />

                          {hasContent && (
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() =>
                                saveSlot(slot.hour, { activity: '', isDone: false, tag: null })
                              }
                              title="ล้างช่องนี้"
                              aria-label="ล้างช่องนี้"
                              className="absolute right-2 rounded-lg p-1 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                          {isSaving && (
                            <span className="inline-flex items-center gap-1 font-semibold text-indigo-500">
                              <Loader2 className="h-3 w-3 animate-spin" /> กำลังบันทึก...
                            </span>
                          )}
                          {isJustSaved && !isSaving && (
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              ✓ บันทึกแล้ว
                            </span>
                          )}
                          {slot.routineHints && slot.routineHints.length > 0 && !hasContent && (
                            <div className="flex flex-wrap gap-1">
                              {slot.routineHints.map((hint) => (
                                <button
                                  key={hint.id}
                                  type="button"
                                  onClick={() =>
                                    saveSlot(slot.hour, {
                                      activity: `${hint.title} (${hint.startTime}–${hint.endTime})`,
                                      tag: hint.category,
                                      color: hint.color,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-semibold text-indigo-600 dark:text-indigo-300"
                                >
                                  <Sparkles className="h-3 w-3" />
                                  <span>+ {hint.title}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {isFocused && (
                          <div className="mt-2 flex flex-wrap gap-1.5 animate-fade-up">
                            {HOURLY_QUICK_TAGS.map((qt) => (
                              <button
                                key={qt.label}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  saveSlot(slot.hour, {
                                    activity: qt.label,
                                    tag: qt.label,
                                    color: qt.color,
                                  });
                                }}
                                className={`rounded-xl border px-2.5 py-1 text-xs font-semibold transition active:scale-95 ${
                                  draftVal.trim() === qt.label
                                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                                }`}
                              >
                                + {qt.label}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Dedicated Income / Expense Frame Directly Under Every Hour */}
                        <HourlyFinanceBox
                          incomeAmount={slot.incomeAmount || 0}
                          expenseAmount={slot.expenseAmount || 0}
                          financeNote={slot.financeNote ?? null}
                          onSave={(patch) => saveSlot(slot.hour, patch)}
                        />
                      </div>

                      {/* Save & Check */}
                      <div className="flex items-center justify-end gap-2 sm:shrink-0">
                        {isDirty && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => saveSlot(slot.hour)}
                            className="flex h-11 items-center gap-1 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white"
                          >
                            <Save className="h-4 w-4" />
                            <span>บันทึก</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            saveSlot(slot.hour, {
                              activity: draftVal.trim() || slot.activity || 'ทำกิจกรรมแล้ว',
                              isDone: !slot.isDone,
                            })
                          }
                          title={slot.isDone ? 'ยกเลิกติ๊กเสร็จ' : 'ติ๊กเช็กว่าชั่วโมงนี้ทำแล้ว'}
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 transition-all active:scale-90 ${
                            slot.isDone
                              ? 'animate-pop-check border-emerald-500 bg-emerald-500 text-white shadow-glow-emerald'
                              : 'border-slate-300 bg-slate-50 text-transparent hover:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60'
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
        </div>
      </div>
    </div>
  );
}
