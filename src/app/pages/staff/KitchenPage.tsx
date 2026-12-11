import { ChefHat, Check, Flame, LogOut, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PushAutoPrompt } from '../../components/PushAutoPrompt';
import { apiFetch, setStoredToken } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { playNewOrderAlert } from '../../lib/sounds';
import type { OrderDTO } from '../../types';

export function KitchenPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const knownIds = useRef<Set<string> | null>(null);

  const load = useCallback(() => {
    apiFetch<{ orders: OrderDTO[] }>('/api/admin/orders')
      .then((res) => {
        const active = res.orders.filter((o) =>
          ['recibido', 'en_preparacion'].includes(o.status),
        );
        if (knownIds.current !== null) {
          const hasNew = active.some((o) => !knownIds.current!.has(o.id));
          if (hasNew) playNewOrderAlert();
        }
        knownIds.current = new Set(active.map((o) => o.id));
        setOrders(active);
      })
      .catch(() => navigate('/login'))
      .finally(() => setLoading(false));
  }, [navigate]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 8000);
    return () => clearInterval(timer);
  }, [load]);

  async function setStatus(id: string, status: OrderDTO['status']) {
    await apiFetch(`/api/admin/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    load();
  }

  async function logout() {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setStoredToken(null);
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-stone-900 p-4 text-white">
      <header className="mx-auto mb-5 flex max-w-6xl items-center justify-between rounded-2xl bg-stone-800 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <ChefHat className="h-7 w-7 text-orange-400" />
          <div>
            <h1 className="text-lg font-extrabold">Cocina (KDS en Vivo)</h1>
            <p className="text-xs text-stone-400">{orders.length} comandas pendientes</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1 rounded-xl bg-stone-700 px-3 py-2 text-xs font-bold hover:bg-stone-600"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Actualizar
          </button>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1 rounded-xl bg-red-600/20 px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-600/30"
          >
            <LogOut className="h-3.5 w-3.5" /> Salir
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl">
        <PushAutoPrompt />
        {loading ? (
          <p className="p-10 text-center text-stone-400">Cargando comandas...</p>
        ) : orders.length === 0 ? (
          <div className="rounded-3xl bg-stone-800 p-12 text-center text-stone-400">
            🍳 No hay comandas pendientes en cocina.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {orders.map((o) => (
              <div
                key={o.id}
                className={`flex flex-col justify-between rounded-2xl border-2 p-4 ${
                  o.status === 'en_preparacion'
                    ? 'border-blue-500 bg-stone-800'
                    : 'border-amber-500 bg-stone-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xl font-black text-white">{o.orderNumber}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                        o.deliveryType === 'table'
                          ? 'bg-orange-500 text-white'
                          : 'bg-stone-700 text-stone-200'
                      }`}
                    >
                      {o.deliveryType === 'table'
                        ? `🍽️ Mesa ${o.tableNumber || '?'}`
                        : o.deliveryType === 'delivery'
                          ? '🛵 Domicilio'
                          : '🏪 Recoge'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-stone-400">
                    {o.customerName} • {formatDateTime(o.createdAt)}
                  </p>

                  <div className="mt-4 space-y-2 border-t border-stone-700 pt-3">
                    {o.items.map((it) => (
                      <div key={it.id} className="rounded-xl bg-stone-900/70 p-2.5">
                        <p className="text-sm font-extrabold text-white">
                          {it.quantity}x {it.productName}
                          {it.variantName ? ` (${it.variantName})` : ''}
                        </p>
                        {it.extras.length > 0 && (
                          <p className="mt-0.5 text-xs font-semibold text-orange-300">
                            + {it.extras.map((e) => e.name).join(', ')}
                          </p>
                        )}
                        {it.itemNotes && (
                          <p className="mt-0.5 text-xs italic text-amber-300">
                            Nota: {it.itemNotes}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                  {o.deliveryNotes && (
                    <p className="mt-2 rounded-lg bg-amber-500/15 p-2 text-xs text-amber-200">
                      📝 {o.deliveryNotes}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex gap-2 pt-2">
                  {o.status === 'recibido' && (
                    <button
                      type="button"
                      onClick={() => setStatus(o.id, 'en_preparacion')}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-3 text-xs font-extrabold text-white hover:bg-blue-500"
                    >
                      <Flame className="h-4 w-4" /> Empezar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStatus(o.id, 'en_camino')}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3 text-xs font-extrabold text-white hover:bg-emerald-500"
                  >
                    <Check className="h-4 w-4" /> Listo
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
