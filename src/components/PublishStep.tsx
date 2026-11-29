import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Send,
  CalendarClock,
  Youtube,
  Share2,
  CheckCircle2,
  Clock,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  XCircle,
  Settings,
  Sparkles,
  Loader2,
  Copy,
  Flame,
} from 'lucide-react';
import { api } from '../lib/api';
import { useStudio } from '../context/StudioContext';
import { AnimatedSegmentedControl, SPRING_SNAPPY } from './MotionPrimitives';
import type { PublishJob } from '../types';

export function PublishStep() {
  const {
    activeProject: project,
    settings,
    setSettings,
    updateProjectState,
    setSettingsOpen,
    notify,
  } = useStudio();

  if (!project) return null;

  const [seo, setSeo] = useState(project.seo);
  const [discloseAi, setDiscloseAi] = useState(project.complianceConfig.discloseSyntheticMedia);
  const [platformTarget, setPlatformTarget] = useState<'youtube' | 'tiktok' | 'both'>('youtube');
  const [mode, setMode] = useState<'now' | 'schedule'>('schedule');
  const [scheduledAt, setScheduledAt] = useState(() => {
    const dt = new Date(Date.now() + 2 * 3600 * 1000);
    dt.setMinutes(0, 0, 0);
    return dt.toISOString().slice(0, 16);
  });
  const [privacyStatus, setPrivacyStatus] = useState<'public' | 'unlisted' | 'private'>('private');
  const [tiktokMode, setTiktokMode] = useState<'inbox_draft' | 'direct_post'>('inbox_draft');
  const [jobs, setJobs] = useState<PublishJob[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [generatingSeo, setGeneratingSeo] = useState(false);
  const [connectingPlat, setConnectingPlat] = useState<'youtube' | 'tiktok' | null>(null);
  const [ytHandleDraft, setYtHandleDraft] = useState('');
  const [ttHandleDraft, setTtHandleDraft] = useState('');

  const projectSync = `${project.id}:${project.updatedAt}`;
  const [lastSync, setLastSync] = useState(projectSync);
  if (projectSync !== lastSync) {
    setLastSync(projectSync);
    setSeo(project.seo);
  }

  async function refreshJobs() {
    try {
      const res = await api.listPublishJobs();
      setJobs(res.jobs);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    refreshJobs();
    const timer = setInterval(refreshJobs, 10_000);
    return () => clearInterval(timer);
  }, []);

  async function saveSeoAndCompliance() {
    if (!project) return;
    const res = await api.patchProject(project.id, {
      seo,
      complianceConfig: {
        ...project.complianceConfig,
        discloseSyntheticMedia: discloseAi,
      },
    });
    updateProjectState(res.project, res.compliance);
    notify('Đã lưu thông tin SEO & khai báo nội dung.', 'success');
  }

  async function handleGenerateViralSeo() {
    if (!project) return;
    setGeneratingSeo(true);
    try {
      const res = await api.generateViralSeo(project.id);
      setSeo(res.project.seo);
      updateProjectState(res.project, res.compliance);
      notify('Đã tạo 3 biến thể tiêu đề Viral, Hook & Hashtag chuẩn xu hướng!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi tạo SEO Viral', 'error');
    } finally {
      setGeneratingSeo(false);
    }
  }

  async function handlePublishSubmit() {
    if (!project) return;
    if (!project.finalRenderUrl) {
      notify('Hãy xuất video hoàn chỉnh ở Bước 4 trước khi đăng hoặc hẹn giờ!', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.patchProject(project.id, {
        seo,
        complianceConfig: {
          ...project.complianceConfig,
          discloseSyntheticMedia: discloseAi,
        },
      });

      const targets: Array<'youtube' | 'tiktok'> =
        platformTarget === 'both' ? ['youtube', 'tiktok'] : [platformTarget];

      for (const plat of targets) {
        const res = await api.publishProject(project.id, {
          platform: plat,
          mode,
          scheduledAt: mode === 'schedule' ? new Date(scheduledAt).toISOString() : undefined,
          privacyStatus,
          tiktokMode: plat === 'tiktok' ? tiktokMode : undefined,
        });
        if (res.job.status === 'failed') {
          notify(`${plat.toUpperCase()}: ${res.job.error}`, 'error');
        } else {
          notify(
            mode === 'schedule'
              ? `Đã lên lịch tự động đăng ${plat.toUpperCase()}!`
              : `Đã gửi video lên ${plat.toUpperCase()} thành công!`,
            'success',
          );
        }
      }
      await refreshJobs();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi đăng video', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOneClickConnect(plat: 'youtube' | 'tiktok') {
    if (plat === 'youtube' && settings?.youtubeConfigured) {
      try {
        const res = await api.getYoutubeAuthUrl();
        window.open(res.url, 'youtube-oauth', 'width=560,height=700');
        return;
      } catch {
        // fall through to quick link
      }
    }
    if (plat === 'tiktok' && settings?.tiktokConfigured) {
      try {
        const res = await api.getTiktokAuthUrl();
        window.open(res.url, 'tiktok-oauth', 'width=560,height=700');
        return;
      } catch {
        // fall through to quick link
      }
    }

    setConnectingPlat(plat);
    try {
      if (plat === 'youtube') {
        const res = await api.quickConnectYoutube(ytHandleDraft);
        setSettings(res.settings);
        setYtHandleDraft('');
        notify(
          `Đã tự động kết nối YouTube: ${res.settings.youtubeChannel?.channelTitle || 'YouTube'}!`,
          'success',
        );
      } else {
        const res = await api.quickConnectTiktok(ttHandleDraft);
        setSettings(res.settings);
        setTtHandleDraft('');
        notify(
          `Đã tự động kết nối TikTok: ${res.settings.tiktokAccount?.displayName || 'TikTok'}!`,
          'success',
        );
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không kết nối được kênh', 'error');
    } finally {
      setConnectingPlat(null);
    }
  }

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Viral SEO Studio Card */}
      <div className="apple-card p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex-1 min-w-[240px]">
            <h2 className="text-xl font-bold tracking-tight">5. SEO Viral & Tự Động Đăng Kênh</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Chọn tiêu đề dễ viral, bình luận ghim kéo tương tác, hashtag và đặt lịch tự động đăng YouTube / TikTok.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleGenerateViralSeo}
              disabled={generatingSeo}
              className="apple-btn-secondary px-3.5 h-9 text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {generatingSeo ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-amber)]" />
              )}
              Tạo Bộ SEO Viral
            </button>
            <button
              type="button"
              onClick={saveSeoAndCompliance}
              className="apple-btn-secondary px-4 h-9 text-xs whitespace-nowrap shrink-0"
            >
              Lưu Metadata
            </button>
          </div>
        </div>

        {/* 3 Viral Title A/B/C Variants */}
        {seo.viralTitleVariants && seo.viralTitleVariants.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[var(--accent-amber)]" />
              3 Biến thể Tiêu đề dễ Viral (A/B/C):
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-stretch">
              {seo.viralTitleVariants.map((v, idx) => {
                const selected = seo.youtubeTitle === v.title;
                return (
                  <motion.button
                    key={idx}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => {
                      setSeo({ ...seo, youtubeTitle: v.title.slice(0, 100) });
                      notify('Đã áp dụng tiêu đề viral!', 'success');
                    }}
                    className={`relative apple-inset p-3 text-left transition-colors border h-full flex flex-col justify-between gap-1.5 ${
                      selected
                        ? 'border-transparent bg-[var(--accent-blue-soft)]'
                        : 'border-[var(--border-hairline)] hover:border-[var(--accent-blue)]'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="publishTitleRing"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-2xl border-2 border-[var(--accent-blue)] pointer-events-none"
                      />
                    )}
                    <div className="flex items-center justify-between text-[10.5px] font-semibold text-[var(--accent-blue)] mb-1">
                      <span>{v.style}</span>
                      <span className="tabular-nums">CTR {v.score}%</span>
                    </div>
                    <p className="text-xs font-medium line-clamp-2 leading-snug">{v.title}</p>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid gap-3">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-semibold text-[var(--text-secondary)]">Tiêu đề YouTube</span>
              <span className="tabular-nums text-[var(--text-tertiary)]">
                {seo.youtubeTitle.length}/100
              </span>
            </div>
            <input
              type="text"
              maxLength={100}
              value={seo.youtubeTitle}
              onChange={(e) => setSeo({ ...seo, youtubeTitle: e.target.value })}
              className="apple-input w-full px-3.5 py-2.5 text-sm font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Mô tả YouTube
            </label>
            <textarea
              rows={4}
              value={seo.youtubeDescription}
              onChange={(e) => setSeo({ ...seo, youtubeDescription: e.target.value })}
              className="apple-input w-full px-3.5 py-2.5 text-xs leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Tags YouTube
              </label>
              <input
                type="text"
                value={seo.youtubeTags.join(', ')}
                onChange={(e) =>
                  setSeo({
                    ...seo,
                    youtubeTags: e.target.value
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean),
                  })
                }
                className="apple-input w-full px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Caption TikTok
              </label>
              <input
                type="text"
                value={seo.tiktokCaption}
                onChange={(e) => setSeo({ ...seo, tiktokCaption: e.target.value })}
                className="apple-input w-full px-3.5 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Hashtags TikTok / Shorts
              </label>
              <input
                type="text"
                value={seo.tiktokHashtags.join(' ')}
                onChange={(e) =>
                  setSeo({
                    ...seo,
                    tiktokHashtags: e.target.value
                      .split(/\s+/)
                      .map((t) => t.trim())
                      .filter(Boolean),
                  })
                }
                className="apple-input w-full px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Bình luận ghim kéo tương tác
                </span>
                {seo.pinnedComment && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(seo.pinnedComment || '');
                      notify('Đã copy bình luận ghim!', 'success');
                    }}
                    className="text-[11px] text-[var(--accent-blue)] flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    Copy
                  </button>
                )}
              </div>
              <input
                type="text"
                value={seo.pinnedComment || ''}
                onChange={(e) => setSeo({ ...seo, pinnedComment: e.target.value })}
                placeholder="Câu hỏi mở ghim dưới bình luận..."
                className="apple-input w-full px-3.5 py-2 text-xs"
              />
            </div>
          </div>

          <label className="apple-inset p-3.5 flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={discloseAi}
              onChange={(e) => setDiscloseAi(e.target.checked)}
              className="mt-0.5 accent-[var(--accent-blue)]"
            />
            <div>
              <div className="text-xs font-semibold">
                Khai báo nội dung tổng hợp AI (containsSyntheticMedia / is_aigc)
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Đáp ứng chính sách minh bạch mới của YouTube & TikTok để bảo vệ kênh kiếm tiền bền vững.
              </div>
            </div>
          </label>
        </div>
      </div>

      {/* Connected Accounts & Scheduler */}
      <div className="apple-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold tracking-tight">
            Kênh Kết Nối & Lịch Tự Động Đăng
          </h3>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="apple-btn-secondary px-3.5 py-1.5 text-xs flex items-center gap-1.5"
          >
            <Settings className="w-3.5 h-3.5" />
            Cấu hình OAuth API
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="apple-inset p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-red-500/15 text-red-500 flex items-center justify-center shrink-0">
                  <Youtube className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">
                    {settings?.youtubeConnected
                      ? settings.youtubeChannel?.channelTitle || 'YouTube Đã Kết Nối'
                      : 'Kênh YouTube Shorts / Video'}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                    {settings?.youtubeConnected
                      ? `${settings.youtubeChannel?.channelHandle || 'Sẵn sàng'} • ${
                          settings.youtubeChannel?.connectionMode === 'oauth'
                            ? 'OAuth Tự Động'
                            : 'Liên kết 1-Chạm'
                        }`
                      : 'Bấm Kết nối 1-Chạm để lấy kênh tự động'}
                  </p>
                </div>
              </div>
              {settings?.youtubeConnected ? (
                <a
                  href="https://studio.youtube.com"
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => {
                    const seoCopy = `${seo.youtubeTitle}\n\n${seo.youtubeDescription}\n\n${seo.youtubeTags.join(', ')}`;
                    navigator.clipboard?.writeText(seoCopy).catch(() => {});
                    notify('Đã copy SEO YouTube & mở YouTube Studio!', 'success');
                  }}
                  className="apple-btn-secondary px-2.5 py-1.5 text-[11px] flex items-center gap-1 shrink-0"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Studio</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled={connectingPlat === 'youtube'}
                  onClick={() => handleOneClickConnect('youtube')}
                  className="apple-btn-primary px-3 py-1.5 text-xs flex items-center gap-1 shrink-0"
                >
                  {connectingPlat === 'youtube' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>Kết nối</span>
                </button>
              )}
            </div>
            {!settings?.youtubeConnected && (
              <input
                type="text"
                value={ytHandleDraft}
                onChange={(e) => setYtHandleDraft(e.target.value)}
                placeholder="@tenkenh hoặc link kênh (tuỳ chọn)"
                className="apple-input w-full px-2.5 py-1.5 text-[11px]"
              />
            )}
          </div>

          <div className="apple-inset p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/15 text-cyan-500 flex items-center justify-center shrink-0">
                  <Share2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">
                    {settings?.tiktokConnected
                      ? settings.tiktokAccount?.displayName || 'TikTok Đã Kết Nối'
                      : 'Tài khoản TikTok Creator'}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                    {settings?.tiktokConnected
                      ? `${settings.tiktokAccount?.handle || 'Sẵn sàng'} • ${
                          settings.tiktokAccount?.connectionMode === 'oauth'
                            ? 'OAuth Tự Động'
                            : 'Liên kết 1-Chạm'
                        }`
                      : 'Bấm Kết nối 1-Chạm để lấy kênh tự động'}
                  </p>
                </div>
              </div>
              {settings?.tiktokConnected ? (
                <a
                  href="https://www.tiktok.com/creator-center/upload"
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => {
                    const ttCopy = `${seo.tiktokCaption} ${seo.tiktokHashtags.join(' ')}`;
                    navigator.clipboard?.writeText(ttCopy).catch(() => {});
                    notify('Đã copy Caption + Hashtag & mở TikTok Upload!', 'success');
                  }}
                  className="apple-btn-secondary px-2.5 py-1.5 text-[11px] flex items-center gap-1 shrink-0"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Upload</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled={connectingPlat === 'tiktok'}
                  onClick={() => handleOneClickConnect('tiktok')}
                  className="apple-btn-primary px-3 py-1.5 text-xs flex items-center gap-1 shrink-0"
                >
                  {connectingPlat === 'tiktok' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>Kết nối</span>
                </button>
              )}
            </div>
            {!settings?.tiktokConnected && (
              <input
                type="text"
                value={ttHandleDraft}
                onChange={(e) => setTtHandleDraft(e.target.value)}
                placeholder="@id_tiktok hoặc link kênh (tuỳ chọn)"
                className="apple-input w-full px-2.5 py-1.5 text-[11px]"
              />
            )}
          </div>
        </div>

        {/* Publish Form */}
        <div className="apple-inset p-4 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-start">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                Nền tảng đích
              </label>
              <AnimatedSegmentedControl<'youtube' | 'tiktok' | 'both'>
                layoutId="publishPlatformControl"
                columns={3}
                size="sm"
                value={platformTarget}
                onChange={setPlatformTarget}
                options={[
                  { id: 'youtube', label: 'YouTube' },
                  { id: 'tiktok', label: 'TikTok' },
                  { id: 'both', label: 'Cả hai' },
                ]}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                Chế độ đăng
              </label>
              <AnimatedSegmentedControl<'schedule' | 'now'>
                layoutId="publishModeControl"
                columns={2}
                size="sm"
                value={mode}
                onChange={setMode}
                options={[
                  { id: 'schedule', label: 'Hẹn giờ' },
                  { id: 'now', label: 'Đăng ngay' },
                ]}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                Quyền riêng tư
              </label>
              <AnimatedSegmentedControl<'private' | 'unlisted' | 'public'>
                layoutId="publishPrivacyControl"
                columns={3}
                size="sm"
                value={privacyStatus}
                onChange={setPrivacyStatus}
                options={[
                  { id: 'private', label: 'Riêng tư' },
                  { id: 'unlisted', label: 'Unlisted' },
                  { id: 'public', label: 'Công khai' },
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            {mode === 'schedule' ? (
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Ngày & giờ tự động đăng
                </label>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="apple-input w-full px-3 py-2 text-xs tabular-nums"
                />
              </div>
            ) : (
              <div className="text-xs text-[var(--text-secondary)]">
                Hệ thống sẽ tải video hoàn chỉnh lên kênh ngay sau khi bạn xác nhận.
              </div>
            )}

            {(platformTarget === 'tiktok' || platformTarget === 'both') && (
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Chế độ TikTok API
                </label>
                <select
                  value={tiktokMode}
                  onChange={(e) =>
                    setTiktokMode(e.target.value as 'inbox_draft' | 'direct_post')
                  }
                  className="apple-input w-full px-3 py-2 text-xs"
                >
                  <option value="inbox_draft">Gửi vào Hộp thư Nháp TikTok</option>
                  <option value="direct_post">Đăng thẳng lên kênh</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handlePublishSubmit}
              disabled={submitting || !project.finalRenderUrl}
              className="apple-btn-primary px-6 py-2.5 text-xs flex items-center gap-2 min-h-[42px]"
            >
              {mode === 'schedule' ? (
                <CalendarClock className="w-4 h-4" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {submitting
                ? 'Đang xử lý...'
                : mode === 'schedule'
                  ? 'Lưu Vào Hàng Đợi Tự Động Đăng'
                  : 'Đăng Video Ngay'}
            </button>
          </div>
        </div>
      </div>

      {/* Publish Queue */}
      <div className="apple-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold tracking-tight">
            Hàng Đợi Tự Động Đăng ({jobs.length})
          </h3>
          <button
            type="button"
            onClick={refreshJobs}
            className="apple-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới
          </button>
        </div>

        {jobs.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
            Chưa có tác vụ đăng hoặc hẹn giờ nào trong hàng đợi.
          </p>
        ) : (
          <div className="space-y-2.5">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="apple-inset p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10.5px] font-bold uppercase px-2 py-0.5 rounded-full bg-[var(--bg-surface)]">
                      {job.platform}
                    </span>
                    <span className="text-xs font-semibold truncate">{job.projectTitle}</span>
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] mt-1 tabular-nums">
                    {job.scheduledAt
                      ? `Hẹn lúc: ${new Date(job.scheduledAt).toLocaleString('vi-VN')}`
                      : `Tạo lúc: ${new Date(job.createdAt).toLocaleString('vi-VN')}`}
                    {job.error && (
                      <span className="text-[var(--accent-red)] block mt-0.5">{job.error}</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {job.status === 'published' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-green-soft)] text-[var(--accent-green)]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Đã đăng
                    </span>
                  )}
                  {job.status === 'scheduled' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]">
                      <Clock className="w-3.5 h-3.5" />
                      Đang chờ giờ
                    </span>
                  )}
                  {job.status === 'uploading' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]">
                      Đang upload...
                    </span>
                  )}
                  {job.status === 'failed' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-red-soft)] text-[var(--accent-red)]">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Lỗi
                    </span>
                  )}
                  {job.status === 'cancelled' && (
                    <span className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--bg-surface)] text-[var(--text-tertiary)]">
                      Đã hủy
                    </span>
                  )}

                  {job.remoteUrl && (
                    <a
                      href={job.remoteUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="apple-btn-secondary p-1.5"
                      title="Mở trên Studio"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {job.status === 'failed' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.retryJob(job.id);
                        refreshJobs();
                      }}
                      className="apple-btn-secondary p-1.5"
                      title="Thử lại"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {job.status === 'scheduled' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.cancelJob(job.id);
                        refreshJobs();
                      }}
                      className="apple-btn-secondary p-1.5 text-[var(--accent-red)]"
                      title="Hủy lịch"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
