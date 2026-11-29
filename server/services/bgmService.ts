import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { BGM_DIR, getSettings, toMediaUrl } from '../store.js';
import type { BgmPresetId } from '../types.js';
import { execProcess, getFfmpegPath } from './mediaService.js';

export interface BgmTrackOption {
  id: BgmPresetId;
  label: string;
  description: string;
  royaltyFree: boolean;
  filePath?: string;
  url?: string;
}

const BUILTIN_TRACKS: Array<{
  id: Exclude<BgmPresetId, 'none' | 'lyria-ai' | 'custom'>;
  label: string;
  description: string;
  expr: string;
}> = [
  {
    id: 'apple-minimal',
    label: 'Apple Minimal Pad',
    description: 'Nhạc nền điện tử tối giản, êm dịu chuẩn keynote (Miễn bản quyền 100%)',
    expr:
      'aevalsrc=(0.24*sin(2*PI*220*t)+0.16*sin(2*PI*277.18*t)+0.14*sin(2*PI*329.63*t)+0.10*sin(2*PI*440*t))*(0.65+0.35*sin(2*PI*0.18*t)):s=44100:d=12',
  },
  {
    id: 'lofi-chill',
    label: 'Lo-Fi Warm Keys',
    description: 'Âm ấm thư giãn cho video review ẩm thực, đời sống, kể chuyện',
    expr:
      'aevalsrc=(0.22*sin(2*PI*196*t)+0.18*sin(2*PI*246.94*t)+0.15*sin(2*PI*293.66*t)+0.09*sin(2*PI*392*t))*(0.6+0.4*sin(2*PI*0.25*t)):s=44100:d=12',
  },
  {
    id: 'tech-pulse',
    label: 'Tech Studio Pulse',
    description: 'Nhịp sạch hiện đại phù hợp review đồ công nghệ, gia dụng Trung Quốc',
    expr:
      'aevalsrc=(0.20*sin(2*PI*261.63*t)+0.16*sin(2*PI*329.63*t)+0.14*sin(2*PI*392*t))*(0.55+0.45*abs(sin(2*PI*1.2*t))):s=44100:d=12',
  },
];

export async function ensureBuiltinBgm(
  presetId: Exclude<BgmPresetId, 'none' | 'lyria-ai' | 'custom'>,
): Promise<{ filePath: string; url: string; label: string }> {
  fs.mkdirSync(BGM_DIR, { recursive: true });
  const spec = BUILTIN_TRACKS.find((t) => t.id === presetId) ?? BUILTIN_TRACKS[0];
  const outPath = path.join(BGM_DIR, `${spec.id}.wav`);
  if (!fs.existsSync(outPath)) {
    const ffmpeg = getFfmpegPath();
    const res = await execProcess(ffmpeg, [
      '-y',
      '-f',
      'lavfi',
      '-i',
      spec.expr,
      '-af',
      'lowpass=f=1200,aecho=0.8:0.88:45:0.35,afade=t=in:st=0:d=1.0,afade=t=out:st=10.5:d=1.5,loudnorm=I=-22:TP=-2.0:LRA=8',
      '-threads',
      '1',
      '-ar',
      '44100',
      '-ac',
      '2',
      outPath,
    ]);
    if (res.code !== 0) {
      throw new Error(`Không tạo được nhạc nền ${spec.label}: ${res.stderr}`);
    }
  }
  return {
    filePath: outPath,
    url: toMediaUrl(outPath),
    label: spec.label,
  };
}

export async function listBgmPresets(): Promise<BgmTrackOption[]> {
  const items: BgmTrackOption[] = [
    {
      id: 'none',
      label: 'Không dùng nhạc nền',
      description: 'Chỉ giữ giọng đọc review sạch 100%',
      royaltyFree: true,
    },
  ];
  for (const spec of BUILTIN_TRACKS) {
    const candidate = path.join(BGM_DIR, `${spec.id}.wav`);
    items.push({
      id: spec.id,
      label: spec.label,
      description: spec.description,
      royaltyFree: true,
      filePath: fs.existsSync(candidate) ? candidate : undefined,
      url: fs.existsSync(candidate) ? toMediaUrl(candidate) : undefined,
    });
  }
  return items;
}

export async function generateLyriaBgm(
  projectDir: string,
  moodPrompt?: string,
): Promise<{ filePath: string; url: string; label: string }> {
  const settings = getSettings();
  const apiKey = settings.geminiApiKey?.trim();
  if (!apiKey) {
    throw new Error('Cần nhập Gemini API Key trong Cài đặt để tạo nhạc gốc bằng Lyria 3.5.');
  }

  const client = new GoogleGenAI({ apiKey });
  const prompt =
    moodPrompt?.trim() ||
    'Minimalist warm Apple-style instrumental background music for a Vietnamese review video, gentle Rhodes electric piano, soft warm bass, calm modern lo-fi groove, no vocals, royalty-free original composition.';

  const interaction = await client.interactions.create({
    model: 'lyria-3.5',
    input: prompt,
  });

  const audioData = interaction.output_audio?.data;
  if (!audioData) {
    throw new Error('Lyria 3.5 không trả về dữ liệu âm thanh (cần tài khoản Paid tier Gemini API).');
  }

  const outPath = path.join(projectDir, 'lyria_bgm.wav');
  const mime = interaction.output_audio?.mime_type || 'audio/mp3';
  const rawExt = mime.includes('wav') ? 'wav' : 'mp3';
  const rawPath = path.join(projectDir, `lyria_bgm_raw.${rawExt}`);
  fs.writeFileSync(rawPath, Buffer.from(audioData, 'base64'));

  if (rawExt !== 'wav') {
    const ffmpeg = getFfmpegPath();
    await execProcess(ffmpeg, ['-y', '-i', rawPath, '-ar', '44100', '-ac', '2', outPath]);
  } else {
    fs.copyFileSync(rawPath, outPath);
  }

  return {
    filePath: outPath,
    url: toMediaUrl(outPath),
    label: 'Lyria 3.5 AI Original BGM',
  };
}
