import {
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  LogOut,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Utensils,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PushAutoPrompt } from '../../components/PushAutoPrompt';
import { apiFetch, setStoredToken } from '../../lib/api';
import { formatCOP, formatDateTime } from '../../lib/format';
import { playNewOrderAlert } from '../../lib/sounds';
import type { OrderDTO } from '../../types';

interface TableAlertRow {
  id: string;
  tableNumber: string;
  type: 'call_waiter' | 'request_bill';
  paymentNote: string;
  createdAt: string;
}

export function WaiterPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [alerts, setAlerts] = useState<TableAlertRow[]>([]);
  const [tenant, setTenant] = useState<{ slug: string; name: string; tableCount: number } | null>(
    null,
  );
  const [paused, setPaused] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const knownAlertIds = useRef<Set<string> | null>(null);

  const load = useCallback(() => {
    setRefreshing(true);
    Promise.all([
      apiFetch<{ orders: OrderDTO[] }>('/api/admin/orders'),
      apiFetch<{ tenant: { slug: string; name: string; tableCount: number } }>(
        '/api/admin/staff-context',
      ),
      apiFetch<{ alerts: TableAlertRow[] }>('/api/admin/table-alerts'),
    ])
      .then(([ordRes, setRes, alertRes]) => {
        if (knownAlertIds.current !== null) {
          const hasNew = alertRes.alerts.some((a) => !knownAlertIds.current!.has(a.id));
          if (hasNew) playNewOrderAlert();
        }
        knownAlertIds.current = new Set(alertRes.alerts.map((a) => a.id));
        setOrders(ordRes.orders);
        setTenant(setRes.tenant);
        setAlerts(alertRes.alerts);
      })
      .catch(() => navigate('/login'))
      .finally(() => setRefreshing(false));
  }, [navigate]);

  useEffect(() => {
    load();
    if (paused) return;
    const timer = setInterval(load, 6000);
    return () => clearInterval(timer);
  }, [load, paused]);

  async function attendAlert(id: string) {
    setBusyId(id);
    try {
      await apiFetch(`/api/admin/table-alerts/${id}/attend`, { method: 'PATCH' });
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    } finally {
      setBusyId(null);
    }
  }

  async function markDelivered(id: string) {
    setBusyId(id);
    try {
      await apiFetch(`/api/admin/orders/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'entregado' }),
      });
      load();
    } finally {
      setBusyId(null);
    }
  }

  async function logout() {
    setStoredToken(null);
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    window.location.replace('/login');
  }

  const activeTableOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.deliveryType === 'table' &&
          ['recibido', 'en_preparacion', 'en_camino'].includes(o.status),
      ),
    [orders],
  );

  const tableCount = tenant?.tableCount || 10;

  const summary = useMemo(() => {
    let busyTables = 0;
    let readyTables = 0;
    let alertTables = 0;
    for (let i = 1; i <= tableCount; i++) {
      const num = String(i);
      const tAlerts = alerts.filter((a) => a.tableNumber === num);
      const tOrders = activeTableOrders.filter((o) => o.tableNumber === num);
      if (tAlerts.length > 0) alertTables++;
      else if (tOrders.some((o) => o.status === 'en_camino')) readyTables++;
      else if (tOrders.length > 0) busyTables++;
    }
    return {
      free: Math.max(0, tableCount - busyTables - readyTables - alertTables),
      busy: busyTables,
      ready: readyTables,
      alerts: alertTables,
    };
  }, [tableCount, alerts, activeTableOrders]);

  return (
    <div className="min-h-screen bg-stone-50 p-4 pb-20">
      {/* Header moderno con estado en vivo / pausa */}
      <header className="mx-auto mb-5 flex max-w-5xl flex-wrap items-center justify-between gap-3 rounded-3xl bg-white px-5 py-4 shadow-xs ring-1 ring-stone-200/80">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-100 text-orange-600 shadow-inner">
            <Utensils className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold text-stone-900">
                Meseros • {tenant?.name || 'Mesas'}
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold transition-colors duration-300 ${
                  paused
                    ? 'bg-red-100 text-red-700 ring-1 ring-red-200'
                    : 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    paused ? 'bg-red-500' : 'animate-ping bg-emerald-500'
                  }`}
                />
                {paused ? 'EN PAUSA' : 'EN VIVO'}
              </span>
            </div>
            <p className="text-xs text-stone-500">
              Control de mesas, llamados en tiempo real y entregas
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all duration-200 active:scale-95 ${
              paused
                ? 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700'
                : 'bg-red-50 text-red-700 ring-1 ring-red-200 hover:bg-red-100'
            }`}
          >
            {paused ? (
              <>
                <Play className="h-3.5 w-3.5" /> Continuar
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" /> Pausar
              </>
            )}
          </button>

          <button
            type="button"
            onClick={load}
            title="Actualizar ahora"
            className="rounded-xl bg-stone-100 p-2 text-stone-600 transition hover:bg-stone-200 active:scale-95"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin text-orange-600' : ''}`} />
          </button>

          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-stone-800 active:scale-95"
          >
            <LogOut className="h-3.5 w-3.5" /> Salir
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6">
        <PushAutoPrompt tenantSlug={tenant?.slug} />

        {/* Banner de Llamados de Mesa (Alerta Roja Prioritaria) */}
        {alerts.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-red-700">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-white">
                  <BellRing className="h-3.5 w-3.5 animate-bounce" />
                </span>
                Alertas Activas de Mesa ({alerts.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {alerts.map((al) => (
                <div
                  key={al.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border-2 border-red-400 bg-red-50/90 p-4 shadow-sm transition-all duration-300"
                >
                  <div>
                    <p className="text-sm font-extrabold text-red-950">
                      {al.type === 'request_bill'
                        ? `💵 Mesa ${al.tableNumber} pide la cuenta`
                        : `🔔 Mesa ${al.tableNumber} llama al mesero`}
                    </p>
                    {al.paymentNote && (
                      <p className="mt-0.5 text-xs font-bold text-emerald-700">
                        Método: {al.paymentNote}
                      </p>
                    )}
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-red-700/80">
                      <Clock className="h-3 w-3" /> {formatDateTime(al.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === al.id}
                    onClick={() => attendAlert(al.id)}
                    className="shrink-0 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-red-700 active:scale-95 disabled:opacity-50"
                  >
                    {busyId === al.id ? '...' : 'Atender ✓'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Resumen rápido + Leyenda de colores predecibles */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-stone-900">
              Mapa de Mesas ({tableCount})
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-stone-600 ring-1 ring-stone-200">
                <span className="h-2 w-2 rounded-full bg-stone-300" /> Libre ({summary.free})
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-amber-800 ring-1 ring-amber-200">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> En cocina ({summary.busy})
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800 ring-1 ring-emerald-200">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Listo ({summary.ready})
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-red-700 ring-1 ring-red-200">
                <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> Alerta (
                {summary.alerts})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {Array.from({ length: tableCount }, (_, i) => String(i + 1)).map((num) => {
              const mesaOrders = activeTableOrders.filter((o) => o.tableNumber === num);
              const mesaAlerts = alerts.filter((a) => a.tableNumber === num);
              const hasAlert = mesaAlerts.length > 0;
              const hasReady = mesaOrders.some((o) => o.status === 'en_camino');
              const hasActive = mesaOrders.length > 0;
              const tableTotal = mesaOrders.reduce((acc, o) => acc + o.total, 0);

              let cardStyle =
                'bg-white text-stone-800 ring-stone-200 hover:ring-orange-400 hover:shadow-md';
              let statusPill = (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-500">
                  <Plus className="h-3 w-3" /> Tomar pedido
                </span>
              );

              if (hasAlert) {
                cardStyle =
                  'bg-red-50 text-red-950 ring-2 ring-red-400 shadow-sm hover:shadow-md';
                statusPill = (
                  <span className="inline-flex animate-pulse items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                    <BellRing className="h-3 w-3" />
                    {mesaAlerts[0].type === 'request_bill' ? 'Pide cuenta' : 'Llama mesero'}
                  </span>
                );
              } else if (hasReady) {
                cardStyle =
                  'bg-emerald-50 text-emerald-950 ring-2 ring-emerald-400 shadow-sm hover:shadow-md';
                statusPill = (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                    <CheckCircle2 className="h-3 w-3" /> Listo para servir
                  </span>
                );
              } else if (hasActive) {
                cardStyle =
                  'bg-amber-50/90 text-amber-950 ring-2 ring-amber-300 shadow-xs hover:shadow-md';
                statusPill = (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                    <ChefHat className="h-3 w-3" /> En cocina ({mesaOrders.length})
                  </span>
                );
              }

              return (
                <a
                  key={num}
                  href={`/m/${tenant?.slug || 'demo'}?mesa=${num}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`group flex flex-col items-center justify-between gap-2 rounded-2xl p-4 text-center ring-1 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.97] ${cardStyle}`}
                >
                  <span className="text-lg font-black tracking-tight">Mesa {num}</span>
                  {statusPill}
                  {hasActive && (
                    <span className="text-xs font-extrabold opacity-80">
                      {formatCOP(tableTotal)}
                    </span>
                  )}
                </a>
              );
            })}
          </div>
        </section>

        {/* Pedidos en Mesa Activos */}
        <section className="space-y-3">
          <h2 className="text-sm font-extrabold text-stone-900">
            Pedidos en Mesa Activos ({activeTableOrders.length})
          </h2>
          {activeTableOrders.length === 0 ? (
            <div className="rounded-2xl bg-white p-10 text-center text-sm text-stone-400 ring-1 ring-stone-200/70">
              No hay pedidos activos en mesas en este momento.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {activeTableOrders.map((o) => {
                const isReady = o.status === 'en_camino';
                const isPrep = o.status === 'en_preparacion';
                return (
                  <div
                    key={o.id}
                    className={`flex flex-col justify-between rounded-2xl bg-white p-4 shadow-xs ring-1 transition-all duration-300 ${
                      isReady ? 'ring-2 ring-emerald-400' : 'ring-stone-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-base font-extrabold text-stone-900">
                          🍽️ Mesa {o.tableNumber} • {o.orderNumber}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                            isReady
                              ? 'bg-emerald-100 text-emerald-800'
                              : isPrep
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isReady
                            ? '¡Listo para servir!'
                            : isPrep
                              ? 'En preparación'
                              : 'Recibido'}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1 rounded-xl bg-stone-50 p-3 text-xs text-stone-700">
                        {o.items.map((it) => (
                          <div key={it.id} className="flex justify-between gap-2">
                            <span>
                              <b>{it.quantity}x</b> {it.productName}
                              {it.variantName ? ` (${it.variantName})` : ''}
                              {it.extras.length > 0 && (
                                <span className="text-stone-500">
                                  {' '}
                                  + {it.extras.map((e) => e.name).join(', ')}
                                </span>
                              )}
                            </span>
                            <span className="font-semibold">{formatCOP(it.lineTotal)}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
                      <span className="text-sm font-extrabold text-stone-900">
                        {formatCOP(o.total)} COP
                      </span>
                      <div className="flex gap-2">
                        <a
                          href={`/m/${tenant?.slug || 'demo'}?mesa=${o.tableNumber}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl bg-stone-100 px-3 py-1.5 text-xs font-bold text-stone-700 transition hover:bg-stone-200 active:scale-95"
                        >
                          <Plus className="h-3.5 w-3.5" /> Agregar más
                        </a>
                        <button
                          type="button"
                          disabled={busyId === o.id}
                          onClick={() => markDelivered(o.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 active:scale-95 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {busyId === o.id ? '...' : 'Entregado ✓'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
