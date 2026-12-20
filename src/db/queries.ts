import { and, count, desc, eq, gte, ilike, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  announcements,
  authSessions,
  profiles,
  repairUpdates,
  systemSettings,
  technicians,
  ticketImages,
  tickets,
} from './schema.ts';
import {
  computeSummaryCounts,
  formatTicketCode,
  maskReporterName,
  type TicketStatus,
  type TicketUrgency,
} from '../utils/itCareRules.ts';
import { generateSessionToken, sha256Hex } from '../lib/security.ts';

const ADMIN_PASSCODE_KEY = 'admin_passcode_hash';

export async function getSystemSetting(key: string): Promise<string | null> {
  try {
    const rows = await db
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.key, key))
      .limit(1);
    return rows[0]?.value ?? null;
  } catch (error) {
    console.error('Failed to read system setting:', error);
    throw new Error('ไม่สามารถอ่านค่าตั้งค่าระบบได้', { cause: error });
  }
}

export async function setSystemSetting(key: string, value: string): Promise<void> {
  try {
    await db
      .insert(systemSettings)
      .values({ key, value, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: systemSettings.key,
        set: { value, updatedAt: new Date() },
      });
  } catch (error) {
    console.error('Failed to save system setting:', error);
    throw new Error('ไม่สามารถบันทึกค่าตั้งค่าระบบได้', { cause: error });
  }
}

export async function getAdminPasscodeStatus(): Promise<{
  envConfigured: boolean;
  dbClaimed: boolean;
  needsSetup: boolean;
}> {
  const envConfigured = Boolean((process.env['ADMIN_PASSCODE'] ?? '').trim());
  const dbHash = await getSystemSetting(ADMIN_PASSCODE_KEY);
  const dbClaimed = Boolean(dbHash);
  return {
    envConfigured,
    dbClaimed,
    needsSetup: !envConfigured && !dbClaimed,
  };
}

export async function createSessionForProfile(
  profileId: number,
  isAdminPortal: boolean,
): Promise<string> {
  const { raw, hash } = generateSessionToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  try {
    await db.insert(authSessions).values({
      tokenHash: hash,
      profileId,
      isAdminPortal,
      expiresAt,
    });
    return raw;
  } catch (error) {
    console.error('Failed to create session:', error);
    throw new Error('ไม่สามารถสร้างเซสชันเข้าสู่ระบบได้', { cause: error });
  }
}

export async function revokeSessionToken(rawToken: string): Promise<void> {
  try {
    await db.delete(authSessions).where(eq(authSessions.tokenHash, sha256Hex(rawToken)));
  } catch (error) {
    console.error('Failed to revoke session:', error);
  }
}

export async function getPublicSummaryStats() {
  try {
    const statusRows = await db.select({ status: tickets.status }).from(tickets);
    const counts = computeSummaryCounts(statusRows);

    const recentAnnouncements = await db
      .select({
        id: announcements.id,
        title: announcements.title,
        content: announcements.content,
        category: announcements.category,
        imageUrl: announcements.imageUrl,
        isPublished: announcements.isPublished,
        createdAt: announcements.createdAt,
        updatedAt: announcements.updatedAt,
      })
      .from(announcements)
      .where(eq(announcements.isPublished, true))
      .orderBy(desc(announcements.createdAt))
      .limit(6);

    const techCountRes = await db
      .select({ total: count() })
      .from(technicians)
      .where(eq(technicians.isActive, true));

    return {
      stats: {
        ...counts,
        activeTechnicians: Number(techCountRes[0]?.total ?? 0),
      },
      announcements: recentAnnouncements,
    };
  } catch (error) {
    console.error('Failed to load public summary:', error);
    throw new Error('ไม่สามารถโหลดข้อมูลสรุปจากฐานข้อมูลได้', { cause: error });
  }
}

export async function checkAntiSpam(
  ipHash: string,
  dedupeHash: string,
): Promise<{ blocked: boolean; message?: string }> {
  try {
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000);
    const twoMinAgo = new Date(Date.now() - 2 * 60 * 1000);

    const duplicate = await db
      .select({ id: tickets.id, ticketCode: tickets.ticketCode })
      .from(tickets)
      .where(and(eq(tickets.dedupeHash, dedupeHash), gte(tickets.createdAt, twoMinAgo)))
      .limit(1);

    if (duplicate[0]) {
      return {
        blocked: true,
        message: `ตรวจพบการแจ้งปัญหาซ้ำ (หมายเลขงาน ${duplicate[0].ticketCode}) กรุณารอสักครู่หรือตรวจสอบสถานะจากหมายเลขงานเดิม`,
      };
    }

    const recentByIp = await db
      .select({ total: count() })
      .from(tickets)
      .where(and(eq(tickets.reporterIpHash, ipHash), gte(tickets.createdAt, tenMinAgo)));

    if (Number(recentByIp[0]?.total ?? 0) >= 8) {
      return {
        blocked: true,
        message: 'มีการส่งคำร้องจำนวนมากในเวลาอันสั้น กรุณารอประมาณ 10 นาทีแล้วลองใหม่อีกครั้ง',
      };
    }

    return { blocked: false };
  } catch (error) {
    console.error('Anti-spam check failed:', error);
    throw new Error('ไม่สามารถตรวจสอบคำร้องได้ในขณะนี้', { cause: error });
  }
}

export interface CreateTicketInput {
  category: string;
  reporterProfileId: number | null;
  reporterName: string;
  isAnonymous: boolean;
  location: string;
  assetNumber: string;
  description: string;
  urgency: TicketUrgency;
  reporterIpHash: string;
  dedupeHash: string;
  images: Array<{
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    dataBase64: string;
  }>;
}

export async function createTicketWithImages(input: CreateTicketInput) {
  try {
    return await db.transaction(async (tx) => {
      const year = new Date().getFullYear();
      const maxRes = await tx
        .select({ maxId: sql<number>`coalesce(max(${tickets.id}), 0)` })
        .from(tickets);
      const nextSeq = Number(maxRes[0]?.maxId ?? 0) + 1;
      const ticketCode = formatTicketCode(year, nextSeq);

      const storedReporterName = input.isAnonymous ? '' : input.reporterName.trim();

      const [created] = await tx
        .insert(tickets)
        .values({
          ticketCode,
          category: input.category,
          reporterProfileId: input.reporterProfileId,
          reporterName: storedReporterName,
          isAnonymous: input.isAnonymous,
          location: input.location.trim(),
          assetNumber: input.assetNumber.trim(),
          description: input.description.trim(),
          urgency: input.urgency,
          status: 'pending',
          reporterIpHash: input.reporterIpHash,
          dedupeHash: input.dedupeHash,
        })
        .returning();

      for (const img of input.images) {
        await tx.insert(ticketImages).values({
          ticketId: created.id,
          fileName: img.fileName,
          mimeType: img.mimeType,
          sizeBytes: img.sizeBytes,
          dataBase64: img.dataBase64,
        });
      }

      await tx.insert(repairUpdates).values({
        ticketId: created.id,
        status: 'pending',
        note: 'รับแจ้งปัญหาเข้าสู่ระบบเรียบร้อยแล้ว รอเจ้าหน้าที่ตรวจสอบ',
        updatedByName: input.isAnonymous
          ? 'ผู้แจ้งไม่ระบุตัวตน'
          : storedReporterName || 'ระบบ IT Care Ptnicec',
        updatedByProfileId: input.reporterProfileId,
      });

      return {
        id: created.id,
        ticketCode: created.ticketCode,
        category: created.category,
        location: created.location,
        urgency: created.urgency,
        status: created.status,
        isAnonymous: created.isAnonymous,
        createdAt: created.createdAt,
        imageCount: input.images.length,
      };
    });
  } catch (error) {
    console.error('Failed to create ticket:', error);
    throw new Error('ไม่สามารถบันทึกการแจ้งปัญหาลงฐานข้อมูลได้', { cause: error });
  }
}

export async function getPublicTicketByCode(ticketCode: string) {
  try {
    const rows = await db
      .select({
        id: tickets.id,
        ticketCode: tickets.ticketCode,
        category: tickets.category,
        reporterName: tickets.reporterName,
        isAnonymous: tickets.isAnonymous,
        location: tickets.location,
        assetNumber: tickets.assetNumber,
        description: tickets.description,
        urgency: tickets.urgency,
        status: tickets.status,
        createdAt: tickets.createdAt,
        updatedAt: tickets.updatedAt,
        technicianName: technicians.name,
        technicianSpecialty: technicians.specialty,
        technicianAvatar: technicians.avatarUrl,
      })
      .from(tickets)
      .leftJoin(technicians, eq(tickets.assignedTechnicianId, technicians.id))
      .where(eq(tickets.ticketCode, ticketCode))
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    const updates = await db
      .select({
        id: repairUpdates.id,
        status: repairUpdates.status,
        note: repairUpdates.note,
        updatedByName: repairUpdates.updatedByName,
        createdAt: repairUpdates.createdAt,
      })
      .from(repairUpdates)
      .where(eq(repairUpdates.ticketId, row.id))
      .orderBy(repairUpdates.createdAt);

    const images = await db
      .select({
        id: ticketImages.id,
        fileName: ticketImages.fileName,
        mimeType: ticketImages.mimeType,
        sizeBytes: ticketImages.sizeBytes,
      })
      .from(ticketImages)
      .where(eq(ticketImages.ticketId, row.id));

    return {
      id: row.id,
      ticketCode: row.ticketCode,
      category: row.category,
      reporterDisplay: maskReporterName(row.reporterName, row.isAnonymous),
      isAnonymous: row.isAnonymous,
      location: row.location,
      assetNumber: row.assetNumber ?? '',
      description: row.description,
      urgency: row.urgency,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      technician: row.technicianName
        ? {
            name: row.technicianName,
            specialty: row.technicianSpecialty ?? '',
            avatarUrl: row.technicianAvatar ?? '',
          }
        : null,
      updates,
      images: images.map((img) => ({
        ...img,
        url: `/api/images/${img.id}`,
      })),
    };
  } catch (error) {
    console.error('Failed to look up ticket:', error);
    throw new Error('ไม่สามารถค้นหาข้อมูลหมายเลขงานได้', { cause: error });
  }
}

export async function getTicketsByReporterProfile(profileId: number) {
  try {
    const rows = await db
      .select({
        id: tickets.id,
        ticketCode: tickets.ticketCode,
        category: tickets.category,
        location: tickets.location,
        assetNumber: tickets.assetNumber,
        description: tickets.description,
        urgency: tickets.urgency,
        status: tickets.status,
        isAnonymous: tickets.isAnonymous,
        createdAt: tickets.createdAt,
        updatedAt: tickets.updatedAt,
        technicianName: technicians.name,
      })
      .from(tickets)
      .leftJoin(technicians, eq(tickets.assignedTechnicianId, technicians.id))
      .where(eq(tickets.reporterProfileId, profileId))
      .orderBy(desc(tickets.createdAt));

    return rows;
  } catch (error) {
    console.error('Failed to load user tickets:', error);
    throw new Error('ไม่สามารถโหลดประวัติการแจ้งซ่อมของคุณได้', { cause: error });
  }
}

export async function getAdminDashboardData(filters: {
  search?: string;
  status?: string;
  urgency?: string;
}) {
  try {
    const allRows = await db
      .select({
        id: tickets.id,
        status: tickets.status,
        category: tickets.category,
        urgency: tickets.urgency,
        createdAt: tickets.createdAt,
      })
      .from(tickets);

    const summary = computeSummaryCounts(allRows);

    // Category distribution for Recharts
    const catMap = new Map<string, number>();
    for (const r of allRows) {
      catMap.set(r.category, (catMap.get(r.category) ?? 0) + 1);
    }
    const categoryStats = Array.from(catMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    // Recent 7-day trend
    const dailyMap = new Map<string, number>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, 0);
    }
    for (const r of allRows) {
      const key = new Date(r.createdAt).toISOString().slice(0, 10);
      if (dailyMap.has(key)) {
        dailyMap.set(key, (dailyMap.get(key) ?? 0) + 1);
      }
    }
    const dailyTrend = Array.from(dailyMap.entries()).map(([date, total]) => ({
      date: date.slice(5),
      total,
    }));

    // Build filtered ticket list
    const conditions = [];
    if (filters.status && filters.status !== 'all') {
      conditions.push(eq(tickets.status, filters.status));
    }
    if (filters.urgency && filters.urgency !== 'all') {
      conditions.push(eq(tickets.urgency, filters.urgency));
    }
    if (filters.search && filters.search.trim()) {
      const pattern = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(tickets.ticketCode, pattern),
          ilike(tickets.location, pattern),
          ilike(tickets.category, pattern),
          ilike(tickets.description, pattern),
          ilike(tickets.assetNumber, pattern),
          ilike(tickets.reporterName, pattern),
        ),
      );
    }

    const listRows = await db
      .select({
        id: tickets.id,
        ticketCode: tickets.ticketCode,
        category: tickets.category,
        reporterName: tickets.reporterName,
        isAnonymous: tickets.isAnonymous,
        location: tickets.location,
        assetNumber: tickets.assetNumber,
        description: tickets.description,
        urgency: tickets.urgency,
        status: tickets.status,
        assignedTechnicianId: tickets.assignedTechnicianId,
        technicianName: technicians.name,
        createdAt: tickets.createdAt,
        updatedAt: tickets.updatedAt,
      })
      .from(tickets)
      .leftJoin(technicians, eq(tickets.assignedTechnicianId, technicians.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(tickets.createdAt));

    const techRows = await db.select().from(technicians).orderBy(technicians.name);

    return {
      summary,
      categoryStats,
      dailyTrend,
      tickets: listRows.map((row) => ({
        ...row,
        reporterDisplay: maskReporterName(row.reporterName, row.isAnonymous),
      })),
      technicians: techRows,
    };
  } catch (error) {
    console.error('Failed to load admin dashboard:', error);
    throw new Error('ไม่สามารถโหลดข้อมูลแดชบอร์ดผู้ดูแลระบบได้', { cause: error });
  }
}

export async function updateTicketAdmin(
  ticketId: number,
  input: {
    status: TicketStatus;
    assignedTechnicianId: number | null;
    note: string;
    adminProfileId: number;
    adminName: string;
  },
) {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(tickets)
        .where(eq(tickets.id, ticketId))
        .limit(1);

      if (!existing) return null;

      const [updated] = await tx
        .update(tickets)
        .set({
          status: input.status,
          assignedTechnicianId: input.assignedTechnicianId,
          updatedAt: new Date(),
        })
        .where(eq(tickets.id, ticketId))
        .returning();

      const noteText =
        input.note.trim() || `อัปเดตสถานะงานเป็น ${input.status}`;

      await tx.insert(repairUpdates).values({
        ticketId,
        status: input.status,
        note: noteText,
        updatedByName: input.adminName,
        updatedByProfileId: input.adminProfileId,
      });

      return updated;
    });
  } catch (error) {
    console.error('Failed to update ticket:', error);
    throw new Error('ไม่สามารถอัปเดตสถานะรายการซ่อมได้', { cause: error });
  }
}

export async function seedInitialDataIfEmpty(): Promise<void> {
  try {
    const techExisting = await db.select({ total: count() }).from(technicians);
    if (Number(techExisting[0]?.total ?? 0) === 0) {
      await db.insert(technicians).values([
        {
          name: 'นายสมชาย รักงาน',
          specialty: 'ฮาร์ดแวร์คอมพิวเตอร์และเครื่องพิมพ์',
          email: 'somchai@ptnicec.ac.th',
          phone: '073-348-101',
          avatarUrl: '/src/assets/images/tech_avatar_somchai_1797761376510.jpg',
          isActive: true,
        },
        {
          name: 'นางสาวนิรันดร์ สายเครือข่าย',
          specialty: 'ระบบเครือข่าย Wi-Fi และซอฟต์แวร์',
          email: 'niran@ptnicec.ac.th',
          phone: '073-348-102',
          avatarUrl: '/src/assets/images/tech_avatar_niran_1797761376692.jpg',
          isActive: true,
        },
      ]);
    }

    const annExisting = await db.select({ total: count() }).from(announcements);
    if (Number(annExisting[0]?.total ?? 0) === 0) {
      await db.insert(announcements).values([
        {
          title: 'เปิดให้บริการระบบแจ้งซ่อมออนไลน์ IT Care Ptnicec',
          content:
            'นักศึกษาและบุคลากรวิทยาลัยการอาชีพปัตตานีสามารถแจ้งปัญหาคอมพิวเตอร์ อุปกรณ์ต่อพ่วง และอินเทอร์เน็ตได้ตลอด 24 ชั่วโมง โดยสามารถแนบรูปภาพและติดตามสถานะได้ทันทีจากหมายเลข Ticket',
          category: 'general',
          imageUrl: '/src/assets/images/campus_network_banner_1797761378716.jpg',
          isPublished: true,
        },
        {
          title: 'กำหนดการบำรุงรักษาเครือข่ายอาคารเรียน 2 ประจำสัปดาห์',
          content:
            'งานศูนย์คอมพิวเตอร์จะดำเนินการตรวจสอบสวิตช์และอัปเดตเฟิร์มแวร์ Access Point อาคาร 2 ในวันเสาร์ เวลา 09.00–12.00 น. อาจมีสัญญาณอินเทอร์เน็ตขัดข้องชั่วคราว',
          category: 'maintenance',
          imageUrl: '',
          isPublished: true,
        },
        {
          title: 'ข้อแนะนำก่อนส่งซ่อมเครื่องคอมพิวเตอร์ประจำห้องปฏิบัติการ',
          content:
            'กรุณาระบุหมายเลขห้องเรียนและหมายเลขครุภัณฑ์ (ถ้ามี) เพื่อช่วยให้เจ้าหน้าที่เข้าตรวจสอบและเตรียมอะไหล่ได้อย่างรวดเร็ว',
          category: 'urgent',
          imageUrl: '',
          isPublished: true,
        },
      ]);
    }

    const ticketExisting = await db.select({ total: count() }).from(tickets);
    if (Number(ticketExisting[0]?.total ?? 0) === 0) {
      const techs = await db.select().from(technicians).orderBy(technicians.id);
      const t1 = techs[0]?.id ?? null;
      const t2 = techs[1]?.id ?? null;
      const now = Date.now();

      const seedTickets = [
        {
          ticketCode: 'PTN-2026-0001',
          category: 'คอมพิวเตอร์เปิดไม่ติด',
          reporterName: 'อาจารย์มาโนช ทองสุข',
          isAnonymous: false,
          location: 'อาคาร 2 ห้องคอมพิวเตอร์ 204',
          assetNumber: 'PTN-COM-204-08',
          description: 'กดปุ่มเปิดเครื่องที่โต๊ะหมายเลข 8 แล้วไฟไม่ติด ไม่มีเสียงพัดลมทำงาน ตรวจสอบปลั๊กไฟแล้วใช้งานได้ปกติ',
          urgency: 'high',
          status: 'in_progress',
          assignedTechnicianId: t1,
          createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
        },
        {
          ticketCode: 'PTN-2026-0002',
          category: 'อินเทอร์เน็ตใช้งานไม่ได้',
          reporterName: '',
          isAnonymous: true,
          location: 'อาคารอำนวยการ ชั้น 2 งานทะเบียน',
          assetNumber: '',
          description: 'สัญญาณ Wi-Fi เชื่อมต่อได้แต่ขึ้นไม่มีอินเทอร์เน็ต ตั้งแต่ช่วงเช้า 08.30 น.',
          urgency: 'critical',
          status: 'completed',
          assignedTechnicianId: t2,
          createdAt: new Date(now - 4 * 24 * 60 * 60 * 1000),
        },
        {
          ticketCode: 'PTN-2026-0003',
          category: 'เครื่องพิมพ์มีปัญหา',
          reporterName: 'นางสาวสุดาพร คำดี',
          isAnonymous: false,
          location: 'อาคาร 1 ห้องพักครูแผนกบัญชี',
          assetNumber: 'PTN-PRN-102-02',
          description: 'พิมพ์เอกสารแล้วกระดาษติดบ่อยและขึ้นไฟกระพริบสีส้มที่ตัวเครื่อง',
          urgency: 'medium',
          status: 'waiting_parts',
          assignedTechnicianId: t1,
          createdAt: new Date(now - 3 * 24 * 60 * 60 * 1000),
        },
        {
          ticketCode: 'PTN-2026-0004',
          category: 'จอภาพไม่มีภาพ',
          reporterName: 'นายฟารีส มะแซ',
          isAnonymous: false,
          location: 'อาคาร 3 ห้องปฏิบัติการเขียนแบบ 301',
          assetNumber: 'PTN-MON-301-14',
          description: 'ตัวเคสเปิดติดปกติแต่หน้าจอมอนิเตอร์ขึ้นข้อความ No Signal ลองขยับสาย HDMI แล้วยังไม่หาย',
          urgency: 'medium',
          status: 'pending',
          assignedTechnicianId: null,
          createdAt: new Date(now - 6 * 60 * 60 * 1000),
        },
        {
          ticketCode: 'PTN-2026-0005',
          category: 'โปรแกรมมีปัญหา',
          reporterName: 'นางสาวอารียา แวเด็ง',
          isAnonymous: false,
          location: 'อาคาร 2 ห้องคอมพิวเตอร์ 201',
          assetNumber: 'PTN-COM-201-03',
          description: 'โปรแกรมชุดเอกสารปิดตัวเองอัตโนมัติทุกครั้งที่กดบันทึกไฟล์',
          urgency: 'low',
          status: 'completed',
          assignedTechnicianId: t2,
          createdAt: new Date(now - 5 * 24 * 60 * 60 * 1000),
        },
        {
          ticketCode: 'PTN-2026-0006',
          category: 'เครื่องคอมพิวเตอร์ทำงานช้า',
          reporterName: '',
          isAnonymous: true,
          location: 'ห้องสมุดวิทยบริการ โซนสืบค้น 4',
          assetNumber: 'PTN-LIB-004',
          description: 'เปิดเบราว์เซอร์ใช้เวลานานมากและเครื่องค้างบ่อยขณะใช้งาน',
          urgency: 'low',
          status: 'accepted',
          assignedTechnicianId: t1,
          createdAt: new Date(now - 1 * 24 * 60 * 60 * 1000),
        },
      ];

      for (const item of seedTickets) {
        const [inserted] = await db
          .insert(tickets)
          .values({
            ticketCode: item.ticketCode,
            category: item.category,
            reporterName: item.reporterName,
            isAnonymous: item.isAnonymous,
            location: item.location,
            assetNumber: item.assetNumber,
            description: item.description,
            urgency: item.urgency,
            status: item.status,
            assignedTechnicianId: item.assignedTechnicianId,
            createdAt: item.createdAt,
            updatedAt: item.createdAt,
          })
          .returning();

        await db.insert(repairUpdates).values({
          ticketId: inserted.id,
          status: 'pending',
          note: 'รับแจ้งปัญหาเข้าสู่ระบบเรียบร้อยแล้ว รอเจ้าหน้าที่ตรวจสอบ',
          updatedByName: item.isAnonymous
            ? 'ผู้แจ้งไม่ระบุตัวตน'
            : item.reporterName || 'ระบบ IT Care Ptnicec',
          createdAt: item.createdAt,
        });

        if (item.status !== 'pending') {
          await db.insert(repairUpdates).values({
            ticketId: inserted.id,
            status: 'accepted',
            note: 'เจ้าหน้าที่ศูนย์คอมพิวเตอร์รับเรื่องและมอบหมายช่างตรวจสอบหน้างานแล้ว',
            updatedByName: 'ผู้ดูแลระบบศูนย์คอมพิวเตอร์',
            createdAt: new Date(item.createdAt.getTime() + 2 * 60 * 60 * 1000),
          });
        }

        if (item.status === 'in_progress') {
          await db.insert(repairUpdates).values({
            ticketId: inserted.id,
            status: 'in_progress',
            note: 'กำลังทดสอบชุดจ่ายไฟ (Power Supply) และตรวจสอบเมนบอร์ด',
            updatedByName: 'นายสมชาย รักงาน',
            createdAt: new Date(item.createdAt.getTime() + 5 * 60 * 60 * 1000),
          });
        } else if (item.status === 'waiting_parts') {
          await db.insert(repairUpdates).values({
            ticketId: inserted.id,
            status: 'waiting_parts',
            note: 'อยู่ระหว่างเบิกชุดลูกยางดึงกระดาษ (Pickup Roller) จากงานพัสดุ',
            updatedByName: 'นายสมชาย รักงาน',
            createdAt: new Date(item.createdAt.getTime() + 6 * 60 * 60 * 1000),
          });
        } else if (item.status === 'completed') {
          await db.insert(repairUpdates).values({
            ticketId: inserted.id,
            status: 'completed',
            note: 'แก้ไขและทดสอบการใช้งานเรียบร้อยแล้ว เครื่องพร้อมใช้งานตามปกติ',
            updatedByName: 'นางสาวนิรันดร์ สายเครือข่าย',
            createdAt: new Date(item.createdAt.getTime() + 8 * 60 * 60 * 1000),
          });
        }
      }
    }
  } catch (error) {
    console.error('Seed helper skipped:', error);
  }
}
