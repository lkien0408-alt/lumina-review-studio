import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { api } from '../lib/api';
import type {
  AiOptimizationReport,
  AspectRatio,
  AutoPilotAiTuneResult,
  AutoPilotConfig,
  AutoPilotRunLog,
  ComplianceReport,
  ServerAzJob,
  ExpressRunStatus,
  HealthResponse,
  HotVideoItem,
  NicheType,
  OutputLanguage,
  Project,
  PublicSettings,
  RenderStatus,
  SourceRegion,
  SubtitlePreset,
  ToneType,
  TtsEngine,
} from '../types';

import { useAuth } from './AuthContext';

export type ActiveView =
  | 'intro'
  | 'express'
  | 'autopilot'
  | 'import'
  | 'script'
  | 'voice'
  | 'render'
  | 'publish'
  | 'community';

const VIEW_ORDER: Record<ActiveView, number> = {
  intro: -1,
  express: 0,
  autopilot: 1,
  import: 2,
  script: 3,
  voice: 4,
  render: 5,
  publish: 6,
  community: 7,
};

export interface PreviewModalData {
  title: string;
  url: string;
  platform: string;
  region?: string;
  uploader?: string;
  duration?: number;
  viewCount?: number;
  onImport?: () => Promise<void>;
  onImportAndRun?: () => Promise<void>;
}

export interface BusyFlags {
  importing: boolean;
  scripting: boolean;
  voicing: boolean;
  scanningHot: boolean;
  fixingYpp: boolean;
  seoLoading: boolean;
  optimizingAi: boolean;
}

export interface LiveTaskSummary {
  label: string;
  progress?: number;
  targetView: ActiveView;
}

interface StudioContextValue {
  darkMode: boolean;
  setDarkMode: (v: boolean | ((p: boolean) => boolean)) => void;
  toggleDarkModeWithWave: (e?: ReactMouseEvent) => void;
  activeView: ActiveView;
  viewDirection: 1 | -1;
  setActiveView: (view: ActiveView) => void;
  health: HealthResponse | null;
  settings: PublicSettings | null;
  setSettings: (s: PublicSettings) => void;
  projects: Project[];
  activeProject: Project | null;
  compliance: ComplianceReport | null;
  selectProject: (id: string, targetView?: ActiveView) => Promise<void>;
  deleteProjectById: (id: string) => Promise<void>;
  updateProjectState: (proj: Project, comp: ComplianceReport) => void;
  refreshAll: () => Promise<void>;

  // Persistent Hot Video Discovery & Auto-Pilot
  hotItems: HotVideoItem[];
  hotFilters: {
    topics: NicheType[];
    regions: SourceRegion[];
    keywords: string;
    durationFilter: 'any' | 'short' | 'long';
  };
  setHotFilters: (
    patch: Partial<{
      topics: NicheType[];
      regions: SourceRegion[];
      keywords: string;
      durationFilter: 'any' | 'short' | 'long';
    }>,
  ) => void;
  scanHotVideos: (override?: {
    topics?: NicheType[];
    regions?: SourceRegion[];
    keywords?: string;
    durationFilter?: 'any' | 'short' | 'long';
    limit?: number;
  }) => Promise<void>;
  autoPilotConfig: AutoPilotConfig | null;
  autoPilotLogs: AutoPilotRunLog[];
  autoPilotRunning: boolean;
  saveAutoPilotConfig: (patch: Partial<AutoPilotConfig>) => Promise<void>;
  runAutoPilotNow: () => Promise<void>;

  // Persistent Actions (survive tab switching!)
  busy: BusyFlags;
  importFromUrl: (url: string, cookies?: File | null, targetView?: ActiveView) => Promise<Project | null>;
  uploadLocalVideo: (file: File, targetView?: ActiveView) => Promise<Project | null>;
  createSampleClip: (format: AspectRatio, targetView?: ActiveView) => Promise<Project | null>;
  generateScriptForActive: (opts: {
    niche: NicheType;
    tone: ToneType;
    targetFormat: AspectRatio;
    outputLanguage: OutputLanguage;
    customAngle?: string;
    useVocalTags?: boolean;
    autoInsertMemes?: boolean;
  }) => Promise<void>;
  generateVoiceForActive: (
    voiceConfig?: Partial<Project['voiceConfig']>,
    outputLanguage?: OutputLanguage,
    proAudio?: Partial<Project['proAudio']>,
  ) => Promise<void>;
  autoFixActiveCompliance: () => Promise<void>;
  aiOptimizeActiveProject: () => Promise<AiOptimizationReport | null>;
  aiTuneAutoPilot: (draft?: Partial<AutoPilotConfig>) => Promise<AutoPilotAiTuneResult | null>;
  lastAiReport: AiOptimizationReport | null;
  lastAutoPilotTune: AutoPilotAiTuneResult | null;
  startRenderForActive: () => Promise<void>;
  startExpressForProject: (
    projId: string,
    opts: {
      outputLanguage: OutputLanguage;
      niche: NicheType;
      tone: ToneType;
      targetFormat: AspectRatio;
      subtitlePreset: SubtitlePreset;
      autoInsertMemes: boolean;
      voiceEngine?: TtsEngine;
      voiceId?: string;
      autoPublishPlatforms?: Array<'youtube' | 'tiktok'>;
      privacyStatus?: 'public' | 'unlisted' | 'private';
    },
  ) => Promise<void>;
  startFullServerAz: (opts: {
    projectId?: string;
    url?: string;
    outputLanguage: OutputLanguage;
    niche: NicheType;
    tone: ToneType;
    targetFormat: AspectRatio;
    subtitlePreset: SubtitlePreset;
    autoInsertMemes: boolean;
    voiceEngine?: TtsEngine;
    voiceId?: string;
    autoPublishPlatforms?: Array<'youtube' | 'tiktok'>;
    privacyStatus?: 'public' | 'unlisted' | 'private';
  }) => Promise<ServerAzJob | null>;

  activeAzJob: ServerAzJob | null;
  activeExpressStatus: ExpressRunStatus | null;
  activeRenderStatus: RenderStatus | null;
  activeLiveTask: LiveTaskSummary | null;

  // Exclusive Single-Source Audio Engine
  playingAudioId: string | null;
  audioCurrentTime: number;
  audioDuration: number;
  togglePlayAudio: (id: string, url: string) => void;
  seekAudio: (timeSec: number) => void;
  stopAllMedia: () => void;

  // Preview Modal, Toast, Settings, Mobile Drawer
  previewModal: PreviewModalData | null;
  setPreviewModal: (data: PreviewModalData | null) => void;
  settingsOpen: boolean;
  setSettingsOpen: (v: boolean) => void;
  inspectorDrawerOpen: boolean;
  setInspectorDrawerOpen: (v: boolean) => void;
  toast: { msg: string; type: 'success' | 'error' } | null;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function StudioProvider({ children }: { children: ReactNode }) {
  const { user: authUser, loadingAuth } = useAuth();
  const initialView: ActiveView = (() => {
    if (typeof window === 'undefined') return 'intro';
    if (window.location.pathname.startsWith('/community')) return 'community';
    if (window.location.pathname.startsWith('/intro')) return 'intro';
    try {
      return localStorage.getItem('lumina_auth_token_v1') ? 'express' : 'intro';
    } catch {
      return 'intro';
    }
  })();
  const [darkMode, setDarkMode] = useState(false);
  const [activeView, setActiveViewState] = useState<ActiveView>(initialView);
  const [viewDirection, setViewDirection] = useState<1 | -1>(1);
  const activeViewRef = useRef<ActiveView>(initialView);
  const prevAuthUserIdRef = useRef<string | null>(null);

  const setActiveView = useCallback((next: ActiveView) => {
    const prev = activeViewRef.current;
    if (prev !== next) {
      setViewDirection(VIEW_ORDER[next] >= VIEW_ORDER[prev] ? 1 : -1);
      activeViewRef.current = next;
      setActiveViewState(next);
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        const targetPath = next === 'community' ? '/community' : '/';
        if (window.location.pathname !== targetPath) {
          window.history.replaceState(null, '', targetPath);
        }
      }
    }
  }, []);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [compliance, setCompliance] = useState<ComplianceReport | null>(null);

  const [hotItems, setHotItems] = useState<HotVideoItem[]>([]);
  const [hotFilters, setHotFiltersState] = useState<{
    topics: NicheType[];
    regions: SourceRegion[];
    keywords: string;
    durationFilter: 'any' | 'short' | 'long';
  }>({
    topics: ['tech', 'gadget', 'food'],
    regions: ['CN', 'GLOBAL'],
    keywords: '',
    durationFilter: 'short',
  });

  const [autoPilotConfig, setAutoPilotConfig] = useState<AutoPilotConfig | null>(null);
  const [autoPilotLogs, setAutoPilotLogs] = useState<AutoPilotRunLog[]>([]);
  const [autoPilotRunning, setAutoPilotRunning] = useState(false);

  const [expressStatuses, setExpressStatuses] = useState<Record<string, ExpressRunStatus>>({});
  const [activeAzJob, setActiveAzJob] = useState<ServerAzJob | null>(null);
  const [renderStatuses, setRenderStatuses] = useState<Record<string, RenderStatus>>({});
  const [aiReports, setAiReports] = useState<Record<string, AiOptimizationReport>>({});
  const [lastAutoPilotTune, setLastAutoPilotTune] = useState<AutoPilotAiTuneResult | null>(null);

  const [busy, setBusy] = useState<BusyFlags>({
    importing: false,
    scripting: false,
    voicing: false,
    scanningHot: false,
    fixingYpp: false,
    seoLoading: false,
    optimizingAi: false,
  });

  const [previewModal, setPreviewModal] = useState<PreviewModalData | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inspectorDrawerOpen, setInspectorDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // Exclusive Single-Source Audio Engine
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 5200);
  }, []);

  const pauseAllDomMedia = useCallback((exceptEl?: HTMLMediaElement | null) => {
    document.querySelectorAll('audio, video').forEach((node) => {
      const el = node as HTMLMediaElement;
      if (el.dataset.webrtcMedia === 'true') return; // Never pause concurrent WebRTC Call/Live/Room streams!
      if (el !== exceptEl && !el.paused) {
        el.pause();
      }
    });
  }, []);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingAudioId(null);
    setAudioCurrentTime(0);
  }, []);

  const stopAllMedia = useCallback(() => {
    stopAudio();
    pauseAllDomMedia(null);
  }, [stopAudio, pauseAllDomMedia]);

  // Global DOM play guard: prevents studio audio/video previews from overlapping without interfering with WebRTC streams
  useEffect(() => {
    const onPlayCapture = (ev: Event) => {
      const target = ev.target;
      if (target instanceof HTMLMediaElement) {
        if (target !== audioRef.current) {
          stopAudio();
        }
        if (target.dataset.webrtcMedia === 'true') {
          pauseAllDomMedia(null);
        } else {
          pauseAllDomMedia(target);
        }
      }
    };
    document.addEventListener('play', onPlayCapture, true);
    return () => {
      document.removeEventListener('play', onPlayCapture, true);
    };
  }, [stopAudio, pauseAllDomMedia]);

  // Initialize shared exclusive Audio element
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audioRef.current = audio;

    const onTime = () => setAudioCurrentTime(audio.currentTime || 0);
    const onMeta = () => setAudioDuration(audio.duration || 0);
    const onEnd = () => {
      setPlayingAudioId(null);
      setAudioCurrentTime(0);
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('ended', onEnd);
    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('ended', onEnd);
    };
  }, []);

  const togglePlayAudio = useCallback(
    (id: string, url: string) => {
      const audio = audioRef.current;
      if (!audio) return;

      if (playingAudioId === id) {
        if (audio.paused) {
          pauseAllDomMedia(audio);
          audio.play().catch(() => {});
        } else {
          audio.pause();
          setPlayingAudioId(null);
        }
        return;
      }

      pauseAllDomMedia(audio);
      audio.pause();
      audio.src = url;
      audio.currentTime = 0;
      setAudioCurrentTime(0);
      setPlayingAudioId(id);
      audio.play().catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setPlayingAudioId(null);
        notify(`Không phát được âm thanh: ${err instanceof Error ? err.message : ''}`, 'error');
      });
    },
    [playingAudioId, pauseAllDomMedia, notify],
  );

  const seekAudio = useCallback((timeSec: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = Math.max(0, timeSec);
    setAudioCurrentTime(audioRef.current.currentTime);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const toggleDarkModeWithWave = useCallback(
    (e?: ReactMouseEvent) => {
      const nextDark = !darkMode;
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };
      if (
        !doc.startViewTransition ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        setDarkMode(nextDark);
        return;
      }
      const x = e ? e.clientX : window.innerWidth / 2;
      const y = e ? e.clientY : window.innerHeight / 2;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );
      const transition = doc.startViewTransition(() => {
        document.documentElement.classList.toggle('dark', nextDark);
        setDarkMode(nextDark);
      });
      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 420,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            },
          );
        })
        .catch(() => {});
    },
    [darkMode],
  );

  const updateProjectState = useCallback((proj: Project, comp: ComplianceReport) => {
    setActiveProject(proj);
    setCompliance(comp);
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === proj.id);
      const enriched = { ...proj, complianceScore: comp.score };
      return exists ? prev.map((p) => (p.id === proj.id ? enriched : p)) : [enriched, ...prev];
    });
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const hRes = await api.health();
      setHealth(hRes);
      setSettings(hRes.settings);

      if (!authUser) {
        setProjects([]);
        setActiveProject(null);
        setCompliance(null);
        return;
      }

      const [pRes, apRes, jobsRes] = await Promise.all([
        api.listProjects(),
        api.getAutoPilotConfig(),
        api.listActiveServerJobs().catch(() => ({ ok: true, jobs: [] as ServerAzJob[] })),
      ]);
      setProjects(pRes.projects);
      setAutoPilotConfig(apRes.config);
      setAutoPilotLogs(apRes.logs);
      setAutoPilotRunning(apRes.logs.some((l) => l.status === 'running'));
      if (jobsRes.jobs && jobsRes.jobs.length > 0) {
        setActiveAzJob(jobsRes.jobs[0]);
      }
      if (pRes.projects.length > 0) {
        const firstId = pRes.projects[0].id;
        const [detail, rStat, eStat] = await Promise.all([
          api.getProject(firstId),
          api.getRenderStatus(firstId),
          api.getExpressStatus(firstId),
        ]);
        setActiveProject(detail.project);
        setCompliance(detail.compliance);
        setRenderStatuses((prev) => ({ ...prev, [firstId]: rStat.renderStatus }));
        setExpressStatuses((prev) => ({ ...prev, [firstId]: eStat.expressStatus }));
      }
    } catch {
      // ignore boot race
    }
  }, [authUser]);

  useEffect(() => {
    if (loadingAuth) return;
    refreshAll();
    const curUid = authUser?.userId || null;
    if (!prevAuthUserIdRef.current && curUid && activeViewRef.current === 'intro') {
      setActiveView('express');
    }
    prevAuthUserIdRef.current = curUid;
  }, [loadingAuth, authUser?.userId, refreshAll, setActiveView]);

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.data?.type === 'lumina-oauth') {
        api.getSettings().then((s) => {
          setSettings(s.settings);
          notify(`Đã kết nối thành công ${String(ev.data.platform).toUpperCase()}!`, 'success');
        });
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [notify]);

  // App-level persistent Express Pipeline Polling (never drops when changing tabs!)
  const activeExpressIds = useMemo(
    () =>
      Object.values(expressStatuses)
        .filter((s) => !['idle', 'done', 'error'].includes(s.stage))
        .map((s) => s.projectId),
    [expressStatuses],
  );

  useEffect(() => {
    if (activeExpressIds.length === 0) return;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      for (const pid of activeExpressIds) {
        try {
          const res = await api.getExpressStatus(pid);
          setExpressStatuses((prev) => ({ ...prev, [pid]: res.expressStatus }));
          if (res.project && res.compliance && (!activeProject || activeProject.id === pid)) {
            updateProjectState(res.project, res.compliance);
          }
          if (res.expressStatus.stage === 'done') {
            notify('Video đã tự động hoàn thiện từ A-Z!', 'success');
          } else if (res.expressStatus.stage === 'error') {
            notify(res.expressStatus.error || 'Chạy tự động gặp lỗi', 'error');
          }
        } catch {
          // ignore transient poll
        }
      }
    }, 1800);
    return () => clearInterval(timer);
  }, [activeExpressIds, activeProject?.id, updateProjectState, notify]);

  // App-level persistent Render Polling (never drops when changing tabs!)
  const activeRenderIds = useMemo(
    () =>
      Object.values(renderStatuses)
        .filter((s) => s.status === 'rendering')
        .map((s) => s.projectId),
    [renderStatuses],
  );

  useEffect(() => {
    if (activeRenderIds.length === 0) return;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      for (const pid of activeRenderIds) {
        try {
          const res = await api.getRenderStatus(pid);
          setRenderStatuses((prev) => ({ ...prev, [pid]: res.renderStatus }));
          if (res.project && res.compliance && (!activeProject || activeProject.id === pid)) {
            updateProjectState(res.project, res.compliance);
          }
          if (res.renderStatus.status === 'done') {
            notify('Xuất video hoàn tất! Sẵn sàng xem & đăng lên kênh.', 'success');
          } else if (res.renderStatus.status === 'error') {
            notify(res.renderStatus.error || 'Xuất video thất bại', 'error');
          }
        } catch {
          // ignore transient poll
        }
      }
    }, 1800);
    return () => clearInterval(timer);
  }, [activeRenderIds, activeProject?.id, updateProjectState, notify]);

  // AutoPilot Log Polling
  useEffect(() => {
    if (!autoPilotRunning) return;
    const t = setInterval(async () => {
      if (document.hidden) return;
      try {
        const res = await api.getAutoPilotLogs();
        setAutoPilotLogs(res.logs);
        setAutoPilotConfig(res.config);
        const stillRunning = res.logs.some((l) => l.status === 'running');
        if (!stillRunning) {
          setAutoPilotRunning(false);
          refreshAll();
          notify('Chu kỳ Auto-Pilot đã hoàn tất!', 'success');
        }
      } catch {
        // ignore
      }
    }, 3000);
    return () => clearInterval(t);
  }, [autoPilotRunning, refreshAll, notify]);

  const selectProject = useCallback(
    async (id: string, targetView?: ActiveView) => {
      stopAllMedia();
      try {
        const [res, rStat, eStat] = await Promise.all([
          api.getProject(id),
          api.getRenderStatus(id),
          api.getExpressStatus(id),
        ]);
        updateProjectState(res.project, res.compliance);
        setRenderStatuses((prev) => ({ ...prev, [id]: rStat.renderStatus }));
        setExpressStatuses((prev) => ({ ...prev, [id]: eStat.expressStatus }));
        if (targetView) setActiveView(targetView);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Không mở được dự án', 'error');
      }
    },
    [stopAllMedia, updateProjectState, notify],
  );

  const deleteProjectById = useCallback(
    async (id: string) => {
      stopAllMedia();
      await api.deleteProject(id);
      const list = await api.listProjects();
      setProjects(list.projects);
      if (activeProject?.id === id) {
        if (list.projects.length > 0) {
          await selectProject(list.projects[0].id);
        } else {
          setActiveProject(null);
          setCompliance(null);
        }
      }
      notify('Đã xóa dự án.', 'success');
    },
    [stopAllMedia, activeProject?.id, selectProject, notify],
  );

  const setHotFilters = useCallback(
    (
      patch: Partial<{
        topics: NicheType[];
        regions: SourceRegion[];
        keywords: string;
        durationFilter: 'any' | 'short' | 'long';
      }>,
    ) => {
      setHotFiltersState((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const scanHotVideos = useCallback(
    async (override?: {
      topics?: NicheType[];
      regions?: SourceRegion[];
      keywords?: string;
      durationFilter?: 'any' | 'short' | 'long';
      limit?: number;
    }) => {
      setBusy((b) => ({ ...b, scanningHot: true }));
      try {
        const res = await api.discoverHot({
          topics: override?.topics || hotFilters.topics,
          regions: override?.regions || hotFilters.regions,
          keywords: override?.keywords ?? hotFilters.keywords,
          durationFilter: override?.durationFilter || hotFilters.durationFilter,
          limit: override?.limit || 12,
        });
        setHotItems(res.items);
        notify(`Tìm thấy ${res.items.length} video đang thịnh hành!`, 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Lỗi quét video hot', 'error');
      } finally {
        setBusy((b) => ({ ...b, scanningHot: false }));
      }
    },
    [hotFilters, notify],
  );

  const saveAutoPilotConfig = useCallback(
    async (patch: Partial<AutoPilotConfig>) => {
      const next = { ...(autoPilotConfig || {}), ...patch };
      const res = await api.saveAutoPilotConfig(next);
      setAutoPilotConfig(res.config);
      notify('Đã lưu cấu hình Auto-Pilot!', 'success');
    },
    [autoPilotConfig, notify],
  );

  const runAutoPilotNow = useCallback(async () => {
    setAutoPilotRunning(true);
    try {
      const res = await api.runAutoPilotNow();
      setAutoPilotLogs(res.logs);
      notify('Đã kích hoạt chu kỳ Auto-Pilot săn & dựng video hot!', 'success');
    } catch (err) {
      setAutoPilotRunning(false);
      notify(err instanceof Error ? err.message : 'Lỗi chạy Auto-Pilot', 'error');
    }
  }, [notify]);

  const importFromUrl = useCallback(
    async (url: string, cookies?: File | null, targetView?: ActiveView) => {
      setBusy((b) => ({ ...b, importing: true }));
      try {
        const res = await api.importUrl(url, cookies);
        updateProjectState(res.project, res.compliance);
        if (targetView) setActiveView(targetView);
        notify(`Đã lấy video "${res.project.title}" — có thể xem trước ngay!`, 'success');
        return res.project;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Không tải được video từ URL', 'error');
        return null;
      } finally {
        setBusy((b) => ({ ...b, importing: false }));
      }
    },
    [updateProjectState, notify],
  );

  const uploadLocalVideo = useCallback(
    async (file: File, targetView?: ActiveView) => {
      setBusy((b) => ({ ...b, importing: true }));
      try {
        const res = await api.uploadVideo(file);
        updateProjectState(res.project, res.compliance);
        if (targetView) setActiveView(targetView);
        notify(`Đã nạp "${res.project.title}"!`, 'success');
        return res.project;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Lỗi tải video lên', 'error');
        return null;
      } finally {
        setBusy((b) => ({ ...b, importing: false }));
      }
    },
    [updateProjectState, notify],
  );

  const createSampleClip = useCallback(
    async (format: AspectRatio, targetView?: ActiveView) => {
      setBusy((b) => ({ ...b, importing: true }));
      try {
        const res = await api.createDemoProject(format);
        updateProjectState(res.project, res.compliance);
        if (targetView) setActiveView(targetView);
        notify('Đã khởi tạo clip mẫu 18s sẵn sàng biên tập!', 'success');
        return res.project;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Không khởi tạo được clip mẫu', 'error');
        return null;
      } finally {
        setBusy((b) => ({ ...b, importing: false }));
      }
    },
    [updateProjectState, notify],
  );

  const generateScriptForActive = useCallback(
    async (opts: {
      niche: NicheType;
      tone: ToneType;
      targetFormat: AspectRatio;
      outputLanguage: OutputLanguage;
      customAngle?: string;
      useVocalTags?: boolean;
      autoInsertMemes?: boolean;
    }) => {
      if (!activeProject) return;
      setBusy((b) => ({ ...b, scripting: true }));
      try {
        const res = await api.generateScript(activeProject.id, opts);
        updateProjectState(res.project, res.compliance);
        notify('Đã viết xong kịch bản review kèm gợi ý Meme & SEO!', 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Lỗi tạo kịch bản', 'error');
      } finally {
        setBusy((b) => ({ ...b, scripting: false }));
      }
    },
    [activeProject, updateProjectState, notify],
  );

  const generateVoiceForActive = useCallback(
    async (
      voiceConfig?: Partial<Project['voiceConfig']>,
      outputLanguage?: OutputLanguage,
      proAudio?: Partial<Project['proAudio']>,
    ) => {
      if (!activeProject) return;
      stopAllMedia();
      setBusy((b) => ({ ...b, voicing: true }));
      try {
        const res = await api.generateTts(
          activeProject.id,
          voiceConfig,
          outputLanguage,
          proAudio,
        );
        updateProjectState(res.project, res.compliance);
        notify(
          res.fallbackNotice ||
            `Đã tạo & xử lý ấm giọng cho ${res.project.scenes.length} cảnh!`,
          'success',
        );
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Lỗi tạo giọng đọc', 'error');
      } finally {
        setBusy((b) => ({ ...b, voicing: false }));
      }
    },
    [activeProject, stopAllMedia, updateProjectState, notify],
  );

  const autoFixActiveCompliance = useCallback(async () => {
    if (!activeProject) return;
    setBusy((b) => ({ ...b, fixingYpp: true }));
    try {
      const res = await api.autoFixCompliance(activeProject.id);
      updateProjectState(res.project, res.compliance);
      notify(`Đã tối ưu chuẩn YPP (${res.compliance.score}/100)!`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi tối ưu YPP', 'error');
    } finally {
      setBusy((b) => ({ ...b, fixingYpp: false }));
    }
  }, [activeProject, updateProjectState, notify]);

  const aiOptimizeActiveProject = useCallback(async () => {
    if (!activeProject) return null;
    setBusy((b) => ({ ...b, optimizingAi: true }));
    try {
      const res = await api.aiOptimizeProject(activeProject.id);
      updateProjectState(res.project, res.compliance);
      setAiReports((prev) => ({ ...prev, [activeProject.id]: res.report }));
      notify(
        `Đã tự cải tiến dự án (${res.report.scoreBefore} → ${res.report.scoreAfter}/100, +${res.report.retentionBoostPct}% giữ chân)!`,
        'success',
      );
      return res.report;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi AI tự cải tiến dự án', 'error');
      return null;
    } finally {
      setBusy((b) => ({ ...b, optimizingAi: false }));
    }
  }, [activeProject, updateProjectState, notify]);

  const aiTuneAutoPilot = useCallback(
    async (draft?: Partial<AutoPilotConfig>) => {
      setBusy((b) => ({ ...b, optimizingAi: true }));
      try {
        const res = await api.aiTuneAutoPilot(draft || autoPilotConfig || {});
        setAutoPilotConfig(res.config);
        setLastAutoPilotTune({
          config: res.config,
          changes: res.changes,
          usedAi: res.usedAi,
          summary: res.summary,
        });
        notify(
          res.usedAi
            ? 'AI Lumina đã tự cân chỉnh thông số Auto-Pilot!'
            : 'Đã tự tối ưu thông số Auto-Pilot chuẩn YPP!',
          'success',
        );
        return {
          config: res.config,
          changes: res.changes,
          usedAi: res.usedAi,
          summary: res.summary,
        };
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Lỗi AI tối ưu Auto-Pilot', 'error');
        return null;
      } finally {
        setBusy((b) => ({ ...b, optimizingAi: false }));
      }
    },
    [autoPilotConfig, notify],
  );

  const startRenderForActive = useCallback(async () => {
    if (!activeProject) return;
    stopAllMedia();
    try {
      const res = await api.startRender(activeProject.id);
      setRenderStatuses((prev) => ({
        ...prev,
        [activeProject.id]: {
          ...res.status,
          status: 'rendering',
          progress: Math.max(8, res.status.progress),
        },
      }));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thể bắt đầu xuất video', 'error');
    }
  }, [activeProject, stopAllMedia, notify]);

  const startExpressForProject = useCallback(
    async (
      projId: string,
      opts: {
        outputLanguage: OutputLanguage;
        niche: NicheType;
        tone: ToneType;
        targetFormat: AspectRatio;
        subtitlePreset: SubtitlePreset;
        autoInsertMemes: boolean;
        voiceEngine?: TtsEngine;
        voiceId?: string;
        autoPublishPlatforms?: Array<'youtube' | 'tiktok'>;
        privacyStatus?: 'public' | 'unlisted' | 'private';
      },
    ) => {
      stopAllMedia();
      const res = await api.startExpressRun(projId, opts);
      setExpressStatuses((prev) => ({ ...prev, [projId]: res.status }));
    },
    [stopAllMedia],
  );

  const startFullServerAz = useCallback(
    async (opts: {
      projectId?: string;
      url?: string;
      outputLanguage: OutputLanguage;
      niche: NicheType;
      tone: ToneType;
      targetFormat: AspectRatio;
      subtitlePreset: SubtitlePreset;
      autoInsertMemes: boolean;
      voiceEngine?: TtsEngine;
      voiceId?: string;
      autoPublishPlatforms?: Array<'youtube' | 'tiktok'>;
      privacyStatus?: 'public' | 'unlisted' | 'private';
    }) => {
      stopAllMedia();
      try {
        const res = await api.startServerAzJob(opts);
        setActiveAzJob(res.job);
        return res.job;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Không thể khởi động tác vụ A–Z trên Server', 'error');
        return null;
      }
    },
    [stopAllMedia, notify],
  );

  // App-level Server A-Z Background Job Polling
  useEffect(() => {
    if (!activeAzJob || ['done', 'error'].includes(activeAzJob.stage)) return;
    const jobId = activeAzJob.jobId;
    const timer = setInterval(async () => {
      try {
        const res = await api.getServerAzJob(jobId);
        setActiveAzJob(res.job);
        if (res.project && res.compliance) {
          updateProjectState(res.project, res.compliance);
        }
        if (res.job.stage === 'done') {
          notify('Video A–Z đã hoàn thiện 100% trên Server!', 'success');
        } else if (res.job.stage === 'error') {
          notify(res.job.error || 'Tác vụ A–Z trên Server gặp lỗi', 'error');
        }
      } catch {
        // ignore transient poll while Render container handles load
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [activeAzJob?.jobId, activeAzJob?.stage, updateProjectState, notify]);

  const activeExpressStatus = activeProject ? expressStatuses[activeProject.id] || null : null;
  const activeRenderStatus = activeProject ? renderStatuses[activeProject.id] || null : null;
  const lastAiReport = activeProject ? aiReports[activeProject.id] || null : null;

  const activeLiveTask: LiveTaskSummary | null = useMemo(() => {
    if (activeAzJob && !['done', 'error'].includes(activeAzJob.stage)) {
      return {
        label: `Server A–Z: ${activeAzJob.message}`,
        progress: activeAzJob.progress,
        targetView: 'express',
      };
    }
    const expRunning = Object.values(expressStatuses).find(
      (s) => !['idle', 'done', 'error'].includes(s.stage),
    );
    if (expRunning) {
      return {
        label: `1 Chạm: ${expRunning.message}`,
        progress: expRunning.progress,
        targetView: 'express',
      };
    }
    const renRunning = Object.values(renderStatuses).find((s) => s.status === 'rendering');
    if (renRunning) {
      return {
        label: `Đang xuất video`,
        progress: renRunning.progress,
        targetView: 'render',
      };
    }
    if (busy.optimizingAi) return { label: 'AI đang phân tích & tối ưu...', targetView: 'script' };
    if (busy.voicing) return { label: 'Đang thu âm giọng đọc...', targetView: 'voice' };
    if (busy.scripting) return { label: 'AI đang viết kịch bản...', targetView: 'script' };
    if (busy.importing) return { label: 'Server đang tải video nguồn...', targetView: 'import' };
    if (busy.scanningHot) return { label: 'Đang quét video hot...', targetView: 'autopilot' };
    if (autoPilotRunning) return { label: 'Auto-Pilot đang chạy...', targetView: 'autopilot' };
    return null;
  }, [activeAzJob, expressStatuses, renderStatuses, busy, autoPilotRunning]);

  const value: StudioContextValue = {
    darkMode,
    setDarkMode,
    toggleDarkModeWithWave,
    activeView,
    viewDirection,
    setActiveView,
    health,
    settings,
    setSettings,
    projects,
    activeProject,
    compliance,
    selectProject,
    deleteProjectById,
    updateProjectState,
    refreshAll,
    hotItems,
    hotFilters,
    setHotFilters,
    scanHotVideos,
    autoPilotConfig,
    autoPilotLogs,
    autoPilotRunning,
    saveAutoPilotConfig,
    runAutoPilotNow,
    busy,
    importFromUrl,
    uploadLocalVideo,
    createSampleClip,
    generateScriptForActive,
    generateVoiceForActive,
    autoFixActiveCompliance,
    aiOptimizeActiveProject,
    aiTuneAutoPilot,
    lastAiReport,
    lastAutoPilotTune,
    startRenderForActive,
    startExpressForProject,
    startFullServerAz,
    activeAzJob,
    activeExpressStatus,
    activeRenderStatus,
    activeLiveTask,
    playingAudioId,
    audioCurrentTime,
    audioDuration,
    togglePlayAudio,
    seekAudio,
    stopAllMedia,
    previewModal,
    setPreviewModal,
    settingsOpen,
    setSettingsOpen,
    inspectorDrawerOpen,
    setInspectorDrawerOpen,
    toast,
    notify,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}
