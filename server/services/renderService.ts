import fs from 'node:fs';
import path from 'node:path';
import { getProjectDir, IS_CONSTRAINED_CLOUD, toMediaUrl } from '../store.js';
import type { MemePosition, Project, SceneItem, SubtitlePreset } from '../types.js';
import { ensureBuiltinBgm } from './bgmService.js';
import { BoundedSemaphore } from './concurrencyGuard.js';
import {
  execProcess,
  getFfmpegPath,
  probeDuration,
  resolveBestEncoder,
} from './mediaService.js';
import { ensureSfxFile } from './memeService.js';

export interface RenderStatus {
  projectId: string;
  status: 'idle' | 'rendering' | 'done' | 'error';
  progress: number;
  message: string;
  finalRenderUrl?: string;
  srtUrl?: string;
  error?: string;
}

const renderStatuses = new Map<string, RenderStatus>();

export function getRenderStatus(projectId: string): RenderStatus {
  return (
    renderStatuses.get(projectId) || {
      projectId,
      status: 'idle',
      progress: 0,
      message: 'Sẵn sàng xuất video',
    }
  );
}

function setRenderStatus(status: RenderStatus): void {
  renderStatuses.set(status.projectId, status);
}

function cleanSpeechForDisplay(text: string): string {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrapLines(text: string, maxCharsPerLine: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxCharsPerLine) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function splitCaptionChunks(text: string, maxChars: number): string[] {
  const clean = cleanSpeechForDisplay(text);
  if (!clean) return [];
  const clauses = clean
    .split(/(?<=[,.!?;:。！？])\s*/)
    .map((c) => c.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let buf = '';
  for (const clause of clauses) {
    if (!buf) {
      buf = clause;
    } else if (buf.length + 1 + clause.length <= maxChars * 2) {
      buf += ' ' + clause;
    } else {
      chunks.push(buf);
      buf = clause;
    }
  }
  if (buf) chunks.push(buf);

  const finalChunks: string[] = [];
  for (const c of chunks) {
    const lines = wrapLines(c, maxChars);
    for (let i = 0; i < lines.length; i += 2) {
      finalChunks.push(lines.slice(i, i + 2).join('\\N'));
    }
  }
  return finalChunks;
}

function toAssTime(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor((safe - Math.floor(safe)) * 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function toSrtTime(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.floor((safe - Math.floor(safe)) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function escapeAssText(text: string): string {
  return text.replace(/\{/g, '(').replace(/\}/g, ')');
}

const ASS_FONT = process.platform === 'linux' ? 'Noto Sans' : 'Segoe UI';

function buildSubtitleStyleLine(
  preset: SubtitlePreset,
  fontSize: number,
  marginV: number,
  marginLR: number,
): string {
  const s = (n: number) => Math.max(1, Math.round(n * (fontSize / 46)));
  // Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
  switch (preset) {
    case 'viral_bold':
      return `Style: Subtitle,${ASS_FONT},${Math.round(fontSize * 1.12)},&H0000EAFF,&H000000FF,&H00000000,&HCC000000,-1,0,0,0,100,100,0.4,0,1,${Math.max(2, s(4.5))},2,2,${marginLR},${marginLR},${marginV},1`;
    case 'cinematic':
      return `Style: Subtitle,${ASS_FONT},${Math.round(fontSize * 0.94)},&H00F2F2F7,&H000000FF,&H80000000,&H00000000,0,0,0,0,100,100,0.8,0,1,${Math.max(1.5, s(2.2))},2,2,${Math.round(marginLR * 1.15)},${Math.round(marginLR * 1.15)},${marginV},1`;
    case 'neon_pop':
      return `Style: Subtitle,${ASS_FONT},${Math.round(fontSize * 1.08)},&H0066FF88,&H000000FF,&H00201028,&HC8100A18,-1,0,0,0,100,100,0.5,0,3,${Math.max(6, s(12))},0,2,${marginLR},${marginLR},${marginV},1`;
    case 'apple_glass':
    default:
      return `Style: Subtitle,${ASS_FONT},${fontSize},&H00FFFFFF,&H000000FF,&H35000000,&H9E141416,-1,0,0,0,100,100,0.4,0,3,${Math.max(6, s(11))},0,2,${marginLR},${marginLR},${marginV},1`;
  }
}

function memeAlignment(pos: MemePosition | undefined): number {
  switch (pos) {
    case 'top_left':
      return 7;
    case 'bottom_right':
      return 3;
    case 'center_pop':
      return 5;
    case 'top_right':
    default:
      return 9;
  }
}

function buildAssAndSrt(
  project: Project,
  scenes: Array<SceneItem & { renderStart: number; renderEnd: number }>,
  width: number,
  height: number,
  totalDur: number,
): { assContent: string; srtContent: string } {
  const isVertical = height > width;
  const scaleRatio = width / (isVertical ? 1080 : 1920);
  const subScale = project.visualConfig.subtitleScale || 1;
  const subFontSize = Math.round((isVertical ? 46 : 42) * subScale * scaleRatio);
  const headlineFontSize = Math.round((isVertical ? 44 : 38) * scaleRatio);
  const pillFontSize = Math.round((isVertical ? 30 : 26) * scaleRatio);
  const memeFontSize = Math.round((isVertical ? 40 : 34) * scaleRatio);
  const subOffset = project.proRender?.subtitleMarginOffset ?? 0;
  const subMarginV = Math.max(18, Math.round(((isVertical ? 235 : 58) + subOffset) * scaleRatio));
  const subMarginLR = Math.round(52 * scaleRatio);
  const maxChars = isVertical ? 28 : 50;
  const preset = project.proRender?.subtitlePreset || 'apple_glass';

  const header = `[Script Info]
Title: Lumina Studio Review
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
ScaledBorderAndShadow: yes
WrapStyle: 1

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
${buildSubtitleStyleLine(preset, subFontSize, subMarginV, subMarginLR)}
Style: Headline,${ASS_FONT},${headlineFontSize},&H00FFFFFF,&H000000FF,&H40000000,&H880F0F12,-1,0,0,0,100,100,0.5,0,3,${Math.max(6, Math.round(12 * scaleRatio))},0,8,${Math.round(48 * scaleRatio)},${Math.round(48 * scaleRatio)},${Math.round((isVertical ? 168 : 72) * scaleRatio)},1
Style: TopPill,${ASS_FONT},${pillFontSize},&H00F5F5F7,&H000000FF,&H00000000,&H8A000000,-1,0,0,0,100,100,0.6,0,3,${Math.max(5, Math.round(9 * scaleRatio))},0,8,${Math.round(40 * scaleRatio)},${Math.round(40 * scaleRatio)},${Math.round((isVertical ? 88 : 24) * scaleRatio)},1
Style: MemeBadge,${ASS_FONT},${memeFontSize},&H0000E5FF,&H000000FF,&H00000000,&HC4101016,-1,0,0,0,100,100,0.5,0,3,${Math.max(6, Math.round(12 * scaleRatio))},0,9,${Math.round(44 * scaleRatio)},${Math.round(44 * scaleRatio)},${Math.round((isVertical ? 280 : 120) * scaleRatio)},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const assLines: string[] = [];
  const srtBlocks: string[] = [];
  let srtIndex = 1;

  if (project.visualConfig.showTopPill) {
    const channel = project.visualConfig.channelName?.trim() || 'Lumina Review';
    const badge = project.visualConfig.reviewBadge?.trim() || 'Phân Tích Độc Lập';
    const pillText = escapeAssText(`${channel}  •  ${badge}`);
    assLines.push(
      `Dialogue: 2,0:00:00.00,${toAssTime(totalDur)},TopPill,,0,0,0,,{\\fad(300,300)}${pillText}`,
    );
  }

  for (const s of scenes) {
    const dur = Math.max(0.5, s.renderEnd - s.renderStart);

    if (project.visualConfig.showSceneHeadline && s.overlayHeadline?.trim()) {
      const scoreSuffix = s.scoreTag ? `  [${s.scoreTag}]` : '';
      const hl = escapeAssText(`${s.overlayHeadline.trim()}${scoreSuffix}`);
      const hlEnd = Math.max(s.renderStart + 0.3, s.renderEnd - 0.06);
      assLines.push(
        `Dialogue: 1,${toAssTime(s.renderStart)},${toAssTime(hlEnd)},Headline,,0,0,0,,{\\fad(180,150)}${hl}`,
      );
    }

    // Animated Meme Reaction Badge
    if (s.memeText?.trim()) {
      const memeEnd = Math.min(s.renderEnd, s.renderStart + Math.min(dur, 3.2));
      const align = memeAlignment(s.memePosition);
      const popTag = `{\\an${align}\\fad(120,180)\\fscx75\\fscy75\\t(0,160,\\fscx108\\fscy108)\\t(160,280,\\fscx100\\fscy100)}`;
      assLines.push(
        `Dialogue: 3,${toAssTime(s.renderStart)},${toAssTime(memeEnd)},MemeBadge,,0,0,0,,${popTag}${escapeAssText(s.memeText.trim())}`,
      );
    }

    // Subtitles synchronized proportionally across clauses inside the scene
    const chunks = splitCaptionChunks(s.narration, maxChars);
    if (chunks.length > 0) {
      const totalChars = chunks.reduce((acc, c) => acc + c.length, 0) || 1;
      let chunkStart = s.renderStart;
      chunks.forEach((chunk, ci) => {
        const share = chunk.length / totalChars;
        const chunkEnd =
          ci === chunks.length - 1 ? s.renderEnd : Math.min(s.renderEnd, chunkStart + dur * share);
        if (project.visualConfig.burnSubtitles) {
          assLines.push(
            `Dialogue: 0,${toAssTime(chunkStart)},${toAssTime(chunkEnd)},Subtitle,,0,0,0,,${escapeAssText(chunk)}`,
          );
        }
        srtBlocks.push(
          `${srtIndex++}\n${toSrtTime(chunkStart)} --> ${toSrtTime(chunkEnd)}\n${chunk.replace(/\\N/g, '\n')}\n`,
        );
        chunkStart = chunkEnd;
      });
    }
  }

  return {
    assContent: '\uFEFF' + header + assLines.join('\n') + '\n',
    srtContent: srtBlocks.join('\n'),
  };
}

function parseTimecodeToSec(tc: string): number {
  const parts = tc.split(':');
  if (parts.length !== 3) return 0;
  return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
}

function overlayCoords(pos: MemePosition | undefined, isVertical: boolean, scaleRatio = 1): string {
  const m = Math.round(44 * scaleRatio);
  const yTop = Math.round(220 * scaleRatio);
  const yBot = Math.round(340 * scaleRatio);
  const mH = Math.round(56 * scaleRatio);
  const yTopH = Math.round(96 * scaleRatio);
  const yBotH = Math.round(140 * scaleRatio);
  switch (pos) {
    case 'top_left':
      return isVertical ? `${m}:${yTop}` : `${mH}:${yTopH}`;
    case 'bottom_right':
      return isVertical ? `W-w-${m}:H-h-${yBot}` : `W-w-${mH}:H-h-${yBotH}`;
    case 'center_pop':
      return '(W-w)/2:(H-h)/2';
    case 'top_right':
    default:
      return isVertical ? `W-w-${m}:${yTop}` : `W-w-${mH}:${yTopH}`;
  }
}

const renderSemaphore = new BoundedSemaphore(IS_CONSTRAINED_CLOUD ? 1 : 2);

export async function renderFinalVideo(project: Project): Promise<{
  finalRenderPath: string;
  finalRenderUrl: string;
  srtPath: string;
  srtUrl: string;
}> {
  return renderSemaphore.run(
    () => renderFinalVideoInternal(project),
    (position) => {
      setRenderStatus({
        projectId: project.id,
        status: 'rendering',
        progress: 6,
        message: `Đang xếp hàng trên Cloud (vị trí #${position})...`,
      });
    },
  );
}

async function renderFinalVideoInternal(project: Project): Promise<{
  finalRenderPath: string;
  finalRenderUrl: string;
  srtPath: string;
  srtUrl: string;
}> {
  if (!fs.existsSync(project.sourcePath)) {
    throw new Error('Không tìm thấy file video nguồn.');
  }
  if (!project.scenes || project.scenes.length === 0) {
    throw new Error('Kịch bản đang trống. Hãy tạo kịch bản trước khi dựng video.');
  }
  if (!project.fullVoiceoverPath || !fs.existsSync(project.fullVoiceoverPath)) {
    throw new Error('Chưa tạo file giọng đọc. Hãy tạo giọng đọc ở Bước 3 trước.');
  }

  const projectDir = getProjectDir(project.id);
  const workDir = path.join(projectDir, 'render');
  fs.mkdirSync(workDir, { recursive: true });

  try {
    const isVertical = project.visualConfig.aspectRatio === '9:16';
    const W = isVertical
      ? IS_CONSTRAINED_CLOUD
        ? 720
        : 1080
      : IS_CONSTRAINED_CLOUD
        ? 1280
        : 1920;
    const H = isVertical
      ? IS_CONSTRAINED_CLOUD
        ? 1280
        : 1920
      : IS_CONSTRAINED_CLOUD
        ? 720
        : 1080;
    const scaleRatio = W / (isVertical ? 1080 : 1920);
    const fps = IS_CONSTRAINED_CLOUD
      ? Math.min(24, project.proRender?.fps || 24)
      : project.proRender?.fps || 30;

  setRenderStatus({
    projectId: project.id,
    status: 'rendering',
    progress: 6,
    message: 'Đang chuẩn bị âm thanh, SFX meme & encoder phần cứng...',
  });

  // Resolve BGM
  let bgmPath: string | undefined;
  if (project.mixConfig.bgmPreset && project.mixConfig.bgmPreset !== 'none') {
    if (
      project.mixConfig.bgmPreset === 'apple-minimal' ||
      project.mixConfig.bgmPreset === 'lofi-chill' ||
      project.mixConfig.bgmPreset === 'tech-pulse'
    ) {
      const track = await ensureBuiltinBgm(project.mixConfig.bgmPreset);
      bgmPath = track.filePath;
    } else if (project.mixConfig.bgmPath && fs.existsSync(project.mixConfig.bgmPath)) {
      bgmPath = project.mixConfig.bgmPath;
    }
  }

  const totalVoiceDur = await probeDuration(project.fullVoiceoverPath);
  const safeSrcDur = Math.max(2, project.mediaInfo.duration || 18);

  let cursor = 0;
  const timelineScenes = project.scenes.map((s, idx) => {
    const start = s.startSec ?? cursor;
    const rawDur = s.audioDuration || Math.max(2.5, s.clipEnd - s.clipStart);
    const tailGap = idx < project.scenes.length - 1 ? 0.22 : 0.15;
    const end = s.endSec ?? start + rawDur;
    cursor = end + tailGap;
    return {
      ...s,
      renderStart: start,
      renderEnd: idx === project.scenes.length - 1 ? Math.max(end, totalVoiceDur) : end + tailGap,
    };
  });

  const { assContent, srtContent } = buildAssAndSrt(
    project,
    timelineScenes,
    W,
    H,
    totalVoiceDur,
  );
  const assPath = path.join(workDir, 'overlays.ass');
  const srtPath = path.join(projectDir, 'captions.srt');
  fs.writeFileSync(assPath, assContent, 'utf8');
  fs.writeFileSync(srtPath, srtContent, 'utf8');

  const ffmpeg = getFfmpegPath();
  const filterSteps: string[] = [];

  const includeOrigAudio =
    project.mediaInfo.hasAudio && (project.mixConfig.originalAudioVolume ?? 0) > 0.01;
  const origVol = project.mixConfig.originalAudioVolume ?? 0;

  const bright = project.proRender?.brightness ?? 0;
  const contrast = project.proRender?.contrast ?? 1.04;
  const sat = project.proRender?.saturation ?? 1.06;
  const vignetteStr = project.proRender?.vignette ? ',vignette=PI/5' : '';

  const ffmpegInputs: string[] = [];
  let nextInputIdx = 0;
  let origAudioReady = false;

  const useCloudFastContinuous =
    IS_CONSTRAINED_CLOUD && (timelineScenes.length <= 1 || safeSrcDur <= totalVoiceDur * 1.45);

  if (useCloudFastContinuous) {
    // Low-RAM Cloud Fast Path: 1 single decoder looping smoothly across totalVoiceDur (0 freeze frames, minimal RAM)
    const vidIn = nextInputIdx++;
    ffmpegInputs.push('-stream_loop', '-1', '-i', project.sourcePath);
    filterSteps.push(
      `[${vidIn}:v]fps=${fps},trim=duration=${totalVoiceDur.toFixed(3)},setpts=PTS-STARTPTS,setsar=1[v_cat]`,
    );
    if (includeOrigAudio) {
      filterSteps.push(
        `[${vidIn}:a]atrim=duration=${totalVoiceDur.toFixed(3)},asetpts=PTS-STARTPTS,apad=pad_dur=${totalVoiceDur.toFixed(3)},atrim=duration=${totalVoiceDur.toFixed(3)},asetpts=PTS-STARTPTS,volume=${origVol.toFixed(3)}[orig_a]`,
      );
      origAudioReady = true;
    }
  } else if (IS_CONSTRAINED_CLOUD) {
    // Low-RAM Cloud Multi-Scene Long-Source Path: extract each scene sequentially with 1 decoder -> lossless concat -> single compositing pass
    const segPaths: string[] = [];
    const needPrescale =
      (project.mediaInfo.width || 0) > W || (project.mediaInfo.height || 0) > H;
    const prescaleVf = needPrescale
      ? `,scale=${W}:${H}:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2`
      : '';

    for (let idx = 0; idx < timelineScenes.length; idx++) {
      const scene = timelineScenes[idx];
      const targetDur = Math.max(0.8, scene.renderEnd - scene.renderStart);
      const clipStart = Math.max(0, Math.min(safeSrcDur - 0.8, scene.clipStart));
      const segPath = path.join(workDir, `seg_${idx}.mp4`);

      setRenderStatus({
        projectId: project.id,
        status: 'rendering',
        progress: Math.round(8 + ((idx + 1) / (timelineScenes.length + 1)) * 18),
        message: `Đang tách cảnh ${idx + 1}/${timelineScenes.length} (chế độ tiết kiệm RAM)...`,
      });

      const segArgs: string[] = ['-y'];
      if (safeSrcDur >= targetDur + 0.15) {
        const seekStart = Math.max(0, Math.min(safeSrcDur - targetDur - 0.05, clipStart));
        segArgs.push('-ss', seekStart.toFixed(3), '-t', (targetDur + 0.35).toFixed(3), '-i', project.sourcePath);
      } else {
        segArgs.push('-stream_loop', '-1', '-i', project.sourcePath);
      }

      segArgs.push(
        '-vf',
        `fps=${fps}${prescaleVf},trim=duration=${targetDur.toFixed(3)},setpts=PTS-STARTPTS,setsar=1`,
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        '21',
        '-threads',
        '1',
        '-g',
        String(fps),
        '-bf',
        '0',
        '-pix_fmt',
        'yuv420p',
      );

      if (includeOrigAudio) {
        segArgs.push(
          '-af',
          `atrim=duration=${targetDur.toFixed(3)},asetpts=PTS-STARTPTS,apad=pad_dur=${targetDur.toFixed(3)},atrim=duration=${targetDur.toFixed(3)},asetpts=PTS-STARTPTS`,
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          '-ar',
          '48000',
          '-ac',
          '2',
        );
      } else {
        segArgs.push('-an');
      }

      segArgs.push(segPath);
      const segRes = await execProcess(ffmpeg, segArgs, { cwd: workDir });
      if (segRes.code !== 0) {
        throw new Error(`FFmpeg tách cảnh ${idx + 1} lỗi: ${segRes.stderr.slice(-500)}`);
      }
      segPaths.push(segPath);
    }

    const concatListPath = path.join(workDir, 'concat_list.txt');
    const stitchedPath = path.join(workDir, 'stitched.mp4');
    fs.writeFileSync(
      concatListPath,
      segPaths.map((p) => `file '${path.basename(p).replace(/'/g, "'\\''")}'`).join('\n'),
      'utf8',
    );
    const concatRes = await execProcess(
      ffmpeg,
      ['-y', '-f', 'concat', '-safe', '0', '-i', 'concat_list.txt', '-c', 'copy', stitchedPath],
      { cwd: workDir },
    );
    for (const p of segPaths) {
      try {
        fs.unlinkSync(p);
      } catch {
        // ignore
      }
    }
    if (concatRes.code !== 0) {
      throw new Error(`FFmpeg ghép cảnh lỗi: ${concatRes.stderr.slice(-500)}`);
    }

    const stitchedIdx = nextInputIdx++;
    ffmpegInputs.push('-i', stitchedPath);
    filterSteps.push(`[${stitchedIdx}:v]fps=${fps},setpts=PTS-STARTPTS,setsar=1[v_cat]`);
    if (includeOrigAudio) {
      filterSteps.push(`[${stitchedIdx}:a]asetpts=PTS-STARTPTS,volume=${origVol.toFixed(3)}[orig_a]`);
      origAudioReady = true;
    }
  } else {
    // Desktop Path: parallel per-scene seek inputs -> normalize -> single concat -> shared visual pipeline
    const vConcatInputs: string[] = [];
    const aConcatInputs: string[] = [];

    timelineScenes.forEach((scene, idx) => {
      const targetDur = Math.max(0.8, scene.renderEnd - scene.renderStart);
      const clipStart = Math.max(0, Math.min(safeSrcDur - 0.8, scene.clipStart));
      const sceneInIdx = nextInputIdx++;

      if (safeSrcDur >= targetDur + 0.15) {
        const seekStart = Math.max(0, Math.min(safeSrcDur - targetDur - 0.05, clipStart));
        ffmpegInputs.push(
          '-ss',
          seekStart.toFixed(3),
          '-t',
          (targetDur + 0.35).toFixed(3),
          '-i',
          project.sourcePath,
        );
      } else {
        ffmpegInputs.push('-stream_loop', '-1', '-i', project.sourcePath);
      }

      filterSteps.push(
        `[${sceneInIdx}:v]fps=${fps},trim=duration=${targetDur.toFixed(3)},setpts=PTS-STARTPTS,setsar=1[v_${idx}]`,
      );
      vConcatInputs.push(`[v_${idx}]`);

      if (includeOrigAudio) {
        filterSteps.push(
          `[${sceneInIdx}:a]atrim=duration=${targetDur.toFixed(3)},asetpts=PTS-STARTPTS,apad=pad_dur=${targetDur.toFixed(3)},atrim=duration=${targetDur.toFixed(3)},asetpts=PTS-STARTPTS[oa_${idx}]`,
        );
        aConcatInputs.push(`[oa_${idx}]`);
      }
    });

    filterSteps.push(
      `${vConcatInputs.join('')}concat=n=${timelineScenes.length}:v=1:a=0,fps=${fps},setpts=PTS-STARTPTS[v_cat]`,
    );

    if (includeOrigAudio && aConcatInputs.length > 0) {
      filterSteps.push(
        `${aConcatInputs.join('')}concat=n=${timelineScenes.length}:v=0:a=1,volume=${origVol.toFixed(3)}[orig_a]`,
      );
      origAudioReady = true;
    }
  }

  let currentVideoLabel = 'v_cat';
  if (project.visualConfig.subtleMirror) {
    filterSteps.push(`[${currentVideoLabel}]hflip[v_mirrored]`);
    currentVideoLabel = 'v_mirrored';
  }

  // Apply Editorial Frame, Color Grading & Vignette ONCE on the stitched stream
  if (project.visualConfig.editorialFrame) {
    const fgW = Math.round(((isVertical ? 980 : 1620) * scaleRatio) / 2) * 2;
    const fgH = Math.round(((isVertical ? 1320 : 820) * scaleRatio) / 2) * 2;
    const fgYOffset = Math.round((isVertical ? -35 : -10) * scaleRatio);
    const blurW = Math.max(160, Math.round(W / 4 / 2) * 2);
    const blurH = Math.max(160, Math.round(H / 4 / 2) * 2);
    filterSteps.push(
      `[${currentVideoLabel}]split=2[bg_raw][fg_raw];` +
        `[bg_raw]scale=${blurW}:${blurH}:force_original_aspect_ratio=increase,crop=${blurW}:${blurH},boxblur=${IS_CONSTRAINED_CLOUD ? '6:1' : '8:1'},scale=${W}:${H}:flags=fast_bilinear,eq=brightness=-0.16:saturation=1.15[bg_vid];` +
        `[fg_raw]scale=${fgW}:${fgH}:force_original_aspect_ratio=decrease,eq=brightness=${bright.toFixed(2)}:contrast=${contrast.toFixed(2)}:saturation=${sat.toFixed(2)}${vignetteStr}[fg_vid];` +
        `[bg_vid][fg_vid]overlay=(W-w)/2:(H-h)/2+(${fgYOffset})[v_styled]`,
    );
  } else {
    filterSteps.push(
      `[${currentVideoLabel}]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black,eq=brightness=${bright.toFixed(2)}:contrast=${contrast.toFixed(2)}:saturation=${sat.toFixed(2)}${vignetteStr}[v_styled]`,
    );
  }
  currentVideoLabel = 'v_styled';

  const hasAnyMemeText = timelineScenes.some((s) => Boolean(s.memeText?.trim()));
  const useAss =
    project.visualConfig.burnSubtitles ||
    project.visualConfig.showTopPill ||
    project.visualConfig.showSceneHeadline ||
    hasAnyMemeText;

  if (useAss) {
    filterSteps.push(`[${currentVideoLabel}]ass=overlays.ass[v_ass]`);
    currentVideoLabel = 'v_ass';
  }

  const voiceInputIdx = nextInputIdx++;
  ffmpegInputs.push('-i', project.fullVoiceoverPath);

  let bgmInputIdx = -1;
  if (bgmPath) {
    ffmpegInputs.push('-stream_loop', '-1', '-i', bgmPath);
    bgmInputIdx = nextInputIdx++;
  }

  // Custom Meme Sticker Image Overlays
  const memeStickers: Array<{
    inputIdx: number;
    start: number;
    end: number;
    pos: MemePosition | undefined;
  }> = [];
  for (const s of timelineScenes) {
    if (s.memeImagePath && fs.existsSync(s.memeImagePath)) {
      ffmpegInputs.push('-i', s.memeImagePath);
      memeStickers.push({
        inputIdx: nextInputIdx++,
        start: s.renderStart,
        end: Math.min(s.renderEnd, s.renderStart + 3.2),
        pos: s.memePosition,
      });
    }
  }

  const memeW = Math.round((isVertical ? 230 : 280) * scaleRatio);
  memeStickers.forEach((m, mi) => {
    const scaledLabel = `m_scaled_${mi}`;
    const outLabel = `v_meme_${mi}`;
    const coords = overlayCoords(m.pos, isVertical, scaleRatio);
    filterSteps.push(
      `[${m.inputIdx}:v]scale=${memeW}:-1:force_original_aspect_ratio=decrease[${scaledLabel}]`,
    );
    filterSteps.push(
      `[${currentVideoLabel}][${scaledLabel}]overlay=${coords}:enable='between(t,${m.start.toFixed(2)},${m.end.toFixed(2)})'[${outLabel}]`,
    );
    currentVideoLabel = outLabel;
  });

  filterSteps.push(`[${currentVideoLabel}]format=yuv420p[v_final]`);

  // Scene SFX Inputs
  const sfxTriggers: Array<{ inputIdx: number; delayMs: number }> = [];
  for (const s of timelineScenes) {
    if (s.sfx && s.sfx !== 'none') {
      const sfxFile = await ensureSfxFile(s.sfx);
      if (sfxFile && fs.existsSync(sfxFile)) {
        ffmpegInputs.push('-i', sfxFile);
        sfxTriggers.push({
          inputIdx: nextInputIdx++,
          delayMs: Math.max(0, Math.round(s.renderStart * 1000)),
        });
      }
    }
  }

  // Audio Mixing Graph
  const voiceVol = project.mixConfig.voiceVolume ?? 1.0;
  filterSteps.push(`[${voiceInputIdx}:a]volume=${voiceVol.toFixed(2)}[voice_main]`);
  const mixInputs: string[] = ['[voice_main]'];

  if (bgmInputIdx >= 0) {
    const bgmVol = Math.max(0.02, Math.min(0.8, project.mixConfig.bgmVolume ?? 0.14));
    const duckRatio = Math.max(1.5, Math.min(10, project.proAudio?.duckingRatio ?? 4));
    filterSteps.push(
      `[${bgmInputIdx}:a]atrim=duration=${totalVoiceDur.toFixed(3)},asetpts=PTS-STARTPTS,volume=${bgmVol.toFixed(3)}[bgm_trim]`,
    );
    if (project.mixConfig.autoDucking) {
      filterSteps.push(`[voice_main]asplit=2[voice_for_mix][voice_sc]`);
      mixInputs[0] = '[voice_for_mix]';
      filterSteps.push(
        `[bgm_trim][voice_sc]sidechaincompress=threshold=0.03:ratio=${duckRatio}:attack=20:release=350[bgm_ducked]`,
      );
      mixInputs.push('[bgm_ducked]');
    } else {
      mixInputs.push('[bgm_trim]');
    }
  }

  if (origAudioReady) {
    mixInputs.push('[orig_a]');
  }

  sfxTriggers.forEach((trig, si) => {
    filterSteps.push(
      `[${trig.inputIdx}:a]adelay=${trig.delayMs}|${trig.delayMs},volume=0.24[sfx_${si}]`,
    );
    mixInputs.push(`[sfx_${si}]`);
  });

  const lufs = project.proAudio?.loudnormTarget ?? -14;
  if (mixInputs.length === 1) {
    filterSteps.push(`${mixInputs[0]}loudnorm=I=${lufs}:TP=-1.0:LRA=11[a_final]`);
  } else {
    filterSteps.push(
      `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=0:normalize=0,loudnorm=I=${lufs}:TP=-1.0:LRA=11[a_final]`,
    );
  }

  const filterScriptPath = path.join(workDir, 'filter_complex.txt');
  fs.writeFileSync(filterScriptPath, filterSteps.join(';\n'), 'utf8');

  const encoder = await resolveBestEncoder(project.proRender?.encoder || 'auto');
  const crf = IS_CONSTRAINED_CLOUD
    ? Math.max(23, project.proRender?.crf ?? 24)
    : project.proRender?.crf ?? 20;
  const preset = IS_CONSTRAINED_CLOUD ? 'ultrafast' : project.proRender?.preset || 'veryfast';

  let encoderArgs: string[];
  if (encoder === 'h264_nvenc') {
    encoderArgs = ['-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', String(crf)];
  } else if (encoder === 'h264_qsv') {
    encoderArgs = ['-c:v', 'h264_qsv', '-global_quality', String(crf)];
  } else if (encoder === 'h264_amf') {
    encoderArgs = ['-c:v', 'h264_amf', '-quality', 'speed'];
  } else {
    encoderArgs = IS_CONSTRAINED_CLOUD
      ? [
          '-c:v',
          'libx264',
          '-preset',
          preset,
          '-crf',
          String(crf),
          '-threads',
          '1',
          '-filter_threads',
          '1',
          '-filter_complex_threads',
          '1',
          '-x264-params',
          'rc-lookahead=10:ref=1:bframes=0',
        ]
      : ['-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-threads', '0'];
  }

  const finalRenderPath = path.join(projectDir, 'final_render.mp4');

  setRenderStatus({
    projectId: project.id,
    status: 'rendering',
    progress: 16,
    message: `Đang render bằng ${encoder} (${fps}fps, ${lufs} LUFS)...`,
  });

  const ffRes = await execProcess(
    ffmpeg,
    [
      '-y',
      ...ffmpegInputs,
      '-filter_complex_script',
      'filter_complex.txt',
      '-map',
      '[v_final]',
      '-map',
      '[a_final]',
      ...encoderArgs,
      '-r',
      String(fps),
      '-fps_mode',
      'cfr',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      '-movflags',
      '+faststart',
      '-shortest',
      finalRenderPath,
    ],
    {
      cwd: workDir,
      onStderr: (chunk) => {
        const matches = [...chunk.matchAll(/time=(\d{2}:\d{2}:\d{2}\.\d+)/g)];
        const last = matches[matches.length - 1];
        if (last && totalVoiceDur > 0) {
          const sec = parseTimecodeToSec(last[1]);
          const pct = Math.min(96, Math.max(16, Math.round((sec / totalVoiceDur) * 84) + 12));
          setRenderStatus({
            projectId: project.id,
            status: 'rendering',
            progress: pct,
            message: `Đang mã hóa khung hình, phụ đề & meme (${pct}%)...`,
          });
        }
      },
    },
  );

  if (ffRes.code !== 0) {
    setRenderStatus({
      projectId: project.id,
      status: 'error',
      progress: 0,
      message: 'Xuất video thất bại',
      error: ffRes.stderr.slice(-800),
    });
    throw new Error(`FFmpeg render lỗi: ${ffRes.stderr.slice(-600)}`);
  }

  const ts = Date.now();
  const finalRenderUrl = `${toMediaUrl(finalRenderPath)}?t=${ts}`;
  const srtUrl = `${toMediaUrl(srtPath)}?t=${ts}`;

  setRenderStatus({
    projectId: project.id,
    status: 'done',
    progress: 100,
    message: 'Xuất video hoàn tất!',
    finalRenderUrl,
    srtUrl,
  });

  return {
    finalRenderPath,
    finalRenderUrl,
    srtPath,
    srtUrl,
  };
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup failure
    }
  }
}
