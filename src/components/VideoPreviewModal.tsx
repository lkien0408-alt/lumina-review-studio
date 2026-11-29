import { useState } from 'react';
import { X, ExternalLink, Download, Zap, Loader2, Film } from 'lucide-react';
import { formatSec, formatViews } from '../lib/api';
import { useStudio } from '../context/StudioContext';
import { ModalShell } from './ModalShell';

function getEmbedSrc(url: string): { type: 'iframe' | 'video' | 'external'; src: string } {
  const u = (url || '').trim();
  if (!u) return { type: 'external', src: '' };
  if (u.startsWith('/media/') || /\.(mp4|mov|webm|mkv)(\?|$)/i.test(u)) {
    return { type: 'video', src: u };
  }

  // YouTube embed
  const ytMatch =
    u.match(/[?&]v=([a-zA-Z0-9_-]{6,})/) ||
    u.match(/youtu\.be\/([a-zA-Z0-9_-]{6,})/) ||
    u.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{6,})/);
  if (ytMatch?.[1]) {
    return {
      type: 'iframe',
      src: `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1&rel=0`,
    };
  }

  // Bilibili embed
  const biliMatch = u.match(/bilibili\.com\/video\/(BV[a-zA-Z0-9]+)/i);
  if (biliMatch?.[1]) {
    return {
      type: 'iframe',
      src: `https://player.bilibili.com/player.html?bvid=${biliMatch[1]}&high_quality=1&autoplay=0`,
    };
  }

  return { type: 'external', src: u };
}

export function VideoPreviewModal() {
  const { previewModal, setPreviewModal } = useStudio();
  const [actionBusy, setActionBusy] = useState<'import' | 'express' | null>(null);

  const media = previewModal ? getEmbedSrc(previewModal.url) : null;

  return (
    <ModalShell open={Boolean(previewModal)} onClose={() => setPreviewModal(null)}>
      {previewModal && media && (
        <>
          <div className="shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-hairline)]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]">
                  {previewModal.region ? `${previewModal.region} • ` : ''}
                  {previewModal.platform.toUpperCase()}
                </span>
                {previewModal.duration ? (
                  <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {formatSec(previewModal.duration)}
                  </span>
                ) : null}
                {previewModal.viewCount ? (
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    • {formatViews(previewModal.viewCount)}
                  </span>
                ) : null}
              </div>
              <h3 className="text-sm sm:text-base font-bold leading-snug line-clamp-2">
                {previewModal.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setPreviewModal(null)}
              className="w-8 h-8 rounded-full bg-[var(--bg-surface-muted)] flex items-center justify-center shrink-0 hover:opacity-80"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 min-h-0 bg-black w-full flex items-center justify-center overflow-hidden">
            {media.type === 'video' ? (
              <video
                key={media.src}
                src={media.src}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            ) : media.type === 'iframe' ? (
              <iframe
                src={media.src}
                title={previewModal.title}
                className="w-full h-full border-0"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            ) : (
              <div className="text-center p-8 text-white/80 space-y-3">
                <Film className="w-10 h-10 mx-auto opacity-60" />
                <p className="text-xs max-w-md mx-auto">
                  Nền tảng này không cho nhúng trình phát trực tiếp. Bạn có thể bấm nút bên dưới để
                  hệ thống tải video nguồn và phát trực tiếp trong Studio.
                </p>
                <a
                  href={previewModal.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Mở trên trang gốc
                </a>
              </div>
            )}
          </div>

          <div className="shrink-0 px-5 py-4 bg-[var(--bg-surface-muted)] border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
            <a
              href={previewModal.url}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-blue)] flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Mở link gốc
            </a>

            <div className="flex flex-wrap items-center gap-2">
              {previewModal.onImport && (
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={async () => {
                    setActionBusy('import');
                    try {
                      await previewModal.onImport?.();
                      setPreviewModal(null);
                    } finally {
                      setActionBusy(null);
                    }
                  }}
                  className="apple-btn-secondary px-4 py-2 text-xs flex items-center gap-1.5"
                >
                  {actionBusy === 'import' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  Lấy Video Về Studio
                </button>
              )}

              {previewModal.onImportAndRun && (
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={async () => {
                    setActionBusy('express');
                    try {
                      await previewModal.onImportAndRun?.();
                      setPreviewModal(null);
                    } finally {
                      setActionBusy(null);
                    }
                  }}
                  className="apple-btn-primary px-5 py-2 text-xs flex items-center gap-1.5"
                >
                  {actionBusy === 'express' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Zap className="w-3.5 h-3.5" />
                  )}
                  Tạo Review 1 Chạm
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </ModalShell>
  );
}
