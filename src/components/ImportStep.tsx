import { useMemo, useRef, useState } from 'react';
import {
  Link2,
  UploadCloud,
  Sparkles,
  FileKey2,
  Trash2,
  Play,
  Loader2,
  Globe,
  Flame,
  Eye,
  ArrowRight,
} from 'lucide-react';
import { formatBytes, formatSec } from '../lib/api';
import { useStudio } from '../context/StudioContext';
import { AnimatedSegmentedControl } from './MotionPrimitives';
import type { AspectRatio } from '../types';

function detectPlatformLabel(url: string): string {
  const low = url.toLowerCase();
  if (low.includes('douyin') || low.includes('iesdouyin')) return '🇨🇳 Douyin';
  if (low.includes('bilibili') || low.includes('b23.tv')) return '🇨🇳 Bilibili';
  if (low.includes('xiaohongshu') || low.includes('xhslink')) return '🇨🇳 Xiaohongshu';
  if (low.includes('ixigua')) return '🇨🇳 Ixigua';
  if (low.includes('tiktok')) return '🌍 TikTok';
  if (low.includes('youtube') || low.includes('youtu.be')) return '🌍 YouTube';
  if (low.includes('instagram')) return '🌍 Instagram';
  if (low.includes('facebook') || low.includes('fb.watch')) return '🌍 Facebook';
  if (low.includes('x.com') || low.includes('twitter')) return '🇺🇸 X / Twitter';
  if (low.includes('nicovideo')) return '🇯🇵 Niconico';
  if (low.includes('naver')) return '🇰🇷 Naver';
  if (low.match(/\.(mp4|mov|webm|mkv)(\?|$)/)) return 'Direct MP4';
  return 'URL Video';
}

export function ImportStep() {
  const {
    projects,
    activeProject,
    busy,
    importFromUrl,
    uploadLocalVideo,
    createSampleClip,
    selectProject,
    deleteProjectById,
    setActiveView,
  } = useStudio();

  const [url, setUrl] = useState('');
  const [cookiesFile, setCookiesFile] = useState<File | null>(null);
  const [showCookies, setShowCookies] = useState(false);
  const [sampleFormat, setSampleFormat] = useState<AspectRatio>('9:16');
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const platformBadge = useMemo(() => (url.trim() ? detectPlatformLabel(url) : null), [url]);

  async function handleImportUrl(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;
    const imported = await importFromUrl(url.trim(), cookiesFile);
    if (imported) {
      setUrl('');
    } else {
      setShowCookies(true);
    }
  }

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Hero Import Card */}
      <div className="apple-card p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl flex-1 min-w-[240px]">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] text-xs font-semibold mb-3">
              <Globe className="w-3.5 h-3.5" />
              Trung Quốc • Mỹ • Nhật • Hàn • Việt Nam • Châu Âu
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              1. Nhập & Xem Trước Video Nguồn
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-2 leading-relaxed">
              Dán đường dẫn từ Douyin, Bilibili, Xiaohongshu, TikTok, YouTube, Reels, X... hoặc tải file MP4. Video lấy về sẽ hiển thị trình phát xem trước ngay bên dưới.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveView('autopilot')}
            className="apple-btn-secondary px-4 h-10 text-xs flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <Flame className="w-4 h-4 text-[var(--accent-amber)]" />
            Tìm Video Đang Hot
          </button>
        </div>

        <form onSubmit={handleImportUrl} className="mt-6 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Link2 className="w-4 h-4 text-[var(--text-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Dán link (hoặc chữ chia sẻ từ TikTok / Douyin / YouTube / .mp4)..."
                className={`apple-input w-full h-[46px] pl-10 ${
                  platformBadge ? 'pr-28 sm:pr-32' : 'pr-4'
                } text-sm`}
              />
              {platformBadge && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 max-w-[105px] sm:max-w-none truncate text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--accent-blue)]">
                  {platformBadge}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={busy.importing || !url.trim()}
              className="apple-btn-primary px-6 h-[46px] text-sm flex items-center justify-center gap-2 shrink-0 whitespace-nowrap"
            >
              {busy.importing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang tải video...
                </>
              ) : (
                'Lấy Video Về'
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => setShowCookies((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--accent-blue)] transition-colors"
            >
              <FileKey2 className="w-3.5 h-3.5" />
              {showCookies
                ? 'Ẩn tùy chọn cookies.txt'
                : 'Nền tảng yêu cầu đăng nhập? Đính kèm cookies.txt'}
            </button>
            {cookiesFile && (
              <span className="text-[11px] font-medium text-[var(--accent-green)]">
                Đã gắn: {cookiesFile.name}
              </span>
            )}
          </div>

          {showCookies && (
            <div className="apple-inset p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold">Tệp Cookies Trình Duyệt (cookies.txt)</p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  Xuất cookies từ trình duyệt khi đã đăng nhập tài khoản hợp lệ để tải video mượt mà.
                </p>
              </div>
              <input
                type="file"
                accept=".txt"
                onChange={(e) => setCookiesFile(e.target.files?.[0] || null)}
                className="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-[var(--bg-surface)] file:text-[var(--text-primary)] cursor-pointer"
              />
            </div>
          )}
        </form>

        {/* Upload & Sample starter split */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6 items-stretch">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) uploadLocalVideo(f);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`apple-inset p-5 h-full flex items-center gap-4 cursor-pointer transition-all border-2 border-dashed ${
              dragActive
                ? 'border-[var(--accent-blue)] bg-[var(--accent-blue-soft)]'
                : 'border-[var(--border-strong)] hover:border-[var(--accent-blue)]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.mkv,.webm"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadLocalVideo(f);
              }}
            />
            <div className="w-11 h-11 rounded-2xl bg-[var(--bg-surface)] flex items-center justify-center shrink-0 shadow-sm">
              {busy.importing ? (
                <Loader2 className="w-5 h-5 text-[var(--accent-blue)] animate-spin" />
              ) : (
                <UploadCloud className="w-5 h-5 text-[var(--accent-blue)]" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold">Tải Video MP4 / MOV lên Studio Server</p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Kéo thả tệp có sẵn hoặc bấm để chọn file
              </p>
            </div>
          </div>

          <div className="apple-inset p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[var(--accent-amber)]" />
                  Khởi Tạo Nhanh Clip Mẫu
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Tạo ngay khung clip 18 giây HD để thử nghiệm kịch bản, giọng đọc & meme.
                </p>
              </div>
              <div className="w-[110px] shrink-0">
                <AnimatedSegmentedControl<AspectRatio>
                  layoutId="importSampleFormat"
                  columns={2}
                  size="sm"
                  value={sampleFormat}
                  onChange={setSampleFormat}
                  options={[
                    { id: '9:16', label: '9:16' },
                    { id: '16:9', label: '16:9' },
                  ]}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => createSampleClip(sampleFormat)}
              disabled={busy.importing}
              className="apple-btn-secondary py-2.5 px-4 text-xs font-semibold flex items-center justify-center gap-2 min-h-[40px]"
            >
              {busy.importing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Đang khởi tạo...
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Tạo Clip Mẫu ({sampleFormat})
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Inline Source Video Preview Card */}
      {activeProject && (
        <div className="apple-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-[var(--accent-blue)]" />
              <h2 className="text-base font-semibold tracking-tight">
                Xem Trước Video Vừa Lấy Về: {activeProject.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('script')}
              className="apple-btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
            >
              Sang Bước 2: Viết Kịch Bản
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div
            className={`rounded-2xl overflow-hidden bg-black flex items-center justify-center border border-[var(--border-hairline)] mx-auto ${
              activeProject.mediaInfo.height >= activeProject.mediaInfo.width
                ? 'aspect-[9/16] max-h-[380px]'
                : 'aspect-video w-full max-w-xl'
            }`}
          >
            <video
              key={activeProject.sourceUrlPath}
              src={`${activeProject.sourceUrlPath}#t=0.5`}
              preload="metadata"
              controls
              playsInline
              className="w-full h-full object-contain"
            />
          </div>
        </div>
      )}

      {/* Recent Projects */}
      {projects.length > 0 && (
        <div className="apple-card p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold tracking-tight">Dự Án Đã Tạo ({projects.length})</h2>
            <span className="text-xs text-[var(--text-secondary)]">
              Chọn dự án để mở và xem trước
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {projects.map((p) => {
              const isSelected = p.id === activeProject?.id;
              return (
                <div
                  key={p.id}
                  onClick={() => selectProject(p.id)}
                  className={`p-4 rounded-2xl cursor-pointer transition-all border h-full flex flex-col justify-between ${
                    isSelected
                      ? 'border-[var(--accent-blue)] bg-[var(--accent-blue-soft)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{p.title}</p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 tabular-nums">
                        {p.sourceRegion || 'GLOBAL'} • {p.platform.toUpperCase()} •{' '}
                        {formatSec(p.mediaInfo.duration)} • {formatBytes(p.mediaInfo.sizeBytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteProjectById(p.id);
                      }}
                      className="p-1.5 rounded-full text-[var(--text-tertiary)] hover:text-[var(--accent-red)] hover:bg-[var(--bg-surface)]"
                      title="Xóa dự án"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                      {p.scenes.length} phân cảnh
                    </span>
                    {typeof p.complianceScore === 'number' && (
                      <span
                        className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor:
                            p.complianceScore >= 85
                              ? 'var(--accent-green-soft)'
                              : 'var(--accent-amber-soft)',
                          color:
                            p.complianceScore >= 85
                              ? 'var(--accent-green)'
                              : 'var(--accent-amber)',
                        }}
                      >
                        YPP {p.complianceScore}/100
                      </span>
                    )}
                    {p.finalRenderUrl && (
                      <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]">
                        Đã xuất MP4
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
