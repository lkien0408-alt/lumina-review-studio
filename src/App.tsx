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
} from 'lucide-react';
import { CommunityProvider, useCommunity } from './context/CommunityContext';
import { StudioProvider, useStudio, type ActiveView } from './context/StudioContext';
import { BrandLogo } from './components/BrandLogo';
import { ExpressStudio } from './components/ExpressStudio';
import { AutoPilotView } from './components/AutoPilotView';
import { ImportStep } from './components/ImportStep';
import { ScriptStep } from './components/ScriptStep';
import { VoiceStep } from './components/VoiceStep';
import { RenderStep } from './components/RenderStep';
import { PublishStep } from './components/PublishStep';
import { CompliancePanel } from './components/CompliancePanel';
import { SettingsModal } from './components/SettingsModal';
import { VideoPreviewModal } from './components/VideoPreviewModal';
import { GeminiQuickBar } from './components/GeminiQuickBar';
import { CommunityHub } from './components/community/CommunityHub';
import { CallOverlay } from './components/community/CallOverlay';
import { LiveStreamStage } from './components/community/LiveStreamStage';
import { GroupRoomStage } from './components/community/GroupRoomStage';
import { MessengerDock } from './components/community/MessengerDock';
import {
  EASE_APPLE,
  FluidPageStage,
  SPRING_SNAPPY,
  ThemeMorphButton,
} from './components/MotionPrimitives';

const PRO_STEPS: Array<{
  id: Exclude<ActiveView, 'express' | 'autopilot' | 'community'>;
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

const VIEW_TITLES: Record<ActiveView, string> = {
  express: 'Tạo Video Nhanh 1 Chạm',
  autopilot: 'Săn Video Hot & Auto-Pilot',
  import: 'Bước 1 • Nguồn Video & Xem Trước',
  script: 'Bước 2 • Kịch Bản & Hiệu Ứng Meme',
  voice: 'Bước 3 • Phòng Thu Đa Ngôn Ngữ',
  render: 'Bước 4 • Dựng Phụ Đề & Render MP4',
  publish: 'Bước 5 • SEO Viral & Đăng Tự Động',
  community: 'Lumina Connect • Cộng Đồng, Call & Livestream',
};

function StudioShell() {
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

  return (
    <div className="min-h-screen flex relative">
      {/* 60fps GPU-only Ambient Aura */}
      <div className="lumina-aura" aria-hidden="true" />

      {/* Desktop Left Frosted macOS Sidebar (256px) */}
      <aside className="hidden lg:flex flex-col w-[256px] shrink-0 sticky top-0 h-screen apple-glass border-r border-[var(--border-hairline)] p-4 z-30">
        <div className="pb-4 border-b border-[var(--border-hairline)]">
          <BrandLogo subtitle={activeProject?.title} />
        </div>

        <div className="flex-1 overflow-y-auto py-4 space-y-6 no-scrollbar">
          {/* Quick Start Group */}
          <div className="space-y-1">
            <div className="px-3 text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] mb-1.5">
              Bắt Đầu Nhanh
            </div>
            {[
              { id: 'express' as ActiveView, label: 'Tạo Video 1 Chạm', icon: Zap, badge: null as string | null },
              { id: 'autopilot' as ActiveView, label: 'Săn Video Hot', icon: Radar, badge: null as string | null },
              {
                id: 'community' as ActiveView,
                label: 'Cộng Đồng & Live',
                icon: Users,
                badge: liveStreams.length > 0 ? 'LIVE' : onlineUsers.length > 0 ? String(onlineUsers.length) : null,
              },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  whileHover={{ x: 2 }}
                  whileTap={{ scale: 0.98 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => setActiveView(item.id)}
                  className={`relative w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                    active
                      ? 'text-white'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="sidebarActivePill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#0071E3] to-[#4F46E5] shadow-sm"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && (
                    <span
                      className={`relative z-10 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold shrink-0 ${
                        item.badge === 'LIVE'
                          ? 'bg-[#EF4444] text-white'
                          : active
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--accent-green-soft)] text-[var(--accent-green)]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </motion.button>
              );
            })}
          </div>

          {/* 5-Step Pro Workflow Group */}
          <div className="space-y-1">
            <div className="px-3 text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] mb-1.5">
              Biên Tập Từng Bước
            </div>
            {PRO_STEPS.map((st) => {
              const Icon = st.icon;
              const active = activeView === st.id;
              const disabled = st.id !== 'import' && !activeProject;
              const done = isStepDone(st.id);

              return (
                <motion.button
                  key={st.id}
                  type="button"
                  disabled={disabled}
                  whileHover={disabled ? undefined : { x: 2 }}
                  whileTap={disabled ? undefined : { scale: 0.98 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => setActiveView(st.id)}
                  className={`relative w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                    active
                      ? 'text-white font-semibold'
                      : disabled
                        ? 'text-[var(--text-tertiary)] opacity-45 cursor-not-allowed'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="sidebarActivePill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#0071E3] to-[#4F46E5] shadow-sm"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{st.label}</span>
                  </span>
                  <AnimatePresence>
                    {done && (
                      <motion.span
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        transition={SPRING_SNAPPY}
                        className="relative z-10 shrink-0"
                      >
                        <Check
                          className={`w-3.5 h-3.5 ${
                            active ? 'text-white' : 'text-[var(--accent-green)]'
                          }`}
                        />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Bottom Pinned Project Switcher & Utilities */}
        <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2.5">
          {projects.length > 0 && (
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)] mb-1 px-1">
                Dự án đang mở
              </label>
              <select
                value={activeProject?.id || ''}
                onChange={(e) => {
                  if (e.target.value) selectProject(e.target.value);
                }}
                className="apple-input w-full px-2.5 py-2 text-xs font-medium truncate"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-2">
            <ThemeMorphButton
              darkMode={darkMode}
              onToggle={toggleDarkModeWithWave}
              showLabel
              className="flex-1 apple-btn-secondary h-9 text-xs flex items-center justify-center gap-1.5"
            />

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => setSettingsOpen(true)}
              className="flex-1 apple-btn-secondary h-9 text-xs flex items-center justify-center gap-1.5"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Cài đặt</span>
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{
                  backgroundColor: settings?.hasGeminiKey
                    ? 'var(--accent-green)'
                    : 'var(--accent-amber)',
                }}
              />
            </motion.button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Bar */}
        <header className="sticky top-0 z-40 apple-glass border-b border-[var(--border-hairline)]">
          <div className="max-w-[1320px] mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="lg:hidden min-w-0">
                <BrandLogo subtitle={activeProject?.title} />
              </div>
              <motion.h2
                key={activeView}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: EASE_APPLE }}
                className="hidden lg:block text-sm font-semibold tracking-tight truncate"
              >
                {VIEW_TITLES[activeView]}
              </motion.h2>
            </div>

            {/* Dynamic Island Live Background Task Pill (sm+ inline, never squeezes narrow 360px header) */}
            <AnimatePresence>
              {activeLiveTask && (
                <motion.button
                  initial={{ opacity: 0, scale: 0.9, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: -4 }}
                  transition={SPRING_SNAPPY}
                  type="button"
                  onClick={() => setActiveView(activeLiveTask.targetView)}
                  className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--accent-blue)] text-white text-xs font-semibold shadow-md max-w-[240px] md:max-w-xs shrink-0"
                  title="Bấm để quay lại màn hình đang chạy"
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

            {/* Right Utility Pills */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {compliance && (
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
                className="lg:hidden w-9 h-9 rounded-full apple-btn-secondary flex items-center justify-center"
              />

              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => setSettingsOpen(true)}
                className="lg:hidden apple-btn-secondary px-2.5 sm:px-3 h-9 text-xs flex items-center gap-1.5"
                title="Cài đặt"
              >
                <Settings className="w-4 h-4" />
                <span
                  className="w-2 h-2 rounded-full"
                  style={{
                    backgroundColor: settings?.hasGeminiKey
                      ? 'var(--accent-green)'
                      : 'var(--accent-amber)',
                  }}
                />
              </motion.button>
            </div>
          </div>

          {/* Mobile <640px Full-Width Live Activity Sub-Pill (Prevents squeezing BrandLogo) */}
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

          {/* Mobile/Tablet Pro Step Strip with Sliding Pill */}
          {isProStep && (
            <div className="lg:hidden px-3 pb-2 flex items-center gap-1 overflow-x-auto no-scrollbar">
              {PRO_STEPS.map((st) => {
                const Icon = st.icon;
                const active = activeView === st.id;
                const disabled = st.id !== 'import' && !activeProject;
                return (
                  <button
                    key={st.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setActiveView(st.id)}
                    className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'text-white font-semibold'
                        : disabled
                          ? 'opacity-40 text-[var(--text-tertiary)]'
                          : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="mobileProStepPill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-full bg-[var(--accent-blue)] shadow-sm"
                      />
                    )}
                    <Icon className="relative z-10 w-3.5 h-3.5" />
                    <span className="relative z-10">{st.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}
        </header>

        {/* Main Responsive Split Grid */}
        <main className="relative z-10 flex-1 max-w-[1320px] w-full mx-auto px-3 sm:px-6 pt-4 pb-24 lg:pb-10 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <section className={isCommunityView ? 'xl:col-span-12 min-w-0' : 'xl:col-span-8 min-w-0'}>
            {!isCommunityView && <GeminiQuickBar />}
            <FluidPageStage viewKey={activeView} direction={viewDirection}>
              {activeView === 'express' && <ExpressStudio />}
              {activeView === 'autopilot' && <AutoPilotView />}
              {activeView === 'community' && <CommunityHub />}
              {activeView === 'import' && <ImportStep />}
              {activeView === 'script' && <ScriptStep />}
              {activeView === 'voice' && <VoiceStep />}
              {activeView === 'render' && <RenderStep />}
              {activeView === 'publish' && <PublishStep />}
            </FluidPageStage>
          </section>

          {/* Desktop XL Right Inspector Rail */}
          {!isCommunityView && (
            <section className="hidden xl:block xl:col-span-4 min-w-0">
              <CompliancePanel />
            </section>
          )}
        </main>
      </div>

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
              <CompliancePanel />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile & Tablet Bottom Frosted Navigation Bar (< lg) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 apple-glass border-t border-[var(--border-hairline)] px-1 py-1.5 grid grid-cols-5 gap-0.5">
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
            id: 'nav-hot',
            label: 'Video Hot',
            icon: Radar,
            active: activeView === 'autopilot',
            hasLiveDot: false,
            onClick: () => setActiveView('autopilot'),
          },
          {
            id: 'nav-community',
            label: 'Cộng Đồng',
            icon: Users,
            active: activeView === 'community',
            hasLiveDot: liveStreams.length > 0,
            onClick: () => setActiveView('community'),
          },
          {
            id: 'nav-pro',
            label: 'Biên Tập',
            icon: SlidersHorizontal,
            active: isProStep,
            hasLiveDot: false,
            onClick: () => setActiveView(activeProject ? 'script' : 'import'),
          },
          {
            id: 'nav-ypp',
            label: 'Xem & YPP',
            icon: ShieldCheck,
            active: inspectorDrawerOpen,
            hasLiveDot: false,
            onClick: () => setInspectorDrawerOpen(true),
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <motion.button
              key={item.id}
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={item.onClick}
              className={`relative flex flex-col items-center justify-center py-1.5 px-0.5 rounded-xl text-[10px] font-medium min-w-0 ${
                item.active
                  ? 'text-[var(--accent-blue)] font-semibold'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {item.active && (
                <motion.span
                  layoutId="mobileBottomPill"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-x-1.5 top-0 h-[2.5px] rounded-full bg-[var(--accent-blue)]"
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

      {/* Spring Glass Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={SPRING_SNAPPY}
            className="fixed bottom-20 lg:bottom-5 left-3 right-3 sm:left-auto sm:right-5 z-50 sm:max-w-md apple-glass rounded-2xl px-4 py-3 shadow-[var(--shadow-float)] flex items-center gap-2.5 border border-[var(--border-strong)]"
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

      <SettingsModal />
      <VideoPreviewModal />
      <CallOverlay />
      <LiveStreamStage />
      <GroupRoomStage />
      <MessengerDock />
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <StudioProvider>
        <CommunityProvider>
          <StudioShell />
        </CommunityProvider>
      </StudioProvider>
    </MotionConfig>
  );
}

export default App;
