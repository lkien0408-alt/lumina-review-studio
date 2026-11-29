import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import {
  DEFAULT_PRO_AUDIO,
  getProjectDir,
  getSettings,
  ROOT_DIR,
  toMediaUrl,
  VOICE_PREVIEWS_DIR,
} from '../store.js';
import type { EmotionType, OutputLanguage, Project, SceneItem, TtsEngine } from '../types.js';
import { execProcess, getFfmpegPath, probeDuration } from './mediaService.js';
import {
  GEMINI_TTS_MODELS,
  isModelOnCooldown,
  markModelCooldown,
  resolveGeminiApiKeys,
} from './geminiClient.js';
import { LANGUAGE_META } from './scriptService.js';

export interface VoiceOption {
  id: string;
  label: string;
  engine: TtsEngine;
  languages: OutputLanguage[] | ['ALL'];
  gender: 'female' | 'male';
  badge: string;
  description: string;
}

export const VOICE_CATALOG: VoiceOption[] = [
  // Gemini 3.8 Flash TTS (Multilingual across all 11+ languages)
  {
    id: 'Sulafat',
    label: 'Sulafat — Ấm áp, Tự nhiên',
    engine: 'gemini',
    languages: ['ALL'],
    gender: 'female',
    badge: 'Đa ngôn ngữ Pro',
    description: 'Giọng nữ ấm áp, nhịp thở tự nhiên chuẩn reviewer chuyên nghiệp mọi thứ tiếng',
  },
  {
    id: 'Achird',
    label: 'Achird — Thân thiện, Dễ nghe',
    engine: 'gemini',
    languages: ['ALL'],
    gender: 'male',
    badge: 'Đa ngôn ngữ Nam',
    description: 'Giọng nam gần gũi, dễ nghe, rất hợp review công nghệ & sản phẩm',
  },
  {
    id: 'Aoede',
    label: 'Aoede — Tươi tắn, Cuốn hút',
    engine: 'gemini',
    languages: ['ALL'],
    gender: 'female',
    badge: 'Shorts / TikTok',
    description: 'Nhịp nhanh gọn năng lượng cao hợp Shorts & TikTok toàn cầu',
  },
  {
    id: 'Charon',
    label: 'Charon — Điềm tĩnh, Chuyên sâu',
    engine: 'gemini',
    languages: ['ALL'],
    gender: 'male',
    badge: 'Phân tích sâu',
    description: 'Giọng nam trầm ổn, uy tín cho review phim, xe cộ & phân tích chiều sâu',
  },
  {
    id: 'Vindemiatrix',
    label: 'Vindemiatrix — Nhẹ nhàng, Kể chuyện',
    engine: 'gemini',
    languages: ['ALL'],
    gender: 'female',
    badge: 'Storytelling',
    description: 'Êm dịu, truyền cảm cho video ẩm thực, du lịch, câu chuyện cảm động',
  },
  {
    id: 'Puck',
    label: 'Puck — Hoạt bát, Bắt Trend',
    engine: 'gemini',
    languages: ['ALL'],
    gender: 'male',
    badge: 'Hài hước',
    description: 'Giọng nam sôi nổi, biểu cảm sinh động cho video chèn meme giải trí',
  },

  // Free Edge Neural Voices across 11 Languages
  {
    id: 'vi-VN-HoaiMyNeural',
    label: 'Hoài My (Tiếng Việt)',
    engine: 'edge',
    languages: ['vi-VN'],
    gender: 'female',
    badge: 'Miễn phí 0đ',
    description: 'Giọng nữ tiếng Việt tự nhiên, rõ chữ, kết hợp Broadcast Mastering',
  },
  {
    id: 'vi-VN-NamMinhNeural',
    label: 'Nam Minh (Tiếng Việt)',
    engine: 'edge',
    languages: ['vi-VN'],
    gender: 'male',
    badge: 'Miễn phí 0đ',
    description: 'Giọng nam tiếng Việt trầm ấm, thích hợp bình luận & phân tích',
  },
  {
    id: 'en-US-AriaNeural',
    label: 'Aria (English US)',
    engine: 'edge',
    languages: ['en-US'],
    gender: 'female',
    badge: 'Free Neural',
    description: 'Expressive American English female creator voice',
  },
  {
    id: 'en-US-GuyNeural',
    label: 'Guy (English US)',
    engine: 'edge',
    languages: ['en-US'],
    gender: 'male',
    badge: 'Free Neural',
    description: 'Friendly American English male tech/review narrator',
  },
  {
    id: 'en-GB-SoniaNeural',
    label: 'Sonia (English UK)',
    engine: 'edge',
    languages: ['en-GB'],
    gender: 'female',
    badge: 'Free Neural',
    description: 'Crisp British English narrator voice',
  },
  {
    id: 'en-GB-RyanNeural',
    label: 'Ryan (English UK)',
    engine: 'edge',
    languages: ['en-GB'],
    gender: 'male',
    badge: 'Free Neural',
    description: 'Smooth British English documentary & commentary voice',
  },
  {
    id: 'zh-CN-XiaoxiaoNeural',
    label: 'Xiaoxiao (中文)',
    engine: 'edge',
    languages: ['zh-CN'],
    gender: 'female',
    badge: 'Free Neural',
    description: 'Natural Mandarin Chinese conversational voice',
  },
  {
    id: 'zh-CN-YunxiNeural',
    label: 'Yunxi (中文)',
    engine: 'edge',
    languages: ['zh-CN'],
    gender: 'male',
    badge: 'Free Neural',
    description: 'Popular Mandarin Chinese review & storytelling voice',
  },
  {
    id: 'ja-JP-NanamiNeural',
    label: 'Nanami (日本語)',
    engine: 'edge',
    languages: ['ja-JP'],
    gender: 'female',
    badge: 'Free Neural',
    description: 'Clear natural Japanese female narrator',
  },
  {
    id: 'ja-JP-KeitaNeural',
    label: 'Keita (日本語)',
    engine: 'edge',
    languages: ['ja-JP'],
    gender: 'male',
    badge: 'Free Neural',
    description: 'Natural Japanese male reviewer voice',
  },
  {
    id: 'ko-KR-SunHiNeural',
    label: 'SunHi (한국어)',
    engine: 'edge',
    languages: ['ko-KR'],
    gender: 'female',
    badge: 'Free Neural',
    description: 'Bright Korean creator voice',
  },
  {
    id: 'ko-KR-InJoonNeural',
    label: 'InJoon (한국어)',
    engine: 'edge',
    languages: ['ko-KR'],
    gender: 'male',
    badge: 'Free Neural',
    description: 'Warm Korean male review voice',
  },
  {
    id: 'th-TH-PremwadeeNeural',
    label: 'Premwadee (ไทย)',
    engine: 'edge',
    languages: ['th-TH'],
    gender: 'female',
    badge: 'Free Neural',
    description: 'Natural Thai female narrator voice',
  },
  {
    id: 'id-ID-GadisNeural',
    label: 'Gadis (Indonesia)',
    engine: 'edge',
    languages: ['id-ID'],
    gender: 'female',
    badge: 'Free Neural',
    description: 'Natural Indonesian female narrator voice',
  },
  {
    id: 'es-ES-ElviraNeural',
    label: 'Elvira (Español)',
    engine: 'edge',
    languages: ['es-ES'],
    gender: 'female',
    badge: 'Free Neural',
    description: 'Natural Spanish narrator voice',
  },
  {
    id: 'fr-FR-DeniseNeural',
    label: 'Denise (Français)',
    engine: 'edge',
    languages: ['fr-FR'],
    gender: 'female',
    badge: 'Free Neural',
    description: 'Natural French narrator voice',
  },
  {
    id: 'de-DE-KatjaNeural',
    label: 'Katja (Deutsch)',
    engine: 'edge',
    languages: ['de-DE'],
    gender: 'female',
    badge: 'Free Neural',
    description: 'Natural German narrator voice',
  },

  // ElevenLabs Multilingual v2
  {
    id: '21m00Tcm4TlvDq8ikWAM',
    label: 'Rachel — Studio Đa Ngôn Ngữ',
    engine: 'elevenlabs',
    languages: ['ALL'],
    gender: 'female',
    badge: 'ElevenLabs',
    description: 'Giọng nữ mượt mà trên ElevenLabs Multilingual v2 hỗ trợ nhiều ngôn ngữ',
  },
  {
    id: 'pNInz6obpgDQGcFmaJgB',
    label: 'Adam — Review Nam Trầm',
    engine: 'elevenlabs',
    languages: ['ALL'],
    gender: 'male',
    badge: 'ElevenLabs',
    description: 'Giọng nam sâu lắng phổ biến cho review phim, xe & công nghệ',
  },
];

const EMOTION_STYLE_MAP: Record<EmotionType, string> = {
  neutral: 'natural, relaxed conversational tone',
  excited: 'enthusiastic, upbeat, lively creator with genuine excitement',
  curious: 'curious, intriguing, conversational hook tone',
  warm: 'warm, friendly, approachable storytelling cadence with natural breathing',
  critical: 'honest, thoughtful, analytical tone weighing pros and cons',
  reflective: 'calm, reflective, warm closing tone',
};

function stripTagsForNonGemini(text: string): string {
  return text
    .replace(/<short pause>/gi, ', ')
    .replace(/<long pause>/gi, '... ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function applyVocalMastering(
  rawPath: string,
  outWavPath: string,
  masteringEnabled: boolean,
  proAudio: Project['proAudio'],
): Promise<void> {
  const ffmpeg = getFfmpegPath();
  const warmth = proAudio?.warmthDb ?? 2.2;
  const presence = proAudio?.presenceDb ?? 1.8;
  const deEss = proAudio?.deEssDb ?? -1.8;
  const lufs = proAudio?.loudnormTarget ?? -14;

  const af = masteringEnabled
    ? `highpass=f=75,equalizer=f=180:t=q:w=1.2:g=${warmth.toFixed(1)},equalizer=f=3200:t=q:w=1.5:g=${presence.toFixed(1)},equalizer=f=6800:t=q:w=2.0:g=${deEss.toFixed(1)},acompressor=threshold=-18dB:ratio=2.8:attack=12:release=140:makeup=2,loudnorm=I=${lufs}:TP=-1.5:LRA=9`
    : `loudnorm=I=${lufs}:TP=-1.5:LRA=9`;

  const res = await execProcess(ffmpeg, [
    '-y',
    '-i',
    rawPath,
    '-af',
    af,
    '-threads',
    '1',
    '-ar',
    '48000',
    '-ac',
    '1',
    '-c:a',
    'pcm_s16le',
    outWavPath,
  ]);
  if (res.code !== 0) {
    throw new Error(`FFmpeg vocal mastering lỗi: ${res.stderr}`);
  }
}

function wrapPcmAsWav(pcmBuf: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuf.length, 40);
  return Buffer.concat([header, pcmBuf]);
}

function decodeGeminiAudioPayload(base64Data: string, mimeType = ''): { ext: 'wav' | 'mp3'; buffer: Buffer } {
  const rawBuf = Buffer.from(base64Data, 'base64');
  const head4 = rawBuf.subarray(0, 4).toString('ascii');
  if (head4 === 'RIFF') {
    return { ext: 'wav', buffer: rawBuf };
  }
  if (mimeType.includes('mpeg') || mimeType.includes('mp3') || head4.startsWith('ID3')) {
    return { ext: 'mp3', buffer: rawBuf };
  }
  const rateMatch = mimeType.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Math.max(8000, Math.min(48000, Number(rateMatch[1]))) : 24000;
  return { ext: 'wav', buffer: wrapPcmAsWav(rawBuf, sampleRate, 1, 16) };
}

async function synthesizeWithGemini(
  scene: SceneItem,
  index: number,
  ttsDir: string,
  voiceId: string,
  baseStylePrompt: string,
  lang: OutputLanguage,
): Promise<string> {
  const settings = getSettings();
  const keys = resolveGeminiApiKeys(settings.geminiApiKey);
  if (keys.length === 0) {
    throw new Error('Chưa kích hoạt AI Lumina Voice trên hệ thống.');
  }

  const emotionStyle = EMOTION_STYLE_MAP[scene.emotion] || EMOTION_STYLE_MAP.warm;
  const langMeta = LANGUAGE_META[lang] || LANGUAGE_META['vi-VN'];
  const fullStyle = `${baseStylePrompt || `Speak in natural, warm, conversational ${langMeta.nativeName} like a human YouTube creator. Relaxed authentic cadence, never robotic.`} Language: ${langMeta.nativeName} (${lang}). Mood: ${emotionStyle}.`;
  const cleanSpeech = stripTagsForNonGemini(scene.narration) || scene.narration;

  let lastErr: unknown;
  for (const activeKey of keys) {
    const client = new GoogleGenAI({ apiKey: activeKey, apiVersion: 'v1beta' });
    const readyModels = GEMINI_TTS_MODELS.filter((m) => !isModelOnCooldown(activeKey, m));
    const modelsToTry = readyModels.length > 0 ? readyModels : [...GEMINI_TTS_MODELS];

    for (const ttsModel of modelsToTry) {
      try {
        if (ttsModel === 'gemini-3.8-flash-tts') {
          const interaction = (await client.interactions.create({
            model: ttsModel,
            input: [
              {
                type: 'user_input',
                content: [
                  {
                    type: 'text',
                    text: scene.narration,
                    annotations: [{ type: 'speech_metadata', style: fullStyle }],
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [{ voice: voiceId || 'Sulafat', language: lang }],
            },
          })) as { output_audio?: { data?: string; mime_type?: string } };
          if (interaction.output_audio?.data) {
            const decoded = decodeGeminiAudioPayload(
              interaction.output_audio.data,
              interaction.output_audio.mime_type || '',
            );
            const rawPath = path.join(ttsDir, `scene_${index}_raw.${decoded.ext}`);
            fs.writeFileSync(rawPath, decoded.buffer);
            return rawPath;
          }
        } else {
          const gcRes = await client.models.generateContent({
            model: ttsModel,
            contents: `Read aloud expressively in ${langMeta.nativeName} (${emotionStyle}):\n\n${cleanSpeech}`,
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: voiceId || 'Sulafat' },
                },
              },
            },
          });
          const inlineData = gcRes.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (inlineData?.data) {
            const decoded = decodeGeminiAudioPayload(inlineData.data, inlineData.mimeType || '');
            const rawPath = path.join(ttsDir, `scene_${index}_raw.${decoded.ext}`);
            fs.writeFileSync(rawPath, decoded.buffer);
            return rawPath;
          }
        }
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        markModelCooldown(activeKey, ttsModel, msg);
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('AI Lumina Voice hiện đang quá tải tạm thời.');
}

async function synthesizeWithElevenLabs(
  scene: SceneItem,
  index: number,
  ttsDir: string,
  voiceId: string,
): Promise<string> {
  const settings = getSettings();
  const apiKey = settings.elevenLabsApiKey?.trim();
  if (!apiKey) {
    throw new Error('Chưa nhập ElevenLabs API Key trong Cài đặt.');
  }

  const cleanText = stripTagsForNonGemini(scene.narration);
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: cleanText,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.42,
          similarity_boost: 0.78,
          style: 0.38,
          use_speaker_boost: true,
        },
      }),
    },
  );

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`ElevenLabs TTS lỗi (${res.status}): ${errBody}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const rawPath = path.join(ttsDir, `scene_${index}_raw.mp3`);
  fs.writeFileSync(rawPath, buf);
  return rawPath;
}

function resolveEdgeVoiceForLanguage(requestedVoice: string, lang: OutputLanguage): string {
  const validForLang = VOICE_CATALOG.filter(
    (v) => v.engine === 'edge' && v.languages.includes(lang as never),
  );
  if (validForLang.some((v) => v.id === requestedVoice)) {
    return requestedVoice;
  }
  return validForLang[0]?.id || LANGUAGE_META[lang]?.defaultEdgeVoice || 'vi-VN-HoaiMyNeural';
}

async function synthesizeAllWithEdge(
  scenes: SceneItem[],
  ttsDir: string,
  voiceId: string,
  lang: OutputLanguage,
  rate: string,
  pitch: string,
  fast = false,
): Promise<Array<{ rawPath: string; words: SceneItem['words'] }>> {
  const scenesJsonPath = path.join(ttsDir, 'edge_input.json');
  fs.writeFileSync(scenesJsonPath, JSON.stringify(scenes, null, 2), 'utf8');

  const resolvedVoice = resolveEdgeVoiceForLanguage(voiceId, lang);
  const scriptPath = path.join(ROOT_DIR, 'python', 'tts_edge.py');
  const args = [
    scriptPath,
    '--input-json',
    scenesJsonPath,
    '--out-dir',
    ttsDir,
    '--voice',
    resolvedVoice,
    '--lang',
    lang,
    '--rate',
    rate || '+0%',
    '--pitch',
    pitch || '+0Hz',
  ];
  if (fast) {
    args.push('--fast');
  }
  const res = await execProcess('python', args, {
    env: { PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
  });

  const lines = res.stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const lastLine = lines[lines.length - 1];
  if (!lastLine) {
    throw new Error(`TTS bridge không trả về dữ liệu: ${res.stderr}`);
  }
  const parsed = JSON.parse(lastLine) as {
    ok: boolean;
    message?: string;
    scenes?: Array<{ rawPath: string; words?: SceneItem['words'] }>;
  };
  if (!parsed.ok || !parsed.scenes) {
    throw new Error(parsed.message || 'Tạo giọng đọc thất bại.');
  }
  return parsed.scenes.map((s) => ({ rawPath: s.rawPath, words: s.words || [] }));
}

export async function generateProjectVoiceover(project: Project): Promise<{
  scenes: SceneItem[];
  fullVoiceoverPath: string;
  fullVoiceoverUrl: string;
  fullVoiceoverDuration: number;
  engineUsed: TtsEngine;
  fallbackNotice?: string;
}> {
  if (!project.scenes || project.scenes.length === 0) {
    throw new Error('Hãy tạo hoặc thêm ít nhất 1 phân cảnh kịch bản trước khi tạo giọng đọc.');
  }

  const projectDir = getProjectDir(project.id);
  const ttsDir = path.join(projectDir, 'tts');
  fs.mkdirSync(ttsDir, { recursive: true });

  const settings = getSettings();
  const lang = project.outputLanguage || 'vi-VN';
  let engineUsed: TtsEngine = project.voiceConfig.engine;
  let fallbackNotice: string | undefined;

  if (engineUsed === 'gemini' && !settings.geminiApiKey?.trim()) {
    engineUsed = 'edge';
    fallbackNotice = `Đang sử dụng giọng Neural tự nhiên (${LANGUAGE_META[lang]?.nativeName || lang}) + Mastering âm thanh chuẩn.`;
  } else if (engineUsed === 'elevenlabs' && !settings.elevenLabsApiKey?.trim()) {
    engineUsed = 'edge';
    fallbackNotice = `Chưa có ElevenLabs API Key nên hệ thống dùng giọng Neural miễn phí (${LANGUAGE_META[lang]?.nativeName || lang}).`;
  }

  const rawFiles: Array<{ rawPath: string; words?: SceneItem['words'] }> = [];

  if (engineUsed === 'edge') {
    const edgeRes = await synthesizeAllWithEdge(
      project.scenes,
      ttsDir,
      project.voiceConfig.voiceId,
      lang,
      project.voiceConfig.rate,
      project.voiceConfig.pitch,
    );
    rawFiles.push(...edgeRes);
  } else if (engineUsed === 'gemini') {
    try {
      for (let i = 0; i < project.scenes.length; i++) {
        const rawPath = await synthesizeWithGemini(
          project.scenes[i],
          i,
          ttsDir,
          project.voiceConfig.voiceId,
          project.voiceConfig.stylePrompt,
          lang,
        );
        rawFiles.push({ rawPath, words: [] });
      }
    } catch (gemErr) {
      console.warn(
        '[TTS Gemini Fallback -> Edge Neural]',
        gemErr instanceof Error ? gemErr.message : String(gemErr),
      );
      rawFiles.length = 0;
      engineUsed = 'edge';
      fallbackNotice = `AI Lumina Voice đang quá tải tạm thời — tự động dùng giọng Neural Studio (${LANGUAGE_META[lang]?.nativeName || lang}).`;
      const edgeRes = await synthesizeAllWithEdge(
        project.scenes,
        ttsDir,
        resolveEdgeVoiceForLanguage(project.voiceConfig.voiceId, lang),
        lang,
        project.voiceConfig.rate,
        project.voiceConfig.pitch,
      );
      rawFiles.push(...edgeRes);
    }
  } else {
    for (let i = 0; i < project.scenes.length; i++) {
      const rawPath = await synthesizeWithElevenLabs(
        project.scenes[i],
        i,
        ttsDir,
        project.voiceConfig.voiceId,
      );
      rawFiles.push({ rawPath, words: [] });
    }
  }

  const masteredScenes: SceneItem[] = [];
  const gapSec = 0.22;
  let cursor = 0;

  for (let i = 0; i < project.scenes.length; i++) {
    const scene = project.scenes[i];
    const masteredPath = path.join(ttsDir, `scene_${i}.wav`);
    await applyVocalMastering(
      rawFiles[i].rawPath,
      masteredPath,
      project.voiceConfig.vocalMastering,
      project.proAudio,
    );
    const dur = await probeDuration(masteredPath);
    const startSec = Math.round(cursor * 1000) / 1000;
    const endSec = Math.round((cursor + dur) * 1000) / 1000;
    cursor = endSec + (i < project.scenes.length - 1 ? gapSec : 0.15);

    masteredScenes.push({
      ...scene,
      audioPath: masteredPath,
      audioUrl: `${toMediaUrl(masteredPath)}?t=${Date.now()}`,
      audioDuration: Math.round(dur * 1000) / 1000,
      startSec,
      endSec,
      words: rawFiles[i].words,
    });
  }

  const ffmpeg = getFfmpegPath();
  const fullVoicePath = path.join(ttsDir, 'full_voiceover.wav');
  const inputs: string[] = [];
  const filterParts: string[] = [];
  const concatRefs: string[] = [];

  masteredScenes.forEach((s, idx) => {
    inputs.push('-i', s.audioPath!);
    const tailGap = idx < masteredScenes.length - 1 ? gapSec : 0.15;
    filterParts.push(`[${idx}:a]apad=pad_dur=${tailGap}[a${idx}]`);
    concatRefs.push(`[a${idx}]`);
  });

  const filterComplex = `${filterParts.join(';')};${concatRefs.join('')}concat=n=${masteredScenes.length}:v=0:a=1[aout]`;

  const concatRes = await execProcess(ffmpeg, [
    '-y',
    ...inputs,
    '-filter_complex',
    filterComplex,
    '-map',
    '[aout]',
    '-threads',
    '1',
    '-ar',
    '48000',
    '-ac',
    '2',
    '-c:a',
    'pcm_s16le',
    fullVoicePath,
  ]);
  if (concatRes.code !== 0) {
    throw new Error(`Không ghép được file giọng đọc hoàn chỉnh: ${concatRes.stderr}`);
  }

  const totalDur = await probeDuration(fullVoicePath);

  return {
    scenes: masteredScenes,
    fullVoiceoverPath: fullVoicePath,
    fullVoiceoverUrl: `${toMediaUrl(fullVoicePath)}?t=${Date.now()}`,
    fullVoiceoverDuration: Math.round(totalDur * 1000) / 1000,
    engineUsed,
    fallbackNotice,
  };
}

const PREVIEW_SAMPLE_TEXTS: Record<OutputLanguage, string> = {
  'vi-VN': 'Xin chào! Đây là giọng đọc review tự nhiên từ Lumina Studio.',
  'en-US': 'Hey everyone! This is your natural review voice from Lumina Studio.',
  'en-GB': 'Hello there! Welcome to your natural British review voice in Lumina Studio.',
  'zh-CN': '大家好！欢迎收听 Lumina Studio 自然流畅的视频测评配音。',
  'ja-JP': 'こんにちは！Lumina Studio の自然なレビュー音声サンプルです。',
  'ko-KR': '안녕하세요! 루미나 스튜디오의 자연스러운 리뷰 보이스입니다.',
  'th-TH': 'สวัสดีครับ นี่คือตัวอย่างเสียงพากย์รีวิวจาก Lumina Studio',
  'id-ID': 'Halo semuanya! Ini pratinjau suara review alami dari Lumina Studio.',
  'es-ES': '¡Hola! Esta es una vista previa de voz natural de Lumina Studio.',
  'fr-FR': 'Bonjour ! Voici un aperçu vocal naturel conçu dans Lumina Studio.',
  'de-DE': 'Hallo zusammen! Das ist eine natürliche Stimmvorschau von Lumina Studio.',
};

export interface VoicePreviewOptions {
  engine?: TtsEngine;
  voiceId?: string;
  outputLanguage?: OutputLanguage;
  rate?: string;
  pitch?: string;
  stylePrompt?: string;
  customText?: string;
}

export interface VoicePreviewResult {
  audioUrl: string;
  engineUsed: TtsEngine;
  voiceUsed: string;
  cached: boolean;
  notice?: string;
}

const inflightPreviews = new Map<string, Promise<VoicePreviewResult>>();

function resolveVoicePreviewRequest(opts: VoicePreviewOptions): {
  lang: OutputLanguage;
  engineUsed: TtsEngine;
  voiceUsed: string;
  rate: string;
  pitch: string;
  stylePrompt: string;
  sampleText: string;
  hash: string;
  notice?: string;
} {
  const settings = getSettings();
  const lang: OutputLanguage =
    opts.outputLanguage && LANGUAGE_META[opts.outputLanguage] ? opts.outputLanguage : 'vi-VN';
  const requestedEngine: TtsEngine = opts.engine || 'edge';
  const requestedVoice = opts.voiceId || LANGUAGE_META[lang].defaultEdgeVoice;

  let engineUsed: TtsEngine = requestedEngine;
  let voiceUsed = requestedVoice;
  let notice: string | undefined;

  if (engineUsed === 'gemini' && !settings.geminiApiKey?.trim()) {
    const reqMeta = VOICE_CATALOG.find((v) => v.id === requestedVoice);
    const matchingEdge = VOICE_CATALOG.find(
      (v) =>
        v.engine === 'edge' &&
        v.languages.includes(lang as never) &&
        (!reqMeta || v.gender === reqMeta.gender),
    );
    engineUsed = 'edge';
    voiceUsed = matchingEdge?.id || resolveEdgeVoiceForLanguage('', lang);
    notice = 'Đang phát giọng Neural tương đương (cùng giới tính & ngôn ngữ).';
  } else if (engineUsed === 'elevenlabs' && !settings.elevenLabsApiKey?.trim()) {
    const reqMeta = VOICE_CATALOG.find((v) => v.id === requestedVoice);
    const matchingEdge = VOICE_CATALOG.find(
      (v) =>
        v.engine === 'edge' &&
        v.languages.includes(lang as never) &&
        (!reqMeta || v.gender === reqMeta.gender),
    );
    engineUsed = 'edge';
    voiceUsed = matchingEdge?.id || resolveEdgeVoiceForLanguage('', lang);
    notice = 'Chưa cấu hình ElevenLabs nên phát giọng Neural mẫu tương đương.';
  } else if (engineUsed === 'edge') {
    voiceUsed = resolveEdgeVoiceForLanguage(requestedVoice, lang);
  }

  const rate = opts.rate || '+0%';
  const pitch = opts.pitch || '+0Hz';
  const stylePrompt = opts.stylePrompt || '';
  const sampleText =
    (opts.customText || '').trim().slice(0, 220) ||
    PREVIEW_SAMPLE_TEXTS[lang] ||
    PREVIEW_SAMPLE_TEXTS['vi-VN'];

  const hash = crypto
    .createHash('sha1')
    .update(
      JSON.stringify({
        engineUsed,
        voiceUsed,
        lang,
        rate,
        pitch,
        style: stylePrompt,
        sampleText,
      }),
    )
    .digest('hex')
    .slice(0, 16);

  return { lang, engineUsed, voiceUsed, rate, pitch, stylePrompt, sampleText, hash, notice };
}

function findCachedPreviewFile(hash: string): { path: string; mtimeMs: number } | null {
  for (const ext of ['mp3', 'wav']) {
    const candidate = path.join(VOICE_PREVIEWS_DIR, `preview_${hash}.${ext}`);
    try {
      const st = fs.statSync(candidate);
      if (st.size > 1000) {
        return { path: candidate, mtimeMs: st.mtimeMs };
      }
    } catch {
      // ignore missing file
    }
  }
  return null;
}

export function getCachedVoicePreview(opts: VoicePreviewOptions): VoicePreviewResult | null {
  const resolved = resolveVoicePreviewRequest(opts);
  const hit = findCachedPreviewFile(resolved.hash);
  if (!hit) return null;
  return {
    audioUrl: `${toMediaUrl(hit.path)}?t=${Math.floor(hit.mtimeMs)}`,
    engineUsed: resolved.engineUsed,
    voiceUsed: resolved.voiceUsed,
    cached: true,
    notice: resolved.notice,
  };
}

export function getCachedVoicePreviewManifest(
  outputLanguage: OutputLanguage = 'vi-VN',
): Record<string, string> {
  const lang: OutputLanguage = LANGUAGE_META[outputLanguage] ? outputLanguage : 'vi-VN';
  const manifest: Record<string, string> = {};
  for (const v of VOICE_CATALOG) {
    if (!v.languages.includes('ALL' as never) && !v.languages.includes(lang as never)) {
      continue;
    }
    const cached = getCachedVoicePreview({
      engine: v.engine,
      voiceId: v.id,
      outputLanguage: lang,
    });
    if (cached && cached.engineUsed === v.engine) {
      manifest[`${v.engine}:${v.id}:${lang}`] = cached.audioUrl;
    }
  }
  return manifest;
}

export async function generateVoicePreviewSample(
  opts: VoicePreviewOptions,
): Promise<VoicePreviewResult> {
  fs.mkdirSync(VOICE_PREVIEWS_DIR, { recursive: true });
  const resolved = resolveVoicePreviewRequest(opts);
  const hit = findCachedPreviewFile(resolved.hash);
  if (hit) {
    return {
      audioUrl: `${toMediaUrl(hit.path)}?t=${Math.floor(hit.mtimeMs)}`,
      engineUsed: resolved.engineUsed,
      voiceUsed: resolved.voiceUsed,
      cached: true,
      notice: resolved.notice,
    };
  }

  const inflight = inflightPreviews.get(resolved.hash);
  if (inflight) {
    return inflight;
  }

  const task = (async (): Promise<VoicePreviewResult> => {
    const tmpDir = path.join(VOICE_PREVIEWS_DIR, `tmp_${resolved.hash}_${Date.now()}`);
    fs.mkdirSync(tmpDir, { recursive: true });
    try {
      const dummyScene: SceneItem = {
        id: `preview-${resolved.hash}`,
        order: 0,
        clipStart: 0,
        clipEnd: 5,
        narration: resolved.sampleText,
        emotion: 'warm',
        overlayHeadline: 'Preview',
        editorialAngle: 'Preview',
      };

      let rawPath: string;
      let outExt: 'mp3' | 'wav' = 'mp3';
      if (resolved.engineUsed === 'gemini') {
        rawPath = await synthesizeWithGemini(
          dummyScene,
          0,
          tmpDir,
          resolved.voiceUsed,
          resolved.stylePrompt,
          resolved.lang,
        );
        outExt = 'wav';
      } else if (resolved.engineUsed === 'elevenlabs') {
        rawPath = await synthesizeWithElevenLabs(dummyScene, 0, tmpDir, resolved.voiceUsed);
        outExt = 'mp3';
      } else {
        const edgeOut = await synthesizeAllWithEdge(
          [dummyScene],
          tmpDir,
          resolved.voiceUsed,
          resolved.lang,
          resolved.rate,
          resolved.pitch,
          true,
        );
        rawPath = edgeOut[0].rawPath;
        outExt = rawPath.toLowerCase().endsWith('.wav') ? 'wav' : 'mp3';
      }

      // Copy directly without spawning FFmpeg so voice previews play with minimal latency
      const outPath = path.join(VOICE_PREVIEWS_DIR, `preview_${resolved.hash}.${outExt}`);
      fs.copyFileSync(rawPath, outPath);
      return {
        audioUrl: `${toMediaUrl(outPath)}?t=${Date.now()}`,
        engineUsed: resolved.engineUsed,
        voiceUsed: resolved.voiceUsed,
        cached: false,
        notice: resolved.notice,
      };
    } finally {
      inflightPreviews.delete(resolved.hash);
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore temp cleanup
      }
    }
  })();

  inflightPreviews.set(resolved.hash, task);
  return task;
}

export async function prewarmDefaultVoicePreviews(): Promise<void> {
  const settings = getSettings();
  const tasks: VoicePreviewOptions[] = [
    { engine: 'edge', voiceId: 'vi-VN-HoaiMyNeural', outputLanguage: 'vi-VN' },
    { engine: 'edge', voiceId: 'vi-VN-NamMinhNeural', outputLanguage: 'vi-VN' },
    { engine: 'edge', voiceId: 'en-US-AriaNeural', outputLanguage: 'en-US' },
    { engine: 'edge', voiceId: 'en-US-GuyNeural', outputLanguage: 'en-US' },
  ];

  if (settings.geminiApiKey?.trim()) {
    for (const v of VOICE_CATALOG.filter((item) => item.engine === 'gemini')) {
      tasks.push({ engine: 'gemini', voiceId: v.id, outputLanguage: 'vi-VN' });
    }
  }

  let warmed = 0;
  let skipped = 0;
  const queue = [...tasks];
  async function worker() {
    while (queue.length > 0) {
      const next = queue.shift();
      if (!next) break;
      try {
        if (getCachedVoicePreview(next)) {
          skipped += 1;
          continue;
        }
        await generateVoicePreviewSample(next);
        warmed += 1;
      } catch (err) {
        console.warn(
          `[TTS Prewarm] Skipped ${next.engine}:${next.voiceId} (${next.outputLanguage}):`,
          err instanceof Error ? err.message : String(err),
        );
      }
    }
  }

  await Promise.all([worker(), worker()]);
  console.log(`[TTS Prewarm] Ready: warmed=${warmed}, cached=${skipped}`);
}
