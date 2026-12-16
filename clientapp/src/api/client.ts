const TOKEN_KEY = 'mv_access_token';
const API_KEY_STORAGE = 'minivehicle_apikey';

export function getAccessToken(): string {
  return sessionStorage.getItem(TOKEN_KEY) || '';
}

export function setAccessToken(token: string) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

export function getTenantApiKey(): string {
  return localStorage.getItem(API_KEY_STORAGE) || 'demo-vehicle';
}

let unauthorizedHandler: (() => void) | null = null;
export function registerUnauthorizedHandler(fn: () => void) {
  unauthorizedHandler = fn;
}

export async function apiFetch<T = any>(
  path: string,
  opts: { method?: string; body?: unknown; isPublic?: boolean } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Api-Key': getTenantApiKey()
  };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getAccessToken();
  if (!opts.isPublic && token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(path, {
    method: opts.method || 'GET',
    credentials: 'include',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (res.status === 401 && !opts.isPublic) {
    setAccessToken('');
    unauthorizedHandler?.();
    throw new Error('Phiên làm việc chưa xác thực. Vui lòng đăng nhập.');
  }
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Lỗi HTTP ${res.status}`);
  }
  return data as T;
}

export async function downloadExport(
  url: string,
  fallbackName: string,
  opts: { method?: string; body?: unknown } = {}
): Promise<void> {
  const headers: Record<string, string> = {
    'X-Api-Key': getTenantApiKey()
  };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getAccessToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, {
    method: opts.method || 'GET',
    credentials: 'include',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
  });

  if (res.status === 401) {
    setAccessToken('');
    unauthorizedHandler?.();
    throw new Error('Vui lòng đăng nhập để xuất file báo cáo.');
  }
  if (!res.ok) {
    const errTxt = await res.text();
    let msg = `Xuất tệp thất bại (HTTP ${res.status})`;
    try {
      const j = JSON.parse(errTxt);
      if (j?.error) msg = j.error;
    } catch (err) { console.warn('[VinaCore]', err instanceof Error ? err.message : err); }
    throw new Error(msg);
  }

  const blob = await res.blob();
  const disp = res.headers.get('Content-Disposition') || '';
  const m = disp.match(/filename="?([^";]+)"?/i);
  const fileName = m && !opts.body ? m[1] : fallbackName;
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
}

export function slugifyVietnamese(text: string, fallback = 'du-lieu-minivehicle'): string {
  const slug = String(text || '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return slug || fallback;
}
