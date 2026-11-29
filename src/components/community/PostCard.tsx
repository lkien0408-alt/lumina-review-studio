import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bookmark,
  Check,
  Copy,
  Lightbulb,
  Maximize2,
  MessageCircle,
  Phone,
  Pin,
  Send,
  Sparkles,
  ThumbsUp,
  Trash2,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { useCommunity } from '../../context/CommunityContext';
import { useStudio } from '../../context/StudioContext';
import {
  COMMUNITY_TOPICS,
  REACTION_META,
  type CommunityComment,
  type CommunityPost,
  type ReactionType,
} from '../../types';
import { SPRING_SNAPPY } from '../MotionPrimitives';

function formatRelativeVi(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
  return `${Math.floor(diffSec / 86400)} ngày trước`;
}

export function PostCard({ post }: { post: CommunityPost }) {
  const {
    profile,
    onlineUsers,
    reactToPost,
    bookmarkPost,
    addComment,
    toggleCommentLike,
    deletePost,
    openDmWith,
    startCall,
  } = useCommunity();
  const { projects, selectProject, startFullServerAz, setActiveView, notify } = useStudio();

  const [showPicker, setShowPicker] = useState(false);
  const [showComments, setShowComments] = useState(post.comments.length > 0);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<CommunityComment | null>(null);
  const [copiedFormula, setCopiedFormula] = useState(false);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [lightboxVideo, setLightboxVideo] = useState<{ url: string; title: string } | null>(null);

  const topicInfo = COMMUNITY_TOPICS.find((t) => t.id === post.topic);
  const isAuthorSelf = post.authorId === profile.userId;
  const authorOnline = onlineUsers.find((u) => u.userId === post.authorId);
  const isBookmarked = post.bookmarks.includes(profile.userId);

  let myReaction: ReactionType | null = null;
  let totalReactions = 0;
  const activeEmojis: Array<{ id: ReactionType; emoji: string; count: number }> = [];
  for (const r of REACTION_META) {
    const list = post.reactions[r.id] || [];
    totalReactions += list.length;
    if (list.includes(profile.userId)) myReaction = r.id;
    if (list.length > 0) activeEmojis.push({ id: r.id, emoji: r.emoji, count: list.length });
  }
  const activeReactionMeta = myReaction
    ? REACTION_META.find((r) => r.id === myReaction)
    : undefined;

  async function handleSendComment() {
    const clean = commentText.trim();
    if (!clean) return;
    setSubmittingComment(true);
    await addComment(post.id, clean, replyTo?.id);
    setCommentText('');
    setReplyTo(null);
    setSubmittingComment(false);
  }

  async function handleApplyAttachedProject() {
    const ap = post.attachedProject;
    if (!ap) return;
    const localMatch = projects.find((p) => p.id === ap.projectId);
    if (localMatch) {
      await selectProject(localMatch.id, 'script');
      notify(`Đã mở dự án "${localMatch.title}" trong Studio!`, 'success');
      return;
    }
    setActiveView('express');
    await startFullServerAz({
      outputLanguage: ap.outputLanguage || 'vi-VN',
      niche: ap.niche || 'gadget',
      tone: ap.tone || 'witty',
      targetFormat: ap.targetFormat || '9:16',
      subtitlePreset: ap.subtitlePreset || 'viral_bold',
      autoInsertMemes: true,
    });
    notify(`Đang dựng mẫu mới theo công thức "${ap.title}" trên Server!`, 'success');
  }

  const topComments = post.comments.filter((c) => !c.parentId);
  const repliesMap = new Map<string, CommunityComment[]>();
  for (const c of post.comments) {
    if (c.parentId) {
      repliesMap.set(c.parentId, [...(repliesMap.get(c.parentId) || []), c]);
    }
  }

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SNAPPY}
      className="apple-card p-4 sm:p-5 space-y-3.5"
    >
      {/* Post Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            {post.authorAvatarUrl ? (
              <img
                src={post.authorAvatarUrl}
                alt={post.authorName}
                className="w-10 h-10 rounded-full object-cover shadow-sm"
              />
            ) : (
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center text-lg text-white shadow-sm select-none"
                style={{ backgroundColor: post.authorColor }}
              >
                {post.authorAvatar}
              </div>
            )}
            {authorOnline && (
              <span
                className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--bg-surface)]"
                style={{
                  backgroundColor:
                    authorOnline.status === 'live'
                      ? '#EF4444'
                      : authorOnline.status === 'in_call'
                        ? '#FF9F0A'
                        : '#28CD41',
                }}
                title={authorOnline.status === 'live' ? 'Đang phát Live' : 'Đang trực tuyến'}
              />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-sm font-bold truncate">{post.authorName}</span>
              <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] truncate max-w-[180px] shrink-0">
                {post.authorRole}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-1">
              {topicInfo && (
                <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]">
                  {topicInfo.emoji} {topicInfo.shortLabel}
                </span>
              )}
              {post.isPinned && (
                <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] inline-flex items-center gap-1">
                  <Pin className="w-3 h-3" />
                  Ghim
                </span>
              )}
              <span className="text-[11px] text-[var(--text-tertiary)]">
                • {formatRelativeVi(post.createdAt)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!isAuthorSelf && (
            <>
              <button
                type="button"
                onClick={() =>
                  openDmWith({
                    userId: post.authorId,
                    displayName: post.authorName,
                    avatarEmoji: post.authorAvatar,
                    avatarColor: post.authorColor,
                    avatarUrl: post.authorAvatarUrl,
                    role: post.authorRole,
                    bio: '',
                    lastSeenAt: post.createdAt,
                    createdAt: post.createdAt,
                  })
                }
                className="p-1.5 rounded-full hover:bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]"
                title="Nhắn tin Messenger"
              >
                <MessageCircle className="w-4 h-4" />
              </button>
              {authorOnline && (
                <button
                  type="button"
                  onClick={() => startCall(authorOnline, 'video')}
                  className="p-1.5 rounded-full hover:bg-[var(--accent-green-soft)] text-[var(--accent-green)]"
                  title="Gọi Video trực tiếp"
                >
                  <Video className="w-4 h-4" />
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => bookmarkPost(post.id)}
            className={`p-1.5 rounded-full transition-colors ${
              isBookmarked
                ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                : 'hover:bg-[var(--bg-surface-muted)] text-[var(--text-tertiary)]'
            }`}
            title={isBookmarked ? 'Bỏ lưu' : 'Lưu kinh nghiệm'}
          >
            <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} />
          </button>
          {isAuthorSelf && (
            <button
              type="button"
              onClick={() => deletePost(post.id)}
              className="p-1.5 rounded-full hover:bg-[var(--accent-red-soft)] text-[var(--text-tertiary)] hover:text-[var(--accent-red)]"
              title="Xóa bài viết"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Body Text */}
      <div className="text-[13.5px] leading-relaxed whitespace-pre-line wrap-anywhere text-[var(--text-primary)]">
        {post.content}
      </div>

      {/* Shareable Formula / Pro Tip Box */}
      {post.formulaTip && (
        <div className="apple-inset p-3.5 border border-[var(--accent-amber)]/30 flex items-start justify-between gap-3">
          <div className="min-w-0 flex items-start gap-2.5">
            <Lightbulb className="w-4 h-4 text-[var(--accent-amber)] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[var(--accent-amber)] uppercase tracking-wide">
                Công Thức Chia Sẻ
              </div>
              <p className="text-xs font-medium mt-0.5 wrap-anywhere">{post.formulaTip}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(post.formulaTip || '');
              setCopiedFormula(true);
              notify('Đã sao chép công thức!', 'success');
              setTimeout(() => setCopiedFormula(false), 1800);
            }}
            className="apple-btn-secondary px-2.5 py-1 text-[11px] flex items-center gap-1 shrink-0"
          >
            {copiedFormula ? <Check className="w-3 h-3 text-[var(--accent-green)]" /> : <Copy className="w-3 h-3" />}
            <span>{copiedFormula ? 'Đã chép' : 'Copy'}</span>
          </button>
        </div>
      )}

      {/* Uploaded Photo / Video */}
      {post.mediaUrl && (
        <div className="rounded-2xl overflow-hidden bg-black border border-[var(--border-hairline)]">
          {post.mediaType === 'video' ? (
            <>
              <div className="px-3.5 py-2 bg-slate-900/95 border-b border-white/10 flex items-center justify-between gap-2 text-white">
                <span className="text-[11px] font-semibold flex items-center gap-1.5 truncate">
                  <Video className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Video chia sẻ từ {post.authorName}</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxVideo({
                      url: post.mediaUrl!,
                      title: `Video của ${post.authorName}`,
                    })
                  }
                  className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[10.5px] font-semibold flex items-center gap-1 shrink-0"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Phóng to HD</span>
                </button>
              </div>
              <video
                src={post.mediaUrl}
                controls
                playsInline
                preload="metadata"
                className="max-h-[390px] w-full bg-black object-contain"
              />
            </>
          ) : (
            <img src={post.mediaUrl} alt="Media bài viết" className="max-h-[380px] w-full object-contain mx-auto" />
          )}
        </div>
      )}

      {/* Studio Project Embed Card */}
      {post.attachedProject && (
        <div className="apple-inset p-3.5 border border-[var(--accent-blue)]/25 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--accent-blue)] flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                Dự Án Lumina Studio Đính Kèm
              </div>
              <p className="text-xs font-bold mt-0.5 truncate">{post.attachedProject.title}</p>
              <div className="flex flex-wrap gap-1.5 mt-1 text-[10.5px] text-[var(--text-secondary)]">
                {post.attachedProject.targetFormat && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)]">
                    {post.attachedProject.targetFormat}
                  </span>
                )}
                {post.attachedProject.niche && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)]">
                    Ngách: {post.attachedProject.niche}
                  </span>
                )}
                {post.attachedProject.subtitlePreset && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)]">
                    Sub: {post.attachedProject.subtitlePreset}
                  </span>
                )}
                {typeof post.attachedProject.complianceScore === 'number' && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--accent-green-soft)] text-[var(--accent-green)] font-semibold">
                    YPP {post.attachedProject.complianceScore}/100
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleApplyAttachedProject}
              className="apple-btn-primary px-3.5 py-1.5 text-[11px] flex items-center gap-1.5 shrink-0"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Áp Vào Studio</span>
            </button>
          </div>

          {post.attachedProject.hookSample && (
            <p className="text-[11px] italic text-[var(--text-secondary)] bg-[var(--bg-surface)] px-3 py-2 rounded-xl">
              Hook mở đầu: “{post.attachedProject.hookSample}”
            </p>
          )}

          {(() => {
            const embedVideoUrl = post.attachedProject?.finalRenderUrl || post.attachedProject?.sourceUrlPath;
            if (!embedVideoUrl || embedVideoUrl === post.mediaUrl) return null;
            const isRendered = Boolean(post.attachedProject?.finalRenderUrl);
            return (
              <div className="rounded-xl overflow-hidden bg-black border border-white/10">
                <div className="px-3 py-1.5 bg-slate-900 text-white flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-semibold flex items-center gap-1.5 truncate">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                    <span>{isRendered ? 'Thành Phẩm Đã Dựng • Lumina Studio' : 'Video Nguồn Đính Kèm'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxVideo({
                        url: embedVideoUrl,
                        title: post.attachedProject?.title || 'Video Studio',
                      })
                    }
                    className="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[10px] font-semibold flex items-center gap-1 shrink-0"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>Phóng to HD</span>
                  </button>
                </div>
                <video
                  src={embedVideoUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full max-h-80 bg-black object-contain"
                />
              </div>
            );
          })()}
        </div>
      )}

      {/* Reaction Summary Strip */}
      {(totalReactions > 0 || post.comments.length > 0) && (
        <div className="flex items-center justify-between text-[11.5px] text-[var(--text-secondary)] pt-1">
          <div className="flex items-center gap-1.5">
            {activeEmojis.length > 0 && (
              <span className="inline-flex items-center -space-x-1">
                {activeEmojis.slice(0, 3).map((e) => (
                  <span
                    key={e.id}
                    className="w-5 h-5 rounded-full bg-[var(--bg-surface-muted)] border border-[var(--bg-surface)] flex items-center justify-center text-xs"
                  >
                    {e.emoji}
                  </span>
                ))}
              </span>
            )}
            {totalReactions > 0 && <span className="tabular-nums font-medium">{totalReactions}</span>}
          </div>

          <button
            type="button"
            onClick={() => setShowComments((v) => !v)}
            className="hover:underline tabular-nums"
          >
            {post.comments.length} bình luận
          </button>
        </div>
      )}

      {/* Facebook Action Bar */}
      <div className="pt-2 border-t border-[var(--border-hairline)] grid grid-cols-3 gap-1.5 relative">
        <div
          className="relative"
          onMouseEnter={() => setShowPicker(true)}
          onMouseLeave={() => setShowPicker(false)}
        >
          <AnimatePresence>
            {showPicker && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.9 }}
                transition={SPRING_SNAPPY}
                className="absolute bottom-full left-0 mb-2 z-20 apple-glass rounded-full px-2 py-1.5 shadow-[var(--shadow-float)] border border-[var(--border-strong)] flex items-center gap-1"
              >
                {REACTION_META.map((r) => (
                  <motion.button
                    key={r.id}
                    type="button"
                    whileHover={{ scale: 1.32, y: -3 }}
                    whileTap={{ scale: 0.92 }}
                    onClick={() => {
                      reactToPost(post.id, r.id);
                      setShowPicker(false);
                    }}
                    title={r.label}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-lg hover:bg-[var(--bg-surface-muted)]"
                  >
                    {r.emoji}
                  </motion.button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          <button
            type="button"
            onClick={() => reactToPost(post.id, myReaction || 'like')}
            className="w-full h-9 px-2 rounded-xl hover:bg-[var(--bg-surface-muted)] flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap"
            style={activeReactionMeta ? { color: activeReactionMeta.color } : undefined}
          >
            {activeReactionMeta ? (
              <>
                <span>{activeReactionMeta.emoji}</span>
                <span>{activeReactionMeta.label}</span>
              </>
            ) : (
              <>
                <ThumbsUp className="w-4 h-4 shrink-0" />
                <span>Thích</span>
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowComments(true)}
          className="h-9 px-2 rounded-xl hover:bg-[var(--bg-surface-muted)] flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>Bình luận</span>
        </button>

        {!isAuthorSelf && authorOnline ? (
          <button
            type="button"
            onClick={() => startCall(authorOnline, 'audio')}
            className="h-9 px-2 rounded-xl hover:bg-[var(--accent-green-soft)] flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--accent-green)] whitespace-nowrap"
          >
            <Phone className="w-4 h-4 shrink-0" />
            <span>Gọi trao đổi</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => bookmarkPost(post.id)}
            className="h-9 px-2 rounded-xl hover:bg-[var(--bg-surface-muted)] flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap"
          >
            <Bookmark className="w-4 h-4 shrink-0" />
            <span>{isBookmarked ? 'Đã lưu' : 'Lưu mẹo'}</span>
          </button>
        )}
      </div>

      {/* Expandable Comments Thread */}
      {showComments && (
        <div className="pt-2.5 border-t border-[var(--border-hairline)] space-y-3">
          {topComments.map((c) => {
            const cLikes = Array.isArray(c.likes) ? c.likes : [];
            const likedByMe = cLikes.includes(profile.userId);
            const replies = repliesMap.get(c.id) || [];

            return (
              <div key={c.id} className="space-y-2">
                <div className="flex items-start gap-2.5">
                  {c.authorAvatarUrl ? (
                    <img
                      src={c.authorAvatarUrl}
                      alt={c.authorName}
                      className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5"
                    />
                  ) : (
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center text-xs text-white shrink-0 mt-0.5"
                      style={{ backgroundColor: c.authorColor }}
                    >
                      {c.authorAvatar}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="apple-inset px-3 py-2 inline-block max-w-full">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold">{c.authorName}</span>
                        <span className="text-[10px] text-[var(--text-tertiary)]">{c.authorRole}</span>
                      </div>
                      <p className="text-xs leading-relaxed mt-0.5 wrap-anywhere">{c.content}</p>
                    </div>
                    <div className="flex items-center gap-3 px-2 mt-1 text-[10.5px] font-semibold text-[var(--text-secondary)]">
                      <button
                        type="button"
                        onClick={() => toggleCommentLike(post.id, c.id)}
                        className={likedByMe ? 'text-[var(--accent-blue)]' : 'hover:underline'}
                      >
                        Thích {cLikes.length > 0 ? `(${cLikes.length})` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplyTo(c)}
                        className="hover:underline"
                      >
                        Trả lời
                      </button>
                      <span className="font-normal text-[var(--text-tertiary)]">
                        {formatRelativeVi(c.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>

                {replies.length > 0 && (
                  <div className="pl-9 space-y-2">
                    {replies.map((rep) => (
                      <div key={rep.id} className="flex items-start gap-2">
                        <div
                          className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] text-white shrink-0 mt-0.5"
                          style={{ backgroundColor: rep.authorColor }}
                        >
                          {rep.authorAvatar}
                        </div>
                        <div className="apple-inset px-3 py-1.5 min-w-0">
                          <span className="text-[11px] font-bold">{rep.authorName}</span>
                          <p className="text-xs wrap-anywhere">{rep.content}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {/* Add Comment Input */}
          <div className="space-y-1.5">
            {replyTo && (
              <div className="text-[11px] text-[var(--text-secondary)] flex items-center justify-between px-2">
                <span>Đang trả lời <strong>{replyTo.authorName}</strong></span>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="text-[var(--accent-red)] hover:underline"
                >
                  Hủy
                </button>
              </div>
            )}
            <div className="flex items-center gap-2">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs text-white shrink-0"
                style={{ backgroundColor: profile.avatarColor }}
              >
                {profile.avatarEmoji}
              </div>
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendComment();
                  }
                }}
                placeholder="Viết bình luận chia sẻ kinh nghiệm..."
                className="apple-input flex-1 min-w-0 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={submittingComment || !commentText.trim()}
                onClick={handleSendComment}
                className="apple-btn-primary w-8 h-8 flex items-center justify-center shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HD Video Lightbox Portal */}
      {lightboxVideo &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setLightboxVideo(null)}
          >
            <div
              className="w-full max-w-4xl bg-slate-950 rounded-2xl border border-white/15 overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between text-white">
                <span className="text-xs font-bold truncate">{lightboxVideo.title}</span>
                <button
                  type="button"
                  onClick={() => setLightboxVideo(null)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <video
                src={lightboxVideo.url}
                controls
                autoPlay
                playsInline
                className="w-full max-h-[78vh] bg-black object-contain"
              />
            </div>
          </div>,
          document.body,
        )}
    </motion.article>
  );
}
