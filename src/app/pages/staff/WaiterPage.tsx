import {
  Banknote,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  LogOut,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Utensils,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BackButton } from '../../components/BackButton';
import { ProductModal } from '../../components/ProductModal';
import { PushAutoPrompt } from '../../components/PushAutoPrompt';
import { apiFetch, logoutStaffSession } from '../../lib/api';
import { formatCOP, formatDateTime } from '../../lib/format';
import { playAddSound, playNewOrderAlert } from '../../lib/sounds';
import type { Category, ExtraOption, OrderDTO, Product, ProductVariant } from '../../types';

interface TableAlertRow {
  id: string;
  tableNumber: string;
  type: 'call_waiter' | 'request_bill';
  paymentNote: string;
  createdAt: string;
}

interface DraftItem {
  key: string;
  product: Product;
  variant: ProductVariant | null;
  extras: ExtraOption[];
  quantity: number;
  notes: string;
  unitPrice: number;
}

export function WaiterPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [alerts, setAlerts] = useState<TableAlertRow[]>([]);
  const [tenant, setTenant] = useState<{ slug: string; name: string; tableCount: number } | null>(
    null,
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [paused, setPaused] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const knownAlertIds = useRef<Set<string> | null>(null);

  // Modal de Mesa Integrado (sin salir al Hub ni abrir pestañas)
  const [activeTable, setActiveTable] = useState<string | null>(null);
  const [catFilter, setCatFilter] = useState('all');
  const [prodSearch, setProdSearch] = useState('');
  const [pickingProduct, setPickingProduct] = useState<Product | null>(null);
  const [draftCart, setDraftCart] = useState<DraftItem[]>([]);
  const [sendingOrder, setSendingOrder] = useState(false);
  const [closeMethod, setCloseMethod] = useState('Efectivo');
  const [closingTable, setClosingTable] = useState(false);

  const handleAuthError = useCallback(
    (err: unknown) => {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('No autenticado') ||
        msg.includes('Sesión expirada') ||
        msg.includes('401') ||
        msg.includes('403')
      ) {
        navigate('/login');
      } else {
        setErrorBanner(msg || 'Error de conexión');
      }
    },
    [navigate],
  );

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
        setErrorBanner(null);
        if (knownAlertIds.current !== null) {
          const hasNew = alertRes.alerts.some((a) => !knownAlertIds.current!.has(a.id));
          if (hasNew) playNewOrderAlert();
        }
        knownAlertIds.current = new Set(alertRes.alerts.map((a) => a.id));
        setOrders(ordRes.orders);
        setTenant(setRes.tenant);
        setAlerts(alertRes.alerts);
      })
      .catch(handleAuthError)
      .finally(() => setRefreshing(false));
  }, [handleAuthError]);

  useEffect(() => {
    apiFetch<{ categories: Category[]; products: Product[] }>('/api/admin/staff-catalog')
      .then((res) => {
        setCategories(res.categories);
        setProducts(res.products);
      })
      .catch(() => {});
  }, []);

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
    } catch {
      // ignore transient error; next poll refreshes state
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
    } catch {
      // ignore transient error; next poll refreshes state
    } finally {
      setBusyId(null);
    }
  }

  async function logout() {
    await logoutStaffSession();
    window.location.replace('/login');
  }

  function openTableModal(tableNum: string) {
    setActiveTable(tableNum);
    setDraftCart([]);
    setProdSearch('');
    setCatFilter('all');
  }

  function addToDraft(
    product: Product,
    variant: ProductVariant | null,
    extras: ExtraOption[],
    quantity: number,
    notes: string,
  ) {
    playAddSound();
    const base = variant ? variant.price : product.basePrice;
    const unitPrice = base + extras.reduce((acc, e) => acc + e.price, 0);
    const key = `${product.id}|${variant?.id ?? 'base'}|${extras
      .map((e) => e.id)
      .sort()
      .join(',')}|${notes.trim()}`;

    setDraftCart((prev) => {
      const idx = prev.findIndex((i) => i.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + quantity };
        return next;
      }
      return [...prev, { key, product, variant, extras, quantity, notes: notes.trim(), unitPrice }];
    });
  }

  async function sendTableOrder() {
    if (!activeTable || draftCart.length === 0 || !tenant) return;
    setSendingOrder(true);
    try {
      await apiFetch('/api/public/orders', {
        method: 'POST',
        body: JSON.stringify({
          tenantSlug: tenant.slug,
          customerName: `Mesa ${activeTable}`,
          customerPhone: '',
          deliveryType: 'table',
          tableNumber: activeTable,
          paymentMethod: 'Por definir en mesa',
          items: draftCart.map((i) => ({
            productId: i.product.id,
            variantId: i.variant?.id,
            extraIds: i.extras.map((ex) => ex.id),
            quantity: i.quantity,
            itemNotes: i.notes,
          })),
        }),
      });
      setDraftCart([]);
      load();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Error enviando pedido a cocina');
    } finally {
      setSendingOrder(false);
    }
  }

  async function handleCloseTable() {
    if (!activeTable) return;
    setClosingTable(true);
    try {
      await apiFetch(`/api/admin/tables/${encodeURIComponent(activeTable)}/close`, {
        method: 'POST',
        body: JSON.stringify({ paymentMethod: closeMethod }),
      });
      setActiveTable(null);
      setDraftCart([]);
      load();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Error cerrando mesa');
    } finally {
      setClosingTable(false);
    }
  }

  // Pedidos abiertos en mesa (no cancelados y no pagados aún)
  const openTableOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.deliveryType === 'table' &&
          o.status !== 'cancelado' &&
          o.paymentStatus !== 'paid',
      ),
    [orders],
  );

  // Pedidos todavía pendientes de entregar en cocina/mesa
  const kitchenPendingOrders = useMemo(
    () =>
      openTableOrders.filter((o) => ['recibido', 'en_preparacion', 'en_camino'].includes(o.status)),
    [openTableOrders],
  );

  const tableCount = tenant?.tableCount || 10;

  const summary = useMemo(() => {
    let busyTables = 0;
    let readyTables = 0;
    let alertTables = 0;
    for (let i = 1; i <= tableCount; i++) {
      const num = String(i);
      const tAlerts = alerts.filter((a) => a.tableNumber === num);
      const tOrders = openTableOrders.filter((o) => o.tableNumber === num);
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
  }, [tableCount, alerts, openTableOrders]);

  const activeTableOrders = useMemo(
    () => (activeTable ? openTableOrders.filter((o) => o.tableNumber === activeTable) : []),
    [activeTable, openTableOrders],
  );
  const activeTableTotal = useMemo(
    () => activeTableOrders.reduce((acc, o) => acc + o.total, 0),
    [activeTableOrders],
  );
  const draftTotal = useMemo(
    () => draftCart.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0),
    [draftCart],
  );

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== 'all' && p.categoryId !== catFilter) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, catFilter, prodSearch]);

  return (
    <div className="min-h-screen bg-stone-50 p-4 pb-20">
      <header className="mx-auto mb-5 flex max-w-5xl flex-wrap items-center justify-between gap-3 rounded-3xl bg-white px-5 py-4 shadow-xs ring-1 ring-stone-200/80">
        <div className="flex items-center gap-3.5">
          <BackButton fallbackTo="/admin/resumen" />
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
              Toma pedidos directo en mesa, suma rondas y cierra cuenta al finalizar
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

        {errorBanner && (
          <div className="rounded-2xl bg-red-50 p-3 text-xs font-bold text-red-700 ring-1 ring-red-200">
            {errorBanner}
          </div>
        )}

        {/* Alertas Activas de Mesa */}
        {alerts.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-red-700">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-white">
                <BellRing className="h-3.5 w-3.5 animate-bounce" />
              </span>
              Alertas Activas de Mesa ({alerts.length})
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {alerts.map((al) => (
                <div
                  key={al.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border-2 border-red-400 bg-red-50/90 p-4 shadow-sm"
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
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => openTableModal(al.tableNumber)}
                      className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-stone-800 ring-1 ring-stone-200"
                    >
                      Ver mesa
                    </button>
                    <button
                      type="button"
                      disabled={busyId === al.id}
                      onClick={() => attendAlert(al.id)}
                      className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-extrabold text-white"
                    >
                      {busyId === al.id ? '...' : 'Atender ✓'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Mapa de Mesas */}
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
                <span className="h-2 w-2 rounded-full bg-amber-500" /> Ocupada ({summary.busy})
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
              const mesaOrders = openTableOrders.filter((o) => o.tableNumber === num);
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
                cardStyle = 'bg-red-50 text-red-950 ring-2 ring-red-400 shadow-sm hover:shadow-md';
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
                    <ChefHat className="h-3 w-3" /> Ocupada ({mesaOrders.length})
                  </span>
                );
              }

              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => openTableModal(num)}
                  className={`flex flex-col items-center justify-between gap-2 rounded-2xl p-4 text-center ring-1 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.97] ${cardStyle}`}
                >
                  <span className="text-lg font-black tracking-tight">Mesa {num}</span>
                  {statusPill}
                  {hasActive && (
                    <span className="text-xs font-extrabold opacity-85">
                      {formatCOP(tableTotal)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Pedidos por Entregar en Mesa */}
        <section className="space-y-3">
          <h2 className="text-sm font-extrabold text-stone-900">
            Pedidos en Cocina / Por Entregar ({kitchenPendingOrders.length})
          </h2>
          {kitchenPendingOrders.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center text-sm text-stone-400 ring-1 ring-stone-200/70">
              No hay pedidos pendientes de entrega en cocina.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {kitchenPendingOrders.map((o) => {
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
                        <button
                          type="button"
                          onClick={() => openTableModal(o.tableNumber || '1')}
                          className="inline-flex items-center gap-1 rounded-xl bg-stone-100 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-200"
                        >
                          <Plus className="h-3.5 w-3.5" /> Agregar más
                        </button>
                        <button
                          type="button"
                          disabled={busyId === o.id}
                          onClick={() => markDelivered(o.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {busyId === o.id ? '...' : 'Servido ✓'}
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

      {/* PANEL INTEGRADO DE MESA (TOMAR PEDIDO + SUMAR RONDAS + CERRAR MESA) */}
      {activeTable && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-2xl flex-col bg-stone-50 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 bg-white px-5 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-stone-900">
                  🍽️ Mesa {activeTable}
                </h2>
                <p className="text-xs text-stone-500">
                  {activeTableOrders.length > 0
                    ? `Cuenta acumulada: ${formatCOP(activeTableTotal)} COP (${activeTableOrders.length} ronda(s))`
                    : 'Mesa libre — Toma el primer pedido'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTable(null)}
                className="rounded-full p-1.5 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {/* Cuenta acumulada de la mesa */}
              {activeTableOrders.length > 0 && (
                <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-amber-200">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold uppercase tracking-wide text-amber-800">
                      Consumo actual de Mesa {activeTable}
                    </h3>
                    <span className="text-base font-black text-stone-900">
                      {formatCOP(activeTableTotal)} COP
                    </span>
                  </div>
                  <div className="mt-2.5 space-y-2">
                    {activeTableOrders.map((ord) => (
                      <div key={ord.id} className="rounded-xl bg-stone-50 p-2.5 text-xs">
                        <div className="flex justify-between font-bold text-stone-800">
                          <span>{ord.orderNumber}</span>
                          <span>{formatCOP(ord.total)}</span>
                        </div>
                        {ord.items.map((it) => (
                          <p key={it.id} className="text-stone-600">
                            • {it.quantity}x {it.productName}
                            {it.variantName ? ` (${it.variantName})` : ''}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>

                  {/* Cerrar Mesa y Cobrar */}
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
                    <select
                      value={closeMethod}
                      onChange={(e) => setCloseMethod(e.target.value)}
                      className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold"
                    >
                      <option value="Efectivo">Efectivo</option>
                      <option value="Nequi / Daviplata">Nequi / Daviplata</option>
                      <option value="Transferencia">Transferencia</option>
                      <option value="Tarjeta / Datáfono">Tarjeta / Datáfono</option>
                    </select>
                    <button
                      type="button"
                      disabled={closingTable}
                      onClick={handleCloseTable}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Banknote className="h-4 w-4" />
                      {closingTable
                        ? 'Cerrando mesa...'
                        : `Cerrar Mesa y Cobrar (${formatCOP(activeTableTotal)})`}
                    </button>
                  </div>
                </div>
              )}

              {/* Nueva ronda / Agregar productos */}
              <div className="space-y-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-200">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-stone-500">
                  Agregar productos a Mesa {activeTable}
                </h3>

                <div className="relative">
                  <Search className="absolute top-2.5 left-3 h-4 w-4 text-stone-400" />
                  <input
                    type="search"
                    value={prodSearch}
                    onChange={(e) => setProdSearch(e.target.value)}
                    placeholder="Buscar plato o bebida..."
                    className="w-full rounded-xl border border-stone-200 bg-stone-50 py-2 pr-3 pl-9 text-xs focus:border-orange-500 focus:outline-none"
                  />
                </div>

                <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setCatFilter('all')}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                      catFilter === 'all'
                        ? 'bg-stone-900 text-white'
                        : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    Todos
                  </button>
                  {categories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCatFilter(c.id)}
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                        catFilter === c.id
                          ? 'bg-stone-900 text-white'
                          : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {c.icon ? `${c.icon} ` : ''}
                      {c.name}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {filteredProducts.map((p) => {
                    const price =
                      p.variants.length > 0
                        ? Math.min(...p.variants.map((v) => v.price))
                        : p.basePrice;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPickingProduct(p)}
                        className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 p-2.5 text-left transition hover:border-orange-400 hover:bg-orange-50/40 active:scale-[0.98]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-stone-900">{p.name}</p>
                          <p className="text-xs font-extrabold text-orange-600">
                            {formatCOP(price)}
                          </p>
                        </div>
                        <span className="rounded-lg bg-orange-100 px-2 py-1 text-[11px] font-bold text-orange-700">
                          +
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Carrito de la nueva ronda */}
            {draftCart.length > 0 && (
              <div className="space-y-2.5 border-t border-stone-200 bg-white p-4">
                <div className="max-h-32 space-y-1.5 overflow-y-auto">
                  {draftCart.map((item) => (
                    <div key={item.key} className="flex items-center justify-between text-xs">
                      <span className="truncate font-semibold text-stone-800">
                        {item.quantity}x {item.product.name}
                        {item.variant ? ` (${item.variant.name})` : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-bold">{formatCOP(item.unitPrice * item.quantity)}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftCart((prev) =>
                              prev
                                .map((d) =>
                                  d.key === item.key ? { ...d, quantity: d.quantity - 1 } : d,
                                )
                                .filter((d) => d.quantity > 0),
                            )
                          }
                          className="rounded bg-stone-100 p-1 text-stone-600"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={sendingOrder}
                  onClick={sendTableOrder}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 py-3.5 text-sm font-extrabold text-white shadow-md hover:bg-orange-700 disabled:opacity-50"
                >
                  <ShoppingBag className="h-4 w-4" />
                  {sendingOrder
                    ? 'Enviando a cocina...'
                    : `Enviar ronda a Cocina • ${formatCOP(draftTotal)}`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {pickingProduct && (
        <ProductModal
          product={pickingProduct}
          themeColor="#ea580c"
          onClose={() => setPickingProduct(null)}
          onAdd={addToDraft}
        />
      )}
    </div>
  );
}
