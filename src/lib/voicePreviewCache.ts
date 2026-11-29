import { api } from './api';
import type { OutputLanguage, TtsEngine } from '../types';

const urlCache = new Map<string, string>();
const preloadedAudio = new Map<string, HTMLAudioElement>();
const pendingManifestFetch = new Map<OutputLanguage, Promise<Record<string, string>>>();

export function voicePreviewKey(
  engine: TtsEngine,
  voiceId: string,
  lang: OutputLanguage,
): string {
  return `${engine}:${voiceId}:${lang}`;
}

export function getCachedPreviewUrl(key: string): string | undefined {
  return urlCache.get(key);
}

export function preloadPreviewAudio(url: string): void {
  if (!url || typeof window === 'undefined') return;
  if (preloadedAudio.has(url)) return;
  try {
    const el = new Audio();
    el.preload = 'auto';
    el.src = url;
    el.load();
    preloadedAudio.set(url, el);
  } catch {
    // ignore preload errors
  }
}

export function setCachedPreviewUrl(key: string, url: string): void {
  if (!url) return;
  urlCache.set(key, url);
  preloadPreviewAudio(url);
}

export async function syncVoicePreviewManifest(
  lang: OutputLanguage,
  activeEngine?: TtsEngine,
  activeVoiceId?: string,
): Promise<Record<string, string>> {
  let inflight = pendingManifestFetch.get(lang);
  if (!inflight) {
    inflight = api
      .getVoicePreviewManifest(lang)
      .then((res) => res.previews || {})
      .catch(() => ({}))
      .finally(() => {
        pendingManifestFetch.delete(lang);
      });
    pendingManifestFetch.set(lang, inflight);
  }

  const previews = await inflight;
  for (const [k, url] of Object.entries(previews)) {
    urlCache.set(k, url);
  }
  if (activeEngine && activeVoiceId) {
    const activeUrl = urlCache.get(voicePreviewKey(activeEngine, activeVoiceId, lang));
    if (activeUrl) preloadPreviewAudio(activeUrl);
  }
  return previews;
}
