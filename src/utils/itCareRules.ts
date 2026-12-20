export type TicketStatus =
  | 'pending'
  | 'accepted'
  | 'in_progress'
  | 'waiting_parts'
  | 'completed'
  | 'unrepairable';

export type TicketUrgency = 'low' | 'medium' | 'high' | 'critical';

export type UserRole = 'user' | 'admin';

export const ISSUE_CATEGORIES = [
  'คอมพิวเตอร์เปิดไม่ติด',
  'เครื่องคอมพิวเตอร์ทำงานช้า',
  'จอภาพไม่มีภาพ',
  'อินเทอร์เน็ตใช้งานไม่ได้',
  'โปรแกรมมีปัญหา',
  'เครื่องพิมพ์มีปัญหา',
  'อุปกรณ์ต่อพ่วงเสียหาย',
  'อื่น ๆ',
] as const;

export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];

export const TICKET_STATUS_META: Record<
  TicketStatus,
  { label: string; english: string; colorClass: string; dotColor: string; stepIndex: number }
> = {
  pending: {
    label: 'รอรับเรื่อง',
    english: 'Pending',
    colorClass: 'text-amber-300',
    dotColor: '#f59e0b',
    stepIndex: 0,
  },
  accepted: {
    label: 'รับเรื่องแล้ว',
    english: 'Accepted',
    colorClass: 'text-sky-300',
    dotColor: '#38bdf8',
    stepIndex: 1,
  },
  in_progress: {
    label: 'กำลังดำเนินการ',
    english: 'In Progress',
    colorClass: 'text-emerald-300',
    dotColor: '#10b981',
    stepIndex: 2,
  },
  waiting_parts: {
    label: 'รออะไหล่',
    english: 'Waiting for Parts',
    colorClass: 'text-orange-300',
    dotColor: '#fb923c',
    stepIndex: 3,
  },
  completed: {
    label: 'ซ่อมเสร็จแล้ว',
    english: 'Completed',
    colorClass: 'text-emerald-400',
    dotColor: '#34d399',
    stepIndex: 4,
  },
  unrepairable: {
    label: 'ไม่สามารถซ่อมได้',
    english: 'Unrepairable',
    colorClass: 'text-rose-400',
    dotColor: '#fb7185',
    stepIndex: 4,
  },
};

export const STATUS_OPTIONS: TicketStatus[] = [
  'pending',
  'accepted',
  'in_progress',
  'waiting_parts',
  'completed',
  'unrepairable',
];

export const URGENCY_META: Record<
  TicketUrgency,
  { label: string; colorClass: string; description: string }
> = {
  low: {
    label: 'ปกติ',
    colorClass: 'text-zinc-300',
    description: 'ไม่กระทบการเรียนการสอนเร่งด่วน',
  },
  medium: {
    label: 'ปานกลาง',
    colorClass: 'text-sky-300',
    description: 'ควรแก้ไขภายใน 1–2 วันทำการ',
  },
  high: {
    label: 'เร่งด่วน',
    colorClass: 'text-amber-300',
    description: 'กระทบการใช้งานในห้องเรียนหรือสำนักงาน',
  },
  critical: {
    label: 'ด่วนที่สุด',
    colorClass: 'text-rose-400',
    description: 'ระบบหลักหยุดชะงัก ต้องแก้ไขทันที',
  },
};

export const URGENCY_OPTIONS: TicketUrgency[] = ['low', 'medium', 'high', 'critical'];

export function formatTicketCode(year: number, seq: number): string {
  const padded = String(Math.max(1, Math.floor(seq))).padStart(4, '0');
  return `PTN-${year}-${padded}`;
}

export function normalizeTicketCodeInput(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidTicketCodeFormat(code: string): boolean {
  return /^PTN-\d{4}-\d{4,}$/.test(normalizeTicketCodeInput(code));
}

export function computeSummaryCounts(
  rows: Array<{ status: string }>,
): {
  total: number;
  pending: number;
  accepted: number;
  inProgress: number;
  waitingParts: number;
  completed: number;
  unrepairable: number;
  active: number;
} {
  let pending = 0;
  let accepted = 0;
  let inProgress = 0;
  let waitingParts = 0;
  let completed = 0;
  let unrepairable = 0;

  for (const row of rows) {
    switch (row.status) {
      case 'pending':
        pending++;
        break;
      case 'accepted':
        accepted++;
        break;
      case 'in_progress':
        inProgress++;
        break;
      case 'waiting_parts':
        waitingParts++;
        break;
      case 'completed':
        completed++;
        break;
      case 'unrepairable':
        unrepairable++;
        break;
    }
  }

  return {
    total: rows.length,
    pending,
    accepted,
    inProgress,
    waitingParts,
    completed,
    unrepairable,
    active: pending + accepted + inProgress + waitingParts,
  };
}

export function maskReporterName(name: string | null | undefined, isAnonymous: boolean): string {
  if (isAnonymous) {
    return 'ผู้แจ้งไม่ระบุตัวตน';
  }
  const cleaned = (name ?? '').trim();
  return cleaned.length > 0 ? cleaned : 'ไม่ระบุชื่อ';
}

export function validateImageUploadMeta(
  mimeType: string,
  sizeBytes: number,
  maxBytes = 3 * 1024 * 1024,
): { valid: boolean; reason?: string } {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(mimeType)) {
    return { valid: false, reason: 'รองรับเฉพาะไฟล์ JPG, PNG และ WEBP เท่านั้น' };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, reason: 'ไฟล์รูปภาพไม่ถูกต้อง' };
  }
  if (sizeBytes > maxBytes) {
    return { valid: false, reason: `ขนาดไฟล์ต้องไม่เกิน ${Math.round(maxBytes / (1024 * 1024))} MB` };
  }
  return { valid: true };
}

export function detectImageMimeFromBytes(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WEBP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function buildTicketsCsv(
  rows: Array<{
    ticketCode: string;
    category: string;
    location: string;
    assetNumber?: string | null;
    reporterName?: string | null;
    isAnonymous: boolean;
    urgency: string;
    status: string;
    technicianName?: string | null;
    description: string;
    createdAt: string;
  }>,
): string {
  const header = [
    'Ticket ID',
    'ประเภทปัญหา',
    'ห้อง/แผนก/อาคาร',
    'หมายเลขครุภัณฑ์',
    'ผู้แจ้ง',
    'ความเร่งด่วน',
    'สถานะ',
    'ช่างผู้รับผิดชอบ',
    'รายละเอียด',
    'วันที่แจ้ง',
  ];

  const lines = [header.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    const statusLabel =
      TICKET_STATUS_META[r.status as TicketStatus]?.label ?? r.status;
    const urgencyLabel =
      URGENCY_META[r.urgency as TicketUrgency]?.label ?? r.urgency;
    lines.push(
      [
        r.ticketCode,
        r.category,
        r.location,
        r.assetNumber ?? '',
        maskReporterName(r.reporterName, r.isAnonymous),
        urgencyLabel,
        statusLabel,
        r.technicianName ?? 'ยังไม่มอบหมาย',
        r.description,
        r.createdAt,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  // Add UTF-8 BOM so Microsoft Excel renders Thai text cleanly
  return '\uFEFF' + lines.join('\r\n');
}

export function formatThaiDateTime(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
  }).format(date);
}
