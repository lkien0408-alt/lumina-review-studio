import path from 'node:path';
import { v4 as uuid } from 'uuid';
import {
  DEFAULT_PRO_AUDIO,
  DEFAULT_PRO_RENDER,
  getAutoPilotConfig,
  getProject,
  getProjectDir,
  getSettings,
  listProjects,
  ROOT_DIR,
  toMediaUrl,
  updateAutoPilotConfig,
  upsertAutoPilotLog,
  upsertProject,
} from '../store.js';
import type {
  AspectRatio,
  AutoPilotConfig,
  AutoPilotRunLog,
  ExpressRunStatus,
  HotVideoItem,
  NicheType,
  OutputLanguage,
  Project,
  SourceRegion,
  SubtitlePreset,
  ToneType,
} from '../types.js';
import { applyComplianceAutoFix, evaluateCompliance } from './complianceService.js';
import { execProcess, fetchChineseVideo, probeMedia } from './mediaService.js';
import { renderFinalVideo } from './renderService.js';
import { createAndMaybeRunPublishJob } from './schedulerService.js';
import { generateReviewScript, LANGUAGE_META } from './scriptService.js';
import { generateProjectVoiceover } from './ttsService.js';

const expressStatuses = new Map<string, ExpressRunStatus>();
let autoPilotTimer: NodeJS.Timeout | null = null;
let autoPilotRunning = false;

export function getExpressStatus(projectId: string): ExpressRunStatus {
  return (
    expressStatuses.get(projectId) || {
      projectId,
      stage: 'idle',
      stepIndex: 0,
      progress: 0,
      message: 'Sẵn sàng chạy tự động',
    }
  );
}

function setExpressStatus(st: ExpressRunStatus): void {
  expressStatuses.set(st.projectId, st);
}

export async function discoverHotVideos(params: {
  topics?: NicheType[];
  regions?: SourceRegion[];
  keywords?: string;
  durationFilter?: 'any' | 'short' | 'long';
  limit?: number;
}): Promise<HotVideoItem[]> {
  const scriptPath = path.join(ROOT_DIR, 'python', 'discover_hot_videos.py');
  const topics = (params.topics && params.topics.length > 0 ? params.topics : ['tech', 'gadget', 'food']).join(',');
  const regions = (params.regions && params.regions.length > 0 ? params.regions : ['CN', 'GLOBAL']).join(',');
  const args = [
    scriptPath,
    '--topics',
    topics,
    '--regions',
    regions,
    '--duration-filter',
    params.durationFilter || 'any',
    '--limit',
    String(params.limit || 12),
  ];
  if (params.keywords?.trim()) {
    args.push('--keywords', params.keywords.trim());
  }

  const res = await execProcess('python', args, {
    env: { PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
  });

  const lines = res.stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const last = lines[lines.length - 1];
  if (!last) {
    throw new Error(`Không quét được video hot: ${res.stderr}`);
  }
  const parsed = JSON.parse(last) as { ok: boolean; items?: HotVideoItem[]; message?: string };
  if (!parsed.ok) {
    throw new Error(parsed.message || 'Lỗi quét video hot.');
  }
  return parsed.items || [];
}

export async function runExpressPipeline(
  projectId: string,
  options: {
    outputLanguage?: OutputLanguage;
    niche?: NicheType;
    tone?: ToneType;
    targetFormat?: AspectRatio;
    subtitlePreset?: SubtitlePreset;
    autoInsertMemes?: boolean;
    voiceEngine?: 'gemini' | 'edge' | 'elevenlabs';
    voiceId?: string;
    autoPublishPlatforms?: Array<'youtube' | 'tiktok'>;
    privacyStatus?: 'public' | 'unlisted' | 'private';
  } = {},
): Promise<Project> {
  let proj = getProject(projectId);
  if (!proj) {
    throw new Error('Không tìm thấy dự án.');
  }

  try {
    const lang = options.outputLanguage || proj.outputLanguage || 'vi-VN';
    const niche = options.niche || proj.niche;
    const tone = options.tone || proj.tone;
    const targetFormat = options.targetFormat || proj.targetFormat;
    const subtitlePreset = options.subtitlePreset || proj.proRender.subtitlePreset || 'viral_bold';
    const autoInsertMemes = options.autoInsertMemes !== false;

    setExpressStatus({
      projectId,
      stage: 'script',
      stepIndex: 1,
      progress: 15,
      message: `Đang viết kịch bản review (${LANGUAGE_META[lang]?.nativeName || lang}) & gợi ý meme...`,
    });

    const scriptOut = await generateReviewScript(proj, {
      niche,
      tone,
      targetFormat,
      outputLanguage: lang,
      useVocalTags: true,
      autoInsertMemes,
    });

    const defaultVoiceForLang =
      options.voiceId ||
      (options.voiceEngine === 'gemini' || (!options.voiceEngine && getSettings().geminiApiKey)
        ? 'Sulafat'
        : LANGUAGE_META[lang]?.defaultEdgeVoice || 'vi-VN-HoaiMyNeural');

    proj = upsertProject({
      ...proj,
      title: scriptOut.projectTitle || proj.title,
      outputLanguage: lang,
      niche,
      tone,
      targetFormat,
      scenes: scriptOut.scenes,
      seo: scriptOut.seo,
      visualConfig: { ...proj.visualConfig, aspectRatio: targetFormat },
      proRender: { ...proj.proRender, subtitlePreset },
      voiceConfig: {
        ...proj.voiceConfig,
        engine: options.voiceEngine || (getSettings().geminiApiKey ? 'gemini' : 'edge'),
        voiceId: defaultVoiceForLang,
      },
    });

    setExpressStatus({
      projectId,
      stage: 'voice',
      stepIndex: 2,
      progress: 40,
      message: 'Đang thu âm giọng tự nhiên & xử lý ấm giọng studio...',
    });

    const ttsOut = await generateProjectVoiceover(proj);
    proj = upsertProject({
      ...proj,
      scenes: ttsOut.scenes,
      fullVoiceoverPath: ttsOut.fullVoiceoverPath,
      fullVoiceoverUrl: ttsOut.fullVoiceoverUrl,
      fullVoiceoverDuration: ttsOut.fullVoiceoverDuration,
    });

    setExpressStatus({
      projectId,
      stage: 'compliance',
      stepIndex: 3,
      progress: 58,
      message: 'Đang kiểm định YPP & tối ưu cấu trúc chống trùng lặp...',
    });

    proj = upsertProject(applyComplianceAutoFix(proj));

    setExpressStatus({
      projectId,
      stage: 'render',
      stepIndex: 4,
      progress: 72,
      message: 'Đang dựng video, đốt phụ đề, chèn meme & SFX...',
    });

    const rendered = await renderFinalVideo(proj);
    proj = upsertProject({
      ...proj,
      finalRenderPath: rendered.finalRenderPath,
      finalRenderUrl: rendered.finalRenderUrl,
      srtPath: rendered.srtPath,
      srtUrl: rendered.srtUrl,
      lastRenderedAt: new Date().toISOString(),
    });

    if (options.autoPublishPlatforms && options.autoPublishPlatforms.length > 0) {
      setExpressStatus({
        projectId,
        stage: 'publish',
        stepIndex: 5,
        progress: 92,
        message: `Đang gửi lên ${options.autoPublishPlatforms.join(' & ').toUpperCase()}...`,
      });
      for (const plat of options.autoPublishPlatforms) {
        await createAndMaybeRunPublishJob({
          projectId: proj.id,
          platform: plat,
          mode: 'now',
          privacyStatus: options.privacyStatus || 'private',
          tiktokMode: plat === 'tiktok' ? 'inbox_draft' : undefined,
        });
      }
    }

    setExpressStatus({
      projectId,
      stage: 'done',
      stepIndex: 5,
      progress: 100,
      message: 'Hoàn tất tự động từ A-Z!',
    });

    return proj;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setExpressStatus({
      projectId,
      stage: 'error',
      stepIndex: 0,
      progress: 0,
      message: 'Quy trình tự động gặp lỗi',
      error: msg,
    });
    throw err;
  }
}

export async function runAutoPilotCycle(manualTrigger = false): Promise<AutoPilotRunLog> {
  if (autoPilotRunning) {
    throw new Error('Auto-Pilot đang chạy một chu kỳ khác. Vui lòng đợi hoàn tất.');
  }
  autoPilotRunning = true;
  const cfg: AutoPilotConfig = getAutoPilotConfig();
  const logId = uuid();
  const startedAt = new Date().toISOString();
  const details: string[] = [];

  let log: AutoPilotRunLog = upsertAutoPilotLog({
    id: logId,
    startedAt,
    status: 'running',
    discoveredCount: 0,
    processedCount: 0,
    publishedCount: 0,
    summary: manualTrigger ? 'Đang chạy Auto-Pilot thủ công...' : 'Auto-Pilot định kỳ đang quét video hot...',
    details,
  });

  try {
    const items = await discoverHotVideos({
      topics: cfg.topics,
      regions: cfg.regions,
      keywords: cfg.customKeywords,
      durationFilter: cfg.durationFilter,
      limit: 12,
    });

    const existingUrls = new Set(listProjects().map((p) => p.sourceUrl));
    const fresh = items.filter((it) => !existingUrls.has(it.url)).slice(0, cfg.maxVideosPerRun || 2);
    details.push(`Tìm thấy ${items.length} video hot, chọn ${fresh.length} video mới chưa xử lý.`);

    let processedCount = 0;
    let publishedCount = 0;

    for (const item of fresh) {
      const pid = uuid();
      const projDir = getProjectDir(pid);
      try {
        details.push(`Đang tải [${item.region}] ${item.title}...`);
        const fetched = await fetchChineseVideo(item.url, projDir);
        const mediaInfo = await probeMedia(fetched.filepath);

        const now = new Date().toISOString();
        const proj: Project = {
          id: pid,
          title: fetched.title,
          platform: fetched.platform,
          sourceRegion: item.region,
          sourceUrl: item.url,
          uploader: fetched.uploader || item.uploader,
          sourcePath: fetched.filepath,
          sourceUrlPath: `${toMediaUrl(fetched.filepath)}?t=${Date.now()}`,
          mediaInfo,
          outputLanguage: cfg.outputLanguage,
          niche: (cfg.topics.includes(item.topic as NicheType) ? item.topic : cfg.topics[0]) as NicheType,
          tone: cfg.tone,
          targetFormat: cfg.targetFormat,
          scenes: [],
          seo: {
            youtubeTitle: fetched.title,
            youtubeDescription: '',
            youtubeTags: [item.topic, 'review'],
            tiktokCaption: fetched.title,
            tiktokHashtags: ['#review', '#trending', '#fyp'],
            detectedChineseContext: '',
          },
          voiceConfig: {
            engine: cfg.voiceEngine,
            voiceId: cfg.voiceId,
            voiceLabel: cfg.voiceId,
            stylePrompt: '',
            rate: '+0%',
            pitch: '+0Hz',
            vocalMastering: true,
          },
          mixConfig: {
            voiceVolume: 1.0,
            bgmPreset: cfg.bgmPreset,
            bgmLabel: cfg.bgmPreset,
            bgmIsRoyaltyFree: true,
            bgmVolume: 0.14,
            originalAudioVolume: 0,
            autoDucking: true,
          },
          visualConfig: {
            aspectRatio: cfg.targetFormat,
            editorialFrame: true,
            burnSubtitles: true,
            showTopPill: true,
            showSceneHeadline: true,
            subtleMirror: false,
            channelName: 'Lumina Review',
            reviewBadge: 'Phân Tích Độc Lập',
            subtitleScale: 1,
          },
          proRender: { ...DEFAULT_PRO_RENDER, subtitlePreset: cfg.subtitlePreset },
          proAudio: { ...DEFAULT_PRO_AUDIO },
          complianceConfig: { discloseSyntheticMedia: true, creatorNotes: '' },
          createdAt: now,
          updatedAt: now,
        };
        upsertProject(proj);

        const finished = await runExpressPipeline(pid, {
          outputLanguage: cfg.outputLanguage,
          niche: proj.niche,
          tone: cfg.tone,
          targetFormat: cfg.targetFormat,
          subtitlePreset: cfg.subtitlePreset,
          autoInsertMemes: cfg.autoInsertMemes,
          voiceEngine: cfg.voiceEngine,
          voiceId: cfg.voiceId,
        });
        processedCount++;

        const comp = evaluateCompliance(finished);
        if (comp.score >= cfg.minComplianceScore) {
          const settings = getSettings();
          for (const plat of cfg.targetPlatforms) {
            const connected =
              plat === 'youtube'
                ? Boolean(settings.youtubeTokens?.access_token || settings.youtubeTokens?.refresh_token)
                : Boolean(settings.tiktokTokens?.access_token);
            if (!connected) {
              details.push(`Bỏ qua đăng ${plat.toUpperCase()} cho "${finished.title}" vì chưa kết nối OAuth.`);
              continue;
            }
            const job = await createAndMaybeRunPublishJob({
              projectId: finished.id,
              platform: plat,
              mode: 'now',
              privacyStatus: cfg.privacyStatus,
              tiktokMode: plat === 'tiktok' ? cfg.tiktokMode : undefined,
            });
            if (job.status === 'published') publishedCount++;
            details.push(`Đã gửi lên ${plat.toUpperCase()}: ${job.status}`);
          }
        } else {
          details.push(`Video đạt YPP ${comp.score}/100 (< ngưỡng ${cfg.minComplianceScore}), giữ ở trạng thái nháp.`);
        }
      } catch (itemErr) {
        details.push(`Bỏ qua "${item.title}": ${itemErr instanceof Error ? itemErr.message : String(itemErr)}`);
      }
    }

    updateAutoPilotConfig({ lastRunAt: new Date().toISOString() });
    log = upsertAutoPilotLog({
      ...log,
      finishedAt: new Date().toISOString(),
      status: 'completed',
      discoveredCount: items.length,
      processedCount,
      publishedCount,
      summary: `Hoàn tất: quét ${items.length} video hot, xử lý ${processedCount}, đăng ${publishedCount}.`,
      details,
    });
    return log;
  } catch (err) {
    log = upsertAutoPilotLog({
      ...log,
      finishedAt: new Date().toISOString(),
      status: 'failed',
      summary: `Lỗi Auto-Pilot: ${err instanceof Error ? err.message : String(err)}`,
      details,
    });
    return log;
  } finally {
    autoPilotRunning = false;
  }
}

export function startAutoPilotScheduler(): void {
  if (autoPilotTimer) return;
  autoPilotTimer = setInterval(async () => {
    const cfg = getAutoPilotConfig();
    if (!cfg.enabled || autoPilotRunning) return;
    const lastTs = cfg.lastRunAt ? new Date(cfg.lastRunAt).getTime() : 0;
    const intervalMs = Math.max(1, cfg.intervalHours || 6) * 3600 * 1000;
    if (Date.now() - lastTs >= intervalMs) {
      await runAutoPilotCycle(false);
    }
  }, 60_000);
}
