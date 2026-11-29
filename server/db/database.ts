import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import pg from 'pg';
import { DATA_DIR, ensureDirectories } from '../store.js';

const { Pool } = pg;

export type DbDialect = 'postgres' | 'sqlite';

export interface DatabaseHealth {
  ok: boolean;
  dialect: DbDialect;
  label: string;
  tables: number;
  latencyMs: number;
  counts: {
    users: number;
    realUsers: number;
    bots: number;
    posts: number;
    comments: number;
    messages: number;
    projects: number;
  };
}

let sqliteDb: DatabaseSync | null = null;
let pgPool: pg.Pool | null = null;
let activeDialect: DbDialect = 'sqlite';
let initPromise: Promise<void> | null = null;
let pgWriteQueue: Promise<void> = Promise.resolve();

function convertPlaceholdersToPg(sql: string): string {
  let out = '';
  let idx = 1;
  let inSingleQuote = false;
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "'";
        i += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }
    if (ch === '?' && !inSingleQuote) {
      out += `$${idx}`;
      idx += 1;
    } else {
      out += ch;
    }
  }
  return out;
}

function normalizeSqlParams(params: unknown[] = []): SQLInputValue[] {
  return params.map((v) => {
    if (v === undefined || v === null) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'bigint') return v;
    if (ArrayBuffer.isView(v)) return v as NodeJS.ArrayBufferView;
    return JSON.stringify(v);
  });
}

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'Creator Studio',
    bio TEXT NOT NULL DEFAULT '',
    avatar_emoji TEXT NOT NULL DEFAULT '🎬',
    avatar_color TEXT NOT NULL DEFAULT '#0071E3',
    avatar_url TEXT,
    cover_gradient TEXT NOT NULL DEFAULT 'linear-gradient(135deg, #0071E3 0%, #4F46E5 100%)',
    plan TEXT NOT NULL DEFAULT 'free',
    is_guest INTEGER NOT NULL DEFAULT 0,
    is_bot INTEGER NOT NULL DEFAULT 0,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS user_quotas (
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    day_key TEXT NOT NULL,
    ai_credits_used INTEGER NOT NULL DEFAULT 0,
    renders_used INTEGER NOT NULL DEFAULT 0,
    tts_previews_used INTEGER NOT NULL DEFAULT 0,
    ai_posts_used INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, day_key)
  )`,
  `CREATE TABLE IF NOT EXISTS user_social_accounts (
    user_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    tokens_json TEXT NOT NULL,
    account_title TEXT NOT NULL DEFAULT '',
    account_id TEXT NOT NULL DEFAULT '',
    account_url TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, platform)
  )`,
  `CREATE TABLE IF NOT EXISTS community_profiles (
    user_id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    avatar_emoji TEXT NOT NULL DEFAULT '🎬',
    avatar_color TEXT NOT NULL DEFAULT '#0071E3',
    avatar_url TEXT,
    role TEXT NOT NULL DEFAULT 'Creator Studio',
    bio TEXT NOT NULL DEFAULT '',
    is_bot INTEGER NOT NULL DEFAULT 0,
    last_seen_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS community_posts (
    id TEXT PRIMARY KEY,
    author_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_avatar TEXT NOT NULL,
    author_color TEXT NOT NULL,
    author_avatar_url TEXT,
    author_role TEXT NOT NULL,
    topic TEXT NOT NULL,
    content TEXT NOT NULL,
    formula_tip TEXT,
    media_url TEXT,
    media_type TEXT,
    attached_project_json TEXT,
    is_pinned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS community_comments (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
    parent_id TEXT,
    author_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_avatar TEXT NOT NULL,
    author_color TEXT NOT NULL,
    author_avatar_url TEXT,
    author_role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS community_post_reactions (
    post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    reaction TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (post_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS community_post_bookmarks (
    post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (post_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS community_comment_likes (
    comment_id TEXT NOT NULL REFERENCES community_comments(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (comment_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS community_messages (
    id TEXT PRIMARY KEY,
    channel_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    sender_avatar TEXT NOT NULL,
    sender_color TEXT NOT NULL,
    content TEXT NOT NULL,
    media_url TEXT,
    media_type TEXT,
    media_name TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    owner_user_id TEXT,
    title TEXT NOT NULL,
    data_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS publish_jobs (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    status TEXT NOT NULL,
    data_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS memes (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    file_path TEXT NOT NULL,
    url TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS app_kv (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_posts_created ON community_posts(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_posts_pinned_created ON community_posts(is_pinned DESC, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_posts_topic ON community_posts(topic)`,
  `CREATE INDEX IF NOT EXISTS idx_comments_post ON community_comments(post_id, created_at ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_messages_channel ON community_messages(channel_id, created_at ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_projects_updated ON projects(updated_at DESC)`,
];

export function getDbDialect(): DbDialect {
  return activeDialect;
}

export function getDbPath(): string {
  return path.join(DATA_DIR, 'lumina.sqlite');
}

export async function dbQuery<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const normalized = normalizeSqlParams(params);
  if (activeDialect === 'postgres' && pgPool) {
    const res = await pgPool.query(convertPlaceholdersToPg(sql), normalized);
    return res.rows as T[];
  }
  if (!sqliteDb) {
    throw new Error('SQLite database is not initialized.');
  }
  const stmt = sqliteDb.prepare(sql);
  return stmt.all(...normalized) as unknown as T[];
}

export async function dbQueryOne<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await dbQuery<T>(sql, params);
  return rows[0] ?? null;
}

export async function dbExecute(
  sql: string,
  params: unknown[] = [],
): Promise<{ changes: number }> {
  const normalized = normalizeSqlParams(params);
  if (activeDialect === 'postgres' && pgPool) {
    const res = await pgPool.query(convertPlaceholdersToPg(sql), normalized);
    return { changes: res.rowCount ?? 0 };
  }
  if (!sqliteDb) {
    throw new Error('SQLite database is not initialized.');
  }
  const stmt = sqliteDb.prepare(sql);
  const info = stmt.run(...normalized);
  return { changes: Number(info.changes ?? 0) };
}

export function dbExecuteSync(sql: string, params: unknown[] = []): void {
  const normalized = normalizeSqlParams(params);
  if (activeDialect === 'postgres' && pgPool) {
    const pool = pgPool;
    const pgSql = convertPlaceholdersToPg(sql);
    pgWriteQueue = pgWriteQueue
      .then(async () => {
        await pool.query(pgSql, normalized);
      })
      .catch((err) => {
        console.error('[PG Async Persist Error]', err);
      });
    return;
  }
  if (!sqliteDb) {
    throw new Error('SQLite database is not initialized.');
  }
  const stmt = sqliteDb.prepare(sql);
  stmt.run(...normalized);
}

export async function flushDbWrites(): Promise<void> {
  await pgWriteQueue;
}

function readLegacyJsonIfExists<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return null;
  }
}

async function migrateLegacyJsonIntoSqlIfEmpty(): Promise<void> {
  // 1) Migrate legacy db.json (projects, publishJobs, memes, autoPilot, autoPilotLogs)
  const projCountRow = await dbQueryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM projects');
  const kvCountRow = await dbQueryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM app_kv');
  const legacyDb = readLegacyJsonIfExists<Record<string, unknown>>(path.join(DATA_DIR, 'db.json'));

  if (legacyDb && Number(projCountRow?.cnt || 0) === 0 && Number(kvCountRow?.cnt || 0) === 0) {
    const now = new Date().toISOString();
    const legacyProjects = Array.isArray(legacyDb.projects) ? legacyDb.projects : [];
    for (const raw of legacyProjects) {
      const p = raw as { id?: string; title?: string; createdAt?: string; updatedAt?: string };
      if (!p?.id) continue;
      await dbExecute(
        `INSERT INTO projects (id, owner_user_id, title, data_json, created_at, updated_at)
         VALUES (?, NULL, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
        [p.id, p.title || 'Project', JSON.stringify(p), p.createdAt || now, p.updatedAt || now],
      );
    }

    const legacyJobs = Array.isArray(legacyDb.publishJobs) ? legacyDb.publishJobs : [];
    for (const raw of legacyJobs) {
      const j = raw as { id?: string; projectId?: string; status?: string; createdAt?: string; updatedAt?: string };
      if (!j?.id) continue;
      await dbExecute(
        `INSERT INTO publish_jobs (id, project_id, status, data_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
        [j.id, j.projectId || '', j.status || 'scheduled', JSON.stringify(j), j.createdAt || now, j.updatedAt || now],
      );
    }

    const legacyMemes = Array.isArray(legacyDb.memes) ? legacyDb.memes : [];
    for (const raw of legacyMemes) {
      const m = raw as { id?: string; label?: string; filePath?: string; url?: string; createdAt?: string };
      if (!m?.id) continue;
      await dbExecute(
        `INSERT INTO memes (id, label, file_path, url, created_at)
         VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
        [m.id, m.label || 'Meme', m.filePath || '', m.url || '', m.createdAt || now],
      );
    }

    if (legacyDb.autoPilot) {
      await dbExecute(
        `INSERT INTO app_kv (key, value_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (key) DO NOTHING`,
        ['autopilot_config', JSON.stringify(legacyDb.autoPilot), now],
      );
    }
    if (Array.isArray(legacyDb.autoPilotLogs) && legacyDb.autoPilotLogs.length > 0) {
      await dbExecute(
        `INSERT INTO app_kv (key, value_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (key) DO NOTHING`,
        ['autopilot_logs', JSON.stringify(legacyDb.autoPilotLogs), now],
      );
    }
  }

  // 2) Migrate legacy settings.json -> app_kv['settings']
  const settingsKv = await dbQueryOne<{ key: string }>('SELECT key FROM app_kv WHERE key = ?', ['settings']);
  if (!settingsKv) {
    const legacySettings = readLegacyJsonIfExists<Record<string, unknown>>(
      path.join(DATA_DIR, 'settings.json'),
    );
    if (legacySettings) {
      await dbExecute(
        `INSERT INTO app_kv (key, value_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (key) DO NOTHING`,
        ['settings', JSON.stringify(legacySettings), new Date().toISOString()],
      );
    }
  }

  // 3) Migrate legacy users_db.json -> users & sessions
  const usersCountRow = await dbQueryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users WHERE is_bot = 0');
  const legacyUsersDb = readLegacyJsonIfExists<{
    users?: Array<Record<string, unknown>>;
    sessions?: Record<string, { userId?: string; expiresAt?: string }>;
  }>(path.join(DATA_DIR, 'users_db.json'));

  if (legacyUsersDb && Number(usersCountRow?.cnt || 0) === 0 && Array.isArray(legacyUsersDb.users)) {
    const now = new Date().toISOString();
    for (const u of legacyUsersDb.users) {
      const userId = String(u.userId || '');
      const username = String(u.username || '').toLowerCase();
      if (!userId || !username) continue;
      const plan = u.isGuest ? 'guest' : username === 'kienlt' ? 'admin' : 'free';
      await dbExecute(
        `INSERT INTO users (
           user_id, username, email, display_name, role, bio, avatar_emoji, avatar_color,
           avatar_url, cover_gradient, plan, is_guest, is_bot, password_hash, salt, created_at, last_seen_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
         ON CONFLICT (user_id) DO NOTHING`,
        [
          userId,
          username,
          String(u.email || ''),
          String(u.displayName || username),
          String(u.role || 'Creator Studio'),
          String(u.bio || ''),
          String(u.avatarEmoji || '🎬'),
          String(u.avatarColor || '#0071E3'),
          u.avatarUrl ? String(u.avatarUrl) : null,
          String(u.coverGradient || 'linear-gradient(135deg, #0071E3 0%, #4F46E5 100%)'),
          plan,
          u.isGuest ? 1 : 0,
          String(u.passwordHash || ''),
          String(u.salt || ''),
          String(u.createdAt || now),
          String(u.lastSeenAt || now),
        ],
      );
    }
    if (legacyUsersDb.sessions && typeof legacyUsersDb.sessions === 'object') {
      for (const [token, sess] of Object.entries(legacyUsersDb.sessions)) {
        if (!token || !sess?.userId) continue;
        await dbExecute(
          `INSERT INTO sessions (token, user_id, expires_at, created_at)
           VALUES (?, ?, ?, ?) ON CONFLICT (token) DO NOTHING`,
          [token, sess.userId, sess.expiresAt || now, now],
        ).catch(() => {});
      }
    }
  }
}

export async function initDatabase(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    ensureDirectories();
    const databaseUrl = (process.env.DATABASE_URL || '').trim();
    if (databaseUrl) {
      const isLocalPg =
        /localhost|127\.0\.0\.1/i.test(databaseUrl) || /sslmode=disable/i.test(databaseUrl);
      const pool = new Pool({
        connectionString: databaseUrl,
        ssl: isLocalPg ? false : { rejectUnauthorized: false },
        max: 8,
      });
      // Verify connectivity immediately; fall back gracefully only if misconfigured
      await pool.query('SELECT 1');
      pgPool = pool;
      activeDialect = 'postgres';
      for (const stmt of SCHEMA_STATEMENTS) {
        await pool.query(stmt);
      }
      await pool.query('ALTER TABLE community_messages ADD COLUMN IF NOT EXISTS media_url TEXT');
      await pool.query('ALTER TABLE community_messages ADD COLUMN IF NOT EXISTS media_type TEXT');
      await pool.query('ALTER TABLE community_messages ADD COLUMN IF NOT EXISTS media_name TEXT');
      console.log('[DB] Connected to PostgreSQL database (14 tables ready)');
    } else {
      const dbFile = getDbPath();
      const db = new DatabaseSync(dbFile, { timeout: 5000 });
      db.exec('PRAGMA journal_mode = WAL;');
      db.exec('PRAGMA synchronous = NORMAL;');
      db.exec('PRAGMA foreign_keys = ON;');
      db.exec('PRAGMA busy_timeout = 5000;');
      db.exec('PRAGMA temp_store = MEMORY;');
      db.exec('PRAGMA cache_size = -16000;');
      db.exec('PRAGMA mmap_size = 67108864;');
      sqliteDb = db;
      activeDialect = 'sqlite';
      for (const stmt of SCHEMA_STATEMENTS) {
        db.exec(stmt);
      }
      const msgCols = db.prepare('PRAGMA table_info(community_messages)').all() as Array<{ name: string }>;
      const existingCols = new Set(msgCols.map((c) => c.name));
      for (const col of ['media_url', 'media_type', 'media_name']) {
        if (!existingCols.has(col)) {
          db.exec(`ALTER TABLE community_messages ADD COLUMN ${col} TEXT`);
        }
      }
      console.log(`[DB] Connected to SQLite 3 (WAL) at ${dbFile} (14 tables ready)`);
    }

    await migrateLegacyJsonIntoSqlIfEmpty();

    // Ensure permanent admin privilege for lkien0408@gmail.com & configured ADMIN_USERNAME
    const envAdminEmail = (process.env.ADMIN_EMAIL || 'lkien0408@gmail.com').trim().toLowerCase();
    const envAdminUser = (process.env.ADMIN_USERNAME || 'kienlt').trim().toLowerCase();
    await dbExecute(
      `UPDATE users SET plan = 'admin', is_guest = 0
       WHERE is_bot = 0 AND (LOWER(email) = 'lkien0408@gmail.com' OR LOWER(email) = ? OR LOWER(username) = ?)`,
      [envAdminEmail, envAdminUser],
    ).catch(() => {});

    // Periodic cleanup of expired sessions (never blocks shutdown)
    dbExecute('DELETE FROM sessions WHERE expires_at < ?', [new Date().toISOString()]).catch(() => {});
    const sessionPruneTimer = setInterval(() => {
      dbExecute('DELETE FROM sessions WHERE expires_at < ?', [new Date().toISOString()]).catch(() => {});
    }, 6 * 3600_000);
    sessionPruneTimer.unref();
  })();
  return initPromise;
}

export async function getDatabaseHealth(): Promise<DatabaseHealth> {
  const start = Date.now();
  await initDatabase();
  const [usersRow, realUsersRow, botsRow, postsRow, commentsRow, messagesRow, projectsRow, tablesRow] =
    await Promise.all([
      dbQueryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users'),
      dbQueryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users WHERE is_bot = 0'),
      dbQueryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users WHERE is_bot = 1'),
      dbQueryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM community_posts'),
      dbQueryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM community_comments'),
      dbQueryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM community_messages'),
      dbQueryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM projects'),
      activeDialect === 'postgres'
        ? dbQueryOne<{ cnt: number }>(
            "SELECT COUNT(*) AS cnt FROM information_schema.tables WHERE table_schema = 'public'",
          )
        : dbQueryOne<{ cnt: number }>(
            "SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
          ),
    ]);

  return {
    ok: true,
    dialect: activeDialect,
    label: activeDialect === 'postgres' ? 'PostgreSQL Cloud Database' : 'SQLite 3 Relational DB (WAL)',
    tables: Number(tablesRow?.cnt ?? 14),
    latencyMs: Math.max(1, Date.now() - start),
    counts: {
      users: Number(usersRow?.cnt ?? 0),
      realUsers: Number(realUsersRow?.cnt ?? 0),
      bots: Number(botsRow?.cnt ?? 0),
      posts: Number(postsRow?.cnt ?? 0),
      comments: Number(commentsRow?.cnt ?? 0),
      messages: Number(messagesRow?.cnt ?? 0),
      projects: Number(projectsRow?.cnt ?? 0),
    },
  };
}
