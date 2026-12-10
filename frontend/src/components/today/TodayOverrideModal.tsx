'use client';

import React, { useEffect, useState } from 'react';
import { Bell, Clock, MessageSquare, RotateCcw, X } from 'lucide-react';
import { TodayRoutineItem } from '@/lib/types';

export interface TodayOverridePayload {
  overrideTitle: string | null;
  overrideStartTime: string | null;
  overrideEndTime: string | null;
  overrideNotifyTime: string | null;
  overrideNotifyEnabled: boolean;
  overrideLineNotifyEnabled: boolean;
  isCancelled: boolean;
}

interface TodayOverrideModalProps {
  item: TodayRoutineItem | null;
  saving: boolean;
  onClose: () => void;
  onSave: (routineId: string, payload: TodayOverridePayload) => Promise<void>;
  onReset: (routineId: string) => Promise<void>;
}

export function TodayOverrideModal({
  item,
  saving,
  onClose,
  onSave,
  onReset,
}: TodayOverrideModalProps) {
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [customNotifyTime, setCustomNotifyTime] = useState('');
  const [notifyEnabled, setNotifyEnabled] = useState(true);
  const [lineNotifyEnabled, setLineNotifyEnabled] = useState(true);
  const [isCancelled, setIsCancelled] = useState(false);

  useEffect(() => {
    if (!item) return;
    setTitle(item.effectiveTitle);
    setStartTime(item.effectiveStartTime);
    setEndTime(item.effectiveEndTime);
    setCustomNotifyTime(item.override?.overrideNotifyTime || '');
    setNotifyEnabled(item.effectiveNotifyEnabled);
    setLineNotifyEnabled(item.effectiveLineNotifyEnabled);
    setIsCancelled(item.isCancelled);
  }, [item]);

  if (!item) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave(item.id, {
      overrideTitle: title.trim() !== item.title ? title.trim() : null,
      overrideStartTime: startTime !== item.startTime ? startTime : null,
      overrideEndTime: endTime !== item.endTime ? endTime : null,
      overrideNotifyTime: customNotifyTime.trim() ? customNotifyTime.trim() : null,
      overrideNotifyEnabled: notifyEnabled,
      overrideLineNotifyEnabled: lineNotifyEnabled,
      isCancelled,
    });
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="surface-card flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-b-none rounded-t-3xl sm:rounded-3xl">
        {/* Native Mobile Sheet Handle */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <span className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        <div className="flex shrink-0 items-center justify-between border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800 sm:px-6 sm:py-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-500">
              ปรับเปลี่ยนเฉพาะวันนี้เท่านั้น
            </p>
            <h2 className="text-base font-bold text-slate-900 dark:text-white sm:text-lg">
              เปลี่ยนกิจกรรม & เวลาแจ้งเตือน LINE
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {/* Standard schedule reminder info */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
            <p>
              <strong>ค่ามาตรฐานของกิจกรรมนี้:</strong> {item.startTime} – {item.endTime} น. •
              แจ้งเตือนมาตรฐาน{' '}
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                {item.standardNotifyTime} น.
              </span>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              การแก้ไขในหน้านี้มีผลเฉพาะวันนี้ ไม่กระทบตารางมาตรฐานของวันอื่นๆ ครับ
            </p>
          </div>

          {/* Activity Title for Today */}
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              ชื่อกิจกรรมสำหรับวันนี้
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
            />
          </div>

          {/* Activity Start / End for Today */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
                <Clock className="h-4 w-4 text-indigo-500" />
                <span>เวลาเริ่มวันนี้</span>
              </label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-base text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                เวลาจบวันนี้
              </label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-base text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
              />
            </div>
          </div>

          {/* Custom Notification Time (with Automatic Standard Fallback!) */}
          <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-emerald-500" />
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    เลือกเวลาแจ้งเตือนเฉพาะวันนี้
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    ถ้าไม่เลือกไว้ ระบบจะใช้เวลามาตรฐาน ({item.standardNotifyTime} น.) โดยอัตโนมัติ
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={notifyEnabled}
                onChange={(e) => setNotifyEnabled(e.target.checked)}
                className="h-5 w-5 accent-emerald-600"
              />
            </div>

            {notifyEnabled && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="time"
                    value={customNotifyTime}
                    onChange={(e) => setCustomNotifyTime(e.target.value)}
                    className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 font-mono text-base text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  {customNotifyTime ? (
                    <button
                      type="button"
                      onClick={() => setCustomNotifyTime('')}
                      className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      ใช้เวลามาตรฐาน
                    </button>
                  ) : (
                    <span className="rounded-xl bg-indigo-500/12 px-3 py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                      กำลังใช้มาตรฐาน
                    </span>
                  )}
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-emerald-500/25 bg-white/80 px-3.5 py-2.5 dark:bg-slate-900/70">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-emerald-500" />
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        แจ้งเตือนไปที่ LINE เมื่อถึงเวลา
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        ส่งการ์ด Flex Message เข้าแชท LINE (พร้อม Web Push)
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={lineNotifyEnabled}
                    onChange={(e) => setLineNotifyEnabled(e.target.checked)}
                    className="h-5 w-5 accent-emerald-600"
                  />
                </label>
              </>
            )}
          </div>

          {/* Cancel Today Only Option */}
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
            <div>
              <p className="text-xs font-bold text-amber-800 dark:text-amber-200">
                งดกิจกรรมนี้เฉพาะวันนี้ (ไม่แจ้งเตือนวันนี้)
              </p>
              <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
                วันอื่นยังคงอยู่ในตารางปกติ
              </p>
            </div>
            <input
              type="checkbox"
              checked={isCancelled}
              onChange={(e) => setIsCancelled(e.target.checked)}
              className="h-5 w-5 accent-amber-500"
            />
          </label>

          </div>

          {/* Sticky Bottom Action Footer with Safe-Area */}
          <div className="safe-bottom-sheet flex shrink-0 flex-wrap gap-2.5 border-t border-slate-200/80 bg-white/95 px-5 pt-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 sm:px-6 sm:py-4">
            {item.isOverriddenToday && (
              <button
                type="button"
                disabled={saving}
                onClick={() => onReset(item.id)}
                className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <RotateCcw className="h-4 w-4" />
                <span>คืนค่ามาตรฐาน</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="h-12 flex-1 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-base font-bold text-white shadow-glow transition hover:brightness-110 disabled:opacity-60"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึกเฉพาะวันนี้'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
