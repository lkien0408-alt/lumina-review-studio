import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  FileVideo,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Paperclip,
  Sparkles,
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

export function PostComposer() {
  const { profile, createPost } = useCommunity();
  const { projects, activeProject, compliance, notify } = useStudio();

  const [topic, setTopic] = useState<CommunityPostTopic>('showcase');
  const [content, setContent] = useState('');
  const [formulaTip, setFormulaTip] = useState('');
  const [showFormulaBox, setShowFormulaBox] = useState(false);
  const [showProjectPicker, setShowProjectPicker] = useState(false);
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
      setMediaType(res.mediaType === 'video' ? 'video' : 'image');
      notify('Đã tải ảnh/video đính kèm lên Server!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi tải file media', 'error');
    } finally {
      setUploading(false);
    }
  }

  function attachSpecificProject(proj: NonNullable<typeof activeProject>) {
    setAttachedProject({
      projectId: proj.id,
      title: proj.title,
      finalRenderUrl: proj.finalRenderUrl,
      sourceUrlPath: proj.sourceUrlPath,
      complianceScore: proj.id === activeProject?.id ? compliance?.score : proj.complianceScore,
      outputLanguage: proj.outputLanguage,
      niche: proj.niche,
      tone: proj.tone,
      targetFormat: proj.targetFormat,
      subtitlePreset: proj.proRender?.subtitlePreset,
      hookSample: proj.scenes?.[0]?.narration,
    });
    setShowProjectPicker(false);
    notify(`Đã đính kèm "${proj.title}" vào bài viết!`, 'success');
  }

  function handleAttachCurrentProject() {
    if (projects.length > 1) {
      setShowProjectPicker((v) => !v);
      return;
    }
    const target = activeProject || projects[0];
    if (!target) {
      notify('Bạn chưa có dự án Studio nào — hãy tạo ở tab Studio để chia sẻ video nhé!', 'error');
      return;
    }
    attachSpecificProject(target);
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
        res.usedAi ? 'AI Lumina đã soạn gợi ý bài chia sẻ cho bạn!' : 'Đã tạo mẫu bài chia sẻ chuẩn Studio!',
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
        {profile.avatarUrl ? (
          <img
            src={profile.avatarUrl}
            alt={profile.displayName}
            className="w-10 h-10 rounded-full object-cover shrink-0 shadow-sm"
          />
        ) : (
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center text-lg shrink-0 shadow-sm text-white select-none"
            style={{ backgroundColor: profile.avatarColor }}
          >
            {profile.avatarEmoji}
          </div>
        )}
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
                className="!min-h-[30px] !px-2.5 !py-1 !text-[11px]"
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

      {/* Attached Project Picker when multiple Studio projects exist */}
      {showProjectPicker && projects.length > 0 && (
        <div className="apple-inset p-3 space-y-2 border border-[var(--accent-blue)]/30">
          <div className="flex items-center justify-between text-[11px] font-bold text-[var(--accent-blue)]">
            <span>Chọn Video / Dự Án Studio để đính kèm cho mọi người xem:</span>
            <button
              type="button"
              onClick={() => setShowProjectPicker(false)}
              className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => attachSpecificProject(p)}
                className="p-2 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--accent-blue-soft)] border border-[var(--border-hairline)] text-left flex items-center justify-between gap-2"
              >
                <span className="text-xs font-semibold truncate">{p.title}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                    p.finalRenderUrl
                      ? 'bg-[var(--accent-green-soft)] text-[var(--accent-green)]'
                      : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                  }`}
                >
                  {p.finalRenderUrl ? 'Đã Xuất MP4' : 'Clip Gốc'}
                </span>
              </button>
            ))}
          </div>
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
      <div className="pt-2.5 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 min-w-0">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="apple-btn-secondary h-8 px-2.5 text-[11.5px] flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5 text-[var(--accent-green)] shrink-0" />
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
            className="apple-btn-secondary h-8 px-2.5 text-[11.5px] flex items-center justify-center gap-1.5 whitespace-nowrap"
            title="Gắn dự án Studio đang mở để mọi người học hỏi & áp cấu hình"
          >
            <Paperclip className="w-3.5 h-3.5 text-[var(--accent-blue)] shrink-0" />
            <span>Kèm Dự Án</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFormulaBox((v) => !v)}
            className="apple-btn-secondary h-8 px-2.5 text-[11.5px] flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Lightbulb className="w-3.5 h-3.5 text-[var(--accent-amber)] shrink-0" />
            <span>Công thức</span>
          </button>

          <button
            type="button"
            disabled={draftingAi}
            onClick={handleAiDraft}
            className="apple-btn-secondary h-8 px-2.5 text-[11.5px] flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            {draftingAi ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#5856D6] shrink-0" />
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
          className="apple-btn-primary w-full sm:w-auto px-5 h-9 text-xs shrink-0 whitespace-nowrap flex items-center justify-center"
        >
          {submitting ? 'Đang đăng...' : 'Đăng Bài'}
        </motion.button>
      </div>
    </div>
  );
}
