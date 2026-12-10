'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  BadgeInfo,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiFetch, ApiError } from '@/lib/api';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

function extractInviteCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('://') || trimmed.includes('invite=')) {
      const normalized = trimmed.includes('://')
        ? trimmed
        : `https://local.invalid/${trimmed.replace(/^\/+/, '')}`;
      const url = new URL(normalized);
      const fromParam = url.searchParams.get('invite');
      if (fromParam) return fromParam.trim();
    }
  } catch {
    // fallback below
  }
  const match = trimmed.match(/[?&]invite=([^&\s#]+)/i);
  if (match && match[1]) {
    return decodeURIComponent(match[1]).trim();
  }
  return trimmed;
}

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading } = useAuth();
  const { showToast } = useToast();

  const initialInvite = searchParams.get('invite') || '';

  const [displayName, setDisplayName] = useState('');
  const [fullName, setFullName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [registerReason, setRegisterReason] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState(initialInvite);
  const [inviteRequired, setInviteRequired] = useState<boolean>(true);
  const [inviteStatus, setInviteStatus] = useState<'checking' | 'valid' | 'invalid'>('checking');
  const [inviteError, setInviteError] = useState('');
  const [manualUnlockOpen, setManualUnlockOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!loading && user) {
      router.replace('/today');
    }
  }, [loading, user, router]);

  const verifyInvite = async (rawInput: string, showErrorOnInvalid = false) => {
    const codeToCheck = extractInviteCode(rawInput);
    if (codeToCheck && codeToCheck !== inviteCode) {
      setInviteCode(codeToCheck);
    }
    setInviteError('');
    setInviteStatus('checking');
    try {
      const res = await apiFetch<{ inviteRequired: boolean; valid: boolean }>(
        '/api/auth/check-invite',
        {
          method: 'POST',
          requireAuth: false,
          body: JSON.stringify({ inviteCode: codeToCheck }),
        }
      );
      setInviteRequired(res.inviteRequired);
      const isValid = !res.inviteRequired || res.valid;
      setInviteStatus(isValid ? 'valid' : 'invalid');
      if (!isValid && showErrorOnInvalid) {
        setInviteError(
          codeToCheck
            ? `รหัสหรือลิงก์เชิญไม่ถูกต้อง ("${codeToCheck}") กรุณาตรวจสอบกับเจ้าของเว็บอีกครั้ง`
            : 'กรุณาวางลิงก์เชิญ หรือกรอกรหัสเชิญก่อนกดตรวจสอบ'
        );
      }
    } catch {
      // Fail closed when backend is unreachable if no invite code provided
      setInviteRequired(true);
      setInviteStatus(codeToCheck ? 'valid' : 'invalid');
    }
  };

  useEffect(() => {
    verifyInvite(initialInvite, false);
  }, [initialInvite]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isSupabaseConfigured()) {
      setErrorMsg('ยังไม่ได้ตั้งค่า NEXT_PUBLIC_SUPABASE_URL และ ANON_KEY ในไฟล์ .env.local');
      return;
    }

    setSubmitting(true);
    try {
      const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Bangkok';

      await apiFetch('/api/auth/register', {
        method: 'POST',
        requireAuth: false,
        body: JSON.stringify({
          displayName: displayName.trim(),
          fullName: fullName.trim(),
          contactInfo: contactInfo.trim(),
          registerReason: registerReason.trim(),
          email: email.trim().toLowerCase(),
          password,
          inviteCode: inviteCode.trim(),
          timezone: detectedTz,
        }),
      });

      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) {
        showToast({ message: 'สมัครสำเร็จ! กรุณาเข้าสู่ระบบ', type: 'success' });
        router.replace('/login');
        return;
      }

      showToast({ message: 'สร้างบัญชีสำเร็จ ยินดีต้อนรับสู่ My Routine!', type: 'success' });
      router.replace('/today');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-8">
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute left-1/2 top-10 h-80 w-80 -translate-x-1/2 rounded-full bg-violet-600/20 blur-3xl" />
      </div>

      <div className="surface-card w-full max-w-lg p-6 sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo className="mb-3 h-16 w-16 shadow-sm" />
          <span className="mb-1.5 rounded-full bg-indigo-500/12 px-3 py-0.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-300">
            สมัครสมาชิกผู้ใช้ทั่วไปเท่านั้น
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1c2d4a] dark:text-white">
            สมัครใช้งาน My Routine
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            กรอกข้อมูลพื้นฐานแล้วเข้าใช้งานได้ทันที (บัญชีแอดมินสร้างล่วงหน้าจากฝั่งเซิร์ฟเวอร์เท่านั้น)
          </p>
        </div>

        {inviteStatus === 'checking' ? (
          <div className="flex flex-col items-center gap-3 py-8">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-indigo-500/25 border-t-indigo-500" />
            <p className="text-sm text-slate-500 dark:text-slate-400">กำลังตรวจสอบสิทธิ์ลิงก์เชิญ...</p>
          </div>
        ) : inviteRequired && inviteStatus === 'invalid' ? (
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
              <Lock className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                พื้นที่ส่วนตัว (ต้องเข้าผ่านลิงก์เชิญเท่านั้น)
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                ไม่สามารถสมัครสมาชิกได้หากไม่ได้รับลิงก์เชิญจากเจ้าของเว็บ
              </p>
            </div>

            {manualUnlockOpen ? (
              <div className="space-y-2.5 text-left">
                {inviteError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-500 dark:text-rose-300">
                    {inviteError}
                  </div>
                )}
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => {
                    setInviteCode(e.target.value);
                    if (inviteError) setInviteError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      verifyInvite(inviteCode, true);
                    }
                  }}
                  placeholder="วางลิงก์เชิญเต็ม หรือ รหัสเชิญ (เช่น mr-...)"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => verifyInvite(inviteCode, true)}
                  className="h-11 w-full rounded-xl bg-indigo-600 text-sm font-bold text-white hover:bg-indigo-500"
                >
                  ตรวจสอบลิงก์ / รหัสเชิญ
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setManualUnlockOpen(true)}
                className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                มีรหัสเชิญอยู่แล้ว? กดเพื่อกรอกรหัสเชิญ
              </button>
            )}
          </div>
        ) : (
        <>
        {inviteRequired && inviteStatus === 'valid' && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-5 w-5 shrink-0" />
            <span>ตรวจพบลิงก์เชิญที่ถูกต้อง พร้อมสร้างบัญชีได้เลย!</span>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {inviteRequired && (
            <input type="hidden" value={inviteCode} readOnly />
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                ชื่อเล่น / ชื่อที่แสดง *
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="เช่น พีท, มิน"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-base text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                ชื่อ-นามสกุล *
              </label>
              <div className="relative">
                <BadgeInfo className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="เช่น สมชาย ใจดี"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-base text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                ช่องทางติดต่อ (LINE ID / เบอร์โทร) *
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  placeholder="LINE ID หรือ 08x-xxx-xxxx"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-base text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                รู้จักจากไหน / เป็นเพื่อนใคร
              </label>
              <div className="relative">
                <MessageSquare className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  maxLength={200}
                  value={registerReason}
                  onChange={(e) => setRegisterReason(e.target.value)}
                  placeholder="เช่น เพื่อนห้องเรียน / เพื่อนที่มอ"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-base text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                อีเมล *
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-base text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                รหัสผ่าน *
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-base text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-base font-semibold text-white shadow-glow transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
          >
            {submitting ? (
              <span>กำลังสร้างบัญชี...</span>
            ) : (
              <>
                <span>สมัครและเข้าใช้งานทันที</span>
                <ArrowRight className="h-5 w-5" />
              </>
            )}
          </button>
        </form>
        </>
        )}

        <div className="mt-6 border-t border-slate-200/80 pt-5 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          มีบัญชีอยู่แล้ว?{' '}
          <Link
            href="/login"
            className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            เข้าสู่ระบบ
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-500/25 border-t-indigo-500" />
        </div>
      }
    >
      <RegisterFormContent />
    </Suspense>
  );
}
