import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Mic2,
  AudioWaveform,
  Music2,
  Sparkles,
  Loader2,
  AlertTriangle,
  Upload,
  ArrowRight,
  Sliders,
  ChevronDown,
  Languages,
  Volume2,
  Square,
} from 'lucide-react';
import { api, formatSec } from '../lib/api';
import {
  getCachedPreviewUrl,
  preloadPreviewAudio,
  setCachedPreviewUrl,
  syncVoicePreviewManifest,
  voicePreviewKey,
} from '../lib/voicePreviewCache';
import { useStudio } from '../context/StudioContext';
import { AppleAudioRow } from './AppleAudioRow';
import {
  AnimatedSegmentedControl,
  AnimatedVoiceWave,
  SPRING_SNAPPY,
  VisualLanguagePicker,
} from './MotionPrimitives';
import {
  LANGUAGE_OPTIONS,
  type BgmPresetId,
  type BgmTrackOption,
  type OutputLanguage,
  type Project,
  type TtsEngine,
  type VoiceOption,
} from '../types';

export function VoiceStep() {
  const {
    activeProject: project,
    settings,
    busy,
    playingAudioId,
    togglePlayAudio,
    generateVoiceForActive,
    updateProjectState,
    setActiveView,
    notify,
  } = useStudio();

  if (!project) return null;

  const hasGeminiKey = Boolean(settings?.hasGeminiKey);
  const hasElevenLabsKey = Boolean(settings?.hasElevenLabsKey);

  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [bgmPresets, setBgmPresets] = useState<BgmTrackOption[]>([]);
  const [outputLanguage, setOutputLanguage] = useState<OutputLanguage>(
    project.outputLanguage || 'vi-VN',
  );
  const [engine, setEngine] = useState<TtsEngine>(project.voiceConfig.engine);
  const [voiceId, setVoiceId] = useState(project.voiceConfig.voiceId);
  const [stylePrompt, setStylePrompt] = useState(project.voiceConfig.stylePrompt);
  const [rate, setRate] = useState(project.voiceConfig.rate || '+0%');
  const [pitch, setPitch] = useState(project.voiceConfig.pitch || '+0Hz');
  const [vocalMastering, setVocalMastering] = useState(project.voiceConfig.vocalMastering);
  const [showProEq, setShowProEq] = useState(false);
  const [generatingLyria, setGeneratingLyria] = useState(false);
  const [auditioningId, setAuditioningId] = useState<string | null>(null);
  const [customPreviewText, setCustomPreviewText] = useState('');
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);

  useEffect(() => {
    api.listVoices().then((r) => setVoices(r.voices)).catch(() => {});
    api.listBgmPresets().then((r) => setBgmPresets(r.presets)).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    syncVoicePreviewManifest(outputLanguage, engine, voiceId).catch(() => {});
    const refreshTimer = window.setTimeout(() => {
      if (active) {
        syncVoicePreviewManifest(outputLanguage, engine, voiceId).catch(() => {});
      }
    }, 10000);
    return () => {
      active = false;
      window.clearTimeout(refreshTimer);
    };
  }, [outputLanguage]);

  useEffect(() => {
    const url = getCachedPreviewUrl(voicePreviewKey(engine, voiceId, outputLanguage));
    if (url) preloadPreviewAudio(url);
  }, [engine, voiceId, outputLanguage]);

  const filteredVoices = voices.filter(
    (v) =>
      v.engine === engine &&
      (v.languages.includes('ALL' as never) || v.languages.includes(outputLanguage as never)),
  );

  async function saveVoicePatch(
    patch: Partial<Project['voiceConfig']>,
    langOverride?: OutputLanguage,
  ) {
    if (!project) return;
    const res = await api.patchProject(project.id, {
      outputLanguage: langOverride || outputLanguage,
      voiceConfig: { ...project.voiceConfig, ...patch },
    });
    updateProjectState(res.project, res.compliance);
  }

  function handleLanguageChange(nextLang: OutputLanguage) {
    setOutputLanguage(nextLang);
    if (engine === 'edge') {
      const match = voices.find(
        (v) => v.engine === 'edge' && v.languages.includes(nextLang as never),
      );
      const nextVoice =
        match?.id ||
        LANGUAGE_OPTIONS.find((l) => l.code === nextLang)?.defaultEdgeVoice ||
        'vi-VN-HoaiMyNeural';
      setVoiceId(nextVoice);
      saveVoicePatch({ voiceId: nextVoice, voiceLabel: match?.label || nextVoice }, nextLang);
    } else {
      saveVoicePatch({}, nextLang);
    }
  }

  function handleEngineChange(nextEngine: TtsEngine) {
    setEngine(nextEngine);
    const first = voices.find(
      (v) =>
        v.engine === nextEngine &&
        (v.languages.includes('ALL' as never) || v.languages.includes(outputLanguage as never)),
    );
    if (first) {
      setVoiceId(first.id);
      saveVoicePatch({ engine: nextEngine, voiceId: first.id, voiceLabel: first.label });
    } else {
      saveVoicePatch({ engine: nextEngine });
    }
  }

  async function handleSelectBgm(presetId: BgmPresetId) {
    if (!project) return;
    try {
      const res = await api.selectBgmPreset(project.id, presetId);
      updateProjectState(res.project, res.compliance);
      notify(`Đã chọn nhạc nền: ${res.project.mixConfig.bgmLabel}`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi chọn nhạc nền', 'error');
    }
  }

  async function handleLyriaGenerate() {
    if (!project) return;
    setGeneratingLyria(true);
    try {
      const res = await api.generateLyriaBgm(project.id);
      updateProjectState(res.project, res.compliance);
      notify('Đã tạo nhạc nền gốc không bản quyền bằng Lyria 3.5 AI!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi Lyria 3.5', 'error');
    } finally {
      setGeneratingLyria(false);
    }
  }

  async function handleMixChange(patch: Partial<Project['mixConfig']>) {
    if (!project) return;
    const res = await api.patchProject(project.id, {
      mixConfig: { ...project.mixConfig, ...patch },
    });
    updateProjectState(res.project, res.compliance);
  }

  async function handleProAudioChange(patch: Partial<Project['proAudio']>) {
    if (!project) return;
    const res = await api.patchProject(project.id, {
      proAudio: { ...project.proAudio, ...patch },
    });
    updateProjectState(res.project, res.compliance);
  }

  const selectedVoiceObj = voices.find((v) => v.id === voiceId);

  async function handlePreviewVoice(v: VoiceOption) {
    const previewKey = `voice-preview-${v.id}-${outputLanguage}`;
    if (playingAudioId === previewKey) {
      togglePlayAudio(previewKey, '');
      return;
    }

    const canUseDefaultCache =
      !customPreviewText.trim() &&
      rate === '+0%' &&
      pitch === '+0Hz' &&
      !stylePrompt.trim();
    const cacheKey = voicePreviewKey(v.engine, v.id, outputLanguage);
    const cachedUrl = canUseDefaultCache ? getCachedPreviewUrl(cacheKey) : undefined;
    if (cachedUrl) {
      setPreviewNotice(null);
      togglePlayAudio(previewKey, cachedUrl);
      return;
    }

    setAuditioningId(v.id);
    setPreviewNotice(null);
    try {
      const res = await api.previewVoice({
        engine: v.engine,
        voiceId: v.id,
        outputLanguage,
        rate,
        pitch,
        stylePrompt,
        customText: customPreviewText.trim() || undefined,
      });
      if (res.notice) setPreviewNotice(res.notice);
      if (canUseDefaultCache && res.engineUsed === v.engine) {
        setCachedPreviewUrl(cacheKey, res.audioUrl);
      }
      togglePlayAudio(previewKey, res.audioUrl);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không phát được bản nghe thử giọng đọc', 'error');
    } finally {
      setAuditioningId(null);
    }
  }

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Engine & Voice Selection */}
      <div className="apple-card p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex-1 min-w-[240px]">
            <h2 className="text-xl font-bold tracking-tight">3. Phòng Thu Giọng Đọc Tự Nhiên</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Hỗ trợ 11 ngôn ngữ bản xứ kèm xử lý làm ấm giọng tự nhiên. Phát từng bản thu độc lập, tự động ngắt đoạn cũ để không bao giờ bị đè tiếng.
            </p>
          </div>
          <label className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--accent-green-soft)] text-[var(--accent-green)] text-xs font-semibold cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={vocalMastering}
              onChange={(e) => {
                setVocalMastering(e.target.checked);
                saveVoicePatch({ vocalMastering: e.target.checked });
              }}
              className="accent-[var(--accent-green)]"
            />
            Làm ấm giọng tự nhiên
          </label>
        </div>

        {/* Visual Language Picker + Animated Engine Bar */}
        <div className="space-y-3">
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
              <Languages className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
              Ngôn ngữ giọng đọc
            </label>
            <VisualLanguagePicker
              compact
              value={outputLanguage}
              onChange={handleLanguageChange}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
              Bộ Tổng Hợp Giọng Nói AI
            </label>
            <AnimatedSegmentedControl<TtsEngine>
              layoutId="voiceEngineControl"
              columns={3}
              value={engine}
              onChange={handleEngineChange}
              options={[
                {
                  id: 'gemini',
                  label: 'AI Lumina Voice',
                  sub: hasGeminiKey ? 'Cảm xúc tự nhiên nhất' : 'Sẵn sàng trên hệ thống',
                },
                {
                  id: 'edge',
                  label: 'Neural Miễn Phí',
                  sub: '11 ngôn ngữ • 0đ',
                },
                {
                  id: 'elevenlabs',
                  label: 'ElevenLabs v2',
                  sub: hasElevenLabsKey ? 'Studio đa ngôn ngữ' : 'Cần API Key',
                },
              ]}
            />
          </div>
        </div>

        {/* Custom Audition Line + Voice Notice */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <input
              type="text"
              value={customPreviewText}
              onChange={(e) => setCustomPreviewText(e.target.value)}
              placeholder="Câu thoại thử giọng (để trống sẽ tự đọc mẫu theo ngôn ngữ đang chọn)..."
              className="apple-input flex-1 min-w-0 px-3.5 py-2 text-xs"
            />
          </div>
          {previewNotice && (
            <div className="text-[11px] text-[var(--accent-amber)] bg-[var(--accent-amber-soft)] px-3 py-1.5 rounded-xl font-medium">
              {previewNotice}
            </div>
          )}
        </div>

        {/* Voice Persona Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredVoices.map((v) => {
            const active = voiceId === v.id;
            const previewKey = `voice-preview-${v.id}-${outputLanguage}`;
            const isPlayingThis = playingAudioId === previewKey;
            const isLoadingThis = auditioningId === v.id;
            return (
              <motion.div
                key={v.id}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.985 }}
                transition={SPRING_SNAPPY}
                onClick={() => {
                  setVoiceId(v.id);
                  saveVoicePatch({ voiceId: v.id, voiceLabel: v.label });
                }}
                className={`relative p-4 rounded-2xl cursor-pointer transition-colors border h-full flex flex-col justify-between gap-2.5 ${
                  active
                    ? 'border-transparent bg-[var(--accent-blue-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] hover:border-[var(--border-strong)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="voicePersonaRing"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-2xl border-2 border-[var(--accent-blue)] pointer-events-none"
                  />
                )}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold flex items-center gap-2 min-w-0 truncate">
                      <AnimatedVoiceWave active={active || isPlayingThis} />
                      <span className="truncate">{v.label}</span>
                    </span>
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] shrink-0">
                      {v.badge}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed line-clamp-2 min-h-[38px]">
                    {v.description}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-hairline)]">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePreviewVoice(v);
                    }}
                    disabled={isLoadingThis}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      isPlayingThis
                        ? 'bg-[var(--accent-blue)] text-white shadow-sm'
                        : 'bg-[var(--bg-surface)] hover:bg-[var(--border-hairline)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                    }`}
                  >
                    {isLoadingThis ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : isPlayingThis ? (
                      <Square className="w-3 h-3 fill-current" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
                    )}
                    <span>
                      {isLoadingThis
                        ? 'Đang tạo mẫu...'
                        : isPlayingThis
                          ? 'Dừng nghe thử'
                          : 'Nghe thử giọng'}
                    </span>
                  </button>

                  {active && (
                    <span className="text-[10.5px] font-bold text-[var(--accent-blue)]">
                      ✓ Đang chọn
                    </span>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Fine tuning */}
        {engine === 'gemini' ? (
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Chỉ dẫn sắc thái giọng đọc
            </label>
            <input
              type="text"
              value={stylePrompt}
              onChange={(e) => setStylePrompt(e.target.value)}
              onBlur={() => saveVoicePatch({ stylePrompt })}
              className="apple-input w-full px-3.5 py-2.5 text-xs"
            />
          </div>
        ) : engine === 'edge' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 apple-inset p-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium">Tốc độ đọc</span>
                <span className="tabular-nums text-[var(--text-secondary)]">{rate}</span>
              </div>
              <select
                value={rate}
                onChange={(e) => {
                  setRate(e.target.value);
                  saveVoicePatch({ rate: e.target.value });
                }}
                className="apple-input w-full px-3 py-2 text-xs"
              >
                <option value="-8%">Chậm rãi sâu lắng (-8%)</option>
                <option value="-4%">Thoải mái tự nhiên (-4%)</option>
                <option value="+0%">Chuẩn (0%)</option>
                <option value="+5%">Nhanh gọn Shorts (+5%)</option>
                <option value="+10%">Năng lượng cao (+10%)</option>
              </select>
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium">Cao độ giọng</span>
                <span className="tabular-nums text-[var(--text-secondary)]">{pitch}</span>
              </div>
              <select
                value={pitch}
                onChange={(e) => {
                  setPitch(e.target.value);
                  saveVoicePatch({ pitch: e.target.value });
                }}
                className="apple-input w-full px-3 py-2 text-xs"
              >
                <option value="-4Hz">Trầm ấm (-4Hz)</option>
                <option value="-2Hz">Dịu nhẹ (-2Hz)</option>
                <option value="+0Hz">Tự nhiên (0Hz)</option>
                <option value="+2Hz">Tươi sáng (+2Hz)</option>
              </select>
            </div>
          </div>
        ) : (
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Voice ID ElevenLabs
            </label>
            <input
              type="text"
              value={voiceId}
              onChange={(e) => setVoiceId(e.target.value)}
              onBlur={() => saveVoicePatch({ voiceId })}
              className="apple-input w-full px-3.5 py-2.5 text-xs font-mono"
            />
          </div>
        )}

        {/* Collapsible Pro Vocal EQ */}
        <div className="border border-[var(--border-hairline)] rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowProEq((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold bg-[var(--bg-surface-muted)]"
          >
            <span className="flex items-center gap-2">
              <Sliders className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
              Tinh chỉnh nâng cao (Pro EQ & Loudness)
            </span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${showProEq ? 'rotate-180' : ''}`}
            />
          </button>
          {showProEq && (
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span>Độ ấm (180Hz)</span>
                  <span className="tabular-nums font-semibold">
                    +{project.proAudio.warmthDb.toFixed(1)} dB
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="5"
                  step="0.2"
                  value={project.proAudio.warmthDb}
                  onChange={(e) => handleProAudioChange({ warmthDb: Number(e.target.value) })}
                  className="apple-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Độ rõ (3.2kHz)</span>
                  <span className="tabular-nums font-semibold">
                    +{project.proAudio.presenceDb.toFixed(1)} dB
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="5"
                  step="0.2"
                  value={project.proAudio.presenceDb}
                  onChange={(e) => handleProAudioChange({ presenceDb: Number(e.target.value) })}
                  className="apple-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Khử chói (6.8kHz)</span>
                  <span className="tabular-nums font-semibold">
                    {project.proAudio.deEssDb.toFixed(1)} dB
                  </span>
                </div>
                <input
                  type="range"
                  min="-5"
                  max="0"
                  step="0.2"
                  value={project.proAudio.deEssDb}
                  onChange={(e) => handleProAudioChange({ deEssDb: Number(e.target.value) })}
                  className="apple-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Chuẩn Âm Lượng</span>
                  <span className="tabular-nums font-semibold">
                    {project.proAudio.loudnormTarget} LUFS
                  </span>
                </div>
                <select
                  value={project.proAudio.loudnormTarget}
                  onChange={(e) =>
                    handleProAudioChange({ loudnormTarget: Number(e.target.value) as -14 | -16 })
                  }
                  className="apple-input w-full px-2.5 py-1.5 text-xs"
                >
                  <option value={-14}>-14 LUFS (YouTube / TikTok)</option>
                  <option value={-16}>-16 LUFS (Apple Podcast)</option>
                </select>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-xs text-[var(--text-secondary)]">
            {project.fullVoiceoverDuration
              ? `Tổng thời lượng giọng đọc: ${formatSec(project.fullVoiceoverDuration)}`
              : `Sẵn sàng thu âm ${project.scenes.length} phân cảnh`}
          </div>
          <button
            type="button"
            onClick={() =>
              generateVoiceForActive(
                {
                  engine,
                  voiceId,
                  voiceLabel: selectedVoiceObj?.label || voiceId,
                  stylePrompt,
                  rate,
                  pitch,
                  vocalMastering,
                },
                outputLanguage,
                project.proAudio,
              )
            }
            disabled={busy.voicing || project.scenes.length === 0}
            className="apple-btn-primary px-6 py-2.5 text-xs flex items-center gap-2 min-h-[42px]"
          >
            {busy.voicing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang thu âm & xử lý giọng...
              </>
            ) : (
              <>
                <AudioWaveform className="w-4 h-4" />
                Tạo Giọng Đọc Toàn Bộ
              </>
            )}
          </button>
        </div>

        {/* Exclusive Apple Audio Rows (never overlap!) */}
        {project.fullVoiceoverUrl && (
          <div className="apple-inset p-4 space-y-3">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              Nghe thử giọng đọc (tự ngắt bản đang phát khi bạn chọn đoạn khác):
            </div>
            <AppleAudioRow
              id={`master-${project.id}`}
              url={project.fullVoiceoverUrl}
              title="Bản Thu Hoàn Chỉnh (Toàn bộ video)"
              duration={project.fullVoiceoverDuration}
              highlight
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {project.scenes.map(
                (s, i) =>
                  s.audioUrl && (
                    <AppleAudioRow
                      key={s.id}
                      id={`scene-${s.id}`}
                      url={s.audioUrl}
                      title={`#${i + 1} ${s.overlayHeadline}`}
                      duration={s.audioDuration}
                    />
                  ),
              )}
            </div>
          </div>
        )}
      </div>

      {/* BGM & Studio Audio Mixer */}
      <div className="apple-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold tracking-tight flex items-center gap-2">
              <Music2 className="w-4 h-4 text-[var(--accent-blue)]" />
              Nhạc Nền Sạch & Cân Bằng Âm Thanh
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Dùng nhạc nền không bản quyền và tự động nén nhỏ nhạc khi giọng review cất lên.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLyriaGenerate}
              disabled={generatingLyria || !hasGeminiKey}
              className="apple-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5"
              title={!hasGeminiKey ? 'Hệ thống AI Lumina đang tạm bảo trì' : ''}
            >
              {generatingLyria ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-amber)]" />
              )}
              Tạo Nhạc AI Lumina
            </button>
            <label className="apple-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Tải nhạc MP3
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const res = await api.uploadBgm(project.id, file, true);
                    updateProjectState(res.project, res.compliance);
                    notify('Đã tải nhạc nền riêng!', 'success');
                  } catch (err) {
                    notify(err instanceof Error ? err.message : 'Lỗi upload nhạc', 'error');
                  }
                }}
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-stretch">
          {bgmPresets.map((p) => {
            const active = project.mixConfig.bgmPreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectBgm(p.id)}
                className={`p-3 rounded-2xl text-left border transition-all h-full flex flex-col justify-between ${
                  active
                    ? 'border-[var(--accent-blue)] bg-[var(--accent-blue-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]'
                }`}
              >
                <div className="text-xs font-semibold">{p.label}</div>
                <div className="text-[10.5px] text-[var(--text-secondary)] mt-1 line-clamp-2 min-h-[28px]">
                  {p.description}
                </div>
              </button>
            );
          })}
        </div>

        <div className="apple-inset p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span>Giọng đọc</span>
                <span className="tabular-nums font-semibold">
                  {Math.round(project.mixConfig.voiceVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="1.5"
                step="0.05"
                value={project.mixConfig.voiceVolume}
                onChange={(e) => handleMixChange({ voiceVolume: Number(e.target.value) })}
                className="apple-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span>Nhạc nền sạch</span>
                <span className="tabular-nums font-semibold">
                  {Math.round(project.mixConfig.bgmVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="0.5"
                step="0.02"
                value={project.mixConfig.bgmVolume}
                onChange={(e) => handleMixChange({ bgmVolume: Number(e.target.value) })}
                className="apple-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span>Âm thanh gốc</span>
                <span
                  className={`tabular-nums font-semibold ${
                    project.mixConfig.originalAudioVolume > 0.08
                      ? 'text-[var(--accent-red)]'
                      : 'text-[var(--accent-green)]'
                  }`}
                >
                  {Math.round(project.mixConfig.originalAudioVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="0.5"
                step="0.02"
                value={project.mixConfig.originalAudioVolume}
                onChange={(e) =>
                  handleMixChange({ originalAudioVolume: Number(e.target.value) })
                }
                className="apple-slider w-full"
              />
            </div>
          </div>

          {project.mixConfig.originalAudioVolume > 0.08 && (
            <div className="flex items-center gap-2 text-xs text-[var(--accent-red)]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Cảnh báo Content ID: Giữ âm thanh gốc trên 8% dễ bị dính bản quyền nhạc. Khuyên dùng 0%.
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={project.mixConfig.autoDucking}
              onChange={(e) => handleMixChange({ autoDucking: e.target.checked })}
              className="accent-[var(--accent-blue)]"
            />
            Tự động hạ nhỏ nhạc nền khi giọng nói cất lên (Auto-Ducking)
          </label>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setActiveView('render')}
          className="apple-btn-primary px-6 py-3 text-sm flex items-center gap-2 min-h-[44px]"
        >
          Sang Bước 4: Dựng Phụ Đề & Meme
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
