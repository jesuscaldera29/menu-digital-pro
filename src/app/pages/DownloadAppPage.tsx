import {
  Apple,
  Bell,
  CheckCircle2,
  Download,
  ExternalLink,
  Laptop,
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

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function DownloadAppPage() {
  const push = usePushNotifications();
  const [branding, setBranding] = useState<PlatformBranding>({
    appName: 'Menú Digital Pro',
    logoUrl: null,
    apkUrl: null,
    apkVersion: '1.1.5',
  });
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedOk, setInstalledOk] = useState(false);

  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  useEffect(() => {
    apiFetch<PlatformBranding>('/api/public/platform')
      .then((res) => setBranding(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  async function handleInstallDesktopOrPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setInstalledOk(true);
      setInstallPrompt(null);
    }
  }

  return (
    <div className="min-h-screen bg-stone-100 px-4 py-6 pb-20 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-5xl space-y-6">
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
                Instalar App • {branding.appName}
              </h1>
              <p className="text-xs text-stone-300 sm:text-sm">
                Android (APK), iPhone/iPad (PWA) y Computador (Windows / Mac) con alertas push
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

        {/* Tarjetas Android, iOS y PC */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {/* Android APK */}
          <section className="flex flex-col justify-between rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200/80">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                  <Smartphone className="h-3.5 w-3.5" /> Android APK
                </span>
                <span className="text-xs font-bold text-stone-400">
                  v{branding.apkVersion || '1.1.5'}
                </span>
              </div>

              <h2 className="mt-4 text-lg font-black text-stone-900">
                App Nativa Android (.apk)
              </h2>
              <p className="mt-1 text-sm text-stone-600">
                Para celulares y tablets Android de dueños, meseros, cocina, caja y repartidores.
              </p>

              <ul className="mt-4 space-y-2 text-xs text-stone-600">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  Solicita permisos de notificaciones y micrófono al abrir.
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  Control por voz en Cocina KDS y botón atrás nativo.
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  Abre directo según el rol del usuario.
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
                  <Download className="h-4 w-4" /> Descargar APK (v{branding.apkVersion})
                </a>
              ) : (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  Próximamente disponible para descarga directa.
                </div>
              )}
              <p className="text-center text-[11px] text-stone-400">
                Activa “Permitir desde esta fuente” si Android lo solicita.
              </p>
            </div>
          </section>

          {/* iOS PWA */}
          <section className="flex flex-col justify-between rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200/80">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-full bg-stone-900 px-3 py-1 text-xs font-extrabold text-white">
                  <Apple className="h-3.5 w-3.5" /> iPhone / iPad
                </span>
                {isIOS && (
                  <span className="text-xs font-bold text-orange-600">
                    {isStandalone ? 'Ya instalada' : 'iOS'}
                  </span>
                )}
              </div>

              <h2 className="mt-4 text-lg font-black text-stone-900">
                Instalar en Inicio (PWA)
              </h2>
              <p className="mt-1 text-sm text-stone-600">
                En iOS 16.4+ funciona como app nativa con notificaciones push en segundo plano:
              </p>

              <ol className="mt-4 space-y-2 text-xs text-stone-700">
                <li className="flex items-start gap-2 rounded-xl bg-stone-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-600 text-[11px] font-black text-white">
                    1
                  </span>
                  <span>
                    Abre esta web en <strong>Safari</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2 rounded-xl bg-stone-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-600 text-[11px] font-black text-white">
                    2
                  </span>
                  <span>
                    Toca <Share className="inline h-3.5 w-3.5 text-blue-600" />{' '}
                    <strong>Compartir</strong> abajo.
                  </span>
                </li>
                <li className="flex items-start gap-2 rounded-xl bg-stone-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-600 text-[11px] font-black text-white">
                    3
                  </span>
                  <span>
                    Elige <PlusSquare className="inline h-3.5 w-3.5 text-stone-800" />{' '}
                    <strong>“Agregar a inicio”</strong>.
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
                  className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-extrabold transition ${
                    push.subscribed
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      : 'bg-orange-600 text-white hover:bg-orange-700'
                  }`}
                >
                  <Bell className="h-4 w-4" />
                  {push.subscribed ? 'Push activado' : 'Activar notificaciones aquí'}
                </button>
              )}
              {push.error && (
                <p className="text-center text-xs font-semibold text-red-600">{push.error}</p>
              )}
            </div>
          </section>

          {/* PC / Escritorio (Windows, Mac, Tablet Web) */}
          <section className="flex flex-col justify-between rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200/80">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-full bg-blue-100 px-3 py-1 text-xs font-extrabold text-blue-800">
                  <Laptop className="h-3.5 w-3.5" /> PC / Tablet
                </span>
                <span className="text-xs font-bold text-stone-400">Windows / Mac</span>
              </div>

              <h2 className="mt-4 text-lg font-black text-stone-900">
                App de Escritorio (PWA)
              </h2>
              <p className="mt-1 text-sm text-stone-600">
                Ideal para Caja, Cocina o Administración en computador o tablet sin abrir pestañas:
              </p>

              <ol className="mt-4 space-y-2 text-xs text-stone-700">
                <li className="flex items-start gap-2 rounded-xl bg-stone-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-black text-white">
                    1
                  </span>
                  <span>
                    Abre en <strong>Google Chrome</strong> o <strong>Microsoft Edge</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2 rounded-xl bg-stone-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-black text-white">
                    2
                  </span>
                  <span>
                    Haz clic en el ícono <strong>Instalar</strong> en la barra de direcciones (arriba
                    a la derecha) o en el botón de abajo.
                  </span>
                </li>
              </ol>
            </div>

            <div className="mt-6 space-y-2">
              {installPrompt ? (
                <button
                  type="button"
                  onClick={handleInstallDesktopOrPwa}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-stone-800"
                >
                  <Download className="h-4 w-4" /> Instalar en este dispositivo
                </button>
              ) : installedOk ? (
                <div className="rounded-2xl bg-emerald-50 p-3 text-center text-xs font-bold text-emerald-700">
                  ✅ App instalada correctamente
                </div>
              ) : (
                <div className="rounded-2xl bg-stone-100 p-3 text-center text-xs font-semibold text-stone-600">
                  Usa el menú del navegador → <strong>Instalar {branding.appName}</strong>
                </div>
              )}
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-stone-400">
                <ShieldCheck className="h-3.5 w-3.5" /> Incluye notificaciones y voz en Cocina
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
