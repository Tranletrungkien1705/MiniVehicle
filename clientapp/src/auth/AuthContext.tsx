import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { registerUnauthorizedHandler, setAccessToken } from '../api/client';

export interface SessionInfo {
  authenticated: boolean;
  name?: string | null;
  email?: string | null;
  tenant?: string | null;
  roles?: string[];
  ssoAuthority?: string;
  ssoLoginUrl?: string;
  ssoRegisterUrl?: string;
  ssoPortalUrl?: string;
}

const DEFAULT_SESSION: SessionInfo = {
  authenticated: false,
  name: null,
  email: null,
  tenant: null,
  roles: [],
  ssoAuthority: 'https://minisso-pw2f.onrender.com',
  ssoLoginUrl: '/api/auth/sso/login',
  ssoRegisterUrl: 'https://minisso-pw2f.onrender.com/register',
  ssoPortalUrl: 'https://minisso-pw2f.onrender.com/portal'
};

interface ToastMsg {
  id: number;
  ok: boolean;
  text: string;
}

interface AuthContextValue {
  session: SessionInfo;
  loading: boolean;
  startSsoLogin: () => void;
  openLogin: (msg?: string) => void;
  refreshSession: () => Promise<boolean>;
  logout: () => Promise<void>;
  notify: (ok: boolean, text: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<SessionInfo>(DEFAULT_SESSION);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);

  const notify = useCallback((ok: boolean, text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, ok, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const startSsoLogin = useCallback(() => {
    const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const base = session?.ssoLoginUrl || '/api/auth/sso/login';
    window.location.assign(`${base}?returnTo=${encodeURIComponent(returnTo)}`);
  }, [session?.ssoLoginUrl]);

  const refreshSession = useCallback(async () => {
    try {
      const r = await fetch('/api/auth/session', { credentials: 'include' });
      if (r.ok) {
        const s = (await r.json()) as SessionInfo;
        const merged = { ...DEFAULT_SESSION, ...s };
        setSession(merged);
        setLoading(false);
        return Boolean(merged.authenticated);
      }
    } catch (err) { console.warn('[VinaCore]', err instanceof Error ? err.message : err); }
    setSession(DEFAULT_SESSION);
    setLoading(false);
    return false;
  }, []);

  const openLogin = useCallback((msg?: string) => {
    setSession((prev) => ({ ...prev, authenticated: false }));
    notify(false, msg || 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại qua MiniSSO.');
  }, [notify]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ssoErr = params.get('sso_error');
    if (ssoErr) {
      notify(false, `Đăng nhập tập trung MiniSSO chưa hoàn tất (${ssoErr}). Vui lòng thử lại.`);
      params.delete('sso_error');
      const clean = `${window.location.pathname}${params.toString() ? `?${params}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', clean);
    }

    registerUnauthorizedHandler(() => {
      setAccessToken('');
      setSession((prev) => ({ ...prev, authenticated: false }));
      notify(false, 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại qua MiniSSO.');
    });
    void refreshSession();
  }, [notify, refreshSession]);

  const logout = async () => {
    let ssoLogoutUrl: string | null = null;
    try {
      const res = await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      const data = await res.json().catch(() => null);
      ssoLogoutUrl = data?.ssoLogoutUrl || null;
    } catch (err) { console.warn('[VinaCore]', err instanceof Error ? err.message : err); }
    setAccessToken('');
    setSession(DEFAULT_SESSION);
    if (ssoLogoutUrl) {
      window.location.assign(ssoLogoutUrl);
      return;
    }
    notify(true, 'Đã đăng xuất khỏi hệ thống.');
  };

  return (
    <AuthContext.Provider value={{ session, loading, startSsoLogin, openLogin, refreshSession, logout, notify }}>
      {children}
      <div className="mv-toast-stack">
        {toasts.map((t) => (
          <div key={t.id} className={`mv-toast ${t.ok ? 'ok' : 'err'}`}>
            {t.text}
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
