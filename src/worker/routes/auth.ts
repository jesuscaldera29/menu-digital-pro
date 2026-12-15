import { eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { getDb } from '../db';
import { tenants, users } from '../db/schema';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  extractToken,
  hashPassword,
  signToken,
  verifyPassword,
  verifyToken,
} from '../lib/auth';
import { requireAuth, type AppVariables } from '../middleware/auth';
import type { AuthPayload, Env } from '../types';
import { loginSchema } from '../validators/schemas';

export const authRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

authRoutes.post('/login', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Datos inválidos', details: parsed.error.flatten() }, 400);
  }

  const email = parsed.data.email.toLowerCase().trim();
  const password = parsed.data.password;
  const db = getDb(c.env.DB);

  let user = await db.select().from(users).where(eq(users.email, email)).get();

  // Bootstrap automático de Superadmin si coincide con secretos de entorno y no existe aún
  if (
    !user &&
    c.env.SUPERADMIN_EMAIL &&
    c.env.SUPERADMIN_PASSWORD &&
    email === c.env.SUPERADMIN_EMAIL.toLowerCase().trim() &&
    password === c.env.SUPERADMIN_PASSWORD
  ) {
    const newId = crypto.randomUUID();
    const passwordHash = await hashPassword(password);
    await db.insert(users).values({
      id: newId,
      tenantId: null,
      email,
      passwordHash,
      name: 'Superadmin',
      role: 'superadmin',
      isActive: true,
    });
    user = await db.select().from(users).where(eq(users.id, newId)).get();
  }

  if (!user || !user.isActive) {
    return c.json({ error: 'Credenciales incorrectas' }, 401);
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return c.json({ error: 'Credenciales incorrectas' }, 401);
  }

  const role = user.role as AuthPayload['role'];
  const token = await signToken(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      role,
      tenantId: user.tenantId,
      tokenVersion: user.tokenVersion ?? 1,
    },
    c.env,
  );

  const isSecure = c.req.url.startsWith('https://');
  c.header('Set-Cookie', buildSessionCookie(token, isSecure));

  let tenant = null;
  if (user.tenantId) {
    tenant = await db.select().from(tenants).where(eq(tenants.id, user.tenantId)).get();
  }

  return c.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role,
      tenantId: user.tenantId,
    },
    tenant: tenant ? { id: tenant.id, slug: tenant.slug, name: tenant.name } : null,
    token,
  });
});

authRoutes.post('/logout', async (c) => {
  const token = extractToken(c);
  if (token) {
    const payload = await verifyToken(token, c.env).catch(() => null);
    if (payload?.sub) {
      const db = getDb(c.env.DB);
      await db
        .update(users)
        .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
        .where(eq(users.id, payload.sub))
        .catch(() => {});
    }
  }
  const isSecure = c.req.url.startsWith('https://');
  c.header('Set-Cookie', buildClearSessionCookie(isSecure));
  return c.json({ ok: true });
});

authRoutes.get('/me', requireAuth, async (c) => {
  const user = c.get('user');
  const db = getDb(c.env.DB);
  let tenant = null;
  if (user.tenantId) {
    tenant = await db.select().from(tenants).where(eq(tenants.id, user.tenantId)).get();
  }
  return c.json({
    user: {
      id: user.sub,
      email: user.email,
      name: user.name,
      role: user.role,
      tenantId: user.tenantId,
    },
    tenant: tenant ? { id: tenant.id, slug: tenant.slug, name: tenant.name } : null,
  });
});
