import { dbExecute, dbQuery, dbQueryOne } from '../db/database.js';

export type SocialPlatform = 'youtube' | 'tiktok';

export interface YoutubeOAuthTokens {
  access_token?: string;
  refresh_token?: string;
  expiry_date?: number;
  channelTitle?: string;
  channelId?: string;
  channelUrl?: string;
  channelAvatar?: string;
  connectionMode: 'oauth';
}

export interface TiktokOAuthTokens {
  access_token?: string;
  refresh_token?: string;
  expires_at?: number;
  open_id?: string;
  display_name?: string;
  avatar_url?: string;
  profileUrl?: string;
  connectionMode: 'oauth';
}

interface SocialAccountRow {
  user_id: string;
  platform: SocialPlatform;
  tokens_json: string;
  account_title: string;
  account_id: string;
  account_url: string;
  avatar_url: string;
  updated_at: string;
}

export async function getUserSocialTokens<
  T = YoutubeOAuthTokens | TiktokOAuthTokens,
>(userId: string, platform: SocialPlatform): Promise<T | null> {
  if (!userId) return null;
  const row = await dbQueryOne<SocialAccountRow>(
    'SELECT * FROM user_social_accounts WHERE user_id = ? AND platform = ? LIMIT 1',
    [userId, platform],
  );
  if (!row?.tokens_json) return null;
  try {
    return JSON.parse(row.tokens_json) as T;
  } catch {
    return null;
  }
}

export async function upsertUserSocialAccount(params: {
  userId: string;
  platform: SocialPlatform;
  tokens: YoutubeOAuthTokens | TiktokOAuthTokens;
  accountTitle?: string;
  accountId?: string;
  accountUrl?: string;
  avatarUrl?: string;
}): Promise<void> {
  const now = new Date().toISOString();
  await dbExecute(
    `INSERT INTO user_social_accounts (
       user_id, platform, tokens_json, account_title, account_id, account_url, avatar_url, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, platform) DO UPDATE SET
       tokens_json = excluded.tokens_json,
       account_title = excluded.account_title,
       account_id = excluded.account_id,
       account_url = excluded.account_url,
       avatar_url = excluded.avatar_url,
       updated_at = excluded.updated_at`,
    [
      params.userId,
      params.platform,
      JSON.stringify(params.tokens),
      params.accountTitle || '',
      params.accountId || '',
      params.accountUrl || '',
      params.avatarUrl || '',
      now,
    ],
  );
}

export async function deleteUserSocialAccount(
  userId: string,
  platform: SocialPlatform,
): Promise<void> {
  if (!userId) return;
  await dbExecute('DELETE FROM user_social_accounts WHERE user_id = ? AND platform = ?', [
    userId,
    platform,
  ]);
}

export async function getUserSocialSummary(userId: string): Promise<{
  youtubeConnected: boolean;
  youtubeChannel?: {
    channelTitle?: string;
    channelId?: string;
    channelAvatar?: string;
    channelUrl?: string;
    connectionMode: 'oauth';
  };
  tiktokConnected: boolean;
  tiktokAccount?: {
    displayName?: string;
    openId?: string;
    avatarUrl?: string;
    profileUrl?: string;
    connectionMode: 'oauth';
  };
}> {
  if (!userId) {
    return { youtubeConnected: false, tiktokConnected: false };
  }
  const rows = await dbQuery<SocialAccountRow>(
    'SELECT * FROM user_social_accounts WHERE user_id = ?',
    [userId],
  );
  const ytRow = rows.find((r) => r.platform === 'youtube');
  const ttRow = rows.find((r) => r.platform === 'tiktok');

  let youtubeConnected = false;
  let youtubeChannel:
    | {
        channelTitle?: string;
        channelId?: string;
        channelAvatar?: string;
        channelUrl?: string;
        connectionMode: 'oauth';
      }
    | undefined;
  if (ytRow) {
    try {
      const tok = JSON.parse(ytRow.tokens_json) as YoutubeOAuthTokens;
      if (tok.access_token || tok.refresh_token) {
        youtubeConnected = true;
        youtubeChannel = {
          channelTitle: tok.channelTitle || ytRow.account_title,
          channelId: tok.channelId || ytRow.account_id,
          channelAvatar: tok.channelAvatar || ytRow.avatar_url,
          channelUrl: tok.channelUrl || ytRow.account_url,
          connectionMode: 'oauth',
        };
      }
    } catch {
      // ignore corrupted row
    }
  }

  let tiktokConnected = false;
  let tiktokAccount:
    | {
        displayName?: string;
        openId?: string;
        avatarUrl?: string;
        profileUrl?: string;
        connectionMode: 'oauth';
      }
    | undefined;
  if (ttRow) {
    try {
      const tok = JSON.parse(ttRow.tokens_json) as TiktokOAuthTokens;
      if (tok.access_token) {
        tiktokConnected = true;
        tiktokAccount = {
          displayName: tok.display_name || ttRow.account_title,
          openId: tok.open_id || ttRow.account_id,
          avatarUrl: tok.avatar_url || ttRow.avatar_url,
          profileUrl: tok.profileUrl || ttRow.account_url,
          connectionMode: 'oauth',
        };
      }
    } catch {
      // ignore corrupted row
    }
  }

  return {
    youtubeConnected,
    youtubeChannel,
    tiktokConnected,
    tiktokAccount,
  };
}
