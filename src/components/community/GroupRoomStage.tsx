import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Clock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Send,
  ShieldCheck,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { useCommunity } from '../../context/CommunityContext';
import { COMMUNITY_TOPICS, type CommunityPostTopic } from '../../types';
import { ModalShell } from '../ModalShell';
import { SPRING_SNAPPY } from '../MotionPrimitives';
import { StreamVideo } from './StreamVideo';

export function GroupRoomModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { createGroupRoom } = useCommunity();
  const [name, setName] = useState('Phòng Thảo Luận Sửa Kịch Bản & YPP');
  const [topic, setTopic] = useState<CommunityPostTopic>('ypp');
  const [withVideo, setWithVideo] = useState(true);

  const postTopics = COMMUNITY_TOPICS.filter((t) => t.id !== 'all') as Array<{
    id: CommunityPostTopic;
    shortLabel: string;
    label: string;
    emoji: string;
  }>;

  async function handleCreate() {
    await createGroupRoom({
      name: name.trim() || 'Phòng Thảo Luận Nhóm',
      topic,
      withVideo,
    });
    onClose();
  }

  return (
    <ModalShell open={open} onClose={onClose}>
      <div className="shrink-0 flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[var(--border-hairline)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold truncate">Tạo Phòng Thảo Luận Nhóm</h3>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              Gặp mặt, share màn hình & review chéo tối đa 6 thành viên
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--bg-surface-muted)] hover:opacity-80 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          {/* Left Compact Overview Column */}
          <div className="md:col-span-5 apple-inset p-4 space-y-3 bg-gradient-to-br from-[#0071E3]/10 via-[#5856D6]/10 to-transparent">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] text-[10.5px] font-bold">
                Phòng Creator 6 Người
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] text-[10.5px] font-bold tabular-nums">
                <Clock className="w-3 h-3" />
                Tối đa 1 phút / phiên
              </span>
            </div>

            <div className="space-y-1">
              <h4 className="text-sm font-bold leading-snug">
                Trao đổi trực tiếp & sửa video cùng nhau
              </h4>
              <p className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed">
                Hỗ trợ bật Camera, Micro, Chia sẻ màn hình Studio và nhắn tin ngay trong phòng họp nhóm.
              </p>
            </div>

            <ul className="space-y-2 pt-1 border-t border-[var(--border-hairline)] text-[11.5px] text-[var(--text-secondary)]">
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-[var(--accent-green)] shrink-0 mt-0.5" />
                <span>Tối đa 6 thành viên đồng thời, đường truyền ổn định</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-[var(--accent-green)] shrink-0 mt-0.5" />
                <span>Chia sẻ màn hình chỉnh kịch bản & soi khung mượt mà</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-[var(--accent-green)] shrink-0 mt-0.5" />
                <span>Tự động dùng Avatar Studio nếu thiết bị chưa gắn Webcam</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-[var(--accent-blue)] shrink-0 mt-0.5" />
                <span className="font-medium text-[var(--text-primary)]">
                  Tự ngắt an toàn khi bạn rời trình duyệt
                </span>
              </li>
            </ul>
          </div>

          {/* Right Setup Form Column */}
          <div className="md:col-span-7 space-y-4">
            <div>
              <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1.5">
                Tên phòng thảo luận
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Cùng tối ưu Hook 3 giây & Sub Viral"
                className="apple-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1.5">
                Chủ đề chính
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {postTopics.map((t) => {
                  const active = topic === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTopic(t.id)}
                      className={`px-2.5 py-2 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 transition-colors text-left ${
                        active
                          ? 'border-[var(--accent-blue)] bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="shrink-0">{t.emoji}</span>
                      <span className="truncate">{t.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11.5px] font-semibold text-[var(--text-secondary)] mb-1.5">
                Chế độ tham gia mặc định
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setWithVideo(true)}
                  className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-colors ${
                    withVideo
                      ? 'border-[var(--accent-blue)] bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Video className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight">Camera + Mic</div>
                    <div className="text-[10px] opacity-80 truncate mt-0.5">Họp video trực tiếp</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setWithVideo(false)}
                  className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-colors ${
                    !withVideo
                      ? 'border-[var(--accent-blue)] bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Mic className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight">Chỉ Micro (Audio)</div>
                    <div className="text-[10px] opacity-80 truncate mt-0.5">Nhẹ mạng, dùng Avatar</div>
                  </div>
                </button>
              </div>
            </div>

            <div className="text-[11px] text-[var(--text-secondary)] bg-[var(--bg-surface-muted)] px-3 py-2 rounded-xl flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-[var(--accent-amber)] shrink-0" />
              <span>Phiên phòng nhóm giới hạn tối đa 1 phút để tối ưu đường truyền cho mọi người.</span>
            </div>
          </div>
        </div>
      </div>

      <div className="shrink-0 px-5 sm:px-6 py-4 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="apple-btn-secondary px-4 py-2 text-xs"
        >
          Hủy
        </button>
        <button
          type="button"
          onClick={handleCreate}
          className="apple-btn-primary px-6 py-2.5 text-xs flex items-center justify-center gap-2"
        >
          <Users className="w-4 h-4" />
          <span>Tạo & Vào Phòng</span>
        </button>
      </div>
    </ModalShell>
  );
}

export function GroupRoomStage() {
  const {
    socketId,
    activeRoom,
    roomLocalStream,
    roomRemoteStreams,
    roomMicOn,
    roomCamOn,
    roomScreenSharing,
    noiseLockEnabled,
    toggleNoiseLock,
    leaveGroupRoom,
    toggleRoomMic,
    toggleRoomCam,
    toggleRoomScreen,
    messagesByChannel,
    sendChatMessage,
  } = useCommunity();

  const [chatOpen, setChatOpen] = useState(true);
  const [draft, setDraft] = useState('');
  const [remainingSec, setRemainingSec] = useState(60);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const channelId = activeRoom ? `group:${activeRoom.id}` : '';
  const roomMessages = channelId ? messagesByChannel[channelId] || [] : [];

  useEffect(() => {
    if (!activeRoom) {
      setRemainingSec(60);
      return;
    }
    const maxSec = activeRoom.maxDurationSec || 60;
    const createdTs = new Date(activeRoom.createdAt).getTime();
    const endsTs = activeRoom.endsAt ? new Date(activeRoom.endsAt).getTime() : createdTs + maxSec * 1000;
    const tick = () => setRemainingSec(Math.max(0, Math.ceil((endsTs - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [activeRoom?.id, activeRoom?.endsAt, activeRoom?.createdAt, activeRoom?.maxDurationSec]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [roomMessages.length]);

  if (!activeRoom) return null;

  const topicInfo = COMMUNITY_TOPICS.find((t) => t.id === activeRoom.topic);

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md text-white flex flex-col"
      >
        {/* Top Bar */}
        <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2.5 py-1 rounded-full bg-[var(--accent-blue)] text-white text-[11px] font-bold shrink-0">
              {topicInfo?.emoji} {topicInfo?.shortLabel}
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">{activeRoom.name}</h3>
              <p className="text-[11px] text-white/70">
                {activeRoom.participants.length}/6 thành viên đang thảo luận
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                remainingSec <= 15
                  ? 'bg-amber-500/25 text-amber-300 border border-amber-400/40 animate-pulse'
                  : 'bg-white/10 text-white/85'
              }`}
            >
              Còn 00:{String(remainingSec).padStart(2, '0')} / 01:00
            </span>
            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
                chatOpen ? 'bg-[var(--accent-blue)]' : 'bg-white/10'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chat Nhóm</span>
            </button>
            <button
              type="button"
              onClick={leaveGroupRoom}
              className="px-4 py-1.5 rounded-full bg-[#EF4444] hover:bg-red-600 text-xs font-bold flex items-center gap-1.5"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>Rời Phòng</span>
            </button>
          </div>
        </div>

        {/* Main Participants Grid + Optional Chat */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          <div className="flex-1 p-4 overflow-y-auto">
            <div
              className={`grid gap-3 h-full auto-rows-fr ${
                activeRoom.participants.length <= 1
                  ? 'grid-cols-1 max-w-2xl mx-auto'
                  : activeRoom.participants.length <= 2
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {activeRoom.participants.map((p) => {
                const isSelf = p.socketId === socketId;
                const stream = isSelf ? roomLocalStream : roomRemoteStreams[p.socketId] || null;
                const showVideo = Boolean(stream && (isSelf ? roomCamOn : p.camOn));

                return (
                  <div
                    key={p.socketId}
                    className="relative rounded-2xl overflow-hidden bg-slate-900 border border-white/10 min-h-[200px] flex items-center justify-center"
                  >
                    {showVideo ? (
                      <StreamVideo
                        stream={stream}
                        muted={isSelf}
                        mirrored={isSelf && !roomScreenSharing}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <>
                        {stream && !isSelf && (
                          <StreamVideo stream={stream} className="w-0 h-0 opacity-0 absolute" />
                        )}
                        <div className="text-center space-y-2 p-4">
                          <div
                            className="w-16 h-16 mx-auto rounded-full flex items-center justify-center text-2xl shadow-lg"
                            style={{ backgroundColor: p.avatarColor }}
                          >
                            {p.avatarEmoji}
                          </div>
                          <p className="text-xs text-white/75">Camera đang tắt</p>
                        </div>
                      </>
                    )}

                    <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-black/65 text-xs font-semibold truncate">
                        {p.displayName} {isSelf ? '(Bạn)' : ''}
                      </span>
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center ${
                          (isSelf ? roomMicOn : p.micOn) ? 'bg-black/65' : 'bg-[#EF4444]'
                        }`}
                      >
                        {(isSelf ? roomMicOn : p.micOn) ? (
                          <Mic className="w-3.5 h-3.5" />
                        ) : (
                          <MicOff className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {chatOpen && (
            <div className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-white/10 bg-slate-900/90 flex flex-col min-h-[200px] max-h-[38vh] lg:max-h-none">
              <div className="px-4 py-2.5 border-b border-white/10 text-xs font-bold">
                Tin nhắn phòng thảo luận
              </div>
              <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {roomMessages.length === 0 ? (
                  <p className="text-xs text-white/50 text-center py-6">
                    Gửi ghi chú, link video hoặc prompt mẫu cho cả phòng!
                  </p>
                ) : (
                  roomMessages.map((m) => (
                    <div key={m.id} className="text-xs space-y-0.5">
                      <span className="font-bold text-sky-300">{m.senderName}: </span>
                      <span className="text-white/90 wrap-anywhere">{m.content}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="p-2.5 border-t border-white/10 flex items-center gap-2">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (draft.trim() && channelId) {
                        sendChatMessage(channelId, draft.trim());
                        setDraft('');
                      }
                    }
                  }}
                  placeholder="Nhắn với nhóm..."
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-full bg-white/10 text-white placeholder:text-white/45 text-xs outline-none border border-white/15"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (draft.trim() && channelId) {
                      sendChatMessage(channelId, draft.trim());
                      setDraft('');
                    }
                  }}
                  className="w-8 h-8 rounded-full bg-[var(--accent-blue)] flex items-center justify-center shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Controls Footer */}
        <div className="px-4 py-3 border-t border-white/10 bg-black/55 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={toggleRoomMic}
            className={`px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
              roomMicOn ? 'bg-white/15 hover:bg-white/25' : 'bg-[#EF4444]'
            }`}
          >
            {roomMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            <span>{roomMicOn ? 'Mic Bật' : 'Mic Tắt'}</span>
          </button>

          <button
            type="button"
            onClick={toggleRoomCam}
            className={`px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
              roomCamOn ? 'bg-white/15 hover:bg-white/25' : 'bg-white/5 text-white/60'
            }`}
          >
            {roomCamOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
            <span>{roomCamOn ? 'Cam Bật' : 'Cam Tắt'}</span>
          </button>

          <button
            type="button"
            onClick={toggleNoiseLock}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
              noiseLockEnabled
                ? 'bg-[#10B981]/25 border-[#10B981]/50 text-[#34D399]'
                : 'bg-white/10 border-transparent text-white/75'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{noiseLockEnabled ? 'Khóa Ồn: Bật' : 'Khóa Ồn: Tắt'}</span>
          </button>

          <button
            type="button"
            onClick={toggleRoomScreen}
            className={`px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
              roomScreenSharing ? 'bg-[var(--accent-blue)]' : 'bg-white/15 hover:bg-white/25'
            }`}
          >
            <MonitorUp className="w-4 h-4" />
            <span>Chia sẻ Màn hình</span>
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
