import type {
  AttachedProjectCard,
  CommunityMessage,
  CommunityPost,
  CommunityPostTopic,
  CommunityProfile,
  CommunityTopic,
  GroupCallRoom,
  LiveStreamSession,
  OnlineUser,
  ReactionType,
} from '../types';

const AUTH_TOKEN_KEY = 'lumina_auth_token_v1';

async function requestCommunityJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers || {});
  try {
    const tok = localStorage.getItem(AUTH_TOKEN_KEY);
    if (tok && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${tok}`);
    }
  } catch {
    // ignore storage errors
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'same-origin',
  });

  if (res.headers.get('X-Lumina-Quota-Updated') === '1' && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('lumina:quota-refresh'));
  }

  const rawText = await res.text();
  let data: (T & { ok?: boolean; code?: string; quota?: unknown; message?: string }) | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as T & {
        ok?: boolean;
        code?: string;
        quota?: unknown;
        message?: string;
      };
    } catch {
      throw new Error(`Phản hồi không hợp lệ từ server (${res.status}).`);
    }
  }
  if (!res.ok) {
    if (res.status === 401 && data?.code === 'AUTH_REQUIRED' && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('lumina:auth-required', { detail: { message: data.message } }),
      );
    }
    if (res.status === 429 && data?.quota && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('lumina:quota-updated', { detail: data.quota }));
    }
    throw new Error(data?.message || `Yêu cầu cộng đồng thất bại (${res.status}).`);
  }
  if (!data) {
    throw new Error('Server trả về phản hồi rỗng.');
  }
  return data;
}

export function getCommunityWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/community`;
}

export function buildDmChannelId(userA: string, userB: string): string {
  const [first, second] = [userA, userB].sort();
  return `dm:${first}__${second}`;
}

export const communityApi = {
  getIceServers: () =>
    requestCommunityJson<{
      ok: boolean;
      iceServers: RTCIceServer[];
    }>('/api/community/ice-servers'),

  bootstrap: () =>
    requestCommunityJson<{
      ok: boolean;
      posts: CommunityPost[];
      onlineUsers: OnlineUser[];
      liveStreams: LiveStreamSession[];
      groupRooms: GroupCallRoom[];
      generalMessages: CommunityMessage[];
    }>('/api/community/bootstrap'),

  saveProfile: (profile: CommunityProfile) =>
    requestCommunityJson<{ ok: boolean; profile: CommunityProfile }>('/api/community/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    }),

  listPosts: (params?: { topic?: CommunityTopic; q?: string }) => {
    const qs = new URLSearchParams();
    if (params?.topic && params.topic !== 'all') qs.set('topic', params.topic);
    if (params?.q?.trim()) qs.set('q', params.q.trim());
    const qStr = qs.toString();
    return requestCommunityJson<{ ok: boolean; posts: CommunityPost[] }>(
      `/api/community/posts${qStr ? `?${qStr}` : ''}`,
    );
  },

  createPost: (body: {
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
  }) =>
    requestCommunityJson<{ ok: boolean; post: CommunityPost }>('/api/community/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  deletePost: (postId: string, userId: string) =>
    requestCommunityJson<{ ok: boolean; deletedId: string }>(
      `/api/community/posts/${encodeURIComponent(postId)}?userId=${encodeURIComponent(userId)}`,
      { method: 'DELETE' },
    ),

  reactPost: (postId: string, userId: string, reaction: ReactionType) =>
    requestCommunityJson<{ ok: boolean; post: CommunityPost }>(
      `/api/community/posts/${encodeURIComponent(postId)}/react`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, reaction }),
      },
    ),

  bookmarkPost: (postId: string, userId: string) =>
    requestCommunityJson<{ ok: boolean; post: CommunityPost }>(
      `/api/community/posts/${encodeURIComponent(postId)}/bookmark`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      },
    ),

  addComment: (
    postId: string,
    body: {
      parentId?: string;
      authorId: string;
      authorName: string;
      authorAvatar: string;
      authorColor: string;
      authorAvatarUrl?: string;
      authorRole: string;
      content: string;
    },
  ) =>
    requestCommunityJson<{ ok: boolean; post: CommunityPost }>(
      `/api/community/posts/${encodeURIComponent(postId)}/comments`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    ),

  toggleCommentLike: (postId: string, commentId: string, userId: string) =>
    requestCommunityJson<{ ok: boolean; post: CommunityPost }>(
      `/api/community/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/like`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      },
    ),

  getMessages: (channelId: string) =>
    requestCommunityJson<{ ok: boolean; messages: CommunityMessage[] }>(
      `/api/community/messages/${encodeURIComponent(channelId)}`,
    ),

  uploadMedia: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return requestCommunityJson<{
      ok: boolean;
      url: string;
      mediaType: 'image' | 'video' | 'audio';
      fileName?: string;
    }>('/api/community/upload', { method: 'POST', body: form });
  },

  generateAiDraft: (body: {
    topic: CommunityPostTopic;
    projectTitle?: string;
    niche?: string;
    complianceScore?: number;
    subtitlePreset?: string;
  }) =>
    requestCommunityJson<{ ok: boolean; usedAi: boolean; content: string; formulaTip: string }>(
      '/api/community/ai-draft',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    ),
};
