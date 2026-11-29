import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Sparkles,
  Plus,
  Trash2,
  Wand2,
  Loader2,
  Scissors,
  ArrowRight,
  AlertTriangle,
  Languages,
  SmilePlus,
  Volume2,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../lib/api';
import { useStudio } from '../context/StudioContext';
import {
  AnimatedSegmentedControl,
  EASE_APPLE,
  LiquidOptionChip,
  VisualLanguagePicker,
} from './MotionPrimitives';
import {
  NICHE_OPTIONS,
  type AspectRatio,
  type EmotionType,
  type MemeAsset,
  type MemePosition,
  type MemeSfxId,
  type NicheType,
  type OutputLanguage,
  type SceneItem,
  type SfxPreset,
  type ToneType,
} from '../types';

const TONES: Array<{ id: ToneType; label: string }> = [
  { id: 'friendly', label: 'Gần gũi, tự nhiên' },
  { id: 'witty', label: 'Hài hước, bắt meme' },
  { id: 'deep_analysis', label: 'Phân tích công tâm' },
  { id: 'cinematic', label: 'Truyền cảm, sâu lắng' },
];

const EMOTIONS: Array<{ id: EmotionType; label: string }> = [
  { id: 'warm', label: 'Ấm áp' },
  { id: 'excited', label: 'Hào hứng' },
  { id: 'curious', label: 'Gây tò mò' },
  { id: 'critical', label: 'Phân tích' },
  { id: 'reflective', label: 'Suy ngẫm' },
  { id: 'neutral', label: 'Tự nhiên' },
];

export function ScriptStep() {
  const {
    activeProject: project,
    settings,
    busy,
    generateScriptForActive,
    aiOptimizeActiveProject,
    lastAiReport,
    updateProjectState,
    setActiveView,
    notify,
  } = useStudio();

  if (!project) return null;

  const hasGeminiKey = Boolean(settings?.hasGeminiKey);
  const [outputLanguage, setOutputLanguage] = useState<OutputLanguage>(
    project.outputLanguage || 'vi-VN',
  );
  const [niche, setNiche] = useState<NicheType>(project.niche);
  const [tone, setTone] = useState<ToneType>(project.tone);
  const [targetFormat, setTargetFormat] = useState<AspectRatio>(project.targetFormat);
  const [customAngle, setCustomAngle] = useState('');
  const [useVocalTags, setUseVocalTags] = useState(hasGeminiKey);
  const [autoInsertMemes, setAutoInsertMemes] = useState(true);
  const [saving, setSaving] = useState(false);
  const [humanizingId, setHumanizingId] = useState<string | null>(null);
  const [scenes, setScenes] = useState<SceneItem[]>(project.scenes);

  const [memes, setMemes] = useState<MemeAsset[]>([]);
  const [reactionPresets, setReactionPresets] = useState<string[]>([]);
  const [sfxPresets, setSfxPresets] = useState<SfxPreset[]>([]);

  const projectKey = `${project.id}:${project.scenes.length}:${project.updatedAt}`;
  const [lastSyncKey, setLastSyncKey] = useState(projectKey);
  if (projectKey !== lastSyncKey) {
    setLastSyncKey(projectKey);
    setScenes(project.scenes);
    setNiche(project.niche);
    setTone(project.tone);
    setTargetFormat(project.targetFormat);
    setOutputLanguage(project.outputLanguage || 'vi-VN');
  }

  useEffect(() => {
    api
      .listMemes(outputLanguage)
      .then((res) => {
        setMemes(res.memes);
        setReactionPresets(res.reactionPresets);
        setSfxPresets(res.sfxPresets);
      })
      .catch(() => {});
  }, [outputLanguage]);

  async function persistScenes(nextScenes: SceneItem[], showToast = false) {
    if (!project) return;
    setScenes(nextScenes);
    setSaving(true);
    try {
      const res = await api.patchProject(project.id, {
        outputLanguage,
        niche,
        tone,
        targetFormat,
        visualConfig: { ...project.visualConfig, aspectRatio: targetFormat },
        scenes: nextScenes.map((s, idx) => ({ ...s, order: idx + 1 })),
      });
      updateProjectState(res.project, res.compliance);
      if (showToast) notify('Đã lưu kịch bản.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi lưu kịch bản', 'error');
    } finally {
      setSaving(false);
    }
  }

  function updateSceneField<K extends keyof SceneItem>(id: string, key: K, val: SceneItem[K]) {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, [key]: val } : s)));
  }

  function appendVocalCue(sceneId: string, cue: string) {
    const next = scenes.map((s) =>
      s.id === sceneId ? { ...s, narration: `${s.narration.trim()} ${cue}`.trim() } : s,
    );
    setScenes(next);
  }

  async function handleHumanize(scene: SceneItem) {
    setHumanizingId(scene.id);
    try {
      const res = await api.humanizeLine(scene.narration, tone, outputLanguage);
      const next = scenes.map((s) => (s.id === scene.id ? { ...s, narration: res.text } : s));
      await persistScenes(next, false);
      notify('Đã làm mượt câu thoại tự nhiên!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi làm mượt câu thoại', 'error');
    } finally {
      setHumanizingId(null);
    }
  }

  function handleAddScene() {
    if (!project) return;
    const lastEnd = scenes.length > 0 ? scenes[scenes.length - 1].clipEnd : 0;
    const maxDur = Math.max(6, project.mediaInfo.duration || 18);
    const start = Math.min(maxDur - 2, lastEnd);
    const end = Math.min(maxDur, start + 4);
    const next: SceneItem[] = [
      ...scenes,
      {
        id: crypto.randomUUID(),
        order: scenes.length + 1,
        clipStart: Math.round(start * 10) / 10,
        clipEnd: Math.round(end * 10) / 10,
        narration:
          outputLanguage === 'vi-VN'
            ? 'Điểm thú vị tiếp theo nằm ngay ở chi tiết cận cảnh này.'
            : 'Take a closer look at the next standout detail right here.',
        emotion: 'warm',
        overlayHeadline: `Highlight #${scenes.length + 1}`,
        editorialAngle: 'Nhận xét bổ sung',
        memePosition: 'top_right',
        sfx: 'none',
      },
    ];
    persistScenes(next);
  }

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* AI Generator Config Card */}
      <div className="apple-card p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex-1 min-w-[240px]">
            <h2 className="text-xl font-bold tracking-tight">2. Kịch Bản Review & Chèn Meme</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Chuyển thể nội dung sang 11 ngôn ngữ tự nhiên, tự cắt đoạn ngắn &lt;= 5.5s và thêm chữ/sticker Meme + hiệu ứng âm thanh.
            </p>
          </div>
          <div className="w-full sm:w-[230px] shrink-0">
            <AnimatedSegmentedControl<AspectRatio>
              layoutId="scriptFormatControl"
              columns={2}
              size="sm"
              value={targetFormat}
              onChange={setTargetFormat}
              options={[
                { id: '9:16', label: '9:16 Shorts' },
                { id: '16:9', label: '16:9 YouTube' },
              ]}
            />
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              <Languages className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
              Ngôn ngữ xuất bản
            </label>
            <VisualLanguagePicker
              compact
              value={outputLanguage}
              onChange={setOutputLanguage}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Chủ đề nội dung
            </label>
            <select
              value={niche}
              onChange={(e) => setNiche(e.target.value as NicheType)}
              className="apple-input w-full px-3.5 py-2.5 text-xs font-medium min-h-[42px]"
            >
              {NICHE_OPTIONS.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
            Văn phong người dẫn
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {TONES.map((t) => (
              <LiquidOptionChip
                key={t.id}
                active={tone === t.id}
                onClick={() => setTone(t.id)}
                className="w-full justify-start"
              >
                <span className="truncate">{t.label}</span>
              </LiquidOptionChip>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <input
            type="text"
            value={customAngle}
            onChange={(e) => setCustomAngle(e.target.value)}
            placeholder="Góc nhìn riêng (so sánh giá, soi lỗi...)"
            className="apple-input lg:col-span-6 w-full h-10 px-3.5 text-xs"
          />
          <div className="lg:col-span-6 flex flex-wrap sm:flex-nowrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={useVocalTags}
                onChange={(e) => setUseVocalTags(e.target.checked)}
                className="rounded accent-[var(--accent-blue)]"
              />
              Chèn nhịp thở (&lt;short pause&gt;)
            </label>
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={autoInsertMemes}
                onChange={(e) => setAutoInsertMemes(e.target.checked)}
                className="rounded accent-[var(--accent-blue)]"
              />
              Tự gợi ý Meme & SFX cao trào
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-xs text-[var(--text-secondary)]">
            {hasGeminiKey ? (
              <span className="text-[var(--accent-green)] font-medium">
                ● Gemini 4 Hydrogen sẵn sàng phân tích đa phương tiện
              </span>
            ) : (
              <span>● Bộ biên tập kịch bản đa ngôn ngữ sẵn sàng</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {scenes.length > 0 && (
              <button
                type="button"
                onClick={() => aiOptimizeActiveProject()}
                disabled={busy.optimizingAi}
                className="apple-btn-secondary px-4 py-2.5 text-xs flex items-center gap-1.5 min-h-[42px] text-[var(--accent-blue)]"
              >
                {busy.optimizingAi ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5" />
                )}
                <span>{busy.optimizingAi ? 'Đang tự tối ưu...' : 'AI Tự Cải Tiến Hook & YPP'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                generateScriptForActive({
                  niche,
                  tone,
                  targetFormat,
                  outputLanguage,
                  customAngle,
                  useVocalTags,
                  autoInsertMemes,
                })
              }
              disabled={busy.scripting}
              className="apple-btn-primary px-5 py-2.5 text-xs flex items-center gap-2 min-h-[42px]"
            >
              {busy.scripting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang viết kịch bản...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{scenes.length > 0 ? 'Viết Lại Kịch Bản' : 'Phân Tích & Viết Kịch Bản'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {lastAiReport && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: EASE_APPLE }}
              className="apple-inset p-3.5 border border-[var(--accent-blue)]/30 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[var(--accent-blue)] flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5" />
                  {lastAiReport.usedAi ? 'Gemini 4 đã tối ưu kịch bản' : 'Tối ưu thông minh đã áp dụng'}
                </span>
                <span className="font-bold text-[var(--accent-green)] tabular-nums">
                  YPP {lastAiReport.scoreBefore} → {lastAiReport.scoreAfter}/100 • +{lastAiReport.retentionBoostPct}% giữ chân
                </span>
              </div>
              <ul className="space-y-1 text-[11px]">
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

      {/* Beat-by-beat Scene Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold tracking-tight">
            Dòng Thời Gian Phân Cảnh ({scenes.length} đoạn)
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAddScene}
              className="apple-btn-secondary px-3.5 py-1.5 text-xs flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm cảnh
            </button>
            <button
              type="button"
              onClick={() => persistScenes(scenes, true)}
              disabled={saving}
              className="apple-btn-secondary px-3.5 py-1.5 text-xs"
            >
              {saving ? 'Đang lưu...' : 'Lưu kịch bản'}
            </button>
          </div>
        </div>

        {scenes.length === 0 ? (
          <div className="apple-card p-8 text-center">
            <p className="text-sm font-medium">Chưa có phân cảnh review nào</p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Bấm nút <strong>Phân Tích & Viết Kịch Bản</strong> phía trên để khởi tạo tự động.
            </p>
          </div>
        ) : (
          scenes.map((scene, idx) => {
            const segDur = Math.max(0, scene.clipEnd - scene.clipStart);
            const tooLong = segDur > 6.0;
            return (
              <div key={scene.id} className="apple-card p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-1 min-w-[220px]">
                    <span className="w-7 h-7 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] text-xs font-bold flex items-center justify-center tabular-nums shrink-0">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={scene.overlayHeadline}
                      onChange={(e) =>
                        updateSceneField(scene.id, 'overlayHeadline', e.target.value)
                      }
                      onBlur={() => persistScenes(scenes)}
                      placeholder="Tiêu đề thẻ Apple..."
                      className="apple-input h-8 px-3 text-xs font-semibold flex-1 min-w-[160px]"
                    />
                    <input
                      type="text"
                      value={scene.scoreTag || ''}
                      onChange={(e) => updateSceneField(scene.id, 'scoreTag', e.target.value)}
                      onBlur={() => persistScenes(scenes)}
                      placeholder="Điểm (8.5/10)"
                      className="apple-input h-8 px-2.5 text-xs w-28 shrink-0"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs shrink-0">
                    <span className="text-[var(--text-secondary)]">Cắt:</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max={project.mediaInfo.duration}
                      value={scene.clipStart}
                      onChange={(e) =>
                        updateSceneField(scene.id, 'clipStart', Number(e.target.value))
                      }
                      onBlur={() => persistScenes(scenes)}
                      className="apple-input w-[72px] px-2 py-1 text-xs text-center tabular-nums"
                    />
                    <span>→</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max={project.mediaInfo.duration}
                      value={scene.clipEnd}
                      onChange={(e) =>
                        updateSceneField(scene.id, 'clipEnd', Number(e.target.value))
                      }
                      onBlur={() => persistScenes(scenes)}
                      className="apple-input w-[72px] px-2 py-1 text-xs text-center tabular-nums"
                    />
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                        tooLong
                          ? 'bg-[var(--accent-red-soft)] text-[var(--accent-red)]'
                          : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {segDur.toFixed(1)}s
                    </span>
                    {tooLong && (
                      <button
                        type="button"
                        onClick={() => {
                          const clamped = scenes.map((s) =>
                            s.id === scene.id
                              ? { ...s, clipEnd: Math.round((s.clipStart + 5.5) * 10) / 10 }
                              : s,
                          );
                          persistScenes(clamped);
                        }}
                        className="text-[11px] text-[var(--accent-red)] hover:underline flex items-center gap-1"
                      >
                        <Scissors className="w-3 h-3" />
                        Cắt &lt;=5.5s
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => persistScenes(scenes.filter((s) => s.id !== scene.id))}
                      className="p-1.5 rounded-full text-[var(--text-tertiary)] hover:text-[var(--accent-red)]"
                      title="Xóa cảnh"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {tooLong && (
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--accent-red)]">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Đoạn trích vượt 6 giây — nên cắt về &lt;= 5.5s để đảm bảo chuẩn YPP.
                  </div>
                )}

                <textarea
                  rows={2}
                  value={scene.narration}
                  onChange={(e) => updateSceneField(scene.id, 'narration', e.target.value)}
                  onBlur={() => persistScenes(scenes)}
                  className="apple-input w-full px-3.5 py-2.5 text-sm leading-relaxed"
                />

                {/* Meme Reaction & SFX Bar */}
                <div className="apple-inset p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div>
                    <label className="flex items-center gap-1 text-[10.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      <SmilePlus className="w-3 h-3 text-[var(--accent-amber)]" />
                      Chữ Meme bật nổi
                    </label>
                    <input
                      type="text"
                      list={`meme-presets-${scene.id}`}
                      value={scene.memeText || ''}
                      onChange={(e) => updateSceneField(scene.id, 'memeText', e.target.value)}
                      onBlur={() => persistScenes(scenes)}
                      placeholder="VD: PLOT TWIST ⚡"
                      className="apple-input w-full px-2.5 py-1.5 text-xs"
                    />
                    <datalist id={`meme-presets-${scene.id}`}>
                      {reactionPresets.map((rp) => (
                        <option key={rp} value={rp} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      Sticker Meme ảnh
                    </label>
                    <select
                      value={scene.memeImageId || ''}
                      onChange={(e) => {
                        const chosen = memes.find((m) => m.id === e.target.value);
                        const next = scenes.map((s) =>
                          s.id === scene.id
                            ? {
                                ...s,
                                memeImageId: chosen?.id,
                                memeImagePath: chosen?.filePath,
                                memeImageUrl: chosen?.url,
                              }
                            : s,
                        );
                        persistScenes(next);
                      }}
                      className="apple-input w-full px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Không chèn ảnh</option>
                      {memes.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      Vị trí Meme
                    </label>
                    <select
                      value={scene.memePosition || 'top_right'}
                      onChange={(e) => {
                        const next = scenes.map((s) =>
                          s.id === scene.id
                            ? { ...s, memePosition: e.target.value as MemePosition }
                            : s,
                        );
                        persistScenes(next);
                      }}
                      className="apple-input w-full px-2.5 py-1.5 text-xs"
                    >
                      <option value="top_right">Góc trên phải</option>
                      <option value="top_left">Góc trên trái</option>
                      <option value="bottom_right">Góc dưới phải</option>
                      <option value="center_pop">Giữa màn hình</option>
                    </select>
                  </div>

                  <div>
                    <label className="flex items-center gap-1 text-[10.5px] font-semibold text-[var(--text-secondary)] mb-1">
                      <Volume2 className="w-3 h-3 text-[var(--accent-blue)]" />
                      Âm thanh hiệu ứng (SFX)
                    </label>
                    <select
                      value={scene.sfx || 'none'}
                      onChange={(e) => {
                        const next = scenes.map((s) =>
                          s.id === scene.id
                            ? { ...s, sfx: e.target.value as MemeSfxId }
                            : s,
                        );
                        persistScenes(next);
                      }}
                      className="apple-input w-full px-2.5 py-1.5 text-xs"
                    >
                      {sfxPresets.map((sf) => (
                        <option key={sf.id} value={sf.id}>
                          {sf.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[var(--text-secondary)] mr-1">Cảm xúc:</span>
                    <select
                      value={scene.emotion}
                      onChange={(e) => {
                        const next = scenes.map((s) =>
                          s.id === scene.id
                            ? { ...s, emotion: e.target.value as EmotionType }
                            : s,
                        );
                        persistScenes(next);
                      }}
                      className="apple-input px-2.5 py-1 text-xs"
                    >
                      {EMOTIONS.map((em) => (
                        <option key={em.id} value={em.id}>
                          {em.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => appendVocalCue(scene.id, '<short pause>')}
                      className="px-2.5 py-1 rounded-full text-[11px] bg-[var(--bg-surface-muted)] hover:bg-[var(--border-hairline)] text-[var(--text-secondary)]"
                    >
                      + Ngắt hơi
                    </button>
                    <button
                      type="button"
                      onClick={() => appendVocalCue(scene.id, '<breath>')}
                      className="px-2.5 py-1 rounded-full text-[11px] bg-[var(--bg-surface-muted)] hover:bg-[var(--border-hairline)] text-[var(--text-secondary)]"
                    >
                      + Lấy hơi
                    </button>
                    <button
                      type="button"
                      onClick={() => appendVocalCue(scene.id, '<chuckle>')}
                      className="px-2.5 py-1 rounded-full text-[11px] bg-[var(--bg-surface-muted)] hover:bg-[var(--border-hairline)] text-[var(--text-secondary)]"
                    >
                      + Cười khẽ
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleHumanize(scene)}
                    disabled={humanizingId === scene.id}
                    className="apple-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
                  >
                    {humanizingId === scene.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
                    )}
                    Làm mượt câu thoại
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {scenes.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setActiveView('voice')}
            className="apple-btn-primary px-6 py-3 text-sm flex items-center gap-2 min-h-[44px]"
          >
            Sang Bước 3: Giọng Đọc Đa Ngôn Ngữ
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
