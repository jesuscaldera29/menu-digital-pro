import { desc, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { getDb } from '../db';
import { categories, orders, tenants, users } from '../db/schema';
import { hashPassword } from '../lib/auth';
import { requireAuth, requireSuperadmin, type AppVariables } from '../middleware/auth';
import type { Env } from '../types';
import { superadminTenantSchema } from '../validators/schemas';

export const superadminRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

superadminRoutes.use('*', requireAuth, requireSuperadmin);

superadminRoutes.get('/stats', async (c) => {
  const db = getDb(c.env.DB);
  const allTenants = await db.select().from(tenants).all();
  const orderStats = await db
    .select({
      count: sql<number>`count(*)`,
      revenue: sql<number>`coalesce(sum(${orders.total}), 0)`,
    })
    .from(orders)
    .get();

  return c.json({
    totalTenants: allTenants.length,
    activeTenants: allTenants.filter((t) => t.isActive).length,
    totalOrders: orderStats?.count ?? 0,
    totalRevenueCop: orderStats?.revenue ?? 0,
  });
});

superadminRoutes.get('/tenants', async (c) => {
  const db = getDb(c.env.DB);
  const list = await db.select().from(tenants).orderBy(desc(tenants.createdAt)).all();
  const orderCounts = await db
    .select({
      tenantId: orders.tenantId,
      count: sql<number>`count(*)`,
      revenue: sql<number>`coalesce(sum(${orders.total}), 0)`,
    })
    .from(orders)
    .groupBy(orders.tenantId)
    .all();

  const statsMap = new Map(orderCounts.map((s) => [s.tenantId, s]));

  return c.json({
    tenants: list.map((t) => ({
      ...t,
      ordersCount: statsMap.get(t.id)?.count ?? 0,
      revenueCop: statsMap.get(t.id)?.revenue ?? 0,
    })),
  });
});

superadminRoutes.post('/tenants', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = superadminTenantSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Datos inválidos', details: parsed.error.flatten() }, 400);
  }

  const db = getDb(c.env.DB);
  const cleanSlug = parsed.data.slug.toLowerCase().trim();
  const cleanDomain = parsed.data.customDomain?.trim().toLowerCase() || null;
  const cleanEmail = parsed.data.ownerEmail?.toLowerCase().trim();

  const existingTenant = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, cleanSlug))
    .get();
  if (existingTenant) {
    return c.json({ error: `Ya existe un negocio con el slug "${cleanSlug}"` }, 400);
  }

  if (cleanEmail) {
    const existingUser = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, cleanEmail))
      .get();
    if (existingUser) {
      return c.json({ error: `Ya existe un usuario con el correo "${cleanEmail}"` }, 400);
    }
  }

  const tenantId = crypto.randomUUID();

  try {
    await db.insert(tenants).values({
      id: tenantId,
      slug: cleanSlug,
      customDomain: cleanDomain,
      name: parsed.data.name.trim(),
      whatsappNumber: parsed.data.whatsappNumber.trim(),
      plan: parsed.data.plan,
      isActive: parsed.data.isActive,
      tableCount: parsed.data.tableCount,
      ...(parsed.data.featuresJson ? { featuresJson: parsed.data.featuresJson } : {}),
    });

    // Categoría inicial por defecto para que el negocio empiece listo
    await db.insert(categories).values({
      id: crypto.randomUUID(),
      tenantId,
      name: 'Recomendados',
      slug: 'recomendados',
      sortOrder: 0,
      isActive: true,
    });

    if (cleanEmail && parsed.data.ownerPassword) {
      const passwordHash = await hashPassword(parsed.data.ownerPassword);
      await db.insert(users).values({
        id: crypto.randomUUID(),
        tenantId,
        email: cleanEmail,
        passwordHash,
        name: parsed.data.ownerName?.trim() || parsed.data.name.trim(),
        role: 'owner',
        isActive: true,
      });
    }
  } catch (err) {
    await db.delete(tenants).where(eq(tenants.id, tenantId)).catch(() => {});
    const msg = err instanceof Error ? err.message : 'Error creando negocio';
    return c.json({ error: msg }, 500);
  }

  return c.json({ id: tenantId, slug: cleanSlug }, 201);
});

superadminRoutes.patch('/tenants/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = superadminTenantSchema.partial().safeParse(body);
  if (!parsed.success) return c.json({ error: 'Datos inválidos' }, 400);

  const db = getDb(c.env.DB);
  const updateData: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name.trim();
  if (parsed.data.slug !== undefined) updateData.slug = parsed.data.slug.toLowerCase().trim();
  if (parsed.data.customDomain !== undefined) {
    updateData.customDomain = parsed.data.customDomain?.trim().toLowerCase() || null;
  }
  if (parsed.data.whatsappNumber !== undefined) {
    updateData.whatsappNumber = parsed.data.whatsappNumber.trim();
  }
  if (parsed.data.plan !== undefined) updateData.plan = parsed.data.plan;
  if (parsed.data.isActive !== undefined) updateData.isActive = parsed.data.isActive;
  if (parsed.data.tableCount !== undefined) updateData.tableCount = parsed.data.tableCount;
  if (parsed.data.featuresJson !== undefined) updateData.featuresJson = parsed.data.featuresJson;

  await db.update(tenants).set(updateData).where(eq(tenants.id, id));
  return c.json({ ok: true });
});

superadminRoutes.delete('/tenants/:id', async (c) => {
  const id = c.req.param('id');
  const db = getDb(c.env.DB);
  await db.delete(tenants).where(eq(tenants.id, id));
  return c.json({ ok: true });
});
