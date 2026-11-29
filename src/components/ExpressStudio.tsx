import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Zap,
  Globe,
  UploadCloud,
  Sparkles,
  Loader2,
  CheckCircle2,
  Flame,
  Download,
  Copy,
  Send,
  Languages,
  ArrowUpRight,
  Eye,
  Film,
  Link2,
  Wand2,
  SlidersHorizontal,
  ChevronDown,
  Volume2,
  Square,
} from 'lucide-react';
import { api, formatSec, formatViews } from '../lib/api';
import { STUDIO_BLUEPRINTS, type StudioBlueprint } from '../lib/blueprints';
import {
  getCachedPreviewUrl,
  preloadPreviewAudio,
  setCachedPreviewUrl,
  syncVoicePreviewManifest,
  voicePreviewKey,
} from '../lib/voicePreviewCache';
import { useStudio } from '../context/StudioContext';
import {
  AnimatedSegmentedControl,
  AnimatedVoiceWave,
  EASE_APPLE,
  LiquidOptionChip,
  ScrollReveal,
  SPRING_SNAPPY,
  VisualLanguagePicker,
} from './MotionPrimitives';
import {
  LANGUAGE_OPTIONS,
  NICHE_OPTIONS,
  SUBTITLE_PRESETS,
  type AspectRatio,
  type NicheType,
  type OutputLanguage,
  type SubtitlePreset,
  type ToneType,
  type TtsEngine,
  type VoiceOption,
} from '../types';

const EXPRESS_STAGES = [
  { index: 0, label: 'Tải Nguồn' },
  { index: 1, label: 'Kịch bản' },
  { index: 2, label: 'Giọng đọc' },
  { index: 3, label: 'Chuẩn YPP' },
  { index: 4, label: 'Phụ đề MP4' },
  { index: 5, label: 'Hoàn tất' },
];

export function ExpressStudio() {
  const {
    activeProject: project,
    settings,
    hotItems,
    busy,
    activeAzJob,
    activeExpressStatus: expressStatus,
    lastAiReport,
    playingAudioId,
    togglePlayAudio,
    setActiveView,
    importFromUrl,
    uploadLocalVideo,
    scanHotVideos,
    aiOptimizeActiveProject,
    startFullServerAz,
    setPreviewModal,
    notify,
  } = useStudio();

  const [url, setUrl] = useState('');
  const [selectedBlueprint, setSelectedBlueprint] = useState<string>('tiktok-viral-vn');
  const [outputLanguage, setOutputLanguage] = useState<OutputLanguage>(
    project?.outputLanguage || 'vi-VN',
  );
  const [niche, setNiche] = useState<NicheType>(project?.niche || 'gadget');
  const [tone, setTone] = useState<ToneType>(project?.tone || 'witty');
  const [targetFormat, setTargetFormat] = useState<AspectRatio>(project?.targetFormat || '9:16');
  const [subtitlePreset, setSubtitlePreset] = useState<SubtitlePreset>(
    project?.proRender?.subtitlePreset || 'viral_bold',
  );
  const [autoInsertMemes, setAutoInsertMemes] = useState(true);
  const [autoPublishYoutube, setAutoPublishYoutube] = useState(false);
  const [autoPublishTiktok, setAutoPublishTiktok] = useState(false);
  const [showAllNiches, setShowAllNiches] = useState(false);
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [voiceEngine, setVoiceEngine] = useState<TtsEngine>(project?.voiceConfig?.engine || 'edge');
  const [voiceId, setVoiceId] = useState<string>(
    project?.voiceConfig?.voiceId || 'vi-VN-HoaiMyNeural',
  );
  const [auditioningVoice, setAuditioningVoice] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    api.listVoices().then((r) => setVoices(r.voices)).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    syncVoicePreviewManifest(outputLanguage, voiceEngine, voiceId).catch(() => {});
    const refreshTimer = window.setTimeout(() => {
      if (active) {
        syncVoicePreviewManifest(outputLanguage, voiceEngine, voiceId).catch(() => {});
      }
    }, 10000);
    return () => {
      active = false;
      window.clearTimeout(refreshTimer);
    };
  }, [outputLanguage]);

  useEffect(() => {
    const url = getCachedPreviewUrl(voicePreviewKey(voiceEngine, voiceId, outputLanguage));
    if (url) preloadPreviewAudio(url);
  }, [voiceEngine, voiceId, outputLanguage]);

  const expressFilteredVoices = voices.filter(
    (v) =>
      v.engine === voiceEngine &&
      (v.languages.includes('ALL' as never) || v.languages.includes(outputLanguage as never)),
  );

  function handleExpressLangChange(nextLang: OutputLanguage) {
    setOutputLanguage(nextLang);
    if (voiceEngine === 'edge') {
      const m = voices.find((v) => v.engine === 'edge' && v.languages.includes(nextLang as never));
      const nextV =
        m?.id || LANGUAGE_OPTIONS.find((l) => l.code === nextLang)?.defaultEdgeVoice || voiceId;
      setVoiceId(nextV);
    }
  }

  function handleExpressEngineChange(nextEng: TtsEngine) {
    setVoiceEngine(nextEng);
    const first = voices.find(
      (v) =>
        v.engine === nextEng &&
        (v.languages.includes('ALL' as never) || v.languages.includes(outputLanguage as never)),
    );
    if (first) setVoiceId(first.id);
  }

  async function handleExpressVoicePreview() {
    const previewKey = `express-voice-${voiceId}-${outputLanguage}`;
    if (playingAudioId === previewKey) {
      togglePlayAudio(previewKey, '');
      return;
    }

    const cacheKey = voicePreviewKey(voiceEngine, voiceId, outputLanguage);
    const cachedUrl = getCachedPreviewUrl(cacheKey);
    if (cachedUrl) {
      togglePlayAudio(previewKey, cachedUrl);
      return;
    }

    setAuditioningVoice(true);
    try {
      const res = await api.previewVoice({
        engine: voiceEngine,
        voiceId,
        outputLanguage,
      });
      if (res.notice) notify(res.notice, 'success');
      if (res.engineUsed === voiceEngine) {
        setCachedPreviewUrl(voicePreviewKey(res.engineUsed, res.voiceUsed, outputLanguage), res.audioUrl);
        setCachedPreviewUrl(cacheKey, res.audioUrl);
      }
      togglePlayAudio(previewKey, res.audioUrl);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không nghe thử được giọng đọc', 'error');
    } finally {
      setAuditioningVoice(false);
    }
  }

  const isAzJobActive =
    activeAzJob !== null && !['done', 'error'].includes(activeAzJob.stage);
  const isExpressRunning =
    isAzJobActive ||
    (expressStatus !== null && !['idle', 'done', 'error'].includes(expressStatus.stage));
  const activeProgressBanner =
    activeAzJob &&
    (isAzJobActive ||
      activeAzJob.stage === 'error' ||
      !expressStatus ||
      activeAzJob.projectId === project?.id)
      ? activeAzJob
      : expressStatus && expressStatus.stage !== 'idle'
        ? expressStatus
        : null;

  const visibleNiches = showAllNiches ? NICHE_OPTIONS : NICHE_OPTIONS.slice(0, 6);

  function applyBlueprint(bp: StudioBlueprint) {
    setSelectedBlueprint(bp.id);
    setOutputLanguage(bp.express.outputLanguage);
    setNiche(bp.express.niche);
    setTone(bp.express.tone);
    setTargetFormat(bp.express.targetFormat);
    setSubtitlePreset(bp.express.subtitlePreset);
    setAutoInsertMemes(bp.express.autoInsertMemes);
    notify(`Đã áp công thức "${bp.name}"!`, 'success');
  }

  async function runServerAzFlow(opts: { projectId?: string; url?: string }) {
    const platforms: Array<'youtube' | 'tiktok'> = [];
    if (autoPublishYoutube && settings?.youtubeConnected) platforms.push('youtube');
    if (autoPublishTiktok && settings?.tiktokConnected) platforms.push('tiktok');

    await startFullServerAz({
      ...opts,
      outputLanguage,
      niche,
      tone,
      targetFormat,
      subtitlePreset,
      autoInsertMemes,
      voiceEngine,
      voiceId,
      autoPublishPlatforms: platforms,
      privacyStatus: 'private',
    });
  }

  async function handleFetchSourceOnly() {
    if (!url.trim()) return;
    const fetched = await importFromUrl(url.trim());
    if (fetched) setUrl('');
  }

  async function handleOneClickExecute() {
    if (url.trim()) {
      const cleanUrl = url.trim();
      setUrl('');
      await runServerAzFlow({ url: cleanUrl });
      return;
    }

    if (project) {
      await runServerAzFlow({ projectId: project.id });
      return;
    }

    await runServerAzFlow({});
  }

  return (
    <div className="space-y-5 w-full min-w-0">
      {/* Main Interactive Studio Card */}
      <div className="apple-card cinema-spotlight p-4 sm:p-6 lg:p-7 space-y-6">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] text-xs font-semibold mb-2.5 lumina-border-glow">
            <Zap className="w-3.5 h-3.5" />
            Quy Trình Tự Động 1 Chạm
          </div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight leading-snug">
            Lấy Video Đa Quốc Gia, Lồng Tiếng AI & Tự Đăng Kênh
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1.5 leading-relaxed">
            Chọn công thức cài sẵn bên dưới hoặc dán link từ Trung Quốc / Quốc tế. Toàn bộ công đoạn viết kịch bản, giọng đọc tự nhiên, chèn meme/phụ đề và kiểm định YPP chạy nền liên tục dù bạn chuyển tab.
          </p>
        </div>

        {/* 1-Click AI Automation Blueprints */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wide flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
              Công Thức Cài Sẵn (Bấm chọn để áp toàn bộ thông số)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {STUDIO_BLUEPRINTS.map((bp) => {
              const active = selectedBlueprint === bp.id;
              return (
                <motion.button
                  key={bp.id}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => applyBlueprint(bp)}
                  className={`relative p-3.5 rounded-2xl text-left border transition-colors h-full min-w-0 flex flex-col justify-between gap-2.5 ${
                    active
                      ? 'bg-[var(--accent-blue-soft)]/55 border-transparent'
                      : 'bg-[var(--bg-surface-muted)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="expressBlueprintRing"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-2xl border-2 border-[var(--accent-blue)] pointer-events-none"
                    />
                  )}
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full text-white bg-gradient-to-r ${bp.gradient} shrink-0`}
                    >
                      {bp.badge}
                    </span>
                    {active && (
                      <CheckCircle2 className="w-4 h-4 text-[var(--accent-blue)] shrink-0" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-snug">{bp.name}</div>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed mt-0.5 line-clamp-2">
                      {bp.tagline}
                    </p>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Step 1: Source */}
        <div className="space-y-3 pt-2 border-t border-[var(--border-hairline)]">
          <div className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wide">
            1. Nguồn Video Gốc
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
            <div className="relative flex-1 min-w-0">
              <Globe className="w-4 h-4 text-[var(--text-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Dán link (hoặc chữ chia sẻ từ TikTok / Douyin / YouTube / .mp4)..."
                className="apple-input w-full h-11 pl-10 pr-4 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
              {url.trim() && (
                <button
                  type="button"
                  onClick={handleFetchSourceOnly}
                  disabled={busy.importing}
                  className="col-span-2 sm:col-span-1 apple-btn-secondary h-11 px-4 text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Link2 className="w-4 h-4 text-[var(--accent-blue)] shrink-0" />
                  <span>Lấy Xem Trước</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy.importing}
                className="apple-btn-secondary h-11 px-4 text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <UploadCloud className="w-4 h-4 shrink-0" />
                <span>Tải MP4</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="video/mp4,video/quicktime,video/webm,video/x-matroska"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadLocalVideo(f);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                onClick={() =>
                  scanHotVideos({
                    topics: [niche],
                    regions: ['CN', 'GLOBAL'],
                    durationFilter: targetFormat === '9:16' ? 'short' : 'any',
                    limit: 6,
                  })
                }
                disabled={busy.scanningHot}
                className="apple-btn-secondary h-11 px-4 text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                {busy.scanningHot ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Flame className="w-4 h-4 text-[var(--accent-amber)] shrink-0" />
                )}
                <span>Tìm Video Hot</span>
              </button>
            </div>
          </div>

          {/* Inline Fetched Source Video Card (wrap-safe at 360px+) */}
          {project && (
            <div className="apple-inset p-3.5 w-full min-w-0 overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 w-full min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface)] flex items-center justify-center shrink-0 shadow-sm">
                  <Film className="w-5 h-5 text-[var(--accent-blue)]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold line-clamp-2 leading-snug">{project.title}</p>
                  <p className="text-[11px] text-[var(--text-secondary)] tabular-nums truncate mt-0.5">
                    {project.sourceRegion} • {project.platform.toUpperCase()} •{' '}
                    {formatSec(project.mediaInfo.duration)} • {project.mediaInfo.width}×
                    {project.mediaInfo.height}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewModal({
                      title: project.title,
                      url: project.sourceUrlPath,
                      platform: project.platform,
                      region: project.sourceRegion,
                      duration: project.mediaInfo.duration,
                    })
                  }
                  className="apple-btn-secondary h-9 px-3.5 text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5 text-[var(--accent-blue)] shrink-0" />
                  <span>Xem Video Gốc</span>
                </button>

                <button
                  type="button"
                  disabled={busy.optimizingAi}
                  onClick={() => aiOptimizeActiveProject()}
                  className="apple-btn-primary h-9 px-3.5 text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  {busy.optimizingAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>AI Tự Cải Tiến</span>
                </button>
              </div>
            </div>
          )}

          {/* AI Optimization Feedback Card (persists across tabs) */}
          <AnimatePresence>
            {lastAiReport && project && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE_APPLE }}
                className="apple-inset p-3.5 border border-[var(--accent-blue)]/30 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--accent-blue)] flex items-center gap-1.5">
                    <Wand2 className="w-3.5 h-3.5" />
                    {lastAiReport.usedAi
                      ? 'AI Lumina đã tự nâng cấp dự án'
                      : 'Tối ưu thông minh đã áp dụng'}
                  </span>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--accent-green-soft)] text-[var(--accent-green)] tabular-nums">
                    YPP {lastAiReport.scoreBefore} → {lastAiReport.scoreAfter}/100 • +{lastAiReport.retentionBoostPct}% giữ chân
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                  {lastAiReport.summary}
                </p>
                <ul className="space-y-1 text-[11px] text-[var(--text-primary)]">
                  {lastAiReport.improvements.map((imp, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-green)] shrink-0 mt-0.5" />
                      <span>{imp}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Step 2: Interactive Visual Language, Niche Chips & Subtitle Cards */}
        <div className="space-y-4 pt-2 border-t border-[var(--border-hairline)]">
          <div className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wide">
            2. Ngôn Ngữ Đọc, Chủ Đề & Giao Diện Phụ Đề
          </div>

          {/* Language Visual Flag Picker */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              <Languages className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
              Ngôn ngữ thuyết minh ({outputLanguage})
            </label>
            <VisualLanguagePicker value={outputLanguage} onChange={handleExpressLangChange} />
          </div>

          {/* Voice Engine + Model Audition Before Generating */}
          <div className="apple-inset p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Chọn Model Giọng Đọc & Nghe Thử Trước
              </span>
              <div className="flex items-center gap-1">
                {(['edge', 'gemini', 'elevenlabs'] as TtsEngine[]).map((eng) => (
                  <button
                    key={eng}
                    type="button"
                    onClick={() => handleExpressEngineChange(eng)}
                    className={`h-7 px-2.5 rounded-full text-[10.5px] font-semibold border transition-colors flex items-center justify-center ${
                      voiceEngine === eng
                        ? 'bg-[var(--accent-blue)] text-white border-transparent shadow-sm'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    {eng === 'edge'
                      ? 'Neural 0đ'
                      : eng === 'gemini'
                        ? 'AI Lumina'
                        : 'ElevenLabs'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative w-full sm:flex-1 min-w-0 h-10 shrink-0 apple-input flex items-center justify-between px-3 gap-2 cursor-pointer">
                <span className="text-xs font-medium truncate min-w-0">
                  {(() => {
                    const matched = expressFilteredVoices.find((v) => v.id === voiceId);
                    return matched ? `${matched.label} — ${matched.badge}` : voiceId;
                  })()}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--text-tertiary)] shrink-0" />
                <select
                  aria-label="Chọn model giọng đọc"
                  value={voiceId}
                  onChange={(e) => setVoiceId(e.target.value)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                >
                  {expressFilteredVoices.length === 0 ? (
                    <option value={voiceId}>{voiceId}</option>
                  ) : (
                    expressFilteredVoices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} — {v.badge}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <button
                type="button"
                disabled={auditioningVoice}
                onClick={handleExpressVoicePreview}
                className={`apple-btn-secondary h-10 px-4 text-xs font-semibold flex items-center justify-center gap-2 shrink-0 whitespace-nowrap ${
                  playingAudioId === `express-voice-${voiceId}-${outputLanguage}`
                    ? 'border-[var(--accent-blue)] text-[var(--accent-blue)] bg-[var(--accent-blue-soft)]'
                    : ''
                }`}
              >
                {auditioningVoice ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : playingAudioId === `express-voice-${voiceId}-${outputLanguage}` ? (
                  <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                ) : (
                  <Volume2 className="w-4 h-4 text-[var(--accent-blue)] shrink-0" />
                )}
                <AnimatedVoiceWave
                  active={playingAudioId === `express-voice-${voiceId}-${outputLanguage}`}
                />
                <span>
                  {auditioningVoice
                    ? 'Đang tạo mẫu...'
                    : playingAudioId === `express-voice-${voiceId}-${outputLanguage}`
                      ? 'Dừng nghe'
                      : 'Nghe thử giọng'}
                </span>
              </button>
            </div>
          </div>

          {/* Niche Interactive Chips */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Chủ đề nội dung
              </label>
              <button
                type="button"
                onClick={() => setShowAllNiches((v) => !v)}
                className="text-[11px] font-semibold text-[var(--accent-blue)] flex items-center gap-0.5 hover:underline"
              >
                <span>{showAllNiches ? 'Thu gọn chủ đề' : 'Xem đủ 12 chủ đề'}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    showAllNiches ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {visibleNiches.map((n) => (
                <LiquidOptionChip
                  key={n.id}
                  active={niche === n.id}
                  onClick={() => setNiche(n.id)}
                  className="w-full justify-start !px-2.5 sm:!px-3.5 !text-[11px] sm:!text-xs"
                >
                  <span className="truncate">{n.label}</span>
                </LiquidOptionChip>
              ))}
            </div>
          </div>

          {/* Visual Subtitle Style Cards + Balanced Format & Tone Controls */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Kiểu phụ đề hiển thị trong video
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {SUBTITLE_PRESETS.map((sub) => {
                  const active = subtitlePreset === sub.id;
                  return (
                    <motion.button
                      key={sub.id}
                      type="button"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.96 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => setSubtitlePreset(sub.id)}
                      className={`relative p-2.5 rounded-2xl text-left border transition-colors h-full min-w-0 flex flex-col justify-start gap-2 ${
                        active
                          ? 'bg-[var(--bg-surface)] border-transparent shadow-sm'
                          : 'bg-[var(--bg-surface-muted)] border-[var(--border-hairline)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="expressSubtitleRing"
                          transition={SPRING_SNAPPY}
                          className="absolute inset-0 rounded-2xl border-2 border-[var(--accent-blue)] pointer-events-none"
                        />
                      )}
                      <div className="h-9 rounded-xl bg-gradient-to-br from-slate-800 to-black flex items-center justify-center px-1.5 shrink-0">
                        <span className={`px-1.5 py-0.5 text-[9.5px] leading-tight ${sub.previewClass}`}>
                          Review cực nét
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold leading-snug">{sub.label}</div>
                        <div className="text-[10px] text-[var(--text-secondary)] leading-snug line-clamp-2 min-h-[26px] mt-0.5">
                          {sub.desc}
                        </div>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
              <div className="flex flex-col gap-1.5">
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  Khung hình xuất
                </label>
                <div className="flex-1 flex">
                  <AnimatedSegmentedControl<AspectRatio>
                    layoutId="expressFormatControl"
                    columns={2}
                    value={targetFormat}
                    onChange={setTargetFormat}
                    options={[
                      { id: '9:16', label: '9:16 Dọc', sub: 'TikTok / Shorts' },
                      { id: '16:9', label: '16:9 Ngang', sub: 'YouTube chuẩn' },
                    ]}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  Văn phong dẫn chuyện
                </label>
                <div className="flex-1 flex">
                  <AnimatedSegmentedControl<ToneType>
                    layoutId="expressToneControl"
                    columns={2}
                    size="sm"
                    value={tone}
                    onChange={setTone}
                    options={[
                      { id: 'witty', label: 'Hài hước' },
                      { id: 'deep_analysis', label: 'Công tâm' },
                      { id: 'friendly', label: 'Gần gũi' },
                      { id: 'cinematic', label: 'Điện ảnh' },
                    ]}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Step 3: Toggles + Primary Action */}
        <div className="pt-4 border-t border-[var(--border-hairline)] flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:flex-wrap items-center gap-2 text-xs">
            <LiquidOptionChip
              active={autoInsertMemes}
              accent="amber"
              onClick={() => setAutoInsertMemes((v) => !v)}
              className="w-full sm:w-auto justify-center h-10"
            >
              Tự chèn Meme & SFX
            </LiquidOptionChip>

            <LiquidOptionChip
              active={autoPublishYoutube}
              disabled={!settings?.youtubeConnected}
              onClick={() => setAutoPublishYoutube((v) => !v)}
              className="w-full sm:w-auto justify-center h-10"
            >
              Tự đăng YouTube
            </LiquidOptionChip>

            <LiquidOptionChip
              active={autoPublishTiktok}
              disabled={!settings?.tiktokConnected}
              onClick={() => setAutoPublishTiktok((v) => !v)}
              className="w-full sm:w-auto justify-center h-10"
            >
              Tự đẩy TikTok
            </LiquidOptionChip>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={handleOneClickExecute}
            disabled={busy.importing || isExpressRunning}
            className="apple-btn-primary w-full lg:w-auto px-6 h-11 text-sm flex items-center justify-center gap-2 shrink-0 whitespace-nowrap"
          >
            {busy.importing || isExpressRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {busy.importing
                    ? 'Server đang tải video...'
                    : `${activeProgressBanner?.progress || 6}% • Server đang chạy A–Z...`}
                </span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Tự Động Tạo Video Viral (1 Chạm)</span>
              </>
            )}
          </motion.button>
        </div>

        {/* Live Persistent 6-Stage Server A-Z Progress Beam */}
        {activeProgressBanner && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={`apple-inset p-4 space-y-3 border ${
              activeProgressBanner.stage === 'error'
                ? 'border-[var(--accent-red)]/40 bg-[var(--accent-red)]/5'
                : 'border-transparent'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold">
              <span
                className={`min-w-0 break-words ${
                  activeProgressBanner.stage === 'error' ? 'text-[var(--accent-red)]' : ''
                }`}
              >
                {activeProgressBanner.stage === 'error'
                  ? activeProgressBanner.error || activeProgressBanner.message
                  : activeProgressBanner.message}
              </span>
              <span className="tabular-nums text-[var(--accent-blue)] shrink-0">
                {activeProgressBanner.progress}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${
                  activeProgressBanner.stage === 'error'
                    ? 'bg-[var(--accent-red)]'
                    : 'bg-gradient-to-r from-[#0071E3] via-[#5856D6] to-[#30D158]'
                }`}
                animate={{ width: `${activeProgressBanner.progress}%` }}
                transition={{ duration: 0.35 }}
              />
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 text-[10px] sm:text-[10.5px]">
              {EXPRESS_STAGES.map((st) => {
                const isDone =
                  activeProgressBanner.stage === 'done' ||
                  activeProgressBanner.stepIndex > st.index;
                const isCurrent =
                  activeProgressBanner.stage !== 'done' &&
                  activeProgressBanner.stage !== 'error' &&
                  activeProgressBanner.stepIndex === st.index;
                return (
                  <div
                    key={st.index}
                    className={`text-center py-1 px-1 rounded-lg font-medium transition-colors leading-tight ${
                      isDone
                        ? 'bg-[var(--accent-green-soft)] text-[var(--accent-green)]'
                        : isCurrent
                          ? 'bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] font-semibold'
                          : 'text-[var(--text-tertiary)]'
                    }`}
                  >
                    {st.label}
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </div>

      {/* Hot Discovery Carousel (Persists across tab switches!) */}
      {hotItems.length > 0 && (
        <ScrollReveal>
          <div className="apple-card cinema-spotlight p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold tracking-tight flex items-center gap-2">
              <Flame className="w-4 h-4 text-[var(--accent-amber)]" />
              Video Đang Thịnh Hành ({hotItems.length})
            </h3>
            <span className="text-xs text-[var(--text-secondary)]">
              Xem trước video trước khi bấm làm review
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {hotItems.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="apple-inset apple-card-interactive p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="min-w-0">
                  {item.thumbnail && (
                    <div
                      onClick={() =>
                        setPreviewModal({
                          title: item.title,
                          url: item.url,
                          platform: item.platform,
                          region: item.region,
                          duration: item.duration,
                          viewCount: item.viewCount,
                          onImport: async () => {
                            await importFromUrl(item.url);
                          },
                          onImportAndRun: async () => {
                            await runServerAzFlow({ url: item.url });
                          },
                        })
                      }
                      className="rounded-xl overflow-hidden bg-gradient-to-br from-slate-800 to-zinc-900 aspect-video mb-2.5 relative group cursor-pointer"
                    >
                      <img
                        src={
                          item.thumbnail.includes('hdslb.com')
                            ? `/api/proxy/thumb?url=${encodeURIComponent(item.thumbnail)}`
                            : item.thumbnail
                        }
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-semibold flex items-center gap-1">
                        <Eye className="w-3 h-3" />
                        Xem trước
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[var(--bg-surface)]">
                      {item.region} • {item.platform.toUpperCase()}
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--accent-amber)] tabular-nums">
                      🔥 {item.heatScore}
                    </span>
                  </div>
                  <p className="text-xs font-semibold line-clamp-2 leading-snug">{item.title}</p>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-1 tabular-nums">
                    {formatViews(item.viewCount)} • {formatSec(item.duration)}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewModal({
                        title: item.title,
                        url: item.url,
                        platform: item.platform,
                        region: item.region,
                        duration: item.duration,
                        viewCount: item.viewCount,
                        onImport: async () => {
                          await importFromUrl(item.url);
                        },
                        onImportAndRun: async () => {
                          await runServerAzFlow({ url: item.url });
                        },
                      })
                    }
                    className="apple-btn-secondary h-9 px-2 text-[11px] flex items-center justify-center gap-1 min-w-0 whitespace-nowrap"
                  >
                    <Eye className="w-3 h-3 shrink-0" />
                    <span>Xem trước</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy.importing || isExpressRunning}
                    onClick={() => runServerAzFlow({ url: item.url })}
                    className="apple-btn-primary h-9 px-2 text-[11px] flex items-center justify-center gap-1 min-w-0 whitespace-nowrap"
                  >
                    <Zap className="w-3 h-3 shrink-0" />
                    <span>Làm 1 Chạm</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
        </ScrollReveal>
      )}

      {/* Finished Output & Viral Titles */}
      {project?.finalRenderUrl && (
        <div className="apple-card p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-green)]">
              <CheckCircle2 className="w-5 h-5" />
              <span>Video hoàn thiện đã sẵn sàng</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={project.finalRenderUrl}
                download={`${project.title}.mp4`}
                className="apple-btn-secondary px-4 py-2 text-xs flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Tải MP4
              </a>
              <button
                type="button"
                onClick={() => setActiveView('render')}
                className="apple-btn-secondary px-4 py-2 text-xs flex items-center gap-1"
              >
                Chỉnh Sửa Chi Tiết
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveView('publish')}
                className="apple-btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                Đăng Lên Kênh
              </button>
            </div>
          </div>

          {project.seo.viralTitleVariants && project.seo.viralTitleVariants.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                3 Biến thể Tiêu đề Viral (bấm để copy):
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {project.seo.viralTitleVariants.map((v, i) => (
                  <motion.button
                    key={i}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      navigator.clipboard?.writeText(v.title);
                      notify('Đã sao chép tiêu đề viral!', 'success');
                    }}
                    className="apple-inset p-3 text-left hover:border-[var(--accent-blue)] transition-colors"
                  >
                    <div className="flex items-center justify-between text-[10.5px] text-[var(--accent-blue)] font-semibold mb-1">
                      <span>{v.style}</span>
                      <span className="tabular-nums">CTR {v.score}%</span>
                    </div>
                    <p className="text-xs font-medium line-clamp-2 flex items-start justify-between gap-2">
                      <span>{v.title}</span>
                      <Copy className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--text-tertiary)]" />
                    </p>
                  </motion.button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
