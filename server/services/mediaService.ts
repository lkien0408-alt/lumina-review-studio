import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import { COOKIES_PATH, hasServerCookies, IS_CONSTRAINED_CLOUD, ROOT_DIR } from '../store.js';
import type { AspectRatio, MediaInfo, SourceRegion } from '../types.js';

export function getFfmpegPath(): string {
  const envPath = process.env.FFMPEG_PATH?.trim();
  if (envPath && fs.existsSync(envPath)) return envPath;
  if (typeof ffmpegStatic === 'string' && fs.existsSync(ffmpegStatic)) {
    return ffmpegStatic;
  }
  throw new Error('Không tìm thấy ffmpeg binary.');
}

export function getFfprobePath(): string {
  const envPath = process.env.FFPROBE_PATH?.trim();
  if (envPath && fs.existsSync(envPath)) return envPath;
  const candidate = (ffprobeStatic as { path?: string })?.path;
  if (candidate && fs.existsSync(candidate)) {
    return candidate;
  }
  throw new Error('Không tìm thấy ffprobe binary.');
}

export function execProcess(
  command: string,
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv; onStderr?: (chunk: string) => void; timeoutMs?: number } = {},
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = options.timeoutMs
      ? setTimeout(() => {
          if (settled) return;
          settled = true;
          try {
            proc.kill('SIGKILL');
          } catch {
            // ignore
          }
          reject(new Error(`Tiến trình xử lý quá thời gian (${Math.round((options.timeoutMs || 0) / 1000)}s).`));
        }, options.timeoutMs)
      : null;

    proc.stdout.on('data', (d) => {
      stdout += d.toString('utf8');
    });
    proc.stderr.on('data', (d) => {
      const txt = d.toString('utf8');
      stderr += txt;
      options.onStderr?.(txt);
    });
    proc.on('error', (err) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      reject(err);
    });
    proc.on('close', (code) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve({ code: code ?? 0, stdout, stderr });
    });
  });
}

let cachedEncoders: Array<{ id: string; label: string; available: boolean }> | null = null;

export async function detectAvailableEncoders(): Promise<
  Array<{ id: string; label: string; available: boolean }>
> {
  if (cachedEncoders) return cachedEncoders;
  const ffmpeg = getFfmpegPath();
  const candidates = [
    { id: 'h264_nvenc', label: 'NVIDIA NVENC (GPU)' },
    { id: 'h264_qsv', label: 'Intel QuickSync (GPU)' },
    { id: 'h264_amf', label: 'AMD AMF (GPU)' },
  ];
  const results: Array<{ id: string; label: string; available: boolean }> = [
    { id: 'libx264', label: 'CPU x264 (Ổn định)', available: true },
  ];

  for (const c of candidates) {
    try {
      const test = await execProcess(ffmpeg, [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=black:s=256x256:d=0.1',
        '-c:v',
        c.id,
        '-f',
        'null',
        '-',
      ]);
      results.push({ id: c.id, label: c.label, available: test.code === 0 });
    } catch {
      results.push({ id: c.id, label: c.label, available: false });
    }
  }
  cachedEncoders = results;
  return results;
}

export async function resolveBestEncoder(
  requested: 'auto' | 'libx264' | 'h264_nvenc' | 'h264_qsv' | 'h264_amf',
): Promise<'libx264' | 'h264_nvenc' | 'h264_qsv' | 'h264_amf'> {
  const encoders = await detectAvailableEncoders();
  if (requested !== 'auto') {
    const match = encoders.find((e) => e.id === requested && e.available);
    if (match) return requested;
    return 'libx264';
  }
  const gpu = encoders.find((e) => e.id !== 'libx264' && e.available);
  return (gpu?.id as 'h264_nvenc' | 'h264_qsv' | 'h264_amf') || 'libx264';
}

function parseFraction(rateStr: string | undefined): number {
  if (!rateStr) return 30;
  const parts = rateStr.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (den > 0 && Number.isFinite(num / den)) {
      return Math.round((num / den) * 100) / 100;
    }
  }
  const v = Number(rateStr);
  return Number.isFinite(v) && v > 0 ? v : 30;
}

export async function probeMedia(filePath: string): Promise<MediaInfo> {
  const ffprobe = getFfprobePath();
  const res = await execProcess(ffprobe, [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ]);
  if (res.code !== 0) {
    throw new Error(`ffprobe lỗi khi đọc file: ${res.stderr}`);
  }
  const parsed = JSON.parse(res.stdout || '{}') as {
    format?: { duration?: string; size?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
      r_frame_rate?: string;
      duration?: string;
    }>;
  };
  const vStream = parsed.streams?.find((s) => s.codec_type === 'video');
  const aStream = parsed.streams?.find((s) => s.codec_type === 'audio');
  const stat = fs.statSync(filePath);
  const duration = Number(parsed.format?.duration || vStream?.duration || aStream?.duration || 0);

  return {
    duration: Number.isFinite(duration) ? Math.round(duration * 100) / 100 : 0,
    width: vStream?.width || 1080,
    height: vStream?.height || 1920,
    fps: parseFraction(vStream?.r_frame_rate),
    hasAudio: Boolean(aStream),
    codec: vStream?.codec_name || 'h264',
    sizeBytes: stat.size,
  };
}

export async function probeDuration(filePath: string): Promise<number> {
  const info = await probeMedia(filePath);
  return info.duration;
}

export interface FetchVideoResult {
  filepath: string;
  title: string;
  uploader: string;
  duration: number;
  platform: string;
  region: SourceRegion;
  description: string;
  thumbnail: string;
}

export async function fetchChineseVideo(
  url: string,
  outDir: string,
  cookiesPath?: string,
): Promise<FetchVideoResult> {
  const scriptPath = path.join(ROOT_DIR, 'python', 'fetch_cn_video.py');
  const ffmpeg = getFfmpegPath();
  const args = [scriptPath, '--url', url, '--out-dir', outDir, '--ffmpeg', ffmpeg];
  const effectiveCookies =
    cookiesPath && fs.existsSync(cookiesPath)
      ? cookiesPath
      : hasServerCookies()
        ? COOKIES_PATH
        : '';
  if (effectiveCookies) {
    args.push('--cookies', effectiveCookies);
  }

  const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
  const res = await execProcess(pythonBin, args, {
    env: { PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
    timeoutMs: 95_000,
  });

  const lines = res.stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const jsonLine = [...lines].reverse().find((l) => l.startsWith('{') && l.includes('"ok"'));
  if (!jsonLine) {
    throw new Error(`Không nhận được phản hồi hợp lệ từ trình tải video. ${res.stderr.slice(0, 260)}`);
  }
  const payload = JSON.parse(jsonLine) as {
    ok: boolean;
    message?: string;
    code?: string;
    filepath?: string;
    title?: string;
    uploader?: string;
    duration?: number;
    platform?: string;
    region?: SourceRegion;
    description?: string;
    thumbnail?: string;
  };
  if (!payload.ok || !payload.filepath) {
    const err = new Error(payload.message || 'Không thể tải video từ URL này.');
    (err as Error & { code?: string }).code = payload.code || 'FETCH_FAILED';
    throw err;
  }

  return {
    filepath: payload.filepath,
    title: payload.title || 'Video Quốc Tế',
    uploader: payload.uploader || '',
    duration: payload.duration || 0,
    platform: payload.platform || 'web',
    region: payload.region || 'GLOBAL',
    description: payload.description || '',
    thumbnail: payload.thumbnail || '',
  };
}

export async function generateSampleVideo(
  outPath: string,
  format: AspectRatio = '9:16',
): Promise<MediaInfo> {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const ffmpeg = getFfmpegPath();
  const size = IS_CONSTRAINED_CLOUD
    ? format === '9:16'
      ? '540x960'
      : '960x540'
    : format === '9:16'
      ? '720x1280'
      : '1280x720';
  const fps = IS_CONSTRAINED_CLOUD ? 24 : 30;
  const durationSec = IS_CONSTRAINED_CLOUD ? 15 : 18;

  // Lightweight kinetic motion clip optimized for both 0.1 vCPU cloud containers & local
  const filterComplex = `[0:v]hue=h=t*18:s=1.1,format=yuv420p[vout];[1:a]volume=0.06[aout]`;

  const res = await execProcess(ffmpeg, [
    '-y',
    '-f',
    'lavfi',
    '-i',
    `testsrc2=size=${size}:rate=${fps}:duration=${durationSec}`,
    '-f',
    'lavfi',
    '-i',
    `sine=frequency=220:sample_rate=44100:duration=${durationSec}`,
    '-t',
    String(durationSec),
    '-filter_complex',
    filterComplex,
    '-map',
    '[vout]',
    '-map',
    '[aout]',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-crf',
    '24',
    '-threads',
    '1',
    '-tune',
    'zerolatency',
    '-c:a',
    'aac',
    '-b:a',
    '96k',
    '-movflags',
    '+faststart',
    outPath,
  ]);

  if (res.code !== 0) {
    throw new Error(`Không khởi tạo được video mẫu: ${res.stderr}`);
  }
  return probeMedia(outPath);
}

export async function checkSystemCapabilities(): Promise<{
  ffmpeg: boolean;
  ffprobe: boolean;
  python: boolean;
  ytDlp: boolean;
  edgeTts: boolean;
  gtts: boolean;
  encoders: Array<{ id: string; label: string; available: boolean }>;
}> {
  let ffmpegOk = false;
  let ffprobeOk = false;
  let pythonOk = false;
  let ytDlpOk = false;
  let edgeTtsOk = false;
  let gttsOk = false;

  try {
    const fRes = await execProcess(getFfmpegPath(), ['-version']);
    ffmpegOk = fRes.code === 0;
  } catch {
    ffmpegOk = false;
  }

  try {
    const pRes = await execProcess(getFfprobePath(), ['-version']);
    ffprobeOk = pRes.code === 0;
  } catch {
    ffprobeOk = false;
  }

  try {
    const pyRes = await execProcess('python', [
      '-c',
      "import json, importlib.util; print(json.dumps({'yt_dlp': bool(importlib.util.find_spec('yt_dlp')), 'edge_tts': bool(importlib.util.find_spec('edge_tts')), 'gtts': bool(importlib.util.find_spec('gtts'))}))",
    ]);
    if (pyRes.code === 0) {
      pythonOk = true;
      const parsed = JSON.parse(pyRes.stdout.trim()) as {
        yt_dlp?: boolean;
        edge_tts?: boolean;
        gtts?: boolean;
      };
      ytDlpOk = Boolean(parsed.yt_dlp);
      edgeTtsOk = Boolean(parsed.edge_tts);
      gttsOk = Boolean(parsed.gtts);
    }
  } catch {
    pythonOk = false;
  }

  const encoders = ffmpegOk ? await detectAvailableEncoders() : [];

  return {
    ffmpeg: ffmpegOk,
    ffprobe: ffprobeOk,
    python: pythonOk,
    ytDlp: ytDlpOk,
    edgeTts: edgeTtsOk,
    gtts: gttsOk,
    encoders,
  };
}
