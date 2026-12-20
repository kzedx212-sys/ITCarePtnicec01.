import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Search,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { AppView, PublicTicketDetail } from '../types/app';
import { apiFetch } from '../lib/api';
import {
  formatThaiDateTime,
  normalizeTicketCodeInput,
  TICKET_STATUS_META,
  URGENCY_META,
  type TicketStatus,
  type TicketUrgency,
} from '../utils/itCareRules';

interface TrackViewProps {
  initialCode?: string;
  onNavigate: (view: AppView) => void;
}

const PROGRESS_STEPS: Array<{ key: TicketStatus; label: string }> = [
  { key: 'pending', label: 'รอรับเรื่อง' },
  { key: 'accepted', label: 'รับเรื่องแล้ว' },
  { key: 'in_progress', label: 'กำลังดำเนินการ' },
  { key: 'waiting_parts', label: 'รออะไหล่' },
  { key: 'completed', label: 'เสร็จสิ้น' },
];

export function TrackView({ initialCode = '', onNavigate }: TrackViewProps) {
  const [query, setQuery] = useState(initialCode);
  const [ticket, setTicket] = useState<PublicTicketDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const searchTicket = async (rawCode: string) => {
    const code = normalizeTicketCodeInput(rawCode);
    if (!code) {
      setError('กรุณากรอกหมายเลข Ticket เช่น PTN-2026-0001');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const data = await apiFetch<{ ticket: PublicTicketDetail }>(
        `/api/tickets/track/${encodeURIComponent(code)}`,
      );
      setTicket(data.ticket);
    } catch (err) {
      setTicket(null);
      setError(err instanceof Error ? err.message : 'ไม่พบรายการที่ค้นหา');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      setQuery(initialCode);
      void searchTicket(initialCode);
    }
  }, [initialCode]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void searchTicket(query);
  };

  const currentStatusMeta = ticket
    ? TICKET_STATUS_META[ticket.status as TicketStatus]
    : null;
  const isUnrepairable = ticket?.status === 'unrepairable';

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-zinc-400 transition-colors hover:text-emerald-300"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        กลับหน้าแรก
      </button>

      <h1 className="font-[Kanit] text-3xl font-semibold text-white">
        ตรวจสอบสถานะการซ่อม
      </h1>
      <p className="mt-1.5 text-sm text-zinc-400">
        กรอกหมายเลข Ticket เพื่อดูความคืบหน้าและประวัติการดำเนินงานแบบเรียลไทม์
      </p>

      {/* Search Form */}
      <form
        onSubmit={handleSubmit}
        className="itc-glass mt-6 flex flex-col gap-3 rounded-2xl p-4 sm:flex-row"
      >
        <label htmlFor="track-ticket-input" className="sr-only">
          หมายเลข Ticket
        </label>
        <input
          id="track-ticket-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="เช่น PTN-2026-0001"
          className="flex-1 rounded-xl px-4 py-3 font-mono text-sm uppercase itc-input"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold whitespace-nowrap itc-btn-neon disabled:opacity-60"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          {loading ? 'กำลังค้นหา...' : 'ค้นหา'}
        </button>
      </form>

      {/* Quick samples */}
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
        <span>ลองค้นหา:</span>
        {['PTN-2026-0001', 'PTN-2026-0002', 'PTN-2026-0003', 'PTN-2026-0004'].map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => {
              setQuery(code);
              void searchTicket(code);
            }}
            className="font-mono text-emerald-300/90 underline decoration-emerald-500/30 underline-offset-4 hover:text-emerald-200"
          >
            {code}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-2xl border border-rose-500/30 bg-rose-950/25 p-5 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {ticket && currentStatusMeta && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-8 space-y-6"
        >
          {/* Summary Card */}
          <div className="itc-glass rounded-3xl p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
              <div>
                <p className="font-mono text-sm text-emerald-300">{ticket.ticketCode}</p>
                <h2 className="mt-1 font-[Kanit] text-2xl font-semibold text-white">
                  {ticket.category}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                  <span>{ticket.location}</span>
                  <span aria-hidden="true">·</span>
                  <span>ผู้แจ้ง: {ticket.reporterDisplay}</span>
                  {ticket.assetNumber && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">ครุภัณฑ์ {ticket.assetNumber}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-xs text-zinc-400">สถานะปัจจุบัน</p>
                <p className={`mt-1 text-lg font-semibold ${currentStatusMeta.colorClass}`}>
                  {currentStatusMeta.label} ({currentStatusMeta.english})
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  ความเร่งด่วน:{' '}
                  <span className={URGENCY_META[ticket.urgency as TicketUrgency]?.colorClass ?? 'text-zinc-200'}>
                    {URGENCY_META[ticket.urgency as TicketUrgency]?.label ?? ticket.urgency}
                  </span>
                </p>
              </div>
            </div>

            {/* Step Progress Track */}
            <div className="mt-6">
              {isUnrepairable ? (
                <div className="flex items-center gap-3 rounded-xl border border-rose-500/30 bg-rose-950/25 px-4 py-3 text-sm text-rose-200">
                  <XCircle className="h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
                  <span>รายการนี้ถูกระบุว่าไม่สามารถซ่อมได้ กรุณาตรวจสอบบันทึกช่างในไทม์ไลน์ด้านล่าง</span>
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-2">
                  {PROGRESS_STEPS.map((st, idx) => {
                    const active = idx <= currentStatusMeta.stepIndex;
                    return (
                      <div key={st.key} className="flex flex-col gap-2">
                        <div
                          className={`h-1.5 rounded-full transition-colors ${
                            active
                              ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.65)]'
                              : 'bg-white/10'
                          }`}
                        />
                        <span
                          className={`text-[11px] sm:text-xs ${
                            active ? 'font-medium text-emerald-300' : 'text-zinc-500'
                          }`}
                        >
                          {st.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 border-t border-white/10 pt-5 md:grid-cols-12">
              <div className="md:col-span-8">
                <p className="text-xs text-zinc-400">รายละเอียดอาการเสีย</p>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-zinc-200">
                  {ticket.description}
                </p>
              </div>
              <div className="md:col-span-4">
                <p className="text-xs text-zinc-400">ช่างผู้รับผิดชอบ</p>
                {ticket.technician ? (
                  <div className="mt-2 flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-emerald-500/20 bg-emerald-950 text-emerald-300">
                      {ticket.technician.avatarUrl ? (
                        <img
                          src={ticket.technician.avatarUrl}
                          alt={ticket.technician.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <UserCheck className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">
                        {ticket.technician.name}
                      </p>
                      <p className="truncate text-xs text-zinc-400">
                        {ticket.technician.specialty}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-zinc-500">รอมอบหมายช่างผู้รับผิดชอบ</p>
                )}
              </div>
            </div>

            {/* Attached Images */}
            {ticket.images.length > 0 && (
              <div className="mt-6 border-t border-white/10 pt-5">
                <p className="mb-3 text-xs text-zinc-400">
                  รูปภาพประกอบ ({ticket.images.length} รูป)
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {ticket.images.map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setLightboxUrl(img.url)}
                      className="overflow-hidden rounded-xl border border-emerald-500/20 bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    >
                      <img
                        src={img.url}
                        alt={img.fileName}
                        referrerPolicy="no-referrer"
                        className="aspect-video w-full object-cover transition-transform duration-200 hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Timeline */}
          <div className="itc-glass rounded-3xl p-6 sm:p-8">
            <h3 className="font-[Kanit] text-xl font-medium text-white">
              ไทม์ไลน์การดำเนินงาน
            </h3>
            <ol className="mt-6 space-y-5">
              {ticket.updates.map((upd, idx) => {
                const stMeta = TICKET_STATUS_META[upd.status as TicketStatus];
                const isLast = idx === ticket.updates.length - 1;
                return (
                  <li key={upd.id} className="relative flex gap-4">
                    <div className="flex flex-col items-center">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
                          isLast
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                            : 'border-white/15 bg-white/[0.04] text-zinc-400'
                        }`}
                      >
                        {upd.status === 'completed' ? (
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Clock className="h-4 w-4" aria-hidden="true" />
                        )}
                      </span>
                      {!isLast && (
                        <span aria-hidden="true" className="mt-2 h-full w-px bg-white/10" />
                      )}
                    </div>
                    <div className="pb-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                        <span className={`font-medium ${stMeta?.colorClass ?? 'text-emerald-300'}`}>
                          {stMeta?.label ?? upd.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatThaiDateTime(upd.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{upd.updatedByName}</span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-zinc-200">{upd.note}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </motion.div>
      )}

      {/* Lightbox Modal */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ดูรูปภาพขนาดใหญ่"
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <img
            src={lightboxUrl}
            alt="รูปภาพประกอบการแจ้งซ่อม"
            referrerPolicy="no-referrer"
            className="max-h-[85vh] max-w-full rounded-2xl border border-emerald-500/30 object-contain"
          />
        </div>
      )}
    </div>
  );
}
