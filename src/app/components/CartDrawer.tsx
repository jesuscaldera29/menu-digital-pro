import { CheckCircle2, MapPin, Minus, Plus, ShoppingBag, Store, Tag, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { formatCOP } from '../lib/format';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import type { CartItem, PublicTenant } from '../types';

interface Props {
  tenant: PublicTenant;
  tableNumber?: string;
  items: CartItem[];
  subtotal: number;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onClearCart: () => void;
  onClose: () => void;
}

export function CartDrawer({
  tenant,
  tableNumber: initialTable,
  items,
  subtotal,
  onUpdateQty,
  onClearCart,
  onClose,
}: Props) {
  const navigate = useNavigate();
  const [customerName, setCustomerName] = useState(initialTable ? `Mesa ${initialTable}` : '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup' | 'table'>(
    initialTable ? 'table' : 'delivery',
  );
  const [tableNumber, setTableNumber] = useState(initialTable || '1');
  const [orderDone, setOrderDone] = useState<{
    orderNumber: string;
    trackingUrl: string;
    waUrl: string | null;
  } | null>(null);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState(
    tenant.paymentMethods[0]?.label || 'Efectivo',
  );
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [tipPercent, setTipPercent] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedPaymentObj = tenant.paymentMethods.find((m) => m.label === paymentMethod);

  const deliveryFee =
    deliveryType === 'pickup' || deliveryType === 'table'
      ? 0
      : tenant.freeDeliveryFrom !== null && subtotal >= tenant.freeDeliveryFrom
        ? 0
        : tenant.deliveryFee;

  const discountAmount = appliedCoupon?.discountAmount ?? 0;
  const tipAmount = Math.round((subtotal * tipPercent) / 100);
  const total = Math.max(0, subtotal - discountAmount + deliveryFee + tipAmount);

  async function handleValidateCoupon() {
    if (!couponInput.trim()) return;
    setCouponError(null);
    try {
      const res = await apiFetch<{
        valid: boolean;
        code: string;
        discountAmount: number;
      }>('/api/public/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({
          tenantSlug: tenant.slug,
          code: couponInput.trim(),
          subtotal,
        }),
      });
      setAppliedCoupon({ code: res.code, discountAmount: res.discountAmount });
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Cupón inválido');
    }
  }

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (tenant.minOrderAmount > 0 && subtotal < tenant.minOrderAmount) {
      setError(
        `El pedido mínimo es de ${formatCOP(tenant.minOrderAmount)} COP (llevas ${formatCOP(subtotal)}).`,
      );
      return;
    }
    if (!customerName.trim() || (deliveryType !== 'table' && !customerPhone.trim())) {
      setError('Ingresa tu nombre y número de celular.');
      return;
    }
    if (deliveryType === 'delivery' && !deliveryAddress.trim()) {
      setError('Ingresa la dirección de entrega.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        order: {
          id: string;
          orderNumber: string;
          trackingToken: string;
          subtotal: number;
          deliveryFee: number;
          discountAmount: number;
          total: number;
        };
      }>('/api/public/orders', {
        method: 'POST',
        body: JSON.stringify({
          tenantSlug: tenant.slug,
          customerName,
          customerPhone,
          deliveryType,
          tableNumber: deliveryType === 'table' ? tableNumber : undefined,
          deliveryAddress,
          deliveryNotes,
          paymentMethod,
          couponCode: appliedCoupon?.code,
          tipAmount,
          items: items.map((i) => ({
            productId: i.product.id,
            variantId: i.variant?.id,
            extraIds: i.extras.map((ex) => ex.id),
            quantity: i.quantity,
            itemNotes: i.itemNotes,
          })),
        }),
      });

      const trackingPath = `/pedido/${res.order.trackingToken}`;
      const trackingUrl = `${window.location.origin}${trackingPath}`;
      try {
        localStorage.setItem(`mdp_last_tracking_${tenant.slug}`, res.order.trackingToken);
      } catch {
        // ignore
      }

      const waUrl =
        tenant.features?.whatsappOrders && tenant.whatsappNumber
          ? buildWhatsAppUrl({
              businessName: tenant.name,
              whatsappNumber: tenant.whatsappNumber,
              orderNumber: res.order.orderNumber,
              trackingUrl,
              customerName,
              customerPhone,
              deliveryType,
              tableNumber: deliveryType === 'table' ? tableNumber : undefined,
              deliveryAddress,
              deliveryNotes,
              paymentMethod,
              items,
              subtotal: res.order.subtotal,
              deliveryFee: res.order.deliveryFee,
              discountAmount: res.order.discountAmount,
              tipAmount,
              couponCode: appliedCoupon?.code,
              total: res.order.total,
            })
          : null;

      // Tanto Web, QR como APK van directo a la pantalla de pedido exitoso y seguimiento;
      // desde ahí el cliente puede pulsar "Enviar pedido a WhatsApp" con el enlace temporal.
      onClearCart();
      if (tenant.features?.liveTracking !== false) {
        onClose();
        navigate(trackingPath, { state: { justCreated: true } });
      } else {
        setOrderDone({
          orderNumber: res.order.orderNumber,
          trackingUrl,
          waUrl,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos registrar el pedido');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-orange-600" />
            <h2 className="text-lg font-bold text-stone-900">Tu Pedido</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-stone-500 hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {orderDone ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <CheckCircle2 className="mb-3 h-14 w-14 text-emerald-500" />
            <h3 className="text-xl font-extrabold text-stone-900">
              ¡Pedido {orderDone.orderNumber} recibido!
            </h3>
            <p className="mt-2 text-sm text-stone-500">
              Tu pedido ya fue enviado a cocina. ¡Gracias por tu compra!
            </p>
            <div className="mt-5 flex w-full flex-col gap-2.5">
              <a
                href={orderDone.trackingUrl}
                className="rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white"
              >
                Ver estado del pedido
              </a>
              {orderDone.waUrl && (
                <a
                  href={orderDone.waUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white"
                >
                  Enviar pedido por WhatsApp
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setOrderDone(null);
                  onClose();
                }}
                className="rounded-xl bg-stone-900 px-6 py-2.5 text-sm font-bold text-white"
              >
                Seguir viendo el menú
              </button>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <ShoppingBag className="mb-3 h-12 w-12 text-stone-300" />
            <p className="font-semibold text-stone-700">Tu carrito está vacío</p>
            <p className="mt-1 text-sm text-stone-500">
              Agrega productos del menú para hacer tu pedido por WhatsApp.
            </p>
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Lista de items */}
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.cartKey}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-stone-100 bg-stone-50/70 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-stone-900">
                        {item.product.name}
                        {item.variant && (
                          <span className="font-normal text-stone-600"> ({item.variant.name})</span>
                        )}
                      </p>
                      {item.extras.length > 0 && (
                        <p className="mt-0.5 text-xs text-stone-500">
                          + {item.extras.map((e) => e.name).join(', ')}
                        </p>
                      )}
                      {item.itemNotes && (
                        <p className="mt-0.5 text-xs italic text-stone-500">"{item.itemNotes}"</p>
                      )}
                      <p className="mt-1 text-sm font-bold text-stone-800">
                        {formatCOP(item.unitPrice * item.quantity)}
                      </p>
                    </div>
                    <div className="flex items-center rounded-xl border border-stone-200 bg-white">
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedCoupon(null);
                          onUpdateQty(item.cartKey, -1);
                        }}
                        className="p-1.5 text-stone-600"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center text-xs font-bold">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedCoupon(null);
                          onUpdateQty(item.cartKey, 1);
                        }}
                        className="p-1.5 text-stone-600"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Tipo de entrega */}
              <div className={`grid gap-2 ${initialTable && tenant.features?.tableQr ? 'grid-cols-3' : 'grid-cols-2'}`}>
                <button
                  type="button"
                  onClick={() => setDeliveryType('delivery')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition ${
                    deliveryType === 'delivery'
                      ? 'border-orange-500 bg-orange-50 text-orange-700'
                      : 'border-stone-200 text-stone-600'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" /> Domicilio
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryType('pickup')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition ${
                    deliveryType === 'pickup'
                      ? 'border-orange-500 bg-orange-50 text-orange-700'
                      : 'border-stone-200 text-stone-600'
                  }`}
                >
                  <Store className="h-3.5 w-3.5" /> Recoger
                </button>
                {initialTable && tenant.features?.tableQr && (
                  <button
                    type="button"
                    onClick={() => setDeliveryType('table')}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition ${
                      deliveryType === 'table'
                        ? 'border-orange-500 bg-orange-50 text-orange-700'
                        : 'border-stone-200 text-stone-600'
                    }`}
                  >
                    🍽️ En mesa
                  </button>
                )}
              </div>

              {/* Datos del cliente */}
              <div className="space-y-3">
                {deliveryType === 'table' && (
                  <input
                    type="text"
                    required
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                    placeholder="Número de mesa (ej. 4)"
                    className="w-full rounded-xl border border-orange-300 bg-orange-50/40 px-3.5 py-2.5 text-sm font-bold focus:border-orange-500 focus:outline-none"
                  />
                )}
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Tu nombre completo"
                  className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                />
                <input
                  type="tel"
                  required={deliveryType !== 'table'}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder={
                    deliveryType === 'table'
                      ? 'Tu celular (opcional)'
                      : 'Tu celular / WhatsApp (ej. 3001234567)'
                  }
                  className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                />
                {deliveryType === 'delivery' && (
                  <input
                    type="text"
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Dirección exacta, barrio y referencias"
                    className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                  />
                )}
                <textarea
                  rows={2}
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder="Notas adicionales (ej. billete de $50.000, portería...)"
                  className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm focus:border-orange-500 focus:outline-none"
                />
              </div>

              {/* Cupón */}
              <div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="absolute top-3 left-3 h-4 w-4 text-stone-400" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Código de cupón"
                      className="w-full rounded-xl border border-stone-200 py-2.5 pr-3 pl-9 text-sm uppercase focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleValidateCoupon}
                    className="rounded-xl bg-stone-900 px-4 text-xs font-bold text-white hover:bg-stone-800"
                  >
                    Aplicar
                  </button>
                </div>
                {appliedCoupon && (
                  <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Cupón {appliedCoupon.code} aplicado (-
                    {formatCOP(appliedCoupon.discountAmount)})
                  </p>
                )}
                {couponError && <p className="mt-1.5 text-xs text-red-600">{couponError}</p>}
              </div>

              {/* Propina opcional */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Propina voluntaria
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[0, 5, 10, 15].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setTipPercent(pct)}
                      className={`rounded-xl border py-2 text-xs font-bold transition ${
                        tipPercent === pct
                          ? 'border-orange-500 bg-orange-50 text-orange-700'
                          : 'border-stone-200 text-stone-600'
                      }`}
                    >
                      {pct === 0 ? 'Sin propina' : `${pct}%`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Método de pago */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Método de pago
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                >
                  {tenant.paymentMethods.map((m) => (
                    <option key={m.id} value={m.label}>
                      {m.label}
                    </option>
                  ))}
                </select>
                {selectedPaymentObj?.details && (
                  <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-stone-50 p-2 text-xs text-stone-600">
                    <span className="min-w-0 break-words">{selectedPaymentObj.details}</span>
                    {selectedPaymentObj.type === 'transfer' && (
                      <button
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(selectedPaymentObj.details)}
                        className="shrink-0 rounded-md bg-stone-200 px-2 py-1 text-[10px] font-bold text-stone-800 hover:bg-stone-300"
                      >
                        Copiar
                      </button>
                    )}
                  </div>
                )}
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}
            </div>

            <div className="space-y-3 border-t border-stone-100 bg-white p-5">
              <div className="space-y-1 text-sm">
                <div className="flex justify-between text-stone-600">
                  <span>Subtotal</span>
                  <span>{formatCOP(subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Descuento</span>
                    <span>-{formatCOP(discountAmount)}</span>
                  </div>
                )}
                {deliveryType === 'delivery' && (
                  <div className="flex justify-between text-stone-600">
                    <span>Domicilio</span>
                    <span>{deliveryFee === 0 ? 'Gratis' : formatCOP(deliveryFee)}</span>
                  </div>
                )}
                {tipAmount > 0 && (
                  <div className="flex justify-between text-stone-600">
                    <span>Propina ({tipPercent}%)</span>
                    <span>{formatCOP(tipAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-1 text-base font-extrabold text-stone-900">
                  <span>Total</span>
                  <span>{formatCOP(total)} COP</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !tenant.openStatus.isOpen}
                style={{ backgroundColor: tenant.openStatus.isOpen ? '#16a34a' : undefined }}
                className="w-full rounded-xl bg-stone-300 py-3.5 text-center text-sm font-bold text-white shadow-md transition active:scale-[0.99] disabled:cursor-not-allowed"
              >
                {!tenant.openStatus.isOpen
                  ? 'Negocio cerrado'
                  : submitting
                    ? 'Registrando pedido...'
                    : `Confirmar pedido • ${formatCOP(total)}`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
