import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

// Session signing key: read from process.env with a cryptographically strong ephemeral fallback
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  role: 'user' | 'creator' | 'admin';
  status: 'active' | 'suspended';
  is_verified: number;
  created_at: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser | null;
      sessionTokenHash?: string | null;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || storedHash.startsWith('!') || !storedHash.includes(':')) {
    return false;
  }
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function hashToken(rawToken: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(rawToken).digest('hex');
}

export function createSession(userId: string): { token: string; expiresAt: string } {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const id = `ses_${crypto.randomUUID()}`;
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  db.prepare(
    'INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)'
  ).run(id, userId, tokenHash, expiresAt);

  return { token: rawToken, expiresAt };
}

export function revokeSessionByHash(tokenHash: string): void {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export function revokeAllUserSessions(userId: string): void {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 && token.length < 512 ? token : null;
}

export function verifySessionToken(rawToken: string | null | undefined): {
  user: AuthUser;
  tokenHash: string;
} | null {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length >= 512) {
    return null;
  }

  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT u.id, u.username, u.email, u.display_name, u.avatar_url, u.bio, u.role, u.status, u.is_verified, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as (AuthUser & { expires_at: string }) | undefined;

  if (!row) return null;

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    revokeSessionByHash(tokenHash);
    return null;
  }

  if (row.status === 'suspended') {
    return null;
  }

  return {
    tokenHash,
    user: {
      id: row.id,
      username: row.username,
      email: row.email,
      display_name: row.display_name,
      avatar_url: row.avatar_url,
      bio: row.bio,
      role: row.role,
      status: row.status,
      is_verified: row.is_verified,
      created_at: row.created_at,
    },
  };
}

export function attachAuthUser(req: Request, _res: Response, next: NextFunction): void {
  req.user = null;
  req.sessionTokenHash = null;

  const rawToken = extractBearerToken(req);
  const verified = verifySessionToken(rawToken);
  if (verified) {
    req.user = verified.user;
    req.sessionTokenHash = verified.tokenHash;
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  if (req.user.status !== 'active') {
    res.status(403).json({ error: 'Your account is currently suspended.' });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator permission required.' });
    return;
  }
  next();
}

export function getAdminSetupStatus(): {
  hasEnvPasscode: boolean;
  isClaimed: boolean;
  hasAnyAdmin: boolean;
} {
  const envPass = process.env.ADMIN_PASSCODE?.trim() ?? '';
  const hasEnvPasscode = envPass.length > 0;
  const claimedRow = db
    .prepare("SELECT value FROM platform_settings WHERE key = 'admin_passcode_hash'")
    .get() as { value: string } | undefined;
  const adminCountRow = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin' AND status = 'active'")
    .get() as { cnt: number };

  return {
    hasEnvPasscode,
    isClaimed: Boolean(claimedRow),
    hasAnyAdmin: adminCountRow.cnt > 0,
  };
}

export function verifyEnvAdminPasscode(input: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (!envPass) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(envPass);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyClaimedAdminPasscode(input: string): boolean {
  const row = db
    .prepare("SELECT value FROM platform_settings WHERE key = 'admin_passcode_hash'")
    .get() as { value: string } | undefined;
  if (!row) return false;
  return verifyPassword(input, row.value);
}

export function claimFirstRunAdminPasscode(passcode: string): boolean {
  const hash = hashPassword(passcode);
  const result = db
    .prepare(
      "INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('admin_passcode_hash', ?)"
    )
    .run(hash);
  return result.changes > 0;
}
