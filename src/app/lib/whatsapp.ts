import type { CartItem, OrderDTO } from '../types';
import { formatCOP } from './format';

export interface WhatsAppOrderItem {
  name: string;
  variantName?: string | null;
  quantity: number;
  lineTotal: number;
  extras: string[];
  itemNotes?: string;
}

export interface WhatsAppBaseParams {
  businessName: string;
  whatsappNumber: string;
  orderNumber: string;
  trackingUrl: string;
  customerName: string;
  customerPhone: string;
  deliveryType: 'delivery' | 'pickup' | 'table';
  tableNumber?: string | null;
  deliveryAddress: string;
  deliveryNotes: string;
  paymentMethod: string;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  tipAmount?: number;
  couponCode?: string | null;
  total: number;
}

export interface WhatsAppOrderParams extends WhatsAppBaseParams {
  items: CartItem[];
}

function formatWhatsAppUrl(params: WhatsAppBaseParams, items: WhatsAppOrderItem[]): string {
  const cleanPhone = params.whatsappNumber.replace(/[^\d]/g, '');
  const phone = cleanPhone.startsWith('57') || cleanPhone.length > 10 ? cleanPhone : `57${cleanPhone}`;

  const lines: string[] = [
    `*NUEVO PEDIDO ${params.orderNumber}* 🛍️`,
    `Negocio: *${params.businessName}*`,
    '',
    `👤 *Cliente:* ${params.customerName}`,
    ...(params.customerPhone ? [`📱 *Teléfono:* ${params.customerPhone}`] : []),
    `🚚 *Entrega:* ${
      params.deliveryType === 'table'
        ? `Mesa ${params.tableNumber || ''}`
        : params.deliveryType === 'delivery'
          ? 'Domicilio'
          : 'Recoge en tienda'
    }`,
  ];

  if (params.deliveryType === 'delivery' && params.deliveryAddress) {
    lines.push(`📍 *Dirección:* ${params.deliveryAddress}`);
  }
  if (params.deliveryNotes) {
    lines.push(`📝 *Notas:* ${params.deliveryNotes}`);
  }

  lines.push(`💳 *Pago:* ${params.paymentMethod}`, '', '*Detalle del pedido:*');

  for (const item of items) {
    const variantTxt = item.variantName ? ` (${item.variantName})` : '';
    lines.push(`• ${item.quantity}x *${item.name}${variantTxt}* — ${formatCOP(item.lineTotal)}`);
    if (item.extras.length) {
      lines.push(`   + Extras: ${item.extras.join(', ')}`);
    }
    if (item.itemNotes) {
      lines.push(`   _Nota: ${item.itemNotes}_`);
    }
  }

  lines.push('', `Subtotal: ${formatCOP(params.subtotal)}`);
  if (params.discountAmount > 0) {
    lines.push(`Descuento (${params.couponCode || 'Cupón'}): -${formatCOP(params.discountAmount)}`);
  }
  if (params.deliveryType === 'delivery') {
    lines.push(`Domicilio: ${params.deliveryFee === 0 ? 'GRATIS' : formatCOP(params.deliveryFee)}`);
  }
  if (params.tipAmount && params.tipAmount > 0) {
    lines.push(`Propina: ${formatCOP(params.tipAmount)}`);
  }
  lines.push(`*TOTAL: ${formatCOP(params.total)} COP*`, '', `🔎 *Seguimiento en vivo:* ${params.trackingUrl}`);

  const text = encodeURIComponent(lines.join('\n'));
  return `https://wa.me/${phone}?text=${text}`;
}

export function buildWhatsAppUrl(params: WhatsAppOrderParams): string {
  const mapped: WhatsAppOrderItem[] = params.items.map((item) => ({
    name: item.product.name,
    variantName: item.variant?.name,
    quantity: item.quantity,
    lineTotal: item.unitPrice * item.quantity,
    extras: item.extras.map((e) => e.name),
    itemNotes: item.itemNotes,
  }));
  return formatWhatsAppUrl(params, mapped);
}

export function buildWhatsAppUrlFromOrder(
  order: OrderDTO,
  businessName: string,
  whatsappNumber: string,
  trackingUrl: string,
): string {
  const mapped: WhatsAppOrderItem[] = order.items.map((item) => ({
    name: item.productName,
    variantName: item.variantName,
    quantity: item.quantity,
    lineTotal: item.lineTotal,
    extras: item.extras.map((e) => e.name),
    itemNotes: item.itemNotes,
  }));
  return formatWhatsAppUrl(
    {
      businessName,
      whatsappNumber,
      orderNumber: order.orderNumber,
      trackingUrl,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      deliveryType: order.deliveryType,
      tableNumber: order.tableNumber,
      deliveryAddress: order.deliveryAddress,
      deliveryNotes: order.deliveryNotes,
      paymentMethod: order.paymentMethod,
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee,
      discountAmount: order.discountAmount,
      tipAmount: order.tipAmount,
      couponCode: order.couponCode,
      total: order.total,
    },
    mapped,
  );
}
