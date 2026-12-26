import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AnimatePresence, motion } from 'framer-motion';
import type { Announcement, AppView, Profile, SummaryStats } from './types/app';
import { apiFetch, getMemorySessionToken, setMemorySessionToken } from './lib/api';
import { auth, logOutFirebase } from './lib/firebase';
import { Navbar } from './components/Navbar';
import { HomeView } from './components/HomeView';
import { ReportWizard } from './components/ReportWizard';
import { TrackView } from './components/TrackView';
import { AuthView } from './components/AuthView';
import { AdminLoginView } from './components/AdminLoginView';
import { AdminDashboard } from './components/AdminDashboard';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [trackCode, setTrackCode] = useState('');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [stats, setStats] = useState<SummaryStats | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const data = await apiFetch<{
        stats: SummaryStats;
        announcements: Announcement[];
      }>('/api/summary');
      setStats(data.stats);
      setAnnouncements(data.announcements);
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อฐานข้อมูลได้ในขณะนี้',
      );
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

 // Restore Firebase Google session automatically
useEffect(() => {
  const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
    if (fbUser && !getMemorySessionToken()) {
      try {
        await fbUser.getIdToken(true);

        const res = await apiFetch<{ profile: Profile }>(
          '/api/auth/me',
          { requireAuth: true }
        );

        setProfile(res.profile);
        setActiveView('home');

      } catch (error) {
        console.error('Google Login Error:', error);
      }
    }
  });

  return () => unsubscribe();
}, []);

  const handleNavigate = useCallback((view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleQuickTrack = useCallback((code: string) => {
    setTrackCode(code);
    setActiveView('track');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleLogout = useCallback(async () => {
    const memToken = getMemorySessionToken();
    try {
      if (memToken) {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore logout error
    }
    setMemorySessionToken(null);
    try {
      await logOutFirebase();
    } catch {
      // ignore if not signed into firebase
    }
    setProfile(null);
    setActiveView('home');
  }, []);

  return (
    <div className="itc-bg relative flex min-h-screen flex-col text-zinc-100">
      <div aria-hidden="true" className="itc-grid-overlay pointer-events-none fixed inset-0 opacity-40" />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Navbar activeView={activeView} onNavigate={handleNavigate} profile={profile} />

        <main className="flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeView === 'home' && (
                <HomeView
                  stats={stats}
                  announcements={announcements}
                  loading={summaryLoading}
                  error={summaryError}
                  profile={profile}
                  onNavigate={handleNavigate}
                  onQuickTrack={handleQuickTrack}
                  onRetry={loadSummary}
                />
              )}

              {activeView === 'report' && (
                <ReportWizard
                  profile={profile}
                  onSuccess={() => {
                    void loadSummary();
                  }}
                  onNavigate={handleNavigate}
                  onQuickTrack={handleQuickTrack}
                />
              )}

              {activeView === 'track' && (
                <TrackView initialCode={trackCode} onNavigate={handleNavigate} />
              )}

              {activeView === 'auth' && (
                <AuthView
                  profile={profile}
                  onAuthChange={setProfile}
                  onNavigate={handleNavigate}
                  onQuickTrack={handleQuickTrack}
                  onLogout={handleLogout}
                />
              )}

              {activeView === 'admin-login' && (
                <AdminLoginView
                  profile={profile}
                  onAuthChange={setProfile}
                  onNavigate={handleNavigate}
                />
              )}

              {activeView === 'admin' && profile?.role === 'admin' && (
                <AdminDashboard
                  profile={profile}
                  onNavigate={handleNavigate}
                  onLogout={handleLogout}
                  onDataMutated={() => {
                    void loadSummary();
                  }}
                />
              )}

              {activeView === 'admin' && profile?.role !== 'admin' && (
                <AdminLoginView
                  profile={profile}
                  onAuthChange={setProfile}
                  onNavigate={handleNavigate}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        <footer className="mt-auto border-t border-emerald-500/15 bg-[#040907]/80">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-6 text-xs text-zinc-400 sm:flex-row sm:items-center sm:px-6 lg:px-8">
            <p>© 2026 IT Care Ptnicec · วิทยาลัยการอาชีพปัตตานี</p>
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => handleNavigate('report')}
                className="transition-colors hover:text-emerald-300"
              >
                แจ้งปัญหาการใช้งาน
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('track')}
                className="transition-colors hover:text-emerald-300"
              >
                ตรวจสอบสถานะ
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('admin-login')}
                className="transition-colors hover:text-emerald-300"
              >
                เข้าสู่ระบบผู้ดูแล
              </button>
              <a
                href="/api/handover/schema.sql"
                download="it-care-ptnicec-supabase-schema.sql"
                className="transition-colors hover:text-emerald-300"
              >
                ดาวน์โหลด SQL Schema
              </a>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
