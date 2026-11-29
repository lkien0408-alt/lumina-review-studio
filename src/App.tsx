import { lazy, Suspense } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  Zap,
  Radar,
  DownloadCloud,
  FileEdit,
  Mic2,
  Clapperboard,
  Send,
  Settings,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  X,
  Check,
  Loader2,
  SlidersHorizontal,
  Users,
  LogIn,
  ChevronDown,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CommunityProvider, useCommunity } from './context/CommunityContext';
import { StudioProvider, useStudio, type ActiveView } from './context/StudioContext';
import { AuthGateModal } from './components/AuthGateModal';
import { BrandLogo } from './components/BrandLogo';
import { GeminiQuickBar } from './components/GeminiQuickBar';

const ScrollytellingLanding = lazy(() =>
  import('./components/ScrollytellingLanding').then((m) => ({ default: m.ScrollytellingLanding })),
);
const ExpressStudio = lazy(() =>
  import('./components/ExpressStudio').then((m) => ({ default: m.ExpressStudio })),
);
const AutoPilotView = lazy(() =>
  import('./components/AutoPilotView').then((m) => ({ default: m.AutoPilotView })),
);
const ImportStep = lazy(() =>
  import('./components/ImportStep').then((m) => ({ default: m.ImportStep })),
);
const ScriptStep = lazy(() =>
  import('./components/ScriptStep').then((m) => ({ default: m.ScriptStep })),
);
const VoiceStep = lazy(() =>
  import('./components/VoiceStep').then((m) => ({ default: m.VoiceStep })),
);
const RenderStep = lazy(() =>
  import('./components/RenderStep').then((m) => ({ default: m.RenderStep })),
);
const PublishStep = lazy(() =>
  import('./components/PublishStep').then((m) => ({ default: m.PublishStep })),
);
const CompliancePanel = lazy(() =>
  import('./components/CompliancePanel').then((m) => ({ default: m.CompliancePanel })),
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const VideoPreviewModal = lazy(() =>
  import('./components/VideoPreviewModal').then((m) => ({ default: m.VideoPreviewModal })),
);
const CommunityHub = lazy(() =>
  import('./components/community/CommunityHub').then((m) => ({ default: m.CommunityHub })),
);
const CallOverlay = lazy(() =>
  import('./components/community/CallOverlay').then((m) => ({ default: m.CallOverlay })),
);
const LiveStreamStage = lazy(() =>
  import('./components/community/LiveStreamStage').then((m) => ({ default: m.LiveStreamStage })),
);
const GroupRoomStage = lazy(() =>
  import('./components/community/GroupRoomStage').then((m) => ({ default: m.GroupRoomStage })),
);
const MessengerDock = lazy(() =>
  import('./components/community/MessengerDock').then((m) => ({ default: m.MessengerDock })),
);
import {
  EASE_APPLE,
  FluidPageStage,
  SPRING_SNAPPY,
  ThemeMorphButton,
} from './components/MotionPrimitives';

const PRO_STEPS: Array<{
  id: Exclude<ActiveView, 'intro' | 'express' | 'autopilot' | 'community'>;
  label: string;
  shortLabel: string;
  icon: typeof DownloadCloud;
}> = [
  { id: 'import', label: '1. Nguồn Video', shortLabel: 'Nguồn', icon: DownloadCloud },
  { id: 'script', label: '2. Kịch Bản & Meme', shortLabel: 'Kịch bản', icon: FileEdit },
  { id: 'voice', label: '3. Giọng Đọc', shortLabel: 'Giọng đọc', icon: Mic2 },
  { id: 'render', label: '4. Dựng & Phụ Đề', shortLabel: 'Dựng', icon: Clapperboard },
  { id: 'publish', label: '5. Đăng Kênh', shortLabel: 'Đăng kênh', icon: Send },
];

function StudioAuthRequiredCard() {
  const { openAuthModal, loginAsGuest } = useAuth();
  const { setActiveView, notify } = useStudio();

  return (
    <div className="apple-card max-w-2xl mx-auto p-6 sm:p-8 text-center space-y-5 border border-[var(--border-strong)]">
      <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#0071E3] to-[#6366F1] text-white flex items-center justify-center shadow-lg">
        <Sparkles className="w-7 h-7" />
      </div>
      <div className="space-y-2">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
          Đăng Nhập Để Sử Dụng AI Lumina Studio
        </h2>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-lg mx-auto leading-relaxed">
          AI Lumina, giọng đọc 11 ngôn ngữ và bộ dựng video đám mây đã được tích hợp sẵn. Đăng nhập tài khoản của bạn để nhận hạn mức miễn phí hằng ngày!
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="apple-inset p-3">
          <div className="font-bold text-[var(--accent-blue)]">40 lượt AI / ngày</div>
          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">Tài khoản Thành Viên</div>
        </div>
        <div className="apple-inset p-3">
          <div className="font-bold text-[var(--accent-green)]">10 lượt Render / ngày</div>
          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">Xuất Cloud không giật</div>
        </div>
        <div className="apple-inset p-3">
          <div className="font-bold text-[#8B5CF6]">40 lần Nghe Thử</div>
          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">So sánh trước mọi giọng</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="apple-btn-primary h-10 px-5 text-xs font-bold flex items-center gap-1.5"
        >
          <LogIn className="w-4 h-4" />
          <span>Đăng Nhập</span>
        </button>
        <button
          type="button"
          onClick={() => openAuthModal('register')}
          className="apple-btn-secondary h-10 px-5 text-xs font-semibold flex items-center gap-1.5"
        >
          <UserPlus className="w-4 h-4 text-[var(--accent-blue)]" />
          <span>Tạo Tài Khoản Miễn Phí</span>
        </button>
        <button
          type="button"
          onClick={async () => {
            try {
              const g = await loginAsGuest();
              notify(`Đang trải nghiệm nhanh với ${g.displayName} (8 AI/ngày)`, 'success');
            } catch (err) {
              notify(err instanceof Error ? err.message : 'Lỗi tạo phiên khách', 'error');
            }
          }}
          className="apple-btn-secondary h-10 px-4 text-xs"
        >
          Dùng Thử Khách (8 AI)
        </button>
      </div>

      <div>
        <button
          type="button"
          onClick={() => setActiveView('intro')}
          className="text-xs font-semibold text-[var(--accent-blue)] hover:underline"
        >
          ← Quay lại xem Giới thiệu 3D 5 bước
        </button>
      </div>
    </div>
  );
}

function StudioShell() {
  const { user: authUser, quota, loadingAuth, openAuthModal } = useAuth();
  const {
    darkMode,
    toggleDarkModeWithWave,
    activeView,
    viewDirection,
    setActiveView,
    settings,
    projects,
    activeProject,
    compliance,
    selectProject,
    activeLiveTask,
    inspectorDrawerOpen,
    setInspectorDrawerOpen,
    setSettingsOpen,
    toast,
  } = useStudio();
  const { liveStreams, onlineUsers } = useCommunity();

  const isProStep = ['import', 'script', 'voice', 'render', 'publish'].includes(activeView);
  const isCommunityView = activeView === 'community';
  const isIntroView = activeView === 'intro';
  const needsStudioAuth = !isIntroView && !isCommunityView && !loadingAuth && !authUser;
  const isFullWidthStage = isCommunityView || isIntroView || needsStudioAuth;

  const yppScore = compliance?.score ?? 0;
  const yppBadgeColor =
    yppScore >= 85
      ? 'var(--accent-green)'
      : yppScore >= 60
        ? 'var(--accent-amber)'
        : 'var(--accent-red)';

  function isStepDone(stepId: string): boolean {
    if (!activeProject) return false;
    if (stepId === 'import') return Boolean(activeProject.sourceUrlPath);
    if (stepId === 'script') return activeProject.scenes.length > 0;
    if (stepId === 'voice') return Boolean(activeProject.fullVoiceoverUrl);
    if (stepId === 'render') return Boolean(activeProject.finalRenderUrl);
    return false;
  }

  const topPillars = [
    {
      id: 'express',
      label: 'Tạo 1 Chạm',
      shortLabel: '1 Chạm',
      icon: Zap,
      active: activeView === 'express',
      badge: null as string | null,
      onClick: () => setActiveView('express'),
    },
    {
      id: 'pro',
      label: 'Biên Tập Pro',
      shortLabel: 'Biên Tập',
      icon: SlidersHorizontal,
      active: isProStep,
      badge: null as string | null,
      onClick: () => setActiveView(activeProject ? (isProStep ? activeView : 'script') : 'import'),
    },
    {
      id: 'autopilot',
      label: 'Săn Video Hot',
      shortLabel: 'Săn Hot',
      icon: Radar,
      active: activeView === 'autopilot',
      badge: null as string | null,
      onClick: () => setActiveView('autopilot'),
    },
    {
      id: 'community',
      label: 'Cộng Đồng & Live',
      shortLabel: 'Cộng Đồng',
      icon: Users,
      active: isCommunityView,
      badge:
        liveStreams.length > 0
          ? 'LIVE'
          : onlineUsers.length > 0
            ? String(onlineUsers.length)
            : null,
      onClick: () => setActiveView('community'),
    },
  ];

  return (
    <div className="min-h-screen flex flex-col relative">
      {/* 60fps GPU-only Ambient Aura */}
      <div className="lumina-aura" aria-hidden="true" />

      {/* Sleek Single Cinema Top Bar (Zero Clutter) */}
      <header className="sticky top-0 z-40 apple-glass-bar border-b border-[var(--border-hairline)]">
        <div className="max-w-[1380px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Clickable Brand Logo -> Scrollytelling 3D Intro */}
          <button
            type="button"
            onClick={() => setActiveView(isIntroView ? 'express' : 'intro')}
            className="text-left min-w-0 shrink-0 focus:outline-none"
            title={isIntroView ? 'Mở AI Studio' : 'Xem trang giới thiệu 3D'}
          >
            <BrandLogo subtitle={isCommunityView ? 'Lumina Connect' : 'AI Review Studio'} />
          </button>

          {/* Center (Desktop/Tablet md+): Clean 4-Pillar Pill Switcher */}
          <nav
            aria-label="Chuyển khu vực làm việc"
            className="hidden md:flex items-center gap-1 p-1 rounded-full bg-[var(--bg-surface-muted)] border border-[var(--border-hairline)] shadow-xs"
          >
            {topPillars.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className={`relative px-2.5 xl:px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                    item.active
                      ? 'text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.active && (
                    <motion.span
                      layoutId="cinemaTopPillar"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-[#0071E3] to-[#4F46E5] shadow-sm"
                    />
                  )}
                  <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                  <span className="relative z-10 hidden xl:inline">{item.label}</span>
                  <span className="relative z-10 xl:hidden">{item.shortLabel}</span>
                  {item.badge && (
                    <span
                      className={`relative z-10 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold leading-none ${
                        item.badge === 'LIVE'
                          ? 'bg-[#EF4444] text-white'
                          : item.active
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--accent-green-soft)] text-[var(--accent-green)]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Dynamic Island + Quota Pill + Utilities + Account */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <AnimatePresence>
              {activeLiveTask && (
                <motion.button
                  initial={{ opacity: 0, scale: 0.9, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: -4 }}
                  transition={SPRING_SNAPPY}
                  type="button"
                  onClick={() => setActiveView(activeLiveTask.targetView)}
                  className="hidden sm:flex items-center gap-1.5 px-2.5 h-9 rounded-full bg-[var(--accent-blue)] text-white text-xs font-semibold shadow-md max-w-[140px] lg:max-w-[165px] xl:max-w-[220px]"
                  title="Bấm để xem tác vụ đang chạy"
                >
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="truncate">{activeLiveTask.label}</span>
                  {typeof activeLiveTask.progress === 'number' && (
                    <span className="tabular-nums opacity-90 shrink-0">
                      {activeLiveTask.progress}%
                    </span>
                  )}
                </motion.button>
              )}
            </AnimatePresence>

            {compliance && !isCommunityView && !isIntroView && authUser && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => setInspectorDrawerOpen(true)}
                className="xl:hidden apple-btn-secondary px-2.5 h-9 text-xs flex items-center gap-1.5 tabular-nums"
                title="Xem Video & Kiểm định YPP"
              >
                <ShieldCheck className="w-4 h-4" style={{ color: yppBadgeColor }} />
                <span className="font-bold">{yppScore}</span>
              </motion.button>
            )}

            <ThemeMorphButton
              darkMode={darkMode}
              onToggle={toggleDarkModeWithWave}
              className="w-9 h-9 rounded-full apple-btn-secondary flex items-center justify-center"
            />

            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => setSettingsOpen(true)}
              className="relative w-9 h-9 rounded-full apple-btn-secondary flex items-center justify-center"
              title="Trạng thái AI Tích Hợp Sẵn, OAuth & Hệ thống"
            >
              <Settings className="w-4 h-4" />
              <span
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full border border-[var(--bg-surface)]"
                style={{
                  backgroundColor: settings?.hasGeminiKey
                    ? 'var(--accent-green)'
                    : 'var(--accent-amber)',
                }}
              />
            </motion.button>

            {/* Facebook-style Account Pill with Daily Quota Indicator */}
            {authUser ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => openAuthModal('profile')}
                className="apple-btn-secondary h-9 pl-1 pr-2.5 sm:pr-3 text-xs font-semibold flex items-center gap-2 max-w-[185px]"
                title="Tài khoản, Hồ sơ & Hạn mức hằng ngày"
              >
                {authUser.avatarUrl ? (
                  <img
                    src={authUser.avatarUrl}
                    alt={authUser.displayName}
                    className="w-7 h-7 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span
                    className="w-7 h-7 rounded-full flex items-center justify-center text-sm text-white shrink-0"
                    style={{ backgroundColor: authUser.avatarColor }}
                  >
                    {authUser.avatarEmoji}
                  </span>
                )}
                <span className="hidden sm:inline truncate">{authUser.displayName}</span>
                {quota && (
                  <span className="hidden lg:inline px-1.5 py-0.5 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] text-[10px] font-bold tabular-nums shrink-0">
                    {quota.aiCredits.remaining} AI
                  </span>
                )}
              </motion.button>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => openAuthModal('login')}
                className="apple-btn-primary h-9 px-2.5 lg:px-3.5 text-xs font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Đăng Nhập</span>
              </motion.button>
            )}
          </div>
        </div>

        {/* Mobile <640px Full-Width Live Activity Sub-Pill */}
        <AnimatePresence>
          {activeLiveTask && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="sm:hidden px-3 pb-2"
            >
              <button
                type="button"
                onClick={() => setActiveView(activeLiveTask.targetView)}
                className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-full bg-[var(--accent-blue)] text-white text-xs font-semibold shadow-sm"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="truncate">{activeLiveTask.label}</span>
                </span>
                {typeof activeLiveTask.progress === 'number' && (
                  <span className="tabular-nums shrink-0">{activeLiveTask.progress}%</span>
                )}
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Contextual Pro 5-Step Cinema Stepper */}
        <AnimatePresence>
          {isProStep && authUser && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: EASE_APPLE }}
              className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/65 overflow-hidden"
            >
              <div className="max-w-[1380px] mx-auto px-3 sm:px-6 py-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {PRO_STEPS.map((st) => {
                    const Icon = st.icon;
                    const active = activeView === st.id;
                    const disabled = st.id !== 'import' && !activeProject;
                    const done = isStepDone(st.id);

                    return (
                      <button
                        key={st.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setActiveView(st.id)}
                        className={`relative flex items-center gap-1.5 px-3 h-8 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors border ${
                          active
                            ? 'text-white font-semibold border-transparent'
                            : disabled
                              ? 'opacity-40 text-[var(--text-tertiary)] cursor-not-allowed bg-[var(--bg-surface)]/50 border-[var(--border-hairline)]'
                              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-hairline)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="cinemaStepperPill"
                            transition={SPRING_SNAPPY}
                            className="absolute inset-0 rounded-full bg-gradient-to-r from-[#0071E3] to-[#4F46E5] shadow-sm"
                          />
                        )}
                        <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                        <span className="relative z-10 hidden sm:inline">{st.label}</span>
                        <span className="relative z-10 sm:hidden">{st.shortLabel}</span>
                        {done && (
                          <Check
                            className={`relative z-10 w-3 h-3 shrink-0 ${
                              active ? 'text-white' : 'text-[var(--accent-green)]'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {projects.length > 0 && (
                  <div
                    className="relative hidden lg:flex items-center justify-between apple-input w-[220px] xl:w-[270px] h-8 px-3 gap-2 shrink-0 cursor-pointer"
                    title={activeProject?.title || 'Chuyển nhanh dự án đang mở'}
                  >
                    <span className="text-xs font-medium truncate min-w-0">
                      {activeProject?.title || 'Chọn dự án...'}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--text-tertiary)] shrink-0" />
                    <select
                      aria-label="Chuyển nhanh dự án đang mở"
                      value={activeProject?.id || ''}
                      onChange={(e) => {
                        if (e.target.value) selectProject(e.target.value);
                      }}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    >
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Responsive Stage */}
      <main className="relative z-10 flex-1 max-w-[1380px] w-full mx-auto px-3 sm:px-6 pt-5 pb-10 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className={isFullWidthStage ? 'xl:col-span-12 min-w-0' : 'xl:col-span-8 min-w-0'}>
          {!isCommunityView && !isIntroView && <GeminiQuickBar />}
          <FluidPageStage viewKey={activeView} direction={viewDirection}>
            <Suspense
              fallback={
                <div className="apple-card p-8 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-blue)]" />
                  <span>Đang tải không gian làm việc...</span>
                </div>
              }
            >
              {activeView === 'intro' ? (
                <ScrollytellingLanding />
              ) : needsStudioAuth ? (
                <StudioAuthRequiredCard />
              ) : (
                <>
                  {activeView === 'express' && <ExpressStudio />}
                  {activeView === 'autopilot' && <AutoPilotView />}
                  {activeView === 'community' && <CommunityHub />}
                  {activeView === 'import' && <ImportStep />}
                  {activeView === 'script' && <ScriptStep />}
                  {activeView === 'voice' && <VoiceStep />}
                  {activeView === 'render' && <RenderStep />}
                  {activeView === 'publish' && <PublishStep />}
                </>
              )}
            </Suspense>
          </FluidPageStage>
        </section>

        {/* Desktop XL Right Inspector Rail (Signed-in Studio Only) */}
        {!isFullWidthStage && (
          <section className="hidden xl:block xl:col-span-4 min-w-0">
            <Suspense fallback={null}>
              <Suspense fallback={null}>
                <CompliancePanel />
              </Suspense>
            </Suspense>
          </section>
        )}
      </main>

      {/* Global Clean Footer */}
      <footer className="relative z-10 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/80 backdrop-blur-md pb-20 md:pb-5">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 md:pr-56 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--text-primary)]">Lumina Review Studio</span>
            <span>•</span>
            <span>Sáng tạo Video Review AI & Cộng Đồng Creator</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('intro')}
              className="hover:text-[var(--accent-blue)] transition-colors font-medium"
            >
              Giới thiệu 3D
            </button>
            <span>•</span>
            <span className="font-bold text-[var(--text-primary)] tracking-tight">by kienlt</span>
          </div>
        </div>
      </footer>

      {/* Tablet / Mobile Slide-over Preview & YPP Drawer */}
      <AnimatePresence>
        {inspectorDrawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 xl:hidden bg-black/50 backdrop-blur-sm flex justify-end"
            onClick={() => setInspectorDrawerOpen(false)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={SPRING_SNAPPY}
              className="w-full max-w-md h-full overflow-y-auto p-4 bg-[var(--bg-canvas)] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-bold">Xem Trước & Độ An Toàn YPP</span>
                <button
                  type="button"
                  onClick={() => setInspectorDrawerOpen(false)}
                  className="w-8 h-8 rounded-full bg-[var(--bg-surface-muted)] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <Suspense fallback={null}>
                <CompliancePanel />
              </Suspense>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Bottom Frosted Navigation Bar (< md) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 apple-glass-bar border-t border-[var(--border-hairline)] px-1.5 py-1.5 grid grid-cols-4 gap-1">
        {[
          {
            id: 'nav-express',
            label: '1 Chạm',
            icon: Zap,
            active: activeView === 'express',
            hasLiveDot: false,
            onClick: () => setActiveView('express'),
          },
          {
            id: 'nav-pro',
            label: 'Biên Tập',
            icon: SlidersHorizontal,
            active: isProStep,
            hasLiveDot: false,
            onClick: () => setActiveView(activeProject ? (isProStep ? activeView : 'script') : 'import'),
          },
          {
            id: 'nav-hot',
            label: 'Săn Hot',
            icon: Radar,
            active: activeView === 'autopilot',
            hasLiveDot: false,
            onClick: () => setActiveView('autopilot'),
          },
          {
            id: 'nav-community',
            label: 'Cộng Đồng',
            icon: Users,
            active: isCommunityView,
            hasLiveDot: liveStreams.length > 0,
            onClick: () => setActiveView('community'),
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <motion.button
              key={item.id}
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={item.onClick}
              className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10.5px] font-medium min-w-0 ${
                item.active
                  ? 'text-[var(--accent-blue)] font-semibold'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {item.active && (
                <motion.span
                  layoutId="mobileBottomPill"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-x-2 top-0 h-[2.5px] rounded-full bg-[var(--accent-blue)]"
                />
              )}
              <motion.span
                animate={{ scale: item.active ? 1.12 : 1, y: item.active ? -1 : 0 }}
                transition={SPRING_SNAPPY}
                className="relative"
              >
                <Icon className="w-4 h-4 mb-0.5" />
                {item.hasLiveDot && (
                  <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#EF4444]" />
                )}
              </motion.span>
              <span className="truncate max-w-full">{item.label}</span>
            </motion.button>
          );
        })}
      </nav>

      {/* Spring Glass Toast Notification (Always above modals!) */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={SPRING_SNAPPY}
            className="fixed bottom-20 md:bottom-5 left-3 right-3 sm:left-auto sm:right-5 z-[90] sm:max-w-md apple-glass rounded-2xl px-4 py-3 shadow-[var(--shadow-float)] flex items-center gap-2.5 border border-[var(--border-strong)]"
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[var(--accent-green)] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[var(--accent-red)] shrink-0" />
            )}
            <span className="text-xs font-medium leading-snug wrap-anywhere">{toast.msg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <AuthGateModal />
      <Suspense fallback={null}>
        <SettingsModal />
        <VideoPreviewModal />
        <CallOverlay />
        <LiveStreamStage />
        <GroupRoomStage />
        <MessengerDock />
      </Suspense>
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <StudioProvider>
          <CommunityProvider>
            <StudioShell />
          </CommunityProvider>
        </StudioProvider>
      </AuthProvider>
    </MotionConfig>
  );
}

export default App;
