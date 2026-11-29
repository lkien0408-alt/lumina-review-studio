import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Eye,
  Mic,
  MicOff,
  MonitorUp,
  Radio,
  Send,
  Sparkles,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { useCommunity } from '../../context/CommunityContext';
import { COMMUNITY_TOPICS, type CommunityPostTopic } from '../../types';
import { SPRING_SNAPPY } from '../MotionPrimitives';
import { StreamVideo } from './StreamVideo';

const LIVE_REACTIONS = ['❤️', '🔥', '👏', '😂', '💡'];

export function LiveStreamStage() {
  const {
    hostingLive,
    hostLocalStream,
    hostMicOn,
    hostCamOn,
    watchingLive,
    viewerRemoteStream,
    liveReactionBursts,
    liveLauncherOpen,
    setLiveLauncherOpen,
    startLiveStream,
    switchLiveSource,
    toggleLiveMic,
    toggleLiveCam,
    endLiveStream,
    leaveLiveStream,
    sendLiveChat,
    sendLiveReaction,
    createPost,
  } = useCommunity();

  const [title, setTitle] = useState('Chia sẻ bí quyết làm Video Review YPP 95+');
  const [topic, setTopic] = useState<CommunityPostTopic>('showcase');
  const [sourceMode, setSourceMode] = useState<'camera' | 'screen' | 'demo'>('demo');
  const [chatText, setChatText] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [shareRecapOnEnd, setShareRecapOnEnd] = useState(true);

  const activeSession = hostingLive || watchingLive;
  const isHost = Boolean(hostingLive);
  const activeStream = isHost ? hostLocalStream : viewerRemoteStream;

  useEffect(() => {
    if (!activeSession?.startedAt) {
      setElapsedSec(0);
      return;
    }
    const startTs = new Date(activeSession.startedAt).getTime();
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startTs) / 1000)));
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [activeSession?.startedAt]);

  async function handleStartLive() {
    await startLiveStream({
      title: title.trim() || 'Livestream Chia Sẻ Kinh Nghiệm',
      topic,
      sourceMode,
    });
  }

  async function handleEndHostLive() {
    const ended = hostingLive;
    endLiveStream();
    if (shareRecapOnEnd && ended) {
      await createPost({
        topic: ended.topic,
        content: `Mình vừa kết thúc buổi Livestream "${ended.title}". Cảm ơn mọi người đã vào giao lưu, đặt câu hỏi trực tiếp bên dưới nếu cần trao đổi thêm nhé!`,
      });
    }
  }

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  return (
    <>
      {/* Go Live Setup Modal */}
      <AnimatePresence>
        {liveLauncherOpen && !activeSession && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setLiveLauncherOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.94, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, y: 12 }}
              transition={SPRING_SNAPPY}
              onClick={(e) => e.stopPropagation()}
              className="apple-card w-full max-w-md p-5 space-y-4 shadow-[var(--shadow-float)]"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-full bg-[#EF4444]/15 text-[#EF4444] flex items-center justify-center">
                    <Radio className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold">Bắt Đầu Livestream Chia Sẻ</h3>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Phát trực tiếp WebRTC P2P cho mọi creator đang trực tuyến
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLiveLauncherOpen(false)}
                  className="p-1.5 rounded-full hover:bg-[var(--bg-surface-muted)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                    Tiêu đề buổi Livestream
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Chấm điểm YPP & sửa kịch bản trực tiếp..."
                    className="apple-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                    Chủ đề thảo luận
                  </label>
                  <select
                    value={topic}
                    onChange={(e) => setTopic(e.target.value as CommunityPostTopic)}
                    className="apple-input w-full px-3 py-2 text-xs font-medium"
                  >
                    {COMMUNITY_TOPICS.filter((t) => t.id !== 'all').map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.emoji} {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                    Nguồn phát Video
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'camera' as const, label: 'Camera', icon: Camera },
                      { id: 'screen' as const, label: 'Màn hình', icon: MonitorUp },
                      { id: 'demo' as const, label: 'Demo Live', icon: Sparkles },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const active = sourceMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSourceMode(opt.id)}
                          className={`p-2.5 rounded-2xl border text-xs font-semibold flex flex-col items-center gap-1.5 transition-colors ${
                            active
                              ? 'border-[#EF4444] bg-[#EF4444]/10 text-[#EF4444]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10.5px] text-[var(--text-tertiary)] mt-1.5">
                    Chọn <strong>Demo Live</strong> nếu máy không gắn webcam để phát luồng Canvas P2P mượt 24fps.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleStartLive}
                className="w-full py-3 rounded-full bg-gradient-to-r from-[#EF4444] to-[#EC4899] text-white text-xs font-bold shadow-lg flex items-center justify-center gap-2"
              >
                <Radio className="w-4 h-4" />
                <span>Lên Sóng Trực Tiếp Ngay</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full Interactive Live Theater (Host & Viewer) */}
      <AnimatePresence>
        {activeSession && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md text-white flex flex-col"
          >
            {/* Theater Top Bar */}
            <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="px-2.5 py-1 rounded-full bg-[#EF4444] text-white text-[11px] font-bold flex items-center gap-1.5 shrink-0">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  LIVE {mm}:{ss}
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">{activeSession.title}</h3>
                  <p className="text-[11px] text-white/70 truncate">
                    {activeSession.hostAvatar} {activeSession.hostName} • {activeSession.hostRole}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="px-3 py-1 rounded-full bg-white/10 text-xs font-semibold flex items-center gap-1.5 tabular-nums">
                  <Eye className="w-3.5 h-3.5" />
                  {activeSession.viewerCount} người xem
                </span>

                {isHost ? (
                  <button
                    type="button"
                    onClick={handleEndHostLive}
                    className="px-4 py-1.5 rounded-full bg-[#EF4444] hover:bg-red-600 text-xs font-bold"
                  >
                    Kết Thúc Live
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={leaveLiveStream}
                    className="px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold"
                  >
                    Rời Phòng
                  </button>
                )}
              </div>
            </div>

            {/* Video + Live Chat Split */}
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
              {/* Video Stage */}
              <div className="lg:col-span-8 relative bg-black flex flex-col justify-between min-h-[260px]">
                <div className="flex-1 relative flex items-center justify-center overflow-hidden">
                  {activeStream ? (
                    <StreamVideo
                      stream={activeStream}
                      muted={isHost}
                      mirrored={isHost && activeSession.sourceMode === 'camera'}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="text-center p-6 text-white/70 text-xs space-y-2">
                      <Radio className="w-8 h-8 mx-auto animate-pulse text-[#EF4444]" />
                      <p>Đang kết nối luồng video WebRTC trực tiếp từ Host...</p>
                    </div>
                  )}

                  {/* Floating Emoji Reaction Particles */}
                  <div className="pointer-events-none absolute inset-0 overflow-hidden">
                    <AnimatePresence>
                      {liveReactionBursts.map((b) => (
                        <motion.div
                          key={b.id}
                          initial={{ opacity: 0, y: 20, scale: 0.6 }}
                          animate={{ opacity: [0, 1, 1, 0], y: -220, scale: [0.8, 1.25, 1] }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 2.2, ease: 'easeOut' }}
                          style={{ left: `${b.xPercent}%` }}
                          className="absolute bottom-6 flex flex-col items-center"
                        >
                          <span className="text-2xl drop-shadow-md">{b.emoji}</span>
                          <span className="text-[9.5px] px-1.5 py-0.5 rounded-full bg-black/60 text-white">
                            {b.senderName}
                          </span>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Bottom Interactive Controls */}
                <div className="px-4 py-2.5 bg-black/70 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  {isHost ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={toggleLiveMic}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
                          hostMicOn ? 'bg-white/15' : 'bg-[#EF4444]'
                        }`}
                      >
                        {hostMicOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                        <span>{hostMicOn ? 'Mic Bật' : 'Mic Tắt'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleLiveCam}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
                          hostCamOn ? 'bg-white/15' : 'bg-white/5 text-white/50'
                        }`}
                      >
                        {hostCamOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                        <span>{hostCamOn ? 'Hình Bật' : 'Hình Tắt'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          switchLiveSource(activeSession.sourceMode === 'screen' ? 'demo' : 'screen')
                        }
                        className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <MonitorUp className="w-3.5 h-3.5" />
                        <span>
                          {activeSession.sourceMode === 'screen' ? 'Về Studio Demo' : 'Share Màn hình'}
                        </span>
                      </button>

                      <label className="text-[11px] text-white/80 flex items-center gap-1.5 ml-1">
                        <input
                          type="checkbox"
                          checked={shareRecapOnEnd}
                          onChange={(e) => setShareRecapOnEnd(e.target.checked)}
                        />
                        <span>Đăng tóm tắt lên Bảng Tin khi tắt</span>
                      </label>
                    </div>
                  ) : (
                    <div className="text-xs text-white/75">
                      Thả cảm xúc & bình luận trực tiếp cho {activeSession.hostName}:
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    {LIVE_REACTIONS.map((emoji) => (
                      <motion.button
                        key={emoji}
                        type="button"
                        whileTap={{ scale: 1.3 }}
                        onClick={() => sendLiveReaction(emoji)}
                        className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-base"
                      >
                        {emoji}
                      </motion.button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Live Chat Column */}
              <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-white/10 flex flex-col min-h-[220px] bg-slate-900/90">
                <div className="px-4 py-2.5 border-b border-white/10 text-xs font-bold">
                  Chat Trực Tiếp Trong Live
                </div>
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                  {activeSession.recentMessages.length === 0 ? (
                    <div className="text-xs text-white/50 text-center py-8">
                      Chưa có bình luận nào — hãy đặt câu hỏi đầu tiên!
                    </div>
                  ) : (
                    activeSession.recentMessages.map((m) => (
                      <div key={m.id} className="flex items-start gap-2 text-xs">
                        <span
                          className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] shrink-0"
                          style={{ backgroundColor: m.senderColor }}
                        >
                          {m.senderAvatar}
                        </span>
                        <div className="min-w-0">
                          <span className="font-bold text-sky-300 mr-1.5">{m.senderName}:</span>
                          <span className="text-white/95 wrap-anywhere">{m.text}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="p-3 border-t border-white/10 flex items-center gap-2">
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        if (chatText.trim()) {
                          sendLiveChat(chatText);
                          setChatText('');
                        }
                      }
                    }}
                    placeholder="Gửi bình luận trực tiếp..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-full bg-white/10 text-white placeholder:text-white/45 text-xs outline-none border border-white/15 focus:border-sky-400"
                  />
                  <button
                    type="button"
                    disabled={!chatText.trim()}
                    onClick={() => {
                      if (chatText.trim()) {
                        sendLiveChat(chatText);
                        setChatText('');
                      }
                    }}
                    className="w-8 h-8 rounded-full bg-[#0071E3] text-white flex items-center justify-center shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
