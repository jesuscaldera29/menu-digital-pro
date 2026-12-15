import { Check, Copy, ExternalLink, Printer, QrCode, ShoppingBag, Sparkles, TrendingUp } from 'lucide-react';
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
  const [copied, setCopied] = useState(false);
  const [qrTable, setQrTable] = useState<string>('');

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
        subtitle="Calculando ventas, pedidos y QRs"
      />
    );
  }

  const publicUrl = data.tenant?.customDomain
    ? `https://${data.tenant.customDomain}`
    : `${window.location.origin}/${data.tenant?.slug || 'demo'}`;

  const qrTargetUrl = qrTable ? `${publicUrl}?mesa=${encodeURIComponent(qrTable)}` : publicUrl;

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(
    qrTargetUrl,
  )}`;

  function copyLink() {
    navigator.clipboard.writeText(publicUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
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

      {/* Enlace público + Código QR */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100 md:col-span-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-stone-900">
              <TrendingUp className="h-4 w-4 text-orange-600" /> Comparte tu Menú Digital
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Pega este enlace en tu biografía de Instagram, estados de WhatsApp o redes sociales.
            </p>
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-stone-50 p-2.5 ring-1 ring-stone-200">
              <input
                type="text"
                readOnly
                value={publicUrl}
                className="flex-1 bg-transparent text-xs font-semibold text-stone-700 focus:outline-none"
              />
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-bold text-white"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
              <a
                href={publicUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-orange-50 p-1.5 text-orange-600 hover:bg-orange-100"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div className="mt-5">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-500">
              <ShoppingBag className="h-3.5 w-3.5" /> Últimos pedidos
            </h3>
            {data.recentOrders.length === 0 ? (
              <p className="mt-2 text-xs text-stone-400">Aún no han entrado pedidos.</p>
            ) : (
              <div className="mt-2 divide-y divide-stone-100">
                {data.recentOrders.map((o) => (
                  <div key={o.id} className="flex items-center justify-between py-2 text-xs">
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

        <div className="flex flex-col items-center justify-center rounded-2xl bg-white p-5 text-center shadow-xs ring-1 ring-stone-100">
          <p className="flex items-center gap-1.5 text-sm font-extrabold text-stone-900">
            <QrCode className="h-4 w-4 text-orange-600" />{' '}
            {qrTable ? `QR Mesa ${qrTable}` : 'Código QR del Menú'}
          </p>
          <select
            value={qrTable}
            onChange={(e) => setQrTable(e.target.value)}
            className="mt-2 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold"
          >
            <option value="">QR General (Sin mesa)</option>
            {Array.from({ length: Math.max(1, data.tenant?.tableCount || 10) }, (_, i) => i + 1).map((n) => (
              <option key={n} value={String(n)}>
                Mesa {n}
              </option>
            ))}
          </select>
          <img
            src={qrImageUrl}
            alt="QR del Menú"
            className="mt-3 h-40 w-40 rounded-xl border border-stone-200 p-1.5"
          />
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <a
              href={qrImageUrl}
              download={`qr-${data.tenant?.slug || 'menu'}${qrTable ? `-mesa-${qrTable}` : ''}.png`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-stone-100 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-200"
            >
              <Printer className="h-3.5 w-3.5" /> Descargar QR
            </a>
            <Link
              to="/admin/qr"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-orange-700"
            >
              <Sparkles className="h-3.5 w-3.5" /> Diseñar tarjeta QR
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
