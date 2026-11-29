import fs from 'node:fs';
import path from 'node:path';
import { Buffer } from 'node:buffer';
import { createInteractionWithFallback, GEMINI_FAST_TEXT_CHAIN } from '../services/geminiClient.js';
import express from 'express';
import multer from 'multer';
import { v4 as uuid } from 'uuid';
import { getDatabaseHealth } from '../db/database.js';
import {
  getRequestAuthUser,
  requireAdmin,
  requireAuth,
  requireQuota,
  type AuthUser,
} from '../services/authService.js';
import { consumeUserQuota } from '../services/quotaService.js';
import {
  discoverHotVideos,
  getExpressStatus,
  getServerAzJob,
  listActiveServerJobsForUser,
  runAutoPilotCycle,
  runExpressPipeline,
  startServerAzJob,
} from '../services/autopilotService.js';
import { ensureBuiltinBgm, generateLyriaBgm, listBgmPresets } from '../services/bgmService.js';
import { listOnlineUsers } from '../services/communityRealtime.js';
import { applyComplianceAutoFix, evaluateCompliance } from '../services/complianceService.js';
import {
  checkSystemCapabilities,
  detectAvailableEncoders,
  fetchChineseVideo,
  generateSampleVideo,
  probeMedia,
} from '../services/mediaService.js';
import {
  deleteMemeById,
  getAllMemes,
  getMemeReactionPresets,
  saveUploadedMeme,
  SFX_PRESETS,
} from '../services/memeService.js';
import { getRenderStatus, renderFinalVideo } from '../services/renderService.js';
import { createAndMaybeRunPublishJob, executePublishJob } from '../services/schedulerService.js';
import {
  aiTuneAutoPilotConfig,
  generateReviewScript,
  generateViralSeoForProject,
  humanizeNarrationLine,
  LANGUAGE_META,
  optimizeProjectWithAi,
} from '../services/scriptService.js';
import {
  disconnectTiktok,
  getTiktokAuthUrl,
  handleTiktokCallback,
} from '../services/tiktokService.js';
import {
  generateProjectVoiceover,
  generateVoicePreviewSample,
  getCachedVoicePreview,
  getCachedVoicePreviewManifest,
  VOICE_CATALOG,
} from '../services/ttsService.js';
import {
  disconnectYoutube,
  getYoutubeAuthUrl,
  handleYoutubeCallback,
} from '../services/youtubeService.js';
import {
  COOKIES_PATH,
  DEFAULT_PRO_AUDIO,
  DEFAULT_PRO_RENDER,
  canAccessProject,
  deleteProject,
  getAutoPilotConfig,
  getProject,
  getProjectDir,
  getProjectOwnerId,
  getPublicSettings,
  getPublicSettingsForUser,
  getSettings,
  listAutoPilotLogs,
  listProjectsForUser,
  listPublishJobsForUser,
  toMediaUrl,
  updateAutoPilotConfig,
  UPLOADS_DIR,
  updateSettings,
  upsertProject,
  upsertPublishJob,
} from '../store.js';
import type {
  AspectRatio,
  BgmPresetId,
  NicheType,
  OutputLanguage,
  Project,
  PublicStats,
  SourceRegion,
  ToneType,
} from '../types.js';

const upload = multer({
  dest: UPLOADS_DIR,
  limits: { fileSize: 1024 * 1024 * 1024 },
});

function createProjectRecord(params: {
  id: string;
  title: string;
  platform: string;
  sourceRegion?: SourceRegion;
  sourceUrl: string;
  uploader?: string;
  sourcePath: string;
  mediaInfo: Project['mediaInfo'];
  targetFormat?: AspectRatio;
  outputLanguage?: OutputLanguage;
}): Project {
  const now = new Date().toISOString();
  const inferredFormat: AspectRatio =
    params.targetFormat || (params.mediaInfo.height >= params.mediaInfo.width ? '9:16' : '16:9');
  const lang: OutputLanguage = params.outputLanguage || 'vi-VN';
  const hasGemini = Boolean(getSettings().geminiApiKey?.trim());

  return {
    id: params.id,
    title: params.title,
    platform: params.platform,
    sourceRegion: params.sourceRegion || 'GLOBAL',
    sourceUrl: params.sourceUrl,
    uploader: params.uploader,
    sourcePath: params.sourcePath,
    sourceUrlPath: `${toMediaUrl(params.sourcePath)}?t=${Date.now()}`,
    mediaInfo: params.mediaInfo,
    outputLanguage: lang,
    niche: 'gadget',
    tone: 'friendly',
    targetFormat: inferredFormat,
    scenes: [],
    seo: {
      youtubeTitle: params.title,
      youtubeDescription: '',
      youtubeTags: ['review', 'đánh giá chi tiết'],
      tiktokCaption: params.title,
      tiktokHashtags: ['#review', '#trending', '#fyp'],
      detectedChineseContext: '',
    },
    voiceConfig: {
      engine: hasGemini ? 'gemini' : 'edge',
      voiceId: hasGemini ? 'Sulafat' : LANGUAGE_META[lang]?.defaultEdgeVoice || 'vi-VN-HoaiMyNeural',
      voiceLabel: hasGemini ? 'Sulafat — Ấm áp, Tự nhiên' : 'Hoài My (Tiếng Việt)',
      stylePrompt:
        'Speak in natural, warm, conversational cadence like a top human video reviewer. Never robotic.',
      rate: '+0%',
      pitch: '+0Hz',
      vocalMastering: true,
    },
    mixConfig: {
      voiceVolume: 1.0,
      bgmPreset: 'apple-minimal',
      bgmLabel: 'Apple Minimal Pad',
      bgmIsRoyaltyFree: true,
      bgmVolume: 0.14,
      originalAudioVolume: 0,
      autoDucking: true,
    },
    visualConfig: {
      aspectRatio: inferredFormat,
      editorialFrame: true,
      burnSubtitles: true,
      showTopPill: true,
      showSceneHeadline: true,
      subtleMirror: false,
      channelName: 'Lumina Review',
      reviewBadge: 'Phân Tích Độc Lập',
      subtitleScale: 1,
    },
    proRender: { ...DEFAULT_PRO_RENDER },
    proAudio: { ...DEFAULT_PRO_AUDIO },
    complianceConfig: {
      discloseSyntheticMedia: true,
      creatorNotes: '',
    },
    createdAt: now,
    updatedAt: now,
  };
}

function enrichProject(project: Project) {
  return {
    project,
    compliance: evaluateCompliance(project),
  };
}

function extractVideoUrl(raw?: string): string {
  const txt = (raw || '').trim();
  if (!txt) return '';
  const match = txt.match(/https?:\/\/[^\s<>"'\u3000]+/i);
  if (!match?.[0]) return txt;
  return match[0].replace(/[),.;!?]+$/, '');
}

function resolveRequestOrigin(req: express.Request): string {
  const protoHeader = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
  const proto = protoHeader || req.protocol || 'http';
  const host = req.get('x-forwarded-host') || req.get('host') || 'localhost:4310';
  return `${proto}://${host}`;
}

async function resolveOwnedProject(
  req: express.Request,
  res: express.Response,
  projectId: string,
): Promise<{ user: AuthUser; project: Project } | null> {
  const user = (await getRequestAuthUser(req))!;
  const project = getProject(projectId);
  if (!project) {
    res.status(404).json({ ok: false, message: 'Không tìm thấy dự án.' });
    return null;
  }
  if (!canAccessProject(project.id, user)) {
    res.status(403).json({
      ok: false,
      code: 'FORBIDDEN_PROJECT',
      message: 'Bạn không có quyền truy cập dự án thuộc tài khoản khác.',
    });
    return null;
  }
  return { user, project };
}

export function createApiRouter() {
  const router = express.Router();

  let dbHealthCache: { expiresAt: number; value: Awaited<ReturnType<typeof getDatabaseHealth>> | null } = {
    expiresAt: 0,
    value: null,
  };
  let dbHealthInflight: Promise<Awaited<ReturnType<typeof getDatabaseHealth>>> | null = null;

  let capsCache: { expiresAt: number; value: Awaited<ReturnType<typeof checkSystemCapabilities>> | null } = {
    expiresAt: 0,
    value: null,
  };
  let capsInflight: Promise<Awaited<ReturnType<typeof checkSystemCapabilities>>> | null = null;

  async function getCachedDbHealth() {
    const now = Date.now();
    if (dbHealthCache.value && now < dbHealthCache.expiresAt) {
      return dbHealthCache.value;
    }
    if (dbHealthInflight) return dbHealthInflight;
    dbHealthInflight = getDatabaseHealth()
      .then((fresh) => {
        dbHealthCache = { expiresAt: Date.now() + 10_000, value: fresh };
        return fresh;
      })
      .finally(() => {
        dbHealthInflight = null;
      });
    return dbHealthInflight;
  }

  async function getCachedCapabilities() {
    const now = Date.now();
    if (capsCache.value && now < capsCache.expiresAt) {
      return capsCache.value;
    }
    if (capsInflight) return capsInflight;
    capsInflight = checkSystemCapabilities()
      .then((fresh) => {
        capsCache = { expiresAt: Date.now() + 600_000, value: fresh };
        return fresh;
      })
      .finally(() => {
        capsInflight = null;
      });
    return capsInflight;
  }

  // Warm capabilities once in background after router initialization so first /api/health hits RAM
  setTimeout(() => {
    getCachedCapabilities().catch(() => {});
  }, 800);

  router.get('/health', async (req, res) => {
    const user = await getRequestAuthUser(req);
    const isAdmin = user?.plan === 'admin';
    const [capabilities, database, settings] = await Promise.all([
      getCachedCapabilities(),
      isAdmin ? getCachedDbHealth().catch(() => null) : Promise.resolve(null),
      getPublicSettingsForUser(user),
    ]);
    res.json({
      ok: true,
      capabilities,
      database,
      settings,
      projectCount: user ? listProjectsForUser(user.userId, isAdmin).length : 0,
      languages: LANGUAGE_META,
    });
  });

  // Live SQL-backed public stats (zero hardcoded fake counts!)
  router.get('/stats/public', async (_req, res) => {
    try {
      const db = await getCachedDbHealth();
      const onlineNow = listOnlineUsers().length;
      const pubSettings = getPublicSettings();
      const stats: PublicStats = {
        ok: true,
        dbDialect: db.dialect,
        dbLabel: db.label,
        realUsers: db.counts.realUsers,
        totalCreators: db.counts.users,
        posts: db.counts.posts,
        comments: db.counts.comments,
        messages: db.counts.messages,
        projects: db.counts.projects,
        onlineNow,
        aiBuiltInReady: pubSettings.aiBuiltInReady,
      };
      res.json(stats);
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.get('/capabilities/encoders', async (_req, res) => {
    const encoders = await detectAvailableEncoders();
    res.json({ ok: true, encoders });
  });

  // Safe public CDN thumbnail proxy (solves Bilibili Referer hotlink 403 in browser)
  router.get('/proxy/thumb', async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) {
      res.status(400).end();
      return;
    }
    try {
      const parsed = new URL(rawUrl);
      const allowed =
        parsed.protocol === 'https:' &&
        (parsed.hostname.endsWith('hdslb.com') ||
          parsed.hostname.endsWith('ytimg.com') ||
          parsed.hostname.endsWith('ggpht.com'));
      if (!allowed) {
        res.status(403).end();
        return;
      }
      const upstream = await fetch(rawUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
          Referer: parsed.hostname.endsWith('hdslb.com') ? 'https://www.bilibili.com/' : '',
        },
      });
      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }
      const ctype = upstream.headers.get('content-type') || 'image/jpeg';
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', ctype);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buf);
    } catch {
      res.status(404).end();
    }
  });

  // Public Settings Snapshot (zero secret leaks; admin-only previews strictly gated)
  router.get('/settings', async (req, res) => {
    const user = await getRequestAuthUser(req);
    res.json({ ok: true, settings: await getPublicSettingsForUser(user) });
  });

  router.put('/settings', requireAdmin, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    const body = req.body as Record<string, string | undefined>;
    const patch: Record<string, string> = {};
    const fields = [
      'geminiApiKey',
      'elevenLabsApiKey',
      'youtubeClientId',
      'youtubeClientSecret',
      'youtubeRedirectUri',
      'tiktokClientKey',
      'tiktokClientSecret',
      'tiktokRedirectUri',
    ] as const;

    for (const f of fields) {
      if (typeof body[f] === 'string') {
        patch[f] = body[f]!.trim();
      }
    }
    updateSettings(patch);
    res.json({ ok: true, settings: await getPublicSettingsForUser(user) });
  });

  // Server-side Cookies Vault (Admin ONLY)
  router.post('/settings/cookies', requireAdmin, upload.single('cookies'), async (req, res) => {
    try {
      const user = (await getRequestAuthUser(req))!;
      let content = '';
      if (req.file?.path) {
        content = fs.readFileSync(req.file.path, 'utf8');
        try {
          fs.unlinkSync(req.file.path);
        } catch {
          // ignore
        }
      } else if (typeof req.body?.cookiesText === 'string') {
        content = req.body.cookiesText;
      }

      const trimmed = content.trim();
      if (!trimmed || trimmed.length < 16) {
        res.status(400).json({
          ok: false,
          message: 'Nội dung file cookies.txt trống hoặc không hợp lệ.',
        });
        return;
      }
      if (/<!doctype html|<html/i.test(trimmed.slice(0, 300))) {
        res.status(400).json({
          ok: false,
          message: 'File tải lên là trang HTML chứ không phải định dạng Netscape cookies.txt.',
        });
        return;
      }

      fs.mkdirSync(path.dirname(COOKIES_PATH), { recursive: true });
      fs.writeFileSync(COOKIES_PATH, trimmed, 'utf8');
      res.json({ ok: true, settings: await getPublicSettingsForUser(user) });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Không thể lưu cookies trên server.',
      });
    }
  });

  router.delete('/settings/cookies', requireAdmin, async (req, res) => {
    try {
      const user = (await getRequestAuthUser(req))!;
      if (fs.existsSync(COOKIES_PATH)) {
        fs.unlinkSync(COOKIES_PATH);
      }
      res.json({ ok: true, settings: await getPublicSettingsForUser(user) });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Không thể xóa cookies trên server.',
      });
    }
  });

  router.post('/settings/test-gemini', requireAuth, async (req, res) => {
    try {
      const user = (await getRequestAuthUser(req))!;
      const candidateKey =
        (user.plan === 'admin' ? (req.body?.geminiApiKey as string | undefined)?.trim() : undefined) ||
        getSettings().geminiApiKey?.trim();
      if (!candidateKey) {
        res.status(400).json({ ok: false, message: 'Hệ thống AI Lumina hiện đang bảo trì cấu hình.' });
        return;
      }
      const out = await createInteractionWithFallback(candidateKey, GEMINI_FAST_TEXT_CHAIN, {
        input: 'Reply with a single word: OK',
      });
      res.json({
        ok: true,
        message: 'Hệ thống AI Lumina đang hoạt động ổn định và sẵn sàng!',
        reply: out.output_text,
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: `Kiểm tra AI Lumina thất bại: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  });

  // Hot Video Discovery & Auto-Pilot
  router.post('/discover/hot', requireAuth, requireQuota({ aiCredits: 1 }), async (req, res) => {
    try {
      const items = await discoverHotVideos({
        topics: req.body?.topics,
        regions: req.body?.regions,
        keywords: req.body?.keywords,
        durationFilter: req.body?.durationFilter,
        limit: req.body?.limit || 12,
      });
      res.json({ ok: true, items });
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.get('/autopilot/config', requireAuth, (_req, res) => {
    res.json({ ok: true, config: getAutoPilotConfig(), logs: listAutoPilotLogs() });
  });

  router.put('/autopilot/config', requireAdmin, (req, res) => {
    const updated = updateAutoPilotConfig(req.body || {});
    res.json({ ok: true, config: updated });
  });

  router.post('/autopilot/run', requireAdmin, requireQuota({ aiCredits: 2, renders: 1 }), async (_req, res) => {
    runAutoPilotCycle(true).catch((err) => console.error('[AutoPilot Error]', err));
    res.json({ ok: true, started: true, logs: listAutoPilotLogs() });
  });

  router.get('/autopilot/logs', requireAuth, (_req, res) => {
    res.json({ ok: true, logs: listAutoPilotLogs(), config: getAutoPilotConfig() });
  });

  router.post('/autopilot/ai-tune', requireAdmin, requireQuota({ aiCredits: 2 }), async (req, res) => {
    try {
      const merged = { ...getAutoPilotConfig(), ...(req.body || {}) };
      const result = await aiTuneAutoPilotConfig(merged);
      const saved = updateAutoPilotConfig(result.config);
      res.json({
        ok: true,
        config: saved,
        changes: result.changes,
        usedAi: result.usedAi,
        summary: result.summary,
      });
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  // Memes & SFX
  router.get('/memes', (req, res) => {
    const lang = (req.query.lang as OutputLanguage) || 'vi-VN';
    res.json({
      ok: true,
      memes: getAllMemes(),
      reactionPresets: getMemeReactionPresets(lang),
      sfxPresets: SFX_PRESETS,
    });
  });

  router.post('/memes/upload', requireAuth, upload.single('image'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ ok: false, message: 'Thiếu file ảnh meme (PNG/JPG/WebP).' });
      return;
    }
    const asset = saveUploadedMeme(
      req.file.path,
      req.file.originalname,
      req.body?.label as string | undefined,
    );
    res.json({ ok: true, meme: asset });
  });

  router.delete('/memes/:id', requireAdmin, (req, res) => {
    const ok = deleteMemeById(String(req.params.id));
    res.json({ ok });
  });

  // Projects (strictly isolated per owner + Admin access)
  router.get('/projects', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    const items = listProjectsForUser(user.userId, user.plan === 'admin').map((p) => ({
      ...p,
      complianceScore: evaluateCompliance(p).score,
    }));
    res.json({ ok: true, projects: items });
  });

  router.get('/projects/:id', requireAuth, async (req, res) => {
    const owned = await resolveOwnedProject(req, res, String(req.params.id));
    if (!owned) return;
    res.json({ ok: true, ...enrichProject(owned.project) });
  });

  router.patch('/projects/:id', requireAuth, async (req, res) => {
    const owned = await resolveOwnedProject(req, res, String(req.params.id));
    if (!owned) return;
    const { user, project: existing } = owned;
    const patch = req.body as Partial<Project>;
    const updated: Project = {
      ...existing,
      ...patch,
      id: existing.id,
      mediaInfo: existing.mediaInfo,
      sourcePath: existing.sourcePath,
      sourceUrlPath: existing.sourceUrlPath,
      voiceConfig: { ...existing.voiceConfig, ...(patch.voiceConfig || {}) },
      mixConfig: { ...existing.mixConfig, ...(patch.mixConfig || {}) },
      visualConfig: { ...existing.visualConfig, ...(patch.visualConfig || {}) },
      proRender: { ...existing.proRender, ...(patch.proRender || {}) },
      proAudio: { ...existing.proAudio, ...(patch.proAudio || {}) },
      complianceConfig: { ...existing.complianceConfig, ...(patch.complianceConfig || {}) },
      seo: { ...existing.seo, ...(patch.seo || {}) },
    };
    const saved = upsertProject(updated, user.userId);
    res.json({ ok: true, ...enrichProject(saved) });
  });

  router.delete('/projects/:id', requireAuth, async (req, res) => {
    const owned = await resolveOwnedProject(req, res, String(req.params.id));
    if (!owned) return;
    const removed = deleteProject(owned.project.id);
    res.json({ ok: removed });
  });

  // Clean sample clip starter
  router.post('/projects/demo', requireAuth, async (req, res) => {
    try {
      const user = (await getRequestAuthUser(req))!;
      const format: AspectRatio = req.body?.format === '16:9' ? '16:9' : '9:16';
      const id = uuid();
      const projDir = getProjectDir(id);
      const sourcePath = path.join(projDir, 'source.mp4');
      const mediaInfo = await generateSampleVideo(sourcePath, format);
      const proj = createProjectRecord({
        id,
        title: 'Đánh Giá Thiết Bị Công Nghệ Mới',
        platform: 'studio',
        sourceRegion: 'GLOBAL',
        sourceUrl: '',
        uploader: user.displayName || 'Lumina Studio',
        sourcePath,
        mediaInfo,
        targetFormat: format,
      });
      const saved = upsertProject(proj, user.userId);
      res.json({ ok: true, ...enrichProject(saved) });
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  // Global URL Import
  router.post('/projects/import-url', requireAuth, upload.single('cookies'), async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    const url = extractVideoUrl(req.body?.url as string | undefined);
    if (!url || !/^https?:\/\//i.test(url)) {
      res.status(400).json({ ok: false, message: 'Vui lòng dán đường dẫn video hợp lệ (bắt đầu bằng https://).' });
      return;
    }
    const id = uuid();
    const projDir = getProjectDir(id);
    try {
      const cookiesPath = req.file?.path;
      const fetched = await fetchChineseVideo(url, projDir, cookiesPath);
      if (cookiesPath && fs.existsSync(cookiesPath)) {
        fs.unlinkSync(cookiesPath);
      }
      const mediaInfo = await probeMedia(fetched.filepath);
      const proj = createProjectRecord({
        id,
        title: fetched.title,
        platform: fetched.platform,
        sourceRegion: fetched.region,
        sourceUrl: url,
        uploader: fetched.uploader,
        sourcePath: fetched.filepath,
        mediaInfo,
      });
      const saved = upsertProject(proj, user.userId);
      res.json({ ok: true, ...enrichProject(saved) });
    } catch (err) {
      if (fs.existsSync(projDir)) {
        fs.rmSync(projDir, { recursive: true, force: true });
      }
      const e = err as Error & { code?: string };
      res.status(400).json({
        ok: false,
        code: e.code || 'IMPORT_ERROR',
        message: e.message,
      });
    }
  });

  // Upload local video MP4/MOV
  router.post('/projects/upload', requireAuth, upload.single('video'), async (req, res) => {
    if (!req.file) {
      res.status(400).json({ ok: false, message: 'Không nhận được file video upload.' });
      return;
    }
    const user = (await getRequestAuthUser(req))!;
    const id = uuid();
    const projDir = getProjectDir(id);
    try {
      const ext = path.extname(req.file.originalname || '.mp4') || '.mp4';
      const targetPath = path.join(projDir, `source${ext}`);
      fs.renameSync(req.file.path, targetPath);
      const mediaInfo = await probeMedia(targetPath);
      const baseTitle = path.basename(req.file.originalname || 'Video Tải Lên', ext);
      const proj = createProjectRecord({
        id,
        title: baseTitle,
        platform: 'upload',
        sourceRegion: 'GLOBAL',
        sourceUrl: '',
        uploader: user.displayName || 'Tệp cục bộ',
        sourcePath: targetPath,
        mediaInfo,
      });
      const saved = upsertProject(proj, user.userId);
      res.json({ ok: true, ...enrichProject(saved) });
    } catch (err) {
      if (fs.existsSync(projDir)) {
        fs.rmSync(projDir, { recursive: true, force: true });
      }
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  // Express 1-Click Pipeline
  router.post(
    '/projects/:id/express-run',
    requireAuth,
    requireQuota({ aiCredits: 3, renders: 1 }),
    async (req, res) => {
      const owned = await resolveOwnedProject(req, res, String(req.params.id));
      if (!owned) return;
      const proj = owned.project;
      runExpressPipeline(proj.id, req.body || {}).catch((err) =>
        console.error('[Express Error]', err),
      );
      res.json({ ok: true, started: true, status: getExpressStatus(proj.id) });
    },
  );

  router.get('/projects/:id/express-status', requireAuth, async (req, res) => {
    const owned = await resolveOwnedProject(req, res, String(req.params.id));
    if (!owned) return;
    const proj = owned.project;
    const status = getExpressStatus(proj.id);
    res.json({
      ok: true,
      expressStatus: status,
      ...enrichProject(proj),
    });
  });

  // Full Server A-Z Async Job
  router.post(
    '/express/auto',
    requireAuth,
    requireQuota({ aiCredits: 3, renders: 1 }),
    async (req, res) => {
      const user = (await getRequestAuthUser(req))!;
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.projectId === 'string' && body.projectId) {
        const owned = await resolveOwnedProject(req, res, body.projectId);
        if (!owned) return;
      }
      const cleanUrl = typeof body.url === 'string' ? extractVideoUrl(body.url) : undefined;
      const job = startServerAzJob({
        ...body,
        ...(cleanUrl ? { url: cleanUrl } : {}),
        ownerUserId: user.userId,
      });
      res.json({ ok: true, job });
    },
  );

  router.get('/express/jobs/:jobId', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    const job = getServerAzJob(String(req.params.jobId));
    if (!job) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy tác vụ A-Z trên server.' });
      return;
    }
    if (user.plan !== 'admin' && job.ownerUserId && job.ownerUserId !== user.userId) {
      res.status(403).json({ ok: false, message: 'Bạn không có quyền xem tác vụ này.' });
      return;
    }
    const proj = job.projectId && canAccessProject(job.projectId, user) ? getProject(job.projectId) : null;
    res.json({
      ok: true,
      job,
      ...(proj ? enrichProject(proj) : {}),
    });
  });

  router.get('/jobs/active', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    res.json({ ok: true, jobs: listActiveServerJobsForUser(user.userId, user.plan === 'admin') });
  });

  // Script & Viral SEO
  router.post(
    '/projects/:id/script/generate',
    requireAuth,
    requireQuota({ aiCredits: 2 }),
    async (req, res) => {
      try {
        const owned = await resolveOwnedProject(req, res, String(req.params.id));
        if (!owned) return;
        const proj = owned.project;
        const niche = (req.body?.niche as NicheType) || proj.niche;
        const tone = (req.body?.tone as ToneType) || proj.tone;
        const targetFormat = (req.body?.targetFormat as AspectRatio) || proj.targetFormat;
        const outputLanguage = (req.body?.outputLanguage as OutputLanguage) || proj.outputLanguage;
        const customAngle = (req.body?.customAngle as string | undefined) || '';
        const useVocalTags = req.body?.useVocalTags !== false;
        const autoInsertMemes = req.body?.autoInsertMemes !== false;

        const result = await generateReviewScript(proj, {
          niche,
          tone,
          targetFormat,
          outputLanguage,
          customAngle,
          useVocalTags,
          autoInsertMemes,
        });

        const saved = upsertProject({
          ...proj,
          title: result.projectTitle || proj.title,
          outputLanguage,
          niche,
          tone,
          targetFormat,
          visualConfig: { ...proj.visualConfig, aspectRatio: targetFormat },
          scenes: result.scenes,
          seo: result.seo,
        });

        res.json({
          ok: true,
          usedAi: result.usedAi,
          modelUsed: result.modelUsed,
          ...enrichProject(saved),
        });
      } catch (err) {
        res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
      }
    },
  );

  router.post(
    '/projects/:id/seo/viral',
    requireAuth,
    requireQuota({ aiCredits: 2 }),
    async (req, res) => {
      try {
        const owned = await resolveOwnedProject(req, res, String(req.params.id));
        if (!owned) return;
        const proj = owned.project;
        const viralSeo = await generateViralSeoForProject(proj);
        const saved = upsertProject({ ...proj, seo: viralSeo });
        res.json({ ok: true, ...enrichProject(saved) });
      } catch (err) {
        res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
      }
    },
  );

  router.post(
    '/script/humanize',
    requireAuth,
    requireQuota({ aiCredits: 1 }),
    async (req, res) => {
      try {
        const text = (req.body?.text as string | undefined)?.trim();
        const tone = (req.body?.tone as ToneType) || 'friendly';
        const lang = (req.body?.outputLanguage as OutputLanguage) || 'vi-VN';
        if (!text) {
          res.status(400).json({ ok: false, message: 'Thiếu nội dung cần làm mượt.' });
          return;
        }
        const out = await humanizeNarrationLine(text, tone, lang);
        res.json({ ok: true, text: out });
      } catch (err) {
        res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
      }
    },
  );

  // Voices & TTS
  router.get('/voices', (_req, res) => {
    res.json({ ok: true, voices: VOICE_CATALOG, languages: LANGUAGE_META });
  });

  router.get('/voices/previews/manifest', (req, res) => {
    const lang = (req.query.lang as OutputLanguage) || 'vi-VN';
    res.json({
      ok: true,
      previews: getCachedVoicePreviewManifest(lang),
    });
  });

  router.post('/voices/preview', requireAuth, async (req, res) => {
    try {
      const payload = req.body || {};
      const cachedHit = getCachedVoicePreview(payload);
      if (cachedHit) {
        res.json({ ok: true, ...cachedHit });
        return;
      }
      const user = (await getRequestAuthUser(req))!;
      const check = await consumeUserQuota(user, { ttsPreviews: 1 });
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
      const result = await generateVoicePreviewSample(payload);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post(
    '/projects/:id/tts/generate',
    requireAuth,
    requireQuota({ aiCredits: 2 }),
    async (req, res) => {
      try {
        const owned = await resolveOwnedProject(req, res, String(req.params.id));
        if (!owned) return;
        const existing = owned.project;
        const patched = upsertProject({
          ...existing,
          outputLanguage: (req.body?.outputLanguage as OutputLanguage) || existing.outputLanguage,
          voiceConfig: { ...existing.voiceConfig, ...(req.body?.voiceConfig || {}) },
          proAudio: { ...existing.proAudio, ...(req.body?.proAudio || {}) },
        });

        const ttsOut = await generateProjectVoiceover(patched);
        const saved = upsertProject({
          ...patched,
          scenes: ttsOut.scenes,
          fullVoiceoverPath: ttsOut.fullVoiceoverPath,
          fullVoiceoverUrl: ttsOut.fullVoiceoverUrl,
          fullVoiceoverDuration: ttsOut.fullVoiceoverDuration,
        });

        res.json({
          ok: true,
          engineUsed: ttsOut.engineUsed,
          fallbackNotice: ttsOut.fallbackNotice,
          ...enrichProject(saved),
        });
      } catch (err) {
        res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
      }
    },
  );

  // BGM
  router.get('/bgm/presets', async (_req, res) => {
    const presets = await listBgmPresets();
    res.json({ ok: true, presets });
  });

  router.post('/projects/:id/bgm/select', requireAuth, async (req, res) => {
    try {
      const owned = await resolveOwnedProject(req, res, String(req.params.id));
      if (!owned) return;
      const proj = owned.project;
      const presetId = (req.body?.presetId as BgmPresetId) || 'apple-minimal';
      if (presetId === 'none') {
        const saved = upsertProject({
          ...proj,
          mixConfig: {
            ...proj.mixConfig,
            bgmPreset: 'none',
            bgmLabel: 'Không dùng nhạc nền',
            bgmPath: undefined,
            bgmUrl: undefined,
            bgmIsRoyaltyFree: true,
          },
        });
        res.json({ ok: true, ...enrichProject(saved) });
        return;
      }

      if (
        presetId === 'apple-minimal' ||
        presetId === 'lofi-chill' ||
        presetId === 'tech-pulse'
      ) {
        const track = await ensureBuiltinBgm(presetId);
        const saved = upsertProject({
          ...proj,
          mixConfig: {
            ...proj.mixConfig,
            bgmPreset: presetId,
            bgmLabel: track.label,
            bgmPath: track.filePath,
            bgmUrl: track.url,
            bgmIsRoyaltyFree: true,
          },
        });
        res.json({ ok: true, ...enrichProject(saved) });
        return;
      }

      res.status(400).json({ ok: false, message: 'Preset nhạc nền không hợp lệ.' });
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post(
    '/projects/:id/bgm/lyria',
    requireAuth,
    requireQuota({ aiCredits: 3 }),
    async (req, res) => {
      try {
        const owned = await resolveOwnedProject(req, res, String(req.params.id));
        if (!owned) return;
        const proj = owned.project;
        const track = await generateLyriaBgm(getProjectDir(proj.id), req.body?.prompt);
        const saved = upsertProject({
          ...proj,
          mixConfig: {
            ...proj.mixConfig,
            bgmPreset: 'lyria-ai',
            bgmLabel: track.label,
            bgmPath: track.filePath,
            bgmUrl: `${track.url}?t=${Date.now()}`,
            bgmIsRoyaltyFree: true,
          },
        });
        res.json({ ok: true, ...enrichProject(saved) });
      } catch (err) {
        res.status(400).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
      }
    },
  );

  router.post('/projects/:id/bgm/upload', requireAuth, upload.single('audio'), async (req, res) => {
    try {
      const owned = await resolveOwnedProject(req, res, String(req.params.id));
      if (!owned) return;
      const proj = owned.project;
      if (!req.file) {
        res.status(400).json({ ok: false, message: 'Thiếu file nhạc nền.' });
        return;
      }
      const ext = path.extname(req.file.originalname || '.mp3') || '.mp3';
      const target = path.join(getProjectDir(proj.id), `custom_bgm${ext}`);
      fs.renameSync(req.file.path, target);
      const saved = upsertProject({
        ...proj,
        mixConfig: {
          ...proj.mixConfig,
          bgmPreset: 'custom',
          bgmLabel: req.file.originalname || 'Nhạc nền tải lên',
          bgmPath: target,
          bgmUrl: `${toMediaUrl(target)}?t=${Date.now()}`,
          bgmIsRoyaltyFree: req.body?.royaltyFree !== 'false',
        },
      });
      res.json({ ok: true, ...enrichProject(saved) });
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  // YPP Compliance
  router.get('/projects/:id/compliance', requireAuth, async (req, res) => {
    const owned = await resolveOwnedProject(req, res, String(req.params.id));
    if (!owned) return;
    res.json({ ok: true, compliance: evaluateCompliance(owned.project) });
  });

  router.post('/projects/:id/compliance/autofix', requireAuth, async (req, res) => {
    const owned = await resolveOwnedProject(req, res, String(req.params.id));
    if (!owned) return;
    const fixed = upsertProject(applyComplianceAutoFix(owned.project));
    res.json({ ok: true, ...enrichProject(fixed) });
  });

  router.post(
    '/projects/:id/ai-optimize',
    requireAuth,
    requireQuota({ aiCredits: 2 }),
    async (req, res) => {
      try {
        const owned = await resolveOwnedProject(req, res, String(req.params.id));
        if (!owned) return;
        const proj = owned.project;
        const result = await optimizeProjectWithAi(proj);
        const saved = upsertProject(result.project);
        res.json({ ok: true, ...enrichProject(saved), report: result.report });
      } catch (err) {
        res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
      }
    },
  );

  // Render
  router.post(
    '/projects/:id/render',
    requireAuth,
    requireQuota({ renders: 1 }),
    async (req, res) => {
      const owned = await resolveOwnedProject(req, res, String(req.params.id));
      if (!owned) return;
      const proj = owned.project;
      if (!proj.fullVoiceoverPath || !fs.existsSync(proj.fullVoiceoverPath)) {
        res.status(400).json({
          ok: false,
          message: 'Chưa tạo file giọng đọc. Hãy tạo giọng đọc ở Bước 3 trước.',
        });
        return;
      }

      renderFinalVideo(proj)
        .then((out) => {
          const latest = getProject(proj.id) || proj;
          upsertProject({
            ...latest,
            finalRenderPath: out.finalRenderPath,
            finalRenderUrl: out.finalRenderUrl,
            srtPath: out.srtPath,
            srtUrl: out.srtUrl,
            lastRenderedAt: new Date().toISOString(),
          });
        })
        .catch((err) => {
          console.error('[Render Error]', err);
        });

      res.json({ ok: true, started: true, status: getRenderStatus(proj.id) });
    },
  );

  router.get('/projects/:id/render/status', requireAuth, async (req, res) => {
    const owned = await resolveOwnedProject(req, res, String(req.params.id));
    if (!owned) return;
    const proj = owned.project;
    const status = getRenderStatus(proj.id);
    res.json({
      ok: true,
      renderStatus: status,
      ...enrichProject(proj),
    });
  });

  // Real Per-User OAuth 2.0 YouTube & TikTok
  router.get('/auth/youtube/url', requireAuth, async (req, res) => {
    try {
      const user = (await getRequestAuthUser(req))!;
      res.json({ ok: true, url: await getYoutubeAuthUrl(user.userId, resolveRequestOrigin(req)) });
    } catch (err) {
      res.status(400).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.get('/auth/youtube/callback', async (req, res) => {
    const code = req.query.code as string | undefined;
    const state = (req.query.state as string | undefined) || '';
    if (!code || !state) {
      res.status(400).send('Thiếu authorization code hoặc state bảo mật từ Google OAuth.');
      return;
    }
    try {
      const info = await handleYoutubeCallback(code, state);
      res.send(
        `<html><body style="font-family:-apple-system,Segoe UI,sans-serif;padding:40px;text-align:center;">
          <h2>Kết nối YouTube OAuth thành công!</h2>
          <p>Kênh: <strong>${info.channelTitle || 'YouTube Channel'}</strong></p>
          <p>Bạn có thể đóng cửa sổ này và quay lại Lumina Studio.</p>
          <script>if(window.opener){window.opener.postMessage({type:'lumina-oauth',platform:'youtube'},'*');}setTimeout(()=>window.close(),1200);</script>
        </body></html>`,
      );
    } catch (err) {
      res.status(500).send(`Lỗi kết nối YouTube: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  router.post('/auth/youtube/disconnect', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    await disconnectYoutube(user.userId);
    res.json({ ok: true, settings: await getPublicSettingsForUser(user) });
  });

  router.get('/auth/tiktok/url', requireAuth, async (req, res) => {
    try {
      const user = (await getRequestAuthUser(req))!;
      res.json({ ok: true, url: getTiktokAuthUrl(user.userId, resolveRequestOrigin(req)) });
    } catch (err) {
      res.status(400).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.get('/auth/tiktok/callback', async (req, res) => {
    const code = req.query.code as string | undefined;
    const state = (req.query.state as string | undefined) || '';
    if (!code || !state) {
      res.status(400).send('Thiếu authorization code hoặc state bảo mật từ TikTok OAuth.');
      return;
    }
    try {
      const info = await handleTiktokCallback(code, state);
      res.send(
        `<html><body style="font-family:-apple-system,Segoe UI,sans-serif;padding:40px;text-align:center;">
          <h2>Kết nối TikTok OAuth thành công!</h2>
          <p>Tài khoản: <strong>${info.displayName || 'TikTok Creator'}</strong></p>
          <p>Bạn có thể đóng cửa sổ này và quay lại Lumina Studio.</p>
          <script>if(window.opener){window.opener.postMessage({type:'lumina-oauth',platform:'tiktok'},'*');}setTimeout(()=>window.close(),1200);</script>
        </body></html>`,
      );
    } catch (err) {
      res.status(500).send(`Lỗi kết nối TikTok: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  router.post('/auth/tiktok/disconnect', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    await disconnectTiktok(user.userId);
    res.json({ ok: true, settings: await getPublicSettingsForUser(user) });
  });

  // Publish & Scheduler (strictly scoped by owner)
  router.get('/publish/jobs', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    res.json({ ok: true, jobs: listPublishJobsForUser(user.userId, user.plan === 'admin') });
  });

  router.post('/projects/:id/publish', requireAuth, async (req, res) => {
    try {
      const owned = await resolveOwnedProject(req, res, String(req.params.id));
      if (!owned) return;
      const platform = req.body?.platform === 'tiktok' ? 'tiktok' : 'youtube';
      const mode = req.body?.mode === 'schedule' ? 'schedule' : 'now';
      const privacyStatus = (['public', 'unlisted', 'private'].includes(req.body?.privacyStatus)
        ? req.body.privacyStatus
        : 'private') as 'public' | 'unlisted' | 'private';
      const scheduledAt = req.body?.scheduledAt as string | undefined;
      const tiktokMode = req.body?.tiktokMode === 'direct_post' ? 'direct_post' : 'inbox_draft';

      if (mode === 'schedule' && !scheduledAt) {
        res.status(400).json({ ok: false, message: 'Vui lòng chọn thời gian hẹn giờ đăng.' });
        return;
      }

      const job = await createAndMaybeRunPublishJob({
        ownerUserId: owned.user.userId,
        projectId: owned.project.id,
        platform,
        mode,
        scheduledAt,
        privacyStatus,
        tiktokMode,
      });

      res.json({ ok: job.status !== 'failed', job });
    } catch (err) {
      res.status(400).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/publish/jobs/:jobId/retry', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    const existing = listPublishJobsForUser(user.userId, user.plan === 'admin').find(
      (j) => j.id === req.params.jobId,
    );
    if (!existing) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy tác vụ của bạn.' });
      return;
    }
    const ownerId = existing.ownerUserId || getProjectOwnerId(existing.projectId) || user.userId;
    const updated = await executePublishJob({ ...existing, ownerUserId: ownerId });
    res.json({ ok: updated.status !== 'failed', job: updated });
  });

  router.post('/publish/jobs/:jobId/cancel', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    const existing = listPublishJobsForUser(user.userId, user.plan === 'admin').find(
      (j) => j.id === req.params.jobId,
    );
    if (!existing) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy tác vụ của bạn.' });
      return;
    }
    const updated = upsertPublishJob({ ...existing, status: 'cancelled' });
    res.json({ ok: true, job: updated });
  });

  return router;
}
