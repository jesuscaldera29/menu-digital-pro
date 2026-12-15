import { Banknote, BellRing, CheckCircle2, LogOut, RefreshCw, Utensils, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BackButton } from '../../components/BackButton';
import { PushAutoPrompt } from '../../components/PushAutoPrompt';
import { apiFetch, logoutStaffSession } from '../../lib/api';
import { formatCOP, formatDateTime } from '../../lib/format';
import { playNewOrderAlert } from '../../lib/sounds';
import type { OrderDTO } from '../../types';

interface CashierSummary {
  totalCollected: number;
  paidCount: number;
  pendingAmount: number;
  pendingCount: number;
  byMethod: Record<string, number>;
  byCollector?: Record<string, { count: number; total: number }>;
}

interface TableAlertRow {
  id: string;
  tableNumber: string;
  type: 'call_waiter' | 'request_bill';
  paymentNote: string;
  createdAt: string;
}

type PayTarget =
  | { kind: 'order'; order: OrderDTO }
  | { kind: 'table'; tableNumber: string; orders: OrderDTO[]; total: number };

export function CashierPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [summary, setSummary] = useState<CashierSummary | null>(null);
  const [billAlerts, setBillAlerts] = useState<TableAlertRow[]>([]);
  const [payTarget, setPayTarget] = useState<PayTarget | null>(null);
  const [payMethod, setPayMethod] = useState('Efectivo');
  const [receivedAmount, setReceivedAmount] = useState('');
  const [markDelivered, setMarkDelivered] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const knownBillIds = useRef<Set<string> | null>(null);

  const load = useCallback(() => {
    Promise.all([
      apiFetch<{ orders: OrderDTO[] }>('/api/admin/orders'),
      apiFetch<CashierSummary>('/api/admin/cashier/summary'),
      apiFetch<{ alerts: TableAlertRow[] }>('/api/admin/table-alerts'),
    ])
      .then(([ordRes, sumRes, alertRes]) => {
        const bills = alertRes.alerts.filter((a) => a.type === 'request_bill');
        if (knownBillIds.current !== null) {
          const hasNew = bills.some((b) => !knownBillIds.current!.has(b.id));
          if (hasNew) playNewOrderAlert();
        }
        knownBillIds.current = new Set(bills.map((b) => b.id));
        setOrders(ordRes.orders.filter((o) => o.status !== 'cancelado'));
        setSummary(sumRes);
        setBillAlerts(bills);
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('No autenticado') || msg.includes('401') || msg.includes('403')) {
          navigate('/login');
        }
      });
  }, [navigate]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 6000);
    return () => clearInterval(timer);
  }, [load]);

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.paymentStatus !== 'paid'),
    [orders],
  );

  // Agrupar pedidos de mesa abiertos por número de mesa (sincronizado con /mesero)
  const openTables = useMemo(() => {
    const map = new Map<string, OrderDTO[]>();
    for (const o of pendingOrders) {
      if (o.deliveryType === 'table') {
        const key = o.tableNumber || '?';
        const list = map.get(key) ?? [];
        list.push(o);
        map.set(key, list);
      }
    }
    return Array.from(map.entries())
      .map(([tableNumber, tableOrders]) => ({
        tableNumber,
        orders: tableOrders,
        total: tableOrders.reduce((acc, o) => acc + o.total, 0),
      }))
      .sort((a, b) => Number(a.tableNumber) - Number(b.tableNumber));
  }, [pendingOrders]);

  const nonTablePending = useMemo(
    () => pendingOrders.filter((o) => o.deliveryType !== 'table'),
    [pendingOrders],
  );

  const paidOrders = useMemo(
    () => orders.filter((o) => o.paymentStatus === 'paid').slice(0, 15),
    [orders],
  );

  function openPayOrder(o: OrderDTO) {
    setPayTarget({ kind: 'order', order: o });
    setPayMethod(o.paymentMethod || 'Efectivo');
    setReceivedAmount(String(o.total));
    setMarkDelivered(true);
  }

  function openPayTable(tableNumber: string, tableOrders: OrderDTO[], total: number, note?: string) {
    setPayTarget({ kind: 'table', tableNumber, orders: tableOrders, total });
    setPayMethod(note || 'Efectivo');
    setReceivedAmount(String(total));
    setMarkDelivered(true);
  }

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setSubmitting(true);
    try {
      if (payTarget.kind === 'order') {
        await apiFetch(`/api/admin/orders/${payTarget.order.id}/pay`, {
          method: 'POST',
          body: JSON.stringify({
            paymentMethod: payMethod,
            paidAmount: Number(receivedAmount) || payTarget.order.total,
            markDelivered,
          }),
        });
      } else {
        await apiFetch(`/api/admin/tables/${encodeURIComponent(payTarget.tableNumber)}/close`, {
          method: 'POST',
          body: JSON.stringify({ paymentMethod: payMethod }),
        });
      }
      setPayTarget(null);
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo procesar el cobro');
    } finally {
      setSubmitting(false);
    }
  }

  async function logout() {
    await logoutStaffSession();
    window.location.replace('/login');
  }

  const targetTotal = payTarget
    ? payTarget.kind === 'order'
      ? payTarget.order.total
      : payTarget.total
    : 0;
  const changeAmount =
    payTarget && Number(receivedAmount) > targetTotal ? Number(receivedAmount) - targetTotal : 0;

  return (
    <div className="min-h-screen bg-stone-50 p-4 pb-16">
      <header className="mx-auto mb-5 flex max-w-5xl items-center justify-between rounded-2xl bg-white px-5 py-3.5 shadow-xs ring-1 ring-stone-200">
        <div className="flex items-center gap-3">
          <BackButton fallbackTo="/admin/resumen" />
          <Banknote className="h-6 w-6 text-emerald-600" />
          <div>
            <h1 className="text-base font-extrabold text-stone-900">Caja y Cobros</h1>
            <p className="text-xs text-stone-500">
              Cuentas por mesa sincronizadas con Meseros, domicilios y devueltas en COP
            </p>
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
              {summary.byCollector && Object.keys(summary.byCollector).length > 0 && (
                <div className="mt-3 border-t border-stone-100 pt-2">
                  <p className="text-[11px] font-semibold text-stone-500">Control por responsable</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {Object.entries(summary.byCollector).map(([name, info]) => (
                      <span
                        key={name}
                        className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800"
                      >
                        👤 {name}: {info.count} ({formatCOP(info.total)})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Alertas de "Pedir la Cuenta" desde QR de mesa */}
        {billAlerts.length > 0 && (
          <section className="space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-red-700">
              <BellRing className="h-4 w-4 animate-bounce" /> Solicitudes de Cuenta (
              {billAlerts.length})
            </h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {billAlerts.map((al) => {
                const mesaData = openTables.find((t) => t.tableNumber === al.tableNumber);
                return (
                  <div
                    key={al.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border-2 border-red-300 bg-red-50 p-3.5"
                  >
                    <div>
                      <p className="text-sm font-extrabold text-red-950">
                        💵 Mesa {al.tableNumber} pide la cuenta
                      </p>
                      {al.paymentNote && (
                        <p className="text-xs font-bold text-emerald-700">
                          Prefiere pagar con: {al.paymentNote}
                        </p>
                      )}
                      {mesaData && (
                        <p className="text-xs font-extrabold text-stone-800">
                          Total acumulado: {formatCOP(mesaData.total)} COP
                        </p>
                      )}
                    </div>
                    {mesaData && (
                      <button
                        type="button"
                        onClick={() =>
                          openPayTable(
                            mesaData.tableNumber,
                            mesaData.orders,
                            mesaData.total,
                            al.paymentNote,
                          )
                        }
                        className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white"
                      >
                        Cobrar Mesa
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Cuentas Abiertas por Mesa (Sincronizado con /mesero) */}
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
            <Utensils className="h-4 w-4 text-orange-600" /> Cuentas de Mesas Abiertas (
            {openTables.length})
          </h2>
          {openTables.length === 0 ? (
            <div className="rounded-2xl bg-white p-6 text-center text-xs text-stone-400 ring-1 ring-stone-100">
              No hay mesas con cuenta abierta en este momento.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {openTables.map((t) => (
                <div
                  key={t.tableNumber}
                  className="flex flex-col justify-between rounded-2xl bg-white p-4 shadow-xs ring-1 ring-amber-300"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-base font-extrabold text-stone-900">
                        🍽️ Mesa {t.tableNumber}
                      </span>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        {t.orders.length} ronda(s)
                      </span>
                    </div>
                    <div className="mt-2 space-y-1 text-xs text-stone-600">
                      {t.orders.map((ord) => (
                        <div key={ord.id} className="rounded-lg bg-stone-50 px-2.5 py-1.5">
                          <div className="flex justify-between font-bold text-stone-800">
                            <span>{ord.orderNumber}</span>
                            <span>{formatCOP(ord.total)}</span>
                          </div>
                          {ord.items.map((it) => (
                            <p key={it.id} className="text-[11px]">
                              • {it.quantity}x {it.productName}
                              {it.variantName ? ` (${it.variantName})` : ''}
                            </p>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-3">
                    <span className="text-base font-extrabold text-orange-600">
                      {formatCOP(t.total)} COP
                    </span>
                    <button
                      type="button"
                      onClick={() => openPayTable(t.tableNumber, t.orders, t.total)}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      Cobrar y Cerrar Mesa
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Domicilios y Recoger pendientes de cobro */}
        <section className="space-y-3">
          <h2 className="text-sm font-extrabold text-stone-900">
            Domicilios y Recoger Pendientes ({nonTablePending.length})
          </h2>
          {nonTablePending.length === 0 ? (
            <div className="rounded-2xl bg-white p-6 text-center text-xs text-stone-400 ring-1 ring-stone-100">
              No hay domicilios ni pedidos para recoger pendientes de cobro.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {nonTablePending.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-200"
                >
                  <div>
                    <p className="text-sm font-extrabold text-stone-900">
                      {o.orderNumber} • {o.customerName}
                    </p>
                    <p className="text-xs text-stone-500">
                      {o.deliveryType === 'delivery' ? '🛵 Domicilio' : '🏪 Recoge'} •{' '}
                      {o.paymentMethod}
                    </p>
                    <p className="mt-1 text-base font-extrabold text-orange-600">
                      {formatCOP(o.total)} COP
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openPayOrder(o)}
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
                    <span className="ml-2 text-stone-600">
                      {o.deliveryType === 'table' ? `Mesa ${o.tableNumber}` : o.customerName}
                    </span>
                    <span className="ml-2 text-stone-400">({o.paymentMethod})</span>
                    {o.collectedByName && (
                      <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        💵 {o.collectedByName}
                      </span>
                    )}
                    {o.deliveredByName && (
                      <span className="ml-1 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600">
                        ✅ {o.deliveredByName}
                      </span>
                    )}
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

      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={submitPayment}
            className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-stone-900">
                {payTarget.kind === 'table'
                  ? `Cobrar Mesa ${payTarget.tableNumber} (${payTarget.orders.length} rondas)`
                  : `Cobrar ${payTarget.order.orderNumber}`}
              </h3>
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="text-stone-400 hover:text-stone-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-stone-50 p-3 text-center">
              <p className="text-xs text-stone-500">Total a cobrar</p>
              <p className="text-2xl font-black text-stone-900">{formatCOP(targetTotal)} COP</p>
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

            {payTarget.kind === 'order' && (
              <label className="flex items-center gap-2 text-xs font-semibold text-stone-700">
                <input
                  type="checkbox"
                  checked={markDelivered}
                  onChange={(e) => setMarkDelivered(e.target.checked)}
                  className="accent-emerald-600"
                />
                Marcar pedido como Entregado al cobrar
              </label>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting
                ? 'Procesando...'
                : payTarget.kind === 'table'
                  ? 'Confirmar Cobro y Liberar Mesa'
                  : 'Confirmar Cobro'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
