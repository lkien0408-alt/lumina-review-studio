import crypto from 'node:crypto';
import fs from 'node:fs';
import { getSettings } from '../store.js';
import type { Project } from '../types.js';
import {
  deleteUserSocialAccount,
  getUserSocialTokens,
  upsertUserSocialAccount,
  type TiktokOAuthTokens,
} from './socialAccountStore.js';

const pkceStore = new Map<
  string,
  { userId: string; verifier: string; redirectUri: string; createdAt: number }
>();

function pruneExpiredStates(): void {
  const cutoff = Date.now() - 15 * 60_000;
  for (const [k, v] of pkceStore.entries()) {
    if (v.createdAt < cutoff) pkceStore.delete(k);
  }
}

function base64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function resolveTiktokRedirectUri(origin?: string): string {
  const s = getSettings();
  const saved = (s.tiktokRedirectUri || '').trim();
  const cleanOrigin = (origin || '').trim().replace(/\/$/, '');
  if (
    cleanOrigin &&
    (!saved || (saved.includes('localhost') && !cleanOrigin.includes('localhost') && !cleanOrigin.includes('127.0.0.1')))
  ) {
    return `${cleanOrigin}/api/auth/tiktok/callback`;
  }
  return saved || `${cleanOrigin || 'http://localhost:4310'}/api/auth/tiktok/callback`;
}

export function getTiktokAuthUrl(userId: string, requestOrigin?: string): string {
  if (!userId) {
    throw new Error('Vui lòng đăng nhập tài khoản trước khi kết nối TikTok OAuth.');
  }
  const s = getSettings();
  if (!s.tiktokClientKey?.trim() || !s.tiktokClientSecret?.trim()) {
    throw new Error('Hệ thống chưa cấu hình TikTok Client Key / Client Secret (Admin thiết lập).');
  }

  pruneExpiredStates();
  const state = crypto.randomBytes(24).toString('hex');
  const verifier = base64Url(crypto.randomBytes(32));
  const challenge = base64Url(crypto.createHash('sha256').update(verifier).digest());
  const redirectUri = resolveTiktokRedirectUri(requestOrigin);

  pkceStore.set(state, { userId, verifier, redirectUri, createdAt: Date.now() });

  const params = new URLSearchParams({
    client_key: s.tiktokClientKey.trim(),
    scope: 'user.info.basic,video.upload,video.publish',
    response_type: 'code',
    redirect_uri: redirectUri,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });

  return `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`;
}

export async function handleTiktokCallback(
  code: string,
  state: string,
): Promise<{ userId: string; displayName?: string; openId?: string }> {
  const s = getSettings();
  const saved = state ? pkceStore.get(state) : undefined;
  if (!saved || Date.now() - saved.createdAt > 15 * 60_000) {
    throw new Error('Phiên xác thực OAuth TikTok đã hết hạn hoặc không hợp lệ. Vui lòng thử lại.');
  }
  pkceStore.delete(state);

  const body = new URLSearchParams({
    client_key: s.tiktokClientKey.trim(),
    client_secret: s.tiktokClientSecret.trim(),
    code,
    grant_type: 'authorization_code',
    redirect_uri: saved.redirectUri,
    code_verifier: saved.verifier,
  });

  const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const tokenJson = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    open_id?: string;
    error_description?: string;
    error?: string;
  };

  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(
      `TikTok OAuth lỗi: ${tokenJson.error_description || tokenJson.error || tokenRes.statusText}`,
    );
  }

  let displayName = 'Tài khoản TikTok';
  let avatarUrl = '';
  let profileUrl = '';
  try {
    const infoRes = await fetch(
      'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url,profile_deep_link',
      {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      },
    );
    const infoJson = (await infoRes.json()) as {
      data?: {
        user?: {
          display_name?: string;
          avatar_url?: string;
          profile_deep_link?: string;
        };
      };
    };
    displayName = infoJson.data?.user?.display_name || displayName;
    avatarUrl = infoJson.data?.user?.avatar_url || '';
    profileUrl = infoJson.data?.user?.profile_deep_link || '';
  } catch {
    // Ignore optional profile error
  }

  const tokenRecord: TiktokOAuthTokens = {
    access_token: tokenJson.access_token,
    refresh_token: tokenJson.refresh_token,
    expires_at: tokenJson.expires_in ? Date.now() + tokenJson.expires_in * 1000 : undefined,
    open_id: tokenJson.open_id,
    display_name: displayName,
    avatar_url: avatarUrl,
    profileUrl,
    connectionMode: 'oauth',
  };

  await upsertUserSocialAccount({
    userId: saved.userId,
    platform: 'tiktok',
    tokens: tokenRecord,
    accountTitle: displayName,
    accountId: tokenJson.open_id || '',
    accountUrl: profileUrl,
    avatarUrl,
  });

  return { userId: saved.userId, displayName, openId: tokenJson.open_id };
}

export async function disconnectTiktok(userId: string): Promise<void> {
  await deleteUserSocialAccount(userId, 'tiktok');
}

export async function uploadToTiktok(
  project: Project,
  userId: string,
  options: {
    mode: 'inbox_draft' | 'direct_post';
    privacyStatus: 'public' | 'unlisted' | 'private';
  },
): Promise<{ publishId: string }> {
  const userTokens = await getUserSocialTokens<TiktokOAuthTokens>(userId, 'tiktok');
  const accessToken = userTokens?.access_token;
  if (!accessToken) {
    throw new Error('Bạn chưa đăng nhập & kết nối tài khoản TikTok OAuth cho tài khoản này.');
  }
  if (!project.finalRenderPath || !fs.existsSync(project.finalRenderPath)) {
    throw new Error('Chưa có file video hoàn chỉnh (final_render.mp4). Hãy xuất video trước.');
  }

  const fileBuf = fs.readFileSync(project.finalRenderPath);
  const videoSize = fileBuf.byteLength;
  const endpoint =
    options.mode === 'direct_post'
      ? 'https://open.tiktokapis.com/v2/post/publish/video/init/'
      : 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/';

  const caption = [
    project.seo?.tiktokCaption || project.title,
    (project.seo?.tiktokHashtags || []).map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' '),
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 2200);

  const privacyLevel =
    options.privacyStatus === 'public'
      ? 'PUBLIC_TO_EVERYONE'
      : options.privacyStatus === 'unlisted'
        ? 'MUTUAL_FOLLOW_FRIENDS'
        : 'SELF_ONLY';

  const payload =
    options.mode === 'direct_post'
      ? {
          post_info: {
            title: caption,
            privacy_level: privacyLevel,
            disable_duet: false,
            disable_comment: false,
            disable_stitch: false,
            is_aigc: Boolean(project.complianceConfig?.discloseSyntheticMedia),
          },
          source_info: {
            source: 'FILE_UPLOAD',
            video_size: videoSize,
            chunk_size: videoSize,
            total_chunk_count: 1,
          },
        }
      : {
          source_info: {
            source: 'FILE_UPLOAD',
            video_size: videoSize,
            chunk_size: videoSize,
            total_chunk_count: 1,
          },
        };

  const initRes = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify(payload),
  });
  const initJson = (await initRes.json()) as {
    data?: { publish_id?: string; upload_url?: string };
    error?: { code?: string; message?: string };
  };

  if (!initRes.ok || !initJson.data?.upload_url || !initJson.data?.publish_id) {
    throw new Error(
      `TikTok init upload lỗi: ${initJson.error?.message || initJson.error?.code || initRes.statusText}`,
    );
  }

  const putRes = await fetch(initJson.data.upload_url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Length': String(videoSize),
      'Content-Range': `bytes 0-${videoSize - 1}/${videoSize}`,
    },
    body: fileBuf,
  });

  if (!putRes.ok) {
    throw new Error(`TikTok PUT file thất bại (${putRes.status} ${putRes.statusText})`);
  }

  return { publishId: initJson.data.publish_id };
}
