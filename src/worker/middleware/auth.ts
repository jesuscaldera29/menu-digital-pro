import { eq } from 'drizzle-orm';
import type { Context, Next } from 'hono';
import { getDb } from '../db';
import { users } from '../db/schema';
import { extractToken, verifyToken } from '../lib/auth';
import type { AuthPayload, Env } from '../types';

export type AppVariables = {
  user: AuthPayload;
};

export async function requireAuth(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  next: Next,
) {
  const token = extractToken(c);
  if (!token) {
    return c.json({ error: 'No autenticado' }, 401);
  }
  const payload = await verifyToken(token, c.env);
  if (!payload) {
    return c.json({ error: 'Sesión expirada o inválida' }, 401);
  }

  // Verificar en D1 que el usuario siga activo y el token no haya sido revocado
  const db = getDb(c.env.DB);
  const dbUser = await db
    .select({ isActive: users.isActive, tokenVersion: users.tokenVersion })
    .from(users)
    .where(eq(users.id, payload.sub))
    .get();
  if (!dbUser || !dbUser.isActive || (payload.tokenVersion ?? 1) !== dbUser.tokenVersion) {
    return c.json({ error: 'Sesión revocada o usuario desactivado' }, 401);
  }

  c.set('user', payload);
  await next();
}

export async function requireStaff(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  next: Next,
) {
  const user = c.get('user');
  if (!user) return c.json({ error: 'No autenticado' }, 401);
  if (user.role === 'superadmin') {
    await next();
    return;
  }
  if (!user.tenantId) {
    return c.json({ error: 'Usuario sin negocio asignado' }, 403);
  }
  await next();
}

export function requireRoles(...roles: AuthPayload['role'][]) {
  return async (
    c: Context<{ Bindings: Env; Variables: AppVariables }>,
    next: Next,
  ) => {
    const user = c.get('user');
    if (!user) return c.json({ error: 'No autenticado' }, 401);
    if (user.role === 'superadmin') {
      await next();
      return;
    }
    if (!user.tenantId || !roles.includes(user.role)) {
      return c.json({ error: 'No tienes permisos para esta acción' }, 403);
    }
    await next();
  };
}

export async function requireAdmin(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  next: Next,
) {
  const user = c.get('user');
  if (!user) return c.json({ error: 'No autenticado' }, 401);

  if (user.role === 'superadmin') {
    await next();
    return;
  }

  if (!user.tenantId || !['owner', 'manager'].includes(user.role)) {
    return c.json({ error: 'Acceso solo para administradores del negocio' }, 403);
  }

  await next();
}

export async function requireSuperadmin(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  next: Next,
) {
  const user = c.get('user');
  if (!user || user.role !== 'superadmin') {
    return c.json({ error: 'Acceso exclusivo para Superadmin' }, 403);
  }
  await next();
}

export function getEffectiveTenantId(c: Context<{ Bindings: Env; Variables: AppVariables }>): string | null {
  const user = c.get('user');
  if (user.role === 'superadmin') {
    return c.req.query('tenantId') || c.req.header('X-Tenant-Id') || user.tenantId;
  }
  return user.tenantId;
}
