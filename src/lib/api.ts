import type {
  AiOptimizationReport,
  AspectRatio,
  AutoPilotAiTuneResult,
  AutoPilotConfig,
  AutoPilotRunLog,
  BgmPresetId,
  BgmTrackOption,
  ComplianceReport,
  ExpressRunStatus,
  ServerAzJob,
  HealthResponse,
  HotVideoItem,
  MemeAsset,
  NicheType,
  OutputLanguage,
  Project,
  PublicSettings,
  PublicStats,
  PublishJob,
  RenderStatus,
  SfxPreset,
  SourceRegion,
  SubtitlePreset,
  ToneType,
  TtsEngine,
  VoiceOption,
} from '../types';

const AUTH_TOKEN_KEY = 'lumina_auth_token_v1';

function getStoredAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

async function requestJson<T>(url: string, init?: RequestInit, retriesLeft = 2): Promise<T> {
  const isGet = !init?.method || init.method.toUpperCase() === 'GET';
  const headers = new Headers(init?.headers || {});
  const token = getStoredAuthToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers,
      credentials: 'same-origin',
    });
  } catch (err) {
    if (isGet && retriesLeft > 0) {
      await new Promise((r) => setTimeout(r, 1500));
      return requestJson<T>(url, init, retriesLeft - 1);
    }
    throw new Error(
      err instanceof Error && err.message
        ? `Không kết nối được tới Server (${err.message}). Nếu Render vừa khởi động lại, vui lòng thử lại sau vài giây.`
        : 'Không kết nối được tới Server. Vui lòng kiểm tra kết nối và thử lại.',
    );
  }

  const canRetryGateway = res.status === 502 || res.status === 503 || (res.status === 504 && isGet);
  if (canRetryGateway && retriesLeft > 0) {
    await new Promise((r) => setTimeout(r, 1800));
    return requestJson<T>(url, init, retriesLeft - 1);
  }

  if (res.headers.get('X-Lumina-Quota-Updated') === '1' && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('lumina:quota-refresh'));
  }

  const rawText = await res.text();
  let data: (T & { ok?: boolean; code?: string; quota?: unknown; message?: string }) | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as T & {
        ok?: boolean;
        code?: string;
        quota?: unknown;
        message?: string;
      };
    } catch {
      if (!res.ok) {
        throw new Error(
          res.status === 504 || res.status === 502
            ? `Server đang quá tải hoặc hết thời gian chờ (${res.status}). Hãy dùng quy trình Tự Động A–Z chạy nền trên Server!`
            : `Server trả về lỗi không xác định (${res.status}).`,
        );
      }
      throw new Error('Dữ liệu phản hồi từ Server không đúng định dạng JSON.');
    }
  }

  if (!res.ok) {
    if (res.status === 401 && data?.code === 'AUTH_REQUIRED' && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('lumina:auth-required', { detail: { message: data.message } }),
      );
    }
    if (res.status === 429 && data?.quota && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('lumina:quota-updated', { detail: data.quota }));
    }
    throw new Error(data?.message || `Yêu cầu thất bại (${res.status})`);
  }
  if (!data) {
    throw new Error('Server trả về phản hồi rỗng.');
  }
  return data;
}

export const api = {
  health: () => requestJson<HealthResponse>('/api/health'),
  getPublicStats: () => requestJson<PublicStats>('/api/stats/public'),
  getEncoders: () =>
    requestJson<{
      ok: boolean;
      encoders: Array<{ id: string; label: string; available: boolean }>;
    }>('/api/capabilities/encoders'),
  getSettings: () => requestJson<{ ok: boolean; settings: PublicSettings }>('/api/settings'),
  saveSettings: (body: Record<string, string>) =>
    requestJson<{ ok: boolean; settings: PublicSettings }>('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  testGemini: (geminiApiKey?: string) =>
    requestJson<{ ok: boolean; message: string; reply?: string }>('/api/settings/test-gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ geminiApiKey }),
    }),

  // Hot Video Discovery & Auto-Pilot
  discoverHot: (body: {
    topics: NicheType[];
    regions: SourceRegion[];
    keywords?: string;
    durationFilter?: 'any' | 'short' | 'long';
    limit?: number;
  }) =>
    requestJson<{ ok: boolean; items: HotVideoItem[] }>('/api/discover/hot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  getAutoPilotConfig: () =>
    requestJson<{ ok: boolean; config: AutoPilotConfig; logs: AutoPilotRunLog[] }>(
      '/api/autopilot/config',
    ),
  saveAutoPilotConfig: (patch: Partial<AutoPilotConfig>) =>
    requestJson<{ ok: boolean; config: AutoPilotConfig }>('/api/autopilot/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),
  runAutoPilotNow: () =>
    requestJson<{ ok: boolean; started: boolean; logs: AutoPilotRunLog[] }>('/api/autopilot/run', {
      method: 'POST',
    }),
  getAutoPilotLogs: () =>
    requestJson<{ ok: boolean; logs: AutoPilotRunLog[]; config: AutoPilotConfig }>(
      '/api/autopilot/logs',
    ),

  // Memes & SFX
  listMemes: (lang: OutputLanguage = 'vi-VN') =>
    requestJson<{
      ok: boolean;
      memes: MemeAsset[];
      reactionPresets: string[];
      sfxPresets: SfxPreset[];
    }>(`/api/memes?lang=${encodeURIComponent(lang)}`),
  uploadMeme: (file: File, label?: string) => {
    const form = new FormData();
    form.append('image', file);
    if (label) form.append('label', label);
    return requestJson<{ ok: boolean; meme: MemeAsset }>('/api/memes/upload', {
      method: 'POST',
      body: form,
    });
  },
  deleteMeme: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/memes/${id}`, { method: 'DELETE' }),

  // Projects
  listProjects: () => requestJson<{ ok: boolean; projects: Project[] }>('/api/projects'),
  getProject: (id: string) =>
    requestJson<{ ok: boolean; project: Project; compliance: ComplianceReport }>(
      `/api/projects/${id}`,
    ),
  patchProject: (id: string, patch: Partial<Project>) =>
    requestJson<{ ok: boolean; project: Project; compliance: ComplianceReport }>(
      `/api/projects/${id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      },
    ),
  deleteProject: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/projects/${id}`, { method: 'DELETE' }),

  createDemoProject: (format: AspectRatio = '9:16') =>
    requestJson<{ ok: boolean; project: Project; compliance: ComplianceReport }>(
      '/api/projects/demo',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format }),
      },
    ),

  importUrl: (url: string, cookiesFile?: File | null) => {
    if (cookiesFile) {
      const form = new FormData();
      form.append('url', url);
      form.append('cookies', cookiesFile);
      return requestJson<{ ok: boolean; project: Project; compliance: ComplianceReport }>(
        '/api/projects/import-url',
        { method: 'POST', body: form },
      );
    }
    return requestJson<{ ok: boolean; project: Project; compliance: ComplianceReport }>(
      '/api/projects/import-url',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      },
    );
  },

  uploadVideo: (file: File) => {
    const form = new FormData();
    form.append('video', file);
    return requestJson<{ ok: boolean; project: Project; compliance: ComplianceReport }>(
      '/api/projects/upload',
      { method: 'POST', body: form },
    );
  },

  startExpressRun: (
    id: string,
    body: {
      outputLanguage: OutputLanguage;
      niche: NicheType;
      tone: ToneType;
      targetFormat: AspectRatio;
      subtitlePreset: SubtitlePreset;
      autoInsertMemes: boolean;
      voiceEngine?: TtsEngine;
      voiceId?: string;
      autoPublishPlatforms?: Array<'youtube' | 'tiktok'>;
      privacyStatus?: 'public' | 'unlisted' | 'private';
    },
  ) =>
    requestJson<{ ok: boolean; started: boolean; status: ExpressRunStatus }>(
      `/api/projects/${id}/express-run`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    ),
  getExpressStatus: (id: string) =>
    requestJson<{
      ok: boolean;
      expressStatus: ExpressRunStatus;
      project?: Project;
      compliance?: ComplianceReport;
    }>(`/api/projects/${id}/express-status`),

  startServerAzJob: (body: {
    projectId?: string;
    url?: string;
    outputLanguage?: OutputLanguage;
    niche?: NicheType;
    tone?: ToneType;
    targetFormat?: AspectRatio;
    subtitlePreset?: SubtitlePreset;
    autoInsertMemes?: boolean;
    voiceEngine?: TtsEngine;
    voiceId?: string;
    autoPublishPlatforms?: Array<'youtube' | 'tiktok'>;
    privacyStatus?: 'public' | 'unlisted' | 'private';
  }) =>
    requestJson<{ ok: boolean; job: ServerAzJob }>('/api/express/auto', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  getServerAzJob: (jobId: string) =>
    requestJson<{
      ok: boolean;
      job: ServerAzJob;
      project?: Project;
      compliance?: ComplianceReport;
    }>(`/api/express/jobs/${jobId}`),

  listActiveServerJobs: () =>
    requestJson<{ ok: boolean; jobs: ServerAzJob[] }>('/api/jobs/active'),

  uploadServerCookies: async (fileOrText: File | string) => {
    const cookiesText = typeof fileOrText === 'string' ? fileOrText : await fileOrText.text();
    return requestJson<{ ok: boolean; settings: PublicSettings }>('/api/settings/cookies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cookiesText }),
    });
  },

  deleteServerCookies: () =>
    requestJson<{ ok: boolean; settings: PublicSettings }>('/api/settings/cookies', {
      method: 'DELETE',
    }),

  generateScript: (
    id: string,
    body: {
      niche: NicheType;
      tone: ToneType;
      targetFormat: AspectRatio;
      outputLanguage?: OutputLanguage;
      customAngle?: string;
      useVocalTags?: boolean;
      autoInsertMemes?: boolean;
    },
  ) =>
    requestJson<{
      ok: boolean;
      usedAi: boolean;
      modelUsed: string;
      project: Project;
      compliance: ComplianceReport;
    }>(`/api/projects/${id}/script/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  generateViralSeo: (id: string) =>
    requestJson<{ ok: boolean; project: Project; compliance: ComplianceReport }>(
      `/api/projects/${id}/seo/viral`,
      { method: 'POST' },
    ),

  humanizeLine: (text: string, tone: ToneType, outputLanguage: OutputLanguage = 'vi-VN') =>
    requestJson<{ ok: boolean; text: string }>('/api/script/humanize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, tone, outputLanguage }),
    }),

  listVoices: () => requestJson<{ ok: boolean; voices: VoiceOption[] }>('/api/voices'),

  getVoicePreviewManifest: (lang: OutputLanguage = 'vi-VN') =>
    requestJson<{ ok: boolean; previews: Record<string, string> }>(
      `/api/voices/previews/manifest?lang=${encodeURIComponent(lang)}`,
    ),

  previewVoice: (body: {
    engine?: TtsEngine;
    voiceId?: string;
    outputLanguage?: OutputLanguage;
    rate?: string;
    pitch?: string;
    stylePrompt?: string;
    customText?: string;
  }) =>
    requestJson<{
      ok: boolean;
      audioUrl: string;
      engineUsed: TtsEngine;
      voiceUsed: string;
      cached: boolean;
      notice?: string;
    }>('/api/voices/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  generateTts: (
    id: string,
    voiceConfig?: Partial<Project['voiceConfig']>,
    outputLanguage?: OutputLanguage,
    proAudio?: Partial<Project['proAudio']>,
  ) =>
    requestJson<{
      ok: boolean;
      engineUsed: string;
      fallbackNotice?: string;
      project: Project;
      compliance: ComplianceReport;
    }>(`/api/projects/${id}/tts/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voiceConfig, outputLanguage, proAudio }),
    }),

  listBgmPresets: () => requestJson<{ ok: boolean; presets: BgmTrackOption[] }>('/api/bgm/presets'),
  selectBgmPreset: (id: string, presetId: BgmPresetId) =>
    requestJson<{ ok: boolean; project: Project; compliance: ComplianceReport }>(
      `/api/projects/${id}/bgm/select`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ presetId }),
      },
    ),
  generateLyriaBgm: (id: string, prompt?: string) =>
    requestJson<{ ok: boolean; project: Project; compliance: ComplianceReport }>(
      `/api/projects/${id}/bgm/lyria`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      },
    ),
  uploadBgm: (id: string, file: File, royaltyFree = true) => {
    const form = new FormData();
    form.append('audio', file);
    form.append('royaltyFree', String(royaltyFree));
    return requestJson<{ ok: boolean; project: Project; compliance: ComplianceReport }>(
      `/api/projects/${id}/bgm/upload`,
      { method: 'POST', body: form },
    );
  },

  autoFixCompliance: (id: string) =>
    requestJson<{ ok: boolean; project: Project; compliance: ComplianceReport }>(
      `/api/projects/${id}/compliance/autofix`,
      { method: 'POST' },
    ),
  aiOptimizeProject: (id: string) =>
    requestJson<{
      ok: boolean;
      project: Project;
      compliance: ComplianceReport;
      report: AiOptimizationReport;
    }>(`/api/projects/${id}/ai-optimize`, { method: 'POST' }),
  aiTuneAutoPilot: (draft: Partial<AutoPilotConfig>) =>
    requestJson<{ ok: boolean } & AutoPilotAiTuneResult>('/api/autopilot/ai-tune', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft),
    }),

  startRender: (id: string) =>
    requestJson<{ ok: boolean; started: boolean; status: RenderStatus }>(
      `/api/projects/${id}/render`,
      { method: 'POST' },
    ),
  getRenderStatus: (id: string) =>
    requestJson<{
      ok: boolean;
      renderStatus: RenderStatus;
      project?: Project;
      compliance?: ComplianceReport;
    }>(`/api/projects/${id}/render/status`),

  getYoutubeAuthUrl: () => requestJson<{ ok: boolean; url: string }>('/api/auth/youtube/url'),
  quickConnectYoutube: (input?: string) =>
    requestJson<{ ok: boolean; settings: PublicSettings }>('/api/auth/youtube/quick-connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: input || '' }),
    }),
  disconnectYoutube: () =>
    requestJson<{ ok: boolean; settings: PublicSettings }>('/api/auth/youtube/disconnect', {
      method: 'POST',
    }),
  getTiktokAuthUrl: () => requestJson<{ ok: boolean; url: string }>('/api/auth/tiktok/url'),
  quickConnectTiktok: (input?: string) =>
    requestJson<{ ok: boolean; settings: PublicSettings }>('/api/auth/tiktok/quick-connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: input || '' }),
    }),
  disconnectTiktok: () =>
    requestJson<{ ok: boolean; settings: PublicSettings }>('/api/auth/tiktok/disconnect', {
      method: 'POST',
    }),

  listPublishJobs: () => requestJson<{ ok: boolean; jobs: PublishJob[] }>('/api/publish/jobs'),
  publishProject: (
    id: string,
    body: {
      platform: 'youtube' | 'tiktok';
      mode: 'now' | 'schedule';
      scheduledAt?: string;
      privacyStatus: 'public' | 'unlisted' | 'private';
      tiktokMode?: 'inbox_draft' | 'direct_post';
    },
  ) =>
    requestJson<{ ok: boolean; job: PublishJob }>(`/api/projects/${id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  retryJob: (jobId: string) =>
    requestJson<{ ok: boolean; job: PublishJob }>(`/api/publish/jobs/${jobId}/retry`, {
      method: 'POST',
    }),
  cancelJob: (jobId: string) =>
    requestJson<{ ok: boolean; job: PublishJob }>(`/api/publish/jobs/${jobId}/cancel`, {
      method: 'POST',
    }),
};

export function formatSec(sec: number | undefined): string {
  const s = Math.max(0, sec || 0);
  const mins = Math.floor(s / 60);
  const rem = (s % 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${rem}`;
}

export function formatBytes(bytes: number | undefined): string {
  const b = bytes || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatViews(n: number | undefined): string {
  const v = n || 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M lượt xem`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K lượt xem`;
  return v > 0 ? `${v} lượt xem` : 'Đang thịnh hành';
}
