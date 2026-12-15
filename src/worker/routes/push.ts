import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { getDb, type Database } from '../db';
import { pushSubscriptions } from '../db/schema';
import { extractToken, verifyToken } from '../lib/auth';
import { resolveTenant } from '../lib/tenant';
import { sendFcmPush } from '../lib/fcm';
import { sendWebPush, type PushPayload } from '../lib/webpush';
import type { Env } from '../types';
import { pushSubscribeSchema } from '../validators/schemas';

export const pushRoutes = new Hono<{ Bindings: Env }>();

pushRoutes.get('/vapid-public-key', (c) => {
  return c.json({
    publicKey: c.env.VAPID_PUBLIC_KEY || '',
    configured: Boolean(c.env.VAPID_PUBLIC_KEY && c.env.VAPID_PRIVATE_KEY),
  });
});

pushRoutes.post('/subscribe', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = pushSubscribeSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Suscripción inválida', details: parsed.error.flatten() }, 400);
  }

  const db = getDb(c.env.DB);
  let tenantId: string | null = null;

  if (parsed.data.role === 'admin') {
    const token = extractToken(c);
    const user = token ? await verifyToken(token, c.env) : null;
    if (!user) {
      return c.json({ error: 'Debes iniciar sesión para activar alertas de admin' }, 401);
    }
    tenantId =
      user.role === 'superadmin'
        ? c.req.query('tenantId') || user.tenantId
        : user.tenantId;
  }

  if (!tenantId) {
    const tenant = await resolveTenant(c, db, parsed.data.tenantSlug);
    if (!tenant) {
      return c.json({ error: 'Negocio no encontrado' }, 404);
    }
    tenantId = tenant.id;
  }

  const existing = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, parsed.data.subscription.endpoint))
    .get();

  const userAgent = c.req.header('User-Agent') || '';

  if (existing) {
    await db
      .update(pushSubscriptions)
      .set({
        tenantId,
        role: parsed.data.role,
        orderId: parsed.data.orderId ?? existing.orderId,
        p256dh: parsed.data.subscription.keys.p256dh,
        auth: parsed.data.subscription.keys.auth,
        userAgent,
        isActive: true,
      })
      .where(eq(pushSubscriptions.id, existing.id));
    return c.json({ ok: true, id: existing.id });
  }

  const id = crypto.randomUUID();
  await db.insert(pushSubscriptions).values({
    id,
    tenantId,
    role: parsed.data.role,
    orderId: parsed.data.orderId ?? null,
    endpoint: parsed.data.subscription.endpoint,
    p256dh: parsed.data.subscription.keys.p256dh,
    auth: parsed.data.subscription.keys.auth,
    userAgent,
    isActive: true,
  });

  return c.json({ ok: true, id }, 201);
});

pushRoutes.post('/unsubscribe', async (c) => {
  const body = (await c.req.json().catch(() => null)) as { endpoint?: string; role?: string } | null;
  if (!body?.endpoint) {
    return c.json({ error: 'endpoint requerido' }, 400);
  }
  const db = getDb(c.env.DB);
  const condition =
    body.role === 'admin'
      ? and(eq(pushSubscriptions.endpoint, body.endpoint), eq(pushSubscriptions.role, 'admin'))
      : eq(pushSubscriptions.endpoint, body.endpoint);
  await db
    .update(pushSubscriptions)
    .set({ isActive: false })
    .where(condition);
  return c.json({ ok: true });
});

export async function dispatchPushList(
  db: Database,
  env: Env,
  subs: Array<typeof pushSubscriptions.$inferSelect>,
  buildPayload: (sub: typeof pushSubscriptions.$inferSelect) => PushPayload,
): Promise<{ sent: number; failed: number; errors: string[] }> {
  const hasWebPush = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
  const hasFcm = Boolean(env.FCM_SERVICE_ACCOUNT_JSON);
  let sent = 0;
  let failed = 0;
  const errors: string[] = [];

  if (!hasWebPush && !hasFcm) {
    return { sent: 0, failed: subs.length, errors: ['Push no configurado'] };
  }

  await Promise.allSettled(
    subs.map(async (sub) => {
      const payload = buildPayload(sub);
      try {
        const res = sub.endpoint.startsWith('fcm:')
          ? hasFcm
            ? await sendFcmPush(env, sub.endpoint.slice(4), {
                title: payload.title,
                body: payload.body,
                url: payload.url,
                icon: payload.icon,
                orderId: sub.orderId || undefined,
              })
            : { ok: false, status: 503, expired: false, errorText: 'FCM no configurado' }
          : hasWebPush
            ? await sendWebPush(sub, payload, env)
            : { ok: false, status: 503, expired: false, errorText: 'WebPush no configurado' };

        if (res.ok) {
          sent += 1;
          await db
            .update(pushSubscriptions)
            .set({ lastUsedAt: new Date().toISOString() })
            .where(eq(pushSubscriptions.id, sub.id));
        } else {
          failed += 1;
          errors.push(`HTTP ${res.status}`);
          if (res.expired) {
            await db
              .update(pushSubscriptions)
              .set({ isActive: false })
              .where(eq(pushSubscriptions.id, sub.id));
          }
        }
      } catch (err) {
        failed += 1;
        errors.push(err instanceof Error ? err.message : 'Error');
      }
    }),
  );

  return { sent, failed, errors };
}

export async function notifyTenantAdmins(
  db: Database,
  env: Env,
  tenantId: string,
  payload: PushPayload,
) {
  const hasWebPush = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
  const hasFcm = Boolean(env.FCM_SERVICE_ACCOUNT_JSON);
  if (!hasWebPush && !hasFcm) return;

  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.tenantId, tenantId),
        eq(pushSubscriptions.role, 'admin'),
        eq(pushSubscriptions.isActive, true),
      ),
    )
    .all();

  await Promise.allSettled(
    subs.map(async (sub) => {
      const res = sub.endpoint.startsWith('fcm:')
        ? hasFcm
          ? await sendFcmPush(env, sub.endpoint.slice(4), {
              title: payload.title,
              body: payload.body,
              url: payload.url,
              icon: payload.icon,
            })
          : { ok: false, expired: false }
        : hasWebPush
          ? await sendWebPush(sub, payload, env)
          : { ok: false, expired: false };
      if (res.expired) {
        await db
          .update(pushSubscriptions)
          .set({ isActive: false })
          .where(eq(pushSubscriptions.id, sub.id));
      } else if (res.ok) {
        await db
          .update(pushSubscriptions)
          .set({ lastUsedAt: new Date().toISOString() })
          .where(eq(pushSubscriptions.id, sub.id));
      }
    }),
  );
}

export async function notifyOrderCustomer(
  db: Database,
  env: Env,
  orderId: string,
  payload: PushPayload,
) {
  const hasWebPush = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
  const hasFcm = Boolean(env.FCM_SERVICE_ACCOUNT_JSON);
  if (!hasWebPush && !hasFcm) return;

  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.orderId, orderId),
        eq(pushSubscriptions.role, 'customer'),
        eq(pushSubscriptions.isActive, true),
      ),
    )
    .all();

  await Promise.allSettled(
    subs.map(async (sub) => {
      const res = sub.endpoint.startsWith('fcm:')
        ? hasFcm
          ? await sendFcmPush(env, sub.endpoint.slice(4), {
              title: payload.title,
              body: payload.body,
              url: payload.url,
              icon: payload.icon,
              orderId,
            })
          : { ok: false, expired: false }
        : hasWebPush
          ? await sendWebPush(sub, payload, env)
          : { ok: false, expired: false };
      if (res.expired) {
        await db
          .update(pushSubscriptions)
          .set({ isActive: false })
          .where(eq(pushSubscriptions.id, sub.id));
      }
    }),
  );
}
