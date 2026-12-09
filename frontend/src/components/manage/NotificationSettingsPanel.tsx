'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  Copy,
  Globe,
  Link2,
  MessageSquare,
  Send,
  Share2,
  Smartphone,
  Unlink,
  User,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { apiFetch, ApiError } from '@/lib/api';
import { TIMEZONE_OPTIONS } from '@/lib/constants';
import {
  getCurrentPushSubscription,
  isIosSafariNotInstalled,
  isPushSupported,
  subscribeWebPush,
  unsubscribeWebPush,
} from '@/lib/push';
import { ProfileResponse } from '@/lib/types';

export function NotificationSettingsPanel() {
  const { showToast } = useToast();
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [iosNeedsInstall, setIosNeedsInstall] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [lineBusy, setLineBusy] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [timezone, setTimezone] = useState('Asia/Bangkok');
  const [lineNotifyEnabled, setLineNotifyEnabled] = useState(false);
  const [lineMorningDigestEnabled, setLineMorningDigestEnabled] = useState(false);
  const [lineDigestTime, setLineDigestTime] = useState('07:00');
  const [manualLineId, setManualLineId] = useState('');
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    try {
      const res = await apiFetch<ProfileResponse>('/api/profile');
      setProfile(res);
      setDisplayName(res.user.displayName);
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
    setIosNeedsInstall(isIosSafariNotInstalled());
    getCurrentPushSubscription()
      .then((sub) => setPushSubscribed(Boolean(sub)))
      .catch(() => undefined);
  }, [loadProfile]);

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

  const handleEnablePush = async () => {
    setPushBusy(true);
    try {
      await subscribeWebPush();
      setPushSubscribed(true);
      showToast({ message: 'เปิดรับแจ้งเตือนบนอุปกรณ์นี้สำเร็จ!', type: 'success' });
      await loadProfile();
    } catch (err) {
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
      showToast({ message: 'ปิดรับแจ้งเตือนบนอุปกรณ์นี้แล้ว', type: 'info' });
      await loadProfile();
    } catch {
      showToast({ message: 'ปิดการแจ้งเตือนไม่สำเร็จ', type: 'error' });
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    setPushBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/push/test', { method: 'POST' });
      showToast({ message: res.message, type: 'success' });
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ส่งแจ้งเตือนทดสอบไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setPushBusy(false);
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
      await apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName.trim(),
          timezone,
          lineNotifyEnabled,
          lineMorningDigestEnabled,
          lineDigestTime,
        }),
      });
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
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
        <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
      </div>
    );
  }

  const lineUsed = profile?.notifications.lineQuotaUsed ?? 0;
  const lineLimit = profile?.notifications.lineQuotaLimit ?? 300;
  const lineQuotaPct = Math.min(100, Math.round((lineUsed / lineLimit) * 100));

  return (
    <div className="space-y-5">
      {/* 1. Web Push Notifications (Unlimited Free PWA) */}
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500">
              <Bell className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Web Push Notification (ฟรีไม่อั้น)
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                แจ้งเตือนเด้งขึ้นมือถือ/คอมโดยตรง • เชื่อมต่อแล้ว{' '}
                <span className="font-bold text-indigo-500">
                  {profile?.notifications.pushDevicesCount ?? 0} อุปกรณ์
                </span>
              </p>
            </div>
          </div>
          <span
            className={`rounded-xl px-3 py-1 text-xs font-bold ${
              pushSubscribed
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {pushSubscribed ? 'เปิดใช้งานบนเครื่องนี้แล้ว' : 'ยังไม่เปิดบนเครื่องนี้'}
          </span>
        </div>

        {/* iOS Safari Add to Home Screen Guide */}
        {iosNeedsInstall && (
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

        <div className="mt-4 flex flex-wrap gap-3">
          {!pushSubscribed ? (
            <button
              type="button"
              disabled={pushBusy || !isPushSupported()}
              onClick={handleEnablePush}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white shadow-glow transition hover:bg-indigo-500 disabled:opacity-50 sm:flex-none"
            >
              <Bell className="h-4 w-4" />
              <span>{pushBusy ? 'กำลังเปิดใช้งาน...' : 'เปิดการแจ้งเตือนบนเครื่องนี้'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleDisablePush}
              className="flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <BellOff className="h-4 w-4" />
              <span>ปิดบนเครื่องนี้</span>
            </button>
          )}

          <button
            type="button"
            disabled={pushBusy || (profile?.notifications.pushDevicesCount ?? 0) === 0}
            onClick={handleTestPush}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-5 text-sm font-bold text-indigo-600 transition hover:bg-indigo-500/20 disabled:opacity-50 dark:text-indigo-300 sm:flex-none"
          >
            <Send className="h-4 w-4" />
            <span>ส่งแจ้งเตือนทดสอบ</span>
          </button>
        </div>
      </section>

      {/* 2. LINE Messaging API Card */}
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
              <MessageSquare className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                แจ้งเตือนผ่าน LINE (Messaging API)
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Push ฟรี {lineLimit} ข้อความ/เดือน • พิมพ์ &ldquo;วันนี้&rdquo; หรือกดติ๊กในแชท LINE ฟรีไม่อั้น!
              </p>
            </div>
          </div>
          <span
            className={`rounded-xl px-3 py-1 text-xs font-bold ${
              profile?.user.lineLinked
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {profile?.user.lineLinked ? 'เชื่อมต่อ LINE แล้ว' : 'ยังไม่เชื่อมต่อ'}
          </span>
        </div>

        {/* Monthly Quota Bar */}
        <div className="mt-4 rounded-2xl bg-slate-100/80 p-3.5 dark:bg-slate-950/60">
          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-600 dark:text-slate-300">โควตา LINE Push เดือนนี้ (รวมทั้งบอท)</span>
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

        {!profile?.user.lineLinked ? (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={lineBusy}
                onClick={handleGenerateLineCode}
                className="flex h-12 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-glow-emerald transition hover:bg-emerald-500 disabled:opacity-60"
              >
                <Link2 className="h-4 w-4" />
                <span>สร้างรหัสเชื่อม LINE (อัตโนมัติ)</span>
              </button>

              {profile?.notifications.lineBotAddFriendUrl && (
                <a
                  href={profile.notifications.lineBotAddFriendUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-12 items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 text-sm font-bold text-emerald-600 dark:text-emerald-300"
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
                    {copiedKey === 'line-code' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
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
                  <span>ทดสอบส่ง LINE</span>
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
                ลิงก์ชวนเพื่อนใช้งาน (Private Invite)
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                ส่งลิงก์นี้ให้เพื่อนสนิทเพื่อสมัครใช้งานได้ทันที คนที่ไม่มีลิงก์จะไม่สามารถสมัครได้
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
                  onClick={() =>
                    copyText('invite-url', profile.invite.shareUrl!, 'ลิงก์ชวนเพื่อน')
                  }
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
