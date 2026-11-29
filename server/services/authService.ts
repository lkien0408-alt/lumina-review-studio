import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';
import { v4 as uuid } from 'uuid';
import { dbExecute, dbQueryOne } from '../db/database.js';
import { DATA_DIR } from '../store.js';
import { upsertCommunityProfile } from './communityStore.js';
import { consumeUserQuota, type QuotaBucket, type UserPlan } from './quotaService.js';

export const AVATARS_DIR = path.join(DATA_DIR, 'avatars');
export const PERMANENT_ADMIN_EMAIL = 'lkien0408@gmail.com';

export function isAdminIdentity(username?: string | null, email?: string | null): boolean {
  const e = (email || '').trim().toLowerCase();
  const u = (username || '').trim().toLowerCase();
  const envEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminUsername = (process.env.ADMIN_USERNAME || 'kienlt').trim().toLowerCase();
  if (e && (e === PERMANENT_ADMIN_EMAIL || (envEmail && e === envEmail))) {
    return true;
  }
  if (u && adminUsername && u === adminUsername) {
    return true;
  }
  return false;
}

const COVER_GRADIENTS = [
  'linear-gradient(135deg, #0071E3 0%, #4F46E5 100%)',
  'linear-gradient(135deg, #EC4899 0%, #F59E0B 100%)',
  'linear-gradient(135deg, #10B981 0%, #06B6D4 100%)',
  'linear-gradient(135deg, #6366F1 0%, #EC4899 100%)',
];
const AVATAR_EMOJIS = ['🦊', '⚡', '🎬', '🎙️', '🚀', '✨', '🎧', '🐯'];
const AVATAR_COLORS = ['#0071E3', '#5856D6', '#10B981', '#EC4899', '#F59E0B', '#06B6D4'];

export interface AuthUser {
  userId: string;
  username: string;
  email: string;
  displayName: string;
  role: string;
  bio: string;
  avatarEmoji: string;
  avatarColor: string;
  avatarUrl?: string;
  coverGradient: string;
  plan: UserPlan;
  isGuest: boolean;
  createdAt: string;
  lastSeenAt: string;
}

export interface AuthedRequest extends express.Request {
  authUser?: AuthUser;
}

interface UserRow {
  user_id: string;
  username: string;
  email: string;
  display_name: string;
  role: string;
  bio: string;
  avatar_emoji: string;
  avatar_color: string;
  avatar_url: string | null;
  cover_gradient: string;
  plan: UserPlan;
  is_guest: number | boolean;
  is_bot: number | boolean;
  password_hash: string;
  salt: string;
  created_at: string;
  last_seen_at: string;
}

export function ensureAuthDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(AVATARS_DIR, { recursive: true });
}

function rowToAuthUser(row: UserRow): AuthUser {
  const forceAdmin = !Number(row.is_bot) && isAdminIdentity(row.username, row.email);
  const isGuest = forceAdmin ? false : Boolean(Number(row.is_guest));
  const plan: UserPlan = forceAdmin
    ? 'admin'
    : row.plan === 'admin' || row.plan === 'pro' || row.plan === 'free' || row.plan === 'guest'
      ? row.plan
      : isGuest
        ? 'guest'
        : 'free';

  return {
    userId: row.user_id,
    username: row.username,
    email: row.email || '',
    displayName: row.display_name,
    role: row.role,
    bio: row.bio,
    avatarEmoji: row.avatar_emoji,
    avatarColor: row.avatar_color,
    avatarUrl: row.avatar_url || undefined,
    coverGradient: row.cover_gradient,
    plan,
    isGuest,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
  };
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  if (!storedHash || !salt) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

async function issueSession(userId: string): Promise<string> {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  await dbExecute('DELETE FROM sessions WHERE expires_at < ?', [nowIso]);

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(now + 30 * 24 * 3600 * 1000).toISOString();
  await dbExecute(
    'INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
    [token, userId, expiresAt, nowIso],
  );
  return token;
}

export function extractTokenFromRequest(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t) return t;
  }
  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader === 'string') {
    for (const part of cookieHeader.split(';')) {
      const [k, ...rest] = part.trim().split('=');
      if (k === 'lumina_session') {
        const val = decodeURIComponent(rest.join('=') || '').trim();
        if (val) return val;
      }
    }
  }
  return null;
}

async function syncUserCommunityProfile(user: AuthUser): Promise<void> {
  await upsertCommunityProfile({
    userId: user.userId,
    displayName: user.displayName,
    avatarEmoji: user.avatarEmoji,
    avatarColor: user.avatarColor,
    avatarUrl: user.avatarUrl,
    role: user.role,
    bio: user.bio,
    isBot: false,
    lastSeenAt: user.lastSeenAt,
    createdAt: user.createdAt,
  }).catch(() => {});
}

export async function registerUser(input: {
  username: string;
  email?: string;
  password: string;
  displayName?: string;
  role?: string;
  bio?: string;
  avatarEmoji?: string;
  avatarColor?: string;
}): Promise<{ user: AuthUser; token: string }> {
  const username = (input.username || '').trim().toLowerCase();
  const email = (input.email || '').trim().toLowerCase();
  const password = input.password || '';

  if (!/^[a-z0-9._-]{3,28}$/.test(username)) {
    throw new Error('Tên đăng nhập cần từ 3–28 ký tự (chữ thường, số, ., _, -).');
  }
  if (password.length < 6) {
    throw new Error('Mật khẩu cần ít nhất 6 ký tự.');
  }

  const existingByName = await dbQueryOne<{ user_id: string }>(
    'SELECT user_id FROM users WHERE username = ?',
    [username],
  );
  if (existingByName) {
    throw new Error('Tên đăng nhập đã được sử dụng.');
  }

  if (email) {
    const existingByEmail = await dbQueryOne<{ user_id: string }>(
      "SELECT user_id FROM users WHERE email = ? AND email != ''",
      [email],
    );
    if (existingByEmail) {
      throw new Error('Email này đã đăng ký tài khoản khác.');
    }
  }

  const countRow = await dbQueryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users');
  const idx = Number(countRow?.cnt ?? 0);
  const now = new Date().toISOString();
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);
  const plan: UserPlan = isAdminIdentity(username, email) ? 'admin' : 'free';

  const user: AuthUser = {
    userId: uuid(),
    username,
    email,
    displayName: (input.displayName || username).trim().slice(0, 48),
    role: (input.role || 'Creator Studio').trim().slice(0, 42),
    bio: (input.bio || 'Thành viên chính thức trên Lumina Connect').trim().slice(0, 220),
    avatarEmoji: (input.avatarEmoji || AVATAR_EMOJIS[idx % AVATAR_EMOJIS.length]).slice(0, 8),
    avatarColor: input.avatarColor || AVATAR_COLORS[idx % AVATAR_COLORS.length],
    coverGradient: COVER_GRADIENTS[idx % COVER_GRADIENTS.length],
    plan,
    isGuest: false,
    createdAt: now,
    lastSeenAt: now,
  };

  await dbExecute(
    `INSERT INTO users (
       user_id, username, email, display_name, role, bio, avatar_emoji, avatar_color,
       avatar_url, cover_gradient, plan, is_guest, is_bot, password_hash, salt, created_at, last_seen_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 0, 0, ?, ?, ?, ?)`,
    [
      user.userId,
      user.username,
      user.email,
      user.displayName,
      user.role,
      user.bio,
      user.avatarEmoji,
      user.avatarColor,
      user.coverGradient,
      user.plan,
      passwordHash,
      salt,
      user.createdAt,
      user.lastSeenAt,
    ],
  );

  const token = await issueSession(user.userId);
  await syncUserCommunityProfile(user);
  return { user, token };
}

export async function loginUser(
  identifier: string,
  password: string,
): Promise<{ user: AuthUser; token: string }> {
  const needle = (identifier || '').trim().toLowerCase();
  if (!needle || !password) {
    throw new Error('Vui lòng nhập tên đăng nhập/email và mật khẩu.');
  }

  const row = await dbQueryOne<UserRow>(
    `SELECT * FROM users
     WHERE is_guest = 0 AND is_bot = 0 AND (username = ? OR (email != '' AND email = ?))
     LIMIT 1`,
    [needle, needle],
  );
  if (!row || !verifyPassword(password, row.salt, row.password_hash)) {
    throw new Error('Sai tài khoản hoặc mật khẩu.');
  }

  const now = new Date().toISOString();
  const forceAdmin = isAdminIdentity(row.username, row.email);
  if (forceAdmin && row.plan !== 'admin') {
    await dbExecute(
      "UPDATE users SET plan = 'admin', is_guest = 0, last_seen_at = ? WHERE user_id = ?",
      [now, row.user_id],
    );
  } else {
    await dbExecute('UPDATE users SET last_seen_at = ? WHERE user_id = ?', [now, row.user_id]);
  }
  const user = rowToAuthUser({ ...row, ...(forceAdmin ? { plan: 'admin', is_guest: 0 } : {}), last_seen_at: now });
  const token = await issueSession(user.userId);
  await syncUserCommunityProfile(user);
  return { user, token };
}

export async function createGuestUser(
  displayName?: string,
): Promise<{ user: AuthUser; token: string }> {
  const num = Math.floor(1000 + Math.random() * 9000);
  const now = new Date().toISOString();
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(uuid(), salt);
  const user: AuthUser = {
    userId: uuid(),
    username: `guest_${num}_${Date.now().toString(36).slice(-4)}`,
    email: '',
    displayName: (displayName || `Khách Studio #${num}`).trim().slice(0, 48),
    role: 'Khách Trải Nghiệm',
    bio: 'Trải nghiệm nhanh Lumina Studio & Cộng đồng',
    avatarEmoji: AVATAR_EMOJIS[num % AVATAR_EMOJIS.length],
    avatarColor: AVATAR_COLORS[num % AVATAR_COLORS.length],
    coverGradient: COVER_GRADIENTS[num % COVER_GRADIENTS.length],
    plan: 'guest',
    isGuest: true,
    createdAt: now,
    lastSeenAt: now,
  };

  await dbExecute(
    `INSERT INTO users (
       user_id, username, email, display_name, role, bio, avatar_emoji, avatar_color,
       avatar_url, cover_gradient, plan, is_guest, is_bot, password_hash, salt, created_at, last_seen_at
     ) VALUES (?, ?, '', ?, ?, ?, ?, ?, NULL, ?, 'guest', 1, 0, ?, ?, ?, ?)`,
    [
      user.userId,
      user.username,
      user.displayName,
      user.role,
      user.bio,
      user.avatarEmoji,
      user.avatarColor,
      user.coverGradient,
      passwordHash,
      salt,
      user.createdAt,
      user.lastSeenAt,
    ],
  );

  const token = await issueSession(user.userId);
  await syncUserCommunityProfile(user);
  return { user, token };
}

export async function getUserByToken(token: string | null): Promise<AuthUser | null> {
  if (!token) return null;
  const row = await dbQueryOne<UserRow & { expires_at: string }>(
    `SELECT u.*, s.expires_at
     FROM sessions s
     JOIN users u ON u.user_id = s.user_id
     WHERE s.token = ?
     LIMIT 1`,
    [token],
  );
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await dbExecute('DELETE FROM sessions WHERE token = ?', [token]);
    return null;
  }
  return rowToAuthUser(row);
}

export async function getRequestAuthUser(req: express.Request): Promise<AuthUser | null> {
  const cached = (req as AuthedRequest).authUser;
  if (cached) return cached;
  const token = extractTokenFromRequest(req);
  const user = await getUserByToken(token);
  if (user) {
    (req as AuthedRequest).authUser = user;
  }
  return user;
}

export async function revokeSession(token: string | null): Promise<void> {
  if (!token) return;
  await dbExecute('DELETE FROM sessions WHERE token = ?', [token]);
}

export async function updateAuthUser(
  userId: string,
  patch: Partial<
    Pick<
      AuthUser,
      'displayName' | 'role' | 'bio' | 'avatarEmoji' | 'avatarColor' | 'avatarUrl' | 'coverGradient'
    >
  >,
): Promise<AuthUser | null> {
  const row = await dbQueryOne<UserRow>('SELECT * FROM users WHERE user_id = ?', [userId]);
  if (!row) return null;

  const displayName =
    typeof patch.displayName === 'string' && patch.displayName.trim()
      ? patch.displayName.trim().slice(0, 48)
      : row.display_name;
  const role =
    typeof patch.role === 'string'
      ? patch.role.trim().slice(0, 42) || 'Creator Studio'
      : row.role;
  const bio = typeof patch.bio === 'string' ? patch.bio.trim().slice(0, 220) : row.bio;
  const avatarEmoji =
    typeof patch.avatarEmoji === 'string' && patch.avatarEmoji.trim()
      ? patch.avatarEmoji.trim().slice(0, 8)
      : row.avatar_emoji;
  const avatarColor =
    typeof patch.avatarColor === 'string' && patch.avatarColor.trim()
      ? patch.avatarColor.trim().slice(0, 24)
      : row.avatar_color;
  const avatarUrl = patch.avatarUrl !== undefined ? patch.avatarUrl || null : row.avatar_url;
  const coverGradient =
    typeof patch.coverGradient === 'string' && patch.coverGradient.trim()
      ? patch.coverGradient.trim()
      : row.cover_gradient;
  const now = new Date().toISOString();

  await dbExecute(
    `UPDATE users SET
       display_name = ?, role = ?, bio = ?, avatar_emoji = ?,
       avatar_color = ?, avatar_url = ?, cover_gradient = ?, last_seen_at = ?
     WHERE user_id = ?`,
    [displayName, role, bio, avatarEmoji, avatarColor, avatarUrl, coverGradient, now, userId],
  );

  const updated = rowToAuthUser({
    ...row,
    display_name: displayName,
    role,
    bio,
    avatar_emoji: avatarEmoji,
    avatar_color: avatarColor,
    avatar_url: avatarUrl,
    cover_gradient: coverGradient,
    last_seen_at: now,
  });
  await syncUserCommunityProfile(updated);
  return updated;
}

export async function deleteAuthUser(userId: string): Promise<boolean> {
  const res = await dbExecute('DELETE FROM users WHERE user_id = ?', [userId]);
  return res.changes > 0;
}

export function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): void {
  getRequestAuthUser(req)
    .then((user) => {
      if (!user) {
        res.status(401).json({
          ok: false,
          code: 'AUTH_REQUIRED',
          message: 'Vui lòng đăng nhập để sử dụng Lumina AI Studio & Cộng đồng.',
        });
        return;
      }
      (req as AuthedRequest).authUser = user;
      next();
    })
    .catch((err) => next(err));
}

export function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): void {
  getRequestAuthUser(req)
    .then((user) => {
      if (!user) {
        res.status(401).json({
          ok: false,
          code: 'AUTH_REQUIRED',
          message: 'Vui lòng đăng nhập tài khoản quản trị viên.',
        });
        return;
      }
      if (user.plan !== 'admin' && !isAdminIdentity(user.username, user.email)) {
        res.status(403).json({
          ok: false,
          code: 'ADMIN_REQUIRED',
          message: 'Chỉ tài khoản quản trị viên (Admin) mới có quyền truy cập và thay đổi mục này.',
        });
        return;
      }
      (req as AuthedRequest).authUser = { ...user, plan: 'admin', isGuest: false };
      next();
    })
    .catch((err) => next(err));
}

export function requireQuota(costs: Partial<Record<QuotaBucket, number>>) {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    getRequestAuthUser(req)
      .then(async (user) => {
        if (!user) {
          res.status(401).json({
            ok: false,
            code: 'AUTH_REQUIRED',
            message: 'Vui lòng đăng nhập để sử dụng tính năng AI & dựng video.',
          });
          return;
        }
        const check = await consumeUserQuota(user, costs);
        if (!check.ok) {
          res.status(429).json({
            ok: false,
            code: 'QUOTA_EXCEEDED',
            message: check.message,
            quota: check.quota,
          });
          return;
        }
        res.setHeader('X-Lumina-Quota-Updated', '1');
        next();
      })
      .catch((err) => next(err));
  };
}
