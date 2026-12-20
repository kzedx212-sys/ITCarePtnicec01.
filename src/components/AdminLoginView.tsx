import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, KeyRound, ShieldCheck } from 'lucide-react';
import type { AppView, Profile } from '../types/app';
import { apiFetch, setMemorySessionToken } from '../lib/api';
import { signInWithGoogle } from '../lib/firebase';

interface AdminLoginViewProps {
  profile: Profile | null;
  onAuthChange: (profile: Profile) => void;
  onNavigate: (view: AppView) => void;
}

export function AdminLoginView({
  profile,
  onAuthChange,
  onNavigate,
}: AdminLoginViewProps) {
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [passcode, setPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.role === 'admin') {
      onNavigate('admin');
      return;
    }
    apiFetch<{ needsSetup: boolean }>('/api/auth/admin/status')
      .then((res) => setNeedsSetup(res.needsSetup))
      .catch(() => setNeedsSetup(false));
  }, [profile, onNavigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const endpoint = needsSetup
        ? '/api/auth/admin/setup'
        : '/api/auth/admin/login';
      const body = needsSetup
        ? { email, fullName, passcode }
        : { email, passcode };

      const res = await apiFetch<{ token: string; profile: Profile }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });

      setMemorySessionToken(res.token);
      onAuthChange(res.profile);
      onNavigate('admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบผู้ดูแลได้');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleAdminSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      setMemorySessionToken(null);
      await signInWithGoogle();
      const res = await apiFetch<{ profile: Profile }>('/api/auth/me', {
        requireAuth: true,
      });
      if (res.profile.role !== 'admin') {
        throw new Error(
          'บัญชี Google นี้ไม่มีสิทธิ์ผู้ดูแลระบบ (Admin) กรุณาให้ผู้ดูแลระบบกำหนดสิทธิ์ในฐานข้อมูลก่อน',
        );
      }
      onAuthChange(res.profile);
      onNavigate('admin');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถยืนยันสิทธิ์ผู้ดูแลด้วย Google ได้',
      );
    } finally {
      setBusy(false);
    }
  };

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
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </div>

        <h1 className="font-[Kanit] text-2xl font-semibold text-white">
          {needsSetup
            ? 'ตั้งค่าผู้ดูแลระบบครั้งแรก'
            : 'เข้าสู่ระบบผู้ดูแลระบบ (Admin)'}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
          {needsSetup
            ? 'ยังไม่มีรหัสผ่านผู้ดูแลระบบถูกตั้งค่าไว้ กรุณากำหนดบัญชีและรหัสผ่านผู้ดูแลคนแรก (ทำได้เพียงครั้งเดียวและล็อกทันทีหลังบันทึก)'
            : 'หน้าลงชื่อเข้าใช้สำหรับเจ้าหน้าที่ศูนย์คอมพิวเตอร์ที่ได้รับสิทธิ์ Admin เท่านั้น'}
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-rose-500/35 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {needsSetup && (
            <div>
              <label htmlFor="admin-fullname" className="mb-1.5 block text-sm text-zinc-300">
                ชื่อ-นามสกุลผู้ดูแลระบบ
              </label>
              <input
                id="admin-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="เช่น หัวหน้างานศูนย์คอมพิวเตอร์"
                className="w-full rounded-xl px-4 py-2.5 text-sm itc-input"
              />
            </div>
          )}

          <div>
            <label htmlFor="admin-email" className="mb-1.5 block text-sm text-zinc-300">
              อีเมลผู้ดูแลระบบ
            </label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@ptnicec.ac.th"
              className="w-full rounded-xl px-4 py-2.5 text-sm itc-input"
            />
          </div>

          <div>
            <label htmlFor="admin-passcode" className="mb-1.5 block text-sm text-zinc-300">
              {needsSetup ? 'กำหนดรหัสผ่านผู้ดูแล (อย่างน้อย 8 ตัวอักษร)' : 'รหัสผ่านผู้ดูแล'}
            </label>
            <input
              id="admin-passcode"
              type="password"
              required
              minLength={needsSetup ? 8 : 1}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl px-4 py-2.5 text-sm itc-input"
            />
          </div>

          <button
            type="submit"
            disabled={busy || needsSetup === null}
            className="mt-2 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold itc-btn-neon disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            {busy
              ? 'กำลังตรวจสอบสิทธิ์...'
              : needsSetup
                ? 'บันทึกและเข้าสู่แดชบอร์ด'
                : 'เข้าสู่ระบบผู้ดูแล'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-zinc-500">
          <span className="h-px flex-1 bg-white/10" />
          <span>หรือใช้บัญชี Google ที่มีสิทธิ์ Admin</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleGoogleAdminSignIn}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:border-emerald-400/50 hover:bg-white/[0.09] disabled:opacity-60"
        >
          ยืนยันสิทธิ์ด้วย Google Account
        </button>
      </motion.div>
    </div>
  );
}
