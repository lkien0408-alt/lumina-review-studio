import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dbExecuteSync, dbQuery, dbQueryOne } from './db/database.js';
import { getUserSocialSummary } from './services/socialAccountStore.js';
import type {
  AutoPilotConfig,
  AutoPilotRunLog,
  DatabaseState,
  MemeAsset,
  ProAudioConfig,
  Project,
  ProRenderConfig,
  PublicSettings,
  PublishJob,
  ServerSettings,
} from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const BGM_DIR = path.join(DATA_DIR, 'bgm');
export const MEMES_DIR = path.join(DATA_DIR, 'memes');
export const SFX_DIR = path.join(DATA_DIR, 'sfx');
export const VOICE_PREVIEWS_DIR = path.join(DATA_DIR, 'voice_previews');
export const COOKIES_PATH = path.join(DATA_DIR, 'server_cookies.txt');
export const IS_CONSTRAINED_CLOUD =
  process.env.RENDER === 'true' ||
  process.env.LOW_MEMORY_MODE === '1' ||
  os.totalmem() < 1.5 * 1024 ** 3;

export function hasServerCookies(): boolean {
  try {
    return fs.existsSync(COOKIES_PATH) && fs.statSync(COOKIES_PATH).size > 20;
  } catch {
    return false;
  }
}

export const DEFAULT_PRO_RENDER: ProRenderConfig = {
  encoder: 'auto',
  preset: 'veryfast',
  crf: 20,
  fps: 30,
  clipCapSec: 5.5,
  brightness: 0,
  contrast: 1.04,
  saturation: 1.06,
  vignette: false,
  subtitlePreset: 'apple_glass',
  subtitleMarginOffset: 0,
};

export const DEFAULT_PRO_AUDIO: ProAudioConfig = {
  warmthDb: 2.2,
  presenceDb: 1.8,
  deEssDb: -1.8,
  loudnormTarget: -14,
  duckingRatio: 4,
};

export const DEFAULT_AUTOPILOT: AutoPilotConfig = {
  enabled: false,
  topics: ['tech', 'gadget', 'food'],
  regions: ['CN', 'GLOBAL'],
  customKeywords: '',
  durationFilter: 'short',
  outputLanguage: 'vi-VN',
  targetFormat: '9:16',
  tone: 'witty',
  voiceEngine: 'edge',
  voiceId: 'vi-VN-HoaiMyNeural',
  subtitlePreset: 'viral_bold',
  autoInsertMemes: true,
  bgmPreset: 'apple-minimal',
  targetPlatforms: ['youtube'],
  privacyStatus: 'private',
  tiktokMode: 'inbox_draft',
  minComplianceScore: 85,
  intervalHours: 6,
  maxVideosPerRun: 2,
};

export function ensureDirectories(): void {
  for (const dir of [
    DATA_DIR,
    PROJECTS_DIR,
    UPLOADS_DIR,
    BGM_DIR,
    MEMES_DIR,
    SFX_DIR,
    VOICE_PREVIEWS_DIR,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function normalizeProject(p: Project): Project {
  return {
    ...p,
    outputLanguage: p.outputLanguage || 'vi-VN',
    sourceRegion: p.sourceRegion || 'GLOBAL',
    proRender: { ...DEFAULT_PRO_RENDER, ...(p.proRender || {}) },
    proAudio: { ...DEFAULT_PRO_AUDIO, ...(p.proAudio || {}) },
  };
}

// SQL-backed state store (hydrated from SQLite/PostgreSQL on boot, persisted to SQL on every mutation)
let storeInitialized = false;
let cacheProjects: Project[] = [];
const cacheProjectOwners = new Map<string, string | null>();
let cachePublishJobs: PublishJob[] = [];
let cacheMemes: MemeAsset[] = [];
let cacheAutoPilot: AutoPilotConfig = { ...DEFAULT_AUTOPILOT };
let cacheAutoPilotLogs: AutoPilotRunLog[] = [];
let cacheStoredSettings: Partial<ServerSettings> = {};

const PUBLIC_BASE_URL = (process.env.RENDER_EXTERNAL_URL || 'http://localhost:4310').replace(/\/$/, '');

function buildDefaultSettings(): ServerSettings {
  return {
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim() || '',
    elevenLabsApiKey: process.env.ELEVENLABS_API_KEY?.trim() || '',
    youtubeClientId: process.env.YOUTUBE_CLIENT_ID?.trim() || '',
    youtubeClientSecret: process.env.YOUTUBE_CLIENT_SECRET?.trim() || '',
    youtubeRedirectUri:
      process.env.YOUTUBE_REDIRECT_URI?.trim() || `${PUBLIC_BASE_URL}/api/auth/youtube/callback`,
    tiktokClientKey: process.env.TIKTOK_CLIENT_KEY?.trim() || '',
    tiktokClientSecret: process.env.TIKTOK_CLIENT_SECRET?.trim() || '',
    tiktokRedirectUri:
      process.env.TIKTOK_REDIRECT_URI?.trim() || `${PUBLIC_BASE_URL}/api/auth/tiktok/callback`,
  };
}

export async function initStoreFromDb(): Promise<void> {
  if (storeInitialized) return;
  const [projRows, jobRows, memeRows, apRow, apLogsRow, settingsRow] = await Promise.all([
    dbQuery<{ owner_user_id: string | null; data_json: string }>(
      'SELECT owner_user_id, data_json FROM projects ORDER BY updated_at DESC',
    ),
    dbQuery<{ data_json: string }>('SELECT data_json FROM publish_jobs ORDER BY created_at DESC'),
    dbQuery<{ id: string; label: string; file_path: string; url: string; created_at: string }>(
      'SELECT id, label, file_path, url, created_at FROM memes ORDER BY created_at DESC',
    ),
    dbQueryOne<{ value_json: string }>('SELECT value_json FROM app_kv WHERE key = ?', ['autopilot_config']),
    dbQueryOne<{ value_json: string }>('SELECT value_json FROM app_kv WHERE key = ?', ['autopilot_logs']),
    dbQueryOne<{ value_json: string }>('SELECT value_json FROM app_kv WHERE key = ?', ['settings']),
  ]);

  cacheProjectOwners.clear();
  cacheProjects = projRows
    .map((r) => {
      try {
        const proj = normalizeProject(JSON.parse(r.data_json) as Project);
        cacheProjectOwners.set(proj.id, r.owner_user_id || null);
        return proj;
      } catch {
        return null;
      }
    })
    .filter((p): p is Project => Boolean(p));

  cachePublishJobs = jobRows
    .map((r) => {
      try {
        return JSON.parse(r.data_json) as PublishJob;
      } catch {
        return null;
      }
    })
    .filter((j): j is PublishJob => Boolean(j));

  cacheMemes = memeRows.map((m) => ({
    id: m.id,
    label: m.label,
    filePath: m.file_path,
    url: m.url,
    createdAt: m.created_at,
  }));

  if (apRow?.value_json) {
    try {
      cacheAutoPilot = { ...DEFAULT_AUTOPILOT, ...(JSON.parse(apRow.value_json) as Partial<AutoPilotConfig>) };
    } catch {
      cacheAutoPilot = { ...DEFAULT_AUTOPILOT };
    }
  }
  if (apLogsRow?.value_json) {
    try {
      cacheAutoPilotLogs = (JSON.parse(apLogsRow.value_json) as AutoPilotRunLog[]).slice(0, 25);
    } catch {
      cacheAutoPilotLogs = [];
    }
  }
  if (settingsRow?.value_json) {
    try {
      cacheStoredSettings = JSON.parse(settingsRow.value_json) as Partial<ServerSettings>;
    } catch {
      cacheStoredSettings = {};
    }
  }

  storeInitialized = true;
}

export function getDb(): DatabaseState {
  return {
    projects: cacheProjects,
    publishJobs: cachePublishJobs,
    memes: cacheMemes,
    autoPilot: cacheAutoPilot,
    autoPilotLogs: cacheAutoPilotLogs,
  };
}

export function listProjects(): Project[] {
  return [...cacheProjects].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export function listProjectsForUser(userId: string, isAdmin = false): Project[] {
  return listProjects().filter((p) => {
    if (isAdmin) return true;
    const owner = cacheProjectOwners.get(p.id);
    return Boolean(owner) && owner === userId;
  });
}

export function getProjectOwnerId(projectId: string): string | null {
  return cacheProjectOwners.get(projectId) || null;
}

export function canAccessProject(
  projectId: string,
  user: { userId: string; plan: string },
): boolean {
  if (user.plan === 'admin') return true;
  const owner = cacheProjectOwners.get(projectId);
  return Boolean(owner) && owner === user.userId;
}

export function getProject(id: string): Project | undefined {
  return cacheProjects.find((p) => p.id === id);
}

export function upsertProject(project: Project, ownerUserId?: string): Project {
  const now = new Date().toISOString();
  const next = normalizeProject({ ...project, updatedAt: now });
  const idx = cacheProjects.findIndex((p) => p.id === project.id);
  if (idx >= 0) {
    cacheProjects[idx] = next;
  } else {
    cacheProjects.unshift(next);
  }
  if (!cacheProjectOwners.get(next.id) && ownerUserId) {
    cacheProjectOwners.set(next.id, ownerUserId);
  }
  dbExecuteSync(
    `INSERT INTO projects (id, owner_user_id, title, data_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       owner_user_id = COALESCE(projects.owner_user_id, excluded.owner_user_id),
       title = excluded.title,
       data_json = excluded.data_json,
       updated_at = excluded.updated_at`,
    [next.id, ownerUserId || null, next.title, JSON.stringify(next), next.createdAt || now, next.updatedAt],
  );
  return next;
}

export function deleteProject(id: string): boolean {
  const before = cacheProjects.length;
  cacheProjects = cacheProjects.filter((p) => p.id !== id);
  cacheProjectOwners.delete(id);
  cachePublishJobs = cachePublishJobs.filter((j) => j.projectId !== id);
  if (cacheProjects.length !== before) {
    dbExecuteSync('DELETE FROM projects WHERE id = ?', [id]);
    dbExecuteSync('DELETE FROM publish_jobs WHERE project_id = ?', [id]);
    const projDir = path.join(PROJECTS_DIR, id);
    if (fs.existsSync(projDir)) {
      fs.rmSync(projDir, { recursive: true, force: true });
    }
    return true;
  }
  return false;
}

export function listPublishJobs(): PublishJob[] {
  return [...cachePublishJobs].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export function listPublishJobsForUser(userId: string, isAdmin = false): PublishJob[] {
  return listPublishJobs().filter((j) => {
    if (isAdmin) return true;
    if (j.ownerUserId) return j.ownerUserId === userId;
    const projOwner = cacheProjectOwners.get(j.projectId);
    return Boolean(projOwner) && projOwner === userId;
  });
}

export function upsertPublishJob(job: PublishJob): PublishJob {
  const now = new Date().toISOString();
  const next = { ...job, updatedAt: now };
  const idx = cachePublishJobs.findIndex((j) => j.id === job.id);
  if (idx >= 0) {
    cachePublishJobs[idx] = next;
  } else {
    cachePublishJobs.unshift(next);
  }
  dbExecuteSync(
    `INSERT INTO publish_jobs (id, project_id, status, data_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       status = excluded.status,
       data_json = excluded.data_json,
       updated_at = excluded.updated_at`,
    [next.id, next.projectId, next.status, JSON.stringify(next), next.createdAt || now, next.updatedAt],
  );
  return next;
}

export function listMemeAssets(): MemeAsset[] {
  return cacheMemes.filter((m) => fs.existsSync(m.filePath));
}

export function addMemeAsset(asset: MemeAsset): MemeAsset {
  cacheMemes.unshift(asset);
  dbExecuteSync(
    `INSERT INTO memes (id, label, file_path, url, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       label = excluded.label,
       file_path = excluded.file_path,
       url = excluded.url`,
    [asset.id, asset.label, asset.filePath, asset.url, asset.createdAt],
  );
  return asset;
}

export function removeMemeAsset(id: string): boolean {
  const target = cacheMemes.find((m) => m.id === id);
  if (!target) return false;
  cacheMemes = cacheMemes.filter((m) => m.id !== id);
  dbExecuteSync('DELETE FROM memes WHERE id = ?', [id]);
  if (fs.existsSync(target.filePath)) {
    fs.unlinkSync(target.filePath);
  }
  return true;
}

export function getAutoPilotConfig(): AutoPilotConfig {
  return cacheAutoPilot;
}

export function updateAutoPilotConfig(patch: Partial<AutoPilotConfig>): AutoPilotConfig {
  cacheAutoPilot = { ...cacheAutoPilot, ...patch };
  dbExecuteSync(
    `INSERT INTO app_kv (key, value_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    ['autopilot_config', JSON.stringify(cacheAutoPilot), new Date().toISOString()],
  );
  return cacheAutoPilot;
}

export function listAutoPilotLogs(): AutoPilotRunLog[] {
  return cacheAutoPilotLogs.slice(0, 25);
}

export function upsertAutoPilotLog(log: AutoPilotRunLog): AutoPilotRunLog {
  const idx = cacheAutoPilotLogs.findIndex((l) => l.id === log.id);
  if (idx >= 0) {
    cacheAutoPilotLogs[idx] = log;
  } else {
    cacheAutoPilotLogs.unshift(log);
    cacheAutoPilotLogs = cacheAutoPilotLogs.slice(0, 25);
  }
  dbExecuteSync(
    `INSERT INTO app_kv (key, value_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    ['autopilot_logs', JSON.stringify(cacheAutoPilotLogs), new Date().toISOString()],
  );
  return log;
}

export function getSettings(): ServerSettings {
  const defaults = buildDefaultSettings();
  const stored = cacheStoredSettings;
  // Environment-provisioned Gemini key takes precedence so built-in Pro AI always works out-of-the-box
  const envGemini = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim() || '';
  return {
    ...defaults,
    ...stored,
    geminiApiKey: envGemini || stored.geminiApiKey?.trim() || defaults.geminiApiKey,
    elevenLabsApiKey: stored.elevenLabsApiKey?.trim() || defaults.elevenLabsApiKey,
    youtubeClientId: stored.youtubeClientId?.trim() || defaults.youtubeClientId,
    youtubeClientSecret: stored.youtubeClientSecret?.trim() || defaults.youtubeClientSecret,
    youtubeRedirectUri: stored.youtubeRedirectUri?.trim() || defaults.youtubeRedirectUri,
    tiktokClientKey: stored.tiktokClientKey?.trim() || defaults.tiktokClientKey,
    tiktokClientSecret: stored.tiktokClientSecret?.trim() || defaults.tiktokClientSecret,
    tiktokRedirectUri: stored.tiktokRedirectUri?.trim() || defaults.tiktokRedirectUri,
  };
}

export function updateSettings(patch: Partial<ServerSettings>): ServerSettings {
  const current = getSettings();
  const merged: ServerSettings = { ...current, ...patch };
  cacheStoredSettings = merged;
  dbExecuteSync(
    `INSERT INTO app_kv (key, value_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    ['settings', JSON.stringify(merged), new Date().toISOString()],
  );
  return merged;
}

function maskSecret(val: string): string {
  const trimmed = (val || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 6) return '••••';
  return `••••${trimmed.slice(-4)}`;
}

export function getPublicSettings(): PublicSettings {
  const s = getSettings();
  const hasGemini = Boolean(s.geminiApiKey?.trim());
  return {
    hasGeminiKey: hasGemini,
    aiBuiltInReady: hasGemini,
    aiModelLabel: 'AI Lumina • 11 Ngôn Ngữ',
    geminiKeyPreview: '',
    hasElevenLabsKey: Boolean(s.elevenLabsApiKey?.trim()),
    elevenLabsKeyPreview: '',
    hasServerCookies: false,
    isCloudServer: IS_CONSTRAINED_CLOUD,
    isAdminView: false,
    youtubeConfigured: Boolean(s.youtubeClientId?.trim() && s.youtubeClientSecret?.trim()),
    youtubeConnected: false,
    youtubeClientIdPreview: '',
    youtubeRedirectUri: '',
    tiktokConfigured: Boolean(s.tiktokClientKey?.trim() && s.tiktokClientSecret?.trim()),
    tiktokConnected: false,
    tiktokClientKeyPreview: '',
    tiktokRedirectUri: '',
  };
}

export async function getPublicSettingsForUser(
  user: { userId: string; plan: string } | null,
): Promise<PublicSettings> {
  const s = getSettings();
  const hasGemini = Boolean(s.geminiApiKey?.trim());
  const isAdmin = Boolean(user && user.plan === 'admin');
  const social = user
    ? await getUserSocialSummary(user.userId).catch(() => ({
        youtubeConnected: false,
        youtubeChannel: undefined,
        tiktokConnected: false,
        tiktokAccount: undefined,
      }))
    : {
        youtubeConnected: false,
        youtubeChannel: undefined,
        tiktokConnected: false,
        tiktokAccount: undefined,
      };

  return {
    hasGeminiKey: hasGemini,
    aiBuiltInReady: hasGemini,
    aiModelLabel: 'AI Lumina • 11 Ngôn Ngữ',
    geminiKeyPreview: isAdmin && hasGemini ? maskSecret(s.geminiApiKey) : '',
    hasElevenLabsKey: Boolean(s.elevenLabsApiKey?.trim()),
    elevenLabsKeyPreview: isAdmin ? maskSecret(s.elevenLabsApiKey) : '',
    hasServerCookies: isAdmin ? hasServerCookies() : false,
    isCloudServer: IS_CONSTRAINED_CLOUD,
    isAdminView: isAdmin,
    youtubeConfigured: Boolean(s.youtubeClientId?.trim() && s.youtubeClientSecret?.trim()),
    youtubeConnected: social.youtubeConnected,
    youtubeClientIdPreview: isAdmin ? maskSecret(s.youtubeClientId) : '',
    youtubeRedirectUri: isAdmin ? s.youtubeRedirectUri : '',
    youtubeChannel: social.youtubeChannel,
    tiktokConfigured: Boolean(s.tiktokClientKey?.trim() && s.tiktokClientSecret?.trim()),
    tiktokConnected: social.tiktokConnected,
    tiktokClientKeyPreview: isAdmin ? maskSecret(s.tiktokClientKey) : '',
    tiktokRedirectUri: isAdmin ? s.tiktokRedirectUri : '',
    tiktokAccount: social.tiktokAccount,
  };
}

export function getProjectDir(projectId: string): string {
  const dir = path.join(PROJECTS_DIR, projectId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function toMediaUrl(absPath: string): string {
  const rel = path.relative(DATA_DIR, absPath).split(path.sep).join('/');
  return `/media/${rel}`;
}
