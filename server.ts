import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  announcements,
  profiles,
  repairUpdates,
  technicians,
  ticketImages,
  tickets,
} from './src/db/schema.ts';
import {
  checkAntiSpam,
  createSessionForProfile,
  createTicketWithImages,
  getAdminDashboardData,
  getAdminPasscodeStatus,
  getPublicSummaryStats,
  getPublicTicketByCode,
  getSystemSetting,
  getTicketsByReporterProfile,
  revokeSessionToken,
  seedInitialDataIfEmpty,
  setSystemSetting,
  updateTicketAdmin,
} from './src/db/queries.ts';
import {
  optionalAuth,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  getClientIp,
  hashPassword,
  isBootstrapAdminEmail,
  sha256Hex,
  timingSafeEqualString,
  verifyPassword,
} from './src/lib/security.ts';
import {
  buildTicketsCsv,
  detectImageMimeFromBytes,
  ISSUE_CATEGORIES,
  normalizeTicketCodeInput,
  STATUS_OPTIONS,
  URGENCY_OPTIONS,
  validateImageUploadMeta,
  type TicketStatus,
  type TicketUrgency,
} from './src/utils/itCareRules.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Security headers suitable for iframe preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 3 * 1024 * 1024,
    files: 5,
  },
});

const ADMIN_PASSCODE_KEY = 'admin_passcode_hash';

// Ensure initial sample records on first request (lazy, never crashes server startup)
let seedPromise: Promise<void> | null = null;
function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = seedInitialDataIfEmpty().catch((err) => {
      console.error('Lazy seed failed:', err);
      seedPromise = null;
    });
  }
  return seedPromise;
}

// ============================================================
// PUBLIC ENDPOINTS
// ============================================================

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/summary', async (_req: Request, res: Response) => {
  try {
    await ensureSeeded();
    const data = await getPublicSummaryStats();
    res.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'เกิดข้อผิดพลาดในการโหลดข้อมูล';
    res.status(500).json({ error: message });
  }
});

app.get('/api/tickets/track/:code', async (req: Request, res: Response) => {
  try {
    await ensureSeeded();
    const code = normalizeTicketCodeInput(String(req.params['code'] ?? ''));
    if (!code) {
      res.status(400).json({ error: 'กรุณาระบุหมายเลข Ticket' });
      return;
    }
    const ticket = await getPublicTicketByCode(code);
    if (!ticket) {
      res.status(404).json({ error: `ไม่พบรายการแจ้งซ่อมหมายเลข ${code}` });
      return;
    }
    res.json({ ticket });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถค้นหาข้อมูลได้';
    res.status(500).json({ error: message });
  }
});

app.get('/api/images/:id', async (req: Request, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid image ID' });
    return;
  }
  try {
    const [img] = await db
      .select({
        mimeType: ticketImages.mimeType,
        dataBase64: ticketImages.dataBase64,
      })
      .from(ticketImages)
      .where(eq(ticketImages.id, id))
      .limit(1);

    if (!img) {
      res.status(404).json({ error: 'Image not found' });
      return;
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    const safeMime = allowed.includes(img.mimeType) ? img.mimeType : 'application/octet-stream';
    const buffer = Buffer.from(img.dataBase64, 'base64');
    res.setHeader('Content-Type', safeMime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buffer);
  } catch (error) {
    console.error('Failed to serve image:', error);
    res.status(500).json({ error: 'ไม่สามารถโหลดรูปภาพได้' });
  }
});

const createTicketSchema = z.object({
  category: z.enum(ISSUE_CATEGORIES),
  reporterName: z.string().max(120).optional().default(''),
  isAnonymous: z
    .union([z.boolean(), z.string()])
    .transform((v) => v === true || v === 'true'),
  location: z.string().trim().min(2, 'กรุณาระบุห้อง / แผนก / อาคาร').max(180),
  assetNumber: z.string().max(80).optional().default(''),
  description: z.string().trim().min(5, 'กรุณาระบุรายละเอียดอาการเสียอย่างน้อย 5 ตัวอักษร').max(2000),
  urgency: z.enum(URGENCY_OPTIONS),
});

app.post(
  '/api/tickets',
  optionalAuth,
  (req, res, next) => {
    upload.array('images', 5)(req, res, (err: unknown) => {
      if (err) {
        res.status(400).json({
          error: 'ไฟล์รูปภาพไม่ถูกต้อง (สูงสุด 5 รูป ขนาดไม่เกินรูปละ 3 MB)',
        });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const parsed = createTicketSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ครบถ้วนหรือรูปแบบไม่ถูกต้อง';
        res.status(400).json({ error: firstIssue });
        return;
      }

      const data = parsed.data;
      const ip = getClientIp(req.headers, req.ip ?? 'unknown');
      const ipHash = sha256Hex(`ip:${ip}`);
      const dedupeHash = sha256Hex(
        `dedupe:${data.category}|${data.location.toLowerCase()}|${data.description.toLowerCase()}`,
      );

      const spamCheck = await checkAntiSpam(ipHash, dedupeHash);
      if (spamCheck.blocked) {
        res.status(429).json({ error: spamCheck.message });
        return;
      }

      // Validate uploaded files via both declared MIME and actual magic bytes
      const uploadedFiles = Array.isArray(req.files) ? req.files : [];
      const validatedImages: Array<{
        fileName: string;
        mimeType: string;
        sizeBytes: number;
        dataBase64: string;
      }> = [];

      for (const file of uploadedFiles) {
        const metaCheck = validateImageUploadMeta(file.mimetype, file.size, 3 * 1024 * 1024);
        if (!metaCheck.valid) {
          res.status(400).json({ error: metaCheck.reason });
          return;
        }
        const detectedMime = detectImageMimeFromBytes(new Uint8Array(file.buffer));
        if (!detectedMime) {
          res.status(400).json({ error: 'เนื้อหาไฟล์ไม่ใช่รูปภาพ JPG, PNG หรือ WEBP ที่ถูกต้อง' });
          return;
        }
        const safeName = path.basename(file.originalname || 'image').slice(0, 120);
        validatedImages.push({
          fileName: safeName,
          mimeType: detectedMime,
          sizeBytes: file.size,
          dataBase64: file.buffer.toString('base64'),
        });
      }

      const reporterName = data.isAnonymous
        ? ''
        : data.reporterName.trim() || req.profile?.fullName || '';

      const created = await createTicketWithImages({
        category: data.category,
        reporterProfileId: req.profile?.id ?? null,
        reporterName,
        isAnonymous: data.isAnonymous,
        location: data.location,
        assetNumber: data.assetNumber,
        description: data.description,
        urgency: data.urgency as TicketUrgency,
        reporterIpHash: ipHash,
        dedupeHash,
        images: validatedImages,
      });

      res.status(201).json({ ticket: created });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'ไม่สามารถบันทึกข้อมูลได้';
      res.status(500).json({ error: message });
    }
  },
);

// Handover SQL schema download (static in-repo file only)
app.get('/api/handover/schema.sql', (_req: Request, res: Response) => {
  const baseDir = path.resolve(__dirname, 'supabase');
  const sqlPath = path.resolve(baseDir, 'schema.sql');
  if (!sqlPath.startsWith(baseDir + path.sep) || !fs.existsSync(sqlPath)) {
    res.status(404).json({ error: 'ไม่พบไฟล์ schema.sql' });
    return;
  }
  res.setHeader('Content-Type', 'application/sql; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="it-care-ptnicec-supabase-schema.sql"');
  res.send(fs.readFileSync(sqlPath, 'utf8'));
});

// ============================================================
// USER AUTHENTICATION (Email/Password + Google OAuth Sync)
// ============================================================

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'กรุณาระบุชื่อ-นามสกุล').max(120),
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').max(160),
  password: z.string().min(8, 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร').max(120),
  department: z.string().max(120).optional().default(''),
  phone: z.string().max(40).optional().default(''),
});

app.post('/api/auth/register', async (req: Request, res: Response) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    if (existing[0]) {
      res.status(409).json({ error: 'อีเมลนี้มีบัญชีผู้ใช้งานอยู่แล้ว' });
      return;
    }

    // Security guarantee: public sign-up ALWAYS creates 'user' role (never admin)
    const passwordHash = hashPassword(parsed.data.password);
    const [created] = await db
      .insert(profiles)
      .values({
        email,
        passwordHash,
        fullName: parsed.data.fullName,
        department: parsed.data.department,
        phone: parsed.data.phone,
        role: 'user',
        authProvider: 'email',
      })
      .returning();

    const token = await createSessionForProfile(created.id, false);
    res.status(201).json({
      token,
      profile: {
        id: created.id,
        uid: created.uid,
        email: created.email,
        fullName: created.fullName,
        department: created.department ?? '',
        phone: created.phone ?? '',
        role: 'user',
        authProvider: created.authProvider,
        createdAt: created.createdAt,
      },
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'ไม่สามารถสมัครสมาชิกได้ในขณะนี้' });
  }
});

const loginSchema = z.object({
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').max(160),
  password: z.string().min(1, 'กรุณากรอกรหัสผ่าน').max(120),
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const [user] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
      return;
    }

    const token = await createSessionForProfile(user.id, false);
    res.json({
      token,
      profile: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        fullName: user.fullName,
        department: user.department ?? '',
        phone: user.phone ?? '',
        role: user.role === 'admin' ? 'admin' : 'user',
        authProvider: user.authProvider,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'ไม่สามารถเข้าสู่ระบบได้ในขณะนี้' });
  }
});

app.post('/api/auth/logout', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token && !token.includes('.')) {
      await revokeSessionToken(token);
    }
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  res.json({
    profile: req.profile,
    authMethod: req.authMethod,
  });
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'กรุณาระบุชื่อ-นามสกุล').max(120),
  department: z.string().max(120).optional().default(''),
  phone: z.string().max(40).optional().default(''),
});

app.patch('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
      return;
    }

    const [updated] = await db
      .update(profiles)
      .set({
        fullName: parsed.data.fullName,
        department: parsed.data.department,
        phone: parsed.data.phone,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, req.profile!.id))
      .returning();

    res.json({
      profile: {
        id: updated.id,
        uid: updated.uid,
        email: updated.email,
        fullName: updated.fullName,
        department: updated.department ?? '',
        phone: updated.phone ?? '',
        role: updated.role === 'admin' ? 'admin' : 'user',
        authProvider: updated.authProvider,
        createdAt: updated.createdAt,
      },
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'ไม่สามารถอัปเดตข้อมูลส่วนตัวได้' });
  }
});

app.get('/api/my-tickets', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await getTicketsByReporterProfile(req.profile!.id);
    res.json({ tickets: rows });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถโหลดประวัติการแจ้งซ่อมได้';
    res.status(500).json({ error: message });
  }
});

// ============================================================
// SEPARATE ADMIN PORTAL LOGIN & ONE-TIME FIRST-RUN CLAIM
// ============================================================

app.get('/api/auth/admin/status', async (_req: Request, res: Response) => {
  try {
    const status = await getAdminPasscodeStatus();
    res.json(status);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถตรวจสอบสถานะผู้ดูแลระบบได้';
    res.status(500).json({ error: message });
  }
});

const adminSetupSchema = z.object({
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').max(160),
  fullName: z.string().trim().min(2, 'กรุณาระบุชื่อผู้ดูแลระบบ').max(120),
  passcode: z.string().min(8, 'รหัสผ่านผู้ดูแลต้องมีอย่างน้อย 8 ตัวอักษร').max(120),
});

app.post('/api/auth/admin/setup', async (req: Request, res: Response) => {
  try {
    const status = await getAdminPasscodeStatus();
    if (!status.needsSetup) {
      res.status(403).json({
        error: 'ระบบผู้ดูแลถูกตั้งค่าไว้แล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านที่กำหนดไว้หรือบัญชี Google ผู้ดูแล',
      });
      return;
    }

    const parsed = adminSetupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const passHash = hashPassword(parsed.data.passcode);
    await setSystemSetting(ADMIN_PASSCODE_KEY, passHash);

    const [profile] = await db
      .insert(profiles)
      .values({
        email,
        passwordHash: passHash,
        fullName: parsed.data.fullName,
        department: 'งานศูนย์คอมพิวเตอร์และเครือข่าย',
        role: 'admin',
        authProvider: 'email',
      })
      .onConflictDoUpdate({
        target: profiles.email,
        set: {
          passwordHash: passHash,
          fullName: parsed.data.fullName,
          role: 'admin',
          updatedAt: new Date(),
        },
      })
      .returning();

    const token = await createSessionForProfile(profile.id, true);
    res.status(201).json({
      token,
      profile: {
        id: profile.id,
        uid: profile.uid,
        email: profile.email,
        fullName: profile.fullName,
        department: profile.department ?? '',
        phone: profile.phone ?? '',
        role: 'admin',
        authProvider: profile.authProvider,
        createdAt: profile.createdAt,
      },
    });
  } catch (error) {
    console.error('Admin setup error:', error);
    res.status(500).json({ error: 'ไม่สามารถตั้งค่าบัญชีผู้ดูแลระบบได้' });
  }
});

const adminLoginSchema = z.object({
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').max(160),
  passcode: z.string().min(1, 'กรุณากรอกรหัสผ่านผู้ดูแล').max(120),
});

app.post('/api/auth/admin/login', async (req: Request, res: Response) => {
  try {
    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const envPasscode = (process.env['ADMIN_PASSCODE'] ?? '').trim();

    if (envPasscode) {
      // Configured env ADMIN_PASSCODE overrides any claimed fallback hash
      if (!timingSafeEqualString(parsed.data.passcode, envPasscode)) {
        res.status(401).json({ error: 'รหัสผ่านผู้ดูแลระบบไม่ถูกต้อง' });
        return;
      }

      const [existing] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.email, email))
        .limit(1);

      let adminProfile = existing;
      if (!adminProfile) {
        const [created] = await db
          .insert(profiles)
          .values({
            email,
            fullName: email.split('@')[0] || 'ผู้ดูแลระบบ',
            department: 'งานศูนย์คอมพิวเตอร์',
            role: 'admin',
            authProvider: 'email',
          })
          .returning();
        adminProfile = created;
      } else if (adminProfile.role !== 'admin') {
        res.status(403).json({
          error: 'อีเมลนี้ไม่ได้รับสิทธิ์ผู้ดูแลระบบในฐานข้อมูล',
        });
        return;
      }

      const token = await createSessionForProfile(adminProfile.id, true);
      res.json({
        token,
        profile: {
          id: adminProfile.id,
          uid: adminProfile.uid,
          email: adminProfile.email,
          fullName: adminProfile.fullName,
          department: adminProfile.department ?? '',
          phone: adminProfile.phone ?? '',
          role: 'admin',
          authProvider: adminProfile.authProvider,
          createdAt: adminProfile.createdAt,
        },
      });
      return;
    }

    // Check DB user with role='admin' OR claimed admin_passcode_hash
    const [user] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    const dbClaimHash = await getSystemSetting(ADMIN_PASSCODE_KEY);
    const validUserPw = user?.passwordHash && verifyPassword(parsed.data.passcode, user.passwordHash);
    const validClaimPw = dbClaimHash && verifyPassword(parsed.data.passcode, dbClaimHash);

    if (!user || user.role !== 'admin' || (!validUserPw && !validClaimPw)) {
      res.status(401).json({ error: 'อีเมลหรือรหัสผ่านผู้ดูแลระบบไม่ถูกต้อง หรือบัญชีไม่มีสิทธิ์ผู้ดูแล' });
      return;
    }

    const token = await createSessionForProfile(user.id, true);
    res.json({
      token,
      profile: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        fullName: user.fullName,
        department: user.department ?? '',
        phone: user.phone ?? '',
        role: 'admin',
        authProvider: user.authProvider,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({ error: 'ไม่สามารถเข้าสู่ระบบผู้ดูแลได้ในขณะนี้' });
  }
});

// ============================================================
// ADMIN PROTECTED ENDPOINTS
// ============================================================

app.get('/api/admin/dashboard', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const data = await getAdminDashboardData({
      search: String(req.query['search'] ?? ''),
      status: String(req.query['status'] ?? 'all'),
      urgency: String(req.query['urgency'] ?? 'all'),
    });
    res.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถโหลดแดชบอร์ดได้';
    res.status(500).json({ error: message });
  }
});

app.get('/api/admin/tickets/:code', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const code = normalizeTicketCodeInput(String(req.params['code'] ?? ''));
    const ticket = await getPublicTicketByCode(code);
    if (!ticket) {
      res.status(404).json({ error: 'ไม่พบรายการแจ้งซ่อมนี้' });
      return;
    }
    res.json({ ticket });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถโหลดรายละเอียดได้';
    res.status(500).json({ error: message });
  }
});

const updateTicketSchema = z.object({
  status: z.enum(STATUS_OPTIONS),
  assignedTechnicianId: z.number().int().positive().nullable().optional().default(null),
  note: z.string().max(1500).optional().default(''),
});

app.patch('/api/admin/tickets/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'รหัสรายการไม่ถูกต้อง' });
    return;
  }
  try {
    const parsed = updateTicketSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
      return;
    }

    const updated = await updateTicketAdmin(id, {
      status: parsed.data.status as TicketStatus,
      assignedTechnicianId: parsed.data.assignedTechnicianId,
      note: parsed.data.note,
      adminProfileId: req.profile!.id,
      adminName: req.profile!.fullName,
    });

    if (!updated) {
      res.status(404).json({ error: 'ไม่พบรายการแจ้งซ่อมที่ต้องการแก้ไข' });
      return;
    }
    res.json({ ticket: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถอัปเดตสถานะได้';
    res.status(500).json({ error: message });
  }
});

app.get('/api/admin/export.csv', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        ticketCode: tickets.ticketCode,
        category: tickets.category,
        location: tickets.location,
        assetNumber: tickets.assetNumber,
        reporterName: tickets.reporterName,
        isAnonymous: tickets.isAnonymous,
        urgency: tickets.urgency,
        status: tickets.status,
        technicianName: technicians.name,
        description: tickets.description,
        createdAt: tickets.createdAt,
      })
      .from(tickets)
      .leftJoin(technicians, eq(tickets.assignedTechnicianId, technicians.id))
      .orderBy(desc(tickets.createdAt));

    const csv = buildTicketsCsv(
      rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    );
    const filename = `it-care-ptnicec-tickets-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (error) {
    console.error('Export CSV failed:', error);
    res.status(500).json({ error: 'ไม่สามารถส่งออกไฟล์ CSV ได้' });
  }
});

// Admin: Users management
app.get('/api/admin/users', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: profiles.id,
        email: profiles.email,
        fullName: profiles.fullName,
        department: profiles.department,
        phone: profiles.phone,
        role: profiles.role,
        authProvider: profiles.authProvider,
        createdAt: profiles.createdAt,
      })
      .from(profiles)
      .orderBy(desc(profiles.createdAt));
    res.json({ users: rows });
  } catch (error) {
    console.error('List users error:', error);
    res.status(500).json({ error: 'ไม่สามารถโหลดรายชื่อผู้ใช้งานได้' });
  }
});

app.patch('/api/admin/users/:id/role', requireAdmin, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'รหัสผู้ใช้ไม่ถูกต้อง' });
    return;
  }
  const roleSchema = z.object({ role: z.enum(['user', 'admin']) });
  const parsed = roleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'บทบาทไม่ถูกต้อง' });
    return;
  }
  try {
    if (id === req.profile!.id && parsed.data.role !== 'admin') {
      res.status(400).json({ error: 'ไม่สามารถถอดสิทธิ์ผู้ดูแลของบัญชีที่กำลังใช้งานอยู่ได้' });
      return;
    }
    const [updated] = await db
      .update(profiles)
      .set({ role: parsed.data.role, updatedAt: new Date() })
      .where(eq(profiles.id, id))
      .returning({
        id: profiles.id,
        email: profiles.email,
        fullName: profiles.fullName,
        role: profiles.role,
      });
    if (!updated) {
      res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้งานนี้' });
      return;
    }
    res.json({ user: updated });
  } catch (error) {
    console.error('Update role error:', error);
    res.status(500).json({ error: 'ไม่สามารถอัปเดตสิทธิ์ผู้ใช้งานได้' });
  }
});

// Admin: Technicians CRUD
const technicianSchema = z.object({
  name: z.string().trim().min(2, 'กรุณาระบุชื่อช่าง').max(120),
  specialty: z.string().trim().min(2, 'กรุณาระบุความเชี่ยวชาญ').max(160),
  email: z.string().max(160).optional().default(''),
  phone: z.string().max(40).optional().default(''),
});

app.get('/api/admin/technicians', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db.select().from(technicians).orderBy(technicians.name);
    res.json({ technicians: rows });
  } catch (error) {
    console.error('List technicians error:', error);
    res.status(500).json({ error: 'ไม่สามารถโหลดรายชื่อช่างได้' });
  }
});

app.post('/api/admin/technicians', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = technicianSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
      return;
    }
    const [created] = await db.insert(technicians).values(parsed.data).returning();
    res.status(201).json({ technician: created });
  } catch (error) {
    console.error('Create technician error:', error);
    res.status(500).json({ error: 'ไม่สามารถเพิ่มข้อมูลช่างได้' });
  }
});

app.delete('/api/admin/technicians/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'รหัสช่างไม่ถูกต้อง' });
    return;
  }
  try {
    await db.delete(technicians).where(eq(technicians.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete technician error:', error);
    res.status(500).json({ error: 'ไม่สามารถลบข้อมูลช่างได้' });
  }
});

// Admin: Announcements CRUD
const announcementSchema = z.object({
  title: z.string().trim().min(3, 'กรุณาระบุหัวข้อข่าว').max(200),
  content: z.string().trim().min(5, 'กรุณาระบุเนื้อหาข่าว').max(3000),
  category: z.enum(['general', 'maintenance', 'urgent']).default('general'),
  isPublished: z.boolean().default(true),
});

app.get('/api/admin/announcements', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(announcements)
      .orderBy(desc(announcements.createdAt));
    res.json({ announcements: rows });
  } catch (error) {
    console.error('List announcements error:', error);
    res.status(500).json({ error: 'ไม่สามารถโหลดข่าวประชาสัมพันธ์ได้' });
  }
});

app.post('/api/admin/announcements', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = announcementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
      return;
    }
    const [created] = await db
      .insert(announcements)
      .values({
        ...parsed.data,
        authorProfileId: req.profile!.id,
      })
      .returning();
    res.status(201).json({ announcement: created });
  } catch (error) {
    console.error('Create announcement error:', error);
    res.status(500).json({ error: 'ไม่สามารถเพิ่มข่าวประชาสัมพันธ์ได้' });
  }
});

app.patch('/api/admin/announcements/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'รหัสข่าวไม่ถูกต้อง' });
    return;
  }
  try {
    const parsed = announcementSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'ข้อมูลไม่ถูกต้อง' });
      return;
    }
    const [updated] = await db
      .update(announcements)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(announcements.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'ไม่พบข่าวประชาสัมพันธ์นี้' });
      return;
    }
    res.json({ announcement: updated });
  } catch (error) {
    console.error('Update announcement error:', error);
    res.status(500).json({ error: 'ไม่สามารถอัปเดตข่าวประชาสัมพันธ์ได้' });
  }
});

app.delete('/api/admin/announcements/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'รหัสข่าวไม่ถูกต้อง' });
    return;
  }
  try {
    await db.delete(announcements).where(eq(announcements.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete announcement error:', error);
    res.status(500).json({ error: 'ไม่สามารถลบข่าวประชาสัมพันธ์ได้' });
  }
});

// Keep isBootstrapAdminEmail imported for visibility / future extensions
void isBootstrapAdminEmail;
void repairUpdates;

// ============================================================
// FRONTEND SERVING (Vite dev middleware or built dist/)
// ============================================================

async function startServer() {
  const port = Number(process.env['PORT'] ?? 3000);
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`IT Care Ptnicec server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
