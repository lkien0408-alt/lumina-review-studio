import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bookmark,
  Check,
  Edit3,
  Eye,
  Flame,
  LogIn,
  MessageCircle,
  Phone,
  Radio,
  Search,
  Sparkles,
  UserPlus,
  Users,
  Video,
  Wifi,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCommunity } from '../../context/CommunityContext';
import { useStudio } from '../../context/StudioContext';
import { COMMUNITY_TOPICS, type CommunityTopic } from '../../types';
import { AnimatedSegmentedControl, ScrollReveal, SPRING_SNAPPY, SpotlightCard } from '../MotionPrimitives';
import { GroupRoomModal } from './GroupRoomStage';
import { PostCard } from './PostCard';
import { PostComposer } from './PostComposer';

type HubTab = 'feed' | 'live' | 'rooms' | 'saved';

const QUICK_EMOJIS = ['🦊', '⚡', '🎬', '🎙️', '🚀', '✨', '🎧', '🐯'];
const QUICK_COLORS = ['#0071E3', '#5856D6', '#10B981', '#EC4899', '#F59E0B', '#EF4444'];

const CHAT_CHANNELS = [
  { id: 'room:general', label: '# Thảo luận chung', desc: 'Kinh nghiệm review tổng hợp' },
  { id: 'room:ypp', label: '# Mẹo YPP & Kháng Gậy', desc: 'Hỏi đáp Reused Content' },
  { id: 'room:script', label: '# Hook 3s & Kịch Bản', desc: 'Soát kịch bản viral' },
  { id: 'room:editing', label: '# Giọng Đọc & Phụ Đề', desc: 'Voice Neural, BGM -14 LUFS' },
];

export function CommunityHub() {
  const { user: authUser, openAuthModal } = useAuth();
  const {
    profile,
    wsConnected,
    updateProfile,
    switchTabIdentity,
    onlineUsers,
    posts,
    activeTopic,
    setActiveTopic,
    searchQuery,
    setSearchQuery,
    liveStreams,
    groupRooms,
    setLiveLauncherOpen,
    joinLiveStream,
    joinGroupRoom,
    openChatChannel,
    openDmWith,
    unreadByChannel,
    startCall,
  } = useCommunity();
  const { activeProject, compliance, setActiveView } = useStudio();

  const [hubTab, setHubTab] = useState<HubTab>('feed');
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.displayName);
  const [roleDraft, setRoleDraft] = useState(profile.role);
  const [emojiDraft, setEmojiDraft] = useState(profile.avatarEmoji);
  const [colorDraft, setColorDraft] = useState(profile.avatarColor);
  const [groupModalOpen, setGroupModalOpen] = useState(false);

  const savedPosts = posts.filter((p) => p.bookmarks.includes(profile.userId));
  const filteredPosts = (hubTab === 'saved' ? savedPosts : posts).filter((p) => {
    if (hubTab !== 'saved' && activeTopic !== 'all' && p.topic !== activeTopic) return false;
    if (searchQuery.trim()) {
      const needle = searchQuery.trim().toLowerCase();
      const hay = `${p.content} ${p.formulaTip || ''} ${p.authorName} ${p.attachedProject?.title || ''}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  const peerOnlineUsers = onlineUsers.filter((u) => u.userId !== profile.userId);

  async function handleSaveProfile() {
    await updateProfile({
      displayName: nameDraft.trim() || profile.displayName,
      role: roleDraft.trim() || 'Creator Studio',
      avatarEmoji: emojiDraft,
      avatarColor: colorDraft,
    });
    setEditingProfile(false);
  }

  return (
    <div className="space-y-5">
      {/* Top Facebook-style Community Header Bar */}
      <div className="apple-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#0071E3] to-[#5856D6] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Flame className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold tracking-tight">
                Lumina Connect • Cộng Đồng Creator
              </h1>
              <span
                className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  wsConnected
                    ? 'bg-[var(--accent-green-soft)] text-[var(--accent-green)]'
                    : 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                }`}
              >
                <Wifi className="w-3 h-3" />
                {wsConnected ? `Trực tuyến (${onlineUsers.length})` : 'Đang kết nối...'}
              </span>
            </div>
            <p className="text-[11.5px] text-[var(--text-secondary)] mt-0.5 leading-snug">
              Thảo luận mẹo YPP, chia sẻ công thức Studio, nhắn tin Messenger, gọi Video 1-1 & phát Livestream trực tiếp
            </p>
          </div>
        </div>

        <div className="w-full lg:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <div className="relative w-full sm:flex-1 lg:w-52">
            <Search className="w-3.5 h-3.5 text-[var(--text-tertiary)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kinh nghiệm, công thức..."
              className="apple-input w-full h-9 pl-8 pr-3 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setLiveLauncherOpen(true)}
              className="h-9 px-3.5 rounded-full bg-gradient-to-r from-[#EF4444] to-[#EC4899] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm shrink-0 whitespace-nowrap"
            >
              <Radio className="w-3.5 h-3.5 shrink-0" />
              <span>Phát Live</span>
            </motion.button>

            <button
              type="button"
              onClick={() => setGroupModalOpen(true)}
              className="apple-btn-primary h-9 px-3.5 text-xs flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Mở Phòng Call</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3-Column Facebook-style Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT RAIL: Facebook-style Cover + Profile + Topic Groups + Studio Bridge */}
        <aside className="xl:col-span-3 space-y-4">
          {/* Creator Identity Cover Card */}
          <div className="apple-card overflow-hidden">
            <div
              className="h-16 w-full"
              style={{
                background:
                  authUser?.coverGradient ||
                  `linear-gradient(135deg, ${profile.avatarColor} 0%, #4F46E5 100%)`,
              }}
            />
            <div className="px-4 pb-4 space-y-3">
              <div className="flex items-end justify-between gap-2 -mt-7">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.displayName}
                    className="w-14 h-14 rounded-full object-cover ring-4 ring-[var(--bg-surface)] shadow-md shrink-0 bg-[var(--bg-surface)]"
                  />
                ) : (
                  <div
                    className="w-14 h-14 rounded-full flex items-center justify-center text-2xl text-white ring-4 ring-[var(--bg-surface)] shadow-md shrink-0 select-none"
                    style={{ backgroundColor: profile.avatarColor }}
                  >
                    {profile.avatarEmoji}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (authUser) {
                      openAuthModal('profile');
                    } else {
                      setNameDraft(profile.displayName);
                      setRoleDraft(profile.role);
                      setEmojiDraft(profile.avatarEmoji);
                      setColorDraft(profile.avatarColor);
                      setEditingProfile((v) => !v);
                    }
                  }}
                  className="mt-8 p-1.5 rounded-full hover:bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] shrink-0"
                  title="Chỉnh hồ sơ hiển thị"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="min-w-0">
                <div className="text-sm font-bold leading-snug truncate">{profile.displayName}</div>
                <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                  {profile.role}
                </div>
              </div>

              {!authUser && (
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="apple-btn-primary w-full h-9 text-xs flex items-center justify-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Đăng Nhập / Tạo Tài Khoản</span>
                </button>
              )}

            {editingProfile ? (
              <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="Tên hiển thị của bạn"
                  className="apple-input w-full px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={roleDraft}
                  onChange={(e) => setRoleDraft(e.target.value)}
                  placeholder="Chuyên môn (VD: Creator 9:16)"
                  className="apple-input w-full px-3 py-1.5 text-xs"
                />
                <div className="flex flex-wrap gap-1">
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setEmojiDraft(em)}
                      className={`w-7 h-7 rounded-lg text-sm flex items-center justify-center ${
                        emojiDraft === em ? 'bg-[var(--accent-blue-soft)] ring-1 ring-[var(--accent-blue)]' : 'bg-[var(--bg-surface-muted)]'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {QUICK_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setColorDraft(col)}
                      className={`w-5 h-5 rounded-full ${colorDraft === col ? 'ring-2 ring-offset-2 ring-[var(--text-primary)]' : ''}`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  className="apple-btn-primary w-full h-9 text-xs flex items-center justify-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Lưu Hồ Sơ</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={switchTabIdentity}
                className="w-full apple-btn-secondary h-9 px-3 text-[11px] flex items-center justify-center gap-1.5"
                title="Tạo phiên hoạt động độc lập trên tab hiện tại"
              >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Đổi Phiên Tài Khoản Riêng</span>
            </button>
          )}
            </div>
          </div>

          {/* Facebook Groups / Topic Filter */}
          <div className="apple-card p-3.5 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] px-1">
              Nhóm Chủ Đề Thảo Luận
            </div>
            <div className="space-y-1">
              {COMMUNITY_TOPICS.map((t) => {
                const active = hubTab === 'feed' && activeTopic === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setHubTab('feed');
                      setActiveTopic(t.id as CommunityTopic);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-colors flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] font-bold'
                        : 'hover:bg-[var(--bg-surface-muted)] text-[var(--text-primary)] font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span>{t.emoji}</span>
                      <span className="truncate">{t.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Studio Bridge Card */}
          <div className="apple-card p-4 space-y-2.5 bg-gradient-to-br from-[var(--bg-surface)] to-[var(--bg-surface-muted)]">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-blue)] flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              Kết Nối Studio Video
            </div>
            {activeProject ? (
              <>
                <p className="text-xs font-bold line-clamp-2 leading-snug">{activeProject.title}</p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  YPP {compliance?.score ?? '--'}/100 • {activeProject.targetFormat}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveView('script')}
                  className="apple-btn-secondary w-full h-9 text-xs"
                >
                  Quay lại Biên Tập Dự Án
                </button>
              </>
            ) : (
              <>
                <p className="text-xs text-[var(--text-secondary)]">
                  Thấy công thức hay trên Bảng Tin? Bấm <strong>Áp Vào Studio</strong> để tạo video ngay!
                </p>
                <button
                  type="button"
                  onClick={() => setActiveView('express')}
                  className="apple-btn-primary w-full h-9 text-xs flex items-center justify-center gap-1"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Mở Tạo Video 1 Chạm</span>
                </button>
              </>
            )}
          </div>
        </aside>

        {/* CENTER COLUMN: Stories/Live + Tabs + Composer + Feed */}
        <div className="xl:col-span-6 space-y-4 min-w-0">
          {/* Stories & Active Live Streams Bar */}
          <div className="apple-card p-3.5">
            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-0.5">
              {/* Go Live Story Tile */}
              <button
                type="button"
                onClick={() => setLiveLauncherOpen(true)}
                className="w-28 h-32 rounded-2xl border-2 border-dashed border-[#EF4444]/60 bg-gradient-to-b from-[#EF4444]/10 to-transparent p-2.5 flex flex-col items-center justify-center gap-2 text-center shrink-0 hover:bg-[#EF4444]/15 transition-colors"
              >
                <span className="w-9 h-9 rounded-full bg-[#EF4444] text-white flex items-center justify-center shadow">
                  <Radio className="w-4 h-4" />
                </span>
                <span className="text-[11px] font-bold leading-tight">Phát Live Ngay</span>
              </button>

              {/* Active Livestreams */}
              {liveStreams.map((stream) => (
                <button
                  key={stream.id}
                  type="button"
                  onClick={() => joinLiveStream(stream.id)}
                  className="w-36 h-32 rounded-2xl p-2.5 bg-gradient-to-br from-slate-900 to-indigo-950 text-white flex flex-col justify-between text-left shrink-0 relative overflow-hidden border border-[#EF4444]/50 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="px-1.5 py-0.5 rounded-full bg-[#EF4444] text-[9.5px] font-bold">
                      ● LIVE
                    </span>
                    <span className="text-[10px] text-white/80 tabular-nums flex items-center gap-0.5">
                      <Eye className="w-3 h-3" /> {stream.viewerCount}
                    </span>
                  </div>
                  <div>
                    <div className="text-lg">{stream.hostAvatar}</div>
                    <div className="text-[11px] font-bold line-clamp-2 leading-snug">
                      {stream.title}
                    </div>
                  </div>
                </button>
              ))}

              {/* Active Group Rooms */}
              {groupRooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => joinGroupRoom(room.id, true)}
                  className="w-36 h-32 rounded-2xl p-2.5 apple-inset flex flex-col justify-between text-left shrink-0 border border-[var(--accent-blue)]/40"
                >
                  <div className="flex items-center justify-between text-[10px] font-bold text-[var(--accent-blue)]">
                    <span>PHÒNG NHÓM</span>
                    <span>{room.participants.length}/6</span>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold line-clamp-2 leading-snug">{room.name}</div>
                    <div className="text-[10px] text-[var(--text-secondary)] mt-1 truncate">
                      Host: {room.hostName}
                    </div>
                  </div>
                </button>
              ))}

              {liveStreams.length === 0 && groupRooms.length === 0 && (
                <div className="flex-1 min-w-[200px] h-32 apple-inset px-4 py-3 text-xs text-[var(--text-secondary)] flex items-center leading-relaxed">
                  <span>
                    Chưa có phòng Live nào đang phát — bấm <strong>Phát Live</strong> hoặc{' '}
                    <strong>Mở Phòng Call</strong> ở thanh trên để mở phiên đầu tiên!
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Hub Sub-View Switcher */}
          <AnimatedSegmentedControl<HubTab>
            layoutId="communityHubTabs"
            columns={4}
            value={hubTab}
            onChange={setHubTab}
            options={[
              { id: 'feed', label: 'Bảng Tin' },
              { id: 'live', label: `Livestream (${liveStreams.length})` },
              { id: 'rooms', label: `Phòng Nhóm (${groupRooms.length})` },
              { id: 'saved', label: `Đã Lưu (${savedPosts.length})` },
            ]}
          />

          {hubTab === 'feed' && (
            <>
              <PostComposer />
              <div className="space-y-4">
                {filteredPosts.length === 0 ? (
                  <div className="apple-card p-8 text-center text-xs text-[var(--text-secondary)]">
                    Không có bài chia sẻ nào khớp bộ lọc hiện tại. Hãy là người đầu tiên đăng bài cho chủ đề này!
                  </div>
                ) : (
                  filteredPosts.map((post, idx) => (
                    <ScrollReveal key={post.id} delay={Math.min(idx * 0.04, 0.2)} yOffset={14}>
                      <PostCard post={post} />
                    </ScrollReveal>
                  ))
                )}
              </div>
            </>
          )}

          {hubTab === 'live' && (
            <div className="space-y-4">
              <div className="apple-card p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold">Livestream Cộng Đồng Trực Tiếp</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Chia sẻ màn hình dựng video, giải đáp trực tiếp YPP hoặc Demo Live kể cả khi không có webcam.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLiveLauncherOpen(true)}
                  className="px-4 py-2 rounded-full bg-gradient-to-r from-[#EF4444] to-[#EC4899] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Radio className="w-4 h-4" />
                  <span>Phát Live Ngay</span>
                </button>
              </div>

              {liveStreams.length === 0 ? (
                <div className="apple-card p-8 text-center text-xs text-[var(--text-secondary)] space-y-2">
                  <Radio className="w-8 h-8 mx-auto text-[var(--text-tertiary)]" />
                  <p>Hiện chưa có creator nào đang phát trực tiếp.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {liveStreams.map((stream) => (
                    <SpotlightCard key={stream.id} className="p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded-full bg-[#EF4444] text-white text-[10px] font-bold inline-flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                          ĐANG PHÁT LIVE
                        </span>
                        <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                          {stream.viewerCount} đang xem
                        </span>
                      </div>
                      <div>
                        <h4 className="text-sm font-bold line-clamp-2">{stream.title}</h4>
                        <p className="text-xs text-[var(--text-secondary)] mt-1">
                          {stream.hostAvatar} {stream.hostName} • {stream.hostRole}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => joinLiveStream(stream.id)}
                        className="apple-btn-primary w-full py-2 text-xs"
                      >
                        Vào Xem Trực Tiếp
                      </button>
                    </SpotlightCard>
                  ))}
                </div>
              )}
            </div>
          )}

          {hubTab === 'rooms' && (
            <div className="space-y-4">
              <div className="apple-card p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold">Phòng Thảo Luận Nhóm (Tối đa 6 người)</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Review chéo video, nghe thử giọng đọc, share màn hình chỉnh sửa theo thời gian thực.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(true)}
                  className="apple-btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
                >
                  <Users className="w-4 h-4" />
                  <span>Tạo Phòng Mới</span>
                </button>
              </div>

              {groupRooms.length === 0 ? (
                <div className="apple-card p-8 text-center text-xs text-[var(--text-secondary)] space-y-2">
                  <Users className="w-8 h-8 mx-auto text-[var(--text-tertiary)]" />
                  <p>Chưa có phòng nhóm nào đang mở. Hãy tạo phòng đầu tiên!</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {groupRooms.map((room) => (
                    <div key={room.id} className="apple-card p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">{room.name}</div>
                        <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                          Chủ phòng: {room.hostName} • {room.participants.length}/6 thành viên
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => joinGroupRoom(room.id, false)}
                          className="apple-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Nghe Thoại</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => joinGroupRoom(room.id, true)}
                          className="apple-btn-primary px-3.5 py-1.5 text-xs flex items-center gap-1"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>Vào Video</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {hubTab === 'saved' && (
            <div className="space-y-4">
              {filteredPosts.length === 0 ? (
                <div className="apple-card p-8 text-center text-xs text-[var(--text-secondary)] space-y-2">
                  <Bookmark className="w-8 h-8 mx-auto text-[var(--text-tertiary)]" />
                  <p>Bạn chưa lưu bài viết kinh nghiệm nào. Bấm biểu tượng Lưu trên bài viết để xem lại nhanh!</p>
                </div>
              ) : (
                filteredPosts.map((post) => <PostCard key={post.id} post={post} />)
              )}
            </div>
          )}
        </div>

        {/* RIGHT RAIL: Online Creators (1-Click Call/Chat) + Messenger Channels */}
        <aside className="xl:col-span-3 space-y-4">
          <div className="apple-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Thành Viên Đang Trực Tuyến</span>
              <span className="text-[11px] font-bold text-[var(--accent-green)] tabular-nums">
                {onlineUsers.length} Online
              </span>
            </div>

            {peerOnlineUsers.length === 0 ? (
              <div className="apple-inset p-3 text-[11.5px] text-[var(--text-secondary)] space-y-2">
                <p>Hiện chỉ có bạn đang trực tuyến ở phiên này.</p>
                <p className="text-[10.5px] text-[var(--text-tertiary)]">
                  Mời bạn bè tham gia hoặc nhắn tin trực tiếp để cùng trao đổi kinh nghiệm làm video.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {peerOnlineUsers.map((u) => (
                  <div
                    key={u.socketId}
                    className="apple-inset p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="relative shrink-0">
                        {u.avatarUrl ? (
                          <img
                            src={u.avatarUrl}
                            alt={u.displayName}
                            className="w-8 h-8 rounded-full object-cover"
                          />
                        ) : (
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center text-sm text-white"
                            style={{ backgroundColor: u.avatarColor }}
                          >
                            {u.avatarEmoji}
                          </div>
                        )}
                        <span
                          className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--bg-surface)]"
                          style={{
                            backgroundColor:
                              u.status === 'live'
                                ? '#EF4444'
                                : u.status === 'in_call'
                                  ? '#FF9F0A'
                                  : '#28CD41',
                          }}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate flex items-center gap-1">
                          <span className="truncate">{u.displayName}</span>
                        </div>
                        <div className="text-[10px] text-[var(--text-secondary)] truncate">
                          {u.status === 'live'
                            ? 'Đang Livestream'
                            : u.status === 'in_call'
                              ? 'Đang trong cuộc gọi'
                              : u.status === 'in_room'
                                ? 'Trong phòng nhóm'
                                : u.role}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openDmWith(u)}
                        className="p-1.5 rounded-full hover:bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                        title="Nhắn Messenger"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startCall(u, 'audio')}
                        className="p-1.5 rounded-full hover:bg-[var(--accent-green-soft)] text-[var(--accent-green)]"
                        title="Gọi Thoại"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startCall(u, 'video')}
                        className="p-1.5 rounded-full hover:bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]"
                        title="Gọi Video"
                      >
                        <Video className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Public Topic Messenger Rooms */}
          <div className="apple-card p-4 space-y-2.5">
            <div className="text-xs font-bold">Phòng Chat Messenger</div>
            <div className="space-y-1.5">
              {CHAT_CHANNELS.map((ch) => {
                const unread = unreadByChannel[ch.id] || 0;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => openChatChannel(ch.id)}
                    className="w-full apple-inset p-2.5 text-left hover:border-[var(--accent-blue)] transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{ch.label}</div>
                      <div className="text-[10.5px] text-[var(--text-tertiary)] truncate">
                        {ch.desc}
                      </div>
                    </div>
                    {unread > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#EF4444] text-white text-[10px] font-bold shrink-0">
                        {unread}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      <GroupRoomModal open={groupModalOpen} onClose={() => setGroupModalOpen(false)} />
    </div>
  );
}
