import { ArrowLeft, MessageCircle, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { trackPixelEvent } from '../lib/pixels';

export function DemoSalesBar() {
  const [visible, setVisible] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [salesWhatsapp, setSalesWhatsapp] = useState('573000000000');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('desde') === 'landing') {
      try {
        sessionStorage.setItem('mdp_from_landing', '1');
      } catch {
        // ignore
      }
      setVisible(true);
    } else {
      try {
        if (sessionStorage.getItem('mdp_from_landing') === '1') {
          setVisible(true);
        }
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    apiFetch<{ salesWhatsapp?: string }>('/api/public/platform')
      .then((res) => {
        if (res.salesWhatsapp) setSalesWhatsapp(res.salesWhatsapp);
      })
      .catch(() => {});
  }, [visible]);

  if (!visible) return null;

  const cleanWa = salesWhatsapp.replace(/[^\d]/g, '');
  const waPhone = cleanWa.startsWith('57') || cleanWa.length > 10 ? cleanWa : `57${cleanWa}`;
  const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(
    'Hola! Estoy probando la demostración del Menú Digital y me gustaría conversar sobre mi negocio.',
  )}`;

  if (minimized) {
    return (
      <div className="fixed top-3 right-3 z-40">
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="inline-flex items-center gap-1.5 rounded-full bg-stone-900/90 px-3.5 py-2 text-xs font-extrabold text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md transition hover:bg-stone-800"
        >
          <Sparkles className="h-3.5 w-3.5 text-orange-400" /> ¿Te gustó la demo?
        </button>
      </div>
    );
  }

  return (
    <div className="sticky top-0 z-40 border-b border-white/10 bg-stone-950/95 px-3 py-2 text-white backdrop-blur-md">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-stone-200 hover:bg-white/20"
          >
            <ArrowLeft className="h-3 w-3" /> Volver
          </Link>
          <span className="hidden text-xs font-semibold text-stone-300 sm:inline">
            Estás explorando la demostración en vivo
          </span>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            onClick={() => trackPixelEvent('Lead', { content_name: 'Demo Bar WhatsApp' })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white transition hover:bg-emerald-500"
          >
            <MessageCircle className="h-3.5 w-3.5" /> ¿Cómo podemos ayudarte?
          </a>
          <Link
            to="/#precio"
            className="rounded-lg bg-orange-600 px-3 py-1.5 text-[11px] font-extrabold text-white transition hover:bg-orange-500"
          >
            Adquirir plataforma
          </Link>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="Minimizar barra de demo"
            className="rounded-lg p-1 text-stone-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
