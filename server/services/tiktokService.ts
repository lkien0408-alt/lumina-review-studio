import crypto from 'node:crypto';
import fs from 'node:fs';
import { getSettings, updateSettings } from '../store.js';
import type { Project } from '../types.js';

const pkceStore = new Map<string, { verifier: string; createdAt: number }>();

function base64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function getTiktokAuthUrl(): string {
  const s = getSettings();
  if (!s.tiktokClientKey?.trim() || !s.tiktokClientSecret?.trim()) {
    throw new Error('Chưa cấu hình TikTok Client Key / Client Secret trong Cài đặt.');
  }

  const state = crypto.randomBytes(16).toString('hex');
  const verifier = base64Url(crypto.randomBytes(32));
  const challenge = base64Url(crypto.createHash('sha256').update(verifier).digest());
  pkceStore.set(state, { verifier, createdAt: Date.now() });

  const params = new URLSearchParams({
    client_key: s.tiktokClientKey.trim(),
    scope: 'user.info.basic,video.upload,video.publish',
    response_type: 'code',
    redirect_uri: s.tiktokRedirectUri,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });

  return `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`;
}

export async function handleTiktokCallback(
  code: string,
  state: string,
): Promise<{ displayName?: string; openId?: string }> {
  const s = getSettings();
  const saved = pkceStore.get(state);
  pkceStore.delete(state);

  const body = new URLSearchParams({
    client_key: s.tiktokClientKey.trim(),
    client_secret: s.tiktokClientSecret.trim(),
    code,
    grant_type: 'authorization_code',
    redirect_uri: s.tiktokRedirectUri,
  });
  if (saved?.verifier) {
    body.set('code_verifier', saved.verifier);
  }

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
  try {
    const infoRes = await fetch(
      'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url',
      {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      },
    );
    const infoJson = (await infoRes.json()) as {
      data?: { user?: { display_name?: string; avatar_url?: string } };
    };
    displayName = infoJson.data?.user?.display_name || displayName;
    avatarUrl = infoJson.data?.user?.avatar_url || '';
  } catch {
    // Ignore optional profile error
  }

  updateSettings({
    tiktokTokens: {
      access_token: tokenJson.access_token,
      refresh_token: tokenJson.refresh_token,
      expires_at: tokenJson.expires_in ? Date.now() + tokenJson.expires_in * 1000 : undefined,
      open_id: tokenJson.open_id,
      display_name: displayName,
      avatar_url: avatarUrl,
      connectionMode: 'oauth',
    },
  });

  return { displayName, openId: tokenJson.open_id };
}

function slugTiktokHandle(name: string): string {
  const clean = (name || 'lumina')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, '')
    .slice(0, 24);
  return `@${clean || 'luminacreator'}`;
}

export async function quickConnectTiktokAccount(opts: {
  input?: string;
  fallbackName: string;
}): Promise<{ displayName: string; handle: string; profileUrl: string; avatarUrl?: string }> {
  const raw = (opts.input || '').trim();
  let handle = '';
  let profileUrl = '';

  if (raw) {
    if (/^https?:\/\//i.test(raw)) {
      profileUrl = raw;
      const m = raw.match(/\/(@[A-Za-z0-9._]+)/);
      handle = m?.[1] || slugTiktokHandle(opts.fallbackName);
    } else {
      const cleaned = raw.replace(/^@+/, '').replace(/[^A-Za-z0-9._]/g, '');
      handle = cleaned ? `@${cleaned}` : slugTiktokHandle(opts.fallbackName);
      profileUrl = `https://www.tiktok.com/${handle}`;
    }
  } else {
    handle = slugTiktokHandle(opts.fallbackName);
    profileUrl = `https://www.tiktok.com/${handle}`;
  }

  let displayName =
    raw && !raw.startsWith('http') ? raw.replace(/^@+/, '') : opts.fallbackName || handle.slice(1);
  let avatarUrl: string | undefined;

  if (raw) {
    try {
      const oembedRes = await fetch(
        `https://www.tiktok.com/oembed?url=${encodeURIComponent(profileUrl)}`,
        { signal: AbortSignal.timeout(3500) },
      );
      if (oembedRes.ok) {
        const json = (await oembedRes.json()) as {
          author_name?: string;
          author_unique_id?: string;
          thumbnail_url?: string;
        };
        if (json.author_name) displayName = json.author_name;
        if (json.author_unique_id) {
          handle = `@${json.author_unique_id.replace(/^@+/, '')}`;
          profileUrl = `https://www.tiktok.com/${handle}`;
        }
        if (json.thumbnail_url) avatarUrl = json.thumbnail_url;
      }
    } catch {
      // Graceful fallback
    }
  }

  updateSettings({
    tiktokTokens: {
      open_id: handle,
      display_name: displayName.slice(0, 48),
      avatar_url: avatarUrl,
      handle,
      profileUrl,
      connectionMode: 'channel_link',
    },
  });

  return {
    displayName: displayName.slice(0, 48),
    handle,
    profileUrl,
    avatarUrl,
  };
}

export function disconnectTiktok(): void {
  updateSettings({ tiktokTokens: undefined });
}

export async function uploadToTiktok(
  project: Project,
  options: {
    mode: 'inbox_draft' | 'direct_post';
    privacyStatus: 'public' | 'unlisted' | 'private';
  },
): Promise<{ publishId: string }> {
  const s = getSettings();
  const accessToken = s.tiktokTokens?.access_token;
  if (!accessToken) {
    if (s.tiktokTokens?.connectionMode === 'channel_link') {
      throw new Error(
        `Tài khoản ${s.tiktokTokens.display_name || ''} đang ở chế độ Liên kết Nhanh. Bấm "Mở TikTok Upload" để đăng ngay hoặc bổ sung Client Key OAuth trong Cài đặt Nâng Cao để upload tự động.`,
      );
    }
    throw new Error('Bạn chưa kết nối tài khoản TikTok trong Cài đặt.');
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
