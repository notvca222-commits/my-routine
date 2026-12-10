'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  CalendarDays,
  Clock,
  History,
  LogOut,
  MessageSquareWarning,
  Moon,
  PlusCircle,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { apiFetch } from '@/lib/api';
import { registerServiceWorker } from '@/lib/push';

const NAV_ITEMS = [
  { href: '/today', label: 'วันนี้', icon: Clock, accent: false },
  { href: '/manage', label: 'เพิ่มกิจกรรม', icon: PlusCircle, accent: true },
  { href: '/weekly', label: 'รายสัปดาห์', icon: CalendarDays, accent: false },
  { href: '/history', label: 'ประวัติ', icon: History, accent: false },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, isPreviewMode, isAdmin, profileDisplayName, profileAvatarUrl, signOut } =
    useAuth();
  const { theme, toggleTheme } = useTheme();
  const [onlineCount, setOnlineCount] = useState<number | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    registerServiceWorker().catch(() => undefined);
  }, []);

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
    await signOut();
    router.replace('/login');
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden pb-24 md:pb-12">
      {/* Ambient Background Glow */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-96 w-[44rem] -translate-x-1/2 rounded-full bg-indigo-500/12 blur-3xl dark:bg-indigo-600/15" />
        <div className="absolute right-0 top-1/3 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl dark:bg-emerald-500/10" />
      </div>

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/75 bg-white/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#070b14]/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          {/* Top-Left: Custom My Routine Logo + Brand Name */}
          <Link href="/today" className="flex shrink-0 items-center gap-2.5 group">
            <BrandLogo className="h-10 w-10 transition-transform duration-200 group-hover:scale-105" />
            <div className="leading-tight">
              <p className="text-base font-extrabold tracking-tight text-[#1c2d4a] dark:text-white sm:text-lg">
                My Routine
              </p>
              <p className="hidden text-[10px] font-medium text-slate-500 dark:text-slate-400 sm:block">
                กิจวัตรประจำวัน & แจ้งเตือน
              </p>
            </div>
          </Link>

          {/* Desktop & iPad Clear Labeled Navigation */}
          <nav className="hidden items-center gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900/90 md:flex">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold transition-all ${
                    active
                      ? 'bg-indigo-600 text-white shadow-glow'
                      : item.accent
                        ? 'text-indigo-600 hover:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/15'
                        : 'text-slate-600 hover:bg-white/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Quick Controls (Community/Report, LINE/Alert shortcut, Admin, Theme, Logout) */}
          <div className="flex items-center gap-1.5">
            <Link
              href="/community"
              title="สถานะผู้ใช้ & แจ้งปัญหาต่อแอดมิน"
              className={`flex h-10 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition ${
                pathname.startsWith('/community')
                  ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                  : 'border-sky-500/35 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300'
              }`}
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <MessageSquareWarning className="h-4 w-4" />
              <span className="hidden lg:inline">
                สถานะ/แจ้งปัญหา{onlineCount !== null ? ` (${onlineCount})` : ''}
              </span>
            </Link>

            <Link
              href="/manage?tab=settings"
              title="ตั้งค่าแจ้งเตือน Web Push & LINE"
              className="flex h-10 items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-2.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              <Bell className="h-4 w-4" />
              <span className="hidden xl:inline">แจ้งเตือน</span>
            </Link>

            {isAdmin && (
              <Link
                href="/admin"
                title="หน้าผู้ดูแลระบบ (ดูประวัติการสมัคร & ปิดบัญชี)"
                className={`flex h-10 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition ${
                  pathname.startsWith('/admin')
                    ? 'border-rose-500 bg-rose-600 text-white shadow-sm'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 dark:text-rose-300'
                }`}
              >
                <ShieldAlert className="h-4 w-4" />
                <span>Admin</span>
              </Link>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="สลับโหมดมืด/สว่าง"
              title="สลับโหมดมืด/สว่าง"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <Link
              href="/manage?tab=settings"
              title={`โปรไฟล์ของ ${profileDisplayName} (คลิกเพื่อเปลี่ยนรูปหรือตั้งค่าแจ้งเตือน)`}
              className="flex items-center gap-2 rounded-full border border-slate-200/80 bg-white p-0.5 pr-2.5 transition hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900"
            >
              <UserAvatar
                src={profileAvatarUrl}
                name={profileDisplayName}
                size="sm"
                online={true}
              />
              <span className="hidden max-w-[90px] truncate text-xs font-bold text-slate-700 dark:text-slate-200 xl:inline">
                {profileDisplayName}
              </span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              title="ออกจากระบบ"
              aria-label="ออกจากระบบ"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-500 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-rose-900 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Local Preview Banner */}
      {isPreviewMode && (
        <div className="border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-center text-xs font-semibold text-amber-800 dark:text-amber-200">
          โหมดทดลองดูหน้าเว็บ (Local Preview — บันทึกลงเบราว์เซอร์เครื่องนี้) • เชื่อมต่อ Supabase เพื่อซิงก์ข้ามเครื่องและรับแจ้งเตือนจริง
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pt-5 sm:px-6 md:pt-7">{children}</main>

      {/* Mobile Bottom Navigation Bar — Cute Icons + Clear Short Labels (Zero Confusion!) */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/85 bg-white/95 backdrop-blur-xl dark:border-slate-800/90 dark:bg-[#090e1c]/95 md:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1 px-2 pt-1.5">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-2xl px-1 transition-all active:scale-95 ${
                  active
                    ? 'bg-indigo-600 text-white shadow-glow'
                    : item.accent
                      ? 'bg-indigo-500/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : ''}`} />
                <span className="text-[11px] font-bold leading-none">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
