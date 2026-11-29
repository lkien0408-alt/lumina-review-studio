import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  FileVideo,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Paperclip,
  Radio,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { communityApi } from '../../lib/communityApi';
import { useCommunity } from '../../context/CommunityContext';
import { useStudio } from '../../context/StudioContext';
import {
  COMMUNITY_TOPICS,
  type AttachedProjectCard,
  type CommunityPostTopic,
} from '../../types';
import { LiquidOptionChip, SPRING_SNAPPY } from '../MotionPrimitives';

export function PostComposer({
  onOpenGroupCreator,
}: {
  onOpenGroupCreator: () => void;
}) {
  const { profile, createPost, setLiveLauncherOpen } = useCommunity();
  const { activeProject, compliance, notify } = useStudio();

  const [topic, setTopic] = useState<CommunityPostTopic>('showcase');
  const [content, setContent] = useState('');
  const [formulaTip, setFormulaTip] = useState('');
  const [showFormulaBox, setShowFormulaBox] = useState(false);
  const [mediaUrl, setMediaUrl] = useState<string | undefined>();
  const [mediaType, setMediaType] = useState<'image' | 'video' | undefined>();
  const [attachedProject, setAttachedProject] = useState<AttachedProjectCard | undefined>();
  const [uploading, setUploading] = useState(false);
  const [draftingAi, setDraftingAi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const postTopics = COMMUNITY_TOPICS.filter((t) => t.id !== 'all') as Array<{
    id: CommunityPostTopic;
    shortLabel: string;
    emoji: string;
  }>;

  async function handleFileUpload(file: File) {
    setUploading(true);
    try {
      const res = await communityApi.uploadMedia(file);
      setMediaUrl(res.url);
      setMediaType(res.mediaType);
      notify('Đã tải ảnh/video đính kèm lên Server!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi tải file media', 'error');
    } finally {
      setUploading(false);
    }
  }

  function handleAttachCurrentProject() {
    if (!activeProject) {
      notify('Bạn chưa mở dự án nào trong Studio để đính kèm.', 'error');
      return;
    }
    setAttachedProject({
      projectId: activeProject.id,
      title: activeProject.title,
      finalRenderUrl: activeProject.finalRenderUrl,
      sourceUrlPath: activeProject.sourceUrlPath,
      complianceScore: compliance?.score,
      outputLanguage: activeProject.outputLanguage,
      niche: activeProject.niche,
      tone: activeProject.tone,
      targetFormat: activeProject.targetFormat,
      subtitlePreset: activeProject.proRender?.subtitlePreset,
      hookSample: activeProject.scenes?.[0]?.narration,
    });
    notify(`Đã đính kèm "${activeProject.title}" vào bài viết!`, 'success');
  }

  async function handleAiDraft() {
    setDraftingAi(true);
    try {
      const res = await communityApi.generateAiDraft({
        topic,
        projectTitle: attachedProject?.title || activeProject?.title,
        niche: attachedProject?.niche || activeProject?.niche,
        complianceScore: attachedProject?.complianceScore ?? compliance?.score,
        subtitlePreset: attachedProject?.subtitlePreset || activeProject?.proRender?.subtitlePreset,
      });
      setContent(res.content);
      setFormulaTip(res.formulaTip);
      setShowFormulaBox(true);
      notify(
        res.usedAi ? 'Gemini AI đã soạn gợi ý bài chia sẻ cho bạn!' : 'Đã tạo mẫu bài chia sẻ chuẩn Studio!',
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không tạo được gợi ý AI', 'error');
    } finally {
      setDraftingAi(false);
    }
  }

  async function handleSubmit() {
    if (!content.trim()) {
      notify('Vui lòng nhập nội dung chia sẻ hoặc câu hỏi trước khi đăng.', 'error');
      return;
    }
    setSubmitting(true);
    const created = await createPost({
      topic,
      content: content.trim(),
      formulaTip: formulaTip.trim() || undefined,
      mediaUrl,
      mediaType,
      attachedProject,
    });
    setSubmitting(false);
    if (created) {
      setContent('');
      setFormulaTip('');
      setShowFormulaBox(false);
      setMediaUrl(undefined);
      setMediaType(undefined);
      setAttachedProject(undefined);
    }
  }

  return (
    <div className="apple-card p-4 sm:p-5 space-y-3.5">
      {/* Facebook-style Composer Header */}
      <div className="flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-full flex items-center justify-center text-lg shrink-0 shadow-sm text-white select-none"
          style={{ backgroundColor: profile.avatarColor }}
        >
          {profile.avatarEmoji}
        </div>
        <div className="flex-1 min-w-0 space-y-2.5">
          <textarea
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={`${profile.displayName} ơi, bạn vừa khám phá mẹo YPP, hook viral hay thành quả Studio nào muốn chia sẻ cùng mọi người?`}
            className="apple-input w-full px-3.5 py-2.5 text-sm resize-none leading-relaxed"
          />

          {/* Topic Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {postTopics.map((t) => (
              <LiquidOptionChip
                key={t.id}
                active={topic === t.id}
                onClick={() => setTopic(t.id)}
                className="!px-2.5 !py-1 !text-[11px]"
              >
                <span>{t.emoji}</span>
                <span>{t.shortLabel}</span>
              </LiquidOptionChip>
            ))}
          </div>
        </div>
      </div>

      {/* Optional Formula Tip Input */}
      {showFormulaBox && (
        <div className="apple-inset p-3 space-y-1.5 border border-[var(--accent-amber)]/30">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--accent-amber)]">
            <span className="flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5" />
              Mẹo / Công thức đính kèm (người khác có thể copy nhanh)
            </span>
            <button
              type="button"
              onClick={() => {
                setShowFormulaBox(false);
                setFormulaTip('');
              }}
              className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            type="text"
            value={formulaTip}
            onChange={(e) => setFormulaTip(e.target.value)}
            placeholder="VD: Hook 2.5s + Cap 5.2s/cảnh + Sub Viral Bold + BGM -14 LUFS..."
            className="apple-input w-full px-3 py-2 text-xs"
          />
        </div>
      )}

      {/* Attached Project Preview */}
      {attachedProject && (
        <div className="apple-inset p-3 flex items-center justify-between gap-3 border border-[var(--accent-blue)]/30">
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] flex items-center justify-center shrink-0">
              <FileVideo className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{attachedProject.title}</p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {attachedProject.targetFormat || '9:16'} • {attachedProject.niche || 'review'}
                {typeof attachedProject.complianceScore === 'number'
                  ? ` • YPP ${attachedProject.complianceScore}/100`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAttachedProject(undefined)}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-surface)] text-[var(--text-tertiary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Uploaded Image/Video Preview */}
      {mediaUrl && (
        <div className="relative rounded-2xl overflow-hidden bg-black/90 max-h-60 flex items-center justify-center">
          {mediaType === 'video' ? (
            <video src={mediaUrl} controls className="max-h-60 w-full object-contain" />
          ) : (
            <img src={mediaUrl} alt="Ảnh đính kèm" className="max-h-60 w-full object-contain" />
          )}
          <button
            type="button"
            onClick={() => {
              setMediaUrl(undefined);
              setMediaType(undefined);
            }}
            className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Facebook Action Strip */}
      <div className="pt-2.5 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLiveLauncherOpen(true)}
            className="apple-btn-secondary px-2.5 py-1.5 text-[11.5px] flex items-center gap-1.5 text-[#EF4444] font-semibold"
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Phát Live</span>
          </button>

          <button
            type="button"
            onClick={onOpenGroupCreator}
            className="apple-btn-secondary px-2.5 py-1.5 text-[11.5px] flex items-center gap-1.5 text-[var(--accent-blue)] font-semibold"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Mở Phòng Call</span>
          </button>

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="apple-btn-secondary px-2.5 py-1.5 text-[11.5px] flex items-center gap-1.5"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5 text-[var(--accent-green)]" />
            )}
            <span>Ảnh / Clip</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) handleFileUpload(f);
            }}
          />

          <button
            type="button"
            onClick={handleAttachCurrentProject}
            className="apple-btn-secondary px-2.5 py-1.5 text-[11.5px] flex items-center gap-1.5"
            title="Gắn dự án Studio đang mở để mọi người học hỏi & áp cấu hình"
          >
            <Paperclip className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
            <span>Kèm Dự Án</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFormulaBox((v) => !v)}
            className="apple-btn-secondary px-2.5 py-1.5 text-[11.5px] flex items-center gap-1.5"
          >
            <Lightbulb className="w-3.5 h-3.5 text-[var(--accent-amber)]" />
            <span>Công thức</span>
          </button>

          <button
            type="button"
            disabled={draftingAi}
            onClick={handleAiDraft}
            className="apple-btn-secondary px-2.5 py-1.5 text-[11.5px] flex items-center gap-1.5"
          >
            {draftingAi ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#5856D6]" />
            )}
            <span>AI Gợi ý</span>
          </button>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          transition={SPRING_SNAPPY}
          disabled={submitting || !content.trim()}
          onClick={handleSubmit}
          className="apple-btn-primary px-5 py-2 text-xs shrink-0"
        >
          {submitting ? 'Đang đăng...' : 'Đăng Bài'}
        </motion.button>
      </div>
    </div>
  );
}
