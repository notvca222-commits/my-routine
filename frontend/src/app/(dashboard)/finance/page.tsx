'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  BarChart3,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  Lock,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  FinanceBarChart,
  FinanceChartBarItem,
  formatCompactBaht,
} from '@/components/finance/FinanceBarChart';
import { formatBaht, HourlyFinanceBox } from '@/components/finance/HourlyFinanceBox';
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
import {
  Finance2YearsResponse,
  Finance7DaysResponse,
  HourlyDayResponse,
  HourlySlotItem,
} from '@/lib/types';

type FinanceTab = '7days' | '2years';
type TwoYearChartMode = '12months' | '24months';

export default function FinancePage() {
  const { timezone, setTimezone } = useTimezone();
  const { showToast } = useToast();

  const initialClock = useMemo(() => getTimezoneClockInfo(timezone), [timezone]);

  const [activeTab, setActiveTab] = useState<FinanceTab>('7days');
  const [chartMode2Y, setChartMode2Y] = useState<TwoYearChartMode>('12months');

  // View 1 (Last 7 Days) state
  const [data7Days, setData7Days] = useState<Finance7DaysResponse | null>(null);
  const [loading7Days, setLoading7Days] = useState(true);
  const [selected7Date, setSelected7Date] = useState<string>(initialClock.dateStr);

  // View 2 (Within 2 Years) state — mirrors /history large filter console
  const [selectedYear, setSelectedYear] = useState<number>(initialClock.year);
  const [selectedMonth, setSelectedMonth] = useState<number>(initialClock.month);
  const [selected2YDate, setSelected2YDate] = useState<string>(initialClock.dateStr);
  const [data2Years, setData2Years] = useState<Finance2YearsResponse | null>(null);
  const [loading2Years, setLoading2Years] = useState(true);

  // Selected Day 24-Hour Finance Inspector
  const [dayData, setDayData] = useState<HourlyDayResponse | null>(null);
  const [loadingDay, setLoadingDay] = useState(true);
  const [showAll24Hours, setShowAll24Hours] = useState(false);
  const inspectorRef = useRef<HTMLElement | null>(null);

  const scrollToInspectorOnMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768 && inspectorRef.current) {
      window.setTimeout(() => {
        inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const inspectedDate = activeTab === '7days' ? selected7Date : selected2YDate;

  // Sync dates cleanly when user switches Time Zone
  useEffect(() => {
    const tzNow = getTimezoneClockInfo(timezone);
    setSelected7Date(tzNow.dateStr);
    setSelectedYear(tzNow.year);
    setSelectedMonth(tzNow.month);
    setSelected2YDate(tzNow.dateStr);
  }, [timezone]);

  const load7Days = useCallback(
    async (tz: string) => {
      setLoading7Days(true);
      try {
        const res = await apiFetch<Finance7DaysResponse>(
          `/api/finance/7days?timezone=${encodeURIComponent(tz)}`
        );
        setData7Days(res);
        setSelected7Date((prev) =>
          res.days.some((d) => d.date === prev) ? prev : res.today
        );
      } catch (err) {
        showToast({
          message: err instanceof ApiError ? err.message : 'โหลดกราฟ 7 วันไม่สำเร็จ',
          type: 'error',
        });
      } finally {
        setLoading7Days(false);
      }
    },
    [showToast]
  );

  const load2Years = useCallback(
    async (year: number, month: number, tz: string) => {
      setLoading2Years(true);
      try {
        const res = await apiFetch<Finance2YearsResponse>(
          `/api/finance/2years?year=${year}&month=${month}&timezone=${encodeURIComponent(tz)}`
        );
        setData2Years(res);
      } catch (err) {
        showToast({
          message: err instanceof ApiError ? err.message : 'โหลดกราฟ 2 ปีไม่สำเร็จ',
          type: 'error',
        });
      } finally {
        setLoading2Years(false);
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
      } catch (err) {
        showToast({
          message: err instanceof ApiError ? err.message : 'โหลดรายการเงินของวันที่เลือกไม่สำเร็จ',
          type: 'error',
        });
      } finally {
        setLoadingDay(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    load7Days(timezone);
  }, [timezone, load7Days]);

  useEffect(() => {
    load2Years(selectedYear, selectedMonth, timezone);
  }, [selectedYear, selectedMonth, timezone, load2Years]);

  useEffect(() => {
    loadDayDetail(inspectedDate, timezone);
  }, [inspectedDate, timezone, loadDayDetail]);

  const jump2YToDate = (dateStr: string) => {
    const [y, m] = dateStr.split('-').map(Number);
    if (y && m) {
      setSelectedYear(y);
      setSelectedMonth(m);
    }
    setSelected2YDate(dateStr);
  };

  const handleSelectYear = (yr: number) => {
    setSelectedYear(yr);
    const currentDay = Number(selected2YDate.split('-')[2] || 1);
    const maxDay = new Date(Date.UTC(yr, selectedMonth, 0)).getUTCDate();
    const clampedDay = Math.min(currentDay, maxDay);
    setSelected2YDate(
      `${yr}-${String(selectedMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`
    );
  };

  const handleSelectMonth = (m: number) => {
    setSelectedMonth(m);
    const currentDay = Number(selected2YDate.split('-')[2] || 1);
    const maxDay = new Date(Date.UTC(selectedYear, m, 0)).getUTCDate();
    const clampedDay = Math.min(currentDay, maxDay);
    setSelected2YDate(
      `${selectedYear}-${String(m).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`
    );
  };

  const handleSaveSlotFinance = async (
    slot: HourlySlotItem,
    patch: { incomeAmount: number; expenseAmount: number; financeNote: string | null }
  ) => {
    try {
      await apiFetch('/api/hourly/slot', {
        method: 'PUT',
        body: JSON.stringify({
          logDate: inspectedDate,
          timezone,
          hour: slot.hour,
          activity: slot.activity,
          isDone: slot.isDone,
          tag: slot.tag,
          color: slot.color,
          incomeAmount: patch.incomeAmount,
          expenseAmount: patch.expenseAmount,
          financeNote: patch.financeNote,
        }),
      });
      showToast({
        message: `บันทึกรายรับรายจ่ายช่วง ${slot.startLabel}–${slot.endLabel} น. เรียบร้อย`,
        type: 'success',
      });
      await Promise.all([
        loadDayDetail(inspectedDate, timezone),
        load7Days(timezone),
        load2Years(selectedYear, selectedMonth, timezone),
      ]);
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'บันทึกรายรับรายจ่ายไม่สำเร็จ',
        type: 'error',
      });
    }
  };

  // Build Chart Items for View 1 (7 Days)
  const chartItems7Days: FinanceChartBarItem[] = useMemo(() => {
    return (data7Days?.days ?? []).map((d) => ({
      key: d.date,
      label: THAI_DAY_SHORT_BY_INDEX[d.dayOfWeek],
      subLabel: String(d.day),
      fullTitle: `${d.dayNameThai}ที่ ${d.day}${d.isToday ? ' (วันนี้)' : ''}`,
      income: d.income,
      expense: d.expense,
      isCurrent: d.isToday,
    }));
  }, [data7Days]);

  // Build Chart Items for View 2 (12 Months OR 24 Months across 2 Years)
  const chartItems2Years: FinanceChartBarItem[] = useMemo(() => {
    if (!data2Years) return [];
    if (chartMode2Y === '24months') {
      return data2Years.twoYearMonths.map((m) => ({
        key: `${m.year}-${String(m.month).padStart(2, '0')}`,
        label: THAI_MONTHS_SHORT[m.month - 1],
        subLabel: String((m.year + 543) % 100),
        fullTitle: `${THAI_MONTHS_FULL[m.month - 1]} ${m.year + 543}`,
        income: m.income,
        expense: m.expense,
        isCurrent: m.year === selectedYear && m.month === selectedMonth,
      }));
    }
    return data2Years.monthsSummary.map((m) => ({
      key: `${selectedYear}-${String(m.month).padStart(2, '0')}`,
      label: THAI_MONTHS_SHORT[m.month - 1],
      subLabel: m.activeDays > 0 ? `${m.activeDays}ว.` : undefined,
      fullTitle: `${THAI_MONTHS_FULL[m.month - 1]} ${selectedYear + 543}`,
      income: m.income,
      expense: m.expense,
      isCurrent: m.month === selectedMonth,
    }));
  }, [data2Years, chartMode2Y, selectedYear, selectedMonth]);

  const selected2YMonthKey = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;

  const handleSelect2YChartBar = (key: string) => {
    const [yrStr, moStr] = key.split('-');
    const yr = Number(yrStr);
    const mo = Number(moStr);
    if (!yr || !mo) return;
    setSelectedYear(yr);
    setSelectedMonth(mo);
    const currentDay = Number(selected2YDate.split('-')[2] || 1);
    const maxDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
    const clampedDay = Math.min(currentDay, maxDay);
    setSelected2YDate(
      `${yr}-${String(mo).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`
    );
  };

  const todayStr = data2Years?.today || data7Days?.today || initialClock.dateStr;
  const quickJumps = [
    { label: 'วันนี้', date: todayStr },
    { label: 'เมื่อวาน', date: shiftDateStr(todayStr, -1) },
    { label: '3 วันก่อน', date: shiftDateStr(todayStr, -3) },
    { label: '7 วันก่อน', date: shiftDateStr(todayStr, -7) },
  ];

  const getFinanceDayTileStyle = (
    income: number,
    expense: number,
    isSelected: boolean,
    isFuture: boolean
  ) => {
    if (isSelected) {
      return 'border-indigo-500 bg-indigo-600 text-white shadow-glow ring-4 ring-indigo-500/25 scale-[1.03]';
    }
    if (isFuture) {
      return 'border-slate-200/60 bg-slate-100/50 text-slate-400 dark:border-slate-800/60 dark:bg-slate-900/40 dark:text-slate-600';
    }
    const hasActivity = income > 0 || expense > 0;
    if (!hasActivity) {
      return 'border-slate-200/80 bg-white text-slate-700 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200';
    }
    const net = income - expense;
    if (net > 0) {
      return 'border-emerald-500/50 bg-emerald-500/15 text-emerald-800 hover:border-emerald-500 dark:bg-emerald-500/20 dark:text-emerald-200';
    }
    if (net < 0) {
      return 'border-rose-500/45 bg-rose-500/12 text-rose-800 hover:border-rose-500 dark:bg-rose-500/18 dark:text-rose-200';
    }
    return 'border-amber-500/45 bg-amber-500/12 text-amber-800 hover:border-amber-500 dark:bg-amber-500/18 dark:text-amber-200';
  };

  const financeSlotsCount = useMemo(() => {
    if (!dayData) return 0;
    return dayData.slots.filter((s) => (s.incomeAmount || 0) > 0 || (s.expenseAmount || 0) > 0)
      .length;
  }, [dayData]);

  const displayedSlots = useMemo(() => {
    if (!dayData) return [];
    if (showAll24Hours) return dayData.slots;
    return dayData.slots.filter((s) => (s.incomeAmount || 0) > 0 || (s.expenseAmount || 0) > 0);
  }, [dayData, showAll24Hours]);

  return (
    <div className="space-y-6">
      {/* Header + Locked Time Zone Bar + Big 2-Page Switcher */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
              <Wallet className="h-7 w-7 text-emerald-500" />
              <span>กราฟ & ประวัติรายรับรายจ่าย</span>
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              สรุปยอดเงินที่จดไว้ใต้แต่ละชั่วโมง (00:00–24:00) แยกดูได้ทั้งแบบ 7 วันล่าสุด และย้อนหลัง 2 ปี
            </p>
          </div>
          <Link
            href="/today"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-indigo-500/30 bg-indigo-500/10 px-4 text-sm font-bold text-indigo-600 transition hover:bg-indigo-500/20 dark:text-indigo-300"
          >
            <Clock className="h-4 w-4" />
            <span>ไปจดเพิ่มในหน้าวันนี้</span>
          </Link>
        </div>

        {/* Locked Time Zone Banner (Matches /history) */}
        <div className="surface-card flex flex-col gap-3 border-emerald-500/30 bg-emerald-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                ล็อกยอดเงินตาม Time Zone
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {TIMEZONE_OPTIONS.find((t) => t.value === timezone)?.label || timezone}
              </p>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-2">
            <Globe className="h-4 w-4 shrink-0 text-slate-400" />
            <select
              aria-label="เปลี่ยน Time Zone ของรายรับรายจ่าย"
              value={timezone}
              onChange={(e) => {
                setTimezone(e.target.value);
                showToast({
                  message: `เปลี่ยนกราฟเงินและนาฬิกาเป็น Time Zone: ${e.target.value}`,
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

        {/* BIG 2-PAGE SWITCHER: หน้า 1 (ภายใน 7 วัน) vs หน้า 2 (ภายใน 2 ปี) */}
        <div className="surface-card grid grid-cols-2 gap-2 p-2">
          <button
            type="button"
            onClick={() => setActiveTab('7days')}
            className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-2xl px-3 py-2 text-center transition-all active:scale-95 sm:flex-row sm:gap-2.5 ${
              activeTab === '7days'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-glow'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-950/50 dark:text-slate-300 dark:hover:bg-slate-800/70'
            }`}
          >
            <BarChart3 className="h-5 w-5 shrink-0" />
            <div className="leading-tight sm:text-left">
              <p className="text-sm font-extrabold sm:text-base">หน้า 1: ภายใน 7 วัน</p>
              <p
                className={`text-[11px] font-medium ${
                  activeTab === '7days' ? 'text-indigo-100' : 'text-slate-400'
                }`}
              >
                กราฟรายวัน 7 วันล่าสุด
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('2years')}
            className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-2xl px-3 py-2 text-center transition-all active:scale-95 sm:flex-row sm:gap-2.5 ${
              activeTab === '2years'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-glow'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-950/50 dark:text-slate-300 dark:hover:bg-slate-800/70'
            }`}
          >
            <CalendarRange className="h-5 w-5 shrink-0" />
            <div className="leading-tight sm:text-left">
              <p className="text-sm font-extrabold sm:text-base">หน้า 2: ภายใน 2 ปี</p>
              <p
                className={`text-[11px] font-medium ${
                  activeTab === '2years' ? 'text-indigo-100' : 'text-slate-400'
                }`}
              >
                กราฟรายปี/เดือน + ฟิลเตอร์ปุ่มใหญ่
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* PAGE 1: LAST 7 DAYS CHART & BIG 7-DAY SELECTOR                        */}
      {/* ===================================================================== */}
      {activeTab === '7days' && (
        <div className="space-y-6 animate-fade-up">
          {/* 7-Day KPI Summary Cards (Anti-Truncate Layout on Mobile) */}
          <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
            <div className="surface-card col-span-2 border-indigo-500/25 p-3.5 sm:col-span-1 sm:order-3 sm:p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                <TrendingUp className="h-4 w-4 shrink-0" />
                <span>คงเหลือสุทธิ 7 วัน</span>
              </p>
              <p
                className={`mt-1 font-mono text-2xl font-extrabold tabular-nums sm:text-2xl ${
                  (data7Days?.totals.net ?? 0) >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {(data7Days?.totals.net ?? 0) >= 0 ? '+' : '-'}
                {formatBaht(data7Days?.totals.net ?? 0)}
              </p>
            </div>

            <div className="surface-card border-emerald-500/25 p-3.5 sm:order-1 sm:p-4">
              <p className="flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                <ArrowUpCircle className="h-4 w-4 shrink-0" />
                <span>รายรับ 7 วัน</span>
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-2xl">
                +{formatBaht(data7Days?.totals.income ?? 0)}
              </p>
            </div>

            <div className="surface-card border-rose-500/25 p-3.5 sm:order-2 sm:p-4">
              <p className="flex items-center gap-1 text-xs font-bold text-rose-600 dark:text-rose-400">
                <ArrowDownCircle className="h-4 w-4 shrink-0" />
                <span>รายจ่าย 7 วัน</span>
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold tabular-nums text-rose-600 dark:text-rose-400 sm:text-2xl">
                -{formatBaht(data7Days?.totals.expense ?? 0)}
              </p>
            </div>
          </section>

          {/* 7-Day Interactive Bar Chart */}
          <section className="surface-card space-y-4 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
                  กราฟรายรับ-รายจ่าย 7 วันล่าสุด
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  แตะที่แท่งกราฟหรือปุ่มวันที่ด้านล่าง เพื่อดูรายละเอียดรายชั่วโมงของวันนั้น
                </p>
              </div>
              {data7Days && (
                <span className="rounded-xl bg-slate-100 px-3 py-1.5 font-mono text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  เฉลี่ยจ่าย/วัน: {formatBaht(Math.round(data7Days.totals.expense / 7))}
                </span>
              )}
            </div>

            {loading7Days && !data7Days ? (
              <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
            ) : (
              <FinanceBarChart
                items={chartItems7Days}
                selectedKey={selected7Date}
                onSelect={(key) => setSelected7Date(key)}
                emptyMessage="ยังไม่มีรายการรายรับรายจ่ายในช่วง 7 วันนี้"
              />
            )}

            {/* Big Thumb-Friendly 7-Day Tile Selector (Matches /history Day Tiles) */}
            <div className="pt-2">
              <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                เลือกดูวันใน 7 วันล่าสุด (กดที่วันได้เลย)
              </p>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-7 sm:gap-2.5">
                {(data7Days?.days ?? []).map((d) => {
                  const isSelected = d.date === selected7Date;
                  const hasMoney = d.income > 0 || d.expense > 0;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => {
                        setSelected7Date(d.date);
                        scrollToInspectorOnMobile();
                      }}
                      className={`relative flex min-h-[78px] flex-col items-center justify-center rounded-2xl border px-1.5 py-2 transition-all active:scale-95 ${getFinanceDayTileStyle(
                        d.income,
                        d.expense,
                        isSelected,
                        false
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
                          isSelected ? 'text-indigo-100' : 'opacity-75'
                        }`}
                      >
                        {THAI_DAY_SHORT_BY_INDEX[d.dayOfWeek]}
                      </span>
                      <span className="font-mono text-2xl font-bold leading-tight tabular-nums">
                        {d.day}
                      </span>
                      <span
                        className={`mt-0.5 max-w-full truncate font-mono text-[10px] font-bold tabular-nums ${
                          isSelected ? 'text-indigo-100' : 'opacity-90'
                        }`}
                      >
                        {hasMoney
                          ? `${d.net >= 0 ? '+' : ''}฿${formatCompactBaht(d.net)}`
                          : d.isToday
                            ? 'วันนี้'
                            : '–'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PAGE 2: WITHIN 2 YEARS CHART + BIG THUMB-FRIENDLY FILTERS (/history)  */}
      {/* ===================================================================== */}
      {activeTab === '2years' && (
        <div className="space-y-6 animate-fade-up">
          {/* 2-Year & Selected-Year Summary Cards */}
          <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {/* Total 2 Years */}
            <div className="surface-card space-y-2.5 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                สรุปรวม 2 ปี ({(data2Years?.availableYears?.[0] ?? selectedYear - 1) + 543} –{' '}
                {(data2Years?.availableYears?.[1] ?? selectedYear) + 543})
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="col-span-2 rounded-xl bg-slate-100 p-3 dark:bg-slate-800/80 sm:col-span-1 sm:order-3 sm:p-2.5">
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    คงเหลือสุทธิ 2 ปี
                  </p>
                  <p
                    className={`mt-0.5 font-mono text-lg font-extrabold tabular-nums sm:text-base ${
                      (data2Years?.totals2Years.net ?? 0) >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {(data2Years?.totals2Years.net ?? 0) >= 0 ? '+' : '-'}
                    {formatBaht(data2Years?.totals2Years.net ?? 0)}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-500/10 p-2.5 sm:order-1">
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    รายรับรวม
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-base">
                    +{formatBaht(data2Years?.totals2Years.income ?? 0)}
                  </p>
                </div>
                <div className="rounded-xl bg-rose-500/10 p-2.5 sm:order-2">
                  <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    รายจ่ายรวม
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-extrabold tabular-nums text-rose-600 dark:text-rose-400 sm:text-base">
                    -{formatBaht(data2Years?.totals2Years.expense ?? 0)}
                  </p>
                </div>
              </div>
            </div>

            {/* Selected Year */}
            <div className="surface-card space-y-2.5 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                สรุปเฉพาะปีที่เลือก — ปี {selectedYear + 543} ({selectedYear})
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="col-span-2 rounded-xl bg-slate-100 p-3 dark:bg-slate-800/80 sm:col-span-1 sm:order-3 sm:p-2.5">
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    สุทธิปีนี้
                  </p>
                  <p
                    className={`mt-0.5 font-mono text-lg font-extrabold tabular-nums sm:text-base ${
                      (data2Years?.totalsSelectedYear.net ?? 0) >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {(data2Years?.totalsSelectedYear.net ?? 0) >= 0 ? '+' : '-'}
                    {formatBaht(data2Years?.totalsSelectedYear.net ?? 0)}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-500/10 p-2.5 sm:order-1">
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    รายรับปีนี้
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-base">
                    +{formatBaht(data2Years?.totalsSelectedYear.income ?? 0)}
                  </p>
                </div>
                <div className="rounded-xl bg-rose-500/10 p-2.5 sm:order-2">
                  <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    รายจ่ายปีนี้
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-extrabold tabular-nums text-rose-600 dark:text-rose-400 sm:text-base">
                    -{formatBaht(data2Years?.totalsSelectedYear.expense ?? 0)}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 2-Year / 12-Month Interactive Bar Chart Card */}
          <section className="surface-card space-y-4 p-4 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
                  กราฟรายรับ-รายจ่ายภายใน 2 ปี
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  แตะแท่งเดือนบนกราฟเพื่อสลับไปดูวันทั้งหมดของเดือนนั้นทันที
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-950/70">
                <button
                  type="button"
                  onClick={() => setChartMode2Y('12months')}
                  className={`h-9 rounded-xl px-3 text-xs font-bold transition ${
                    chartMode2Y === '12months'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  ปี {selectedYear + 543} (12 เดือน)
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode2Y('24months')}
                  className={`h-9 rounded-xl px-3 text-xs font-bold transition ${
                    chartMode2Y === '24months'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  ครบ 2 ปี (24 เดือน)
                </button>
              </div>
            </div>

            {loading2Years && !data2Years ? (
              <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
            ) : (
              <FinanceBarChart
                items={chartItems2Years}
                selectedKey={selected2YMonthKey}
                onSelect={handleSelect2YChartBar}
                compactScroll={chartMode2Y === '24months'}
                emptyMessage="ยังไม่มีข้อมูลรายรับรายจ่ายในปีที่เลือก"
              />
            )}
          </section>

          {/* BIG THUMB-FRIENDLY FILTER CONSOLE (Matches /history — NO TINY CALENDAR!) */}
          <section className="surface-card space-y-6 p-5 sm:p-6">
            {/* 1. Big Quick Jump Pills */}
            <div>
              <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                ทางลัดด่วน (Quick Jump)
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {quickJumps.map((q) => {
                  const active = selected2YDate === q.date;
                  return (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => jump2YToDate(q.date)}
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

            {/* 2. Big Year Selector Buttons (2-Year Window) */}
            <div>
              <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                เลือกปี (ภายใน 2 ปี)
              </p>
              <div className="flex flex-wrap gap-3">
                {(data2Years?.availableYears ?? [selectedYear - 1, selectedYear]).map((yr) => {
                  const active = yr === selectedYear;
                  return (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => handleSelectYear(yr)}
                      className={`flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl px-3 text-base font-bold transition-all active:scale-95 sm:h-14 sm:min-w-[150px] sm:flex-none sm:px-5 sm:text-lg ${
                        active
                          ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-glow'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200'
                      }`}
                    >
                      <span>ปี {yr + 543}</span>
                      <span
                        className={`text-sm font-medium ${active ? 'text-indigo-100' : 'text-slate-400'}`}
                      >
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
                  const summary = data2Years?.monthsSummary.find((m) => m.month === monthNum);
                  const hasMoney = (summary?.income ?? 0) > 0 || (summary?.expense ?? 0) > 0;
                  const net = summary?.net ?? 0;

                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => handleSelectMonth(monthNum)}
                      className={`flex min-h-[72px] flex-col items-center justify-center rounded-2xl border p-2.5 transition-all active:scale-95 ${
                        active
                          ? 'border-indigo-500 bg-indigo-600 text-white shadow-glow'
                          : 'border-slate-200/80 bg-white text-slate-800 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-100'
                      }`}
                    >
                      <span className="text-base font-bold">{label}</span>
                      <span
                        className={`mt-0.5 max-w-full truncate font-mono text-[11px] font-bold tabular-nums ${
                          active
                            ? 'text-indigo-100'
                            : !hasMoney
                              ? 'font-sans font-medium text-slate-400'
                              : net >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {hasMoney
                          ? `${net >= 0 ? '+' : ''}฿${formatCompactBaht(net)}`
                          : 'ยังไม่มี'}
                      </span>
                      {hasMoney && !active && (
                        <span
                          className={`mt-1 h-1 w-8 rounded-full ${
                            net >= 0 ? 'bg-emerald-500/80' : 'bg-rose-500/80'
                          }`}
                        />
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
                <div className="flex items-center gap-2.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-3 w-3 rounded bg-emerald-500/70" /> สุทธิบวก
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-3 w-3 rounded bg-rose-500/60" /> จ่ายมากกว่า
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-3 w-3 rounded bg-amber-500/60" /> เท่ากัน
                  </span>
                </div>
              </div>

              {loading2Years && !data2Years ? (
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-7 sm:gap-2.5">
                  {Array.from({ length: 15 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-[64px] animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 sm:h-[72px]"
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-7 sm:gap-2.5">
                  {(data2Years?.daysSummary ?? []).map((d) => {
                    const isSelected = d.date === selected2YDate;
                    const hasMoney = d.income > 0 || d.expense > 0;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => {
                          setSelected2YDate(d.date);
                          scrollToInspectorOnMobile();
                        }}
                        className={`relative flex min-h-[64px] flex-col items-center justify-center rounded-2xl border px-1 py-1.5 transition-all active:scale-95 sm:min-h-[72px] sm:px-1.5 sm:py-2 ${getFinanceDayTileStyle(
                          d.income,
                          d.expense,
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
                          className={`mt-0.5 max-w-full truncate font-mono text-[10px] font-bold tabular-nums ${
                            isSelected ? 'text-indigo-100' : 'opacity-90'
                          }`}
                        >
                          {hasMoney
                            ? `${d.net >= 0 ? '+' : ''}฿${formatCompactBaht(d.net)}`
                            : d.isToday
                              ? 'วันนี้'
                              : '–'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SELECTED DAY HOURLY FINANCE INSPECTOR & RETROACTIVE EDITOR            */}
      {/* ===================================================================== */}
      <section ref={inspectorRef} className="surface-card scroll-mt-20 p-4 sm:p-6">
        <div className="mb-5 flex flex-col gap-4 border-b border-slate-200/80 pb-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-indigo-500/12 px-2.5 py-1 text-xs font-bold text-indigo-600 dark:text-indigo-300">
                รายละเอียดรายรับรายจ่ายรายชั่วโมง
              </span>
              <span className="rounded-lg bg-emerald-500/12 px-2.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                {timezone}
              </span>
            </div>
            <h2 className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
              {formatThaiFullDate(inspectedDate)}
            </h2>
            {dayData && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                <span className="rounded-lg bg-emerald-500/12 px-2.5 py-1 font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  รับ +{formatBaht(dayData.summary.totalIncome || 0)}
                </span>
                <span className="rounded-lg bg-rose-500/12 px-2.5 py-1 font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400">
                  จ่าย -{formatBaht(dayData.summary.totalExpense || 0)}
                </span>
                <span
                  className={`rounded-lg px-2.5 py-1 font-mono font-bold tabular-nums ${
                    (dayData.summary.netBalance || 0) >= 0
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                  }`}
                >
                  สุทธิ {(dayData.summary.netBalance || 0) >= 0 ? '+' : '-'}
                  {formatBaht(dayData.summary.netBalance || 0)}
                </span>
              </div>
            )}
          </div>

          {activeTab === '2years' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => jump2YToDate(shiftDateStr(selected2YDate, -1))}
                className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm font-bold text-slate-700 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 sm:flex-none"
              >
                <ChevronLeft className="h-5 w-5" />
                <span>วันก่อน</span>
              </button>
              <button
                type="button"
                onClick={() => jump2YToDate(shiftDateStr(selected2YDate, 1))}
                className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm font-bold text-slate-700 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 sm:flex-none"
              >
                <span>วันถัดไป</span>
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>

        {/* Toggle: Finance Entries Only vs Full 00:00 - 24:00 */}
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
            ช่วงที่มีรายการเงิน ({financeSlotsCount} ชม.)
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
            ครบ 00:00–24:00 (เพิ่ม/แก้ไขย้อนหลัง)
          </button>
        </div>

        {loadingDay ? (
          <div className="space-y-3">
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
          </div>
        ) : displayedSlots.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center dark:border-slate-700">
            <p className="text-base font-bold text-slate-700 dark:text-slate-200">
              ยังไม่มีรายการรายรับรายจ่ายในวันที่เลือก
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              กดปุ่ม &ldquo;ครบ 00:00–24:00 (เพิ่ม/แก้ไขย้อนหลัง)&rdquo; ด้านบน เพื่อเพิ่มยอดเงินของชั่วโมงใดก็ได้ทันทีครับ
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {displayedSlots.map((slot) => {
              const inc = slot.incomeAmount || 0;
              const exp = slot.expenseAmount || 0;

              return (
                <div
                  key={slot.hour}
                  className={`relative overflow-hidden rounded-2xl border p-3.5 transition ${
                    inc > 0
                      ? 'border-emerald-500/35 bg-emerald-50/40 dark:border-emerald-500/25 dark:bg-emerald-950/15'
                      : exp > 0
                        ? 'border-rose-500/30 bg-rose-50/35 dark:border-rose-500/25 dark:bg-rose-950/15'
                        : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-950/40'
                  }`}
                >
                  <div
                    className="absolute inset-y-0 left-0 w-1.5"
                    style={{
                      backgroundColor:
                        inc > 0 ? '#10b981' : exp > 0 ? '#f43f5e' : 'transparent',
                    }}
                  />

                  <div className="pl-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-base font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                          {slot.startLabel} – {slot.endLabel} น.
                        </span>
                        {slot.activity ? (
                          <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {slot.activity}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">ไม่ได้ระบุกิจกรรม</span>
                        )}
                      </div>

                      {(inc > 0 || exp > 0) && (
                        <span
                          className={`rounded-lg px-2.5 py-0.5 font-mono text-xs font-extrabold tabular-nums ${
                            inc > 0
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          }`}
                        >
                          {inc > 0 ? `+${formatBaht(inc)}` : `-${formatBaht(exp)}`}
                        </span>
                      )}
                    </div>

                    <HourlyFinanceBox
                      incomeAmount={inc}
                      expenseAmount={exp}
                      financeNote={slot.financeNote ?? null}
                      onSave={(patch) => handleSaveSlotFinance(slot, patch)}
                    />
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
