'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { TodayRoutineItem } from '@/lib/types';

interface FocusTimerModalProps {
  routine: TodayRoutineItem | null;
  onClose: () => void;
  onComplete: (routine: TodayRoutineItem) => void;
}

const PRESET_MINS = [15, 25, 45, 60];

export function FocusTimerModal({ routine, onClose, onComplete }: FocusTimerModalProps) {
  const defaultSeconds = routine
    ? Math.max(5, Math.min(180, routine.durationMinutes || 25)) * 60
    : 25 * 60;

  const [totalSeconds, setTotalSeconds] = useState(defaultSeconds);
  const [remaining, setRemaining] = useState(defaultSeconds);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!routine) return;
    const secs = Math.max(5, Math.min(180, routine.durationMinutes || 25)) * 60;
    setTotalSeconds(secs);
    setRemaining(secs);
    setRunning(false);
  }, [routine]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  if (!routine) return null;

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const pct = totalSeconds > 0 ? ((totalSeconds - remaining) / totalSeconds) * 100 : 0;

  const selectPreset = (m: number) => {
    setRunning(false);
    setTotalSeconds(m * 60);
    setRemaining(m * 60);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="surface-card safe-bottom-sheet relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-b-none rounded-t-3xl px-5 pt-3 animate-fade-up sm:rounded-3xl sm:p-6">
        <div className="mb-3 flex justify-center sm:hidden">
          <span className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดหน้าต่างจับเวลา"
          className="absolute right-4 top-4 rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-5 flex items-center gap-2.5 pr-8">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
            style={{ backgroundColor: routine.color }}
          >
            <Timer className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-500">
              Focus Timer
            </p>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{routine.title}</h3>
          </div>
        </div>

        {/* Countdown Display */}
        <div className="mb-5 flex flex-col items-center rounded-2xl bg-slate-100/80 py-7 dark:bg-slate-950/70">
          <div className="font-mono text-6xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </div>
          <div className="mt-4 h-2 w-4/5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          {remaining === 0 && (
            <p className="mt-3 text-sm font-semibold text-emerald-500">
              ครบเวลาแล้ว! กดปุ่มด้านล่างเพื่อติ๊กทำเสร็จได้เลย
            </p>
          )}
        </div>

        {/* Preset Pills */}
        <div className="mb-5 grid grid-cols-4 gap-2">
          {PRESET_MINS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => selectPreset(m)}
              className={`h-11 rounded-xl text-sm font-semibold transition ${
                totalSeconds === m * 60
                  ? 'bg-indigo-600 text-white shadow-glow'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {m} นาที
            </button>
          ))}
        </div>

        {/* Controls */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 text-base font-semibold text-white shadow-glow transition hover:bg-indigo-500"
          >
            {running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            <span>{running ? 'พักชั่วคราว' : 'เริ่มจับเวลา'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setRemaining(totalSeconds);
            }}
            aria-label="รีเซ็ตเวลา"
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <RotateCcw className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onComplete(routine);
            onClose();
          }}
          className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-base font-semibold text-white shadow-glow-emerald transition hover:bg-emerald-500"
        >
          <CheckCircle2 className="h-5 w-5" />
          <span>ทำเสร็จแล้ว & ติ๊กบันทึก</span>
        </button>
      </div>
    </div>
  );
}
