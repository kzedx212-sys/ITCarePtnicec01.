import type { Request, Response, NextFunction } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { authSessions, profiles } from '../db/schema.ts';
import { isBootstrapAdminEmail, sha256Hex } from '../lib/security.ts';

export interface SafeProfile {
  id: number;
  uid: string | null;
  email: string;
  fullName: string;
  department: string;
  phone: string;
  role: 'user' | 'admin';
  authProvider: string;
  createdAt: Date;
}

export interface AuthRequest extends Request {
  profile?: SafeProfile;
  authMethod?: 'firebase' | 'session';
  isAdminPortalSession?: boolean;
}

function toSafeProfile(row: typeof profiles.$inferSelect): SafeProfile {
  return {
    id: row.id,
    uid: row.uid ?? null,
    email: row.email,
    fullName: row.fullName,
    department: row.department ?? '',
    phone: row.phone ?? '',
    role: row.role === 'admin' ? 'admin' : 'user',
    authProvider: row.authProvider,
    createdAt: row.createdAt,
  };
}

async function resolveAuth(req: AuthRequest): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return;
  }

  // 1) Try opaque server-verified PostgreSQL session token first (local email/password & admin portal)
  if (!token.includes('.')) {
    const tokenHash = sha256Hex(token);
    const now = new Date();
    const rows = await db
      .select({
        profile: profiles,
        isAdminPortal: authSessions.isAdminPortal,
      })
      .from(authSessions)
      .innerJoin(profiles, eq(authSessions.profileId, profiles.id))
      .where(and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, now)))
      .limit(1);

    if (rows[0]) {
      req.profile = toSafeProfile(rows[0].profile);
      req.authMethod = 'session';
      req.isAdminPortalSession = rows[0].isAdminPortal;
    }
    return;
  }

  // 2) Verify Firebase Google OAuth ID token cryptographically
  const decoded = await adminAuth.verifyIdToken(token);
  const email = (decoded.email ?? '').trim().toLowerCase();
  if (!email) {
    return;
  }

  const defaultRole: 'user' | 'admin' = isBootstrapAdminEmail(email) ? 'admin' : 'user';
  const fullName =
    (typeof decoded.name === 'string' && decoded.name.trim()) ||
    email.split('@')[0] ||
    'ผู้ใช้งาน';

  const existing = await db
    .select()
    .from(profiles)
    .where(eq(profiles.email, email))
    .limit(1);

  if (existing[0]) {
    const nextRole =
      existing[0].role === 'admin' || defaultRole === 'admin' ? 'admin' : 'user';
    const [updated] = await db
      .update(profiles)
      .set({
        uid: decoded.uid,
        role: nextRole,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, existing[0].id))
      .returning();
    req.profile = toSafeProfile(updated);
  } else {
    const [created] = await db
      .insert(profiles)
      .values({
        uid: decoded.uid,
        email,
        fullName,
        role: defaultRole,
        authProvider: 'google',
      })
      .onConflictDoUpdate({
        target: profiles.email,
        set: {
          uid: decoded.uid,
          updatedAt: new Date(),
        },
      })
      .returning();
    req.profile = toSafeProfile(created);
  }

  req.authMethod = 'firebase';
  req.isAdminPortalSession = req.profile.role === 'admin';
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    await resolveAuth(req);
  } catch (error) {
    console.warn('Optional auth verification skipped:', error instanceof Error ? error.message : 'invalid');
  }
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    await resolveAuth(req);
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(401).json({ error: 'เซสชันไม่ถูกต้องหรือหมดอายุ กรุณาเข้าสู่ระบบใหม่' });
    return;
  }

  if (!req.profile) {
    res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนดำเนินการ' });
    return;
  }
  next();
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    await resolveAuth(req);
  } catch (error) {
    console.error('Admin auth verification failed:', error);
    res.status(401).json({ error: 'เซสชันไม่ถูกต้องหรือหมดอายุ กรุณาเข้าสู่ระบบผู้ดูแลใหม่' });
    return;
  }

  if (!req.profile) {
    res.status(401).json({ error: 'กรุณาเข้าสู่ระบบผู้ดูแลระบบ' });
    return;
  }

  if (req.profile.role !== 'admin') {
    res.status(403).json({ error: 'บัญชีนี้ไม่มีสิทธิ์เข้าถึงระบบผู้ดูแล' });
    return;
  }
  next();
};
