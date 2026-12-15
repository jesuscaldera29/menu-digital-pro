import { and, desc, eq, ne, sql } from 'drizzle-orm';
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
  if (parsed.data.slug !== undefined) {
    const cleanSlug = parsed.data.slug.toLowerCase().trim();
    const conflict = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(and(eq(tenants.slug, cleanSlug), ne(tenants.id, id)))
      .get();
    if (conflict) {
      return c.json({ error: `El slug "${cleanSlug}" ya está en uso por otro negocio` }, 400);
    }
    updateData.slug = cleanSlug;
  }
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

// --- MARCA Y LOGO PRINCIPAL DE LA PLATAFORMA (LOGIN) ---
const DEFAULT_LANDING_CONFIG = {
  heroBadge: 'Menú Digital Administrable • 0% comisiones por pedido',
  heroTitle: 'Tu Menú Digital 100% Administrable: Mesas QR, Cocina por Voz y Domicilios en vivo',
  heroSubtitle:
    'Cambia precios, platos, horarios y promociones desde tu celular en segundos. Sin regalar el 25% de tus ventas a apps externas.',
  heroCtaText: 'Activar mi Menú Digital',
  wompiUrl: '',
  airtmInfo: '',
  transferBankInfo: 'Nequi / Bancolombia / Davivienda',
  enableWompi: true,
  enableAirtm: true,
  enableTransfer: true,
  enableWhatsapp: true,
};

async function readPlatformBranding(media: R2Bucket) {
  const defaults = {
    appName: 'Menú Digital Pro',
    logoUrl: null as string | null,
    apkUrl: null as string | null,
    apkVersion: '1.1.0',
    salesWhatsapp: '573000000000',
    metaPixelId: '',
    tiktokPixelId: '',
    paymentLinkUrl: '',
    monthlyPriceCop: 99000,
    landingConfig: { ...DEFAULT_LANDING_CONFIG },
  };
  try {
    const obj = await media.get('platform/branding.json');
    if (obj) {
      const parsed = (await obj.json()) as Partial<typeof defaults>;
      return {
        appName: parsed.appName?.trim() || defaults.appName,
        logoUrl: parsed.logoUrl || null,
        apkUrl: parsed.apkUrl || null,
        apkVersion: parsed.apkVersion?.trim() || defaults.apkVersion,
        salesWhatsapp: parsed.salesWhatsapp?.trim() || defaults.salesWhatsapp,
        metaPixelId: parsed.metaPixelId?.trim() || '',
        tiktokPixelId: parsed.tiktokPixelId?.trim() || '',
        paymentLinkUrl: parsed.paymentLinkUrl?.trim() || '',
        monthlyPriceCop: Number(parsed.monthlyPriceCop) || 99000,
        landingConfig: { ...DEFAULT_LANDING_CONFIG, ...(parsed.landingConfig || {}) },
      };
    }
  } catch {
    // ignore
  }
  return defaults;
}

superadminRoutes.post('/branding/logo', async (c) => {
  const formData = await c.req.formData().catch(() => null);
  const file = formData?.get('file');
  if (!file || !(file instanceof File)) {
    return c.json({ error: 'Archivo requerido (campo "file")' }, 400);
  }
  if (file.size > 5 * 1024 * 1024) {
    return c.json({ error: 'La imagen supera el límite de 5 MB' }, 400);
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'webp';
  const safeExt = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'svg'].includes(ext) ? ext : 'webp';
  const key = `platform/logo-${Date.now()}.${safeExt}`;

  await c.env.MEDIA.put(key, file.stream(), {
    httpMetadata: {
      contentType: file.type || (safeExt === 'svg' ? 'image/svg+xml' : 'image/webp'),
      cacheControl: 'public, max-age=31536000, immutable',
    },
  });

  const current = await readPlatformBranding(c.env.MEDIA);
  const updated = { ...current, logoUrl: `/media/${key}` };
  await c.env.MEDIA.put('platform/branding.json', JSON.stringify(updated), {
    httpMetadata: { contentType: 'application/json', cacheControl: 'no-store' },
  });

  return c.json(updated, 201);
});

superadminRoutes.post('/branding/apk', async (c) => {
  const formData = await c.req.formData().catch(() => null);
  const file = formData?.get('file');
  const versionRaw = formData?.get('version');
  if (!file || !(file instanceof File)) {
    return c.json({ error: 'Archivo APK requerido (campo "file")' }, 400);
  }
  if (file.size > 80 * 1024 * 1024) {
    return c.json({ error: 'El APK supera el límite de 80 MB' }, 400);
  }

  const key = `platform/menu-digital-pro-${Date.now()}.apk`;
  await c.env.MEDIA.put(key, file.stream(), {
    httpMetadata: {
      contentType: 'application/vnd.android.package-archive',
      contentDisposition: 'attachment; filename="menu-digital-pro.apk"',
      cacheControl: 'public, max-age=31536000, immutable',
    },
  });

  const current = await readPlatformBranding(c.env.MEDIA);
  const nextVersion =
    typeof versionRaw === 'string' && versionRaw.trim() ? versionRaw.trim() : current.apkVersion;
  const updated = { ...current, apkUrl: `/media/${key}`, apkVersion: nextVersion };
  await c.env.MEDIA.put('platform/branding.json', JSON.stringify(updated), {
    httpMetadata: { contentType: 'application/json', cacheControl: 'no-store' },
  });

  return c.json(updated, 201);
});

superadminRoutes.patch('/branding', async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    appName?: string;
    logoUrl?: string | null;
    apkVersion?: string;
    salesWhatsapp?: string;
    metaPixelId?: string;
    tiktokPixelId?: string;
    paymentLinkUrl?: string;
    monthlyPriceCop?: number;
    landingConfig?: Partial<typeof DEFAULT_LANDING_CONFIG>;
  } | null;
  const current = await readPlatformBranding(c.env.MEDIA);
  const updated = {
    appName: body?.appName !== undefined ? body.appName.trim() || 'Menú Digital Pro' : current.appName,
    logoUrl: body?.logoUrl !== undefined ? body.logoUrl : current.logoUrl,
    apkUrl: current.apkUrl,
    apkVersion: body?.apkVersion?.trim() || current.apkVersion,
    salesWhatsapp:
      body?.salesWhatsapp !== undefined
        ? body.salesWhatsapp.trim() || current.salesWhatsapp
        : current.salesWhatsapp,
    metaPixelId: body?.metaPixelId !== undefined ? body.metaPixelId.trim() : current.metaPixelId,
    tiktokPixelId:
      body?.tiktokPixelId !== undefined ? body.tiktokPixelId.trim() : current.tiktokPixelId,
    paymentLinkUrl:
      body?.paymentLinkUrl !== undefined ? body.paymentLinkUrl.trim() : current.paymentLinkUrl,
    monthlyPriceCop:
      body?.monthlyPriceCop !== undefined && Number(body.monthlyPriceCop) > 0
        ? Math.round(Number(body.monthlyPriceCop))
        : current.monthlyPriceCop,
    landingConfig: body?.landingConfig
      ? { ...current.landingConfig, ...body.landingConfig }
      : current.landingConfig,
  };
  await c.env.MEDIA.put('platform/branding.json', JSON.stringify(updated), {
    httpMetadata: { contentType: 'application/json', cacheControl: 'no-store' },
  });
  return c.json(updated);
});

// --- PROSPECTOS / VENTAS DESDE LANDING PAGE ---
interface LeadRow {
  id: string;
  businessName: string;
  contactName: string;
  phone: string;
  email: string;
  city: string;
  intent: 'buy' | 'contact';
  status: string;
  createdAt: string;
}

superadminRoutes.get('/leads', async (c) => {
  let leads: LeadRow[] = [];
  try {
    const obj = await c.env.MEDIA.get('platform/leads.json');
    if (obj) {
      const parsed = await obj.json();
      if (Array.isArray(parsed)) leads = parsed as LeadRow[];
    }
  } catch {
    // ignore
  }
  return c.json({ leads }, 200, { 'Cache-Control': 'no-store' });
});

superadminRoutes.patch('/leads/:id', async (c) => {
  const id = c.req.param('id');
  const body = (await c.req.json().catch(() => null)) as { status?: string } | null;
  let leads: LeadRow[] = [];
  try {
    const obj = await c.env.MEDIA.get('platform/leads.json');
    if (obj) {
      const parsed = await obj.json();
      if (Array.isArray(parsed)) leads = parsed as LeadRow[];
    }
  } catch {
    // ignore
  }
  const updated = leads.map((l) =>
    l.id === id ? { ...l, status: body?.status || 'contactado' } : l,
  );
  await c.env.MEDIA.put('platform/leads.json', JSON.stringify(updated), {
    httpMetadata: { contentType: 'application/json', cacheControl: 'no-store' },
  });
  return c.json({ ok: true });
});
