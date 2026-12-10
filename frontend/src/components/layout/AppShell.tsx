'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  Clock,
  History,
  LogOut,
  MessageSquareWarning,
  Moon,
  PlusCircle,
  Settings,
  ShieldAlert,
  Sun,
  Wallet,
} from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { apiFetch } from '@/lib/api';
import { registerServiceWorker } from '@/lib/push';

const NAV_ITEMS = [
  { href: '/today', label: 'วันนี้', compactLabel: 'วันนี้', mobileLabel: 'วันนี้', icon: Clock, accent: false },
  { href: '/manage', label: 'เพิ่มกิจกรรม', compactLabel: 'เพิ่มงาน', mobileLabel: 'เพิ่มงาน', icon: PlusCircle, accent: true },
  { href: '/finance', label: 'รายรับรายจ่าย', compactLabel: 'การเงิน', mobileLabel: 'การเงิน', icon: Wallet, accent: false },
  { href: '/weekly', label: 'รายสัปดาห์', compactLabel: 'สัปดาห์', mobileLabel: 'สัปดาห์', icon: CalendarDays, accent: false },
  { href: '/history', label: 'ประวัติ', compactLabel: 'ประวัติ', mobileLabel: 'ประวัติ', icon: History, accent: false },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, isPreviewMode, isAdmin, profileDisplayName, profileAvatarUrl, signOut } =
    useAuth();
  const { theme, toggleTheme } = useTheme();
  const [onlineCount, setOnlineCount] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    registerServiceWorker().catch(() => undefined);
  }, []);

  // Close mobile/profile dropdown when navigating or clicking outside
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  // Free-tier DB online heartbeat (pings every 60s ONLY while browser tab is visible)
  useEffect(() => {
    if (!user) return;
    const sendBeat = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      apiFetch<{ ok: boolean; onlineCount: number }>('/api/community/heartbeat', {
        method: 'POST',
      })
        .then((res) => {
          if (typeof res.onlineCount === 'number') setOnlineCount(res.onlineCount);
        })
        .catch(() => undefined);
    };
    sendBeat();
    const id = window.setInterval(sendBeat, 60_000);
    return () => window.clearInterval(id);
  }, [user]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-11 w-11 animate-spin rounded-full border-4 border-indigo-500/25 border-t-indigo-500" />
          <p className="text-sm text-slate-500 dark:text-slate-400">กำลังโหลดตารางของคุณ...</p>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    setMenuOpen(false);
    await signOut();
    router.replace('/login');
  };

  return (
    <div className="relative min-h-screen overflow-x-clip pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-12">
      {/* Ambient Background Glow */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-96 w-[44rem] -translate-x-1/2 rounded-full bg-indigo-500/12 blur-3xl dark:bg-indigo-600/15" />
        <div className="absolute right-0 top-1/3 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl dark:bg-emerald-500/10" />
      </div>

      {/* Top Sticky Header — Crisp Single-Line Layout Across Phone, iPad, Laptop & Desktop */}
      <header className="sticky top-0 z-40 border-b border-slate-200/75 bg-white/90 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#070b14]/90">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-3 sm:h-16 sm:px-6">
          {/* Top-Left: Brand Logo + Name */}
          <Link href="/today" className="group flex shrink-0 items-center gap-2 whitespace-nowrap">
            <BrandLogo className="h-9 w-9 shrink-0 transition-transform duration-200 group-hover:scale-105 sm:h-10 sm:w-10" />
            <div className="leading-tight">
              <p className="text-sm font-extrabold tracking-tight text-[#1c2d4a] dark:text-white sm:text-base lg:text-lg">
                My Routine
              </p>
              <p className="hidden text-[10px] font-medium text-slate-500 dark:text-slate-400 2xl:block">
                กิจวัตรประจำวัน & แจ้งเตือน
              </p>
            </div>
          </Link>

          {/* Desktop & iPad Navigation Pills (Strictly Single-Line whitespace-nowrap) */}
          <nav className="hidden shrink-0 items-center gap-0.5 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900/90 md:flex lg:gap-1">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-bold transition-all lg:px-3.5 lg:text-sm ${
                    active
                      ? 'bg-indigo-600 text-white shadow-glow'
                      : item.accent
                        ? 'text-indigo-600 hover:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/15'
                        : 'text-slate-600 hover:bg-white/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="xl:hidden">{item.compactLabel}</span>
                  <span className="hidden xl:inline">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Controls — Balanced & Compact (Never squeezes center nav!) */}
          <div className="flex shrink-0 items-center gap-1.5">
            {/* Community / Report Status */}
            <Link
              href="/community"
              title="สถานะคนออนไลน์ & แจ้งปัญหาต่อแอดมิน"
              className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-bold transition sm:h-10 ${
                pathname.startsWith('/community')
                  ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                  : 'border-sky-500/35 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300'
              }`}
            >
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <MessageSquareWarning className="h-4 w-4 shrink-0" />
              <span className="hidden xl:inline">
                สถานะ{onlineCount !== null ? ` (${onlineCount})` : ''}
              </span>
            </Link>

            {/* Notification Bell Shortcut (Visible on BOTH Mobile & Desktop!) */}
            <Link
              href="/manage?tab=settings"
              title="ตั้งค่าแจ้งเตือน Web Push & LINE"
              aria-label="ตั้งค่าแจ้งเตือน Web Push & LINE"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300 sm:h-10 sm:w-10"
            >
              <Bell className="h-4 w-4" />
            </Link>

            {/* Desktop Admin Shortcut */}
            {isAdmin && (
              <Link
                href="/admin"
                title="หน้าผู้ดูแลระบบ (ดูประวัติการสมัคร & ปิดบัญชี)"
                className={`hidden h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-bold transition md:flex ${
                  pathname.startsWith('/admin')
                    ? 'border-rose-500 bg-rose-600 text-white shadow-sm'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 dark:text-rose-300'
                }`}
              >
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span className="hidden lg:inline">Admin</span>
              </Link>
            )}

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="สลับโหมดมืด/สว่าง"
              title="สลับโหมดมืด/สว่าง"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 sm:h-10 sm:w-10"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {/* Circular Profile Avatar Menu (Works cleanly on ALL devices — keeps Mobile Header spacious!) */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="เปิดเมนูโปรไฟล์และการตั้งค่า"
                className="flex h-9 items-center gap-1.5 rounded-full border border-slate-200/90 bg-white p-0.5 pr-2 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 sm:h-10 sm:pr-2.5"
              >
                <UserAvatar
                  src={profileAvatarUrl}
                  name={profileDisplayName}
                  size="xs"
                  online={true}
                  className="sm:hidden"
                />
                <UserAvatar
                  src={profileAvatarUrl}
                  name={profileDisplayName}
                  size="sm"
                  online={true}
                  className="hidden sm:inline-flex"
                />
                <span className="hidden max-w-[90px] truncate text-xs font-bold text-slate-700 dark:text-slate-200 xl:inline">
                  {profileDisplayName}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {/* Sleek Profile & Quick Settings Dropdown */}
              {menuOpen && (
                <div className="surface-card absolute right-0 mt-2 w-64 origin-top-right p-2 shadow-2xl animate-fade-up">
                  <div className="flex items-center gap-3 border-b border-slate-200/80 px-3 py-2.5 dark:border-slate-800">
                    <UserAvatar
                      src={profileAvatarUrl}
                      name={profileDisplayName}
                      size="md"
                      online={true}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {profileDisplayName}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {isAdmin ? 'ผู้ดูแลระบบ (Admin)' : 'สมาชิก My Routine'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-1.5 space-y-1">
                    <Link
                      href="/finance"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Wallet className="h-4 w-4 text-emerald-500" />
                      <span>กราฟรายรับรายจ่าย (7 วัน / 2 ปี)</span>
                    </Link>

                    <Link
                      href="/manage?tab=settings"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Settings className="h-4 w-4 text-indigo-500" />
                      <span>รูปโปรไฟล์ & แจ้งเตือน</span>
                    </Link>

                    <Link
                      href="/community"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <span className="flex items-center gap-2.5">
                        <MessageSquareWarning className="h-4 w-4 text-sky-500" />
                        <span>สถานะเว็บ & แจ้งปัญหา</span>
                      </span>
                      {onlineCount !== null && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                          {onlineCount} ออนไลน์
                        </span>
                      )}
                    </Link>

                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl bg-rose-500/10 px-3 py-2.5 text-sm font-bold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-300"
                      >
                        <ShieldAlert className="h-4 w-4" />
                        <span>ศูนย์ควบคุมแอดมิน (Admin)</span>
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>ออกจากระบบ</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* User Demo Mode Banner */}
      {isPreviewMode && (
        <div className="border-b border-amber-500/30 bg-amber-500/15 px-3 py-2 text-center text-[11px] font-semibold leading-snug text-amber-800 dark:text-amber-200 sm:text-xs">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
            <span>โหมดทดลองใช้งาน (ผู้ใช้ทั่วไป) • เก็บข้อมูลเฉพาะเครื่องนี้</span>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg bg-amber-600/20 px-2 py-0.5 text-[11px] font-bold text-amber-900 underline-offset-2 hover:bg-amber-600/30 dark:bg-amber-400/20 dark:text-amber-100"
            >
              เข้าสู่ระบบบัญชีจริง
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-3 pt-4 sm:px-6 sm:pt-6">{children}</main>

      {/* Mobile Bottom Navigation Bar — Clean 5-Tab Bar with Cute Icons + Clear Labels */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/85 bg-white/95 backdrop-blur-xl dark:border-slate-800/90 dark:bg-[#090e1c]/95 md:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5 gap-0.5 px-1.5 pt-1.5">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl px-0.5 transition-all active:scale-95 ${
                  active
                    ? 'bg-indigo-600 text-white shadow-glow'
                    : item.accent
                      ? 'bg-indigo-500/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : ''}`} />
                <span className="max-w-full truncate text-[10px] font-bold leading-none">
                  {item.mobileLabel}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
