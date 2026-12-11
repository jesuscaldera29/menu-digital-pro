import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { publicRoutes } from './routes/public';
import { pushRoutes } from './routes/push';
import { superadminRoutes } from './routes/superadmin';
import type { Env } from './types';

const app = new Hono<{ Bindings: Env }>();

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
  return c.json({ error: err.message || 'Error interno del servidor' }, 500);
});

app.get('/api/health', (c) => {
  return c.json({ ok: true, service: 'menu-digital-pro', timestamp: new Date().toISOString() });
});

app.route('/api/auth', authRoutes);
app.route('/api/public', publicRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/superadmin', superadminRoutes);
app.route('/api/push', pushRoutes);

// Servir imágenes desde Cloudflare R2
app.get('/media/*', async (c) => {
  const key = c.req.path.replace(/^\/media\//, '');
  if (!key) return c.notFound();

  const obj = await c.env.MEDIA.get(key);
  if (!obj) return c.notFound();

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('etag', obj.httpEtag);
  if (!headers.has('cache-control')) {
    headers.set('cache-control', 'public, max-age=31536000, immutable');
  }
  return new Response(obj.body, { headers });
});

// Fallback a Workers Static Assets (SPA)
app.all('*', async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.notFound();
});

export default app;
