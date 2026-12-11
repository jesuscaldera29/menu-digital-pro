import { MessageCircle, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatCOP, formatDateTime } from '../../lib/format';

interface CustomerRow {
  phone: string;
  name: string;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: string;
  lastAddress: string;
}

export function AdminCustomersPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ customers: CustomerRow[] }>('/api/admin/customers')
      .then((res) => setCustomers(res.customers))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-sm text-stone-500">Cargando clientes...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-lg font-extrabold text-stone-900">
          <Users className="h-5 w-5 text-orange-600" /> Directorio de Clientes ({customers.length})
        </h1>
      </div>

      {customers.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center text-sm text-stone-500 ring-1 ring-stone-100">
          Cuando lleguen pedidos, tus clientes aparecerán aquí automáticamente.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {customers.map((c) => {
            const cleanPhone = c.phone.replace(/[^\d]/g, '');
            const wa = cleanPhone.startsWith('57') ? cleanPhone : `57${cleanPhone}`;
            return (
              <div
                key={c.phone}
                className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold text-stone-900">{c.name}</p>
                  <p className="text-xs text-stone-500">{c.phone}</p>
                  {c.lastAddress && (
                    <p className="mt-0.5 truncate text-[11px] text-stone-400">📍 {c.lastAddress}</p>
                  )}
                  <p className="mt-1.5 text-xs font-semibold text-stone-700">
                    {c.ordersCount} pedidos • Total:{' '}
                    <span className="text-emerald-700">{formatCOP(c.totalSpent)}</span>
                  </p>
                  <p className="text-[10px] text-stone-400">
                    Último: {formatDateTime(c.lastOrderAt)}
                  </p>
                </div>

                <a
                  href={`https://wa.me/${wa}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Chat
                </a>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
