import {
  ArrowRight,
  Banknote,
  Bell,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  ExternalLink,
  Flame,
  Globe,
  MessageCircle,
  Mic,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Truck,
  UtensilsCrossed,
  Wifi,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { formatCOP } from '../lib/format';
import { initAdPixels, trackPixelEvent } from '../lib/pixels';

interface LandingConfig {
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  heroCtaText: string;
  wompiUrl: string;
  airtmInfo: string;
  transferBankInfo: string;
  enableWompi: boolean;
  enableAirtm: boolean;
  enableTransfer: boolean;
  enableWhatsapp: boolean;
}

interface PlatformInfo {
  appName: string;
  logoUrl: string | null;
  apkUrl: string | null;
  apkVersion: string;
  salesWhatsapp: string;
  metaPixelId: string;
  tiktokPixelId: string;
  paymentLinkUrl: string;
  monthlyPriceCop: number;
  landingConfig?: LandingConfig;
}

const DEFAULT_LANDING: LandingConfig = {
  heroBadge: 'Menú Digital Administrable • Gestión en tiempo real',
  heroTitle: 'Simplifica tu negocio. Mejora la experiencia de tus clientes.',
  heroSubtitle:
    'Organiza tus pedidos, mejora la atención de tus clientes y administra tu negocio desde una sola plataforma, estés donde estés.',
  heroCtaText: 'Explorar demostración',
  wompiUrl: '',
  airtmInfo: '',
  transferBankInfo: 'Nequi / Bancolombia / Davivienda',
  enableWompi: true,
  enableAirtm: true,
  enableTransfer: true,
  enableWhatsapp: true,
};

type MockupTab = 'hub' | 'tracking' | 'kitchen';
type PaymentChoice = 'wompi' | 'airtm' | 'transfer' | 'whatsapp';

export function LandingPage() {
  const [platform, setPlatform] = useState<PlatformInfo>({
    appName: 'Menú Digital Pro',
    logoUrl: null,
    apkUrl: null,
    apkVersion: '1.1.2',
    salesWhatsapp: '573000000000',
    metaPixelId: '',
    tiktokPixelId: '',
    paymentLinkUrl: '',
    monthlyPriceCop: 99000,
    landingConfig: DEFAULT_LANDING,
  });

  const [activeTab, setActiveTab] = useState<MockupTab>('hub');
  const [modalMode, setModalMode] = useState<'buy' | 'contact' | null>(null);
  const [payChoice, setPayChoice] = useState<PaymentChoice>('wompi');
  const [leadForm, setLeadForm] = useState({
    businessName: '',
    contactName: '',
    phone: '',
    email: '',
    city: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [leadSent, setLeadSent] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<PlatformInfo>('/api/public/platform')
      .then((res) => {
        setPlatform(res);
        document.title = `${res.appName} — Menú Digital Administrable`;
        initAdPixels(res.metaPixelId, res.tiktokPixelId);
        trackPixelEvent('ViewContent', {
          content_name: res.appName,
          value: res.monthlyPriceCop || 99000,
          currency: 'COP',
        });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (window.location.hash === '#precio') {
      const el = document.getElementById('precio');
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 150);
      }
    }
  }, []);

  const cfg = { ...DEFAULT_LANDING, ...(platform.landingConfig || {}) };
  const price = platform.monthlyPriceCop || 99000;
  const cleanWa = (platform.salesWhatsapp || '573000000000').replace(/[^\d]/g, '');
  const waPhone = cleanWa.startsWith('57') || cleanWa.length > 10 ? cleanWa : `57${cleanWa}`;
  const wompiLink = cfg.wompiUrl || platform.paymentLinkUrl;

  function buildSalesWaUrl(customText?: string) {
    const text =
      customText ||
      `Hola! Me gustaría conversar sobre cómo ${platform.appName} puede ayudar a organizar mi negocio.`;
    return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
  }

  function openModal(mode: 'buy' | 'contact') {
    setLeadSent(false);
    setLeadError(null);
    setModalMode(mode);
    if (mode === 'contact') setPayChoice('whatsapp');
    else if (cfg.enableWompi && wompiLink) setPayChoice('wompi');
    else if (cfg.enableTransfer && cfg.transferBankInfo) setPayChoice('transfer');
    else if (cfg.enableAirtm && cfg.airtmInfo) setPayChoice('airtm');
    else setPayChoice('whatsapp');

    trackPixelEvent(mode === 'buy' ? 'InitiateCheckout' : 'Lead', {
      value: price,
      currency: 'COP',
      content_name: mode === 'buy' ? 'Plan Mensual Completo' : 'Hablemos de tu negocio',
    });
  }

  async function handleLeadSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!modalMode) return;
    setSubmitting(true);
    setLeadError(null);
    try {
      await apiFetch('/api/public/leads', {
        method: 'POST',
        body: JSON.stringify({
          ...leadForm,
          intent: modalMode,
        }),
      });
      trackPixelEvent('Lead', {
        value: price,
        currency: 'COP',
        content_name: `${leadForm.businessName} (${payChoice})`,
      });
      setLeadSent(true);
    } catch (err) {
      setLeadError(err instanceof Error ? err.message : 'No pudimos enviar tu solicitud');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      {/* Navbar Sticky */}
      <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            {platform.logoUrl ? (
              <img
                src={platform.logoUrl}
                alt={platform.appName}
                className="h-9 w-9 rounded-xl border border-stone-200 bg-white object-contain p-0.5"
              />
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-600 text-sm font-black text-white">
                MD
              </span>
            )}
            <span className="text-sm font-black tracking-tight text-stone-900 sm:text-base">
              {platform.appName}
            </span>
          </div>

          <nav className="hidden items-center gap-7 text-xs font-bold text-stone-600 md:flex">
            <a href="#modulos" className="transition hover:text-orange-600">
              Soluciones
            </a>
            <a href="#comparativa" className="transition hover:text-orange-600">
              Por qué elegirnos
            </a>
            <a href="#precio" className="transition hover:text-orange-600">
              Inversión
            </a>
            <Link to="/demo?desde=landing" className="text-orange-600 hover:underline">
              Demostración
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="rounded-xl px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100"
            >
              Ingresar
            </Link>
            <a
              href="#modulos"
              className="rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-orange-700"
            >
              Conoce la plataforma
            </a>
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-gradient-to-br from-stone-950 via-stone-900 to-orange-950 px-4 py-16 text-white sm:px-6 lg:py-24">
        <div className="pointer-events-none absolute -top-28 -right-28 h-96 w-96 rounded-full bg-orange-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 -left-28 h-96 w-96 rounded-full bg-amber-500/10 blur-3xl" />

        <div className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Copy consultivo */}
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-400/30 bg-orange-500/15 px-3.5 py-1.5 text-xs font-extrabold text-orange-300">
              <Sparkles className="h-3.5 w-3.5" /> {cfg.heroBadge}
            </div>

            <h1 className="mt-6 text-3xl leading-[1.15] font-black tracking-tight sm:text-5xl">
              {cfg.heroTitle}
            </h1>

            <p className="mt-5 text-base leading-relaxed text-stone-300 sm:text-lg">
              {cfg.heroSubtitle}
            </p>

            {/* Tarjetas de valor claro */}
            <div className="mt-7 grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 text-center backdrop-blur-xs">
                <p className="text-lg font-black text-emerald-400 sm:text-xl">0%</p>
                <p className="mt-0.5 text-[11px] font-semibold text-stone-300">
                  Comisiones por pedido
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 text-center backdrop-blur-xs">
                <p className="text-lg font-black text-orange-400 sm:text-xl">100%</p>
                <p className="mt-0.5 text-[11px] font-semibold text-stone-300">
                  Control en tu móvil
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 text-center backdrop-blur-xs">
                <p className="text-lg font-black text-amber-300 sm:text-xl">6 en 1</p>
                <p className="mt-0.5 text-[11px] font-semibold text-stone-300">
                  Áreas conectadas
                </p>
              </div>
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link
                to="/demo?desde=landing"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-orange-600 px-6 py-4 text-sm font-black text-white shadow-lg shadow-orange-600/30 transition hover:bg-orange-500 active:scale-[0.99]"
              >
                {cfg.heroCtaText} <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => openModal('contact')}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-6 py-4 text-sm font-extrabold text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                Hablemos de tu negocio
              </button>
            </div>

            <p className="mt-5 text-xs font-medium text-stone-400">
              ✓ Tus clientes piden sin crear cuentas • ✓ Funciona en Android, iPhone y PC • ✓
              Acompañamiento personalizado
            </p>
          </div>

          {/* Visual 1:1 interactivo fiel al sistema real */}
          <div className="lg:col-span-6">
            <div className="mx-auto max-w-md">
              <div className="mb-3 flex justify-center gap-1.5 rounded-2xl bg-white/10 p-1.5 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => setActiveTab('hub')}
                  className={`flex-1 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                    activeTab === 'hub'
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  QR Mesa & Hub
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('tracking')}
                  className={`flex-1 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                    activeTab === 'tracking'
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  Seguimiento
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('kitchen')}
                  className={`flex-1 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                    activeTab === 'kitchen'
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  Cocina Voz
                </button>
              </div>

              <div className="overflow-hidden rounded-[2.2rem] border-4 border-stone-700 bg-stone-100 text-stone-900 shadow-2xl">
                {activeTab === 'hub' && (
                  <div className="bg-stone-50 pb-5">
                    <div className="relative h-24 bg-gradient-to-r from-stone-900 via-orange-950 to-stone-900">
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_30%,rgba(234,88,12,0.45),transparent_60%)]" />
                    </div>
                    <div className="mx-4 -mt-10 rounded-3xl bg-white p-5 text-center shadow-lg ring-1 ring-stone-200/80">
                      <div className="mx-auto -mt-11 mb-2 flex h-16 w-16 items-center justify-center rounded-2xl border-4 border-white bg-orange-600 text-white shadow-md">
                        <Store className="h-7 w-7" />
                      </div>
                      <h3 className="text-lg font-black text-stone-900">Mi Negocio Demo</h3>
                      <p className="text-xs text-stone-500">Elige una opción para comenzar</p>
                      <div className="mt-2 flex items-center justify-center gap-2">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          ● Abierto ahora
                        </span>
                        <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold text-orange-700">
                          🍽️ Mesa 1
                        </span>
                      </div>

                      <div className="mt-4 space-y-2">
                        <div className="flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 py-3 text-sm font-extrabold text-white shadow-sm">
                          <UtensilsCrossed className="h-4 w-4" /> Ver Menú Aquí
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white py-2.5 text-xs font-bold text-stone-800">
                            <Bell className="h-3.5 w-3.5 text-orange-600" /> Llamar Mesero
                          </div>
                          <div className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white py-2.5 text-xs font-bold text-stone-800">
                            <Banknote className="h-3.5 w-3.5 text-emerald-600" /> Pedir la Cuenta
                          </div>
                        </div>
                        <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700">
                          <span className="flex items-center gap-1.5">
                            <Wifi className="h-3.5 w-3.5 text-blue-600" /> Conectar al WiFi del Local
                          </span>
                          <span>▾</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'tracking' && (
                  <div className="space-y-3 bg-stone-100 p-4">
                    <div className="overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-stone-200">
                      <div className="flex items-center gap-2.5 bg-emerald-600 px-4 py-3 text-white">
                        <CheckCircle2 className="h-5 w-5 shrink-0" />
                        <div>
                          <p className="text-xs font-extrabold">¡Pedido realizado con éxito!</p>
                          <p className="text-[11px] text-emerald-100">
                            Tu pedido de Mesa 1 fue enviado a cocina.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between px-4 py-3">
                        <div>
                          <p className="text-[10px] font-bold uppercase text-stone-400">
                            MI NEGOCIO DEMO • MESA 1
                          </p>
                          <p className="text-lg font-black text-stone-900">Pedido ORD-6572</p>
                        </div>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                          ● En vivo
                        </span>
                      </div>
                    </div>

                    <div className="space-y-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-200">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-600 text-white">
                          <Clock className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-xs font-extrabold text-stone-900">Recibido</p>
                          <p className="text-[10px] font-bold text-orange-600">Estado actual</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 opacity-50">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-500">
                          <ChefHat className="h-4 w-4" />
                        </span>
                        <p className="text-xs font-bold text-stone-500">En preparación</p>
                      </div>
                      <div className="flex items-center gap-3 opacity-50">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-500">
                          <Check className="h-4 w-4" />
                        </span>
                        <p className="text-xs font-bold text-stone-500">Listo</p>
                      </div>
                    </div>

                    <div className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3 text-xs font-extrabold text-white shadow-sm">
                      <MessageCircle className="h-4 w-4" /> Enviar pedido a WhatsApp
                    </div>
                  </div>
                )}

                {activeTab === 'kitchen' && (
                  <div className="space-y-3 bg-stone-900 p-4 text-white">
                    <div className="flex items-center justify-between rounded-2xl bg-stone-800 px-3.5 py-2.5">
                      <div className="flex items-center gap-2">
                        <ChefHat className="h-5 w-5 text-orange-400" />
                        <span className="text-xs font-extrabold">Cocina KDS en Vivo</span>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold">
                        <Mic className="h-3 w-3" /> Escuchando...
                      </span>
                    </div>

                    <div className="rounded-xl border border-stone-700 bg-stone-800/90 px-3 py-2 text-[11px]">
                      <p className="font-bold text-emerald-300">
                        Escuchado: “cocina listo mesa 1”
                      </p>
                      <p className="text-stone-400">✅ ORD-6572 marcado como Listo</p>
                    </div>

                    <div className="rounded-2xl border-2 border-blue-500 bg-stone-800 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-base font-black">ORD-6572</span>
                        <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[10px] font-extrabold">
                          🍽️ Mesa 1
                        </span>
                      </div>
                      <div className="mt-2.5 rounded-xl bg-stone-900/70 p-2.5 text-xs">
                        <p className="font-extrabold">1x Plato Especial de la Casa</p>
                        <p className="text-[11px] text-orange-300">+ Acompañamiento, Bebida</p>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <div className="flex items-center justify-center gap-1 rounded-xl bg-blue-600 py-2 text-[11px] font-extrabold">
                          <Flame className="h-3.5 w-3.5" /> Empezar
                        </div>
                        <div className="flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-[11px] font-extrabold">
                          <Check className="h-3.5 w-3.5" /> Listo
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BENEFICIOS Y RENDIMIENTO */}
      <section className="border-b border-stone-200 bg-white px-4 py-14 sm:px-6">
        <div className="mx-auto grid max-w-5xl grid-cols-1 items-center gap-10 md:grid-cols-12">
          <div className="md:col-span-6">
            <span className="text-xs font-extrabold uppercase tracking-wider text-orange-600">
              Menú Digital Administrable
            </span>
            <h2 className="mt-1.5 text-2xl font-black tracking-tight text-stone-900">
              Menos desorden operativo, mejor atención en cada pedido
            </h2>
            <ul className="mt-5 space-y-3 text-sm leading-relaxed text-stone-700">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  <strong>Actualiza tu carta al instante:</strong> cambia precios, fotos, horarios o
                  marca productos agotados desde tu celular sin depender de nadie.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  <strong>Experiencia sin fricciones:</strong> tus clientes ordenan en segundos desde
                  su navegador o QR sin registros obligatorios.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  <strong>Todo tu equipo sincronizado:</strong> Meseros, Cocina, Caja y Repartidores
                  trabajan sobre la misma información en vivo.
                </span>
              </li>
            </ul>
          </div>

          <div className="rounded-3xl bg-stone-50 p-6 ring-1 ring-stone-200/80 md:col-span-6">
            <p className="mb-4 text-xs font-extrabold uppercase tracking-wider text-stone-500">
              Impacto real en la operación diaria
            </p>
            <div className="space-y-4">
              {[
                { label: 'Claridad al recibir pedidos', value: 'Sin errores', pct: '100%' },
                { label: 'Agilidad en mesa y domicilio', value: 'En 3 pasos', pct: '95%' },
                { label: 'Independencia para administrar', value: 'Total', pct: '100%' },
              ].map((bar) => (
                <div key={bar.label}>
                  <div className="mb-1.5 flex justify-between text-xs font-bold">
                    <span className="text-stone-700">{bar.label}</span>
                    <span className="text-orange-600">{bar.value}</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-stone-200">
                    <div
                      style={{ width: bar.pct }}
                      className="h-full rounded-full bg-gradient-to-r from-orange-500 to-emerald-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SOLUCIONES POR MÓDULO (enfocadas en problemas que resuelve) */}
      <section id="modulos" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-extrabold text-orange-700">
            Soluciones diseñadas para tu día a día
          </span>
          <h2 className="mt-3 text-2xl font-black tracking-tight text-stone-900 sm:text-4xl">
            Cada parte de tu negocio trabajando en armonía
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-stone-600 sm:text-base">
            Resuelve los cuellos de botella más comunes en restaurantes, cafeterías, comidas rápidas
            y negocios gastronómicos.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: QrCode,
              color: 'bg-orange-100 text-orange-600',
              title: 'Atención ágil en mesas con QR',
              desc: 'Evita que tus clientes esperen por cartas físicas o por un mesero ocupado. Escanean, ven fotos claras, llaman al mesero o piden la cuenta en un toque.',
            },
            {
              icon: MessageCircle,
              color: 'bg-emerald-100 text-emerald-600',
              title: 'Pedidos claros por Web y WhatsApp',
              desc: 'Olvídate de descifrar audios o mensajes incompletos. El pedido llega ordenado con tamaños, acompañantes, notas y seguimiento en vivo para el cliente.',
            },
            {
              icon: Mic,
              color: 'bg-blue-100 text-blue-600',
              title: 'Cocina ordenada sin tocar pantallas',
              desc: 'Mantén la higiene y el ritmo en horas pico. Tus cocineros ven las comandas en orden y avanzan los estados usando comandos de voz personalizados.',
            },
            {
              icon: UtensilsCrossed,
              color: 'bg-amber-100 text-amber-700',
              title: 'Meseros y Caja siempre cuadrados',
              desc: 'Evita cuentas olvidadas o errores al sumar. Cada producto agregado en la mesa se sincroniza al instante con Caja, con cálculo automático de devuelta.',
            },
            {
              icon: Truck,
              color: 'bg-purple-100 text-purple-600',
              title: 'Entregas coordinadas y avisos reales',
              desc: 'Reduce las llamadas preguntando por el pedido. Tu equipo recibe alertas push en Android o iPhone y el cliente sigue el estado desde un enlace temporal.',
            },
            {
              icon: Globe,
              color: 'bg-stone-200 text-stone-800',
              title: 'Imagen propia y cercanía con tus clientes',
              desc: 'Fortalece tu marca con tu propio enlace o dominio independiente, colores, logo y acceso directo a tus redes sociales y calificación en Google Maps.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-3xl bg-white p-6 shadow-xs ring-1 ring-stone-200/80 transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl ${feat.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-extrabold text-stone-900">{feat.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-600">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* COMPARATIVA */}
      <section id="comparativa" className="bg-stone-900 px-4 py-16 text-white sm:px-6 lg:py-20">
        <div className="mx-auto max-w-4xl">
          <div className="text-center">
            <h2 className="text-2xl font-black sm:text-3xl">
              La diferencia de trabajar con tu propia plataforma
            </h2>
            <p className="mt-2 text-sm text-stone-400">
              Pasa de depender de procesos manuales o intermediarios a tener el control de tu marca.
            </p>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
              <p className="text-sm font-extrabold text-stone-300">
                Operación manual o con intermediarios
              </p>
              <ul className="mt-4 space-y-3 text-sm text-stone-400">
                <li className="flex items-start gap-2.5">
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" /> Costos variables por
                  cada pedido recibido.
                </li>
                <li className="flex items-start gap-2.5">
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" /> Pedidos desordenados por
                  chat o papel difíciles de seguir.
                </li>
                <li className="flex items-start gap-2.5">
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" /> Mesas, cocina y caja
                  trabajando desconectados.
                </li>
                <li className="flex items-start gap-2.5">
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" /> Poca visibilidad de tus
                  clientes recurrentes.
                </li>
              </ul>
            </div>

            <div className="rounded-3xl border-2 border-orange-500 bg-gradient-to-br from-orange-950/60 to-stone-900 p-6">
              <p className="text-sm font-extrabold text-orange-400">Con {platform.appName}</p>
              <ul className="mt-4 space-y-3 text-sm text-stone-100">
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> Tarifa mensual fija
                  y transparente, sin comisiones por venta.
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> Tu propia identidad,
                  colores, logo y enlace o dominio independiente.
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> Mesas QR, Cocina por
                  Voz, Meseros, Caja y Repartidores integrados.
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> Relación directa y
                  cercana con tu propia comunidad de clientes.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* PRECIO TRANSPARENTE */}
      <section id="precio" className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:py-20">
        <div className="overflow-hidden rounded-3xl bg-white shadow-xl ring-1 ring-stone-200">
          <div className="bg-stone-900 px-6 py-4 text-center text-xs font-extrabold uppercase tracking-wider text-orange-400">
            Inversión clara y transparente • Todo incluido
          </div>
          <div className="grid grid-cols-1 gap-8 p-6 sm:p-10 md:grid-cols-12 md:items-center">
            <div className="md:col-span-7">
              <h2 className="text-2xl font-black text-stone-900">Plan Negocio Completo</h2>
              <p className="mt-1.5 text-sm text-stone-500">
                Una sola suscripción mensual con todas las herramientas y acompañamiento inicial.
              </p>
              <div className="mt-5 flex items-baseline gap-2">
                <span className="text-4xl font-black text-stone-900">{formatCOP(price)}</span>
                <span className="text-sm font-bold text-stone-500">COP / mes</span>
              </div>

              <ul className="mt-6 grid grid-cols-1 gap-2.5 text-sm text-stone-700 sm:grid-cols-2">
                {[
                  'Menú Digital administrable',
                  'QR ilimitados por mesa',
                  'Pedidos web y WhatsApp',
                  'Cocina KDS con Voz',
                  'Meseros, Caja y Reparto',
                  'App Android + iPhone PWA',
                  'Notificaciones Push reales',
                  'Soporte en el arranque',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-5 flex flex-wrap gap-1.5 text-[11px] font-bold text-stone-600">
                {cfg.enableWompi && (
                  <span className="rounded-lg bg-stone-100 px-2.5 py-1">💳 Wompi (PSE/Tarjetas)</span>
                )}
                {cfg.enableTransfer && (
                  <span className="rounded-lg bg-stone-100 px-2.5 py-1">
                    🏦 Nequi • Bancolombia • Davivienda
                  </span>
                )}
                {cfg.enableAirtm && (
                  <span className="rounded-lg bg-stone-100 px-2.5 py-1">🌐 Airtm</span>
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-2xl bg-stone-50 p-5 ring-1 ring-stone-200/80 md:col-span-5">
              <button
                type="button"
                onClick={() => openModal('buy')}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-orange-700"
              >
                Comenzar con mi negocio <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => openModal('contact')}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-500"
              >
                <MessageCircle className="h-4 w-4" /> Hablemos de tu negocio
              </button>
              <p className="pt-1 text-center text-[11px] text-stone-400">
                <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
                Sin contratos de permanencia • Resuelve dudas antes de activar
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-4xl px-4 pb-20 sm:px-6">
        <h2 className="text-center text-xl font-black text-stone-900 sm:text-2xl">
          Preguntas frecuentes
        </h2>
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[
            {
              q: '¿Necesito comprar computadores o equipos especiales?',
              a: 'No. Funciona desde cualquier celular Android, iPhone, tablet o computador con conexión a internet.',
            },
            {
              q: '¿Hay comisiones adicionales por cada venta?',
              a: 'No cobramos comisiones por pedido. La mensualidad fija de ' + formatCOP(price) + ' COP cubre el uso completo.',
            },
            {
              q: '¿Qué medios de pago aceptan para la suscripción?',
              a: 'Puedes pagar mediante Wompi (Nequi, Bancolombia, Davivienda, PSE o tarjetas), transferencia bancaria directa o Airtm.',
            },
            {
              q: '¿Puedo usar el dominio propio de mi negocio?',
              a: 'Sí. Empiezas con un enlace corto (/tu-negocio) y puedes conectar tu propio dominio independiente cuando lo desees.',
            },
          ].map((item) => (
            <div key={item.q} className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-200/80">
              <p className="text-sm font-extrabold text-stone-900">{item.q}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600">{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-stone-200 bg-white px-4 py-8 text-xs text-stone-500 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <span className="font-bold text-stone-700">{platform.appName} • Tecnología para tu negocio</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/demo?desde=landing" className="hover:text-orange-600">
              Explorar demostración
            </Link>
            <Link to="/descargar" className="hover:text-orange-600">
              Descargar App
            </Link>
            <Link to="/login" className="hover:text-orange-600">
              Acceso clientes
            </Link>
          </div>
        </div>
      </footer>

      {/* Botón flotante cercano */}
      <a
        href={buildSalesWaUrl()}
        target="_blank"
        rel="noreferrer"
        onClick={() => trackPixelEvent('Lead', { content_name: 'Boton Ayuda WhatsApp' })}
        className="fixed right-5 bottom-5 z-40 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white shadow-xl transition hover:scale-105 hover:bg-emerald-500"
      >
        <MessageCircle className="h-4 w-4" /> ¿Cómo podemos ayudarte?
      </a>

      {/* Modal de Activación / Contacto en 3 Pasos */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  Atención personalizada
                </span>
                <h3 className="mt-1 text-lg font-black text-stone-900">
                  {modalMode === 'buy'
                    ? `Activar ${platform.appName}`
                    : 'Hablemos de tu negocio'}
                </h3>
                <p className="text-xs text-stone-500">
                  Plan mensual {formatCOP(price)} COP • Sin permanencia
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded-xl bg-stone-100 p-2 text-stone-500 hover:bg-stone-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {leadSent ? (
              <div className="mt-5 space-y-3 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
                <div>
                  <p className="text-base font-extrabold text-stone-900">
                    ¡Gracias, ya registramos tu solicitud!
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    Para <strong>{leadForm.businessName}</strong>, puedes continuar con el medio
                    que prefieras:
                  </p>
                </div>

                {payChoice === 'wompi' && wompiLink && (
                  <a
                    href={wompiLink}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-3.5 text-sm font-extrabold text-white hover:bg-orange-700"
                  >
                    <CreditCard className="h-4 w-4" /> Pagar {formatCOP(price)} en Wompi
                  </a>
                )}

                {payChoice === 'airtm' && cfg.airtmInfo && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-left text-xs text-blue-900">
                    <p className="font-extrabold">Pago por Airtm:</p>
                    <p className="mt-0.5 break-all">{cfg.airtmInfo}</p>
                  </div>
                )}

                {payChoice === 'transfer' && cfg.transferBankInfo && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-xs text-amber-900">
                    <p className="font-extrabold">Datos para transferencia (Nequi / Bancos):</p>
                    <p className="mt-0.5 whitespace-pre-line">{cfg.transferBankInfo}</p>
                  </div>
                )}

                <a
                  href={buildSalesWaUrl(
                    `Hola! Acabo de dejar mis datos para "${leadForm.businessName}" (${leadForm.city || 'Colombia'}). Medio de interés: ${payChoice.toUpperCase()}. Mi WhatsApp: ${leadForm.phone}.`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white hover:bg-emerald-500"
                >
                  <MessageCircle className="h-4 w-4" /> Continuar por WhatsApp
                </a>
              </div>
            ) : (
              <form onSubmit={handleLeadSubmit} className="mt-4 space-y-4">
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-stone-800">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[10px] text-white">
                      1
                    </span>
                    Cuéntanos sobre tu negocio
                  </p>
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      required
                      value={leadForm.businessName}
                      onChange={(e) => setLeadForm({ ...leadForm, businessName: e.target.value })}
                      placeholder="Nombre de tu negocio *"
                      className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="tel"
                        required
                        value={leadForm.phone}
                        onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                        placeholder="WhatsApp *"
                        className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={leadForm.city}
                        onChange={(e) => setLeadForm({ ...leadForm, city: e.target.value })}
                        placeholder="Ciudad"
                        className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-stone-800">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[10px] text-white">
                      2
                    </span>
                    ¿Cómo prefieres continuar?
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {cfg.enableWompi && wompiLink && (
                      <button
                        type="button"
                        onClick={() => setPayChoice('wompi')}
                        className={`rounded-xl border p-2.5 text-left font-bold transition ${
                          payChoice === 'wompi'
                            ? 'border-orange-500 bg-orange-50 text-orange-800 ring-1 ring-orange-500'
                            : 'border-stone-200 text-stone-700'
                        }`}
                      >
                        💳 Wompi
                        <span className="block text-[10px] font-normal text-stone-500">
                          Nequi, PSE, Tarjetas
                        </span>
                      </button>
                    )}
                    {cfg.enableTransfer && cfg.transferBankInfo && (
                      <button
                        type="button"
                        onClick={() => setPayChoice('transfer')}
                        className={`rounded-xl border p-2.5 text-left font-bold transition ${
                          payChoice === 'transfer'
                            ? 'border-orange-500 bg-orange-50 text-orange-800 ring-1 ring-orange-500'
                            : 'border-stone-200 text-stone-700'
                        }`}
                      >
                        🏦 Transferencia
                        <span className="block text-[10px] font-normal text-stone-500">
                          Nequi / Bancolombia / Davivienda
                        </span>
                      </button>
                    )}
                    {cfg.enableAirtm && cfg.airtmInfo && (
                      <button
                        type="button"
                        onClick={() => setPayChoice('airtm')}
                        className={`rounded-xl border p-2.5 text-left font-bold transition ${
                          payChoice === 'airtm'
                            ? 'border-orange-500 bg-orange-50 text-orange-800 ring-1 ring-orange-500'
                            : 'border-stone-200 text-stone-700'
                        }`}
                      >
                        🌐 Airtm
                        <span className="block text-[10px] font-normal text-stone-500">
                          Pago digital directo
                        </span>
                      </button>
                    )}
                    {cfg.enableWhatsapp && (
                      <button
                        type="button"
                        onClick={() => setPayChoice('whatsapp')}
                        className={`rounded-xl border p-2.5 text-left font-bold transition ${
                          payChoice === 'whatsapp'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-500'
                            : 'border-stone-200 text-stone-700'
                        }`}
                      >
                        💬 Asesoría
                        <span className="block text-[10px] font-normal text-stone-500">
                          Resolver dudas primero
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {leadError && (
                  <p className="rounded-xl bg-red-50 p-2.5 text-xs font-semibold text-red-700">
                    {leadError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-stone-800 disabled:opacity-60"
                >
                  <Smartphone className="h-4 w-4" />
                  {submitting ? 'Enviando...' : 'Continuar'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
