import {
  Bell,
  BellRing,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Smartphone,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BackButton } from '../../components/BackButton';
import { PushAutoPrompt } from '../../components/PushAutoPrompt';
import { usePushNotifications } from '../../hooks/usePushNotifications';
import { apiFetch, setStoredToken } from '../../lib/api';
import type { AuthUser } from '../../types';

export function AdminLayout() {
  const navigate = useNavigate();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tenant, setTenant] = useState<{ id: string; slug: string; name: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const push = usePushNotifications();

  useEffect(() => {
    apiFetch<{ user: AuthUser; tenant: typeof tenant }>('/api/auth/me')
      .then((res) => {
        if (!['owner', 'manager', 'superadmin'].includes(res.user.role)) {
          if (res.user.role === 'cook') navigate('/cocina', { replace: true });
          else if (res.user.role === 'waiter') navigate('/mesero', { replace: true });
          else if (res.user.role === 'driver') navigate('/repartidor', { replace: true });
          else if (res.user.role === 'cashier') navigate('/caja', { replace: true });
          return;
        }
        setUser(res.user);
        setTenant(res.tenant);
      })
      .catch(() => {
        navigate('/login');
      })
      .finally(() => setLoading(false));
  }, [navigate]);

  async function handleLogout() {
    setStoredToken(null);
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    window.location.replace('/login');
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-20 sm:pb-8">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <BackButton fallbackTo="/admin/resumen" />
            <div>
              <p className="text-sm font-extrabold text-stone-900">
                {tenant?.name || 'Panel Admin'}
              </p>
              <p className="text-xs text-stone-500">{user?.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {push.supported && (
              <button
                type="button"
                disabled={push.loading}
                onClick={() => push.subscribe({ role: 'admin', tenantSlug: tenant?.slug })}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  push.subscribed
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : 'bg-orange-600 text-white shadow-xs hover:bg-orange-700'
                }`}
              >
                {push.subscribed ? (
                  <>
                    <BellRing className="h-3.5 w-3.5" /> Alertas activas
                  </>
                ) : (
                  <>
                    <Bell className="h-3.5 w-3.5" /> Activar Push
                  </>
                )}
              </button>
            )}

            {tenant?.slug && (
              <Link
                to={`/m/${tenant.slug}`}
                target="_blank"
                className="hidden items-center gap-1 rounded-xl bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-200 sm:inline-flex"
              >
                Ver menú <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            )}

            <Link
              to="/descargar"
              title="Descargar App Android / iOS"
              className="inline-flex items-center gap-1 rounded-xl bg-stone-100 px-2.5 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-200"
            >
              <Smartphone className="h-3.5 w-3.5 text-orange-600" />
              <span className="hidden sm:inline">App</span>
            </Link>

            {user?.role === 'superadmin' && (
              <Link
                to="/superadmin"
                className="inline-flex items-center gap-1 rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-bold text-white"
              >
                <ShieldCheck className="h-3.5 w-3.5" /> Superadmin
              </Link>
            )}

            <button
              type="button"
              onClick={handleLogout}
              title="Cerrar sesión"
              className="inline-flex items-center gap-1 rounded-xl bg-stone-100 px-2.5 py-1.5 text-xs font-bold text-stone-700 hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-3.5 w-3.5" /> Salir
            </button>
          </div>
        </div>

        {push.error && (
          <div className="bg-red-50 px-4 py-1.5 text-center text-xs text-red-700">
            {push.error}
          </div>
        )}

        {/* Navegación desktop */}
        <nav className="mx-auto hidden max-w-5xl gap-1 px-4 pb-2 sm:flex">
          <NavLink
            to="/admin/resumen"
            className={({ isActive }) =>
              `flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                isActive ? 'bg-orange-50 text-orange-700' : 'text-stone-600 hover:bg-stone-100'
              }`
            }
          >
            <LayoutDashboard className="h-4 w-4" /> Resumen & QR
          </NavLink>
          <NavLink
            to="/admin/pedidos"
            className={({ isActive }) =>
              `flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                isActive ? 'bg-orange-50 text-orange-700' : 'text-stone-600 hover:bg-stone-100'
              }`
            }
          >
            <ClipboardList className="h-4 w-4" /> Pedidos
          </NavLink>
          <NavLink
            to="/admin/catalogo"
            className={({ isActive }) =>
              `flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                isActive ? 'bg-orange-50 text-orange-700' : 'text-stone-600 hover:bg-stone-100'
              }`
            }
          >
            <UtensilsCrossed className="h-4 w-4" /> Catálogo
          </NavLink>
          <NavLink
            to="/admin/clientes"
            className={({ isActive }) =>
              `flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                isActive ? 'bg-orange-50 text-orange-700' : 'text-stone-600 hover:bg-stone-100'
              }`
            }
          >
            <Users className="h-4 w-4" /> Clientes
          </NavLink>
          <NavLink
            to="/admin/personal"
            className={({ isActive }) =>
              `flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                isActive ? 'bg-orange-50 text-orange-700' : 'text-stone-600 hover:bg-stone-100'
              }`
            }
          >
            <ShieldCheck className="h-4 w-4" /> Personal
          </NavLink>
          <NavLink
            to="/admin/notificaciones"
            className={({ isActive }) =>
              `flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                isActive ? 'bg-orange-50 text-orange-700' : 'text-stone-600 hover:bg-stone-100'
              }`
            }
          >
            <Bell className="h-4 w-4" /> Push
          </NavLink>
          <NavLink
            to="/admin/ajustes"
            className={({ isActive }) =>
              `flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                isActive ? 'bg-orange-50 text-orange-700' : 'text-stone-600 hover:bg-stone-100'
              }`
            }
          >
            <Settings className="h-4 w-4" /> Ajustes
          </NavLink>
          <div className="ml-auto flex items-center gap-1">
            <Link to="/caja" className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700">
              💵 Caja
            </Link>
            <Link to="/cocina" className="rounded-lg bg-stone-100 px-2.5 py-1.5 text-[11px] font-bold text-stone-700">
              🍳 Cocina
            </Link>
            <Link to="/mesero" className="rounded-lg bg-stone-100 px-2.5 py-1.5 text-[11px] font-bold text-stone-700">
              📝 Mesas
            </Link>
            <Link to="/repartidor" className="rounded-lg bg-stone-100 px-2.5 py-1.5 text-[11px] font-bold text-stone-700">
              🛵 Reparto
            </Link>
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl p-4">
        <PushAutoPrompt tenantSlug={tenant?.slug} />
        <Outlet />
      </main>

      {/* Navegación móvil inferior */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-stone-200 bg-white sm:hidden">
        <NavLink
          to="/admin/resumen"
          className={({ isActive }) =>
            `flex flex-col items-center gap-1 py-2 text-[10px] font-bold ${
              isActive ? 'text-orange-600' : 'text-stone-500'
            }`
          }
        >
          <LayoutDashboard className="h-4 w-4" /> Resumen
        </NavLink>
        <NavLink
          to="/admin/pedidos"
          className={({ isActive }) =>
            `flex flex-col items-center gap-1 py-2 text-[10px] font-bold ${
              isActive ? 'text-orange-600' : 'text-stone-500'
            }`
          }
        >
          <ClipboardList className="h-4 w-4" /> Pedidos
        </NavLink>
        <NavLink
          to="/admin/catalogo"
          className={({ isActive }) =>
            `flex flex-col items-center gap-1 py-2 text-[10px] font-bold ${
              isActive ? 'text-orange-600' : 'text-stone-500'
            }`
          }
        >
          <UtensilsCrossed className="h-4 w-4" /> Catálogo
        </NavLink>
        <NavLink
          to="/admin/clientes"
          className={({ isActive }) =>
            `flex flex-col items-center gap-1 py-2 text-[10px] font-bold ${
              isActive ? 'text-orange-600' : 'text-stone-500'
            }`
          }
        >
          <Users className="h-4 w-4" /> Clientes
        </NavLink>
        <NavLink
          to="/admin/ajustes"
          className={({ isActive }) =>
            `flex flex-col items-center gap-1 py-2 text-[10px] font-bold ${
              isActive ? 'text-orange-600' : 'text-stone-500'
            }`
          }
        >
          <Settings className="h-4 w-4" /> Ajustes
        </NavLink>
      </nav>
    </div>
  );
}
