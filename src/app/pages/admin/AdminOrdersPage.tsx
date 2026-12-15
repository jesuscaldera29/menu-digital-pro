import { RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatCOP, formatDateTime } from '../../lib/format';
import { playNewOrderAlert } from '../../lib/sounds';
import type { OrderDTO } from '../../types';

const STATUS_BADGES: Record<OrderDTO['status'], { label: string; cls: string }> = {
  recibido: { label: 'Recibido', cls: 'bg-amber-100 text-amber-800' },
  en_preparacion: { label: 'En preparación', cls: 'bg-blue-100 text-blue-800' },
  en_camino: { label: 'En camino', cls: 'bg-purple-100 text-purple-800' },
  entregado: { label: 'Entregado', cls: 'bg-emerald-100 text-emerald-800' },
  cancelado: { label: 'Cancelado', cls: 'bg-red-100 text-red-700' },
};

const STATUS_PRIORITY: Record<OrderDTO['status'], number> = {
  recibido: 0,
  en_preparacion: 1,
  en_camino: 2,
  entregado: 3,
  cancelado: 4,
};

function getColombiaToday(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [viewTab, setViewTab] = useState<'today' | 'active' | 'history'>('today');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const knownIdsRef = useRef<Set<string> | null>(null);

  const loadOrders = useCallback(() => {
    const params = new URLSearchParams();
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (dateFilter) {
      params.set('date', dateFilter);
    } else if (viewTab === 'today') {
      params.set('date', getColombiaToday());
    }

    apiFetch<{ orders: OrderDTO[] }>(`/api/admin/orders?${params.toString()}`)
      .then((res) => {
        if (knownIdsRef.current !== null && soundEnabled) {
          const hasNew = res.orders.some(
            (o) => o.status === 'recibido' && !knownIdsRef.current!.has(o.id),
          );
          if (hasNew) playNewOrderAlert();
        }
        knownIdsRef.current = new Set(res.orders.map((o) => o.id));
        setOrders(res.orders);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [statusFilter, dateFilter, viewTab, soundEnabled]);

  useEffect(() => {
    loadOrders();
    const timer = setInterval(loadOrders, 15000);
    return () => clearInterval(timer);
  }, [loadOrders]);

  const displayedOrders = useMemo(() => {
    const base =
      viewTab === 'active'
        ? orders.filter((o) => ['recibido', 'en_preparacion', 'en_camino'].includes(o.status))
        : orders;
    return [...base].sort((a, b) => {
      const diff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
      if (diff !== 0) return diff;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [orders, viewTab]);

  const activeCount = useMemo(
    () => orders.filter((o) => ['recibido', 'en_preparacion', 'en_camino'].includes(o.status)).length,
    [orders],
  );

  async function updateStatus(orderId: string, status: OrderDTO['status']) {
    if (status === 'cancelado' && !confirm('¿Seguro que deseas cancelar este pedido?')) {
      return;
    }
    setActionError(null);
    setBusyId(orderId);
    try {
      await apiFetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo actualizar el pedido');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-stone-900">Pedidos Entrantes</h1>
          <p className="text-xs text-stone-500">
            Flujo ordenado: primero activos, luego completados
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold"
          >
            <option value="all">Todos los estados</option>
            <option value="recibido">Recibidos</option>
            <option value="en_preparacion">En preparación</option>
            <option value="en_camino">En camino</option>
            <option value="entregado">Entregados</option>
            <option value="cancelado">Cancelados</option>
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              if (e.target.value) setViewTab('history');
            }}
            className="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold"
          />

          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            title={soundEnabled ? 'Silenciar alerta' : 'Activar sonido de alerta'}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ring-1 ${
              soundEnabled
                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                : 'bg-white text-stone-500 ring-stone-200'
            }`}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            {soundEnabled ? 'Sonido' : 'Mute'}
          </button>

          <button
            type="button"
            onClick={loadOrders}
            className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Actualizar
          </button>
        </div>
      </div>

      {/* Pestañas rápidas para evitar mezclar pedidos de ayer con los de hoy */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'today', label: 'Hoy' },
          { id: 'active', label: `Activos ahora (${activeCount})` },
          { id: 'history', label: 'Historial completo' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setViewTab(t.id as typeof viewTab);
              if (t.id !== 'history') setDateFilter('');
            }}
            className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition ${
              viewTab === t.id
                ? 'bg-orange-600 text-white shadow-xs'
                : 'bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {actionError && (
        <div className="rounded-xl bg-red-50 p-3 text-xs font-bold text-red-700 ring-1 ring-red-200">
          {actionError}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-stone-500">
          Cargando pedidos...
        </div>
      ) : displayedOrders.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center text-sm text-stone-500 ring-1 ring-stone-100">
          {viewTab === 'today'
            ? 'No hay pedidos registrados el día de hoy.'
            : viewTab === 'active'
              ? 'No hay pedidos activos en curso en este momento.'
              : 'No hay pedidos con este filtro.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {displayedOrders.map((order) => {
            const badge = STATUS_BADGES[order.status];
            const isFinal = order.status === 'entregado' || order.status === 'cancelado';
            return (
              <div
                key={order.id}
                className={`flex flex-col justify-between rounded-2xl bg-white p-4 shadow-xs ring-1 ${
                  isFinal ? 'opacity-85 ring-stone-100' : 'ring-orange-200'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-base font-extrabold text-stone-900">
                        {order.orderNumber}
                      </span>
                      <p className="text-xs text-stone-500">{formatDateTime(order.createdAt)}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>

                  <div className="mt-3 rounded-xl bg-stone-50 p-3 text-xs text-stone-700">
                    <p className="font-bold text-stone-900">
                      {order.customerName} • {order.customerPhone}
                    </p>
                    <p className="mt-0.5">
                      {order.deliveryType === 'delivery'
                        ? `📍 Domicilio: ${order.deliveryAddress}`
                        : '🏪 Recoge en tienda'}
                    </p>
                    <p className="mt-0.5">💳 Pago: {order.paymentMethod}</p>
                    {(order.createdByName || order.deliveredByName || order.collectedByName) && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {order.createdByName && (
                          <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-stone-600 ring-1 ring-stone-200">
                            📝 Tomó: {order.createdByName}
                          </span>
                        )}
                        {order.deliveredByName && (
                          <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                            ✅ Entregó: {order.deliveredByName}
                          </span>
                        )}
                        {order.collectedByName && (
                          <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            💵 Cobró: {order.collectedByName}
                          </span>
                        )}
                      </div>
                    )}
                    {order.deliveryNotes && (
                      <p className="mt-0.5 italic text-stone-500">📝 {order.deliveryNotes}</p>
                    )}
                  </div>

                  <div className="mt-3 space-y-1 text-xs">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex justify-between">
                        <span>
                          <b>{item.quantity}x</b> {item.productName}
                          {item.variantName ? ` (${item.variantName})` : ''}
                          {item.extras.length > 0 && (
                            <span className="text-stone-500">
                              {' '}
                              + {item.extras.map((e) => e.name).join(', ')}
                            </span>
                          )}
                        </span>
                        <span className="font-semibold">{formatCOP(item.lineTotal)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4 border-t border-stone-100 pt-3">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs text-stone-500">Total del pedido</span>
                    <span className="text-base font-extrabold text-stone-900">
                      {formatCOP(order.total)} COP
                    </span>
                  </div>

                  {isFinal ? (
                    <div
                      className={`rounded-xl py-2 text-center text-xs font-bold ${
                        order.status === 'entregado'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {order.status === 'entregado'
                        ? '✅ Pedido completado (sin cambios)'
                        : '❌ Pedido cancelado'}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {order.status === 'recibido' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => updateStatus(order.id, 'en_preparacion')}
                          className="flex-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          Preparar
                        </button>
                      )}
                      {(order.status === 'recibido' || order.status === 'en_preparacion') && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => updateStatus(order.id, 'en_camino')}
                          className={`flex-1 rounded-xl px-3 py-2 text-xs font-extrabold disabled:opacity-50 ${
                            order.status === 'en_preparacion'
                              ? 'bg-purple-600 text-white hover:bg-purple-700'
                              : 'bg-purple-50 text-purple-700 hover:bg-purple-100'
                          }`}
                        >
                          En camino
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => updateStatus(order.id, 'entregado')}
                        className={`flex-1 rounded-xl px-3 py-2 text-xs font-extrabold disabled:opacity-50 ${
                          order.status === 'en_camino'
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        Entregado
                      </button>
                      {order.status === 'recibido' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => updateStatus(order.id, 'cancelado')}
                          className="rounded-xl bg-red-50 px-3 py-2 text-xs font-extrabold text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
