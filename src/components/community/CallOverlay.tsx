import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Phone,
  PhoneOff,
  ShieldCheck,
  Video,
  VideoOff,
} from 'lucide-react';
import { useCommunity } from '../../context/CommunityContext';
import { SPRING_SNAPPY } from '../MotionPrimitives';
import { StreamVideo } from './StreamVideo';

function formatDuration(sec: number): string {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function CallOverlay() {
  const {
    incomingCall,
    activeCall,
    callConnectionState,
    localCallStream,
    remoteCallStream,
    noiseLockEnabled,
    toggleNoiseLock,
    acceptIncomingCall,
    rejectIncomingCall,
    endActiveCall,
    toggleCallMic,
    toggleCallCam,
    toggleCallScreenShare,
  } = useCommunity();

  const [minimized, setMinimized] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [remainingSec, setRemainingSec] = useState(60);

  useEffect(() => {
    if (!activeCall?.connectedAt) {
      setElapsedSec(0);
      setRemainingSec(activeCall?.maxDurationSec || 60);
      return;
    }
    const maxSec = activeCall.maxDurationSec || 60;
    const endsAt = activeCall.endsAt || (activeCall.connectedAt + maxSec * 1000);
    const tick = () => {
      const now = Date.now();
      setElapsedSec(Math.max(0, Math.floor((now - (activeCall.connectedAt || now)) / 1000)));
      setRemainingSec(Math.max(0, Math.ceil((endsAt - now) / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [activeCall?.connectedAt, activeCall?.endsAt, activeCall?.maxDurationSec]);

  return (
    <>
      {/* Incoming Call Modal */}
      <AnimatePresence>
        {incomingCall && !activeCall && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 16 }}
              transition={SPRING_SNAPPY}
              className="apple-card p-6 max-w-sm w-full text-center space-y-5 shadow-[var(--shadow-float)]"
            >
              <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
                <span
                  className="absolute inset-0 rounded-full animate-ping opacity-30"
                  style={{ backgroundColor: incomingCall.fromUser.avatarColor }}
                />
                <div
                  className="relative w-20 h-20 rounded-full flex items-center justify-center text-3xl text-white shadow-lg"
                  style={{ backgroundColor: incomingCall.fromUser.avatarColor }}
                >
                  {incomingCall.fromUser.avatarEmoji}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent-blue)]">
                  {incomingCall.callType === 'video' ? 'Cuộc gọi Video đến' : 'Cuộc gọi Thoại đến'}
                </div>
                <h3 className="text-lg font-bold">{incomingCall.fromUser.displayName}</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {incomingCall.fromUser.role} • Tối đa 01:00 / cuộc gọi
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={rejectIncomingCall}
                  className="py-3 rounded-full bg-[#EF4444] text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-md"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>Từ chối</span>
                </button>
                <button
                  type="button"
                  onClick={acceptIncomingCall}
                  className="py-3 rounded-full bg-[#28CD41] text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-md"
                >
                  {incomingCall.callType === 'video' ? (
                    <Video className="w-4 h-4" />
                  ) : (
                    <Phone className="w-4 h-4" />
                  )}
                  <span>Nghe máy</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active Call Stage (Full Theater or Minimized Corner PiP) */}
      <AnimatePresence>
        {activeCall && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={SPRING_SNAPPY}
            className={
              minimized
                ? 'fixed bottom-20 lg:bottom-5 left-3 z-50 w-72 rounded-2xl overflow-hidden bg-slate-950 text-white shadow-[var(--shadow-float)] border border-white/15'
                : 'fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md text-white flex flex-col'
            }
          >
            {/* Header Bar */}
            <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-sm shrink-0"
                  style={{ backgroundColor: activeCall.peerUser.avatarColor }}
                >
                  {activeCall.peerUser.avatarEmoji}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{activeCall.peerUser.displayName}</div>
                  <div className={`text-[11px] tabular-nums ${remainingSec <= 15 && activeCall.status === 'connected' ? 'text-amber-300 font-semibold' : 'text-white/70'}`}>
                    {activeCall.status === 'ringing'
                      ? 'Đang đổ chuông • Tối đa 01:00'
                      : activeCall.status === 'connecting' || callConnectionState === 'connecting'
                        ? 'Đang kết nối cuộc gọi HD...'
                        : `Đang kết nối HD • ${formatDuration(elapsedSec)} / 01:00 (Còn ${formatDuration(remainingSec)})`}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMinimized((v) => !v)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
                title={minimized ? 'Phóng to' : 'Thu gọn góc màn hình'}
              >
                {minimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
              </button>
            </div>

            {/* Video Canvas */}
            <div className={`relative flex-1 bg-black flex items-center justify-center overflow-hidden ${minimized ? 'h-40' : ''}`}>
              {remoteCallStream ? (
                <StreamVideo
                  stream={remoteCallStream}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-center space-y-2 p-4">
                  <div
                    className="w-16 h-16 mx-auto rounded-full flex items-center justify-center text-2xl shadow-lg"
                    style={{ backgroundColor: activeCall.peerUser.avatarColor }}
                  >
                    {activeCall.peerUser.avatarEmoji}
                  </div>
                  <p className="text-xs text-white/75">
                    {activeCall.status === 'ringing'
                      ? 'Đang chờ đối tác nghe máy...'
                      : activeCall.callType === 'audio'
                        ? 'Cuộc gọi thoại P2P chất lượng cao'
                        : 'Đang chờ luồng hình ảnh từ đối tác...'}
                  </p>
                </div>
              )}

              {/* Local Self Preview PiP */}
              {localCallStream && !minimized && activeCall.camOn && (
                <div className="absolute bottom-4 right-4 w-36 sm:w-48 aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-white/25 shadow-2xl">
                  <StreamVideo
                    stream={localCallStream}
                    muted
                    mirrored={!activeCall.screenSharing}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>

            {/* Controls Footer */}
            <div className="px-4 py-3 flex items-center justify-center gap-3 border-t border-white/10 bg-black/50">
              <button
                type="button"
                onClick={toggleCallMic}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                  activeCall.micOn ? 'bg-white/15 hover:bg-white/25' : 'bg-[#EF4444]'
                }`}
                title={activeCall.micOn ? 'Tắt Mic' : 'Bật Mic'}
              >
                {activeCall.micOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={toggleCallCam}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                  activeCall.camOn ? 'bg-white/15 hover:bg-white/25' : 'bg-white/5 text-white/50'
                }`}
                title={activeCall.camOn ? 'Tắt Camera' : 'Bật Camera'}
              >
                {activeCall.camOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
              </button>

              {!minimized && (
                <button
                  type="button"
                  onClick={toggleCallScreenShare}
                  className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                    activeCall.screenSharing
                      ? 'bg-[var(--accent-blue)] text-white'
                      : 'bg-white/15 hover:bg-white/25'
                  }`}
                  title="Chia sẻ màn hình"
                >
                  <MonitorUp className="w-5 h-5" />
                </button>
              )}

              {!minimized && (
                <button
                  type="button"
                  onClick={toggleNoiseLock}
                  className={`px-3 h-11 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                    noiseLockEnabled
                      ? 'bg-[#10B981]/25 border-[#10B981]/50 text-[#34D399]'
                      : 'bg-white/10 border-transparent text-white/75'
                  }`}
                  title="Bật/tắt bộ lọc khóa tiếng ồn micro"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span className="hidden sm:inline">{noiseLockEnabled ? 'Khóa Ồn: Bật' : 'Khóa Ồn: Tắt'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={endActiveCall}
                className="w-12 h-11 rounded-full bg-[#EF4444] hover:bg-red-600 flex items-center justify-center shadow-lg"
                title="Kết thúc cuộc gọi"
              >
                <PhoneOff className="w-5 h-5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
