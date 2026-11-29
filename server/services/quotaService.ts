import { dbExecute, dbQueryOne } from '../db/database.js';
import type { AuthUser } from './authService.js';

export type UserPlan = 'guest' | 'free' | 'pro' | 'admin';
export type QuotaBucket = 'aiCredits' | 'renders' | 'ttsPreviews' | 'aiPosts';

export interface QuotaBucketUsage {
  used: number;
  limit: number;
  remaining: number;
}

export interface QuotaSnapshot {
  plan: UserPlan;
  planLabel: string;
  dayKey: string;
  resetAtIso: string;
  aiCredits: QuotaBucketUsage;
  renders: QuotaBucketUsage;
  ttsPreviews: QuotaBucketUsage;
  aiPosts: QuotaBucketUsage;
}

const PLAN_LABELS: Record<UserPlan, string> = {
  guest: 'Khách Trải Nghiệm',
  free: 'Thành Viên',
  pro: 'Creator Pro',
  admin: 'Quản Trị Viên',
};

const PLAN_LIMITS: Record<UserPlan, Record<QuotaBucket, number>> = {
  guest: { aiCredits: 8, renders: 2, ttsPreviews: 10, aiPosts: 3 },
  free: { aiCredits: 40, renders: 10, ttsPreviews: 40, aiPosts: 15 },
  pro: { aiCredits: 200, renders: 50, ttsPreviews: 200, aiPosts: 60 },
  admin: { aiCredits: 9999, renders: 999, ttsPreviews: 9999, aiPosts: 999 },
};

const BUCKET_LABELS: Record<QuotaBucket, string> = {
  aiCredits: 'lượt AI Lumina (kịch bản / giọng / tối ưu)',
  renders: 'lượt xuất video Cloud',
  ttsPreviews: 'lượt nghe thử giọng AI Lumina',
  aiPosts: 'lượt soạn bài cộng đồng bằng AI Lumina',
};

interface QuotaRow {
  user_id: string;
  day_key: string;
  ai_credits_used: number;
  renders_used: number;
  tts_previews_used: number;
  ai_posts_used: number;
  updated_at: string;
}

export function getVnDayWindow(): { dayKey: string; resetAtIso: string } {
  const tzOffsetMs = 7 * 3600 * 1000;
  const vnNow = new Date(Date.now() + tzOffsetMs);
  const year = vnNow.getUTCFullYear();
  const month = vnNow.getUTCMonth();
  const day = vnNow.getUTCDate();
  const dayKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const resetUtcMs = Date.UTC(year, month, day + 1) - tzOffsetMs;
  return {
    dayKey,
    resetAtIso: new Date(resetUtcMs).toISOString(),
  };
}

export function resolveUserPlan(user: Pick<AuthUser, 'plan' | 'isGuest' | 'username'>): UserPlan {
  if (user.plan === 'admin' || user.plan === 'pro' || user.plan === 'free' || user.plan === 'guest') {
    return user.plan;
  }
  if (user.isGuest) return 'guest';
  const adminName = (process.env.ADMIN_USERNAME || 'kienlt').trim().toLowerCase();
  if (user.username.toLowerCase() === adminName) return 'admin';
  return 'free';
}

function buildSnapshot(plan: UserPlan, row: QuotaRow | null): QuotaSnapshot {
  const { dayKey, resetAtIso } = getVnDayWindow();
  const limits = PLAN_LIMITS[plan];
  const makeBucket = (usedRaw: number, limit: number): QuotaBucketUsage => {
    const used = Math.max(0, Number(usedRaw) || 0);
    return {
      used,
      limit,
      remaining: Math.max(0, limit - used),
    };
  };
  return {
    plan,
    planLabel: PLAN_LABELS[plan],
    dayKey,
    resetAtIso,
    aiCredits: makeBucket(row?.ai_credits_used ?? 0, limits.aiCredits),
    renders: makeBucket(row?.renders_used ?? 0, limits.renders),
    ttsPreviews: makeBucket(row?.tts_previews_used ?? 0, limits.ttsPreviews),
    aiPosts: makeBucket(row?.ai_posts_used ?? 0, limits.aiPosts),
  };
}

async function getOrCreateQuotaRow(userId: string, dayKey: string): Promise<QuotaRow> {
  const existing = await dbQueryOne<QuotaRow>(
    'SELECT * FROM user_quotas WHERE user_id = ? AND day_key = ?',
    [userId, dayKey],
  );
  if (existing) return existing;

  const now = new Date().toISOString();
  await dbExecute(
    `INSERT INTO user_quotas (
       user_id, day_key, ai_credits_used, renders_used, tts_previews_used, ai_posts_used, updated_at
     ) VALUES (?, ?, 0, 0, 0, 0, ?)
     ON CONFLICT (user_id, day_key) DO NOTHING`,
    [userId, dayKey, now],
  );
  const created = await dbQueryOne<QuotaRow>(
    'SELECT * FROM user_quotas WHERE user_id = ? AND day_key = ?',
    [userId, dayKey],
  );
  return (
    created || {
      user_id: userId,
      day_key: dayKey,
      ai_credits_used: 0,
      renders_used: 0,
      tts_previews_used: 0,
      ai_posts_used: 0,
      updated_at: now,
    }
  );
}

export async function getUserQuotaSnapshot(user: AuthUser): Promise<QuotaSnapshot> {
  const plan = resolveUserPlan(user);
  const { dayKey } = getVnDayWindow();
  const row = await getOrCreateQuotaRow(user.userId, dayKey);
  return buildSnapshot(plan, row);
}

export async function consumeUserQuota(
  user: AuthUser,
  costs: Partial<Record<QuotaBucket, number>>,
): Promise<
  | { ok: true; quota: QuotaSnapshot }
  | { ok: false; quota: QuotaSnapshot; message: string }
> {
  const plan = resolveUserPlan(user);
  const { dayKey } = getVnDayWindow();
  const limits = PLAN_LIMITS[plan];
  const row = await getOrCreateQuotaRow(user.userId, dayKey);

  const curAi = Number(row.ai_credits_used) || 0;
  const curRender = Number(row.renders_used) || 0;
  const curPreview = Number(row.tts_previews_used) || 0;
  const curAiPost = Number(row.ai_posts_used) || 0;

  const addAi = Math.max(0, Math.floor(costs.aiCredits || 0));
  const addRender = Math.max(0, Math.floor(costs.renders || 0));
  const addPreview = Math.max(0, Math.floor(costs.ttsPreviews || 0));
  const addAiPost = Math.max(0, Math.floor(costs.aiPosts || 0));

  const exceededBucket: QuotaBucket | null =
    curAi + addAi > limits.aiCredits
      ? 'aiCredits'
      : curRender + addRender > limits.renders
        ? 'renders'
        : curPreview + addPreview > limits.ttsPreviews
          ? 'ttsPreviews'
          : curAiPost + addAiPost > limits.aiPosts
            ? 'aiPosts'
            : null;

  if (exceededBucket) {
    const snap = buildSnapshot(plan, row);
    const upgradeHint = user.isGuest
      ? ' Hãy đăng ký tài khoản Thành Viên miễn phí để nhận 40 lượt AI Lumina & 10 lượt xuất video mỗi ngày!'
      : ' Hạn mức sẽ tự động làm mới vào 00:00 (GMT+7).';
    return {
      ok: false,
      quota: snap,
      message: `Tài khoản ${PLAN_LABELS[plan]} đã dùng hết hạn mức ${BUCKET_LABELS[exceededBucket]} hôm nay.${upgradeHint}`,
    };
  }

  const now = new Date().toISOString();
  await dbExecute(
    `INSERT INTO user_quotas (
       user_id, day_key, ai_credits_used, renders_used, tts_previews_used, ai_posts_used, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, day_key) DO UPDATE SET
       ai_credits_used = user_quotas.ai_credits_used + ?,
       renders_used = user_quotas.renders_used + ?,
       tts_previews_used = user_quotas.tts_previews_used + ?,
       ai_posts_used = user_quotas.ai_posts_used + ?,
       updated_at = ?`,
    [
      user.userId,
      dayKey,
      addAi,
      addRender,
      addPreview,
      addAiPost,
      now,
      addAi,
      addRender,
      addPreview,
      addAiPost,
      now,
    ],
  );

  const updatedRow = await getOrCreateQuotaRow(user.userId, dayKey);
  return {
    ok: true,
    quota: buildSnapshot(plan, updatedRow),
  };
}
