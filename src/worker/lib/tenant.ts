import { eq } from 'drizzle-orm';
import type { Context } from 'hono';
import type { Database } from '../db';
import { tenants } from '../db/schema';
import type { Env } from '../types';

/**
 * Resuelve el negocio (tenant) por:
 * 1. Parámetro explícito ?tenant=slug o header X-Tenant-Slug
 * 2. Dominio personalizado (Host header) -> tenants.custom_domain
 * 3. Subdominio automático (ej. burgerdemo.menu-pro.com -> slug 'burgerdemo')
 * 4. Fallback al negocio 'demo' si existe
 */
export async function resolveTenant(
  c: Context<{ Bindings: Env }>,
  db: Database,
  explicitSlug?: string,
) {
  const slug =
    explicitSlug || c.req.query('tenant') || c.req.header('X-Tenant-Slug') || undefined;

  if (slug) {
    const found = await db
      .select()
      .from(tenants)
      .where(eq(tenants.slug, slug))
      .get();
    if (found) return found;
  }

  const rawHost = c.req.header('Host') || '';
  const hostname = rawHost.split(':')[0].toLowerCase().trim();
  if (
    hostname &&
    hostname !== 'localhost' &&
    hostname !== '127.0.0.1' &&
    !hostname.endsWith('.workers.dev')
  ) {
    const byDomain = await db
      .select()
      .from(tenants)
      .where(eq(tenants.customDomain, hostname))
      .get();
    if (byDomain) return byDomain;

    const parts = hostname.split('.');
    if (parts.length >= 3 && parts[0] !== 'www') {
      const subSlug = parts[0];
      const bySub = await db.select().from(tenants).where(eq(tenants.slug, subSlug)).get();
      if (bySub) return bySub;
    }
  }

  return db.select().from(tenants).where(eq(tenants.slug, 'demo')).get();
}
