import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Moon, Sun } from 'lucide-react';
import { LANGUAGE_OPTIONS, type OutputLanguage } from '../types';

export const SPRING_SNAPPY = { type: 'spring' as const, stiffness: 520, damping: 36, mass: 0.8 };
export const SPRING_SILKY = { type: 'spring' as const, stiffness: 340, damping: 30, mass: 0.9 };
export const EASE_APPLE = [0.22, 1, 0.36, 1] as const;

export function SpotlightCard({
  children,
  className = '',
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    el.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  return (
    <motion.div
      ref={ref}
      onPointerMove={handlePointerMove}
      whileHover={{ y: -2 }}
      transition={SPRING_SNAPPY}
      onClick={onClick}
      className={`apple-card cinema-spotlight ${className}`.trim()}
    >
      {children}
    </motion.div>
  );
}

export function StaggerGroup({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.045 } },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 10, scale: 0.985 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.24, ease: EASE_APPLE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface FluidPageStageProps {
  viewKey: string;
  direction: 1 | -1;
  children: ReactNode;
}

/**
 * GPU-composited directional slide+depth stage between main studio views.
 * Strictly animates transform & opacity so 60fps stays locked on mobile and desktop.
 */
export function FluidPageStage({ viewKey, direction, children }: FluidPageStageProps) {
  return (
    <AnimatePresence mode="wait" custom={direction} initial={false}>
      <motion.div
        key={viewKey}
        custom={direction}
        variants={{
          enter: (dir: 1 | -1) => ({
            opacity: 0,
            x: dir * 18,
            scale: 0.992,
          }),
          center: {
            opacity: 1,
            x: 0,
            scale: 1,
          },
          exit: (dir: 1 | -1) => ({
            opacity: 0,
            x: dir * -14,
            scale: 0.994,
          }),
        }}
        initial="enter"
        animate="center"
        exit="exit"
        transition={{ duration: 0.21, ease: EASE_APPLE }}
        style={{ willChange: 'transform, opacity' }}
        className="w-full min-w-0"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  sub?: string;
  icon?: ReactNode;
  disabled?: boolean;
}

interface AnimatedSegmentedControlProps<T extends string> {
  layoutId: string;
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (val: T) => void;
  columns?: 2 | 3 | 4;
  size?: 'sm' | 'md';
}

export function AnimatedSegmentedControl<T extends string>({
  layoutId,
  options,
  value,
  onChange,
  columns,
  size = 'md',
}: AnimatedSegmentedControlProps<T>) {
  const colsClass =
    columns === 4
      ? 'grid-cols-2 sm:grid-cols-4'
      : columns === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : columns === 2
          ? 'grid-cols-2'
          : `grid-cols-2 sm:grid-cols-${Math.min(4, options.length)}`;

  return (
    <div
      className={`grid ${colsClass} gap-1 p-1 rounded-2xl bg-[var(--bg-surface-muted)] border border-[var(--border-hairline)] w-full min-w-0 ${
        size === 'sm' ? 'min-h-[38px]' : 'min-h-[44px]'
      }`}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <motion.button
            key={opt.id}
            type="button"
            disabled={opt.disabled}
            whileTap={opt.disabled ? undefined : { scale: 0.97 }}
            onClick={() => onChange(opt.id)}
            className={`relative rounded-xl h-full ${
              size === 'sm' ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
            } font-semibold transition-colors min-w-0 flex flex-col items-center justify-center text-center leading-snug ${
              opt.disabled
                ? 'opacity-40 cursor-not-allowed text-[var(--text-tertiary)]'
                : active
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_SNAPPY}
                className="absolute inset-0 rounded-xl bg-[var(--bg-surface)] shadow-sm border border-[var(--border-hairline)]"
              />
            )}
            <span className="relative z-10 flex items-center justify-center gap-1.5 w-full min-w-0 flex-wrap">
              {opt.icon}
              <span className="break-words">{opt.label}</span>
            </span>
            {opt.sub && (
              <span className="relative z-10 text-[10px] font-normal text-[var(--text-secondary)] leading-tight mt-0.5 break-words">
                {opt.sub}
              </span>
            )}
          </motion.button>
        );
      })}
    </div>
  );
}

interface LiquidOptionChipProps {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  accent?: 'blue' | 'amber' | 'green';
  disabled?: boolean;
  className?: string;
}

export function LiquidOptionChip({
  active,
  onClick,
  children,
  accent = 'blue',
  disabled = false,
  className = '',
}: LiquidOptionChipProps) {
  const activeStyle =
    accent === 'amber'
      ? 'bg-[var(--accent-amber)] text-white border-transparent shadow-sm'
      : accent === 'green'
        ? 'bg-[var(--accent-green)] text-white border-transparent shadow-sm'
        : 'bg-[var(--accent-blue)] text-white border-transparent shadow-sm';

  return (
    <motion.button
      type="button"
      disabled={disabled}
      whileHover={disabled ? undefined : { y: -1.5 }}
      whileTap={disabled ? undefined : { scale: 0.95 }}
      transition={SPRING_SNAPPY}
      onClick={onClick}
      className={`px-3.5 py-2 rounded-full text-xs font-medium border min-h-[38px] min-w-0 inline-flex items-center gap-1.5 transition-colors leading-snug ${
        active
          ? activeStyle
          : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
      } ${disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'} ${className}`}
    >
      <AnimatePresence initial={false}>
        {active && (
          <motion.span
            initial={{ scale: 0, width: 0, opacity: 0 }}
            animate={{ scale: 1, width: 'auto', opacity: 1 }}
            exit={{ scale: 0, width: 0, opacity: 0 }}
            transition={SPRING_SNAPPY}
            className="inline-flex items-center overflow-hidden shrink-0"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
          </motion.span>
        )}
      </AnimatePresence>
      <span className="flex items-center gap-1.5 flex-wrap text-left min-w-0">{children}</span>
    </motion.button>
  );
}

interface VisualLanguagePickerProps {
  value: OutputLanguage;
  onChange: (lang: OutputLanguage) => void;
  compact?: boolean;
}

export function VisualLanguagePicker({
  value,
  onChange,
  compact = false,
}: VisualLanguagePickerProps) {
  const [expanded, setExpanded] = useState(false);
  const primaryCodes: OutputLanguage[] = ['vi-VN', 'en-US', 'en-GB', 'zh-CN', 'ja-JP', 'ko-KR'];
  const selectedIsSecondary = !primaryCodes.includes(value);
  const visibleItems =
    expanded || selectedIsSecondary
      ? LANGUAGE_OPTIONS
      : LANGUAGE_OPTIONS.filter((l) => primaryCodes.includes(l.code));
  const pillSizeClass = compact
    ? 'px-2.5 py-1.5 text-[11px] min-h-[32px]'
    : 'px-2.5 sm:px-3 py-1.5 text-[11.5px] min-h-[34px]';

  return (
    <div className="space-y-2 w-full min-w-0">
      <div className="flex flex-wrap gap-1.5 items-center">
        {visibleItems.map((lang) => {
          const active = lang.code === value;
          return (
            <motion.button
              key={lang.code}
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.95 }}
              transition={SPRING_SNAPPY}
              onClick={() => onChange(lang.code)}
              className={`relative ${pillSizeClass} rounded-full font-medium border inline-flex items-center gap-1.5 transition-colors leading-snug whitespace-nowrap ${
                active
                  ? 'bg-[var(--accent-blue)] text-white border-transparent shadow-sm'
                  : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
              }`}
            >
              <span className="text-sm leading-none">{lang.flag}</span>
              <span>{lang.label}</span>
            </motion.button>
          );
        })}

        {!selectedIsSecondary && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setExpanded((e) => !e)}
            className={`${pillSizeClass} rounded-full font-semibold border border-[var(--accent-blue)]/25 text-[var(--accent-blue)] bg-[var(--accent-blue-soft)] hover:brightness-95 inline-flex items-center gap-1 transition-all leading-snug whitespace-nowrap`}
          >
            <span>{expanded ? 'Thu gọn' : '+5 ngôn ngữ'}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
          </motion.button>
        )}
      </div>
    </div>
  );
}

export function AnimatedVoiceWave({ active }: { active: boolean }) {
  const heights = ['45%', '90%', '65%', '100%', '55%'];
  return (
    <span className="inline-flex items-end gap-[2px] h-3.5 w-4 shrink-0" aria-hidden="true">
      {heights.map((h, i) => (
        <span
          key={i}
          className={`w-[2.5px] rounded-full transition-colors ${
            active ? 'bg-[var(--accent-blue)] eq-bar' : 'bg-[var(--text-tertiary)] opacity-55'
          }`}
          style={{
            height: h,
            animationDelay: active ? `${i * 0.11}s` : undefined,
          }}
        />
      ))}
    </span>
  );
}

interface ThemeMorphButtonProps {
  darkMode: boolean;
  onToggle: (e: MouseEvent<HTMLButtonElement>) => void;
  showLabel?: boolean;
  className?: string;
}

export function ThemeMorphButton({
  darkMode,
  onToggle,
  showLabel = false,
  className = '',
}: ThemeMorphButtonProps) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.92 }}
      onClick={onToggle}
      title={darkMode ? 'Chế độ Sáng Apple' : 'Chế độ Tối Pro Studio'}
      className={className}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={darkMode ? 'sun' : 'moon'}
          initial={{ rotate: -65, scale: 0.6, opacity: 0 }}
          animate={{ rotate: 0, scale: 1, opacity: 1 }}
          exit={{ rotate: 65, scale: 0.6, opacity: 0 }}
          transition={{ duration: 0.18, ease: EASE_APPLE }}
          className="inline-flex items-center justify-center"
        >
          {darkMode ? <Sun className="w-4 h-4 text-[var(--accent-amber)]" /> : <Moon className="w-4 h-4" />}
        </motion.span>
      </AnimatePresence>
      {showLabel && <span>{darkMode ? 'Sáng' : 'Tối'}</span>}
    </motion.button>
  );
}

export function ScrollReveal({
  children,
  className = '',
  delay = 0,
  yOffset = 22,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.48, delay, ease: EASE_APPLE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedNumber({ value }: { value: number | undefined | null }) {
  const [display, setDisplay] = useState(0);
  const prevRef = useRef(0);

  useEffect(() => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return;
    const from = prevRef.current;
    const to = value;
    prevRef.current = to;
    if (from === to) {
      setDisplay(to);
      return;
    }
    const start = performance.now();
    const duration = 680;
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (p < 1) {
        raf = window.requestAnimationFrame(step);
      }
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [value]);

  if (typeof value !== 'number') return <>--</>;
  return <>{display.toLocaleString('vi-VN')}</>;
}
