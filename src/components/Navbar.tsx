import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppView, Profile } from '../types/app';
import { BrandMark } from './BrandMark';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  profile: Profile | null;
}

export function Navbar({ activeView, onNavigate, profile }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (view: AppView) => {
    setMobileOpen(false);
    onNavigate(view);
  };

  const navItems: Array<{ label: string; view: AppView }> = [
    { label: 'หน้าแรก', view: 'home' },
    { label: 'ติดตามสถานะ', view: 'track' },
    { label: profile ? 'บัญชีของฉัน' : 'เข้าสู่ระบบ', view: 'auth' },
    {
      label: profile?.role === 'admin' ? 'แดชบอร์ดผู้ดูแล' : 'ผู้ดูแลระบบ',
      view: profile?.role === 'admin' ? 'admin' : 'admin-login',
    },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-emerald-500/15 bg-[#050b09]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand wordmark (single line) */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-left text-lg font-semibold tracking-tight text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-md"
        >
          <BrandMark size={28} />
          <span className="font-[Kanit]">IT Care Ptnicec</span>
        </button>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav
          aria-label="เมนูหลัก"
          className="hidden md:flex items-center gap-7 text-sm font-normal text-zinc-300"
        >
          {navItems.map((item) => {
            const isActive =
              activeView === item.view ||
              (item.view === 'admin-login' && activeView === 'admin');
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => handleNav(item.view)}
                className={`relative whitespace-nowrap shrink-0 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-sm ${
                  isActive
                    ? 'text-emerald-300 font-medium'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[18px] h-[2px] rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.75)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => handleNav('report')}
            className="hidden sm:inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 itc-btn-neon focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            แจ้งปัญหาการใช้งาน
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'ปิดเมนูนำทาง' : 'เปิดเมนูนำทาง'}
            aria-expanded={mobileOpen}
            className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-950/30 text-zinc-200 hover:border-emerald-400/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu drawer */}
      {mobileOpen && (
        <div className="border-t border-emerald-500/15 bg-[#060d0a]/95 px-4 py-4 md:hidden backdrop-blur-xl">
          <nav aria-label="เมนูมือถือ" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const isActive = activeView === item.view;
              return (
                <button
                  key={item.view}
                  type="button"
                  onClick={() => handleNav(item.view)}
                  className={`flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm transition-colors ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-300 font-medium'
                      : 'text-zinc-200 hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleNav('report')}
              className="mt-2 flex min-h-[44px] items-center justify-center rounded-lg px-4 text-sm font-medium itc-btn-neon"
            >
              แจ้งปัญหาการใช้งาน
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
