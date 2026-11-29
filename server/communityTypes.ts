import type { AspectRatio, NicheType, OutputLanguage, SubtitlePreset, ToneType } from './types.js';

export type CommunityTopic = 'all' | 'ypp' | 'script' | 'editing' | 'showcase' | 'qa';
export type CommunityPostTopic = Exclude<CommunityTopic, 'all'>;
export type ReactionType = 'like' | 'love' | 'fire' | 'haha' | 'insightful';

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

export interface CommunityDbState {
  profiles: CommunityProfile[];
  posts: CommunityPost[];
  messages: Record<string, CommunityMessage[]>;
}
