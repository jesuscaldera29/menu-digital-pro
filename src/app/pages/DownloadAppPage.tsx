import {
  Apple,
  Bell,
  CheckCircle2,
  Download,
  ExternalLink,
  PlusSquare,
  Share,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BackButton } from '../components/BackButton';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { apiFetch } from '../lib/api';

interface PlatformBranding {
  appName: string;
  logoUrl: string | null;
  apkUrl: string | null;
  apkVersion: string;
}

export function DownloadAppPage() {
  const push = usePushNotifications();
  const [branding, setBranding] = useState<PlatformBranding>({
    appName: 'Menú Digital Pro',
    logoUrl: null,
    apkUrl: null,
    apkVersion: '1.1.0',
  });

  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  useEffect(() => {
    apiFetch<PlatformBranding>('/api/public/platform')
      .then((res) => setBranding(res))
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-stone-100 px-4 py-6 pb-20 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-br from-stone-950 via-stone-900 to-orange-950 p-6 text-white shadow-sm">
          <div className="flex items-center gap-3.5">
            <BackButton fallbackTo="/login" variant="glass" />
            {branding.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={branding.appName}
                className="h-12 w-12 rounded-2xl bg-white object-contain p-1 shadow-sm"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500 text-lg font-black text-white shadow-sm">
                MD
              </div>
            )}
            <div>
              <h1 className="text-xl font-black tracking-tight sm:text-2xl">
                Descargar App • {branding.appName}
              </h1>
              <p className="text-xs text-stone-300 sm:text-sm">
                Android (APK) e iOS (PWA en pantalla de inicio) con alertas push en tiempo real
              </p>
            </div>
          </div>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-xs font-extrabold text-white backdrop-blur-sm transition hover:bg-white/25"
          >
            Ir a Iniciar Sesión <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </header>

        {/* Tarjetas Android e iOS */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Android APK */}
          <section className="flex flex-col justify-between rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200/80">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                  <Smartphone className="h-3.5 w-3.5" /> Android APK
                </span>
                <span className="text-xs font-bold text-stone-400">
                  Versión {branding.apkVersion || '1.1.0'}
                </span>
              </div>

              <h2 className="mt-4 text-lg font-black text-stone-900">
                App Nativa Android (.apk)
              </h2>
              <p className="mt-1 text-sm text-stone-600">
                Ideal para dueños, meseros, cocina (con control por voz), caja y repartidores.
              </p>

              <ul className="mt-4 space-y-2 text-xs text-stone-600">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  Notificaciones push en primer y segundo plano (canal de alta prioridad).
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  Control por voz en Cocina KDS y botón atrás nativo.
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  Acceso directo al panel según el rol del usuario que inicia sesión.
                </li>
              </ul>
            </div>

            <div className="mt-6 space-y-2.5">
              {branding.apkUrl ? (
                <a
                  href={branding.apkUrl}
                  download="menu-digital-pro.apk"
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-500"
                >
                  <Download className="h-4 w-4" /> Descargar APK Android (v{branding.apkVersion})
                </a>
              ) : (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
                  <p className="font-bold">APK pendiente por subir</p>
                  <p className="mt-0.5">
                    El Superadmin puede subir el archivo <code>.apk</code> desde su panel para
                    habilitar la descarga directa aquí. Mientras tanto, puedes instalarla desde
                    Chrome con <strong>“Agregar a pantalla de inicio”</strong>.
                  </p>
                </div>
              )}
              <p className="text-center text-[11px] text-stone-400">
                Si Android pregunta, activa “Permitir desde esta fuente” para instalar.
              </p>
            </div>
          </section>

          {/* iOS PWA */}
          <section className="flex flex-col justify-between rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200/80">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-full bg-stone-900 px-3 py-1 text-xs font-extrabold text-white">
                  <Apple className="h-3.5 w-3.5" /> iPhone / iPad (iOS)
                </span>
                {isIOS && (
                  <span className="text-xs font-bold text-orange-600">
                    {isStandalone ? 'Ya instalada' : 'Detectado iOS'}
                  </span>
                )}
              </div>

              <h2 className="mt-4 text-lg font-black text-stone-900">
                Instalar en Inicio (PWA con Push)
              </h2>
              <p className="mt-1 text-sm text-stone-600">
                En iOS 16.4 o superior funciona exactamente igual que una app nativa y recibe
                notificaciones push reales:
              </p>

              <ol className="mt-4 space-y-2.5 text-xs text-stone-700">
                <li className="flex items-start gap-2.5 rounded-xl bg-stone-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-600 text-[11px] font-black text-white">
                    1
                  </span>
                  <span>
                    Abre esta página en <strong>Safari</strong> (no dentro de WhatsApp o Instagram).
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl bg-stone-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-600 text-[11px] font-black text-white">
                    2
                  </span>
                  <span className="flex items-center gap-1 flex-wrap">
                    Toca el botón <Share className="inline h-3.5 w-3.5 text-blue-600" />{' '}
                    <strong>Compartir</strong> en la barra inferior de Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl bg-stone-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-600 text-[11px] font-black text-white">
                    3
                  </span>
                  <span className="flex items-center gap-1 flex-wrap">
                    Elige <PlusSquare className="inline h-3.5 w-3.5 text-stone-800" />{' '}
                    <strong>“Agregar a inicio”</strong> y abre la app desde el nuevo ícono para
                    activar notificaciones push.
                  </span>
                </li>
              </ol>
            </div>

            <div className="mt-6 space-y-2">
              {push.supported && (
                <button
                  type="button"
                  disabled={push.loading}
                  onClick={() => push.subscribe({ role: 'admin' })}
                  className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-extrabold transition ${
                    push.subscribed
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      : 'bg-orange-600 text-white hover:bg-orange-700'
                  }`}
                >
                  <Bell className="h-4 w-4" />
                  {push.subscribed
                    ? 'Notificaciones Push activadas'
                    : push.loading
                      ? 'Activando...'
                      : 'Activar notificaciones en este dispositivo'}
                </button>
              )}
              {push.error && (
                <p className="text-center text-xs font-semibold text-red-600">{push.error}</p>
              )}
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-stone-400">
                <ShieldCheck className="h-3.5 w-3.5" /> Mismas funciones: Admin, Mesero, Cocina,
                Caja y Repartidor
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
