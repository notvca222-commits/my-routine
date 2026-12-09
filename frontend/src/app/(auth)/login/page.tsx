'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, KeyRound, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiFetch, ApiError } from '@/lib/api';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, configured, enterPreviewMode } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Owner 2-Step Verification state
  const [awaitingOwnerVerify, setAwaitingOwnerVerify] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpMode, setOtpMode] = useState<'pin' | 'email_otp'>('pin');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('disabled') === '1') {
        setErrorMsg(params.get('msg') || 'บัญชีของคุณถูกปิดการใช้งานโดยผู้ดูแลระบบ');
      }
    }
  }, []);

  useEffect(() => {
    if (!loading && user && !awaitingOwnerVerify) {
      router.replace('/today');
    }
  }, [loading, user, awaitingOwnerVerify, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isSupabaseConfigured()) {
      setErrorMsg('ยังไม่ได้ตั้งค่า NEXT_PUBLIC_SUPABASE_URL และ ANON_KEY ในไฟล์ .env.local');
      return;
    }

    setSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();

      // Check before sign-in if this is a protected Owner/Admin email requiring 2-step verification
      const ownerCheck = await apiFetch<{ requireVerifyCode: boolean }>(
        '/api/auth/check-owner-verify',
        {
          method: 'POST',
          requireAuth: false,
          body: JSON.stringify({ email: normalizedEmail }),
        }
      ).catch(() => ({ requireVerifyCode: false }));

      if (ownerCheck.requireVerifyCode) {
        setAwaitingOwnerVerify(true);
      }

      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error) {
        setAwaitingOwnerVerify(false);
        if (error.message.toLowerCase().includes('banned')) {
          setErrorMsg('บัญชีของคุณถูกระงับการใช้งานโดยผู้ดูแลระบบ');
        } else {
          setErrorMsg('อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
        }
        return;
      }

      if (ownerCheck.requireVerifyCode) {
        setOtpMode('pin');
        showToast({
          message: 'กรุณากรอกรหัสยืนยันตัวตนเจ้าของระบบ (หรือกดส่ง OTP เข้าอีเมล)',
          type: 'info',
        });
        return;
      }

      showToast({ message: 'เข้าสู่ระบบสำเร็จ ยินดีต้อนรับกลับ!', type: 'success' });
      router.replace('/today');
    } catch {
      setAwaitingOwnerVerify(false);
      setErrorMsg('ไม่สามารถเชื่อมต่อระบบยืนยันตัวตนได้');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendEmailOtp = async () => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: { shouldCreateUser: false },
      });
      if (error) {
        setErrorMsg(`ส่งรหัส OTP ไม่สำเร็จ: ${error.message}`);
        return;
      }
      setOtpMode('email_otp');
      setOtpSent(true);
      showToast({
        message: `ส่งรหัส OTP ยืนยันตัวตนไปยัง ${email.trim().toLowerCase()} แล้ว!`,
        type: 'success',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      if (otpMode === 'email_otp') {
        const supabase = getSupabaseClient();
        const { error } = await supabase.auth.verifyOtp({
          email: email.trim().toLowerCase(),
          token: verifyCode.trim(),
          type: 'email',
        });
        if (error) {
          setErrorMsg('รหัส OTP จากอีเมลไม่ถูกต้องหรือหมดอายุแล้ว');
          return;
        }
      } else {
        await apiFetch('/api/auth/verify-owner-code', {
          method: 'POST',
          body: JSON.stringify({ code: verifyCode.trim() }),
        });
      }

      setAwaitingOwnerVerify(false);
      showToast({ message: 'ยืนยันตัวตนเจ้าของระบบสำเร็จ!', type: 'success' });
      router.replace('/today');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('ยืนยันตัวตนไม่สำเร็จ กรุณาลองใหม่');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelVerify = async () => {
    const supabase = getSupabaseClient();
    await supabase.auth.signOut().catch(() => undefined);
    setAwaitingOwnerVerify(false);
    setVerifyCode('');
    setOtpSent(false);
    setErrorMsg('');
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute left-1/2 top-10 h-80 w-80 -translate-x-1/2 rounded-full bg-indigo-600/20 blur-3xl" />
      </div>

      <div className="surface-card w-full max-w-md p-7 sm:p-8">
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandLogo className="mb-3 h-16 w-16 shadow-sm" />
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1c2d4a] dark:text-white">
            My Routine
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {awaitingOwnerVerify
              ? 'ยืนยันตัวตน 2 ชั้นสำหรับบัญชีเจ้าของระบบ'
              : 'เข้าสู่ระบบเพื่อจัดการตารางเรียนและแจ้งเตือนส่วนตัว'}
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {awaitingOwnerVerify ? (
          <form onSubmit={handleVerifyOwner} className="space-y-4">
            <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/10 p-4 text-xs text-indigo-800 dark:text-indigo-200">
              <p className="flex items-center gap-1.5 font-bold">
                <ShieldCheck className="h-4 w-4" />
                <span>ป้องกันการแอบอ้างบัญชีเจ้าของ ({email})</span>
              </p>
              <p className="mt-1 opacity-90">
                {otpMode === 'email_otp'
                  ? 'กรอกรหัส 6 หลักที่ส่งไปยังกล่องจดหมายอีเมลของคุณ'
                  : 'กรอกรหัสยืนยันตัวตนเจ้าของระบบ 6 หลัก หรือกดปุ่มด้านล่างเพื่อรับ OTP ทางอีเมล'}
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                {otpMode === 'email_otp' ? 'รหัส OTP จากอีเมล' : 'รหัสยืนยันตัวตนเจ้าของระบบ'}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  placeholder="กรอกรหัส 6 หลัก"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 font-mono text-lg tracking-widest text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-base font-bold text-white shadow-glow transition hover:brightness-110 disabled:opacity-60"
            >
              <ShieldCheck className="h-5 w-5" />
              <span>{submitting ? 'กำลังตรวจสอบ...' : 'ยืนยันตัวตนและเข้าใช้งาน'}</span>
            </button>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={handleSendEmailOtp}
                className="h-11 w-full rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-xs font-bold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                {otpSent ? 'ส่งรหัส OTP เข้าอีเมลอีกครั้ง' : 'ส่งรหัสยืนยัน OTP เข้าอีเมลแทน'}
              </button>
              <button
                type="button"
                onClick={handleCancelVerify}
                className="h-10 w-full text-xs font-semibold text-slate-500 hover:underline"
              >
                ยกเลิกและกลับไปหน้าเข้าสู่ระบบ
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                อีเมล
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-base text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                รหัสผ่าน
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
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-base text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-base font-semibold text-white shadow-glow transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? (
                <span>กำลังเข้าสู่ระบบ...</span>
              ) : (
                <>
                  <span>เข้าสู่ระบบ</span>
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </button>
          </form>
        )}

        {!configured && !awaitingOwnerVerify && (
          <div className="mt-5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-center">
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
              ยังไม่ได้เชื่อมต่อ Supabase ในเครื่อง — ลองกดเข้าดู UI ทั้งหมดก่อนได้!
            </p>
            <button
              type="button"
              onClick={() => {
                enterPreviewMode();
                showToast({ message: 'เข้าสู่โหมดทดลองดู UI ทั้งหมดแล้ว', type: 'info' });
                router.replace('/today');
              }}
              className="mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
            >
              <Sparkles className="h-4 w-4" />
              <span>เข้าดูหน้าเว็บแบบทดลอง (Preview UI)</span>
            </button>
          </div>
        )}

        <div className="mt-6 border-t border-slate-200/80 pt-5 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          ยังไม่มีบัญชีใช่ไหม?{' '}
          <Link
            href="/register"
            className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            สมัครสมาชิกใหม่
          </Link>
        </div>
      </div>
    </div>
  );
}
