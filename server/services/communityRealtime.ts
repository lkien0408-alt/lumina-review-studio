import type { Server as HttpServer } from 'node:http';
import { v4 as uuid } from 'uuid';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  CommunityMessage,
  CommunityPost,
  CommunityPostTopic,
  CommunityProfile,
  GroupCallRoom,
  GroupRoomParticipant,
  LiveChatMessage,
  LiveStreamSession,
  OnlineUser,
} from '../communityTypes.js';
import {
  getRotatingOnlineBots,
  onRealUserChatMessage,
  onRealUserLiveStarted,
} from './communityBotService.js';
import { appendChannelMessage, upsertCommunityProfile } from './communityStore.js';

interface ClientConn {
  socketId: string;
  ws: WebSocket;
  isAlive: boolean;
  profile: CommunityProfile | null;
  status: OnlineUser['status'];
  activeCallPeerSocketId?: string;
  activeCallId?: string;
  watchingLiveId?: string;
  hostingLiveId?: string;
  activeRoomId?: string;
}

interface LiveStreamEntry {
  session: LiveStreamSession;
  viewerSockets: Set<string>;
}

const MAX_LIVE_VIEWERS = 12;
const MAX_ROOM_PEERS = 6;
const CALL_RING_TIMEOUT_MS = 45_000;
const ALLOWED_TOPICS: CommunityPostTopic[] = ['ypp', 'script', 'editing', 'showcase', 'qa'];

const clients = new Map<string, ClientConn>();
const liveStreams = new Map<string, LiveStreamEntry>();
const groupRooms = new Map<string, GroupCallRoom>();
const callRingTimers = new Map<string, NodeJS.Timeout>();

function clearRingTimer(callId?: string): void {
  if (!callId) return;
  const timer = callRingTimers.get(callId);
  if (timer) {
    clearTimeout(timer);
    callRingTimers.delete(callId);
  }
}

function safeSend(ws: WebSocket | undefined, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // ignore closed/broken socket write
  }
}

function broadcastAll(payload: unknown, excludeSocketId?: string): void {
  const raw = JSON.stringify(payload);
  for (const conn of clients.values()) {
    if (excludeSocketId && conn.socketId === excludeSocketId) continue;
    if (conn.ws.readyState === WebSocket.OPEN) {
      try {
        conn.ws.send(raw);
      } catch {
        // ignore broken socket
      }
    }
  }
}

function computeStatus(conn: ClientConn): OnlineUser['status'] {
  if (conn.hostingLiveId) return 'live';
  if (conn.activeCallPeerSocketId) return 'in_call';
  if (conn.activeRoomId) return 'in_room';
  return 'online';
}

function toOnlineUser(conn: ClientConn): OnlineUser | null {
  if (!conn.profile) return null;
  return {
    ...conn.profile,
    isBot: false,
    socketId: conn.socketId,
    status: conn.status,
  };
}

function statusPriority(status: OnlineUser['status']): number {
  if (status === 'live') return 4;
  if (status === 'in_call') return 3;
  if (status === 'in_room') return 2;
  return 1;
}

export function listOnlineUsers(): OnlineUser[] {
  const byUserId = new Map<string, OnlineUser>();
  for (const conn of clients.values()) {
    const user = toOnlineUser(conn);
    if (!user) continue;
    const prev = byUserId.get(user.userId);
    if (!prev || statusPriority(user.status) >= statusPriority(prev.status)) {
      byUserId.set(user.userId, user);
    }
  }
  for (const bot of getRotatingOnlineBots()) {
    if (!byUserId.has(bot.userId)) {
      byUserId.set(bot.userId, bot);
    }
  }
  return Array.from(byUserId.values());
}

export function listLiveSessions(): LiveStreamSession[] {
  return Array.from(liveStreams.values()).map((entry) => ({
    ...entry.session,
    viewerCount: entry.viewerSockets.size,
  }));
}

export function listGroupRooms(): GroupCallRoom[] {
  return Array.from(groupRooms.values());
}

export function getRealtimeSnapshot(): {
  onlineUsers: OnlineUser[];
  liveStreams: LiveStreamSession[];
  groupRooms: GroupCallRoom[];
} {
  return {
    onlineUsers: listOnlineUsers(),
    liveStreams: listLiveSessions(),
    groupRooms: listGroupRooms(),
  };
}

export function broadcastPostCreated(post: CommunityPost): void {
  broadcastAll({ type: 'post:created', post });
}

export function broadcastPostUpdated(post: CommunityPost): void {
  broadcastAll({ type: 'post:updated', post });
}

export function broadcastPostDeleted(postId: string): void {
  broadcastAll({ type: 'post:deleted', postId });
}

export function isLiveStreamActive(streamId: string): boolean {
  return liveStreams.has(streamId);
}

function parseDmUserIds(channelId: string): [string, string] | null {
  if (!channelId.startsWith('dm:')) return null;
  const rest = channelId.slice(3);
  const parts = rest.split('__');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return [parts[0], parts[1]];
}

function sendToChannelParticipants(
  channelId: string,
  payload: unknown,
  excludeSocketId?: string,
): void {
  const dmUsers = parseDmUserIds(channelId);
  if (!dmUsers) {
    broadcastAll(payload, excludeSocketId);
    return;
  }
  const allowed = new Set(dmUsers);
  for (const conn of clients.values()) {
    if (excludeSocketId && conn.socketId === excludeSocketId) continue;
    if (conn.profile && allowed.has(conn.profile.userId)) {
      safeSend(conn.ws, payload);
    }
  }
}

function broadcastPresence(): void {
  broadcastAll({ type: 'presence:update', onlineUsers: listOnlineUsers() });
}

function broadcastLiveList(): void {
  broadcastAll({ type: 'live:list', streams: listLiveSessions() });
}

function broadcastRoomsList(): void {
  broadcastAll({ type: 'rooms:list', rooms: listGroupRooms() });
}

function cleanupCallForClient(conn: ClientConn, notifyReason?: string): void {
  const peerId = conn.activeCallPeerSocketId;
  const callId = conn.activeCallId;
  clearRingTimer(callId);
  conn.activeCallPeerSocketId = undefined;
  conn.activeCallId = undefined;
  conn.status = computeStatus(conn);

  if (peerId) {
    const peer = clients.get(peerId);
    if (peer) {
      if (peer.activeCallPeerSocketId === conn.socketId) {
        peer.activeCallPeerSocketId = undefined;
        peer.activeCallId = undefined;
        peer.status = computeStatus(peer);
      }
      safeSend(peer.ws, {
        type: 'call:ended',
        callId: callId || '',
        fromSocketId: conn.socketId,
        reason: notifyReason || 'Cuộc gọi đã kết thúc.',
      });
    }
  }
}

function cleanupViewerFromStream(conn: ClientConn): void {
  if (!conn.watchingLiveId) return;
  const streamId = conn.watchingLiveId;
  conn.watchingLiveId = undefined;
  const entry = liveStreams.get(streamId);
  if (!entry) return;
  if (entry.viewerSockets.delete(conn.socketId)) {
    entry.session.viewerCount = entry.viewerSockets.size;
    const hostConn = clients.get(entry.session.hostSocketId);
    if (hostConn) {
      safeSend(hostConn.ws, {
        type: 'live:viewer-left',
        streamId,
        viewerSocketId: conn.socketId,
      });
    }
    broadcastLiveList();
  }
}

function cleanupHostStream(conn: ClientConn): void {
  if (!conn.hostingLiveId) return;
  const streamId = conn.hostingLiveId;
  conn.hostingLiveId = undefined;
  conn.status = computeStatus(conn);
  const entry = liveStreams.get(streamId);
  if (entry) {
    for (const viewerSid of entry.viewerSockets) {
      const vConn = clients.get(viewerSid);
      if (vConn) {
        if (vConn.watchingLiveId === streamId) {
          vConn.watchingLiveId = undefined;
        }
        safeSend(vConn.ws, {
          type: 'live:ended',
          streamId,
          reason: 'Người phát đã kết thúc phiên livestream.',
        });
      }
    }
    liveStreams.delete(streamId);
    broadcastLiveList();
  }
}

function leaveCurrentRoom(conn: ClientConn): void {
  if (!conn.activeRoomId) return;
  const roomId = conn.activeRoomId;
  conn.activeRoomId = undefined;
  conn.status = computeStatus(conn);

  const room = groupRooms.get(roomId);
  if (!room) return;
  room.participants = room.participants.filter((p) => p.socketId !== conn.socketId);
  for (const p of room.participants) {
    const peerConn = clients.get(p.socketId);
    if (peerConn) {
      safeSend(peerConn.ws, {
        type: 'room:peer-left',
        roomId,
        socketId: conn.socketId,
        userId: conn.profile?.userId,
      });
    }
  }
  if (room.participants.length === 0) {
    groupRooms.delete(roomId);
  }
  broadcastRoomsList();
}

function broadcastToLiveStream(streamId: string, payload: unknown): void {
  const entry = liveStreams.get(streamId);
  if (!entry) return;
  const hostConn = clients.get(entry.session.hostSocketId);
  if (hostConn) safeSend(hostConn.ws, payload);
  for (const vSid of entry.viewerSockets) {
    safeSend(clients.get(vSid)?.ws, payload);
  }
}

async function handleClientMessage(conn: ClientConn, rawMsg: Record<string, unknown>): Promise<void> {
  const type = String(rawMsg.type || '');

  if (type === 'auth' || type === 'profile:update') {
    const rawProf = (rawMsg.profile || {}) as Partial<CommunityProfile>;
    if (!rawProf.userId || !rawProf.displayName) {
      safeSend(conn.ws, { type: 'error', message: 'Thiếu thông tin tài khoản cộng đồng.' });
      return;
    }
    const saved = await upsertCommunityProfile({
      userId: String(rawProf.userId),
      displayName: String(rawProf.displayName),
      avatarEmoji: String(rawProf.avatarEmoji || '🎬'),
      avatarColor: String(rawProf.avatarColor || '#0071E3'),
      avatarUrl: rawProf.avatarUrl ? String(rawProf.avatarUrl) : undefined,
      role: String(rawProf.role || 'Creator Studio'),
      bio: String(rawProf.bio || ''),
      isBot: false,
      lastSeenAt: new Date().toISOString(),
      createdAt: rawProf.createdAt || new Date().toISOString(),
    });
    conn.profile = saved;
    conn.status = computeStatus(conn);
    safeSend(conn.ws, {
      type: 'auth:ok',
      socketId: conn.socketId,
      profile: saved,
      onlineUsers: listOnlineUsers(),
      liveStreams: listLiveSessions(),
      groupRooms: listGroupRooms(),
    });
    broadcastPresence();
    return;
  }

  if (!conn.profile) {
    safeSend(conn.ws, { type: 'error', message: 'Chưa xác thực phiên kết nối.' });
    return;
  }

  if (type === 'chat:send') {
    const channelId = String(rawMsg.channelId || '').trim();
    const content = String(rawMsg.content || '').trim();
    if (!channelId || !content) return;
    const savedMsg: CommunityMessage = await appendChannelMessage({
      channelId,
      senderId: conn.profile.userId,
      senderName: conn.profile.displayName,
      senderAvatar: conn.profile.avatarEmoji,
      senderColor: conn.profile.avatarColor,
      content,
    });
    sendToChannelParticipants(channelId, { type: 'chat:message', message: savedMsg });

    // Trigger natural community bot response in public channels & bot DMs
    onRealUserChatMessage(channelId, savedMsg, {
      emitTyping: (ch, bot, isTyping) => {
        sendToChannelParticipants(ch, {
          type: 'chat:typing',
          channelId: ch,
          userId: bot.userId,
          displayName: bot.displayName,
          isTyping,
        });
      },
      emitMessage: (ch, botMsg) => {
        sendToChannelParticipants(ch, { type: 'chat:message', message: botMsg });
      },
    });
    return;
  }

  if (type === 'chat:typing') {
    const channelId = String(rawMsg.channelId || '').trim();
    if (!channelId) return;
    sendToChannelParticipants(
      channelId,
      {
        type: 'chat:typing',
        channelId,
        userId: conn.profile.userId,
        displayName: conn.profile.displayName,
        isTyping: Boolean(rawMsg.isTyping),
      },
      conn.socketId,
    );
    return;
  }

  // ---- 1-to-1 Audio / Video Call Signaling ----
  if (type === 'call:invite') {
    const targetUserId = String(rawMsg.targetUserId || '');
    const targetSocketId = typeof rawMsg.targetSocketId === 'string' ? rawMsg.targetSocketId : '';
    const callType = rawMsg.callType === 'audio' ? 'audio' : 'video';
    const callId = typeof rawMsg.callId === 'string' && rawMsg.callId ? rawMsg.callId : uuid();

    let target: ClientConn | undefined;
    if (targetSocketId && !targetSocketId.startsWith('bot-presence:')) {
      const candidate = clients.get(targetSocketId);
      if (candidate && candidate.socketId !== conn.socketId && candidate.ws.readyState === WebSocket.OPEN) {
        target = candidate;
      }
    }
    if (!target && targetUserId) {
      const candidates = Array.from(clients.values()).filter(
        (c) =>
          c.socketId !== conn.socketId &&
          c.profile?.userId === targetUserId &&
          c.ws.readyState === WebSocket.OPEN,
      );
      target = candidates.find((c) => !c.activeCallPeerSocketId) || candidates[0];
    }

    if (!target) {
      safeSend(conn.ws, {
        type: 'call:unavailable',
        callId,
        targetUserId,
        reason: 'Người này hiện không trực tuyến trên tab trình duyệt thật (hãy nhắn tin DM hoặc mở tab thứ 2 để test WebRTC P2P).',
      });
      return;
    }
    if (target.activeCallPeerSocketId) {
      safeSend(conn.ws, {
        type: 'call:unavailable',
        callId,
        targetUserId,
        reason: 'Người dùng đang trong một cuộc gọi khác.',
      });
      return;
    }

    conn.activeCallPeerSocketId = target.socketId;
    conn.activeCallId = callId;
    target.activeCallPeerSocketId = conn.socketId;
    target.activeCallId = callId;

    clearRingTimer(callId);
    callRingTimers.set(
      callId,
      setTimeout(() => {
        if (conn.activeCallId === callId && target.activeCallId === callId) {
          cleanupCallForClient(conn, 'Không có phản hồi sau 45 giây.');
          broadcastPresence();
        }
      }, CALL_RING_TIMEOUT_MS),
    );

    safeSend(conn.ws, {
      type: 'call:ringing',
      callId,
      toSocketId: target.socketId,
      targetUser: toOnlineUser(target),
    });
    safeSend(target.ws, {
      type: 'call:incoming',
      callId,
      callType,
      fromSocketId: conn.socketId,
      fromUser: toOnlineUser(conn),
    });
    return;
  }

  if (type === 'call:accept') {
    const peer = clients.get(String(rawMsg.toSocketId || conn.activeCallPeerSocketId || ''));
    if (!peer) return;
    const callId = String(rawMsg.callId || conn.activeCallId || '');
    clearRingTimer(callId);
    conn.status = 'in_call';
    peer.status = 'in_call';
    safeSend(peer.ws, {
      type: 'call:accepted',
      callId,
      fromSocketId: conn.socketId,
      fromUser: toOnlineUser(conn),
    });
    broadcastPresence();
    return;
  }

  if (type === 'call:reject') {
    const peer = clients.get(String(rawMsg.toSocketId || conn.activeCallPeerSocketId || ''));
    const callId = String(rawMsg.callId || conn.activeCallId || '');
    clearRingTimer(callId);
    conn.activeCallPeerSocketId = undefined;
    conn.activeCallId = undefined;
    conn.status = computeStatus(conn);
    if (peer) {
      if (peer.activeCallPeerSocketId === conn.socketId) {
        peer.activeCallPeerSocketId = undefined;
        peer.activeCallId = undefined;
        peer.status = computeStatus(peer);
      }
      safeSend(peer.ws, {
        type: 'call:rejected',
        callId,
        fromSocketId: conn.socketId,
        reason: String(rawMsg.reason || 'Người nhận đang bận hoặc từ chối cuộc gọi.'),
      });
    }
    broadcastPresence();
    return;
  }

  if (type === 'call:offer' || type === 'call:answer' || type === 'call:ice') {
    const peer = clients.get(String(rawMsg.toSocketId || conn.activeCallPeerSocketId || ''));
    if (!peer) return;
    safeSend(peer.ws, {
      ...rawMsg,
      fromSocketId: conn.socketId,
    });
    return;
  }

  if (type === 'call:end') {
    cleanupCallForClient(conn, String(rawMsg.reason || 'Cuộc gọi đã kết thúc.'));
    broadcastPresence();
    return;
  }

  // ---- 1-to-Many Interactive Livestream Signaling ----
  if (type === 'live:start') {
    cleanupHostStream(conn);
    cleanupViewerFromStream(conn);

    const rawTopic = String(rawMsg.topic || 'showcase') as CommunityPostTopic;
    const topic: CommunityPostTopic = ALLOWED_TOPICS.includes(rawTopic) ? rawTopic : 'showcase';
    const sourceMode: LiveStreamSession['sourceMode'] =
      rawMsg.sourceMode === 'screen' ||
      rawMsg.sourceMode === 'screen_cam' ||
      rawMsg.sourceMode === 'demo'
        ? rawMsg.sourceMode
        : 'camera';
    const title = String(rawMsg.title || 'Chia sẻ kinh nghiệm làm Review Studio').trim().slice(0, 120);

    const session: LiveStreamSession = {
      id: uuid(),
      hostUserId: conn.profile.userId,
      hostSocketId: conn.socketId,
      hostName: conn.profile.displayName,
      hostAvatar: conn.profile.avatarEmoji,
      hostColor: conn.profile.avatarColor,
      hostAvatarUrl: conn.profile.avatarUrl,
      hostRole: conn.profile.role,
      title: title || 'Livestream Chia Sẻ Kinh Nghiệm',
      topic,
      sourceMode,
      viewerCount: 0,
      startedAt: new Date().toISOString(),
      recentMessages: [],
    };
    liveStreams.set(session.id, { session, viewerSockets: new Set() });
    conn.hostingLiveId = session.id;
    conn.status = 'live';
    safeSend(conn.ws, { type: 'live:started', session });
    broadcastLiveList();
    broadcastPresence();

    onRealUserLiveStarted(session, {
      isStreamActive: (sid) => liveStreams.has(sid),
      sendLiveChat: (sid, bot, text) => {
        const entry = liveStreams.get(sid);
        if (!entry) return;
        const chatMsg: LiveChatMessage = {
          id: uuid(),
          senderId: bot.userId,
          senderName: bot.displayName,
          senderAvatar: bot.avatarEmoji,
          senderColor: bot.avatarColor,
          text,
          createdAt: new Date().toISOString(),
        };
        entry.session.recentMessages = [...entry.session.recentMessages, chatMsg].slice(-80);
        broadcastToLiveStream(sid, { type: 'live:chat', streamId: sid, message: chatMsg });
      },
      sendLiveReaction: (sid, bot, emoji) => {
        if (!liveStreams.has(sid)) return;
        broadcastToLiveStream(sid, {
          type: 'live:reaction',
          streamId: sid,
          id: uuid(),
          emoji,
          senderName: bot.displayName,
        });
      },
    });
    return;
  }

  if (type === 'live:source-updated') {
    const streamId = String(rawMsg.streamId || conn.hostingLiveId || '');
    const entry = liveStreams.get(streamId);
    if (!entry || entry.session.hostSocketId !== conn.socketId) return;
    const mode = rawMsg.sourceMode;
    if (mode === 'camera' || mode === 'screen' || mode === 'screen_cam' || mode === 'demo') {
      entry.session.sourceMode = mode;
      broadcastToLiveStream(streamId, { type: 'live:source-updated', streamId, sourceMode: mode });
      broadcastLiveList();
    }
    return;
  }

  if (type === 'live:end') {
    cleanupHostStream(conn);
    broadcastPresence();
    return;
  }

  if (type === 'live:join') {
    const streamId = String(rawMsg.streamId || '');
    const entry = liveStreams.get(streamId);
    if (!entry) {
      safeSend(conn.ws, { type: 'live:error', streamId, message: 'Phiên livestream đã kết thúc.' });
      return;
    }
    if (entry.session.hostSocketId === conn.socketId) {
      safeSend(conn.ws, { type: 'live:joined', session: entry.session });
      return;
    }
    if (!entry.viewerSockets.has(conn.socketId) && entry.viewerSockets.size >= MAX_LIVE_VIEWERS) {
      safeSend(conn.ws, {
        type: 'live:error',
        streamId,
        message: 'Phòng livestream đã đạt tối đa 12 người xem trực tiếp cùng lúc.',
      });
      return;
    }

    cleanupViewerFromStream(conn);
    entry.viewerSockets.add(conn.socketId);
    entry.session.viewerCount = entry.viewerSockets.size;
    conn.watchingLiveId = streamId;

    safeSend(conn.ws, {
      type: 'live:joined',
      session: { ...entry.session, viewerCount: entry.viewerSockets.size },
    });
    const hostConn = clients.get(entry.session.hostSocketId);
    if (hostConn) {
      safeSend(hostConn.ws, {
        type: 'live:viewer-joined',
        streamId,
        viewerSocketId: conn.socketId,
        viewer: toOnlineUser(conn),
      });
    }
    broadcastLiveList();
    return;
  }

  if (type === 'live:request-offer') {
    const streamId = String(rawMsg.streamId || conn.watchingLiveId || '');
    const entry = liveStreams.get(streamId);
    if (!entry) return;
    const hostConn = clients.get(entry.session.hostSocketId);
    if (hostConn) {
      safeSend(hostConn.ws, {
        type: 'live:viewer-joined',
        streamId,
        viewerSocketId: conn.socketId,
        viewer: toOnlineUser(conn),
      });
    }
    return;
  }

  if (type === 'live:leave') {
    cleanupViewerFromStream(conn);
    return;
  }

  if (type === 'live:offer' || type === 'live:answer' || type === 'live:ice') {
    const target = clients.get(String(rawMsg.toSocketId || ''));
    if (!target) return;
    safeSend(target.ws, {
      ...rawMsg,
      fromSocketId: conn.socketId,
    });
    return;
  }

  if (type === 'live:chat') {
    const streamId = String(rawMsg.streamId || '');
    const text = String(rawMsg.text || '').trim().slice(0, 500);
    if (!text) return;
    const entry = liveStreams.get(streamId);
    if (!entry) return;
    const chatMsg: LiveChatMessage = {
      id: uuid(),
      senderId: conn.profile.userId,
      senderName: conn.profile.displayName,
      senderAvatar: conn.profile.avatarEmoji,
      senderColor: conn.profile.avatarColor,
      text,
      createdAt: new Date().toISOString(),
    };
    entry.session.recentMessages = [...entry.session.recentMessages, chatMsg].slice(-80);
    broadcastToLiveStream(streamId, { type: 'live:chat', streamId, message: chatMsg });
    return;
  }

  if (type === 'live:reaction') {
    const streamId = String(rawMsg.streamId || '');
    const emoji = String(rawMsg.emoji || '❤️').slice(0, 8);
    if (!liveStreams.has(streamId)) return;
    broadcastToLiveStream(streamId, {
      type: 'live:reaction',
      streamId,
      id: uuid(),
      emoji,
      senderName: conn.profile.displayName,
    });
    return;
  }

  // ---- Group Discussion Rooms (Mesh up to 6 peers) ----
  if (type === 'room:create') {
    leaveCurrentRoom(conn);
    const rawTopic = String(rawMsg.topic || 'ypp') as CommunityPostTopic;
    const topic: CommunityPostTopic = ALLOWED_TOPICS.includes(rawTopic) ? rawTopic : 'ypp';
    const name = String(rawMsg.name || 'Phòng Thảo Luận Creator').trim().slice(0, 80);
    const participant: GroupRoomParticipant = {
      socketId: conn.socketId,
      userId: conn.profile.userId,
      displayName: conn.profile.displayName,
      avatarEmoji: conn.profile.avatarEmoji,
      avatarColor: conn.profile.avatarColor,
      avatarUrl: conn.profile.avatarUrl,
      role: conn.profile.role,
      micOn: true,
      camOn: rawMsg.camOn !== false,
    };
    const room: GroupCallRoom = {
      id: uuid(),
      name: name || 'Phòng Thảo Luận Nhóm',
      topic,
      hostUserId: conn.profile.userId,
      hostName: conn.profile.displayName,
      participants: [participant],
      createdAt: new Date().toISOString(),
    };
    groupRooms.set(room.id, room);
    conn.activeRoomId = room.id;
    conn.status = 'in_room';
    safeSend(conn.ws, { type: 'room:joined', room });
    broadcastRoomsList();
    broadcastPresence();
    return;
  }

  if (type === 'room:join') {
    const roomId = String(rawMsg.roomId || '');
    const room = groupRooms.get(roomId);
    if (!room) {
      safeSend(conn.ws, { type: 'room:error', roomId, message: 'Phòng thảo luận không còn tồn tại.' });
      return;
    }
    if (!room.participants.some((p) => p.socketId === conn.socketId) && room.participants.length >= MAX_ROOM_PEERS) {
      safeSend(conn.ws, {
        type: 'room:error',
        roomId,
        message: 'Phòng đã đủ tối đa 6 thành viên trực tuyến.',
      });
      return;
    }
    if (conn.activeRoomId !== roomId) {
      leaveCurrentRoom(conn);
    }
    const existingPeers = [...room.participants];
    const participant: GroupRoomParticipant = {
      socketId: conn.socketId,
      userId: conn.profile.userId,
      displayName: conn.profile.displayName,
      avatarEmoji: conn.profile.avatarEmoji,
      avatarColor: conn.profile.avatarColor,
      avatarUrl: conn.profile.avatarUrl,
      role: conn.profile.role,
      micOn: true,
      camOn: rawMsg.camOn !== false,
    };
    if (!room.participants.some((p) => p.socketId === conn.socketId)) {
      room.participants.push(participant);
    }
    conn.activeRoomId = roomId;
    conn.status = 'in_room';
    safeSend(conn.ws, { type: 'room:joined', room });
    for (const peer of existingPeers) {
      if (peer.socketId === conn.socketId) continue;
      safeSend(clients.get(peer.socketId)?.ws, {
        type: 'room:peer-joined',
        roomId,
        participant,
      });
    }
    broadcastRoomsList();
    broadcastPresence();
    return;
  }

  if (type === 'room:leave') {
    leaveCurrentRoom(conn);
    broadcastPresence();
    return;
  }

  if (type === 'room:media-state') {
    const roomId = String(rawMsg.roomId || conn.activeRoomId || '');
    const room = groupRooms.get(roomId);
    if (!room) return;
    const part = room.participants.find((p) => p.socketId === conn.socketId);
    if (!part) return;
    part.micOn = rawMsg.micOn !== false;
    part.camOn = Boolean(rawMsg.camOn);
    for (const p of room.participants) {
      if (p.socketId !== conn.socketId) {
        safeSend(clients.get(p.socketId)?.ws, {
          type: 'room:media-state',
          roomId,
          socketId: conn.socketId,
          micOn: part.micOn,
          camOn: part.camOn,
        });
      }
    }
    broadcastRoomsList();
    return;
  }

  if (type === 'room:offer' || type === 'room:answer' || type === 'room:ice') {
    const target = clients.get(String(rawMsg.toSocketId || ''));
    if (!target) return;
    safeSend(target.ws, {
      ...rawMsg,
      fromSocketId: conn.socketId,
    });
  }
}

export function attachCommunityWebSocket(httpServer: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/community' });

  wss.on('connection', (ws) => {
    const socketId = uuid();
    const conn: ClientConn = {
      socketId,
      ws,
      isAlive: true,
      profile: null,
      status: 'online',
    };
    clients.set(socketId, conn);

    ws.on('pong', () => {
      conn.isAlive = true;
    });

    ws.on('message', (data) => {
      let parsed: Record<string, unknown> | null = null;
      try {
        const raw = JSON.parse(data.toString()) as unknown;
        if (raw && typeof raw === 'object') {
          parsed = raw as Record<string, unknown>;
        }
      } catch {
        safeSend(ws, { type: 'error', message: 'Dữ liệu WebSocket không hợp lệ.' });
        return;
      }
      if (!parsed) return;
      handleClientMessage(conn, parsed).catch((err) => {
        console.error('[WS Handle Error]', err);
        safeSend(ws, { type: 'error', message: 'Lỗi xử lý tín hiệu cộng đồng.' });
      });
    });

    ws.on('close', () => {
      cleanupCallForClient(conn, 'Đối tác vừa mất kết nối.');
      cleanupHostStream(conn);
      cleanupViewerFromStream(conn);
      leaveCurrentRoom(conn);
      clients.delete(socketId);
      if (conn.profile) {
        broadcastPresence();
      }
    });
  });

  // 25s heartbeat keeps connections alive behind Render reverse proxy
  const heartbeat = setInterval(() => {
    for (const conn of clients.values()) {
      if (!conn.isAlive) {
        conn.ws.terminate();
        continue;
      }
      conn.isAlive = false;
      try {
        conn.ws.ping();
      } catch {
        conn.ws.terminate();
      }
    }
  }, 25_000);

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  return wss;
}
