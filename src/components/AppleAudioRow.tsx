import { Pause, Play } from 'lucide-react';
import { formatSec } from '../lib/api';
import { useStudio } from '../context/StudioContext';
import { AnimatedVoiceWave } from './MotionPrimitives';

interface AppleAudioRowProps {
  id: string;
  url: string;
  title: string;
  duration?: number;
  highlight?: boolean;
}

export function AppleAudioRow({
  id,
  url,
  title,
  duration,
  highlight = false,
}: AppleAudioRowProps) {
  const {
    playingAudioId,
    audioCurrentTime,
    audioDuration,
    togglePlayAudio,
    seekAudio,
  } = useStudio();

  const isPlaying = playingAudioId === id;
  const total = isPlaying && audioDuration > 0 ? audioDuration : duration || 0;
  const progressPct = isPlaying && total > 0 ? Math.min(100, (audioCurrentTime / total) * 100) : 0;

  return (
    <div
      className={`p-3 rounded-2xl border transition-all flex items-center gap-3 min-w-0 ${
        isPlaying
          ? 'border-[var(--accent-blue)] bg-[var(--accent-blue-soft)]'
          : highlight
            ? 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
      }`}
    >
      <button
        type="button"
        onClick={() => togglePlayAudio(id, url)}
        aria-label={isPlaying ? `Tạm dừng ${title}` : `Nghe thử ${title}`}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 ${
          isPlaying
            ? 'bg-[var(--accent-blue)] text-white shadow-sm'
            : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:bg-[var(--accent-blue-soft)] hover:text-[var(--accent-blue)]'
        }`}
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold flex items-center gap-2 min-w-0">
            <AnimatedVoiceWave active={isPlaying} />
            <span className="truncate">{title}</span>
          </span>
          <span className="text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0">
            {isPlaying ? `${formatSec(audioCurrentTime)} / ` : ''}
            {formatSec(total)}
          </span>
        </div>

        <div
          role="slider"
          aria-valuemin={0}
          aria-valuemax={total || 1}
          aria-valuenow={isPlaying ? audioCurrentTime : 0}
          tabIndex={0}
          onClick={(e) => {
            if (!isPlaying || total <= 0) {
              togglePlayAudio(id, url);
              return;
            }
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            seekAudio(ratio * total);
          }}
          className="h-1.5 rounded-full bg-[var(--border-hairline)] overflow-hidden cursor-pointer"
        >
          <div
            className="h-full rounded-full bg-[var(--accent-blue)] transition-[width] duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
