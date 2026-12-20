import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  LogIn,
  Search,
  Wrench,
} from 'lucide-react';
import type { Announcement, AppView, Profile, SummaryStats } from '../types/app';
import { formatThaiDateTime } from '../utils/itCareRules';

const HERO_IMG = '/src/assets/images/hero_it_care_1797761376643.jpg';
const BANNER_IMG = '/src/assets/images/campus_network_banner_1797761378716.jpg';
const TECH_SOMCHAI = '/src/assets/images/tech_avatar_somchai_1797761376510.jpg';
const TECH_NIRAN = '/src/assets/images/tech_avatar_niran_1797761376692.jpg';

interface HomeViewProps {
  stats: SummaryStats | null;
  announcements: Announcement[];
  loading: boolean;
  error: string | null;
  profile: Profile | null;
  onNavigate: (view: AppView) => void;
  onQuickTrack: (code: string) => void;
  onRetry: () => void;
}

const ANNOUNCEMENT_CATEGORY_LABEL: Record<string, string> = {
  general: 'ประชาสัมพันธ์',
  maintenance: 'บำรุงรักษา',
  urgent: 'ประกาศสำคัญ',
};

export function HomeView({
  stats,
  announcements,
  loading,
  error,
  profile,
  onNavigate,
  onQuickTrack,
  onRetry,
}: HomeViewProps) {
  const featuredAnnouncement = announcements[0] ?? null;
  const secondaryAnnouncements = announcements.slice(1, 5);

  return (
    <div className="space-y-14 pb-16">
      {/* Hero Split */}
      <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col justify-center lg:col-span-7"
          >
            <div className="mb-4 flex items-center gap-2 text-sm text-emerald-300/90">
              <span>วิทยาลัยการอาชีพปัตตานี</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="text-zinc-400">งานศูนย์คอมพิวเตอร์</span>
            </div>

            <h1 className="font-[Kanit] text-4xl font-semibold leading-[1.15] tracking-tight text-white sm:text-5xl lg:text-[3.35rem]">
              IT Care Ptnicec
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-300 sm:text-lg">
              ระบบแจ้งปัญหาและซ่อมบำรุงคอมพิวเตอร์ภายในวิทยาลัย แจ้งอาการได้ทันทีโดยไม่ต้องสมัครสมาชิก
              พร้อมติดตามสถานะงานซ่อมแบบโปร่งใสทุกขั้นตอน
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="mt-8 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => onNavigate('report')}
                className="col-span-2 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold whitespace-nowrap itc-btn-neon focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 sm:w-auto"
              >
                <Wrench className="h-4 w-4" aria-hidden="true" />
                แจ้งปัญหาการใช้งาน
              </button>

              <button
                type="button"
                onClick={() => onNavigate('track')}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/30 px-4 py-3 text-sm font-medium text-emerald-100 whitespace-nowrap transition-colors hover:border-emerald-400/50 hover:bg-emerald-900/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:px-5"
              >
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">ตรวจสอบสถานะ</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.03] px-4 py-3 text-sm font-medium text-zinc-200 whitespace-nowrap transition-colors hover:border-white/25 hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:px-5"
              >
                <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{profile ? 'บัญชีของฉัน' : 'เข้าสู่ระบบ'}</span>
              </button>
            </div>

            {/* Quick Ticket Check Shortcut */}
            <div className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-zinc-400">
              <span className="whitespace-nowrap">รหัสงานตัวอย่างสำหรับทดลองติดตาม:</span>
              <span className="inline-flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onQuickTrack('PTN-2026-0001')}
                  className="font-mono whitespace-nowrap text-emerald-300 underline decoration-emerald-500/40 underline-offset-4 transition-colors hover:text-emerald-200"
                >
                  PTN-2026-0001
                </button>
                <button
                  type="button"
                  onClick={() => onQuickTrack('PTN-2026-0002')}
                  className="font-mono whitespace-nowrap text-emerald-300 underline decoration-emerald-500/40 underline-offset-4 transition-colors hover:text-emerald-200"
                >
                  PTN-2026-0002
                </button>
              </span>
            </div>
          </motion.div>

          {/* Hero Visual Frame */}
          <motion.div
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1], delay: 0.05 }}
            className="lg:col-span-5"
          >
            <div className="relative h-64 overflow-hidden rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-950 via-[#081510] to-black shadow-[0_0_50px_-15px_rgba(16,185,129,0.28)] sm:h-80 lg:h-full lg:min-h-[360px]">
              <img
                src={HERO_IMG}
                alt="ห้องปฏิบัติการคอมพิวเตอร์วิทยาลัยการอาชีพปัตตานี"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center opacity-90"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#050b09]/92 via-[#050b09]/25 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                <p className="text-xs text-emerald-300/90">ขั้นตอนการแจ้งซ่อม</p>
                <p className="mt-1 font-[Kanit] text-lg font-medium text-white">
                  3 ขั้นตอนง่าย ๆ รู้ผลทันทีผ่านหมายเลข Ticket
                </p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Full-width KPI Strip directly beneath hero split */}
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {error ? (
            <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-500/25 bg-rose-950/20 p-5 text-sm text-rose-200">
              <span>{error}</span>
              <button
                type="button"
                onClick={onRetry}
                className="rounded-lg border border-rose-400/30 px-4 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-500/15"
              >
                ลองโหลดอีกครั้ง
              </button>
            </div>
          ) : (
            <>
              <div className="itc-glass itc-glass-hover rounded-2xl p-6">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-zinc-400">รายการแจ้งซ่อมทั้งหมด</span>
                  <ClipboardList className="h-5 w-5 text-emerald-400/80" aria-hidden="true" />
                </div>
                <div className="mt-3 font-mono text-4xl font-semibold tracking-tight text-white tabular-nums">
                  {loading ? '—' : (stats?.total ?? 0).toLocaleString('th-TH')}
                </div>
                <p className="mt-2 text-xs text-zinc-400">บันทึกจริงในฐานข้อมูลวิทยาลัย</p>
              </div>

              <div className="itc-glass itc-glass-hover rounded-2xl p-6">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-zinc-400">กำลังดำเนินการ</span>
                  <Wrench className="h-5 w-5 text-amber-300/85" aria-hidden="true" />
                </div>
                <div className="mt-3 font-mono text-4xl font-semibold tracking-tight text-emerald-300 tabular-nums">
                  {loading ? '—' : (stats?.active ?? 0).toLocaleString('th-TH')}
                </div>
                <p className="mt-2 text-xs text-zinc-400 tabular-nums">
                  รอรับเรื่อง {stats?.pending ?? 0} · กำลังซ่อม {(stats?.accepted ?? 0) + (stats?.inProgress ?? 0)} · รออะไหล่ {stats?.waitingParts ?? 0}
                </p>
              </div>

              <div className="itc-glass itc-glass-hover rounded-2xl p-6">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-zinc-400">ซ่อมเสร็จแล้ว</span>
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
                </div>
                <div className="mt-3 font-mono text-4xl font-semibold tracking-tight text-white tabular-nums">
                  {loading ? '—' : (stats?.completed ?? 0).toLocaleString('th-TH')}
                </div>
                <p className="mt-2 text-xs text-zinc-400">ส่งมอบอุปกรณ์พร้อมใช้งานเรียบร้อย</p>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Announcements Section */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-emerald-500/15 pb-4">
          <div>
            <h2 className="font-[Kanit] text-2xl font-semibold text-white sm:text-3xl">
              ข่าวประชาสัมพันธ์จากผู้ดูแลระบบ
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              แจ้งกำหนดการบำรุงรักษาเครือข่ายและการอัปเดตบริการด้านไอที
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-300 transition-colors hover:text-emerald-200 whitespace-nowrap"
          >
            แจ้งปัญหาใหม่
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="h-72 animate-pulse rounded-2xl bg-emerald-950/30 lg:col-span-7" />
            <div className="space-y-4 lg:col-span-5">
              <div className="h-32 animate-pulse rounded-2xl bg-emerald-950/30" />
              <div className="h-32 animate-pulse rounded-2xl bg-emerald-950/30" />
            </div>
          </div>
        ) : announcements.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.02] p-10 text-center text-sm text-zinc-400">
            ยังไม่มีข่าวประชาสัมพันธ์ในขณะนี้
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {featuredAnnouncement && (
              <article className="itc-glass itc-glass-hover flex flex-col overflow-hidden rounded-2xl lg:col-span-7">
                <div className="relative h-52 w-full overflow-hidden bg-gradient-to-br from-emerald-950 to-black sm:h-60">
                  <img
                    src={featuredAnnouncement.imageUrl || BANNER_IMG}
                    alt={featuredAnnouncement.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#06110d] via-transparent to-transparent"
                  />
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <span className="text-emerald-300">
                      {ANNOUNCEMENT_CATEGORY_LABEL[featuredAnnouncement.category] ?? 'ประชาสัมพันธ์'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatThaiDateTime(featuredAnnouncement.createdAt)}
                    </span>
                  </div>
                  <h3 className="mt-2.5 font-[Kanit] text-xl font-medium text-white">
                    {featuredAnnouncement.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-zinc-300">
                    {featuredAnnouncement.content}
                  </p>
                </div>
              </article>
            )}

            <div className="flex flex-col gap-4 lg:col-span-5">
              {secondaryAnnouncements.map((item) => (
                <article
                  key={item.id}
                  className="itc-glass itc-glass-hover flex flex-1 flex-col justify-between rounded-2xl p-5"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-zinc-400">
                      <span
                        className={
                          item.category === 'urgent'
                            ? 'text-amber-300'
                            : item.category === 'maintenance'
                              ? 'text-sky-300'
                              : 'text-emerald-300'
                        }
                      >
                        {ANNOUNCEMENT_CATEGORY_LABEL[item.category] ?? 'ประชาสัมพันธ์'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatThaiDateTime(item.createdAt)}</span>
                    </div>
                    <h3 className="mt-2 font-[Kanit] text-base font-medium text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-zinc-400">
                      {item.content}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Support Team & Process Strip */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 border-t border-emerald-500/15 pt-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="font-[Kanit] text-2xl font-semibold text-white">
              ทีมเจ้าหน้าที่ศูนย์คอมพิวเตอร์
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              ดูแลซ่อมบำรุงอุปกรณ์คอมพิวเตอร์ ห้องปฏิบัติการ เครื่องพิมพ์ และระบบเครือข่ายภายในวิทยาลัย
              พร้อมบันทึกประวัติการดำเนินงานทุกขั้นตอน
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            <div className="itc-glass flex items-center gap-4 rounded-2xl p-4">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-emerald-500/20 bg-emerald-950">
                <img
                  src={TECH_SOMCHAI}
                  alt="นายสมชาย รักงาน ช่างคอมพิวเตอร์"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="truncate font-[Kanit] text-base font-medium text-white">
                  นายสมชาย รักงาน
                </p>
                <p className="truncate text-xs text-zinc-400">
                  ฮาร์ดแวร์คอมพิวเตอร์และเครื่องพิมพ์
                </p>
              </div>
            </div>

            <div className="itc-glass flex items-center gap-4 rounded-2xl p-4">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-emerald-500/20 bg-emerald-950">
                <img
                  src={TECH_NIRAN}
                  alt="นางสาวนิรันดร์ สายเครือข่าย วิศวกรเครือข่าย"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="truncate font-[Kanit] text-base font-medium text-white">
                  นางสาวนิรันดร์ สายเครือข่าย
                </p>
                <p className="truncate text-xs text-zinc-400">
                  ระบบเครือข่าย Wi-Fi และซอฟต์แวร์
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
