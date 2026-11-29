import fs from 'node:fs';
import { getSettings, updateSettings } from '../store.js';
import type { Project } from '../types.js';

let googlePromise: Promise<typeof import('googleapis').google> | null = null;

async function getGoogle() {
  if (!googlePromise) {
    googlePromise = import('googleapis').then((m) => m.google);
  }
  return googlePromise;
}

async function createOAuthClient() {
  const s = getSettings();
  if (!s.youtubeClientId?.trim() || !s.youtubeClientSecret?.trim()) {
    throw new Error('Chưa cấu hình YouTube Client ID / Client Secret trong Cài đặt.');
  }
  const google = await getGoogle();
  return new google.auth.OAuth2(
    s.youtubeClientId.trim(),
    s.youtubeClientSecret.trim(),
    s.youtubeRedirectUri,
  );
}

export async function getYoutubeAuthUrl(): Promise<string> {
  const oauth2Client = await createOAuthClient();
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: [
      'https://www.googleapis.com/auth/youtube.upload',
      'https://www.googleapis.com/auth/youtube.readonly',
    ],
  });
}

export async function handleYoutubeCallback(code: string): Promise<{
  channelTitle?: string;
  channelId?: string;
}> {
  const google = await getGoogle();
  const oauth2Client = await createOAuthClient();
  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);

  const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
  let channelTitle = 'Kênh YouTube của bạn';
  let channelId = '';
  let channelAvatar = '';

  try {
    const res = await youtube.channels.list({
      part: ['snippet'],
      mine: true,
    });
    const ch = res.data.items?.[0];
    if (ch) {
      channelId = ch.id || '';
      channelTitle = ch.snippet?.title || channelTitle;
      channelAvatar = ch.snippet?.thumbnails?.default?.url || '';
    }
  } catch {
    // Keep defaults if channel lookup fails
  }

  const current = getSettings();
  updateSettings({
    youtubeTokens: {
      access_token: tokens.access_token || current.youtubeTokens?.access_token,
      refresh_token: tokens.refresh_token || current.youtubeTokens?.refresh_token,
      expiry_date: tokens.expiry_date || undefined,
      channelTitle,
      channelId,
      channelAvatar,
    },
  });

  return { channelTitle, channelId };
}

export function disconnectYoutube(): void {
  updateSettings({ youtubeTokens: undefined });
}

export async function uploadToYoutube(
  project: Project,
  options: {
    privacyStatus: 'public' | 'unlisted' | 'private';
    scheduledAt?: string;
  },
): Promise<{ videoId: string; url: string }> {
  const s = getSettings();
  if (!s.youtubeTokens?.access_token && !s.youtubeTokens?.refresh_token) {
    throw new Error('Bạn chưa kết nối tài khoản YouTube trong mục Cài đặt hoặc Đăng tải.');
  }
  if (!project.finalRenderPath || !fs.existsSync(project.finalRenderPath)) {
    throw new Error('Video chưa được dựng (final_render.mp4). Hãy xuất video trước khi đăng.');
  }

  const google = await getGoogle();
  const oauth2Client = await createOAuthClient();
  oauth2Client.setCredentials({
    access_token: s.youtubeTokens.access_token,
    refresh_token: s.youtubeTokens.refresh_token,
    expiry_date: s.youtubeTokens.expiry_date,
  });

  const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
  const isFutureSchedule =
    Boolean(options.scheduledAt) && new Date(options.scheduledAt!).getTime() > Date.now() + 60_000;

  const statusPayload: Record<string, unknown> = {
    privacyStatus: isFutureSchedule ? 'private' : options.privacyStatus,
    selfDeclaredMadeForKids: false,
    containsSyntheticMedia: Boolean(project.complianceConfig?.discloseSyntheticMedia),
  };
  if (isFutureSchedule && options.scheduledAt) {
    statusPayload.publishAt = new Date(options.scheduledAt).toISOString();
  }

  const tags = (project.seo?.youtubeTags || []).slice(0, 25);

  const res = await youtube.videos.insert({
    part: ['snippet', 'status'],
    requestBody: {
      snippet: {
        title: (project.seo?.youtubeTitle || project.title).slice(0, 100),
        description: (project.seo?.youtubeDescription || project.title).slice(0, 5000),
        tags,
        categoryId: '24', // Entertainment
        defaultLanguage: 'vi',
        defaultAudioLanguage: 'vi',
      },
      status: statusPayload,
    },
    media: {
      body: fs.createReadStream(project.finalRenderPath),
    },
  });

  const videoId = res.data.id;
  if (!videoId) {
    throw new Error('YouTube không trả về video ID sau khi upload.');
  }
  return {
    videoId,
    url: `https://studio.youtube.com/video/${videoId}/edit`,
  };
}
