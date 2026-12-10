'use client';

import React, { useEffect, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, Check, Wallet, X } from 'lucide-react';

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

  const [mode, setMode] = useState<'expense' | 'income'>(initialMode);
  const [amountStr, setAmountStr] = useState<string>(initialAmt > 0 ? String(initialAmt) : '');
  const [note, setNote] = useState<string>(financeNote || '');

  useEffect(() => {
    const nextMode: 'expense' | 'income' =
      incomeAmount > 0 && expenseAmount === 0 ? 'income' : 'expense';
    const nextAmt = nextMode === 'income' ? incomeAmount : expenseAmount;
    setMode(nextMode);
    setAmountStr(nextAmt > 0 ? String(nextAmt) : '');
    setNote(financeNote || '');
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

  const hasSavedValue = incomeAmount > 0 || expenseAmount > 0;

  return (
    <div
      className={`mt-2 rounded-xl border px-2.5 py-2 transition ${
        incomeAmount > 0
          ? 'border-emerald-500/35 bg-emerald-500/8'
          : expenseAmount > 0
            ? 'border-rose-500/30 bg-rose-500/6'
            : 'border-slate-200/80 bg-slate-50/75 dark:border-slate-800/80 dark:bg-slate-950/40'
      }`}
    >
      <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
        <span className="hidden items-center text-slate-400 sm:inline-flex" title="รายรับรายจ่าย">
          <Wallet className="h-3.5 w-3.5" />
        </span>

        {/* Compact Expense / Income Toggle */}
        <div className="grid shrink-0 grid-cols-2 rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => {
              setMode('expense');
              if (parsedAmount > 0) commit('expense', amountStr, note);
            }}
            className={`flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-bold transition ${
              mode === 'expense'
                ? 'bg-rose-500 text-white shadow-sm'
                : 'text-slate-500 hover:text-rose-500 dark:text-slate-400'
            }`}
          >
            <ArrowDownCircle className="h-3 w-3" />
            <span>รายจ่าย</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('income');
              if (parsedAmount > 0) commit('income', amountStr, note);
            }}
            className={`flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-bold transition ${
              mode === 'income'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-500 hover:text-emerald-600 dark:text-slate-400'
            }`}
          >
            <ArrowUpCircle className="h-3 w-3" />
            <span>รายรับ</span>
          </button>
        </div>

        {/* Baht Amount Input */}
        <div className="relative w-24 shrink-0 sm:w-28">
          <span
            className={`pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold ${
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
            className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-6 pr-2 font-mono text-xs font-bold tabular-nums text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        {/* Short Finance Note */}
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
          placeholder={mode === 'income' ? 'ที่มา (เช่น ขายของ, รับเงิน)' : 'รายการ (เช่น ค่าข้าว, ค่ารถ)'}
          aria-label="หมายเหตุรายรับรายจ่าย"
          className="h-8 min-w-[110px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />

        {isDirty && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => commit()}
            title="บันทึกรายรับรายจ่าย"
            className="flex h-8 shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-[11px] font-bold text-white hover:bg-indigo-500"
          >
            <Check className="h-3.5 w-3.5" />
            <span>บันทึก</span>
          </button>
        )}

        {hasSavedValue && !isDirty && (
          <button
            type="button"
            onClick={() => {
              setAmountStr('');
              setNote('');
              onSave({ incomeAmount: 0, expenseAmount: 0, financeNote: null });
            }}
            title="ล้างยอดเงินช่องนี้"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
