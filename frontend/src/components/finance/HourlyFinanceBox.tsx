'use client';

import React, { useEffect, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, Check, Plus, Wallet, X } from 'lucide-react';

interface HourlyFinanceBoxProps {
  incomeAmount: number;
  expenseAmount: number;
  financeNote: string | null;
  onSave: (patch: {
    incomeAmount: number;
    expenseAmount: number;
    financeNote: string | null;
  }) => void;
}

export function formatBaht(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('th-TH', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `฿${formatted}`;
}

export function HourlyFinanceBox({
  incomeAmount,
  expenseAmount,
  financeNote,
  onSave,
}: HourlyFinanceBoxProps) {
  const initialMode: 'expense' | 'income' =
    incomeAmount > 0 && expenseAmount === 0 ? 'income' : 'expense';
  const initialAmt = initialMode === 'income' ? incomeAmount : expenseAmount;
  const hasSavedValue = incomeAmount > 0 || expenseAmount > 0;

  const [expanded, setExpanded] = useState<boolean>(hasSavedValue);
  const [mode, setMode] = useState<'expense' | 'income'>(initialMode);
  const [amountStr, setAmountStr] = useState<string>(initialAmt > 0 ? String(initialAmt) : '');
  const [note, setNote] = useState<string>(financeNote || '');

  useEffect(() => {
    const nextMode: 'expense' | 'income' =
      incomeAmount > 0 && expenseAmount === 0 ? 'income' : 'expense';
    const nextAmt = nextMode === 'income' ? incomeAmount : expenseAmount;
    const saved = incomeAmount > 0 || expenseAmount > 0;
    setMode(nextMode);
    setAmountStr(nextAmt > 0 ? String(nextAmt) : '');
    setNote(financeNote || '');
    if (saved) setExpanded(true);
  }, [incomeAmount, expenseAmount, financeNote]);

  const parsedAmount = Math.max(0, Number(amountStr.replace(/,/g, '')) || 0);
  const currentSavedAmt = mode === 'income' ? incomeAmount : expenseAmount;
  const isDirty =
    parsedAmount !== currentSavedAmt ||
    (mode === 'income' && expenseAmount > 0) ||
    (mode === 'expense' && incomeAmount > 0) ||
    note.trim() !== (financeNote || '');

  const commit = (
    nextMode: 'expense' | 'income' = mode,
    nextAmtStr: string = amountStr,
    nextNote: string = note
  ) => {
    const num = Math.max(0, Math.round((Number(nextAmtStr.replace(/,/g, '')) || 0) * 100) / 100);
    const trimmedNote = nextNote.trim() || null;
    if (num === 0) {
      if (incomeAmount !== 0 || expenseAmount !== 0 || financeNote !== null) {
        onSave({ incomeAmount: 0, expenseAmount: 0, financeNote: null });
      }
      return;
    }
    onSave({
      incomeAmount: nextMode === 'income' ? num : 0,
      expenseAmount: nextMode === 'expense' ? num : 0,
      financeNote: trimmedNote,
    });
  };

  // Compact 1-line button when empty (keeps 24h mobile view super clean and fast to scroll!)
  if (!expanded && !hasSavedValue) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-200/90 bg-slate-50/70 px-3 text-xs font-semibold text-slate-500 transition hover:border-indigo-400/70 hover:bg-indigo-500/5 hover:text-indigo-600 active:scale-[0.99] dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400 dark:hover:text-indigo-300 sm:justify-start"
      >
        <Wallet className="h-3.5 w-3.5 shrink-0" />
        <Plus className="h-3 w-3 shrink-0" />
        <span>เพิ่มรายรับ / รายจ่ายช่วงเวลานี้</span>
      </button>
    );
  }

  return (
    <div
      className={`mt-2 rounded-xl border p-2.5 transition ${
        incomeAmount > 0
          ? 'border-emerald-500/35 bg-emerald-500/8'
          : expenseAmount > 0
            ? 'border-rose-500/30 bg-rose-500/6'
            : 'border-slate-200/90 bg-slate-50/85 dark:border-slate-800 dark:bg-slate-950/50'
      }`}
    >
      {/* Clean 2-Row Layout on Mobile (Zero Broken Wrap on 360px), 1-Row on Tablet/Desktop */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-1.5">
        {/* Row 1 on Mobile: Toggle + Amount */}
        <div className="flex items-center gap-2 sm:shrink-0 sm:gap-1.5">
          <span className="hidden items-center text-slate-400 sm:inline-flex" title="รายรับรายจ่าย">
            <Wallet className="h-3.5 w-3.5" />
          </span>

          {/* Thumb-Friendly Expense / Income Segmented Toggle */}
          <div className="grid shrink-0 grid-cols-2 rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => {
                setMode('expense');
                if (parsedAmount > 0) commit('expense', amountStr, note);
              }}
              className={`flex h-8 items-center justify-center gap-1 rounded-lg px-2.5 text-xs font-bold transition sm:h-7 sm:px-2 sm:text-[11px] ${
                mode === 'expense'
                  ? 'bg-rose-500 text-white shadow-sm'
                  : 'text-slate-500 hover:text-rose-500 dark:text-slate-400'
              }`}
            >
              <ArrowDownCircle className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
              <span>รายจ่าย</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('income');
                if (parsedAmount > 0) commit('income', amountStr, note);
              }}
              className={`flex h-8 items-center justify-center gap-1 rounded-lg px-2.5 text-xs font-bold transition sm:h-7 sm:px-2 sm:text-[11px] ${
                mode === 'income'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-emerald-600 dark:text-slate-400'
              }`}
            >
              <ArrowUpCircle className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
              <span>รายรับ</span>
            </button>
          </div>

          {/* Baht Amount Input */}
          <div className="relative min-w-0 flex-1 sm:w-28 sm:flex-none">
            <span
              className={`pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-sm font-bold sm:text-xs ${
                mode === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
              }`}
            >
              ฿
            </span>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              onBlur={() => commit()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              placeholder="0"
              aria-label="จำนวนเงิน"
              className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-7 pr-2.5 font-mono text-base font-bold tabular-nums text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:h-8 sm:rounded-lg sm:pl-6 sm:pr-2 sm:text-xs"
            />
          </div>
        </div>

        {/* Row 2 on Mobile: Full-Width Note + Save/Clear Action */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <input
            type="text"
            maxLength={160}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => {
              if (parsedAmount > 0 || hasSavedValue) commit();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            placeholder={
              mode === 'income' ? 'ที่มา (เช่น ขายของ, รับเงิน)' : 'รายการ (เช่น ค่าข้าว, ค่ารถ)'
            }
            aria-label="หมายเหตุรายรับรายจ่าย"
            className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-base text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:h-8 sm:rounded-lg sm:px-2.5 sm:text-xs"
          />

          {isDirty && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => commit()}
              title="บันทึกรายรับรายจ่าย"
              className="flex h-9 shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-500 sm:h-8 sm:rounded-lg sm:px-2.5 sm:text-[11px]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>บันทึก</span>
            </button>
          )}

          {!isDirty && (
            <button
              type="button"
              onClick={() => {
                setAmountStr('');
                setNote('');
                setExpanded(false);
                if (hasSavedValue) {
                  onSave({ incomeAmount: 0, expenseAmount: 0, financeNote: null });
                }
              }}
              title={hasSavedValue ? 'ล้างยอดเงินช่องนี้' : 'พับเก็บช่องรายรับรายจ่าย'}
              aria-label={hasSavedValue ? 'ล้างยอดเงินช่องนี้' : 'พับเก็บช่องรายรับรายจ่าย'}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 sm:h-8 sm:w-8 sm:rounded-lg"
            >
              <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
