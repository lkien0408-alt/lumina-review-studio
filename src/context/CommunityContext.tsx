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
  createDemoLiveStream,
  createPeerConnection,
  createPipLiveStream,
  playIncomingRingtone,
  stopMediaStream,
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
  sendChatMessage: (channelId: string, content: string) => void;
  sendTyping: (channelId: string, isTyping: boolean) => void;

  // 1-to-1 WebRTC Calling
  incomingCall: IncomingCallState | null;
  activeCall: ActiveCallState | null;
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
  const { user: authUser } = useAuth();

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

  // Mutable Refs for WS handlers
  const wsRef = useRef<WebSocket | null>(null);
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

  const hostPcMapRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const hostLocalStreamRef = useRef<MediaStream | null>(null);
  const hostDemoCleanupRef = useRef<(() => void) | null>(null);
  const hostingLiveRef = useRef(hostingLive);
  hostingLiveRef.current = hostingLive;
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);
  const viewerPendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const watchingLiveRef = useRef(watchingLive);
  watchingLiveRef.current = watchingLive;

  const roomPcMapRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const roomLocalStreamRef = useRef<MediaStream | null>(null);
  const activeRoomRef = useRef(activeRoom);
  activeRoomRef.current = activeRoom;
  const roomPendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());

  const sendWs = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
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
    stopMediaStream(callLocalStreamRef.current);
    callLocalStreamRef.current = null;
    callPendingIceRef.current = [];
    setLocalCallStream(null);
    setRemoteCallStream(null);
    setActiveCall(null);
    setIncomingCall(null);
  }, []);

  const teardownHostLive = useCallback(() => {
    for (const pc of hostPcMapRef.current.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    hostPcMapRef.current.clear();
    if (hostDemoCleanupRef.current) {
      hostDemoCleanupRef.current();
      hostDemoCleanupRef.current = null;
    }
    stopMediaStream(hostLocalStreamRef.current);
    hostLocalStreamRef.current = null;
    setHostLocalStream(null);
    setHostingLive(null);
  }, []);

  const teardownViewerLive = useCallback(() => {
    if (viewerPcRef.current) {
      try {
        viewerPcRef.current.close();
      } catch {
        // ignore
      }
      viewerPcRef.current = null;
    }
    viewerPendingIceRef.current = [];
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
    stopMediaStream(roomLocalStreamRef.current);
    roomLocalStreamRef.current = null;
    setRoomLocalStream(null);
    setRoomRemoteStreams({});
    setActiveRoom(null);
    setRoomScreenSharing(false);
  }, []);

  const buildCallPeerConnection = useCallback(
    (callId: string, peerSocketId: string, stream: MediaStream) => {
      if (callPcRef.current) {
        try {
          callPcRef.current.close();
        } catch {
          // ignore
        }
      }
      callPendingIceRef.current = [];
      const pc = createPeerConnection({
        onIceCandidate: (candidate) => {
          sendWs({ type: 'call:ice', callId, toSocketId: peerSocketId, candidate });
        },
        onRemoteStream: (remote) => {
          setRemoteCallStream(remote);
        },
        onConnectionStateChange: (state) => {
          if (state === 'connected') {
            setActiveCall((prev) =>
              prev && prev.callId === callId
                ? { ...prev, status: 'connected', connectedAt: prev.connectedAt || Date.now() }
                : prev,
            );
          } else if (state === 'failed') {
            notify('Kết nối P2P gặp trở ngại NAT/Firewall.', 'error');
          }
        },
      });
      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }
      callPcRef.current = pc;
      return pc;
    },
    [sendWs, notify],
  );

  const buildRoomPeerConnection = useCallback(
    (roomId: string, peerSocketId: string) => {
      const prevPc = roomPcMapRef.current.get(peerSocketId);
      if (prevPc) {
        try {
          prevPc.close();
        } catch {
          // ignore
        }
      }
      const pc = createPeerConnection({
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

  // Initial REST bootstrap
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
    let backoffMs = 1000;

    const connect = () => {
      if (disposed) return;
      const ws = new WebSocket(getCommunityWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        backoffMs = 1000;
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
          const sid = String(msg.socketId || '');
          socketIdRef.current = sid;
          setSocketId(sid);
          const users = (msg.onlineUsers as OnlineUser[]) || [];
          setOnlineUsers(users);
          rememberUsers(users);
          setLiveStreams((msg.liveStreams as LiveStreamSession[]) || []);
          setGroupRooms((msg.groupRooms as GroupCallRoom[]) || []);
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
          setIncomingCall({ callId, callType, fromSocketId, fromUser });
          return;
        }

        if (type === 'call:accepted') {
          const callId = String(msg.callId || '');
          const fromSocketId = String(msg.fromSocketId || '');
          const cur = activeCallRef.current;
          const pc = callPcRef.current;
          if (cur && cur.callId === callId && pc) {
            setActiveCall((prev) => (prev ? { ...prev, status: 'connecting', peerSocketId: fromSocketId } : prev));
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

        if (type === 'call:offer') {
          const callId = String(msg.callId || '');
          const fromSocketId = String(msg.fromSocketId || '');
          const sdp = msg.sdp as RTCSessionDescriptionInit;
          const pc = callPcRef.current;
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
          if (!pc || !cand) return;
          if (pc.remoteDescription) {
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
            if (mine) setHostingLive(mine);
          }
          if (watchingLiveRef.current) {
            const watched = streams.find((s) => s.id === watchingLiveRef.current?.id);
            if (watched) setWatchingLive(watched);
          }
          return;
        }

        if (type === 'live:started') {
          const session = msg.session as LiveStreamSession;
          setHostingLive(session);
          setLiveLauncherOpen(false);
          notify('Đang phát trực tiếp trên Lumina Connect!', 'success');
          return;
        }

        if (type === 'live:joined') {
          const session = msg.session as LiveStreamSession;
          setWatchingLive(session);
          return;
        }

        if (type === 'live:viewer-joined') {
          const streamId = String(msg.streamId || '');
          const viewerSocketId = String(msg.viewerSocketId || '');
          const stream = hostLocalStreamRef.current;
          if (!hostingLiveRef.current || hostingLiveRef.current.id !== streamId || !stream) return;

          const prevPc = hostPcMapRef.current.get(viewerSocketId);
          if (prevPc) {
            try {
              prevPc.close();
            } catch {
              // ignore
            }
          }
          const pc = createPeerConnection({
            onIceCandidate: (candidate) => {
              sendWs({ type: 'live:ice', streamId, toSocketId: viewerSocketId, candidate });
            },
            onRemoteStream: () => {},
          });
          for (const track of stream.getTracks()) {
            pc.addTrack(track, stream);
          }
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
          return;
        }

        if (type === 'live:offer') {
          const streamId = String(msg.streamId || '');
          const fromSocketId = String(msg.fromSocketId || '');
          const sdp = msg.sdp as RTCSessionDescriptionInit;
          if (viewerPcRef.current) {
            try {
              viewerPcRef.current.close();
            } catch {
              // ignore
            }
          }
          const pc = createPeerConnection({
            onIceCandidate: (candidate) => {
              sendWs({ type: 'live:ice', streamId, toSocketId: fromSocketId, candidate });
            },
            onRemoteStream: (remote) => {
              setViewerRemoteStream(remote);
            },
          });
          viewerPcRef.current = pc;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            for (const cand of viewerPendingIceRef.current) {
              await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            }
            viewerPendingIceRef.current = [];
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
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
          }
          return;
        }

        if (type === 'live:ice') {
          const fromSocketId = String(msg.fromSocketId || '');
          const cand = msg.candidate as RTCIceCandidateInit;
          if (!cand) return;
          const hostTargetPc = hostPcMapRef.current.get(fromSocketId);
          if (hostTargetPc) {
            await hostTargetPc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          } else if (viewerPcRef.current) {
            if (viewerPcRef.current.remoteDescription) {
              await viewerPcRef.current.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            } else {
              viewerPendingIceRef.current.push(cand);
            }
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
          teardownViewerLive();
          notify(String(msg.reason || msg.message || 'Phiên livestream đã kết thúc.'), 'error');
          return;
        }

        // ---- Group Rooms ----
        if (type === 'rooms:list') {
          const rooms = (msg.rooms as GroupCallRoom[]) || [];
          setGroupRooms(rooms);
          if (activeRoomRef.current) {
            const mine = rooms.find((r) => r.id === activeRoomRef.current?.id);
            if (mine) setActiveRoom(mine);
          }
          return;
        }

        if (type === 'room:joined') {
          const room = msg.room as GroupCallRoom;
          setActiveRoom(room);
          return;
        }

        if (type === 'room:peer-joined') {
          const roomId = String(msg.roomId || '');
          const participant = msg.participant as { socketId: string };
          if (!activeRoomRef.current || activeRoomRef.current.id !== roomId) return;
          const pc = buildRoomPeerConnection(roomId, participant.socketId);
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
          const pc = buildRoomPeerConnection(roomId, fromSocketId);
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
          if (!pc || !cand) return;
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          } else {
            const arr = roomPendingIceRef.current.get(fromSocketId) || [];
            arr.push(cand);
            roomPendingIceRef.current.set(fromSocketId, arr);
          }
          return;
        }

        if (type === 'room:error') {
          notify(String(msg.message || 'Không thể vào phòng.'), 'error');
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        setSocketId(null);
        socketIdRef.current = null;
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, backoffMs);
          backoffMs = Math.min(6000, backoffMs * 1.5);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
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
    sendWs({ type: 'auth', profile: fresh });
    notify(`Đang dùng danh tính tab riêng: ${fresh.displayName}`, 'success');
  }, [sendWs, notify]);

  // Keep Community identity synchronized whenever the user logs in / edits profile via Auth
  useEffect(() => {
    if (!authUser) return;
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
    try {
      localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(synced));
    } catch {
      // ignore
    }
    sendWs({ type: 'auth', profile: synced });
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
    [notify],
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

  const toggleCommentLike = useCallback(
    async (postId: string, commentId: string) => {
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
    },
    [],
  );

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
    (channelId: string, content: string) => {
      const clean = content.trim();
      if (!clean) return;
      sendWs({ type: 'chat:send', channelId, content: clean });
    },
    [sendWs],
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
      if (activeCallRef.current || hostingLiveRef.current || activeRoomRef.current) {
        notify('Hãy kết thúc phiên gọi/live hiện tại trước khi bắt đầu cuộc gọi mới.', 'error');
        return;
      }
      stopAllMedia();
      let stream: MediaStream;
      let effectiveType = callType;
      try {
        stream = await acquireUserMedia({ video: callType === 'video', audio: true });
      } catch (err) {
        if (callType === 'video') {
          try {
            stream = await acquireUserMedia({ video: false, audio: true });
            effectiveType = 'audio';
            notify('Không tìm thấy camera nên tự chuyển sang Gọi Thoại.', 'error');
          } catch (audioErr) {
            notify(audioErr instanceof Error ? audioErr.message : String(err), 'error');
            return;
          }
        } else {
          notify(err instanceof Error ? err.message : 'Không mở được Micro', 'error');
          return;
        }
      }

      const callId = generateUuid();
      callLocalStreamRef.current = stream;
      setLocalCallStream(stream);
      buildCallPeerConnection(callId, targetUser.socketId, stream);
      setActiveCall({
        callId,
        callType: effectiveType,
        peerSocketId: targetUser.socketId,
        peerUser: targetUser,
        status: 'ringing',
        micOn: stream.getAudioTracks().some((t) => t.enabled),
        camOn: stream.getVideoTracks().some((t) => t.enabled),
        screenSharing: false,
      });

      sendWs({
        type: 'call:invite',
        callId,
        targetUserId: targetUser.userId,
        targetSocketId: targetUser.socketId,
        callType: effectiveType,
      });
    },
    [stopAllMedia, buildCallPeerConnection, sendWs, notify],
  );

  const acceptIncomingCall = useCallback(async () => {
    const inc = incomingCallRef.current;
    if (!inc) return;
    if (ringtoneStopRef.current) {
      ringtoneStopRef.current();
      ringtoneStopRef.current = null;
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
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Không thể truy cập Micro/Camera', 'error');
        sendWs({
          type: 'call:reject',
          callId: inc.callId,
          toSocketId: inc.fromSocketId,
          reason: 'Thiết bị bên kia chưa cấp quyền Micro/Camera.',
        });
        setIncomingCall(null);
        return;
      }
    }

    callLocalStreamRef.current = stream;
    setLocalCallStream(stream);
    setIncomingCall(null);
    setActiveCall({
      callId: inc.callId,
      callType: camEnabled ? 'video' : 'audio',
      peerSocketId: inc.fromSocketId,
      peerUser: inc.fromUser,
      status: 'connecting',
      micOn: stream.getAudioTracks().some((t) => t.enabled),
      camOn: camEnabled && stream.getVideoTracks().some((t) => t.enabled),
      screenSharing: false,
    });
    buildCallPeerConnection(inc.callId, inc.fromSocketId, stream);
    sendWs({ type: 'call:accept', callId: inc.callId, toSocketId: inc.fromSocketId });
  }, [stopAllMedia, buildCallPeerConnection, sendWs, notify]);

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
  }, [notify]);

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
        const camStream = await acquireUserMedia({
          video: true,
          audio: true,
          videoDeviceId,
          audioDeviceId,
        });
        const pip = createPipLiveStream(screenStream, camStream, profileRef.current.displayName);
        return { stream: pip.stream, cleanup: pip.cleanup };
      }
      if (mode === 'demo') {
        const demo = createDemoLiveStream(title, profileRef.current.displayName);
        return { stream: demo.stream, cleanup: demo.cleanup };
      }
      const camStream = await acquireUserMedia({
        video: true,
        audio: true,
        videoDeviceId,
        audioDeviceId,
      });
      return { stream: camStream, cleanup: null };
    },
    [],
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

      hostDemoCleanupRef.current = cleanup;
      hostLocalStreamRef.current = stream;
      setHostLocalStream(stream);
      setHostMicOn(stream.getAudioTracks().some((t) => t.enabled));
      setHostCamOn(stream.getVideoTracks().some((t) => t.enabled));

      sendWs({
        type: 'live:start',
        title: opts.title,
        topic: opts.topic,
        sourceMode: opts.sourceMode,
      });
    },
    [stopAllMedia, teardownHostLive, acquireLiveStreamBundle, sendWs, notify],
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

      const nextVideo = nextStream.getVideoTracks()[0];
      const nextAudio = nextStream.getAudioTracks()[0];
      for (const [viewerSid, pc] of hostPcMapRef.current.entries()) {
        let needsRenegotiate = false;
        const senders = pc.getSenders();
        if (nextVideo) {
          const vSender = senders.find((s) => s.track?.kind === 'video');
          if (vSender) {
            await vSender.replaceTrack(nextVideo).catch(() => {});
          } else {
            pc.addTrack(nextVideo, nextStream);
            needsRenegotiate = true;
          }
        }
        if (nextAudio) {
          const aSender = senders.find((s) => s.track?.kind === 'audio');
          if (aSender) {
            await aSender.replaceTrack(nextAudio).catch(() => {});
          } else {
            pc.addTrack(nextAudio, nextStream);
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

      if (hostDemoCleanupRef.current) {
        hostDemoCleanupRef.current();
        hostDemoCleanupRef.current = null;
      }
      stopMediaStream(hostLocalStreamRef.current);
      hostDemoCleanupRef.current = nextCleanup;
      hostLocalStreamRef.current = nextStream;
      setHostLocalStream(nextStream);
      setHostMicOn(nextStream.getAudioTracks().some((t) => t.enabled));
      setHostCamOn(nextStream.getVideoTracks().some((t) => t.enabled));
      setHostingLive((prev) => (prev ? { ...prev, sourceMode: nextMode } : prev));
    },
    [acquireLiveStreamBundle, sendWs, notify],
  );

  const toggleLiveMic = useCallback(() => {
    const stream = hostLocalStreamRef.current;
    if (!stream) return;
    const next = !stream.getAudioTracks().some((t) => t.enabled);
    for (const t of stream.getAudioTracks()) t.enabled = next;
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
      stopAllMedia();
      teardownViewerLive();
      sendWs({ type: 'live:join', streamId });
    },
    [stopAllMedia, teardownViewerLive, sendWs],
  );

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
            // fall through to listen-only
          }
        }
        notify('Vào phòng ở chế độ Nghe & Chat (chưa tìm thấy Micro/Camera).', 'error');
        return { stream: null, cam: false, mic: false };
      }
    },
    [notify],
  );

  const createGroupRoom = useCallback(
    async (opts: { name: string; topic: CommunityPostTopic; withVideo?: boolean }) => {
      stopAllMedia();
      teardownGroupRoom();
      const { stream, cam, mic } = await acquireRoomLocalMedia(opts.withVideo !== false);
      roomLocalStreamRef.current = stream;
      setRoomLocalStream(stream);
      setRoomCamOn(cam);
      setRoomMicOn(mic);
      sendWs({ type: 'room:create', name: opts.name, topic: opts.topic, camOn: cam });
    },
    [stopAllMedia, teardownGroupRoom, acquireRoomLocalMedia, sendWs],
  );

  const joinGroupRoom = useCallback(
    async (roomId: string, withVideo = true) => {
      stopAllMedia();
      teardownGroupRoom();
      const { stream, cam, mic } = await acquireRoomLocalMedia(withVideo);
      roomLocalStreamRef.current = stream;
      setRoomLocalStream(stream);
      setRoomCamOn(cam);
      setRoomMicOn(mic);
      sendWs({ type: 'room:join', roomId, camOn: cam });
    },
    [stopAllMedia, teardownGroupRoom, acquireRoomLocalMedia, sendWs],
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
      for (const pc of roomPcMapRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(track).catch(() => {});
        } else {
          pc.addTrack(track, screenStream);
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
    incomingCall,
    activeCall,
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
