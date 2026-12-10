'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  Bell,
  Edit3,
  MessageSquare,
  Plus,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { NotificationSettingsPanel } from '@/components/manage/NotificationSettingsPanel';
import { RoutineFormModal, RoutineFormValues } from '@/components/manage/RoutineFormModal';
import { RoutineIcon } from '@/components/ui/RoutineIcon';
import { useToast } from '@/context/ToastContext';
import { apiFetch, ApiError } from '@/lib/api';
import { THAI_DAY_SHORT_BY_INDEX } from '@/lib/constants';
import { OverlapWarning, Routine } from '@/lib/types';

type ManageTab = 'routines' | 'settings';

function ManagePageContent() {
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<ManageTab>(
    searchParams.get('tab') === 'settings' ? 'settings' : 'routines'
  );
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Routine | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [overlaps, setOverlaps] = useState<OverlapWarning[]>([]);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    setActiveTab(tabParam === 'settings' ? 'settings' : 'routines');
  }, [searchParams]);

  const loadRoutines = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ routines: Routine[] }>(
        `/api/routines?includeArchived=${showArchived}`
      );
      setRoutines(res.routines);
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'โหลดรายการกิจกรรมไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [showArchived, showToast]);

  useEffect(() => {
    if (activeTab === 'routines') {
      loadRoutines();
    }
  }, [activeTab, loadRoutines]);

  const handleOpenCreate = () => {
    setEditingRoutine(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (routine: Routine) => {
    setEditingRoutine(routine);
    setModalOpen(true);
  };

  const handleSubmitForm = async (values: RoutineFormValues) => {
    setSaving(true);
    const payload = {
      ...values,
      defaultNotifyTime: values.defaultNotifyTime ? values.defaultNotifyTime : null,
    };
    try {
      if (editingRoutine) {
        const res = await apiFetch<{ routine: Routine; overlaps: OverlapWarning[] }>(
          `/api/routines/${editingRoutine.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify(payload),
          }
        );
        setOverlaps(res.overlaps || []);
        showToast({ message: `แก้ไข "${values.title}" เรียบร้อยแล้ว`, type: 'success' });
      } else {
        const res = await apiFetch<{ routine: Routine; overlaps: OverlapWarning[] }>(
          '/api/routines',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        );
        setOverlaps(res.overlaps || []);
        showToast({ message: `เพิ่ม "${values.title}" เข้าตารางแล้ว`, type: 'success' });
      }
      setModalOpen(false);
      await loadRoutines();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'บันทึกกิจกรรมไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async (routine: Routine) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/routines/${routine.id}/archive`, {
        method: 'POST',
      });
      showToast({ message: res.message, type: 'info' });
      await loadRoutines();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'เปลี่ยนสถานะไม่สำเร็จ',
        type: 'error',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiFetch<{ message: string }>(`/api/routines/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      showToast({ message: res.message, type: 'success' });
      setDeleteTarget(null);
      await loadRoutines();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ลบกิจกรรมไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleLoadPresets = async () => {
    try {
      const res = await apiFetch<{ message: string }>('/api/routines/presets', { method: 'POST' });
      showToast({ message: res.message, type: 'success' });
      await loadRoutines();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'โหลดตารางตัวอย่างไม่สำเร็จ',
        type: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Large Segmented Switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            <SlidersHorizontal className="h-7 w-7 text-indigo-500" />
            <span>จัดการตาราง & การแจ้งเตือน</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            เพิ่ม/แก้ไขกิจกรรม ตั้งเวลาแจ้งเตือน Web Push & LINE และแชร์ลิงก์ชวนเพื่อน
          </p>
        </div>
      </div>

      {/* Big 2-Tab Switcher */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1.5 dark:border-slate-800 dark:bg-slate-900/80">
        <button
          type="button"
          onClick={() => setActiveTab('routines')}
          className={`flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all sm:text-base ${
            activeTab === 'routines'
              ? 'bg-indigo-600 text-white shadow-glow'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          <span>จัดการกิจกรรม</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all sm:text-base ${
            activeTab === 'settings'
              ? 'bg-indigo-600 text-white shadow-glow'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <Bell className="h-4 w-4" />
          <span>แจ้งเตือน & ตั้งค่า</span>
        </button>
      </div>

      {activeTab === 'settings' ? (
        <NotificationSettingsPanel />
      ) : (
        <div className="space-y-4">
          {/* Overlap Warning Banner */}
          {overlaps.length > 0 && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="flex-1">
                <p className="font-bold">แจ้งเตือนเวลาทับซ้อน (บันทึกให้แล้ว แต่ลองเช็กเวลาดูนะ)</p>
                <ul className="mt-1 list-inside list-disc text-xs">
                  {overlaps.map((o) => (
                    <li key={o.routineId}>
                      ชนกับ <strong>{o.title}</strong> ({o.startTime}–{o.endTime}) ในวัน{' '}
                      {o.sharedDays.map((d) => THAI_DAY_SHORT_BY_INDEX[d]).join(', ')}
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => setOverlaps([])}
                className="text-xs font-bold underline"
              >
                รับทราบ
              </button>
            </div>
          )}

          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleOpenCreate}
                className="flex h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 text-sm font-bold text-white shadow-glow transition hover:brightness-110"
              >
                <Plus className="h-5 w-5" />
                <span>เพิ่มกิจกรรมใหม่</span>
              </button>

              {routines.length === 0 && !loading && (
                <button
                  type="button"
                  onClick={handleLoadPresets}
                  className="flex h-12 items-center gap-2 rounded-2xl border border-indigo-500/35 bg-indigo-500/10 px-4 text-sm font-bold text-indigo-600 dark:text-indigo-300"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>เพิ่มตารางตัวอย่าง 5 รายการ</span>
                </button>
              )}
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
              <span>แสดงกิจกรรมที่พักชั่วคราว</span>
            </label>
          </div>

          {/* Routines List */}
          {loading ? (
            <div className="space-y-3">
              <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
              <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
            </div>
          ) : routines.length === 0 ? (
            <div className="surface-card py-14 text-center">
              <p className="text-base font-bold text-slate-800 dark:text-white">
                ยังไม่มีกิจกรรมในตารางของคุณ
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                กดปุ่ม &ldquo;เพิ่มกิจกรรมใหม่&rdquo; ด้านบน เพื่อสร้างตารางเรียนและกิจวัตรประจำวันได้เลย
              </p>
            </div>
          ) : (
            <div className="grid gap-3">
              {routines.map((r) => (
                <article
                  key={r.id}
                  className={`surface-card relative overflow-hidden p-4 sm:p-5 ${
                    r.isArchived ? 'opacity-65' : ''
                  }`}
                >
                  <div
                    className="absolute inset-y-0 left-0 w-1.5"
                    style={{ backgroundColor: r.color }}
                  />
                  <div className="flex flex-col gap-4 pl-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-white"
                          style={{ backgroundColor: r.color }}
                        >
                          <RoutineIcon name={r.icon} className="h-4 w-4" />
                        </span>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                          {r.title}
                        </h3>
                        <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {r.category}
                        </span>
                        {r.isArchived && (
                          <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-600 dark:text-amber-300">
                            พักชั่วคราว
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono text-sm font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                          {r.startTime} – {r.endTime} น.
                        </span>

                        <div className="flex flex-wrap gap-1">
                          {[1, 2, 3, 4, 5, 6, 0].map((dow) => {
                            const active = r.daysOfWeek.includes(dow);
                            return (
                              <span
                                key={dow}
                                className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                  active
                                    ? 'bg-indigo-600/15 text-indigo-600 dark:bg-indigo-500/25 dark:text-indigo-300'
                                    : 'bg-slate-100 text-slate-400 dark:bg-slate-800/70 dark:text-slate-600'
                                }`}
                              >
                                {THAI_DAY_SHORT_BY_INDEX[dow]}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                        {r.notifyEnabled ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/10 px-2 py-0.5 text-indigo-600 dark:text-indigo-300">
                            <Bell className="h-3 w-3" />
                            เตือน{r.notifyBeforeMinutes === 0 ? 'ตรงเวลา' : `ก่อน ${r.notifyBeforeMinutes} น.`}
                          </span>
                        ) : (
                          <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-slate-400 dark:bg-slate-800">
                            ปิดแจ้งเตือน
                          </span>
                        )}
                        {r.notifyEnabled && r.followUpEnabled && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/12 px-2 py-0.5 text-amber-600 dark:text-amber-300">
                            <Repeat className="h-3 w-3" />
                            เตือนซ้ำ +{r.followUpAfterMinutes}น.
                          </span>
                        )}
                        {r.notifyEnabled && r.lineNotifyEnabled && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/12 px-2 py-0.5 text-emerald-600 dark:text-emerald-300">
                            <MessageSquare className="h-3 w-3" />
                            ส่งเข้า LINE
                          </span>
                        )}
                        {r.cueText && (
                          <span className="text-slate-500 dark:text-slate-400">
                            • ทริกเกอร์: {r.cueText}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons (Balanced 3-Button Row with Clear Labels on Mobile) */}
                    <div className="grid grid-cols-3 gap-2 sm:flex sm:shrink-0 sm:items-center">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(r)}
                        className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:px-3.5"
                      >
                        <Edit3 className="h-4 w-4 shrink-0" />
                        <span>แก้ไข</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleArchiveToggle(r)}
                        title={r.isArchived ? 'เปิดใช้งานอีกครั้ง' : 'พักชั่วคราว'}
                        className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:border-amber-400 hover:text-amber-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 sm:w-10 sm:px-0"
                      >
                        {r.isArchived ? (
                          <RotateCcw className="h-4 w-4 shrink-0" />
                        ) : (
                          <Archive className="h-4 w-4 shrink-0" />
                        )}
                        <span className="sm:hidden">{r.isArchived ? 'เปิดใช้' : 'พักไว้'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(r)}
                        title="ลบกิจกรรม"
                        className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/5 px-3 text-xs font-semibold text-rose-600 transition hover:border-rose-400 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-rose-950/20 dark:text-rose-400 dark:hover:bg-rose-950/40 sm:w-10 sm:border-slate-200 sm:bg-white sm:px-0 sm:text-slate-500 dark:sm:border-slate-700 dark:sm:bg-slate-900 dark:sm:text-slate-400"
                      >
                        <Trash2 className="h-4 w-4 shrink-0" />
                        <span className="sm:hidden">ลบ</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      <RoutineFormModal
        open={modalOpen}
        initialRoutine={editingRoutine}
        saving={saving}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSubmitForm}
      />

      {/* Native-Style Delete Confirmation Bottom Sheet (Replaces window.confirm) */}
      {deleteTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setDeleteTarget(null);
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="surface-card safe-bottom-sheet w-full max-w-md rounded-b-none rounded-t-3xl px-5 pt-3 animate-fade-up sm:rounded-3xl sm:p-6">
            <div className="mb-3 flex justify-center sm:hidden">
              <span className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  ยืนยันการลบกิจกรรม
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  ต้องการลบ <strong>&ldquo;{deleteTarget.title}&rdquo;</strong> ออกจากตารางใช่ไหม?
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  ประวัติการติ๊กในวันที่ผ่านมาทั้งหมดจะยังคงถูกเก็บไว้ครบถ้วนครับ
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="h-12 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="h-12 rounded-xl bg-rose-600 text-sm font-bold text-white shadow-sm hover:bg-rose-500 disabled:opacity-60"
              >
                {deleting ? 'กำลังลบ...' : 'ลบกิจกรรม'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ManagePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-32 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
          <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
        </div>
      }
    >
      <ManagePageContent />
    </Suspense>
  );
}
