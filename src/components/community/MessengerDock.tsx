import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageCircle, Phone, Send, Video, X } from 'lucide-react';
import { useCommunity } from '../../context/CommunityContext';
import { SPRING_SNAPPY } from '../MotionPrimitives';

const PUBLIC_ROOMS = [
  { id: 'room:general', label: '# Thảo luận chung' },
  { id: 'room:ypp', label: '# Mẹo YPP' },
  { id: 'room:script', label: '# Hook & Kịch bản' },
  { id: 'room:editing', label: '# Voice & Sub' },
];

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

  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | undefined>(undefined);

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

  function handleSend() {
    if (!openChatChannelId || !draft.trim()) return;
    sendChatMessage(openChatChannelId, draft.trim());
    sendTyping(openChatChannelId, false);
    setDraft('');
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
            className="fixed bottom-20 md:bottom-5 right-2 sm:right-5 z-40 w-[calc(100vw-16px)] sm:w-[360px] h-[440px] max-h-[75vh] apple-glass bg-[var(--bg-glass-strong)] rounded-2xl border border-[var(--border-strong)] shadow-[var(--shadow-float)] flex flex-col overflow-hidden"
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
                        ? 'Nhắn tin riêng'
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
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center text-xs text-[var(--text-tertiary)] px-4">
                  Hãy gửi lời chào đầu tiên để bắt đầu trao đổi kinh nghiệm nhé!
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
                        className={`max-w-[78%] rounded-2xl px-3 py-2 text-xs leading-relaxed wrap-anywhere ${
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
                        <div>{m.content}</div>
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

            {/* Composer */}
            <div className="p-2.5 border-t border-[var(--border-hairline)] flex items-center gap-2 bg-[var(--bg-surface)]/80">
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
                placeholder="Nhắn tin trao đổi nhanh..."
                className="apple-input flex-1 min-w-0 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={!draft.trim()}
                onClick={handleSend}
                className="apple-btn-primary w-8 h-8 flex items-center justify-center shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
