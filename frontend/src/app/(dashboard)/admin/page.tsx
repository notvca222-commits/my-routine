'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Globe,
  Link2,
  Lock,
  Mail,
  MessageSquare,
  MessageSquareWarning,
  Phone,
  Radio,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  XCircle,
} from 'lucide-react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiFetch, ApiError } from '@/lib/api';
import {
  AdminAccessAttemptItem,
  AdminAccessAttemptsResponse,
  AdminTicketItem,
  AdminTicketsResponse,
  AdminUserRecord,
  AdminUsersResponse,
  ProfileResponse,
} from '@/lib/types';

type AdminTab = 'tickets' | 'unauthorized' | 'signups' | 'accounts';
type StatusFilter = 'all' | 'online' | 'active' | 'disabled' | 'line_pending';
type AttemptFilter = 'all' | 'PENDING' | 'BLOCKED' | 'APPROVED' | 'LINKS';

function parseDeviceLabel(ua: string | null): string {
  if (!ua) return 'ไม่ทราบอุปกรณ์';
  const low = ua.toLowerCase();
  if (low.includes('iphone')) return 'iPhone';
  if (low.includes('ipad')) return 'iPad';
  if (low.includes('android')) return 'Android';
  if (low.includes('windows')) return 'Windows PC';
  if (low.includes('mac os') || low.includes('macintosh')) return 'Mac';
  if (low.includes('linux')) return 'Linux';
  return ua.slice(0, 32);
}

const QUICK_REPLIES = [
  'เราได้แก้ไขปัญหานี้ให้เรียบร้อยแล้วครับ ลองรีเฟรชหน้าเว็บดูได้เลย!',
  'รับทราบเรื่องแล้วครับ กำลังตรวจสอบและดำเนินการแก้ไขให้อยู่',
  'ขอบคุณที่แจ้งครับ แอดมินได้จัดการบัญชี/ปัญหาเรียบร้อยแล้ว',
];

function formatThaiDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminPage() {
  const { isAdmin, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<AdminTab>('tickets');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [attemptFilter, setAttemptFilter] = useState<AttemptFilter>('all');
  const [search, setSearch] = useState('');
  const [usersData, setUsersData] = useState<AdminUsersResponse | null>(null);
  const [ticketsData, setTicketsData] = useState<AdminTicketsResponse | null>(null);
  const [attemptsData, setAttemptsData] = useState<AdminAccessAttemptsResponse | null>(null);
  const [copiedUnlockId, setCopiedUnlockId] = useState<string | null>(null);
  const [storageInfo, setStorageInfo] = useState<{
    usedMb: number;
    limitMb: number;
    usedPct: number;
    counts: {
      hourlySlots: number;
      dailyLogs: number;
      supportMessages: number;
      supportPhotos: number;
      notificationLogs: number;
    };
  } | null>(null);
  const [cleaningDb, setCleaningDb] = useState(false);
  const [inviteLabel, setInviteLabel] = useState('');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [inviteShareUrl, setInviteShareUrl] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [confirmDisableUser, setConfirmDisableUser] = useState<AdminUserRecord | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<AdminUserRecord | null>(null);
  const [disableReason, setDisableReason] = useState('ไม่ได้รับอนุญาตให้ใช้งาน');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, tRes, pRes, sRes, aRes] = await Promise.all([
        apiFetch<AdminUsersResponse>('/api/admin/users'),
        apiFetch<AdminTicketsResponse>('/api/admin/tickets'),
        apiFetch<ProfileResponse>('/api/profile').catch(() => null),
        apiFetch<{
          usedMb: number;
          limitMb: number;
          usedPct: number;
          counts: {
            hourlySlots: number;
            dailyLogs: number;
            supportMessages: number;
            supportPhotos: number;
            notificationLogs: number;
          };
        }>('/api/admin/storage').catch(() => null),
        apiFetch<AdminAccessAttemptsResponse>('/api/admin/access-attempts').catch(() => null),
      ]);
      setUsersData(uRes);
      setTicketsData(tRes);
      if (sRes) setStorageInfo(sRes);
      if (aRes) setAttemptsData(aRes);
      if (aRes && typeof window !== 'undefined') {
        const latestUnused = aRes.attempts.find(
          (a) => a.hitCount === 0 && a.status === 'APPROVED' && !a.usedAt && a.unlockToken
        );
        if (latestUnused?.unlockToken) {
          setInviteShareUrl(
            `${window.location.origin}/register?invite=${encodeURIComponent(latestUnused.unlockToken)}`
          );
        }
      }
      const drafts: Record<string, string> = {};
      for (const t of tRes.tickets) {
        drafts[t.id] = t.adminReply || '';
      }
      setReplyDrafts(drafts);
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'โหลดข้อมูลแอดมินไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!authLoading && isAdmin) {
      loadAll();
    }
  }, [authLoading, isAdmin, loadAll]);

  const handleCreateSingleUseInvite = async () => {
    setCreatingInvite(true);
    try {
      const res = await apiFetch<{ message: string; token: string }>('/api/admin/invite-links', {
        method: 'POST',
        body: JSON.stringify({ label: inviteLabel.trim() }),
      });
      const url =
        typeof window !== 'undefined'
          ? `${window.location.origin}/register?invite=${encodeURIComponent(res.token)}`
          : res.token;
      setInviteShareUrl(url);
      setInviteLabel('');
      await navigator.clipboard.writeText(url).catch(() => undefined);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2500);
      showToast({
        message: 'สร้างและคัดลอกลิงก์เชิญ (ใช้ได้ 1 ครั้ง) เรียบร้อยแล้ว!',
        type: 'success',
      });
      await loadAll();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'สร้างลิงก์เชิญไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRunCleanup = async () => {
    setCleaningDb(true);
    try {
      const res = await apiFetch<{
        message: string;
        storage: NonNullable<typeof storageInfo>;
      }>('/api/admin/cleanup', { method: 'POST' });
      if (res.storage) setStorageInfo(res.storage);
      showToast({ message: res.message, type: 'success' });
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ล้างข้อมูลเก่าไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setCleaningDb(false);
    }
  };

  const handleLineAccessDecision = async (
    target: AdminUserRecord,
    decision: 'APPROVE' | 'REJECT' | 'REVOKE'
  ) => {
    setBusyId(target.id);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/users/${target.id}/line-access`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      showToast({ message: res.message, type: decision === 'APPROVE' ? 'success' : 'info' });
      await loadAll();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ปรับสิทธิ์แจ้งเตือน LINE ไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAccount = async (
    target: AdminUserRecord,
    nextActive: boolean,
    reason?: string
  ) => {
    setBusyId(target.id);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/users/${target.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          isActive: nextActive,
          reason: nextActive ? null : reason || 'ปิดบัญชีโดยผู้ดูแลระบบ',
        }),
      });
      showToast({ message: res.message, type: nextActive ? 'success' : 'info' });
      setConfirmDisableUser(null);
      await loadAll();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'เปลี่ยนสถานะบัญชีไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handlePermanentDeleteUser = async (target: AdminUserRecord) => {
    setBusyId(target.id);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/users/${target.id}`, {
        method: 'DELETE',
      });
      showToast({ message: res.message, type: 'success' });
      setConfirmDeleteUser(null);
      await loadAll();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ลบบัญชีถาวรไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReplyTicket = async (
    ticket: AdminTicketItem,
    status: 'IN_PROGRESS' | 'RESOLVED'
  ) => {
    const text = (replyDrafts[ticket.id] || '').trim();
    if (!text) {
      showToast({ message: 'กรุณาพิมพ์ข้อความตอบกลับก่อนส่ง', type: 'error' });
      return;
    }
    setBusyId(ticket.id);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/tickets/${ticket.id}/reply`, {
        method: 'PATCH',
        body: JSON.stringify({ adminReply: text, status }),
      });
      showToast({ message: res.message, type: 'success' });
      await loadAll();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ส่งคำตอบไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleAccessDecision = async (
    attempt: AdminAccessAttemptItem,
    decision: 'APPROVE' | 'REJECT' | 'BLOCK'
  ) => {
    setBusyId(attempt.id);
    try {
      const res = await apiFetch<{ message: string; attempt: AdminAccessAttemptItem }>(
        `/api/admin/access-attempts/${attempt.id}/decision`,
        {
          method: 'PATCH',
          body: JSON.stringify({ decision }),
        }
      );
      showToast({ message: res.message, type: decision === 'APPROVE' ? 'success' : 'info' });
      await loadAll();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ดำเนินการไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAttempt = async (id: string) => {
    setBusyId(id);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/access-attempts/${id}`, {
        method: 'DELETE',
      });
      showToast({ message: res.message, type: 'info' });
      await loadAll();
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ลบประวัติไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const filteredAttempts = useMemo(() => {
    if (!attemptsData) return [];
    if (attemptFilter === 'all') return attemptsData.attempts;
    if (attemptFilter === 'LINKS') return attemptsData.attempts.filter((a) => a.hitCount === 0);
    return attemptsData.attempts.filter((a) => a.hitCount > 0 && a.status === attemptFilter);
  }, [attemptsData, attemptFilter]);

  const filteredUsers = useMemo(() => {
    if (!usersData) return [];
    const q = search.trim().toLowerCase();
    return usersData.users.filter((u) => {
      if (statusFilter === 'online' && !u.isOnline) return false;
      if (statusFilter === 'active' && !u.isActive) return false;
      if (statusFilter === 'disabled' && u.isActive) return false;
      if (statusFilter === 'line_pending' && u.lineAccessStatus !== 'PENDING') return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        (u.fullName || '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.contactInfo || '').toLowerCase().includes(q) ||
        (u.registerReason || '').toLowerCase().includes(q)
      );
    });
  }, [usersData, search, statusFilter]);

  if (!authLoading && !isAdmin) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="surface-card p-8">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-rose-500/15 text-rose-500">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin)
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            บัญชีของคุณไม่มีสิทธิ์เข้าถึงหน้าควบคุมระบบนี้
          </p>
        </div>
      </div>
    );
  }

  const openTicketCount = (ticketsData?.stats.open ?? 0) + (ticketsData?.stats.inProgress ?? 0);
  const unauthorizedCount = (attemptsData?.stats.blocked ?? 0) + (attemptsData?.stats.pending ?? 0);
  const pendingAccessCount = attemptsData?.stats.pending ?? 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Centered Admin Hero Header */}
      <section className="surface-card p-6 text-center sm:p-7">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-indigo-600 text-white shadow-glow">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          ผู้ดูแลระบบ
        </h1>

        {/* 6 Live Summary Metrics */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3">
            <p className="flex items-center justify-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-300">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              <span>ออนไลน์</span>
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-200">
              {usersData?.stats.online ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="flex items-center justify-center gap-1 text-xs font-semibold text-indigo-500">
              <Users className="h-3.5 w-3.5" />
              <span>ทั้งหมด</span>
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {usersData?.stats.total ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="flex items-center justify-center gap-1 text-xs font-semibold text-teal-500">
              <UserCheck className="h-3.5 w-3.5" />
              <span>ใช้งานอยู่</span>
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {usersData?.stats.active ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-rose-500/25 bg-rose-500/8 p-3">
            <p className="flex items-center justify-center gap-1 text-xs font-semibold text-rose-500">
              <UserX className="h-3.5 w-3.5" />
              <span>โดนแบน</span>
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-300">
              {usersData?.stats.disabled ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3">
            <p className="flex items-center justify-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-300">
              <MessageSquareWarning className="h-3.5 w-3.5" />
              <span>รอตอบปัญหา</span>
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-200">
              {openTicketCount}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('unauthorized')}
            className="rounded-2xl border border-violet-500/30 bg-violet-500/10 p-3 text-center transition hover:border-violet-500/60"
          >
            <p className="flex items-center justify-center gap-1 text-xs font-bold text-violet-700 dark:text-violet-300">
              <Lock className="h-3.5 w-3.5" />
              <span>เข้าไม่มีสิทธิ์</span>
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-violet-800 dark:text-violet-200">
              {attemptsData?.stats.totalPeople ?? 0}
            </p>
            {(attemptsData?.stats.totalHits ?? 0) > 0 && (
              <p className="text-[10px] font-semibold text-violet-600/90 dark:text-violet-300/80">
                รวม {attemptsData?.stats.totalHits} ครั้ง
              </p>
            )}
          </button>
        </div>

        {/* Single-Use Invite Link Generator for Admin (1 Link = 1 Signup) */}
        <div className="mt-5 space-y-2.5 rounded-2xl border border-indigo-500/30 bg-indigo-500/8 p-3.5 text-left">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Link2 className="h-5 w-5 shrink-0 text-indigo-500" />
              <input
                type="text"
                maxLength={80}
                value={inviteLabel}
                onChange={(e) => setInviteLabel(e.target.value)}
                placeholder="ชื่อคนรับลิงก์ (ไม่บังคับ เช่น แม่, เพื่อนมิน)"
                className="h-10 w-full rounded-xl border border-indigo-500/25 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <button
              type="button"
              disabled={creatingInvite}
              onClick={handleCreateSingleUseInvite}
              className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" />
              <span>{creatingInvite ? 'กำลังสร้าง...' : 'สร้างลิงก์เชิญ (ใช้ได้ 1 ครั้ง)'}</span>
            </button>
          </div>

          {inviteShareUrl && (
            <div className="flex flex-col items-stretch gap-2 rounded-xl border border-indigo-500/20 bg-white/80 p-2.5 dark:border-slate-800 dark:bg-slate-950/60 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                  ลิงก์เชิญล่าสุด (ใช้สมัครได้ 1 ครั้งแล้วหมดอายุทันที)
                </p>
                <p className="truncate font-mono text-xs text-slate-600 dark:text-slate-300">
                  {inviteShareUrl}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(inviteShareUrl).catch(() => undefined);
                  setCopiedInvite(true);
                  showToast({ message: 'คัดลอกลิงก์เชิญใช้ครั้งเดียวแล้ว!', type: 'success' });
                  window.setTimeout(() => setCopiedInvite(false), 2000);
                }}
                className="flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-3 text-xs font-bold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
              >
                {copiedInvite ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedInvite ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Supabase Free Tier 500MB Storage Monitor & 2-Year Retention Cleanup */}
        {storageInfo && (
          <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-left dark:border-slate-800 dark:bg-slate-950/60 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                  <Database className="h-4 w-4 text-emerald-500" />
                  <span>พื้นที่ฐานข้อมูล (เก็บประวัติ 2 ปี)</span>
                </span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {storageInfo.usedMb} / {storageInfo.limitMb} MB ({storageInfo.usedPct}%)
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${
                    storageInfo.usedPct > 80 ? 'bg-rose-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.max(2, storageInfo.usedPct)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                บันทึกชั่วโมง {storageInfo.counts.hourlySlots} • ประวัติติ๊ก {storageInfo.counts.dailyLogs} • รูปให้กำลังใจ {storageInfo.counts.supportPhotos}/50
              </p>
            </div>
            <button
              type="button"
              disabled={cleaningDb}
              onClick={handleRunCleanup}
              className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{cleaningDb ? 'กำลังล้าง...' : 'ล้างข้อมูลเกิน 2 ปี'}</span>
            </button>
          </div>
        )}
      </section>

      {/* 4-Tab Admin Console Switcher */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1.5 dark:border-slate-800 dark:bg-slate-900/80 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setActiveTab('tickets')}
          className={`flex h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-all sm:text-sm ${
            activeTab === 'tickets'
              ? 'bg-amber-500 text-slate-950 shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
          }`}
        >
          <MessageSquareWarning className="h-4 w-4 shrink-0" />
          <span className="truncate">แจ้งปัญหา</span>
          {openTicketCount > 0 && (
            <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {openTicketCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('unauthorized')}
          className={`flex h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-all sm:text-sm ${
            activeTab === 'unauthorized'
              ? 'bg-violet-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
          }`}
        >
          <Lock className="h-4 w-4 shrink-0" />
          <span className="truncate">เข้าไม่มีสิทธิ์</span>
          {unauthorizedCount > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                pendingAccessCount > 0
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-900/20 text-current dark:bg-white/20'
              }`}
            >
              {unauthorizedCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('signups')}
          className={`flex h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-all sm:text-sm ${
            activeTab === 'signups'
              ? 'bg-indigo-600 text-white shadow-glow'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
          }`}
        >
          <UserPlus className="h-4 w-4 shrink-0" />
          <span className="truncate">ประวัติสมัคร</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className={`flex h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-all sm:text-sm ${
            activeTab === 'accounts'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
          }`}
        >
          <Ban className="h-4 w-4 shrink-0" />
          <span className="truncate">ระงับ / ลบบัญชี</span>
        </button>
      </div>

      {/* TAB 1: Support Tickets / Complaints Inbox with Reply & Resolve */}
      {activeTab === 'tickets' && (
        <div className="space-y-4">
          {loading ? (
            <div className="h-32 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
          ) : !ticketsData || ticketsData.tickets.length === 0 ? (
            <div className="surface-card py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              ยังไม่มีข้อความแจ้งปัญหาหรือเรื่องร้องเรียนเข้ามา
            </div>
          ) : (
            ticketsData.tickets.map((t) => {
              const isResolved = t.status === 'RESOLVED';
              const isBusy = busyId === t.id;

              return (
                <article
                  key={t.id}
                  className={`surface-card p-5 transition ${
                    !isResolved ? 'border-amber-500/35' : 'border-emerald-500/25'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {t.category}
                      </span>
                      <span
                        className={`rounded-lg px-2.5 py-0.5 text-xs font-bold ${
                          isResolved
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : t.status === 'IN_PROGRESS'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        {isResolved
                          ? 'แก้ไขแล้ว'
                          : t.status === 'IN_PROGRESS'
                            ? 'กำลังดำเนินการ'
                            : 'รอตรวจสอบ'}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400">
                      {formatThaiDateTime(t.createdAt)}
                    </span>
                  </div>

                  <h3 className="mt-2.5 text-lg font-bold text-slate-900 dark:text-white">
                    {t.subject}
                  </h3>
                  <p className="mt-1 rounded-xl bg-slate-100/80 p-3.5 text-sm text-slate-700 dark:bg-slate-950/60 dark:text-slate-200">
                    {t.message}
                  </p>

                  {/* Sender Info */}
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          t.sender.isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      ผู้แจ้ง: {t.sender.displayName}
                      {t.sender.fullName ? ` (${t.sender.fullName})` : ''}
                    </span>
                    <span>• {t.sender.email}</span>
                    {t.sender.contactInfo && <span>• ติดต่อ: {t.sender.contactInfo}</span>}
                  </div>

                  {/* Admin Reply Form */}
                  <div className="mt-4 space-y-2.5 border-t border-slate-200/80 pt-4 dark:border-slate-800">
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_REPLIES.map((qr) => (
                        <button
                          key={qr}
                          type="button"
                          onClick={() => setReplyDrafts((prev) => ({ ...prev, [t.id]: qr }))}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        >
                          + {qr.slice(0, 32)}...
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={2}
                      value={replyDrafts[t.id] ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                      }
                      placeholder="พิมพ์ข้อความตอบกลับผู้แจ้ง เช่น เราได้แก้ไขปัญหานี้ให้เรียบร้อยแล้ว..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
                    />

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReplyTicket(t, 'IN_PROGRESS')}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/12 px-4 text-xs font-bold text-amber-700 hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>ตอบกลับ (กำลังดำเนินการ)</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReplyTicket(t, 'RESOLVED')}
                        className="flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>ส่งคำตอบ & ปิดเคส (แก้ไขแล้ว)</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: Unauthorized Access Attempts & Admin Unlock Panel */}
      {activeTab === 'unauthorized' && (
        <div className="space-y-4">
          <div className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                ประวัติคนพยายามเข้าสมัครโดยไม่มีลิงก์ ({attemptsData?.stats.totalPeople ?? 0} รายการ •{' '}
                {attemptsData?.stats.totalHits ?? 0} ครั้ง)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                กดปลดล็อกเพื่อให้คนนั้นรีเฟรชหน้าเว็บแล้วสมัครได้ทันที หรือส่งลิงก์ปลดล็อกใช้ครั้งเดียวให้
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: `ทั้งหมด (${attemptsData?.attempts.length ?? 0})` },
                  { id: 'PENDING', label: `ขออนุญาต (${attemptsData?.stats.pending ?? 0})` },
                  { id: 'BLOCKED', label: `โดนล็อก (${attemptsData?.stats.blocked ?? 0})` },
                  { id: 'LINKS', label: `ลิงก์ 1 ครั้ง (${(attemptsData?.stats.unusedLinks ?? 0) + (attemptsData?.stats.usedLinks ?? 0)})` },
                  { id: 'APPROVED', label: `ปลดล็อกแล้ว (${attemptsData?.stats.approved ?? 0})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAttemptFilter(f.id)}
                  className={`h-9 rounded-xl px-3 text-xs font-bold transition ${
                    attemptFilter === f.id
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
          ) : filteredAttempts.length === 0 ? (
            <div className="surface-card py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              ยังไม่มีประวัติการเข้าถึงโดยไม่ได้รับอนุญาตในหมวดนี้
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAttempts.map((a) => {
                const isBusy = busyId === a.id;
                const unlockUrl =
                  a.unlockToken && typeof window !== 'undefined'
                    ? `${window.location.origin}/register?invite=${encodeURIComponent(a.unlockToken)}`
                    : null;

                return (
                  <article
                    key={a.id}
                    className={`surface-card p-4 sm:p-5 ${
                      a.status === 'PENDING'
                        ? 'border-amber-500/40'
                        : a.status === 'APPROVED'
                          ? 'border-emerald-500/35'
                          : ''
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-lg px-2.5 py-0.5 text-xs font-bold ${
                              a.status === 'PENDING'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : a.status === 'APPROVED'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : a.status === 'REJECTED'
                                    ? 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                            }`}
                          >
                            {a.status === 'PENDING'
                              ? 'ส่งคำขออนุญาต'
                              : a.status === 'APPROVED'
                                ? a.usedAt
                                  ? 'ปลดล็อกแล้ว (สมัครแล้ว)'
                                  : 'ปลดล็อกแล้ว (รอสมัคร)'
                                : a.status === 'REJECTED'
                                  ? 'ปฏิเสธแล้ว'
                                  : 'โดนล็อกทันที'}
                          </span>
                          <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {a.hitCount === 0 ? 'ลิงก์เชิญใช้ครั้งเดียว' : `พยายามเข้า ${a.hitCount} ครั้ง`}
                          </span>
                          <span className="text-xs text-slate-400">
                            ล่าสุด {formatThaiDateTime(a.lastSeenAt)}
                          </span>
                        </div>

                        {a.requesterName ? (
                          <div className="rounded-xl bg-amber-500/8 p-3 text-xs text-slate-700 dark:text-slate-200">
                            <p className="font-bold text-slate-900 dark:text-white">
                              ผู้ขอเข้าใช้: {a.requesterName}
                            </p>
                            {a.contactInfo && <p className="mt-0.5">ติดต่อ: {a.contactInfo}</p>}
                            {a.requesterEmail && <p className="mt-0.5">อีเมล: {a.requesterEmail}</p>}
                            {a.requestNote && (
                              <p className="mt-1 italic text-slate-600 dark:text-slate-300">
                                “{a.requestNote}”
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                            ผู้เยี่ยมชมไม่ระบุชื่อ (เข้าหน้า /register โดยไม่มีลิงก์)
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Globe className="h-3.5 w-3.5" />
                            IP: {a.ipAddress || 'ไม่ทราบ'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Smartphone className="h-3.5 w-3.5" />
                            {parseDeviceLabel(a.userAgent)}
                          </span>
                          {a.providedCode && (
                            <span className="rounded bg-rose-500/10 px-1.5 py-0.5 font-mono text-[11px] text-rose-600 dark:text-rose-300">
                              รหัสที่ลองกรอก: {a.providedCode}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                        {a.status !== 'APPROVED' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAccessDecision(a, 'APPROVE')}
                            className="flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
                          >
                            <Unlock className="h-3.5 w-3.5" />
                            <span>ปลดล็อกให้เข้าได้</span>
                          </button>
                        ) : (
                          <>
                            {unlockUrl && !a.usedAt && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await navigator.clipboard.writeText(unlockUrl).catch(() => undefined);
                                  setCopiedUnlockId(a.id);
                                  showToast({
                                    message: 'คัดลอกลิงก์ปลดล็อก (ใช้ได้ 1 ครั้ง) แล้ว!',
                                    type: 'success',
                                  });
                                  window.setTimeout(() => setCopiedUnlockId(null), 2000);
                                }}
                                className="flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white hover:bg-indigo-500"
                              >
                                {copiedUnlockId === a.id ? (
                                  <Check className="h-3.5 w-3.5" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                <span>
                                  {copiedUnlockId === a.id ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์ปลดล็อก'}
                                </span>
                              </button>
                            )}
                            {!a.usedAt && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleAccessDecision(a, 'BLOCK')}
                                className="flex h-9 items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-300"
                              >
                                <Lock className="h-3.5 w-3.5" />
                                <span>ล็อกกลับ</span>
                              </button>
                            )}
                          </>
                        )}

                        <div className="flex items-center gap-1.5">
                          {(a.status === 'PENDING' || a.status === 'BLOCKED') && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAccessDecision(a, 'REJECT')}
                              className="flex h-9 items-center gap-1 rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 hover:border-rose-400 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>ปฏิเสธ</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteAttempt(a.id)}
                            title="ลบประวัติรายการนี้"
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-400 hover:border-rose-400 hover:text-rose-500 dark:border-slate-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3 & TAB 4: Signup History + Online Users + Ban/Unban Accounts */}
      {(activeTab === 'signups' || activeTab === 'accounts') && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อ, อีเมล, เบอร์/LINE, หรือหมายเหตุการสมัคร..."
                className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: 'online', label: 'ออนไลน์ตอนนี้' },
                  {
                    id: 'line_pending',
                    label: `ขอใช้ LINE (${usersData?.stats.pendingLineRequests ?? 0})`,
                  },
                  { id: 'active', label: 'ใช้งานอยู่' },
                  { id: 'disabled', label: 'โดนแบน' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`h-11 rounded-xl px-3 text-xs font-bold transition ${
                    statusFilter === f.id
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
              <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="surface-card py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              ไม่พบรายชื่อผู้ใช้ที่ตรงกับเงื่อนไข
            </div>
          ) : (
            <div className="space-y-3">
              {filteredUsers.map((u) => {
                const isTargetAdmin = u.role === 'ADMIN';
                const isBusy = busyId === u.id;

                return (
                  <article
                    key={u.id}
                    className={`surface-card p-4 sm:p-5 transition ${
                      !u.isActive
                        ? 'border-rose-500/35 bg-rose-500/5'
                        : u.isOnline
                          ? 'border-emerald-500/30'
                          : ''
                    }`}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <UserAvatar
                            src={u.avatarUrl}
                            name={u.displayName}
                            size="sm"
                            online={u.isOnline}
                            banned={!u.isActive}
                          />
                          <h3 className="text-base font-bold text-slate-900 dark:text-white sm:text-lg">
                            {u.displayName}
                          </h3>
                          {u.fullName && (
                            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                              ({u.fullName})
                            </span>
                          )}
                          {isTargetAdmin && (
                            <span className="rounded-lg bg-indigo-600 px-2 py-0.5 text-[11px] font-bold text-white">
                              ADMIN
                            </span>
                          )}
                          {u.isOnline && (
                            <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                              ออนไลน์ตอนนี้
                            </span>
                          )}
                          {!u.isActive && (
                            <span className="rounded-lg bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-300">
                              ถูกระงับบัญชี
                            </span>
                          )}
                          {!isTargetAdmin && u.isActive && u.lineAccessStatus === 'PENDING' && (
                            <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                              ขอใช้แจ้งเตือน LINE
                            </span>
                          )}
                          {!isTargetAdmin && u.isActive && u.lineAccessStatus === 'APPROVED' && (
                            <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                              อนุมัติ LINE แล้ว
                            </span>
                          )}
                        </div>

                        <div className="grid gap-1.5 text-xs text-slate-600 dark:text-slate-300 sm:grid-cols-2">
                          <p className="flex items-center gap-1.5">
                            <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span className="truncate">{u.email}</span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>ติดต่อ: {u.contactInfo || 'ไม่ได้ระบุ'}</span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>สมัครเมื่อ: {formatThaiDateTime(u.createdAt)}</span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>
                              {u.timezone} {u.lineLinked ? '• เชื่อม LINE แล้ว' : ''}
                            </span>
                          </p>
                        </div>

                        {u.registerReason && (
                          <p className="flex items-start gap-1.5 rounded-xl bg-slate-100/80 px-3 py-2 text-xs text-slate-700 dark:bg-slate-950/60 dark:text-slate-200">
                            <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                            <span>
                              <strong>รู้จักจาก / หมายเหตุ:</strong> {u.registerReason}
                            </span>
                          </p>
                        )}

                        {activeTab === 'signups' && (
                          <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-slate-400">
                            <span>กิจกรรมประจำ: {u.counts.routines}</span>
                            <span>สล็อต 24 ชม.: {u.counts.hourlySlots}</span>
                            <span>ใช้งานล่าสุด: {formatThaiDateTime(u.lastSeenAt)}</span>
                            {u.signupIp && <span className="font-mono">IP: {u.signupIp}</span>}
                          </div>
                        )}

                        {!isTargetAdmin && u.isActive && u.lineAccessStatus === 'PENDING' && u.lineAccessReason && (
                          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                            <strong>คำขอใช้แจ้งเตือน LINE:</strong> {u.lineAccessReason}
                          </p>
                        )}

                        {!u.isActive && u.disabledReason && (
                          <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                            เหตุผลที่ระงับ: {u.disabledReason}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-stretch">
                        {isTargetAdmin ? (
                          <span className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2 text-center text-xs font-bold text-indigo-600 dark:text-indigo-300">
                            บัญชีผู้ดูแลหลัก
                          </span>
                        ) : (
                          <>
                            {u.isActive && u.lineAccessStatus === 'PENDING' && (
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleLineAccessDecision(u, 'APPROVE')}
                                  className="flex h-10 flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>อนุมัติ LINE</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleLineAccessDecision(u, 'REJECT')}
                                  className="flex h-10 items-center justify-center rounded-xl border border-slate-200 px-2.5 text-xs font-bold text-slate-600 hover:border-rose-400 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
                                >
                                  ปฏิเสธ
                                </button>
                              </div>
                            )}
                            {u.isActive && u.lineAccessStatus === 'APPROVED' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleLineAccessDecision(u, 'REVOKE')}
                                className="flex h-9 items-center justify-center gap-1 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 text-xs font-bold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>ยกเลิกสิทธิ์ LINE</span>
                              </button>
                            )}
                            {u.isActive && (u.lineAccessStatus === 'NONE' || u.lineAccessStatus === 'REJECTED' || !u.lineAccessStatus) && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleLineAccessDecision(u, 'APPROVE')}
                                className="flex h-9 items-center justify-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>เปิดสิทธิ์ LINE</span>
                              </button>
                            )}
                            {u.isActive ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setConfirmDisableUser(u);
                                  setDisableReason('ไม่ได้รับอนุญาตให้ใช้งาน');
                                }}
                                className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-rose-500 active:scale-95 disabled:opacity-50 sm:flex-none"
                              >
                                <Ban className="h-4 w-4" />
                                <span>ระงับ & ล้างข้อมูล</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleAccount(u, true)}
                                className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500 active:scale-95 disabled:opacity-50 sm:flex-none"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                <span>ปลดแบน</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteUser(u)}
                              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 text-xs font-bold text-rose-600 transition hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300 sm:flex-none"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>ลบถาวร</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Disable Account Confirmation Modal (Mobile Bottom-Sheet & Desktop Dialog) */}
      {confirmDisableUser && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && busyId !== confirmDisableUser.id) {
              setConfirmDisableUser(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="surface-card safe-bottom-sheet max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-b-none rounded-t-3xl p-6 animate-fade-up sm:rounded-3xl">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
                <Ban className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  ยืนยันการระงับบัญชีผู้ใช้
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {confirmDisableUser.displayName} ({confirmDisableUser.email})
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300">
              เมื่อระงับบัญชี ผู้ใช้รายนี้จะเข้าใช้งานไม่ได้ และระบบจะ{' '}
              <strong className="text-rose-600 dark:text-rose-400">
                ลบข้อมูลทั้งหมดของบัญชีนี้ทิ้งทันที
              </strong>{' '}
              (ตาราง กิจกรรม รายรับรายจ่าย รูปภาพ) เพื่อคืนพื้นที่ฐานข้อมูล โดยไม่กระทบผู้ใช้คนอื่นครับ
            </p>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                เหตุผลในการระงับบัญชี
              </label>
              <input
                type="text"
                maxLength={200}
                value={disableReason}
                onChange={(e) => setDisableReason(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 outline-none focus:border-rose-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDisableUser(null)}
                className="h-11 flex-1 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={busyId === confirmDisableUser.id}
                onClick={() => handleToggleAccount(confirmDisableUser, false, disableReason)}
                className="h-11 flex-1 rounded-xl bg-rose-600 text-sm font-bold text-white hover:bg-rose-500 disabled:opacity-60"
              >
                {busyId === confirmDisableUser.id ? 'กำลังระงับ...' : 'ยืนยันระงับบัญชี'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Delete User Confirmation Modal */}
      {confirmDeleteUser && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && busyId !== confirmDeleteUser.id) {
              setConfirmDeleteUser(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="surface-card safe-bottom-sheet max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-b-none rounded-t-3xl p-6 animate-fade-up sm:rounded-3xl">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
                <Trash2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  ลบบัญชีและข้อมูลถาวร
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {confirmDeleteUser.displayName} ({confirmDeleteUser.email})
                </p>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              ระบบจะลบบัญชีนี้ออกจากทั้ง <strong>ฐานข้อมูล</strong> และ <strong>Supabase Auth</strong>{' '}
              พร้อมล้างข้อมูลทั้งหมดของผู้ใช้รายนี้จนเหลือ 0 ไบต์ (ไม่กระทบผู้ใช้คนอื่น)
            </p>

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                disabled={busyId === confirmDeleteUser.id}
                onClick={() => setConfirmDeleteUser(null)}
                className="h-11 flex-1 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={busyId === confirmDeleteUser.id}
                onClick={() => handlePermanentDeleteUser(confirmDeleteUser)}
                className="h-11 flex-1 rounded-xl bg-rose-600 text-sm font-bold text-white hover:bg-rose-500 disabled:opacity-60"
              >
                {busyId === confirmDeleteUser.id ? 'กำลังลบ...' : 'ยืนยันลบถาวร'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
