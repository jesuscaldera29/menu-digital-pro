import {
  Award,
  BarChart3,
  BellRing,
  CreditCard,
  ShoppingBag,
  Store,
  TrendingDown,
  TrendingUp,
  Truck,
  UtensilsCrossed,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EpicLoader } from '../../components/EpicLoader';
import { apiFetch } from '../../lib/api';
import { formatCOP, formatDateTime } from '../../lib/format';

interface ChannelBucket {
  count: number;
  revenue: number;
}

interface StatsResponse {
  tenant: {
    id: string;
    slug: string;
    name: string;
    customDomain: string | null;
    tableCount?: number;
  } | null;
  stats: {
    ordersToday: number;
    salesToday: number;
    salesYesterday: number;
    salesDeltaPercent: number | null;
    pendingCount: number;
    pendingAlertsCount: number;
    avgTicket: number;
    totalOrders: number;
    totalRevenue: number;
    channelsToday: {
      table: ChannelBucket;
      delivery: ChannelBucket;
      pickup: ChannelBucket;
    };
    channelsTotal: {
      table: ChannelBucket;
      delivery: ChannelBucket;
      pickup: ChannelBucket;
    };
    paymentsToday: {
      cash: number;
      transfer: number;
      pending: number;
    };
    last7Days: Array<{
      date: string;
      label: string;
      orders: number;
      revenue: number;
    }>;
    topProducts: Array<{
      name: string;
      quantity: number;
      revenue: number;
    }>;
  };
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    total: number;
    status: string;
    createdAt: string;
  }>;
}

export function AdminHomePage() {
  const [data, setData] = useState<StatsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [channelScope, setChannelScope] = useState<'today' | 'total'>('today');

  useEffect(() => {
    apiFetch<StatsResponse>('/api/admin/stats')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'No pudimos cargar el resumen'));
  }, []);

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
        <p className="text-sm font-bold text-rose-700">{error}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <EpicLoader
        variant="panel"
        title="Cargando resumen del negocio..."
        subtitle="Calculando ventas, canales y top platos"
      />
    );
  }

  const { stats } = data;
  const channels = channelScope === 'today' ? stats.channelsToday : stats.channelsTotal;
  const maxDayRev = Math.max(1, ...stats.last7Days.map((d) => d.revenue));

  return (
    <div className="space-y-5 pb-8">
      {/* Alerta rápida de mesas llamando al mesero */}
      {stats.pendingAlertsCount > 0 && (
        <Link
          to="/mesero"
          className="flex items-center justify-between rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-extrabold text-amber-900 shadow-xs transition hover:bg-amber-100"
        >
          <span className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-amber-600" />
            Tienes {stats.pendingAlertsCount}{' '}
            {stats.pendingAlertsCount === 1 ? 'mesa solicitando atención' : 'mesas solicitando atención'}
          </span>
          <span className="text-orange-700">Ir a Mesas →</span>
        </Link>
      )}

      {/* KPIs principales */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <p className="text-xs font-medium text-stone-500">Ventas hoy</p>
          <p className="mt-1 text-xl font-extrabold text-emerald-600">
            {formatCOP(stats.salesToday)}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-stone-400">{stats.ordersToday} pedidos hoy</span>
            {stats.salesDeltaPercent !== null && (
              <span
                className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                  stats.salesDeltaPercent >= 0
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {stats.salesDeltaPercent >= 0 ? (
                  <TrendingUp className="h-2.5 w-2.5" />
                ) : (
                  <TrendingDown className="h-2.5 w-2.5" />
                )}
                {stats.salesDeltaPercent >= 0 ? `+${stats.salesDeltaPercent}%` : `${stats.salesDeltaPercent}%`} vs ayer
              </span>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <p className="text-xs font-medium text-stone-500">Pendientes ahora</p>
          <p className="mt-1 text-2xl font-extrabold text-orange-600">{stats.pendingCount}</p>
          <Link to="/admin/pedidos" className="mt-0.5 block text-[11px] font-bold text-orange-600">
            Ir a pedidos →
          </Link>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <p className="text-xs font-medium text-stone-500">Ticket promedio</p>
          <p className="mt-1 text-xl font-extrabold text-stone-900">
            {formatCOP(stats.avgTicket)}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-400">Por pedido</p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <p className="text-xs font-medium text-stone-500">Acumulado total</p>
          <p className="mt-1 text-xl font-extrabold text-stone-900">
            {formatCOP(stats.totalRevenue)}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-400">{stats.totalOrders} pedidos</p>
        </div>
      </div>

      {/* Canales de Venta + Métodos de Pago Hoy */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wide text-stone-500">
              Ventas por Canal
            </h2>
            <div className="flex rounded-lg bg-stone-100 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setChannelScope('today')}
                className={`rounded-md px-2.5 py-1 ${
                  channelScope === 'today' ? 'bg-white text-orange-600 shadow-xs' : 'text-stone-600'
                }`}
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => setChannelScope('total')}
                className={`rounded-md px-2.5 py-1 ${
                  channelScope === 'total' ? 'bg-white text-orange-600 shadow-xs' : 'text-stone-600'
                }`}
              >
                Total
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl bg-stone-50 p-3">
              <UtensilsCrossed className="mx-auto h-4 w-4 text-orange-600" />
              <p className="mt-1 text-[11px] font-bold text-stone-500">Mesas QR</p>
              <p className="mt-0.5 text-sm font-extrabold text-stone-900">
                {formatCOP(channels.table.revenue)}
              </p>
              <p className="text-[10px] text-stone-400">{channels.table.count} ped.</p>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <Truck className="mx-auto h-4 w-4 text-blue-600" />
              <p className="mt-1 text-[11px] font-bold text-stone-500">Domicilio</p>
              <p className="mt-0.5 text-sm font-extrabold text-stone-900">
                {formatCOP(channels.delivery.revenue)}
              </p>
              <p className="text-[10px] text-stone-400">{channels.delivery.count} ped.</p>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <Store className="mx-auto h-4 w-4 text-emerald-600" />
              <p className="mt-1 text-[11px] font-bold text-stone-500">Recoger</p>
              <p className="mt-0.5 text-sm font-extrabold text-stone-900">
                {formatCOP(channels.pickup.revenue)}
              </p>
              <p className="text-[10px] text-stone-400">{channels.pickup.count} ped.</p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-500">
              <CreditCard className="h-3.5 w-3.5 text-orange-600" /> Cobros de Hoy
            </h2>
            <Link to="/caja" className="text-xs font-bold text-orange-600 hover:underline">
              Ir a Caja →
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl bg-emerald-50/80 p-3">
              <p className="text-[11px] font-bold text-emerald-800">Efectivo</p>
              <p className="mt-1 text-sm font-extrabold text-emerald-700">
                {formatCOP(stats.paymentsToday.cash)}
              </p>
            </div>
            <div className="rounded-xl bg-blue-50/80 p-3">
              <p className="text-[11px] font-bold text-blue-800">Transferencia</p>
              <p className="mt-1 text-sm font-extrabold text-blue-700">
                {formatCOP(stats.paymentsToday.transfer)}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50/80 p-3">
              <p className="text-[11px] font-bold text-amber-800">Por cobrar</p>
              <p className="mt-1 text-sm font-extrabold text-amber-700">
                {formatCOP(stats.paymentsToday.pending)}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Gráfica 7 días + Top 5 Platos */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
          <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-500">
            <BarChart3 className="h-3.5 w-3.5 text-orange-600" /> Ventas últimos 7 días
          </h2>
          <div className="mt-4 flex h-36 items-end justify-between gap-2">
            {stats.last7Days.map((day) => {
              const pct = day.revenue > 0 ? Math.max(10, Math.round((day.revenue / maxDayRev) * 100)) : 4;
              const isToday = day.label === 'Hoy';
              return (
                <div key={day.date} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="text-[9px] font-bold text-stone-500">
                    {day.orders > 0 ? `${day.orders}` : ''}
                  </span>
                  <div className="flex h-24 w-full items-end justify-center">
                    <div
                      title={`${day.date}: ${formatCOP(day.revenue)} (${day.orders} pedidos)`}
                      style={{ height: `${pct}%` }}
                      className={`w-full max-w-[28px] rounded-t-lg transition-all ${
                        isToday ? 'bg-orange-600' : day.revenue > 0 ? 'bg-stone-800' : 'bg-stone-200'
                      }`}
                    />
                  </div>
                  <span
                    className={`text-[10px] font-bold capitalize ${
                      isToday ? 'text-orange-600' : 'text-stone-500'
                    }`}
                  >
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
          <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-500">
            <Award className="h-3.5 w-3.5 text-orange-600" /> Top 5 Platos Más Vendidos
          </h2>
          {stats.topProducts.length === 0 ? (
            <p className="mt-4 text-xs text-stone-400">
              Cuando entren pedidos aparecerán aquí tus platos estrella.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {stats.topProducts.map((tp, idx) => (
                <div
                  key={tp.name}
                  className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-100 text-[10px] font-black text-orange-700">
                      {idx + 1}
                    </span>
                    <span className="truncate font-bold text-stone-900">{tp.name}</span>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="font-extrabold text-stone-900">{tp.quantity}x</span>
                    <span className="ml-2 text-[11px] font-semibold text-emerald-700">
                      {formatCOP(tp.revenue)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Últimos pedidos */}
      <div className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-500">
            <ShoppingBag className="h-3.5 w-3.5 text-orange-600" /> Últimos pedidos
          </h3>
          <Link to="/admin/pedidos" className="text-xs font-bold text-orange-600 hover:underline">
            Ver todos →
          </Link>
        </div>
        {data.recentOrders.length === 0 ? (
          <p className="mt-3 text-xs text-stone-400">Aún no han entrado pedidos.</p>
        ) : (
          <div className="mt-3 divide-y divide-stone-100">
            {data.recentOrders.map((o) => (
              <div key={o.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <span className="font-bold text-stone-900">{o.orderNumber}</span>
                  <span className="ml-2 text-stone-600">{o.customerName}</span>
                </div>
                <div className="text-right">
                  <span className="font-bold text-stone-900">{formatCOP(o.total)}</span>
                  <span className="ml-2 text-[10px] text-stone-400">
                    {formatDateTime(o.createdAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
