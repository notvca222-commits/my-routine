'use client';

import React, { useEffect, useState } from 'react';
import { Bell, MessageSquare, Repeat, Sparkles, X } from 'lucide-react';
import { RoutineIcon } from '@/components/ui/RoutineIcon';
import {
  CATEGORIES,
  COLOR_SWATCHES,
  ICON_OPTIONS,
  NOTIFY_BEFORE_OPTIONS,
  THAI_DAYS,
} from '@/lib/constants';
import { Routine } from '@/lib/types';

export interface RoutineFormValues {
  title: string;
  description: string;
  cueText: string;
  category: string;
  color: string;
  icon: string;
  startTime: string;
  endTime: string;
  daysOfWeek: number[];
  notifyEnabled: boolean;
  defaultNotifyTime: string;
  notifyBeforeMinutes: number;
  followUpEnabled: boolean;
  followUpAfterMinutes: number;
  lineNotifyEnabled: boolean;
}

interface RoutineFormModalProps {
  open: boolean;
  initialRoutine: Routine | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (values: RoutineFormValues) => Promise<void>;
}

const DEFAULT_VALUES: RoutineFormValues = {
  title: '',
  description: '',
  cueText: '',
  category: 'เรียน',
  color: '#6366f1',
  icon: 'book-open',
  startTime: '09:00',
  endTime: '10:00',
  daysOfWeek: [1, 2, 3, 4, 5],
  notifyEnabled: true,
  defaultNotifyTime: '',
  notifyBeforeMinutes: 5,
  followUpEnabled: true,
  followUpAfterMinutes: 15,
  lineNotifyEnabled: true,
};

export function RoutineFormModal({
  open,
  initialRoutine,
  saving,
  onClose,
  onSubmit,
}: RoutineFormModalProps) {
  const [form, setForm] = useState<RoutineFormValues>(DEFAULT_VALUES);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialRoutine) {
      setForm({
        title: initialRoutine.title,
        description: initialRoutine.description || '',
        cueText: initialRoutine.cueText || '',
        category: initialRoutine.category,
        color: initialRoutine.color,
        icon: initialRoutine.icon,
        startTime: initialRoutine.startTime,
        endTime: initialRoutine.endTime,
        daysOfWeek: initialRoutine.daysOfWeek,
        notifyEnabled: initialRoutine.notifyEnabled,
        defaultNotifyTime: initialRoutine.defaultNotifyTime || '',
        notifyBeforeMinutes: initialRoutine.notifyBeforeMinutes,
        followUpEnabled: initialRoutine.followUpEnabled,
        followUpAfterMinutes: initialRoutine.followUpAfterMinutes,
        lineNotifyEnabled: initialRoutine.lineNotifyEnabled,
      });
    } else {
      setForm(DEFAULT_VALUES);
    }
  }, [open, initialRoutine]);

  if (!open) return null;

  const toggleDay = (dayVal: number) => {
    setForm((prev) => {
      const exists = prev.daysOfWeek.includes(dayVal);
      const next = exists
        ? prev.daysOfWeek.filter((d) => d !== dayVal)
        : [...prev.daysOfWeek, dayVal];
      return { ...prev, daysOfWeek: next.sort((a, b) => a - b) };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.title.trim()) {
      setError('กรุณากรอกชื่อกิจกรรม');
      return;
    }
    if (form.daysOfWeek.length === 0) {
      setError('กรุณาเลือกอย่างน้อย 1 วันในสัปดาห์');
      return;
    }
    await onSubmit(form);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="surface-card flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-b-none rounded-t-3xl sm:rounded-3xl">
        {/* Native Mobile Sheet Handle */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <span className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800 sm:px-6 sm:py-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {initialRoutine ? 'แก้ไขกิจกรรม' : 'เพิ่มกิจกรรมใหม่'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดฟอร์ม"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Form Body + Sticky Bottom Action Footer */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              ชื่อกิจกรรม *
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="เช่น อ่านภาษาอังกฤษ, เรียนหนังสือ, ออกกำลังกาย"
              className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
            />
          </div>

          {/* Start & End Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                เวลาเริ่ม *
              </label>
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 font-mono text-base text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                เวลาจบ *
              </label>
              <input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 font-mono text-base text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
              />
            </div>
          </div>

          {/* Big 7-Day Selector + Presets */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                วันที่ทำกิจกรรม *
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] })}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-indigo-100 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  ทุกวัน
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, daysOfWeek: [1, 2, 3, 4, 5] })}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-indigo-100 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  จ.-ศ.
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, daysOfWeek: [0, 6] })}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-indigo-100 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  ส.-อา.
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-2">
              {THAI_DAYS.map((d) => {
                const selected = form.daysOfWeek.includes(d.value);
                return (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => toggleDay(d.value)}
                    className={`flex h-12 items-center justify-center rounded-xl text-sm font-bold transition-all active:scale-95 ${
                      selected
                        ? 'bg-indigo-600 text-white shadow-glow'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300'
                    }`}
                  >
                    {d.short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category + Color + Icon */}
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                หมวดหมู่
              </label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setForm({ ...form, category: cat })}
                    className={`h-10 rounded-xl px-3.5 text-xs font-semibold transition ${
                      form.category === cat
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  สีประจำกิจกรรม
                </label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.value}
                      type="button"
                      onClick={() => setForm({ ...form, color: sw.value })}
                      aria-label={sw.name}
                      className={`h-9 w-9 rounded-xl transition ${
                        form.color === sw.value
                          ? 'scale-110 ring-2 ring-indigo-400 ring-offset-2 dark:ring-offset-slate-900'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: sw.value }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  ไอคอน
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ICON_OPTIONS.map((ic) => (
                    <button
                      key={ic.key}
                      type="button"
                      title={ic.label}
                      onClick={() => setForm({ ...form, icon: ic.key })}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                        form.icon === ic.key
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300'
                      }`}
                    >
                      <RoutineIcon name={ic.key} className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Research-backed If-Then Implementation Intention Cue */}
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
              <Sparkles className="h-4 w-4 text-indigo-500" />
              <span>ตัวกระตุ้นเตือนความจำ (If-Then Cue — ไม่บังคับ)</span>
            </label>
            <input
              type="text"
              maxLength={150}
              value={form.cueText}
              onChange={(e) => setForm({ ...form, cueText: e.target.value })}
              placeholder="เช่น หลังอาบน้ำตอนเย็น ก่อนเปิดมือถือ ให้หยิบหนังสือทันที"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              ข้อความนี้จะถูกแนบไปกับการแจ้งเตือน ช่วยให้สมองจำบริบทได้ง่ายขึ้น
            </p>
          </div>

          {/* Smart Notifications Box (Forgetful-Proof) */}
          <div className="space-y-3 rounded-2xl border border-indigo-500/25 bg-indigo-500/5 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-indigo-500" />
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    เปิดแจ้งเตือนกิจกรรมนี้
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ส่งผ่าน Web Push ฟรีไม่อั้น (ไม่ส่งซ้ำถ้าติ๊กเสร็จแล้ว)
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={form.notifyEnabled}
                onChange={(e) => setForm({ ...form, notifyEnabled: e.target.checked })}
                className="h-6 w-6 accent-indigo-600"
              />
            </div>

            {form.notifyEnabled && (
              <div className="space-y-3 border-t border-indigo-500/15 pt-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    เวลาแจ้งเตือนมาตรฐานแบบระบุเอง (ไม่บังคับ — ถ้าเว้นว่างจะใช้เวลาเริ่มลบด้วยเวลาล่วงหน้าด้านล่าง)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={form.defaultNotifyTime}
                      onChange={(e) => setForm({ ...form, defaultNotifyTime: e.target.value })}
                      className="h-10 rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    {form.defaultNotifyTime && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, defaultNotifyTime: '' })}
                        className="text-xs font-semibold text-slate-500 underline"
                      >
                        ล้าง (ใช้เวลาเริ่ม)
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    หรือแจ้งเตือนล่วงหน้าก่อนเวลาเริ่ม
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {NOTIFY_BEFORE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setForm({ ...form, notifyBeforeMinutes: opt.value })}
                        className={`h-9 rounded-xl px-3 text-xs font-semibold transition ${
                          form.notifyBeforeMinutes === opt.value
                            ? 'bg-indigo-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <Repeat className="h-4 w-4 text-amber-500" />
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        เตือนซ้ำถ้ายังไม่ติ๊ก (กันลืม!)
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        ถ้าเลยเวลาเริ่ม +{form.followUpAfterMinutes} นาทีแล้วยังไม่ติ๊ก จะสะกิดเตือนอีก 1 ครั้ง
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.followUpEnabled}
                    onChange={(e) => setForm({ ...form, followUpEnabled: e.target.checked })}
                    className="h-5 w-5 accent-amber-500"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-emerald-500" />
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        ส่งแจ้งเตือนเข้า LINE ด้วย
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        เลือกเปิดเฉพาะรายการสำคัญเพื่อประหยัดโควตา LINE ฟรี 300 ข้อความ/เดือน
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.lineNotifyEnabled}
                    onChange={(e) => setForm({ ...form, lineNotifyEnabled: e.target.checked })}
                    className="h-5 w-5 accent-emerald-600"
                  />
                </label>
              </div>
            )}
          </div>

          </div>

          {/* Sticky Bottom Action Bar with iPhone Safe-Area */}
          <div className="safe-bottom-sheet flex shrink-0 gap-3 border-t border-slate-200/80 bg-white/95 px-5 pt-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={onClose}
              className="h-12 flex-1 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-12 flex-[2] rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-base font-bold text-white shadow-glow transition hover:brightness-110 disabled:opacity-60"
            >
              {saving ? 'กำลังบันทึก...' : initialRoutine ? 'บันทึกการแก้ไข' : 'เพิ่มกิจกรรม'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
