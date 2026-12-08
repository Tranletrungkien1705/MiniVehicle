import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { registerUnauthorizedHandler, setAccessToken } from '../api/client';

export interface SessionInfo {
  authenticated: boolean;
  name?: string;
  email?: string;
  roles?: string[];
}

interface ToastMsg {
  id: number;
  ok: boolean;
  text: string;
}

interface AuthContextValue {
  session: SessionInfo | null;
  loading: boolean;
  loginOpen: boolean;
  openLogin: (msg?: string) => void;
  closeLogin: () => void;
  refreshSession: () => Promise<boolean>;
  logout: () => Promise<void>;
  notify: (ok: boolean, text: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);

  const notify = useCallback((ok: boolean, text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, ok, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const r = await fetch('/api/auth/session', { credentials: 'include' });
      if (r.ok) {
        const s = (await r.json()) as SessionInfo;
        if (s && s.authenticated) {
          setSession(s);
          setLoading(false);
          return true;
        }
      }
    } catch {}
    setSession(null);
    setLoading(false);
    return false;
  }, []);

  const openLogin = useCallback((msg?: string) => {
    setLoginError(msg || '');
    setLoginOpen(true);
  }, []);

  const closeLogin = useCallback(() => {
    setLoginOpen(false);
    setLoginError('');
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setSession(null);
      openLogin('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    });
    void refreshSession();
  }, [openLogin, refreshSession]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setLoginError('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }
    setSubmitting(true);
    setLoginError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setLoginError(data?.error || 'Sai email hoặc mật khẩu.');
        return;
      }
      if (data?.access_token) setAccessToken(data.access_token);
      setPassword('');
      setLoginOpen(false);
      await refreshSession();
      notify(true, `Đăng nhập thành công (${email.trim()})`);
    } catch {
      setLoginError('Không thể kết nối máy chủ xác thực.');
    } finally {
      setSubmitting(false);
    }
  };

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } catch {}
    setAccessToken('');
    setSession(null);
    notify(true, 'Đã đăng xuất khỏi hệ thống.');
  };

  return (
    <AuthContext.Provider value={{ session, loading, loginOpen, openLogin, closeLogin, refreshSession, logout, notify }}>
      {children}
      {loginOpen && (
        <div className="mv-modal-bg" onClick={(e) => { if (e.target === e.currentTarget) closeLogin(); }}>
          <div className="mv-modal" style={{ maxWidth: 440 }}>
            <div className="mv-modal-head">
              <strong>Đăng nhập MiniSSO — MiniVehicle</strong>
              <button type="button" className="btn outline xs" onClick={closeLogin}>Đóng</button>
            </div>
            <form onSubmit={handleLoginSubmit}>
              <div className="mv-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {loginError && <div className="badge err" style={{ borderRadius: 8, padding: '8px 10px', whiteSpace: 'normal' }}>{loginError}</div>}
                <div className="mv-field">
                  <label>Email tài khoản</label>
                  <input
                    className="mv-input"
                    type="email"
                    placeholder="admin@minisso.dev"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="mv-field">
                  <label>Mật khẩu</label>
                  <input
                    className="mv-input"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn outline xs" onClick={() => setEmail('admin@minisso.dev')}>admin@minisso.dev</button>
                  <button type="button" className="btn outline xs" onClick={() => setEmail('sales@minisso.dev')}>sales@minisso.dev</button>
                </div>
              </div>
              <div className="mv-modal-foot">
                <button type="button" className="btn outline" onClick={closeLogin}>Hủy</button>
                <button type="submit" className="btn" disabled={submitting}>
                  {submitting ? 'Đang xác thực...' : 'Đăng nhập'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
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
