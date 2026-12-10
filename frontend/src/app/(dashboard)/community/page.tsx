'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Ban,
  CheckCircle2,
  Clock,
  Download,
  Heart,
  ImagePlus,
  MessageSquare,
  MessageSquareWarning,
  QrCode,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiFetch, ApiError } from '@/lib/api';
import { compressSupportImageFile } from '@/lib/imageUtils';
import { CommunityOverviewResponse, TicketStatus } from '@/lib/types';

type CommunityTab = 'report' | 'logs' | 'members' | 'support';

const REPORT_CATEGORIES = [
  'แจ้งบั๊ก / เว็บมีปัญหา',
  'ปัญหาการแจ้งเตือน LINE/Push',
  'ร้องเรียนผู้ใช้',
  'เสนอแนะฟีเจอร์',
  'อื่นๆ',
] as const;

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

function getTicketStatusMeta(status: TicketStatus) {
  if (status === 'RESOLVED') {
    return {
      label: 'แอดมินแก้ไขแล้ว',
      cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    };
  }
  if (status === 'IN_PROGRESS') {
    return {
      label: 'กำลังดำเนินการ',
      cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    };
  }
  return {
    label: 'รอแอดมินตรวจสอบ',
    cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  };
}

export default function CommunityPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<CommunityTab>('report');
  const [qrImageMissing, setQrImageMissing] = useState(false);
  const [data, setData] = useState<CommunityOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Complaint / Problem Report form state
  const [category, setCategory] = useState<string>(REPORT_CATEGORIES[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Support / Encouragement + Optional Tiny Slip/Photo state
  const supportFileRef = useRef<HTMLInputElement | null>(null);
  const [supportComment, setSupportComment] = useState('');
  const [supportImage, setSupportImage] = useState<string | null>(null);
  const [supportImageKb, setSupportImageKb] = useState<number | null>(null);
  const [compressingImg, setCompressingImg] = useState(false);
  const [sendingSupport, setSendingSupport] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const loadOverview = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const res = await apiFetch<CommunityOverviewResponse>('/api/community/overview');
        setData(res);
      } catch (err) {
        showToast({
          message: err instanceof ApiError ? err.message : 'โหลดข้อมูลสถานะเว็บไม่สำเร็จ',
          type: 'error',
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadOverview(false);
  }, [loadOverview]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/community/tickets', {
        method: 'POST',
        body: JSON.stringify({
          category,
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      showToast({ message: res.message, type: 'success' });
      setSubject('');
      setMessage('');
      await loadOverview(true);
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ส่งเรื่องแจ้งปัญหาไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectSupportImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingImg(true);
    try {
      const { dataUrl, sizeKb } = await compressSupportImageFile(file);
      setSupportImage(dataUrl);
      setSupportImageKb(sizeKb);
      showToast({
        message: `แนบรูปเรียบร้อย (ย่อขนาดเหลือเพียง ${sizeKb} KB ประหยัดพื้นที่เซิร์ฟเวอร์)`,
        type: 'success',
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์รูปภาพได้',
        type: 'error',
      });
    } finally {
      setCompressingImg(false);
      if (supportFileRef.current) supportFileRef.current.value = '';
    }
  };

  const handleSubmitSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportComment.trim() && !supportImage) {
      showToast({
        message: 'กรุณาพิมพ์ข้อความให้กำลังใจ หรือแนบรูปภาพอย่างน้อย 1 อย่างครับ',
        type: 'info',
      });
      return;
    }
    setSendingSupport(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/community/support', {
        method: 'POST',
        body: JSON.stringify({
          message: supportComment.trim(),
          imageUrl: supportImage,
        }),
      });
      showToast({ message: res.message, type: 'success' });
      setSupportComment('');
      setSupportImage(null);
      setSupportImageKb(null);
      await loadOverview(true);
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ส่งข้อความให้กำลังใจไม่สำเร็จ',
        type: 'error',
      });
    } finally {
      setSendingSupport(false);
    }
  };

  const handleDeleteSupportMessage = async (id: string) => {
    try {
      await apiFetch(`/api/community/support/${id}`, { method: 'DELETE' });
      showToast({ message: 'ลบข้อความเรียบร้อยแล้ว', type: 'info' });
      await loadOverview(true);
    } catch (err) {
      showToast({
        message: err instanceof ApiError ? err.message : 'ลบข้อความไม่สำเร็จ',
        type: 'error',
      });
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header + Refresh + Admin Shortcut */}
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/12 px-3 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              <span>เชื่อมต่อฐานข้อมูลแบบเรียลไทม์</span>
            </div>
            <h1 className="mt-2 flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
              <MessageSquareWarning className="h-7 w-7 text-indigo-500" />
              <span>ศูนย์สถานะเว็บ & แจ้งปัญหาต่อแอดมิน</span>
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              ดูจำนวนผู้ใช้งานจริง คนที่กำลังออนไลน์ จำนวนบัญชีที่ถูกแบน บันทึกการทำงานของแอดมิน และส่งเรื่องร้องเรียน/แจ้งปัญหาได้ที่นี่
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => loadOverview(true)}
              className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span>รีเฟรช</span>
            </button>

            {isAdmin && (
              <Link
                href="/admin"
                className="flex h-11 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-rose-500"
              >
                <ShieldAlert className="h-4 w-4" />
                <span>ไปหน้าจัดการ Admin</span>
              </Link>
            )}
          </div>
        </div>

        {/* 4 Live DB-Backed Community Stat Cards */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <Radio className="h-4 w-4 animate-pulse" />
              <span>ออนไลน์ตอนนี้</span>
            </p>
            <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-emerald-700 dark:text-emerald-200">
              {data?.stats.onlineCount ?? 0}
              <span className="ml-1 font-sans text-xs font-semibold">คน</span>
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="flex items-center gap-1.5 text-xs font-bold text-indigo-500">
              <Users className="h-4 w-4" />
              <span>ผู้ใช้ทั้งหมด</span>
            </p>
            <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {data?.stats.totalUsers ?? 0}
              <span className="ml-1 font-sans text-xs font-medium text-slate-500">คน</span>
            </p>
          </div>

          <div className="rounded-2xl border border-rose-500/25 bg-rose-500/8 p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">
              <UserX className="h-4 w-4" />
              <span>โดนแบน / ระงับ</span>
            </p>
            <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-rose-600 dark:text-rose-300">
              {data?.stats.bannedCount ?? 0}
              <span className="ml-1 font-sans text-xs font-medium">คน</span>
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="flex items-center gap-1.5 text-xs font-bold text-sky-500">
              <CheckCircle2 className="h-4 w-4" />
              <span>ปัญหาที่แก้แล้ว</span>
            </p>
            <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {data?.stats.resolvedTicketsCount ?? 0}
              <span className="ml-1 font-sans text-xs font-medium text-slate-500">เคส</span>
            </p>
          </div>
        </div>

        {/* Live Online Users Pill Bar */}
        {data && data.onlineUsers.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-4 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              กำลังออนไลน์อยู่:
            </span>
            {data.onlineUsers.map((u) => (
              <span
                key={u.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 py-1 pl-1 pr-3 text-xs font-bold text-emerald-700 dark:text-emerald-300"
              >
                <UserAvatar src={u.avatarUrl} name={u.displayName} size="xs" online={true} />
                <span>{u.displayName}</span>
                {u.role === 'ADMIN' && (
                  <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] text-white">
                    ADMIN
                  </span>
                )}
                {u.isMe && <span className="text-[10px] opacity-75">(คุณ)</span>}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Compact Horizontal 4-Tab Switcher (Works cleanly on Mobile 360px & Desktop) */}
      <div className="grid grid-cols-4 gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1.5 dark:border-slate-800 dark:bg-slate-900/80 sm:gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('report')}
          className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-bold transition-all sm:h-12 sm:min-h-0 sm:flex-row sm:gap-2 sm:px-2 sm:text-sm ${
            activeTab === 'report'
              ? 'bg-indigo-600 text-white shadow-glow'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
          }`}
        >
          <MessageSquareWarning className="h-4 w-4 shrink-0" />
          <span className="truncate sm:hidden">แจ้งปัญหา</span>
          <span className="hidden truncate sm:inline">แจ้งปัญหา / ร้องเรียน</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-bold transition-all sm:h-12 sm:min-h-0 sm:flex-row sm:gap-2 sm:px-2 sm:text-sm ${
            activeTab === 'logs'
              ? 'bg-indigo-600 text-white shadow-glow'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
          }`}
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span className="truncate sm:hidden">Log ({data?.adminActions.length ?? 0})</span>
          <span className="hidden truncate sm:inline">
            บันทึกแอดมิน ({data?.adminActions.length ?? 0})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('members')}
          className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-bold transition-all sm:h-12 sm:min-h-0 sm:flex-row sm:gap-2 sm:px-2 sm:text-sm ${
            activeTab === 'members'
              ? 'bg-indigo-600 text-white shadow-glow'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
          }`}
        >
          <Users className="h-4 w-4 shrink-0" />
          <span className="truncate sm:hidden">ผู้ใช้ ({data?.stats.totalUsers ?? 0})</span>
          <span className="hidden truncate sm:inline">ผู้ใช้ทั้งหมด ({data?.stats.totalUsers ?? 0})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('support')}
          className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-bold transition-all sm:h-12 sm:min-h-0 sm:flex-row sm:gap-2 sm:px-2 sm:text-sm ${
            activeTab === 'support'
              ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-md shadow-rose-500/25'
              : 'text-slate-600 hover:text-rose-500 dark:text-slate-300 dark:hover:text-rose-300'
          }`}
        >
          <Heart className={`h-4 w-4 shrink-0 ${activeTab === 'support' ? 'fill-white' : 'text-rose-500'}`} />
          <span className="truncate">สนับสนุน</span>
        </button>
      </div>

      {/* TAB 1: Submit Complaint / Problem Report + My Tickets & Admin Replies */}
      {activeTab === 'report' && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Form */}
          <form
            onSubmit={handleSubmitTicket}
            className="surface-card space-y-4 p-5 sm:p-6 lg:col-span-5"
          >
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                ส่งเรื่องแจ้งปัญหา / ร้องเรียนต่อแอดมิน
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                พบปัญหาการใช้งาน แจ้งเตือนไม่เด้ง หรืออยากร้องเรียนผู้ใช้ สามารถแจ้งแอดมินได้โดยตรง
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                หมวดหมู่ปัญหา
              </label>
              <div className="flex flex-wrap gap-1.5">
                {REPORT_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      category === cat
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                หัวข้อปัญหา *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="เช่น แจ้งเตือน LINE ไม่เด้งตอน 20:00"
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                รายละเอียด *
              </label>
              <textarea
                required
                minLength={4}
                maxLength={1500}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="อธิบายสิ่งที่พบหรืออุปกรณ์ที่ใช้งาน เพื่อให้แอดมินตรวจสอบและตอบกลับได้เร็วขึ้น..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-bold text-white shadow-glow transition hover:brightness-110 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'กำลังส่งเรื่อง...' : 'ส่งแจ้งปัญหาถึงแอดมิน'}</span>
            </button>
          </form>

          {/* My Submitted Tickets + Admin Replies */}
          <div className="surface-card space-y-4 p-5 sm:p-6 lg:col-span-7">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <MessageSquare className="h-5 w-5 text-indigo-500" />
              <span>ประวัติเรื่องที่คุณแจ้ง & คำตอบจากแอดมิน</span>
            </h2>

            {loading ? (
              <div className="space-y-3">
                <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
                <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
              </div>
            ) : !data || data.myTickets.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                คุณยังไม่เคยส่งเรื่องแจ้งปัญหา — หากพบปัญหาพิมพ์ส่งทางด้านซ้ายได้เลยครับ
              </div>
            ) : (
              <div className="space-y-3">
                {data.myTickets.map((t) => {
                  const meta = getTicketStatusMeta(t.status);
                  return (
                    <article
                      key={t.id}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-lg bg-slate-200/80 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {t.category}
                        </span>
                        <span className={`rounded-lg px-2.5 py-0.5 text-[11px] font-bold ${meta.cls}`}>
                          {meta.label}
                        </span>
                      </div>

                      <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                        {t.subject}
                      </h3>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.message}</p>
                      <p className="mt-2 flex items-center gap-1 text-[11px] text-slate-400">
                        <Clock className="h-3 w-3" />
                        <span>ส่งเมื่อ {formatThaiDateTime(t.createdAt)}</span>
                      </p>

                      {t.adminReply && (
                        <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                          <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>
                              คำตอบจากแอดมิน ({t.repliedByName || 'Admin'})
                              {t.repliedAt ? ` • ${formatThaiDateTime(t.repliedAt)}` : ''}
                            </span>
                          </p>
                          <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-100">
                            {t.adminReply}
                          </p>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Transparent Admin Moderation & Resolution Log */}
      {activeTab === 'logs' && (
        <section className="surface-card space-y-4 p-5 sm:p-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              บันทึกการดำเนินการของแอดมิน (โปร่งใส ตรวจสอบได้ทุกคน)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              แสดงประวัติการระงับบัญชี การปลดแบน และการแก้ไขปัญหาที่แอดมินดำเนินการล่าสุด
            </p>
          </div>

          {!data || data.adminActions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500 dark:border-slate-700">
              ยังไม่มีบันทึกการดำเนินการของแอดมิน
            </div>
          ) : (
            <div className="space-y-3">
              {data.adminActions.map((act) => {
                const isBan = act.actionType === 'BAN_USER';
                const isResolve = act.actionType === 'RESOLVE_TICKET';

                return (
                  <div
                    key={act.id}
                    className="flex items-start gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        isBan
                          ? 'bg-rose-500/15 text-rose-500'
                          : isResolve
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-indigo-500/15 text-indigo-500'
                      }`}
                    >
                      {isBan ? (
                        <Ban className="h-5 w-5" />
                      ) : isResolve ? (
                        <CheckCircle2 className="h-5 w-5" />
                      ) : (
                        <ShieldCheck className="h-5 w-5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {act.summary}
                      </p>
                      {act.detail && (
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          รายละเอียด: {act.detail}
                        </p>
                      )}
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        ดำเนินการโดย <strong>{act.adminName}</strong> •{' '}
                        {formatThaiDateTime(act.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Public Member Roster (Online / Offline / Banned — Privacy-Safe) */}
      {activeTab === 'members' && (
        <section className="surface-card space-y-4 p-5 sm:p-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              รายชื่อผู้ใช้บนเว็บทั้งหมด ({data?.stats.totalUsers ?? 0} คน)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              แสดงเฉพาะชื่อที่แสดงและสถานะออนไลน์/โดนแบน (ซ่อนอีเมลและข้อมูลส่วนตัวของทุกคน)
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(data?.members ?? []).map((m) => (
              <div
                key={m.id}
                className={`flex items-center justify-between rounded-2xl border p-3.5 ${
                  !m.isActive
                    ? 'border-rose-500/30 bg-rose-500/5 opacity-75'
                    : m.isOnline
                      ? 'border-emerald-500/35 bg-emerald-500/8'
                      : 'border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <UserAvatar
                    src={m.avatarUrl}
                    name={m.displayName}
                    size="md"
                    online={m.isOnline}
                    banned={!m.isActive}
                  />
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                      <span>{m.displayName}</span>
                      {m.role === 'ADMIN' && (
                        <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] text-white">
                          ADMIN
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {!m.isActive
                        ? 'ถูกระงับบัญชี'
                        : m.isOnline
                          ? 'กำลังออนไลน์ตอนนี้'
                          : 'ออฟไลน์'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 4: Clean Minimal Support & Student Tuition QR Page + Optional Slip/Photo & Encouragement */}
      {activeTab === 'support' && (
        <div className="mx-auto max-w-xl space-y-5 animate-fade-up">
          {/* Top Clean Minimal QR Card */}
          <section className="surface-card flex flex-col items-center px-6 py-9 text-center sm:px-10 sm:py-11">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/12 px-3.5 py-1 text-xs font-bold text-rose-600 dark:text-rose-300">
              <Heart className="h-3.5 w-3.5 fill-current" />
              <span>สนับสนุนผู้พัฒนา My Routine</span>
            </div>

            <h2 className="mt-4 text-lg font-extrabold leading-snug text-slate-900 dark:text-white sm:text-xl">
              สนับสนุนค่าเล่าเรียนให้กับนักศึกษาที่เขียนโปรเจกต์นี้
            </h2>

            <p className="mt-2.5 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              เว็บเราไม่ได้สร้างรายได้ แต่สามารถสนับสนุนเราเพื่อให้พัฒนาตัวเว็บไซต์ให้ดีขึ้นและเป็นแอปพลิเคชันในอนาคตต่อไป
            </p>

            {/* Clean QR Code Card Frame */}
            <div className="mt-6 w-full max-w-[270px] overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-2 shadow-lg dark:border-slate-700 sm:max-w-[290px]">
              {!qrImageMissing ? (
                <img
                  src="/images/support-qr.jpg"
                  alt="QR Code พร้อมเพย์สำหรับสนับสนุนค่าเล่าเรียนผู้พัฒนา My Routine"
                  onError={() => setQrImageMissing(true)}
                  className="h-auto w-full rounded-2xl object-contain"
                />
              ) : (
                <div className="flex aspect-square w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 text-slate-500">
                  <QrCode className="h-16 w-16 text-slate-400" strokeWidth={1.5} />
                  <p className="mt-3 text-xs font-bold text-slate-700">QR Code สำหรับสนับสนุน</p>
                </div>
              )}
            </div>

            <a
              href="/images/support-qr.jpg"
              download="MyRoutine-Support-QR.jpg"
              className="mt-4 inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 text-xs font-bold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Download className="h-4 w-4" />
              <span>บันทึกรูป QR Code</span>
            </a>

            {/* Divider + Optional Slip/Encouragement Photo & Comment Box Directly Under QR */}
            <form
              onSubmit={handleSubmitSupport}
              className="mt-7 w-full space-y-3.5 border-t border-slate-200/80 pt-6 text-left dark:border-slate-800"
            >
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  <Heart className="h-4 w-4 text-rose-500" />
                  <span>คอมเมนต์ให้กำลังใจ / แนบรูปภาพ (ไม่บังคับ)</span>
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  จะแนบสลิป รูปน่ารักๆ ให้กำลังใจ หรือพิมพ์แค่ข้อความอย่างเดียวก็ได้ครับ (ระบบบีบอัดรูปเป็นกรอบสี่เหลี่ยมเล็กประหยัดพื้นที่อัตโนมัติ)
                </p>
              </div>

              <textarea
                rows={3}
                maxLength={400}
                value={supportComment}
                onChange={(e) => setSupportComment(e.target.value)}
                placeholder="เขียนคอมเมนต์ให้กำลังใจผู้พัฒนา หรือฟีดแบ็กอยากให้เพิ่มฟีเจอร์อะไร..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 outline-none transition focus:border-rose-400 focus:bg-white dark:border-slate-700 dark:bg-slate-950/60 dark:text-white"
              />

              <input
                ref={supportFileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleSelectSupportImage}
                className="hidden"
              />

              {/* Compact Small-Square Image Upload Slot (Minimal Storage!) */}
              <div className="flex items-center gap-3">
                {supportImage ? (
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-rose-400/50 bg-slate-100 shadow-sm dark:bg-slate-900">
                    <img
                      src={supportImage}
                      alt="ตัวอย่างรูปที่แนบ"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSupportImage(null);
                        setSupportImageKb(null);
                      }}
                      title="ลบรูปที่แนบ"
                      aria-label="ลบรูปที่แนบ"
                      className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/75 text-white transition hover:bg-rose-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={compressingImg}
                    onClick={() => supportFileRef.current?.click()}
                    className="flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/80 text-slate-500 transition hover:border-rose-400 hover:bg-rose-500/5 hover:text-rose-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-400"
                  >
                    <ImagePlus className="h-5 w-5" />
                    <span className="text-[10px] font-bold">
                      {compressingImg ? 'กำลังย่อ...' : 'แนบรูป'}
                    </span>
                  </button>
                )}

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={compressingImg}
                      onClick={() => supportFileRef.current?.click()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-rose-400 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>{supportImage ? 'เปลี่ยนรูป' : 'เลือกรูปสลิป / รูปให้กำลังใจ'}</span>
                    </button>
                    {supportImageKb !== null && (
                      <span className="rounded-lg bg-emerald-500/12 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        {supportImageKb} KB
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] leading-snug text-slate-400">
                    ไม่บังคับแนบรูป • ย่อเป็นสี่เหลี่ยมเล็กอัตโนมัติ (~15–25 KB) ไม่เปลืองพื้นที่โฮสต์ฟรี
                  </p>
                </div>
              </div>

              <button
                type="submit"
                disabled={sendingSupport || compressingImg || (!supportComment.trim() && !supportImage)}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 text-sm font-bold text-white shadow-md shadow-rose-500/20 transition hover:brightness-110 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>{sendingSupport ? 'กำลังส่งกำลังใจ...' : 'ส่งกำลังใจให้ผู้พัฒนา'}</span>
              </button>
            </form>
          </section>

          {/* Encouragement & Support Wall */}
          <section className="surface-card p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <MessageSquare className="h-4 w-4 text-rose-500" />
                <span>ข้อความให้กำลังใจ ({data?.supportMessages?.length ?? 0})</span>
              </h3>
            </div>

            {!data?.supportMessages || data.supportMessages.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                ยังไม่มีข้อความให้กำลังใจ — มาเป็นคนแรกที่ส่งกำลังใจด้านบนได้เลยครับ!
              </div>
            ) : (
              <div className="space-y-3">
                {data.supportMessages.map((sm) => (
                  <div
                    key={sm.id}
                    className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <UserAvatar src={sm.avatarUrl} name={sm.displayName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {sm.displayName}
                          </span>
                          {sm.role === 'ADMIN' && (
                            <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                              ADMIN
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400">
                            • {formatThaiDateTime(sm.createdAt)}
                          </span>
                        </div>

                        {(sm.isMine || isAdmin) && (
                          <button
                            type="button"
                            onClick={() => handleDeleteSupportMessage(sm.id)}
                            title="ลบข้อความ"
                            aria-label="ลบข้อความ"
                            className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {sm.message && (
                        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                          {sm.message}
                        </p>
                      )}

                      {sm.imageUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxImage(sm.imageUrl)}
                          title="แตะเพื่อดูรูปขนาดใหญ่ขึ้น"
                          className="mt-2.5 block h-16 w-16 overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-sm transition hover:scale-105 hover:border-rose-400 dark:border-slate-700"
                        >
                          <img
                            src={sm.imageUrl}
                            alt={`รูปแนบจาก ${sm.displayName}`}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Clean Lightbox Modal when tapping a small square attached image */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-sm overflow-hidden rounded-3xl bg-white p-2 shadow-2xl dark:bg-slate-900"
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="ปิดรูปภาพ"
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/70 text-white hover:bg-rose-600"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxImage}
              alt="รูปแนบขนาดเต็ม"
              className="max-h-[75dvh] w-full rounded-2xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
