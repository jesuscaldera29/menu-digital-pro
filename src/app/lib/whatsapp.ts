import type { CartItem } from '../types';
import { formatCOP } from './format';

export interface WhatsAppOrderParams {
  businessName: string;
  whatsappNumber: string;
  orderNumber: string;
  trackingUrl: string;
  customerName: string;
  customerPhone: string;
  deliveryType: 'delivery' | 'pickup' | 'table';
  tableNumber?: string;
  deliveryAddress: string;
  deliveryNotes: string;
  paymentMethod: string;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  tipAmount?: number;
  couponCode?: string;
  total: number;
}

export function buildWhatsAppUrl(params: WhatsAppOrderParams): string {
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

  for (const item of params.items) {
    const variantTxt = item.variant ? ` (${item.variant.name})` : '';
    lines.push(`• ${item.quantity}x *${item.product.name}${variantTxt}* — ${formatCOP(item.unitPrice * item.quantity)}`);
    if (item.extras.length) {
      lines.push(`   + Extras: ${item.extras.map((e) => e.name).join(', ')}`);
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
