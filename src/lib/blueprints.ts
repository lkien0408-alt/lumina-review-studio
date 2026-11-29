import type {
  AspectRatio,
  NicheType,
  OutputLanguage,
  SourceRegion,
  SubtitlePreset,
  ToneType,
} from '../types';

export interface StudioBlueprint {
  id: string;
  name: string;
  badge: string;
  tagline: string;
  gradient: string;
  express: {
    outputLanguage: OutputLanguage;
    niche: NicheType;
    tone: ToneType;
    targetFormat: AspectRatio;
    subtitlePreset: SubtitlePreset;
    autoInsertMemes: boolean;
  };
  autopilot: {
    topics: NicheType[];
    regions: SourceRegion[];
    durationFilter: 'any' | 'short' | 'long';
    customKeywords: string;
    intervalHours: number;
    maxVideosPerRun: number;
    minComplianceScore: number;
    targetPlatforms: Array<'youtube' | 'tiktok'>;
  };
}

export const STUDIO_BLUEPRINTS: StudioBlueprint[] = [
  {
    id: 'tiktok-viral-vn',
    name: 'TikTok Viral Triệu View',
    badge: 'Nhịp nhanh • 9:16',
    tagline: 'Hook 2 giây, giọng hài bắt meme, phụ đề to rõ chuẩn lướt nhanh.',
    gradient: 'from-rose-500 via-fuchsia-500 to-indigo-500',
    express: {
      outputLanguage: 'vi-VN',
      niche: 'gadget',
      tone: 'witty',
      targetFormat: '9:16',
      subtitlePreset: 'viral_bold',
      autoInsertMemes: true,
    },
    autopilot: {
      topics: ['gadget', 'tech', 'food'],
      regions: ['CN', 'GLOBAL'],
      durationFilter: 'short',
      customKeywords: 'đồ nội địa trung, gadget unboxing, 好物测评',
      intervalHours: 6,
      maxVideosPerRun: 3,
      minComplianceScore: 85,
      targetPlatforms: ['tiktok'],
    },
  },
  {
    id: 'ypp-shorts-safe',
    name: 'YouTube Shorts Chuẩn YPP 100%',
    badge: 'Bật kiếm tiền • 9:16',
    tagline: 'Phân tích công tâm ưu/nhược điểm, cắt cảnh <= 5s, sạch bản quyền.',
    gradient: 'from-blue-500 via-cyan-500 to-emerald-500',
    express: {
      outputLanguage: 'vi-VN',
      niche: 'tech',
      tone: 'deep_analysis',
      targetFormat: '9:16',
      subtitlePreset: 'apple_glass',
      autoInsertMemes: true,
    },
    autopilot: {
      topics: ['tech', 'ai_science'],
      regions: ['CN', 'US', 'GLOBAL'],
      durationFilter: 'short',
      customKeywords: 'tech review 2026, ai gadget, 科技开箱',
      intervalHours: 6,
      maxVideosPerRun: 2,
      minComplianceScore: 90,
      targetPlatforms: ['youtube'],
    },
  },
  {
    id: 'deep-tech-16-9',
    name: 'Review Chuyên Sâu 16:9',
    badge: 'YouTube Dài • 16:9',
    tagline: 'Phong cách điện ảnh sâu sắc, bố cục ngang 16:9 giữ chân người xem lâu.',
    gradient: 'from-indigo-500 via-purple-500 to-sky-500',
    express: {
      outputLanguage: 'vi-VN',
      niche: 'ai_science',
      tone: 'cinematic',
      targetFormat: '16:9',
      subtitlePreset: 'cinematic',
      autoInsertMemes: false,
    },
    autopilot: {
      topics: ['ai_science', 'tech', 'auto'],
      regions: ['US', 'CN', 'GLOBAL'],
      durationFilter: 'any',
      customKeywords: 'future technology breakdown, robotics review',
      intervalHours: 12,
      maxVideosPerRun: 2,
      minComplianceScore: 90,
      targetPlatforms: ['youtube'],
    },
  },
  {
    id: 'cn-autopilot-247',
    name: 'Săn Đồ Nội Địa Trung 24/7',
    badge: 'Tự động CN → VN',
    tagline: 'Liên tục quét đồ hay & ẩm thực hot bên Trung rồi chuyển review Việt.',
    gradient: 'from-amber-500 via-orange-500 to-rose-500',
    express: {
      outputLanguage: 'vi-VN',
      niche: 'food',
      tone: 'friendly',
      targetFormat: '9:16',
      subtitlePreset: 'viral_bold',
      autoInsertMemes: true,
    },
    autopilot: {
      topics: ['gadget', 'food', 'lifestyle'],
      regions: ['CN'],
      durationFilter: 'short',
      customKeywords: '开箱测评, 好物推荐, 街头美食',
      intervalHours: 4,
      maxVideosPerRun: 3,
      minComplianceScore: 85,
      targetPlatforms: ['tiktok', 'youtube'],
    },
  },
  {
    id: 'global-english-rpm',
    name: 'Global English RPM Cao',
    badge: 'Mỹ / Quốc Tế • EN',
    tagline: 'Làm video review tiếng Anh đánh thị trường Mỹ & Toàn cầu tăng doanh thu RPM.',
    gradient: 'from-emerald-500 via-teal-500 to-blue-600',
    express: {
      outputLanguage: 'en-US',
      niche: 'tech',
      tone: 'witty',
      targetFormat: '9:16',
      subtitlePreset: 'neon_pop',
      autoInsertMemes: true,
    },
    autopilot: {
      topics: ['tech', 'ai_science', 'gaming'],
      regions: ['US', 'GLOBAL', 'JP'],
      durationFilter: 'short',
      customKeywords: 'viral tech gadget review, crazy invention',
      intervalHours: 6,
      maxVideosPerRun: 3,
      minComplianceScore: 90,
      targetPlatforms: ['youtube', 'tiktok'],
    },
  },
  {
    id: 'movie-story-vn',
    name: 'Review Phim & Kể Chuyện Cuốn',
    badge: 'Phim / Story • 9:16',
    tagline: 'Giọng kể truyền cảm sâu lắng, dẫn dắt cao trào giữ chân đến giây cuối.',
    gradient: 'from-violet-500 via-purple-500 to-fuchsia-500',
    express: {
      outputLanguage: 'vi-VN',
      niche: 'movie',
      tone: 'cinematic',
      targetFormat: '9:16',
      subtitlePreset: 'cinematic',
      autoInsertMemes: false,
    },
    autopilot: {
      topics: ['movie', 'story'],
      regions: ['KR', 'JP', 'CN', 'US'],
      durationFilter: 'any',
      customKeywords: 'movie recap breakdown, cinema storytelling, 影视解说',
      intervalHours: 8,
      maxVideosPerRun: 2,
      minComplianceScore: 88,
      targetPlatforms: ['youtube', 'tiktok'],
    },
  },
];
