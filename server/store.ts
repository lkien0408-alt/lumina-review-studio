import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

const DB_PATH = path.join(DATA_DIR, 'db.json');
const SETTINGS_PATH = path.join(DATA_DIR, 'settings.json');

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

function atomicWriteJson(filePath: string, data: unknown): void {
  ensureDirectories();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  ensureDirectories();
  if (!fs.existsSync(filePath)) {
    atomicWriteJson(filePath, fallback);
    return fallback;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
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

export function getDb(): DatabaseState {
  const raw = readJsonSafe<Partial<DatabaseState>>(DB_PATH, {});
  return {
    projects: (raw.projects || []).map(normalizeProject),
    publishJobs: raw.publishJobs || [],
    memes: raw.memes || [],
    autoPilot: { ...DEFAULT_AUTOPILOT, ...(raw.autoPilot || {}) },
    autoPilotLogs: raw.autoPilotLogs || [],
  };
}

export function saveDb(db: DatabaseState): void {
  atomicWriteJson(DB_PATH, db);
}

export function listProjects(): Project[] {
  const db = getDb();
  return [...db.projects].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export function getProject(id: string): Project | undefined {
  return getDb().projects.find((p) => p.id === id);
}

export function upsertProject(project: Project): Project {
  const db = getDb();
  const next = normalizeProject({ ...project, updatedAt: new Date().toISOString() });
  const idx = db.projects.findIndex((p) => p.id === project.id);
  if (idx >= 0) {
    db.projects[idx] = next;
  } else {
    db.projects.unshift(next);
  }
  saveDb(db);
  return next;
}

export function deleteProject(id: string): boolean {
  const db = getDb();
  const before = db.projects.length;
  db.projects = db.projects.filter((p) => p.id !== id);
  db.publishJobs = db.publishJobs.filter((j) => j.projectId !== id);
  if (db.projects.length !== before) {
    saveDb(db);
    const projDir = path.join(PROJECTS_DIR, id);
    if (fs.existsSync(projDir)) {
      fs.rmSync(projDir, { recursive: true, force: true });
    }
    return true;
  }
  return false;
}

export function listPublishJobs(): PublishJob[] {
  const db = getDb();
  return [...db.publishJobs].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export function upsertPublishJob(job: PublishJob): PublishJob {
  const db = getDb();
  const next = { ...job, updatedAt: new Date().toISOString() };
  const idx = db.publishJobs.findIndex((j) => j.id === job.id);
  if (idx >= 0) {
    db.publishJobs[idx] = next;
  } else {
    db.publishJobs.unshift(next);
  }
  saveDb(db);
  return next;
}

export function listMemeAssets(): MemeAsset[] {
  return getDb().memes.filter((m) => fs.existsSync(m.filePath));
}

export function addMemeAsset(asset: MemeAsset): MemeAsset {
  const db = getDb();
  db.memes.unshift(asset);
  saveDb(db);
  return asset;
}

export function removeMemeAsset(id: string): boolean {
  const db = getDb();
  const target = db.memes.find((m) => m.id === id);
  if (!target) return false;
  db.memes = db.memes.filter((m) => m.id !== id);
  saveDb(db);
  if (fs.existsSync(target.filePath)) {
    fs.unlinkSync(target.filePath);
  }
  return true;
}

export function getAutoPilotConfig(): AutoPilotConfig {
  return getDb().autoPilot;
}

export function updateAutoPilotConfig(patch: Partial<AutoPilotConfig>): AutoPilotConfig {
  const db = getDb();
  db.autoPilot = { ...db.autoPilot, ...patch };
  saveDb(db);
  return db.autoPilot;
}

export function listAutoPilotLogs(): AutoPilotRunLog[] {
  return getDb().autoPilotLogs.slice(0, 25);
}

export function upsertAutoPilotLog(log: AutoPilotRunLog): AutoPilotRunLog {
  const db = getDb();
  const idx = db.autoPilotLogs.findIndex((l) => l.id === log.id);
  if (idx >= 0) {
    db.autoPilotLogs[idx] = log;
  } else {
    db.autoPilotLogs.unshift(log);
    db.autoPilotLogs = db.autoPilotLogs.slice(0, 25);
  }
  saveDb(db);
  return log;
}

const PUBLIC_BASE_URL = (process.env.RENDER_EXTERNAL_URL || 'http://localhost:4310').replace(/\/$/, '');

const DEFAULT_SETTINGS: ServerSettings = {
  geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
  elevenLabsApiKey: process.env.ELEVENLABS_API_KEY || '',
  youtubeClientId: process.env.YOUTUBE_CLIENT_ID || '',
  youtubeClientSecret: process.env.YOUTUBE_CLIENT_SECRET || '',
  youtubeRedirectUri:
    process.env.YOUTUBE_REDIRECT_URI || `${PUBLIC_BASE_URL}/api/auth/youtube/callback`,
  tiktokClientKey: process.env.TIKTOK_CLIENT_KEY || '',
  tiktokClientSecret: process.env.TIKTOK_CLIENT_SECRET || '',
  tiktokRedirectUri:
    process.env.TIKTOK_REDIRECT_URI || `${PUBLIC_BASE_URL}/api/auth/tiktok/callback`,
};

export function getSettings(): ServerSettings {
  const stored = readJsonSafe<Partial<ServerSettings>>(SETTINGS_PATH, {});
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    geminiApiKey: stored.geminiApiKey?.trim() || DEFAULT_SETTINGS.geminiApiKey,
    elevenLabsApiKey: stored.elevenLabsApiKey?.trim() || DEFAULT_SETTINGS.elevenLabsApiKey,
    youtubeClientId: stored.youtubeClientId?.trim() || DEFAULT_SETTINGS.youtubeClientId,
    youtubeClientSecret: stored.youtubeClientSecret?.trim() || DEFAULT_SETTINGS.youtubeClientSecret,
    youtubeRedirectUri: stored.youtubeRedirectUri?.trim() || DEFAULT_SETTINGS.youtubeRedirectUri,
    tiktokClientKey: stored.tiktokClientKey?.trim() || DEFAULT_SETTINGS.tiktokClientKey,
    tiktokClientSecret: stored.tiktokClientSecret?.trim() || DEFAULT_SETTINGS.tiktokClientSecret,
    tiktokRedirectUri: stored.tiktokRedirectUri?.trim() || DEFAULT_SETTINGS.tiktokRedirectUri,
  };
}

export function updateSettings(patch: Partial<ServerSettings>): ServerSettings {
  const current = getSettings();
  const merged: ServerSettings = { ...current, ...patch };
  atomicWriteJson(SETTINGS_PATH, merged);
  return merged;
}

function maskSecret(val: string): string {
  const trimmed = (val || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function getPublicSettings(): PublicSettings {
  const s = getSettings();
  return {
    hasGeminiKey: Boolean(s.geminiApiKey?.trim()),
    geminiKeyPreview: maskSecret(s.geminiApiKey),
    hasElevenLabsKey: Boolean(s.elevenLabsApiKey?.trim()),
    elevenLabsKeyPreview: maskSecret(s.elevenLabsApiKey),
    hasServerCookies: hasServerCookies(),
    isCloudServer: IS_CONSTRAINED_CLOUD,
    youtubeConfigured: Boolean(s.youtubeClientId?.trim() && s.youtubeClientSecret?.trim()),
    youtubeConnected: Boolean(s.youtubeTokens?.access_token || s.youtubeTokens?.refresh_token),
    youtubeClientIdPreview: maskSecret(s.youtubeClientId),
    youtubeRedirectUri: s.youtubeRedirectUri,
    youtubeChannel: s.youtubeTokens
      ? {
          channelTitle: s.youtubeTokens.channelTitle,
          channelId: s.youtubeTokens.channelId,
          channelAvatar: s.youtubeTokens.channelAvatar,
        }
      : undefined,
    tiktokConfigured: Boolean(s.tiktokClientKey?.trim() && s.tiktokClientSecret?.trim()),
    tiktokConnected: Boolean(s.tiktokTokens?.access_token),
    tiktokClientKeyPreview: maskSecret(s.tiktokClientKey),
    tiktokRedirectUri: s.tiktokRedirectUri,
    tiktokAccount: s.tiktokTokens
      ? {
          displayName: s.tiktokTokens.display_name,
          openId: s.tiktokTokens.open_id,
          avatarUrl: s.tiktokTokens.avatar_url,
        }
      : undefined,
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
