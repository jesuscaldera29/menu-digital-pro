import type { Env } from '../types';

interface ServiceAccount {
  client_email: string;
  private_key: string;
  project_id: string;
  token_uri?: string;
}

export interface FcmPayload {
  title: string;
  body: string;
  url?: string;
  icon?: string;
  orderId?: string;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

function base64UrlEncode(input: string | ArrayBuffer | Uint8Array): string {
  const bytes =
    typeof input === 'string'
      ? new TextEncoder().encode(input)
      : input instanceof Uint8Array
        ? input
        : new Uint8Array(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const cleaned = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return crypto.subtle.importKey(
    'pkcs8',
    bytes.buffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

async function getAccessToken(sa: ServiceAccount): Promise<string | null> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.expiresAt > now + 60) {
    return cachedToken.token;
  }

  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: tokenUri,
      iat: now,
      exp: now + 3600,
    })
  );
  const unsigned = `${header}.${claim}`;
  const key = await importPrivateKey(sa.private_key);
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned)
  );
  const assertion = `${unsigned}.${base64UrlEncode(sig)}`;

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  if (!res.ok) {
    console.error('FCM OAuth token error:', res.status, await res.text().catch(() => ''));
    return null;
  }

  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) return null;
  cachedToken = {
    token: data.access_token,
    expiresAt: now + (data.expires_in || 3600),
  };
  return data.access_token;
}

export async function sendFcmPush(
  env: Env,
  fcmToken: string,
  payload: FcmPayload
): Promise<{ ok: boolean; status: number; expired: boolean }> {
  if (!env.FCM_SERVICE_ACCOUNT_JSON) {
    return { ok: false, status: 503, expired: false };
  }

  let sa: ServiceAccount;
  try {
    sa = JSON.parse(env.FCM_SERVICE_ACCOUNT_JSON) as ServiceAccount;
    if (!sa.client_email || !sa.private_key || !sa.project_id) {
      return { ok: false, status: 500, expired: false };
    }
  } catch {
    return { ok: false, status: 500, expired: false };
  }

  try {
    const accessToken = await getAccessToken(sa);
    if (!accessToken) return { ok: false, status: 502, expired: false };

    const endpoint = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          token: fcmToken,
          notification: {
            title: payload.title,
            body: payload.body,
          },
          data: {
            url: payload.url || '/',
            orderId: payload.orderId || '',
            title: payload.title,
            body: payload.body,
          },
          android: {
            priority: 'HIGH',
            notification: {
              channel_id: 'orders_high',
              sound: 'default',
            },
          },
        },
      }),
    });

    if (res.ok) {
      return { ok: true, status: res.status, expired: false };
    }

    const errText = await res.text().catch(() => '');
    const expired =
      res.status === 404 ||
      errText.includes('UNREGISTERED') ||
      errText.includes('INVALID_ARGUMENT');
    return { ok: false, status: res.status, expired };
  } catch (err) {
    console.error('FCM send error:', err);
    return { ok: false, status: 500, expired: false };
  }
}
