import crypto from 'node:crypto';
import fs from 'node:fs';
import { getSettings } from '../store.js';
import type { Project } from '../types.js';
import {
  deleteUserSocialAccount,
  getUserSocialTokens,
  upsertUserSocialAccount,
  type YoutubeOAuthTokens,
} from './socialAccountStore.js';

let googlePromise: Promise<typeof import('googleapis').google> | null = null;
const ytStateStore = new Map<string, { userId: string; redirectUri: string; createdAt: number }>();

function pruneExpiredStates(): void {
  const cutoff = Date.now() - 15 * 60_000;
  for (const [k, v] of ytStateStore.entries()) {
    if (v.createdAt < cutoff) ytStateStore.delete(k);
  }
}

function resolveYoutubeRedirectUri(origin?: string): string {
  const s = getSettings();
  const saved = (s.youtubeRedirectUri || '').trim();
  const cleanOrigin = (origin || '').trim().replace(/\/$/, '');
  if (
    cleanOrigin &&
    (!saved || (saved.includes('localhost') && !cleanOrigin.includes('localhost') && !cleanOrigin.includes('127.0.0.1')))
  ) {
    return `${cleanOrigin}/api/auth/youtube/callback`;
  }
  return saved || `${cleanOrigin || 'http://localhost:4310'}/api/auth/youtube/callback`;
}

async function getGoogle() {
  if (!googlePromise) {
    googlePromise = import('googleapis').then((m) => m.google);
  }
  return googlePromise;
}

async function createOAuthClient(redirectUriOverride?: string) {
  const s = getSettings();
  if (!s.youtubeClientId?.trim() || !s.youtubeClientSecret?.trim()) {
    throw new Error('Hệ thống chưa cấu hình Google OAuth Client ID / Client Secret (Admin thiết lập).');
  }
  const google = await getGoogle();
  return new google.auth.OAuth2(
    s.youtubeClientId.trim(),
    s.youtubeClientSecret.trim(),
    redirectUriOverride || resolveYoutubeRedirectUri(),
  );
}

export async function getYoutubeAuthUrl(userId: string, requestOrigin?: string): Promise<string> {
  if (!userId) {
    throw new Error('Vui lòng đăng nhập tài khoản trước khi kết nối YouTube OAuth.');
  }
  pruneExpiredStates();
  const redirectUri = resolveYoutubeRedirectUri(requestOrigin);
  const oauth2Client = await createOAuthClient(redirectUri);
  const state = crypto.randomBytes(24).toString('hex');
  ytStateStore.set(state, { userId, redirectUri, createdAt: Date.now() });

  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    state,
    scope: [
      'https://www.googleapis.com/auth/youtube.upload',
      'https://www.googleapis.com/auth/youtube.readonly',
    ],
  });
}

export async function handleYoutubeCallback(
  code: string,
  state: string,
): Promise<{
  userId: string;
  channelTitle?: string;
  channelId?: string;
}> {
  const savedState = state ? ytStateStore.get(state) : undefined;
  if (!savedState || Date.now() - savedState.createdAt > 15 * 60_000) {
    throw new Error('Phiên xác thực OAuth YouTube đã hết hạn hoặc không hợp lệ. Vui lòng thử lại.');
  }
  ytStateStore.delete(state);

  const google = await getGoogle();
  const oauth2Client = await createOAuthClient(savedState.redirectUri);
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

  const prev = await getUserSocialTokens<YoutubeOAuthTokens>(savedState.userId, 'youtube');
  const channelUrl = channelId ? `https://www.youtube.com/channel/${channelId}` : '';

  const tokenRecord: YoutubeOAuthTokens = {
    access_token: tokens.access_token || prev?.access_token,
    refresh_token: tokens.refresh_token || prev?.refresh_token,
    expiry_date: tokens.expiry_date || undefined,
    channelTitle,
    channelId,
    channelUrl,
    channelAvatar,
    connectionMode: 'oauth',
  };

  await upsertUserSocialAccount({
    userId: savedState.userId,
    platform: 'youtube',
    tokens: tokenRecord,
    accountTitle: channelTitle,
    accountId: channelId,
    accountUrl: channelUrl,
    avatarUrl: channelAvatar,
  });

  return { userId: savedState.userId, channelTitle, channelId };
}

export async function disconnectYoutube(userId: string): Promise<void> {
  await deleteUserSocialAccount(userId, 'youtube');
}

export async function uploadToYoutube(
  project: Project,
  userId: string,
  options: {
    privacyStatus: 'public' | 'unlisted' | 'private';
    scheduledAt?: string;
  },
): Promise<{ videoId: string; url: string }> {
  const userTokens = await getUserSocialTokens<YoutubeOAuthTokens>(userId, 'youtube');
  if (!userTokens?.access_token && !userTokens?.refresh_token) {
    throw new Error('Bạn chưa đăng nhập & kết nối tài khoản YouTube OAuth cho tài khoản này.');
  }
  if (!project.finalRenderPath || !fs.existsSync(project.finalRenderPath)) {
    throw new Error('Video chưa được dựng (final_render.mp4). Hãy xuất video trước khi đăng.');
  }

  const google = await getGoogle();
  const oauth2Client = await createOAuthClient();
  oauth2Client.setCredentials({
    access_token: userTokens.access_token,
    refresh_token: userTokens.refresh_token,
    expiry_date: userTokens.expiry_date,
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
    url: `https://www.youtube.com/watch?v=${videoId}`,
  };
}
