import { Bell, Send, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { usePushNotifications } from '../../hooks/usePushNotifications';
import { apiFetch } from '../../lib/api';
import { playNewOrderAlert } from '../../lib/sounds';

export function AdminNotificationsPage() {
  const push = usePushNotifications();
  const [stats, setStats] = useState({ adminCount: 0, customerCount: 0, totalCount: 0 });
  const [form, setForm] = useState({
    title: '',
    body: '',
    target: 'all' as 'admin' | 'customer' | 'all',
    url: '',
  });
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{
    sent: number;
    failed: number;
    targeted: number;
    errors: string[];
  } | null>(null);

  const loadStats = useCallback(() => {
    apiFetch<typeof stats>('/api/admin/push/stats')
      .then(setStats)
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setResult(null);
    try {
      const res = await apiFetch<{
        sent: number;
        failed: number;
        targeted: number;
        errors: string[];
      }>('/api/admin/push/send', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setResult(res);
      loadStats();
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <p className="text-xs text-stone-500">Celulares de Personal/Admin</p>
          <p className="mt-1 text-2xl font-extrabold text-orange-600">{stats.adminCount}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <p className="text-xs text-stone-500">Clientes Web suscritos</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600">{stats.customerCount}</p>
        </div>
        <div className="flex flex-col justify-center gap-2 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <button
            type="button"
            onClick={() => playNewOrderAlert()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 py-2 text-xs font-bold text-white"
          >
            <Volume2 className="h-4 w-4" /> Probar sonido de alerta
          </button>
          {push.supported && !push.subscribed && (
            <button
              type="button"
              onClick={() => push.subscribe({ role: 'admin' }).then(() => loadStats())}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 py-2 text-xs font-bold text-white"
            >
              <Bell className="h-4 w-4" /> Suscribir este dispositivo
            </button>
          )}
        </div>
      </div>

      <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-stone-900">
          <Send className="h-4 w-4 text-orange-600" /> Enviar Notificación Manual (Push)
        </h2>
        <p className="mt-1 text-xs text-stone-500">
          Envía alertas o promociones al instante a los celulares de tu equipo o a tus clientes que
          aceptaron notificaciones en el navegador (sin necesidad de instalar app).
        </p>

        <form onSubmit={handleSend} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              value={form.target}
              onChange={(e) =>
                setForm({ ...form, target: e.target.value as 'admin' | 'customer' | 'all' })
              }
              className="rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm font-semibold"
            >
              <option value="all">📢 Todos (Personal + Clientes)</option>
              <option value="customer">🛍️ Solo Clientes ({stats.customerCount})</option>
              <option value="admin">👨‍🍳 Solo Personal / Admin ({stats.adminCount})</option>
            </select>

            <input
              type="text"
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="Ruta al tocar (opcional, ej. /m/demo)"
              className="rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
            />
          </div>

          <input
            type="text"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Título (ej. 🔥 ¡Hoy 2x1 en Hamburguesas!)"
            className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm font-semibold"
          />

          <textarea
            rows={3}
            required
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            placeholder="Mensaje de la notificación..."
            className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
          />

          <button
            type="submit"
            disabled={sending}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-3 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            {sending ? 'Enviando...' : 'Enviar Notificación Ahora'}
          </button>
        </form>

        {result && (
          <div className="mt-4 rounded-2xl bg-stone-50 p-3.5 text-xs">
            <p className="font-bold text-stone-900">
              Resultado: {result.sent} enviadas ✓ / {result.failed} fallidas (de {result.targeted}{' '}
              dispositivos)
            </p>
            {result.errors.length > 0 && (
              <p className="mt-1 font-mono text-red-600">{result.errors.join(' | ')}</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
