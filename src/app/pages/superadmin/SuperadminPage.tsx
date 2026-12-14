import { Building2, ExternalLink, Globe, LogOut, Plus, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch, setStoredToken } from '../../lib/api';
import { formatCOP } from '../../lib/format';

interface TenantFeatures {
  whatsappOrders: boolean;
  liveTracking: boolean;
  tableQr: boolean;
  kds: boolean;
  waiter: boolean;
  driver: boolean;
  cashier: boolean;
  welcomeHub: boolean;
}

const FEATURE_LABELS: Array<{ key: keyof TenantFeatures; label: string }> = [
  { key: 'welcomeHub', label: '🏠 Hub Bienvenida' },
  { key: 'whatsappOrders', label: '💬 WhatsApp' },
  { key: 'liveTracking', label: '🔎 Tracking vivo' },
  { key: 'tableQr', label: '🍽️ QR Mesas' },
  { key: 'kds', label: '🍳 Cocina KDS' },
  { key: 'waiter', label: '📝 Meseros' },
  { key: 'driver', label: '🛵 Repartidor' },
  { key: 'cashier', label: '💵 Caja/Cobro' },
];

interface TenantRow {
  id: string;
  slug: string;
  customDomain: string | null;
  name: string;
  whatsappNumber: string;
  plan: string;
  isActive: boolean;
  tableCount?: number;
  featuresJson?: string;
  ordersCount: number;
  revenueCop: number;
}

export function SuperadminPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<{
    totalTenants: number;
    activeTenants: number;
    totalOrders: number;
    totalRevenueCop: number;
  } | null>(null);
  const [tenants, setTenants] = useState<TenantRow[]>([]);
  const [form, setForm] = useState({
    name: '',
    slug: '',
    customDomain: '',
    whatsappNumber: '',
    plan: 'pro' as 'free' | 'pro' | 'enterprise',
    ownerEmail: '',
    ownerPassword: '',
  });
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(() => {
    Promise.all([
      apiFetch<typeof stats>('/api/superadmin/stats'),
      apiFetch<{ tenants: TenantRow[] }>('/api/superadmin/tenants'),
    ])
      .then(([s, t]) => {
        setStats(s);
        setTenants(t.tenants);
      })
      .catch(() => navigate('/login'));
  }, [navigate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateTenant(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/superadmin/tenants', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          customDomain: form.customDomain.trim() || null,
        }),
      });
      setForm({
        name: '',
        slug: '',
        customDomain: '',
        whatsappNumber: '',
        plan: 'pro',
        ownerEmail: '',
        ownerPassword: '',
      });
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando negocio');
    }
  }

  async function updateDomain(id: string, currentDomain: string | null) {
    const next = prompt(
      'Dominio personalizado para este negocio (ej. pedir.mirestaurante.com). Deja vacío para quitar:',
      currentDomain || '',
    );
    if (next === null) return;
    await apiFetch(`/api/superadmin/tenants/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ customDomain: next.trim() || null }),
    });
    loadAll();
  }

  async function toggleActive(t: TenantRow) {
    await apiFetch(`/api/superadmin/tenants/${t.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !t.isActive }),
    });
    loadAll();
  }

  function parseFeatures(raw?: string): TenantFeatures {
    const defaults: TenantFeatures = {
      whatsappOrders: true,
      liveTracking: true,
      tableQr: true,
      kds: true,
      waiter: true,
      driver: true,
      cashier: true,
      welcomeHub: true,
    };
    if (!raw) return defaults;
    try {
      return { ...defaults, ...JSON.parse(raw) };
    } catch {
      return defaults;
    }
  }

  async function toggleFeature(t: TenantRow, key: keyof TenantFeatures) {
    const current = parseFeatures(t.featuresJson);
    const updated = { ...current, [key]: !current[key] };
    await apiFetch(`/api/superadmin/tenants/${t.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ featuresJson: JSON.stringify(updated) }),
    });
    loadAll();
  }

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setStoredToken(null);
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-stone-50 p-4 pb-16">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex items-center justify-between rounded-2xl bg-stone-900 p-5 text-white">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-7 w-7 text-orange-400" />
            <div>
              <h1 className="text-lg font-extrabold">Superadmin • Plataforma SaaS</h1>
              <p className="text-xs text-stone-300">
                Gestión central de negocios, dominios independientes y métricas COP
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20"
          >
            <LogOut className="h-4 w-4" /> Salir
          </button>
        </header>

        {stats && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
              <p className="text-xs text-stone-500">Negocios totales</p>
              <p className="mt-1 text-2xl font-extrabold text-stone-900">{stats.totalTenants}</p>
            </div>
            <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
              <p className="text-xs text-stone-500">Activos</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-600">{stats.activeTenants}</p>
            </div>
            <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
              <p className="text-xs text-stone-500">Pedidos totales</p>
              <p className="mt-1 text-2xl font-extrabold text-stone-900">{stats.totalOrders}</p>
            </div>
            <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100">
              <p className="text-xs text-stone-500">Ventas acumuladas</p>
              <p className="mt-1 text-xl font-extrabold text-orange-600">
                {formatCOP(stats.totalRevenueCop)}
              </p>
            </div>
          </div>
        )}

        {/* Crear Negocio */}
        <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
            <Plus className="h-4 w-4 text-orange-600" /> Crear Nuevo Negocio + Dueño
          </h2>
          <form
            onSubmit={handleCreateTenant}
            autoComplete="off"
            className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Nombre del negocio"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={form.slug}
              onChange={(e) =>
                setForm({
                  ...form,
                  slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                })
              }
              placeholder="Slug (ej. burger-pro)"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={form.customDomain}
              onChange={(e) => setForm({ ...form, customDomain: e.target.value.toLowerCase() })}
              placeholder="Dominio propio (opcional)"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={form.whatsappNumber}
              onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
              placeholder="WhatsApp (57300...)"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              value={form.ownerEmail}
              onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
              placeholder="Correo del dueño"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              value={form.ownerPassword}
              onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })}
              placeholder="Contraseña inicial"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
            {error && <p className="text-xs font-medium text-red-600 sm:col-span-3">{error}</p>}
            <button
              type="submit"
              className="rounded-xl bg-orange-600 py-2.5 text-sm font-bold text-white sm:col-span-3"
            >
              Crear Negocio y Usuario Admin
            </button>
          </form>
        </section>

        {/* Lista de Negocios */}
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
            <Building2 className="h-4 w-4 text-stone-700" /> Negocios Registrados ({tenants.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {tenants.map((t) => (
              <div
                key={t.id}
                className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-stone-100"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-base font-extrabold text-stone-900">{t.name}</h3>
                    <p className="text-xs text-stone-500">Slug: /m/{t.slug}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleActive(t)}
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      t.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {t.isActive ? 'Activo' : 'Suspendido'}
                  </button>
                </div>

                <div className="mt-3 flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 text-xs">
                  <Globe className="h-4 w-4 text-stone-500" />
                  <span className="flex-1 truncate font-medium text-stone-700">
                    {t.customDomain || 'Sin dominio propio'}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateDomain(t.id, t.customDomain)}
                    className="font-bold text-orange-600 hover:underline"
                  >
                    Configurar dominio
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {FEATURE_LABELS.map(({ key, label }) => {
                    const enabled = parseFeatures(t.featuresJson)[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleFeature(t, key)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                          enabled
                            ? 'bg-orange-50 text-orange-700 ring-1 ring-orange-200'
                            : 'bg-stone-100 text-stone-400 line-through'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-stone-600">
                  <span>
                    Pedidos: <b>{t.ordersCount}</b> • Ventas: <b>{formatCOP(t.revenueCop)}</b>
                  </span>
                  <Link
                    to={`/m/${t.slug}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 font-bold text-stone-800 hover:text-orange-600"
                  >
                    Abrir menú <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
