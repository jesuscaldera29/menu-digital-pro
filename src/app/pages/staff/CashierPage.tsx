import {
  Banknote,
  BellRing,
  Calculator,
  CheckCircle2,
  Clock,
  LogOut,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  Truck,
  Utensils,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BackButton } from '../../components/BackButton';
import { PushAutoPrompt } from '../../components/PushAutoPrompt';
import { apiFetch, logoutStaffSession } from '../../lib/api';
import { formatCOP, formatDateTime } from '../../lib/format';
import { playNewOrderAlert } from '../../lib/sounds';
import type { OrderDTO } from '../../types';

interface CashShiftRow {
  id: string;
  openedByName: string;
  openingCash: number;
  openedAt: string;
  closedByName: string | null;
  closedAt: string | null;
  expectedCash: number;
  countedCash: number | null;
  difference: number | null;
  totalSales: number;
  totalCash: number;
  totalTransfer: number;
  totalTips: number;
  totalDeliveryFees: number;
  totalExpenses: number;
  notes: string;
  status: 'open' | 'closed';
}

interface CashExpenseRow {
  id: string;
  createdByName: string;
  category: string;
  description: string;
  amount: number;
  paymentSource: 'cash' | 'transfer';
  createdAt: string;
}

interface DriverSettlementRow {
  driverName: string;
  ordersCount: number;
  cashAmount: number;
  transferAmount: number;
  orderIds: string[];
}

interface CashierSummary {
  activeShift: CashShiftRow | null;
  totalCollected: number;
  netProductSales: number;
  totalTips: number;
  totalDeliveryFees: number;
  paidCount: number;
  pendingAmount: number;
  pendingCount: number;
  openingCash: number;
  cashInDrawer: number;
  cashWithDrivers: number;
  transferCollected: number;
  cashExpensesTotal: number;
  transferExpensesTotal: number;
  totalExpenses: number;
  expectedCashInDrawer: number;
  byMethod: Record<string, number>;
  byCollector?: Record<
    string,
    { count: number; total: number; cash: number; transfer: number; tips: number }
  >;
  driverSettlements: DriverSettlementRow[];
  expenses: CashExpenseRow[];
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
  const [activeTab, setActiveTab] = useState<'collect' | 'shift' | 'drivers' | 'expenses'>('collect');
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [summary, setSummary] = useState<CashierSummary | null>(null);
  const [shifts, setShifts] = useState<CashShiftRow[]>([]);
  const [billAlerts, setBillAlerts] = useState<TableAlertRow[]>([]);

  const [payTarget, setPayTarget] = useState<PayTarget | null>(null);
  const [payMethod, setPayMethod] = useState('Efectivo');
  const [receivedAmount, setReceivedAmount] = useState('');
  const [extraTip, setExtraTip] = useState('0');
  const [markDelivered, setMarkDelivered] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [openingCashInput, setOpeningCashInput] = useState('0');
  const [shiftNotesInput, setShiftNotesInput] = useState('');
  const [countedCashInput, setCountedCashInput] = useState('');
  const [closeNotesInput, setCloseNotesInput] = useState('');
  const [shiftBusy, setShiftBusy] = useState(false);
  const [shiftMsg, setShiftMsg] = useState<string | null>(null);

  const [expenseForm, setExpenseForm] = useState({
    category: 'Insumos',
    description: '',
    amount: '',
    paymentSource: 'cash' as 'cash' | 'transfer',
  });
  const [expenseBusy, setExpenseBusy] = useState(false);
  const [settlingDriver, setSettlingDriver] = useState<string | null>(null);

  const knownBillIds = useRef<Set<string> | null>(null);

  const load = useCallback(() => {
    Promise.all([
      apiFetch<{ orders: OrderDTO[] }>('/api/admin/orders'),
      apiFetch<CashierSummary>('/api/admin/cashier/summary'),
      apiFetch<{ shifts: CashShiftRow[] }>('/api/admin/cashier/shifts'),
      apiFetch<{ alerts: TableAlertRow[] }>('/api/admin/table-alerts'),
    ])
      .then(([ordRes, sumRes, shiftRes, alertRes]) => {
        const bills = alertRes.alerts.filter((a) => a.type === 'request_bill');
        if (knownBillIds.current !== null) {
          const hasNew = bills.some((b) => !knownBillIds.current!.has(b.id));
          if (hasNew) playNewOrderAlert();
        }
        knownBillIds.current = new Set(bills.map((b) => b.id));
        setOrders(ordRes.orders.filter((o) => o.status !== 'cancelado'));
        setSummary(sumRes);
        setShifts(shiftRes.shifts || []);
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
    const timer = setInterval(load, 8000);
    return () => clearInterval(timer);
  }, [load]);

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.paymentStatus !== 'paid'),
    [orders],
  );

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
    setExtraTip(String(o.tipAmount || 0));
    setReceivedAmount(String(o.total));
    setMarkDelivered(true);
  }

  function openPayTable(tableNumber: string, tableOrders: OrderDTO[], total: number, note?: string) {
    setPayTarget({ kind: 'table', tableNumber, orders: tableOrders, total });
    setPayMethod(note || 'Efectivo');
    setExtraTip('0');
    setReceivedAmount(String(total));
    setMarkDelivered(true);
  }

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setSubmitting(true);
    try {
      if (payTarget.kind === 'order') {
        const nextTip = Math.max(0, Number(extraTip) || 0);
        const adjustedTotal = Math.max(
          0,
          payTarget.order.subtotal -
            payTarget.order.discountAmount +
            payTarget.order.deliveryFee +
            nextTip,
        );
        await apiFetch(`/api/admin/orders/${payTarget.order.id}/pay`, {
          method: 'POST',
          body: JSON.stringify({
            paymentMethod: payMethod,
            paidAmount: Number(receivedAmount) || adjustedTotal,
            markDelivered,
            tipAmount: nextTip,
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

  async function handleOpenShift(e: React.FormEvent) {
    e.preventDefault();
    setShiftBusy(true);
    setShiftMsg(null);
    try {
      await apiFetch('/api/admin/cashier/shifts/open', {
        method: 'POST',
        body: JSON.stringify({
          openingCash: Math.max(0, Number(openingCashInput) || 0),
          notes: shiftNotesInput.trim(),
        }),
      });
      setShiftMsg('✅ Turno abierto correctamente.');
      setShiftNotesInput('');
      load();
    } catch (err) {
      setShiftMsg(err instanceof Error ? err.message : 'No se pudo abrir el turno');
    } finally {
      setShiftBusy(false);
    }
  }

  async function handleCloseShift(e: React.FormEvent) {
    e.preventDefault();
    if (!countedCashInput.trim()) return;
    setShiftBusy(true);
    setShiftMsg(null);
    try {
      const res = await apiFetch<{
        expectedCash: number;
        countedCash: number;
        difference: number;
      }>('/api/admin/cashier/shifts/close', {
        method: 'POST',
        body: JSON.stringify({
          countedCash: Math.max(0, Number(countedCashInput) || 0),
          notes: closeNotesInput.trim(),
        }),
      });
      const diffText =
        res.difference === 0
          ? 'Cuadre exacto ($0)'
          : res.difference > 0
            ? `Sobrante: +${formatCOP(res.difference)}`
            : `Faltante: ${formatCOP(res.difference)}`;
      setShiftMsg(`✅ Turno cerrado • Esperado: ${formatCOP(res.expectedCash)} • ${diffText}`);
      setCountedCashInput('');
      setCloseNotesInput('');
      load();
    } catch (err) {
      setShiftMsg(err instanceof Error ? err.message : 'No se pudo cerrar el turno');
    } finally {
      setShiftBusy(false);
    }
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!expenseForm.description.trim() || !expenseForm.amount) return;
    setExpenseBusy(true);
    try {
      await apiFetch('/api/admin/cashier/expenses', {
        method: 'POST',
        body: JSON.stringify({
          category: expenseForm.category,
          description: expenseForm.description.trim(),
          amount: Math.max(1, Number(expenseForm.amount) || 0),
          paymentSource: expenseForm.paymentSource,
        }),
      });
      setExpenseForm({ category: 'Insumos', description: '', amount: '', paymentSource: 'cash' });
      load();
    } finally {
      setExpenseBusy(false);
    }
  }

  async function deleteExpense(id: string) {
    await apiFetch(`/api/admin/cashier/expenses/${id}`, { method: 'DELETE' });
    load();
  }

  async function settleDriver(d: DriverSettlementRow) {
    setSettlingDriver(d.driverName);
    try {
      await apiFetch('/api/admin/cashier/drivers/settle', {
        method: 'POST',
        body: JSON.stringify({ orderIds: d.orderIds }),
      });
      load();
    } finally {
      setSettlingDriver(null);
    }
  }

  async function logout() {
    await logoutStaffSession();
    window.location.replace('/login');
  }

  const targetTotal = useMemo(() => {
    if (!payTarget) return 0;
    if (payTarget.kind === 'table') return payTarget.total;
    const tip = Math.max(0, Number(extraTip) || 0);
    return Math.max(
      0,
      payTarget.order.subtotal - payTarget.order.discountAmount + payTarget.order.deliveryFee + tip,
    );
  }, [payTarget, extraTip]);

  const changeAmount = payTarget ? Math.max(0, (Number(receivedAmount) || 0) - targetTotal) : 0;
  const countedDiff =
    summary && countedCashInput !== ''
      ? (Number(countedCashInput) || 0) - summary.expectedCashInDrawer
      : null;

  return (
    <div className="min-h-screen bg-stone-50 p-4 pb-16">
      <header className="mx-auto mb-5 flex max-w-5xl flex-wrap items-center justify-between gap-2 rounded-2xl bg-white px-4 py-3.5 shadow-xs ring-1 ring-stone-200 sm:px-5">
        <div className="flex items-center gap-3">
          <BackButton fallbackTo="/admin/resumen" />
          <Banknote className="h-6 w-6 text-emerald-600" />
          <div>
            <h1 className="text-base font-extrabold text-stone-900">Caja, Turnos y Finanzas</h1>
            <p className="text-xs text-stone-500">
              {summary?.activeShift
                ? `🟢 Turno abierto por ${summary.activeShift.openedByName} • Base ${formatCOP(summary.openingCash)}`
                : '⚪ Sin turno abierto (mostrando movimiento de hoy)'}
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

      <main className="mx-auto max-w-5xl space-y-5">
        <PushAutoPrompt />

        {/* Alertas activas de "Pedir la cuenta" */}
        {billAlerts.length > 0 && (
          <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-xs">
            <h2 className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-amber-900">
              <BellRing className="h-4 w-4 text-amber-600" /> Mesas pidiendo la cuenta ({billAlerts.length})
            </h2>
            <div className="flex flex-wrap gap-2">
              {billAlerts.map((b) => {
                const t = openTables.find((x) => x.tableNumber === b.tableNumber);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => t && openPayTable(t.tableNumber, t.orders, t.total, b.paymentNote)}
                    className="rounded-xl bg-white px-3 py-2 text-xs font-extrabold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100"
                  >
                    Mesa {b.tableNumber} {b.paymentNote ? `• ${b.paymentNote}` : ''}{' '}
                    {t ? `(${formatCOP(t.total)}) → Cobrar` : ''}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* KPIs Financieros Exactos */}
        {summary && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
              <p className="text-xs font-medium text-stone-500">Total cobrado ({summary.paidCount})</p>
              <p className="mt-1 text-xl font-black text-emerald-600">
                {formatCOP(summary.totalCollected)}
              </p>
              <p className="mt-0.5 text-[10px] text-stone-500">
                Neto: {formatCOP(summary.netProductSales)} • Prop: {formatCOP(summary.totalTips)}
              </p>
            </div>

            <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-emerald-200">
              <p className="text-xs font-medium text-stone-500">Efectivo esperado en caja</p>
              <p className="mt-1 text-xl font-black text-stone-900">
                {formatCOP(summary.expectedCashInDrawer)}
              </p>
              <p className="mt-0.5 text-[10px] text-stone-500">
                Base {formatCOP(summary.openingCash)} + Caja {formatCOP(summary.cashInDrawer)} - Gastos {formatCOP(summary.cashExpensesTotal)}
              </p>
            </div>

            <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
              <p className="text-xs font-medium text-stone-500">Efectivo con repartidores</p>
              <p className="mt-1 text-xl font-black text-purple-700">
                {formatCOP(summary.cashWithDrivers)}
              </p>
              <p className="mt-0.5 text-[10px] text-stone-500">
                Transf.: {formatCOP(summary.transferCollected)}
              </p>
            </div>

            <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
              <p className="text-xs font-medium text-stone-500">Por cobrar ({summary.pendingCount})</p>
              <p className="mt-1 text-xl font-black text-orange-600">
                {formatCOP(summary.pendingAmount)}
              </p>
              <p className="mt-0.5 text-[10px] text-stone-500">
                Domicilios: {formatCOP(summary.totalDeliveryFees)}
              </p>
            </div>
          </div>
        )}

        {/* Pestañas claras de Caja */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {[
            { id: 'collect', label: `Cobrar (${openTables.length + nonTablePending.length})`, icon: Banknote },
            { id: 'shift', label: summary?.activeShift ? 'Turno y Arqueo (Abierto)' : 'Abrir / Cerrar Turno', icon: Calculator },
            {
              id: 'drivers',
              label: `Repartidores (${summary?.driverSettlements.length || 0})`,
              icon: Truck,
            },
            { id: 'expenses', label: `Gastos (${summary?.expenses.length || 0})`, icon: Receipt },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as typeof activeTab)}
                className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                  active
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: COBRAR */}
        {activeTab === 'collect' && (
          <div className="space-y-5">
            {openTables.length > 0 && (
              <section className="space-y-3">
                <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-stone-800">
                  <Utensils className="h-4 w-4 text-orange-600" /> Cuentas abiertas por Mesa ({openTables.length})
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {openTables.map((t) => (
                    <div
                      key={t.tableNumber}
                      className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-orange-200"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-orange-100 px-2 py-0.5 text-xs font-black text-orange-800">
                            Mesa {t.tableNumber}
                          </span>
                          <span className="text-[11px] font-semibold text-stone-500">
                            {t.orders.length} {t.orders.length === 1 ? 'comanda' : 'comandas'}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-stone-600">
                          {t.orders.flatMap((o) => o.items.map((i) => `${i.quantity}x ${i.productName}`)).join(' • ')}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-base font-black text-stone-900">{formatCOP(t.total)}</p>
                        <button
                          type="button"
                          onClick={() => openPayTable(t.tableNumber, t.orders, t.total)}
                          className="mt-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-500"
                        >
                          Cobrar mesa
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-3">
              <h2 className="text-sm font-extrabold text-stone-800">
                Domicilios / Recoger por cobrar ({nonTablePending.length})
              </h2>
              {nonTablePending.length === 0 ? (
                <div className="rounded-2xl bg-white p-6 text-center text-sm text-stone-400 ring-1 ring-stone-100">
                  No hay domicilios ni pedidos para recoger pendientes de cobro.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {nonTablePending.map((o) => (
                    <div
                      key={o.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100"
                    >
                      <div>
                        <p className="text-sm font-extrabold text-stone-900">
                          {o.orderNumber} • {o.customerName}
                        </p>
                        <p className="text-xs text-stone-500">
                          {o.deliveryType === 'delivery' ? '🛵 Domicilio' : '🏪 Recoger'} •{' '}
                          {o.paymentMethod} • {formatDateTime(o.createdAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-base font-black text-stone-900">{formatCOP(o.total)}</span>
                        <button
                          type="button"
                          onClick={() => openPayOrder(o)}
                          className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                        >
                          Cobrar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Desglose por cobrador */}
            {summary?.byCollector && Object.keys(summary.byCollector).length > 0 && (
              <section className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
                <h3 className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-stone-500">
                  Desglose por responsable (Efectivo vs Transferencia)
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {Object.entries(summary.byCollector).map(([name, info]) => (
                    <div
                      key={name}
                      className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-bold text-stone-900">{name}</span>
                        <span className="ml-1.5 text-stone-500">({info.count} cobros)</span>
                        <p className="mt-0.5 text-[10px] text-stone-500">
                          Efectivo: {formatCOP(info.cash)} • Transf: {formatCOP(info.transfer)}
                          {info.tips > 0 ? ` • Prop: ${formatCOP(info.tips)}` : ''}
                        </p>
                      </div>
                      <span className="font-extrabold text-emerald-700">{formatCOP(info.total)}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {paidOrders.length > 0 && (
              <section className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
                <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-stone-500">
                  Últimos cobros realizados
                </h3>
                <div className="divide-y divide-stone-100">
                  {paidOrders.map((o) => (
                    <div key={o.id} className="flex items-center justify-between py-2 text-xs">
                      <span className="flex items-center gap-1.5 text-stone-700">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <b>{o.orderNumber}</b> • {o.customerName} ({o.paymentMethod})
                      </span>
                      <span className="font-bold text-stone-900">{formatCOP(o.total)}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 2: TURNO Y ARQUEO DE CAJA */}
        {activeTab === 'shift' && (
          <div className="space-y-5">
            {shiftMsg && (
              <div className="rounded-xl border border-stone-200 bg-white p-3 text-xs font-bold text-stone-800">
                {shiftMsg}
              </div>
            )}

            {!summary?.activeShift ? (
              <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
                <h2 className="text-sm font-extrabold text-stone-900">Abrir Nuevo Turno de Caja</h2>
                <p className="mt-1 text-xs text-stone-500">
                  Registra la base inicial en efectivo para controlar exactamente el arqueo al cierre.
                </p>
                <form onSubmit={handleOpenShift} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="flex flex-col gap-1 text-xs font-bold text-stone-700">
                    <span>Base inicial en efectivo (COP)</span>
                    <input
                      type="number"
                      min={0}
                      required
                      value={openingCashInput}
                      onChange={(e) => setOpeningCashInput(e.target.value)}
                      className="h-11 rounded-xl border border-stone-200 px-3 text-sm font-bold"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-bold text-stone-700 sm:col-span-2">
                    <span>Nota de apertura (opcional)</span>
                    <input
                      type="text"
                      value={shiftNotesInput}
                      onChange={(e) => setShiftNotesInput(e.target.value)}
                      placeholder="Ej. Turno mañana"
                      className="h-11 rounded-xl border border-stone-200 px-3 text-sm"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={shiftBusy}
                    className="h-11 rounded-xl bg-emerald-600 px-5 text-xs font-extrabold text-white hover:bg-emerald-700 sm:col-span-3"
                  >
                    {shiftBusy ? 'Abriendo...' : 'Abrir Turno de Caja'}
                  </button>
                </form>
              </section>
            ) : (
              <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-orange-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-stone-900">
                      Arqueo y Cierre de Turno Actual
                    </h2>
                    <p className="text-xs text-stone-500">
                      Abierto por {summary.activeShift.openedByName} • {formatDateTime(summary.activeShift.openedAt)}
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-700">
                    🟢 Turno Activo
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl bg-stone-50 p-3.5 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-stone-500">Base inicial</span>
                    <p className="font-extrabold text-stone-900">{formatCOP(summary.openingCash)}</p>
                  </div>
                  <div>
                    <span className="text-stone-500">+ Efectivo en caja</span>
                    <p className="font-extrabold text-emerald-700">{formatCOP(summary.cashInDrawer)}</p>
                  </div>
                  <div>
                    <span className="text-stone-500">- Gastos efectivo</span>
                    <p className="font-extrabold text-red-600">{formatCOP(summary.cashExpensesTotal)}</p>
                  </div>
                  <div>
                    <span className="text-stone-500">= Efectivo esperado</span>
                    <p className="text-sm font-black text-stone-900">{formatCOP(summary.expectedCashInDrawer)}</p>
                  </div>
                </div>

                <form onSubmit={handleCloseShift} className="mt-4 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-xs font-bold text-stone-700">
                      <span>Efectivo real contado en cajón (COP)</span>
                      <input
                        type="number"
                        min={0}
                        required
                        value={countedCashInput}
                        onChange={(e) => setCountedCashInput(e.target.value)}
                        placeholder="Ej. 150000"
                        className="h-11 rounded-xl border border-stone-200 px-3 text-base font-extrabold"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-bold text-stone-700">
                      <span>Observaciones de cierre</span>
                      <input
                        type="text"
                        value={closeNotesInput}
                        onChange={(e) => setCloseNotesInput(e.target.value)}
                        placeholder="Opcional"
                        className="h-11 rounded-xl border border-stone-200 px-3 text-sm"
                      />
                    </label>
                  </div>

                  {countedDiff !== null && (
                    <div
                      className={`rounded-xl p-3 text-xs font-extrabold ${
                        countedDiff === 0
                          ? 'bg-emerald-50 text-emerald-800'
                          : countedDiff > 0
                            ? 'bg-blue-50 text-blue-800'
                            : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {countedDiff === 0
                        ? '✅ Cuadre exacto: $0 de diferencia'
                        : countedDiff > 0
                          ? `📈 Sobrante de caja: +${formatCOP(countedDiff)}`
                          : `⚠️ Faltante de caja: ${formatCOP(countedDiff)}`}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={shiftBusy}
                    className="h-11 w-full rounded-xl bg-stone-900 text-xs font-extrabold text-white hover:bg-stone-800 disabled:opacity-60"
                  >
                    {shiftBusy ? 'Cerrando turno...' : 'Cerrar Turno y Guardar Arqueo'}
                  </button>
                </form>
              </section>
            )}

            {/* Historial de Turnos */}
            {shifts.length > 0 && (
              <section className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
                <h3 className="mb-3 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-stone-500">
                  <Clock className="h-3.5 w-3.5" /> Historial de Turnos
                </h3>
                <div className="space-y-2">
                  {shifts.map((sh) => (
                    <div
                      key={sh.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs"
                    >
                      <div>
                        <span className="font-extrabold text-stone-900">
                          {sh.status === 'open' ? '🟢 Turno Abierto' : '🔒 Turno Cerrado'}
                        </span>
                        <span className="ml-2 text-stone-600">
                          Abrió: {sh.openedByName} ({formatDateTime(sh.openedAt)})
                        </span>
                        {sh.closedAt && (
                          <p className="mt-0.5 text-[11px] text-stone-500">
                            Cerró: {sh.closedByName} • Ventas: {formatCOP(sh.totalSales)} • Propinas:{' '}
                            {formatCOP(sh.totalTips)} • Gastos: {formatCOP(sh.totalExpenses)}
                          </p>
                        )}
                      </div>
                      {sh.status === 'closed' && sh.difference !== null && (
                        <div className="text-right">
                          <p className="font-bold text-stone-700">
                            Contado: {formatCOP(sh.countedCash || 0)} / Esperado: {formatCOP(sh.expectedCash)}
                          </p>
                          <p
                            className={`text-[11px] font-extrabold ${
                              sh.difference === 0
                                ? 'text-emerald-700'
                                : sh.difference > 0
                                  ? 'text-blue-700'
                                  : 'text-red-600'
                            }`}
                          >
                            {sh.difference === 0
                              ? 'Cuadre exacto'
                              : sh.difference > 0
                                ? `Sobrante +${formatCOP(sh.difference)}`
                                : `Faltante ${formatCOP(sh.difference)}`}
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 3: LIQUIDACIÓN DE REPARTIDORES */}
        {activeTab === 'drivers' && (
          <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
            <h2 className="text-sm font-extrabold text-stone-900">
              Liquidación de Repartidores (Dinero en Ruta)
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Cuando un repartidor entregue el efectivo recaudado en caja, márcalo como liquidado para sumarlo al efectivo real del cajón.
            </p>
            {!summary?.driverSettlements.length ? (
              <p className="mt-5 text-center text-xs text-stone-400">
                No hay entregas pendientes por liquidar con repartidores.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {summary.driverSettlements.map((d) => (
                  <div
                    key={d.driverName}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs"
                  >
                    <div>
                      <p className="text-sm font-extrabold text-stone-900">{d.driverName}</p>
                      <p className="text-stone-600">
                        {d.ordersCount} pedidos • Efectivo por entregar:{' '}
                        <b className="text-emerald-700">{formatCOP(d.cashAmount)}</b> • Transferencia:{' '}
                        <b>{formatCOP(d.transferAmount)}</b>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={settlingDriver === d.driverName}
                      onClick={() => settleDriver(d)}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {settlingDriver === d.driverName ? 'Liquidando...' : 'Recibir Efectivo y Liquidar'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: GASTOS / EGRESOS */}
        {activeTab === 'expenses' && (
          <div className="space-y-4">
            <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
              <h2 className="text-sm font-extrabold text-stone-900">Registrar Gasto / Salida de Caja</h2>
              <form onSubmit={handleAddExpense} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
                <select
                  value={expenseForm.category}
                  onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                  className="h-11 rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold"
                >
                  <option value="Insumos">Insumos / Compras</option>
                  <option value="Domicilios">Domicilios externos</option>
                  <option value="Servicios">Servicios / Hielo</option>
                  <option value="Vales">Vales / Personal</option>
                  <option value="General">Otro gasto</option>
                </select>
                <input
                  type="text"
                  required
                  value={expenseForm.description}
                  onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                  placeholder="Descripción (ej. Bolsa de hielo)"
                  className="h-11 rounded-xl border border-stone-200 px-3 text-xs sm:col-span-2"
                />
                <input
                  type="number"
                  required
                  min={1}
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                  placeholder="Monto COP"
                  className="h-11 rounded-xl border border-stone-200 px-3 text-xs font-bold"
                />
                <select
                  value={expenseForm.paymentSource}
                  onChange={(e) =>
                    setExpenseForm({ ...expenseForm, paymentSource: e.target.value as 'cash' | 'transfer' })
                  }
                  className="h-11 rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold"
                >
                  <option value="cash">Sale de Efectivo (Caja)</option>
                  <option value="transfer">Sale de Cuenta / Transferencia</option>
                </select>
                <button
                  type="submit"
                  disabled={expenseBusy}
                  className="inline-flex h-11 items-center justify-center gap-1 rounded-xl bg-stone-900 px-4 text-xs font-extrabold text-white sm:col-span-3"
                >
                  <Plus className="h-4 w-4" /> {expenseBusy ? 'Guardando...' : 'Registrar Gasto'}
                </button>
              </form>
            </section>

            {summary && summary.expenses.length > 0 && (
              <section className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
                <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-stone-500">
                  Gastos del turno / hoy ({formatCOP(summary.totalExpenses)})
                </h3>
                <div className="divide-y divide-stone-100">
                  {summary.expenses.map((ex) => (
                    <div key={ex.id} className="flex items-center justify-between py-2.5 text-xs">
                      <div>
                        <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-bold text-stone-700">
                          {ex.category}
                        </span>
                        <span className="ml-2 font-bold text-stone-900">{ex.description}</span>
                        <span className="ml-2 text-[10px] text-stone-400">
                          {ex.paymentSource === 'cash' ? 'Efectivo' : 'Transferencia'} • {ex.createdByName}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-red-600">-{formatCOP(ex.amount)}</span>
                        <button
                          type="button"
                          onClick={() => deleteExpense(ex.id)}
                          className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Modal Cobro */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={submitPayment}
            className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-stone-900">
                {payTarget.kind === 'table'
                  ? `Cobrar y Cerrar Mesa ${payTarget.tableNumber}`
                  : `Cobrar ${payTarget.order.orderNumber}`}
              </h3>
              <button type="button" onClick={() => setPayTarget(null)}>
                <X className="h-5 w-5 text-stone-400" />
              </button>
            </div>

            <div className="rounded-xl bg-stone-50 p-3 text-sm">
              <div className="flex justify-between">
                <span>Total a cobrar</span>
                <b className="text-lg">{formatCOP(targetTotal)} COP</b>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-stone-600">Método de pago</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              >
                <option value="Efectivo">Efectivo</option>
                <option value="Nequi / Daviplata">Nequi / Daviplata</option>
                <option value="Transferencia Bancolombia">Transferencia Bancolombia</option>
                <option value="Datáfono / Tarjeta">Datáfono / Tarjeta</option>
              </select>
            </div>

            {payTarget.kind === 'order' && (
              <div>
                <label className="mb-1 block text-xs font-bold text-stone-600">Propina (COP)</label>
                <input
                  type="number"
                  min={0}
                  value={extraTip}
                  onChange={(e) => setExtraTip(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold text-stone-600">Monto recibido (COP)</label>
              <input
                type="number"
                value={receivedAmount}
                onChange={(e) => setReceivedAmount(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-bold"
              />
              {changeAmount > 0 && (
                <p className="mt-1 text-xs font-extrabold text-emerald-700">
                  Devuelta / Cambio: {formatCOP(changeAmount)}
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
                Marcar pedido como Entregado al mismo tiempo
              </label>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-extrabold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {submitting
                ? 'Registrando...'
                : payTarget.kind === 'table'
                  ? 'Confirmar pago y liberar mesa'
                  : 'Confirmar pago'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
