import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  LogOut,
  Radio,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStudio } from '../context/StudioContext';
import { ModalShell } from './ModalShell';
import { AnimatedSegmentedControl } from './MotionPrimitives';

const QUICK_EMOJIS = ['🦊', '⚡', '🎬', '🎙️', '🚀', '✨', '🎧', '🐯'];
const QUICK_COLORS = ['#0071E3', '#5856D6', '#10B981', '#EC4899', '#F59E0B', '#EF4444'];

export function AuthGateModal() {
  const {
    user,
    quota,
    authModalOpen,
    setAuthModalOpen,
    authModalMode,
    openAuthModal,
    login,
    register,
    loginAsGuest,
    logout,
    updateAccount,
    uploadAvatar,
  } = useAuth();
  const { notify } = useStudio();

  const [tab, setTab] = useState<'login' | 'register'>(
    authModalMode === 'register' ? 'register' : 'login',
  );
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regRole, setRegRole] = useState('Creator Review');
  const [regPassword, setRegPassword] = useState('');

  // Profile editor fields
  const [editName, setEditName] = useState(user?.displayName || '');
  const [editRole, setEditRole] = useState(user?.role || '');
  const [editBio, setEditBio] = useState(user?.bio || '');
  const [editEmoji, setEditEmoji] = useState(user?.avatarEmoji || '🎬');
  const [editColor, setEditColor] = useState(user?.avatarColor || '#0071E3');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const showingProfile = Boolean(user && authModalMode === 'profile');

  useEffect(() => {
    if (authModalMode === 'login' || authModalMode === 'register') {
      setTab(authModalMode);
    }
    if (user && authModalOpen) {
      setEditName(user.displayName);
      setEditRole(user.role);
      setEditBio(user.bio || '');
      setEditEmoji(user.avatarEmoji);
      setEditColor(user.avatarColor);
    }
    setErrorMsg(null);
  }, [user, authModalOpen, authModalMode]);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const logged = await login(identifier, password);
      notify(`Chào mừng ${logged.displayName} quay trở lại!`, 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đăng nhập thất bại');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const created = await register({
        username: regUsername,
        email: regEmail,
        password: regPassword,
        displayName: regDisplayName || regUsername,
        role: regRole,
      });
      notify(`Đã tạo tài khoản ${created.displayName} thành công!`, 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đăng ký thất bại');
    } finally {
      setBusy(false);
    }
  }

  async function handleGuest() {
    setErrorMsg(null);
    setBusy(true);
    try {
      const guest = await loginAsGuest();
      notify(`Đang trải nghiệm với tài khoản ${guest.displayName}`, 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tạo được phiên khách');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProfile() {
    if (!user) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await updateAccount({
        displayName: editName.trim() || user.displayName,
        role: editRole.trim() || user.role,
        bio: editBio.trim(),
        avatarEmoji: editEmoji,
        avatarColor: editColor,
      });
      notify('Đã cập nhật hồ sơ Facebook / Lumina Connect!', 'success');
      setAuthModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi cập nhật hồ sơ');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalShell open={authModalOpen} onClose={() => setAuthModalOpen(false)} zIndexClass="z-[70]">
      <button
        type="button"
        onClick={() => setAuthModalOpen(false)}
        className="absolute top-3.5 right-3.5 z-10 w-8 h-8 rounded-full bg-[var(--bg-surface-muted)] hover:bg-[var(--border-strong)] flex items-center justify-center"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {showingProfile && user ? (
          /* Logged-in Facebook Profile View */
          <div>
                <div
                  className="h-28 sm:h-36 w-full relative"
                  style={{ background: user.coverGradient }}
                >
                  <div className="absolute -bottom-10 left-6 flex items-end gap-4">
                    <div className="relative">
                      {user.avatarUrl ? (
                        <img
                          src={user.avatarUrl}
                          alt={user.displayName}
                          className="w-20 h-20 rounded-full object-cover border-4 border-[var(--bg-surface)] shadow-lg"
                        />
                      ) : (
                        <div
                          className="w-20 h-20 rounded-full flex items-center justify-center text-3xl text-white border-4 border-[var(--bg-surface)] shadow-lg"
                          style={{ backgroundColor: editColor || user.avatarColor }}
                        >
                          {editEmoji || user.avatarEmoji}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-[var(--accent-blue)] text-white flex items-center justify-center shadow"
                        title="Tải ảnh đại diện"
                      >
                        <Camera className="w-3.5 h-3.5" />
                      </button>
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setBusy(true);
                          try {
                            await uploadAvatar(f);
                            notify('Đã cập nhật ảnh đại diện!', 'success');
                          } catch (err) {
                            setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải ảnh');
                          } finally {
                            setBusy(false);
                          }
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-14 px-6 pb-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold">{user.displayName}</h3>
                      <p className="text-xs text-[var(--text-secondary)]">
                        @{user.username} {user.isGuest ? '• Tài khoản Khách' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {user.isGuest && (
                        <button
                          type="button"
                          onClick={() => {
                            setTab('register');
                            openAuthModal('register');
                          }}
                          className="apple-btn-primary px-3 py-1.5 text-xs"
                        >
                          Nâng cấp Tài khoản chính thức
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await logout();
                          notify('Đã đăng xuất tài khoản.', 'success');
                        }}
                        className="apple-btn-secondary px-3 py-1.5 text-xs text-[var(--accent-red)] flex items-center gap-1.5"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Đăng xuất</span>
                      </button>
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="p-2.5 rounded-xl bg-[var(--accent-red-soft)] text-[var(--accent-red)] text-xs font-medium">
                      {errorMsg}
                    </div>
                  )}

                  {quota && (
                    <div className="apple-inset p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[var(--text-primary)]">
                          Hạn Mức Hôm Nay • Gói {quota.planLabel}
                        </span>
                        <span className="text-[var(--text-tertiary)]">Làm mới 00:00 (GMT+7)</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                        <div className="p-2 rounded-xl bg-[var(--bg-surface)]">
                          <div className="text-xs font-bold text-[var(--accent-blue)]">
                            {quota.aiCredits.remaining}/{quota.aiCredits.limit}
                          </div>
                          <div className="text-[10px] text-[var(--text-secondary)]">Lượt AI</div>
                        </div>
                        <div className="p-2 rounded-xl bg-[var(--bg-surface)]">
                          <div className="text-xs font-bold text-[var(--accent-green)]">
                            {quota.renders.remaining}/{quota.renders.limit}
                          </div>
                          <div className="text-[10px] text-[var(--text-secondary)]">Xuất Video</div>
                        </div>
                        <div className="p-2 rounded-xl bg-[var(--bg-surface)]">
                          <div className="text-xs font-bold text-[#8B5CF6]">
                            {quota.ttsPreviews.remaining}/{quota.ttsPreviews.limit}
                          </div>
                          <div className="text-[10px] text-[var(--text-secondary)]">Nghe Giọng</div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                        Tên hiển thị
                      </label>
                      <input
                        type="text"
                        value={editName || user.displayName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="apple-input w-full px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                        Vai trò / Danh hiệu
                      </label>
                      <input
                        type="text"
                        value={editRole || user.role}
                        onChange={(e) => setEditRole(e.target.value)}
                        className="apple-input w-full px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                      Tiểu sử (Bio)
                    </label>
                    <input
                      type="text"
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                      placeholder={user.bio}
                      className="apple-input w-full px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setEditEmoji(em)}
                          className={`w-7 h-7 rounded-lg text-sm ${
                            (editEmoji || user.avatarEmoji) === em
                              ? 'bg-[var(--accent-blue-soft)] ring-1 ring-[var(--accent-blue)]'
                              : 'bg-[var(--bg-surface-muted)]'
                          }`}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {QUICK_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEditColor(c)}
                          className={`w-5 h-5 rounded-full ${
                            (editColor || user.avatarColor) === c
                              ? 'ring-2 ring-offset-2 ring-[var(--text-primary)]'
                              : ''
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSaveProfile}
                      className="apple-btn-primary px-5 py-2 text-xs flex items-center gap-1.5"
                    >
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      <span>Lưu Thay Đổi</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Facebook-Style Split Login / Register Portal */
              <div className="grid grid-cols-1 md:grid-cols-12 min-h-full">
                <div className="hidden md:flex md:col-span-5 flex-col justify-between p-6 text-white bg-gradient-to-br from-[#0071E3] via-[#4F46E5] to-[#7C3AED]">
                  <div className="space-y-3">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold">
                      <Sparkles className="w-3.5 h-3.5" />
                      LUMINA CONNECT
                    </span>
                    <h2 className="text-2xl font-extrabold tracking-tight leading-snug">
                      Kết nối Creator. Thảo luận & Phát Live.
                    </h2>
                    <p className="text-xs text-white/85 leading-relaxed">
                      Đăng nhập một lần để đồng bộ hồ sơ cá nhân, chia sẻ công thức YPP, gọi video 1-1 và phát livestream màn hình Studio.
                    </p>
                  </div>

                  <div className="space-y-2.5 text-xs text-white/90 pt-6">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>AI Lumina tích hợp sẵn — 40 AI & 10 Render/ngày</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>Lưu dự án, công thức hook & cấu hình riêng</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Video className="w-4 h-4 shrink-0" />
                      <span>Gọi Video 1-1 & Thảo luận nhóm tối đa 6 người</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Radio className="w-4 h-4 shrink-0" />
                      <span>Livestream Camera, Màn hình & Cam PiP trực tiếp</span>
                    </div>
                  </div>
                </div>

                <div className="md:col-span-7 p-6 sm:p-7 space-y-5">
                  <div className="pr-8">
                    <AnimatedSegmentedControl<'login' | 'register'>
                      layoutId="authModalTab"
                      columns={2}
                      value={tab}
                      onChange={(v) => {
                        setTab(v);
                        setErrorMsg(null);
                      }}
                      options={[
                        { id: 'login', label: 'Đăng Nhập' },
                        { id: 'register', label: 'Đăng Ký Mới' },
                      ]}
                    />
                  </div>

                  {errorMsg && (
                    <div className="p-3 rounded-xl bg-[var(--accent-red-soft)] text-[var(--accent-red)] text-xs font-medium">
                      {errorMsg}
                    </div>
                  )}

                  {tab === 'login' ? (
                    <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                          Tên đăng nhập hoặc Email
                        </label>
                        <input
                          type="text"
                          required
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="VD: minhanh hoặc email@gmail.com"
                          className="apple-input w-full px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                          Mật khẩu
                        </label>
                        <div className="relative">
                          <input
                            type={showPw ? 'text' : 'password'}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Nhập mật khẩu"
                            className="apple-input w-full px-3.5 py-2.5 pr-10 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPw((v) => !v)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]"
                          >
                            {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="apple-btn-primary w-full py-2.5 text-xs font-bold flex items-center justify-center gap-2"
                      >
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                        <span>Đăng Nhập Ngay</span>
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleRegisterSubmit} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                            Tên đăng nhập *
                          </label>
                          <input
                            type="text"
                            required
                            value={regUsername}
                            onChange={(e) => setRegUsername(e.target.value)}
                            placeholder="minhanh_review"
                            className="apple-input w-full px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                            Tên hiển thị *
                          </label>
                          <input
                            type="text"
                            required
                            value={regDisplayName}
                            onChange={(e) => setRegDisplayName(e.target.value)}
                            placeholder="Minh Anh Review"
                            className="apple-input w-full px-3 py-2 text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                            Email (tùy chọn)
                          </label>
                          <input
                            type="email"
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            placeholder="creator@gmail.com"
                            className="apple-input w-full px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                            Chuyên môn
                          </label>
                          <input
                            type="text"
                            value={regRole}
                            onChange={(e) => setRegRole(e.target.value)}
                            placeholder="Creator Shorts / Review"
                            className="apple-input w-full px-3 py-2 text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                          Mật khẩu (tối thiểu 6 ký tự) *
                        </label>
                        <input
                          type={showPw ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="••••••"
                          className="apple-input w-full px-3 py-2 text-xs"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="apple-btn-primary w-full py-2.5 text-xs font-bold flex items-center justify-center gap-2"
                      >
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                        <span>Tạo Tài Khoản Creator</span>
                      </button>
                    </form>
                  )}

                  <div className="pt-3 border-t border-[var(--border-hairline)]">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleGuest}
                      className="apple-btn-secondary w-full py-2.5 text-xs font-semibold"
                    >
                      Dùng Thử Nhanh Tài Khoản Khách (8 AI + 2 Render/ngày)
                    </button>
                  </div>
                </div>
              </div>
            )}
      </div>
    </ModalShell>
  );
}
