import fs from 'node:fs';
import path from 'node:path';
import { v4 as uuid } from 'uuid';
import type {
  AttachedProjectCard,
  CommunityComment,
  CommunityDbState,
  CommunityMessage,
  CommunityPost,
  CommunityPostTopic,
  CommunityProfile,
  CommunityTopic,
  ReactionType,
} from '../communityTypes.js';
import { DATA_DIR } from '../store.js';

export const COMMUNITY_MEDIA_DIR = path.join(DATA_DIR, 'community');
export const COMMUNITY_DB_PATH = path.join(DATA_DIR, 'community_db.json');

const MAX_POSTS = 200;
const MAX_MESSAGES_PER_CHANNEL = 150;
const MAX_COMMENTS = 200;
const REACTION_KEYS: ReactionType[] = ['like', 'love', 'fire', 'haha', 'insightful'];

export function ensureCommunityDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(COMMUNITY_MEDIA_DIR, { recursive: true });
}

function emptyReactions(): Record<ReactionType, string[]> {
  return { like: [], love: [], fire: [], haha: [], insightful: [] };
}

function normalizePost(raw: Partial<CommunityPost>): CommunityPost {
  const reactions = emptyReactions();
  if (raw.reactions) {
    for (const k of REACTION_KEYS) {
      if (Array.isArray(raw.reactions[k])) {
        reactions[k] = raw.reactions[k];
      }
    }
  }
  return {
    id: raw.id || uuid(),
    authorId: raw.authorId || 'seed-user',
    authorName: raw.authorName || 'Creator Ẩn Danh',
    authorAvatar: raw.authorAvatar || '🎬',
    authorColor: raw.authorColor || '#0071E3',
    authorAvatarUrl: raw.authorAvatarUrl || undefined,
    authorRole: raw.authorRole || 'Creator Studio',
    topic: raw.topic || 'ypp',
    content: raw.content || '',
    formulaTip: raw.formulaTip,
    mediaUrl: raw.mediaUrl,
    mediaType: raw.mediaType,
    attachedProject: raw.attachedProject,
    reactions,
    comments: Array.isArray(raw.comments) ? raw.comments : [],
    bookmarks: Array.isArray(raw.bookmarks) ? raw.bookmarks : [],
    isPinned: Boolean(raw.isPinned),
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
  };
}

function buildSeedDb(): CommunityDbState {
  const now = Date.now();
  const iso = (minsAgo: number) => new Date(now - minsAgo * 60_000).toISOString();

  const profiles: CommunityProfile[] = [
    {
      userId: 'seed-minh-anh',
      displayName: 'Minh Anh Review',
      avatarEmoji: '🦊',
      avatarColor: '#0071E3',
      role: 'YPP Coach • 280K Sub',
      bio: 'Chuyên phân tích YPP, rework video công nghệ & tối ưu giữ chân người xem 3s đầu.',
      lastSeenAt: iso(4),
      createdAt: iso(1440),
    },
    {
      userId: 'seed-hoang-nam',
      displayName: 'Hoàng Nam Shorts',
      avatarEmoji: '⚡',
      avatarColor: '#5856D6',
      role: 'Triệu View TikTok',
      bio: 'Chia sẻ công thức Hook 3s + AI kịch bản đa quốc gia.',
      lastSeenAt: iso(12),
      createdAt: iso(1200),
    },
    {
      userId: 'seed-linh-chi',
      displayName: 'Linh Chi Audio',
      avatarEmoji: '🎙️',
      avatarColor: '#10B981',
      role: 'Sound & Subtitle Pro',
      bio: 'Chuẩn hóa giọng đọc ấm -14 LUFS, ducking mượt & phụ đề Viral Bold.',
      lastSeenAt: iso(25),
      createdAt: iso(900),
    },
  ];

  const posts: CommunityPost[] = [
    normalizePost({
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
      reactions: {
        like: ['seed-hoang-nam', 'seed-linh-chi'],
        love: ['seed-linh-chi'],
        fire: ['seed-hoang-nam'],
        haha: [],
        insightful: ['seed-hoang-nam', 'seed-linh-chi'],
      },
      comments: [
        {
          id: 'seed-c1',
          postId: 'seed-post-ypp',
          authorId: 'seed-hoang-nam',
          authorName: 'Hoàng Nam Shorts',
          authorAvatar: '⚡',
          authorColor: '#5856D6',
          authorRole: 'Triệu View TikTok',
          content: 'Chuẩn bài luôn! Thêm mẹo nhỏ là chỉnh tốc độ đọc +4% để câu hook gãy gọn, điểm giữ chân tăng thấy rõ.',
          likes: ['seed-minh-anh'],
          createdAt: iso(18),
        },
      ],
      bookmarks: ['seed-linh-chi'],
      createdAt: iso(180),
      updatedAt: iso(18),
    }),
    normalizePost({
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
      formulaTip: 'Cấu trúc 15s Viral: [Hook gây tò mò 2.5s] -> [Cú twist công dụng 5s] -> [So sánh thật 4.5s] -> [CTA mở 3s].',
      reactions: {
        like: ['seed-minh-anh'],
        love: [],
        fire: ['seed-minh-anh', 'seed-linh-chi'],
        haha: [],
        insightful: ['seed-linh-chi'],
      },
      comments: [],
      bookmarks: ['seed-minh-anh'],
      createdAt: iso(120),
      updatedAt: iso(120),
    }),
    normalizePost({
      id: 'seed-post-editing',
      authorId: 'seed-linh-chi',
      authorName: 'Linh Chi Audio',
      authorAvatar: '🎙️',
      authorColor: '#10B981',
      authorRole: 'Sound & Subtitle Pro',
      topic: 'editing',
      content:
        'Nhiều bạn dựng video 9:16 hay bị chữ phụ đề đè lên nút Like/Comment bên phải TikTok hoặc thanh mô tả phía dưới. Mẹo đơn giản là chọn preset "Viral Bold" kèm margin dưới vừa phải (~14-18%) và giữ mỗi dòng <= 7 chữ để mắt đọc lướt siêu mượt.',
      formulaTip: 'Chuẩn phối âm Studio: Giọng 100% | BGM 14% (Tech Pulse / Apple Minimal) | Auto-Ducking Ratio 4x | Loudnorm -14 LUFS.',
      reactions: {
        like: ['seed-hoang-nam'],
        love: ['seed-minh-anh'],
        fire: [],
        haha: [],
        insightful: ['seed-minh-anh'],
      },
      comments: [],
      bookmarks: [],
      createdAt: iso(75),
      updatedAt: iso(75),
    }),
    normalizePost({
      id: 'seed-post-showcase',
      authorId: 'seed-minh-anh',
      authorName: 'Minh Anh Review',
      authorAvatar: '🦊',
      authorColor: '#0071E3',
      authorRole: 'YPP Coach • 280K Sub',
      topic: 'showcase',
      content:
        'Vừa test quy trình Tạo 1-Chạm chạy hoàn toàn trên Server mới update — không tốn pin/CPU máy cá nhân mà dựng xong clip 9:16 có giọng Hoài My + phụ đề Viral Bold + kiểm định YPP 94/100 rất gọn. Mình đính kèm cấu hình mẫu để mọi người tham khảo!',
      attachedProject: {
        projectId: 'seed-demo-showcase',
        title: 'Clip Review Công Nghệ 9:16 (Mẫu Chuẩn Studio)',
        complianceScore: 94,
        outputLanguage: 'vi-VN',
        niche: 'gadget',
        tone: 'witty',
        targetFormat: '9:16',
        subtitlePreset: 'viral_bold',
        hookSample: 'Khoan đã — món phụ kiện nhỏ xíu này đang làm dân công nghệ phát sốt vì một tính năng ẩn!',
      },
      reactions: {
        like: ['seed-hoang-nam', 'seed-linh-chi'],
        love: ['seed-linh-chi'],
        fire: ['seed-hoang-nam'],
        haha: [],
        insightful: [],
      },
      comments: [],
      bookmarks: [],
      createdAt: iso(42),
      updatedAt: iso(42),
    }),
    normalizePost({
      id: 'seed-post-qa',
      authorId: 'seed-hoang-nam',
      authorName: 'Hoàng Nam Shorts',
      authorAvatar: '⚡',
      authorColor: '#5856D6',
      authorRole: 'Triệu View TikTok',
      topic: 'qa',
      content:
        'Hỏi đáp nhanh: Khi dán link Bilibili hoặc Douyin từ server cloud mà bị báo yêu cầu xác minh, anh em vào Cài đặt -> tab Hệ Thống -> dán file cookies.txt Netscape vào Kho Cookies Server 1 lần là server tự dùng cookie đó lấy video mượt luôn nhé!',
      reactions: {
        like: ['seed-linh-chi'],
        love: [],
        fire: [],
        haha: [],
        insightful: ['seed-minh-anh', 'seed-linh-chi'],
      },
      comments: [
        {
          id: 'seed-c2',
          postId: 'seed-post-qa',
          authorId: 'seed-linh-chi',
          authorName: 'Linh Chi Audio',
          authorAvatar: '🎙️',
          authorColor: '#10B981',
          authorRole: 'Sound & Subtitle Pro',
          content: 'Nếu ai muốn demo gọi video hay livestream hỏi trực tiếp cách xuất cookie thì bấm Gọi ngay bên cột thành viên nhé!',
          likes: ['seed-hoang-nam'],
          createdAt: iso(15),
        },
      ],
      bookmarks: [],
      createdAt: iso(22),
      updatedAt: iso(15),
    }),
  ];

  const messages: Record<string, CommunityMessage[]> = {
    'room:general': [
      {
        id: 'seed-msg-1',
        channelId: 'room:general',
        senderId: 'seed-minh-anh',
        senderName: 'Minh Anh Review',
        senderAvatar: '🦊',
        senderColor: '#0071E3',
        content: 'Chào mừng anh em đến với Lumina Connect! Mọi người thoải mái trao đổi công thức Hook, gọi nhau review chéo kịch bản hoặc bật Livestream chia sẻ màn hình nhé.',
        createdAt: iso(50),
      },
      {
        id: 'seed-msg-2',
        channelId: 'room:general',
        senderId: 'seed-hoang-nam',
        senderName: 'Hoàng Nam Shorts',
        senderAvatar: '⚡',
        senderColor: '#5856D6',
        content: 'Ai đang test kịch bản 15s cần góp ý cứ thả vào Bảng Tin hoặc mở Phòng Thảo Luận Nhóm anh em vào nghe chung cho xôm!',
        createdAt: iso(14),
      },
    ],
  };

  return { profiles, posts, messages };
}

function atomicWriteCommunityDb(db: CommunityDbState): void {
  ensureCommunityDirectories();
  const tmpPath = `${COMMUNITY_DB_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, COMMUNITY_DB_PATH);
}

export function getCommunityDb(): CommunityDbState {
  ensureCommunityDirectories();
  if (!fs.existsSync(COMMUNITY_DB_PATH)) {
    const seeded = buildSeedDb();
    atomicWriteCommunityDb(seeded);
    return seeded;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(COMMUNITY_DB_PATH, 'utf8')) as Partial<CommunityDbState>;
    if (!Array.isArray(raw.posts) || raw.posts.length === 0) {
      const seeded = buildSeedDb();
      atomicWriteCommunityDb(seeded);
      return seeded;
    }
    return {
      profiles: Array.isArray(raw.profiles) ? raw.profiles : [],
      posts: raw.posts.map((p) => normalizePost(p)),
      messages: raw.messages && typeof raw.messages === 'object' ? raw.messages : {},
    };
  } catch {
    const seeded = buildSeedDb();
    atomicWriteCommunityDb(seeded);
    return seeded;
  }
}

export function upsertCommunityProfile(profile: CommunityProfile): CommunityProfile {
  const db = getCommunityDb();
  const now = new Date().toISOString();
  const clean: CommunityProfile = {
    userId: profile.userId,
    displayName: (profile.displayName || 'Creator Mới').trim().slice(0, 40),
    avatarEmoji: (profile.avatarEmoji || '🎬').slice(0, 8),
    avatarColor: profile.avatarColor || '#0071E3',
    avatarUrl: profile.avatarUrl || undefined,
    role: (profile.role || 'Creator Studio').trim().slice(0, 42),
    bio: (profile.bio || '').trim().slice(0, 220),
    lastSeenAt: now,
    createdAt: profile.createdAt || now,
  };
  const idx = db.profiles.findIndex((p) => p.userId === clean.userId);
  if (idx >= 0) {
    db.profiles[idx] = { ...db.profiles[idx], ...clean, createdAt: db.profiles[idx].createdAt };
  } else {
    db.profiles.unshift(clean);
    if (db.profiles.length > 300) db.profiles = db.profiles.slice(0, 300);
  }
  atomicWriteCommunityDb(db);
  return clean;
}

export function listCommunityPosts(filters?: {
  topic?: CommunityTopic;
  q?: string;
}): CommunityPost[] {
  const db = getCommunityDb();
  let items = [...db.posts];
  if (filters?.topic && filters.topic !== 'all') {
    items = items.filter((p) => p.topic === filters.topic);
  }
  if (filters?.q?.trim()) {
    const needle = filters.q.trim().toLowerCase();
    items = items.filter((p) => {
      const hay = `${p.content} ${p.formulaTip || ''} ${p.authorName} ${p.attachedProject?.title || ''}`.toLowerCase();
      return hay.includes(needle);
    });
  }
  return items.sort((a, b) => {
    if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
      return a.isPinned ? -1 : 1;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export function getCommunityPost(postId: string): CommunityPost | undefined {
  return getCommunityDb().posts.find((p) => p.id === postId);
}

export function createCommunityPost(input: {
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
}): CommunityPost {
  const db = getCommunityDb();
  const now = new Date().toISOString();
  const post = normalizePost({
    id: uuid(),
    authorId: input.authorId,
    authorName: input.authorName.trim().slice(0, 48),
    authorAvatar: input.authorAvatar.slice(0, 8),
    authorColor: input.authorColor || '#0071E3',
    authorAvatarUrl: input.authorAvatarUrl || undefined,
    authorRole: input.authorRole.trim().slice(0, 48),
    topic: input.topic,
    content: input.content.trim().slice(0, 5000),
    formulaTip: input.formulaTip?.trim().slice(0, 500) || undefined,
    mediaUrl: input.mediaUrl || undefined,
    mediaType: input.mediaType || undefined,
    attachedProject: input.attachedProject,
    reactions: emptyReactions(),
    comments: [],
    bookmarks: [],
    isPinned: false,
    createdAt: now,
    updatedAt: now,
  });
  db.posts.unshift(post);
  if (db.posts.length > MAX_POSTS) {
    db.posts = db.posts.slice(0, MAX_POSTS);
  }
  atomicWriteCommunityDb(db);
  return post;
}

export function deleteCommunityPost(
  postId: string,
  requesterUserId: string,
): { deleted: boolean; reason?: 'not_found' | 'forbidden' } {
  const db = getCommunityDb();
  const target = db.posts.find((p) => p.id === postId);
  if (!target) return { deleted: false, reason: 'not_found' };
  if (target.authorId !== requesterUserId) return { deleted: false, reason: 'forbidden' };
  db.posts = db.posts.filter((p) => p.id !== postId);
  atomicWriteCommunityDb(db);
  return { deleted: true };
}

export function togglePostReaction(
  postId: string,
  userId: string,
  reaction: ReactionType,
): CommunityPost | null {
  if (!REACTION_KEYS.includes(reaction)) return null;
  const db = getCommunityDb();
  const idx = db.posts.findIndex((p) => p.id === postId);
  if (idx < 0) return null;

  const post = normalizePost(db.posts[idx]);
  const wasActive = post.reactions[reaction].includes(userId);
  for (const key of REACTION_KEYS) {
    post.reactions[key] = post.reactions[key].filter((id) => id !== userId);
  }
  if (!wasActive) {
    post.reactions[reaction].push(userId);
  }
  post.updatedAt = new Date().toISOString();
  db.posts[idx] = post;
  atomicWriteCommunityDb(db);
  return post;
}

export function togglePostBookmark(postId: string, userId: string): CommunityPost | null {
  const db = getCommunityDb();
  const idx = db.posts.findIndex((p) => p.id === postId);
  if (idx < 0) return null;

  const post = normalizePost(db.posts[idx]);
  if (post.bookmarks.includes(userId)) {
    post.bookmarks = post.bookmarks.filter((id) => id !== userId);
  } else {
    post.bookmarks.push(userId);
  }
  post.updatedAt = new Date().toISOString();
  db.posts[idx] = post;
  atomicWriteCommunityDb(db);
  return post;
}

export function addPostComment(
  postId: string,
  input: {
    parentId?: string;
    authorId: string;
    authorName: string;
    authorAvatar: string;
    authorColor: string;
    authorAvatarUrl?: string;
    authorRole: string;
    content: string;
  },
): CommunityPost | null {
  const db = getCommunityDb();
  const idx = db.posts.findIndex((p) => p.id === postId);
  if (idx < 0) return null;

  const post = normalizePost(db.posts[idx]);
  const comment: CommunityComment = {
    id: uuid(),
    postId,
    parentId: input.parentId || undefined,
    authorId: input.authorId,
    authorName: input.authorName.trim().slice(0, 48),
    authorAvatar: input.authorAvatar.slice(0, 8),
    authorColor: input.authorColor || '#0071E3',
    authorAvatarUrl: input.authorAvatarUrl || undefined,
    authorRole: input.authorRole.trim().slice(0, 48),
    content: input.content.trim().slice(0, 1500),
    likes: [],
    createdAt: new Date().toISOString(),
  };
  post.comments.push(comment);
  if (post.comments.length > MAX_COMMENTS) {
    post.comments = post.comments.slice(-MAX_COMMENTS);
  }
  post.updatedAt = new Date().toISOString();
  db.posts[idx] = post;
  atomicWriteCommunityDb(db);
  return post;
}

export function toggleCommentLike(
  postId: string,
  commentId: string,
  userId: string,
): CommunityPost | null {
  const db = getCommunityDb();
  const idx = db.posts.findIndex((p) => p.id === postId);
  if (idx < 0) return null;

  const post = normalizePost(db.posts[idx]);
  const cIdx = post.comments.findIndex((c) => c.id === commentId);
  if (cIdx < 0) return null;

  const comment = post.comments[cIdx];
  const likes = Array.isArray(comment.likes) ? comment.likes : [];
  comment.likes = likes.includes(userId)
    ? likes.filter((id) => id !== userId)
    : [...likes, userId];
  post.updatedAt = new Date().toISOString();
  db.posts[idx] = post;
  atomicWriteCommunityDb(db);
  return post;
}

export function listChannelMessages(channelId: string): CommunityMessage[] {
  const db = getCommunityDb();
  return [...(db.messages[channelId] || [])];
}

export function appendChannelMessage(input: {
  channelId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  senderColor: string;
  content: string;
}): CommunityMessage {
  const db = getCommunityDb();
  const msg: CommunityMessage = {
    id: uuid(),
    channelId: input.channelId,
    senderId: input.senderId,
    senderName: input.senderName.trim().slice(0, 48),
    senderAvatar: input.senderAvatar.slice(0, 8),
    senderColor: input.senderColor || '#0071E3',
    content: input.content.trim().slice(0, 2000),
    createdAt: new Date().toISOString(),
  };
  const prev = db.messages[input.channelId] || [];
  db.messages[input.channelId] = [...prev, msg].slice(-MAX_MESSAGES_PER_CHANNEL);
  atomicWriteCommunityDb(db);
  return msg;
}
