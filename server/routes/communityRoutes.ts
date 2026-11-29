import path from 'node:path';
import express from 'express';
import { createInteractionWithFallback, GEMINI_FAST_TEXT_CHAIN } from '../services/geminiClient.js';
import multer from 'multer';
import { v4 as uuid } from 'uuid';
import type {
  AttachedProjectCard,
  CommunityPostTopic,
  CommunityProfile,
  CommunityTopic,
  ReactionType,
} from '../communityTypes.js';
import { getRequestAuthUser, requireAuth, requireQuota } from '../services/authService.js';
import {
  onRealUserCommentCreated,
  onRealUserPostCreated,
  triggerHourlyBotPost,
} from '../services/communityBotService.js';
import {
  broadcastPostCreated,
  broadcastPostDeleted,
  broadcastPostUpdated,
  getRealtimeSnapshot,
  handleBeaconDisconnect,
} from '../services/communityRealtime.js';
import {
  addPostComment,
  COMMUNITY_MEDIA_DIR,
  createCommunityPost,
  deleteCommunityPost,
  ensureCommunityDirectories,
  listChannelMessages,
  listCommunityPosts,
  toggleCommentLike,
  togglePostBookmark,
  togglePostReaction,
  upsertCommunityProfile,
} from '../services/communityStore.js';
import { getSettings, toMediaUrl } from '../store.js';
import { resolveCostOptimizedIceServers } from '../services/twilioTurnService.js';

const VALID_POST_TOPICS = new Set<CommunityPostTopic>(['ypp', 'script', 'editing', 'showcase', 'qa']);
const VALID_REACTIONS = new Set<ReactionType>(['like', 'love', 'fire', 'haha', 'insightful']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureCommunityDirectories();
    cb(null, COMMUNITY_MEDIA_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '') || '.bin';
    cb(null, `${Date.now()}_${uuid().slice(0, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 40 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const extOk = /\.(jpe?g|png|webp|gif|mp4|webm|mov|m4v|mp3|wav|m4a|ogg|aac|flac)$/i.test(
      file.originalname || '',
    );
    if (/^(image|video|audio)\//i.test(file.mimetype) || extOk) {
      cb(null, true);
    } else {
      cb(new Error('Chỉ hỗ trợ ảnh (JPG/PNG/WebP/GIF), video (MP4/WebM/MOV) hoặc nhạc/âm thanh (MP3/WAV/M4A/OGG).'));
    }
  },
});

export function createCommunityRouter(): express.Router {
  const router = express.Router();

  router.get('/ice-servers', async (_req, res) => {
    try {
      const resolved = await resolveCostOptimizedIceServers();
      res.json({ ok: true, ...resolved });
    } catch {
      res.json({
        ok: true,
        provider: 'stun_only',
        ttlSec: 3600,
        expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
        iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }],
      });
    }
  });

  router.get('/bootstrap', async (_req, res) => {
    try {
      const [posts, generalMessages] = await Promise.all([
        listCommunityPosts(),
        listChannelMessages('room:general'),
      ]);
      const realtime = getRealtimeSnapshot();
      res.json({
        ok: true,
        posts,
        onlineUsers: realtime.onlineUsers,
        liveStreams: realtime.liveStreams,
        groupRooms: realtime.groupRooms,
        generalMessages,
      });
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/profile', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    const body = (req.body || {}) as Partial<CommunityProfile>;
    const saved = await upsertCommunityProfile({
      userId: user.userId,
      displayName: String(body.displayName || user.displayName),
      avatarEmoji: String(body.avatarEmoji || user.avatarEmoji || '🎬'),
      avatarColor: String(body.avatarColor || user.avatarColor || '#0071E3'),
      avatarUrl: body.avatarUrl || user.avatarUrl,
      role: String(body.role || user.role || 'Creator Studio'),
      bio: String(body.bio ?? user.bio ?? ''),
      isBot: false,
      lastSeenAt: new Date().toISOString(),
      createdAt: user.createdAt || new Date().toISOString(),
    });
    res.json({ ok: true, profile: saved });
  });

  router.get('/posts', async (req, res) => {
    try {
      const topic = (req.query.topic as CommunityTopic) || 'all';
      const q = (req.query.q as string) || '';
      const posts = await listCommunityPosts({ topic, q });
      res.json({ ok: true, posts });
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post('/posts', requireAuth, async (req, res) => {
    try {
      const user = (await getRequestAuthUser(req))!;
      const body = (req.body || {}) as {
        authorName?: string;
        authorAvatar?: string;
        authorColor?: string;
        authorAvatarUrl?: string;
        authorRole?: string;
        topic?: CommunityPostTopic;
        content?: string;
        formulaTip?: string;
        mediaUrl?: string;
        mediaType?: 'image' | 'video';
        attachedProject?: AttachedProjectCard;
      };

      const content = (body.content || '').trim();
      if (!content) {
        res.status(400).json({ ok: false, message: 'Vui lòng nhập nội dung bài viết trước khi đăng.' });
        return;
      }
      if (content.length > 5000) {
        res.status(400).json({ ok: false, message: 'Nội dung bài viết tối đa 5.000 ký tự.' });
        return;
      }

      const topic: CommunityPostTopic =
        body.topic && VALID_POST_TOPICS.has(body.topic) ? body.topic : 'ypp';

      const post = await createCommunityPost({
        authorId: user.userId,
        authorName: String(body.authorName || user.displayName),
        authorAvatar: String(body.authorAvatar || user.avatarEmoji || '🎬'),
        authorColor: String(body.authorColor || user.avatarColor || '#0071E3'),
        authorAvatarUrl: body.authorAvatarUrl || user.avatarUrl,
        authorRole: String(body.authorRole || user.role || 'Creator Studio'),
        topic,
        content,
        formulaTip: body.formulaTip,
        mediaUrl: body.mediaUrl,
        mediaType: body.mediaType,
        attachedProject: body.attachedProject,
      });

      broadcastPostCreated(post);
      onRealUserPostCreated(post);
      res.json({ ok: true, post });
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.delete('/posts/:id', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    const result = await deleteCommunityPost(
      String(req.params.id),
      user.userId,
      user.plan === 'admin',
    );
    if (!result.deleted) {
      res.status(result.reason === 'forbidden' ? 403 : 404).json({
        ok: false,
        message:
          result.reason === 'forbidden'
            ? 'Bạn chỉ có thể xóa bài viết do chính mình đăng.'
            : 'Không tìm thấy bài viết.',
      });
      return;
    }
    broadcastPostDeleted(String(req.params.id));
    res.json({ ok: true, deletedId: req.params.id });
  });

  router.post('/posts/:id/react', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    const { reaction } = (req.body || {}) as { reaction?: ReactionType };
    if (!reaction || !VALID_REACTIONS.has(reaction)) {
      res.status(400).json({ ok: false, message: 'Biểu cảm không hợp lệ.' });
      return;
    }
    const updated = await togglePostReaction(String(req.params.id), user.userId, reaction);
    if (!updated) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy bài viết.' });
      return;
    }
    broadcastPostUpdated(updated);
    res.json({ ok: true, post: updated });
  });

  router.post('/posts/:id/bookmark', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    const updated = await togglePostBookmark(String(req.params.id), user.userId);
    if (!updated) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy bài viết.' });
      return;
    }
    broadcastPostUpdated(updated);
    res.json({ ok: true, post: updated });
  });

  router.post('/posts/:id/comments', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    const body = (req.body || {}) as {
      parentId?: string;
      authorName?: string;
      authorAvatar?: string;
      authorColor?: string;
      authorAvatarUrl?: string;
      authorRole?: string;
      content?: string;
    };
    const content = (body.content || '').trim();
    if (!content) {
      res.status(400).json({ ok: false, message: 'Vui lòng nhập nội dung bình luận.' });
      return;
    }
    const updated = await addPostComment(String(req.params.id), {
      parentId: body.parentId,
      authorId: user.userId,
      authorName: String(body.authorName || user.displayName),
      authorAvatar: String(body.authorAvatar || user.avatarEmoji || '🎬'),
      authorColor: String(body.authorColor || user.avatarColor || '#0071E3'),
      authorAvatarUrl: body.authorAvatarUrl || user.avatarUrl,
      authorRole: String(body.authorRole || user.role || 'Creator Studio'),
      content,
    });
    if (!updated) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy bài viết.' });
      return;
    }
    broadcastPostUpdated(updated);
    const createdComment = updated.comments[updated.comments.length - 1];
    if (createdComment) {
      onRealUserCommentCreated(updated, createdComment);
    }
    res.json({ ok: true, post: updated });
  });

  router.post('/posts/:id/comments/:commentId/like', requireAuth, async (req, res) => {
    const user = (await getRequestAuthUser(req))!;
    const updated = await toggleCommentLike(
      String(req.params.id),
      String(req.params.commentId),
      user.userId,
    );
    if (!updated) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy bình luận.' });
      return;
    }
    broadcastPostUpdated(updated);
    res.json({ ok: true, post: updated });
  });

  router.get('/messages/:channelId', async (req, res) => {
    const channelId = decodeURIComponent(req.params.channelId);
    if (channelId.startsWith('dm:') || channelId.startsWith('group:')) {
      const user = await getRequestAuthUser(req);
      if (!user) {
        res.status(401).json({
          ok: false,
          code: 'AUTH_REQUIRED',
          message: 'Vui lòng đăng nhập để xem tin nhắn riêng tư.',
        });
        return;
      }
      if (channelId.startsWith('dm:')) {
        const parts = channelId.slice(3).split('__');
        const allowed = user.plan === 'admin' || parts.includes(user.userId);
        if (!allowed) {
          res.status(403).json({
            ok: false,
            code: 'FORBIDDEN_DM',
            message: 'Bạn không có quyền đọc hội thoại riêng của người dùng khác.',
          });
          return;
        }
      }
    }
    res.json({ ok: true, messages: await listChannelMessages(channelId) });
  });

  // Immediate teardown endpoint invoked by navigator.sendBeacon on browser tab close/reload
  router.post(
    '/realtime/beacon-leave',
    express.text({ type: 'text/plain', limit: '4kb' }),
    async (req, res) => {
      try {
        const user = await getRequestAuthUser(req);
        if (!user) {
          res.status(401).json({ ok: false, cleaned: false });
          return;
        }
        const rawBody =
          typeof req.body === 'string' && req.body.trim()
            ? (JSON.parse(req.body) as Record<string, unknown>)
            : ((req.body || {}) as Record<string, unknown>);
        const result = handleBeaconDisconnect({
          socketId: typeof rawBody.socketId === 'string' ? rawBody.socketId : undefined,
          userId: user.userId,
          streamId: typeof rawBody.streamId === 'string' ? rawBody.streamId : undefined,
          callId: typeof rawBody.callId === 'string' ? rawBody.callId : undefined,
          roomId: typeof rawBody.roomId === 'string' ? rawBody.roomId : undefined,
          reason: typeof rawBody.reason === 'string' ? rawBody.reason : undefined,
        });
        res.json({ ok: true, ...result });
      } catch {
        res.json({ ok: false, cleaned: false });
      }
    },
  );

  router.post('/upload', requireAuth, upload.single('file'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ ok: false, message: 'Thiếu file ảnh, video hoặc âm thanh.' });
      return;
    }
    const name = req.file.originalname || '';
    let mediaType: 'image' | 'video' | 'audio' = 'image';
    if (req.file.mimetype.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(name)) {
      mediaType = 'video';
    } else if (req.file.mimetype.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(name)) {
      mediaType = 'audio';
    }
    res.json({
      ok: true,
      url: toMediaUrl(req.file.path),
      mediaType,
      fileName: name || 'media',
    });
  });

  router.post('/bots/trigger-post', requireAuth, async (req, res) => {
    try {
      const user = (await getRequestAuthUser(req))!;
      if (process.env.NODE_ENV === 'production' && user.plan !== 'admin') {
        res.status(403).json({ ok: false, message: 'Chỉ quản trị viên mới có quyền kích hoạt thủ công.' });
        return;
      }
      const post = await triggerHourlyBotPost();
      res.json({ ok: true, post });
    } catch (err) {
      res.status(500).json({ ok: false, message: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post(
    '/ai-draft',
    requireAuth,
    requireQuota({ aiCredits: 1, aiPosts: 1 }),
    async (req, res) => {
      const body = (req.body || {}) as {
        topic?: CommunityPostTopic;
        projectTitle?: string;
        niche?: string;
        complianceScore?: number;
        subtitlePreset?: string;
      };
      const topic: CommunityPostTopic =
        body.topic && VALID_POST_TOPICS.has(body.topic) ? body.topic : 'showcase';

      const fallbackMap: Record<CommunityPostTopic, { content: string; formulaTip: string }> = {
        ypp: {
          content: `Chia sẻ kinh nghiệm giữ điểm an toàn YPP >= 90 cho ${body.projectTitle || 'kênh review Shorts & TikTok'}: luôn tắt audio gốc, bật Khung Editorial và viết lời bình mang góc nhìn phân tích thật. Nhờ vậy video vừa tăng tỷ lệ xem hết vừa tránh bị đánh dấu nội dung lặp lại.`,
          formulaTip:
            'Checklist YPP 95+: Tắt 100% âm gốc | Cap cảnh <= 5.5s | Editorial Frame + Huy hiệu phân tích | Bật Synthetic Disclosure.',
        },
        script: {
          content: `Công thức viết hook 3 giây đầu giúp clip giữ người xem cực tốt cho ngách ${body.niche || 'công nghệ'}: mở đầu bằng câu phủ định ngược ("Đừng vội mua trước khi xem hết 10 giây này...") rồi chốt nhanh giá trị ở câu cuối.`,
          formulaTip:
            'Hook 2.5s gây tò mò -> Demo điểm đắt giá 5s -> So sánh ưu/nhược thật -> Câu hỏi kích bình luận.',
        },
        editing: {
          content: `Tips dựng phim & làm ấm giọng trên Lumina Studio (${body.subtitlePreset || 'Viral Bold'}): giữ nhạc nền Tech Pulse tầm 14% kết hợp auto-ducking 4x để giọng đọc nổi bật rõ nét cả trên loa điện thoại.`,
          formulaTip:
            'Giọng 100% + BGM 14% + Ducking 4x + Chuẩn -14 LUFS + Phụ đề margin vừa tay không che UI.',
        },
        showcase: {
          content: `Vừa hoàn thiện xong dự án "${body.projectTitle || 'Clip Review Mới'}" với điểm YPP ${body.complianceScore ?? 92}/100 hoàn toàn trên Cloud Server! Mọi người xem thử cấu hình đính kèm bên dưới và góp ý thêm cho mình nhé 👇`,
          formulaTip:
            'Cấu hình gợi ý: 1-Chạm Server A–Z -> Viral Bold -> Edge Neural / AI Lumina Voice + Meme & SFX tự động.',
        },
        qa: {
          content: `Mình đang tối ưu quy trình ${body.projectTitle || 'làm video review đa quốc gia'} cho tỷ lệ giữ chân cao hơn — anh em thường chọn nhịp cắt cảnh bao nhiêu giây và giọng đọc nào hợp nhất cho ngách ${body.niche || 'gadget'}? Rất mong được giao lưu kinh nghiệm hoặc call trao đổi nhanh!`,
          formulaTip:
            'Gợi ý trao đổi: Nhịp cắt cảnh (4s hay 5.5s) • Độ lớn BGM • Thời lượng hook mở đầu.',
        },
      };

      const settings = getSettings();
      const apiKey = settings.geminiApiKey?.trim();
      if (!apiKey) {
        res.json({ ok: true, usedAi: false, ...fallbackMap[topic] });
        return;
      }

      try {
        const prompt = `Bạn là một creator kỳ cựu trên cộng đồng Lumina Connect. Hãy viết 1 bài chia sẻ kinh nghiệm ngắn gọn, chân thật bằng tiếng Việt (tối đa 550 ký tự) theo chủ đề "${topic}". ${
          body.projectTitle
            ? `Có nhắc khéo tới dự án "${body.projectTitle}" (ngách: ${body.niche || 'review'}, điểm YPP: ${body.complianceScore ?? 90}/100).`
            : ''
        } Trả về ĐÚNG 1 JSON hợp lệ gồm 2 trường: {"content": "...", "formulaTip": "1 dòng tóm tắt công thức ngắn <= 140 ký tự"}. Không dùng markdown code fence.`;

        const out = await createInteractionWithFallback(apiKey, GEMINI_FAST_TEXT_CHAIN, {
          input: prompt,
        });
        const textOut = (out.output_text || '').trim();
        const jsonMatch = textOut.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as { content?: string; formulaTip?: string };
          if (parsed.content?.trim()) {
            res.json({
              ok: true,
              usedAi: true,
              content: parsed.content.trim(),
              formulaTip: parsed.formulaTip?.trim() || fallbackMap[topic].formulaTip,
            });
            return;
          }
        }
        res.json({ ok: true, usedAi: false, ...fallbackMap[topic] });
      } catch {
        res.json({ ok: true, usedAi: false, ...fallbackMap[topic] });
      }
    },
  );

  return router;
}
