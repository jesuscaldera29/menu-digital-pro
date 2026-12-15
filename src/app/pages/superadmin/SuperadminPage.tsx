import { Building2, Download, ExternalLink, Globe, Image as ImageIcon, LogOut, Plus, RotateCcw, ShieldCheck, Smartphone, Upload } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BackButton } from '../../components/BackButton';
import { apiFetch, logoutStaffSession } from '../../lib/api';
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
  planExpiresAt?: string | null;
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
  const [branding, setBranding] = useState<{
    appName: string;
    logoUrl: string | null;
    apkUrl: string | null;
    apkVersion: string;
    salesWhatsapp: string;
    metaPixelId: string;
    tiktokPixelId: string;
    paymentLinkUrl: string;
    monthlyPriceCop: number;
    landingConfig: {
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
    };
  }>({
    appName: 'Menú Digital Pro',
    logoUrl: null,
    apkUrl: null,
    apkVersion: '1.1.0',
    salesWhatsapp: '573000000000',
    metaPixelId: '',
    tiktokPixelId: '',
    paymentLinkUrl: '',
    monthlyPriceCop: 99000,
    landingConfig: {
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
    },
  });
  const [appNameDraft, setAppNameDraft] = useState('Menú Digital Pro');
  const [apkVersionDraft, setApkVersionDraft] = useState('1.1.0');
  const [marketingDraft, setMarketingDraft] = useState({
    salesWhatsapp: '573000000000',
    metaPixelId: '',
    tiktokPixelId: '',
    paymentLinkUrl: '',
    monthlyPriceCop: 99000,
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
  });
  const [leads, setLeads] = useState<
    Array<{
      id: string;
      businessName: string;
      contactName: string;
      phone: string;
      email: string;
      city: string;
      intent: string;
      status: string;
      createdAt: string;
    }>
  >([]);
  const [brandingBusy, setBrandingBusy] = useState(false);
  const [brandingMsg, setBrandingMsg] = useState<string | null>(null);

  const loadAll = useCallback(() => {
    Promise.all([
      apiFetch<typeof stats>('/api/superadmin/stats'),
      apiFetch<{ tenants: TenantRow[] }>('/api/superadmin/tenants'),
      apiFetch<typeof branding>('/api/public/platform').catch(() => branding),
      apiFetch<{ leads: typeof leads }>('/api/superadmin/leads').catch(() => ({ leads: [] })),
    ])
      .then(([s, t, b, l]) => {
        setStats(s);
        setTenants(t.tenants);
        setBranding(b);
        setAppNameDraft(b.appName);
        setApkVersionDraft(b.apkVersion || '1.1.0');
        setMarketingDraft({
          salesWhatsapp: b.salesWhatsapp || '573000000000',
          metaPixelId: b.metaPixelId || '',
          tiktokPixelId: b.tiktokPixelId || '',
          paymentLinkUrl: b.paymentLinkUrl || '',
          monthlyPriceCop: b.monthlyPriceCop || 99000,
          heroBadge:
            b.landingConfig?.heroBadge || 'Menú Digital Administrable • 0% comisiones por pedido',
          heroTitle:
            b.landingConfig?.heroTitle ||
            'Tu Menú Digital 100% Administrable: Mesas QR, Cocina por Voz y Domicilios en vivo',
          heroSubtitle:
            b.landingConfig?.heroSubtitle ||
            'Cambia precios, platos, horarios y promociones desde tu celular en segundos. Sin regalar el 25% de tus ventas a apps externas.',
          heroCtaText: b.landingConfig?.heroCtaText || 'Activar mi Menú Digital',
          wompiUrl: b.landingConfig?.wompiUrl || '',
          airtmInfo: b.landingConfig?.airtmInfo || '',
          transferBankInfo:
            b.landingConfig?.transferBankInfo || 'Nequi / Bancolombia / Davivienda',
          enableWompi: b.landingConfig?.enableWompi ?? true,
          enableAirtm: b.landingConfig?.enableAirtm ?? true,
          enableTransfer: b.landingConfig?.enableTransfer ?? true,
          enableWhatsapp: b.landingConfig?.enableWhatsapp ?? true,
        });
        setLeads(l.leads || []);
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

  async function updatePlanExpiry(id: string, currentExpiry?: string | null) {
    const next = prompt(
      'Fecha de vencimiento del plan (YYYY-MM-DD, ej. 2027-01-31). Deja vacío para sin fecha:',
      currentExpiry ? currentExpiry.slice(0, 10) : '',
    );
    if (next === null) return;
    await apiFetch(`/api/superadmin/tenants/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ planExpiresAt: next.trim() || null }),
    });
    loadAll();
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

  async function updateSlug(id: string, currentSlug: string) {
    const next = prompt(
      'Nuevo enlace corto (slug) para este negocio (solo minúsculas, números y guiones, ej. burger-pro):',
      currentSlug,
    );
    if (next === null || !next.trim()) return;
    try {
      await apiFetch(`/api/superadmin/tenants/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ slug: next.trim().toLowerCase() }),
      });
      loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo actualizar el slug');
    }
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
    await logoutStaffSession();
    navigate('/login');
  }

  async function handleUploadLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBrandingBusy(true);
    setBrandingMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const updated = await apiFetch<typeof branding>(
        '/api/superadmin/branding/logo',
        { method: 'POST', body: fd },
      );
      setBranding(updated);
      setBrandingMsg('✅ Logo principal actualizado. Ya se ve en /login.');
    } catch (err) {
      setBrandingMsg(err instanceof Error ? err.message : 'Error subiendo logo');
    } finally {
      setBrandingBusy(false);
    }
  }

  async function handleUploadApk(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBrandingBusy(true);
    setBrandingMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('version', apkVersionDraft.trim() || '1.1.0');
      const updated = await apiFetch<typeof branding>('/api/superadmin/branding/apk', {
        method: 'POST',
        body: fd,
      });
      setBranding(updated);
      setBrandingMsg(`✅ APK v${updated.apkVersion} subido y disponible en /descargar.`);
    } catch (err) {
      setBrandingMsg(err instanceof Error ? err.message : 'Error subiendo APK');
    } finally {
      setBrandingBusy(false);
    }
  }

  async function handleSaveAppName(e: React.FormEvent) {
    e.preventDefault();
    setBrandingBusy(true);
    setBrandingMsg(null);
    try {
      const updated = await apiFetch<typeof branding>(
        '/api/superadmin/branding',
        { method: 'PATCH', body: JSON.stringify({ appName: appNameDraft }) },
      );
      setBranding(updated);
      setBrandingMsg('✅ Nombre de plataforma actualizado.');
    } catch (err) {
      setBrandingMsg(err instanceof Error ? err.message : 'Error guardando nombre');
    } finally {
      setBrandingBusy(false);
    }
  }

  async function handleSaveMarketing(e: React.FormEvent) {
    e.preventDefault();
    setBrandingBusy(true);
    setBrandingMsg(null);
    try {
      const updated = await apiFetch<typeof branding>('/api/superadmin/branding', {
        method: 'PATCH',
        body: JSON.stringify({
          salesWhatsapp: marketingDraft.salesWhatsapp,
          metaPixelId: marketingDraft.metaPixelId,
          tiktokPixelId: marketingDraft.tiktokPixelId,
          paymentLinkUrl: marketingDraft.paymentLinkUrl,
          monthlyPriceCop: Number(marketingDraft.monthlyPriceCop) || 99000,
          landingConfig: {
            heroBadge: marketingDraft.heroBadge,
            heroTitle: marketingDraft.heroTitle,
            heroSubtitle: marketingDraft.heroSubtitle,
            heroCtaText: marketingDraft.heroCtaText,
            wompiUrl: marketingDraft.wompiUrl,
            airtmInfo: marketingDraft.airtmInfo,
            transferBankInfo: marketingDraft.transferBankInfo,
            enableWompi: marketingDraft.enableWompi,
            enableAirtm: marketingDraft.enableAirtm,
            enableTransfer: marketingDraft.enableTransfer,
            enableWhatsapp: marketingDraft.enableWhatsapp,
          },
        }),
      });
      setBranding(updated);
      setBrandingMsg('✅ Configuración de Landing, Píxeles y Ventas guardada.');
    } catch (err) {
      setBrandingMsg(err instanceof Error ? err.message : 'Error guardando marketing');
    } finally {
      setBrandingBusy(false);
    }
  }

  async function markLeadStatus(id: string, status: string) {
    await apiFetch(`/api/superadmin/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadAll();
  }

  async function handleResetLogo() {
    setBrandingBusy(true);
    setBrandingMsg(null);
    try {
      const updated = await apiFetch<typeof branding>(
        '/api/superadmin/branding',
        { method: 'PATCH', body: JSON.stringify({ logoUrl: null }) },
      );
      setBranding(updated);
      setBrandingMsg('✅ Logo restaurado al predeterminado (MD).');
    } finally {
      setBrandingBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-stone-50 p-4 pb-16">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex items-center justify-between rounded-2xl bg-stone-900 p-5 text-white">
          <div className="flex items-center gap-3">
            <BackButton fallbackTo="/login" variant="dark" />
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

        {/* Logo Principal y Marca de Login */}
        <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
            <ImageIcon className="h-4 w-4 text-orange-600" /> Logo Principal y Marca (Pantalla Login)
          </h2>
          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              {branding.logoUrl ? (
                <img
                  src={branding.logoUrl}
                  alt={branding.appName}
                  className="h-14 w-14 rounded-2xl border border-stone-200 bg-white object-contain p-1 shadow-xs"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-600 text-lg font-black text-white shadow-xs">
                  MD
                </div>
              )}
              <div>
                <p className="text-sm font-bold text-stone-900">{branding.appName}</p>
                <p className="text-xs text-stone-500">
                  Este logo aparece en el inicio de sesión (/login).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-stone-800">
                <Upload className="h-3.5 w-3.5" />
                {brandingBusy ? 'Subiendo...' : 'Cambiar logo'}
                <input
                  type="file"
                  accept="image/*"
                  disabled={brandingBusy}
                  onChange={handleUploadLogo}
                  className="hidden"
                />
              </label>
              {branding.logoUrl && (
                <button
                  type="button"
                  disabled={brandingBusy}
                  onClick={handleResetLogo}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-stone-100 px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Restaurar MD
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleSaveAppName} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={appNameDraft}
              onChange={(e) => setAppNameDraft(e.target.value)}
              placeholder="Nombre principal de la plataforma"
              className="flex-1 rounded-xl border border-stone-200 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={brandingBusy}
              className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              Guardar nombre
            </button>
          </form>
          {brandingMsg && <p className="mt-2 text-xs font-semibold text-stone-700">{brandingMsg}</p>}

          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Smartphone className="h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="text-xs font-extrabold text-stone-900">
                  Descarga de App (Android APK + iOS PWA)
                </p>
                <p className="text-[11px] text-stone-500">
                  {branding.apkUrl
                    ? `APK v${branding.apkVersion} activo para descarga`
                    : 'Sube aquí el .apk compilado para habilitar la descarga directa'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={apkVersionDraft}
                onChange={(e) => setApkVersionDraft(e.target.value)}
                placeholder="1.1.0"
                className="w-20 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-bold text-stone-800"
                title="Versión del APK"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500">
                <Upload className="h-3.5 w-3.5" /> Subir APK
                <input
                  type="file"
                  accept=".apk,application/vnd.android.package-archive"
                  disabled={brandingBusy}
                  onChange={handleUploadApk}
                  className="hidden"
                />
              </label>
              <Link
                to="/descargar"
                className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100"
              >
                <Download className="h-3.5 w-3.5" /> Abrir /descargar
              </Link>
            </div>
          </div>

          {/* Configuración de Landing Page, Píxeles y Ventas */}
          <form
            onSubmit={handleSaveMarketing}
            className="mt-4 space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-stone-900">
                Landing de Ventas (/), Meta Pixel & TikTok Pixel
              </p>
              <Link
                to="/"
                target="_blank"
                className="inline-flex items-center gap-1 text-xs font-bold text-orange-600 hover:underline"
              >
                Ver Landing Page <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              <input
                type="text"
                value={marketingDraft.salesWhatsapp}
                onChange={(e) =>
                  setMarketingDraft({ ...marketingDraft, salesWhatsapp: e.target.value })
                }
                placeholder="WhatsApp Ventas (ej. 57300...)"
                className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
              />
              <input
                type="number"
                value={marketingDraft.monthlyPriceCop}
                onChange={(e) =>
                  setMarketingDraft({
                    ...marketingDraft,
                    monthlyPriceCop: Number(e.target.value) || 99000,
                  })
                }
                placeholder="Precio mensual COP (99000)"
                className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={marketingDraft.paymentLinkUrl}
                onChange={(e) =>
                  setMarketingDraft({ ...marketingDraft, paymentLinkUrl: e.target.value })
                }
                placeholder="Link de pago Wompi/Bold (opcional)"
                className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={marketingDraft.metaPixelId}
                onChange={(e) =>
                  setMarketingDraft({ ...marketingDraft, metaPixelId: e.target.value })
                }
                placeholder="Meta Ads Pixel ID (ej. 1234567890)"
                className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={marketingDraft.tiktokPixelId}
                onChange={(e) =>
                  setMarketingDraft({ ...marketingDraft, tiktokPixelId: e.target.value })
                }
                placeholder="TikTok Ads Pixel ID (ej. C1234ABCD)"
                className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={marketingDraft.wompiUrl}
                onChange={(e) =>
                  setMarketingDraft({ ...marketingDraft, wompiUrl: e.target.value })
                }
                placeholder="Link Wompi (Nequi/Bancolombia/Davivienda/PSE)"
                className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={marketingDraft.airtmInfo}
                onChange={(e) =>
                  setMarketingDraft({ ...marketingDraft, airtmInfo: e.target.value })
                }
                placeholder="Usuario/Link Airtm (opcional)"
                className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={marketingDraft.transferBankInfo}
                onChange={(e) =>
                  setMarketingDraft({ ...marketingDraft, transferBankInfo: e.target.value })
                }
                placeholder="Cuentas Nequi / Bancolombia / Davivienda"
                className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs sm:col-span-2"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={marketingDraft.heroBadge}
                onChange={(e) =>
                  setMarketingDraft({ ...marketingDraft, heroBadge: e.target.value })
                }
                placeholder="Gancho superior (Badge)"
                className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={marketingDraft.heroCtaText}
                onChange={(e) =>
                  setMarketingDraft({ ...marketingDraft, heroCtaText: e.target.value })
                }
                placeholder="Texto botón principal (CTA)"
                className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={marketingDraft.heroTitle}
                onChange={(e) =>
                  setMarketingDraft({ ...marketingDraft, heroTitle: e.target.value })
                }
                placeholder="Título principal de la Landing"
                className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs sm:col-span-2"
              />
              <textarea
                rows={2}
                value={marketingDraft.heroSubtitle}
                onChange={(e) =>
                  setMarketingDraft({ ...marketingDraft, heroSubtitle: e.target.value })
                }
                placeholder="Subtítulo de la Landing"
                className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs sm:col-span-2"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
              <div className="flex flex-wrap gap-3">
                {[
                  { key: 'enableWompi', label: 'Wompi' },
                  { key: 'enableAirtm', label: 'Airtm' },
                  { key: 'enableTransfer', label: 'Nequi/Bancolombia/Davivienda' },
                  { key: 'enableWhatsapp', label: 'WhatsApp directo' },
                ].map((opt) => (
                  <label key={opt.key} className="inline-flex items-center gap-1.5 font-semibold text-stone-700">
                    <input
                      type="checkbox"
                      checked={Boolean(marketingDraft[opt.key as keyof typeof marketingDraft])}
                      onChange={(e) =>
                        setMarketingDraft({ ...marketingDraft, [opt.key]: e.target.checked })
                      }
                      className="accent-orange-600"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
              <button
                type="submit"
                disabled={brandingBusy}
                className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-stone-800"
              >
                Guardar Landing, Pagos y Píxeles
              </button>
            </div>
          </form>

          {leads.length > 0 && (
            <div className="mt-4 rounded-xl border border-stone-200 bg-white p-4">
              <p className="mb-2 text-xs font-extrabold text-stone-900">
                Prospectos / Solicitudes desde Landing ({leads.length})
              </p>
              <div className="max-h-52 space-y-2 overflow-y-auto">
                {leads.map((l) => (
                  <div
                    key={l.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-stone-50 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-stone-900">{l.businessName}</span>
                      {l.city && <span className="text-stone-500"> • {l.city}</span>}
                      <p className="text-[11px] text-stone-600">
                        📱 {l.phone} {l.contactName ? `(${l.contactName})` : ''}{' '}
                        {l.email ? `• ${l.email}` : ''} •{' '}
                        <span className="font-bold uppercase text-orange-600">{l.intent}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          l.status === 'nuevo'
                            ? 'bg-orange-100 text-orange-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {l.status}
                      </span>
                      {l.status === 'nuevo' && (
                        <button
                          type="button"
                          onClick={() => markLeadStatus(l.id, 'contactado')}
                          className="rounded-lg bg-stone-900 px-2 py-1 text-[10px] font-bold text-white"
                        >
                          Marcar contactado
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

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
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-stone-500">
                      <span>Enlace: /{t.slug}</span>
                      <button
                        type="button"
                        onClick={() => updateSlug(t.id, t.slug)}
                        className="font-bold text-orange-600 hover:underline"
                      >
                        Editar slug
                      </button>
                    </div>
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
                    {t.planExpiresAt ? ` • Vence: ${t.planExpiresAt.slice(0, 10)}` : ''}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => updatePlanExpiry(t.id, t.planExpiresAt)}
                      className="font-bold text-orange-600 hover:underline"
                    >
                      Vencimiento
                    </button>
                    <Link
                      to={`/${t.slug}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 font-bold text-stone-800 hover:text-orange-600"
                    >
                      Abrir menú <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
