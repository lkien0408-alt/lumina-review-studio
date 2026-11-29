import fs from 'node:fs';
import path from 'node:path';
import { v4 as uuid } from 'uuid';
import { addMemeAsset, listMemeAssets, MEMES_DIR, removeMemeAsset, SFX_DIR, toMediaUrl } from '../store.js';
import type { MemeAsset, MemeSfxId, OutputLanguage } from '../types.js';
import { execProcess, getFfmpegPath } from './mediaService.js';

export interface SfxPreset {
  id: MemeSfxId;
  label: string;
  description: string;
}

export const SFX_PRESETS: SfxPreset[] = [
  { id: 'none', label: 'Không SFX', description: 'Giữ sạch giọng & nhạc nền' },
  { id: 'boom', label: 'Vine Boom', description: 'Tiếng bass đập mạnh tạo nhấn plot twist' },
  { id: 'whoosh', label: 'Whoosh', description: 'Lướt chuyển cảnh mượt chuẩn studio' },
  { id: 'ding', label: 'Ding!', description: 'Ting sáng điểm nhấn phát hiện thú vị' },
  { id: 'alert', label: 'Cảnh báo', description: 'Âm báo hài hước khi soi chi tiết lỗi' },
  { id: 'pop', label: 'Pop!', description: 'Tiếng bật bong bóng nhẹ khi hiện meme' },
];

export const MEME_REACTION_PRESETS: Record<'vi' | 'global', string[]> = {
  vi: [
    'ĐỈNH NÓC 🔥',
    'KHOAN ĐÃ ⚠️',
    'Ủa gì vậy? 👀',
    'PLOT TWIST ⚡',
    'CHẤM 10/10 🏆',
    'XỊN THẬT SỰ 🤩',
    'HƠI BẤT ỔN 😅',
    'CHỐT ĐƠN? 🛒',
  ],
  global: [
    'NO WAY 🤯',
    'PLOT TWIST ⚡',
    'WAIT WHAT?! 👀',
    'GAME CHANGER 🔥',
    '10/10 VERIFIED 🏆',
    'WORTH IT? 🤔',
    'INSANE DETAIL 🔍',
    'REAL TALK 💯',
  ],
};

export function getMemeReactionPresets(lang: OutputLanguage): string[] {
  return lang === 'vi-VN' ? MEME_REACTION_PRESETS.vi : MEME_REACTION_PRESETS.global;
}

const SFX_EXPRS: Record<Exclude<MemeSfxId, 'none'>, string> = {
  boom: "aevalsrc=sin(2*PI*(95*exp(-3.5*t))*t)*exp(-4.2*t)*0.9:s=44100:d=0.65",
  whoosh: "anoisesrc=color=pink:duration=0.42:amplitude=0.5",
  ding: "aevalsrc=(sin(2*PI*1318*t)+0.5*sin(2*PI*2637*t))*exp(-5.5*t)*0.7:s=44100:d=0.55",
  alert: 'aevalsrc=(sin(2*PI*880*t)*(0.5+0.5*sin(2*PI*5.5*t)))*0.55:s=44100:d=0.42',
  pop: "aevalsrc=sin(2*PI*(320+900*t)*t)*exp(-22*t)*0.9:s=44100:d=0.18",
};

export async function ensureSfxFile(sfxId: MemeSfxId): Promise<string | undefined> {
  if (!sfxId || sfxId === 'none') return undefined;
  fs.mkdirSync(SFX_DIR, { recursive: true });
  const outPath = path.join(SFX_DIR, `${sfxId}.wav`);
  if (fs.existsSync(outPath)) return outPath;

  const ffmpeg = getFfmpegPath();
  const expr = SFX_EXPRS[sfxId];
  const extraAf =
    sfxId === 'whoosh'
      ? 'bandpass=f=900:width_type=h:w=800,afade=t=in:st=0:d=0.14,afade=t=out:st=0.22:d=0.2,loudnorm=I=-16:TP=-1.5'
      : 'loudnorm=I=-16:TP=-1.5';

  const res = await execProcess(ffmpeg, [
    '-y',
    '-f',
    'lavfi',
    '-i',
    expr,
    '-af',
    extraAf,
    '-threads',
    '1',
    '-ar',
    '44100',
    '-ac',
    '2',
    outPath,
  ]);
  if (res.code !== 0) {
    throw new Error(`Không tạo được SFX ${sfxId}: ${res.stderr}`);
  }
  return outPath;
}

export function saveUploadedMeme(tempFilePath: string, originalName: string, label?: string): MemeAsset {
  fs.mkdirSync(MEMES_DIR, { recursive: true });
  const id = uuid();
  const ext = path.extname(originalName || '.png') || '.png';
  const targetPath = path.join(MEMES_DIR, `${id}${ext}`);
  fs.renameSync(tempFilePath, targetPath);
  return addMemeAsset({
    id,
    label: (label || path.basename(originalName, ext) || 'Meme Sticker').slice(0, 40),
    filePath: targetPath,
    url: toMediaUrl(targetPath),
    createdAt: new Date().toISOString(),
  });
}

export function getAllMemes(): MemeAsset[] {
  return listMemeAssets();
}

export function deleteMemeById(id: string): boolean {
  return removeMemeAsset(id);
}
