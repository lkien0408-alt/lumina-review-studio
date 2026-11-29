export type AspectRatio = '9:16' | '16:9';

export type OutputLanguage =
  | 'vi-VN'
  | 'en-US'
  | 'en-GB'
  | 'zh-CN'
  | 'ja-JP'
  | 'ko-KR'
  | 'th-TH'
  | 'id-ID'
  | 'es-ES'
  | 'fr-FR'
  | 'de-DE';

export type SourceRegion = 'CN' | 'GLOBAL' | 'US' | 'JP' | 'KR' | 'VN' | 'EU';

export type NicheType =
  | 'food'
  | 'tech'
  | 'movie'
  | 'lifestyle'
  | 'gadget'
  | 'story'
  | 'ai_science'
  | 'gaming'
  | 'travel'
  | 'fashion'
  | 'auto'
  | 'sports';

export type ToneType = 'friendly' | 'witty' | 'cinematic' | 'deep_analysis';
export type EmotionType = 'neutral' | 'excited' | 'curious' | 'warm' | 'critical' | 'reflective';
export type TtsEngine = 'gemini' | 'edge' | 'elevenlabs';
export type BgmPresetId = 'none' | 'apple-minimal' | 'lofi-chill' | 'tech-pulse' | 'lyria-ai' | 'custom';
export type SubtitlePreset = 'apple_glass' | 'viral_bold' | 'cinematic' | 'neon_pop';
export type MemeSfxId = 'none' | 'boom' | 'whoosh' | 'ding' | 'alert' | 'pop';
export type MemePosition = 'top_right' | 'top_left' | 'bottom_right' | 'center_pop';

export interface MediaInfo {
  duration: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  codec: string;
  sizeBytes: number;
}

export interface SceneItem {
  id: string;
  order: number;
  clipStart: number;
  clipEnd: number;
  narration: string;
  emotion: EmotionType;
  overlayHeadline: string;
  editorialAngle: string;
  scoreTag?: string;
  memeText?: string;
  memeImageId?: string;
  memeImagePath?: string;
  memeImageUrl?: string;
  memePosition?: MemePosition;
  sfx?: MemeSfxId;
  audioUrl?: string;
  audioDuration?: number;
  startSec?: number;
  endSec?: number;
}

export interface ViralTitleVariant {
  title: string;
  style: string;
  score: number;
}

export interface SeoMetadata {
  youtubeTitle: string;
  youtubeDescription: string;
  youtubeTags: string[];
  tiktokCaption: string;
  tiktokHashtags: string[];
  detectedChineseContext: string;
  viralHook?: string;
  viralTitleVariants?: ViralTitleVariant[];
  pinnedComment?: string;
  thumbnailText?: string;
}

export interface VoiceConfig {
  engine: TtsEngine;
  voiceId: string;
  voiceLabel: string;
  stylePrompt: string;
  rate: string;
  pitch: string;
  vocalMastering: boolean;
}

export interface MixConfig {
  voiceVolume: number;
  bgmPreset: BgmPresetId;
  bgmLabel: string;
  bgmUrl?: string;
  bgmIsRoyaltyFree: boolean;
  bgmVolume: number;
  originalAudioVolume: number;
  autoDucking: boolean;
}

export interface VisualConfig {
  aspectRatio: AspectRatio;
  editorialFrame: boolean;
  burnSubtitles: boolean;
  showTopPill: boolean;
  showSceneHeadline: boolean;
  subtleMirror: boolean;
  channelName: string;
  reviewBadge: string;
  subtitleScale: number;
}

export interface ProRenderConfig {
  encoder: 'auto' | 'libx264' | 'h264_nvenc' | 'h264_qsv' | 'h264_amf';
  preset: 'ultrafast' | 'veryfast' | 'fast' | 'medium';
  crf: number;
  fps: 24 | 30 | 60;
  clipCapSec: number;
  brightness: number;
  contrast: number;
  saturation: number;
  vignette: boolean;
  subtitlePreset: SubtitlePreset;
  subtitleMarginOffset: number;
}

export interface ProAudioConfig {
  warmthDb: number;
  presenceDb: number;
  deEssDb: number;
  loudnormTarget: -14 | -16;
  duckingRatio: number;
}

export interface ComplianceCheck {
  id: string;
  label: string;
  passed: boolean;
  score: number;
  maxScore: number;
  detail: string;
  fixHint: string;
}

export interface ComplianceReport {
  score: number;
  grade: 'Sẵn sàng kiếm tiền' | 'Cần tinh chỉnh' | 'Rủi ro cao';
  summary: string;
  checks: ComplianceCheck[];
  disclaimer: string;
}

export interface ComplianceConfig {
  discloseSyntheticMedia: boolean;
  creatorNotes: string;
}

export interface Project {
  id: string;
  title: string;
  platform: string;
  sourceRegion: SourceRegion;
  sourceUrl: string;
  uploader?: string;
  sourceUrlPath: string;
  mediaInfo: MediaInfo;
  outputLanguage: OutputLanguage;
  niche: NicheType;
  tone: ToneType;
  targetFormat: AspectRatio;
  scenes: SceneItem[];
  seo: SeoMetadata;
  voiceConfig: VoiceConfig;
  mixConfig: MixConfig;
  visualConfig: VisualConfig;
  proRender: ProRenderConfig;
  proAudio: ProAudioConfig;
  complianceConfig: ComplianceConfig;
  fullVoiceoverUrl?: string;
  fullVoiceoverDuration?: number;
  finalRenderUrl?: string;
  srtUrl?: string;
  lastRenderedAt?: string;
  createdAt: string;
  updatedAt: string;
  complianceScore?: number;
}

export interface VoiceOption {
  id: string;
  label: string;
  engine: TtsEngine;
  languages: OutputLanguage[] | ['ALL'];
  gender: 'female' | 'male';
  badge: string;
  description: string;
}

export interface BgmTrackOption {
  id: BgmPresetId;
  label: string;
  description: string;
  royaltyFree: boolean;
  url?: string;
}

export interface RenderStatus {
  projectId: string;
  status: 'idle' | 'rendering' | 'done' | 'error';
  progress: number;
  message: string;
  finalRenderUrl?: string;
  srtUrl?: string;
  error?: string;
}

export interface ExpressRunStatus {
  projectId: string;
  stage: 'idle' | 'script' | 'voice' | 'compliance' | 'render' | 'publish' | 'done' | 'error';
  stepIndex: number;
  progress: number;
  message: string;
  error?: string;
}

export interface ServerAzJob {
  jobId: string;
  projectId?: string;
  stage: 'queued' | 'importing' | 'script' | 'voice' | 'compliance' | 'render' | 'publish' | 'done' | 'error';
  stepIndex: number;
  progress: number;
  message: string;
  error?: string;
  startedAt: string;
  updatedAt: string;
}

export interface PublishJob {
  id: string;
  projectId: string;
  projectTitle: string;
  platform: 'youtube' | 'tiktok';
  mode: 'now' | 'schedule';
  scheduledAt?: string;
  status: 'scheduled' | 'uploading' | 'published' | 'failed' | 'cancelled';
  privacyStatus: 'public' | 'unlisted' | 'private';
  tiktokMode?: 'inbox_draft' | 'direct_post';
  remoteId?: string;
  remoteUrl?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MemeAsset {
  id: string;
  label: string;
  filePath: string;
  url: string;
  createdAt: string;
}

export interface SfxPreset {
  id: MemeSfxId;
  label: string;
  description: string;
}

export interface HotVideoItem {
  id: string;
  title: string;
  url: string;
  platform: string;
  region: SourceRegion;
  topic: string;
  uploader: string;
  duration: number;
  viewCount: number;
  thumbnail: string;
  heatScore: number;
}

export interface AutoPilotConfig {
  enabled: boolean;
  topics: NicheType[];
  regions: SourceRegion[];
  customKeywords: string;
  durationFilter: 'any' | 'short' | 'long';
  outputLanguage: OutputLanguage;
  targetFormat: AspectRatio;
  tone: ToneType;
  voiceEngine: TtsEngine;
  voiceId: string;
  subtitlePreset: SubtitlePreset;
  autoInsertMemes: boolean;
  bgmPreset: BgmPresetId;
  targetPlatforms: Array<'youtube' | 'tiktok'>;
  privacyStatus: 'public' | 'unlisted' | 'private';
  tiktokMode: 'inbox_draft' | 'direct_post';
  minComplianceScore: number;
  intervalHours: number;
  maxVideosPerRun: number;
  lastRunAt?: string;
}

export interface AutoPilotRunLog {
  id: string;
  startedAt: string;
  finishedAt?: string;
  status: 'running' | 'completed' | 'failed';
  discoveredCount: number;
  processedCount: number;
  publishedCount: number;
  summary: string;
  details: string[];
}

export type UserPlan = 'guest' | 'free' | 'pro' | 'admin';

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

export interface DatabaseHealthSnapshot {
  ok: boolean;
  dialect: 'postgres' | 'sqlite';
  label: string;
  tables: number;
  latencyMs: number;
  counts: {
    users: number;
    realUsers: number;
    bots: number;
    posts: number;
    comments: number;
    messages: number;
    projects: number;
  };
}

export interface PublicStats {
  ok: boolean;
  dbDialect: 'postgres' | 'sqlite';
  dbLabel: string;
  realUsers: number;
  totalCreators: number;
  posts: number;
  comments: number;
  messages: number;
  projects: number;
  onlineNow: number;
  aiBuiltInReady: boolean;
}

export interface PublicSettings {
  hasGeminiKey: boolean;
  aiBuiltInReady?: boolean;
  aiModelLabel?: string;
  geminiKeyPreview: string;
  hasElevenLabsKey: boolean;
  elevenLabsKeyPreview: string;
  hasServerCookies?: boolean;
  isCloudServer?: boolean;
  youtubeConfigured: boolean;
  youtubeConnected: boolean;
  youtubeClientIdPreview: string;
  youtubeRedirectUri: string;
  youtubeChannel?: {
    channelTitle?: string;
    channelId?: string;
    channelAvatar?: string;
    channelHandle?: string;
    channelUrl?: string;
    connectionMode?: 'oauth' | 'channel_link';
  };
  tiktokConfigured: boolean;
  tiktokConnected: boolean;
  tiktokClientKeyPreview: string;
  tiktokRedirectUri: string;
  tiktokAccount?: {
    displayName?: string;
    openId?: string;
    avatarUrl?: string;
    handle?: string;
    profileUrl?: string;
    connectionMode?: 'oauth' | 'channel_link';
  };
}

export interface AiOptimizationReport {
  improvements: string[];
  scoreBefore: number;
  scoreAfter: number;
  retentionBoostPct: number;
  usedAi: boolean;
  modelUsed: string;
  summary: string;
}

export interface AutoPilotAiTuneResult {
  config: AutoPilotConfig;
  changes: string[];
  usedAi: boolean;
  summary: string;
}

export interface HealthResponse {
  ok: boolean;
  capabilities: {
    ffmpeg: boolean;
    ffprobe: boolean;
    python: boolean;
    ytDlp: boolean;
    edgeTts: boolean;
    gtts: boolean;
    encoders: Array<{ id: string; label: string; available: boolean }>;
  };
  database?: DatabaseHealthSnapshot | null;
  settings: PublicSettings;
  projectCount: number;
}

export const LANGUAGE_OPTIONS: Array<{
  code: OutputLanguage;
  label: string;
  flag: string;
  defaultEdgeVoice: string;
}> = [
  { code: 'vi-VN', label: 'Tiếng Việt', flag: '🇻🇳', defaultEdgeVoice: 'vi-VN-HoaiMyNeural' },
  { code: 'en-US', label: 'English (US)', flag: '🇺🇸', defaultEdgeVoice: 'en-US-AriaNeural' },
  { code: 'en-GB', label: 'English (UK)', flag: '🇬🇧', defaultEdgeVoice: 'en-GB-SoniaNeural' },
  { code: 'zh-CN', label: '中文 (Trung)', flag: '🇨🇳', defaultEdgeVoice: 'zh-CN-XiaoxiaoNeural' },
  { code: 'ja-JP', label: '日本語 (Nhật)', flag: '🇯🇵', defaultEdgeVoice: 'ja-JP-NanamiNeural' },
  { code: 'ko-KR', label: '한국어 (Hàn)', flag: '🇰🇷', defaultEdgeVoice: 'ko-KR-SunHiNeural' },
  { code: 'th-TH', label: 'ไทย (Thái)', flag: '🇹🇭', defaultEdgeVoice: 'th-TH-PremwadeeNeural' },
  { code: 'id-ID', label: 'Indonesia', flag: '🇮🇩', defaultEdgeVoice: 'id-ID-GadisNeural' },
  { code: 'es-ES', label: 'Español', flag: '🇪🇸', defaultEdgeVoice: 'es-ES-ElviraNeural' },
  { code: 'fr-FR', label: 'Français', flag: '🇫🇷', defaultEdgeVoice: 'fr-FR-DeniseNeural' },
  { code: 'de-DE', label: 'Deutsch', flag: '🇩🇪', defaultEdgeVoice: 'de-DE-KatjaNeural' },
];

export const NICHE_OPTIONS: Array<{ id: NicheType; label: string }> = [
  { id: 'gadget', label: 'Đồ Trend & Gia Dụng' },
  { id: 'tech', label: 'Công Nghệ & Thiết Bị' },
  { id: 'food', label: 'Ẩm Thực & Đường Phố' },
  { id: 'movie', label: 'Review Phim & Kịch' },
  { id: 'ai_science', label: 'AI, Robot & Khoa Học' },
  { id: 'lifestyle', label: 'Đời Sống & Vlog' },
  { id: 'story', label: 'Câu Chuyện & Xã Hội' },
  { id: 'gaming', label: 'Gaming & Đồ Họa' },
  { id: 'travel', label: 'Du Lịch & Khám Phá' },
  { id: 'fashion', label: 'Thời Trang & Style' },
  { id: 'auto', label: 'Siêu Xe & Xe Điện' },
  { id: 'sports', label: 'Thể Thao & Kỹ Năng' },
];

export const REGION_OPTIONS: Array<{ id: SourceRegion; label: string; flag: string }> = [
  { id: 'CN', label: 'Trung Quốc (Douyin/Bilibili)', flag: '🇨🇳' },
  { id: 'GLOBAL', label: 'Toàn Cầu (YouTube/TikTok)', flag: '🌍' },
  { id: 'US', label: 'Mỹ & Âu Mỹ', flag: '🇺🇸' },
  { id: 'JP', label: 'Nhật Bản', flag: '🇯🇵' },
  { id: 'KR', label: 'Hàn Quốc', flag: '🇰🇷' },
  { id: 'VN', label: 'Việt Nam', flag: '🇻🇳' },
  { id: 'EU', label: 'Châu Âu', flag: '🇪🇺' },
];

export const SUBTITLE_PRESETS: Array<{
  id: SubtitlePreset;
  label: string;
  desc: string;
  previewClass: string;
}> = [
  {
    id: 'apple_glass',
    label: 'Apple Glass',
    desc: 'Nền mờ thanh lịch tối giản',
    previewClass: 'bg-black/75 text-white border border-white/20 rounded-lg',
  },
  {
    id: 'viral_bold',
    label: 'Viral Shorts',
    desc: 'Vàng rực viền đậm cực bắt mắt',
    previewClass: 'text-[#FFD60A] font-extrabold drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]',
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    desc: 'Chữ mảnh điện ảnh không khung',
    previewClass: 'text-white/95 font-medium tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]',
  },
  {
    id: 'neon_pop',
    label: 'Neon Pop',
    desc: 'Xanh neon tương phản mạnh',
    previewClass: 'bg-[#120A1E]/90 text-[#66FF88] font-bold border border-[#66FF88]/40 rounded-lg',
  },
];

// ===== Lumina Connect Community Types =====

export type CommunityTopic = 'all' | 'ypp' | 'script' | 'editing' | 'showcase' | 'qa';
export type CommunityPostTopic = Exclude<CommunityTopic, 'all'>;
export type ReactionType = 'like' | 'love' | 'fire' | 'haha' | 'insightful';

export interface AuthUser {
  userId: string;
  username: string;
  email: string;
  displayName: string;
  role: string;
  bio: string;
  avatarEmoji: string;
  avatarColor: string;
  avatarUrl?: string;
  coverGradient: string;
  plan?: UserPlan;
  isGuest: boolean;
  createdAt: string;
  lastSeenAt: string;
}

export interface CommunityProfile {
  userId: string;
  displayName: string;
  avatarEmoji: string;
  avatarColor: string;
  avatarUrl?: string;
  role: string;
  bio: string;
  isBot?: boolean;
  lastSeenAt: string;
  createdAt: string;
}

export interface OnlineUser extends CommunityProfile {
  socketId: string;
  status: 'online' | 'in_call' | 'live' | 'in_room';
  isBot?: boolean;
}

export interface AttachedProjectCard {
  projectId: string;
  title: string;
  finalRenderUrl?: string;
  sourceUrlPath?: string;
  complianceScore?: number;
  outputLanguage?: OutputLanguage;
  niche?: NicheType;
  tone?: ToneType;
  targetFormat?: AspectRatio;
  subtitlePreset?: SubtitlePreset;
  hookSample?: string;
}

export interface CommunityComment {
  id: string;
  postId: string;
  parentId?: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  authorColor: string;
  authorAvatarUrl?: string;
  authorRole: string;
  content: string;
  likes: string[];
  createdAt: string;
}

export interface CommunityPost {
  id: string;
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
  reactions: Record<ReactionType, string[]>;
  comments: CommunityComment[];
  bookmarks: string[];
  isPinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityMessage {
  id: string;
  channelId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  senderColor: string;
  content: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio';
  mediaName?: string;
  createdAt: string;
}

export interface LiveChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  senderColor: string;
  text: string;
  createdAt: string;
}

export interface LiveStreamSession {
  id: string;
  hostUserId: string;
  hostSocketId: string;
  hostName: string;
  hostAvatar: string;
  hostColor: string;
  hostAvatarUrl?: string;
  hostRole: string;
  title: string;
  topic: CommunityPostTopic;
  sourceMode: 'camera' | 'screen' | 'screen_cam' | 'demo';
  viewerCount: number;
  startedAt: string;
  endsAt?: string;
  maxDurationSec?: number;
  isPaused?: boolean;
  pausedAt?: string;
  pauseReason?: string;
  recentMessages: LiveChatMessage[];
}

export interface GroupRoomParticipant {
  socketId: string;
  userId: string;
  displayName: string;
  avatarEmoji: string;
  avatarColor: string;
  avatarUrl?: string;
  role: string;
  micOn: boolean;
  camOn: boolean;
}

export interface GroupCallRoom {
  id: string;
  name: string;
  topic: CommunityPostTopic;
  hostUserId: string;
  hostName: string;
  participants: GroupRoomParticipant[];
  createdAt: string;
  endsAt?: string;
  maxDurationSec?: number;
}

export const COMMUNITY_TOPICS: Array<{
  id: CommunityTopic;
  label: string;
  shortLabel: string;
  emoji: string;
  description: string;
}> = [
  { id: 'all', label: 'Tất cả Bảng Tin', shortLabel: 'Tất cả', emoji: '🌐', description: 'Mọi bài chia sẻ mới nhất' },
  { id: 'ypp', label: 'Chiến Lược YPP', shortLabel: 'YPP', emoji: '🛡️', description: 'Lách Reused Content & bật kiếm tiền' },
  { id: 'script', label: 'Kịch Bản & Hook 3s', shortLabel: 'Kịch bản', emoji: '✍️', description: 'Mẹo mở đầu & giữ chân người xem' },
  { id: 'editing', label: 'Dựng Video & Giọng Đọc', shortLabel: 'Dựng & Voice', emoji: '🎙️', description: 'Sub Viral, Meme, BGM -14 LUFS' },
  { id: 'showcase', label: 'Thành Quả Studio', shortLabel: 'Thành quả', emoji: '🎬', description: 'Khoe video 1-Chạm & cấu hình mẫu' },
  { id: 'qa', label: 'Hỏi Đáp & Cookies', shortLabel: 'Hỏi đáp', emoji: '💬', description: 'Giải đáp nguồn tải & kỹ thuật' },
];

export const REACTION_META: Array<{ id: ReactionType; emoji: string; label: string; color: string }> = [
  { id: 'like', emoji: '👍', label: 'Thích', color: '#0071E3' },
  { id: 'love', emoji: '❤️', label: 'Yêu thích', color: '#EF4444' },
  { id: 'fire', emoji: '🔥', label: 'Quá cháy', color: '#F97316' },
  { id: 'insightful', emoji: '💡', label: 'Bổ ích', color: '#EAB308' },
  { id: 'haha', emoji: '😂', label: 'Haha', color: '#EC4899' },
];
