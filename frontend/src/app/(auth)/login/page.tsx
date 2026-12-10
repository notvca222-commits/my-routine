'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  KeyRound,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiFetch, ApiError } from '@/lib/api';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import { ProfileResponse } from '@/lib/types';

type LoginPortal = 'member' | 'admin';

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, configured, isAdmin, enterPreviewMode } = useAuth();
  const { showToast } = useToast();

  const [portal, setPortal] = useState<LoginPortal>('member');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Owner / Admin 2-Step Verification state
  const [awaitingOwnerVerify, setAwaitingOwnerVerify] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpMode, setOtpMode] = useState<'pin' | 'email_otp'>('pin');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('mode') === 'admin') {
        setPortal('admin');
      }
      if (params.get('disabled') === '1') {
        setErrorMsg(params.get('msg') || 'บัญชีของคุณถูกปิดการใช้งานโดยผู้ดูแลระบบ');
      }
    }
  }, []);

  useEffect(() => {
    if (!loading && user && !awaitingOwnerVerify && !submitting) {
      router.replace(portal === 'admin' && isAdmin ? '/admin' : '/today');
    }
  }, [loading, user, awaitingOwnerVerify, submitting, portal, isAdmin, router]);

  const verifyPortalRoleAndRedirect = async (targetPortal: LoginPortal) => {
    try {
      const profile = await apiFetch<ProfileResponse>('/api/profile');
      if (targetPortal === 'admin' && profile.user.role !== 'ADMIN') {
        const supabase = getSupabaseClient();
        await supabase.auth.signOut().catch(() => undefined);
        setErrorMsg(
          'บัญชีนี้เป็นผู้ใช้ทั่วไป ไม่ใช่ผู้ดูแลระบบ กรุณาสลับไปเข้าสู่ระบบในแท็บ "ผู้ใช้ทั่วไป"'
        );
        return false;
      }

      showToast({
        message:
          targetPortal === 'admin'
            ? 'เข้าสู่ระบบผู้ดูแลระบบ (Admin) สำเร็จ!'
            : 'เข้าสู่ระบบสำเร็จ ยินดีต้อนรับกลับ!',
        type: 'success',
      });
      router.replace(targetPortal === 'admin' ? '/admin' : '/today');
      return true;
    } catch (err) {
      const supabase = getSupabaseClient();
      await supabase.auth.signOut().catch(() => undefined);
      setErrorMsg(
        err instanceof ApiError ? err.message : 'ไม่สามารถตรวจสอบสิทธิ์บัญชีได้ กรุณาลองใหม่'
      );
      return false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isSupabaseConfigured()) {
      setErrorMsg(
        'ยังไม่ได้เชื่อมต่อ Supabase ในเครื่อง — กดปุ่มโหมดทดลองด้านล่างเพื่อสลับดูหน้าผู้ใช้ทั่วไปและแอดมินได้เลย'
      );
      return;
    }

    setSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();

      // Check before sign-in if this is a protected Owner/Admin email requiring 2-step verification
      const ownerCheck = await apiFetch<{ requireVerifyCode: boolean; isOwnerEmail?: boolean }>(
        '/api/auth/check-owner-verify',
        {
          method: 'POST',
          requireAuth: false,
          body: JSON.stringify({ email: normalizedEmail }),
        }
      ).catch(() => ({ requireVerifyCode: false, isOwnerEmail: false }));

      if (portal === 'admin' && ownerCheck.isOwnerEmail === false) {
        setErrorMsg(
          'อีเมลนี้ไม่ได้อยู่ในรายชื่อผู้ดูแลระบบที่สร้างไว้บนเซิร์ฟเวอร์ (หากเป็นสมาชิกทั่วไป กรุณาเข้าผ่านแท็บ "ผู้ใช้ทั่วไป")'
        );
        return;
      }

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

      await verifyPortalRoleAndRedirect(portal);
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
      await verifyPortalRoleAndRedirect(portal);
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

  const isAdminPortal = portal === 'admin';

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div
          className={`absolute left-1/2 top-10 h-80 w-80 -translate-x-1/2 rounded-full blur-3xl transition-colors duration-300 ${
            isAdminPortal ? 'bg-rose-600/20' : 'bg-indigo-600/20'
          }`}
        />
      </div>

      <div className="surface-card w-full max-w-md p-6 sm:p-8">
        <div className="mb-5 flex flex-col items-center text-center">
          <BrandLogo className="mb-3 h-16 w-16 shadow-sm" />
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1c2d4a] dark:text-white">
            My Routine
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {awaitingOwnerVerify
              ? 'ยืนยันตัวตน 2 ชั้นสำหรับบัญชีเจ้าของระบบ'
              : isAdminPortal
                ? 'เข้าสู่ระบบผู้ดูแลระบบ (Admin) — จัดการผู้ใช้และคำร้องเรียน'
                : 'เข้าสู่ระบบผู้ใช้ทั่วไป เพื่อจัดการตารางและรายรับรายจ่าย'}
          </p>
        </div>

        {/* Clear 2-Portal Switcher: ผู้ใช้ทั่วไป vs ผู้ดูแลระบบ (Admin) */}
        {!awaitingOwnerVerify && (
          <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-100/90 p-1.5 dark:border-slate-800 dark:bg-slate-950/80">
            <button
              type="button"
              onClick={() => {
                setPortal('member');
                setErrorMsg('');
              }}
              className={`flex h-11 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition-all sm:text-sm ${
                !isAdminPortal
                  ? 'bg-indigo-600 text-white shadow-glow'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <UserIcon className="h-4 w-4 shrink-0" />
              <span>ผู้ใช้ทั่วไป</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPortal('admin');
                setErrorMsg('');
              }}
              className={`flex h-11 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition-all sm:text-sm ${
                isAdminPortal
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-600/25'
                  : 'text-slate-600 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-300'
              }`}
            >
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>ผู้ดูแลระบบ (Admin)</span>
            </button>
          </div>
        )}

        {isAdminPortal && !awaitingOwnerVerify && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-700 dark:text-rose-200">
            <p className="flex items-center gap-1.5 font-bold">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>เฉพาะรหัสแอดมินที่สร้างไว้ก่อนเปิดเซิร์ฟเวอร์เท่านั้น</span>
            </p>
            <p className="mt-0.5 opacity-90">
              ไม่มีการสมัครแอดมินผ่านหน้าเว็บ — เข้าได้เฉพาะบัญชีที่เจ้าของระบบกำหนดล่วงหน้าและผ่านการยืนยันตัวตน 2 ชั้น
            </p>
          </div>
        )}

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
                {isAdminPortal ? 'อีเมลผู้ดูแลระบบ (Admin)' : 'อีเมลผู้ใช้'}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isAdminPortal ? 'admin@example.com' : 'you@example.com'}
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
              className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold text-white transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60 ${
                isAdminPortal
                  ? 'bg-gradient-to-r from-rose-600 to-orange-600 shadow-lg shadow-rose-600/25'
                  : 'bg-gradient-to-r from-indigo-600 to-violet-600 shadow-glow'
              }`}
            >
              {submitting ? (
                <span>กำลังเข้าสู่ระบบ...</span>
              ) : (
                <>
                  <span>{isAdminPortal ? 'เข้าสู่ระบบแอดมิน' : 'เข้าสู่ระบบ'}</span>
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </button>
          </form>
        )}

        {/* Local Preview Mode (Shown ONLY before Supabase is connected — lets you test BOTH Member & Admin!) */}
        {!configured && !awaitingOwnerVerify && (
          <div className="mt-5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-center">
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
              โหมดทดลองดูในเครื่อง (ยังไม่ได้เชื่อม Supabase) — เลือกทดลองได้ทั้ง 2 บทบาท:
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setPortal('member');
                  enterPreviewMode('USER');
                  showToast({
                    message: 'เข้าสู่โหมดทดลองในฐานะ "ผู้ใช้ทั่วไป" (ไม่มีเมนูแอดมิน)',
                    type: 'info',
                  });
                  router.replace('/today');
                }}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>ทดลองหน้าผู้ใช้ทั่วไป</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPortal('admin');
                  enterPreviewMode('ADMIN');
                  showToast({
                    message: 'เข้าสู่โหมดทดลองในฐานะ "ผู้ดูแลระบบ (Admin)" แล้ว',
                    type: 'info',
                  });
                  router.replace('/admin');
                }}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-600 px-3 text-xs font-bold text-white transition hover:bg-rose-500"
              >
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>ทดลองหน้าแอดมิน</span>
              </button>
            </div>
          </div>
        )}

        {/* Register link ONLY shown for Regular Users — NEVER for Admin */}
        {!awaitingOwnerVerify && !isAdminPortal && (
          <div className="mt-6 border-t border-slate-200/80 pt-5 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
            ยังไม่มีบัญชีผู้ใช้ทั่วไปใช่ไหม?{' '}
            <Link
              href="/register"
              className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              สมัครสมาชิกใหม่
            </Link>
          </div>
        )}

        {!awaitingOwnerVerify && isAdminPortal && (
          <div className="mt-6 border-t border-slate-200/80 pt-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            หากเป็นสมาชิกทั่วไป{' '}
            <button
              type="button"
              onClick={() => {
                setPortal('member');
                setErrorMsg('');
              }}
              className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              สลับกลับไปหน้าผู้ใช้ทั่วไป
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
