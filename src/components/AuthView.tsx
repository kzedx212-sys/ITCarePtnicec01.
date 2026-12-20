import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ClipboardList,
  LogOut,
  Save,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import type { AppView, Profile, TicketListItem } from '../types/app';
import { apiFetch, setMemorySessionToken } from '../lib/api';
import { signInWithGoogle } from '../lib/firebase';
import {
  formatThaiDateTime,
  TICKET_STATUS_META,
  type TicketStatus,
} from '../utils/itCareRules';

interface AuthViewProps {
  profile: Profile | null;
  onAuthChange: (profile: Profile | null) => void;
  onNavigate: (view: AppView) => void;
  onQuickTrack: (code: string) => void;
  onLogout: () => Promise<void>;
}

export function AuthView({
  profile,
  onAuthChange,
  onNavigate,
  onQuickTrack,
  onLogout,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Logged-in portal state
  const [myTickets, setMyTickets] = useState<TicketListItem[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [editName, setEditName] = useState(profile?.fullName ?? '');
  const [editDept, setEditDept] = useState(profile?.department ?? '');
  const [editPhone, setEditPhone] = useState(profile?.phone ?? '');
  const [activeTab, setActiveTab] = useState<'history' | 'profile'>('history');

  useEffect(() => {
    if (profile) {
      setEditName(profile.fullName);
      setEditDept(profile.department);
      setEditPhone(profile.phone);
      setLoadingTickets(true);
      apiFetch<{ tickets: TicketListItem[] }>('/api/my-tickets', { requireAuth: true })
        .then((res) => setMyTickets(res.tickets))
        .catch(() => setMyTickets([]))
        .finally(() => setLoadingTickets(false));
    }
  }, [profile]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : { email, password, fullName, department, phone };

      const res = await apiFetch<{ token: string; profile: Profile }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setMemorySessionToken(res.token);
      onAuthChange(res.profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถดำเนินการได้');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      setMemorySessionToken(null);
      await signInWithGoogle();
      const res = await apiFetch<{ profile: Profile }>('/api/auth/me', {
        requireAuth: true,
      });
      onAuthChange(res.profile);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถเข้าสู่ระบบด้วยบัญชี Google ได้',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ profile: Profile }>('/api/auth/me', {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({
          fullName: editName,
          department: editDept,
          phone: editPhone,
        }),
      });
      onAuthChange(res.profile);
      setSuccessMsg('บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลได้');
    } finally {
      setBusy(false);
    }
  };

  if (profile) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-emerald-500/15 pb-6">
          <div>
            <p className="text-xs text-emerald-300">
              {profile.role === 'admin' ? 'ผู้ดูแลระบบ (Admin)' : 'สมาชิกผู้ใช้งาน (User)'}
            </p>
            <h1 className="mt-1 font-[Kanit] text-3xl font-semibold text-white">
              สวัสดี, {profile.fullName}
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              {profile.email}
              {profile.department ? ` · ${profile.department}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {profile.role === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium itc-btn-neon"
              >
                เปิดแดชบอร์ดผู้ดูแล
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/30 px-4 py-2 text-sm text-emerald-200 hover:bg-emerald-900/35"
            >
              <Wrench className="h-4 w-4" aria-hidden="true" />
              แจ้งปัญหาใหม่
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm text-zinc-300 hover:bg-white/5"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              ออกจากระบบ
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-6 flex w-fit items-center gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm transition-colors ${
              activeTab === 'history'
                ? 'bg-emerald-500/20 text-emerald-200 font-medium'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            ประวัติการแจ้งซ่อมของฉัน
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm transition-colors ${
              activeTab === 'profile'
                ? 'bg-emerald-500/20 text-emerald-200 font-medium'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <UserIcon className="h-4 w-4" aria-hidden="true" />
            แก้ไขข้อมูลส่วนตัว
          </button>
        </div>

        {activeTab === 'history' ? (
          <div className="mt-6">
            {loadingTickets ? (
              <div className="itc-glass h-40 animate-pulse rounded-2xl" />
            ) : myTickets.length === 0 ? (
              <div className="itc-glass rounded-2xl p-10 text-center">
                <p className="text-sm text-zinc-400">
                  คุณยังไม่มีประวัติการแจ้งปัญหาที่เชื่อมกับบัญชีนี้
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('report')}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold itc-btn-neon"
                >
                  แจ้งปัญหารายการแรก
                </button>
              </div>
            ) : (
              <div className="itc-glass overflow-x-auto rounded-2xl">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-xs text-zinc-400">
                      <th className="px-5 py-3.5 font-medium">Ticket ID</th>
                      <th className="px-5 py-3.5 font-medium">ประเภทปัญหา</th>
                      <th className="px-5 py-3.5 font-medium">สถานที่</th>
                      <th className="px-5 py-3.5 font-medium">สถานะ</th>
                      <th className="px-5 py-3.5 font-medium">วันที่แจ้ง</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.07]">
                    {myTickets.map((t) => {
                      const st = TICKET_STATUS_META[t.status as TicketStatus];
                      return (
                        <tr
                          key={t.id}
                          className="transition-colors hover:bg-emerald-500/[0.04]"
                        >
                          <td className="px-5 py-3.5">
                            <button
                              type="button"
                              onClick={() => onQuickTrack(t.ticketCode)}
                              className="font-mono text-emerald-300 hover:underline"
                            >
                              {t.ticketCode}
                            </button>
                          </td>
                          <td className="px-5 py-3.5 text-white">{t.category}</td>
                          <td className="px-5 py-3.5 text-zinc-300">{t.location}</td>
                          <td className={`px-5 py-3.5 font-medium ${st?.colorClass ?? 'text-zinc-300'}`}>
                            {st?.label ?? t.status}
                          </td>
                          <td className="px-5 py-3.5 text-xs text-zinc-400 tabular-nums">
                            {formatThaiDateTime(t.createdAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <form
            onSubmit={handleUpdateProfile}
            className="itc-glass mt-6 max-w-xl space-y-5 rounded-2xl p-6"
          >
            {error && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-950/30 px-4 py-3 text-sm text-rose-200">
                {error}
              </div>
            )}
            {successMsg && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200">
                {successMsg}
              </div>
            )}
            <div>
              <label htmlFor="profile-name" className="mb-1.5 block text-sm text-zinc-300">
                ชื่อ-นามสกุล
              </label>
              <input
                id="profile-name"
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-xl px-4 py-2.5 text-sm itc-input"
              />
            </div>
            <div>
              <label htmlFor="profile-dept" className="mb-1.5 block text-sm text-zinc-300">
                แผนก / งาน / สาขา
              </label>
              <input
                id="profile-dept"
                type="text"
                value={editDept}
                onChange={(e) => setEditDept(e.target.value)}
                className="w-full rounded-xl px-4 py-2.5 text-sm itc-input"
              />
            </div>
            <div>
              <label htmlFor="profile-phone" className="mb-1.5 block text-sm text-zinc-300">
                เบอร์โทรศัพท์ติดต่อ
              </label>
              <input
                id="profile-phone"
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full rounded-xl px-4 py-2.5 text-sm itc-input"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold itc-btn-neon disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {busy ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลง'}
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="mb-5 inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-emerald-300"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        กลับหน้าแรก
      </button>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="itc-glass rounded-3xl p-7 sm:p-8"
      >
        <h1 className="font-[Kanit] text-2xl font-semibold text-white">
          {mode === 'login' ? 'เข้าสู่ระบบผู้ใช้งาน' : 'สมัครสมาชิกใหม่'}
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          เข้าสู่ระบบเพื่อดูประวัติการแจ้งซ่อมและติดตามสถานะได้สะดวก
        </p>

        {/* Segmented mode switcher */}
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-lg py-2 text-sm transition-colors ${
              mode === 'login'
                ? 'bg-emerald-500/20 text-emerald-200 font-medium'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            เข้าสู่ระบบ
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-lg py-2 text-sm transition-colors ${
              mode === 'register'
                ? 'bg-emerald-500/20 text-emerald-200 font-medium'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            สมัครสมาชิก
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-rose-500/35 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={handleGoogleSignIn}
          className="mt-5 flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:border-emerald-400/50 hover:bg-white/[0.1] disabled:opacity-60"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
            />
            <path
              fill="#34A853"
              d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
            />
            <path
              fill="#EA4335"
              d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
            />
          </svg>
          เข้าสู่ระบบด้วย Google Account
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-zinc-500">
          <span className="h-px flex-1 bg-white/10" />
          <span>หรือใช้อีเมลและรหัสผ่าน</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="auth-fullname" className="mb-1.5 block text-sm text-zinc-300">
                  ชื่อ-นามสกุล
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl px-4 py-2.5 text-sm itc-input"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-dept" className="mb-1.5 block text-sm text-zinc-300">
                    แผนก
                  </label>
                  <input
                    id="auth-dept"
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="เช่น ช่างไฟฟ้า"
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm itc-input"
                  />
                </div>
                <div>
                  <label htmlFor="auth-phone" className="mb-1.5 block text-sm text-zinc-300">
                    เบอร์โทร
                  </label>
                  <input
                    id="auth-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm itc-input"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1.5 block text-sm text-zinc-300">
              อีเมล
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@ptnicec.ac.th"
              className="w-full rounded-xl px-4 py-2.5 text-sm itc-input"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="mb-1.5 block text-sm text-zinc-300">
              รหัสผ่าน
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'register' ? 8 : 1}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'อย่างน้อย 8 ตัวอักษร' : '••••••••'}
              className="w-full rounded-xl px-4 py-2.5 text-sm itc-input"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="mt-2 min-h-[46px] w-full rounded-xl py-2.5 text-sm font-semibold itc-btn-neon disabled:opacity-60"
          >
            {busy
              ? 'กำลังดำเนินการ...'
              : mode === 'login'
                ? 'เข้าสู่ระบบ'
                : 'สร้างบัญชีผู้ใช้งาน'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-zinc-500">
          สำหรับเจ้าหน้าที่ผู้ดูแลระบบ{' '}
          <button
            type="button"
            onClick={() => onNavigate('admin-login')}
            className="text-emerald-300 hover:underline"
          >
            เข้าสู่ระบบผู้ดูแลที่นี่
          </button>
        </p>
      </motion.div>
    </div>
  );
}
