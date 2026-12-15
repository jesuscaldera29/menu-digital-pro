import { Bell, Check, CheckCircle2, ChefHat, Clock, Copy, MessageCircle, PackageCheck, Truck, XCircle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { BackButton } from '../components/BackButton';
import { DemoSalesBar } from '../components/DemoSalesBar';
import { EpicLoader } from '../components/EpicLoader';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { apiFetch } from '../lib/api';
import { formatCOP, formatDateTime } from '../lib/format';
import { playNewOrderAlert } from '../lib/sounds';
import { buildWhatsAppUrlFromOrder } from '../lib/whatsapp';
import type { OrderDTO } from '../types';

const DELIVERY_STEPS = [
  { key: 'recibido', label: 'Recibido', icon: Clock },
  { key: 'en_preparacion', label: 'En preparación', icon: ChefHat },
  { key: 'en_camino', label: 'En camino', icon: Truck },
  { key: 'entregado', label: 'Entregado', icon: PackageCheck },
] as const;

const TABLE_OR_PICKUP_STEPS = [
  { key: 'recibido', label: 'Recibido', icon: Clock },
  { key: 'en_preparacion', label: 'En preparación', icon: ChefHat },
  { key: 'en_camino', label: 'Listo', icon: CheckCircle2 },
  { key: 'entregado', label: 'Entregado', icon: PackageCheck },
] as const;

export function TrackingPage() {
  const { token } = useParams<{ token: string }>();
  const location = useLocation();
  const justCreated = Boolean((location.state as { justCreated?: boolean } | null)?.justCreated);
  const [copiedLink, setCopiedLink] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderDTO | null>(null);
  const [tenant, setTenant] = useState<{
    name: string;
    slug: string;
    whatsappNumber: string;
    themeColor: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const push = usePushNotifications();
  const { supported: pushSupported, permission: pushPermission, subscribe: pushSubscribe } = push;
  const prevStatusRef = useRef<OrderDTO['status'] | null>(null);
  const autoSubscribedRef = useRef(false);

  const loadOrder = useCallback(() => {
    if (!token) return;
    apiFetch<{ order: OrderDTO; tenant: typeof tenant }>(`/api/public/orders/${token}`)
      .then((res) => {
        if (prevStatusRef.current && prevStatusRef.current !== res.order.status) {
          playNewOrderAlert();
        }
        prevStatusRef.current = res.order.status;
        setOrder(res.order);
        setTenant(res.tenant);
        setError(null);

        if (
          !autoSubscribedRef.current &&
          res.tenant &&
          pushSupported &&
          pushPermission === 'granted' &&
          res.order.status !== 'entregado'
        ) {
          autoSubscribedRef.current = true;
          pushSubscribe({
            role: 'customer',
            tenantSlug: res.tenant.slug,
            orderId: res.order.id,
          }).catch(() => {});
        }
      })
      .catch((err) => {
        setOrder((prev) => {
          if (!prev) {
            setError(err instanceof Error ? err.message : 'Pedido no encontrado');
          }
          return prev;
        });
      })
      .finally(() => setLoading(false));
  }, [token, pushSupported, pushPermission, pushSubscribe]);

  useEffect(() => {
    loadOrder();
    const timer = setInterval(loadOrder, 6000);
    return () => clearInterval(timer);
  }, [loadOrder]);

  if (loading) {
    return (
      <EpicLoader
        variant="splash"
        title="Buscando tu pedido..."
        subtitle="Conectando con cocina en vivo"
      />
    );
  }

  if (error || !order) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-stone-50 p-6 text-center">
        <p className="text-lg font-bold text-stone-900">Pedido no encontrado</p>
        <p className="mt-1 text-sm text-stone-500">{error}</p>
        <Link to="/" className="mt-4 text-sm font-semibold text-orange-600">
          Volver al menú
        </Link>
      </div>
    );
  }

  const visibleSteps =
    order.deliveryType === 'delivery' ? DELIVERY_STEPS : TABLE_OR_PICKUP_STEPS;
  const currentStepIdx = visibleSteps.findIndex((s) => s.key === order.status);
  const trackingUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/pedido/${order.trackingToken}` : '';
  const whatsappOrderUrl =
    tenant?.whatsappNumber
      ? buildWhatsAppUrlFromOrder(order, tenant.name || 'Negocio', tenant.whatsappNumber, trackingUrl)
      : null;

  function copyTrackingLink() {
    if (!trackingUrl) return;
    navigator.clipboard?.writeText(trackingUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }).catch(() => {});
  }

  async function handleCancelOrder() {
    if (!token || !order || order.status !== 'recibido') return;
    if (!confirm('¿Seguro que deseas cancelar tu pedido?')) return;
    setCancelling(true);
    setCancelError(null);
    try {
      await apiFetch(`/api/public/orders/${encodeURIComponent(token)}/cancel`, {
        method: 'POST',
      });
      setOrder((prev) => (prev ? { ...prev, status: 'cancelado' } : prev));
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'No pudimos cancelar el pedido');
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="min-h-screen bg-stone-100 pb-20">
      <DemoSalesBar />
      <div className="mx-auto max-w-4xl space-y-5 px-4 pt-6 sm:px-6 sm:pt-10">
        {/* Encabezado principal */}
        <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200/80">
          {(justCreated || order.status === 'recibido') && (
            <div className="flex items-center gap-3 bg-emerald-600 px-5 py-3.5 text-white">
              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-100" />
              <div className="min-w-0">
                <p className="text-sm font-extrabold">¡Pedido realizado con éxito!</p>
                <p className="text-xs text-emerald-100">
                  {order.deliveryType === 'table'
                    ? `Tu pedido de Mesa ${order.tableNumber || ''} ya fue enviado a cocina. Aquí ves el estado en vivo.`
                    : 'Aquí puedes ver el estado en vivo y compartir o guardar tu enlace temporal.'}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
            <div className="flex items-start gap-3">
              <BackButton
                fallbackTo={
                  tenant?.slug
                    ? `/${tenant.slug}${order.tableNumber ? `?mesa=${encodeURIComponent(order.tableNumber)}` : ''}`
                    : '/'
                }
                className="mt-1"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  {tenant?.name || 'Seguimiento de pedido'}
                </span>
                {order.deliveryType === 'table' && order.tableNumber && (
                  <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-extrabold text-orange-700">
                    Mesa {order.tableNumber}
                  </span>
                )}
                {order.deliveryType === 'delivery' && (
                  <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-extrabold text-blue-700">
                    Domicilio
                  </span>
                )}
                {order.deliveryType === 'pickup' && (
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-extrabold text-stone-700">
                    Para recoger
                  </span>
                )}
              </div>
              <h1 className="mt-1 text-2xl font-black tracking-tight text-stone-900 sm:text-3xl">
                Pedido {order.orderNumber}
              </h1>
              <p className="mt-0.5 text-xs text-stone-500">{formatDateTime(order.createdAt)}</p>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 rounded-2xl bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200/80">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              En vivo
            </div>
          </div>
        </div>

        {/* Grid responsive: Timeline a la izquierda, Detalle + Acciones a la derecha */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Estado en vivo */}
          <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200/80 lg:col-span-7">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-stone-400">
              Estado de tu pedido
            </h2>

            {order.status === 'cancelado' ? (
              <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-center text-sm font-bold text-red-700">
                Este pedido fue cancelado.
              </div>
            ) : (
              <div className="mt-5 space-y-1">
                {visibleSteps.map((step, idx) => {
                  const Icon = step.icon;
                  const active = idx <= currentStepIdx;
                  const isCurrent = idx === currentStepIdx;
                  const isLast = idx === visibleSteps.length - 1;
                  return (
                    <div key={step.key} className="relative flex gap-4 pb-5 last:pb-0">
                      {!isLast && (
                        <span
                          className={`absolute top-10 left-5 -ml-px h-[calc(100%-2.5rem)] w-0.5 ${
                            idx < currentStepIdx ? 'bg-orange-500' : 'bg-stone-200'
                          }`}
                        />
                      )}
                      <div
                        className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all ${
                          isCurrent
                            ? 'bg-orange-600 text-white ring-4 ring-orange-100'
                            : active
                              ? 'bg-orange-600 text-white'
                              : 'bg-stone-100 text-stone-400'
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="flex flex-1 items-center justify-between pt-1.5">
                        <div>
                          <p
                            className={`text-sm font-extrabold ${
                              active ? 'text-stone-900' : 'text-stone-400'
                            }`}
                          >
                            {step.label}
                          </p>
                          {isCurrent && (
                            <p className="text-xs font-semibold text-orange-600">Estado actual</p>
                          )}
                        </div>
                        {active && !isCurrent && (
                          <span className="text-[11px] font-bold text-emerald-600">Completado</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {push.supported && !push.subscribed && order.status !== 'entregado' && (
              <button
                type="button"
                disabled={push.loading}
                onClick={() =>
                  push.subscribe({
                    role: 'customer',
                    tenantSlug: tenant?.slug,
                    orderId: order.id,
                  })
                }
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-50 py-3 text-sm font-bold text-orange-700 ring-1 ring-orange-200 transition hover:bg-orange-100"
              >
                <Bell className="h-4 w-4" />
                {push.loading ? 'Activando...' : 'Avisarme en mi celular cuando cambie'}
              </button>
            )}
            {push.subscribed && (
              <div className="mt-5 flex items-center justify-center gap-2 rounded-2xl bg-emerald-50 py-2.5 text-xs font-bold text-emerald-700">
                <Bell className="h-3.5 w-3.5" /> Notificaciones activadas para este pedido
              </div>
            )}
            {push.error && (
              <p className="mt-2 text-center text-xs font-medium text-red-600">{push.error}</p>
            )}
          </div>

          {/* Detalle y acciones */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200/80">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-stone-400">
                  Detalle del pedido
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                    order.paymentStatus === 'paid'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {order.paymentStatus === 'paid' ? 'Pagado ✓' : 'Pago pendiente'}
                </span>
              </div>
              <p className="mt-1.5 text-xs font-semibold text-stone-600">
                💳 Método: <span className="text-stone-900">{order.paymentMethod}</span>
                {order.couponCode && (
                  <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    🎟️ {order.couponCode}
                  </span>
                )}
              </p>
              <div className="mt-4 space-y-3">
                {order.items.map((item) => (
                  <div key={item.id} className="flex justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <span className="font-bold text-stone-900">
                        {item.quantity}x {item.productName}
                      </span>
                      {item.variantName && (
                        <span className="text-stone-500"> ({item.variantName})</span>
                      )}
                      {item.extras.length > 0 && (
                        <p className="text-xs text-stone-500">
                          + {item.extras.map((e) => e.name).join(', ')}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 font-bold text-stone-800">
                      {formatCOP(item.lineTotal)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 space-y-1.5 border-t border-stone-100 pt-3.5 text-sm">
                <div className="flex justify-between text-stone-500">
                  <span>Subtotal</span>
                  <span>{formatCOP(order.subtotal)}</span>
                </div>
                {order.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Descuento</span>
                    <span>-{formatCOP(order.discountAmount)}</span>
                  </div>
                )}
                {order.deliveryFee > 0 && (
                  <div className="flex justify-between text-stone-500">
                    <span>Domicilio</span>
                    <span>{formatCOP(order.deliveryFee)}</span>
                  </div>
                )}
                {(order.tipAmount ?? 0) > 0 && (
                  <div className="flex justify-between text-stone-500">
                    <span>Propina</span>
                    <span>{formatCOP(order.tipAmount ?? 0)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-1.5 text-base font-black text-stone-900">
                  <span>Total</span>
                  <span>{formatCOP(order.total)} COP</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {whatsappOrderUrl && (
                <a
                  href={whatsappOrderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-500"
                >
                  <MessageCircle className="h-4 w-4" /> Enviar pedido a WhatsApp
                </a>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  to={
                    tenant?.slug
                      ? `/${tenant.slug}${order.tableNumber ? `?mesa=${encodeURIComponent(order.tableNumber)}` : ''}`
                      : '/'
                  }
                  className="flex items-center justify-center rounded-2xl bg-white py-3 text-center text-xs font-bold text-stone-700 shadow-xs ring-1 ring-stone-200 transition hover:bg-stone-50 sm:text-sm"
                >
                  Volver al menú
                </Link>
                <button
                  type="button"
                  onClick={copyTrackingLink}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-stone-200/80 px-3 py-3 text-xs font-bold text-stone-700 transition hover:bg-stone-200 sm:text-sm"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" /> Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copiar enlace
                    </>
                  )}
                </button>
              </div>

              {order.status === 'recibido' && (
                <div className="pt-1">
                  {cancelError && (
                    <p className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-center text-xs font-bold text-red-700">
                      {cancelError}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={handleCancelOrder}
                    className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-extrabold text-red-700 transition hover:bg-red-100 disabled:opacity-60 sm:text-sm"
                  >
                    <XCircle className="h-4 w-4" />
                    {cancelling ? 'Cancelando pedido...' : 'Cancelar pedido'}
                  </button>
                  <p className="mt-1 text-center text-[11px] text-stone-400">
                    Solo puedes cancelar antes de que pase a preparación.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
