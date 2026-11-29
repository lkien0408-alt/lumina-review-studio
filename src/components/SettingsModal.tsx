import { useEffect, useRef, useState } from 'react';
import {
  X,
  KeyRound,
  Youtube,
  Share2,
  Cpu,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Unlink,
  Radar,
  Loader2,
  ChevronDown,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useStudio } from '../context/StudioContext';
import { ModalShell } from './ModalShell';
import { AnimatedSegmentedControl } from './MotionPrimitives';

type SettingsTab = 'ai' | 'youtube' | 'tiktok' | 'system';

export function SettingsModal() {
  const { user: authUser, quota } = useAuth();
  const {
    settingsOpen,
    setSettingsOpen,
    setActiveView,
    health,
    settings,
    setSettings,
    notify,
  } = useStudio();

  const [tab, setTab] = useState<SettingsTab>('ai');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [elevenLabsApiKey, setElevenLabsApiKey] = useState('');
  const [youtubeClientId, setYoutubeClientId] = useState('');
  const [youtubeClientSecret, setYoutubeClientSecret] = useState('');
  const resolveRedirectUri = (suffix: string, saved?: string) => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    const fallback = `${origin}${suffix}`;
    if (!saved) return fallback;
    if (
      origin &&
      !origin.includes('localhost') &&
      !origin.includes('127.0.0.1') &&
      saved.includes('localhost')
    ) {
      return fallback;
    }
    return saved;
  };

  const [youtubeRedirectUri, setYoutubeRedirectUri] = useState(
    resolveRedirectUri('/api/auth/youtube/callback', settings?.youtubeRedirectUri),
  );
  const [tiktokClientKey, setTiktokClientKey] = useState('');
  const [tiktokClientSecret, setTiktokClientSecret] = useState('');
  const [tiktokRedirectUri, setTiktokRedirectUri] = useState(
    resolveRedirectUri('/api/auth/tiktok/callback', settings?.tiktokRedirectUri),
  );
  const [cookiesText, setCookiesText] = useState('');
  const [uploadingCookies, setUploadingCookies] = useState(false);
  const cookiesFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setYoutubeRedirectUri(resolveRedirectUri('/api/auth/youtube/callback', settings?.youtubeRedirectUri));
    setTiktokRedirectUri(resolveRedirectUri('/api/auth/tiktok/callback', settings?.tiktokRedirectUri));
  }, [settings?.youtubeRedirectUri, settings?.tiktokRedirectUri]);

  const [saving, setSaving] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [connectingPlatform, setConnectingPlatform] = useState<'youtube' | 'tiktok' | null>(null);
  const isAdmin = authUser?.plan === 'admin';

  async function handleSave() {
    if (!isAdmin) return;
    setSaving(true);
    try {
      const payload: Record<string, string> = {};
      if (geminiApiKey.trim()) payload.geminiApiKey = geminiApiKey.trim();
      if (elevenLabsApiKey.trim()) payload.elevenLabsApiKey = elevenLabsApiKey.trim();
      if (youtubeClientId.trim()) payload.youtubeClientId = youtubeClientId.trim();
      if (youtubeClientSecret.trim()) payload.youtubeClientSecret = youtubeClientSecret.trim();
      if (youtubeRedirectUri.trim()) payload.youtubeRedirectUri = youtubeRedirectUri.trim();
      if (tiktokClientKey.trim()) payload.tiktokClientKey = tiktokClientKey.trim();
      if (tiktokClientSecret.trim()) payload.tiktokClientSecret = tiktokClientSecret.trim();
      if (tiktokRedirectUri.trim()) payload.tiktokRedirectUri = tiktokRedirectUri.trim();

      const res = await api.saveSettings(payload);
      setSettings(res.settings);
      setGeminiApiKey('');
      setElevenLabsApiKey('');
      setYoutubeClientId('');
      setYoutubeClientSecret('');
      setTiktokClientKey('');
      setTiktokClientSecret('');
      notify('Đã lưu cấu hình Admin thành công!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi lưu cài đặt', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestGemini() {
    setTestingGemini(true);
    try {
      const res = await api.testGemini(isAdmin ? geminiApiKey.trim() || undefined : undefined);
      notify(res.message, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Test AI Lumina thất bại', 'error');
    } finally {
      setTestingGemini(false);
    }
  }

  async function handleConnectYoutube() {
    setConnectingPlatform('youtube');
    try {
      const res = await api.getYoutubeAuthUrl();
      window.open(res.url, 'youtube-oauth', 'width=560,height=700');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi mở đăng nhập OAuth YouTube', 'error');
    } finally {
      setConnectingPlatform(null);
    }
  }

  async function handleConnectTiktok() {
    setConnectingPlatform('tiktok');
    try {
      const res = await api.getTiktokAuthUrl();
      window.open(res.url, 'tiktok-oauth', 'width=560,height=700');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lỗi mở đăng nhập OAuth TikTok', 'error');
    } finally {
      setConnectingPlatform(null);
    }
  }

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof KeyRound }> = [
    { id: 'ai', label: 'AI & Giọng Đọc', icon: KeyRound },
    { id: 'youtube', label: 'YouTube API', icon: Youtube },
    { id: 'tiktok', label: 'TikTok API', icon: Share2 },
    { id: 'system', label: 'Hệ Thống', icon: Cpu },
  ];

  const caps = health?.capabilities;

  return (
    <ModalShell open={settingsOpen} onClose={() => setSettingsOpen(false)}>
      <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-4 border-b border-[var(--border-hairline)] gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight truncate">Cài Đặt Lumina Studio</h2>
          <p className="text-xs text-[var(--text-secondary)] leading-snug">
            Quản lý AI Lumina, ElevenLabs, YouTube/TikTok OAuth và tăng tốc phần cứng
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              setActiveView('autopilot');
            }}
            className="apple-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
          >
            <Radar className="w-3.5 h-3.5 text-[var(--accent-amber)]" />
            <span className="hidden sm:inline">Cấu hình Auto-Pilot</span>
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--bg-surface-muted)] hover:opacity-80"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="shrink-0 px-4 sm:px-6 pt-3.5 pb-1">
        <AnimatedSegmentedControl<SettingsTab>
          layoutId="settingsTabPill"
          columns={4}
          size="sm"
          value={tab}
          onChange={setTab}
          options={tabs.map((t) => {
            const Icon = t.icon;
            return {
              id: t.id,
              label: t.label,
              icon: <Icon className="w-3.5 h-3.5 shrink-0" />,
            };
          })}
        />
      </div>

      <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto space-y-5">
        {tab === 'ai' && (
          <>
            <div className="apple-inset p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold">AI Lumina Tích Hợp Sẵn</h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Hệ thống đã tích hợp trực tiếp AI Lumina phân tích video, giọng đọc 11 ngôn ngữ & tạo nhạc nền — bạn không cần tự cài đặt API Key.
                  </p>
                </div>
                <span
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                    settings?.hasGeminiKey
                      ? 'bg-[var(--accent-green-soft)] text-[var(--accent-green)]'
                      : 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                  }`}
                >
                  {settings?.hasGeminiKey ? 'Đang hoạt động' : 'Đang tạm bảo trì'}
                </span>
              </div>

              {quota && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  {[
                    { label: 'Lượt AI Lumina', val: quota.aiCredits },
                    { label: 'Xuất Video Cloud', val: quota.renders },
                    { label: 'Nghe Thử Giọng AI', val: quota.ttsPreviews },
                  ].map((item) => {
                    const pct = Math.min(100, Math.round((item.val.remaining / Math.max(1, item.val.limit)) * 100));
                    return (
                      <div key={item.label} className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-[var(--text-secondary)]">{item.label}</span>
                          <span className="font-bold tabular-nums">{item.val.remaining}/{item.val.limit}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                          <div className="h-full rounded-full bg-[var(--accent-blue)]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Gói hiện tại: <strong>{quota?.planLabel || (authUser ? 'Thành Viên' : 'Chưa đăng nhập')}</strong> • Làm mới 00:00 hằng ngày (GMT+7)
                </span>
                <button
                  type="button"
                  onClick={handleTestGemini}
                  disabled={testingGemini}
                  className="apple-btn-secondary px-4 py-2 text-xs"
                >
                  {testingGemini ? 'Đang kiểm tra...' : 'Kiểm Tra Kết Nối AI Lumina'}
                </button>
              </div>

              {authUser?.plan === 'admin' && (
                <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                    Quản trị viên (Admin): Cập nhật khóa dịch vụ AI ({settings?.geminiKeyPreview || 'Mặc định ENV'})
                  </label>
                  <input
                    type="password"
                    value={geminiApiKey}
                    onChange={(e) => setGeminiApiKey(e.target.value)}
                    placeholder="Dán khóa mới nếu Admin muốn cập nhật"
                    className="apple-input w-full px-3.5 py-2 text-xs"
                  />
                </div>
              )}
            </div>

            {isAdmin && (
              <div className="apple-inset p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">ElevenLabs API Key (Admin)</h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Bổ sung giọng ElevenLabs Multilingual v2 bên cạnh AI Lumina Voice và giọng Neural miễn phí.
                    </p>
                  </div>
                  <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                    {settings?.hasElevenLabsKey
                      ? `Đã lưu (${settings.elevenLabsKeyPreview || 'Bảo mật'})`
                      : 'Chưa thiết lập'}
                  </span>
                </div>
                <input
                  type="password"
                  value={elevenLabsApiKey}
                  onChange={(e) => setElevenLabsApiKey(e.target.value)}
                  placeholder="Dán sk_... nếu Admin muốn dùng ElevenLabs"
                  className="apple-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
            )}
          </>
          )}

          {tab === 'youtube' && (
            <div className="space-y-4">
              <div className="apple-inset p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold">Kết nối YouTube OAuth 2.0</h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {settings?.youtubeConnected
                      ? `Đã xác thực kênh riêng: ${settings.youtubeChannel?.channelTitle || 'Kênh YouTube'}`
                      : settings?.youtubeConfigured
                        ? 'Đăng nhập bằng tài khoản Google thật của bạn để cấp quyền tự động tải video lên YouTube'
                        : 'Chưa cấu hình Google OAuth App (Client ID/Secret) trên máy chủ.'}
                  </p>
                </div>
                {settings?.youtubeConnected ? (
                  <div className="flex items-center gap-2 shrink-0">
                    {settings.youtubeChannel?.channelUrl && (
                      <a
                        href={settings.youtubeChannel.channelUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="apple-btn-secondary px-3 py-2 text-xs flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Mở kênh</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.disconnectYoutube();
                        setSettings(res.settings);
                        notify('Đã ngắt kết nối YouTube OAuth.', 'success');
                      }}
                      className="apple-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      Ngắt kết nối
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={connectingPlatform === 'youtube' || !settings?.youtubeConfigured}
                    onClick={handleConnectYoutube}
                    className="apple-btn-primary px-4 py-2 text-xs flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    {connectingPlatform === 'youtube' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Youtube className="w-3.5 h-3.5" />
                    )}
                    <span>Đăng nhập Google / YouTube</span>
                  </button>
                )}
              </div>

              {isAdmin ? (
                <details className="apple-inset p-3.5 group" open={!settings?.youtubeConfigured}>
                  <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                    <span>Quản trị viên (Admin): Cấu hình Google Cloud OAuth App</span>
                    <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="grid gap-3 pt-3 mt-3 border-t border-[var(--border-hairline)]">
                    <div>
                      <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                        Google OAuth Client ID {settings?.youtubeClientIdPreview && `(${settings.youtubeClientIdPreview})`}
                      </label>
                      <input
                        type="text"
                        value={youtubeClientId}
                        onChange={(e) => setYoutubeClientId(e.target.value)}
                        placeholder="xxxx.apps.googleusercontent.com"
                        className="apple-input w-full px-3.5 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                        Google OAuth Client Secret
                      </label>
                      <input
                        type="password"
                        value={youtubeClientSecret}
                        onChange={(e) => setYoutubeClientSecret(e.target.value)}
                        placeholder="GOCSPX-..."
                        className="apple-input w-full px-3.5 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                        Redirect URI (Dán vào Authorized Redirect URIs trên Google Cloud)
                      </label>
                      <input
                        type="text"
                        value={youtubeRedirectUri}
                        onChange={(e) => setYoutubeRedirectUri(e.target.value)}
                        className="apple-input w-full px-3.5 py-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                </details>
              ) : (
                <div className="apple-inset p-3.5 flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
                  <ShieldCheck className="w-4 h-4 text-[var(--accent-blue)] shrink-0 mt-0.5" />
                  <span>
                    Mỗi tài khoản lưu token YouTube OAuth 2.0 riêng biệt trên cơ sở dữ liệu bảo mật. Bạn chỉ cần đăng nhập Google một lần qua nút trên (khi Admin kích hoạt OAuth App) hoặc tải MP4 thành phẩm về tự đăng.
                  </span>
                </div>
              )}
            </div>
          )}

          {tab === 'tiktok' && (
            <div className="space-y-4">
              <div className="apple-inset p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold">Kết nối TikTok Login & Upload OAuth 2.0</h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {settings?.tiktokConnected
                      ? `Đã xác thực tài khoản riêng: ${settings.tiktokAccount?.displayName || 'TikTok Account'}`
                      : settings?.tiktokConfigured
                        ? 'Đăng nhập trực tiếp qua cổng ủy quyền TikTok Developer để đẩy video tự động'
                        : 'Chưa cấu hình TikTok Developer App (Client Key/Secret) trên máy chủ.'}
                  </p>
                </div>
                {settings?.tiktokConnected ? (
                  <div className="flex items-center gap-2 shrink-0">
                    {settings.tiktokAccount?.profileUrl && (
                      <a
                        href={settings.tiktokAccount.profileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="apple-btn-secondary px-3 py-2 text-xs flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Mở kênh</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.disconnectTiktok();
                        setSettings(res.settings);
                        notify('Đã ngắt kết nối TikTok OAuth.', 'success');
                      }}
                      className="apple-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      Ngắt kết nối
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={connectingPlatform === 'tiktok' || !settings?.tiktokConfigured}
                    onClick={handleConnectTiktok}
                    className="apple-btn-primary px-4 py-2 text-xs flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    {connectingPlatform === 'tiktok' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                    <span>Đăng nhập TikTok OAuth</span>
                  </button>
                )}
              </div>

              {isAdmin ? (
                <details className="apple-inset p-3.5 group" open={!settings?.tiktokConfigured}>
                  <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                    <span>Quản trị viên (Admin): Cấu hình TikTok Developer OAuth App</span>
                    <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="grid gap-3 pt-3 mt-3 border-t border-[var(--border-hairline)]">
                    <div>
                      <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                        TikTok Client Key {settings?.tiktokClientKeyPreview && `(${settings.tiktokClientKeyPreview})`}
                      </label>
                      <input
                        type="text"
                        value={tiktokClientKey}
                        onChange={(e) => setTiktokClientKey(e.target.value)}
                        placeholder="aw..."
                        className="apple-input w-full px-3.5 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                        TikTok Client Secret
                      </label>
                      <input
                        type="password"
                        value={tiktokClientSecret}
                        onChange={(e) => setTiktokClientSecret(e.target.value)}
                        placeholder="Nhập Client Secret"
                        className="apple-input w-full px-3.5 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                        Redirect URI (Dán vào Login Kit Redirect URI trên TikTok Developer)
                      </label>
                      <input
                        type="text"
                        value={tiktokRedirectUri}
                        onChange={(e) => setTiktokRedirectUri(e.target.value)}
                        className="apple-input w-full px-3.5 py-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                </details>
              ) : (
                <div className="apple-inset p-3.5 flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
                  <ShieldCheck className="w-4 h-4 text-[var(--accent-blue)] shrink-0 mt-0.5" />
                  <span>
                    Xác thực OAuth 2.0 chuẩn PKCE gắn riêng theo từng tài khoản thành viên. Khi Admin cấu hình Client Key/Secret, bạn bấm "Đăng nhập TikTok OAuth" để liên kết kênh chính chủ của mình.
                  </span>
                </div>
              )}
            </div>
          )}

          {tab === 'system' && (
            <div className="space-y-4">
              {isAdmin && (
              <div className="apple-inset p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold">
                      Kho Cookies Tải Video Trên Server (cookies.txt)
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      Nạp cookies Netscape một lần lên Server để tải tự động Bilibili, Douyin, TikTok mà không cần qua máy người dùng.
                    </p>
                  </div>
                  <span
                    className={`text-[10.5px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                      settings?.hasServerCookies
                        ? 'bg-[var(--accent-green-soft)] text-[var(--accent-green)]'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {settings?.hasServerCookies ? 'Đã nạp Cookies trên Server' : 'Chưa có Cookies Server'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingCookies}
                    onClick={() => cookiesFileRef.current?.click()}
                    className="apple-btn-secondary px-3 py-1.5 text-xs"
                  >
                    {uploadingCookies ? 'Đang nạp...' : 'Chọn file cookies.txt lên Server'}
                  </button>
                  <input
                    ref={cookiesFileRef}
                    type="file"
                    accept=".txt,text/plain"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setUploadingCookies(true);
                      try {
                        const res = await api.uploadServerCookies(file);
                        setSettings(res.settings);
                        notify('Đã lưu cookies.txt lên Server thành công!', 'success');
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Lỗi nạp cookies', 'error');
                      } finally {
                        setUploadingCookies(false);
                      }
                    }}
                  />
                  {settings?.hasServerCookies && (
                    <button
                      type="button"
                      disabled={uploadingCookies}
                      onClick={async () => {
                        setUploadingCookies(true);
                        try {
                          const res = await api.deleteServerCookies();
                          setSettings(res.settings);
                          notify('Đã xóa cookies khỏi Server.', 'success');
                        } catch (err) {
                          notify(err instanceof Error ? err.message : 'Lỗi xóa cookies', 'error');
                        } finally {
                          setUploadingCookies(false);
                        }
                      }}
                      className="apple-btn-secondary px-3 py-1.5 text-xs text-[var(--accent-red)]"
                    >
                      Xóa Cookies Server
                    </button>
                  )}
                  {settings?.isCloudServer && (
                    <span className="text-[10.5px] font-medium px-2.5 py-1 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]">
                      Chế độ Cloud Server Tối Ưu RAM
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={cookiesText}
                    onChange={(e) => setCookiesText(e.target.value)}
                    placeholder="# Netscape HTTP Cookie File — Hoặc dán nội dung cookies.txt vào đây..."
                    className="apple-input w-full px-3 py-2 text-[11px] font-mono"
                  />
                  {cookiesText.trim().length > 0 && (
                    <button
                      type="button"
                      disabled={uploadingCookies}
                      onClick={async () => {
                        setUploadingCookies(true);
                        try {
                          const res = await api.uploadServerCookies(cookiesText);
                          setSettings(res.settings);
                          setCookiesText('');
                          notify('Đã lưu cookies dán trực tiếp lên Server!', 'success');
                        } catch (err) {
                          notify(err instanceof Error ? err.message : 'Cookies không hợp lệ', 'error');
                        } finally {
                          setUploadingCookies(false);
                        }
                      }}
                      className="apple-btn-primary px-3 py-1.5 text-xs"
                    >
                      Lưu Cookies Lên Server
                    </button>
                  )}
                </div>
              </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { label: 'FFmpeg Video Compositor', ok: caps?.ffmpeg, desc: 'Đốt phụ đề, chèn meme & chuẩn hóa -14 LUFS' },
                  { label: 'FFprobe Media Inspector', ok: caps?.ffprobe, desc: 'Đọc thời lượng, fps & track âm thanh' },
                  { label: 'Python 3 & yt-dlp Global', ok: caps?.python && caps?.ytDlp, desc: 'Tải & quét video hot đa quốc gia' },
                  { label: 'Đa Ngôn Ngữ Neural + gTTS', ok: caps?.edgeTts && caps?.gtts, desc: 'Giọng đọc tự nhiên 11 ngôn ngữ 2 tầng' },
                ].map((item) => (
                  <div key={item.label} className="apple-inset p-3.5 flex items-start gap-3">
                    {item.ok ? (
                      <CheckCircle2 className="w-5 h-5 text-[var(--accent-green)] shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-[var(--accent-red)] shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="text-xs font-semibold">{item.label}</p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              {isAdmin && health?.database && (
                <div className="apple-inset p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold">Trạng Thái Lưu Trữ Hệ Thống</span>
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-green-soft)] text-[var(--accent-green)] tabular-nums">
                      Hoạt động • {health.database.latencyMs}ms
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)] tabular-nums">
                    <span>Thành viên: <strong>{health.database.counts.realUsers}</strong></span>
                    <span>Bài viết: <strong>{health.database.counts.posts}</strong></span>
                    <span>Bình luận: <strong>{health.database.counts.comments}</strong></span>
                    <span>Tin nhắn: <strong>{health.database.counts.messages}</strong></span>
                    <span>Dự án Studio: <strong>{health.database.counts.projects}</strong></span>
                  </div>
                </div>
              )}

              {caps?.encoders && caps.encoders.length > 0 && (
                <div className="apple-inset p-3.5 space-y-2">
                  <p className="text-xs font-semibold">Phần cứng tăng tốc Render (H.264):</p>
                  <div className="flex flex-wrap gap-2">
                    {caps.encoders.map((e) => (
                      <span
                        key={e.id}
                        className={`text-[11px] px-2.5 py-1 rounded-full font-medium ${
                          e.available
                            ? 'bg-[var(--accent-green-soft)] text-[var(--accent-green)]'
                            : 'bg-[var(--bg-surface)] text-[var(--text-tertiary)]'
                        }`}
                      >
                        {e.label}: {e.available ? 'Sẵn sàng' : 'Không hỗ trợ'}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="shrink-0 flex items-center justify-end gap-2.5 px-5 sm:px-6 py-4 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]">
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="apple-btn-secondary px-4 py-2 text-xs"
          >
            Đóng
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="apple-btn-primary px-5 py-2 text-xs"
            >
              {saving ? 'Đang lưu...' : 'Lưu Cài Đặt Admin'}
            </button>
          )}
        </div>
    </ModalShell>
  );
}
