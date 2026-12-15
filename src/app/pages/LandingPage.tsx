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
  heroBadge: 'Menú Digital Administrable • 0% comisiones por pedido',
  heroTitle: 'Tu Menú Digital 100% Administrable: Mesas QR, Cocina por Voz y Domicilios en vivo',
  heroSubtitle:
    'Cambia precios, platos, horarios y promociones desde tu celular en segundos. Sin regalar el 25% de tus ventas a apps externas.',
  heroCtaText: 'Activar mi Menú Digital',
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
    apkVersion: '1.1.0',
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

  const cfg = { ...DEFAULT_LANDING, ...(platform.landingConfig || {}) };
  const price = platform.monthlyPriceCop || 99000;
  const cleanWa = (platform.salesWhatsapp || '573000000000').replace(/[^\d]/g, '');
  const waPhone = cleanWa.startsWith('57') || cleanWa.length > 10 ? cleanWa : `57${cleanWa}`;
  const wompiLink = cfg.wompiUrl || platform.paymentLinkUrl;

  function buildSalesWaUrl(customText?: string) {
    const text =
      customText ||
      `Hola! Me interesa activar ${platform.appName} (${formatCOP(price)}/mes) para mi restaurante. Quiero más información.`;
    return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
  }

  function openModal(mode: 'buy' | 'contact') {
    setLeadSent(false);
    setLeadError(null);
    setModalMode(mode);
    if (mode === 'contact') setPayChoice('whatsapp');
    else if (cfg.enableWompi) setPayChoice('wompi');
    else if (cfg.enableTransfer) setPayChoice('transfer');
    else if (cfg.enableAirtm) setPayChoice('airtm');
    else setPayChoice('whatsapp');

    trackPixelEvent(mode === 'buy' ? 'InitiateCheckout' : 'Lead', {
      value: price,
      currency: 'COP',
      content_name: mode === 'buy' ? 'Plan Mensual Completo' : 'Asesoría WhatsApp',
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
      trackPixelEvent(modalMode === 'buy' ? 'Purchase' : 'Lead', {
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
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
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

          <nav className="hidden items-center gap-6 text-xs font-bold text-stone-600 md:flex">
            <a href="#modulos" className="hover:text-orange-600">
              Funciones
            </a>
            <a href="#comparativa" className="hover:text-orange-600">
              Comparativa
            </a>
            <a href="#precio" className="hover:text-orange-600">
              Precio y Pagos
            </a>
            <Link to="/demo" className="text-orange-600 hover:underline">
              Probar Demo
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="rounded-xl px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100"
            >
              Ingresar
            </Link>
            <button
              type="button"
              onClick={() => openModal('buy')}
              className="rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-orange-700"
            >
              Activar ahora
            </button>
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-gradient-to-br from-stone-950 via-stone-900 to-orange-950 px-4 py-14 text-white sm:px-6 lg:py-20">
        <div className="pointer-events-none absolute -top-28 -right-28 h-96 w-96 rounded-full bg-orange-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 -left-28 h-96 w-96 rounded-full bg-amber-500/10 blur-3xl" />

        <div className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Copy de ventas */}
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-400/30 bg-orange-500/15 px-3.5 py-1.5 text-xs font-extrabold text-orange-300">
              <Sparkles className="h-3.5 w-3.5" /> {cfg.heroBadge}
            </div>

            <h1 className="mt-5 text-3xl leading-tight font-black tracking-tight sm:text-5xl">
              {cfg.heroTitle}
            </h1>

            <p className="mt-4 text-base leading-relaxed text-stone-300 sm:text-lg">
              {cfg.heroSubtitle}
            </p>

            {/* Tarjetas métricas rápidas (estilo Datos Medidos) */}
            <div className="mt-6 grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center backdrop-blur-xs">
                <p className="text-xl font-black text-emerald-400">0%</p>
                <p className="text-[11px] font-semibold text-stone-300">Comisión por venta</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center backdrop-blur-xs">
                <p className="text-xl font-black text-orange-400">24h</p>
                <p className="text-[11px] font-semibold text-stone-300">Listo para vender</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center backdrop-blur-xs">
                <p className="text-xl font-black text-amber-300">6 en 1</p>
                <p className="text-[11px] font-semibold text-stone-300">Módulos en vivo</p>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                onClick={() => openModal('buy')}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-orange-600 px-6 py-4 text-sm font-black text-white shadow-lg shadow-orange-600/30 transition hover:bg-orange-500 active:scale-[0.99]"
              >
                {cfg.heroCtaText} • {formatCOP(price)}/mes <ArrowRight className="h-4 w-4" />
              </button>
              <Link
                to="/demo"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-6 py-4 text-sm font-extrabold text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                Probar Demo Real <ExternalLink className="h-4 w-4" />
              </Link>
            </div>

            <p className="mt-4 text-xs font-semibold text-stone-400">
              ✓ Sin cuenta obligatoria para tus clientes • ✓ App Android APK + iPhone PWA • ✓
              Pagos vía Wompi, Airtm, Nequi o Bancolombia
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
                      <div className="mx-auto -mt-11 mb-2 flex h-16 w-16 items-center justify-center rounded-2xl border-4 border-white bg-orange-600 text-2xl shadow-md">
                        🍔
                      </div>
                      <h3 className="text-lg font-black text-stone-900">Burger & Grill Demo</h3>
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
                            BURGER & GRILL DEMO • MESA 1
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
                        <p className="font-extrabold">1x Clásica Artesanal (Doble)</p>
                        <p className="text-[11px] text-orange-300">+ Tocineta, Papas a la francesa</p>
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

      {/* PERFIL DEL SISTEMA CON BARRAS VISUALES (UX Clara) */}
      <section className="border-b border-stone-200 bg-white px-4 py-12 sm:px-6">
        <div className="mx-auto grid max-w-5xl grid-cols-1 items-center gap-8 md:grid-cols-12">
          <div className="md:col-span-6">
            <span className="text-xs font-extrabold uppercase tracking-wider text-orange-600">
              Diseñado para vender más sin fricción
            </span>
            <h2 className="mt-1 text-2xl font-black text-stone-900">
              Todo claro para ti y para tus clientes
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-stone-700">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  <strong>100% administrable:</strong> edita precios, fotos, agotados y horarios en
                  segundos desde tu celular.
                </span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  <strong>Sin cuenta obligatoria:</strong> tu cliente pide en 3 clics sin bajar
                  apps ni crear contraseñas.
                </span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  <strong>Operación completa:</strong> Mesero, Cocina por Voz, Caja y Repartidor
                  conectados en vivo.
                </span>
              </li>
            </ul>
          </div>

          <div className="rounded-3xl bg-stone-50 p-6 ring-1 ring-stone-200/80 md:col-span-6">
            <p className="mb-4 text-xs font-extrabold uppercase tracking-wider text-stone-500">
              Rendimiento del sistema en tu restaurante
            </p>
            <div className="space-y-4">
              {[
                { label: 'Ahorro en comisiones', value: '100% tuyo', pct: '100%' },
                { label: 'Velocidad de pedido QR/Web', value: '3 clics', pct: '95%' },
                { label: 'Control desde el celular', value: 'Total', pct: '100%' },
              ].map((bar) => (
                <div key={bar.label}>
                  <div className="mb-1 flex justify-between text-xs font-bold">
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

      {/* MÓDULOS COMPLETOS */}
      <section id="modulos" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-extrabold text-orange-700">
            Explicación completa de funciones
          </span>
          <h2 className="mt-3 text-2xl font-black tracking-tight text-stone-900 sm:text-4xl">
            Todo lo que incluye tu Menú Digital Administrable
          </h2>
          <p className="mt-2 text-sm text-stone-600 sm:text-base">
            Cada herramienta pensada para que vendas más en mesa, para recoger y a domicilio.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: QrCode,
              color: 'bg-orange-100 text-orange-600',
              title: 'QR por Mesas + Hub de Bienvenida',
              desc: 'Tus clientes escanean el QR de la mesa, ven el menú, llaman al mesero, piden la cuenta, se conectan al WiFi o te califican en Google Maps.',
            },
            {
              icon: MessageCircle,
              color: 'bg-emerald-100 text-emerald-600',
              title: 'Pedidos Web + WhatsApp + Tracking',
              desc: 'Variaciones, tamaños, toppings con límite, cupones de descuento, pantalla de éxito y enlace temporal de seguimiento en vivo + envío a WhatsApp.',
            },
            {
              icon: Mic,
              color: 'bg-blue-100 text-blue-600',
              title: 'Cocina KDS con Control por Voz',
              desc: 'Tus cocineros no tocan la pantalla con las manos sucias: dicen "cocina listo mesa 3" y cada usuario personaliza sus propios comandos.',
            },
            {
              icon: UtensilsCrossed,
              color: 'bg-amber-100 text-amber-700',
              title: 'Meseros y Caja Sincronizados',
              desc: 'Mapa de mesas en vivo para tomar pedidos, sumar productos a la cuenta abierta y cobrar en Caja con cálculo automático de devuelta en COP.',
            },
            {
              icon: Truck,
              color: 'bg-purple-100 text-purple-600',
              title: 'Portal Repartidor + Push Real',
              desc: 'Notificaciones push con sonido en Android (APK) y iPhone (PWA) para tu equipo y para clientes cuando su pedido cambia de estado.',
            },
            {
              icon: Globe,
              color: 'bg-stone-200 text-stone-800',
              title: 'Enlace corto o Dominio Propio',
              desc: 'Tu restaurante obtiene su enlace corto (/tu-negocio) editable o conecta su propio dominio (.com) independiente para posicionarse en Google.',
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
                <p className="mt-1.5 text-sm leading-relaxed text-stone-600">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* COMPARATIVA */}
      <section id="comparativa" className="bg-stone-900 px-4 py-16 text-white sm:px-6">
        <div className="mx-auto max-w-4xl">
          <h2 className="text-center text-2xl font-black sm:text-3xl">
            ¿Por qué cambiar a {platform.appName}?
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
              <p className="text-sm font-extrabold text-red-400">Apps de domicilios tradicionales</p>
              <ul className="mt-4 space-y-3 text-sm text-stone-300">
                <li className="flex items-start gap-2">
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-red-400" /> Te cobran 20% a 30% por cada
                  pedido.
                </li>
                <li className="flex items-start gap-2">
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-red-400" /> Muestran a tu competencia al
                  lado de tu menú.
                </li>
                <li className="flex items-start gap-2">
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-red-400" /> No gestionan tus mesas,
                  cocina por voz ni caja.
                </li>
                <li className="flex items-start gap-2">
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-red-400" /> La base de datos de clientes
                  no es tuya.
                </li>
              </ul>
            </div>

            <div className="rounded-3xl border-2 border-orange-500 bg-gradient-to-br from-orange-950/60 to-stone-900 p-6">
              <p className="text-sm font-extrabold text-orange-400">{platform.appName}</p>
              <ul className="mt-4 space-y-3 text-sm text-stone-100">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> 0% comisiones por
                  pedido. Todo lo que vendes es tuyo.
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> Tu propia marca,
                  colores, logo y dominio o enlace corto.
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> Mesas QR, Cocina por
                  Voz, Meseros, Caja y Repartidores incluidos.
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> Notificaciones Push
                  propias para clientes y personal.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* PRECIO Y MÉTODOS DE PAGO */}
      <section id="precio" className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <div className="overflow-hidden rounded-3xl bg-white shadow-xl ring-1 ring-stone-200">
          <div className="bg-orange-600 px-6 py-4 text-center text-xs font-extrabold uppercase tracking-wider text-white">
            Plan Único Todo Incluido • Sin permanencia ni comisiones por venta
          </div>
          <div className="grid grid-cols-1 gap-8 p-6 sm:p-10 md:grid-cols-12 md:items-center">
            <div className="md:col-span-7">
              <h2 className="text-2xl font-black text-stone-900">Plan Restaurante Completo</h2>
              <p className="mt-1 text-sm text-stone-500">
                Todo el sistema listo para operar desde el día 1.
              </p>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-4xl font-black text-stone-900">{formatCOP(price)}</span>
                <span className="text-sm font-bold text-stone-500">COP / mes</span>
              </div>

              <ul className="mt-6 grid grid-cols-1 gap-2.5 text-sm text-stone-700 sm:grid-cols-2">
                {[
                  'Menú Digital administrable',
                  'QR por cada mesa',
                  'Pedidos web y WhatsApp',
                  'Cocina KDS con Voz',
                  'App Meseros, Caja y Reparto',
                  'App Android + iPhone PWA',
                  'Notificaciones Push ilimitadas',
                  'Soporte y puesta en marcha',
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
                Comprar / Activar en línea <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => openModal('contact')}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-500"
              >
                <MessageCircle className="h-4 w-4" /> Quiero que me contacten
              </button>
              <Link
                to="/demo"
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white py-3 text-xs font-bold text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100"
              >
                Probar Demo en vivo antes de comprar
              </Link>
              <p className="text-center text-[11px] text-stone-400">
                <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
                Sin cuenta obligatoria • Activación rápida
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
              q: '¿Necesito comprar computadores o equipos caros?',
              a: 'No. Funciona desde cualquier celular Android, iPhone, tablet o computador con internet.',
            },
            {
              q: '¿Cobran comisión por cada pedido?',
              a: 'Cero comisiones. Pagas solo tu mensualidad fija de ' + formatCOP(price) + ' COP.',
            },
            {
              q: '¿Cómo puedo pagar mi mensualidad?',
              a: 'Puedes pagar por Wompi (Nequi, Bancolombia, Davivienda, PSE, tarjetas), transferencia directa o Airtm.',
            },
            {
              q: '¿Puedo tener mi propio dominio (.com)?',
              a: 'Sí. Arrancas con tu enlace corto (/tu-negocio) y cuando quieras conectas tu propio dominio independiente.',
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
          <span className="font-bold text-stone-700">{platform.appName} • Plataforma SaaS</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/demo" className="hover:text-orange-600">
              Demo en vivo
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

      {/* Botón flotante de WhatsApp */}
      <a
        href={buildSalesWaUrl()}
        target="_blank"
        rel="noreferrer"
        onClick={() => trackPixelEvent('Lead', { content_name: 'WhatsApp Flotante' })}
        className="fixed right-5 bottom-5 z-40 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white shadow-xl transition hover:scale-105 hover:bg-emerald-500"
      >
        <MessageCircle className="h-4 w-4" /> WhatsApp Ventas
      </a>

      {/* Modal de Compra / Contacto en 3 Pasos (Sin cuenta obligatoria, sin desplegables) */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  Sin cuenta obligatoria
                </span>
                <h3 className="mt-1 text-lg font-black text-stone-900">
                  {modalMode === 'buy'
                    ? `Activar ${platform.appName}`
                    : 'Solicitar contacto / asesoría'}
                </h3>
                <p className="text-xs text-stone-500">
                  Plan mensual {formatCOP(price)} COP • 0% comisiones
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
                    ¡Paso 3: Completa tu activación!
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    Registramos a <strong>{leadForm.businessName}</strong>. Usa el medio elegido:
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
                    `Hola! Quiero activar ${platform.appName} (${formatCOP(price)}/mes) para "${leadForm.businessName}" (${leadForm.city || 'Colombia'}). Medio elegido: ${payChoice.toUpperCase()}. Mi WhatsApp: ${leadForm.phone}.`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white hover:bg-emerald-500"
                >
                  <MessageCircle className="h-4 w-4" /> Enviar comprobante / Activar por WhatsApp
                </a>
              </div>
            ) : (
              <form onSubmit={handleLeadSubmit} className="mt-4 space-y-4">
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-stone-800">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[10px] text-white">
                      1
                    </span>
                    Datos de tu restaurante
                  </p>
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      required
                      value={leadForm.businessName}
                      onChange={(e) => setLeadForm({ ...leadForm, businessName: e.target.value })}
                      placeholder="Nombre de tu restaurante / negocio *"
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
                    Elige cómo quieres pagar o activar
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {cfg.enableWompi && (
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
                    {cfg.enableTransfer && (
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
                    {cfg.enableAirtm && (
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
                        💬 WhatsApp
                        <span className="block text-[10px] font-normal text-stone-500">
                          Asesoría primero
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
                  {submitting
                    ? 'Procesando...'
                    : `Continuar (${formatCOP(price)}/mes)`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
