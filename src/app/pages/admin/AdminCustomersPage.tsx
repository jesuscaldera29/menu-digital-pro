import {
  Crown,
  Download,
  MessageCircle,
  Search,
  Sparkles,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatCOP, formatDateTime } from '../../lib/format';

type CustomerSegment = 'vip' | 'frequent' | 'new' | 'inactive';

interface CustomerRow {
  phone: string;
  name: string;
  ordersCount: number;
  totalSpent: number;
  avgTicket: number;
  lastOrderAt: string;
  lastAddress: string;
  daysSinceLastOrder: number;
  preferredChannel: string;
  segment: CustomerSegment;
}

interface TableStatRow {
  tableNumber: string;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: string;
}

interface CustomersResponse {
  customers: CustomerRow[];
  tableStats: TableStatRow[];
  summary: {
    totalCustomers: number;
    vipCount: number;
    frequentCount: number;
    newCount: number;
    inactiveCount: number;
  };
}

const SEGMENT_BADGE: Record<CustomerSegment, { label: string; cls: string }> = {
  vip: { label: '👑 VIP', cls: 'bg-amber-100 text-amber-800' },
  frequent: { label: '🔁 Frecuente', cls: 'bg-emerald-100 text-emerald-800' },
  new: { label: '🆕 Nuevo', cls: 'bg-blue-100 text-blue-800' },
  inactive: { label: '💤 Por recuperar', cls: 'bg-rose-100 text-rose-700' },
};

const CHANNEL_LABEL: Record<string, string> = {
  delivery: '🛵 Domicilio',
  pickup: '🏪 Recoge',
  table: '🍽️ Mesa',
};

export function AdminCustomersPage() {
  const [data, setData] = useState<CustomersResponse>({
    customers: [],
    tableStats: [],
    summary: { totalCustomers: 0, vipCount: 0, frequentCount: 0, newCount: 0, inactiveCount: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [viewTab, setViewTab] = useState<'customers' | 'tables'>('customers');
  const [segmentFilter, setSegmentFilter] = useState<'all' | CustomerSegment>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'spent' | 'orders' | 'recent'>('spent');

  useEffect(() => {
    apiFetch<CustomersResponse>('/api/admin/customers')
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = data.customers.filter((c) => {
      if (segmentFilter !== 'all' && c.segment !== segmentFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.phone.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'orders') return b.ordersCount - a.ordersCount;
      if (sortBy === 'recent') return b.lastOrderAt.localeCompare(a.lastOrderAt);
      return b.totalSpent - a.totalSpent;
    });
  }, [data.customers, segmentFilter, searchQuery, sortBy]);

  function exportCsv() {
    const header = 'Nombre,Telefono,Segmento,Pedidos,Total_COP,Ticket_Promedio,Canal_Favorito,Ultima_Compra,Direccion\n';
    const rows = filteredCustomers
      .map((c) =>
        [
          c.name,
          c.phone,
          SEGMENT_BADGE[c.segment].label,
          String(c.ordersCount),
          String(c.totalSpent),
          String(c.avgTicket),
          c.preferredChannel,
          c.lastOrderAt,
          c.lastAddress || '',
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(','),
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clientes-crm.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  function buildWhatsAppLink(c: CustomerRow): string {
    const cleanPhone = c.phone.replace(/[^\d]/g, '');
    const wa = cleanPhone.startsWith('57') ? cleanPhone : `57${cleanPhone}`;
    const msg =
      c.segment === 'inactive'
        ? `¡Hola ${c.name}! 👋 Hace días no nos visitas, hoy tenemos promos especiales para que disfrutes tu plato favorito. 😋🔥`
        : c.segment === 'vip'
          ? `¡Hola ${c.name}! 👑 Gracias por ser uno de nuestros clientes VIP. ¡Hoy tenemos algo especial si te provoca pedir! 🔥`
          : `¡Hola ${c.name}! 😊 ¿Cómo estás? Te compartimos nuestro menú de hoy por si tienes antojo. 🍔📲`;
    return `https://wa.me/${wa}?text=${encodeURIComponent(msg)}`;
  }

  if (loading) {
    return <div className="p-8 text-center text-sm text-stone-500">Cargando clientes...</div>;
  }

  return (
    <div className="space-y-4 pb-8">
      {/* Encabezado + Exportar CSV */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold text-stone-900">
            <Users className="h-5 w-5 text-orange-600" /> Clientes & CRM ({data.summary.totalCustomers})
          </h1>
          <p className="text-xs text-stone-500">
            Clientes clasificados automáticamente y consumo separado por mesas
          </p>
        </div>

        {data.customers.length > 0 && (
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50"
          >
            <Download className="h-3.5 w-3.5" /> Exportar CSV
          </button>
        )}
      </div>

      {/* Pestañas: Clientes Reales vs Consumo en Mesas */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setViewTab('customers')}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
            viewTab === 'customers'
              ? 'bg-orange-600 text-white shadow-xs'
              : 'bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50'
          }`}
        >
          <Crown className="h-3.5 w-3.5" /> Clientes con WhatsApp ({data.summary.totalCustomers})
        </button>
        <button
          type="button"
          onClick={() => setViewTab('tables')}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
            viewTab === 'tables'
              ? 'bg-orange-600 text-white shadow-xs'
              : 'bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50'
          }`}
        >
          <UtensilsCrossed className="h-3.5 w-3.5" /> Consumo por Mesas ({data.tableStats.length})
        </button>
      </div>

      {viewTab === 'customers' ? (
        <>
          {/* Buscador + Orden + Segmentos */}
          <div className="space-y-2.5 rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-stone-100">
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por nombre o WhatsApp..."
                  className="h-[40px] w-full rounded-xl border border-stone-200 bg-stone-50 pr-3 pl-9 text-xs font-semibold focus:border-orange-500 focus:bg-white focus:outline-none"
                />
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="h-[40px] rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold"
              >
                <option value="spent">Mayor consumo</option>
                <option value="orders">Más pedidos</option>
                <option value="recent">Más recientes</option>
              </select>
            </div>

            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {[
                { id: 'all', label: `Todos (${data.summary.totalCustomers})` },
                { id: 'vip', label: `👑 VIP (${data.summary.vipCount})` },
                { id: 'frequent', label: `🔁 Frecuentes (${data.summary.frequentCount})` },
                { id: 'new', label: `🆕 Nuevos (${data.summary.newCount})` },
                { id: 'inactive', label: `💤 Por recuperar (${data.summary.inactiveCount})` },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSegmentFilter(s.id as typeof segmentFilter)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    segmentFilter === s.id
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {filteredCustomers.length === 0 ? (
            <div className="rounded-2xl bg-white p-10 text-center text-sm text-stone-500 ring-1 ring-stone-100">
              {data.customers.length === 0
                ? 'Cuando lleguen pedidos con número de WhatsApp, tus clientes aparecerán clasificados aquí.'
                : 'No hay clientes en este segmento o búsqueda.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filteredCustomers.map((c) => {
                const seg = SEGMENT_BADGE[c.segment];
                return (
                  <div
                    key={c.phone}
                    className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold text-stone-900">{c.name}</p>
                          <p className="text-xs font-medium text-stone-500">{c.phone}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${seg.cls}`}>
                          {seg.label}
                        </span>
                      </div>

                      {c.lastAddress && (
                        <p className="mt-1.5 truncate text-[11px] text-stone-500">📍 {c.lastAddress}</p>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-lg bg-stone-100 px-2 py-1 font-bold text-stone-700">
                          {c.ordersCount} pedidos
                        </span>
                        <span className="rounded-lg bg-emerald-50 px-2 py-1 font-extrabold text-emerald-700">
                          Total: {formatCOP(c.totalSpent)}
                        </span>
                        <span className="rounded-lg bg-stone-50 px-2 py-1 text-[11px] font-semibold text-stone-500">
                          Prom: {formatCOP(c.avgTicket)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-stone-100 pt-2.5">
                      <div className="text-[10px] text-stone-400">
                        <span>{CHANNEL_LABEL[c.preferredChannel] || '🛍️ Web'}</span>
                        <span className="ml-1.5">• Último: {formatDateTime(c.lastOrderAt)}</span>
                      </div>
                      <a
                        href={buildWhatsAppLink(c)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> Chat
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : data.tableStats.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center text-sm text-stone-500 ring-1 ring-stone-100">
          Aún no hay pedidos registrados por QR en mesas.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {data.tableStats.map((t) => (
            <div
              key={t.tableNumber}
              className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-stone-900">
                  <Sparkles className="h-4 w-4 text-orange-600" />
                  {t.tableNumber.toLowerCase().includes('mesa') ? t.tableNumber : `Mesa ${t.tableNumber}`}
                </span>
                <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700">
                  {t.ordersCount} pedidos
                </span>
              </div>
              <p className="mt-2 text-lg font-black text-emerald-700">{formatCOP(t.totalSpent)}</p>
              <p className="mt-1 text-[10px] text-stone-400">
                Último consumo: {formatDateTime(t.lastOrderAt)}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
