import { Banknote, CheckCircle2, LogOut, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PushAutoPrompt } from '../../components/PushAutoPrompt';
import { apiFetch, setStoredToken } from '../../lib/api';
import { formatCOP, formatDateTime } from '../../lib/format';
import type { OrderDTO } from '../../types';

interface CashierSummary {
  totalCollected: number;
  paidCount: number;
  pendingAmount: number;
  pendingCount: number;
  byMethod: Record<string, number>;
}

export function CashierPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [summary, setSummary] = useState<CashierSummary | null>(null);
  const [payingOrder, setPayingOrder] = useState<OrderDTO | null>(null);
  const [payMethod, setPayMethod] = useState('Efectivo');
  const [receivedAmount, setReceivedAmount] = useState('');
  const [markDelivered, setMarkDelivered] = useState(true);

  const load = useCallback(() => {
    Promise.all([
      apiFetch<{ orders: OrderDTO[] }>('/api/admin/orders'),
      apiFetch<CashierSummary>('/api/admin/cashier/summary'),
    ])
      .then(([ordRes, sumRes]) => {
        setOrders(ordRes.orders.filter((o) => o.status !== 'cancelado'));
        setSummary(sumRes);
      })
      .catch(() => navigate('/login'));
  }, [navigate]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [load]);

  function openPayModal(o: OrderDTO) {
    setPayingOrder(o);
    setPayMethod(o.paymentMethod || 'Efectivo');
    setReceivedAmount(String(o.total));
    setMarkDelivered(true);
  }

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payingOrder) return;
    await apiFetch(`/api/admin/orders/${payingOrder.id}/pay`, {
      method: 'POST',
      body: JSON.stringify({
        paymentMethod: payMethod,
        paidAmount: Number(receivedAmount) || payingOrder.total,
        markDelivered,
      }),
    });
    setPayingOrder(null);
    load();
  }

  async function logout() {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setStoredToken(null);
    navigate('/login');
  }

  const pendingOrders = orders.filter((o) => o.paymentStatus !== 'paid');
  const paidOrders = orders.filter((o) => o.paymentStatus === 'paid').slice(0, 15);
  const changeAmount =
    payingOrder && Number(receivedAmount) > payingOrder.total
      ? Number(receivedAmount) - payingOrder.total
      : 0;

  return (
    <div className="min-h-screen bg-stone-50 p-4 pb-16">
      <header className="mx-auto mb-5 flex max-w-5xl items-center justify-between rounded-2xl bg-white px-5 py-3.5 shadow-xs ring-1 ring-stone-200">
        <div className="flex items-center gap-3">
          <Banknote className="h-6 w-6 text-emerald-600" />
          <div>
            <h1 className="text-base font-extrabold text-stone-900">Caja y Cobros</h1>
            <p className="text-xs text-stone-500">Control de pagos y devueltas en COP</p>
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

      <main className="mx-auto max-w-5xl space-y-6">
        <PushAutoPrompt />
        {summary && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
              <p className="text-xs text-stone-500">Cobrado hoy</p>
              <p className="mt-1 text-xl font-extrabold text-emerald-600">
                {formatCOP(summary.totalCollected)}
              </p>
              <p className="text-[11px] text-stone-400">{summary.paidCount} pagos</p>
            </div>
            <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
              <p className="text-xs text-stone-500">Por cobrar hoy</p>
              <p className="mt-1 text-xl font-extrabold text-amber-600">
                {formatCOP(summary.pendingAmount)}
              </p>
              <p className="text-[11px] text-stone-400">{summary.pendingCount} pendientes</p>
            </div>
            <div className="col-span-2 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
              <p className="text-xs font-semibold text-stone-500">Desglose por método</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {Object.entries(summary.byMethod).length === 0 ? (
                  <span className="text-xs text-stone-400">Sin cobros hoy</span>
                ) : (
                  Object.entries(summary.byMethod).map(([method, amt]) => (
                    <span
                      key={method}
                      className="rounded-xl bg-stone-100 px-3 py-1 text-xs font-bold text-stone-800"
                    >
                      {method}: {formatCOP(amt)}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        <section className="space-y-3">
          <h2 className="text-sm font-extrabold text-stone-900">
            Pendientes de Cobro ({pendingOrders.length})
          </h2>
          {pendingOrders.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center text-sm text-stone-400 ring-1 ring-stone-100">
              No hay pedidos pendientes de cobro.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {pendingOrders.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-200"
                >
                  <div>
                    <p className="text-sm font-extrabold text-stone-900">
                      {o.orderNumber} • {o.customerName}
                    </p>
                    <p className="text-xs text-stone-500">
                      {o.deliveryType === 'table'
                        ? `🍽️ Mesa ${o.tableNumber}`
                        : o.deliveryType === 'delivery'
                          ? '🛵 Domicilio'
                          : '🏪 Recoge'}{' '}
                      • {o.paymentMethod}
                    </p>
                    <p className="mt-1 text-base font-extrabold text-orange-600">
                      {formatCOP(o.total)} COP
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openPayModal(o)}
                    className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    Cobrar
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {paidOrders.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-extrabold text-stone-900">Últimos Cobros Realizados</h2>
            <div className="divide-y divide-stone-100 rounded-2xl bg-white px-4 shadow-xs ring-1 ring-stone-100">
              {paidOrders.map((o) => (
                <div key={o.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <span className="font-bold text-stone-900">{o.orderNumber}</span>
                    <span className="ml-2 text-stone-600">{o.customerName}</span>
                    <span className="ml-2 text-stone-400">({o.paymentMethod})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-emerald-700">{formatCOP(o.total)}</span>
                    <span className="text-[10px] text-stone-400">
                      {formatDateTime(o.createdAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {payingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={submitPayment}
            className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-stone-900">
                Cobrar {payingOrder.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setPayingOrder(null)}
                className="text-stone-400 hover:text-stone-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-stone-50 p-3 text-center">
              <p className="text-xs text-stone-500">Total a cobrar</p>
              <p className="text-2xl font-black text-stone-900">
                {formatCOP(payingOrder.total)} COP
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">
                Método de pago
              </label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm"
              >
                <option value="Efectivo">Efectivo</option>
                <option value="Nequi / Daviplata">Nequi / Daviplata</option>
                <option value="Transferencia">Transferencia</option>
                <option value="Tarjeta / Datáfono">Tarjeta / Datáfono</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">
                Monto recibido (COP)
              </label>
              <input
                type="number"
                min={0}
                value={receivedAmount}
                onChange={(e) => setReceivedAmount(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-bold"
              />
              {changeAmount > 0 && (
                <p className="mt-1.5 text-xs font-extrabold text-emerald-600">
                  Devuelta / Cambio: {formatCOP(changeAmount)} COP
                </p>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-stone-700">
              <input
                type="checkbox"
                checked={markDelivered}
                onChange={(e) => setMarkDelivered(e.target.checked)}
                className="accent-emerald-600"
              />
              Marcar pedido como Entregado al cobrar
            </label>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white"
            >
              <CheckCircle2 className="h-4 w-4" /> Confirmar Cobro
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
