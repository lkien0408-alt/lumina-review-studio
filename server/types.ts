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

export interface WordTiming {
  text: string;
  offsetSec: number;
  durationSec: number;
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
  audioPath?: string;
  audioDuration?: number;
  startSec?: number;
  endSec?: number;
  words?: WordTiming[];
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
  bgmPath?: string;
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
  sourcePath: string;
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
  fullVoiceoverPath?: string;
  fullVoiceoverUrl?: string;
  fullVoiceoverDuration?: number;
  finalRenderPath?: string;
  finalRenderUrl?: string;
  srtPath?: string;
  srtUrl?: string;
  lastRenderedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublishJob {
  id: string;
  ownerUserId?: string;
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
  ownerUserId?: string;
  projectId?: string;
  stage: 'queued' | 'importing' | 'script' | 'voice' | 'compliance' | 'render' | 'publish' | 'done' | 'error';
  stepIndex: number;
  progress: number;
  message: string;
  error?: string;
  startedAt: string;
  updatedAt: string;
}

export interface ServerSettings {
  geminiApiKey: string;
  elevenLabsApiKey: string;
  youtubeClientId: string;
  youtubeClientSecret: string;
  youtubeRedirectUri: string;
  youtubeTokens?: {
    access_token?: string;
    refresh_token?: string;
    expiry_date?: number;
    channelTitle?: string;
    channelId?: string;
    channelAvatar?: string;
    channelHandle?: string;
    channelUrl?: string;
    connectionMode?: 'oauth' | 'channel_link';
  };
  tiktokClientKey: string;
  tiktokClientSecret: string;
  tiktokRedirectUri: string;
  tiktokTokens?: {
    access_token?: string;
    refresh_token?: string;
    expires_at?: number;
    open_id?: string;
    display_name?: string;
    avatar_url?: string;
    handle?: string;
    profileUrl?: string;
    connectionMode?: 'oauth' | 'channel_link';
  };
}

export interface PublicSettings {
  hasGeminiKey: boolean;
  aiBuiltInReady: boolean;
  aiModelLabel: string;
  geminiKeyPreview: string;
  hasElevenLabsKey: boolean;
  elevenLabsKeyPreview: string;
  hasServerCookies?: boolean;
  isCloudServer?: boolean;
  isAdminView?: boolean;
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
    connectionMode?: 'oauth';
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
    connectionMode?: 'oauth';
  };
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

export interface DatabaseState {
  projects: Project[];
  publishJobs: PublishJob[];
  memes: MemeAsset[];
  autoPilot: AutoPilotConfig;
  autoPilotLogs: AutoPilotRunLog[];
}
