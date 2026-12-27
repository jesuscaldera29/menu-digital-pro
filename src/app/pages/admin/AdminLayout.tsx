import { Capacitor } from '@capacitor/core';
import {
  Bell,
  BellRing,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Smartphone,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { EpicLoader } from '../../components/EpicLoader';
import { PushAutoPrompt } from '../../components/PushAutoPrompt';
import { usePushNotifications } from '../../hooks/usePushNotifications';
import { apiFetch, logoutStaffSession } from '../../lib/api';
import {
  areNativeNotificationsEnabled,
  initNativePushIfAvailable,
  openNativeNotificationSettings,
} from '../../lib/nativePush';
import type { AuthUser } from '../../types';

export function AdminLayout() {
  const navigate = useNavigate();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tenant, setTenant] = useState<{ id: string; slug: string; name: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isNative = Capacitor.isNativePlatform();
  const [nativeAlertsOk, setNativeAlertsOk] = useState(() => areNativeNotificationsEnabled());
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
    await logoutStaffSession();
    window.location.replace('/login');
  }

  if (loading) {
    return (
      <EpicLoader
        variant="splash"
        title="Abriendo Panel Administrativo..."
        subtitle="Cargando tu negocio en tiempo real"
      />
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-20 sm:pb-8">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú completo"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-stone-100 text-stone-700 transition hover:bg-stone-200 active:scale-95 sm:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-sm font-extrabold text-stone-900">
                {tenant?.name || 'Panel Admin'}
              </p>
              <p className="text-xs text-stone-500">{user?.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isNative ? (
              <button
                type="button"
                onClick={() => {
                  if (nativeAlertsOk) {
                    openNativeNotificationSettings();
                  } else {
                    initNativePushIfAvailable().then(() =>
                      setTimeout(() => setNativeAlertsOk(areNativeNotificationsEnabled()), 1200),
                    );
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  nativeAlertsOk
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : 'bg-orange-600 text-white shadow-xs hover:bg-orange-700'
                }`}
              >
                {nativeAlertsOk ? (
                  <>
                    <BellRing className="h-3.5 w-3.5" /> Alertas activas
                  </>
                ) : (
                  <>
                    <Bell className="h-3.5 w-3.5" /> Activar alertas
                  </>
                )}
              </button>
            ) : (
              push.supported && (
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
              )
            )}

            {tenant?.slug && (
              <Link
                to={`/${tenant.slug}`}
                target="_blank"
                className="hidden items-center gap-1 rounded-xl bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-200 sm:inline-flex"
              >
                Ver menú <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            )}

            <Link
              to="/descargar"
              title="Descargar App Android / iOS"
              className="hidden items-center gap-1 rounded-xl bg-stone-100 px-2.5 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-200 sm:inline-flex"
            >
              <Smartphone className="h-3.5 w-3.5 text-orange-600" />
              <span>App</span>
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
            <LayoutDashboard className="h-4 w-4" /> Resumen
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
          {user?.role === 'superadmin' && (
            <NavLink
              to="/admin/prospectos"
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  isActive ? 'bg-orange-50 text-orange-700' : 'text-stone-600 hover:bg-stone-100'
                }`
              }
            >
              <Users className="h-4 w-4" /> Agente comercial
            </NavLink>
          )}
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

      {/* Drawer lateral móvil con TODAS las funciones de PC */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex sm:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col justify-between overflow-y-auto bg-white p-5 shadow-2xl">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <div>
                  <p className="text-sm font-black text-stone-900">
                    {tenant?.name || 'Panel Admin'}
                  </p>
                  <p className="text-[11px] text-stone-500">{user?.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl bg-stone-100 p-2 text-stone-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wider text-stone-400">
                  Administración
                </p>
                <div className="space-y-1">
                  {[
                    { to: '/admin/resumen', icon: LayoutDashboard, label: 'Resumen & QR' },
                    { to: '/admin/pedidos', icon: ClipboardList, label: 'Pedidos' },
                    { to: '/admin/catalogo', icon: UtensilsCrossed, label: 'Catálogo' },
                    { to: '/admin/clientes', icon: Users, label: 'Clientes' },
                    ...(user?.role === 'superadmin' ? [{ to: '/admin/prospectos', icon: Users, label: 'Agente comercial' }] : []),
                    { to: '/admin/personal', icon: ShieldCheck, label: 'Personal y Roles' },
                    { to: '/admin/notificaciones', icon: Bell, label: 'Notificaciones Push' },
                    { to: '/admin/ajustes', icon: Settings, label: 'Ajustes del Negocio' },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileMenuOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold ${
                            isActive
                              ? 'bg-orange-50 text-orange-700'
                              : 'text-stone-700 hover:bg-stone-100'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4" /> {item.label}
                      </NavLink>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wider text-stone-400">
                  Operación en Vivo
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/caja"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-700"
                  >
                    💵 Caja
                  </Link>
                  <Link
                    to="/cocina"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl bg-stone-100 px-3 py-2.5 text-xs font-bold text-stone-800"
                  >
                    🍳 Cocina
                  </Link>
                  <Link
                    to="/mesero"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl bg-stone-100 px-3 py-2.5 text-xs font-bold text-stone-800"
                  >
                    📝 Mesas
                  </Link>
                  <Link
                    to="/repartidor"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl bg-stone-100 px-3 py-2.5 text-xs font-bold text-stone-800"
                  >
                    🛵 Reparto
                  </Link>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-stone-100 pt-3">
                {tenant?.slug && (
                  <Link
                    to={`/${tenant.slug}`}
                    target="_blank"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-between rounded-xl bg-orange-50 px-3 py-2.5 text-xs font-bold text-orange-700"
                  >
                    <span>Ver menú público</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                )}
                <Link
                  to="/descargar"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 rounded-xl bg-stone-100 px-3 py-2.5 text-xs font-bold text-stone-700"
                >
                  <Smartphone className="h-4 w-4 text-orange-600" /> Descargar App (Android / iOS)
                </Link>
                {user?.role === 'superadmin' && (
                  <Link
                    to="/superadmin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl bg-stone-900 px-3 py-2.5 text-xs font-bold text-white"
                  >
                    <ShieldCheck className="h-4 w-4 text-orange-400" /> Panel Superadmin
                  </Link>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-red-50 py-3 text-xs font-extrabold text-red-700"
            >
              <LogOut className="h-4 w-4" /> Cerrar sesión
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
