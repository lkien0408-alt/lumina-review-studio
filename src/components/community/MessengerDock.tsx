import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Clapperboard,
  Film,
  Loader2,
  MessageCircle,
  Music,
  Phone,
  Send,
  Video,
  X,
} from 'lucide-react';
import { communityApi } from '../../lib/communityApi';
import { useCommunity } from '../../context/CommunityContext';
import { useStudio } from '../../context/StudioContext';
import { SPRING_SNAPPY } from '../MotionPrimitives';

const PUBLIC_ROOMS = [
  { id: 'room:general', label: '# Thảo luận chung' },
  { id: 'room:ypp', label: '# Mẹo YPP' },
  { id: 'room:script', label: '# Hook & Kịch bản' },
  { id: 'room:editing', label: '# Voice & Sub' },
];

const QUICK_SHOWCASE_CLIPS: Array<{ label: string; url: string; tag: string }> = [
  { label: 'Demo Cinema 16:9 Studio', url: '/showcase/studio-cinema.mp4', tag: '16:9 HD' },
  { label: 'Demo Shorts 9:16 Viral', url: '/showcase/reel-vertical.mp4', tag: '9:16 HD' },
];

interface StagedChatMedia {
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'audio';
  mediaName: string;
}

export function MessengerDock() {
  const {
    profile,
    onlineUsers,
    knownUsers,
    openChatChannelId,
    openChatChannel,
    closeChat,
    messagesByChannel,
    typingByChannel,
    unreadByChannel,
    sendChatMessage,
    sendTyping,
    startCall,
  } = useCommunity();
  const { projects, notify } = useStudio();

  const [draft, setDraft] = useState('');
  const [stagedMedia, setStagedMedia] = useState<StagedChatMedia | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [showStudioPicker, setShowStudioPicker] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | undefined>(undefined);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);

  const messages = openChatChannelId ? messagesByChannel[openChatChannelId] || [] : [];
  const typingWho = openChatChannelId ? typingByChannel[openChatChannelId] : null;
  const totalUnread = Object.values(unreadByChannel).reduce((a, b) => a + b, 0);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, openChatChannelId]);

  let dmPeerId: string | null = null;
  if (openChatChannelId?.startsWith('dm:')) {
    const [a, b] = openChatChannelId.slice(3).split('__');
    dmPeerId = a === profile.userId ? b : a;
  }
  const dmOnlinePeer = dmPeerId ? onlineUsers.find((u) => u.userId === dmPeerId) : undefined;
  const dmKnownPeer = dmPeerId ? dmOnlinePeer || knownUsers[dmPeerId] : undefined;
  const roomMeta = PUBLIC_ROOMS.find((r) => r.id === openChatChannelId);
  const headerTitle = dmKnownPeer?.displayName || roomMeta?.label || 'Lumina Messenger';

  const studioVideoProjects = projects.filter((p) => Boolean(p.finalRenderUrl || p.sourceUrlPath));

  async function handleFilePicked(file: File) {
    setUploadingMedia(true);
    try {
      const res = await communityApi.uploadMedia(file);
      setStagedMedia({
        mediaUrl: res.url,
        mediaType: res.mediaType,
        mediaName: res.fileName || file.name,
      });
      setShowStudioPicker(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không tải được file media', 'error');
    } finally {
      setUploadingMedia(false);
    }
  }

  function handleSend() {
    if (!openChatChannelId) return;
    const text = draft.trim();
    if (!text && !stagedMedia) return;
    sendChatMessage(openChatChannelId, text, stagedMedia || undefined);
    sendTyping(openChatChannelId, false);
    setDraft('');
    setStagedMedia(null);
    setShowStudioPicker(false);
  }

  return (
    <>
      {/* Floating Launcher Pill when closed */}
      {!openChatChannelId && (
        <motion.button
          type="button"
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => openChatChannel('room:general')}
          className="fixed bottom-20 md:bottom-5 right-3 sm:right-5 z-40 apple-btn-primary w-auto h-10 px-4 text-xs shadow-[var(--shadow-float)] flex items-center gap-2 whitespace-nowrap"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Messenger Cộng Đồng</span>
          <span className="sm:hidden">Chat</span>
          {totalUnread > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#EF4444] text-white text-[10px] font-bold tabular-nums">
              {totalUnread}
            </span>
          )}
        </motion.button>
      )}

      {/* Docked Chat Panel */}
      <AnimatePresence>
        {openChatChannelId && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={SPRING_SNAPPY}
            className="fixed bottom-20 md:bottom-5 right-2 sm:right-5 z-40 w-[calc(100vw-16px)] sm:w-[376px] h-[480px] max-h-[78vh] apple-glass bg-[var(--bg-glass-strong)] rounded-2xl border border-[var(--border-strong)] shadow-[var(--shadow-float)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-3.5 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2 bg-[var(--bg-surface)]/80">
              <div className="flex items-center gap-2 min-w-0">
                {dmKnownPeer ? (
                  dmKnownPeer.avatarUrl ? (
                    <img
                      src={dmKnownPeer.avatarUrl}
                      alt={dmKnownPeer.displayName}
                      className="w-8 h-8 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-sm text-white shrink-0"
                      style={{ backgroundColor: dmKnownPeer.avatarColor }}
                    >
                      {dmKnownPeer.avatarEmoji}
                    </div>
                  )
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[var(--accent-blue)] text-white flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{headerTitle}</div>
                  <div className="text-[10px] text-[var(--text-secondary)] truncate">
                    {dmOnlinePeer
                      ? 'Đang trực tuyến • Bấm gọi ngay'
                      : dmPeerId
                        ? 'Nhắn tin, gửi nhạc & video'
                        : `${onlineUsers.length} creator trực tuyến`}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {dmOnlinePeer && (
                  <>
                    <button
                      type="button"
                      onClick={() => startCall(dmOnlinePeer, 'audio')}
                      className="p-1.5 rounded-full hover:bg-[var(--accent-green-soft)] text-[var(--accent-green)]"
                      title="Gọi Thoại"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startCall(dmOnlinePeer, 'video')}
                      className="p-1.5 rounded-full hover:bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]"
                      title="Gọi Video"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={closeChat}
                  className="p-1.5 rounded-full hover:bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Channel Quick Switcher */}
            <div className="px-2.5 py-1.5 border-b border-[var(--border-hairline)] flex items-center gap-1 overflow-x-auto no-scrollbar bg-[var(--bg-surface-muted)]/60">
              {PUBLIC_ROOMS.map((r) => {
                const active = openChatChannelId === r.id;
                const unread = unreadByChannel[r.id] || 0;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => openChatChannel(r.id)}
                    className={`px-2 py-1 rounded-full text-[10.5px] font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 ${
                      active
                        ? 'bg-[var(--accent-blue)] text-white'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <span>{r.label}</span>
                    {unread > 0 && !active && (
                      <span className="px-1 rounded-full bg-[#EF4444] text-white text-[9px]">
                        {unread}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Message Thread */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2.5 relative">
              {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center text-xs text-[var(--text-tertiary)] px-4">
                  Hãy gửi lời chào, bài nhạc mẫu hoặc clip edit đầu tiên để trao đổi kinh nghiệm!
                </div>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === profile.userId;
                  return (
                    <div
                      key={m.id}
                      className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'}`}
                    >
                      {!mine && (
                        <div
                          className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] text-white shrink-0"
                          style={{ backgroundColor: m.senderColor }}
                        >
                          {m.senderAvatar}
                        </div>
                      )}
                      <div
                        className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-relaxed wrap-anywhere ${
                          mine
                            ? 'bg-[var(--accent-blue)] text-white rounded-br-sm'
                            : 'bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-bl-sm'
                        }`}
                      >
                        {!mine && (
                          <div className="text-[10px] font-bold text-[var(--text-secondary)] mb-0.5">
                            {m.senderName}
                          </div>
                        )}
                        {m.content && <div>{m.content}</div>}

                        {m.mediaUrl && m.mediaType === 'audio' && (
                          <div
                            className={`mt-1.5 rounded-xl p-2 space-y-1.5 ${
                              mine ? 'bg-white/15' : 'bg-[var(--bg-surface-muted)]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold">
                              <Music className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{m.mediaName || 'Bản nhạc / Voice mẫu'}</span>
                            </div>
                            <audio
                              src={m.mediaUrl}
                              controls
                              preload="metadata"
                              className="w-56 max-w-full h-8"
                            />
                          </div>
                        )}

                        {m.mediaUrl && m.mediaType === 'video' && (
                          <div className="mt-1.5 rounded-xl overflow-hidden bg-black border border-white/10">
                            <video
                              src={m.mediaUrl}
                              controls
                              playsInline
                              preload="metadata"
                              className="w-60 max-w-full max-h-44 object-contain"
                            />
                            {m.mediaName && (
                              <div className="px-2 py-1 text-[10px] text-white/80 truncate bg-black/75 flex items-center gap-1">
                                <Film className="w-3 h-3 shrink-0" />
                                <span className="truncate">{m.mediaName}</span>
                              </div>
                            )}
                          </div>
                        )}

                        {m.mediaUrl && (!m.mediaType || m.mediaType === 'image') && (
                          <img
                            src={m.mediaUrl}
                            alt={m.mediaName || 'Ảnh đính kèm'}
                            className="mt-1.5 rounded-xl max-h-44 w-full object-cover border border-white/10"
                          />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              {typingWho && (
                <div className="text-[10.5px] italic text-[var(--text-tertiary)] px-1">
                  {typingWho} đang nhập tin nhắn...
                </div>
              )}
            </div>

            {/* Studio Video Picker Popover */}
            {showStudioPicker && (
              <div className="px-3 py-2 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-1.5 max-h-40 overflow-y-auto">
                <div className="flex items-center justify-between text-[10.5px] font-bold text-[var(--text-secondary)]">
                  <span>Chọn Video Studio để gửi nhanh:</span>
                  <button
                    type="button"
                    onClick={() => setShowStudioPicker(false)}
                    className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-1">
                  {studioVideoProjects.map((p) => {
                    const url = p.finalRenderUrl || p.sourceUrlPath;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setStagedMedia({
                            mediaUrl: url,
                            mediaType: 'video',
                            mediaName: p.title,
                          });
                          setShowStudioPicker(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface-muted)] hover:bg-[var(--accent-blue-soft)] text-[11px] flex items-center justify-between gap-2"
                      >
                        <span className="truncate font-medium">{p.title}</span>
                        <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-[var(--bg-surface)] shrink-0">
                          {p.finalRenderUrl ? 'Đã Xuất' : 'Clip Gốc'}
                        </span>
                      </button>
                    );
                  })}
                  {QUICK_SHOWCASE_CLIPS.map((c) => (
                    <button
                      key={c.url}
                      type="button"
                      onClick={() => {
                        setStagedMedia({
                          mediaUrl: c.url,
                          mediaType: 'video',
                          mediaName: c.label,
                        });
                        setShowStudioPicker(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface-muted)] hover:bg-[var(--accent-blue-soft)] text-[11px] flex items-center justify-between gap-2"
                    >
                      <span className="truncate font-medium">{c.label}</span>
                      <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] shrink-0">
                        {c.tag}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Staged Media Attachment Chip */}
            {stagedMedia && (
              <div className="px-3 py-1.5 border-t border-[var(--border-hairline)] bg-[var(--accent-blue-soft)]/50 flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 min-w-0 font-semibold text-[var(--accent-blue)]">
                  {stagedMedia.mediaType === 'audio' ? (
                    <Music className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Film className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">{stagedMedia.mediaName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setStagedMedia(null)}
                  className="text-[var(--text-secondary)] hover:text-[var(--accent-red)] shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Composer */}
            <div className="p-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/80 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => audioInputRef.current?.click()}
                  title="Gửi file nhạc / ghi âm (MP3, WAV, M4A, OGG)"
                  className="p-1.5 rounded-lg bg-[var(--bg-surface-muted)] hover:bg-[var(--accent-blue-soft)] text-[var(--text-secondary)] hover:text-[var(--accent-blue)] shrink-0"
                >
                  {uploadingMedia ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Music className="w-3.5 h-3.5" />
                  )}
                </button>
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) handleFilePicked(f);
                  }}
                />

                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => mediaInputRef.current?.click()}
                  title="Gửi video hoặc ảnh từ máy"
                  className="p-1.5 rounded-lg bg-[var(--bg-surface-muted)] hover:bg-[var(--accent-blue-soft)] text-[var(--text-secondary)] hover:text-[var(--accent-blue)] shrink-0"
                >
                  <Film className="w-3.5 h-3.5" />
                </button>
                <input
                  ref={mediaInputRef}
                  type="file"
                  accept="video/*,image/*,.mp4,.webm,.mov"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) handleFilePicked(f);
                  }}
                />

                <button
                  type="button"
                  onClick={() => setShowStudioPicker((v) => !v)}
                  title="Chọn nhanh video đã dựng trong Studio"
                  className={`p-1.5 rounded-lg shrink-0 ${
                    showStudioPicker
                      ? 'bg-[var(--accent-blue)] text-white'
                      : 'bg-[var(--bg-surface-muted)] hover:bg-[var(--accent-blue-soft)] text-[var(--text-secondary)] hover:text-[var(--accent-blue)]'
                  }`}
                >
                  <Clapperboard className="w-3.5 h-3.5" />
                </button>

                <input
                  type="text"
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (openChatChannelId) {
                      sendTyping(openChatChannelId, true);
                      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
                      typingTimerRef.current = window.setTimeout(() => {
                        if (openChatChannelId) sendTyping(openChatChannelId, false);
                      }, 1200);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder={stagedMedia ? 'Thêm chú thích (tuỳ chọn)...' : 'Nhắn tin, gửi nhạc/video...'}
                  className="apple-input flex-1 min-w-0 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={uploadingMedia || (!draft.trim() && !stagedMedia)}
                  onClick={handleSend}
                  className="apple-btn-primary w-8 h-8 flex items-center justify-center shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
