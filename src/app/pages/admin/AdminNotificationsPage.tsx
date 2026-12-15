import {
  Bell,
  CalendarClock,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  User,
  Volume2,
  Wand2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { usePushNotifications } from '../../hooks/usePushNotifications';
import { apiFetch } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { playNewOrderAlert } from '../../lib/sounds';

interface DeviceItem {
  id: string;
  role: string;
  channel: string;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
}

interface ScheduledItem {
  id: string;
  target: string;
  subscriptionId: string | null;
  title: string;
  body: string;
  url: string;
  sendAt: string;
  repeat: 'once' | 'daily' | 'weekly';
  status: 'pending' | 'sent' | 'cancelled' | 'failed';
  sentCount: number;
  createdAt: string;
  sentAt: string | null;
}

interface AiSuggestion {
  title: string;
  body: string;
}

const QUICK_TEMPLATES: Array<{ label: string; title: string; body: string }> = [
  {
    label: '🔥 Promo 2x1',
    title: '🔥 ¡Hoy 2x1 por tiempo limitado!',
    body: '🍔 Aprovecha nuestra promo especial de hoy. ¡Pide directo desde el menú sin filas! 📲',
  },
  {
    label: '🛵 Domicilio Gratis',
    title: '🛵 ¡Domicilio GRATIS hoy!',
    body: '😋 Pide tu plato favorito ahora y te lo llevamos sin costo de envío. ¡Solo por hoy! 💥',
  },
  {
    label: '✨ Plato Nuevo',
    title: '✨ ¡Nuevo en nuestro menú! 🤤',
    body: '🍽️ Acabamos de lanzar una nueva delicia. ¡Sé de los primeros en probarlo hoy! 😍',
  },
  {
    label: '👨‍🍳 Aviso al equipo',
    title: '📢 Recordatorio importante al equipo',
    body: '🙏 Revisar disponibilidad de productos y pedidos pendientes antes del horario pico. ⚡',
  },
];

export function AdminNotificationsPage() {
  const push = usePushNotifications();
  const [stats, setStats] = useState<{
    adminCount: number;
    customerCount: number;
    totalCount: number;
    devices: DeviceItem[];
  }>({ adminCount: 0, customerCount: 0, totalCount: 0, devices: [] });

  const [scheduled, setScheduled] = useState<ScheduledItem[]>([]);
  const [form, setForm] = useState({
    title: '',
    body: '',
    target: 'all' as 'all' | 'admin' | 'customer' | 'individual' | 'recent_customers',
    subscriptionId: '',
    url: '',
  });

  const [sendMode, setSendMode] = useState<'now' | 'schedule'>('now');
  const [sendAtLocal, setSendAtLocal] = useState('');
  const [repeat, setRepeat] = useState<'once' | 'daily' | 'weekly'>('once');

  const [aiTopic, setAiTopic] = useState('');
  const [aiTone, setAiTone] = useState<'promo' | 'new' | 'friendly' | 'staff'>('promo');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<AiSuggestion[]>([]);

  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    sent: number;
    failed: number;
    targeted: number;
    errors: string[];
  } | null>(null);

  const loadData = useCallback(() => {
    apiFetch<typeof stats>('/api/admin/push/stats')
      .then((res) => {
        setStats(res);
        if (!form.subscriptionId && res.devices?.length) {
          setForm((f) => ({ ...f, subscriptionId: f.subscriptionId || res.devices[0].id }));
        }
      })
      .catch(() => {});

    apiFetch<{ scheduled: ScheduledItem[] }>('/api/admin/push/scheduled')
      .then((res) => setScheduled(res.scheduled || []))
      .catch(() => {});
  }, [form.subscriptionId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleGenerateAi(e: React.FormEvent) {
    e.preventDefault();
    if (!aiTopic.trim()) return;
    setAiLoading(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ suggestions: AiSuggestion[] }>('/api/admin/push/ai-generate', {
        method: 'POST',
        body: JSON.stringify({ topic: aiTopic.trim(), tone: aiTone }),
      });
      setAiSuggestions(res.suggestions || []);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'No pudimos generar ideas con IA');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setResult(null);
    setStatusMsg(null);
    try {
      if (sendMode === 'schedule') {
        if (!sendAtLocal) {
          setStatusMsg('Elige fecha y hora para programar la notificación.');
          return;
        }
        const isoUtc = new Date(sendAtLocal).toISOString();
        await apiFetch('/api/admin/push/scheduled', {
          method: 'POST',
          body: JSON.stringify({
            title: form.title,
            body: form.body,
            target: form.target,
            subscriptionId: form.target === 'individual' ? form.subscriptionId : undefined,
            url: form.url,
            sendAt: isoUtc,
            repeat,
          }),
        });
        setStatusMsg('✅ Notificación programada correctamente.');
        setSendAtLocal('');
        loadData();
      } else {
        const res = await apiFetch<{
          sent: number;
          failed: number;
          targeted: number;
          errors: string[];
        }>('/api/admin/push/send', {
          method: 'POST',
          body: JSON.stringify({
            title: form.title,
            body: form.body,
            target: form.target,
            subscriptionId: form.target === 'individual' ? form.subscriptionId : undefined,
            url: form.url,
          }),
        });
        setResult(res);
        loadData();
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'No se pudo procesar el envío');
    } finally {
      setSending(false);
    }
  }

  async function cancelScheduled(id: string) {
    await apiFetch(`/api/admin/push/scheduled/${id}`, { method: 'DELETE' });
    loadData();
  }

  return (
    <div className="space-y-5 pb-8">
      {/* Estadísticas rápidas */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <p className="text-xs font-medium text-stone-500">Celulares de Personal/Admin</p>
          <p className="mt-1 text-2xl font-extrabold text-orange-600">{stats.adminCount}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <p className="text-xs font-medium text-stone-500">Clientes suscritos</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600">{stats.customerCount}</p>
        </div>
        <div className="flex flex-col justify-between rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <button
            type="button"
            onClick={playNewOrderAlert}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-stone-100 px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-200"
          >
            <Volume2 className="h-4 w-4" /> Probar sonido de alerta
          </button>
          {!push.subscribed && push.supported && (
            <button
              type="button"
              onClick={() => push.subscribe({ role: 'admin' })}
              disabled={push.loading}
              className="mt-2 inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-3 py-2 text-xs font-bold text-white"
            >
              <Bell className="h-4 w-4" /> Activar push en este dispositivo
            </button>
          )}
        </div>
      </div>

      {/* Asistente IA para redactar textos con emojis */}
      <section className="rounded-2xl bg-gradient-to-br from-orange-50 via-white to-amber-50 p-4 shadow-xs ring-1 ring-orange-200/80 sm:p-5">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
          <Sparkles className="h-4 w-4 text-orange-600" /> Redactar con IA + Emojis
        </h2>
        <p className="mt-1 text-xs text-stone-600">
          Cuéntale a la IA qué quieres anunciar y genera 3 opciones irresistibles con emojis al instante.
        </p>

        <form onSubmit={handleGenerateAi} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={aiTopic}
            onChange={(e) => setAiTopic(e.target.value)}
            placeholder="Ej. 2x1 en hamburguesas hoy hasta las 9 pm"
            className="h-[42px] flex-1 rounded-xl border border-stone-200 bg-white px-3 text-xs font-medium focus:border-orange-500 focus:outline-none"
          />
          <select
            value={aiTone}
            onChange={(e) => setAiTone(e.target.value as typeof aiTone)}
            className="h-[42px] rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold"
          >
            <option value="promo">🔥 Promo / Urgencia</option>
            <option value="new">✨ Plato Nuevo / Antojo</option>
            <option value="friendly">💬 Cercano / Recompra</option>
            <option value="staff">👨‍🍳 Aviso al equipo</option>
          </select>
          <button
            type="submit"
            disabled={aiLoading || !aiTopic.trim()}
            className="inline-flex h-[42px] items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-4 text-xs font-extrabold text-white hover:bg-stone-800 disabled:opacity-50"
          >
            <Wand2 className="h-3.5 w-3.5" />
            {aiLoading ? 'Creando...' : 'Generar 3 ideas'}
          </button>
        </form>

        {/* Plantillas rápidas en 1 clic */}
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
          {QUICK_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => setForm((f) => ({ ...f, title: tpl.title, body: tpl.body }))}
              className="shrink-0 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[11px] font-bold text-stone-700 hover:border-orange-400 hover:text-orange-700"
            >
              {tpl.label}
            </button>
          ))}
        </div>

        {aiSuggestions.length > 0 && (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {aiSuggestions.map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setForm((f) => ({ ...f, title: s.title, body: s.body }))}
                className="flex flex-col justify-between rounded-xl border border-orange-200 bg-white p-3 text-left transition hover:border-orange-500 hover:shadow-xs"
              >
                <div>
                  <p className="text-xs font-extrabold text-stone-900">{s.title}</p>
                  <p className="mt-1 text-[11px] text-stone-600">{s.body}</p>
                </div>
                <span className="mt-2 text-[10px] font-extrabold text-orange-600">
                  Usar esta opción →
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Formulario principal: Individual / Masivo + Ahora / Programado + Vista Previa */}
      <section className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-stone-900">
            <Send className="h-4 w-4 text-orange-600" /> Enviar o Programar Notificación
          </h2>

          <div className="flex rounded-xl bg-stone-100 p-1 text-xs font-extrabold">
            <button
              type="button"
              onClick={() => setSendMode('now')}
              className={`rounded-lg px-3 py-1.5 transition ${
                sendMode === 'now' ? 'bg-white text-orange-600 shadow-xs' : 'text-stone-600'
              }`}
            >
              Enviar ahora
            </button>
            <button
              type="button"
              onClick={() => setSendMode('schedule')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
                sendMode === 'schedule' ? 'bg-white text-orange-600 shadow-xs' : 'text-stone-600'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5" /> Programar
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              value={form.target}
              onChange={(e) => setForm({ ...form, target: e.target.value as typeof form.target })}
              className="h-[42px] rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold"
            >
              <option value="all">📢 Todos (Personal + Clientes)</option>
              <option value="admin">👨‍🍳 Solo Personal / Admin</option>
              <option value="customer">🛍️ Todos los Clientes</option>
              <option value="recent_customers">🕒 Clientes recientes (últimos 7 días)</option>
              <option value="individual">👤 Individual (Elegir cliente/celular)</option>
            </select>

            <input
              type="text"
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="Ruta al tocar (opcional, ej. /demo o /admin/pedidos)"
              className="h-[42px] rounded-xl border border-stone-200 px-3 text-xs"
            />
          </div>

          {form.target === 'individual' && (
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-stone-700">
                <User className="h-3.5 w-3.5 text-orange-600" /> Elige el dispositivo o cliente específico
              </label>
              {stats.devices.length === 0 ? (
                <p className="text-xs text-stone-500">No hay dispositivos suscritos todavía.</p>
              ) : (
                <select
                  value={form.subscriptionId}
                  onChange={(e) => setForm({ ...form, subscriptionId: e.target.value })}
                  className="h-[42px] w-full rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold"
                >
                  {stats.devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <input
            type="text"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Título (ej. 🔥 ¡Hoy 2x1 en Hamburguesas!)"
            className="h-[42px] w-full rounded-xl border border-stone-200 px-3 text-sm font-bold"
          />

          <textarea
            rows={2}
            required
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            placeholder="Mensaje de la notificación con emojis..."
            className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
          />

          {sendMode === 'schedule' && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-orange-200 bg-orange-50/60 p-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-bold text-stone-700">
                <span>Fecha y hora de envío</span>
                <input
                  type="datetime-local"
                  required
                  value={sendAtLocal}
                  onChange={(e) => setSendAtLocal(e.target.value)}
                  className="h-[42px] rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-stone-700">
                <span>Frecuencia</span>
                <select
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value as typeof repeat)}
                  className="h-[42px] rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold"
                >
                  <option value="once">Una sola vez</option>
                  <option value="daily">Todos los días a esta hora</option>
                  <option value="weekly">Cada semana (mismo día y hora)</option>
                </select>
              </label>
            </div>
          )}

          {/* Vista previa en vivo tipo notificación de celular */}
          {(form.title || form.body) && (
            <div className="rounded-2xl border border-stone-200 bg-stone-900 p-3.5 text-white">
              <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold text-stone-400">
                <Smartphone className="h-3 w-3 text-orange-400" />
                <span>Vista previa en celular</span>
                <span className="ml-auto">Ahora</span>
              </div>
              <p className="text-xs font-extrabold">{form.title || 'Título de prueba'}</p>
              <p className="mt-0.5 text-xs text-stone-300">
                {form.body || 'Aquí aparecerá tu mensaje...'}
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={sending}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-3 text-sm font-extrabold text-white shadow-xs hover:bg-orange-700 disabled:opacity-60"
          >
            {sendMode === 'schedule' ? (
              <>
                <CalendarClock className="h-4 w-4" />
                {sending ? 'Programando...' : 'Programar Notificación'}
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                {sending ? 'Enviando...' : 'Enviar Notificación Ahora'}
              </>
            )}
          </button>
        </form>

        {statusMsg && (
          <div className="mt-3 rounded-xl bg-stone-50 p-3 text-xs font-bold text-stone-800 ring-1 ring-stone-200">
            {statusMsg}
          </div>
        )}

        {result && (
          <div className="mt-3 rounded-xl bg-stone-50 p-3 text-xs font-semibold text-stone-700 ring-1 ring-stone-200">
            ✅ Enviadas: <b>{result.sent}</b> de {result.targeted} dispositivos.
            {result.failed > 0 && (
              <span className="ml-2 text-red-600">Fallidas/Expiradas: {result.failed}</span>
            )}
          </div>
        )}
      </section>

      {/* Notificaciones Programadas e Historial */}
      {scheduled.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100 sm:p-5">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
            <CalendarClock className="h-4 w-4 text-orange-600" /> Programadas e Historial
          </h3>
          <div className="mt-3 space-y-2">
            {scheduled.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        s.status === 'pending'
                          ? 'bg-amber-100 text-amber-800'
                          : s.status === 'sent'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {s.status === 'pending'
                        ? 'Pendiente'
                        : s.status === 'sent'
                          ? `Enviada (${s.sentCount})`
                          : s.status === 'cancelled'
                            ? 'Cancelada'
                            : 'Error'}
                    </span>
                    <span className="font-extrabold text-stone-900">{s.title}</span>
                  </div>
                  <p className="mt-0.5 text-stone-600">{s.body}</p>
                  <p className="mt-1 text-[10px] text-stone-400">
                    Para: {s.target} • Programada: {formatDateTime(s.sendAt)} •{' '}
                    {s.repeat === 'daily'
                      ? 'Diaria'
                      : s.repeat === 'weekly'
                        ? 'Semanal'
                        : 'Una vez'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, title: s.title, body: s.body }))}
                    className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100"
                  >
                    Reusar
                  </button>
                  {s.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => cancelScheduled(s.id)}
                      className="rounded-lg bg-red-50 p-1.5 text-red-600 hover:bg-red-100"
                      title="Cancelar programación"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
