import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Cpu,
  Gauge,
  Loader2,
  LogIn,
  Sparkles,
  UserPlus,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStudio } from '../context/StudioContext';
import { EASE_APPLE, SPRING_SNAPPY } from './MotionPrimitives';

export function GeminiQuickBar() {
  const { user, quota, openAuthModal } = useAuth();
  const { settings, activeProject, busy, aiOptimizeActiveProject } = useStudio();

  const aiReady = Boolean(settings?.aiBuiltInReady ?? settings?.hasGeminiKey);

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: EASE_APPLE }}
      className="mb-4 w-full min-w-0 apple-glass rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 border border-[var(--border-hairline)]"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            aiReady
              ? 'bg-[var(--accent-green-soft)] text-[var(--accent-green)]'
              : 'bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]'
          }`}
        >
          {aiReady ? <CheckCircle2 className="w-4 h-4" /> : <Cpu className="w-4 h-4" />}
        </span>

        <div className="min-w-0">
          <div className="text-xs font-semibold flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
              <span>AI Lumina Tích Hợp Sẵn</span>
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                aiReady
                  ? 'bg-[var(--accent-green-soft)] text-[var(--accent-green)]'
                  : 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
              }`}
            >
              {aiReady ? settings?.aiModelLabel || 'AI Lumina Pro • 11 Ngôn Ngữ' : 'Chế độ Tiêu Chuẩn'}
            </span>
            {quota && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]">
                {quota.planLabel}
              </span>
            )}
          </div>

          {user && quota ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Gauge className="w-3 h-3 text-[var(--accent-blue)]" />
                Hôm nay còn:{' '}
                <strong className="text-[var(--text-primary)]">
                  {quota.aiCredits.remaining}/{quota.aiCredits.limit}
                </strong>{' '}
                AI
              </span>
              <span>•</span>
              <span>
                <strong className="text-[var(--text-primary)]">
                  {quota.renders.remaining}/{quota.renders.limit}
                </strong>{' '}
                Render
              </span>
              <span>•</span>
              <span>
                <strong className="text-[var(--text-primary)]">
                  {quota.ttsPreviews.remaining}/{quota.ttsPreviews.limit}
                </strong>{' '}
                Nghe thử
              </span>
            </div>
          ) : (
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Không cần cài đặt phức tạp — đăng nhập để dùng AI Lumina & nhận hạn mức sáng tạo mỗi ngày.
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {!user ? (
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="apple-btn-primary h-8 px-3.5 text-xs flex items-center gap-1.5"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Đăng Nhập Nhận Hạn Mức</span>
          </button>
        ) : (
          <>
            {user.isGuest && (
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="apple-btn-secondary h-8 px-3 text-[11px] flex items-center gap-1 text-[var(--accent-blue)] font-semibold"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Đăng Ký (40 AI/ngày)</span>
              </button>
            )}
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
          </>
        )}
      </div>
    </motion.div>
  );
}
