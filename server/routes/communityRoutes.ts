import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import multer from 'multer';
import { v4 as uuid } from 'uuid';
import type {
  AttachedProjectCard,
  CommunityPostTopic,
  CommunityProfile,
  CommunityTopic,
  ReactionType,
} from '../communityTypes.js';
import { getSettings, toMediaUrl } from '../store.js';
import {
  broadcastPostCreated,
  broadcastPostDeleted,
  broadcastPostUpdated,
  getRealtimeSnapshot,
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
  limits: { fileSize: 30 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^(image|video)\//i.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Chỉ hỗ trợ tải lên ảnh (JPG/PNG/WebP/GIF) hoặc video (MP4/WebM/MOV).'));
    }
  },
});

export function createCommunityRouter(): express.Router {
  const router = express.Router();

  router.get('/bootstrap', (_req, res) => {
    const posts = listCommunityPosts();
    const realtime = getRealtimeSnapshot();
    const generalMessages = listChannelMessages('room:general');
    res.json({
      ok: true,
      posts,
      onlineUsers: realtime.onlineUsers,
      liveStreams: realtime.liveStreams,
      groupRooms: realtime.groupRooms,
      generalMessages,
    });
  });

  router.post('/profile', (req, res) => {
    const body = (req.body || {}) as Partial<CommunityProfile>;
    if (!body.userId || !body.displayName?.trim()) {
      res.status(400).json({ ok: false, message: 'Thiếu tên hiển thị hoặc ID thành viên.' });
      return;
    }
    const saved = upsertCommunityProfile({
      userId: String(body.userId),
      displayName: String(body.displayName),
      avatarEmoji: String(body.avatarEmoji || '🎬'),
      avatarColor: String(body.avatarColor || '#0071E3'),
      avatarUrl: body.avatarUrl ? String(body.avatarUrl) : undefined,
      role: String(body.role || 'Creator Studio'),
      bio: String(body.bio || ''),
      lastSeenAt: new Date().toISOString(),
      createdAt: body.createdAt || new Date().toISOString(),
    });
    res.json({ ok: true, profile: saved });
  });

  router.get('/posts', (req, res) => {
    const topic = (req.query.topic as CommunityTopic) || 'all';
    const q = (req.query.q as string) || '';
    const posts = listCommunityPosts({ topic, q });
    res.json({ ok: true, posts });
  });

  router.post('/posts', (req, res) => {
    const body = (req.body || {}) as {
      authorId?: string;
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
    if (!body.authorId || !body.authorName?.trim() || !content) {
      res.status(400).json({ ok: false, message: 'Vui lòng nhập nội dung bài viết trước khi đăng.' });
      return;
    }
    if (content.length > 5000) {
      res.status(400).json({ ok: false, message: 'Nội dung bài viết tối đa 5.000 ký tự.' });
      return;
    }

    const topic: CommunityPostTopic =
      body.topic && VALID_POST_TOPICS.has(body.topic) ? body.topic : 'ypp';

    const post = createCommunityPost({
      authorId: String(body.authorId),
      authorName: String(body.authorName),
      authorAvatar: String(body.authorAvatar || '🎬'),
      authorColor: String(body.authorColor || '#0071E3'),
      authorAvatarUrl: body.authorAvatarUrl ? String(body.authorAvatarUrl) : undefined,
      authorRole: String(body.authorRole || 'Creator Studio'),
      topic,
      content,
      formulaTip: body.formulaTip,
      mediaUrl: body.mediaUrl,
      mediaType: body.mediaType,
      attachedProject: body.attachedProject,
    });

    broadcastPostCreated(post);
    res.json({ ok: true, post });
  });

  router.delete('/posts/:id', (req, res) => {
    const userId =
      (req.body?.userId as string | undefined) || (req.query.userId as string | undefined) || '';
    if (!userId) {
      res.status(400).json({ ok: false, message: 'Thiếu định danh người xóa bài.' });
      return;
    }
    const result = deleteCommunityPost(req.params.id, userId);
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
    broadcastPostDeleted(req.params.id);
    res.json({ ok: true, deletedId: req.params.id });
  });

  router.post('/posts/:id/react', (req, res) => {
    const { userId, reaction } = (req.body || {}) as { userId?: string; reaction?: ReactionType };
    if (!userId || !reaction || !VALID_REACTIONS.has(reaction)) {
      res.status(400).json({ ok: false, message: 'Biểu cảm hoặc người dùng không hợp lệ.' });
      return;
    }
    const updated = togglePostReaction(req.params.id, userId, reaction);
    if (!updated) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy bài viết.' });
      return;
    }
    broadcastPostUpdated(updated);
    res.json({ ok: true, post: updated });
  });

  router.post('/posts/:id/bookmark', (req, res) => {
    const userId = String((req.body as { userId?: string } | undefined)?.userId || '');
    if (!userId) {
      res.status(400).json({ ok: false, message: 'Thiếu thông tin tài khoản.' });
      return;
    }
    const updated = togglePostBookmark(req.params.id, userId);
    if (!updated) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy bài viết.' });
      return;
    }
    broadcastPostUpdated(updated);
    res.json({ ok: true, post: updated });
  });

  router.post('/posts/:id/comments', (req, res) => {
    const body = (req.body || {}) as {
      parentId?: string;
      authorId?: string;
      authorName?: string;
      authorAvatar?: string;
      authorColor?: string;
      authorAvatarUrl?: string;
      authorRole?: string;
      content?: string;
    };
    const content = (body.content || '').trim();
    if (!body.authorId || !body.authorName?.trim() || !content) {
      res.status(400).json({ ok: false, message: 'Vui lòng nhập nội dung bình luận.' });
      return;
    }
    const updated = addPostComment(req.params.id, {
      parentId: body.parentId,
      authorId: String(body.authorId),
      authorName: String(body.authorName),
      authorAvatar: String(body.authorAvatar || '🎬'),
      authorColor: String(body.authorColor || '#0071E3'),
      authorAvatarUrl: body.authorAvatarUrl ? String(body.authorAvatarUrl) : undefined,
      authorRole: String(body.authorRole || 'Creator Studio'),
      content,
    });
    if (!updated) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy bài viết.' });
      return;
    }
    broadcastPostUpdated(updated);
    res.json({ ok: true, post: updated });
  });

  router.post('/posts/:id/comments/:commentId/like', (req, res) => {
    const userId = String((req.body as { userId?: string } | undefined)?.userId || '');
    if (!userId) {
      res.status(400).json({ ok: false, message: 'Thiếu thông tin người dùng.' });
      return;
    }
    const updated = toggleCommentLike(req.params.id, req.params.commentId, userId);
    if (!updated) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy bình luận.' });
      return;
    }
    broadcastPostUpdated(updated);
    res.json({ ok: true, post: updated });
  });

  router.get('/messages/:channelId', (req, res) => {
    const channelId = decodeURIComponent(req.params.channelId);
    res.json({ ok: true, messages: listChannelMessages(channelId) });
  });

  router.post('/upload', upload.single('file'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ ok: false, message: 'Thiếu file ảnh hoặc video.' });
      return;
    }
    const mediaType = req.file.mimetype.startsWith('video/') ? 'video' : 'image';
    res.json({
      ok: true,
      url: toMediaUrl(req.file.path),
      mediaType,
    });
  });

  router.post('/ai-draft', async (req, res) => {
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
          'Cấu hình gợi ý: 1-Chạm Server A–Z -> Viral Bold -> Edge Neural / Gemini Voice + Meme & SFX tự động.',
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
      const ai = new GoogleGenAI({ apiKey });
      const prompt = `Bạn là một creator kỳ cựu trên cộng đồng Lumina Connect. Hãy viết 1 bài chia sẻ kinh nghiệm ngắn gọn, chân thật bằng tiếng Việt (tối đa 550 ký tự) theo chủ đề "${topic}". ${
        body.projectTitle
          ? `Có nhắc khéo tới dự án "${body.projectTitle}" (ngách: ${body.niche || 'review'}, điểm YPP: ${body.complianceScore ?? 90}/100).`
          : ''
      } Trả về ĐÚNG 1 JSON hợp lệ gồm 2 trường: {"content": "...", "formulaTip": "1 dòng tóm tắt công thức ngắn <= 140 ký tự"}. Không dùng markdown code fence.`;

      const out = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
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
  });

  return router;
}
