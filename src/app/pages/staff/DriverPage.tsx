import { CheckCircle2, LogOut, MapPin, MessageCircle, Navigation, RefreshCw, Truck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BackButton } from '../../components/BackButton';
import { PushAutoPrompt } from '../../components/PushAutoPrompt';
import { apiFetch, logoutStaffSession } from '../../lib/api';
import { formatCOP } from '../../lib/format';
import type { OrderDTO } from '../../types';

export function DriverPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [paymentOverrides, setPaymentOverrides] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    apiFetch<{ orders: OrderDTO[] }>('/api/admin/orders')
      .then((res) => {
        setActionError(null);
        setOrders(
          res.orders.filter(
            (o) =>
              o.deliveryType === 'delivery' &&
              ['recibido', 'en_preparacion', 'en_camino'].includes(o.status),
          ),
        );
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('No autenticado') || msg.includes('401') || msg.includes('403') || msg.toLowerCase().includes('token')) {
          navigate('/login');
          return;
        }
        setActionError('Error de conexión al actualizar domicilios.');
      })
      .finally(() => setLoading(false));
  }, [navigate]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [load]);

  async function takeOrder(id: string) {
    setBusyId(id);
    setActionError(null);
    try {
      await apiFetch(`/api/admin/orders/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'en_camino' }),
      });
      load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo actualizar el pedido');
    } finally {
      setBusyId(null);
    }
  }

  async function deliverAndCollect(o: OrderDTO) {
    setBusyId(o.id);
    setActionError(null);
    try {
      if (o.paymentStatus !== 'paid') {
        const chosenMethod = paymentOverrides[o.id] || o.paymentMethod;
        await apiFetch(`/api/admin/orders/${o.id}/pay`, {
          method: 'POST',
          body: JSON.stringify({
            paymentMethod: chosenMethod,
            paidAmount: o.total,
            markDelivered: true,
          }),
        });
      } else {
        await apiFetch(`/api/admin/orders/${o.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'entregado' }),
        });
      }
      load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo registrar la entrega');
    } finally {
      setBusyId(null);
    }
  }

  async function logout() {
    await logoutStaffSession();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-stone-50 p-4 pb-16">
      <header className="mx-auto mb-5 flex max-w-3xl items-center justify-between rounded-2xl bg-white px-5 py-3.5 shadow-xs ring-1 ring-stone-200">
        <div className="flex items-center gap-3">
          <BackButton fallbackTo="/admin/resumen" />
          <Truck className="h-6 w-6 text-orange-600" />
          <div>
            <h1 className="text-base font-extrabold text-stone-900">Portal Repartidor</h1>
            <p className="text-xs text-stone-500">{orders.length} domicilios activos</p>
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

      <main className="mx-auto max-w-3xl space-y-3">
        <PushAutoPrompt />
        {actionError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {actionError}
          </div>
        )}
        {loading ? (
          <p className="p-8 text-center text-sm text-stone-500">Cargando domicilios...</p>
        ) : orders.length === 0 ? (
          <div className="rounded-2xl bg-white p-10 text-center text-sm text-stone-400 ring-1 ring-stone-100">
            🛵 No hay domicilios pendientes en este momento.
          </div>
        ) : (
          orders.map((o) => {
            const cleanPhone = o.customerPhone.replace(/[^\d]/g, '');
            const wa = cleanPhone.startsWith('57') ? cleanPhone : `57${cleanPhone}`;
            const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              o.deliveryAddress,
            )}`;

            return (
              <div
                key={o.id}
                className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-200"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-base font-extrabold text-stone-900">
                      {o.orderNumber} • {o.customerName}
                    </span>
                    <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-stone-700">
                      <MapPin className="h-3.5 w-3.5 text-orange-600" /> {o.deliveryAddress}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      o.paymentStatus === 'paid'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {o.paymentStatus === 'paid'
                      ? 'Pagado ✓'
                      : `Cobrar ${formatCOP(o.total)}`}
                  </span>
                </div>

                {o.deliveryNotes && (
                  <p className="mt-2 rounded-xl bg-stone-50 p-2 text-xs text-stone-600">
                    📝 {o.deliveryNotes}
                  </p>
                )}

                {o.paymentStatus !== 'paid' && (
                  <div className="mt-2 flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 text-xs">
                    <span className="font-bold text-stone-600">Recibido en:</span>
                    <select
                      value={paymentOverrides[o.id] || o.paymentMethod}
                      onChange={(e) =>
                        setPaymentOverrides((prev) => ({ ...prev, [o.id]: e.target.value }))
                      }
                      className="flex-1 rounded-lg border border-stone-200 bg-white px-2 py-1 font-bold text-stone-800"
                    >
                      <option value="Efectivo">Efectivo</option>
                      <option value="Nequi / Daviplata">Nequi / Daviplata</option>
                      <option value="Transferencia">Transferencia</option>
                      <option value="Datáfono / Tarjeta">Datáfono / Tarjeta</option>
                    </select>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700"
                  >
                    <Navigation className="h-3.5 w-3.5" /> Mapa
                  </a>
                  {o.customerPhone && (
                    <a
                      href={`https://wa.me/${wa}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                    </a>
                  )}
                  {o.status !== 'en_camino' && (
                    <button
                      type="button"
                      disabled={busyId === o.id}
                      onClick={() => takeOrder(o.id)}
                      className="flex-1 rounded-xl bg-purple-600 py-2 text-xs font-bold text-white disabled:opacity-50"
                    >
                      Salir en camino
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === o.id}
                    onClick={() => deliverAndCollect(o)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {o.paymentStatus === 'paid' ? 'Entregado' : 'Cobrar y Entregar'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </main>
    </div>
  );
}
