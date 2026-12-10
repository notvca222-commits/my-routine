'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatBaht } from './HourlyFinanceBox';

export interface FinanceChartBarItem {
  key: string;
  label: string;
  subLabel?: string;
  fullTitle?: string;
  income: number;
  expense: number;
  isCurrent?: boolean;
}

interface FinanceBarChartProps {
  items: FinanceChartBarItem[];
  selectedKey?: string;
  onSelect?: (key: string) => void;
  compactScroll?: boolean;
  emptyMessage?: string;
}

export function formatCompactBaht(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  }
  if (abs >= 10_000) {
    return `${sign}${Math.round(abs / 1000)}k`;
  }
  if (abs >= 1_000) {
    const k = abs / 1000;
    return `${sign}${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return `${sign}${Math.round(abs).toLocaleString('th-TH')}`;
}

function computeNiceMax(rawMax: number): number {
  if (rawMax <= 0) return 1000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  let niceNormalized = 10;
  if (normalized <= 1.2) niceNormalized = 1.2;
  else if (normalized <= 1.5) niceNormalized = 1.5;
  else if (normalized <= 2) niceNormalized = 2;
  else if (normalized <= 2.5) niceNormalized = 2.5;
  else if (normalized <= 3) niceNormalized = 3;
  else if (normalized <= 4) niceNormalized = 4;
  else if (normalized <= 5) niceNormalized = 5;
  else if (normalized <= 6) niceNormalized = 6;
  else if (normalized <= 8) niceNormalized = 8;
  return Math.max(100, Math.ceil(niceNormalized * magnitude));
}

export function FinanceBarChart({
  items,
  selectedKey,
  onSelect,
  compactScroll = false,
  emptyMessage = 'ยังไม่มีข้อมูลรายรับรายจ่ายในช่วงเวลานี้',
}: FinanceBarChartProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!compactScroll || !selectedKey || !scrollContainerRef.current) return;
    const target = scrollContainerRef.current.querySelector<HTMLElement>(
      `[data-bar-key="${CSS.escape(selectedKey)}"]`
    );
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [compactScroll, selectedKey]);

  const { maxVal, hasAnyData } = useMemo(() => {
    let raw = 0;
    for (const item of items) {
      if (item.income > raw) raw = item.income;
      if (item.expense > raw) raw = item.expense;
    }
    return {
      maxVal: computeNiceMax(raw),
      hasAnyData: raw > 0,
    };
  }, [items]);

  const activeItem = useMemo(() => {
    const targetKey = hoveredKey ?? selectedKey;
    if (targetKey) {
      const found = items.find((i) => i.key === targetKey);
      if (found) return found;
    }
    return items[items.length - 1] ?? null;
  }, [hoveredKey, selectedKey, items]);

  const ticks = [1, 0.75, 0.5, 0.25, 0];

  if (!items.length) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Legend + Active Bar Readout (Always visible on mobile & desktop) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/90 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="flex items-center gap-3 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
            <span className="h-3 w-3 rounded-sm bg-gradient-to-t from-emerald-600 to-emerald-400" />
            รายรับ
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-300">
            <span className="h-3 w-3 rounded-sm bg-gradient-to-t from-rose-600 to-rose-400" />
            รายจ่าย
          </span>
        </div>

        {activeItem && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              {activeItem.fullTitle ||
                `${activeItem.label}${activeItem.subLabel ? ` ${activeItem.subLabel}` : ''}`}
            </span>
            <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              +{formatBaht(activeItem.income)}
            </span>
            <span className="font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400">
              -{formatBaht(activeItem.expense)}
            </span>
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                activeItem.income - activeItem.expense >= 0
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
              }`}
            >
              สุทธิ {activeItem.income - activeItem.expense >= 0 ? '+' : '-'}
              {formatBaht(activeItem.income - activeItem.expense)}
            </span>
          </div>
        )}
      </div>

      {/* Responsive Bar Chart Body */}
      <div className="relative rounded-2xl border border-slate-200/80 bg-white/80 p-3 dark:border-slate-800 dark:bg-slate-950/40 sm:p-4">
        {!hasAnyData && (
          <div className="mb-2 rounded-xl bg-slate-100/80 px-3 py-1.5 text-center text-xs font-medium text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            {emptyMessage} — กรอกยอดในช่องรายรับรายจ่ายใต้แต่ละชั่วโมง กราฟจะขึ้นให้อัตโนมัติครับ
          </div>
        )}

        <div className="flex gap-2">
          {/* Y-Axis Scale */}
          <div className="flex h-52 w-10 shrink-0 flex-col justify-between pb-9 pt-1 text-right font-mono text-[10px] font-semibold tabular-nums text-slate-400 sm:h-60 sm:w-12 sm:text-[11px]">
            {ticks.map((ratio) => (
              <span key={ratio} className="leading-none">
                {ratio === 0 ? '0' : `฿${formatCompactBaht(maxVal * ratio)}`}
              </span>
            ))}
          </div>

          {/* Scrollable Bars Area (smooth horizontal scroll for 24-month view on small phones) */}
          <div ref={scrollContainerRef} className="min-w-0 flex-1 overflow-x-auto pb-1">
            <div
              className={`relative flex h-52 flex-col justify-end sm:h-60 ${
                compactScroll
                  ? 'min-w-[680px] sm:min-w-[820px]'
                  : items.length > 9
                    ? 'min-w-[440px] sm:min-w-0'
                    : 'w-full'
              }`}
            >
              {/* Horizontal Dashed Gridlines */}
              <div className="pointer-events-none absolute inset-x-0 bottom-9 top-1 flex flex-col justify-between">
                {ticks.map((ratio) => (
                  <div
                    key={ratio}
                    className={`w-full border-t ${
                      ratio === 0
                        ? 'border-slate-300 dark:border-slate-700'
                        : 'border-dashed border-slate-200/85 dark:border-slate-800/85'
                    }`}
                  />
                ))}
              </div>

              {/* Grouped Bar Columns */}
              <div className="relative z-10 flex h-full items-end gap-1 sm:gap-1.5">
                {items.map((item) => {
                  const incPct =
                    item.income > 0 ? Math.max(3, Math.min(100, (item.income / maxVal) * 100)) : 0;
                  const expPct =
                    item.expense > 0
                      ? Math.max(3, Math.min(100, (item.expense / maxVal) * 100))
                      : 0;
                  const isSelected = selectedKey === item.key;

                  return (
                    <button
                      key={item.key}
                      data-bar-key={item.key}
                      type="button"
                      onClick={() => onSelect?.(item.key)}
                      onMouseEnter={() => setHoveredKey(item.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onFocus={() => setHoveredKey(item.key)}
                      onBlur={() => setHoveredKey(null)}
                      className={`group flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-xl px-0.5 pt-1 transition ${
                        isSelected
                          ? 'bg-indigo-500/12 ring-2 ring-indigo-500/50 dark:bg-indigo-500/18'
                          : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* Bars Track */}
                      <div className="flex w-full flex-1 items-end justify-center gap-0.5 px-0.5 sm:gap-1">
                        {/* Income Bar */}
                        <div className="flex h-full w-1/2 max-w-[18px] items-end">
                          <div
                            style={{ height: `${incPct}%` }}
                            className={`w-full rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400 transition-all duration-300 ${
                              item.income > 0 ? 'min-h-[4px] shadow-sm' : 'opacity-0'
                            }`}
                          />
                        </div>
                        {/* Expense Bar */}
                        <div className="flex h-full w-1/2 max-w-[18px] items-end">
                          <div
                            style={{ height: `${expPct}%` }}
                            className={`w-full rounded-t-md bg-gradient-to-t from-rose-600 to-rose-400 transition-all duration-300 ${
                              item.expense > 0 ? 'min-h-[4px] shadow-sm' : 'opacity-0'
                            }`}
                          />
                        </div>
                      </div>

                      {/* X-Axis Labels */}
                      <div className="mt-1.5 flex h-8 flex-col items-center justify-start leading-tight">
                        <span
                          className={`truncate text-[10px] font-bold sm:text-[11px] ${
                            isSelected
                              ? 'text-indigo-600 dark:text-indigo-300'
                              : item.isCurrent
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {item.label}
                        </span>
                        {item.subLabel && (
                          <span
                            className={`font-mono text-[9px] font-semibold tabular-nums sm:text-[10px] ${
                              isSelected
                                ? 'text-indigo-500 dark:text-indigo-300'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {item.subLabel}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {compactScroll && (
          <p className="mt-2 text-center text-[11px] font-medium text-slate-400 sm:hidden">
            ← ปัดซ้าย–ขวาเพื่อดูกราฟครบ 24 เดือน →
          </p>
        )}
      </div>
    </div>
  );
}
