const TOKEN_STORAGE_KEY = 'mdp_auth_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

const RESERVED_PATHS = new Set([
  'login',
  'admin',
  'superadmin',
  'cocina',
  'mesero',
  'repartidor',
  'caja',
  'descargar',
  'app',
  'pedido',
  'api',
  'media',
  'icons',
  'assets',
  'm',
]);

export function getTenantSlugFromLocation(): string | undefined {
  const params = new URLSearchParams(window.location.search);
  const q = params.get('tenant');
  if (q) return q;

  const legacyMatch = window.location.pathname.match(/^\/m\/([^/]+)/);
  if (legacyMatch) return legacyMatch[1];

  const rootMatch = window.location.pathname.match(/^\/([^/]+)\/?$/);
  if (rootMatch && !RESERVED_PATHS.has(rootMatch[1].toLowerCase())) {
    return rootMatch[1];
  }
  return undefined;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  const token = getStoredToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Error ${res.status}`);
  }
  return data as T;
}

const LAST_EMAIL_KEY = 'mdp_last_email';

export function getLastLoginEmail(): string {
  try {
    return localStorage.getItem(LAST_EMAIL_KEY) || '';
  } catch {
    return '';
  }
}

export function setLastLoginEmail(email: string) {
  try {
    if (email) localStorage.setItem(LAST_EMAIL_KEY, email);
  } catch {
    // ignore
  }
}

export async function logoutStaffSession(): Promise<void> {
  try {
    const fcmEndpoint = localStorage.getItem('mdp_fcm_endpoint');
    if (fcmEndpoint) {
      await apiFetch('/api/push/unsubscribe', {
        method: 'POST',
        body: JSON.stringify({ endpoint: fcmEndpoint, role: 'admin' }),
      }).catch(() => {});
      localStorage.removeItem('mdp_fcm_endpoint');
    }
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub?.endpoint) {
        await apiFetch('/api/push/unsubscribe', {
          method: 'POST',
          body: JSON.stringify({ endpoint: sub.endpoint, role: 'admin' }),
        }).catch(() => {});
      }
    }
  } catch {
    // ignore
  }
  await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
  setStoredToken(null);
}
