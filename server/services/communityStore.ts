import fs from 'node:fs';
import path from 'node:path';
import { v4 as uuid } from 'uuid';
import type {
  AttachedProjectCard,
  CommunityComment,
  CommunityMessage,
  CommunityPost,
  CommunityPostTopic,
  CommunityProfile,
  CommunityTopic,
  ReactionType,
} from '../communityTypes.js';
import { dbExecute, dbQuery, dbQueryOne } from '../db/database.js';
import { DATA_DIR } from '../store.js';

export const COMMUNITY_MEDIA_DIR = path.join(DATA_DIR, 'community');

const MAX_POSTS = 200;
const MAX_MESSAGES_PER_CHANNEL = 150;
const REACTION_KEYS: ReactionType[] = ['like', 'love', 'fire', 'haha', 'insightful'];
const FEED_CACHE_TTL_MS = 3000;

let feedCache: { expiresAt: number; posts: CommunityPost[] } | null = null;
let feedInflight: Promise<CommunityPost[]> | null = null;

export function invalidateCommunityFeedCache(): void {
  feedCache = null;
  feedInflight = null;
}

export function ensureCommunityDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(COMMUNITY_MEDIA_DIR, { recursive: true });
}

function emptyReactions(): Record<ReactionType, string[]> {
  return { like: [], love: [], fire: [], haha: [], insightful: [] };
}

interface PostRow {
  id: string;
  author_id: string;
  author_name: string;
  author_avatar: string;
  author_color: string;
  author_avatar_url: string | null;
  author_role: string;
  topic: CommunityPostTopic;
  content: string;
  formula_tip: string | null;
  media_url: string | null;
  media_type: 'image' | 'video' | null;
  attached_project_json: string | null;
  is_pinned: number | boolean;
  created_at: string;
  updated_at: string;
}

interface CommentRow {
  id: string;
  post_id: string;
  parent_id: string | null;
  author_id: string;
  author_name: string;
  author_avatar: string;
  author_color: string;
  author_avatar_url: string | null;
  author_role: string;
  content: string;
  created_at: string;
}

interface ProfileRow {
  user_id: string;
  display_name: string;
  avatar_emoji: string;
  avatar_color: string;
  avatar_url: string | null;
  role: string;
  bio: string;
  is_bot: number | boolean;
  last_seen_at: string;
  created_at: string;
}

function placeholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}

async function hydratePosts(rows: PostRow[]): Promise<CommunityPost[]> {
  if (rows.length === 0) return [];
  const postIds = rows.map((r) => r.id);
  const ph = placeholders(postIds.length);

  const [reactionRows, bookmarkRows, commentRows] = await Promise.all([
    dbQuery<{ post_id: string; user_id: string; reaction: ReactionType }>(
      `SELECT post_id, user_id, reaction FROM community_post_reactions WHERE post_id IN (${ph})`,
      postIds,
    ),
    dbQuery<{ post_id: string; user_id: string }>(
      `SELECT post_id, user_id FROM community_post_bookmarks WHERE post_id IN (${ph})`,
      postIds,
    ),
    dbQuery<CommentRow>(
      `SELECT id, post_id, parent_id, author_id, author_name, author_avatar, author_color, author_avatar_url, author_role, content, created_at
       FROM community_comments WHERE post_id IN (${ph}) ORDER BY created_at ASC`,
      postIds,
    ),
  ]);

  const commentIds = commentRows.map((c) => c.id);
  const commentLikeRows =
    commentIds.length > 0
      ? await dbQuery<{ comment_id: string; user_id: string }>(
          `SELECT comment_id, user_id FROM community_comment_likes WHERE comment_id IN (${placeholders(commentIds.length)})`,
          commentIds,
        )
      : [];

  const likesByComment = new Map<string, string[]>();
  for (const row of commentLikeRows) {
    const arr = likesByComment.get(row.comment_id) || [];
    arr.push(row.user_id);
    likesByComment.set(row.comment_id, arr);
  }

  const reactionsByPost = new Map<string, Record<ReactionType, string[]>>();
  for (const row of reactionRows) {
    if (!REACTION_KEYS.includes(row.reaction)) continue;
    const map = reactionsByPost.get(row.post_id) || emptyReactions();
    map[row.reaction].push(row.user_id);
    reactionsByPost.set(row.post_id, map);
  }

  const bookmarksByPost = new Map<string, string[]>();
  for (const row of bookmarkRows) {
    const arr = bookmarksByPost.get(row.post_id) || [];
    arr.push(row.user_id);
    bookmarksByPost.set(row.post_id, arr);
  }

  const commentsByPost = new Map<string, CommunityComment[]>();
  for (const c of commentRows) {
    const arr = commentsByPost.get(c.post_id) || [];
    arr.push({
      id: c.id,
      postId: c.post_id,
      parentId: c.parent_id || undefined,
      authorId: c.author_id,
      authorName: c.author_name,
      authorAvatar: c.author_avatar,
      authorColor: c.author_color,
      authorAvatarUrl: c.author_avatar_url || undefined,
      authorRole: c.author_role,
      content: c.content,
      likes: likesByComment.get(c.id) || [],
      createdAt: c.created_at,
    });
    commentsByPost.set(c.post_id, arr);
  }

  return rows.map((r) => {
    let attachedProject: AttachedProjectCard | undefined;
    if (r.attached_project_json) {
      try {
        attachedProject = JSON.parse(r.attached_project_json) as AttachedProjectCard;
      } catch {
        attachedProject = undefined;
      }
    }
    return {
      id: r.id,
      authorId: r.author_id,
      authorName: r.author_name,
      authorAvatar: r.author_avatar,
      authorColor: r.author_color,
      authorAvatarUrl: r.author_avatar_url || undefined,
      authorRole: r.author_role,
      topic: r.topic,
      content: r.content,
      formulaTip: r.formula_tip || undefined,
      mediaUrl: r.media_url || undefined,
      mediaType: r.media_type || undefined,
      attachedProject,
      reactions: reactionsByPost.get(r.id) || emptyReactions(),
      comments: commentsByPost.get(r.id) || [],
      bookmarks: bookmarksByPost.get(r.id) || [],
      isPinned: Boolean(Number(r.is_pinned)),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });
}

export async function upsertCommunityProfile(
  profile: CommunityProfile & { isBot?: boolean },
): Promise<CommunityProfile> {
  const now = new Date().toISOString();
  const clean: CommunityProfile = {
    userId: profile.userId,
    displayName: (profile.displayName || 'Creator Mới').trim().slice(0, 48),
    avatarEmoji: (profile.avatarEmoji || '🎬').slice(0, 8),
    avatarColor: profile.avatarColor || '#0071E3',
    avatarUrl: profile.avatarUrl || undefined,
    role: (profile.role || 'Creator Studio').trim().slice(0, 48),
    bio: (profile.bio || '').trim().slice(0, 220),
    isBot: Boolean(profile.isBot),
    lastSeenAt: now,
    createdAt: profile.createdAt || now,
  };

  await dbExecute(
    `INSERT INTO community_profiles (
       user_id, display_name, avatar_emoji, avatar_color, avatar_url, role, bio, is_bot, last_seen_at, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET
       display_name = excluded.display_name,
       avatar_emoji = excluded.avatar_emoji,
       avatar_color = excluded.avatar_color,
       avatar_url = excluded.avatar_url,
       role = excluded.role,
       bio = excluded.bio,
       is_bot = CASE WHEN community_profiles.is_bot = 1 THEN 1 ELSE excluded.is_bot END,
       last_seen_at = excluded.last_seen_at`,
    [
      clean.userId,
      clean.displayName,
      clean.avatarEmoji,
      clean.avatarColor,
      clean.avatarUrl || null,
      clean.role,
      clean.bio,
      clean.isBot ? 1 : 0,
      clean.lastSeenAt,
      clean.createdAt,
    ],
  );
  return clean;
}

export async function listCommunityProfiles(limit = 50): Promise<CommunityProfile[]> {
  const rows = await dbQuery<ProfileRow>(
    'SELECT * FROM community_profiles ORDER BY last_seen_at DESC LIMIT ?',
    [limit],
  );
  return rows.map((r) => ({
    userId: r.user_id,
    displayName: r.display_name,
    avatarEmoji: r.avatar_emoji,
    avatarColor: r.avatar_color,
    avatarUrl: r.avatar_url || undefined,
    role: r.role,
    bio: r.bio,
    isBot: Boolean(Number(r.is_bot)),
    lastSeenAt: r.last_seen_at,
    createdAt: r.created_at,
  }));
}

export async function listCommunityPosts(filters?: {
  topic?: CommunityTopic;
  q?: string;
}): Promise<CommunityPost[]> {
  const isUnfiltered = (!filters?.topic || filters.topic === 'all') && !filters?.q?.trim();
  const now = Date.now();
  if (isUnfiltered && feedCache && now < feedCache.expiresAt) {
    return feedCache.posts;
  }
  if (isUnfiltered && feedInflight) {
    return feedInflight;
  }

  const runQuery = async () => {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters?.topic && filters.topic !== 'all') {
      conditions.push('topic = ?');
      params.push(filters.topic);
    }
    if (filters?.q?.trim()) {
      const like = `%${filters.q.trim().toLowerCase()}%`;
      conditions.push(
        `(LOWER(content) LIKE ? OR LOWER(COALESCE(formula_tip, '')) LIKE ? OR LOWER(author_name) LIKE ? OR LOWER(COALESCE(attached_project_json, '')) LIKE ?)`,
      );
      params.push(like, like, like, like);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await dbQuery<PostRow>(
      `SELECT * FROM community_posts ${whereSql} ORDER BY is_pinned DESC, created_at DESC LIMIT ?`,
      [...params, MAX_POSTS],
    );
    const hydrated = await hydratePosts(rows);
    if (isUnfiltered) {
      feedCache = { expiresAt: Date.now() + FEED_CACHE_TTL_MS, posts: hydrated };
    }
    return hydrated;
  };

  if (!isUnfiltered) {
    return runQuery();
  }
  feedInflight = runQuery().finally(() => {
    feedInflight = null;
  });
  return feedInflight;
}

export async function getCommunityPost(postId: string): Promise<CommunityPost | undefined> {
  const row = await dbQueryOne<PostRow>('SELECT * FROM community_posts WHERE id = ?', [postId]);
  if (!row) return undefined;
  const posts = await hydratePosts([row]);
  return posts[0];
}

export async function createCommunityPost(input: {
  id?: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  authorColor: string;
  authorAvatarUrl?: string;
  authorRole: string;
  topic: CommunityPostTopic;
  content: string;
  formulaTip?: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  attachedProject?: AttachedProjectCard;
  isPinned?: boolean;
  createdAt?: string;
}): Promise<CommunityPost> {
  const id = input.id || uuid();
  const createdAt = input.createdAt || new Date().toISOString();
  const updatedAt = createdAt;
  const cleanContent = input.content.trim().slice(0, 5000);

  await dbExecute(
    `INSERT INTO community_posts (
       id, author_id, author_name, author_avatar, author_color, author_avatar_url,
       author_role, topic, content, formula_tip, media_url, media_type,
       attached_project_json, is_pinned, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.authorId,
      input.authorName.trim().slice(0, 48),
      input.authorAvatar.slice(0, 8),
      input.authorColor || '#0071E3',
      input.authorAvatarUrl || null,
      input.authorRole.trim().slice(0, 48),
      input.topic,
      cleanContent,
      input.formulaTip?.trim().slice(0, 500) || null,
      input.mediaUrl || null,
      input.mediaType || null,
      input.attachedProject ? JSON.stringify(input.attachedProject) : null,
      input.isPinned ? 1 : 0,
      createdAt,
      updatedAt,
    ],
  );

  invalidateCommunityFeedCache();
  return (await getCommunityPost(id))!;
}

export async function deleteCommunityPost(
  postId: string,
  requesterUserId: string,
  allowAdmin = false,
): Promise<{ deleted: boolean; reason?: 'not_found' | 'forbidden' }> {
  const target = await dbQueryOne<{ id: string; author_id: string }>(
    'SELECT id, author_id FROM community_posts WHERE id = ?',
    [postId],
  );
  if (!target) return { deleted: false, reason: 'not_found' };
  if (!allowAdmin && target.author_id !== requesterUserId) {
    return { deleted: false, reason: 'forbidden' };
  }
  await dbExecute('DELETE FROM community_posts WHERE id = ?', [postId]);
  invalidateCommunityFeedCache();
  return { deleted: true };
}

export async function togglePostReaction(
  postId: string,
  userId: string,
  reaction: ReactionType,
): Promise<CommunityPost | null> {
  if (!REACTION_KEYS.includes(reaction)) return null;
  const exists = await dbQueryOne<{ id: string }>('SELECT id FROM community_posts WHERE id = ?', [
    postId,
  ]);
  if (!exists) return null;

  const existing = await dbQueryOne<{ reaction: ReactionType }>(
    'SELECT reaction FROM community_post_reactions WHERE post_id = ? AND user_id = ?',
    [postId, userId],
  );
  if (existing && existing.reaction === reaction) {
    await dbExecute('DELETE FROM community_post_reactions WHERE post_id = ? AND user_id = ?', [
      postId,
      userId,
    ]);
  } else {
    const now = new Date().toISOString();
    await dbExecute(
      `INSERT INTO community_post_reactions (post_id, user_id, reaction, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (post_id, user_id) DO UPDATE SET reaction = excluded.reaction, created_at = excluded.created_at`,
      [postId, userId, reaction, now],
    );
  }
  await dbExecute('UPDATE community_posts SET updated_at = ? WHERE id = ?', [
    new Date().toISOString(),
    postId,
  ]);
  invalidateCommunityFeedCache();
  return (await getCommunityPost(postId)) || null;
}

export async function setPostReaction(
  postId: string,
  userId: string,
  reaction: ReactionType,
): Promise<CommunityPost | null> {
  if (!REACTION_KEYS.includes(reaction)) return null;
  const exists = await dbQueryOne<{ id: string }>('SELECT id FROM community_posts WHERE id = ?', [
    postId,
  ]);
  if (!exists) return null;
  const now = new Date().toISOString();
  await dbExecute(
    `INSERT INTO community_post_reactions (post_id, user_id, reaction, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (post_id, user_id) DO UPDATE SET reaction = excluded.reaction, created_at = excluded.created_at`,
    [postId, userId, reaction, now],
  );
  await dbExecute('UPDATE community_posts SET updated_at = ? WHERE id = ?', [now, postId]);
  invalidateCommunityFeedCache();
  return (await getCommunityPost(postId)) || null;
}

export async function togglePostBookmark(
  postId: string,
  userId: string,
): Promise<CommunityPost | null> {
  const exists = await dbQueryOne<{ id: string }>('SELECT id FROM community_posts WHERE id = ?', [
    postId,
  ]);
  if (!exists) return null;

  const existing = await dbQueryOne<{ user_id: string }>(
    'SELECT user_id FROM community_post_bookmarks WHERE post_id = ? AND user_id = ?',
    [postId, userId],
  );
  if (existing) {
    await dbExecute('DELETE FROM community_post_bookmarks WHERE post_id = ? AND user_id = ?', [
      postId,
      userId,
    ]);
  } else {
    await dbExecute(
      'INSERT INTO community_post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?) ON CONFLICT (post_id, user_id) DO NOTHING',
      [postId, userId, new Date().toISOString()],
    );
  }
  await dbExecute('UPDATE community_posts SET updated_at = ? WHERE id = ?', [
    new Date().toISOString(),
    postId,
  ]);
  invalidateCommunityFeedCache();
  return (await getCommunityPost(postId)) || null;
}

export async function addPostComment(
  postId: string,
  input: {
    id?: string;
    parentId?: string;
    authorId: string;
    authorName: string;
    authorAvatar: string;
    authorColor: string;
    authorAvatarUrl?: string;
    authorRole: string;
    content: string;
    createdAt?: string;
  },
): Promise<CommunityPost | null> {
  const exists = await dbQueryOne<{ id: string }>('SELECT id FROM community_posts WHERE id = ?', [
    postId,
  ]);
  if (!exists) return null;

  const now = input.createdAt || new Date().toISOString();
  await dbExecute(
    `INSERT INTO community_comments (
       id, post_id, parent_id, author_id, author_name, author_avatar,
       author_color, author_avatar_url, author_role, content, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id || uuid(),
      postId,
      input.parentId || null,
      input.authorId,
      input.authorName.trim().slice(0, 48),
      input.authorAvatar.slice(0, 8),
      input.authorColor || '#0071E3',
      input.authorAvatarUrl || null,
      input.authorRole.trim().slice(0, 48),
      input.content.trim().slice(0, 1500),
      now,
    ],
  );
  await dbExecute('UPDATE community_posts SET updated_at = ? WHERE id = ?', [
    new Date().toISOString(),
    postId,
  ]);
  invalidateCommunityFeedCache();
  return (await getCommunityPost(postId)) || null;
}

export async function toggleCommentLike(
  postId: string,
  commentId: string,
  userId: string,
): Promise<CommunityPost | null> {
  const comment = await dbQueryOne<{ id: string }>(
    'SELECT id FROM community_comments WHERE id = ? AND post_id = ?',
    [commentId, postId],
  );
  if (!comment) return null;

  const existing = await dbQueryOne<{ user_id: string }>(
    'SELECT user_id FROM community_comment_likes WHERE comment_id = ? AND user_id = ?',
    [commentId, userId],
  );
  if (existing) {
    await dbExecute(
      'DELETE FROM community_comment_likes WHERE comment_id = ? AND user_id = ?',
      [commentId, userId],
    );
  } else {
    await dbExecute(
      'INSERT INTO community_comment_likes (comment_id, user_id, created_at) VALUES (?, ?, ?) ON CONFLICT (comment_id, user_id) DO NOTHING',
      [commentId, userId, new Date().toISOString()],
    );
  }
  await dbExecute('UPDATE community_posts SET updated_at = ? WHERE id = ?', [
    new Date().toISOString(),
    postId,
  ]);
  invalidateCommunityFeedCache();
  return (await getCommunityPost(postId)) || null;
}

export async function listChannelMessages(channelId: string): Promise<CommunityMessage[]> {
  const rows = await dbQuery<{
    id: string;
    channel_id: string;
    sender_id: string;
    sender_name: string;
    sender_avatar: string;
    sender_color: string;
    content: string;
    media_url: string | null;
    media_type: 'image' | 'video' | 'audio' | null;
    media_name: string | null;
    created_at: string;
  }>(
    `SELECT * FROM (
       SELECT * FROM community_messages WHERE channel_id = ? ORDER BY created_at DESC LIMIT ?
     ) sub ORDER BY created_at ASC`,
    [channelId, MAX_MESSAGES_PER_CHANNEL],
  );
  return rows.map((r) => ({
    id: r.id,
    channelId: r.channel_id,
    senderId: r.sender_id,
    senderName: r.sender_name,
    senderAvatar: r.sender_avatar,
    senderColor: r.sender_color,
    content: r.content,
    mediaUrl: r.media_url || undefined,
    mediaType: r.media_type || undefined,
    mediaName: r.media_name || undefined,
    createdAt: r.created_at,
  }));
}

export async function appendChannelMessage(input: {
  id?: string;
  channelId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  senderColor: string;
  content: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio';
  mediaName?: string;
  createdAt?: string;
}): Promise<CommunityMessage> {
  const safeMediaType =
    input.mediaType === 'audio' || input.mediaType === 'video' || input.mediaType === 'image'
      ? input.mediaType
      : undefined;
  const safeMediaUrl =
    input.mediaUrl && (/^\/(media|showcase)\//.test(input.mediaUrl) || /^https?:\/\//.test(input.mediaUrl))
      ? input.mediaUrl.slice(0, 500)
      : undefined;

  const msg: CommunityMessage = {
    id: input.id || uuid(),
    channelId: input.channelId,
    senderId: input.senderId,
    senderName: input.senderName.trim().slice(0, 48),
    senderAvatar: input.senderAvatar.slice(0, 8),
    senderColor: input.senderColor || '#0071E3',
    content: input.content.trim().slice(0, 2000),
    mediaUrl: safeMediaUrl,
    mediaType: safeMediaUrl ? safeMediaType : undefined,
    mediaName: safeMediaUrl && input.mediaName ? input.mediaName.trim().slice(0, 120) : undefined,
    createdAt: input.createdAt || new Date().toISOString(),
  };

  await dbExecute(
    `INSERT INTO community_messages (
       id, channel_id, sender_id, sender_name, sender_avatar, sender_color, content, media_url, media_type, media_name, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      msg.id,
      msg.channelId,
      msg.senderId,
      msg.senderName,
      msg.senderAvatar,
      msg.senderColor,
      msg.content,
      msg.mediaUrl || null,
      msg.mediaType || null,
      msg.mediaName || null,
      msg.createdAt,
    ],
  );
  return msg;
}

async function ensureShowcaseVideosOnSeedPosts(): Promise<void> {
  const now = new Date();
  const iso = (minsAgo: number) => new Date(now.getTime() - minsAgo * 60_000).toISOString();

  // Attach playable Showcase video to seed-post-editing if it doesn't have an attached project yet
  const editingRow = await dbQueryOne<{ attached_project_json: string | null }>(
    'SELECT attached_project_json FROM community_posts WHERE id = ?',
    ['seed-post-editing'],
  );
  if (editingRow && !editingRow.attached_project_json) {
    const projectCard: AttachedProjectCard = {
      projectId: 'showcase-reel-916',
      title: 'Clip 9:16 Dựng Studio • Viral Bold + Ducking -14 LUFS',
      finalRenderUrl: '/showcase/reel-vertical.mp4',
      complianceScore: 96,
      outputLanguage: 'vi-VN',
      niche: 'tech',
      tone: 'witty',
      targetFormat: '9:16',
      subtitlePreset: 'viral_bold',
      hookSample: '3 mẹo cắt nhịp 5 giây giữ chân 80% người xem ngay từ khung hình đầu!',
    };
    await dbExecute(
      'UPDATE community_posts SET attached_project_json = ? WHERE id = ?',
      [JSON.stringify(projectCard), 'seed-post-editing'],
    );
    invalidateCommunityFeedCache();
  }

  // Ensure a dedicated Studio Edited Video showcase post exists for everyone to watch immediately
  const existingVideoPost = await dbQueryOne<{ id: string }>(
    'SELECT id FROM community_posts WHERE id = ?',
    ['seed-post-video-showcase'],
  );
  if (!existingVideoPost) {
    const cinemaCard: AttachedProjectCard = {
      projectId: 'showcase-cinema-169',
      title: 'Thành Quả 16:9 Cinema Review • AI Lumina Voice',
      finalRenderUrl: '/showcase/studio-cinema.mp4',
      complianceScore: 98,
      outputLanguage: 'vi-VN',
      niche: 'gadget',
      tone: 'cinematic',
      targetFormat: '16:9',
      subtitlePreset: 'apple_glass',
      hookSample: 'Xem trọn bản thành phẩm vừa xuất trên Lumina Studio kèm cấu hình gốc YPP 98/100.',
    };
    await createCommunityPost({
      id: 'seed-post-video-showcase',
      authorId: 'seed-hoang-nam',
      authorName: 'Hoàng Nam Shorts',
      authorAvatar: '⚡',
      authorColor: '#5856D6',
      authorRole: 'Triệu View TikTok',
      topic: 'showcase',
      content:
        'Demo video 16:9 mình vừa edit trực tiếp trên Lumina Studio xong: màu mượt, giọng AI ấm dày kết hợp nhạc nền tự giảm âm lượng khi đọc. Anh em bấm Play xem ngay bên dưới hoặc nhấn "Áp Vào Studio" để lấy nguyên cấu hình nhé!',
      formulaTip:
        '16:9 Cinema • CRF 20 • AI Lumina Sulafat • BGM Apple Minimal -14 LUFS • Editorial Frame',
      attachedProject: cinemaCard,
      createdAt: iso(42),
    });
    await setPostReaction('seed-post-video-showcase', 'seed-minh-anh', 'fire');
    await setPostReaction('seed-post-video-showcase', 'seed-linh-chi', 'love');
  }
}

export async function seedInitialCommunityIfEmpty(): Promise<void> {
  const existingCount = await dbQueryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM community_posts',
  );
  if (Number(existingCount?.cnt ?? 0) > 0) {
    await ensureShowcaseVideosOnSeedPosts();
    return;
  }

  const now = Date.now();
  const iso = (minsAgo: number) => new Date(now - minsAgo * 60_000).toISOString();

  await createCommunityPost({
    id: 'seed-post-ypp',
    authorId: 'seed-minh-anh',
    authorName: 'Minh Anh Review',
    authorAvatar: '🦊',
    authorColor: '#0071E3',
    authorRole: 'YPP Coach • 280K Sub',
    topic: 'ypp',
    isPinned: true,
    content:
      'Checklist 4 bước giúp 100% video review nguồn Trung/Mỹ vượt kiểm duyệt YPP (>= 90 điểm) và tránh gậy Reused Content:\n\n' +
      '1) Luôn bật Khung Editorial + Huy hiệu phân tích độc lập để biến đổi khung hình rõ rệt.\n' +
      '2) Cắt nhịp cảnh <= 5.5s, đảo góc nhẹ và viết kịch bản mang góc nhìn phản biện riêng chứ không dịch word-by-word.\n' +
      '3) Tắt audio gốc (0%), lồng giọng đọc chiếm sóng >50% thời lượng + nhạc nền bản quyền tự tạo.\n' +
      '4) Bật công bố nội dung tổng hợp (Synthetic Media) trong Bước 5 trước khi xuất bản.',
    formulaTip:
      'Công thức YPP 95+: Cap 5.2s/cảnh + Editorial Frame + Tắt 100% âm gốc + Voiceover dày -14 LUFS + Phụ đề Viral Bold.',
    createdAt: iso(180),
  });

  await setPostReaction('seed-post-ypp', 'seed-hoang-nam', 'fire');
  await setPostReaction('seed-post-ypp', 'seed-linh-chi', 'insightful');
  await addPostComment('seed-post-ypp', {
    id: 'seed-c1',
    authorId: 'seed-hoang-nam',
    authorName: 'Hoàng Nam Shorts',
    authorAvatar: '⚡',
    authorColor: '#5856D6',
    authorRole: 'Triệu View TikTok',
    content:
      'Chuẩn bài luôn! Thêm mẹo nhỏ là chỉnh tốc độ đọc +4% để câu hook gãy gọn, điểm giữ chân tăng thấy rõ.',
    createdAt: iso(18),
  });

  await createCommunityPost({
    id: 'seed-post-script',
    authorId: 'seed-hoang-nam',
    authorName: 'Hoàng Nam Shorts',
    authorAvatar: '⚡',
    authorColor: '#5856D6',
    authorRole: 'Triệu View TikTok',
    topic: 'script',
    content:
      'Chia sẻ 3 mẫu Hook 3 giây đầu mình test tuần qua cho ngách Gadget & Gia dụng đạt tỷ lệ ở lại >76%:\n' +
      '• "Đừng mua món này nếu bạn chưa thấy cái bẫy ở giây thứ 8..."\n' +
      '• "Tại sao cả triệu người tranh cãi món đồ 99k này suốt tuần qua?"\n' +
      '• "Nhìn thì vô tri nhưng khi bật công tắc lên ai cũng phải ngỡ ngàng!"\n\n' +
      'Anh em copy công thức hoặc bấm Áp góc viết ngay trong Bước 2 Kịch Bản nhé!',
    formulaTip:
      'Cấu trúc 15s Viral: [Hook gây tò mò 2.5s] -> [Cú twist công dụng 5s] -> [So sánh thật 4.5s] -> [CTA mở 3s].',
    createdAt: iso(120),
  });
  await setPostReaction('seed-post-script', 'seed-minh-anh', 'fire');

  await createCommunityPost({
    id: 'seed-post-editing',
    authorId: 'seed-linh-chi',
    authorName: 'Linh Chi Audio',
    authorAvatar: '🎙️',
    authorColor: '#10B981',
    authorRole: 'Sound & Subtitle Pro',
    topic: 'editing',
    content:
      'Nhiều bạn dựng video 9:16 hay bị chữ phụ đề đè lên nút Like/Comment bên phải TikTok hoặc thanh mô tả phía dưới. Mẹo đơn giản là chọn preset "Viral Bold" kèm margin dưới vừa phải (~14-18%) và giữ mỗi dòng <= 7 chữ để mắt đọc lướt siêu mượt.',
    formulaTip:
      'Chuẩn phối âm Studio: Giọng 100% | BGM 14% (Tech Pulse / Apple Minimal) | Auto-Ducking Ratio 4x | Loudnorm -14 LUFS.',
    createdAt: iso(75),
  });

  await ensureShowcaseVideosOnSeedPosts();

  const existingMsgs = await dbQueryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM community_messages',
  );
  if (Number(existingMsgs?.cnt ?? 0) === 0) {
    await appendChannelMessage({
      id: 'seed-msg-1',
      channelId: 'room:general',
      senderId: 'seed-minh-anh',
      senderName: 'Minh Anh Review',
      senderAvatar: '🦊',
      senderColor: '#0071E3',
      content:
        'Chào mừng anh em đến với Lumina Connect! Mọi người thoải mái trao đổi công thức Hook, gọi nhau review chéo kịch bản hoặc bật Livestream chia sẻ màn hình nhé.',
      createdAt: iso(50),
    });
    await appendChannelMessage({
      id: 'seed-msg-2',
      channelId: 'room:general',
      senderId: 'seed-hoang-nam',
      senderName: 'Hoàng Nam Shorts',
      senderAvatar: '⚡',
      senderColor: '#5856D6',
      content:
        'Ai đang test kịch bản 15s cần góp ý cứ thả vào Bảng Tin hoặc mở Phòng Thảo Luận Nhóm anh em vào nghe chung cho xôm!',
      createdAt: iso(14),
    });
  }
}
