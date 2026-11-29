import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Clapperboard,
  Download,
  FileText,
  Sparkles,
  Loader2,
  CheckCircle2,
  ArrowRight,
  Layers,
  ChevronDown,
  Cpu,
  SmilePlus,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../lib/api';
import { useStudio } from '../context/StudioContext';
import { SPRING_SNAPPY } from './MotionPrimitives';
import {
  SUBTITLE_PRESETS,
  type MemeAsset,
  type Project,
  type ProRenderConfig,
} from '../types';

export function RenderStep() {
  const {
    activeProject: project,
    compliance,
    busy,
    activeRenderStatus,
    updateProjectState,
    autoFixActiveCompliance,
    startRenderForActive,
    setActiveView,
    notify,
  } = useStudio();

  if (!project) return null;

  const [showProRender, setShowProRender] = useState(false);
  const [encoders, setEncoders] = useState<
    Array<{ id: string; label: string; available: boolean }>
  >([]);
  const [memes, setMemes] = useState<MemeAsset[]>([]);

  useEffect(() => {
    api.getEncoders().then((r) => setEncoders(r.encoders)).catch(() => {});
    api.listMemes(project.outputLanguage).then((r) => setMemes(r.memes)).catch(() => {});
  }, [project.outputLanguage]);

  const isRendering = activeRenderStatus?.status === 'rendering';
  const renderProgress = activeRenderStatus?.progress ?? (project.finalRenderUrl ? 100 : 0);
  const renderMessage =
    activeRenderStatus?.message ||
    (project.finalRenderUrl ? 'Video hoàn thiện đã sẵn sàng' : 'Sẵn sàng xuất video');

  async function patchVisual(patch: Partial<Project['visualConfig']>) {
    if (!project) return;
    const res = await api.patchProject(project.id, {
      visualConfig: { ...project.visualConfig, ...patch },
    });
    updateProjectState(res.project, res.compliance);
  }

  async function patchProRender(patch: Partial<ProRenderConfig>) {
    if (!project) return;
    const res = await api.patchProject(project.id, {
      proRender: { ...project.proRender, ...patch },
    });
    updateProjectState(res.project, res.compliance);
  }

  async function handleUploadMeme(file: File | undefined) {
    if (!file) return;
    try {
      const res = await api.uploadMeme(file);
      setMemes((prev) => [res.meme, ...prev]);
      notify(`Đã thêm sticker meme "${res.meme.label}"! Gán ở Bước 2 cho từng cảnh.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi tải sticker meme', 'error');
    }
  }

  const vc = project.visualConfig;
  const pr = project.proRender;
  const isVertical = vc.aspectRatio === '9:16';
  const activeSubPreset =
    SUBTITLE_PRESETS.find((s) => s.id === pr.subtitlePreset) || SUBTITLE_PRESETS[0];

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Visual Transformation, Subtitle Styles & Meme Library */}
      <div className="apple-card p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex-1 min-w-[240px]">
            <h2 className="text-xl font-bold tracking-tight">
              4. Dựng Hình Ảnh, Phụ Đề & Thư Viện Meme
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Chọn 4 phong cách phụ đề viral, quản lý sticker Meme và tùy biến thông số render GPU. Tiến trình xuất video vẫn tiếp tục chạy ngay cả khi bạn chuyển tab.
            </p>
          </div>
          {compliance && compliance.score < 85 && (
            <button
              type="button"
              disabled={busy.fixingYpp}
              onClick={autoFixActiveCompliance}
              className="apple-btn-secondary px-4 h-9 text-xs flex items-center gap-1.5 text-[var(--accent-blue)] shrink-0 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Tối ưu YPP 1 chạm
            </button>
          )}
        </div>

        {/* 4 Subtitle Style Cards */}
        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
            Phong cách phụ đề nổi bật (Subtitle Style)
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-stretch">
            {SUBTITLE_PRESETS.map((sub) => {
              const active = pr.subtitlePreset === sub.id;
              return (
                <motion.button
                  key={sub.id}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => patchProRender({ subtitlePreset: sub.id })}
                  className={`relative p-3 rounded-2xl text-left border transition-colors h-full flex flex-col justify-start ${
                    active
                      ? 'border-transparent bg-[var(--accent-blue-soft)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="renderSubtitleRing"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-2xl border-2 border-[var(--accent-blue)] pointer-events-none"
                    />
                  )}
                  <div className="h-9 rounded-xl bg-zinc-900 flex items-center justify-center px-2 mb-2 shrink-0">
                    <span className={`text-[10.5px] px-2 py-0.5 ${sub.previewClass}`}>
                      Đỉnh thực sự!
                    </span>
                  </div>
                  <div className="text-xs font-semibold">{sub.label}</div>
                  <div className="text-[10.5px] text-[var(--text-secondary)] mt-0.5 leading-snug line-clamp-2 min-h-[28px]">
                    {sub.desc}
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Controls */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                {
                  key: 'editorialFrame' as const,
                  label: 'Khung Apple Editorial nền mờ',
                  desc: 'Bố cục sang trọng khác bản gốc',
                },
                {
                  key: 'burnSubtitles' as const,
                  label: 'Đốt phụ đề đồng bộ giọng đọc',
                  desc: 'Sắc nét trên Shorts & TikTok',
                },
                {
                  key: 'showTopPill' as const,
                  label: 'Nhãn thương hiệu kênh',
                  desc: 'Khẳng định kênh review chính chủ',
                },
                {
                  key: 'showSceneHeadline' as const,
                  label: 'Thẻ tiêu đề từng phân cảnh',
                  desc: 'Giữ nhịp chú ý của người xem',
                },
                {
                  key: 'subtleMirror' as const,
                  label: 'Lật nhẹ khung hình (Mirror)',
                  desc: 'Tùy chọn hỗ trợ chống trùng khớp',
                },
              ].map((opt, idx) => (
                <label
                  key={opt.key}
                  className={`apple-inset p-3 h-full flex items-start gap-3 cursor-pointer ${
                    idx === 4 ? 'sm:col-span-2' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(vc[opt.key])}
                    onChange={(e) => patchVisual({ [opt.key]: e.target.checked })}
                    className="mt-0.5 accent-[var(--accent-blue)]"
                  />
                  <div>
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Tên kênh / Watermark
                </label>
                <input
                  type="text"
                  value={vc.channelName}
                  onChange={(e) => patchVisual({ channelName: e.target.value })}
                  className="apple-input w-full px-3.5 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Nhãn chuyên mục
                </label>
                <input
                  type="text"
                  value={vc.reviewBadge}
                  onChange={(e) => patchVisual({ reviewBadge: e.target.value })}
                  className="apple-input w-full px-3.5 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-[var(--text-secondary)]">Cỡ chữ phụ đề</span>
                  <span className="tabular-nums font-semibold">
                    {Math.round((vc.subtitleScale || 1) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0.75"
                  max="1.35"
                  step="0.05"
                  value={vc.subtitleScale || 1}
                  onChange={(e) => patchVisual({ subtitleScale: Number(e.target.value) })}
                  className="apple-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-[var(--text-secondary)]">Vị trí phụ đề (Dọc)</span>
                  <span className="tabular-nums font-semibold">{pr.subtitleMarginOffset}px</span>
                </div>
                <input
                  type="range"
                  min="-80"
                  max="160"
                  step="10"
                  value={pr.subtitleMarginOffset}
                  onChange={(e) => patchProRender({ subtitleMarginOffset: Number(e.target.value) })}
                  className="apple-slider w-full"
                />
              </div>
            </div>
          </div>

          {/* Interactive Live Layout Mockup */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="text-[11px] font-semibold text-[var(--text-secondary)] mb-2 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" />
              Mô phỏng khung hình ({vc.aspectRatio} • {activeSubPreset.label})
            </div>
            <div
              className={`relative rounded-3xl overflow-hidden bg-gradient-to-br from-slate-800 via-zinc-900 to-black border border-[var(--border-strong)] shadow-lg flex items-center justify-center ${
                isVertical ? 'w-48 h-80' : 'w-full aspect-video max-w-xs'
              }`}
            >
              {vc.editorialFrame && (
                <div className="absolute inset-0 bg-gradient-to-tr from-blue-900/35 via-purple-900/25 to-slate-900/50 backdrop-blur-xl" />
              )}

              {vc.showTopPill && (
                <div className="absolute top-2.5 left-1/2 -translate-x-1/2 max-w-[90%] truncate px-2.5 py-0.5 rounded-full bg-black/65 border border-white/15 text-[9px] text-white font-semibold whitespace-nowrap z-10">
                  {vc.channelName || 'Lumina Review'} • {vc.reviewBadge || 'Đánh Giá'}
                </div>
              )}

              {vc.showSceneHeadline && (
                <div className="absolute top-9 left-1/2 -translate-x-1/2 max-w-[88%] truncate px-2.5 py-0.5 rounded-xl bg-black/75 text-[10px] text-white font-bold whitespace-nowrap z-10">
                  {project.scenes[0]?.overlayHeadline || 'Điểm ăn tiền nhất'}
                </div>
              )}

              <div
                className={`relative rounded-2xl bg-gradient-to-tr from-zinc-700 to-zinc-600 border border-white/15 flex items-center justify-center text-white/75 text-[10px] font-medium ${
                  vc.editorialFrame
                    ? isVertical
                      ? 'w-[84%] h-[52%] mt-4'
                      : 'w-[84%] h-[58%] mt-4'
                    : 'w-full h-full rounded-none'
                }`}
              >
                Khung Video ({vc.subtleMirror ? 'Mirror' : 'Gốc'})
                {project.scenes.some((s) => s.memeText) && (
                  <div
                    className={`absolute right-2 px-2 py-0.5 rounded-lg bg-black/85 border border-amber-400/50 text-[#FFD60A] text-[9px] font-extrabold shadow-md animate-bounce z-20 ${
                      vc.editorialFrame ? 'top-2' : 'bottom-12'
                    }`}
                  >
                    {project.scenes.find((s) => s.memeText)?.memeText}
                  </div>
                )}
              </div>

              {vc.burnSubtitles && (
                <div className="absolute bottom-4 left-3 right-3 text-center">
                  <span
                    className={`inline-block px-2.5 py-1 text-[10px] leading-tight ${activeSubPreset.previewClass}`}
                  >
                    Chi tiết này ăn tiền thực sự luôn!
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Custom Meme Sticker Library */}
        <div className="apple-inset p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <SmilePlus className="w-4 h-4 text-[var(--accent-amber)]" />
              Thư Viện Sticker Meme PNG / WebP ({memes.length})
            </div>
            <label className="apple-btn-secondary px-3.5 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Tải Sticker Meme
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleUploadMeme(e.target.files?.[0])}
              />
            </label>
          </div>
          {memes.length === 0 ? (
            <p className="text-[11px] text-[var(--text-secondary)]">
              Chưa có sticker ảnh tùy chỉnh — bạn có thể tải ảnh PNG tách nền lên đây rồi gán vào từng cảnh ở Bước 2.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {memes.map((m) => (
                <div
                  key={m.id}
                  className="p-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center gap-2"
                >
                  <img src={m.url} alt={m.label} className="w-9 h-9 object-contain rounded-lg" />
                  <span className="text-xs font-medium max-w-[110px] truncate">{m.label}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteMeme(m.id);
                      setMemes((prev) => prev.filter((x) => x.id !== m.id));
                    }}
                    className="p-1 text-[var(--text-tertiary)] hover:text-[var(--accent-red)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Collapsible Pro Render & Hardware Settings */}
        <div className="border border-[var(--border-hairline)] rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowProRender((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold bg-[var(--bg-surface-muted)]"
          >
            <span className="flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
              Cấu Hình Render Chuyên Sâu (GPU/CPU Encoder, FPS, Chỉnh Màu, CRF)
            </span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${showProRender ? 'rotate-180' : ''}`}
            />
          </button>
          {showProRender && (
            <div className="p-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Encoder Tăng Tốc Phần Cứng
                  </label>
                  <select
                    value={pr.encoder}
                    onChange={(e) =>
                      patchProRender({ encoder: e.target.value as ProRenderConfig['encoder'] })
                    }
                    className="apple-input w-full px-2.5 py-2 text-xs"
                  >
                    <option value="auto">Tự động chọn GPU tốt nhất</option>
                    {encoders.map((enc) => (
                      <option key={enc.id} value={enc.id} disabled={!enc.available}>
                        {enc.label} {enc.available ? '✓' : '(Không có)'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Tốc độ nén x264
                  </label>
                  <select
                    value={pr.preset}
                    onChange={(e) =>
                      patchProRender({ preset: e.target.value as ProRenderConfig['preset'] })
                    }
                    className="apple-input w-full px-2.5 py-2 text-xs"
                  >
                    <option value="ultrafast">Siêu tốc (ultrafast)</option>
                    <option value="veryfast">Nhanh tối ưu (veryfast)</option>
                    <option value="fast">Cân bằng (fast)</option>
                    <option value="medium">Chất lượng cao (medium)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Tốc độ khung hình (FPS)
                  </label>
                  <select
                    value={pr.fps}
                    onChange={(e) =>
                      patchProRender({ fps: Number(e.target.value) as 24 | 30 | 60 })
                    }
                    className="apple-input w-full px-2.5 py-2 text-xs"
                  >
                    <option value={24}>24 FPS (Điện ảnh)</option>
                    <option value={30}>30 FPS (Chuẩn Shorts/TikTok)</option>
                    <option value={60}>60 FPS (Siêu mượt)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Chất lượng CRF ({pr.crf})
                  </label>
                  <input
                    type="range"
                    min="16"
                    max="26"
                    step="1"
                    value={pr.crf}
                    onChange={(e) => patchProRender({ crf: Number(e.target.value) })}
                    className="apple-slider w-full mt-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
                <div>
                  <div className="flex justify-between mb-1">
                    <span>Tương phản</span>
                    <span className="tabular-nums font-semibold">{pr.contrast.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.9"
                    max="1.25"
                    step="0.02"
                    value={pr.contrast}
                    onChange={(e) => patchProRender({ contrast: Number(e.target.value) })}
                    className="apple-slider w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span>Độ rực màu</span>
                    <span className="tabular-nums font-semibold">{pr.saturation.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.85"
                    max="1.35"
                    step="0.02"
                    value={pr.saturation}
                    onChange={(e) => patchProRender({ saturation: Number(e.target.value) })}
                    className="apple-slider w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span>Cắt đoạn tối đa</span>
                    <span className="tabular-nums font-semibold">{pr.clipCapSec}s</span>
                  </div>
                  <input
                    type="range"
                    min="3"
                    max="6"
                    step="0.5"
                    value={pr.clipCapSec}
                    onChange={(e) => patchProRender({ clipCapSec: Number(e.target.value) })}
                    className="apple-slider w-full"
                  />
                </div>
                <label className="flex items-center gap-2 cursor-pointer pt-3 sm:pt-0">
                  <input
                    type="checkbox"
                    checked={pr.vignette}
                    onChange={(e) => patchProRender({ vignette: e.target.checked })}
                    className="accent-[var(--accent-blue)]"
                  />
                  Tối viền điện ảnh (Vignette)
                </label>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Render Action & Persistent Progress */}
      <div className="apple-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold tracking-tight">Xuất Video MP4 Hoàn Chỉnh</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              H.264 1080p ({pr.fps}fps) • AAC 48kHz • Loudnorm {project.proAudio.loudnormTarget} LUFS
            </p>
          </div>
          <button
            type="button"
            onClick={startRenderForActive}
            disabled={isRendering || !project.fullVoiceoverUrl}
            className="apple-btn-primary px-6 py-3 text-sm flex items-center gap-2 min-h-[44px]"
          >
            {isRendering ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang xuất video ({renderProgress}%)...
              </>
            ) : (
              <>
                <Clapperboard className="w-4 h-4" />
                {project.finalRenderUrl ? 'Xuất Lại Video Mới' : 'Xuất Video Chuẩn Kiếm Tiền'}
              </>
            )}
          </button>
        </div>

        {!project.fullVoiceoverUrl && (
          <p className="text-xs text-[var(--accent-amber)]">
            * Vui lòng hoàn thành Bước 3 (Tạo Giọng Đọc Toàn Bộ) trước khi xuất video.
          </p>
        )}

        {isRendering && (
          <div className="space-y-2">
            <div className="w-full h-2.5 rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#0071E3] to-[#30D158] transition-all duration-300 rounded-full"
                style={{ width: `${renderProgress}%` }}
              />
            </div>
            <p className="text-xs text-[var(--text-secondary)]">{renderMessage}</p>
          </div>
        )}

        {project.finalRenderUrl && (
          <div className="apple-inset p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-green)]">
                <CheckCircle2 className="w-4 h-4" />
                Video hoàn thiện đã sẵn sàng!
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={project.finalRenderUrl}
                  download={`${project.title}.mp4`}
                  className="apple-btn-secondary px-4 py-2 text-xs flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tải MP4
                </a>
                {project.srtUrl && (
                  <a
                    href={project.srtUrl}
                    download="captions.srt"
                    className="apple-btn-secondary px-4 py-2 text-xs flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Tải Phụ Đề .SRT
                  </a>
                )}
              </div>
            </div>

            <div
              className={`rounded-2xl overflow-hidden bg-black flex items-center justify-center border border-[var(--border-hairline)] mx-auto ${
                isVertical ? 'aspect-[9/16] max-h-[440px]' : 'aspect-video w-full max-w-xl'
              }`}
            >
              <video
                key={project.finalRenderUrl}
                src={`${project.finalRenderUrl}#t=0.5`}
                preload="metadata"
                controls
                playsInline
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setActiveView('publish')}
          className="apple-btn-primary px-6 py-3 text-sm flex items-center gap-2 min-h-[44px]"
        >
          Sang Bước 5: SEO Viral & Tự Động Đăng
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
