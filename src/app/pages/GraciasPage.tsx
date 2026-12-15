import { CheckCircle2, ArrowRight, MessageCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { formatCOP } from '../lib/format';
import { initAdPixels, trackPixelEvent } from '../lib/pixels';

interface PlatformInfo {
  appName: string;
  logoUrl: string | null;
  salesWhatsapp: string;
  metaPixelId: string;
  tiktokPixelId: string;
  monthlyPriceCop: number;
}

export function GraciasPage() {
  const [platform, setPlatform] = useState<PlatformInfo>({
    appName: 'Menú Digital Pro',
    logoUrl: null,
    salesWhatsapp: '573000000000',
    metaPixelId: '',
    tiktokPixelId: '',
    monthlyPriceCop: 99000,
  });

  useEffect(() => {
    apiFetch<PlatformInfo>('/api/public/platform')
      .then((res) => {
        setPlatform(res);
        initAdPixels(res.metaPixelId, res.tiktokPixelId);
        trackPixelEvent('Purchase', {
          value: res.monthlyPriceCop || 99000,
          currency: 'COP',
          content_name: `${res.appName} — Suscripción Mensual`,
        });
      })
      .catch(() => {});
  }, []);

  const cleanWa = (platform.salesWhatsapp || '573000000000').replace(/[^\d]/g, '');
  const waPhone = cleanWa.startsWith('57') || cleanWa.length > 10 ? cleanWa : `57${cleanWa}`;
  const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(
    `Hola! Acabo de realizar el pago de mi suscripción a ${platform.appName} (${formatCOP(platform.monthlyPriceCop || 99000)} COP) para activar mi negocio.`,
  )}`;

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-50 px-4 py-12">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl ring-1 ring-stone-200/80">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-9 w-9" />
        </div>
        <h1 className="mt-4 text-2xl font-black text-stone-900">
          ¡Pago confirmado!
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Gracias por confiar en <strong>{platform.appName}</strong>. Nuestro equipo activará tu cuenta y configurará tu menú digital de inmediato.
        </p>

        <div className="mt-6 space-y-3">
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-500"
          >
            <MessageCircle className="h-4 w-4" /> Enviar comprobante por WhatsApp
          </a>
          <Link
            to="/login"
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-stone-50 px-5 py-3 text-sm font-bold text-stone-800 transition hover:bg-stone-100"
          >
            Ir a Iniciar Sesión <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
