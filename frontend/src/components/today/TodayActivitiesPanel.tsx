'use client';

import React, { useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  MessageSquare,
  Play,
  Plus,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { RoutineFormModal, RoutineFormValues } from '@/components/manage/RoutineFormModal';
import { FocusTimerModal } from '@/components/today/FocusTimerModal';
import {
  TodayOverrideModal,
  TodayOverridePayload,
} from '@/components/today/TodayOverrideModal';
import { RoutineIcon } from '@/components/ui/RoutineIcon';
import { useToast } from '@/context/ToastContext';
import { apiFetch, ApiError } from '@/lib/api';
import { formatTimestampThai } from '@/lib/thaiDate';
import { TodayResponse, TodayRoutineItem } from '@/lib/types';

interface TodayActivitiesPanelProps {
  data: TodayResponse | null;
  loading: boolean;
  timezone: string;
  onRefresh: () => Promise<void>;
}

export function TodayActivitiesPanel({
  data,
  loading,
  timezone,
  onRefresh,
}: TodayActivitiesPanelProps) {
  const { showToast } = useToast();
  const [editingItem, setEditingItem] = useState<TodayRoutineItem | null>(null);
  const [savingOverride, setSavingOverride] = useState(false);
  const [focusItem, setFocusItem] = useState<TodayRoutineItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creatingRoutine, setCreatingRoutine] = useState(false);

  const handleCreateRoutine = async (values: RoutineFormValues) => {
    setCreatingRoutine(true);
    try {
      await apiFetch('/api/routines', {
        method: 'POST',
        body: JSON.stringify({
          ...values,
          defaultNotifyTime: values.defaultNotifyTime ? values.defaultNotifyTime : null,
        }),
      });
      showToast({ message: `เพิ่มกิจกรรม "${values.title}" เข้าตารางเรียบร้อยแล้ว!`, type: 'success' });
      setCreateOpen(false);
      await onRefresh();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'เพิ่มกิจกรรมไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setCreatingRoutine(false);
    }
  };

  const handleToggleDone = async (item: TodayRoutineItem) => {
    if (!data) return;
    const isCompleted = item.log?.status === 'COMPLETED';
    const nextStatus = isCompleted ? 'UNCHECKED' : 'COMPLETED';

    try {
      await apiFetch('/api/logs/toggle', {
        method: 'POST',
        body: JSON.stringify({
          routineId: item.id,
          logDate: data.date,
          status: nextStatus,
        }),
      });
      showToast({
        message:
          nextStatus === 'COMPLETED'
            ? `ติ๊กเสร็จ "${item.effectiveTitle}" แล้ว!`
            : `ยกเลิกติ๊ก "${item.effectiveTitle}"`,
        type: nextStatus === 'COMPLETED' ? 'success' : 'info',
      });
      await onRefresh();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'บันทึกสถานะไม่สำเร็จ',
        type: 'error',
      });
    }
  };

  const handleSaveOverride = async (routineId: string, payload: TodayOverridePayload) => {
    if (!data) return;
    setSavingOverride(true);
    try {
      const res = await apiFetch<{ message: string }>(`/api/routines/${routineId}/today-override`, {
        method: 'PUT',
        body: JSON.stringify({
          ...payload,
          logDate: data.date,
          timezone,
        }),
      });
      showToast({ message: res.message, type: 'success' });
      setEditingItem(null);
      await onRefresh();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ปรับเวลากิจกรรมวันนี้ไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setSavingOverride(false);
    }
  };

  const handleResetOverride = async (routineId: string) => {
    if (!data) return;
    setSavingOverride(true);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/routines/${routineId}/today-override?date=${encodeURIComponent(data.date)}&timezone=${encodeURIComponent(timezone)}`,
        { method: 'DELETE' }
      );
      showToast({ message: res.message, type: 'info' });
      setEditingItem(null);
      await onRefresh();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'รีเซ็ตเวลามาตรฐานไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setSavingOverride(false);
    }
  };

  return (
    <section className="surface-card flex flex-col p-4 sm:p-5">
      <div className="mb-4 border-b border-slate-200/80 pb-3.5 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <Sparkles className="h-5 w-5 shrink-0 text-indigo-500" />
            <span>กิจกรรมที่ต้องทำวันนี้</span>
          </h2>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-xs font-bold text-white shadow-glow transition hover:brightness-110 active:scale-95"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>เพิ่มกิจกรรม</span>
          </button>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          ปรับเวลา/เวลาเตือน LINE เฉพาะวันนี้ได้ • ไม่เลือก = ใช้เวลามาตรฐาน
        </p>
      </div>

      {data && data.summary.totalCount > 0 && (
        <div className="mb-4 rounded-xl bg-slate-100/80 p-3 dark:bg-slate-950/60">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-600 dark:text-slate-300">
              เสร็จแล้ว {data.summary.completedCount} / {data.summary.totalCount} กิจกรรม
            </span>
            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
              {data.summary.progressPct}%
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-500"
              style={{ width: `${data.summary.progressPct}%` }}
            />
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 py-8 text-center dark:border-slate-700">
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            ยังไม่มีกิจกรรมประจำในวันนี้
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            เพิ่มตารางประจำเพื่อให้แจ้งเตือนผ่าน LINE อัตโนมัติได้ในหน้าจัดการ
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white shadow-glow hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            <span>+ เพิ่มกิจกรรมแรก</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {data.items.map((item) => {
            const isCompleted = item.log?.status === 'COMPLETED';
            const customAlertUsed = Boolean(item.override?.overrideNotifyTime);

            return (
              <div
                key={item.id}
                className={`relative overflow-hidden rounded-2xl border p-3.5 transition ${
                  item.isCancelled
                    ? 'border-amber-500/30 bg-amber-500/5 opacity-65'
                    : isCompleted
                      ? 'border-emerald-500/35 bg-emerald-50/55 dark:border-emerald-500/25 dark:bg-emerald-950/20'
                      : 'border-slate-200/80 bg-white hover:border-indigo-400/60 dark:border-slate-800 dark:bg-slate-950/50'
                }`}
              >
                <div
                  className="absolute inset-y-0 left-0 w-1.5"
                  style={{ backgroundColor: isCompleted ? '#10b981' : item.color }}
                />

                <div className="flex items-start gap-3 pl-1.5">
                  <button
                    type="button"
                    disabled={item.isCancelled}
                    onClick={() => handleToggleDone(item)}
                    aria-label={isCompleted ? 'ยกเลิกติ๊ก' : 'ติ๊กเสร็จแล้ว'}
                    className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 transition-all active:scale-90 disabled:opacity-40 ${
                      isCompleted
                        ? 'animate-pop-check border-emerald-500 bg-emerald-500 text-white shadow-glow-emerald'
                        : 'border-slate-300 bg-slate-50 text-transparent hover:border-indigo-500 dark:border-slate-700 dark:bg-slate-900'
                    }`}
                  >
                    <Check className="h-5 w-5 stroke-[3]" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                        <Clock className="h-3.5 w-3.5" />
                        {item.effectiveStartTime} – {item.effectiveEndTime}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-white"
                        style={{ backgroundColor: item.color }}
                      >
                        <RoutineIcon name={item.icon} className="h-2.5 w-2.5" />
                        {item.category}
                      </span>
                      {item.isOverriddenToday && !item.isCancelled && (
                        <span className="rounded-md bg-amber-500/18 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          ปรับเฉพาะวันนี้
                        </span>
                      )}
                      {item.isCancelled && (
                        <span className="rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-300">
                          งดวันนี้
                        </span>
                      )}
                    </div>

                    <h3
                      className={`mt-1 text-base font-bold leading-snug ${
                        isCompleted || item.isCancelled
                          ? 'text-slate-400 line-through dark:text-slate-500'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {item.effectiveTitle}
                    </h3>

                    {/* Effective LINE / Alert Time Info */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      {item.effectiveNotifyEnabled && !item.isCancelled ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/10 px-2 py-0.5 font-semibold text-indigo-600 dark:text-indigo-300">
                          <Bell className="h-3 w-3" />
                          เตือน {item.effectiveNotifyTime} น.
                          <span className="opacity-75">
                            ({customAlertUsed ? 'ตั้งเองวันนี้' : 'มาตรฐาน'})
                          </span>
                        </span>
                      ) : (
                        <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-slate-400 dark:bg-slate-800">
                          ปิดแจ้งเตือนวันนี้
                        </span>
                      )}

                      {item.effectiveNotifyEnabled &&
                        item.effectiveLineNotifyEnabled &&
                        !item.isCancelled && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-600 dark:text-emerald-400">
                            <MessageSquare className="h-3 w-3" />
                            LINE
                          </span>
                        )}
                    </div>

                    {isCompleted && item.log?.completedAt && (
                      <p className="mt-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        ✓ เสร็จเมื่อ {formatTimestampThai(item.log.completedAt)} น.
                      </p>
                    )}

                    {/* Action Row */}
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingItem(item)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 text-xs font-bold text-indigo-600 transition hover:bg-indigo-500/20 dark:text-indigo-300"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>เปลี่ยนเวลา / เตือน LINE วันนี้</span>
                      </button>

                      {!isCompleted && !item.isCancelled && (
                        <button
                          type="button"
                          onClick={() => setFocusItem(item)}
                          className="inline-flex h-9 items-center gap-1 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>จับเวลา</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <TodayOverrideModal
        item={editingItem}
        saving={savingOverride}
        onClose={() => setEditingItem(null)}
        onSave={handleSaveOverride}
        onReset={handleResetOverride}
      />

      <FocusTimerModal
        routine={focusItem}
        onClose={() => setFocusItem(null)}
        onComplete={(r) => handleToggleDone(r)}
      />

      <RoutineFormModal
        open={createOpen}
        initialRoutine={null}
        saving={creatingRoutine}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreateRoutine}
      />
    </section>
  );
}
