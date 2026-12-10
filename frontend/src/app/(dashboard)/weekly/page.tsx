'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bell, CalendarDays, Clock, MessageSquare, Plus, Repeat } from 'lucide-react';
import { RoutineIcon } from '@/components/ui/RoutineIcon';
import { useToast } from '@/context/ToastContext';
import { apiFetch, ApiError } from '@/lib/api';
import { THAI_DAYS } from '@/lib/constants';
import { formatDurationThai } from '@/lib/thaiDate';
import { WeeklyResponse } from '@/lib/types';

export default function WeeklyPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<WeeklyResponse | null>(null);
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [loading, setLoading] = useState(true);

  const loadWeekly = useCallback(async () => {
    try {
      const res = await apiFetch<WeeklyResponse>('/api/routines/weekly');
      setData(res);
      setSelectedDay(res.todayDayOfWeek);
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'โหลดตารางรายสัปดาห์ไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadWeekly();
  }, [loadWeekly]);

  const currentDayGroup = useMemo(() => {
    if (!data) return null;
    return data.days.find((d) => d.dayOfWeek === selectedDay) ?? data.days[0] ?? null;
  }, [data, selectedDay]);

  const maxMinutesInWeek = useMemo(() => {
    if (!data) return 60;
    return Math.max(60, ...data.days.map((d) => d.totalMinutes));
  }, [data]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
        <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            <CalendarDays className="h-7 w-7 text-indigo-500" />
            <span>ตารางรายสัปดาห์</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            ตรวจสอบล่วงหน้าว่าแต่ละวันมีกิจกรรมอะไรบ้าง และดูความหนาแน่นตลอดทั้งสัปดาห์
          </p>
        </div>

        <Link
          href="/manage"
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-glow transition hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          <span>แก้ไขตาราง</span>
        </Link>
      </div>

      {/* Weekly Workload Bar Summary + Big Day Tabs */}
      <section className="surface-card p-3.5 sm:p-5">
        <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          เลือกดูวันในสัปดาห์ (แตะแท็บหรือแท่งกราฟได้เลย)
        </p>

        <div className="grid grid-cols-7 gap-1 sm:gap-2.5">
          {THAI_DAYS.map((d) => {
            const group = data?.days.find((g) => g.dayOfWeek === d.value);
            const count = group?.count ?? 0;
            const totalMins = group?.totalMinutes ?? 0;
            const isSelected = selectedDay === d.value;
            const isToday = group?.isToday ?? false;
            const barHeightPct = Math.max(10, Math.round((totalMins / maxMinutesInWeek) * 100));

            return (
              <button
                key={d.value}
                type="button"
                onClick={() => setSelectedDay(d.value)}
                className={`relative flex flex-col items-center rounded-2xl border px-1.5 py-3 transition-all active:scale-95 sm:px-3 ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-600 text-white shadow-glow'
                    : 'border-slate-200/80 bg-white text-slate-700 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200'
                }`}
              >
                {isToday && (
                  <span
                    title="วันนี้"
                    className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ${
                      isSelected ? 'bg-emerald-300' : 'bg-indigo-500'
                    }`}
                  />
                )}

                {/* Mini Workload Vertical Bar */}
                <div className="mb-2 flex h-12 w-3 items-end overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-800 sm:w-3.5">
                  <div
                    className={`w-full rounded-full transition-all duration-300 ${
                      isSelected ? 'bg-white' : 'bg-indigo-500/80'
                    }`}
                    style={{ height: `${count > 0 ? barHeightPct : 0}%` }}
                  />
                </div>

                <span className="text-xs font-bold sm:text-base">{d.short}</span>
                <span
                  className={`mt-0.5 text-[10px] font-semibold sm:text-[11px] ${
                    isSelected ? 'text-indigo-100' : 'text-slate-400'
                  }`}
                >
                  <span className="sm:hidden">{count}</span>
                  <span className="hidden sm:inline">{count} รายการ</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Day Preview List */}
      {currentDayGroup && (
        <section className="surface-card p-4 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  วัน{currentDayGroup.dayNameThai}
                </h2>
                {currentDayGroup.isToday && (
                  <span className="rounded-lg bg-indigo-500/15 px-2.5 py-0.5 text-xs font-bold text-indigo-600 dark:text-indigo-300">
                    วันนี้
                  </span>
                )}
              </div>
              <p className="mt-1 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <Clock className="h-4 w-4" />
                <span>
                  ทั้งหมด {currentDayGroup.count} กิจกรรม • เวลารวม{' '}
                  {formatDurationThai(currentDayGroup.totalMinutes)}
                </span>
              </p>
            </div>
          </div>

          {currentDayGroup.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 py-12 text-center dark:border-slate-700">
              <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
                วัน{currentDayGroup.dayNameThai}ยังไม่มีกิจกรรมในตาราง
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                วันพักผ่อน หรือเพิ่มกิจกรรมได้ที่หน้าจัดการตาราง
              </p>
              <Link
                href="/manage"
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <Plus className="h-4 w-4" />
                <span>เพิ่มกิจกรรม</span>
              </Link>
            </div>
          ) : (
            <div className="relative space-y-3 before:absolute before:bottom-4 before:left-2.5 before:top-4 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800 sm:before:left-5">
              {currentDayGroup.items.map((item) => (
                <div key={item.id} className="relative pl-7 sm:pl-12">
                  <div
                    className="absolute left-0.5 top-5 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white dark:ring-slate-900 sm:left-2.5 sm:h-5 sm:w-5"
                    style={{ backgroundColor: item.color }}
                  />
                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 transition hover:border-indigo-400/60 dark:border-slate-800 dark:bg-slate-950/50 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                          {item.startTime} – {item.endTime}
                        </span>
                        <span className="rounded-lg bg-slate-200/70 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {formatDurationThai(item.durationMinutes)}
                        </span>
                        <span
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold text-white"
                          style={{ backgroundColor: item.color }}
                        >
                          <RoutineIcon name={item.icon} className="h-3 w-3" />
                          {item.category}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                        {item.notifyEnabled && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/10 px-2 py-0.5 text-indigo-600 dark:text-indigo-300">
                            <Bell className="h-3 w-3" />
                            {item.notifyBeforeMinutes === 0
                              ? 'ตรงเวลา'
                              : `ก่อน ${item.notifyBeforeMinutes} น.`}
                          </span>
                        )}
                        {item.notifyEnabled && item.followUpEnabled && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/12 px-2 py-0.5 text-amber-600 dark:text-amber-300">
                            <Repeat className="h-3 w-3" />
                            เตือนซ้ำ +{item.followUpAfterMinutes}น.
                          </span>
                        )}
                        {item.lineNotifyEnabled && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/12 px-2 py-0.5 text-emerald-600 dark:text-emerald-300">
                            <MessageSquare className="h-3 w-3" />
                            LINE
                          </span>
                        )}
                      </div>
                    </div>

                    <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    {item.cueText && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        ทริกเกอร์: {item.cueText}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
