import {
  AlertCircle,
  ChefHat,
  CreditCard,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  QrCode,
  ShieldCheck,
  Truck,
  UtensilsCrossed,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EpicLoader } from '../components/EpicLoader';
import { usePushNotifications } from '../hooks/usePushNotifications';
import {
  apiFetch,
  getLastLoginEmail,
  getStoredToken,
  setLastLoginEmail,
  setStoredToken,
} from '../lib/api';
import { initNativePushIfAvailable } from '../lib/nativePush';
import type { AuthUser } from '../types';

const ROLE_HIGHLIGHTS = [
  { icon: ShieldCheck, label: 'Administración', desc: 'Catálogo, QR y métricas' },
  { icon: UtensilsCrossed, label: 'Meseros', desc: 'Mesas y pedidos en vivo' },
  { icon: ChefHat, label: 'Cocina KDS', desc: 'Comandas y control por voz' },
  { icon: CreditCard, label: 'Caja', desc: 'Cobros sincronizados' },
  { icon: Truck, label: 'Repartidores', desc: 'Entregas a domicilio' },
  { icon: QrCode, label: 'Menú QR', desc: 'Pedidos sin fricción' },
];

export function LoginPage() {
  const navigate = useNavigate();
  const push = usePushNotifications();
  const [email, setEmail] = useState(() => getLastLoginEmail());
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [checkingSession, setCheckingSession] = useState(() => Boolean(getStoredToken()));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [branding, setBranding] = useState<{ appName: string; logoUrl: string | null }>({
    appName: 'Menú Digital Pro',
    logoUrl: null,
  });

  useEffect(() => {
    document.title = `Iniciar sesión — ${branding.appName}`;
  }, [branding.appName]);

  useEffect(() => {
    apiFetch<{ appName: string; logoUrl: string | null }>('/api/public/platform')
      .then((res) => setBranding(res))
      .catch(() => {});
  }, []);

  const redirectByRole = useCallback(
    (role: AuthUser['role']) => {
      if (role === 'superadmin') navigate('/superadmin', { replace: true });
      else if (role === 'cook') navigate('/cocina', { replace: true });
      else if (role === 'waiter') navigate('/mesero', { replace: true });
      else if (role === 'driver') navigate('/repartidor', { replace: true });
      else if (role === 'cashier') navigate('/caja', { replace: true });
      else navigate('/admin/resumen', { replace: true });
    },
    [navigate],
  );

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;
    apiFetch<{ user: AuthUser }>('/api/auth/me')
      .then((res) => {
        if (res.user) {
          setLastLoginEmail(res.user.email || '');
          redirectByRole(res.user.role);
        } else {
          setCheckingSession(false);
        }
      })
      .catch(() => {
        setStoredToken(null);
        setCheckingSession(false);
      });
  }, [redirectByRole]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ user: AuthUser; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setStoredToken(res.token);
      setLastLoginEmail(res.user.email || email);

      // Solicitar permisos de notificación y micrófono solo después de iniciar sesión
      initNativePushIfAvailable()
        .then((isNative) => {
          if (!isNative && res.user.role !== 'superadmin' && push.supported) {
            return push.subscribe({ role: 'admin' });
          }
        })
        .catch(() => {});

      redirectByRole(res.user.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  }

  if (checkingSession) {
    return (
      <EpicLoader
        variant="splash"
        title="Recuperando tu sesión..."
        subtitle="Entrando a tu panel"
      />
    );
  }

  return (
    <div className="min-h-screen bg-stone-100 lg:grid lg:grid-cols-12">
      {/* Panel visual izquierdo (Desktop) / Encabezado compacto (Móvil) */}
      <div className="relative overflow-hidden bg-gradient-to-br from-stone-950 via-stone-900 to-orange-950 px-6 py-8 text-white lg:col-span-6 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:col-span-7">
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-orange-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-amber-500/10 blur-3xl" />

        <div className="relative z-10 mx-auto max-w-xl lg:mx-0">
          <div className="inline-flex items-center gap-2.5 rounded-2xl bg-white/10 px-3.5 py-2 backdrop-blur-sm">
            {branding.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={branding.appName}
                className="h-9 w-9 rounded-xl bg-white object-contain p-0.5 shadow-sm"
              />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-500 text-sm font-black text-white shadow-sm">
                MD
              </span>
            )}
            <span className="text-sm font-extrabold tracking-tight">{branding.appName}</span>
          </div>

          <h1 className="mt-5 text-2xl font-black tracking-tight sm:text-3xl lg:mt-10 lg:text-4xl">
            Control total de tu restaurante en tiempo real
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-stone-300 lg:text-base">
            Acceso unificado para dueños, administradores, meseros, cocina, caja y repartidores
            con alertas instantáneas.
          </p>
        </div>

        <div className="relative z-10 mt-6 hidden grid-cols-2 gap-3 sm:grid-cols-3 lg:grid">
          {ROLE_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="rounded-2xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-xs transition hover:bg-white/10"
              >
                <Icon className="h-5 w-5 text-orange-400" />
                <p className="mt-2 text-xs font-extrabold text-white">{item.label}</p>
                <p className="mt-0.5 text-[11px] text-stone-400">{item.desc}</p>
              </div>
            );
          })}
        </div>

        <p className="relative z-10 hidden text-xs text-stone-400 lg:block">
          Plataforma SaaS Multi-Negocio • Pedidos QR, Web y App Android
        </p>
      </div>

      {/* Formulario de acceso */}
      <div className="flex items-center justify-center px-4 py-8 sm:px-6 lg:col-span-6 lg:p-12 xl:col-span-5">
        <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl shadow-stone-900/5 ring-1 ring-stone-200/80 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            {branding.logoUrl && (
              <img
                src={branding.logoUrl}
                alt={branding.appName}
                className="h-12 w-12 shrink-0 rounded-2xl border border-stone-200 bg-white object-contain p-1 shadow-xs"
              />
            )}
            <div>
              <h2 className="text-2xl font-black tracking-tight text-stone-900">Iniciar sesión</h2>
              <p className="mt-0.5 text-sm text-stone-500">
                Ingresa con tu correo y contraseña para ir a tu panel
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-stone-600"
              >
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ejemplo@tunegocio.com"
                  className="w-full rounded-xl border border-stone-200 bg-stone-50/50 py-3 pr-4 pl-10 text-sm text-stone-900 transition focus:border-orange-500 focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-stone-600"
              >
                Contraseña
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-stone-200 bg-stone-50/50 py-3 pr-11 pl-10 text-sm text-stone-900 transition focus:border-orange-500 focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-3.5 text-sm font-extrabold text-white shadow-md shadow-orange-600/20 transition hover:bg-orange-700 active:scale-[0.99] disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Ingresando...
                </>
              ) : (
                'Iniciar sesión'
              )}
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-4 text-xs text-stone-500">
            <Link to="/descargar" className="font-bold text-stone-700 hover:text-orange-600">
              📱 Descargar App (Android / iOS)
            </Link>
            <Link to="/demo" className="font-bold text-orange-600 hover:underline">
              Ver menú demo →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
