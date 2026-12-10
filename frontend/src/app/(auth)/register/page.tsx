'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  BadgeInfo,
  Clock,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  Send,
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
  const [unlockType, setUnlockType] = useState<'open' | 'single_use_invite' | 'approved_ip' | 'approved_token'>('single_use_invite');
  const [usedAlready, setUsedAlready] = useState(false);
  const [requestStatus, setRequestStatus] = useState<'BLOCKED' | 'PENDING' | 'REJECTED'>('BLOCKED');
  const [inviteError, setInviteError] = useState('');
  const [manualUnlockOpen, setManualUnlockOpen] = useState(false);
  const [requestFormOpen, setRequestFormOpen] = useState(false);
  const [reqName, setReqName] = useState('');
  const [reqContact, setReqContact] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqFeedback, setReqFeedback] = useState('');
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
      const res = await apiFetch<{
        inviteRequired: boolean;
        valid: boolean;
        usedAlready?: boolean;
        unlockType?: 'open' | 'single_use_invite' | 'approved_ip' | 'approved_token';
        unlockCode?: string;
        requesterName?: string | null;
        requesterEmail?: string | null;
        requestStatus?: 'BLOCKED' | 'PENDING' | 'REJECTED';
      }>('/api/auth/check-invite', {
        method: 'POST',
        requireAuth: false,
        body: JSON.stringify({ inviteCode: codeToCheck }),
      });
      setInviteRequired(res.inviteRequired);
      const isValid = !res.inviteRequired || res.valid;
      setUsedAlready(Boolean(res.usedAlready));
      if (isValid) {
        if (res.unlockCode) setInviteCode(res.unlockCode);
        if (res.unlockType) setUnlockType(res.unlockType);
        if (res.requesterName && !displayName) setDisplayName(res.requesterName);
        if (res.requesterEmail && !email) setEmail(res.requesterEmail);
      } else if (res.requestStatus) {
        setRequestStatus(res.requestStatus);
      }
      setInviteStatus(isValid ? 'valid' : 'invalid');
      if (!isValid && showErrorOnInvalid) {
        setInviteError(
          res.usedAlready
            ? 'ลิงก์เชิญนี้ถูกใช้งานไปแล้ว (ใช้ได้ครั้งเดียว) สามารถกดขออนุญาตจากแอดมินด้านบนได้ครับ'
            : codeToCheck
              ? `รหัสหรือลิงก์เชิญไม่ถูกต้อง ("${codeToCheck}") กรุณาขอลิงก์ใหม่หรือกดขออนุญาตจากแอดมิน`
              : 'กรุณาวางลิงก์เชิญ หรือกรอกรหัสเชิญก่อนกดตรวจสอบ'
        );
      }
    } catch {
      // Fail closed when backend is unreachable if no invite code provided
      setInviteRequired(true);
      setInviteStatus(codeToCheck ? 'valid' : 'invalid');
    }
  };

  const handleRequestAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqFeedback('');
    setInviteError('');
    setReqSubmitting(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        status: 'PENDING' | 'APPROVED';
        unlockCode?: string;
        message: string;
      }>('/api/auth/request-access', {
        method: 'POST',
        requireAuth: false,
        body: JSON.stringify({
          requesterName: reqName.trim(),
          contactInfo: reqContact.trim(),
          requesterEmail: reqEmail.trim(),
          requestNote: reqNote.trim(),
        }),
      });
      if (res.status === 'APPROVED' && res.unlockCode) {
        setInviteCode(res.unlockCode);
        setUnlockType('approved_ip');
        setInviteStatus('valid');
        showToast({ message: res.message, type: 'success' });
      } else {
        setRequestStatus('PENDING');
        setRequestFormOpen(false);
        setReqFeedback(res.message);
        showToast({ message: res.message, type: 'success' });
      }
    } catch (err) {
      setInviteError(
        err instanceof ApiError ? err.message : 'ส่งคำขอไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setReqSubmitting(false);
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
    <div className="safe-top safe-bottom relative flex min-h-[100dvh] items-center justify-center px-4 py-8">
      <div className="surface-card w-full max-w-lg p-6 sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo className="mb-3 h-16 w-16 shadow-sm" />
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1c2d4a] dark:text-white">
            สมัครสมาชิก
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            กรอกข้อมูลด้านล่างเพื่อเริ่มใช้งาน My Routine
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
              {requestStatus === 'PENDING' ? (
                <Clock className="h-7 w-7 text-amber-500" />
              ) : (
                <Lock className="h-7 w-7" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {requestStatus === 'PENDING'
                  ? 'ส่งคำขออนุญาตแล้ว รอแอดมินปลดล็อก'
                  : requestStatus === 'REJECTED'
                    ? 'ไม่ได้รับอนุญาตให้เข้าใช้งาน'
                    : usedAlready
                      ? 'ลิงก์เชิญนี้ถูกใช้งานไปแล้ว'
                      : 'ต้องเข้าผ่านลิงก์เชิญเท่านั้น'}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {requestStatus === 'PENDING'
                  ? 'เมื่อเจ้าของเว็บกดปลดล็อกให้แล้ว กดปุ่มเช็กสิทธิ์ด้านล่างเพื่อสมัครได้ทันที'
                  : requestStatus === 'REJECTED'
                    ? 'คำขอเข้าใช้งานไม่ได้รับการอนุมัติ กรุณาติดต่อเจ้าของเว็บโดยตรง'
                    : usedAlready
                      ? 'ลิงก์เชิญใช้สมัครได้เพียง 1 ครั้ง — หากต้องการเข้าใช้งาน กดขออนุญาตจากแอดมินด้านล่างได้เลย'
                      : 'พื้นที่ส่วนตัว — หากไม่มีลิงก์เชิญ สามารถส่งคำขอให้แอดมินปลดล็อกให้ได้'}
              </p>
            </div>

            {reqFeedback && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {reqFeedback}
              </div>
            )}

            {inviteError && !manualUnlockOpen && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300">
                {inviteError}
              </div>
            )}

            {requestStatus === 'PENDING' && (
              <button
                type="button"
                onClick={() => verifyInvite('', false)}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 transition hover:brightness-105"
              >
                <RefreshCw className="h-4 w-4" />
                <span>เช็กสิทธิ์อีกครั้ง</span>
              </button>
            )}

            {requestStatus === 'BLOCKED' && !requestFormOpen && (
              <button
                type="button"
                onClick={() => {
                  setRequestFormOpen(true);
                  setManualUnlockOpen(false);
                  setInviteError('');
                }}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1c2d4a] text-sm font-bold text-white transition hover:brightness-110 dark:bg-indigo-600"
              >
                <Send className="h-4 w-4" />
                <span>ขออนุญาตเข้าใช้งานจากแอดมิน</span>
              </button>
            )}

            {requestFormOpen && (
              <form
                onSubmit={handleRequestAccess}
                className="space-y-3 rounded-2xl border border-slate-200/90 bg-slate-50/80 p-4 text-left dark:border-slate-800 dark:bg-slate-950/60"
              >
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  แจ้งข้อมูลให้แอดมินตรวจสอบและปลดล็อก
                </p>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={reqName}
                  onChange={(e) => setReqName(e.target.value)}
                  placeholder="ชื่อของคุณ *"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={reqContact}
                  onChange={(e) => setReqContact(e.target.value)}
                  placeholder="LINE ID หรือเบอร์โทรติดต่อ *"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="email"
                  value={reqEmail}
                  onChange={(e) => setReqEmail(e.target.value)}
                  placeholder="อีเมลที่จะใช้สมัคร (ไม่บังคับ)"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  maxLength={250}
                  value={reqNote}
                  onChange={(e) => setReqNote(e.target.value)}
                  placeholder="รู้จักจากไหน / ข้อความถึงเจ้าของเว็บ"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={reqSubmitting}
                    className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    <span>{reqSubmitting ? 'กำลังส่ง...' : 'ส่งคำขออนุญาต'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRequestFormOpen(false)}
                    className="h-11 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    ยกเลิก
                  </button>
                </div>
              </form>
            )}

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
                  placeholder="วางลิงก์เชิญเต็ม หรือ รหัสเชิญ"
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
                onClick={() => {
                  setManualUnlockOpen(true);
                  setRequestFormOpen(false);
                }}
                className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                มีลิงก์หรือรหัสเชิญอยู่แล้ว? กดเพื่อกรอก
              </button>
            )}
          </div>
        ) : (
        <>
        {inviteRequired && inviteStatus === 'valid' && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-5 w-5 shrink-0" />
            <span>
              {unlockType === 'single_use_invite'
                ? 'ลิงก์เชิญใช้ครั้งเดียวถูกต้อง พร้อมสร้างบัญชีได้เลย'
                : 'แอดมินปลดล็อกสิทธิ์ให้คุณแล้ว พร้อมสร้างบัญชีได้เลย'}
            </span>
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
