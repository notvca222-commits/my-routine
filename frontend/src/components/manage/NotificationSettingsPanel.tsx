'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Camera,
  Check,
  Copy,
  Eye,
  Globe,
  Link2,
  Lock,
  MessageSquare,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Trash2,
  Unlink,
  User,
} from 'lucide-react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiFetch, ApiError } from '@/lib/api';
import { TIMEZONE_OPTIONS } from '@/lib/constants';
import { compressAvatarFile } from '@/lib/imageUtils';
import {
  fireLocalDeviceNotification,
  getCurrentPushSubscription,
  getNotificationDiagnostics,
  NotificationDiagnostics,
  subscribeWebPush,
  unsubscribeWebPush,
} from '@/lib/push';
import { ProfileResponse } from '@/lib/types';

export function NotificationSettingsPanel() {
  const { isPreviewMode, updateProfileCache } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [diag, setDiag] = useState<NotificationDiagnostics | null>(null);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [lineBusy, setLineBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarSizeKb, setAvatarSizeKb] = useState<number | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [showLinePreview, setShowLinePreview] = useState(false);
  const [linePreviewChecked, setLinePreviewChecked] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [timezone, setTimezone] = useState('Asia/Bangkok');
  const [lineNotifyEnabled, setLineNotifyEnabled] = useState(false);
  const [lineMorningDigestEnabled, setLineMorningDigestEnabled] = useState(false);
  const [lineDigestTime, setLineDigestTime] = useState('07:00');
  const [manualLineId, setManualLineId] = useState('');
  const [lineRequestReason, setLineRequestReason] = useState('');
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const refreshDiagnostics = useCallback(async () => {
    const d = getNotificationDiagnostics();
    setDiag(d);
    const sub = await getCurrentPushSubscription().catch(() => null);
    setPushSubscribed(Boolean(sub) || d.permission === 'granted');
  }, []);

  const loadProfile = useCallback(async () => {
    try {
      const res = await apiFetch<ProfileResponse>('/api/profile');
      setProfile(res);
      setDisplayName(res.user.displayName);
      setAvatarUrl(res.user.avatarUrl ?? null);
      setTimezone(res.user.timezone);
      setLineNotifyEnabled(res.user.lineNotifyEnabled);
      setLineMorningDigestEnabled(res.user.lineMorningDigestEnabled);
      setLineDigestTime(res.user.lineDigestTime);
      setLinkCode(res.user.lineLinkCode);
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'โหลดการตั้งค่าไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadProfile();
    refreshDiagnostics();
  }, [loadProfile, refreshDiagnostics]);

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast({ message: `คัดลอก${label}เรียบร้อยแล้ว`, type: 'success' });
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      showToast({ message: 'ไม่สามารถคัดลอกได้ กรุณาคัดลอกด้วยตนเอง', type: 'error' });
    }
  };

  // Circular Avatar Upload (auto center-cropped & compressed to ~8-18 KB!)
  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarBusy(true);
    try {
      const { dataUrl, sizeKb } = await compressAvatarFile(file);
      await apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl: dataUrl }),
      });
      setAvatarUrl(dataUrl);
      setAvatarSizeKb(sizeKb);
      updateProfileCache({ avatarUrl: dataUrl });
      showToast({
        message: `อัปโหลดรูปโปรไฟล์เรียบร้อยแล้ว (บีบอัดเหลือ ${sizeKb} KB ประหยัดพื้นที่)`,
        type: 'success',
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'อัปโหลดรูปโปรไฟล์ไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setAvatarBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true);
    try {
      await apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl: null }),
      });
      setAvatarUrl(null);
      setAvatarSizeKb(null);
      updateProfileCache({ avatarUrl: null });
      showToast({ message: 'ลบรูปโปรไฟล์เรียบร้อยแล้ว', type: 'info' });
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ลบรูปโปรไฟล์ไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleEnablePush = async () => {
    setPushBusy(true);
    try {
      const result = await subscribeWebPush();
      await refreshDiagnostics();
      await loadProfile();
      showToast({ message: result.message, type: 'success' });
    } catch (err) {
      await refreshDiagnostics();
      showToast({
        message: err instanceof Error ? err.message : 'เปิดการแจ้งเตือนไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    try {
      await unsubscribeWebPush();
      setPushSubscribed(false);
      await loadProfile();
      showToast({ message: 'ปิดการผูก Web Push บนเครื่องนี้แล้ว', type: 'info' });
    } catch {
      showToast({ message: 'ปิดการแจ้งเตือนไม่สำเร็จ', type: 'error' });
    } finally {
      setPushBusy(false);
    }
  };

  // Fires a REAL system notification on THIS device immediately + sends Backend Web Push if linked
  const handleTestPush = async () => {
    setPushBusy(true);
    try {
      await fireLocalDeviceNotification({
        title: 'ทดสอบการแจ้งเตือน My Routine 🔔',
        body: `สวัสดีคุณ ${displayName || 'ผู้ใช้งาน'}! การแจ้งเตือนบนเครื่องนี้ทำงานได้ 100% แล้ว`,
        url: '/today',
      });

      if (!isPreviewMode && (profile?.notifications.pushDevicesCount ?? 0) > 0) {
        await apiFetch('/api/push/test', { method: 'POST' }).catch(() => undefined);
      }

      await refreshDiagnostics();
      showToast({
        message: 'ส่งแจ้งเตือนเด้งขึ้นเครื่องนี้เรียบร้อยแล้ว! (เช็กมุมจอหรือแถบแจ้งเตือนได้เลย)',
        type: 'success',
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'ส่งแจ้งเตือนทดสอบไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleRequestLineAccess = async () => {
    setLineBusy(true);
    try {
      const res = await apiFetch<{ status: string; message: string }>(
        '/api/profile/line-access-request',
        {
          method: 'POST',
          body: JSON.stringify({ reason: lineRequestReason.trim() }),
        }
      );
      setLineRequestReason('');
      showToast({ message: res.message, type: 'success' });
      await loadProfile();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ส่งคำขออนุญาตใช้ LINE ไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setLineBusy(false);
    }
  };

  const handleGenerateLineCode = async () => {
    setLineBusy(true);
    try {
      const res = await apiFetch<{ code: string }>('/api/profile/line-link-code', {
        method: 'POST',
      });
      setLinkCode(res.code);
      showToast({ message: `สร้างรหัสเชื่อม LINE: ${res.code}`, type: 'success' });
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'สร้างรหัสไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setLineBusy(false);
    }
  };

  const handleSaveManualLineId = async () => {
    if (!manualLineId.trim()) return;
    setLineBusy(true);
    try {
      await apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          lineUserId: manualLineId.trim(),
          lineNotifyEnabled: true,
        }),
      });
      setManualLineId('');
      showToast({ message: 'บันทึก LINE User ID เรียบร้อยแล้ว', type: 'success' });
      await loadProfile();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'บันทึก LINE User ID ไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setLineBusy(false);
    }
  };

  const handleUnlinkLine = async () => {
    setLineBusy(true);
    try {
      await apiFetch('/api/profile/line-link', { method: 'DELETE' });
      showToast({ message: 'ยกเลิกการเชื่อมต่อ LINE แล้ว', type: 'info' });
      await loadProfile();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ยกเลิกไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setLineBusy(false);
    }
  };

  const handleTestLine = async () => {
    if (!profile?.notifications.lineConfigured || !profile?.user.lineLinked) {
      setLinePreviewChecked(false);
      setShowLinePreview(true);
      showToast({
        message: 'เปิดตัวอย่างการ์ดแจ้งเตือน LINE ให้ดู (เชื่อม LINE OA Token แล้วจะเด้งเข้าแชท LINE จริง)',
        type: 'info',
      });
      return;
    }

    setLineBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/line/test', { method: 'POST' });
      showToast({ message: res.message, type: 'success' });
      await loadProfile();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ส่งข้อความทดสอบ LINE ไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setLineBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const allowedLine =
        profile?.user.role === 'ADMIN' ||
        profile?.user.canUseLine === true ||
        profile?.user.lineAccessStatus === 'APPROVED';

      await apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName.trim(),
          timezone,
          ...(allowedLine
            ? {
                lineNotifyEnabled,
                lineMorningDigestEnabled,
                lineDigestTime,
              }
            : {}),
        }),
      });
      updateProfileCache({ displayName: displayName.trim() });
      showToast({ message: 'บันทึกการตั้งค่าเรียบร้อยแล้ว', type: 'success' });
      await loadProfile();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'บันทึกการตั้งค่าไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-36 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
        <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
      </div>
    );
  }

  const lineUsed = profile?.notifications.lineQuotaUsed ?? 0;
  const lineLimit = profile?.notifications.lineQuotaLimit ?? 300;
  const lineQuotaPct = Math.min(100, Math.round((lineUsed / lineLimit) * 100));
  const isBlockedInsecure = diag !== null && !diag.isSecureContext;
  const permissionDenied = diag?.permission === 'denied';
  const canUseLine =
    profile?.user.role === 'ADMIN' ||
    profile?.user.canUseLine === true ||
    profile?.user.lineAccessStatus === 'APPROVED';
  const lineAccessStatus = canUseLine ? 'APPROVED' : (profile?.user.lineAccessStatus ?? 'NONE');

  return (
    <div className="space-y-5">
      {/* 0. Circular Profile Photo Card (Tiny auto-compressed 128x128!) */}
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <div className="relative">
            <UserAvatar src={avatarUrl} name={displayName || 'U'} size="xl" online={true} />
            <button
              type="button"
              disabled={avatarBusy}
              onClick={() => fileInputRef.current?.click()}
              title="เปลี่ยนรูปโปรไฟล์"
              className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-white shadow-md ring-2 ring-white transition hover:bg-indigo-500 dark:ring-slate-900"
            >
              <Camera className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 text-center sm:text-left">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">รูปโปรไฟล์</h2>
            {avatarSizeKb !== null && (
              <p className="mt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                อัปเดตรูปเรียบร้อยแล้ว
              </p>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarSelected}
              className="hidden"
            />

            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => fileInputRef.current?.click()}
                className="flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50"
              >
                <Camera className="h-4 w-4" />
                <span>{avatarBusy ? 'กำลังย่อและบันทึก...' : 'อัปโหลดรูปโปรไฟล์'}</span>
              </button>

              {avatarUrl && (
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={handleRemoveAvatar}
                  className="flex h-10 items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>ลบรูป</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 1. Web Push / Device Notification Card (Fixed & Always Testable!) */}
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500">
              <Bell className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  แจ้งเตือนบนเครื่องนี้ (Chrome / มือถือ)
                </h2>
                <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  แนะนำ • ฟรีไม่จำกัด
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                แจ้งเตือนได้ไม่จำกัดจำนวนครั้ง • เชื่อมต่อแล้ว{' '}
                <span className="font-bold text-indigo-500">
                  {profile?.notifications.pushDevicesCount ?? 0} อุปกรณ์
                </span>
              </p>
            </div>
          </div>
          <span
            className={`rounded-xl px-3 py-1 text-xs font-bold ${
              diag?.permission === 'granted'
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                : permissionDenied || isBlockedInsecure
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {isBlockedInsecure
              ? 'ติด HTTP (ต้องใช้ localhost / HTTPS)'
              : diag?.permission === 'granted'
                ? 'อนุญาตแจ้งเตือนแล้ว ✓'
                : permissionDenied
                  ? 'เบราว์เซอร์บล็อกสิทธิ์อยู่'
                  : 'ยังไม่เปิดบนเครื่องนี้'}
          </span>
        </div>

        {/* Exact Browser Security Diagnostic Banner (solves "ติด security อะไรบางอย่างอยู่"!) */}
        {isBlockedInsecure && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold">สาเหตุที่ติด Security: ตอนนี้เปิดผ่าน {diag?.origin} (HTTP IP)</p>
              <p className="mt-1">
                เบราว์เซอร์ทุกตัว (Chrome / Safari / Edge) ล็อกความปลอดภัยให้แจ้งเตือนทำงานได้เฉพาะ{' '}
                <strong>http://localhost:3000</strong> บนคอม หรือ <strong>https://</strong> หลังอัปขึ้น Vercel เท่านั้นครับ
                ลองเปลี่ยนลิงก์เป็น <strong>http://localhost:3000/manage?tab=settings</strong> แล้วกดเทสต์ได้ทันที!
              </p>
            </div>
          </div>
        )}

        {permissionDenied && !isBlockedInsecure && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-bold">สิทธิ์แจ้งเตือนในเบราว์เซอร์ถูกตั้งเป็น &ldquo;บล็อก (Block)&rdquo;</p>
              <p className="mt-0.5">
                วิธีปลดล็อก: คลิกไอคอนรูปกุญแจ/ตั้งค่าด้านซ้ายช่อง URL บนเบราว์เซอร์ → เปลี่ยน{' '}
                <strong>Notifications</strong> เป็น <strong>Allow (อนุญาต)</strong> แล้วรีเฟรชหน้านี้ครับ
              </p>
            </div>
          </div>
        )}

        {diag?.iosNeedsInstall && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-bold">สำหรับ iPhone / iPad (iOS Safari)</p>
              <p className="mt-0.5 text-xs leading-relaxed">
                Apple กำหนดให้ต้องกดปุ่ม <strong>แชร์ (Share)</strong> ด้านล่าง Safari แล้วเลือก{' '}
                <strong>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong> จากนั้นเปิดแอปจากไอคอนหน้าจอโฮมก่อนจึงจะรับ Web Push ได้ครับ
              </p>
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
          {!pushSubscribed ? (
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleEnablePush}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white shadow-glow transition hover:bg-indigo-500 disabled:opacity-50 sm:w-auto sm:px-5 sm:text-sm"
            >
              <Bell className="h-4 w-4 shrink-0" />
              <span>{pushBusy ? 'กำลังขอสิทธิ์...' : '1. เปิดอนุญาตแจ้งเตือนบนเครื่องนี้'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleDisablePush}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:w-auto sm:text-sm"
            >
              <BellOff className="h-4 w-4 shrink-0" />
              <span>ปิดบนเครื่องนี้</span>
            </button>
          )}

          {/* Always clickable so user can test OS Notification immediately! */}
          <button
            type="button"
            disabled={pushBusy}
            onClick={handleTestPush}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 text-xs font-bold text-white shadow-glow-emerald transition hover:brightness-110 disabled:opacity-50 sm:w-auto sm:px-5 sm:text-sm"
          >
            <Send className="h-4 w-4 shrink-0" />
            <span>{pushBusy ? 'กำลังส่ง...' : '2. ทดสอบเด้งแจ้งเตือนเครื่องนี้ทันที'}</span>
          </button>
        </div>
      </section>

      {/* 2. LINE Messaging API Card + Interactive Flex Message Preview */}
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
              <MessageSquare className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                แจ้งเตือนผ่าน LINE
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                พิมพ์ &ldquo;วันนี้&rdquo; หรือกดติ๊กจากแชท LINE ได้โดยตรง
              </p>
            </div>
          </div>
          <span
            className={`rounded-xl px-3 py-1 text-xs font-bold ${
              !canUseLine
                ? lineAccessStatus === 'PENDING'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                : profile?.user.lineLinked
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                  : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
            }`}
          >
            {!canUseLine
              ? lineAccessStatus === 'PENDING'
                ? 'รอแอดมินอนุมัติ'
                : 'ต้องขออนุมัติแอดมิน'
              : profile?.user.lineLinked
                ? 'เชื่อมต่อ LINE แล้ว'
                : profile?.user.role === 'ADMIN'
                  ? 'สิทธิ์แอดมิน (ใช้ได้ทันที)'
                  : 'ได้รับอนุมัติแล้ว'}
          </span>
        </div>

        {/* Monthly Quota Bar */}
        <div className="mt-4 rounded-2xl bg-slate-100/80 p-3.5 dark:bg-slate-950/60">
          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-600 dark:text-slate-300">โควตา LINE Push รวมทั้งเว็บเดือนนี้</span>
            <span className="font-mono tabular-nums text-slate-900 dark:text-white">
              {lineUsed} / {lineLimit} ข้อความ
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${
                lineQuotaPct > 85 ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${lineQuotaPct}%` }}
            />
          </div>
        </div>

        {!canUseLine ? (
          <div className="mt-4 space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/8 p-4">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
              <div className="space-y-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                <p className="font-bold text-slate-900 dark:text-white">
                  {lineAccessStatus === 'PENDING'
                    ? 'ส่งคำขออนุญาตใช้แจ้งเตือน LINE แล้ว กำลังรอแอดมินตรวจสอบ'
                    : lineAccessStatus === 'REJECTED'
                      ? 'คำขอใช้แจ้งเตือน LINE ยังไม่ได้รับอนุมัติ'
                      : 'แจ้งเตือนผ่าน LINE สงวนสิทธิ์เฉพาะผู้ที่แอดมินอนุมัติ'}
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  เนื่องจากโควตา LINE ฟรีมีจำกัด 300 ข้อความ/เดือน แนะนำให้เปิด{' '}
                  <strong className="text-emerald-700 dark:text-emerald-300">
                    แจ้งเตือนบนเครื่องนี้ (Chrome / มือถือ)
                  </strong>{' '}
                  ด้านบนแทนเพราะแจ้งเตือนได้ฟรีไม่จำกัดครับ
                </p>
              </div>
            </div>

            {lineAccessStatus !== 'PENDING' && (
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  maxLength={200}
                  value={lineRequestReason}
                  onChange={(e) => setLineRequestReason(e.target.value)}
                  placeholder="ระบุเหตุผลสั้นๆ ที่ต้องการใช้แจ้งเตือนผ่าน LINE (ไม่บังคับ)"
                  className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-xs text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={lineBusy}
                  onClick={handleRequestLineAccess}
                  className="flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-bold text-slate-950 shadow-sm transition hover:brightness-105 disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{lineBusy ? 'กำลังส่งคำขอ...' : 'ขออนุญาตใช้ LINE'}</span>
                </button>
              </div>
            )}
          </div>
        ) : !profile?.user.lineLinked ? (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={lineBusy}
                onClick={handleGenerateLineCode}
                className="flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-60"
              >
                <Link2 className="h-4 w-4" />
                <span>สร้างรหัสเชื่อม LINE (อัตโนมัติ)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLinePreviewChecked(false);
                  setShowLinePreview((s) => !s);
                }}
                className="flex h-11 items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 text-xs font-bold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                <Eye className="h-4 w-4" />
                <span>{showLinePreview ? 'ซ่อนตัวอย่างการ์ด LINE' : 'ทดสอบดูการ์ดแจ้งเตือน LINE'}</span>
              </button>

              {profile?.notifications.lineBotAddFriendUrl && (
                <a
                  href={profile.notifications.lineBotAddFriendUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-11 items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 text-xs font-bold text-emerald-600 dark:text-emerald-300"
                >
                  <span>เพิ่มเพื่อน LINE Bot</span>
                </a>
              )}
            </div>

            {linkCode && (
              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  นำรหัสนี้ไปพิมพ์ส่งในแชท LINE Bot ของคุณ (ใช้ได้ภายใน 15 นาที):
                </p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-2xl font-bold tracking-widest text-slate-900 dark:text-white">
                    {linkCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('line-code', linkCode, 'รหัสเชื่อม LINE')}
                    className="flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white"
                  >
                    {copiedKey === 'line-code' ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    <span>คัดลอก</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <input
                type="text"
                value={manualLineId}
                onChange={(e) => setManualLineId(e.target.value)}
                placeholder="หรือกรอก LINE User ID โดยตรง (Uxxxxxxxx...)"
                className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
              />
              <button
                type="button"
                disabled={lineBusy || !manualLineId.trim()}
                onClick={handleSaveManualLineId}
                className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                เชื่อมด้วย User ID
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-500/10 px-4 py-3 text-sm">
              <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                LINE ID: {profile.user.lineUserIdMasked}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={lineBusy}
                  onClick={handleTestLine}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>ทดสอบส่งเข้า LINE จริง</span>
                </button>
                <button
                  type="button"
                  disabled={lineBusy}
                  onClick={handleUnlinkLine}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-500/30 px-3 text-xs font-semibold text-rose-500 hover:bg-rose-500/10"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  <span>ยกเลิกเชื่อม</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Interactive LINE Flex Message Preview */}
        {showLinePreview && (
          <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-[#7494c0]/20 p-4 animate-fade-up">
            <p className="mb-2.5 text-xs font-bold text-slate-600 dark:text-slate-300">
              ตัวอย่างการ์ด LINE Flex Message ที่จะเด้งเข้าแชทเมื่อถึงเวลากิจกรรม:
            </p>
            <div className="mx-auto max-w-xs overflow-hidden rounded-2xl bg-white shadow-lg">
              <div className="bg-indigo-600 px-4 py-3 text-xs font-bold text-white">
                MY ROUTINE • ถึงเวลากิจวัตรแล้ว
              </div>
              <div className="space-y-1.5 p-4 text-slate-900">
                <p className="text-base font-bold">อ่านภาษาอังกฤษ / ทบทวนศัพท์</p>
                <p className="text-xs text-slate-500">เวลา 20:30 – 21:15 น. • ภาษา</p>
                <div className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] text-slate-600">
                  ทริกเกอร์: หลังอาบน้ำตอนเย็น ก่อนเปิดโซเชียล
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-slate-100 p-3">
                <button
                  type="button"
                  onClick={() => {
                    setLinePreviewChecked(true);
                    showToast({
                      message: 'จำลองการกด "ติ๊กเสร็จแล้ว" จากใน LINE (Reply API ฟรีไม่อั้น!)',
                      type: 'success',
                    });
                  }}
                  className="rounded-lg bg-emerald-500 py-2 text-xs font-bold text-white hover:bg-emerald-600"
                >
                  {linePreviewChecked ? '✓ ติ๊กแล้ว!' : 'ติ๊กเสร็จแล้ว'}
                </button>
                <div className="flex items-center justify-center rounded-lg bg-slate-100 py-2 text-xs font-bold text-slate-700">
                  เปิดแอป
                </div>
              </div>
            </div>
            {linePreviewChecked && (
              <p className="mt-2.5 text-center text-xs font-bold text-emerald-700 dark:text-emerald-300">
                🎉 บอทตอบกลับใน LINE: บันทึก &ldquo;อ่านภาษาอังกฤษ&rdquo; เสร็จเรียบร้อยแล้ว! (ไม่เสียโควตา Push)
              </p>
            )}
          </div>
        )}
      </section>

      {/* 3. Private Invite Link Share Card */}
      {profile?.invite.enabled && profile.invite.shareUrl && (
        <section className="surface-card p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-500">
              <Share2 className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                ลิงก์ชวนเพื่อน
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ส่งลิงก์นี้ให้เพื่อนเพื่อสมัครเข้าใช้งาน
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  readOnly
                  value={profile.invite.shareUrl}
                  className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-300"
                />
                <button
                  type="button"
                  onClick={() => copyText('invite-url', profile.invite.shareUrl!, 'ลิงก์ชวนเพื่อน')}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-bold text-white hover:bg-violet-500"
                >
                  {copiedKey === 'invite-url' ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>คัดลอกลิงก์</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4. Profile, LINE Preferences & Timezone Form */}
      <form onSubmit={handleSaveProfile} className="surface-card space-y-4 p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
          <User className="h-5 w-5 text-indigo-500" />
          <span>ตั้งค่าส่วนตัว & โหมดแจ้งเตือน</span>
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              ชื่อที่แสดง
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
              <Globe className="h-4 w-4 text-indigo-500" />
              <span>เขตเวลา (Timezone)</span>
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {canUseLine && (
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  รับแจ้งเตือนรายกิจกรรมเข้า LINE
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ส่งเฉพาะกิจกรรมที่คุณเปิดสวิตช์ &ldquo;ส่งเข้า LINE ด้วย&rdquo;
                </p>
              </div>
              <input
                type="checkbox"
                checked={lineNotifyEnabled}
                onChange={(e) => setLineNotifyEnabled(e.target.checked)}
                className="h-5 w-5 accent-emerald-600"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3 dark:border-slate-800">
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={lineMorningDigestEnabled}
                  onChange={(e) => setLineMorningDigestEnabled(e.target.checked)}
                  className="h-5 w-5 accent-emerald-600"
                />
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    ส่งสรุปตารางตอนเช้าทาง LINE วันละ 1 ครั้ง
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ประหยัดโควตาสุดๆ ใช้แค่ ~30 ข้อความ/เดือน
                  </p>
                </div>
              </label>
              <input
                type="time"
                value={lineDigestTime}
                onChange={(e) => setLineDigestTime(e.target.value)}
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={savingProfile}
          className="h-12 w-full rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-glow transition hover:bg-indigo-500 disabled:opacity-60 sm:w-auto sm:px-8"
        >
          {savingProfile ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
        </button>
      </form>
    </div>
  );
}
