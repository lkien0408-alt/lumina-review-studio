import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  KeyRound,
  Loader2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { api } from '../lib/api';
import { useStudio } from '../context/StudioContext';
import { EASE_APPLE, SPRING_SNAPPY } from './MotionPrimitives';

export function GeminiQuickBar() {
  const {
    settings,
    setSettings,
    activeProject,
    busy,
    aiOptimizeActiveProject,
    setSettingsOpen,
    notify,
  } = useStudio();

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [activating, setActivating] = useState(false);
  const [editingKey, setEditingKey] = useState(false);

  const hasKey = Boolean(settings?.hasGeminiKey);

  async function handleActivateGemini(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = apiKeyInput.trim();
    if (!cleaned) {
      notify('Vui lòng dán Gemini API Key (AIza...) trước khi kích hoạt.', 'error');
      return;
    }
    setActivating(true);
    try {
      await api.testGemini(cleaned);
      const saved = await api.saveSettings({ geminiApiKey: cleaned });
      setSettings(saved.settings);
      setApiKeyInput('');
      setEditingKey(false);
      notify('Đã kích hoạt Gemini 4 Hydrogen & Gemini 3.8 TTS thành công!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Key Gemini không hợp lệ hoặc bị từ chối.', 'error');
    } finally {
      setActivating(false);
    }
  }

  return (
    <div className="mb-4 w-full min-w-0">
      <AnimatePresence mode="wait" initial={false}>
        {hasKey && !editingKey ? (
          <motion.div
            key="gemini-active-ribbon"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_APPLE }}
            className="apple-glass rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 border border-[var(--accent-green)]/25"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-xl bg-[var(--accent-green-soft)] text-[var(--accent-green)] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold flex items-center gap-1.5 flex-wrap">
                  <span>Gemini 4 AI Đang Hoạt Động</span>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]">
                    {settings?.geminiKeyPreview}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Tự xem video thật, viết kịch bản tự nhiên & giọng đọc 3.8 TTS biểu cảm cao.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeProject && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  disabled={busy.optimizingAi}
                  onClick={() => aiOptimizeActiveProject()}
                  className="apple-btn-primary h-8 px-3.5 text-xs flex items-center gap-1.5"
                >
                  {busy.optimizingAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>{busy.optimizingAi ? 'Đang tối ưu...' : 'AI Tự Cải Tiến Dự Án'}</span>
                </motion.button>
              )}
              <button
                type="button"
                onClick={() => setEditingKey(true)}
                className="apple-btn-secondary h-8 px-3 text-[11px] flex items-center justify-center"
              >
                Đổi Key
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="gemini-setup-bar"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_APPLE }}
            className="apple-card p-3.5 sm:p-4 border border-[var(--accent-blue)]/25 bg-gradient-to-r from-[var(--accent-blue-soft)]/50 via-[var(--bg-surface)] to-[var(--bg-surface)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0071E3] to-[#5856D6] text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5 sm:mt-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold tracking-tight leading-snug">
                    {editingKey ? 'Cập Nhật Gemini API Key Mới' : 'Kích Hoạt Gemini 4 AI Để Phân Tích Video Thông Minh'}
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                    Khi có Key, Gemini 4 trực tiếp xem khung hình video Trung/Quốc tế để viết hook cuốn, giọng 3.8 TTS tự nhiên & tối ưu CTR cao.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {editingKey && (
                  <button
                    type="button"
                    onClick={() => setEditingKey(false)}
                    className="apple-btn-secondary h-7 px-2.5 text-[11px] flex items-center justify-center"
                  >
                    Hủy
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCollapsed((c) => !c)}
                  className="apple-btn-secondary h-7 px-2.5 text-[11px] flex items-center gap-1 whitespace-nowrap"
                >
                  {collapsed ? (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Mở</span>
                    </>
                  ) : (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Thu gọn</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {!collapsed && (
              <form onSubmit={handleActivateGemini} className="mt-3 flex flex-col lg:flex-row gap-2">
                <div className="relative flex-1 min-w-0">
                  <KeyRound className="w-3.5 h-3.5 text-[var(--text-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="Dán Gemini API Key (AIza...)"
                    className="apple-input w-full h-10 pl-9 pr-3 text-xs"
                  />
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  <button
                    type="submit"
                    disabled={activating}
                    className="apple-btn-primary w-full sm:w-auto h-10 px-4 text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    {activating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{activating ? 'Đang kiểm tra...' : 'Lưu & Kích Hoạt Gemini 4'}</span>
                  </button>
                  <div className="grid grid-cols-2 lg:flex gap-2">
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="apple-btn-secondary h-10 px-3 text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap"
                    >
                      <span>Lấy Key Miễn Phí</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="apple-btn-secondary h-10 px-3 text-[11px] flex items-center justify-center whitespace-nowrap"
                    >
                      Cài đặt khác
                    </button>
                  </div>
                </div>
              </form>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
