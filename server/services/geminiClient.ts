import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

// Ordered by verified availability & free/pro RPD stability
export const GEMINI_STUDIO_VIDEO_CHAIN = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-3.8-flash',
] as const;

export const GEMINI_FAST_TEXT_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-3-flash-preview',
  'gemini-3.8-flash',
] as const;

export const GEMINI_TTS_MODELS = [
  'gemini-3.1-flash-tts-preview',
  'gemini-3.8-flash-tts',
] as const;

const RATE_LIMIT_RE = /429|rate limit|too_many_requests|quota|limit:\s*0|RESOURCE_EXHAUSTED/i;
const NOT_FOUND_RE = /404|not found|not supported|no longer available/i;
const TRANSIENT_RE = /unusable|fetch failed|ECONNRESET|timeout|ETIMEDOUT|503|high demand|UNAVAILABLE/i;

const keyModelCooldownUntil = new Map<string, number>();

export function isGeminiQuotaOrRateError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return RATE_LIMIT_RE.test(msg);
}

export function resolveGeminiApiKeys(primaryOrExplicit?: string): string[] {
  const seen = new Set<string>();
  const addFromRaw = (raw?: string) => {
    if (!raw) return;
    for (const part of raw.split(/[\s,;]+/)) {
      const clean = part.trim();
      if (clean && clean.length >= 12 && !seen.has(clean)) {
        seen.add(clean);
      }
    }
  };
  addFromRaw(primaryOrExplicit);
  addFromRaw(process.env.GEMINI_API_KEYS);
  addFromRaw(process.env.GEMINI_API_KEY);
  addFromRaw(process.env.GOOGLE_API_KEY);
  return Array.from(seen);
}

function cooldownKey(apiKey: string, model: string): string {
  const fp = crypto.createHash('sha1').update(apiKey).digest('hex').slice(0, 8);
  return `${fp}:${model}`;
}

export function markModelCooldown(apiKey: string, model: string, errMsg: string): void {
  const k = cooldownKey(apiKey, model);
  if (RATE_LIMIT_RE.test(errMsg)) {
    keyModelCooldownUntil.set(k, Date.now() + 5 * 60_000);
  } else if (NOT_FOUND_RE.test(errMsg)) {
    keyModelCooldownUntil.set(k, Date.now() + 60 * 60_000);
  } else if (/503|high demand|UNAVAILABLE/i.test(errMsg)) {
    keyModelCooldownUntil.set(k, Date.now() + 30_000);
  }
}

export function isModelOnCooldown(apiKey: string, model: string): boolean {
  return (keyModelCooldownUntil.get(cooldownKey(apiKey, model)) || 0) > Date.now();
}

export type InteractionCreateInput = Omit<
  Parameters<GoogleGenAI['interactions']['create']>[0],
  'model'
>;

function mapInteractionToGenerateContentArgs(params: InteractionCreateInput): {
  contents: unknown;
  config: Record<string, unknown>;
} {
  const rawInput = (params as { input?: unknown }).input;
  let contents: unknown = rawInput;

  if (Array.isArray(rawInput)) {
    const parts: Array<Record<string, unknown>> = [];
    for (const item of rawInput as Array<Record<string, unknown>>) {
      if (item && item.type === 'user_input' && Array.isArray(item.content)) {
        for (const sub of item.content as Array<Record<string, unknown>>) {
          if (sub.type === 'text' && typeof sub.text === 'string') {
            parts.push({ text: sub.text });
          } else if (
            (sub.type === 'video' || sub.type === 'audio' || sub.type === 'image') &&
            typeof sub.uri === 'string'
          ) {
            parts.push({
              fileData: {
                fileUri: sub.uri,
                mimeType: String(sub.mime_type || 'application/octet-stream'),
              },
            });
          }
        }
      } else if (typeof item?.text === 'string') {
        parts.push({ text: item.text });
      }
    }
    if (parts.length > 0) {
      contents = parts;
    }
  }

  const config: Record<string, unknown> = {};
  const sys = (params as { system_instruction?: string }).system_instruction;
  if (sys) config.systemInstruction = sys;

  const fmt = (params as {
    response_format?: { type?: string; mime_type?: string; schema?: unknown };
  }).response_format;
  if (fmt?.mime_type) {
    config.responseMimeType = fmt.mime_type;
  }
  if (fmt?.schema) {
    config.responseJsonSchema = fmt.schema;
  }
  return { contents, config };
}

export async function createInteractionWithFallback(
  apiKey: string,
  models: readonly string[],
  params: InteractionCreateInput,
): Promise<{ output_text?: string | null; modelUsed: string }> {
  const keys = resolveGeminiApiKeys(apiKey);
  if (keys.length === 0) {
    throw new Error('Gemini API Key is empty');
  }

  const gcMapped = mapInteractionToGenerateContentArgs(params);
  const rawJson = JSON.stringify(gcMapped.contents || '');
  const usesUploadedFileUri = rawJson.includes('"fileUri"') || rawJson.includes('generativelanguage.googleapis.com/v1beta/files/');
  const candidateKeys = usesUploadedFileUri ? [keys[0]] : keys;
  let lastErr: unknown;

  for (const activeKey of candidateKeys) {
    const ai = new GoogleGenAI({ apiKey: activeKey });
    const readyModels = models.filter((m) => !isModelOnCooldown(activeKey, m));
    const candidateModels = readyModels.length > 0 ? readyModels : [...models];

    for (const model of candidateModels) {
      // Primary: classic/modern models.generateContent (most consistent 200 OK & low latency)
      // Fallback: interactions.create when needed
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        try {
          const gcRes = await ai.models.generateContent({
            model,
            contents: gcMapped.contents as never,
            config: Object.keys(gcMapped.config).length > 0 ? (gcMapped.config as never) : undefined,
          });
          const textOut = (gcRes.text || '').trim();
          if (textOut) {
            return { output_text: textOut, modelUsed: model };
          }
        } catch (gcErr) {
          lastErr = gcErr;
          const gcMsg = gcErr instanceof Error ? gcErr.message : String(gcErr);
          if (RATE_LIMIT_RE.test(gcMsg) || NOT_FOUND_RE.test(gcMsg) || /503|high demand/i.test(gcMsg)) {
            markModelCooldown(activeKey, model, gcMsg);
            break;
          }
          if (attempt === 1 && TRANSIENT_RE.test(gcMsg)) {
            await new Promise((r) => setTimeout(r, 300));
            continue;
          }
          // Non-rate schema/format issue -> try interactions.create for exact schema support
          try {
            const interOut = (await ai.interactions.create({
              ...params,
              model,
            })) as { output_text?: string | null };
            return { output_text: interOut.output_text, modelUsed: model };
          } catch (interErr) {
            lastErr = interErr;
            const interMsg = interErr instanceof Error ? interErr.message : String(interErr);
            markModelCooldown(activeKey, model, interMsg);
            break;
          }
        }
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr || 'AI Lumina request failed'));
}
