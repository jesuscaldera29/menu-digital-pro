import { Clock, CreditCard, Plus, Save, Tag, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatCOP } from '../../lib/format';
import type { PaymentMethod } from '../../types';

interface CouponRow {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  usedCount: number;
  isActive: boolean;
}

type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

const DAY_LABELS: Array<{ key: DayKey; label: string }> = [
  { key: 'mon', label: 'Lunes' },
  { key: 'tue', label: 'Martes' },
  { key: 'wed', label: 'Miércoles' },
  { key: 'thu', label: 'Jueves' },
  { key: 'fri', label: 'Viernes' },
  { key: 'sat', label: 'Sábado' },
  { key: 'sun', label: 'Domingo' },
];

const DEFAULT_DAYS: Record<DayKey, { open: string; close: string; closed: boolean }> = {
  mon: { open: '08:00', close: '22:00', closed: false },
  tue: { open: '08:00', close: '22:00', closed: false },
  wed: { open: '08:00', close: '22:00', closed: false },
  thu: { open: '08:00', close: '22:00', closed: false },
  fri: { open: '08:00', close: '23:00', closed: false },
  sat: { open: '09:00', close: '23:00', closed: false },
  sun: { open: '09:00', close: '21:00', closed: false },
};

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
  });
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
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
        if (hrs.days) {
          setDays({ ...DEFAULT_DAYS, ...hrs.days });
        }
      } catch {
        // ignore
      }
      try {
        const pms = JSON.parse(String(t.paymentMethodsJson || '[]')) as PaymentMethod[];
        if (Array.isArray(pms) && pms.length) setPaymentMethods(pms);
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
          businessHoursJson: JSON.stringify({
            isManuallyClosed: form.isManuallyClosed,
            days,
          }),
          paymentMethodsJson: JSON.stringify(paymentMethods),
        }),
      });
      setSavedMsg(true);
      setTimeout(() => setSavedMsg(false), 3000);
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
      <form onSubmit={handleSave} className="space-y-5">
        {/* Datos generales */}
        <section className="space-y-4 rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-stone-900">Configuración del Negocio</h2>
            <label className="flex items-center gap-2 rounded-xl bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700">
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
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-stone-600">
                Descripción corta / Slogan
              </label>
              <input
                type="text"
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                placeholder="Ej. Hamburguesas artesanales y pedidos a domicilio"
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
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">
                Pedido mínimo (COP)
              </label>
              <input
                type="number"
                min={0}
                value={form.minOrderAmount}
                onChange={(e) => setForm({ ...form, minOrderAmount: Number(e.target.value) })}
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">
                Color principal de la marca
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.themeColor}
                  onChange={(e) => setForm({ ...form, themeColor: e.target.value })}
                  className="h-9 w-14 cursor-pointer rounded-lg border border-stone-200"
                />
                <span className="text-xs font-mono text-stone-500">{form.themeColor}</span>
              </div>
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
        </section>

        {/* Horarios de atención */}
        <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
            <Clock className="h-4 w-4 text-orange-600" /> Horarios de Atención (Hora Colombia)
          </h3>
          <div className="mt-3 space-y-2">
            {DAY_LABELS.map(({ key, label }) => {
              const d = days[key];
              return (
                <div
                  key={key}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2 text-xs"
                >
                  <span className="w-24 font-bold text-stone-800">{label}</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      disabled={d.closed}
                      value={d.open}
                      onChange={(e) =>
                        setDays({ ...days, [key]: { ...d, open: e.target.value } })
                      }
                      className="rounded-lg border border-stone-200 bg-white px-2 py-1 disabled:opacity-40"
                    />
                    <span>a</span>
                    <input
                      type="time"
                      disabled={d.closed}
                      value={d.close}
                      onChange={(e) =>
                        setDays({ ...days, [key]: { ...d, close: e.target.value } })
                      }
                      className="rounded-lg border border-stone-200 bg-white px-2 py-1 disabled:opacity-40"
                    />
                  </div>
                  <label className="flex items-center gap-1.5 font-semibold text-stone-600">
                    <input
                      type="checkbox"
                      checked={d.closed}
                      onChange={(e) =>
                        setDays({ ...days, [key]: { ...d, closed: e.target.checked } })
                      }
                      className="accent-red-600"
                    />
                    Cerrado
                  </label>
                </div>
              );
            })}
          </div>
        </section>

        {/* Métodos de pago dinámicos */}
        <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-stone-100">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-stone-900">
              <CreditCard className="h-4 w-4 text-orange-600" /> Métodos de Pago y Datos Bancarios
            </h3>
            <button
              type="button"
              onClick={() =>
                setPaymentMethods((prev) => [
                  ...prev,
                  {
                    id: crypto.randomUUID(),
                    label: 'Nuevo método',
                    type: 'transfer',
                    details: '',
                    active: true,
                  },
                ])
              }
              className="inline-flex items-center gap-1 text-xs font-bold text-orange-600"
            >
              <Plus className="h-3.5 w-3.5" /> Agregar método
            </button>
          </div>
          <div className="mt-3 space-y-2.5">
            {paymentMethods.map((pm, idx) => (
              <div
                key={pm.id}
                className="grid grid-cols-1 gap-2 rounded-xl bg-stone-50 p-3 sm:grid-cols-12 sm:items-center"
              >
                <input
                  type="text"
                  value={pm.label}
                  onChange={(e) => {
                    const next = [...paymentMethods];
                    next[idx].label = e.target.value;
                    setPaymentMethods(next);
                  }}
                  placeholder="Ej. Nequi / Daviplata"
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold sm:col-span-4"
                />
                <input
                  type="text"
                  value={pm.details}
                  onChange={(e) => {
                    const next = [...paymentMethods];
                    next[idx].details = e.target.value;
                    setPaymentMethods(next);
                  }}
                  placeholder="Instrucciones / Número de cuenta"
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-6"
                />
                <div className="flex items-center justify-end gap-2 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={pm.active}
                    onChange={(e) => {
                      const next = [...paymentMethods];
                      next[idx].active = e.target.checked;
                      setPaymentMethods(next);
                    }}
                    className="accent-emerald-600"
                    title="Activo"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPaymentMethods((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-stone-400 hover:text-red-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-orange-700"
          >
            <Save className="h-4 w-4" /> {saving ? 'Guardando...' : 'Guardar toda la configuración'}
          </button>
          {savedMsg && <span className="text-xs font-bold text-emerald-600">✓ Configuración guardada</span>}
        </div>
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
