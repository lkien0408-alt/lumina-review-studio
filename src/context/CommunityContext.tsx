import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { buildDmChannelId, communityApi, getCommunityWsUrl } from '../lib/communityApi';
import {
  acquireScreenStream,
  acquireScreenWithMic,
  acquireUserMedia,
  applySenderBitrateCap,
  createAvatarFallbackStream,
  createDemoLiveStream,
  createNoiseLockedStream,
  createPeerConnection,
  createPipLiveStream,
  loadIceServers,
  playIncomingRingtone,
  stopMediaStream,
  type NoiseLockHandle,
} from '../lib/webrtc';
import type {
  AttachedProjectCard,
  CommunityMessage,
  CommunityPost,
  CommunityPostTopic,
  CommunityProfile,
  CommunityTopic,
  GroupCallRoom,
  LiveChatMessage,
  LiveStreamSession,
  OnlineUser,
  ReactionType,
} from '../types';
import { useAuth } from './AuthContext';
import { useStudio } from './StudioContext';

const LOCAL_PROFILE_KEY = 'lumina_community_profile_v1';
const TAB_PROFILE_KEY = 'lumina_tab_identity_v1';

const AVATAR_EMOJIS = ['🦊', '⚡', '🎬', '🎙️', '🚀', '✨', '🎧', '🐯', '🐼', '🛸'];
const AVATAR_COLORS = ['#0071E3', '#5856D6', '#10B981', '#EC4899', '#F59E0B', '#06B6D4'];

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `u-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function createFreshProfile(customName?: string): CommunityProfile {
  const num = Math.floor(1000 + Math.random() * 9000);
  const now = new Date().toISOString();
  return {
    userId: generateUuid(),
    displayName: customName || `Creator #${num}`,
    avatarEmoji: AVATAR_EMOJIS[num % AVATAR_EMOJIS.length],
    avatarColor: AVATAR_COLORS[num % AVATAR_COLORS.length],
    role: 'Creator Studio',
    bio: 'Làm video review đa quốc gia cùng Lumina Studio',
    lastSeenAt: now,
    createdAt: now,
  };
}

function loadInitialProfile(): CommunityProfile {
  try {
    const tabRaw = sessionStorage.getItem(TAB_PROFILE_KEY);
    if (tabRaw) return JSON.parse(tabRaw) as CommunityProfile;
    const saved = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (saved) return JSON.parse(saved) as CommunityProfile;
  } catch {
    // ignore storage parse failure
  }
  const fresh = createFreshProfile();
  try {
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(fresh));
  } catch {
    // ignore
  }
  return fresh;
}

function sortPosts(items: CommunityPost[]): CommunityPost[] {
  return [...items].sort((a, b) => {
    if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function replaceOrPrependPost(list: CommunityPost[], next: CommunityPost): CommunityPost[] {
  const exists = list.some((p) => p.id === next.id);
  const updated = exists ? list.map((p) => (p.id === next.id ? next : p)) : [next, ...list];
  return sortPosts(updated);
}

export interface IncomingCallState {
  callId: string;
  callType: 'audio' | 'video';
  fromSocketId: string;
  fromUser: OnlineUser;
}

export interface ActiveCallState {
  callId: string;
  callType: 'audio' | 'video';
  peerSocketId: string;
  peerUser: OnlineUser;
  status: 'ringing' | 'connecting' | 'connected';
  micOn: boolean;
  camOn: boolean;
  screenSharing: boolean;
  connectedAt?: number;
  endsAt?: number;
  maxDurationSec?: number;
}

export interface LiveReactionBurst {
  id: string;
  emoji: string;
  senderName: string;
  xPercent: number;
}

interface CommunityContextValue {
  profile: CommunityProfile;
  socketId: string | null;
  wsConnected: boolean;
  updateProfile: (patch: Partial<CommunityProfile>) => Promise<void>;
  switchTabIdentity: () => void;

  onlineUsers: OnlineUser[];
  posts: CommunityPost[];
  activeTopic: CommunityTopic;
  setActiveTopic: (topic: CommunityTopic) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  loadingFeed: boolean;
  refreshFeed: () => Promise<void>;
  createPost: (input: {
    topic: CommunityPostTopic;
    content: string;
    formulaTip?: string;
    mediaUrl?: string;
    mediaType?: 'image' | 'video';
    attachedProject?: AttachedProjectCard;
  }) => Promise<CommunityPost | null>;
  deletePost: (postId: string) => Promise<void>;
  reactToPost: (postId: string, reaction: ReactionType) => Promise<void>;
  bookmarkPost: (postId: string) => Promise<void>;
  addComment: (postId: string, content: string, parentId?: string) => Promise<void>;
  toggleCommentLike: (postId: string, commentId: string) => Promise<void>;

  // Messenger Chat
  openChatChannelId: string | null;
  openChatChannel: (channelId: string) => Promise<void>;
  openDmWith: (user: CommunityProfile | OnlineUser) => Promise<void>;
  closeChat: () => void;
  messagesByChannel: Record<string, CommunityMessage[]>;
  typingByChannel: Record<string, string | null>;
  unreadByChannel: Record<string, number>;
  knownUsers: Record<string, CommunityProfile>;
  sendChatMessage: (
    channelId: string,
    content: string,
    media?: { mediaUrl: string; mediaType: 'image' | 'video' | 'audio'; mediaName?: string },
  ) => void;
  sendTyping: (channelId: string, isTyping: boolean) => void;

  // Noise Lock DSP (Mic background noise gate + highpass/lowpass/compressor)
  noiseLockEnabled: boolean;
  toggleNoiseLock: () => void;

  // 1-to-1 WebRTC Calling
  incomingCall: IncomingCallState | null;
  activeCall: ActiveCallState | null;
  callConnectionState: RTCPeerConnectionState | 'idle';
  localCallStream: MediaStream | null;
  remoteCallStream: MediaStream | null;
  startCall: (targetUser: OnlineUser, callType: 'audio' | 'video') => Promise<void>;
  acceptIncomingCall: () => Promise<void>;
  rejectIncomingCall: () => void;
  endActiveCall: () => void;
  toggleCallMic: () => void;
  toggleCallCam: () => void;
  toggleCallScreenShare: () => Promise<void>;

  // 1-to-Many Livestream
  liveStreams: LiveStreamSession[];
  hostingLive: LiveStreamSession | null;
  hostLocalStream: MediaStream | null;
  hostMicOn: boolean;
  hostCamOn: boolean;
  watchingLive: LiveStreamSession | null;
  viewerRemoteStream: MediaStream | null;
  liveConnectionState: RTCPeerConnectionState | 'idle';
  liveReactionBursts: LiveReactionBurst[];
  liveLauncherOpen: boolean;
  setLiveLauncherOpen: (open: boolean) => void;
  liveError: string | null;
  setLiveError: (msg: string | null) => void;
  startLiveStream: (opts: {
    title: string;
    topic: CommunityPostTopic;
    sourceMode: 'camera' | 'screen' | 'screen_cam' | 'demo';
    videoDeviceId?: string;
    audioDeviceId?: string;
    preAcquiredStream?: MediaStream | null;
    preAcquiredCleanup?: (() => void) | null;
  }) => Promise<void>;
  switchLiveSource: (
    nextMode: 'camera' | 'screen' | 'screen_cam' | 'demo',
    devices?: { videoDeviceId?: string; audioDeviceId?: string },
  ) => Promise<void>;
  toggleLiveMic: () => void;
  toggleLiveCam: () => void;
  endLiveStream: () => void;
  joinLiveStream: (streamId: string) => Promise<void>;
  requestLiveStreamReconnect: () => Promise<void>;
  leaveLiveStream: () => void;
  sendLiveChat: (text: string) => void;
  sendLiveReaction: (emoji: string) => void;

  // Group Discussion Rooms
  groupRooms: GroupCallRoom[];
  activeRoom: GroupCallRoom | null;
  roomLocalStream: MediaStream | null;
  roomRemoteStreams: Record<string, MediaStream>;
  roomMicOn: boolean;
  roomCamOn: boolean;
  roomScreenSharing: boolean;
  createGroupRoom: (opts: { name: string; topic: CommunityPostTopic; withVideo?: boolean }) => Promise<void>;
  joinGroupRoom: (roomId: string, withVideo?: boolean) => Promise<void>;
  leaveGroupRoom: () => void;
  toggleRoomMic: () => void;
  toggleRoomCam: () => void;
  toggleRoomScreen: () => Promise<void>;
}

const CommunityContext = createContext<CommunityContextValue | null>(null);

export function CommunityProvider({ children }: { children: ReactNode }) {
  const { notify, stopAllMedia } = useStudio();
  const { user: authUser, openAuthModal } = useAuth();

  const [profile, setProfile] = useState<CommunityProfile>(loadInitialProfile);
  const [socketId, setSocketId] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [knownUsers, setKnownUsers] = useState<Record<string, CommunityProfile>>({});
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [activeTopic, setActiveTopic] = useState<CommunityTopic>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingFeed, setLoadingFeed] = useState(false);

  // Messenger State
  const [openChatChannelId, setOpenChatChannelId] = useState<string | null>(null);
  const [messagesByChannel, setMessagesByChannel] = useState<Record<string, CommunityMessage[]>>({});
  const [typingByChannel, setTypingByChannel] = useState<Record<string, string | null>>({});
  const [unreadByChannel, setUnreadByChannel] = useState<Record<string, number>>({});

  // 1-to-1 Call State
  const [incomingCall, setIncomingCall] = useState<IncomingCallState | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [callConnectionState, setCallConnectionState] = useState<RTCPeerConnectionState | 'idle'>('idle');
  const [localCallStream, setLocalCallStream] = useState<MediaStream | null>(null);
  const [remoteCallStream, setRemoteCallStream] = useState<MediaStream | null>(null);

  // Livestream State
  const [liveStreams, setLiveStreams] = useState<LiveStreamSession[]>([]);
  const [hostingLive, setHostingLive] = useState<LiveStreamSession | null>(null);
  const [hostLocalStream, setHostLocalStream] = useState<MediaStream | null>(null);
  const [hostMicOn, setHostMicOn] = useState(true);
  const [hostCamOn, setHostCamOn] = useState(true);
  const [watchingLive, setWatchingLive] = useState<LiveStreamSession | null>(null);
  const [viewerRemoteStream, setViewerRemoteStream] = useState<MediaStream | null>(null);
  const [liveConnectionState, setLiveConnectionState] = useState<RTCPeerConnectionState | 'idle'>('idle');
  const [liveReactionBursts, setLiveReactionBursts] = useState<LiveReactionBurst[]>([]);
  const [liveLauncherOpen, setLiveLauncherOpen] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  // Group Room State
  const [groupRooms, setGroupRooms] = useState<GroupCallRoom[]>([]);
  const [activeRoom, setActiveRoom] = useState<GroupCallRoom | null>(null);
  const [roomLocalStream, setRoomLocalStream] = useState<MediaStream | null>(null);
  const [roomRemoteStreams, setRoomRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [roomMicOn, setRoomMicOn] = useState(true);
  const [roomCamOn, setRoomCamOn] = useState(true);
  const [roomScreenSharing, setRoomScreenSharing] = useState(false);
  const [noiseLockEnabled, setNoiseLockEnabled] = useState(true);

  // Mutable Refs for async WS & WebRTC callbacks
  const noiseLockEnabledRef = useRef(true);
  noiseLockEnabledRef.current = noiseLockEnabled;
  const callNoiseLockRef = useRef<NoiseLockHandle | null>(null);
  const hostNoiseLockRef = useRef<NoiseLockHandle | null>(null);
  const roomNoiseLockRef = useRef<NoiseLockHandle | null>(null);
  const prevAuthUidRef = useRef<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const wsAuthedRef = useRef(false);
  const wsConnectTriggerRef = useRef<(() => void) | null>(null);
  const socketIdRef = useRef<string | null>(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const openChatRef = useRef(openChatChannelId);
  openChatRef.current = openChatChannelId;

  const callPcRef = useRef<RTCPeerConnection | null>(null);
  const callLocalStreamRef = useRef<MediaStream | null>(null);
  const activeCallRef = useRef(activeCall);
  activeCallRef.current = activeCall;
  const incomingCallRef = useRef(incomingCall);
  incomingCallRef.current = incomingCall;
  const callPendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const ringtoneStopRef = useRef<(() => void) | null>(null);
  const callIceRestartAttemptsRef = useRef(0);

  const hostPcMapRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const hostPendingIceMapRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const hostLocalStreamRef = useRef<MediaStream | null>(null);
  const hostDemoCleanupRef = useRef<(() => void) | null>(null);
  const hostingLiveRef = useRef(hostingLive);
  hostingLiveRef.current = hostingLive;
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);
  const viewerPendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const viewerRemoteStreamRef = useRef<MediaStream | null>(null);
  const liveWatchdogRef = useRef<number | null>(null);
  const watchingLiveRef = useRef(watchingLive);
  watchingLiveRef.current = watchingLive;

  const roomPcMapRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const roomLocalStreamRef = useRef<MediaStream | null>(null);
  const activeRoomRef = useRef(activeRoom);
  activeRoomRef.current = activeRoom;
  const roomPendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());

  const sendWs = useCallback((payload: unknown): boolean => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const ensureWsReady = useCallback(async (timeoutMs = 7000): Promise<boolean> => {
    if (wsRef.current?.readyState === WebSocket.OPEN && wsAuthedRef.current) {
      return true;
    }
    if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED || wsRef.current.readyState === WebSocket.CLOSING) {
      wsConnectTriggerRef.current?.();
    }
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (wsRef.current?.readyState === WebSocket.OPEN && wsAuthedRef.current) {
        return true;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    return false;
  }, []);

  const rememberUsers = useCallback((users: Array<CommunityProfile | OnlineUser>) => {
    if (!users.length) return;
    setKnownUsers((prev) => {
      const next = { ...prev };
      for (const u of users) {
        next[u.userId] = u;
      }
      return next;
    });
  }, []);

  // Cleanup helpers
  const clearNoiseLockHandle = useCallback((ref: { current: NoiseLockHandle | null }) => {
    const h = ref.current;
    if (!h) return;
    ref.current = null;
    try {
      h.cleanup();
    } catch {
      // ignore
    }
    if (h.rawStream !== h.stream) {
      stopMediaStream(h.rawStream);
    }
  }, []);

  const wrapNoiseLocked = useCallback(
    (ref: { current: NoiseLockHandle | null }, rawStream: MediaStream): MediaStream => {
      clearNoiseLockHandle(ref);
      const handle = createNoiseLockedStream(rawStream, noiseLockEnabledRef.current);
      ref.current = handle;
      return handle.stream;
    },
    [clearNoiseLockHandle],
  );

  const toggleNoiseLock = useCallback(() => {
    const next = !noiseLockEnabledRef.current;
    noiseLockEnabledRef.current = next;
    setNoiseLockEnabled(next);
    callNoiseLockRef.current?.setEnabled(next);
    hostNoiseLockRef.current?.setEnabled(next);
    roomNoiseLockRef.current?.setEnabled(next);
    notify(
      next
        ? 'Đã bật Khóa Tiếng Ồn Studio (lọc tạp âm + chống vọng).'
        : 'Đã tắt Khóa Tiếng Ồn (giữ âm thanh gốc từ micro).',
      'success',
    );
  }, [notify]);

  const teardownCallMedia = useCallback(() => {
    if (ringtoneStopRef.current) {
      ringtoneStopRef.current();
      ringtoneStopRef.current = null;
    }
    if (callPcRef.current) {
      try {
        callPcRef.current.close();
      } catch {
        // ignore
      }
      callPcRef.current = null;
    }
    clearNoiseLockHandle(callNoiseLockRef);
    stopMediaStream(callLocalStreamRef.current);
    callLocalStreamRef.current = null;
    callPendingIceRef.current = [];
    callIceRestartAttemptsRef.current = 0;
    activeCallRef.current = null;
    incomingCallRef.current = null;
    setCallConnectionState('idle');
    setLocalCallStream(null);
    setRemoteCallStream(null);
    setActiveCall(null);
    setIncomingCall(null);
  }, [clearNoiseLockHandle]);

  const teardownHostLive = useCallback(() => {
    for (const pc of hostPcMapRef.current.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    hostPcMapRef.current.clear();
    hostPendingIceMapRef.current.clear();
    if (hostDemoCleanupRef.current) {
      hostDemoCleanupRef.current();
      hostDemoCleanupRef.current = null;
    }
    clearNoiseLockHandle(hostNoiseLockRef);
    stopMediaStream(hostLocalStreamRef.current);
    hostLocalStreamRef.current = null;
    hostingLiveRef.current = null;
    setHostLocalStream(null);
    setHostingLive(null);
  }, [clearNoiseLockHandle]);

  const teardownViewerLive = useCallback(() => {
    if (liveWatchdogRef.current) {
      window.clearTimeout(liveWatchdogRef.current);
      liveWatchdogRef.current = null;
    }
    if (viewerPcRef.current) {
      try {
        viewerPcRef.current.close();
      } catch {
        // ignore
      }
      viewerPcRef.current = null;
    }
    viewerPendingIceRef.current = [];
    viewerRemoteStreamRef.current = null;
    watchingLiveRef.current = null;
    setLiveConnectionState('idle');
    setViewerRemoteStream(null);
    setWatchingLive(null);
  }, []);

  const teardownGroupRoom = useCallback(() => {
    for (const pc of roomPcMapRef.current.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    roomPcMapRef.current.clear();
    roomPendingIceRef.current.clear();
    clearNoiseLockHandle(roomNoiseLockRef);
    stopMediaStream(roomLocalStreamRef.current);
    roomLocalStreamRef.current = null;
    activeRoomRef.current = null;
    setRoomLocalStream(null);
    setRoomRemoteStreams({});
    setActiveRoom(null);
    setRoomScreenSharing(false);
  }, [clearNoiseLockHandle]);

  const buildCallPeerConnection = useCallback(
    async (callId: string, peerSocketId: string, stream: MediaStream) => {
      const iceServers = await loadIceServers();
      if (callPcRef.current) {
        try {
          callPcRef.current.close();
        } catch {
          // ignore
        }
      }
      callPendingIceRef.current = [];
      callIceRestartAttemptsRef.current = 0;

      const pc = createPeerConnection({
        iceServers,
        onIceCandidate: (candidate) => {
          sendWs({ type: 'call:ice', callId, toSocketId: peerSocketId, candidate });
        },
        onRemoteStream: (remote) => {
          setRemoteCallStream(remote);
        },
        onIceConnectionStateChange: (iceState) => {
          if (iceState === 'connected' || iceState === 'completed') {
            callIceRestartAttemptsRef.current = 0;
            setActiveCall((prev) =>
              prev && prev.callId === callId
                ? { ...prev, status: 'connected', connectedAt: prev.connectedAt || Date.now() }
                : prev,
            );
          }
        },
        onConnectionStateChange: (state) => {
          setCallConnectionState(state);
          if (state === 'connected') {
            callIceRestartAttemptsRef.current = 0;
            setActiveCall((prev) =>
              prev && prev.callId === callId
                ? { ...prev, status: 'connected', connectedAt: prev.connectedAt || Date.now() }
                : prev,
            );
          } else if (state === 'failed') {
            if (callIceRestartAttemptsRef.current < 2) {
              callIceRestartAttemptsRef.current += 1;
              try {
                pc.restartIce();
                pc.createOffer({ iceRestart: true })
                  .then((offer) => pc.setLocalDescription(offer).then(() => offer))
                  .then((offer) => {
                    sendWs({ type: 'call:offer', callId, toSocketId: peerSocketId, sdp: offer });
                  })
                  .catch(() => {});
              } catch {
                // ignore
              }
            } else {
              notify('Kết nối cuộc gọi gặp trở ngại mạng sau khi thử nối lại.', 'error');
            }
          }
        },
      });
      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }
      applySenderBitrateCap(pc, 'call').catch(() => {});
      callPcRef.current = pc;
      return pc;
    },
    [sendWs, notify],
  );

  const buildRoomPeerConnection = useCallback(
    async (roomId: string, peerSocketId: string) => {
      const iceServers = await loadIceServers();
      const prevPc = roomPcMapRef.current.get(peerSocketId);
      if (prevPc) {
        try {
          prevPc.close();
        } catch {
          // ignore
        }
      }
      const pc = createPeerConnection({
        iceServers,
        onIceCandidate: (candidate) => {
          sendWs({ type: 'room:ice', roomId, toSocketId: peerSocketId, candidate });
        },
        onRemoteStream: (remote) => {
          setRoomRemoteStreams((prev) => ({ ...prev, [peerSocketId]: remote }));
        },
      });
      const local = roomLocalStreamRef.current;
      if (local) {
        for (const track of local.getTracks()) {
          pc.addTrack(track, local);
        }
      }
      applySenderBitrateCap(pc, 'room').catch(() => {});
      roomPcMapRef.current.set(peerSocketId, pc);
      return pc;
    },
    [sendWs],
  );

  const triggerReactionBurst = useCallback(
    (streamId: string, emoji: string, senderName: string, id?: string) => {
      const currentId = hostingLiveRef.current?.id || watchingLiveRef.current?.id;
      if (currentId !== streamId) return;
      const burst: LiveReactionBurst = {
        id: id || generateUuid(),
        emoji,
        senderName,
        xPercent: 18 + Math.round(Math.random() * 64),
      };
      setLiveReactionBursts((prev) => [...prev.slice(-18), burst]);
      window.setTimeout(() => {
        setLiveReactionBursts((prev) => prev.filter((b) => b.id !== burst.id));
      }, 2400);
    },
    [],
  );

  // Initial REST bootstrap (lazy-load ICE/TURN servers only when user starts/joins Call, Live or Room)
  const refreshFeed = useCallback(async () => {
    setLoadingFeed(true);
    try {
      const data = await communityApi.bootstrap();
      setPosts(sortPosts(data.posts));
      setOnlineUsers(data.onlineUsers);
      rememberUsers(data.onlineUsers);
      setLiveStreams(data.liveStreams);
      setGroupRooms(data.groupRooms);
      setMessagesByChannel((prev) => ({
        ...prev,
        'room:general': data.generalMessages,
      }));
    } catch {
      // silent during boot if offline
    } finally {
      setLoadingFeed(false);
    }
  }, [rememberUsers]);

  useEffect(() => {
    refreshFeed();
  }, [refreshFeed]);

  // Persistent Auto-Reconnecting WebSocket Signaling Client
  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | undefined;
    let backoffMs = 800;

    const connect = () => {
      if (disposed) return;
      if (wsRef.current && wsRef.current.readyState === WebSocket.CONNECTING) return;
      wsAuthedRef.current = false;
      const ws = new WebSocket(getCommunityWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        backoffMs = 800;
        setWsConnected(true);
        ws.send(JSON.stringify({ type: 'auth', profile: profileRef.current }));
      };

      ws.onmessage = async (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(msg.type || '');

        if (type === 'auth:ok') {
          wsAuthedRef.current = true;
          const sid = String(msg.socketId || '');
          socketIdRef.current = sid;
          setSocketId(sid);
          const serverProfile = msg.profile as CommunityProfile | undefined;
          if (serverProfile?.userId) {
            profileRef.current = serverProfile;
            setProfile(serverProfile);
          }
          const users = (msg.onlineUsers as OnlineUser[]) || [];
          setOnlineUsers(users);
          rememberUsers(users);
          setLiveStreams((msg.liveStreams as LiveStreamSession[]) || []);
          setGroupRooms((msg.groupRooms as GroupCallRoom[]) || []);
          loadIceServers().catch(() => {});
          return;
        }

        if (type === 'presence:update') {
          const users = (msg.onlineUsers as OnlineUser[]) || [];
          setOnlineUsers(users);
          rememberUsers(users);
          return;
        }

        if (type === 'post:created' || type === 'post:updated') {
          const p = msg.post as CommunityPost | undefined;
          if (p) setPosts((prev) => replaceOrPrependPost(prev, p));
          return;
        }

        if (type === 'post:deleted') {
          const postId = String(msg.postId || '');
          setPosts((prev) => prev.filter((p) => p.id !== postId));
          return;
        }

        if (type === 'chat:message') {
          const m = msg.message as CommunityMessage | undefined;
          if (!m) return;
          rememberUsers([
            {
              userId: m.senderId,
              displayName: m.senderName,
              avatarEmoji: m.senderAvatar,
              avatarColor: m.senderColor,
              role: 'Creator',
              bio: '',
              lastSeenAt: m.createdAt,
              createdAt: m.createdAt,
            },
          ]);
          setMessagesByChannel((prev) => {
            const list = prev[m.channelId] || [];
            if (list.some((x) => x.id === m.id)) return prev;
            return { ...prev, [m.channelId]: [...list, m].slice(-150) };
          });
          if (m.senderId !== profileRef.current.userId && openChatRef.current !== m.channelId) {
            setUnreadByChannel((prev) => ({
              ...prev,
              [m.channelId]: (prev[m.channelId] || 0) + 1,
            }));
          }
          return;
        }

        if (type === 'chat:typing') {
          const chId = String(msg.channelId || '');
          const name = msg.isTyping ? String(msg.displayName || 'Ai đó') : null;
          setTypingByChannel((prev) => ({ ...prev, [chId]: name }));
          return;
        }

        // ---- 1-to-1 Calls ----
        if (type === 'call:incoming') {
          const fromUser = msg.fromUser as OnlineUser;
          const callId = String(msg.callId || '');
          const callType = msg.callType === 'audio' ? 'audio' : 'video';
          const fromSocketId = String(msg.fromSocketId || '');
          if (activeCallRef.current || incomingCallRef.current) {
            sendWs({
              type: 'call:reject',
              callId,
              toSocketId: fromSocketId,
              reason: 'Người nhận đang bận cuộc gọi khác.',
            });
            return;
          }
          if (ringtoneStopRef.current) ringtoneStopRef.current();
          ringtoneStopRef.current = playIncomingRingtone();
          const incState: IncomingCallState = { callId, callType, fromSocketId, fromUser };
          incomingCallRef.current = incState;
          setIncomingCall(incState);
          return;
        }

        if (type === 'call:accepted') {
          const callId = String(msg.callId || '');
          const fromSocketId = String(msg.fromSocketId || '');
          const startedAt = typeof msg.startedAt === 'number' ? msg.startedAt : Date.now();
          const maxDurationSec = typeof msg.maxDurationSec === 'number' ? msg.maxDurationSec : 60;
          const endsAt =
            typeof msg.endsAt === 'number' ? msg.endsAt : startedAt + maxDurationSec * 1000;
          const cur = activeCallRef.current;
          const pc = callPcRef.current;
          if (cur && cur.callId === callId && pc) {
            const nextState: ActiveCallState = {
              ...cur,
              status: 'connecting',
              peerSocketId: fromSocketId,
              connectedAt: cur.connectedAt || startedAt,
              endsAt,
              maxDurationSec,
            };
            activeCallRef.current = nextState;
            setActiveCall(nextState);
            try {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              sendWs({ type: 'call:offer', callId, toSocketId: fromSocketId, sdp: offer });
            } catch {
              notify('Không khởi tạo được kết nối WebRTC.', 'error');
            }
          }
          return;
        }

        if (type === 'call:timer-sync') {
          const callId = String(msg.callId || '');
          const startedAt = typeof msg.startedAt === 'number' ? msg.startedAt : Date.now();
          const maxDurationSec = typeof msg.maxDurationSec === 'number' ? msg.maxDurationSec : 60;
          const endsAt =
            typeof msg.endsAt === 'number' ? msg.endsAt : startedAt + maxDurationSec * 1000;
          const cur = activeCallRef.current;
          if (cur && cur.callId === callId) {
            const nextState: ActiveCallState = {
              ...cur,
              connectedAt: cur.connectedAt || startedAt,
              endsAt,
              maxDurationSec,
            };
            activeCallRef.current = nextState;
            setActiveCall(nextState);
          }
          return;
        }

        if (type === 'call:offer') {
          const callId = String(msg.callId || '');
          const fromSocketId = String(msg.fromSocketId || '');
          const sdp = msg.sdp as RTCSessionDescriptionInit;
          // Wait briefly if receiver is finishing local device setup
          let pc = callPcRef.current;
          if (!pc) {
            for (let i = 0; i < 15 && !callPcRef.current; i += 1) {
              await new Promise((r) => setTimeout(r, 80));
            }
            pc = callPcRef.current;
          }
          if (!pc) return;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            for (const cand of callPendingIceRef.current) {
              await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            }
            callPendingIceRef.current = [];
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendWs({ type: 'call:answer', callId, toSocketId: fromSocketId, sdp: answer });
          } catch {
            // ignore
          }
          return;
        }

        if (type === 'call:answer') {
          const sdp = msg.sdp as RTCSessionDescriptionInit;
          const pc = callPcRef.current;
          if (!pc) return;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            for (const cand of callPendingIceRef.current) {
              await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            }
            callPendingIceRef.current = [];
          } catch {
            // ignore
          }
          return;
        }

        if (type === 'call:ice') {
          const cand = msg.candidate as RTCIceCandidateInit;
          const pc = callPcRef.current;
          if (!cand) return;
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          } else {
            callPendingIceRef.current.push(cand);
          }
          return;
        }

        if (type === 'call:rejected' || type === 'call:unavailable' || type === 'call:ended') {
          const reason = String(msg.reason || 'Cuộc gọi đã kết thúc.');
          teardownCallMedia();
          notify(reason, type === 'call:ended' ? 'success' : 'error');
          return;
        }

        // ---- Livestreaming ----
        if (type === 'live:list') {
          const streams = (msg.streams as LiveStreamSession[]) || [];
          setLiveStreams(streams);
          if (hostingLiveRef.current) {
            const mine = streams.find((s) => s.id === hostingLiveRef.current?.id);
            if (mine) {
              hostingLiveRef.current = mine;
              setHostingLive(mine);
            }
          }
          if (watchingLiveRef.current) {
            const watched = streams.find((s) => s.id === watchingLiveRef.current?.id);
            if (watched) {
              watchingLiveRef.current = watched;
              setWatchingLive(watched);
            }
          }
          return;
        }

        if (type === 'live:started') {
          const session = msg.session as LiveStreamSession;
          hostingLiveRef.current = session;
          setHostingLive(session);
          setLiveLauncherOpen(false);
          notify('Đang phát trực tiếp trên Lumina Connect!', 'success');
          return;
        }

        if (type === 'live:joined') {
          const session = msg.session as LiveStreamSession;
          watchingLiveRef.current = session;
          setWatchingLive(session);
          return;
        }

        if (type === 'live:source-updated') {
          const streamId = String(msg.streamId || '');
          const mode = msg.sourceMode as LiveStreamSession['sourceMode'];
          setWatchingLive((prev) => (prev && prev.id === streamId ? { ...prev, sourceMode: mode } : prev));
          setHostingLive((prev) => (prev && prev.id === streamId ? { ...prev, sourceMode: mode } : prev));
          return;
        }

        if (type === 'live:pause-state') {
          const streamId = String(msg.streamId || '');
          const paused = Boolean(msg.paused);
          const reason = typeof msg.reason === 'string' ? msg.reason : undefined;
          setLiveStreams((prev) =>
            prev.map((s) => (s.id === streamId ? { ...s, isPaused: paused, pauseReason: reason } : s)),
          );
          if (hostingLiveRef.current?.id === streamId) {
            hostingLiveRef.current = { ...hostingLiveRef.current, isPaused: paused, pauseReason: reason };
            setHostingLive(hostingLiveRef.current);
          }
          if (watchingLiveRef.current?.id === streamId) {
            watchingLiveRef.current = { ...watchingLiveRef.current, isPaused: paused, pauseReason: reason };
            setWatchingLive(watchingLiveRef.current);
            notify(
              paused
                ? 'Người phát đang tạm dừng (rời tab) — tự ngắt sau 20 giây nếu không quay lại.'
                : 'Người phát đã quay lại phiên Livestream!',
              paused ? 'error' : 'success',
            );
          }
          return;
        }

        if (type === 'live:viewer-joined') {
          const streamId = String(msg.streamId || '');
          const viewerSocketId = String(msg.viewerSocketId || '');
          const stream = hostLocalStreamRef.current;
          if (!hostingLiveRef.current || hostingLiveRef.current.id !== streamId || !stream) return;

          const iceServers = await loadIceServers();
          const prevPc = hostPcMapRef.current.get(viewerSocketId);
          if (prevPc) {
            try {
              prevPc.close();
            } catch {
              // ignore
            }
          }
          hostPendingIceMapRef.current.delete(viewerSocketId);

          const pc = createPeerConnection({
            iceServers,
            onIceCandidate: (candidate) => {
              sendWs({ type: 'live:ice', streamId, toSocketId: viewerSocketId, candidate });
            },
            onRemoteStream: () => {},
            onIceConnectionStateChange: (iceState) => {
              if (iceState === 'failed') {
                try {
                  pc.restartIce();
                  pc.createOffer({ iceRestart: true })
                    .then((offer) => pc.setLocalDescription(offer).then(() => offer))
                    .then((offer) => {
                      sendWs({ type: 'live:offer', streamId, toSocketId: viewerSocketId, sdp: offer });
                    })
                    .catch(() => {});
                } catch {
                  // ignore
                }
              }
            },
          });
          for (const track of stream.getTracks()) {
            pc.addTrack(track, stream);
          }
          applySenderBitrateCap(pc, 'live').catch(() => {});
          hostPcMapRef.current.set(viewerSocketId, pc);
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendWs({ type: 'live:offer', streamId, toSocketId: viewerSocketId, sdp: offer });
          } catch {
            // ignore
          }
          return;
        }

        if (type === 'live:viewer-left') {
          const viewerSocketId = String(msg.viewerSocketId || '');
          const pc = hostPcMapRef.current.get(viewerSocketId);
          if (pc) {
            try {
              pc.close();
            } catch {
              // ignore
            }
            hostPcMapRef.current.delete(viewerSocketId);
          }
          hostPendingIceMapRef.current.delete(viewerSocketId);
          return;
        }

        if (type === 'live:offer') {
          const streamId = String(msg.streamId || '');
          const fromSocketId = String(msg.fromSocketId || '');
          const sdp = msg.sdp as RTCSessionDescriptionInit;

          // Reuse existing viewer peer connection on renegotiation when source switches cleanly
          let pc = viewerPcRef.current;
          const canReuse =
            Boolean(pc) &&
            watchingLiveRef.current?.id === streamId &&
            watchingLiveRef.current?.hostSocketId === fromSocketId &&
            pc!.signalingState !== 'closed';

          if (!canReuse) {
            if (pc) {
              try {
                pc.close();
              } catch {
                // ignore
              }
            }
            const iceServers = await loadIceServers();
            pc = createPeerConnection({
              iceServers,
              onIceCandidate: (candidate) => {
                sendWs({ type: 'live:ice', streamId, toSocketId: fromSocketId, candidate });
              },
              onRemoteStream: (remote) => {
                viewerRemoteStreamRef.current = remote;
                if (liveWatchdogRef.current) {
                  window.clearTimeout(liveWatchdogRef.current);
                  liveWatchdogRef.current = null;
                }
                setViewerRemoteStream(remote);
              },
              onConnectionStateChange: (state) => {
                setLiveConnectionState(state);
              },
              onIceConnectionStateChange: (iceState) => {
                if (iceState === 'failed' && watchingLiveRef.current?.id === streamId) {
                  window.setTimeout(() => {
                    if (watchingLiveRef.current?.id === streamId) {
                      sendWs({ type: 'live:request-offer', streamId });
                    }
                  }, 1200);
                }
              },
            });
            viewerPcRef.current = pc;
          }

          try {
            await pc!.setRemoteDescription(new RTCSessionDescription(sdp));
            for (const cand of viewerPendingIceRef.current) {
              await pc!.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            }
            viewerPendingIceRef.current = [];
            const answer = await pc!.createAnswer();
            await pc!.setLocalDescription(answer);
            sendWs({ type: 'live:answer', streamId, toSocketId: fromSocketId, sdp: answer });
          } catch {
            // ignore
          }
          return;
        }

        if (type === 'live:answer') {
          const fromSocketId = String(msg.fromSocketId || '');
          const sdp = msg.sdp as RTCSessionDescriptionInit;
          const pc = hostPcMapRef.current.get(fromSocketId);
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp)).catch(() => {});
            const queued = hostPendingIceMapRef.current.get(fromSocketId) || [];
            for (const cand of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            }
            hostPendingIceMapRef.current.delete(fromSocketId);
          }
          return;
        }

        if (type === 'live:ice') {
          const fromSocketId = String(msg.fromSocketId || '');
          const cand = msg.candidate as RTCIceCandidateInit;
          if (!cand) return;
          const hostTargetPc = hostPcMapRef.current.get(fromSocketId);
          if (hostTargetPc) {
            if (hostTargetPc.remoteDescription) {
              await hostTargetPc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            } else {
              const q = hostPendingIceMapRef.current.get(fromSocketId) || [];
              q.push(cand);
              hostPendingIceMapRef.current.set(fromSocketId, q);
            }
          } else if (viewerPcRef.current) {
            if (viewerPcRef.current.remoteDescription) {
              await viewerPcRef.current.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            } else {
              viewerPendingIceRef.current.push(cand);
            }
          } else {
            viewerPendingIceRef.current.push(cand);
          }
          return;
        }

        if (type === 'live:chat') {
          const streamId = String(msg.streamId || '');
          const chatMsg = msg.message as LiveChatMessage;
          setHostingLive((prev) =>
            prev && prev.id === streamId
              ? { ...prev, recentMessages: [...prev.recentMessages, chatMsg].slice(-80) }
              : prev,
          );
          setWatchingLive((prev) =>
            prev && prev.id === streamId
              ? { ...prev, recentMessages: [...prev.recentMessages, chatMsg].slice(-80) }
              : prev,
          );
          return;
        }

        if (type === 'live:reaction') {
          triggerReactionBurst(
            String(msg.streamId || ''),
            String(msg.emoji || '❤️'),
            String(msg.senderName || 'Viewer'),
            String(msg.id || ''),
          );
          return;
        }

        if (type === 'live:ended' || type === 'live:error') {
          const wasHost = Boolean(hostingLiveRef.current && hostingLiveRef.current.id === String(msg.streamId || ''));
          if (wasHost) {
            teardownHostLive();
          }
          teardownViewerLive();
          notify(
            String(msg.reason || msg.message || 'Phiên livestream đã kết thúc.'),
            type === 'live:ended' ? 'success' : 'error',
          );
          return;
        }

        // ---- Group Rooms ----
        if (type === 'rooms:list') {
          const rooms = (msg.rooms as GroupCallRoom[]) || [];
          setGroupRooms(rooms);
          if (activeRoomRef.current) {
            const mine = rooms.find((r) => r.id === activeRoomRef.current?.id);
            if (mine) {
              activeRoomRef.current = mine;
              setActiveRoom(mine);
            }
          }
          return;
        }

        if (type === 'room:joined') {
          const room = msg.room as GroupCallRoom;
          activeRoomRef.current = room;
          setActiveRoom(room);
          return;
        }

        if (type === 'room:peer-joined') {
          const roomId = String(msg.roomId || '');
          const participant = msg.participant as { socketId: string };
          if (!activeRoomRef.current || activeRoomRef.current.id !== roomId) return;
          const pc = await buildRoomPeerConnection(roomId, participant.socketId);
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendWs({ type: 'room:offer', roomId, toSocketId: participant.socketId, sdp: offer });
          } catch {
            // ignore
          }
          return;
        }

        if (type === 'room:peer-left') {
          const peerSid = String(msg.socketId || '');
          const pc = roomPcMapRef.current.get(peerSid);
          if (pc) {
            try {
              pc.close();
            } catch {
              // ignore
            }
            roomPcMapRef.current.delete(peerSid);
          }
          roomPendingIceRef.current.delete(peerSid);
          setRoomRemoteStreams((prev) => {
            const next = { ...prev };
            delete next[peerSid];
            return next;
          });
          return;
        }

        if (type === 'room:offer') {
          const roomId = String(msg.roomId || '');
          const fromSocketId = String(msg.fromSocketId || '');
          const sdp = msg.sdp as RTCSessionDescriptionInit;
          const existing = roomPcMapRef.current.get(fromSocketId);
          const pc =
            existing && existing.signalingState !== 'closed'
              ? existing
              : await buildRoomPeerConnection(roomId, fromSocketId);
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            const queued = roomPendingIceRef.current.get(fromSocketId) || [];
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
            }
            roomPendingIceRef.current.delete(fromSocketId);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendWs({ type: 'room:answer', roomId, toSocketId: fromSocketId, sdp: answer });
          } catch {
            // ignore
          }
          return;
        }

        if (type === 'room:answer') {
          const fromSocketId = String(msg.fromSocketId || '');
          const sdp = msg.sdp as RTCSessionDescriptionInit;
          const pc = roomPcMapRef.current.get(fromSocketId);
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp)).catch(() => {});
            const queued = roomPendingIceRef.current.get(fromSocketId) || [];
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
            }
            roomPendingIceRef.current.delete(fromSocketId);
          }
          return;
        }

        if (type === 'room:ice') {
          const fromSocketId = String(msg.fromSocketId || '');
          const cand = msg.candidate as RTCIceCandidateInit;
          const pc = roomPcMapRef.current.get(fromSocketId);
          if (!cand) return;
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          } else {
            const arr = roomPendingIceRef.current.get(fromSocketId) || [];
            arr.push(cand);
            roomPendingIceRef.current.set(fromSocketId, arr);
          }
          return;
        }

        if (type === 'room:ended') {
          teardownGroupRoom();
          notify(String(msg.reason || 'Phòng gọi nhóm đã kết thúc.'), 'success');
          return;
        }

        if (type === 'room:error') {
          notify(String(msg.message || 'Không thể vào phòng.'), 'error');
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        wsAuthedRef.current = false;
        setWsConnected(false);
        setSocketId(null);
        socketIdRef.current = null;
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, backoffMs);
          backoffMs = Math.min(6000, backoffMs * 1.5);
        }
      };
    };

    wsConnectTriggerRef.current = () => {
      if (reconnectTimer) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
      }
      backoffMs = 800;
      connect();
    };
    connect();
    return () => {
      disposed = true;
      wsConnectTriggerRef.current = null;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      try {
        wsRef.current?.close();
      } catch {
        // ignore
      }
      teardownCallMedia();
      teardownHostLive();
      teardownViewerLive();
      teardownGroupRoom();
    };
  }, [
    notify,
    rememberUsers,
    sendWs,
    teardownCallMedia,
    teardownHostLive,
    teardownViewerLive,
    teardownGroupRoom,
    buildRoomPeerConnection,
    triggerReactionBurst,
  ]);

  // ---- Profile Actions ----
  const updateProfile = useCallback(
    async (patch: Partial<CommunityProfile>) => {
      const merged: CommunityProfile = {
        ...profileRef.current,
        ...patch,
        lastSeenAt: new Date().toISOString(),
      };
      setProfile(merged);
      try {
        if (sessionStorage.getItem(TAB_PROFILE_KEY)) {
          sessionStorage.setItem(TAB_PROFILE_KEY, JSON.stringify(merged));
        } else {
          localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(merged));
        }
      } catch {
        // ignore
      }
      try {
        const res = await communityApi.saveProfile(merged);
        setProfile(res.profile);
        sendWs({ type: 'profile:update', profile: res.profile });
        notify('Đã cập nhật hồ sơ cộng đồng!', 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Lỗi cập nhật hồ sơ', 'error');
      }
    },
    [sendWs, notify],
  );

  const switchTabIdentity = useCallback(() => {
    const fresh = createFreshProfile(`Tab Studio #${Math.floor(100 + Math.random() * 899)}`);
    try {
      sessionStorage.setItem(TAB_PROFILE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
    setProfile(fresh);
    profileRef.current = fresh;
    sendWs({ type: 'auth', profile: fresh });
    notify(`Đang dùng danh tính tab riêng: ${fresh.displayName}`, 'success');
  }, [sendWs, notify]);

  // Keep Community identity & WS HTTP-cookie auth synchronized whenever user logs in/out
  useEffect(() => {
    const nextUid = authUser?.userId || null;
    const prevUid = prevAuthUidRef.current;
    prevAuthUidRef.current = nextUid;

    if (!authUser) {
      if (prevUid) {
        const fresh = createFreshProfile();
        setProfile(fresh);
        profileRef.current = fresh;
        try {
          localStorage.removeItem(LOCAL_PROFILE_KEY);
          sessionStorage.removeItem(TAB_PROFILE_KEY);
        } catch {
          // ignore
        }
        try {
          wsRef.current?.close();
        } catch {
          // ignore
        }
        wsConnectTriggerRef.current?.();
      }
      return;
    }

    try {
      if (sessionStorage.getItem(TAB_PROFILE_KEY)) return;
    } catch {
      // ignore
    }
    const synced: CommunityProfile = {
      userId: authUser.userId,
      displayName: authUser.displayName,
      avatarEmoji: authUser.avatarEmoji,
      avatarColor: authUser.avatarColor,
      avatarUrl: authUser.avatarUrl,
      role: authUser.role,
      bio: authUser.bio,
      lastSeenAt: authUser.lastSeenAt,
      createdAt: authUser.createdAt,
    };
    setProfile(synced);
    profileRef.current = synced;
    try {
      localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(synced));
    } catch {
      // ignore
    }

    if (prevUid !== nextUid) {
      // Reconnect WebSocket so HTTP upgrade carries fresh HttpOnly lumina_session cookie
      try {
        wsRef.current?.close();
      } catch {
        // ignore
      }
      wsConnectTriggerRef.current?.();
    } else {
      sendWs({ type: 'auth', profile: synced });
    }
  }, [authUser, sendWs]);

  // ---- Feed Actions ----
  const createPost = useCallback(
    async (input: {
      topic: CommunityPostTopic;
      content: string;
      formulaTip?: string;
      mediaUrl?: string;
      mediaType?: 'image' | 'video';
      attachedProject?: AttachedProjectCard;
    }) => {
      if (!authUser) {
        openAuthModal('login');
        notify('Vui lòng đăng nhập để đăng bài chia sẻ kinh nghiệm.', 'error');
        return null;
      }
      try {
        const res = await communityApi.createPost({
          authorId: profileRef.current.userId,
          authorName: profileRef.current.displayName,
          authorAvatar: profileRef.current.avatarEmoji,
          authorColor: profileRef.current.avatarColor,
          authorAvatarUrl: profileRef.current.avatarUrl,
          authorRole: profileRef.current.role,
          ...input,
        });
        setPosts((prev) => replaceOrPrependPost(prev, res.post));
        notify('Đã đăng chia sẻ lên Bảng Tin!', 'success');
        return res.post;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Không thể đăng bài', 'error');
        return null;
      }
    },
    [authUser, openAuthModal, notify],
  );

  const deletePost = useCallback(
    async (postId: string) => {
      try {
        await communityApi.deletePost(postId, profileRef.current.userId);
        setPosts((prev) => prev.filter((p) => p.id !== postId));
        notify('Đã xóa bài viết.', 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Không xóa được bài viết', 'error');
      }
    },
    [notify],
  );

  const reactToPost = useCallback(
    async (postId: string, reaction: ReactionType) => {
      try {
        const res = await communityApi.reactPost(postId, profileRef.current.userId, reaction);
        setPosts((prev) => replaceOrPrependPost(prev, res.post));
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Lỗi thả biểu cảm', 'error');
      }
    },
    [notify],
  );

  const bookmarkPost = useCallback(
    async (postId: string) => {
      try {
        const res = await communityApi.bookmarkPost(postId, profileRef.current.userId);
        setPosts((prev) => replaceOrPrependPost(prev, res.post));
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Lỗi lưu bài viết', 'error');
      }
    },
    [notify],
  );

  const addComment = useCallback(
    async (postId: string, content: string, parentId?: string) => {
      try {
        const res = await communityApi.addComment(postId, {
          parentId,
          authorId: profileRef.current.userId,
          authorName: profileRef.current.displayName,
          authorAvatar: profileRef.current.avatarEmoji,
          authorColor: profileRef.current.avatarColor,
          authorAvatarUrl: profileRef.current.avatarUrl,
          authorRole: profileRef.current.role,
          content,
        });
        setPosts((prev) => replaceOrPrependPost(prev, res.post));
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Không gửi được bình luận', 'error');
      }
    },
    [notify],
  );

  const toggleCommentLike = useCallback(async (postId: string, commentId: string) => {
    try {
      const res = await communityApi.toggleCommentLike(
        postId,
        commentId,
        profileRef.current.userId,
      );
      setPosts((prev) => replaceOrPrependPost(prev, res.post));
    } catch {
      // ignore
    }
  }, []);

  // ---- Messenger Actions ----
  const openChatChannel = useCallback(async (channelId: string) => {
    setOpenChatChannelId(channelId);
    setUnreadByChannel((prev) => ({ ...prev, [channelId]: 0 }));
    try {
      const res = await communityApi.getMessages(channelId);
      setMessagesByChannel((prev) => ({ ...prev, [channelId]: res.messages }));
    } catch {
      // ignore
    }
  }, []);

  const openDmWith = useCallback(
    async (user: CommunityProfile | OnlineUser) => {
      rememberUsers([user]);
      const dmId = buildDmChannelId(profileRef.current.userId, user.userId);
      await openChatChannel(dmId);
    },
    [rememberUsers, openChatChannel],
  );

  const closeChat = useCallback(() => {
    setOpenChatChannelId(null);
  }, []);

  const sendChatMessage = useCallback(
    async (
      channelId: string,
      content: string,
      media?: { mediaUrl: string; mediaType: 'image' | 'video' | 'audio'; mediaName?: string },
    ) => {
      const clean = content.trim();
      if (!clean && !media?.mediaUrl) return;
      const ready = await ensureWsReady();
      if (!ready) {
        notify('Chưa kết nối được máy chủ Chat Realtime, vui lòng thử lại.', 'error');
        return;
      }
      sendWs({
        type: 'chat:send',
        channelId,
        content: clean,
        mediaUrl: media?.mediaUrl,
        mediaType: media?.mediaType,
        mediaName: media?.mediaName,
      });
    },
    [ensureWsReady, sendWs, notify],
  );

  const sendTyping = useCallback(
    (channelId: string, isTyping: boolean) => {
      sendWs({ type: 'chat:typing', channelId, isTyping });
    },
    [sendWs],
  );

  // ---- 1-to-1 WebRTC Call Actions ----
  const startCall = useCallback(
    async (targetUser: OnlineUser, callType: 'audio' | 'video') => {
      if (targetUser.isBot || targetUser.socketId.startsWith('bot-presence:')) {
        await openDmWith(targetUser);
        notify(
          `${targetUser.displayName} hiện chưa tiện nghe máy — đã mở khung chat để bạn nhắn tin trực tiếp!`,
          'success',
        );
        return;
      }
      if (activeCallRef.current || hostingLiveRef.current || activeRoomRef.current) {
        notify('Hãy kết thúc phiên gọi/live hiện tại trước khi bắt đầu cuộc gọi mới.', 'error');
        return;
      }
      const wsReady = await ensureWsReady();
      if (!wsReady) {
        notify('Máy chủ tín hiệu WebRTC chưa sẵn sàng. Vui lòng đợi vài giây rồi thử lại.', 'error');
        return;
      }

      stopAllMedia();
      let stream: MediaStream;
      let effectiveType = callType;
      try {
        stream = await acquireUserMedia({ video: callType === 'video', audio: true });
      } catch {
        if (callType === 'video') {
          try {
            stream = await acquireUserMedia({ video: false, audio: true });
            effectiveType = 'audio';
            notify('Không tìm thấy Webcam nên chuyển sang Gọi Thoại.', 'success');
          } catch {
            // Desktop with no mic & cam: provide smooth animated Studio Avatar Canvas stream so call still works!
            stream = createAvatarFallbackStream(
              profileRef.current.displayName,
              profileRef.current.avatarEmoji,
              profileRef.current.avatarColor,
            );
            notify('Chưa phát hiện Mic/Cam vật lý — đang gọi bằng chế độ Nghe & Avatar Studio.', 'success');
          }
        } else {
          try {
            stream = createAvatarFallbackStream(
              profileRef.current.displayName,
              profileRef.current.avatarEmoji,
              profileRef.current.avatarColor,
            );
            notify('Chưa có Micro vật lý — bạn vẫn có thể nghe đối tác trong cuộc gọi.', 'success');
          } catch {
            notify('Không mở được thiết bị gọi.', 'error');
            return;
          }
        }
      }

      const callId = generateUuid();
      const lockedStream = wrapNoiseLocked(callNoiseLockRef, stream);
      callLocalStreamRef.current = lockedStream;
      setLocalCallStream(lockedStream);
      await buildCallPeerConnection(callId, targetUser.socketId, lockedStream);
      const nextCall: ActiveCallState = {
        callId,
        callType: effectiveType,
        peerSocketId: targetUser.socketId,
        peerUser: targetUser,
        status: 'ringing',
        micOn: lockedStream.getAudioTracks().some((t) => t.enabled),
        camOn: lockedStream.getVideoTracks().some((t) => t.enabled),
        screenSharing: false,
      };
      activeCallRef.current = nextCall;
      setActiveCall(nextCall);

      sendWs({
        type: 'call:invite',
        callId,
        targetUserId: targetUser.userId,
        targetSocketId: targetUser.socketId,
        callType: effectiveType,
      });
    },
    [ensureWsReady, openDmWith, stopAllMedia, wrapNoiseLocked, buildCallPeerConnection, sendWs, notify],
  );

  const acceptIncomingCall = useCallback(async () => {
    const inc = incomingCallRef.current;
    if (!inc) return;
    if (ringtoneStopRef.current) {
      ringtoneStopRef.current();
      ringtoneStopRef.current = null;
    }
    const wsReady = await ensureWsReady();
    if (!wsReady) {
      notify('Mất kết nối tín hiệu WebRTC.', 'error');
      return;
    }
    stopAllMedia();

    let stream: MediaStream;
    let camEnabled = inc.callType === 'video';
    try {
      stream = await acquireUserMedia({ video: inc.callType === 'video', audio: true });
    } catch {
      try {
        stream = await acquireUserMedia({ video: false, audio: true });
        camEnabled = false;
      } catch {
        stream = createAvatarFallbackStream(
          profileRef.current.displayName,
          profileRef.current.avatarEmoji,
          profileRef.current.avatarColor,
        );
        camEnabled = inc.callType === 'video';
      }
    }

    const lockedStream = wrapNoiseLocked(callNoiseLockRef, stream);
    callLocalStreamRef.current = lockedStream;
    setLocalCallStream(lockedStream);
    incomingCallRef.current = null;
    setIncomingCall(null);
    const nextCall: ActiveCallState = {
      callId: inc.callId,
      callType: camEnabled ? 'video' : 'audio',
      peerSocketId: inc.fromSocketId,
      peerUser: inc.fromUser,
      status: 'connecting',
      micOn: lockedStream.getAudioTracks().some((t) => t.enabled),
      camOn: camEnabled && lockedStream.getVideoTracks().some((t) => t.enabled),
      screenSharing: false,
    };
    activeCallRef.current = nextCall;
    setActiveCall(nextCall);
    await buildCallPeerConnection(inc.callId, inc.fromSocketId, lockedStream);
    sendWs({ type: 'call:accept', callId: inc.callId, toSocketId: inc.fromSocketId });
  }, [ensureWsReady, stopAllMedia, wrapNoiseLocked, buildCallPeerConnection, sendWs, notify]);

  const rejectIncomingCall = useCallback(() => {
    const inc = incomingCallRef.current;
    if (!inc) return;
    if (ringtoneStopRef.current) {
      ringtoneStopRef.current();
      ringtoneStopRef.current = null;
    }
    sendWs({
      type: 'call:reject',
      callId: inc.callId,
      toSocketId: inc.fromSocketId,
      reason: 'Cuộc gọi đã bị từ chối.',
    });
    incomingCallRef.current = null;
    setIncomingCall(null);
  }, [sendWs]);

  const endActiveCall = useCallback(() => {
    const cur = activeCallRef.current;
    if (cur) {
      sendWs({
        type: 'call:end',
        callId: cur.callId,
        toSocketId: cur.peerSocketId,
        reason: `${profileRef.current.displayName} đã kết thúc cuộc gọi.`,
      });
    }
    teardownCallMedia();
  }, [sendWs, teardownCallMedia]);

  const toggleCallMic = useCallback(() => {
    const stream = callLocalStreamRef.current;
    if (!stream) return;
    const nextEnabled = !stream.getAudioTracks().some((t) => t.enabled);
    for (const track of stream.getAudioTracks()) track.enabled = nextEnabled;
    for (const track of callNoiseLockRef.current?.rawStream.getAudioTracks() || []) {
      track.enabled = nextEnabled;
    }
    setActiveCall((prev) => (prev ? { ...prev, micOn: nextEnabled } : prev));
  }, []);

  const toggleCallCam = useCallback(() => {
    const stream = callLocalStreamRef.current;
    if (!stream) return;
    const vTracks = stream.getVideoTracks();
    if (!vTracks.length) return;
    const nextEnabled = !vTracks.some((t) => t.enabled);
    for (const track of vTracks) track.enabled = nextEnabled;
    setActiveCall((prev) => (prev ? { ...prev, camOn: nextEnabled } : prev));
  }, []);

  const toggleCallScreenShare = useCallback(async () => {
    const cur = activeCallRef.current;
    const pc = callPcRef.current;
    const currentStream = callLocalStreamRef.current;
    if (!cur || !pc || !currentStream) return;

    try {
      if (!cur.screenSharing) {
        const screenStream = await acquireScreenStream();
        const screenTrack = screenStream.getVideoTracks()[0];
        if (!screenTrack) return;
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(screenTrack);
        } else {
          pc.addTrack(screenTrack, screenStream);
          // Renegotiate SDP so remote audio-only peer opens a video m-line!
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          sendWs({ type: 'call:offer', callId: cur.callId, toSocketId: cur.peerSocketId, sdp: offer });
        }
        const merged = new MediaStream([...currentStream.getAudioTracks(), screenTrack]);
        for (const oldV of currentStream.getVideoTracks()) oldV.stop();
        callLocalStreamRef.current = merged;
        setLocalCallStream(merged);
        setActiveCall((prev) => (prev ? { ...prev, screenSharing: true, camOn: true } : prev));

        screenTrack.onended = () => {
          setActiveCall((prev) => (prev ? { ...prev, screenSharing: false } : prev));
        };
      } else {
        const camStream = await acquireUserMedia({ video: true, audio: false });
        const camTrack = camStream.getVideoTracks()[0];
        if (!camTrack) return;
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(camTrack);
        for (const oldV of currentStream.getVideoTracks()) oldV.stop();
        const merged = new MediaStream([...currentStream.getAudioTracks(), camTrack]);
        callLocalStreamRef.current = merged;
        setLocalCallStream(merged);
        setActiveCall((prev) => (prev ? { ...prev, screenSharing: false, camOn: true } : prev));
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể chuyển nguồn màn hình', 'error');
    }
  }, [sendWs, notify]);

  // ---- Livestream Actions ----
  const acquireLiveStreamBundle = useCallback(
    async (
      mode: 'camera' | 'screen' | 'screen_cam' | 'demo',
      title: string,
      videoDeviceId?: string,
      audioDeviceId?: string,
    ): Promise<{ stream: MediaStream; cleanup: (() => void) | null }> => {
      if (mode === 'screen') {
        const stream = await acquireScreenWithMic(audioDeviceId);
        return { stream, cleanup: null };
      }
      if (mode === 'screen_cam') {
        const screenStream = await acquireScreenStream();
        try {
          const camStream = await acquireUserMedia({
            video: true,
            audio: true,
            videoDeviceId,
            audioDeviceId,
          });
          const pip = createPipLiveStream(screenStream, camStream, profileRef.current.displayName);
          return { stream: pip.stream, cleanup: pip.cleanup };
        } catch {
          notify('Không phát hiện Camera phụ — tự động chuyển sang Chia sẻ Màn hình.', 'success');
          return { stream: screenStream, cleanup: null };
        }
      }
      if (mode === 'demo') {
        const demo = createDemoLiveStream(title, profileRef.current.displayName);
        return { stream: demo.stream, cleanup: demo.cleanup };
      }
      try {
        const camStream = await acquireUserMedia({
          video: true,
          audio: true,
          videoDeviceId,
          audioDeviceId,
        });
        return { stream: camStream, cleanup: null };
      } catch {
        const demo = createDemoLiveStream(title, profileRef.current.displayName);
        notify('Không tìm thấy Webcam vật lý — tự động phát bằng luồng Studio Live để không gián đoạn.', 'success');
        return { stream: demo.stream, cleanup: demo.cleanup };
      }
    },
    [notify],
  );

  const startLiveStream = useCallback(
    async (opts: {
      title: string;
      topic: CommunityPostTopic;
      sourceMode: 'camera' | 'screen' | 'screen_cam' | 'demo';
      videoDeviceId?: string;
      audioDeviceId?: string;
      preAcquiredStream?: MediaStream | null;
      preAcquiredCleanup?: (() => void) | null;
    }) => {
      if (activeCallRef.current || activeRoomRef.current) {
        const msg = 'Hãy rời cuộc gọi/phòng hiện tại trước khi phát Livestream.';
        setLiveError(msg);
        notify(msg, 'error');
        return;
      }
      const wsReady = await ensureWsReady();
      if (!wsReady) {
        const msg = 'Không kết nối được máy chủ tín hiệu Live WebSocket. Vui lòng thử lại.';
        setLiveError(msg);
        notify(msg, 'error');
        return;
      }

      setLiveError(null);
      stopAllMedia();
      teardownHostLive();

      let stream: MediaStream;
      let cleanup: (() => void) | null = null;
      try {
        if (opts.preAcquiredStream && opts.preAcquiredStream.getTracks().length > 0) {
          stream = opts.preAcquiredStream;
          cleanup = opts.preAcquiredCleanup || null;
        } else {
          const acquired = await acquireLiveStreamBundle(
            opts.sourceMode,
            opts.title,
            opts.videoDeviceId,
            opts.audioDeviceId,
          );
          stream = acquired.stream;
          cleanup = acquired.cleanup;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không khởi tạo được luồng phát Live';
        setLiveError(msg);
        notify(msg, 'error');
        return;
      }

      const lockedStream = wrapNoiseLocked(hostNoiseLockRef, stream);
      hostDemoCleanupRef.current = cleanup;
      hostLocalStreamRef.current = lockedStream;
      setHostLocalStream(lockedStream);
      setHostMicOn(lockedStream.getAudioTracks().some((t) => t.enabled));
      setHostCamOn(lockedStream.getVideoTracks().some((t) => t.enabled));

      sendWs({
        type: 'live:start',
        title: opts.title,
        topic: opts.topic,
        sourceMode: opts.sourceMode,
      });
    },
    [ensureWsReady, stopAllMedia, teardownHostLive, acquireLiveStreamBundle, wrapNoiseLocked, sendWs, notify],
  );

  const switchLiveSource = useCallback(
    async (
      nextMode: 'camera' | 'screen' | 'screen_cam' | 'demo',
      devices?: { videoDeviceId?: string; audioDeviceId?: string },
    ) => {
      const live = hostingLiveRef.current;
      if (!live) return;
      setLiveError(null);

      let nextStream: MediaStream;
      let nextCleanup: (() => void) | null = null;
      try {
        const acquired = await acquireLiveStreamBundle(
          nextMode,
          live.title,
          devices?.videoDeviceId,
          devices?.audioDeviceId,
        );
        nextStream = acquired.stream;
        nextCleanup = acquired.cleanup;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không đổi được nguồn livestream';
        setLiveError(msg);
        notify(msg, 'error');
        return;
      }

      const rawNextStream = nextStream;
      if (hostDemoCleanupRef.current) {
        hostDemoCleanupRef.current();
        hostDemoCleanupRef.current = null;
      }
      const prevStream = hostLocalStreamRef.current;
      const lockedNextStream = wrapNoiseLocked(hostNoiseLockRef, rawNextStream);
      const nextVideo = lockedNextStream.getVideoTracks()[0];
      const nextAudio = lockedNextStream.getAudioTracks()[0];
      for (const [viewerSid, pc] of hostPcMapRef.current.entries()) {
        let needsRenegotiate = false;
        const senders = pc.getSenders();
        if (nextVideo) {
          const vSender = senders.find((s) => s.track?.kind === 'video');
          if (vSender) {
            await vSender.replaceTrack(nextVideo).catch(() => {});
          } else {
            pc.addTrack(nextVideo, lockedNextStream);
            needsRenegotiate = true;
          }
        }
        if (nextAudio) {
          const aSender = senders.find((s) => s.track?.kind === 'audio');
          if (aSender) {
            await aSender.replaceTrack(nextAudio).catch(() => {});
          } else {
            pc.addTrack(nextAudio, lockedNextStream);
            needsRenegotiate = true;
          }
        }
        if (needsRenegotiate) {
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendWs({ type: 'live:offer', streamId: live.id, toSocketId: viewerSid, sdp: offer });
          } catch {
            // ignore
          }
        }
      }

      stopMediaStream(prevStream);
      hostDemoCleanupRef.current = nextCleanup;
      hostLocalStreamRef.current = lockedNextStream;
      setHostLocalStream(lockedNextStream);
      setHostMicOn(lockedNextStream.getAudioTracks().some((t) => t.enabled));
      setHostCamOn(lockedNextStream.getVideoTracks().some((t) => t.enabled));
      setHostingLive((prev) => (prev ? { ...prev, sourceMode: nextMode } : prev));
      sendWs({ type: 'live:source-updated', streamId: live.id, sourceMode: nextMode });
    },
    [acquireLiveStreamBundle, wrapNoiseLocked, sendWs, notify],
  );

  const toggleLiveMic = useCallback(() => {
    const stream = hostLocalStreamRef.current;
    if (!stream) return;
    const next = !stream.getAudioTracks().some((t) => t.enabled);
    for (const t of stream.getAudioTracks()) t.enabled = next;
    for (const t of hostNoiseLockRef.current?.rawStream.getAudioTracks() || []) t.enabled = next;
    setHostMicOn(next);
  }, []);

  const toggleLiveCam = useCallback(() => {
    const stream = hostLocalStreamRef.current;
    if (!stream) return;
    const next = !stream.getVideoTracks().some((t) => t.enabled);
    for (const t of stream.getVideoTracks()) t.enabled = next;
    setHostCamOn(next);
  }, []);

  const endLiveStream = useCallback(() => {
    if (hostingLiveRef.current) {
      sendWs({ type: 'live:end', streamId: hostingLiveRef.current.id });
    }
    teardownHostLive();
    notify('Đã kết thúc phiên livestream.', 'success');
  }, [sendWs, teardownHostLive, notify]);

  const joinLiveStream = useCallback(
    async (streamId: string) => {
      const wsReady = await ensureWsReady();
      if (!wsReady) {
        notify('Chưa kết nối được tới máy chủ Live WebSocket.', 'error');
        return;
      }
      stopAllMedia();
      teardownViewerLive();
      setLiveConnectionState('connecting');
      sendWs({ type: 'live:join', streamId });
      liveWatchdogRef.current = window.setTimeout(() => {
        if (!viewerRemoteStreamRef.current && watchingLiveRef.current?.id === streamId) {
          sendWs({ type: 'live:request-offer', streamId });
        }
      }, 3500);
    },
    [ensureWsReady, stopAllMedia, teardownViewerLive, sendWs, notify],
  );

  const requestLiveStreamReconnect = useCallback(async () => {
    const watched = watchingLiveRef.current;
    if (!watched) return;
    const ready = await ensureWsReady();
    if (!ready) return;
    setLiveConnectionState('connecting');
    sendWs({ type: 'live:request-offer', streamId: watched.id });
    notify('Đang yêu cầu đồng bộ lại luồng hình ảnh từ Host...', 'success');
  }, [ensureWsReady, sendWs, notify]);

  const leaveLiveStream = useCallback(() => {
    if (watchingLiveRef.current) {
      sendWs({ type: 'live:leave', streamId: watchingLiveRef.current.id });
    }
    teardownViewerLive();
  }, [sendWs, teardownViewerLive]);

  const sendLiveChat = useCallback(
    (text: string) => {
      const targetId = hostingLiveRef.current?.id || watchingLiveRef.current?.id;
      const clean = text.trim();
      if (!targetId || !clean) return;
      sendWs({ type: 'live:chat', streamId: targetId, text: clean });
    },
    [sendWs],
  );

  const sendLiveReaction = useCallback(
    (emoji: string) => {
      const targetId = hostingLiveRef.current?.id || watchingLiveRef.current?.id;
      if (!targetId) return;
      sendWs({ type: 'live:reaction', streamId: targetId, emoji });
    },
    [sendWs],
  );

  // ---- Group Discussion Rooms ----
  const acquireRoomLocalMedia = useCallback(
    async (withVideo: boolean): Promise<{ stream: MediaStream | null; cam: boolean; mic: boolean }> => {
      try {
        const s = await acquireUserMedia({ video: withVideo, audio: true });
        return { stream: s, cam: withVideo, mic: true };
      } catch {
        if (withVideo) {
          try {
            const audioOnly = await acquireUserMedia({ video: false, audio: true });
            return { stream: audioOnly, cam: false, mic: true };
          } catch {
            // fall through to avatar stream
          }
        }
        const avatarStream = createAvatarFallbackStream(
          profileRef.current.displayName,
          profileRef.current.avatarEmoji,
          profileRef.current.avatarColor,
        );
        notify('Vào phòng ở chế độ Avatar Studio & Nghe (không yêu cầu Webcam).', 'success');
        return { stream: avatarStream, cam: true, mic: false };
      }
    },
    [notify],
  );

  const createGroupRoom = useCallback(
    async (opts: { name: string; topic: CommunityPostTopic; withVideo?: boolean }) => {
      const wsReady = await ensureWsReady();
      if (!wsReady) {
        notify('Chưa kết nối được máy chủ phòng thảo luận WebSocket.', 'error');
        return;
      }
      stopAllMedia();
      teardownGroupRoom();
      const { stream, cam, mic } = await acquireRoomLocalMedia(opts.withVideo !== false);
      const locked = stream ? wrapNoiseLocked(roomNoiseLockRef, stream) : null;
      roomLocalStreamRef.current = locked;
      setRoomLocalStream(locked);
      setRoomCamOn(cam);
      setRoomMicOn(mic);
      sendWs({ type: 'room:create', name: opts.name, topic: opts.topic, camOn: cam });
    },
    [ensureWsReady, stopAllMedia, teardownGroupRoom, acquireRoomLocalMedia, wrapNoiseLocked, sendWs, notify],
  );

  const joinGroupRoom = useCallback(
    async (roomId: string, withVideo = true) => {
      const wsReady = await ensureWsReady();
      if (!wsReady) {
        notify('Chưa kết nối được máy chủ phòng thảo luận WebSocket.', 'error');
        return;
      }
      stopAllMedia();
      teardownGroupRoom();
      const { stream, cam, mic } = await acquireRoomLocalMedia(withVideo);
      const locked = stream ? wrapNoiseLocked(roomNoiseLockRef, stream) : null;
      roomLocalStreamRef.current = locked;
      setRoomLocalStream(locked);
      setRoomCamOn(cam);
      setRoomMicOn(mic);
      sendWs({ type: 'room:join', roomId, camOn: cam });
    },
    [ensureWsReady, stopAllMedia, teardownGroupRoom, acquireRoomLocalMedia, wrapNoiseLocked, sendWs, notify],
  );

  const leaveGroupRoom = useCallback(() => {
    if (activeRoomRef.current) {
      sendWs({ type: 'room:leave', roomId: activeRoomRef.current.id });
    }
    teardownGroupRoom();
  }, [sendWs, teardownGroupRoom]);

  const toggleRoomMic = useCallback(() => {
    const stream = roomLocalStreamRef.current;
    if (!stream) return;
    const next = !stream.getAudioTracks().some((t) => t.enabled);
    for (const t of stream.getAudioTracks()) t.enabled = next;
    for (const t of roomNoiseLockRef.current?.rawStream.getAudioTracks() || []) t.enabled = next;
    setRoomMicOn(next);
    if (activeRoomRef.current) {
      sendWs({ type: 'room:media-state', roomId: activeRoomRef.current.id, micOn: next, camOn: roomCamOn });
    }
  }, [roomCamOn, sendWs]);

  const toggleRoomCam = useCallback(() => {
    const stream = roomLocalStreamRef.current;
    if (!stream) return;
    const next = !stream.getVideoTracks().some((t) => t.enabled);
    for (const t of stream.getVideoTracks()) t.enabled = next;
    setRoomCamOn(next);
    if (activeRoomRef.current) {
      sendWs({ type: 'room:media-state', roomId: activeRoomRef.current.id, micOn: roomMicOn, camOn: next });
    }
  }, [roomMicOn, sendWs]);

  const toggleRoomScreen = useCallback(async () => {
    const room = activeRoomRef.current;
    if (!room) return;
    try {
      const screenStream = await acquireScreenStream();
      const track = screenStream.getVideoTracks()[0];
      if (!track) return;
      for (const [peerSid, pc] of roomPcMapRef.current.entries()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(track).catch(() => {});
        } else {
          pc.addTrack(track, screenStream);
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendWs({ type: 'room:offer', roomId: room.id, toSocketId: peerSid, sdp: offer });
          } catch {
            // ignore
          }
        }
      }
      const audioTracks = roomLocalStreamRef.current?.getAudioTracks() || [];
      for (const oldV of roomLocalStreamRef.current?.getVideoTracks() || []) oldV.stop();
      const nextLocal = new MediaStream([...audioTracks, track]);
      roomLocalStreamRef.current = nextLocal;
      setRoomLocalStream(nextLocal);
      setRoomScreenSharing(true);
      setRoomCamOn(true);
      sendWs({ type: 'room:media-state', roomId: room.id, micOn: roomMicOn, camOn: true });
      track.onended = () => setRoomScreenSharing(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không chia sẻ được màn hình', 'error');
    }
  }, [roomMicOn, sendWs, notify]);

  // Client safety-net auto-cutoff matching authoritative server 60s Call/Room & 120s Live limits
  useEffect(() => {
    const endsAt = activeCall?.endsAt;
    if (!endsAt) return;
    const msLeft = Math.max(0, endsAt - Date.now()) + 600;
    const timer = window.setTimeout(() => {
      if (activeCallRef.current?.endsAt === endsAt) {
        endActiveCall();
        notify('Cuộc gọi đã tự động kết thúc sau giới hạn tối đa 1 phút.', 'success');
      }
    }, msLeft);
    return () => window.clearTimeout(timer);
  }, [activeCall?.endsAt, endActiveCall, notify]);

  useEffect(() => {
    const endsAtStr = hostingLive?.endsAt;
    if (!endsAtStr) return;
    const endsAt = new Date(endsAtStr).getTime();
    if (!Number.isFinite(endsAt)) return;
    const msLeft = Math.max(0, endsAt - Date.now()) + 800;
    const timer = window.setTimeout(() => {
      if (hostingLiveRef.current?.endsAt === endsAtStr) {
        endLiveStream();
      }
    }, msLeft);
    return () => window.clearTimeout(timer);
  }, [hostingLive?.endsAt, endLiveStream]);

  useEffect(() => {
    const endsAtStr = activeRoom?.endsAt;
    if (!endsAtStr) return;
    const endsAt = new Date(endsAtStr).getTime();
    if (!Number.isFinite(endsAt)) return;
    const msLeft = Math.max(0, endsAt - Date.now()) + 800;
    const timer = window.setTimeout(() => {
      if (activeRoomRef.current?.endsAt === endsAtStr) {
        leaveGroupRoom();
        notify('Phòng gọi nhóm đã tự động kết thúc sau giới hạn tối đa 1 phút.', 'success');
      }
    }, msLeft);
    return () => window.clearTimeout(timer);
  }, [activeRoom?.endsAt, leaveGroupRoom, notify]);

  // Immediate cleanup on browser close/refresh + Live pause notification when host switches tabs
  useEffect(() => {
    let beaconFiredForCurrent = false;

    const handleExit = () => {
      const liveHost = hostingLiveRef.current;
      const liveWatch = watchingLiveRef.current;
      const callNow = activeCallRef.current;
      const roomNow = activeRoomRef.current;
      if (!liveHost && !liveWatch && !callNow && !roomNow) return;

      const reason = 'Người phát đã thoát trình duyệt — phiên đã kết thúc.';
      try {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          if (liveHost) wsRef.current.send(JSON.stringify({ type: 'live:end', streamId: liveHost.id }));
          if (callNow) wsRef.current.send(JSON.stringify({ type: 'call:end', callId: callNow.callId, reason }));
          if (roomNow) wsRef.current.send(JSON.stringify({ type: 'room:leave', roomId: roomNow.id }));
          if (liveWatch) wsRef.current.send(JSON.stringify({ type: 'live:leave', streamId: liveWatch.id }));
        }
      } catch {
        // ignore synchronous close write failures
      }

      if (!beaconFiredForCurrent && typeof navigator.sendBeacon === 'function') {
        beaconFiredForCurrent = true;
        try {
          const payload = JSON.stringify({
            socketId: socketIdRef.current || undefined,
            userId: profileRef.current.userId,
            streamId: liveHost?.id,
            callId: callNow?.callId,
            roomId: roomNow?.id,
            reason,
          });
          navigator.sendBeacon(
            '/api/community/realtime/beacon-leave',
            new Blob([payload], { type: 'application/json' }),
          );
        } catch {
          // ignore beacon serialization failure
        }
      }
    };

    const handlePageShow = () => {
      beaconFiredForCurrent = false;
    };

    const handleVisibility = () => {
      const host = hostingLiveRef.current;
      if (!host) return;
      const hidden = Boolean(document.hidden);
      sendWs({
        type: 'live:pause-state',
        streamId: host.id,
        paused: hidden,
        reason: hidden ? 'Người phát đang tạm rời tab trình duyệt...' : '',
      });
    };

    window.addEventListener('pagehide', handleExit);
    window.addEventListener('beforeunload', handleExit);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', handleExit);
      window.removeEventListener('beforeunload', handleExit);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [sendWs]);

  const value: CommunityContextValue = {
    profile,
    socketId,
    wsConnected,
    updateProfile,
    switchTabIdentity,
    onlineUsers,
    posts,
    activeTopic,
    setActiveTopic,
    searchQuery,
    setSearchQuery,
    loadingFeed,
    refreshFeed,
    createPost,
    deletePost,
    reactToPost,
    bookmarkPost,
    addComment,
    toggleCommentLike,
    openChatChannelId,
    openChatChannel,
    openDmWith,
    closeChat,
    messagesByChannel,
    typingByChannel,
    unreadByChannel,
    knownUsers,
    sendChatMessage,
    sendTyping,
    noiseLockEnabled,
    toggleNoiseLock,
    incomingCall,
    activeCall,
    callConnectionState,
    localCallStream,
    remoteCallStream,
    startCall,
    acceptIncomingCall,
    rejectIncomingCall,
    endActiveCall,
    toggleCallMic,
    toggleCallCam,
    toggleCallScreenShare,
    liveStreams,
    hostingLive,
    hostLocalStream,
    hostMicOn,
    hostCamOn,
    watchingLive,
    viewerRemoteStream,
    liveConnectionState,
    liveReactionBursts,
    liveLauncherOpen,
    setLiveLauncherOpen,
    liveError,
    setLiveError,
    startLiveStream,
    switchLiveSource,
    toggleLiveMic,
    toggleLiveCam,
    endLiveStream,
    joinLiveStream,
    requestLiveStreamReconnect,
    leaveLiveStream,
    sendLiveChat,
    sendLiveReaction,
    groupRooms,
    activeRoom,
    roomLocalStream,
    roomRemoteStreams,
    roomMicOn,
    roomCamOn,
    roomScreenSharing,
    createGroupRoom,
    joinGroupRoom,
    leaveGroupRoom,
    toggleRoomMic,
    toggleRoomCam,
    toggleRoomScreen,
  };

  return <CommunityContext.Provider value={value}>{children}</CommunityContext.Provider>;
}

export function useCommunity(): CommunityContextValue {
  const ctx = useContext(CommunityContext);
  if (!ctx) throw new Error('useCommunity must be used inside CommunityProvider');
  return ctx;
}
