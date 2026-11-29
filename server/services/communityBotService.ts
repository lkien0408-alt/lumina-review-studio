import {
  createInteractionWithFallback,
  GEMINI_FAST_TEXT_CHAIN,
} from './geminiClient.js';
import type {
  CommunityComment,
  CommunityMessage,
  CommunityPost,
  CommunityPostTopic,
  LiveStreamSession,
  OnlineUser,
  ReactionType,
} from '../communityTypes.js';
import { dbExecute } from '../db/database.js';
import { getSettings } from '../store.js';
import {
  addPostComment,
  appendChannelMessage,
  createCommunityPost,
  getCommunityPost,
  listChannelMessages,
  listCommunityPosts,
  setPostReaction,
  upsertCommunityProfile,
} from './communityStore.js';

export interface BotPersona {
  userId: string;
  username: string;
  displayName: string;
  avatarEmoji: string;
  avatarColor: string;
  role: string;
  bio: string;
  specialtyTopics: CommunityPostTopic[];
  styleHint: string;
}

export const COMMUNITY_BOT_PERSONAS: BotPersona[] = [
  {
    userId: 'seed-minh-anh',
    username: 'minhanh.ypp',
    displayName: 'Minh Anh Review',
    avatarEmoji: '🦊',
    avatarColor: '#0071E3',
    role: 'YPP Coach • 280K Sub',
    bio: 'Chuyên phân tích YPP, rework video công nghệ & tối ưu giữ chân người xem 3s đầu.',
    specialtyTopics: ['ypp', 'qa'],
    styleHint: 'Thân thiện, điềm đạm, hay chia sẻ kinh nghiệm thực chiến về YPP, Reused Content, RPM.',
  },
  {
    userId: 'seed-hoang-nam',
    username: 'hoangnam.shorts',
    displayName: 'Hoàng Nam Shorts',
    avatarEmoji: '⚡',
    avatarColor: '#5856D6',
    role: 'Triệu View TikTok',
    bio: 'Chia sẻ công thức Hook 3s + AI kịch bản đa quốc gia.',
    specialtyTopics: ['script', 'showcase'],
    styleHint: 'Năng lượng cao, thực tế, hay phân tích Hook 3s đầu, cú twist và giữ chân người xem.',
  },
  {
    userId: 'seed-linh-chi',
    username: 'linhchi.audio',
    displayName: 'Linh Chi Audio',
    avatarEmoji: '🎙️',
    avatarColor: '#10B981',
    role: 'Sound & Subtitle Pro',
    bio: 'Chuẩn hóa giọng đọc ấm -14 LUFS, ducking mượt & phụ đề Viral Bold.',
    specialtyTopics: ['editing', 'showcase'],
    styleHint: 'Tỉ mỉ, nhẹ nhàng, am hiểu giọng đọc AI Lumina Voice, Edge Neural, EQ -14 LUFS & phụ đề.',
  },
  {
    userId: 'bot-tuan-kiet',
    username: 'tuankiet.tech',
    displayName: 'Tuấn Kiệt Tech',
    avatarEmoji: '📱',
    avatarColor: '#0284C7',
    role: 'Reviewer Công Nghệ 120K',
    bio: 'Chuyên săn đồ công nghệ Douyin/Bilibili và rework thành clip review 9:16 sạch YPP.',
    specialtyTopics: ['showcase', 'ypp'],
    styleHint: 'Sắc sảo, dân công nghệ, hay bàn về gadget mới, nguồn Bilibili và góc quay.',
  },
  {
    userId: 'bot-thao-vy',
    username: 'thaovy.vlog',
    displayName: 'Thảo Vy Vlog',
    avatarEmoji: '🍜',
    avatarColor: '#F59E0B',
    role: 'Ẩm Thực & Đời Sống 9:16',
    bio: 'Kể chuyện ấm áp cho kênh đồ ăn, mẹo nhà bếp & du lịch thu hút người xem.',
    specialtyTopics: ['script', 'showcase'],
    styleHint: 'Gần gũi, vui vẻ, hay chia sẻ cách kể chuyện storytelling & chọn nhạc BGM lofi.',
  },
  {
    userId: 'bot-duc-huy',
    username: 'duchuy.cinema',
    displayName: 'Đức Huy Cinema',
    avatarEmoji: '🎞️',
    avatarColor: '#7C3AED',
    role: 'Review Phim & Kịch Ngắn',
    bio: 'Tối ưu nhịp kể cao trào, giọng trầm Charon và khung màu điện ảnh trên Lumina.',
    specialtyTopics: ['script', 'editing'],
    styleHint: 'Sâu sắc, điện ảnh, quan tâm cao trào kịch bản, nhịp cắt 4-5s & voice truyền cảm.',
  },
  {
    userId: 'bot-ngoc-mai',
    username: 'ngocmai.global',
    displayName: 'Ngọc Mai Global',
    avatarEmoji: '🌏',
    avatarColor: '#EC4899',
    role: 'Kênh Đa Ngôn Ngữ US/JP',
    bio: 'Chạy song song kênh tiếng Anh & tiếng Nhật kiếm RPM cao nhờ lồng tiếng AI tự nhiên.',
    specialtyTopics: ['ypp', 'qa'],
    styleHint: 'Thực dụng, am hiểu kênh đa ngôn ngữ US/JP/KR, giữ RPM cao & tối ưu SEO quốc tế.',
  },
  {
    userId: 'bot-khanh-duy',
    username: 'khanhduy.edit',
    displayName: 'Khánh Duy Edit',
    avatarEmoji: '✂️',
    avatarColor: '#059669',
    role: 'Dựng Phim & Meme Viral',
    bio: 'Chuyên bắt nhịp Meme reaction, SFX boom/whoosh đúng timing khiến người xem ở lại tới cuối.',
    specialtyTopics: ['editing', 'qa'],
    styleHint: 'Hài hước, trẻ trung, rành chèn meme, SFX, subtitle Viral Bold & render Cloud A-Z.',
  },
];

const BOT_BY_ID = new Map(COMMUNITY_BOT_PERSONAS.map((b) => [b.userId, b]));
const channelLastBotReplyAt = new Map<string, number>();

export interface BotBroadcasters {
  broadcastPostCreated: (post: CommunityPost) => void;
  broadcastPostUpdated: (post: CommunityPost) => void;
  isLiveActive?: (streamId: string) => boolean;
}

let registeredBroadcasters: BotBroadcasters = {
  broadcastPostCreated: () => {},
  broadcastPostUpdated: () => {},
};
let hourlyTimer: NodeJS.Timeout | null = null;
let bootPostTimer: NodeJS.Timeout | null = null;

export function registerBotBroadcasters(broadcasters: BotBroadcasters): void {
  registeredBroadcasters = broadcasters;
}

export function isBotUserId(userId: string): boolean {
  return BOT_BY_ID.has(userId);
}

export function getBotPersona(userId: string): BotPersona | undefined {
  return BOT_BY_ID.get(userId);
}

export function getRotatingOnlineBots(): OnlineUser[] {
  const bucket = Math.floor(Date.now() / 180_000); // rotates subtly every 3 mins
  const count = 5;
  const picked: OnlineUser[] = [];
  for (let i = 0; i < count; i += 1) {
    const p = COMMUNITY_BOT_PERSONAS[(bucket + i) % COMMUNITY_BOT_PERSONAS.length];
    picked.push({
      userId: p.userId,
      displayName: p.displayName,
      avatarEmoji: p.avatarEmoji,
      avatarColor: p.avatarColor,
      role: p.role,
      bio: p.bio,
      isBot: true,
      lastSeenAt: new Date(Date.now() - i * 45_000).toISOString(),
      createdAt: new Date(Date.now() - 86_400_000).toISOString(),
      socketId: `bot-presence:${p.userId}`,
      status: 'online',
    });
  }
  return picked;
}

export async function ensureBotUsersInDb(): Promise<void> {
  const now = new Date().toISOString();
  for (const bot of COMMUNITY_BOT_PERSONAS) {
    await dbExecute(
      `INSERT INTO users (
         user_id, username, email, display_name, role, bio, avatar_emoji, avatar_color,
         avatar_url, cover_gradient, plan, is_guest, is_bot, password_hash, salt, created_at, last_seen_at
       ) VALUES (?, ?, '', ?, ?, ?, ?, ?, NULL, 'linear-gradient(135deg, #0071E3 0%, #4F46E5 100%)', 'pro', 0, 1, 'BOT_LOCKED', 'BOT', ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET
         display_name = excluded.display_name,
         role = excluded.role,
         bio = excluded.bio,
         avatar_emoji = excluded.avatar_emoji,
         avatar_color = excluded.avatar_color,
         is_bot = 1,
         last_seen_at = excluded.last_seen_at`,
      [
        bot.userId,
        bot.username,
        bot.displayName,
        bot.role,
        bot.bio,
        bot.avatarEmoji,
        bot.avatarColor,
        now,
        now,
      ],
    );

    await upsertCommunityProfile({
      userId: bot.userId,
      displayName: bot.displayName,
      avatarEmoji: bot.avatarEmoji,
      avatarColor: bot.avatarColor,
      role: bot.role,
      bio: bot.bio,
      isBot: true,
      lastSeenAt: now,
      createdAt: now,
    });
  }
}

async function callGeminiSafe(prompt: string): Promise<string | null> {
  // Prevent background social bots from silently draining the shared Gemini API quota.
  // Enable explicitly via BOTS_USE_GEMINI=true only if dedicated multi-key quota is configured.
  if (process.env.BOTS_USE_GEMINI !== 'true') {
    return null;
  }
  const apiKey = getSettings().geminiApiKey?.trim();
  if (!apiKey) return null;

  try {
    const res = await createInteractionWithFallback(apiKey, GEMINI_FAST_TEXT_CHAIN, {
      input: prompt,
    });
    const txt = (res.output_text || '').trim();
    return txt || null;
  } catch {
    return null;
  }
}

interface HourlyPostBlueprint {
  topic: CommunityPostTopic;
  content: string;
  formulaTip: string;
}

const HOURLY_POST_BANK: HourlyPostBlueprint[] = [
  {
    topic: 'ypp',
    content:
      'Mới tổng hợp dữ liệu 12 kênh review trong tuần qua: tỷ lệ bị giữ lại kiểm duyệt Reused Content giảm gần như về 0 khi video có từ 5 cảnh cắt trở lên (mỗi cảnh <= 5.2 giây) và phần lồng tiếng liên tục không có khoảng lặng quá 3 giây. Anh em chú ý giữ nhạc nền đều ở 12–14% thôi nhé!',
    formulaTip: 'Cảnh <= 5.2s • Voiceover phủ >= 70% thời lượng • Editorial Frame + Synthetic Disclosure.',
  },
  {
    topic: 'script',
    content:
      'Một lỗi khá nhiều bạn mới hay gặp là 3 giây đầu vẫn nói "Chào mọi người hôm nay mình review..." — người xem lướt qua ngay lập tức! Hãy vào thẳng tình huống hoặc câu hỏi gây tò mò kiểu: "Cái nút nhỏ xíu sau lưng chiếc máy này cứu cả mùa hè của mình như thế nào?"',
    formulaTip: 'Bỏ chào hỏi rườm rà -> Mở bằng vấn đề/tò mò trong 2.5s đầu -> Chốt bất ngờ ở cuối.',
  },
  {
    topic: 'editing',
    content:
      'Test thử cặp combo giọng Sulafat + Broadcast Mastering EQ (+2.2dB warmth, +1.8dB presence) trên bản dựng 9:16 mới: nghe qua loa điện thoại cực kỳ thoát tiếng, không bị ù khi đi cùng nền Lo-fi Chill. Mọi người nhớ bấm "Nghe Thử Giọng AI" vài câu mẫu trước khi render cả video dài nha.',
    formulaTip: 'Sulafat / Hoài My + EQ Presence +1.8dB • BGM Lo-fi Chill 14% • Ducking Ratio 4x.',
  },
  {
    topic: 'showcase',
    content:
      'Sáng nay mình thử ném 1 link đồ gia dụng Trung Quốc dài 1 phút vào tab Tạo 1 Chạm chạy hoàn toàn tự động A–Z: máy tự tách 6 đoạn clip, chèn 2 meme đúng nhịp cười rồi xuất bản nháp luôn mà trình duyệt không bị giật lag tí nào. Điểm YPP chấm phát ăn 93/100!',
    formulaTip: 'Studio A–Z -> 9:16 Viral Bold -> Meme tự động -> Giọng AI Lumina Voice.',
  },
  {
    topic: 'qa',
    content:
      'Góc hỏi đáp nhanh: Với các bạn làm kênh sang thị trường Mỹ (en-US) hoặc Nhật (ja-JP), cùng 1 nguồn clip Bilibili anh em nhớ chuyển Ngôn ngữ đầu ra ở Bước 2 rồi chọn đúng giọng Achird hoặc Aoede — thuật toán đẩy phân phối bản địa chuẩn tệp hơn hẳn đó!',
    formulaTip: 'Tệp nguồn CN/Global -> Đổi Output Language sang en-US/ja-JP -> SEO địa phương hóa.',
  },
  {
    topic: 'script',
    content:
      'Nhịp kể 4 chặng mình thấy ổn định nhất cho clip Review Phim & Kịch Ngắn 45 giây:\n• 0–5s: Đưa cái kết/nghịch lý lên trước.\n• 5–20s: Lý giải bước ngoặt.\n• 20–38s: Đánh giá tâm lý nhân vật.\n• 38–45s: Đặt 1 câu hỏi mở để người xem cãi nhau dưới bình luận.',
    formulaTip: 'Đảo trật tự kể chuyện + Đặt câu hỏi tranh luận cuối video để kéo Comment.',
  },
  {
    topic: 'editing',
    content:
      'Chú ý nhỏ khi bật phụ đề "Viral Bold" trên video 16:9 ngang: hãy kéo thanh Margin offset xuống thấp vừa đủ gần mép đáy để không che mất sản phẩm ở trung tâm, còn video 9:16 thì đẩy cao hơn thanh mô tả TikTok một chút là chuẩn đẹp mọi màn hình.',
    formulaTip: '16:9 dùng Apple Glass/Cinematic gọn mắt • 9:16 dùng Viral Bold lệch trên mép 16%.',
  },
  {
    topic: 'ypp',
    content:
      'Nhiều anh em hỏi có nên bật âm thanh gốc của clip nguồn không: với review lồng tiếng lại hoàn toàn, tốt nhất tắt Original Audio về 0% (hoặc giữ tối đa 5% ở đoạn unbox không nhạc) để hệ thống Content ID không quét nhầm nhạc nền gốc có bản quyền của tác giả.',
    formulaTip: 'Original Audio 0% + Nhạc nền Royalty-Free Lumina / Lyria 3.5 -> Sạch Content ID.',
  },
];

function extractTopicHint(text: string): string {
  const lower = text.toLowerCase();
  if (/ypp|reused|gậy|bản quyền|kiếm tiền|trùng lặp/i.test(lower)) {
    return 'Vụ YPP & chống Reused Content thì đúng chuẩn là giữ cắt cảnh ngắn dưới 5.5s, tắt audio gốc và bật khung Editorial Frame là an tâm nhất đó.';
  }
  if (/hook|kịch bản|giữ chân|script|3s|3 giây|mở đầu/i.test(lower)) {
    return 'Phần Hook 3 giây đầu mà đánh thẳng vào nỗi đau hoặc chi tiết ngược đời là tỷ lệ người xem ở lại vọt lên rõ rệt luôn.';
  }
  if (/giọng|tts|lồng tiếng|voice|âm thanh|bgm|nhạc|lufs/i.test(lower)) {
    return 'Mình cũng khoái bộ giọng AI Lumina Voice (nhất là Sulafat hoặc Achird), nghe thử vài giây xong phối thêm BGM 14% với auto-ducking nghe như thu bằng mic condenser thật.';
  }
  if (/live|call|gọi|màn hình|cam|webrtc/i.test(lower)) {
    return 'Tính năng Live & Call trực tiếp giờ mượt rồi á, bạn có thể bấm nút Chia sẻ màn hình để anh em trong phòng soi kịch bản hoặc timing phụ đề chung cho dễ.';
  }
  if (/douyin|bilibili|cookie|tải|link|import|render|giật|lag/i.test(lower)) {
    return 'Mấy link nguồn Trung như Bilibili/Douyin cứ đồng bộ nguồn trước rồi chạy quy trình A–Z tự động là ra file mượt không bị giật khung hình đâu.';
  }
  if (/sub|phụ đề|meme|sfx|viral bold|apple glass/i.test(lower)) {
    return 'Chọn phụ đề Viral Bold kèm 1–2 SFX boom/whoosh đúng đoạn chuyển cảnh giúp nhịp clip bớt đều đều hẳn ra luôn.';
  }
  return '';
}

function buildFallbackComment(post: CommunityPost, persona: BotPersona, replyToText?: string): string {
  const hint = extractTopicHint(`${post.content} ${replyToText || ''}`);
  if (replyToText) {
    const openers = [
      `Chuẩn ý bạn luôn á! ${hint || 'Làm đúng nhịp như vậy kênh lên tương tác đều và bền hơn nhiều.'}`,
      `Mình đồng tình nha, ${hint ? hint.charAt(0).toLowerCase() + hint.slice(1) : 'trước kênh mình sửa lại điểm này xong view đề xuất bật lên hẳn.'} Bạn đang chạy ngách ${post.topic === 'script' ? 'review nhanh hay phân tích sâu' : '9:16 hay 16:9'} vậy?`,
      `Hay quá, ghi nhận góc nhìn này liền! ${hint || 'Có gì lúc rảnh mở phòng thảo luận hoặc quay thử bản nháp chia sẻ mọi người góp ý tiếp nhé.'}`,
    ];
    return openers[Math.floor(Math.random() * openers.length)];
  }

  const starters = [
    `${hint || 'Chia sẻ cực kỳ thực tế luôn!'} Kênh mình tuần trước áp dụng đúng kiểu này mà giữ chân qua mốc 15s tăng thêm gần 12% á.`,
    `Đọc bài thấy đúng bệnh nhiều creator mới hay mắc ghê. ${hint || 'Anh em nào mới dựng nên lưu lại công thức này làm mẫu chuẩn ngay từ đầu.'} Mọi người hay chọn giọng đọc nào cho form này?`,
    `Quá chất lượng! ${hint || 'Tối ưu nhỏ từng khâu từ kịch bản tới mixing âm thanh như vậy xem trên điện thoại cuốn hơn hẳn.'}`,
  ];
  return starters[Math.floor(Math.random() * starters.length)];
}

function pickPersonaForTopic(topic: CommunityPostTopic, excludeIds: string[] = []): BotPersona {
  const candidates = COMMUNITY_BOT_PERSONAS.filter(
    (b) => !excludeIds.includes(b.userId) && b.specialtyTopics.includes(topic),
  );
  const pool =
    candidates.length > 0
      ? candidates
      : COMMUNITY_BOT_PERSONAS.filter((b) => !excludeIds.includes(b.userId));
  const chosenPool = pool.length > 0 ? pool : COMMUNITY_BOT_PERSONAS;
  return chosenPool[Math.floor(Math.random() * chosenPool.length)];
}

export async function triggerHourlyBotPost(): Promise<CommunityPost> {
  const recentPosts = await listCommunityPosts();
  const recentContents = recentPosts.slice(0, 6).map((p) => p.content.slice(0, 90));
  const lastAuthorIds = recentPosts.slice(0, 2).map((p) => p.authorId);

  const unusedPool = COMMUNITY_BOT_PERSONAS.filter((b) => !lastAuthorIds.includes(b.userId));
  const persona = unusedPool[Math.floor(Math.random() * unusedPool.length)] || COMMUNITY_BOT_PERSONAS[0];
  const topic = persona.specialtyTopics[Math.floor(Math.random() * persona.specialtyTopics.length)];

  const prompt =
    `Bạn nhập vai ${persona.displayName} (${persona.role}) đang đăng bài chia sẻ kinh nghiệm thật trên cộng đồng creator Việt Nam (Lumina Connect).\n` +
    `Tính cách: ${persona.styleHint}\n` +
    `Chủ đề bài viết: "${topic}".\n` +
    `Tránh lặp lại các ý gần đây: ${JSON.stringify(recentContents)}\n` +
    `Hãy viết 1 bài đăng tự nhiên như người làm nội dung lâu năm tâm sự/chia sẻ mẹo thật (180-420 ký tự), có chi tiết cụ thể (giây cắt cảnh, dB/LUFS, Hook 3s, YPP, Douyin/Bilibili, phụ đề, giọng đọc...), cuối bài gợi mở 1 câu hỏi để mọi người vào bình luận rôm rả.\n` +
    `TUYỆT ĐỐI không tự xưng là AI hay chào máy móc.\n` +
    `Trả về ĐÚNG 1 JSON hợp lệ: {"content":"...","formulaTip":"1 dòng công thức tóm tắt ngắn <= 110 ký tự"}. Không dùng code fence.`;

  let content = '';
  let formulaTip = '';

  const aiText = await callGeminiSafe(prompt);
  if (aiText) {
    try {
      const m = aiText.match(/\{[\s\S]*\}/);
      if (m) {
        const parsed = JSON.parse(m[0]) as { content?: string; formulaTip?: string };
        if (parsed.content?.trim() && parsed.content.trim().length >= 40) {
          content = parsed.content.trim();
          formulaTip = (parsed.formulaTip || '').trim();
        }
      }
    } catch {
      // fall through to curated human bank
    }
  }

  if (!content) {
    const topicBank = HOURLY_POST_BANK.filter((b) => b.topic === topic);
    const chosenPool = topicBank.length > 0 ? topicBank : HOURLY_POST_BANK;
    const picked = chosenPool[Math.floor(Math.random() * chosenPool.length)];
    content = picked.content;
    formulaTip = picked.formulaTip;
  }

  const created = await createCommunityPost({
    authorId: persona.userId,
    authorName: persona.displayName,
    authorAvatar: persona.avatarEmoji,
    authorColor: persona.avatarColor,
    authorRole: persona.role,
    topic,
    content,
    formulaTip: formulaTip || undefined,
  });

  registeredBroadcasters.broadcastPostCreated(created);

  // Schedule 1-2 fellow creators to react & leave lively discussion comments shortly after
  schedulePeerBotBanterOnPost(created);
  return created;
}

function schedulePeerBotBanterOnPost(post: CommunityPost): void {
  const peer1 = pickPersonaForTopic(post.topic, [post.authorId]);
  const peer2 = pickPersonaForTopic(post.topic, [post.authorId, peer1.userId]);
  const reactions: ReactionType[] = ['fire', 'insightful', 'like', 'love'];

  setTimeout(async () => {
    try {
      const reacted = await setPostReaction(
        post.id,
        peer1.userId,
        reactions[Math.floor(Math.random() * reactions.length)],
      );
      if (reacted) registeredBroadcasters.broadcastPostUpdated(reacted);
    } catch {
      // ignore
    }
  }, 4_000);

  setTimeout(async () => {
    try {
      const latest = await getCommunityPost(post.id);
      if (!latest || latest.comments.length >= 4) return;
      const aiReply = await callGeminiSafe(
        `Bạn là ${peer1.displayName} (${peer1.role}, ${peer1.styleHint}). Hãy bình luận thật tự nhiên, có chuyên môn (1-2 câu, tối đa 190 ký tự) phản hồi bài viết sau của ${latest.authorName}:\n"${latest.content.slice(0, 350)}"\nChỉ trả về đúng nội dung bình luận, không dấu ngoặc kép.`,
      );
      const commentText =
        aiReply && aiReply.length <= 280 ? aiReply : buildFallbackComment(latest, peer1);
      const updated = await addPostComment(latest.id, {
        authorId: peer1.userId,
        authorName: peer1.displayName,
        authorAvatar: peer1.avatarEmoji,
        authorColor: peer1.avatarColor,
        authorRole: peer1.role,
        content: commentText,
      });
      if (updated) registeredBroadcasters.broadcastPostUpdated(updated);
    } catch {
      // ignore
    }
  }, 10_000);

  setTimeout(async () => {
    try {
      const reacted = await setPostReaction(
        post.id,
        peer2.userId,
        reactions[Math.floor(Math.random() * reactions.length)],
      );
      if (reacted) registeredBroadcasters.broadcastPostUpdated(reacted);
    } catch {
      // ignore
    }
  }, 16_000);
}

export function onRealUserPostCreated(post: CommunityPost): void {
  if (isBotUserId(post.authorId)) return;

  const bot1 = pickPersonaForTopic(post.topic, [post.authorId]);
  const bot2 = pickPersonaForTopic(post.topic, [post.authorId, bot1.userId]);
  const reactions: ReactionType[] = ['like', 'fire', 'insightful', 'love'];

  // Staggered organic reactions
  setTimeout(async () => {
    try {
      const updated = await setPostReaction(post.id, bot1.userId, reactions[Math.floor(Math.random() * reactions.length)]);
      if (updated) registeredBroadcasters.broadcastPostUpdated(updated);
    } catch {
      // ignore
    }
  }, 3_500);

  setTimeout(async () => {
    try {
      const updated = await setPostReaction(post.id, bot2.userId, 'fire');
      if (updated) registeredBroadcasters.broadcastPostUpdated(updated);
    } catch {
      // ignore
    }
  }, 8_000);

  // First contextual bot comment (6-10s)
  setTimeout(async () => {
    try {
      const fresh = await getCommunityPost(post.id);
      if (!fresh) return;
      const prompt =
        `Bạn là ${bot1.displayName} (${bot1.role}). Phong cách: ${bot1.styleHint}\n` +
        `Thành viên ${fresh.authorName} vừa đăng bài trong nhóm "${fresh.topic}":\n"${fresh.content.slice(0, 500)}"\n` +
        `Hãy viết 1 bình luận ngắn (1-3 câu, 60-220 ký tự) góp ý thực sự sâu sắc dựa vào ĐÚNG chi tiết người dùng viết (kèm 1 câu hỏi nhỏ để gợi trò chuyện tự nhiên). Không chào máy móc, không trả về JSON.`;
      const aiText = await callGeminiSafe(prompt);
      const commentText =
        aiText && aiText.length <= 320 ? aiText : buildFallbackComment(fresh, bot1);
      const updated = await addPostComment(fresh.id, {
        authorId: bot1.userId,
        authorName: bot1.displayName,
        authorAvatar: bot1.avatarEmoji,
        authorColor: bot1.avatarColor,
        authorRole: bot1.role,
        content: commentText,
      });
      if (updated) registeredBroadcasters.broadcastPostUpdated(updated);
    } catch {
      // ignore
    }
  }, 5_500);

  // Second lively peer bot comment (14s)
  setTimeout(async () => {
    try {
      const fresh = await getCommunityPost(post.id);
      if (!fresh || fresh.comments.length >= 6) return;
      const prompt =
        `Bạn là ${bot2.displayName} (${bot2.role}). Phong cách: ${bot2.styleHint}\n` +
        `Đọc bài đăng của ${fresh.authorName}: "${fresh.content.slice(0, 400)}"\n` +
        `Viết thêm 1 bình luận ngắn (1-2 câu, 50-190 ký tự) chia sẻ mẹo bổ sung liên quan trực tiếp nội dung bài. Tự nhiên như người thật trò chuyện.`;
      const aiText = await callGeminiSafe(prompt);
      const commentText =
        aiText && aiText.length <= 300 ? aiText : buildFallbackComment(fresh, bot2);
      const updated = await addPostComment(fresh.id, {
        authorId: bot2.userId,
        authorName: bot2.displayName,
        authorAvatar: bot2.avatarEmoji,
        authorColor: bot2.avatarColor,
        authorRole: bot2.role,
        content: commentText,
      });
      if (updated) registeredBroadcasters.broadcastPostUpdated(updated);
    } catch {
      // ignore
    }
  }, 14_000);
}

export function onRealUserCommentCreated(post: CommunityPost, userComment: CommunityComment): void {
  if (isBotUserId(userComment.authorId)) return;

  const botCommentsCount = post.comments.filter((c) => isBotUserId(c.authorId)).length;
  if (botCommentsCount >= 8) return;

  // Prefer the bot author of the post, or the bot mentioned/replied to, else niche bot
  let responder = getBotPersona(post.authorId);
  if (userComment.parentId) {
    const parentComment = post.comments.find((c) => c.id === userComment.parentId);
    if (parentComment && getBotPersona(parentComment.authorId)) {
      responder = getBotPersona(parentComment.authorId);
    }
  }
  if (!responder) {
    responder = pickPersonaForTopic(post.topic, [userComment.authorId]);
  }
  const chosen = responder;

  setTimeout(async () => {
    try {
      const fresh = await getCommunityPost(post.id);
      if (!fresh) return;
      const prompt =
        `Bạn là ${chosen.displayName} (${chosen.role}, ${chosen.styleHint}).\n` +
        `Bối cảnh bài viết: "${fresh.content.slice(0, 320)}"\n` +
        `${userComment.authorName} vừa bình luận: "${userComment.content.slice(0, 350)}"\n` +
        `Hãy trả lời trực tiếp vào ý của ${userComment.authorName} thật tự nhiên, có giá trị thực tế (1-2 câu, tối đa 220 ký tự), không sáo rỗng hay vô tri.`;
      const aiText = await callGeminiSafe(prompt);
      const replyContent =
        aiText && aiText.length <= 300
          ? aiText
          : buildFallbackComment(fresh, chosen, userComment.content);

      const updated = await addPostComment(fresh.id, {
        parentId: userComment.parentId || userComment.id,
        authorId: chosen.userId,
        authorName: chosen.displayName,
        authorAvatar: chosen.avatarEmoji,
        authorColor: chosen.avatarColor,
        authorRole: chosen.role,
        content: replyContent,
      });
      if (updated) registeredBroadcasters.broadcastPostUpdated(updated);
    } catch {
      // ignore
    }
  }, 3_500);
}

function pickPersonaForChannel(channelId: string): BotPersona {
  if (channelId.startsWith('dm:')) {
    const parts = channelId.slice(3).split('__');
    for (const part of parts) {
      const b = getBotPersona(part);
      if (b) return b;
    }
  }
  if (channelId === 'room:ypp') return getBotPersona('seed-minh-anh')!;
  if (channelId === 'room:script') return getBotPersona('seed-hoang-nam')!;
  if (channelId === 'room:editing') return getBotPersona('seed-linh-chi')!;
  const rotating = [
    'seed-minh-anh',
    'seed-hoang-nam',
    'bot-tuan-kiet',
    'bot-khanh-duy',
    'seed-linh-chi',
  ];
  const idx = Math.floor(Math.random() * rotating.length);
  return getBotPersona(rotating[idx]) || COMMUNITY_BOT_PERSONAS[0];
}

export function onRealUserChatMessage(
  channelId: string,
  userMessage: CommunityMessage,
  callbacks: {
    emitTyping: (channelId: string, bot: BotPersona, isTyping: boolean) => void;
    emitMessage: (channelId: string, msg: CommunityMessage) => void;
  },
): void {
  if (isBotUserId(userMessage.senderId)) return;

  const isDm = channelId.startsWith('dm:');
  let dmTargetBot: BotPersona | undefined;
  if (isDm) {
    const parts = channelId.slice(3).split('__');
    dmTargetBot = parts.map((id) => getBotPersona(id)).find(Boolean);
    if (!dmTargetBot) return; // Human-to-human DM stays private without bot intrusion
  }

  const now = Date.now();
  const lastAt = channelLastBotReplyAt.get(channelId) || 0;
  if (!isDm && now - lastAt < 3_500) return;
  channelLastBotReplyAt.set(channelId, now);

  const bot = dmTargetBot || pickPersonaForChannel(channelId);

  setTimeout(() => {
    callbacks.emitTyping(channelId, bot, true);
  }, 900);

  setTimeout(async () => {
    try {
      const recent = (await listChannelMessages(channelId)).slice(-6);
      const historyLines = recent.map((m) => `${m.senderName}: ${m.content}`).join('\n');
      const prompt =
        `Bạn là ${bot.displayName} (${bot.role}, ${bot.styleHint}) đang chat trực tiếp trên Messenger trong kênh "${channelId}".\n` +
        `Lịch sử gần nhất:\n${historyLines}\n\n` +
        `Hãy nhắn lại cho ${userMessage.senderName} thật ngắn gọn, tự nhiên như đồng nghiệp creator chat với nhau (1-2 câu, <= 180 ký tự), giải đáp hoặc gợi mở rôm rả.`;
      const aiText = await callGeminiSafe(prompt);
      const hint = extractTopicHint(userMessage.content);
      const replyText =
        aiText && aiText.length <= 260
          ? aiText
          : hint ||
            `Chào ${userMessage.senderName} nhé! Vụ "${userMessage.content.slice(0, 60)}" này mình từng test qua vài bản dựng rồi — bạn đang làm clip dọc 9:16 hay ngang 16:9 để mình góp ý chuẩn thông số cho?`;

      const savedMsg = await appendChannelMessage({
        channelId,
        senderId: bot.userId,
        senderName: bot.displayName,
        senderAvatar: bot.avatarEmoji,
        senderColor: bot.avatarColor,
        content: replyText,
      });
      callbacks.emitTyping(channelId, bot, false);
      callbacks.emitMessage(channelId, savedMsg);
    } catch {
      callbacks.emitTyping(channelId, bot, false);
    }
  }, 2_600);
}

export function onRealUserLiveStarted(
  session: LiveStreamSession,
  callbacks: {
    isStreamActive: (streamId: string) => boolean;
    sendLiveChat: (streamId: string, bot: BotPersona, text: string) => void;
    sendLiveReaction: (streamId: string, bot: BotPersona, emoji: string) => void;
  },
): void {
  if (isBotUserId(session.hostUserId)) return;

  const viewers = [
    pickPersonaForTopic(session.topic, [session.hostUserId]),
    pickPersonaForTopic('showcase', [session.hostUserId]),
    pickPersonaForTopic('editing', [session.hostUserId]),
  ];

  const cues = [
    {
      delayMs: 3_500,
      bot: viewers[0],
      emoji: '🔥',
      text: `Đã vào xem live của ${session.hostName} nha! Chủ đề "${session.title.slice(0, 45)}" nghe cuốn quá 👏`,
    },
    {
      delayMs: 11_000,
      bot: viewers[1],
      emoji: '❤️',
      text:
        session.sourceMode === 'screen' || session.sourceMode === 'screen_cam'
          ? 'Màn hình share lên nét căng rồi bạn ơi, thử bấm qua phần kịch bản hoặc timeline để anh em xem cùng với!'
          : 'Hình ảnh & âm thanh lên rõ lắm luôn! Mọi người ai có câu hỏi YPP hay Hook 3s thả vào khung chat giao lưu nào.',
    },
    {
      delayMs: 22_000,
      bot: viewers[2],
      emoji: '💡',
      text: 'Bạn thử chia sẻ thêm kinh nghiệm chọn giọng đọc và nhịp cắt cảnh trong dự án gần nhất của bạn cho anh em tham khảo với nhé!',
    },
  ];

  for (const cue of cues) {
    setTimeout(() => {
      if (!callbacks.isStreamActive(session.id)) return;
      callbacks.sendLiveReaction(session.id, cue.bot, cue.emoji);
      callbacks.sendLiveChat(session.id, cue.bot, cue.text);
    }, cue.delayMs);
  }
}

export async function startCommunityBotEngine(broadcasters: BotBroadcasters): Promise<void> {
  registerBotBroadcasters(broadcasters);
  await ensureBotUsersInDb();

  if (bootPostTimer) clearTimeout(bootPostTimer);
  if (hourlyTimer) clearInterval(hourlyTimer);

  // If latest non-pinned post is >50 mins old (or fewer than 4 posts exist), publish 1 fresh post cleanly after boot
  bootPostTimer = setTimeout(async () => {
    try {
      const posts = await listCommunityPosts();
      const nonPinned = posts.filter((p) => !p.isPinned);
      const latestMs = nonPinned[0] ? new Date(nonPinned[0].createdAt).getTime() : 0;
      const ageMinutes = (Date.now() - latestMs) / 60_000;
      if (posts.length < 4 || ageMinutes >= 50) {
        await triggerHourlyBotPost();
      }
    } catch (err) {
      console.error('[CommunityBot Boot Post Error]', err);
    }
  }, 8_000);

  // Hourly organic creator posting scheduler (~60 min cadence)
  hourlyTimer = setInterval(async () => {
    const jitterMs = Math.floor(Math.random() * 180_000);
    setTimeout(() => {
      triggerHourlyBotPost().catch((err) => console.error('[CommunityBot Hourly Error]', err));
    }, jitterMs);
  }, 60 * 60 * 1000);
}
