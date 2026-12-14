import { RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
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

export function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const knownIdsRef = useRef<Set<string> | null>(null);

  const loadOrders = useCallback(() => {
    const params = new URLSearchParams();
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (dateFilter) params.set('date', dateFilter);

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
  }, [statusFilter, dateFilter, soundEnabled]);

  useEffect(() => {
    loadOrders();
    const timer = setInterval(loadOrders, 15000);
    return () => clearInterval(timer);
  }, [loadOrders]);

  async function updateStatus(orderId: string, status: OrderDTO['status']) {
    setActionError(null);
    try {
      await apiFetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo actualizar el pedido');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-extrabold text-stone-900">Pedidos Entrantes</h1>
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
            onChange={(e) => setDateFilter(e.target.value)}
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

      {actionError && (
        <div className="rounded-xl bg-red-50 p-3 text-xs font-bold text-red-700 ring-1 ring-red-200">
          {actionError}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-stone-500">
          Cargando pedidos...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center text-sm text-stone-500 ring-1 ring-stone-100">
          No hay pedidos con este filtro.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {orders.map((order) => {
            const badge = STATUS_BADGES[order.status];
            return (
              <div
                key={order.id}
                className="flex flex-col justify-between rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100"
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

                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => updateStatus(order.id, 'en_preparacion')}
                      className="rounded-xl bg-blue-50 py-1.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100"
                    >
                      Preparar
                    </button>
                    <button
                      type="button"
                      onClick={() => updateStatus(order.id, 'en_camino')}
                      className="rounded-xl bg-purple-50 py-1.5 text-[11px] font-bold text-purple-700 hover:bg-purple-100"
                    >
                      En camino
                    </button>
                    <button
                      type="button"
                      onClick={() => updateStatus(order.id, 'entregado')}
                      className="rounded-xl bg-emerald-50 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100"
                    >
                      Entregado
                    </button>
                    {order.status === 'recibido' && (
                      <button
                        type="button"
                        onClick={() => updateStatus(order.id, 'cancelado')}
                        className="rounded-xl bg-red-50 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100"
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
