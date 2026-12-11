import { Save, Tag, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatCOP } from '../../lib/format';

interface CouponRow {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  usedCount: number;
  isActive: boolean;
}

export function AdminSettingsPage() {
  const [form, setForm] = useState({
    name: '',
    tagline: '',
    logoUrl: '',
    bannerUrl: '',
    whatsappNumber: '',
    deliveryFee: 0,
    freeDeliveryFrom: '',
    minOrderAmount: 0,
    themeColor: '#ea580c',
    isManuallyClosed: false,
    bankDetails: 'Nequi / Bancolombia: solicitar datos por WhatsApp',
  });
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [couponForm, setCouponForm] = useState({
    code: '',
    discountType: 'percent' as 'percent' | 'fixed',
    discountValue: '10',
    minOrderAmount: '0',
  });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);

  useEffect(() => {
    apiFetch<{ tenant: Record<string, unknown> }>('/api/admin/settings').then((res) => {
      const t = res.tenant;
      let isManuallyClosed = false;
      try {
        const hrs = JSON.parse(String(t.businessHoursJson || '{}'));
        isManuallyClosed = Boolean(hrs.isManuallyClosed);
      } catch {
        // ignore
      }
      let bankDetails = '';
      try {
        const pms = JSON.parse(String(t.paymentMethodsJson || '[]')) as Array<{
          type: string;
          details: string;
        }>;
        bankDetails = pms.find((p) => p.type === 'transfer')?.details || '';
      } catch {
        // ignore
      }

      setForm({
        name: String(t.name || ''),
        tagline: String(t.tagline || ''),
        logoUrl: String(t.logoUrl || ''),
        bannerUrl: String(t.bannerUrl || ''),
        whatsappNumber: String(t.whatsappNumber || ''),
        deliveryFee: Number(t.deliveryFee || 0),
        freeDeliveryFrom: t.freeDeliveryFrom != null ? String(t.freeDeliveryFrom) : '',
        minOrderAmount: Number(t.minOrderAmount || 0),
        themeColor: String(t.themeColor || '#ea580c'),
        isManuallyClosed,
        bankDetails,
      });
    });

    apiFetch<{ coupons: CouponRow[] }>('/api/admin/coupons').then((res) =>
      setCoupons(res.coupons),
    );
  }, []);

  async function uploadAsset(field: 'logoUrl' | 'bannerUrl', file: File) {
    const fd = new FormData();
    fd.append('file', file);
    const res = await apiFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
    setForm((f) => ({ ...f, [field]: res.url }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(false);
    try {
      const current = await apiFetch<{ tenant: { businessHoursJson: string } }>('/api/admin/settings');
      const hoursObj = JSON.parse(current.tenant.businessHoursJson || '{}');
      hoursObj.isManuallyClosed = form.isManuallyClosed;

      const paymentMethodsJson = JSON.stringify([
        { id: 'cash', label: 'Efectivo', type: 'cash', details: 'Pago al recibir', active: true },
        {
          id: 'transfer',
          label: 'Transferencia / Nequi / Daviplata',
          type: 'transfer',
          details: form.bankDetails,
          active: true,
        },
      ]);

      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          name: form.name,
          tagline: form.tagline,
          logoUrl: form.logoUrl,
          bannerUrl: form.bannerUrl,
          whatsappNumber: form.whatsappNumber,
          deliveryFee: Number(form.deliveryFee) || 0,
          freeDeliveryFrom: form.freeDeliveryFrom ? Number(form.freeDeliveryFrom) : null,
          minOrderAmount: Number(form.minOrderAmount) || 0,
          themeColor: form.themeColor,
          businessHoursJson: JSON.stringify(hoursObj),
          paymentMethodsJson,
        }),
      });
      setSavedMsg(true);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddCoupon(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify({
        code: couponForm.code.toUpperCase(),
        discountType: couponForm.discountType,
        discountValue: Number(couponForm.discountValue),
        minOrderAmount: Number(couponForm.minOrderAmount) || 0,
      }),
    });
    setCouponForm({ code: '', discountType: 'percent', discountValue: '10', minOrderAmount: '0' });
    const res = await apiFetch<{ coupons: CouponRow[] }>('/api/admin/coupons');
    setCoupons(res.coupons);
  }

  async function deleteCoupon(id: string) {
    await apiFetch(`/api/admin/coupons/${id}`, { method: 'DELETE' });
    setCoupons((prev) => prev.filter((c) => c.id !== id));
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-stone-900">Configuración del Negocio</h2>
          <label className="flex items-center gap-2 text-xs font-bold text-stone-700">
            <input
              type="checkbox"
              checked={form.isManuallyClosed}
              onChange={(e) => setForm({ ...form, isManuallyClosed: e.target.checked })}
              className="h-4 w-4 rounded accent-red-600"
            />
            Cerrar tienda temporalmente
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Nombre</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">
              WhatsApp (con código país, ej. 573001234567)
            </label>
            <input
              type="text"
              value={form.whatsappNumber}
              onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">
              Costo domicilio (COP)
            </label>
            <input
              type="number"
              min={0}
              value={form.deliveryFee}
              onChange={(e) => setForm({ ...form, deliveryFee: Number(e.target.value) })}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">
              Domicilio gratis desde (COP, opcional)
            </label>
            <input
              type="number"
              min={0}
              value={form.freeDeliveryFrom}
              onChange={(e) => setForm({ ...form, freeDeliveryFrom: e.target.value })}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-stone-600">
              Datos bancarios / Nequi / Daviplata
            </label>
            <input
              type="text"
              value={form.bankDetails}
              onChange={(e) => setForm({ ...form, bankDetails: e.target.value })}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 py-2.5 text-xs font-semibold text-stone-600">
            <Upload className="h-4 w-4" /> Subir Logo (R2)
            <input
              type="file"
              accept="image/*"
              onChange={(e) => e.target.files?.[0] && uploadAsset('logoUrl', e.target.files[0])}
              className="hidden"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 py-2.5 text-xs font-semibold text-stone-600">
            <Upload className="h-4 w-4" /> Subir Banner (R2)
            <input
              type="file"
              accept="image/*"
              onChange={(e) => e.target.files?.[0] && uploadAsset('bannerUrl', e.target.files[0])}
              className="hidden"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white"
        >
          <Save className="h-4 w-4" /> {saving ? 'Guardando...' : 'Guardar cambios'}
        </button>
        {savedMsg && <span className="ml-3 text-xs font-bold text-emerald-600">✓ Guardado</span>}
      </form>

      {/* Cupones */}
      <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-stone-900">
          <Tag className="h-4 w-4 text-orange-600" /> Cupones de Descuento
        </h2>
        <form onSubmit={handleAddCoupon} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <input
            type="text"
            required
            value={couponForm.code}
            onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
            placeholder="Código (EJ: PROMO10)"
            className="rounded-xl border border-stone-200 px-3 py-2 text-xs uppercase"
          />
          <select
            value={couponForm.discountType}
            onChange={(e) =>
              setCouponForm({ ...couponForm, discountType: e.target.value as 'percent' | 'fixed' })
            }
            className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
          >
            <option value="percent">Porcentaje (%)</option>
            <option value="fixed">Valor fijo (COP)</option>
          </select>
          <input
            type="number"
            required
            min={1}
            value={couponForm.discountValue}
            onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })}
            placeholder="Valor"
            className="rounded-xl border border-stone-200 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="rounded-xl bg-stone-900 px-3 py-2 text-xs font-bold text-white"
          >
            Crear cupón
          </button>
        </form>

        <div className="mt-4 space-y-2">
          {coupons.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between rounded-xl bg-stone-50 px-3.5 py-2.5 text-xs"
            >
              <div>
                <span className="font-extrabold text-stone-900">{c.code}</span>
                <span className="ml-2 text-stone-600">
                  {c.discountType === 'percent'
                    ? `${c.discountValue}% DTO`
                    : `${formatCOP(c.discountValue)} DTO`}
                </span>
                <span className="ml-2 text-stone-400">• Usos: {c.usedCount}</span>
              </div>
              <button
                type="button"
                onClick={() => deleteCoupon(c.id)}
                className="text-stone-400 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
