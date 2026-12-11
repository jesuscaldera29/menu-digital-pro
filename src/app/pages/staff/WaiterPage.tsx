import { CheckCircle2, LogOut, Plus, RefreshCw, Utensils } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PushAutoPrompt } from '../../components/PushAutoPrompt';
import { apiFetch, setStoredToken } from '../../lib/api';
import { formatCOP } from '../../lib/format';
import type { OrderDTO } from '../../types';

export function WaiterPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [tenant, setTenant] = useState<{ slug: string; name: string; tableCount: number } | null>(
    null,
  );

  const load = useCallback(() => {
    Promise.all([
      apiFetch<{ orders: OrderDTO[] }>('/api/admin/orders'),
      apiFetch<{ tenant: { slug: string; name: string; tableCount: number } }>('/api/admin/settings'),
    ])
      .then(([ordRes, setRes]) => {
        setOrders(ordRes.orders);
        setTenant(setRes.tenant);
      })
      .catch(() => navigate('/login'));
  }, [navigate]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [load]);

  async function markDelivered(id: string) {
    await apiFetch(`/api/admin/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'entregado' }),
    });
    load();
  }

  async function logout() {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setStoredToken(null);
    navigate('/login');
  }

  const activeTableOrders = orders.filter(
    (o) =>
      o.deliveryType === 'table' &&
      ['recibido', 'en_preparacion', 'en_camino'].includes(o.status),
  );

  const tableCount = tenant?.tableCount || 10;

  return (
    <div className="min-h-screen bg-stone-50 p-4 pb-16">
      <header className="mx-auto mb-5 flex max-w-4xl items-center justify-between rounded-2xl bg-white px-5 py-3.5 shadow-xs ring-1 ring-stone-200">
        <div className="flex items-center gap-3">
          <Utensils className="h-6 w-6 text-orange-600" />
          <div>
            <h1 className="text-base font-extrabold text-stone-900">
              Meseros • {tenant?.name || 'Mesas'}
            </h1>
            <p className="text-xs text-stone-500">Toma pedidos y entrega en mesa</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            className="rounded-xl bg-stone-100 p-2 text-stone-600 hover:bg-stone-200"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1 rounded-xl bg-stone-900 px-3 py-2 text-xs font-bold text-white"
          >
            <LogOut className="h-3.5 w-3.5" /> Salir
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6">
        <PushAutoPrompt tenantSlug={tenant?.slug} />
        <section>
          <h2 className="mb-3 text-sm font-extrabold text-stone-900">
            Mapa de Mesas ({tableCount})
          </h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {Array.from({ length: tableCount }, (_, i) => String(i + 1)).map((num) => {
              const mesaOrders = activeTableOrders.filter((o) => o.tableNumber === num);
              const busy = mesaOrders.length > 0;
              return (
                <a
                  key={num}
                  href={`/m/${tenant?.slug || 'demo'}?mesa=${num}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`flex flex-col items-center justify-center rounded-2xl p-4 text-center shadow-xs ring-1 transition active:scale-[0.98] ${
                    busy
                      ? 'bg-orange-50 text-orange-900 ring-orange-300'
                      : 'bg-white text-stone-800 ring-stone-200 hover:ring-orange-400'
                  }`}
                >
                  <span className="text-lg font-black">Mesa {num}</span>
                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold">
                    {busy ? (
                      `${mesaOrders.length} activo(s)`
                    ) : (
                      <>
                        <Plus className="h-3 w-3" /> Tomar pedido
                      </>
                    )}
                  </span>
                </a>
              );
            })}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-extrabold text-stone-900">
            Pedidos en Mesa Activos ({activeTableOrders.length})
          </h2>
          {activeTableOrders.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center text-sm text-stone-400 ring-1 ring-stone-100">
              No hay pedidos activos en mesas.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {activeTableOrders.map((o) => (
                <div
                  key={o.id}
                  className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-200"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-base font-extrabold text-stone-900">
                      🍽️ Mesa {o.tableNumber} • {o.orderNumber}
                    </span>
                    <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-bold text-orange-800">
                      {o.status}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-stone-700">
                    {o.items.map((it) => (
                      <p key={it.id}>
                        <b>{it.quantity}x</b> {it.productName}
                      </p>
                    ))}
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-3">
                    <span className="text-sm font-extrabold text-stone-900">
                      {formatCOP(o.total)}
                    </span>
                    <button
                      type="button"
                      onClick={() => markDelivered(o.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Entregado en mesa
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
