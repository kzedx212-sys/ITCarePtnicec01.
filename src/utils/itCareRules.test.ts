import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTicketsCsv,
  computeSummaryCounts,
  detectImageMimeFromBytes,
  escapeCsvCell,
  formatTicketCode,
  isValidTicketCodeFormat,
  maskReporterName,
  normalizeTicketCodeInput,
  validateImageUploadMeta,
} from './itCareRules';

test('formatTicketCode formats year and sequence with 4-digit padding', () => {
  assert.equal(formatTicketCode(2026, 1), 'PTN-2026-0001');
  assert.equal(formatTicketCode(2026, 42), 'PTN-2026-0042');
  assert.equal(formatTicketCode(2026, 12345), 'PTN-2026-12345');
});

test('normalizeTicketCodeInput and isValidTicketCodeFormat work correctly', () => {
  assert.equal(normalizeTicketCodeInput('  ptn-2026-0001 '), 'PTN-2026-0001');
  assert.equal(isValidTicketCodeFormat('ptn-2026-0001'), true);
  assert.equal(isValidTicketCodeFormat('INVALID'), false);
});

test('computeSummaryCounts accurately aggregates all 6 repair statuses', () => {
  const counts = computeSummaryCounts([
    { status: 'pending' },
    { status: 'accepted' },
    { status: 'in_progress' },
    { status: 'waiting_parts' },
    { status: 'completed' },
    { status: 'completed' },
    { status: 'unrepairable' },
  ]);
  assert.equal(counts.total, 7);
  assert.equal(counts.pending, 1);
  assert.equal(counts.accepted, 1);
  assert.equal(counts.inProgress, 1);
  assert.equal(counts.waitingParts, 1);
  assert.equal(counts.completed, 2);
  assert.equal(counts.unrepairable, 1);
  assert.equal(counts.active, 4);
});

test('maskReporterName hides identity when anonymous', () => {
  assert.equal(maskReporterName('สมชาย ใจดี', true), 'ผู้แจ้งไม่ระบุตัวตน');
  assert.equal(maskReporterName('สมชาย ใจดี', false), 'สมชาย ใจดี');
  assert.equal(maskReporterName('', false), 'ไม่ระบุชื่อ');
});

test('validateImageUploadMeta enforces allowed types and max size', () => {
  assert.equal(validateImageUploadMeta('image/jpeg', 500_000).valid, true);
  assert.equal(validateImageUploadMeta('image/png', 100_000).valid, true);
  assert.equal(validateImageUploadMeta('image/webp', 2_000_000).valid, true);
  assert.equal(validateImageUploadMeta('image/svg+xml', 1000).valid, false);
  assert.equal(validateImageUploadMeta('image/jpeg', 4 * 1024 * 1024).valid, false);
});

test('detectImageMimeFromBytes validates real image headers', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const fake = new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0x20, 0, 0, 0, 0, 0, 0, 0]);

  assert.equal(detectImageMimeFromBytes(jpeg), 'image/jpeg');
  assert.equal(detectImageMimeFromBytes(png), 'image/png');
  assert.equal(detectImageMimeFromBytes(webp), 'image/webp');
  assert.equal(detectImageMimeFromBytes(fake), null);
});

test('escapeCsvCell and buildTicketsCsv handle Thai text and neutralize formulas', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
  const csv = buildTicketsCsv([
    {
      ticketCode: 'PTN-2026-0001',
      category: 'คอมพิวเตอร์เปิดไม่ติด',
      location: 'ห้อง 204',
      assetNumber: 'PTN-01',
      reporterName: 'ความลับ',
      isAnonymous: true,
      urgency: 'high',
      status: 'in_progress',
      technicianName: 'นายสมชาย',
      description: 'กดเปิดแล้วไฟไม่ติด',
      createdAt: '2026-12-20T00:00:00.000Z',
    },
  ]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('ผู้แจ้งไม่ระบุตัวตน'));
  assert.ok(!csv.includes('ความลับ'));
  assert.ok(csv.includes('กำลังดำเนินการ'));
});
