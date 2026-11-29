import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AuthUser, QuotaSnapshot } from '../types';

const AUTH_TOKEN_KEY = 'lumina_auth_token_v1';

export type AuthModalMode = 'login' | 'register' | 'profile';

interface AuthContextValue {
  user: AuthUser | null;
  quota: QuotaSnapshot | null;
  token: string | null;
  loadingAuth: boolean;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  authModalMode: AuthModalMode;
  openAuthModal: (mode?: AuthModalMode) => void;
  refreshQuota: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<AuthUser>;
  register: (input: {
    username: string;
    email?: string;
    password: string;
    displayName: string;
    role?: string;
  }) => Promise<AuthUser>;
  loginAsGuest: (displayName?: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  updateAccount: (patch: Partial<AuthUser>) => Promise<AuthUser>;
  uploadAvatar: (file: File) => Promise<AuthUser>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function requestAuthJson<T>(url: string, token: string | null, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'same-origin',
  });
  const text = await res.text();
  let data: (T & { ok?: boolean; message?: string }) | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as T & { ok?: boolean; message?: string };
    } catch {
      throw new Error(`Phản hồi không hợp lệ (${res.status})`);
    }
  }
  if (!res.ok) {
    throw new Error(data?.message || `Yêu cầu thất bại (${res.status})`);
  }
  if (!data) throw new Error('Server trả về phản hồi rỗng.');
  return data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem(AUTH_TOKEN_KEY);
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState<AuthUser | null>(null);
  const [quota, setQuota] = useState<QuotaSnapshot | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const persistToken = useCallback((nextToken: string | null) => {
    tokenRef.current = nextToken;
    setToken(nextToken);
    try {
      if (nextToken) {
        localStorage.setItem(AUTH_TOKEN_KEY, nextToken);
      } else {
        localStorage.removeItem(AUTH_TOKEN_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshQuota = useCallback(async () => {
    if (!tokenRef.current) return;
    try {
      const data = await requestAuthJson<{ ok: boolean; quota: QuotaSnapshot }>(
        '/api/auth/quota',
        tokenRef.current,
      );
      if (data.quota) setQuota(data.quota);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/me', {
          headers: tokenRef.current ? { Authorization: `Bearer ${tokenRef.current}` } : {},
          credentials: 'same-origin',
        });
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as {
            ok: boolean;
            user: AuthUser | null;
            quota?: QuotaSnapshot | null;
          };
          if (data.user) {
            setUser(data.user);
            if (data.quota) setQuota(data.quota);
          } else {
            persistToken(null);
            setUser(null);
            setQuota(null);
          }
        } else {
          persistToken(null);
          setUser(null);
          setQuota(null);
        }
      } catch {
        // offline or server booting
      } finally {
        if (active) setLoadingAuth(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [persistToken]);

  useEffect(() => {
    const onAuthRequired = () => {
      setAuthModalMode('login');
      setAuthModalOpen(true);
    };
    const onQuotaRefresh = () => {
      refreshQuota();
    };
    const onQuotaUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<QuotaSnapshot>).detail;
      if (detail) setQuota(detail);
    };
    window.addEventListener('lumina:auth-required', onAuthRequired);
    window.addEventListener('lumina:quota-refresh', onQuotaRefresh);
    window.addEventListener('lumina:quota-updated', onQuotaUpdated);
    return () => {
      window.removeEventListener('lumina:auth-required', onAuthRequired);
      window.removeEventListener('lumina:quota-refresh', onQuotaRefresh);
      window.removeEventListener('lumina:quota-updated', onQuotaUpdated);
    };
  }, [refreshQuota]);

  const openAuthModal = useCallback(
    (mode?: AuthModalMode) => {
      setAuthModalMode(mode || (user ? 'profile' : 'login'));
      setAuthModalOpen(true);
    },
    [user],
  );

  const login = useCallback(
    async (identifier: string, password: string) => {
      const data = await requestAuthJson<{
        ok: boolean;
        user: AuthUser;
        token: string;
        quota?: QuotaSnapshot;
      }>('/api/auth/login', null, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      persistToken(data.token);
      setUser(data.user);
      if (data.quota) setQuota(data.quota);
      setAuthModalOpen(false);
      return data.user;
    },
    [persistToken],
  );

  const register = useCallback(
    async (input: {
      username: string;
      email?: string;
      password: string;
      displayName: string;
      role?: string;
    }) => {
      const data = await requestAuthJson<{
        ok: boolean;
        user: AuthUser;
        token: string;
        quota?: QuotaSnapshot;
      }>('/api/auth/register', null, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      persistToken(data.token);
      setUser(data.user);
      if (data.quota) setQuota(data.quota);
      setAuthModalOpen(false);
      return data.user;
    },
    [persistToken],
  );

  const loginAsGuest = useCallback(
    async (displayName?: string) => {
      const data = await requestAuthJson<{
        ok: boolean;
        user: AuthUser;
        token: string;
        quota?: QuotaSnapshot;
      }>('/api/auth/guest', null, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName }),
      });
      persistToken(data.token);
      setUser(data.user);
      if (data.quota) setQuota(data.quota);
      setAuthModalOpen(false);
      return data.user;
    },
    [persistToken],
  );

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: tokenRef.current ? { Authorization: `Bearer ${tokenRef.current}` } : {},
        credentials: 'same-origin',
      });
    } catch {
      // ignore
    }
    persistToken(null);
    setUser(null);
    setQuota(null);
    setAuthModalOpen(false);
  }, [persistToken]);

  const updateAccount = useCallback(async (patch: Partial<AuthUser>) => {
    const data = await requestAuthJson<{ ok: boolean; user: AuthUser; quota?: QuotaSnapshot }>(
      '/api/auth/me',
      tokenRef.current,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      },
    );
    setUser(data.user);
    if (data.quota) setQuota(data.quota);
    return data.user;
  }, []);

  const uploadAvatar = useCallback(async (file: File) => {
    const form = new FormData();
    form.append('avatar', file);
    const data = await requestAuthJson<{
      ok: boolean;
      user: AuthUser;
      avatarUrl: string;
      quota?: QuotaSnapshot;
    }>('/api/auth/avatar', tokenRef.current, {
      method: 'POST',
      body: form,
    });
    setUser(data.user);
    if (data.quota) setQuota(data.quota);
    return data.user;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        quota,
        token,
        loadingAuth,
        authModalOpen,
        setAuthModalOpen,
        authModalMode,
        openAuthModal,
        refreshQuota,
        login,
        register,
        loginAsGuest,
        logout,
        updateAccount,
        uploadAvatar,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
