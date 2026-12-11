import { Lock, Mail } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { apiFetch, setStoredToken } from '../lib/api';
import { initNativePushIfAvailable } from '../lib/nativePush';
import type { AuthUser } from '../types';

export function LoginPage() {
  const navigate = useNavigate();
  const push = usePushNotifications();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

      // Solicitar permisos de notificación al iniciar sesión (Android / iOS / Web)
      if (res.user.role !== 'superadmin') {
        initNativePushIfAvailable()
          .then((isNative) => {
            if (!isNative && push.supported) {
              return push.subscribe({ role: 'admin' });
            }
          })
          .catch(() => {});
      }

      if (res.user.role === 'superadmin') navigate('/superadmin');
      else if (res.user.role === 'cook') navigate('/cocina');
      else if (res.user.role === 'waiter') navigate('/mesero');
      else if (res.user.role === 'driver') navigate('/repartidor');
      else if (res.user.role === 'cashier') navigate('/caja');
      else navigate('/admin/resumen');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-50 p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-sm ring-1 ring-stone-200">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-600 text-lg font-black text-white">
            MD
          </div>
          <h1 className="text-xl font-extrabold text-stone-900">Panel Administrativo</h1>
          <p className="mt-1 text-xs text-stone-500">Ingresa para gestionar tu menú y pedidos</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <Mail className="absolute top-3 left-3.5 h-4 w-4 text-stone-400" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Correo electrónico"
              className="w-full rounded-xl border border-stone-200 py-2.5 pr-4 pl-10 text-sm focus:border-orange-500 focus:outline-none"
            />
          </div>

          <div className="relative">
            <Lock className="absolute top-3 left-3.5 h-4 w-4 text-stone-400" />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Contraseña"
              className="w-full rounded-xl border border-stone-200 py-2.5 pr-4 pl-10 text-sm focus:border-orange-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-orange-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-orange-700 disabled:opacity-60"
          >
            {loading ? 'Ingresando...' : 'Iniciar sesión'}
          </button>
        </form>
      </div>
    </div>
  );
}
