import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';
import { v4 as uuid } from 'uuid';
import { DATA_DIR } from '../store.js';

export const AVATARS_DIR = path.join(DATA_DIR, 'avatars');
const USERS_DB_PATH = path.join(DATA_DIR, 'users_db.json');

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
  isGuest: boolean;
  createdAt: string;
  lastSeenAt: string;
}

interface StoredUser extends AuthUser {
  passwordHash: string;
  salt: string;
}

interface SessionRecord {
  userId: string;
  expiresAt: string;
}

interface UsersDbState {
  users: StoredUser[];
  sessions: Record<string, SessionRecord>;
}

export function ensureAuthDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(AVATARS_DIR, { recursive: true });
}

function readUsersDb(): UsersDbState {
  ensureAuthDirectories();
  if (!fs.existsSync(USERS_DB_PATH)) {
    return { users: [], sessions: {} };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(USERS_DB_PATH, 'utf8')) as Partial<UsersDbState>;
    return {
      users: Array.isArray(raw.users) ? raw.users : [],
      sessions: raw.sessions && typeof raw.sessions === 'object' ? raw.sessions : {},
    };
  } catch {
    return { users: [], sessions: {} };
  }
}

function writeUsersDb(db: UsersDbState): void {
  ensureAuthDirectories();
  const tmpPath = `${USERS_DB_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, USERS_DB_PATH);
}

function toPublicUser(u: StoredUser): AuthUser {
  const { passwordHash: _h, salt: _s, ...pub } = u;
  return pub;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function issueSession(db: UsersDbState, userId: string): string {
  const now = Date.now();
  // Prune expired sessions lazily
  for (const [tok, rec] of Object.entries(db.sessions)) {
    if (new Date(rec.expiresAt).getTime() < now) {
      delete db.sessions[tok];
    }
  }
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[token] = {
    userId,
    expiresAt: new Date(now + 30 * 24 * 3600 * 1000).toISOString(),
  };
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

export function registerUser(input: {
  username: string;
  email?: string;
  password: string;
  displayName?: string;
  role?: string;
  bio?: string;
  avatarEmoji?: string;
  avatarColor?: string;
}): { user: AuthUser; token: string } {
  const username = (input.username || '').trim().toLowerCase();
  const email = (input.email || '').trim().toLowerCase();
  const password = input.password || '';

  if (!/^[a-z0-9._-]{3,28}$/.test(username)) {
    throw new Error('Tên đăng nhập cần từ 3–28 ký tự (chữ thường, số, ., _, -).');
  }
  if (password.length < 6) {
    throw new Error('Mật khẩu cần ít nhất 6 ký tự.');
  }

  const db = readUsersDb();
  if (db.users.some((u) => u.username === username)) {
    throw new Error('Tên đăng nhập đã được sử dụng.');
  }
  if (email && db.users.some((u) => u.email && u.email === email)) {
    throw new Error('Email này đã đăng ký tài khoản khác.');
  }

  const now = new Date().toISOString();
  const idx = db.users.length;
  const salt = crypto.randomBytes(16).toString('hex');
  const user: StoredUser = {
    userId: uuid(),
    username,
    email,
    displayName: (input.displayName || username).trim().slice(0, 48),
    role: (input.role || 'Creator Studio').trim().slice(0, 42),
    bio: (input.bio || 'Thành viên chính thức trên Lumina Connect').trim().slice(0, 220),
    avatarEmoji: (input.avatarEmoji || AVATAR_EMOJIS[idx % AVATAR_EMOJIS.length]).slice(0, 8),
    avatarColor: input.avatarColor || AVATAR_COLORS[idx % AVATAR_COLORS.length],
    coverGradient: COVER_GRADIENTS[idx % COVER_GRADIENTS.length],
    isGuest: false,
    createdAt: now,
    lastSeenAt: now,
    salt,
    passwordHash: hashPassword(password, salt),
  };

  db.users.unshift(user);
  const token = issueSession(db, user.userId);
  writeUsersDb(db);
  return { user: toPublicUser(user), token };
}

export function loginUser(identifier: string, password: string): { user: AuthUser; token: string } {
  const needle = (identifier || '').trim().toLowerCase();
  if (!needle || !password) {
    throw new Error('Vui lòng nhập tên đăng nhập/email và mật khẩu.');
  }
  const db = readUsersDb();
  const user = db.users.find(
    (u) => !u.isGuest && (u.username === needle || (u.email && u.email === needle)),
  );
  if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
    throw new Error('Sai tài khoản hoặc mật khẩu.');
  }

  user.lastSeenAt = new Date().toISOString();
  const token = issueSession(db, user.userId);
  writeUsersDb(db);
  return { user: toPublicUser(user), token };
}

export function createGuestUser(displayName?: string): { user: AuthUser; token: string } {
  const db = readUsersDb();
  const num = Math.floor(1000 + Math.random() * 9000);
  const now = new Date().toISOString();
  const salt = crypto.randomBytes(16).toString('hex');
  const user: StoredUser = {
    userId: uuid(),
    username: `guest_${num}_${Date.now().toString(36).slice(-4)}`,
    email: '',
    displayName: (displayName || `Khách Studio #${num}`).trim().slice(0, 48),
    role: 'Khách Trải Nghiệm',
    bio: 'Trải nghiệm nhanh Lumina Studio & Cộng đồng',
    avatarEmoji: AVATAR_EMOJIS[num % AVATAR_EMOJIS.length],
    avatarColor: AVATAR_COLORS[num % AVATAR_COLORS.length],
    coverGradient: COVER_GRADIENTS[num % COVER_GRADIENTS.length],
    isGuest: true,
    createdAt: now,
    lastSeenAt: now,
    salt,
    passwordHash: hashPassword(uuid(), salt),
  };
  db.users.unshift(user);
  const token = issueSession(db, user.userId);
  writeUsersDb(db);
  return { user: toPublicUser(user), token };
}

export function getUserByToken(token: string | null): AuthUser | null {
  if (!token) return null;
  const db = readUsersDb();
  const sess = db.sessions[token];
  if (!sess) return null;
  if (new Date(sess.expiresAt).getTime() < Date.now()) {
    delete db.sessions[token];
    writeUsersDb(db);
    return null;
  }
  const user = db.users.find((u) => u.userId === sess.userId);
  return user ? toPublicUser(user) : null;
}

export function revokeSession(token: string | null): void {
  if (!token) return;
  const db = readUsersDb();
  if (db.sessions[token]) {
    delete db.sessions[token];
    writeUsersDb(db);
  }
}

export function updateAuthUser(
  userId: string,
  patch: Partial<
    Pick<
      AuthUser,
      'displayName' | 'role' | 'bio' | 'avatarEmoji' | 'avatarColor' | 'avatarUrl' | 'coverGradient'
    >
  >,
): AuthUser | null {
  const db = readUsersDb();
  const user = db.users.find((u) => u.userId === userId);
  if (!user) return null;

  if (typeof patch.displayName === 'string' && patch.displayName.trim()) {
    user.displayName = patch.displayName.trim().slice(0, 48);
  }
  if (typeof patch.role === 'string') {
    user.role = patch.role.trim().slice(0, 42) || 'Creator Studio';
  }
  if (typeof patch.bio === 'string') {
    user.bio = patch.bio.trim().slice(0, 220);
  }
  if (typeof patch.avatarEmoji === 'string' && patch.avatarEmoji.trim()) {
    user.avatarEmoji = patch.avatarEmoji.trim().slice(0, 8);
  }
  if (typeof patch.avatarColor === 'string' && patch.avatarColor.trim()) {
    user.avatarColor = patch.avatarColor.trim().slice(0, 24);
  }
  if (patch.avatarUrl !== undefined) {
    user.avatarUrl = patch.avatarUrl || undefined;
  }
  if (typeof patch.coverGradient === 'string' && patch.coverGradient.trim()) {
    user.coverGradient = patch.coverGradient.trim();
  }
  user.lastSeenAt = new Date().toISOString();
  writeUsersDb(db);
  return toPublicUser(user);
}

export function deleteAuthUser(userId: string): boolean {
  const db = readUsersDb();
  const before = db.users.length;
  db.users = db.users.filter((u) => u.userId !== userId);
  for (const [tok, rec] of Object.entries(db.sessions)) {
    if (rec.userId === userId) delete db.sessions[tok];
  }
  if (db.users.length !== before) {
    writeUsersDb(db);
    return true;
  }
  return false;
}
