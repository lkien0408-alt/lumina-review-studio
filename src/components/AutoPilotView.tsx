import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Flame,
  Radar,
  Play,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Globe,
  Download,
  Zap,
  Sparkles,
  Eye,
  Wand2,
  SlidersHorizontal,
} from 'lucide-react';
import { formatSec, formatViews } from '../lib/api';
import { STUDIO_BLUEPRINTS, type StudioBlueprint } from '../lib/blueprints';
import { useStudio } from '../context/StudioContext';
import {
  AnimatedSegmentedControl,
  EASE_APPLE,
  LiquidOptionChip,
  SPRING_SNAPPY,
  VisualLanguagePicker,
} from './MotionPrimitives';
import {
  LANGUAGE_OPTIONS,
  NICHE_OPTIONS,
  REGION_OPTIONS,
  SUBTITLE_PRESETS,
  type AspectRatio,
  type AutoPilotConfig,
  type HotVideoItem,
  type NicheType,
  type OutputLanguage,
  type SourceRegion,
  type SubtitlePreset,
} from '../types';

export function AutoPilotView() {
  const {
    hotItems,
    busy,
    scanHotVideos,
    autoPilotConfig,
    autoPilotLogs,
    autoPilotRunning,
    saveAutoPilotConfig,
    aiTuneAutoPilot,
    lastAutoPilotTune,
    runAutoPilotNow,
    importFromUrl,
    startExpressForProject,
    setActiveView,
    setPreviewModal,
    notify,
  } = useStudio();

  const [draft, setDraft] = useState<AutoPilotConfig | null>(autoPilotConfig);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (autoPilotConfig && !draft) {
      setDraft(autoPilotConfig);
    }
  }, [autoPilotConfig, draft]);

  const config = draft || autoPilotConfig;

  if (!config) {
    return (
      <div className="apple-card p-8 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
        <Loader2 className="w-4 h-4 animate-spin" />
        Đang tải cấu hình Auto-Pilot...
      </div>
    );
  }

  function applyBlueprint(bp: StudioBlueprint) {
    if (!config) return;
    const defVoice =
      LANGUAGE_OPTIONS.find((l) => l.code === bp.express.outputLanguage)?.defaultEdgeVoice ||
      'vi-VN-HoaiMyNeural';
    setDraft({
      ...config,
      topics: bp.autopilot.topics,
      regions: bp.autopilot.regions,
      durationFilter: bp.autopilot.durationFilter,
      customKeywords: bp.autopilot.customKeywords,
      outputLanguage: bp.express.outputLanguage,
      targetFormat: bp.express.targetFormat,
      tone: bp.express.tone,
      subtitlePreset: bp.express.subtitlePreset,
      autoInsertMemes: bp.express.autoInsertMemes,
      intervalHours: bp.autopilot.intervalHours,
      maxVideosPerRun: bp.autopilot.maxVideosPerRun,
      minComplianceScore: bp.autopilot.minComplianceScore,
      targetPlatforms: bp.autopilot.targetPlatforms,
      voiceId: config.voiceEngine === 'edge' ? defVoice : config.voiceId,
    });
    notify(`Đã nạp công thức Auto-Pilot "${bp.name}"!`, 'success');
  }

  function toggleTopic(topic: NicheType) {
    if (!config) return;
    const exists = config.topics.includes(topic);
    const next = exists
      ? config.topics.filter((t) => t !== topic)
      : [...config.topics, topic];
    setDraft({ ...config, topics: next.length > 0 ? next : [topic] });
  }

  function toggleRegion(region: SourceRegion) {
    if (!config) return;
    const exists = config.regions.includes(region);
    const next = exists
      ? config.regions.filter((r) => r !== region)
      : [...config.regions, region];
    setDraft({ ...config, regions: next.length > 0 ? next : [region] });
  }

  function togglePlatform(plat: 'youtube' | 'tiktok') {
    if (!config) return;
    const exists = config.targetPlatforms.includes(plat);
    const next = exists
      ? config.targetPlatforms.filter((p) => p !== plat)
      : [...config.targetPlatforms, plat];
    setDraft({ ...config, targetPlatforms: next });
  }

  async function handleSave(override?: Partial<AutoPilotConfig>) {
    if (!config) return;
    setSaving(true);
    try {
      const merged = { ...config, ...(override || {}) };
      setDraft(merged);
      await saveAutoPilotConfig(merged);
    } finally {
      setSaving(false);
    }
  }

  async function handleAiTune() {
    if (!config) return;
    const res = await aiTuneAutoPilot(config);
    if (res?.config) {
      setDraft(res.config);
    }
  }

  async function handleScanNow() {
    if (!config) return;
    await scanHotVideos({
      topics: config.topics,
      regions: config.regions,
      keywords: config.customKeywords,
      durationFilter: config.durationFilter,
      limit: 12,
    });
  }

  async function handleRunCycle() {
    await handleSave();
    await runAutoPilotNow();
  }

  function openPreview(item: HotVideoItem) {
    setPreviewModal({
      title: item.title,
      url: item.url,
      platform: item.platform,
      region: item.region,
      duration: item.duration,
      viewCount: item.viewCount,
      onImport: async () => {
        await importFromUrl(item.url, null, 'import');
      },
      onImportAndRun: async () => {
        const proj = await importFromUrl(item.url, null, 'express');
        if (proj) {
          await startExpressForProject(proj.id, {
            outputLanguage: config!.outputLanguage,
            niche: (config!.topics.includes(item.topic as NicheType)
              ? item.topic
              : config!.topics[0]) as NicheType,
            tone: config!.tone,
            targetFormat: config!.targetFormat,
            subtitlePreset: config!.subtitlePreset,
            autoInsertMemes: config!.autoInsertMemes,
          });
        }
      },
    });
  }

  return (
    <div className="space-y-5 w-full min-w-0">
      {/* Master Auto-Pilot Config */}
      <div className="apple-card p-4 sm:p-6 lg:p-7 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex-1 min-w-[240px]">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] text-xs font-semibold mb-2">
              <Radar className="w-3.5 h-3.5" />
              Săn Video Hot & Auto-Pilot Đa Quốc Gia
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight leading-snug">
              Tìm Video Thịnh Hành, Xem Trước & Tự Động Xuất Bản
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
              Chọn nhiều chủ đề và khu vực. Kết quả quét được giữ nguyên dù bạn chuyển tab sang bất kỳ màn hình nào.
            </p>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => handleSave({ enabled: !config.enabled })}
            className={`px-4 h-10 rounded-full text-xs font-semibold flex items-center gap-2 transition-all shrink-0 whitespace-nowrap ${
              config.enabled
                ? 'bg-[var(--accent-green)] text-white shadow-sm border border-transparent'
                : 'apple-btn-secondary'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                config.enabled ? 'bg-white animate-pulse' : 'bg-[var(--text-tertiary)]'
              }`}
            />
            <span>{config.enabled ? 'Auto-Pilot: ĐANG BẬT' : 'Auto-Pilot: ĐANG TẮT'}</span>
          </motion.button>
        </div>

        {/* 1-Click Automation Blueprints */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
              Bộ Cài Đặt Sẵn Cho Auto-Pilot (Bấm áp nhanh)
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              disabled={busy.optimizingAi}
              onClick={handleAiTune}
              className="apple-btn-primary h-9 px-3.5 text-xs flex items-center gap-1.5 whitespace-nowrap"
            >
              {busy.optimizingAi ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>{busy.optimizingAi ? 'Đang cân chỉnh...' : 'AI Tự Cải Tiến Lịch Quét'}</span>
            </motion.button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {STUDIO_BLUEPRINTS.map((bp) => (
              <motion.button
                key={bp.id}
                type="button"
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.96 }}
                transition={SPRING_SNAPPY}
                onClick={() => applyBlueprint(bp)}
                className="apple-btn-secondary w-full h-10 px-3 text-[11px] flex items-center justify-start gap-2 min-w-0"
              >
                <span className={`w-2.5 h-2.5 rounded-full bg-gradient-to-r ${bp.gradient} shrink-0`} />
                <span className="truncate font-semibold">{bp.name}</span>
              </motion.button>
            ))}
          </div>
        </div>

        {/* AI Tune Summary */}
        <AnimatePresence>
          {lastAutoPilotTune && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: EASE_APPLE }}
              className="apple-inset p-3.5 border border-[var(--accent-blue)]/30 space-y-1.5"
            >
              <div className="text-xs font-bold text-[var(--accent-blue)] flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5" />
                <span>
                  {lastAutoPilotTune.usedAi
                    ? 'AI Lumina đã cân chỉnh Auto-Pilot tối ưu'
                    : 'Đã tự tối ưu thông số Auto-Pilot'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">{lastAutoPilotTune.summary}</p>
              <ul className="space-y-1 text-[11px]">
                {lastAutoPilotTune.changes.map((c, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-green)] shrink-0 mt-0.5" />
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Multi-Topic Selection */}
        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
            Chủ đề muốn lấy ({config.topics.length} chủ đề)
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {NICHE_OPTIONS.map((n) => (
              <LiquidOptionChip
                key={n.id}
                active={config.topics.includes(n.id)}
                onClick={() => toggleTopic(n.id)}
                className="w-full justify-start"
              >
                <span className="truncate">{n.label}</span>
              </LiquidOptionChip>
            ))}
          </div>
        </div>

        {/* Multi-Region Selection */}
        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
            Quốc gia & nền tảng nguồn ({config.regions.length} khu vực)
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {REGION_OPTIONS.map((r) => (
              <LiquidOptionChip
                key={r.id}
                accent="amber"
                active={config.regions.includes(r.id)}
                onClick={() => toggleRegion(r.id)}
                className="w-full justify-start h-[38px]"
              >
                <span className="shrink-0">{r.flag}</span>
                <span className="truncate whitespace-nowrap" title={r.label}>
                  {r.label.replace(/\s*\(.*?\)/, '')}
                </span>
              </LiquidOptionChip>
            ))}
          </div>
        </div>

        {/* Language & Visual Options */}
        <div className="apple-inset p-4 space-y-4">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
              Ngôn ngữ đọc đầu ra
            </label>
            <VisualLanguagePicker
              compact
              value={config.outputLanguage}
              onChange={(lang: OutputLanguage) => {
                const defVoice =
                  LANGUAGE_OPTIONS.find((l) => l.code === lang)?.defaultEdgeVoice ||
                  'vi-VN-HoaiMyNeural';
                setDraft({
                  ...config,
                  outputLanguage: lang,
                  voiceId: config.voiceEngine === 'edge' ? defVoice : config.voiceId,
                });
              }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-4">
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Khung hình đầu ra
              </label>
              <AnimatedSegmentedControl<AspectRatio>
                layoutId="autopilotFormatControl"
                columns={2}
                size="sm"
                value={config.targetFormat}
                onChange={(val) => setDraft({ ...config, targetFormat: val })}
                options={[
                  { id: '9:16', label: '9:16 Dọc' },
                  { id: '16:9', label: '16:9 Ngang' },
                ]}
              />
            </div>

            <div className="lg:col-span-4">
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Lọc thời lượng nguồn
              </label>
              <AnimatedSegmentedControl<'short' | 'any' | 'long'>
                layoutId="autopilotDurationControl"
                columns={3}
                size="sm"
                value={config.durationFilter}
                onChange={(val) => setDraft({ ...config, durationFilter: val })}
                options={[
                  { id: 'short', label: 'Ngắn' },
                  { id: 'any', label: 'Mọi clip' },
                  { id: 'long', label: 'Video dài' },
                ]}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Phụ đề
                </label>
                <select
                  value={config.subtitlePreset}
                  onChange={(e) =>
                    setDraft({ ...config, subtitlePreset: e.target.value as SubtitlePreset })
                  }
                  className="apple-input w-full h-[38px] px-2.5 py-1.5 text-xs"
                >
                  {SUBTITLE_PRESETS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Chu kỳ quét
                </label>
                <select
                  value={config.intervalHours}
                  onChange={(e) => setDraft({ ...config, intervalHours: Number(e.target.value) })}
                  className="apple-input w-full h-[38px] px-2.5 py-1.5 text-xs"
                >
                  <option value={2}>Mỗi 2 giờ</option>
                  <option value={4}>Mỗi 4 giờ</option>
                  <option value={6}>Mỗi 6 giờ</option>
                  <option value={12}>Mỗi 12 giờ</option>
                  <option value={24}>Mỗi ngày</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Keywords + Targets */}
        <div className="space-y-2.5">
          <input
            type="text"
            value={config.customKeywords}
            onChange={(e) => setDraft({ ...config, customKeywords: e.target.value })}
            placeholder="Từ khóa lọc thêm (iPhone 17, đồ nội địa, AI...)"
            className="apple-input w-full h-10 px-3.5 text-xs"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <LiquidOptionChip
              active={config.targetPlatforms.includes('youtube')}
              onClick={() => togglePlatform('youtube')}
              className="w-full justify-center h-10 whitespace-nowrap"
            >
              Đăng YouTube
            </LiquidOptionChip>
            <LiquidOptionChip
              active={config.targetPlatforms.includes('tiktok')}
              onClick={() => togglePlatform('tiktok')}
              className="w-full justify-center h-10 whitespace-nowrap"
            >
              Đăng TikTok
            </LiquidOptionChip>
            <LiquidOptionChip
              accent="amber"
              active={config.autoInsertMemes}
              onClick={() => setDraft({ ...config, autoInsertMemes: !config.autoInsertMemes })}
              className="w-full justify-center h-10 whitespace-nowrap"
            >
              Tự chèn Meme
            </LiquidOptionChip>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => handleSave()}
            disabled={saving}
            className="apple-btn-secondary w-full sm:w-auto px-5 h-11 text-xs flex items-center justify-center whitespace-nowrap"
          >
            {saving ? 'Đang lưu...' : 'Lưu Cấu Hình Auto-Pilot'}
          </button>

          <div className="grid grid-cols-1 sm:flex sm:items-center gap-2.5">
            <button
              type="button"
              onClick={handleScanNow}
              disabled={busy.scanningHot}
              className="apple-btn-secondary px-5 h-11 text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {busy.scanningHot ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Flame className="w-4 h-4 text-[var(--accent-amber)] shrink-0" />
              )}
              <span>Quét Video Hot Ngay</span>
            </button>

            <button
              type="button"
              onClick={handleRunCycle}
              disabled={autoPilotRunning}
              className="apple-btn-primary px-6 h-11 text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {autoPilotRunning ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Play className="w-4 h-4 shrink-0" />
              )}
              <span>Chạy 1 Chu Kỳ Tự Động</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Discovered Hot Videos Grid */}
      {hotItems.length > 0 && (
        <div className="apple-card p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight flex items-center gap-2">
              <Globe className="w-4 h-4 text-[var(--accent-blue)]" />
              Kho Video Đang Thịnh Hành ({hotItems.length})
            </h2>
            <span className="text-xs text-[var(--text-secondary)]">
              Bấm Xem trước để kiểm tra video trước khi tải về
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {hotItems.map((item) => (
              <div
                key={item.id}
                className="apple-inset apple-card-interactive p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="min-w-0">
                  {item.thumbnail && (
                    <div
                      onClick={() => openPreview(item)}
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
                      <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-black/75 text-white text-[10px] font-semibold flex items-center gap-1 shadow">
                        <Eye className="w-3 h-3" />
                        Xem trước
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[var(--bg-surface)]">
                      {item.region} • {item.platform.toUpperCase()}
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--accent-amber)] tabular-nums">
                      🔥 {item.heatScore}
                    </span>
                  </div>
                  <h3 className="text-xs font-semibold line-clamp-2 leading-snug">{item.title}</h3>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-1 tabular-nums">
                    {item.uploader} • {formatViews(item.viewCount)} • {formatSec(item.duration)}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => openPreview(item)}
                    className="apple-btn-secondary h-9 px-2 text-[11px] flex items-center justify-center gap-1 min-w-0 whitespace-nowrap"
                  >
                    <Eye className="w-3 h-3 shrink-0" />
                    <span>Xem</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy.importing}
                    onClick={() => importFromUrl(item.url, null, 'import')}
                    className="apple-btn-secondary h-9 px-2 text-[11px] flex items-center justify-center gap-1 min-w-0 whitespace-nowrap"
                  >
                    <Download className="w-3 h-3 shrink-0" />
                    <span>Lấy về</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy.importing}
                    onClick={async () => {
                      const proj = await importFromUrl(item.url, null, 'express');
                      if (proj) {
                        setActiveView('express');
                        await startExpressForProject(proj.id, {
                          outputLanguage: config.outputLanguage,
                          niche: (config.topics.includes(item.topic as NicheType)
                            ? item.topic
                            : config.topics[0]) as NicheType,
                          tone: config.tone,
                          targetFormat: config.targetFormat,
                          subtitlePreset: config.subtitlePreset,
                          autoInsertMemes: config.autoInsertMemes,
                        });
                      }
                    }}
                    className="apple-btn-primary h-9 px-2 text-[11px] flex items-center justify-center gap-1 min-w-0 whitespace-nowrap"
                  >
                    <Zap className="w-3 h-3 shrink-0" />
                    <span>1 Chạm</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Auto-Pilot Execution History */}
      <div className="apple-card p-4 sm:p-6 space-y-4">
        <h3 className="text-base font-semibold tracking-tight flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--accent-blue)]" />
          Nhật Ký Hoạt Động Auto-Pilot ({autoPilotLogs.length})
        </h3>
        {autoPilotLogs.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] py-5 text-center">
            Chưa có chu kỳ Auto-Pilot nào được chạy. Bạn có thể bấm <strong>Quét Video Hot Ngay</strong> hoặc <strong>Chạy 1 Chu Kỳ Tự Động</strong> ở trên.
          </p>
        ) : (
          <div className="space-y-2.5">
            {autoPilotLogs.map((log) => (
              <div key={log.id} className="apple-inset p-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    {log.status === 'completed' ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--accent-green)] shrink-0" />
                    ) : log.status === 'running' ? (
                      <Loader2 className="w-4 h-4 text-[var(--accent-blue)] animate-spin shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-[var(--accent-red)] shrink-0" />
                    )}
                    <span>{log.summary}</span>
                  </div>
                  <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {new Date(log.startedAt).toLocaleString('vi-VN')}
                  </span>
                </div>
                {log.details.length > 0 && (
                  <ul className="text-[11px] text-[var(--text-secondary)] pl-6 list-disc space-y-0.5">
                    {log.details.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
