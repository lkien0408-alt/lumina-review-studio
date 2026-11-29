import { useEffect, useRef, useState } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  Clapperboard,
  Cpu,
  Globe2,
  LogIn,
  Mic2,
  Play,
  Radar,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStudio } from '../context/StudioContext';
import { api } from '../lib/api';
import type { PublicStats } from '../types';
import { AnimatedNumber, ScrollReveal, SPRING_SNAPPY, SpotlightCard } from './MotionPrimitives';
import { ThreeHeroStage, ThreeWavePortalCanvas } from './ThreeHomeScenes';
import { ThreeStudioCanvas } from './ThreeStudioCanvas';

interface StoryStep {
  num: string;
  title: string;
  subtitle: string;
  desc: string;
  bullets: string[];
  badge: string;
  accent: string;
  icon: typeof Radar;
  hudTitle: string;
  hudMetric: string;
  previewImage: string;
}

const STORY_STEPS: StoryStep[] = [
  {
    num: '01',
    title: 'Săn Video Triệu View Đa Quốc Gia',
    subtitle: 'Douyin • Bilibili • YouTube • TikTok',
    desc: 'Quét trực tiếp xu hướng công nghệ, ẩm thực, gia dụng, phim ngắn từ Trung Quốc, Mỹ, Nhật, Hàn rồi nhập nhanh vào Studio chỉ với 1 đường link.',
    bullets: ['Xem trước hình ảnh mượt mà', 'Quản lý nguồn tải an toàn', 'Lọc theo khu vực & độ dài'],
    badge: 'Bước 01 • Khám Phá Nguồn',
    accent: '#06B6D4',
    icon: Radar,
    hudTitle: 'Quét Trend Toàn Cầu',
    hudMetric: 'CN • US • JP • KR • VN',
    previewImage: '/showcase/step-global-radar.jpg?v=20261130',
  },
  {
    num: '02',
    title: 'AI Lumina Tích Hợp Sẵn — Sáng Tạo Tức Thì',
    subtitle: 'AI Lumina phân tích trực tiếp khung hình thật',
    desc: 'Đăng nhập là dùng ngay động cơ AI Lumina cao cấp được tích hợp sẵn. Hệ thống tự xem video gốc, viết Hook 3 giây cuốn hút và chèn Meme/SFX đúng nhịp.',
    bullets: ['Bắt đầu ngay sau khi đăng nhập', 'Phản biện độc lập tránh trùng lặp', 'Hạn mức minh bạch theo tài khoản'],
    badge: 'Bước 02 • AI Lumina Kịch Bản',
    accent: '#7C3AED',
    icon: Sparkles,
    hudTitle: 'Kịch Bản AI Tự Nhiên',
    hudMetric: 'AI Lumina • Sáng tạo tức thì',
    previewImage: '/showcase/hero-studio-cinema.jpg?v=20261130',
  },
  {
    num: '03',
    title: 'Lồng Tiếng 11 Ngôn Ngữ & Nghe Thử Ngay',
    subtitle: 'AI Lumina Voice + Neural Studio -14 LUFS',
    desc: 'Bấm nghe thử ngay từng chất giọng trước khi chọn. Hỗ trợ đầy đủ 11 ngôn ngữ kèm EQ làm ấm giọng, Auto-Ducking nhạc nền mượt như phòng thu.',
    bullets: ['Nghe trước mẫu giọng tức thì', 'Sulafat, Achird, Hoài My, Nam Minh...', 'Khử gắt S/SH & chuẩn -14 LUFS'],
    badge: 'Bước 03 • Giọng Đọc Biểu Cảm',
    accent: '#10B981',
    icon: Mic2,
    hudTitle: 'Giọng Đọc 11 Ngôn Ngữ',
    hudMetric: 'Nghe thử tức thì • -14 LUFS',
    previewImage: '/showcase/step-voice-studio.jpg?v=20261130',
  },
  {
    num: '04',
    title: 'Dựng Video Đám Mây Mượt Mà & Tự Đăng Kênh',
    subtitle: 'Chuẩn YPP 95+ • Khung Editorial • Phụ đề Viral Bold',
    desc: 'Hệ thống dựng phim đám mây siêu mượt, chuyển cảnh và tiêu đề hiển thị sắc nét không giật hình. Tự động kiểm định YPP và xuất bản YouTube / TikTok.',
    bullets: ['Chuyển cảnh & tiêu đề siêu mượt', 'Hỗ trợ 9:16 dọc & 16:9 ngang', 'Đặt lịch tự động Auto-Pilot'],
    badge: 'Bước 04 • Xuất Bản Chuẩn YPP',
    accent: '#0071E3',
    icon: Clapperboard,
    hudTitle: 'Xuất Video Sắc Nét',
    hudMetric: 'Mượt mà HD • Chuẩn YPP 95+',
    previewImage: '/showcase/hero-studio-cinema.jpg?v=20261130',
  },
  {
    num: '05',
    title: 'Lumina Connect — Cộng Đồng, Call & Live HD',
    subtitle: 'Thảo luận 24/7 • Chia sẻ Màn hình + Cam PiP',
    desc: 'Đăng bài chia sẻ công thức Studio, nhắn tin Messenger, gọi Video 1-1 và phát Livestream trực tiếp sắc nét cùng cộng đồng Creator sôi nổi 24/7.',
    bullets: ['Livestream Camera, Màn hình & Màn+Cam', 'Gọi Video 1-1 & Phòng nhóm 6 người', 'Lưu trữ dự án & lịch sử đồng bộ'],
    badge: 'Bước 05 • Kết Nối Sáng Tạo',
    accent: '#EF4444',
    icon: Radio,
    hudTitle: 'Phát Sóng & Gọi Video HD',
    hudMetric: 'Trực tiếp HD • Cộng đồng 24/7',
    previewImage: '/showcase/step-live-connect.jpg?v=20261130',
  },
];

function AutoPauseVideo({
  src,
  poster,
  className,
}: {
  src: string;
  poster: string;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    let inView = true;

    const sync = () => {
      if (inView && !document.hidden) {
        el.play().catch(() => {});
      } else {
        el.pause();
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        inView = Boolean(entries[0]?.isIntersecting);
        sync();
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    document.addEventListener('visibilitychange', sync);

    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return (
    <video
      ref={videoRef}
      src={src}
      poster={poster}
      autoPlay
      loop
      muted
      playsInline
      preload="metadata"
      className={className}
    />
  );
}

export function ScrollytellingLanding() {
  const { user, openAuthModal } = useAuth();
  const { darkMode, setActiveView } = useStudio();

  const [activeStep, setActiveStep] = useState(0);
  const [stats, setStats] = useState<PublicStats | null>(null);

  const heroScrollRatioRef = useRef(0);
  const stepTrackProgressRef = useRef(0);
  const heroRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const spineFillRef = useRef<HTMLDivElement | null>(null);
  const progressLabelRef = useRef<HTMLSpanElement | null>(null);
  const stepRefs = useRef<Array<HTMLDivElement | null>>([]);

  // Continuous page-wide GPU scroll choreography
  const { scrollYProgress } = useScroll();
  const smoothPageScroll = useSpring(scrollYProgress, { stiffness: 180, damping: 28, mass: 0.35 });
  const heroCinemaParallaxY = useTransform(smoothPageScroll, [0, 0.35], [0, -28]);
  const heroPhoneParallaxY = useTransform(smoothPageScroll, [0, 0.35], [0, 24]);

  useEffect(() => {
    api
      .getPublicStats()
      .then((s) => setStats(s))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      const heroEl = heroRef.current;
      if (heroEl) {
        const hRect = heroEl.getBoundingClientRect();
        heroScrollRatioRef.current = Math.max(
          0,
          Math.min(1, -hRect.top / Math.max(1, hRect.height)),
        );
      }

      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const totalTravel = Math.max(1, el.offsetHeight - window.innerHeight * 0.55);
      const passed = window.innerHeight * 0.35 - rect.top;
      const pct = Math.max(0, Math.min(1, passed / totalTravel));
      stepTrackProgressRef.current = pct;
      const pctInt = Math.round(pct * 100);
      if (spineFillRef.current) {
        spineFillRef.current.style.height = `${Math.max(12, pctInt)}%`;
      }
      if (progressLabelRef.current) {
        progressLabelRef.current.textContent = `${pctInt}% tiến trình`;
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateProgress);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    updateProgress();

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.stepIndex || 0);
            setActiveStep(idx);
          }
        }
      },
      { rootMargin: '-32% 0px -38% 0px', threshold: 0.25 },
    );

    for (const node of stepRefs.current) {
      if (node) io.observe(node);
    }

    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
      io.disconnect();
    };
  }, []);

  function scrollToStep(idx: number) {
    setActiveStep(idx);
    stepRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  const currentStep = STORY_STEPS[activeStep] || STORY_STEPS[0];
  const CurrentIcon = currentStep.icon;

  return (
    <div className="space-y-12 sm:space-y-16 pb-8 relative">
      {/* Top Scroll Progress Ribbon */}
      <motion.div
        style={{ scaleX: smoothPageScroll, transformOrigin: '0% 50%' }}
        className="fixed top-[56px] left-0 right-0 h-[3px] z-30 bg-gradient-to-r from-[#06B6D4] via-[#6366F1] to-[#EC4899] pointer-events-none"
      />

      {/* 1. Pro-Max Cinema Hero (Three.js Stage + Live Showcase Videos) */}
      <section
        ref={heroRef}
        className="relative rounded-[28px] overflow-hidden border border-white/15 bg-gradient-to-br from-slate-950 via-[#0C142B] to-[#1B1446] text-white shadow-[var(--shadow-float)] p-6 sm:p-10 lg:p-12"
      >
        {/* Interactive Three.js Cinema Aperture Backdrop */}
        <div className="absolute inset-0 z-0 opacity-90">
          <ThreeHeroStage scrollRatioRef={heroScrollRatioRef} />
        </div>
        <div
          className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-slate-950/92 via-slate-950/70 to-transparent"
          aria-hidden="true"
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Headline & CTAs */}
          <div className="lg:col-span-7 space-y-5">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="inline-flex flex-wrap items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-sky-300 text-xs font-bold"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              <span>AI Lumina Tích Hợp Sẵn • Kịch Bản Đa Ngôn Ngữ • Dựng Video Chuẩn YPP</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.06 }}
              className="text-3xl sm:text-5xl lg:text-[52px] font-extrabold tracking-tight leading-[1.09]"
            >
              Biến Mọi Video Xu Hướng Thành{' '}
              <span className="bg-gradient-to-r from-[#38BDF8] via-[#A78BFA] to-[#F472B6] bg-clip-text text-transparent lumina-shimmer-text">
                Review Chuẩn Điện Ảnh
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.12 }}
              className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed"
            >
              Quy trình sáng tạo hoàn chỉnh từ A đến Z: săn clip đa quốc gia, AI Lumina viết kịch bản 11 ngôn ngữ, nghe thử giọng đọc tức thì, dựng phim mượt mà và kết nối cộng đồng Creator qua Livestream & Video Call HD.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.18 }}
              className="flex flex-wrap items-center gap-3 pt-1"
            >
              {user ? (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => setActiveView('express')}
                  className="apple-btn-primary h-11 px-6 text-sm font-bold flex items-center gap-2 shadow-lg"
                >
                  <Zap className="w-4 h-4" />
                  <span>Mở AI Lumina Studio</span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => openAuthModal('register')}
                  className="apple-btn-primary h-11 px-6 text-sm font-bold flex items-center gap-2 shadow-lg"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Đăng Nhập / Tạo Tài Khoản (40 AI/ngày)</span>
                </motion.button>
              )}

              <button
                type="button"
                onClick={() => setActiveView('community')}
                className="h-11 px-5 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white text-sm font-semibold flex items-center gap-2 transition-colors"
              >
                <Users className="w-4 h-4 text-sky-400" />
                <span>Khám Phá Cộng Đồng</span>
              </button>

              <button
                type="button"
                onClick={() => scrollToStep(0)}
                className="h-11 px-4 rounded-full text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5"
              >
                <span>Kéo xuống 5 bước</span>
                <ArrowDown className="w-3.5 h-3.5 animate-bounce" />
              </button>
            </motion.div>
          </div>

          {/* Right Live Floating Cinema & Vertical Reel Videos */}
          <div className="lg:col-span-5 relative py-4 flex items-center justify-center">
            <motion.div
              style={{ y: heroCinemaParallaxY }}
              className="relative w-full max-w-[440px]"
            >
              {/* Widescreen 16:9 Cinema Loop */}
              <div className="lumina-float-slow rounded-2xl overflow-hidden border border-white/20 bg-slate-900 shadow-2xl aspect-video relative">
                <AutoPauseVideo
                  src="/showcase/studio-cinema.mp4?v=20261130"
                  poster="/showcase/hero-studio-cinema.jpg?v=20261130"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-[10px] font-bold text-sky-300 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  16:9 Cinema Studio
                </div>
              </div>

              {/* Overlapping Floating 9:16 Vertical Shorts Preview */}
              <motion.div
                style={{ y: heroPhoneParallaxY }}
                className="lumina-float-delayed hidden sm:block absolute -bottom-7 -left-6 w-[112px] aspect-[9/16] rounded-2xl overflow-hidden border-2 border-white/30 bg-slate-950 shadow-[0_18px_40px_rgba(0,0,0,0.65)]"
              >
                <AutoPauseVideo
                  src="/showcase/reel-vertical.mp4?v=20261130"
                  poster="/showcase/step-live-connect.jpg?v=20261130"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-1.5 bottom-1.5 px-1.5 py-0.5 rounded-full bg-black/70 text-[9px] font-bold text-center text-white">
                  9:16 Shorts
                </div>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. Continuous Vertical Scrollytelling 5-Step Showcase + Morphing 3D Core */}
      <section ref={trackRef} className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left: Interactive Timeline Steps */}
        <div className="lg:col-span-6 space-y-6">
          <div className="flex flex-wrap items-center gap-1.5 pb-1">
            {STORY_STEPS.map((st, idx) => (
              <button
                key={st.num}
                type="button"
                onClick={() => scrollToStep(idx)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                  activeStep === idx
                    ? 'bg-[var(--accent-blue)] text-white shadow-sm'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                }`}
              >
                Bước {st.num}
              </button>
            ))}
          </div>

          <div className="relative pl-5 sm:pl-6 space-y-6">
            {/* Scroll-Synchronized Glowing Vertical Spine */}
            <div
              className="absolute left-1.5 top-3 bottom-3 w-[3px] rounded-full bg-[var(--border-hairline)] overflow-hidden"
              aria-hidden="true"
            >
              <div
                ref={spineFillRef}
                className="w-full rounded-full transition-all duration-150"
                style={{
                  height: '12%',
                  background: `linear-gradient(180deg, #06B6D4, ${currentStep.accent})`,
                }}
              />
            </div>

            {STORY_STEPS.map((st, idx) => {
              const StepIcon = st.icon;
              const isActive = activeStep === idx;
              return (
                <ScrollReveal key={st.num} delay={0.04}>
                  <div
                    ref={(node) => {
                      stepRefs.current[idx] = node;
                    }}
                    data-step-index={idx}
                    onClick={() => setActiveStep(idx)}
                    className={`relative apple-card p-5 sm:p-6 transition-all cursor-pointer border ${
                      isActive
                        ? 'border-[var(--accent-blue)] shadow-[var(--shadow-float)] scale-[1.01]'
                        : 'border-[var(--border-hairline)] opacity-85 hover:opacity-100'
                    }`}
                  >
                    {/* Active Timeline Dot */}
                    <span
                      className={`absolute -left-[22px] sm:-left-[26px] top-7 w-3.5 h-3.5 rounded-full border-2 border-[var(--bg-canvas)] transition-transform ${
                        isActive ? 'scale-125' : 'scale-90 opacity-60'
                      }`}
                      style={{ backgroundColor: st.accent }}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                      <div className="sm:col-span-8 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold"
                            style={{
                              backgroundColor: `${st.accent}1A`,
                              color: st.accent,
                            }}
                          >
                            <StepIcon className="w-3.5 h-3.5" />
                            <span>{st.badge}</span>
                          </span>
                          <span className="text-xl font-black tracking-tighter text-[var(--text-tertiary)] tabular-nums">
                            {st.num}
                          </span>
                        </div>

                        <div>
                          <h2 className="text-lg sm:text-xl font-bold tracking-tight">{st.title}</h2>
                          <p className="text-xs font-semibold mt-0.5" style={{ color: st.accent }}>
                            {st.subtitle}
                          </p>
                        </div>

                        <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] leading-relaxed">
                          {st.desc}
                        </p>

                        <div className="pt-1 flex flex-wrap gap-1.5">
                          {st.bullets.map((b) => (
                            <span
                              key={b}
                              className="text-[10.5px] font-medium px-2.5 py-1 rounded-lg bg-[var(--bg-surface-muted)] text-[var(--text-primary)]"
                            >
                              ✓ {b}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="sm:col-span-4">
                        <div className="rounded-xl overflow-hidden aspect-video sm:aspect-[4/3] bg-slate-950 border border-[var(--border-hairline)]">
                          <img
                            src={st.previewImage}
                            alt={st.title}
                            loading="lazy"
                            decoding="async"
                            className={`w-full h-full object-cover transition-transform duration-500 ${
                              isActive ? 'scale-105' : 'scale-100'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </div>

        {/* Right: Sticky Morphing Three.js 3D Interactive Stage */}
        <div className="lg:col-span-6 lg:sticky lg:top-24">
          <div className="apple-card overflow-hidden border border-[var(--border-strong)] bg-gradient-to-br from-slate-950 via-[#0F172A] to-[#1E1B4B] text-white shadow-[var(--shadow-float)]">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="relative flex w-2.5 h-2.5">
                  <span
                    className="lumina-pulse-ring absolute inline-flex h-full w-full rounded-full opacity-75"
                    style={{ backgroundColor: currentStep.accent }}
                  />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5" style={{ backgroundColor: currentStep.accent }} />
                </span>
                <span className="text-xs font-bold truncate">
                  Lumina 3D Core • Bước {currentStep.num}/05
                </span>
              </div>
              <span
                ref={progressLabelRef}
                className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full bg-white/10 text-sky-300 tabular-nums"
              >
                0% tiến trình
              </span>
            </div>

            <div className="relative h-[360px] sm:h-[430px] lg:h-[470px]">
              <ThreeStudioCanvas
                progressRef={stepTrackProgressRef}
                activeStep={activeStep}
                darkMode={darkMode}
              />

              {/* Live Synchronized HUD Overlay */}
              <div className="pointer-events-none absolute inset-x-4 bottom-4 flex flex-wrap items-end justify-between gap-3">
                <div className="px-3.5 py-2.5 rounded-2xl bg-black/60 backdrop-blur-md border border-white/15 max-w-xs space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: currentStep.accent }}>
                    <CurrentIcon className="w-3.5 h-3.5" />
                    <span>{currentStep.hudTitle}</span>
                  </div>
                  <div className="text-xs font-semibold text-white">{currentStep.title}</div>
                  <div className="text-[10.5px] text-white/70">{currentStep.hudMetric}</div>
                </div>

                <div className="pointer-events-auto">
                  <button
                    type="button"
                    onClick={() => {
                      if (activeStep === 4) {
                        setActiveView('community');
                      } else if (user) {
                        setActiveView(activeStep === 0 ? 'autopilot' : activeStep === 2 ? 'voice' : 'express');
                      } else {
                        openAuthModal('login');
                      }
                    }}
                    className="px-4 py-2 rounded-full bg-white text-slate-950 text-xs font-bold shadow-lg hover:scale-105 transition-transform flex items-center gap-1.5"
                  >
                    <span>{activeStep === 4 ? 'Mở Cộng Đồng Live' : user ? 'Trải Nghiệm Bước Này' : 'Đăng Nhập Ngay'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="h-1 bg-white/10">
              <div
                className="h-full transition-all duration-200"
                style={{
                  width: `${Math.max(12, Math.round(((activeStep + 1) / STORY_STEPS.length) * 100))}%`,
                  background: `linear-gradient(90deg, #0071E3, ${currentStep.accent})`,
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3. Pro-Max Visual Showcase & Real Studio Media Bento */}
      <ScrollReveal className="space-y-5">
        <div className="text-center max-w-2xl mx-auto space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] text-[11px] font-bold">
            <Play className="w-3 h-3" />
            <span>Không Gian Sáng Tạo Đích Thực</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
            Từ Phân Tích Hình Ảnh Tới Xuất Bản Đa Nền Tảng
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Xem trước trực quan giao diện phòng thu AI Lumina, định dạng Shorts 9:16 và sân khấu tương tác trực tiếp.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Wide Cinema Showcase Video */}
          <SpotlightCard className="lg:col-span-8 p-3 sm:p-4 bg-slate-950 text-white border border-white/10">
            <div className="relative aspect-video rounded-2xl overflow-hidden bg-slate-900">
              <AutoPauseVideo
                src="/showcase/studio-cinema.mp4?v=20261130"
                poster="/showcase/hero-studio-cinema.jpg?v=20261130"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-black/55 backdrop-blur-md border border-white/15">
                <div>
                  <div className="text-xs font-bold text-white">Phòng Dựng Phim AI Lumina 16:9</div>
                  <div className="text-[10.5px] text-slate-300">Chuyển cảnh mượt mà • Chuẩn âm lượng -14 LUFS</div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                  HD 1080p Ready
                </span>
              </div>
            </div>
          </SpotlightCard>

          {/* Vertical 9:16 Shorts Reel Showcase */}
          <SpotlightCard className="lg:col-span-4 p-3 sm:p-4 bg-slate-950 text-white border border-white/10 flex flex-col justify-between">
            <div className="relative flex-1 min-h-[240px] max-h-[340px] rounded-2xl overflow-hidden bg-slate-900 mx-auto w-full max-w-[210px] border border-white/15">
              <AutoPauseVideo
                src="/showcase/reel-vertical.mp4?v=20261130"
                poster="/showcase/step-live-connect.jpg?v=20261130"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-2 bottom-2 px-2.5 py-1.5 rounded-xl bg-black/65 backdrop-blur-md text-center">
                <div className="text-[11px] font-bold text-white">Shorts / TikTok 9:16</div>
                <div className="text-[9.5px] text-emerald-300">Phụ đề Viral Bold nổi bật</div>
              </div>
            </div>
          </SpotlightCard>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              img: '/showcase/step-global-radar.jpg?v=20261130',
              tag: 'Săn Trend Đa Quốc Gia',
              title: 'Quét Video Hot Khắp 5 Thị Trường',
              desc: 'Tổng hợp nhanh nguồn review nổi bật từ Trung Quốc, Mỹ, Nhật, Hàn & Việt Nam.',
            },
            {
              img: '/showcase/step-voice-studio.jpg?v=20261130',
              tag: 'AI Lumina Voice 11 Ngôn Ngữ',
              title: 'Nghe Thử Tức Thì • Ấm Áp Tự Nhiên',
              desc: 'Kiểm tra ngay sắc thái từng giọng đọc trước khi kết xuất cả bộ video dài.',
            },
            {
              img: '/showcase/step-live-connect.jpg?v=20261130',
              tag: 'Lumina Connect Cộng Đồng',
              title: 'Gọi Video 1-1 & Livestream Chia Sẻ Màn Hình',
              desc: 'Giao lưu thảo luận cùng Creator 24/7 với chia sẻ màn hình & phòng họp nhóm.',
            },
          ].map((card, i) => (
            <ScrollReveal key={card.title} delay={i * 0.06}>
              <SpotlightCard className="h-full overflow-hidden flex flex-col">
                <div className="aspect-video w-full bg-slate-950 overflow-hidden">
                  <img
                    src={card.img}
                    alt={card.title}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <div className="p-4 space-y-1.5 flex-1">
                  <span className="text-[10.5px] font-bold text-[var(--accent-blue)] uppercase tracking-wide">
                    {card.tag}
                  </span>
                  <h3 className="text-sm font-bold leading-snug">{card.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{card.desc}</p>
                </div>
              </SpotlightCard>
            </ScrollReveal>
          ))}
        </div>
      </ScrollReveal>

      {/* 4. Live Community Activity Pulse */}
      <ScrollReveal>
        <section className="apple-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--accent-blue)]" />
              <h3 className="text-sm font-bold">Cộng Đồng Lumina Đang Hoạt Động</h3>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-green-soft)] text-[var(--accent-green)] inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-green)] animate-pulse" />
              Cập nhật trực tiếp
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Thành Viên & Creator', val: stats?.totalCreators ?? null, icon: Users },
              { label: 'Bài Chia Sẻ Kinh Nghiệm', val: stats?.posts ?? null, icon: Globe2 },
              {
                label: 'Bình Luận & Thảo Luận',
                val: stats ? stats.comments + stats.messages : null,
                icon: Video,
              },
              { label: 'Dự Án Video Studio', val: stats?.projects ?? null, icon: Cpu },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <div key={m.label} className="apple-inset p-3.5 space-y-1">
                  <div className="flex items-center justify-between text-[var(--text-tertiary)]">
                    <span className="text-[11px] font-medium">{m.label}</span>
                    <Icon className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold tabular-nums">
                    <AnimatedNumber value={m.val} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </ScrollReveal>

      {/* 5. Transparent Account Tiers */}
      <ScrollReveal className="space-y-4">
        <div className="text-center max-w-2xl mx-auto space-y-1.5">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
            Hạn Mức Minh Bạch Theo Từng Tài Khoản
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Toàn bộ AI Lumina, giọng đọc 11 ngôn ngữ & dựng phim đám mây đã sẵn sàng — chỉ cần đăng nhập để bắt đầu.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              title: 'Khách Dùng Thử',
              price: '0đ • Vào ngay',
              highlight: false,
              items: [
                '8 lượt AI Lumina / ngày',
                '2 lượt xuất video HD / ngày',
                '10 lượt nghe thử giọng / ngày',
                'Tham gia Bảng Tin, Chat & Live',
              ],
              action: () => openAuthModal('login'),
              cta: 'Thử Ngay Không Cần Mật Khẩu',
            },
            {
              title: 'Thành Viên Chính Thức',
              price: 'Miễn Phí • Khuyên dùng',
              highlight: true,
              items: [
                '40 lượt AI Lumina / ngày',
                '10 lượt xuất video HD / ngày',
                '40 lượt nghe thử giọng / ngày',
                'Lưu dự án, công thức YPP & Profile',
              ],
              action: () => openAuthModal('register'),
              cta: 'Đăng Ký Tài Khoản Miễn Phí',
            },
            {
              title: 'Creator Pro',
              price: 'Mở rộng hiệu suất',
              highlight: false,
              items: [
                '200 lượt AI Lumina / ngày',
                '50 lượt xuất video HD / ngày',
                '200 lượt nghe thử giọng / ngày',
                'Ưu tiên Auto-Pilot đa kênh',
              ],
              action: () => (user ? setActiveView('express') : openAuthModal('login')),
              cta: user ? 'Vào Studio Làm Việc' : 'Đăng Nhập Tài Khoản',
            },
          ].map((tier, idx) => (
            <ScrollReveal key={tier.title} delay={idx * 0.05}>
              <div
                className={`apple-card h-full p-5 flex flex-col justify-between space-y-4 transition-transform hover:-translate-y-1 ${
                  tier.highlight ? 'border-2 border-[var(--accent-blue)] shadow-[var(--shadow-float)]' : ''
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold">{tier.title}</h3>
                    {tier.highlight && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--accent-blue)] text-white text-[10px] font-bold">
                        Phổ biến nhất
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-[var(--accent-blue)]">{tier.price}</div>
                  <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                    {tier.items.map((it) => (
                      <li key={it} className="flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-green)] shrink-0" />
                        <span>{it}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={tier.action}
                  className={`${tier.highlight ? 'apple-btn-primary' : 'apple-btn-secondary'} w-full h-9 text-xs font-semibold`}
                >
                  {tier.cta}
                </button>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </ScrollReveal>

      {/* 6. 3D Acoustic Wave Final Launch Portal */}
      <ScrollReveal>
        <section className="relative rounded-[26px] overflow-hidden border border-white/15 bg-gradient-to-br from-[#080F24] via-[#13183A] to-[#0B1120] text-white p-7 sm:p-10 text-center shadow-[var(--shadow-float)]">
          <div className="absolute inset-0 z-0 opacity-85">
            <ThreeWavePortalCanvas />
          </div>
          <div className="relative z-10 max-w-2xl mx-auto space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold text-sky-300">
              <Radio className="w-3.5 h-3.5 text-rose-400" />
              Sẵn Sàng Bắt Đầu Ngay Hôm Nay
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Tạo Video Review Triệu View Cùng AI Lumina
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Dù bạn là creator mới bắt đầu hay đang vận hành hệ thống nhiều kênh quốc tế, mọi công cụ sáng tạo và cộng đồng đều đã kết nối liền mạch tại đây.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => (user ? setActiveView('express') : openAuthModal('register'))}
                className="apple-btn-primary h-11 px-6 text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-lg"
              >
                <Zap className="w-4 h-4" />
                <span>{user ? 'Mở Studio Sáng Tạo' : 'Tạo Tài Khoản Miễn Phí'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('community')}
                className="h-11 px-5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                <Users className="w-4 h-4 text-sky-300" />
                <span>Vào Cộng Đồng Live</span>
              </button>
            </div>
          </div>
        </section>
      </ScrollReveal>
    </div>
  );
}
