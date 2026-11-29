import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, AlertTriangle, ShieldCheck, Sparkles, Film, Wand2, Loader2 } from 'lucide-react';
import { formatSec } from '../lib/api';
import { useStudio } from '../context/StudioContext';
import { AnimatedSegmentedControl, EASE_APPLE } from './MotionPrimitives';

export function CompliancePanel() {
  const {
    activeProject: project,
    compliance,
    busy,
    autoFixActiveCompliance,
    aiOptimizeActiveProject,
  } = useStudio();
  const [previewTab, setPreviewTab] = useState<'source' | 'final'>(
    project?.finalRenderUrl ? 'final' : 'source',
  );

  useEffect(() => {
    if (project?.finalRenderUrl) {
      setPreviewTab('final');
    } else {
      setPreviewTab('source');
    }
  }, [project?.id, project?.finalRenderUrl]);

  const score = compliance?.score ?? 0;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (score / 100) * circumference;

  const ringColor =
    score >= 85
      ? 'var(--accent-green)'
      : score >= 60
        ? 'var(--accent-amber)'
        : 'var(--accent-red)';

  const showFinal = previewTab === 'final' && Boolean(project?.finalRenderUrl);
  const previewUrl = showFinal ? project?.finalRenderUrl : project?.sourceUrlPath;
  const activeDuration = showFinal
    ? project?.fullVoiceoverDuration || project?.mediaInfo.duration
    : project?.mediaInfo.duration;
  const isPreviewVertical = showFinal
    ? project?.visualConfig.aspectRatio === '9:16'
    : (project?.mediaInfo.height || 0) > (project?.mediaInfo.width || 0);
  const activeAspectLabel = showFinal
    ? project?.visualConfig.aspectRatio
    : isPreviewVertical
      ? '9:16'
      : '16:9';

  return (
    <aside className="flex flex-col gap-4 sticky top-20">
      {/* Dual Video Preview Stage: Video Gốc | Thành Phẩm */}
      <div className="apple-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Film className="w-4 h-4 text-[var(--accent-blue)] shrink-0" />
            <span className="text-xs font-semibold tracking-tight text-[var(--text-secondary)] truncate">
              Xem Trước Video
            </span>
          </div>
          {project && (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] tabular-nums whitespace-nowrap shrink-0">
              {activeAspectLabel} • {formatSec(activeDuration)}
            </span>
          )}
        </div>

        {project && (
          <AnimatedSegmentedControl<'source' | 'final'>
            layoutId="compliancePreviewTab"
            columns={2}
            size="sm"
            value={showFinal ? 'final' : 'source'}
            onChange={(val) => setPreviewTab(val)}
            options={[
              { id: 'source', label: 'Video Gốc' },
              {
                id: 'final',
                label: 'Thành Phẩm',
                disabled: !project.finalRenderUrl,
              },
            ]}
          />
        )}

        {previewUrl ? (
          <div
            className={`rounded-2xl overflow-hidden bg-black flex items-center justify-center border border-[var(--border-hairline)] ${
              isPreviewVertical ? 'aspect-[9/16] max-h-[280px] mx-auto' : 'aspect-video w-full'
            }`}
          >
            <video
              key={previewUrl}
              src={`${previewUrl}#t=0.5`}
              preload="metadata"
              controls
              playsInline
              className="w-full h-full object-contain"
            />
          </div>
        ) : (
          <div className="rounded-2xl bg-[var(--bg-surface-muted)] h-[160px] flex flex-col items-center justify-center text-center px-4">
            <Film className="w-7 h-7 text-[var(--text-tertiary)] mb-2" />
            <p className="text-xs text-[var(--text-secondary)]">
              Lấy hoặc tải video vào studio để xem trước ngay tại đây
            </p>
          </div>
        )}
      </div>

      {/* Apple Health-style YPP Compliance Card */}
      <div className="apple-card p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--accent-blue)] shrink-0" />
            <h3 className="text-sm font-semibold tracking-tight">Độ An Toàn Kiếm Tiền</h3>
          </div>
          {compliance && (
            <span
              className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0"
              style={{
                backgroundColor:
                  score >= 85
                    ? 'var(--accent-green-soft)'
                    : score >= 60
                      ? 'var(--accent-amber-soft)'
                      : 'var(--accent-red-soft)',
                color: ringColor,
              }}
            >
              {compliance.grade}
            </span>
          )}
        </div>

        {compliance ? (
          <>
            <div className="flex items-center gap-4 mb-4">
              <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
                  <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke="var(--border-hairline)"
                    strokeWidth="8"
                  />
                  <motion.circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke={ringColor}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    initial={false}
                    animate={{ strokeDashoffset: dashOffset }}
                    transition={{ duration: 0.45, ease: EASE_APPLE }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold tracking-tight tabular-nums">{score}</span>
                  <span className="text-[10px] text-[var(--text-secondary)] uppercase">/ 100</span>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {compliance.summary}
              </p>
            </div>

            <div className="space-y-2 mb-4">
              {compliance.checks.map((c) => (
                <div
                  key={c.id}
                  className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[var(--bg-surface-muted)]"
                  title={c.detail}
                >
                  {c.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-[var(--accent-green)] shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[var(--accent-amber)] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium leading-snug">{c.label}</span>
                      <span className="text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0">
                        {c.score}/{c.maxScore}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">
                      {c.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2">
              {project && (
                <button
                  type="button"
                  onClick={() => aiOptimizeActiveProject()}
                  disabled={busy.optimizingAi}
                  className="w-full apple-btn-primary py-2.5 px-4 text-xs flex items-center justify-center gap-1.5"
                >
                  {busy.optimizingAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>{busy.optimizingAi ? 'AI đang cải tiến...' : 'AI Tự Cải Tiến Video'}</span>
                </button>
              )}

              {score < 100 && (
                <button
                  type="button"
                  onClick={autoFixActiveCompliance}
                  disabled={busy.fixingYpp}
                  className="w-full apple-btn-secondary py-2 px-4 text-xs flex items-center justify-center gap-1.5 text-[var(--accent-blue)]"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{busy.fixingYpp ? 'Đang tối ưu...' : 'Tự động tối ưu chuẩn YPP'}</span>
                </button>
              )}
            </div>

            <p className="mt-3 text-[10.5px] leading-relaxed text-[var(--text-tertiary)]">
              {compliance.disclaimer}
            </p>
          </>
        ) : (
          <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
            Bảng điểm an toàn bản quyền & bật kiếm tiền YPP sẽ hiển thị khi bạn mở hoặc tải video vào studio.
          </p>
        )}
      </div>
    </aside>
  );
}
