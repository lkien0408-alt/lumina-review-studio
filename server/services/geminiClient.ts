import { GoogleGenAI } from '@google/genai';

export const GEMINI_STUDIO_VIDEO_CHAIN = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
] as const;

export const GEMINI_FAST_TEXT_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
] as const;

const RATE_LIMIT_RE = /429|rate limit|too_many_requests|quota|limit:\s*0/i;
const NOT_FOUND_RE = /404|not found|not supported|no longer available/i;
const TRANSIENT_RE = /unusable|fetch failed|ECONNRESET|timeout|ETIMEDOUT|503|high demand/i;

const modelCooldownUntil = new Map<string, number>();

export function isGeminiQuotaOrRateError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return RATE_LIMIT_RE.test(msg);
}

export type InteractionCreateInput = Omit<
  Parameters<GoogleGenAI['interactions']['create']>[0],
  'model'
>;

export async function createInteractionWithFallback(
  apiKey: string,
  models: readonly string[],
  params: InteractionCreateInput,
): Promise<{ output_text?: string | null; modelUsed: string }> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('Gemini API Key is empty');
  }

  const now = Date.now();
  const readyModels = models.filter((m) => (modelCooldownUntil.get(m) || 0) <= now);
  const candidateModels = readyModels.length > 0 ? readyModels : [...models];

  let lastErr: unknown;
  for (const model of candidateModels) {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const ai = new GoogleGenAI({ apiKey: trimmedKey });
        const out = (await ai.interactions.create({
          ...params,
          model,
        })) as { output_text?: string | null };
        return {
          output_text: out.output_text,
          modelUsed: model,
        };
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (RATE_LIMIT_RE.test(msg)) {
          modelCooldownUntil.set(model, Date.now() + 15 * 60_000);
          break;
        }
        if (NOT_FOUND_RE.test(msg)) {
          modelCooldownUntil.set(model, Date.now() + 60 * 60_000);
          break;
        }
        if (attempt === 1 && TRANSIENT_RE.test(msg)) {
          await new Promise((r) => setTimeout(r, 350));
          continue;
        }
        break;
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr || 'Gemini request failed'));
}
