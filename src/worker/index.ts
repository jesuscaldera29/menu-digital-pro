import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { RESERVED_SLUGS } from './validators/schemas';
import { logger } from 'hono/logger';
import { getDb } from './db';
import { tenants } from './db/schema';
import { resolveTenant } from './lib/tenant';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { publicRoutes } from './routes/public';
import { pushRoutes } from './routes/push';
import { superadminRoutes } from './routes/superadmin';
import type { Env } from './types';

const app = new Hono<{ Bindings: Env }>();

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isAllowedMediaKey(key: string): boolean {
  if (!key || key.includes('..') || key.endsWith('.json')) return false;
  const isTenantAsset =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[a-zA-Z0-9._-]+$/i.test(key);
  const isPlatformAsset =
    /^platform\/(logo-[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp|avif|gif)|menu-digital-pro-[a-zA-Z0-9._-]+\.apk)$/i.test(
      key,
    );
  return isTenantAsset || isPlatformAsset;
}

app.use('*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(), geolocation=()');
  if (c.req.url.startsWith('https://')) {
    c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
});

app.use('/api/*', logger());

app.onError((err, c) => {
  console.error(
    JSON.stringify({
      level: 'error',
      message: err.message,
      path: c.req.path,
      method: c.req.method,
    }),
  );
  return c.json({ error: 'Error interno del servidor' }, 500);
});

app.get('/api/health', (c) => {
  return c.json({ ok: true, service: 'menu-digital-pro', timestamp: new Date().toISOString() });
});

app.route('/api/auth', authRoutes);
app.route('/api/public', publicRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/superadmin', superadminRoutes);
app.route('/api/push', pushRoutes);

// Servir archivos permitidos desde Cloudflare R2 (bloqueando .json y claves no autorizadas)
app.get('/media/*', async (c) => {
  const key = c.req.path.replace(/^\/media\//, '');
  if (!isAllowedMediaKey(key)) return c.notFound();

  const obj = await c.env.MEDIA.get(key);
  if (!obj) return c.notFound();

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('etag', obj.httpEtag);
  headers.set('x-content-type-options', 'nosniff');
  if (!headers.has('cache-control')) {
    headers.set('cache-control', 'public, max-age=31536000, immutable');
  }
  return new Response(obj.body, { headers });
});

app.get('/robots.txt', (c) => {
  const origin = new URL(c.req.url).origin;
  return c.text(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /superadmin\nSitemap: ${origin}/sitemap.xml\n`);
});

app.get('/sitemap.xml', async (c) => {
  const db = getDb(c.env.DB);
  const origin = new URL(c.req.url).origin;
  const activeTenants = await db
    .select({ slug: tenants.slug, customDomain: tenants.customDomain, updatedAt: tenants.updatedAt })
    .from(tenants)
    .where(eq(tenants.isActive, true))
    .all();

  const urls = activeTenants
    .map((t) => {
      const loc = t.customDomain ? `https://${t.customDomain}` : `${origin}/${t.slug}`;
      return `<url><loc>${escapeHtml(loc)}</loc><changefreq>daily</changefreq><priority>0.9</priority></url>`;
    })
    .join('');

  return c.body(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
    200,
    { 'Content-Type': 'application/xml; charset=utf-8' },
  );
});

// Fallback a Workers Static Assets (SPA) con SEO dinámico por negocio
app.all('*', async (c) => {
  if (c.env.ASSETS) {
    const assetRes = await c.env.ASSETS.fetch(c.req.raw);
    const contentType = assetRes.headers.get('content-type') || '';
    if (c.req.method === 'GET' && contentType.includes('text/html')) {
      const path = c.req.path;
      const legacyMatch = path.match(/^\/m\/([^/]+)/);
      const rootMatch = path.match(/^\/([^/]+)\/?$/);
      const candidateSlug =
        legacyMatch?.[1] ||
        (rootMatch?.[1] && !RESERVED_SLUGS.includes(rootMatch[1].toLowerCase())
          ? rootMatch[1]
          : undefined);
      const db = getDb(c.env.DB);
      const tenant = await resolveTenant(c, db, candidateSlug).catch(() => null);
      if (tenant) {
        const html = await assetRes.text();
        const title = `${tenant.name} — Menú Digital y Pedidos en Línea`;
        const desc = tenant.tagline || `Pide en línea en ${tenant.name} rápido y sin filas.`;
        const escapedTitle = escapeHtml(title);
        const escapedDesc = escapeHtml(desc);
        const safeLogo =
          tenant.logoUrl && (tenant.logoUrl.startsWith('/media/') || tenant.logoUrl.startsWith('https://'))
            ? escapeHtml(tenant.logoUrl)
            : '';
        const metaTags = `<meta name="description" content="${escapedDesc}" /><meta property="og:title" content="${escapedTitle}" /><meta property="og:description" content="${escapedDesc}" />${safeLogo ? `<meta property="og:image" content="${safeLogo}" />` : ''}`;
        const updatedHtml = html
          .replace('<title>Menú Digital Pro</title>', `<title>${escapedTitle}</title>${metaTags}`);
        return new Response(updatedHtml, {
          status: assetRes.status,
          headers: assetRes.headers,
        });
      }
    }
    return assetRes;
  }
  return c.notFound();
});

export default app;
