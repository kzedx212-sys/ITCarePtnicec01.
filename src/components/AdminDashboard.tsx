import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Area,
  AreaChart,
} from 'recharts';
import {
  Database,
  Download,
  FileSpreadsheet,
  LogOut,
  Megaphone,
  Plus,
  Search,
  Trash2,
  Users,
  Wrench,
  X,
  BarChart3,
  ClipboardList,
} from 'lucide-react';
import type {
  AdminDashboardResponse,
  Announcement,
  AppView,
  Profile,
  PublicTicketDetail,
  Technician,
} from '../types/app';
import { apiFetch, downloadAuthenticatedFile } from '../lib/api';
import {
  formatThaiDateTime,
  STATUS_OPTIONS,
  TICKET_STATUS_META,
  URGENCY_META,
  URGENCY_OPTIONS,
  type TicketStatus,
  type TicketUrgency,
} from '../utils/itCareRules';

interface AdminDashboardProps {
  profile: Profile;
  onNavigate: (view: AppView) => void;
  onLogout: () => Promise<void>;
  onDataMutated: () => void;
}

type AdminTab = 'overview' | 'tickets' | 'technicians' | 'announcements' | 'users' | 'handover';

export function AdminDashboard({
  profile,
  onNavigate,
  onLogout,
  onDataMutated,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [urgencyFilter, setUrgencyFilter] = useState('all');

  // Ticket detail modal
  const [selectedTicket, setSelectedTicket] = useState<PublicTicketDetail | null>(null);
  const [editStatus, setEditStatus] = useState<TicketStatus>('pending');
  const [editTechId, setEditTechId] = useState<string>('');
  const [editNote, setEditNote] = useState('');
  const [savingTicket, setSavingTicket] = useState(false);

  // Technicians tab
  const [techName, setTechName] = useState('');
  const [techSpecialty, setTechSpecialty] = useState('');
  const [techPhone, setTechPhone] = useState('');
  const [techEmail, setTechEmail] = useState('');

  // Announcements tab
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annCategory, setAnnCategory] = useState<'general' | 'maintenance' | 'urgent'>('general');

  // Users tab
  const [users, setUsers] = useState<Profile[]>([]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (urgencyFilter !== 'all') params.set('urgency', urgencyFilter);
      const data = await apiFetch<AdminDashboardResponse>(
        `/api/admin/dashboard?${params.toString()}`,
        { requireAuth: true },
      );
      setDashboard(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลแดชบอร์ดได้');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, urgencyFilter]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (tab === 'announcements') {
      apiFetch<{ announcements: Announcement[] }>('/api/admin/announcements', { requireAuth: true })
        .then((res) => setAnnouncements(res.announcements))
        .catch(() => {});
    } else if (tab === 'users') {
      apiFetch<{ users: Profile[] }>('/api/admin/users', { requireAuth: true })
        .then((res) => setUsers(res.users))
        .catch(() => {});
    }
  }, [tab]);

  const openTicketModal = async (ticketCode: string) => {
    try {
      const res = await apiFetch<{ ticket: PublicTicketDetail }>(
        `/api/admin/tickets/${encodeURIComponent(ticketCode)}`,
        { requireAuth: true },
      );
      setSelectedTicket(res.ticket);
      setEditStatus(res.ticket.status as TicketStatus);
      const matchingTech = dashboard?.technicians.find(
        (t) => t.name === res.ticket.technician?.name,
      );
      setEditTechId(matchingTech ? String(matchingTech.id) : '');
      setEditNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถเปิดรายละเอียดงานได้');
    }
  };

  const handleSaveTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setSavingTicket(true);
    try {
      await apiFetch(`/api/admin/tickets/${selectedTicket.id}`, {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({
          status: editStatus,
          assignedTechnicianId: editTechId ? Number(editTechId) : null,
          note: editNote,
        }),
      });
      showNotice(`อัปเดตงาน ${selectedTicket.ticketCode} เรียบร้อยแล้ว`);
      setSelectedTicket(null);
      await loadDashboard();
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกการเปลี่ยนแปลงได้');
    } finally {
      setSavingTicket(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      await downloadAuthenticatedFile(
        '/api/admin/export.csv',
        `it-care-ptnicec-${new Date().toISOString().slice(0, 10)}.csv`,
      );
      showNotice('ส่งออกไฟล์ CSV เรียบร้อยแล้ว (เปิดด้วย Microsoft Excel ได้ทันที)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถส่งออกไฟล์ CSV ได้');
    }
  };

  const handleAddTech = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch<{ technician: Technician }>('/api/admin/technicians', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          name: techName,
          specialty: techSpecialty,
          phone: techPhone,
          email: techEmail,
        }),
      });
      setTechName('');
      setTechSpecialty('');
      setTechPhone('');
      setTechEmail('');
      showNotice('เพิ่มข้อมูลช่างเรียบร้อยแล้ว');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถเพิ่มช่างได้');
    }
  };

  const handleDeleteTech = async (id: number) => {
    try {
      await apiFetch(`/api/admin/technicians/${id}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      showNotice('ลบข้อมูลช่างเรียบร้อยแล้ว');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถลบข้อมูลช่างได้');
    }
  };

  const handleAddAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ announcement: Announcement }>('/api/admin/announcements', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          title: annTitle,
          content: annContent,
          category: annCategory,
          isPublished: true,
        }),
      });
      setAnnouncements((prev) => [res.announcement, ...prev]);
      setAnnTitle('');
      setAnnContent('');
      showNotice('เผยแพร่ข่าวประชาสัมพันธ์เรียบร้อยแล้ว');
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถเพิ่มข่าวได้');
    }
  };

  const handleDeleteAnnouncement = async (id: number) => {
    try {
      await apiFetch(`/api/admin/announcements/${id}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      showNotice('ลบข่าวประชาสัมพันธ์เรียบร้อยแล้ว');
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถลบข่าวได้');
    }
  };

  const handleToggleRole = async (userId: number, currentRole: string) => {
    const nextRole = currentRole === 'admin' ? 'user' : 'admin';
    try {
      await apiFetch(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({ role: nextRole }),
      });
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: nextRole } : u)),
      );
      showNotice(`อัปเดตสิทธิ์ผู้ใช้งานเป็น ${nextRole} เรียบร้อยแล้ว`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนสิทธิ์ได้');
    }
  };

  const summary = dashboard?.summary;

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'overview', label: 'ภาพรวมและสถิติ', icon: BarChart3 },
    { id: 'tickets', label: 'จัดการงานซ่อม', icon: ClipboardList },
    { id: 'technicians', label: 'ช่างผู้รับผิดชอบ', icon: Wrench },
    { id: 'announcements', label: 'ข่าวประชาสัมพันธ์', icon: Megaphone },
    { id: 'users', label: 'ผู้ใช้งานและสิทธิ์', icon: Users },
    { id: 'handover', label: 'โอนสิทธิ์และ SQL', icon: Database },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-emerald-500/15 pb-5">
        <div>
          <p className="text-xs text-emerald-300">Admin Dashboard · {profile.email}</p>
          <h1 className="mt-1 font-[Kanit] text-3xl font-semibold text-white">
            ระบบจัดการงานซ่อม IT Care Ptnicec
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/35 px-4 py-2 text-sm font-medium text-emerald-200 hover:bg-emerald-900/40"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            ส่งออก CSV / Excel
          </button>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex min-h-[40px] items-center rounded-xl border border-white/15 px-4 py-2 text-sm text-zinc-200 hover:bg-white/5"
          >
            ดูหน้าแรก
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 px-4 py-2 text-sm text-zinc-300 hover:bg-white/5"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            ออกจากระบบ
          </button>
        </div>
      </div>

      {/* Notices */}
      {notice && (
        <div className="mt-4 rounded-xl border border-emerald-500/35 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between rounded-xl border border-rose-500/35 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="ปิดข้อความแจ้งเตือน"
            className="text-rose-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Horizontal Scrollable Tabs */}
      <div className="mt-6 flex items-center gap-1 overflow-x-auto rounded-xl border border-white/10 bg-black/40 p-1">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm whitespace-nowrap transition-colors ${
                active
                  ? 'bg-emerald-500/20 text-emerald-200 font-medium'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* KPI Strip */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="itc-glass rounded-2xl p-4">
          <p className="text-xs text-zinc-400">งานทั้งหมด</p>
          <p className="mt-1.5 font-mono text-3xl font-semibold text-white tabular-nums">
            {summary?.total ?? '—'}
          </p>
        </div>
        <div className="itc-glass rounded-2xl p-4">
          <p className="text-xs text-zinc-400">งานแจ้งใหม่</p>
          <p className="mt-1.5 font-mono text-3xl font-semibold text-amber-300 tabular-nums">
            {summary?.pending ?? '—'}
          </p>
        </div>
        <div className="itc-glass rounded-2xl p-4">
          <p className="text-xs text-zinc-400">กำลังซ่อม</p>
          <p className="mt-1.5 font-mono text-3xl font-semibold text-emerald-300 tabular-nums">
            {(summary?.accepted ?? 0) + (summary?.inProgress ?? 0)}
          </p>
        </div>
        <div className="itc-glass rounded-2xl p-4">
          <p className="text-xs text-zinc-400">รออะไหล่</p>
          <p className="mt-1.5 font-mono text-3xl font-semibold text-orange-300 tabular-nums">
            {summary?.waitingParts ?? '—'}
          </p>
        </div>
        <div className="itc-glass col-span-2 rounded-2xl p-4 sm:col-span-1">
          <p className="text-xs text-zinc-400">ซ่อมเสร็จแล้ว</p>
          <p className="mt-1.5 font-mono text-3xl font-semibold text-emerald-400 tabular-nums">
            {summary?.completed ?? '—'}
          </p>
        </div>
      </div>

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="itc-glass rounded-2xl p-6">
              <h2 className="font-[Kanit] text-lg font-medium text-white">
                แนวโน้มการแจ้งปัญหา 7 วันล่าสุด
              </h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dashboard?.dailyTrend ?? []}>
                    <defs>
                      <linearGradient id="itcArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="date" stroke="#a1a1aa" fontSize={12} />
                    <YAxis allowDecimals={false} stroke="#a1a1aa" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#07120e',
                        border: '1px solid rgba(16,185,129,0.35)',
                        borderRadius: '10px',
                        color: '#f4f4f5',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="total"
                      name="จำนวนแจ้งซ่อม"
                      stroke="#34d399"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#itcArea)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="itc-glass rounded-2xl p-6">
              <h2 className="font-[Kanit] text-lg font-medium text-white">
                สถิติจำแนกตามประเภทปัญหา
              </h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dashboard?.categoryStats ?? []}
                    layout="vertical"
                    margin={{ left: 16, right: 16 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis type="number" allowDecimals={false} stroke="#a1a1aa" fontSize={12} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={135}
                      stroke="#d4d4d8"
                      fontSize={11}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#07120e',
                        border: '1px solid rgba(16,185,129,0.35)',
                        borderRadius: '10px',
                        color: '#f4f4f5',
                      }}
                    />
                    <Bar dataKey="value" name="รายการ" fill="#10b981" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="itc-glass overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <h2 className="font-[Kanit] text-lg font-medium text-white">
                รายการแจ้งซ่อมล่าสุด
              </h2>
              <button
                type="button"
                onClick={() => setTab('tickets')}
                className="text-sm text-emerald-300 hover:underline"
              >
                จัดการทั้งหมด
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs text-zinc-400">
                    <th className="px-6 py-3 font-medium">Ticket ID</th>
                    <th className="px-6 py-3 font-medium">ประเภทปัญหา</th>
                    <th className="px-6 py-3 font-medium">สถานที่</th>
                    <th className="px-6 py-3 font-medium">สถานะ</th>
                    <th className="px-6 py-3 font-medium">ช่าง</th>
                    <th className="px-6 py-3 font-medium text-right">การจัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {(dashboard?.tickets ?? []).slice(0, 6).map((t) => {
                    const st = TICKET_STATUS_META[t.status as TicketStatus];
                    return (
                      <tr key={t.id} className="hover:bg-emerald-500/[0.04]">
                        <td className="px-6 py-3 font-mono text-emerald-300">{t.ticketCode}</td>
                        <td className="px-6 py-3 text-white">{t.category}</td>
                        <td className="px-6 py-3 text-zinc-300">{t.location}</td>
                        <td className={`px-6 py-3 font-medium ${st?.colorClass ?? 'text-zinc-300'}`}>
                          {st?.label ?? t.status}
                        </td>
                        <td className="px-6 py-3 text-zinc-400">
                          {t.technicianName || 'ยังไม่มอบหมาย'}
                        </td>
                        <td className="px-6 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openTicketModal(t.ticketCode)}
                            className="text-xs font-medium text-emerald-300 hover:underline"
                          >
                            เปิดดู / อัปเดต
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: TICKETS MANAGEMENT */}
      {tab === 'tickets' && (
        <div className="mt-6 space-y-4">
          <div className="itc-glass grid grid-cols-1 gap-3 rounded-2xl p-4 sm:grid-cols-12">
            <div className="relative sm:col-span-6">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
              <label htmlFor="admin-search" className="sr-only">
                ค้นหารายการซ่อม
              </label>
              <input
                id="admin-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาหมายเลขงาน, สถานที่, ครุภัณฑ์ หรืออาการเสีย..."
                className="w-full rounded-xl py-2.5 pl-10 pr-4 text-sm itc-input"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="admin-status-filter" className="sr-only">
                กรองตามสถานะ
              </label>
              <select
                id="admin-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-xl px-3 py-2.5 text-sm itc-input"
              >
                <option value="all">ทุกสถานะ</option>
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {TICKET_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="admin-urgency-filter" className="sr-only">
                กรองตามความเร่งด่วน
              </label>
              <select
                id="admin-urgency-filter"
                value={urgencyFilter}
                onChange={(e) => setUrgencyFilter(e.target.value)}
                className="w-full rounded-xl px-3 py-2.5 text-sm itc-input"
              >
                <option value="all">ทุกระดับความเร่งด่วน</option>
                {URGENCY_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {URGENCY_META[u].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="itc-glass overflow-x-auto rounded-2xl">
            {loading ? (
              <div className="p-10 text-center text-sm text-zinc-400">กำลังโหลดข้อมูล...</div>
            ) : (dashboard?.tickets ?? []).length === 0 ? (
              <div className="p-10 text-center text-sm text-zinc-400">
                ไม่พบรายการแจ้งซ่อมที่ตรงกับเงื่อนไขการค้นหา
              </div>
            ) : (
              <table className="w-full min-w-[880px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs text-zinc-400">
                    <th className="px-5 py-3.5 font-medium">Ticket ID</th>
                    <th className="px-5 py-3.5 font-medium">ประเภทปัญหา</th>
                    <th className="px-5 py-3.5 font-medium">ผู้แจ้ง</th>
                    <th className="px-5 py-3.5 font-medium">ความเร่งด่วน</th>
                    <th className="px-5 py-3.5 font-medium">สถานะ</th>
                    <th className="px-5 py-3.5 font-medium">ช่างผู้รับผิดชอบ</th>
                    <th className="px-5 py-3.5 font-medium">วันที่แจ้ง</th>
                    <th className="px-5 py-3.5 font-medium text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {(dashboard?.tickets ?? []).map((t) => {
                    const st = TICKET_STATUS_META[t.status as TicketStatus];
                    const ur = URGENCY_META[t.urgency as TicketUrgency];
                    return (
                      <tr key={t.id} className="hover:bg-emerald-500/[0.04]">
                        <td className="px-5 py-3.5 font-mono text-emerald-300">
                          {t.ticketCode}
                        </td>
                        <td className="px-5 py-3.5 text-white">
                          <div>{t.category}</div>
                          <div className="text-xs text-zinc-400">{t.location}</div>
                        </td>
                        <td className="px-5 py-3.5 text-zinc-300">{t.reporterDisplay}</td>
                        <td className={`px-5 py-3.5 ${ur?.colorClass ?? 'text-zinc-300'}`}>
                          {ur?.label ?? t.urgency}
                        </td>
                        <td className={`px-5 py-3.5 font-medium ${st?.colorClass ?? 'text-zinc-300'}`}>
                          {st?.label ?? t.status}
                        </td>
                        <td className="px-5 py-3.5 text-zinc-300">
                          {t.technicianName || 'ยังไม่มอบหมาย'}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-zinc-400 tabular-nums">
                          {formatThaiDateTime(t.createdAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => openTicketModal(t.ticketCode)}
                            className="rounded-lg border border-emerald-500/30 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/15"
                          >
                            จัดการ
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB: TECHNICIANS */}
      {tab === 'technicians' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleAddTech}
            className="itc-glass space-y-4 rounded-2xl p-6 lg:col-span-4"
          >
            <h2 className="font-[Kanit] text-lg font-medium text-white">เพิ่มช่างผู้รับผิดชอบ</h2>
            <div>
              <label htmlFor="tech-name" className="mb-1 block text-xs text-zinc-300">
                ชื่อ-นามสกุล
              </label>
              <input
                id="tech-name"
                type="text"
                required
                value={techName}
                onChange={(e) => setTechName(e.target.value)}
                className="w-full rounded-xl px-3.5 py-2 text-sm itc-input"
              />
            </div>
            <div>
              <label htmlFor="tech-spec" className="mb-1 block text-xs text-zinc-300">
                ความเชี่ยวชาญ
              </label>
              <input
                id="tech-spec"
                type="text"
                required
                value={techSpecialty}
                onChange={(e) => setTechSpecialty(e.target.value)}
                placeholder="เช่น ซ่อมเมนบอร์ดและเครือข่าย"
                className="w-full rounded-xl px-3.5 py-2 text-sm itc-input"
              />
            </div>
            <div>
              <label htmlFor="tech-phone" className="mb-1 block text-xs text-zinc-300">
                เบอร์โทร
              </label>
              <input
                id="tech-phone"
                type="text"
                value={techPhone}
                onChange={(e) => setTechPhone(e.target.value)}
                className="w-full rounded-xl px-3.5 py-2 text-sm itc-input"
              />
            </div>
            <div>
              <label htmlFor="tech-email" className="mb-1 block text-xs text-zinc-300">
                อีเมล
              </label>
              <input
                id="tech-email"
                type="email"
                value={techEmail}
                onChange={(e) => setTechEmail(e.target.value)}
                className="w-full rounded-xl px-3.5 py-2 text-sm itc-input"
              />
            </div>
            <button
              type="submit"
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold itc-btn-neon"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              เพิ่มช่าง
            </button>
          </form>

          <div className="space-y-3 lg:col-span-8">
            {(dashboard?.technicians ?? []).map((tech) => (
              <div
                key={tech.id}
                className="itc-glass flex items-center justify-between gap-4 rounded-2xl p-5"
              >
                <div>
                  <p className="font-[Kanit] text-base font-medium text-white">{tech.name}</p>
                  <p className="text-sm text-zinc-400">{tech.specialty}</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {[tech.email, tech.phone].filter(Boolean).join(' · ') || 'ไม่ระบุข้อมูลติดต่อ'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteTech(tech.id)}
                  aria-label={`ลบช่าง ${tech.name}`}
                  className="rounded-lg border border-rose-500/25 p-2 text-rose-300 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: ANNOUNCEMENTS */}
      {tab === 'announcements' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleAddAnnouncement}
            className="itc-glass space-y-4 rounded-2xl p-6 lg:col-span-5"
          >
            <h2 className="font-[Kanit] text-lg font-medium text-white">สร้างข่าวประชาสัมพันธ์ใหม่</h2>
            <div>
              <label htmlFor="ann-title" className="mb-1 block text-xs text-zinc-300">
                หัวข้อข่าว
              </label>
              <input
                id="ann-title"
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                className="w-full rounded-xl px-3.5 py-2 text-sm itc-input"
              />
            </div>
            <div>
              <label htmlFor="ann-category" className="mb-1 block text-xs text-zinc-300">
                หมวดหมู่
              </label>
              <select
                id="ann-category"
                value={annCategory}
                onChange={(e) => setAnnCategory(e.target.value as 'general' | 'maintenance' | 'urgent')}
                className="w-full rounded-xl px-3.5 py-2 text-sm itc-input"
              >
                <option value="general">ประชาสัมพันธ์ทั่วไป</option>
                <option value="maintenance">แจ้งปิดปรับปรุง / บำรุงรักษา</option>
                <option value="urgent">ประกาศด่วน</option>
              </select>
            </div>
            <div>
              <label htmlFor="ann-content" className="mb-1 block text-xs text-zinc-300">
                รายละเอียดข่าว
              </label>
              <textarea
                id="ann-content"
                rows={4}
                required
                value={annContent}
                onChange={(e) => setAnnContent(e.target.value)}
                className="w-full rounded-xl px-3.5 py-2.5 text-sm itc-input"
              />
            </div>
            <button
              type="submit"
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold itc-btn-neon"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              เผยแพร่ข่าว
            </button>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {announcements.map((item) => (
              <div
                key={item.id}
                className="itc-glass flex items-start justify-between gap-4 rounded-2xl p-5"
              >
                <div>
                  <p className="text-xs text-zinc-400">
                    {item.category} · {formatThaiDateTime(item.createdAt)}
                  </p>
                  <h3 className="mt-1 font-[Kanit] text-base font-medium text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-sm text-zinc-300">{item.content}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteAnnouncement(item.id)}
                  aria-label={`ลบข่าว ${item.title}`}
                  className="shrink-0 rounded-lg border border-rose-500/25 p-2 text-rose-300 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: USERS & ROLES */}
      {tab === 'users' && (
        <div className="itc-glass mt-6 overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-zinc-400">
                <th className="px-5 py-3.5 font-medium">ชื่อ-นามสกุล</th>
                <th className="px-5 py-3.5 font-medium">อีเมล</th>
                <th className="px-5 py-3.5 font-medium">แผนก</th>
                <th className="px-5 py-3.5 font-medium">สิทธิ์</th>
                <th className="px-5 py-3.5 font-medium text-right">เปลี่ยนสิทธิ์</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-emerald-500/[0.04]">
                  <td className="px-5 py-3.5 text-white">{u.fullName}</td>
                  <td className="px-5 py-3.5 text-zinc-300">{u.email}</td>
                  <td className="px-5 py-3.5 text-zinc-400">{u.department || '-'}</td>
                  <td
                    className={`px-5 py-3.5 font-medium ${
                      u.role === 'admin' ? 'text-emerald-300' : 'text-zinc-300'
                    }`}
                  >
                    {u.role === 'admin' ? 'ผู้ดูแลระบบ (Admin)' : 'ผู้ใช้งาน (User)'}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      disabled={u.id === profile.id}
                      onClick={() => handleToggleRole(u.id, u.role)}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-zinc-200 hover:border-emerald-400/50 disabled:opacity-40"
                    >
                      {u.role === 'admin' ? 'ลดเป็น User' : 'แต่งตั้งเป็น Admin'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB: HANDOVER & SUPABASE SQL */}
      {tab === 'handover' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="itc-glass space-y-4 rounded-2xl p-6">
            <h2 className="font-[Kanit] text-xl font-medium text-white">
              ดาวน์โหลดไฟล์ SQL สำหรับโอนสิทธิ์ไปยัง Supabase
            </h2>
            <p className="text-sm leading-relaxed text-zinc-300">
              ไฟล์ <span className="font-mono text-emerald-300">supabase/schema.sql</span> ประกอบด้วยคำสั่งสร้างครบทั้ง 6 ตาราง
              (<span className="font-mono">profiles, tickets, ticket_images, repair_updates, technicians, announcements</span>)
              พร้อม Foreign Keys, Triggers ป้องกันการตั้งสิทธิ์ Admin เอง, Row Level Security (RLS) และ Bucket สำหรับเก็บรูปภาพ
            </p>
            <a
              href="/api/handover/schema.sql"
              download="it-care-ptnicec-supabase-schema.sql"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold itc-btn-neon"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              ดาวน์โหลด supabase/schema.sql
            </a>
          </div>

          <div className="itc-glass space-y-3 rounded-2xl p-6 text-sm text-zinc-300">
            <h2 className="font-[Kanit] text-xl font-medium text-white">
              ขั้นตอนการส่งต่อให้วิทยาลัยการอาชีพปัตตานี
            </h2>
            <ol className="list-decimal space-y-2 pl-5 leading-relaxed">
              <li>สร้างบัญชี Supabase กลางของวิทยาลัย (ไม่ผูกกับบัญชีส่วนตัว)</li>
              <li>นำไฟล์ SQL ด้านซ้ายไปรันในเมนู SQL Editor ของโปรเจกต์ Supabase</li>
              <li>
                ตั้งค่าตัวแปรใน <span className="font-mono text-emerald-300">.env</span> ได้แก่{' '}
                <span className="font-mono">VITE_SUPABASE_URL</span> และ{' '}
                <span className="font-mono">VITE_SUPABASE_ANON_KEY</span> (ห้ามเปิดเผย Service Role Key ใน Frontend)
              </li>
              <li>เปิดใช้ Google OAuth Provider ใน Authentication แล้วระบุ Redirect URL ของวิทยาลัย</li>
              <li>
                ส่งออกข้อมูลเดิมเป็น CSV จากปุ่มด้านบน หรือสำรองฐานข้อมูลด้วย{' '}
                <span className="font-mono">pg_dump</span> เพื่อนำเข้าในระบบใหม่
              </li>
            </ol>
          </div>
        </div>
      )}

      {/* TICKET DETAIL & UPDATE MODAL */}
      {selectedTicket && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`จัดการรายการ ${selectedTicket.ticketCode}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="itc-glass max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <p className="font-mono text-sm text-emerald-300">{selectedTicket.ticketCode}</p>
                <h2 className="mt-0.5 font-[Kanit] text-2xl font-semibold text-white">
                  {selectedTicket.category}
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  {selectedTicket.location} · ผู้แจ้ง: {selectedTicket.reporterDisplay}
                  {selectedTicket.assetNumber ? ` · ครุภัณฑ์ ${selectedTicket.assetNumber}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                aria-label="ปิดหน้าต่างจัดการงาน"
                className="rounded-lg border border-white/15 p-2 text-zinc-300 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <p className="text-xs text-zinc-400">รายละเอียดอาการเสีย</p>
                <p className="mt-1 whitespace-pre-line text-sm text-zinc-200">
                  {selectedTicket.description}
                </p>
              </div>

              {selectedTicket.images.length > 0 && (
                <div>
                  <p className="mb-2 text-xs text-zinc-400">
                    รูปภาพที่แนบ ({selectedTicket.images.length} รูป)
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {selectedTicket.images.map((img) => (
                      <a
                        key={img.id}
                        href={img.url}
                        target="_blank"
                        rel="noreferrer"
                        className="overflow-hidden rounded-xl border border-emerald-500/20 bg-black"
                      >
                        <img
                          src={img.url}
                          alt={img.fileName}
                          referrerPolicy="no-referrer"
                          className="aspect-video w-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleSaveTicket} className="space-y-4 border-t border-white/10 pt-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="modal-status" className="mb-1.5 block text-sm text-zinc-300">
                      เปลี่ยนสถานะงาน
                    </label>
                    <select
                      id="modal-status"
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as TicketStatus)}
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm itc-input"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {TICKET_STATUS_META[st].label} ({TICKET_STATUS_META[st].english})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="modal-tech" className="mb-1.5 block text-sm text-zinc-300">
                      มอบหมายช่างผู้รับผิดชอบ
                    </label>
                    <select
                      id="modal-tech"
                      value={editTechId}
                      onChange={(e) => setEditTechId(e.target.value)}
                      className="w-full rounded-xl px-3.5 py-2.5 text-sm itc-input"
                    >
                      <option value="">ยังไม่มอบหมาย</option>
                      {(dashboard?.technicians ?? []).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="modal-note" className="mb-1.5 block text-sm text-zinc-300">
                    บันทึกการซ่อม / หมายเหตุถึงผู้แจ้ง
                  </label>
                  <textarea
                    id="modal-note"
                    rows={3}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="เช่น เปลี่ยนสาย HDMI ใหม่และทดสอบภาพเรียบร้อยแล้ว..."
                    className="w-full rounded-xl px-4 py-2.5 text-sm itc-input"
                  />
                </div>

                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedTicket(null)}
                    className="rounded-xl border border-white/15 px-5 py-2.5 text-sm text-zinc-200 hover:bg-white/5"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={savingTicket}
                    className="rounded-xl px-6 py-2.5 text-sm font-semibold itc-btn-neon disabled:opacity-60"
                  >
                    {savingTicket ? 'กำลังบันทึก...' : 'บันทึกการอัปเดต'}
                  </button>
                </div>
              </form>

              <div className="border-t border-white/10 pt-5">
                <p className="mb-3 text-xs text-zinc-400">ประวัติการดำเนินงาน</p>
                <div className="space-y-3">
                  {selectedTicket.updates.map((u) => (
                    <div key={u.id} className="text-sm">
                      <p className="text-xs text-zinc-400">
                        <span className={TICKET_STATUS_META[u.status as TicketStatus]?.colorClass ?? 'text-emerald-300'}>
                          {TICKET_STATUS_META[u.status as TicketStatus]?.label ?? u.status}
                        </span>{' '}
                        · {formatThaiDateTime(u.createdAt)} · {u.updatedByName}
                      </p>
                      <p className="mt-0.5 text-zinc-200">{u.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
