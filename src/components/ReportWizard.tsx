import { useEffect, useState, type ChangeEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  ImagePlus,
  Search,
  Trash2,
  WifiOff,
  MonitorOff,
  PowerOff,
  Gauge,
  AppWindow,
  Printer,
  Keyboard,
  HelpCircle,
} from 'lucide-react';
import type { AppView, Profile } from '../types/app';
import { getActiveBearerToken } from '../lib/api';
import {
  ISSUE_CATEGORIES,
  URGENCY_META,
  URGENCY_OPTIONS,
  validateImageUploadMeta,
  type IssueCategory,
  type TicketUrgency,
} from '../utils/itCareRules';

interface ReportWizardProps {
  profile: Profile | null;
  onSuccess: (ticketCode: string) => void;
  onNavigate: (view: AppView) => void;
  onQuickTrack: (code: string) => void;
}

interface PreviewFile {
  id: string;
  file: File;
  previewUrl: string;
}

const CATEGORY_ICON_MAP: Record<IssueCategory, typeof PowerOff> = {
  'คอมพิวเตอร์เปิดไม่ติด': PowerOff,
  'เครื่องคอมพิวเตอร์ทำงานช้า': Gauge,
  'จอภาพไม่มีภาพ': MonitorOff,
  'อินเทอร์เน็ตใช้งานไม่ได้': WifiOff,
  'โปรแกรมมีปัญหา': AppWindow,
  'เครื่องพิมพ์มีปัญหา': Printer,
  'อุปกรณ์ต่อพ่วงเสียหาย': Keyboard,
  'อื่น ๆ': HelpCircle,
};

export function ReportWizard({
  profile,
  onSuccess,
  onNavigate,
  onQuickTrack,
}: ReportWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [category, setCategory] = useState<IssueCategory | ''>('');
  const [reporterName, setReporterName] = useState(profile?.fullName ?? '');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [location, setLocation] = useState('');
  const [assetNumber, setAssetNumber] = useState('');
  const [description, setDescription] = useState('');
  const [urgency, setUrgency] = useState<TicketUrgency>('medium');
  const [images, setImages] = useState<PreviewFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdTicketCode, setCreatedTicketCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (profile?.fullName && !reporterName && !isAnonymous) {
      setReporterName(profile.fullName);
    }
  }, [profile?.fullName, reporterName, isAnonymous]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      for (const item of images) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [images]);

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;

    if (images.length + files.length > 5) {
      setError('แนบรูปภาพได้สูงสุดไม่เกิน 5 รูป');
      e.target.value = '';
      return;
    }

    const added: PreviewFile[] = [];
    for (const file of files) {
      const check = validateImageUploadMeta(file.type, file.size, 3 * 1024 * 1024);
      if (!check.valid) {
        setError(`${file.name}: ${check.reason}`);
        e.target.value = '';
        return;
      }
      added.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }
    setImages((prev) => [...prev, ...added]);
    e.target.value = '';
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const found = prev.find((item) => item.id === id);
      if (found) URL.revokeObjectURL(found.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const goToStep2 = () => {
    if (!category) {
      setError('กรุณาเลือกประเภทปัญหาที่ต้องการแจ้ง');
      return;
    }
    setError(null);
    setStep(2);
  };

  const goToStep3 = () => {
    if (location.trim().length < 2) {
      setError('กรุณาระบุห้อง / แผนก / อาคาร');
      return;
    }
    if (description.trim().length < 5) {
      setError('กรุณาระบุรายละเอียดอาการเสียอย่างน้อย 5 ตัวอักษร');
      return;
    }
    setError(null);
    setStep(3);
  };

  const handleSubmit = async () => {
    if (!category) return;
    setError(null);
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('category', category);
      formData.append('isAnonymous', String(isAnonymous));
      formData.append('reporterName', isAnonymous ? '' : reporterName.trim());
      formData.append('location', location.trim());
      formData.append('assetNumber', assetNumber.trim());
      formData.append('description', description.trim());
      formData.append('urgency', urgency);
      for (const item of images) {
        formData.append('images', item.file);
      }

      const headers = new Headers();
      const token = await getActiveBearerToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers,
        body: formData,
      });

      const data = (await res.json().catch(() => null)) as {
        ticket?: { ticketCode: string };
        error?: string;
      } | null;

      if (!res.ok || !data?.ticket) {
        throw new Error(data?.error ?? 'ไม่สามารถบันทึกการแจ้งปัญหาได้');
      }

      setCreatedTicketCode(data.ticket.ticketCode);
      onSuccess(data.ticket.ticketCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการส่งข้อมูล');
    } finally {
      setSubmitting(false);
    }
  };

  const copyTicketCode = async () => {
    if (!createdTicketCode) return;
    try {
      await navigator.clipboard.writeText(createdTicketCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (createdTicketCode) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="itc-glass rounded-3xl p-8 text-center sm:p-10"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300 shadow-[0_0_28px_-4px_rgba(16,185,129,0.5)]">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h1 className="mt-5 font-[Kanit] text-2xl font-semibold text-white sm:text-3xl">
            แจ้งปัญหาเรียบร้อยแล้ว
          </h1>
          <p className="mt-2 text-sm text-zinc-300">
            ระบบได้บันทึกข้อมูลลงฐานข้อมูลเรียบร้อย กรุณาบันทึกหมายเลข Ticket ด้านล่างเพื่อใช้ติดตามสถานะงานซ่อม
          </p>

          <div className="mt-7 rounded-2xl border border-emerald-500/30 bg-[#040a08] p-5">
            <p className="text-xs text-zinc-400">หมายเลขติดตามงาน (Ticket ID)</p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
              <span
                data-testid="created-ticket-code"
                className="font-mono text-3xl font-semibold tracking-wider text-emerald-300 tabular-nums"
              >
                {createdTicketCode}
              </span>
              <button
                type="button"
                onClick={copyTicketCode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/15"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {copied ? 'คัดลอกแล้ว' : 'คัดลอก'}
              </button>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onQuickTrack(createdTicketCode)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold itc-btn-neon"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              ติดตามสถานะรายการนี้
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-white/15 px-5 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/5"
            >
              กลับหน้าแรก
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  const progressPercent = step === 1 ? 33 : step === 2 ? 66 : 100;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-zinc-400 transition-colors hover:text-emerald-300"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          กลับหน้าแรก
        </button>
        <h1 className="font-[Kanit] text-3xl font-semibold text-white">
          แจ้งปัญหาการใช้งานคอมพิวเตอร์และอุปกรณ์ IT
        </h1>
        <p className="mt-1.5 text-sm text-zinc-400">
          ไม่จำเป็นต้องสมัครสมาชิกก่อนแจ้งปัญหา · ระบบมีมาตรการป้องกันการแจ้งซ้ำอัตโนมัติ
        </p>
      </div>

      {/* Progress Bar */}
      <div className="itc-glass mb-6 rounded-2xl p-5">
        <div className="flex items-center justify-between text-xs sm:text-sm">
          <span className={step >= 1 ? 'font-medium text-emerald-300' : 'text-zinc-500'}>
            1. เลือกประเภทปัญหา
          </span>
          <span className={step >= 2 ? 'font-medium text-emerald-300' : 'text-zinc-500'}>
            2. กรอกรายละเอียด
          </span>
          <span className={step >= 3 ? 'font-medium text-emerald-300' : 'text-zinc-500'}>
            3. ตรวจสอบและยืนยัน
          </span>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-rose-500/35 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      <div className="itc-glass rounded-3xl p-6 sm:p-8">
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
            >
              <h2 className="font-[Kanit] text-xl font-medium text-white">
                เลือกประเภทปัญหาที่พบ
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                เลือกหัวข้อที่ใกล้เคียงกับอาการเสียมากที่สุด
              </p>

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {ISSUE_CATEGORIES.map((item) => {
                  const Icon = CATEGORY_ICON_MAP[item];
                  const selected = category === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        setCategory(item);
                        setError(null);
                      }}
                      className={`flex min-h-[64px] items-center gap-4 rounded-2xl border px-4 py-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                        selected
                          ? 'border-emerald-400/70 bg-emerald-500/15 text-white shadow-[0_0_24px_-8px_rgba(16,185,129,0.5)]'
                          : 'border-white/10 bg-white/[0.02] text-zinc-200 hover:border-emerald-500/35 hover:bg-emerald-950/30'
                      }`}
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          selected
                            ? 'bg-emerald-500/25 text-emerald-300'
                            : 'bg-white/[0.05] text-zinc-400'
                        }`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="text-sm font-medium">{item}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-8 flex justify-end">
                <button
                  type="button"
                  onClick={goToStep2}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold itc-btn-neon"
                >
                  ถัดไป
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <div>
                <h2 className="font-[Kanit] text-xl font-medium text-white">
                  กรอกรายละเอียดปัญหา
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  ประเภทที่เลือก: <span className="text-emerald-300">{category}</span>
                </p>
              </div>

              {/* Anonymous Toggle */}
              <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-500/15 bg-emerald-950/20 px-4 py-3.5">
                <div>
                  <label htmlFor="anonymous-toggle" className="text-sm font-medium text-white">
                    แจ้งแบบไม่ระบุตัวตน
                  </label>
                  <p className="text-xs text-zinc-400">
                    ระบบจะไม่แสดงชื่อผู้แจ้งบนหน้าติดตามสถานะสาธารณะและรายงาน
                  </p>
                </div>
                <input
                  id="anonymous-toggle"
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="h-5 w-5 rounded border-emerald-500/40 bg-zinc-900 accent-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="reporter-name" className="mb-1.5 block text-sm text-zinc-300">
                    ชื่อผู้แจ้ง <span className="text-zinc-500">(ไม่บังคับ)</span>
                  </label>
                  <input
                    id="reporter-name"
                    type="text"
                    disabled={isAnonymous}
                    value={isAnonymous ? '' : reporterName}
                    onChange={(e) => setReporterName(e.target.value)}
                    placeholder={isAnonymous ? 'ไม่ระบุตัวตน' : 'เช่น อาจารย์สมศรี / นักศึกษา ปวช.2'}
                    className="w-full rounded-xl px-4 py-2.5 text-sm itc-input disabled:opacity-45"
                  />
                </div>

                <div>
                  <label htmlFor="asset-number" className="mb-1.5 block text-sm text-zinc-300">
                    หมายเลขครุภัณฑ์ <span className="text-zinc-500">(ไม่บังคับ)</span>
                  </label>
                  <input
                    id="asset-number"
                    type="text"
                    value={assetNumber}
                    onChange={(e) => setAssetNumber(e.target.value)}
                    placeholder="เช่น PTN-COM-204-08"
                    className="w-full rounded-xl px-4 py-2.5 font-mono text-sm itc-input"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="location" className="mb-1.5 block text-sm text-zinc-300">
                  ห้อง / แผนก / อาคาร <span className="text-rose-400">*</span>
                </label>
                <input
                  id="location"
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="เช่น อาคาร 2 ห้องคอมพิวเตอร์ 204 แผนกเทคโนโลยีสารสนเทศ"
                  className="w-full rounded-xl px-4 py-2.5 text-sm itc-input"
                />
              </div>

              <div>
                <label htmlFor="description" className="mb-1.5 block text-sm text-zinc-300">
                  รายละเอียดอาการเสีย <span className="text-rose-400">*</span>
                </label>
                <textarea
                  id="description"
                  rows={4}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="อธิบายอาการที่พบ เช่น หน้าจอดำหลังเปิดเครื่อง หรือมีข้อความ Error แสดง..."
                  className="w-full rounded-xl px-4 py-3 text-sm itc-input"
                />
              </div>

              <div>
                <span className="mb-2 block text-sm text-zinc-300">ระดับความเร่งด่วน</span>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {URGENCY_OPTIONS.map((level) => {
                    const meta = URGENCY_META[level];
                    const selected = urgency === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setUrgency(level)}
                        className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                          selected
                            ? 'border-emerald-400/70 bg-emerald-500/15 text-white'
                            : 'border-white/10 bg-white/[0.02] text-zinc-300 hover:border-emerald-500/30'
                        }`}
                      >
                        <div className={`text-sm font-medium ${selected ? 'text-emerald-300' : meta.colorClass}`}>
                          {meta.label}
                        </div>
                        <div className="mt-0.5 text-[11px] leading-snug text-zinc-400">
                          {meta.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Multi-image Upload */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm text-zinc-300">
                    แนบรูปภาพประกอบ <span className="text-zinc-500">(ไม่บังคับ · สูงสุด 5 รูป)</span>
                  </span>
                  <span className="text-xs text-zinc-500">JPG, PNG, WEBP ไม่เกิน 3 MB/รูป</span>
                </div>

                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-emerald-500/30 bg-emerald-950/15 px-4 py-6 text-center transition-colors hover:border-emerald-400/60 hover:bg-emerald-950/25">
                  <ImagePlus className="h-6 w-6 text-emerald-300" aria-hidden="true" />
                  <span className="mt-2 text-sm text-zinc-200">
                    คลิกเพื่อเลือกรูปภาพปัญหา ({images.length}/5)
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handleFileSelect}
                    className="sr-only"
                  />
                </label>

                {images.length > 0 && (
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {images.map((item) => (
                      <div
                        key={item.id}
                        className="group relative aspect-square overflow-hidden rounded-xl border border-emerald-500/20 bg-black"
                      >
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeImage(item.id)}
                          aria-label={`ลบรูป ${item.file.name}`}
                          className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-lg bg-black/75 text-rose-300 hover:bg-rose-600 hover:text-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-4">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 px-5 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/5"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  ย้อนกลับ
                </button>
                <button
                  type="button"
                  onClick={goToStep3}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold itc-btn-neon"
                >
                  ตรวจสอบข้อมูล
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step-3"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <div>
                <h2 className="font-[Kanit] text-xl font-medium text-white">
                  ตรวจสอบและยืนยันการแจ้งปัญหา
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  กรุณาตรวจสอบรายละเอียดทั้งหมดให้ถูกต้องก่อนยืนยันส่งข้อมูล
                </p>
              </div>

              <dl className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-black/25 px-5 py-1 text-sm">
                <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-3">
                  <dt className="text-zinc-400">ประเภทปัญหา</dt>
                  <dd className="font-medium text-emerald-300 sm:col-span-2">{category}</dd>
                </div>
                <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-3">
                  <dt className="text-zinc-400">ผู้แจ้ง</dt>
                  <dd className="text-white sm:col-span-2">
                    {isAnonymous ? 'ผู้แจ้งไม่ระบุตัวตน' : reporterName.trim() || 'ไม่ระบุชื่อ'}
                  </dd>
                </div>
                <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-3">
                  <dt className="text-zinc-400">ห้อง / แผนก / อาคาร</dt>
                  <dd className="text-white sm:col-span-2">{location}</dd>
                </div>
                <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-3">
                  <dt className="text-zinc-400">หมายเลขครุภัณฑ์</dt>
                  <dd className="font-mono text-zinc-200 sm:col-span-2">
                    {assetNumber.trim() || 'ไม่ได้ระบุ'}
                  </dd>
                </div>
                <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-3">
                  <dt className="text-zinc-400">ระดับความเร่งด่วน</dt>
                  <dd className={`font-medium sm:col-span-2 ${URGENCY_META[urgency].colorClass}`}>
                    {URGENCY_META[urgency].label}
                  </dd>
                </div>
                <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-3">
                  <dt className="text-zinc-400">รายละเอียดอาการ</dt>
                  <dd className="whitespace-pre-line text-zinc-200 sm:col-span-2">{description}</dd>
                </div>
                <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-3">
                  <dt className="text-zinc-400">รูปภาพแนบ</dt>
                  <dd className="sm:col-span-2">
                    {images.length === 0 ? (
                      <span className="text-zinc-500">ไม่มีรูปภาพแนบ</span>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {images.map((item) => (
                          <img
                            key={item.id}
                            src={item.previewUrl}
                            alt={item.file.name}
                            className="h-16 w-16 rounded-lg border border-emerald-500/20 object-cover"
                          />
                        ))}
                      </div>
                    )}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setStep(2)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 px-5 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/5 disabled:opacity-50"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  ย้อนกลับเพื่อแก้ไข
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmit}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-7 py-3 text-sm font-semibold itc-btn-neon disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {submitting ? 'กำลังบันทึกข้อมูล...' : 'ยืนยันการแจ้งปัญหา'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
