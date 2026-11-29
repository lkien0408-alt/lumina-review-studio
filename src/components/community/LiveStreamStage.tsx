import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Camera,
  Eye,
  Loader2,
  Mic,
  MicOff,
  MonitorUp,
  PictureInPicture2,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { useCommunity } from '../../context/CommunityContext';
import {
  acquireScreenWithMic,
  acquireUserMedia,
  createDemoLiveStream,
  createPipLiveStream,
  listMediaDevices,
  stopMediaStream,
} from '../../lib/webrtc';
import { COMMUNITY_TOPICS, type CommunityPostTopic } from '../../types';
import { ModalShell } from '../ModalShell';
import { SPRING_SNAPPY } from '../MotionPrimitives';
import { StreamVideo } from './StreamVideo';

type LiveSourceMode = 'camera' | 'screen' | 'screen_cam' | 'demo';

const LIVE_REACTIONS = ['❤️', '🔥', '👏', '😂', '💡'];

const SOURCE_MODES: Array<{
  id: LiveSourceMode;
  label: string;
  desc: string;
  icon: typeof Camera;
}> = [
  { id: 'camera', label: 'Camera', desc: 'Webcam trực tiếp', icon: Camera },
  { id: 'screen', label: 'Màn hình', desc: 'Chia sẻ Studio/Web', icon: MonitorUp },
  { id: 'screen_cam', label: 'Màn + Cam', desc: 'Màn hình + Cam PiP', icon: PictureInPicture2 },
  { id: 'demo', label: 'Demo Live', desc: 'Luồng Studio 24fps', icon: Sparkles },
];

export function LiveStreamStage() {
  const {
    profile,
    hostingLive,
    hostLocalStream,
    hostMicOn,
    hostCamOn,
    noiseLockEnabled,
    toggleNoiseLock,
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
    requestLiveStreamReconnect,
    leaveLiveStream,
    sendLiveChat,
    sendLiveReaction,
    createPost,
  } = useCommunity();

  const [title, setTitle] = useState('Chia sẻ bí quyết làm Video Review YPP 95+');
  const [topic, setTopic] = useState<CommunityPostTopic>('showcase');
  const [sourceMode, setSourceMode] = useState<LiveSourceMode>('camera');
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [selectedCamId, setSelectedCamId] = useState<string>('');
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [testingPreview, setTestingPreview] = useState(false);

  const [chatText, setChatText] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [remainingSec, setRemainingSec] = useState(120);
  const [shareRecapOnEnd, setShareRecapOnEnd] = useState(true);

  const previewStreamRef = useRef<MediaStream | null>(null);
  const previewCleanupRef = useRef<(() => void) | null>(null);

  const activeSession = hostingLive || watchingLive;
  const isHost = Boolean(hostingLive);
  const activeStream = isHost ? hostLocalStream : viewerRemoteStream;

  function clearPreview(keepStream = false) {
    if (!keepStream) {
      if (previewCleanupRef.current) {
        previewCleanupRef.current();
      }
      stopMediaStream(previewStreamRef.current);
    }
    previewCleanupRef.current = null;
    previewStreamRef.current = null;
    setPreviewStream(null);
  }

  useEffect(() => {
    if (!liveLauncherOpen) {
      clearPreview(false);
      setLiveError(null);
      return;
    }
    listMediaDevices().then(({ cameras: cams, mics: microphones }) => {
      setCameras(cams);
      setMics(microphones);
      if (cams[0]?.deviceId && !selectedCamId) setSelectedCamId(cams[0].deviceId);
      if (microphones[0]?.deviceId && !selectedMicId) setSelectedMicId(microphones[0].deviceId);
    });
  }, [liveLauncherOpen]);

  useEffect(() => {
    return () => {
      clearPreview(false);
    };
  }, []);

  useEffect(() => {
    if (!activeSession?.startedAt) {
      setElapsedSec(0);
      setRemainingSec(120);
      return;
    }
    const maxSec = activeSession.maxDurationSec || 120;
    const startTs = new Date(activeSession.startedAt).getTime();
    const endsTs = activeSession.endsAt
      ? new Date(activeSession.endsAt).getTime()
      : startTs + maxSec * 1000;
    const tick = () => {
      const now = Date.now();
      setElapsedSec(Math.max(0, Math.floor((now - startTs) / 1000)));
      setRemainingSec(Math.max(0, Math.ceil((endsTs - now) / 1000)));
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [activeSession?.startedAt, activeSession?.endsAt, activeSession?.maxDurationSec]);

  async function handleTestSource(modeOverride?: LiveSourceMode) {
    const mode = modeOverride || sourceMode;
    setSourceMode(mode);
    setLiveError(null);
    setTestingPreview(true);
    clearPreview(false);
    try {
      let stream: MediaStream;
      if (mode === 'screen') {
        stream = await acquireScreenWithMic(selectedMicId || undefined);
      } else if (mode === 'screen_cam') {
        const screenS = await acquireScreenWithMic(selectedMicId || undefined);
        const camS = await acquireUserMedia({
          video: true,
          audio: true,
          videoDeviceId: selectedCamId || undefined,
          audioDeviceId: selectedMicId || undefined,
        });
        const pip = createPipLiveStream(screenS, camS, profile.displayName);
        previewCleanupRef.current = pip.cleanup;
        stream = pip.stream;
      } else if (mode === 'demo') {
        const demo = createDemoLiveStream(title, profile.displayName);
        previewCleanupRef.current = demo.cleanup;
        stream = demo.stream;
      } else {
        stream = await acquireUserMedia({
          video: true,
          audio: true,
          videoDeviceId: selectedCamId || undefined,
          audioDeviceId: selectedMicId || undefined,
        });
      }

      previewStreamRef.current = stream;
      setPreviewStream(stream);
      const devs = await listMediaDevices();
      setCameras(devs.cameras);
      setMics(devs.mics);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Không mở được nguồn phát xem trước.');
    } finally {
      setTestingPreview(false);
    }
  }

  async function handleStartLive() {
    const readyStream = previewStreamRef.current;
    const readyCleanup = previewCleanupRef.current;
    // Hand stream & cleanup ownership cleanly to CommunityContext if already tested
    clearPreview(Boolean(readyStream));
    await startLiveStream({
      title: title.trim() || 'Livestream Chia Sẻ Kinh Nghiệm',
      topic,
      sourceMode,
      videoDeviceId: selectedCamId || undefined,
      audioDeviceId: selectedMicId || undefined,
      preAcquiredStream: readyStream,
      preAcquiredCleanup: readyCleanup,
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
  const remMm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const remSs = String(remainingSec % 60).padStart(2, '0');

  return (
    <>
      {/* Go Live Setup Launcher Modal (Unified Modal Dimensions) */}
      <ModalShell
        open={liveLauncherOpen && !activeSession}
        onClose={() => setLiveLauncherOpen(false)}
        zIndexClass="z-[60]"
      >
        <div className="shrink-0 flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-[#EF4444]/15 text-[#EF4444] flex items-center justify-center shrink-0">
              <Radio className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold">Phòng Chuẩn Bị Phát Livestream</h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Kiểm tra Camera, Micro hoặc Chia sẻ Màn hình trước khi lên sóng trực tiếp
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLiveLauncherOpen(false)}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--bg-surface-muted)] hover:opacity-80"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                {/* Left: Live Source Preview Monitor + Device Selectors */}
                <div className="md:col-span-6 space-y-2.5">
                  <div className="relative aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-[var(--border-hairline)] flex items-center justify-center">
                    {previewStream ? (
                      <StreamVideo
                        stream={previewStream}
                        muted
                        mirrored={sourceMode === 'camera'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-center p-4 space-y-2 text-white/75">
                        <Video className="w-7 h-7 mx-auto opacity-75" />
                        <p className="text-[11px] leading-relaxed">
                          Bấm <strong>Kiểm tra nguồn phát</strong> để xem trước hình ảnh hoặc cấp quyền trình duyệt trước khi Live.
                        </p>
                      </div>
                    )}
                    {testingPreview && (
                      <div className="absolute inset-0 bg-black/60 flex items-center justify-center gap-2 text-white text-xs font-semibold">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang mở thiết bị...</span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={testingPreview}
                    onClick={() => handleTestSource()}
                    className="apple-btn-secondary w-full h-9 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {previewStream ? 'Đổi / Kiểm Tra Lại Nguồn' : `Kiểm Tra ${SOURCE_MODES.find((s) => s.id === sourceMode)?.label}`}
                    </span>
                  </button>

                  {(sourceMode === 'camera' || sourceMode === 'screen_cam') && cameras.length > 0 && (
                    <div>
                      <label className="block text-[10.5px] font-semibold text-[var(--text-secondary)] mb-1">
                        Chọn Camera
                      </label>
                      <select
                        value={selectedCamId}
                        onChange={(e) => setSelectedCamId(e.target.value)}
                        className="apple-input w-full h-9 px-2.5 text-[11px]"
                      >
                        {cameras.map((c, idx) => (
                          <option key={c.deviceId || idx} value={c.deviceId}>
                            {c.label || `Camera ${idx + 1}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {sourceMode !== 'demo' && mics.length > 0 && (
                    <div>
                      <label className="block text-[10.5px] font-semibold text-[var(--text-secondary)] mb-1">
                        Chọn Microphone
                      </label>
                      <select
                        value={selectedMicId}
                        onChange={(e) => setSelectedMicId(e.target.value)}
                        className="apple-input w-full h-9 px-2.5 text-[11px]"
                      >
                        {mics.map((m, idx) => (
                          <option key={m.deviceId || idx} value={m.deviceId}>
                            {m.label || `Microphone ${idx + 1}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {liveError && (
                    <div className="p-3 rounded-xl bg-[var(--accent-red-soft)] border border-[var(--accent-red)]/30 space-y-2">
                      <div className="flex items-start gap-2 text-[11px] text-[var(--accent-red)] font-medium">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{liveError}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleTestSource('screen')}
                          className="px-2.5 py-1 rounded-full bg-[var(--bg-surface)] text-[10.5px] font-semibold"
                        >
                          Thử Chia sẻ Màn hình
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTestSource('demo')}
                          className="px-2.5 py-1 rounded-full bg-[var(--bg-surface)] text-[10.5px] font-semibold"
                        >
                          Dùng Studio Demo Live
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right: Title, Topic & Video Source Mode */}
                <div className="md:col-span-6 space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                      Tiêu đề buổi Livestream
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="VD: Chấm điểm YPP & sửa kịch bản trực tiếp..."
                      className="apple-input w-full h-9 px-3 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                      Chủ đề thảo luận
                    </label>
                    <select
                      value={topic}
                      onChange={(e) => setTopic(e.target.value as CommunityPostTopic)}
                      className="apple-input w-full h-9 px-3 text-xs font-medium"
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
                    <div className="grid grid-cols-2 gap-2">
                      {SOURCE_MODES.map((opt) => {
                        const Icon = opt.icon;
                        const active = sourceMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setSourceMode(opt.id);
                              setLiveError(null);
                            }}
                            className={`p-2.5 rounded-xl border text-left transition-colors flex items-center gap-2 min-h-[52px] ${
                              active
                                ? 'border-[#EF4444] bg-[#EF4444]/10 text-[#EF4444]'
                                : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold leading-tight">{opt.label}</div>
                              <div className="text-[9.5px] opacity-80 truncate mt-0.5">{opt.desc}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="apple-inset p-3 text-[11px] text-[var(--text-secondary)] leading-relaxed space-y-2">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-hairline)]">
                      <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                        <span>Khóa Tiếng Ồn Studio (Noise Lock)</span>
                      </span>
                      <button
                        type="button"
                        onClick={toggleNoiseLock}
                        className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold transition-colors ${
                          noiseLockEnabled
                            ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35'
                            : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                        }`}
                      >
                        {noiseLockEnabled ? 'Đang Bật' : 'Đang Tắt'}
                      </button>
                    </div>
                    <div>
                      Lọc tạp âm quạt, bàn phím & chống hú vọng realtime khi lên sóng trực tiếp.
                    </div>
                    <div className="font-semibold text-[#EF4444]">
                      ⏱ Thời lượng tối đa: 02:00 / phiên để tối ưu đường truyền cho nhiều người xem.
                    </div>
                  </div>
                </div>
              </div>
        </div>

        <div className="shrink-0 px-5 sm:px-6 py-4 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]">
          <button
            type="button"
            onClick={handleStartLive}
            className="w-full h-11 rounded-full bg-gradient-to-r from-[#EF4444] to-[#EC4899] text-white text-xs font-bold shadow-lg flex items-center justify-center gap-2"
          >
            <Radio className="w-4 h-4" />
            <span>Lên Sóng Trực Tiếp Ngay</span>
          </button>
        </div>
      </ModalShell>

      {/* Full Interactive Live Theater (Host & Viewer) */}
      <AnimatePresence>
        {activeSession && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-slate-950/95 backdrop-blur-md text-white flex flex-col"
          >
            {/* Theater Top Bar */}
            <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="px-2.5 py-1 rounded-full bg-[#EF4444] text-white text-[11px] font-bold flex items-center gap-1.5 shrink-0 tabular-nums">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  LIVE {mm}:{ss} / 02:00
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums shrink-0 ${
                    remainingSec <= 20
                      ? 'bg-amber-500/25 text-amber-300 border border-amber-400/40 animate-pulse'
                      : 'bg-white/10 text-white/80'
                  }`}
                >
                  Còn {remMm}:{remSs}
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">{activeSession.title}</h3>
                  <p className="text-[11px] text-white/70 truncate">
                    {activeSession.hostAvatar} {activeSession.hostName} • {activeSession.hostRole}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {noiseLockEnabled && (
                  <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 text-[#34D399] text-[10.5px] font-bold">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Khóa Ồn</span>
                  </span>
                )}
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

            {/* Inline Live Error Banner (if switching source failed) */}
            {liveError && (
              <div className="px-4 py-2 bg-red-600/90 text-white text-xs flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{liveError}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setLiveError(null)}
                  className="text-white/80 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Video + Live Chat Split */}
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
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
                    <div className="text-center p-6 text-white/70 text-xs space-y-3">
                      <Radio className="w-8 h-8 mx-auto animate-pulse text-[#EF4444]" />
                      <p>
                        {liveConnectionState === 'failed'
                          ? 'Tín hiệu phát sóng gặp trở ngại — hãy bấm nút bên dưới để đồng bộ lại luồng.'
                          : 'Đang kết nối luồng phát trực tiếp từ Host...'}
                      </p>
                      {!isHost && (
                        <button
                          type="button"
                          onClick={requestLiveStreamReconnect}
                          className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Kết nối lại luồng</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Host Tab-Switch Pause Overlay */}
                  {activeSession.isPaused && (
                    <div className="absolute inset-0 z-20 bg-slate-950/75 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
                      <div className="px-4 py-2 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold flex items-center gap-2 animate-pulse mb-2.5">
                        <span>⏸</span>
                        <span>Người phát đang tạm dừng (chuyển tab)</span>
                      </div>
                      <p className="text-xs text-white/80 max-w-sm leading-relaxed">
                        {activeSession.pauseReason ||
                          'Host vừa chuyển khỏi tab trình duyệt. Phiên sẽ tự động kết thúc sau 20 giây nếu người phát không quay lại.'}
                      </p>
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

                {/* Host Source Switcher & Interactive Controls */}
                <div className="px-4 py-2.5 bg-black/75 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  {isHost ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={toggleLiveMic}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
                          hostMicOn ? 'bg-white/15' : 'bg-[#EF4444]'
                        }`}
                      >
                        {hostMicOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                        <span>{hostMicOn ? 'Mic' : 'Tắt Mic'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleLiveCam}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
                          hostCamOn ? 'bg-white/15' : 'bg-white/5 text-white/50'
                        }`}
                      >
                        {hostCamOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                        <span>{hostCamOn ? 'Hình' : 'Tắt Hình'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleNoiseLock}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                          noiseLockEnabled
                            ? 'bg-[#10B981]/25 border-[#10B981]/50 text-[#34D399]'
                            : 'bg-white/10 border-transparent text-white/75'
                        }`}
                        title="Bật/tắt bộ lọc khóa tiếng ồn micro (Noise Lock DSP)"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{noiseLockEnabled ? 'Khóa Ồn: Bật' : 'Khóa Ồn: Tắt'}</span>
                      </button>

                      {SOURCE_MODES.map((m) => {
                        const Icon = m.icon;
                        const active = activeSession.sourceMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              switchLiveSource(m.id, {
                                videoDeviceId: selectedCamId || undefined,
                                audioDeviceId: selectedMicId || undefined,
                              })
                            }
                            className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                              active
                                ? 'bg-[var(--accent-blue)] text-white'
                                : 'bg-white/10 hover:bg-white/20 text-white/85'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{m.label}</span>
                          </button>
                        );
                      })}

                      <label className="text-[11px] text-white/75 flex items-center gap-1.5 ml-1">
                        <input
                          type="checkbox"
                          checked={shareRecapOnEnd}
                          onChange={(e) => setShareRecapOnEnd(e.target.checked)}
                        />
                        <span>Đăng tóm tắt</span>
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
