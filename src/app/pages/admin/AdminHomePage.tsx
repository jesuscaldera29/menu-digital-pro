import { ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EpicLoader } from '../../components/EpicLoader';
import { apiFetch } from '../../lib/api';
import { formatCOP, formatDateTime } from '../../lib/format';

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
    pendingCount: number;
    avgTicket: number;
    totalOrders: number;
    totalRevenue: number;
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
        subtitle="Calculando ventas y pedidos"
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <p className="text-xs font-medium text-stone-500">Ventas hoy</p>
          <p className="mt-1 text-xl font-extrabold text-emerald-600">
            {formatCOP(data.stats.salesToday)}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-400">{data.stats.ordersToday} pedidos hoy</p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <p className="text-xs font-medium text-stone-500">Pendientes ahora</p>
          <p className="mt-1 text-2xl font-extrabold text-orange-600">
            {data.stats.pendingCount}
          </p>
          <Link to="/admin/pedidos" className="mt-0.5 block text-[11px] font-bold text-orange-600">
            Ir a pedidos →
          </Link>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <p className="text-xs font-medium text-stone-500">Ticket promedio</p>
          <p className="mt-1 text-xl font-extrabold text-stone-900">
            {formatCOP(data.stats.avgTicket)}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-400">Por pedido</p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
          <p className="text-xs font-medium text-stone-500">Acumulado total</p>
          <p className="mt-1 text-xl font-extrabold text-stone-900">
            {formatCOP(data.stats.totalRevenue)}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-400">{data.stats.totalOrders} pedidos</p>
        </div>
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
