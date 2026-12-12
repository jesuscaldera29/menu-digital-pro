import type { Env } from '../types';

export interface PushSubscriptionData {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
  orderId?: string;
  orderNumber?: string;
  requireInteraction?: boolean;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((acc, a) => acc + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

async function hkdfExtractAndExpand(
  salt: Uint8Array,
  ikm: Uint8Array,
  info: Uint8Array,
  lengthBits: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm.buffer as ArrayBuffer, 'HKDF', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: salt.buffer as ArrayBuffer,
      info: info.buffer as ArrayBuffer,
    },
    key,
    lengthBits,
  );
  return new Uint8Array(bits);
}

async function createVapidJwt(
  audience: string,
  subject: string,
  publicKeyB64: string,
  privateKeyB64: string,
): Promise<string> {
  const pubBytes = fromBase64Url(publicKeyB64);
  if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error('VAPID_PUBLIC_KEY inválida: se esperan 65 bytes sin comprimir');
  }
  const x = toBase64Url(pubBytes.slice(1, 33));
  const y = toBase64Url(pubBytes.slice(33, 65));

  const jwk: JsonWebKey = {
    kty: 'EC',
    crv: 'P-256',
    x,
    y,
    d: privateKeyB64,
  };

  const signingKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );

  const header = toBase64Url(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const exp = Math.floor(Date.now() / 1000) + 12 * 60 * 60;
  const payload = toBase64Url(
    new TextEncoder().encode(JSON.stringify({ aud: audience, exp, sub: subject })),
  );
  const data = `${header}.${payload}`;
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingKey,
    new TextEncoder().encode(data),
  );

  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

async function encryptPayload(
  payloadText: string,
  p256dhB64: string,
  authB64: string,
): Promise<Uint8Array> {
  const uaPublic = fromBase64Url(p256dhB64);
  const authSecret = fromBase64Url(authB64);

  const uaKey = await crypto.subtle.importKey(
    'raw',
    uaPublic.buffer as ArrayBuffer,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );

  const asKeyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  );

  const asPublicRaw = new Uint8Array(
    await crypto.subtle.exportKey('raw', asKeyPair.publicKey),
  );

  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: uaKey },
      asKeyPair.privateKey,
      256,
    ),
  );

  const webPushInfo = concatBytes(
    new TextEncoder().encode('WebPush: info\0'),
    uaPublic,
    asPublicRaw,
  );
  const ikm = await hkdfExtractAndExpand(authSecret, ecdhSecret, webPushInfo, 256);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdfExtractAndExpand(
    salt,
    ikm,
    new TextEncoder().encode('Content-Encoding: aes128gcm\0'),
    128,
  );
  const nonce = await hkdfExtractAndExpand(
    salt,
    ikm,
    new TextEncoder().encode('Content-Encoding: nonce\0'),
    96,
  );

  const aesKey = await crypto.subtle.importKey(
    'raw',
    cek.buffer as ArrayBuffer,
    { name: 'AES-GCM' },
    false,
    ['encrypt'],
  );

  const plaintext = concatBytes(new TextEncoder().encode(payloadText), new Uint8Array([0x02]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce.buffer as ArrayBuffer },
      aesKey,
      plaintext.buffer as ArrayBuffer,
    ),
  );

  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096, false);
  const idlen = new Uint8Array([asPublicRaw.length]);

  return concatBytes(salt, rs, idlen, asPublicRaw, ciphertext);
}

export async function sendWebPush(
  sub: PushSubscriptionData,
  payload: PushPayload,
  env: Env,
): Promise<{ ok: boolean; status: number; expired: boolean; errorText?: string }> {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    return { ok: false, status: 500, expired: false, errorText: 'VAPID keys missing' };
  }

  const pubKey = env.VAPID_PUBLIC_KEY.trim().replace(/=+$/, '');
  const privKey = env.VAPID_PRIVATE_KEY.trim().replace(/=+$/, '');

  const endpointUrl = new URL(sub.endpoint);
  const audience = `${endpointUrl.protocol}//${endpointUrl.host}`;
  const subject = env.VAPID_SUBJECT || 'mailto:admin@menudigital.app';

  const jwt = await createVapidJwt(
    audience,
    subject,
    pubKey,
    privKey,
  );
  const bodyBytes = await encryptPayload(JSON.stringify(payload), sub.p256dh, sub.auth);

  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${pubKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'high',
    },
    body: bodyBytes.buffer as ArrayBuffer,
  });

  const expired = res.status === 404 || res.status === 410;
  const errorText = res.ok ? undefined : await res.text().catch(() => '');
  return { ok: res.ok, status: res.status, expired, errorText };
}
