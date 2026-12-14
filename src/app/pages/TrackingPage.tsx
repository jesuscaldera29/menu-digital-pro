import { Bell, Check, CheckCircle2, ChefHat, Clock, Copy, MessageCircle, PackageCheck, Truck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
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
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
      </div>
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

  return (
    <div className="min-h-screen bg-stone-50 p-4 pb-16">
      <div className="mx-auto max-w-lg space-y-4">
        {(justCreated || order.status === 'recibido') && (
          <div className="flex items-center gap-3 rounded-3xl bg-emerald-600 p-4 text-white shadow-sm">
            <CheckCircle2 className="h-8 w-8 shrink-0 text-emerald-100" />
            <div>
              <p className="text-sm font-extrabold">¡Pedido realizado con éxito!</p>
              <p className="text-xs text-emerald-100">
                {order.deliveryType === 'table'
                  ? `Tu pedido de Mesa ${order.tableNumber || ''} ya fue enviado a cocina. Aquí ves el estado en vivo.`
                  : 'Aquí puedes ver el estado en vivo y usar tu enlace temporal de seguimiento.'}
              </p>
            </div>
          </div>
        )}

        <div className="rounded-3xl bg-white p-6 shadow-xs ring-1 ring-stone-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                {tenant?.name || 'Seguimiento de pedido'}
                {order.deliveryType === 'table' && order.tableNumber
                  ? ` • Mesa ${order.tableNumber}`
                  : ''}
              </p>
              <h1 className="mt-0.5 text-2xl font-extrabold text-stone-900">
                Pedido {order.orderNumber}
              </h1>
              <p className="mt-0.5 text-xs text-stone-500">{formatDateTime(order.createdAt)}</p>
            </div>
            <CheckCircle2 className="h-9 w-9 text-emerald-500" />
          </div>

          {order.status === 'cancelado' ? (
            <div className="mt-5 rounded-2xl bg-red-50 p-4 text-center text-sm font-semibold text-red-700">
              Este pedido fue cancelado.
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {visibleSteps.map((step, idx) => {
                const Icon = step.icon;
                const active = idx <= currentStepIdx;
                const isCurrent = idx === currentStepIdx;
                return (
                  <div key={step.key} className="flex items-center gap-3.5">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${
                        active
                          ? 'bg-orange-600 text-white shadow-sm'
                          : 'bg-stone-100 text-stone-400'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1">
                      <p
                        className={`text-sm font-bold ${
                          active ? 'text-stone-900' : 'text-stone-400'
                        }`}
                      >
                        {step.label}
                      </p>
                      {isCurrent && (
                        <p className="text-xs font-medium text-orange-600">Estado actual</p>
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
            <p className="mt-4 text-center text-xs font-medium text-emerald-600">
              🔔 Notificaciones activadas para este pedido
            </p>
          )}
          {push.error && (
            <p className="mt-2 text-center text-xs font-medium text-red-600">{push.error}</p>
          )}
        </div>

        <div className="rounded-3xl bg-white p-6 shadow-xs ring-1 ring-stone-100">
          <h2 className="text-sm font-bold uppercase tracking-wide text-stone-500">
            Detalle del pedido
          </h2>
          <div className="mt-3 space-y-2.5">
            {order.items.map((item) => (
              <div key={item.id} className="flex justify-between text-sm">
                <div>
                  <span className="font-semibold text-stone-900">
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
                <span className="font-semibold text-stone-800">{formatCOP(item.lineTotal)}</span>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-1 border-t border-stone-100 pt-3 text-sm">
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
            <div className="flex justify-between pt-1 text-base font-extrabold text-stone-900">
              <span>Total</span>
              <span>{formatCOP(order.total)} COP</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Link
            to={
              tenant?.slug
                ? `/m/${tenant.slug}${order.tableNumber ? `?mesa=${encodeURIComponent(order.tableNumber)}` : ''}`
                : '/'
            }
            className="flex-1 rounded-2xl bg-white py-3 text-center text-sm font-bold text-stone-700 shadow-xs ring-1 ring-stone-200"
          >
            Volver al menú
          </Link>
          {whatsappOrderUrl && (
            <a
              href={whatsappOrderUrl}
              target="_blank"
              rel="noreferrer"
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-xs hover:bg-emerald-500"
            >
              <MessageCircle className="h-4 w-4" />
              {order.deliveryType === 'table'
                ? 'Enviar a WhatsApp (opcional)'
                : 'Enviar por WhatsApp'}
            </a>
          )}
        </div>

        <button
          type="button"
          onClick={copyTrackingLink}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-stone-100 py-2.5 text-xs font-semibold text-stone-600 hover:bg-stone-200"
        >
          {copiedLink ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" /> Enlace temporal copiado
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" /> Copiar enlace temporal de seguimiento
            </>
          )}
        </button>
      </div>
    </div>
  );
}
