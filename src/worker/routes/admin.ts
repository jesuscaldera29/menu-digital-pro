import { and, asc, desc, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { getDb } from '../db';
import {
  cashExpenses,
  cashShifts,
  categories,
  coupons,
  extraGroups,
  extras,
  orderItems,
  orders,
  productExtraGroups,
  products,
  productVariants,
  pushSubscriptions,
  qrCardSettings,
  scheduledNotifications,
  tableAlerts,
  tenants,
  users,
} from '../db/schema';
import { hashPassword } from '../lib/auth';
import { sendWebPush } from '../lib/webpush';
import {
  getEffectiveTenantId,
  requireAdmin,
  requireAuth,
  requireRoles,
  requireStaff,
  type AppVariables,
} from '../middleware/auth';
import type { Env } from '../types';
import {
  aiPushGenerateSchema,
  cashExpenseSchema,
  categorySchema,
  closeShiftSchema,
  couponSchema,
  extraGroupSchema,
  openShiftSchema,
  payOrderSchema,
  productSchema,
  qrCardSettingsSchema,
  scheduledPushSchema,
  settleDriverSchema,
  staffSchema,
  tenantSettingsSchema,
  updateOrderStatusSchema,
} from '../validators/schemas';
import { dispatchPushList, notifyOrderCustomer } from './push';

export const adminRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

adminRoutes.use('*', requireAuth, requireStaff);

function slugify(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const STATUS_LABELS: Record<string, string> = {
  recibido: 'Recibido',
  en_preparacion: 'En preparación 👨‍🍳',
  en_camino: 'En camino 🛵',
  entregado: 'Entregado ✅',
  cancelado: 'Cancelado ❌',
};

function getColombiaDatePrefix(timezone = 'America/Bogota'): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function formatDateInTz(rawDate: string, timezone = 'America/Bogota'): string {
  if (!rawDate) return '';
  const normalized =
    rawDate.includes('T') || rawDate.endsWith('Z')
      ? rawDate
      : `${rawDate.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return rawDate.slice(0, 10);
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

const ALLOWED_STATUS_TRANSITIONS: Record<string, string[]> = {
  recibido: ['en_preparacion', 'en_camino', 'entregado', 'cancelado'],
  en_preparacion: ['en_camino', 'entregado'],
  en_camino: ['entregado'],
  entregado: [],
  cancelado: [],
};

function getColombiaDateOffset(timezone = 'America/Bogota', offsetDays = 0): string {
  const target = new Date(Date.now() + offsetDays * 86400_000);
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(target);
  } catch {
    return target.toISOString().slice(0, 10);
  }
}

// --- RESUMEN / KPIs ---
adminRoutes.get('/stats', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const db = getDb(c.env.DB);

  const tenant = await db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
  const allOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.tenantId, tenantId))
    .orderBy(desc(orders.createdAt))
    .all();

  const tz = tenant?.timezone || 'America/Bogota';
  const todayPrefix = getColombiaDatePrefix(tz);
  const yesterdayPrefix = getColombiaDateOffset(tz, -1);

  const validOrders = allOrders.filter((o) => o.status !== 'cancelado');
  const todayOrders = validOrders.filter((o) => formatDateInTz(o.createdAt, tz) === todayPrefix);
  const yesterdayOrders = validOrders.filter((o) => formatDateInTz(o.createdAt, tz) === yesterdayPrefix);
  const pendingOrders = allOrders.filter((o) =>
    ['recibido', 'en_preparacion', 'en_camino'].includes(o.status),
  );

  const salesToday = todayOrders.reduce((acc, o) => acc + o.total, 0);
  const tipsToday = todayOrders.reduce((acc, o) => acc + (o.tipAmount || 0), 0);
  const deliveryFeesToday = todayOrders.reduce((acc, o) => acc + (o.deliveryFee || 0), 0);
  const netSalesToday = Math.max(0, salesToday - tipsToday - deliveryFeesToday);
  const salesYesterday = yesterdayOrders.reduce((acc, o) => acc + o.total, 0);
  const salesDeltaPercent =
    salesYesterday > 0 ? Math.round(((salesToday - salesYesterday) / salesYesterday) * 100) : null;

  const totalRevenue = validOrders.reduce((acc, o) => acc + o.total, 0);
  const avgTicket = validOrders.length ? Math.round(totalRevenue / validOrders.length) : 0;

  const summarizeChannels = (list: typeof validOrders) => {
    const res = {
      table: { count: 0, revenue: 0 },
      delivery: { count: 0, revenue: 0 },
      pickup: { count: 0, revenue: 0 },
    };
    for (const o of list) {
      const key =
        o.deliveryType === 'table'
          ? 'table'
          : o.deliveryType === 'delivery'
            ? 'delivery'
            : 'pickup';
      res[key].count += 1;
      res[key].revenue += o.total;
    }
    return res;
  };

  const paymentsToday = { cash: 0, transfer: 0, pending: 0 };
  for (const o of todayOrders) {
    if (o.paymentStatus !== 'paid') {
      paymentsToday.pending += o.total;
    } else {
      const m = (o.paymentMethod || '').toLowerCase();
      if (m.includes('efectivo') || m.includes('cash')) paymentsToday.cash += o.total;
      else paymentsToday.transfer += o.total;
    }
  }

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const offset = i - 6;
    const prefix = getColombiaDateOffset(tz, offset);
    const dayOrders = validOrders.filter((o) => formatDateInTz(o.createdAt, tz) === prefix);
    const d = new Date(`${prefix}T12:00:00Z`);
    const label = new Intl.DateTimeFormat('es-CO', { weekday: 'short', timeZone: 'UTC' })
      .format(d)
      .replace('.', '');
    return {
      date: prefix,
      label: offset === 0 ? 'Hoy' : label,
      orders: dayOrders.length,
      revenue: dayOrders.reduce((acc, o) => acc + o.total, 0),
    };
  });

  const validIds = validOrders.map((o) => o.id);
  const allItems = validIds.length
    ? await db.select().from(orderItems).where(inArray(orderItems.orderId, validIds)).all()
    : [];
  const productMap = new Map<string, { name: string; quantity: number; revenue: number }>();
  for (const it of allItems) {
    const key = it.productName.trim();
    const prev = productMap.get(key) || { name: key, quantity: 0, revenue: 0 };
    prev.quantity += it.quantity;
    prev.revenue += it.lineTotal;
    productMap.set(key, prev);
  }
  const topProducts = Array.from(productMap.values())
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, 5);

  const pendingAlerts = await db
    .select({ id: tableAlerts.id })
    .from(tableAlerts)
    .where(and(eq(tableAlerts.tenantId, tenantId), eq(tableAlerts.status, 'pending')))
    .all();

  return c.json({
    tenant: tenant
      ? {
          id: tenant.id,
          slug: tenant.slug,
          name: tenant.name,
          customDomain: tenant.customDomain,
          tableCount: tenant.tableCount || 10,
        }
      : null,
    stats: {
      ordersToday: todayOrders.length,
      salesToday,
      netSalesToday,
      tipsToday,
      deliveryFeesToday,
      salesYesterday,
      salesDeltaPercent,
      pendingCount: pendingOrders.length,
      pendingAlertsCount: pendingAlerts.length,
      avgTicket,
      totalOrders: validOrders.length,
      totalRevenue,
      channelsToday: summarizeChannels(todayOrders),
      channelsTotal: summarizeChannels(validOrders),
      paymentsToday,
      last7Days,
      topProducts,
    },
    recentOrders: allOrders.slice(0, 5),
  });
});

// --- DIRECTORIO DE CLIENTES (CRM CLASIFICADO) ---
adminRoutes.get('/customers', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const db = getDb(c.env.DB);

  const allOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.tenantId, tenantId))
    .orderBy(desc(orders.createdAt))
    .all();

  const map = new Map<
    string,
    {
      phone: string;
      name: string;
      ordersCount: number;
      totalSpent: number;
      lastOrderAt: string;
      lastAddress: string;
      channels: Record<string, number>;
    }
  >();

  const tableMap = new Map<
    string,
    { tableNumber: string; ordersCount: number; totalSpent: number; lastOrderAt: string }
  >();

  for (const o of allOrders) {
    if (o.status === 'cancelado') continue;
    const cleanPhone = (o.customerPhone || '').replace(/[^\d]/g, '');

    if (cleanPhone.length < 7) {
      const tKey = o.tableNumber?.trim() || (o.deliveryType === 'table' ? 'Mesa' : 'Mostrador');
      const tPrev = tableMap.get(tKey);
      if (!tPrev) {
        tableMap.set(tKey, {
          tableNumber: tKey,
          ordersCount: 1,
          totalSpent: o.total,
          lastOrderAt: o.createdAt,
        });
      } else {
        tPrev.ordersCount += 1;
        tPrev.totalSpent += o.total;
      }
      continue;
    }

    const prev = map.get(cleanPhone);
    if (!prev) {
      map.set(cleanPhone, {
        phone: o.customerPhone,
        name: o.customerName,
        ordersCount: 1,
        totalSpent: o.total,
        lastOrderAt: o.createdAt,
        lastAddress: o.deliveryAddress || '',
        channels: { [o.deliveryType]: 1 },
      });
    } else {
      prev.ordersCount += 1;
      prev.totalSpent += o.total;
      prev.channels[o.deliveryType] = (prev.channels[o.deliveryType] || 0) + 1;
      if (!prev.lastAddress && o.deliveryAddress) prev.lastAddress = o.deliveryAddress;
    }
  }

  const nowMs = Date.now();
  const customers = Array.from(map.values())
    .map((cItem) => {
      const normalized = cItem.lastOrderAt.includes('T')
        ? cItem.lastOrderAt
        : `${cItem.lastOrderAt.replace(' ', 'T')}Z`;
      const lastMs = new Date(normalized).getTime();
      const daysSinceLastOrder = Number.isNaN(lastMs)
        ? 0
        : Math.max(0, Math.floor((nowMs - lastMs) / 86400_000));
      const segment: 'vip' | 'frequent' | 'new' | 'inactive' =
        cItem.ordersCount >= 5 || cItem.totalSpent >= 150000
          ? 'vip'
          : daysSinceLastOrder >= 15
            ? 'inactive'
            : cItem.ordersCount >= 2
              ? 'frequent'
              : 'new';
      const preferredChannel =
        Object.entries(cItem.channels).sort((a, b) => b[1] - a[1])[0]?.[0] || 'delivery';

      return {
        phone: cItem.phone,
        name: cItem.name,
        ordersCount: cItem.ordersCount,
        totalSpent: cItem.totalSpent,
        avgTicket: Math.round(cItem.totalSpent / cItem.ordersCount),
        lastOrderAt: cItem.lastOrderAt,
        lastAddress: cItem.lastAddress,
        daysSinceLastOrder,
        preferredChannel,
        segment,
      };
    })
    .sort((a, b) => b.totalSpent - a.totalSpent);

  const tableStats = Array.from(tableMap.values()).sort((a, b) => b.totalSpent - a.totalSpent);

  return c.json({
    customers,
    tableStats,
    summary: {
      totalCustomers: customers.length,
      vipCount: customers.filter((x) => x.segment === 'vip').length,
      frequentCount: customers.filter((x) => x.segment === 'frequent').length,
      newCount: customers.filter((x) => x.segment === 'new').length,
      inactiveCount: customers.filter((x) => x.segment === 'inactive').length,
    },
  });
});

// --- IMPORTAR PRODUCTOS CSV ---
adminRoutes.post('/products/import', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const body = (await c.req.json().catch(() => null)) as {
    rows?: Array<{ name: string; category: string; price: number; description?: string; imageUrl?: string }>;
  } | null;

  if (!body?.rows?.length) {
    return c.json({ error: 'No hay filas válidas para importar' }, 400);
  }

  const db = getDb(c.env.DB);
  const existingCats = await db.select().from(categories).where(eq(categories.tenantId, tenantId)).all();
  const catMap = new Map(existingCats.map((cat) => [cat.name.toLowerCase().trim(), cat.id]));

  let imported = 0;
  for (const row of body.rows) {
    if (!row.name?.trim()) continue;
    const catName = (row.category || 'General').trim();
    let catId = catMap.get(catName.toLowerCase());
    if (!catId) {
      catId = crypto.randomUUID();
      await db.insert(categories).values({
        id: catId,
        tenantId,
        name: catName,
        slug: `${slugify(catName)}-${catId.slice(0, 4)}`,
        sortOrder: catMap.size,
        isActive: true,
      });
      catMap.set(catName.toLowerCase(), catId);
    }

    const prodId = crypto.randomUUID();
    await db.insert(products).values({
      id: prodId,
      tenantId,
      categoryId: catId,
      name: row.name.trim(),
      slug: `${slugify(row.name)}-${prodId.slice(0, 4)}`,
      description: (row.description || '').trim(),
      basePrice: Math.max(0, Math.round(Number(row.price) || 0)),
      imageUrl: (row.imageUrl || '').trim(),
      isAvailable: true,
    });
    imported += 1;
  }

  return c.json({ ok: true, imported }, 201);
});

// --- PEDIDOS ---
adminRoutes.get('/orders', async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);

  const db = getDb(c.env.DB);
  const status = c.req.query('status');
  const date = c.req.query('date'); // YYYY-MM-DD

  const tenant = await db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
  const tz = tenant?.timezone || 'America/Bogota';

  const conditions = [eq(orders.tenantId, tenantId)];
  if (status && status !== 'all') {
    conditions.push(eq(orders.status, status));
  }

  const rawList = await db
    .select()
    .from(orders)
    .where(and(...conditions))
    .orderBy(desc(orders.createdAt))
    .limit(date ? 250 : 100)
    .all();

  const orderList = date
    ? rawList.filter((o) => formatDateInTz(o.createdAt, tz) === date)
    : rawList;

  const orderIds = orderList.map((o) => o.id);
  const items = orderIds.length
    ? await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)).all()
    : [];

  const itemsByOrder = new Map<string, typeof items>();
  for (const it of items) {
    const list = itemsByOrder.get(it.orderId) ?? [];
    list.push(it);
    itemsByOrder.set(it.orderId, list);
  }

  return c.json({
    orders: orderList.map((o) => ({
      ...o,
      items: (itemsByOrder.get(o.id) ?? []).map((i) => ({
        ...i,
        extras: JSON.parse(i.extrasJson || '[]'),
      })),
    })),
  });
});

adminRoutes.patch('/orders/:id/status', async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);

  const orderId = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = updateOrderStatusSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Estado inválido' }, 400);

  const db = getDb(c.env.DB);
  const existing = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.tenantId, tenantId)))
    .get();
  if (!existing) return c.json({ error: 'Pedido no encontrado' }, 404);

  const nextStatus = parsed.data.status;
  if (existing.status === nextStatus) {
    return c.json({ ok: true, status: nextStatus });
  }

  const allowedNext = ALLOWED_STATUS_TRANSITIONS[existing.status] ?? [];
  if (!allowedNext.includes(nextStatus)) {
    if (nextStatus === 'cancelado') {
      return c.json(
        {
          error:
            'Solo se puede cancelar un pedido en estado Recibido (antes de iniciar preparación).',
        },
        400,
      );
    }
    return c.json(
      {
        error: `No se puede cambiar de "${STATUS_LABELS[existing.status] || existing.status}" a "${STATUS_LABELS[nextStatus] || nextStatus}". El flujo de pedidos solo avanza.`,
      },
      400,
    );
  }

  const user = c.get('user');
  if (user.role === 'cook' && !['en_preparacion', 'en_camino'].includes(nextStatus)) {
    return c.json({ error: 'Cocina solo puede pasar a En preparación o Listo' }, 403);
  }
  if (user.role === 'waiter' && (existing.deliveryType !== 'table' || nextStatus !== 'entregado')) {
    return c.json({ error: 'Mesero solo puede entregar pedidos de mesa' }, 403);
  }
  if (
    user.role === 'driver' &&
    (existing.deliveryType !== 'delivery' || !['en_camino', 'entregado'].includes(nextStatus))
  ) {
    return c.json({ error: 'Repartidor solo puede actualizar domicilios a En camino o Entregado' }, 403);
  }
  if (user.role === 'cashier' && nextStatus !== 'entregado') {
    return c.json({ error: 'Cajero solo puede marcar Entregado' }, 403);
  }

  await db
    .update(orders)
    .set({
      status: parsed.data.status,
      updatedAt: new Date().toISOString(),
      ...(nextStatus === 'entregado' ? { deliveredByName: user.name } : {}),
    })
    .where(eq(orders.id, orderId));

  const tenant = await db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
  const pushIcon = tenant?.logoUrl?.trim() || '/icons/icon-192.svg';

  // Notificar al cliente si activó push en la página de seguimiento
  c.executionCtx.waitUntil(
    notifyOrderCustomer(db, c.env, orderId, {
      title: `Pedido ${existing.orderNumber}`,
      body: `Tu pedido ahora está: ${STATUS_LABELS[parsed.data.status] || parsed.data.status}`,
      url: `/pedido/${existing.trackingToken}`,
      tag: `customer-order-${orderId}-${Date.now()}`,
      icon: pushIcon,
      badge: '/icons/icon-192.svg',
      orderId,
      orderNumber: existing.orderNumber,
      requireInteraction: true,
    }),
  );

  return c.json({ ok: true, status: parsed.data.status });
});

// --- CAJA / COBRO ---
adminRoutes.post(
  '/orders/:id/pay',
  requireRoles('cashier', 'driver', 'manager', 'owner', 'superadmin'),
  async (c) => {
    const tenantId = getEffectiveTenantId(c);
    if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
    const orderId = c.req.param('id');
    if (!orderId) return c.json({ error: 'ID requerido' }, 400);
    const body = await c.req.json().catch(() => null);
    const parsed = payOrderSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Datos de cobro inválidos' }, 400);

    const db = getDb(c.env.DB);
    const existing = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.tenantId, tenantId)))
      .get();
    if (!existing) return c.json({ error: 'Pedido no encontrado' }, 404);

    const user = c.get('user');
    if (user.role === 'driver' && existing.deliveryType !== 'delivery') {
      return c.json({ error: 'Repartidor solo puede cobrar domicilios' }, 403);
    }

    const now = new Date().toISOString();
    const openShift = await db
      .select({ id: cashShifts.id })
      .from(cashShifts)
      .where(and(eq(cashShifts.tenantId, tenantId), eq(cashShifts.status, 'open')))
      .get();

    const nextTip =
      parsed.data.tipAmount !== undefined ? parsed.data.tipAmount : existing.tipAmount || 0;
    const nextTotal = Math.max(
      0,
      existing.subtotal - existing.discountAmount + existing.deliveryFee + nextTip,
    );

    await db
      .update(orders)
      .set({
        paymentStatus: 'paid',
        paymentMethod: parsed.data.paymentMethod,
        tipAmount: nextTip,
        total: nextTotal,
        paidAmount: parsed.data.paidAmount,
        paidAt: now,
        collectedByName: user.name,
        collectedByRole: user.role,
        driverSettled: user.role !== 'driver',
        shiftId: openShift?.id || existing.shiftId || null,
        updatedAt: now,
        ...(parsed.data.markDelivered
          ? { status: 'entregado', deliveredByName: user.name }
          : {}),
      })
      .where(eq(orders.id, orderId));

    if (parsed.data.markDelivered) {
      const tenant = await db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
      const pushIcon = tenant?.logoUrl?.trim() || '/icons/icon-192.svg';
      c.executionCtx.waitUntil(
        notifyOrderCustomer(db, c.env, orderId, {
          title: `Pedido ${existing.orderNumber}`,
          body: `Tu pedido ahora está: ${STATUS_LABELS.entregado}`,
          url: `/pedido/${existing.trackingToken}`,
          tag: `customer-order-${orderId}-${Date.now()}`,
          icon: pushIcon,
          badge: '/icons/icon-192.svg',
          orderId,
          orderNumber: existing.orderNumber,
          requireInteraction: true,
        }),
      );
    }

    return c.json({ ok: true });
  },
);

function isCashPaymentMethod(method: string): boolean {
  const m = (method || '').toLowerCase();
  return m.includes('efectivo') || m.includes('cash');
}

async function computeCashierMetrics(
  db: ReturnType<typeof getDb>,
  tenantId: string,
  tz: string,
  activeShift: typeof cashShifts.$inferSelect | null,
) {
  const todayPrefix = getColombiaDatePrefix(tz);
  const allOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.tenantId, tenantId))
    .orderBy(desc(orders.createdAt))
    .all();

  const shiftStartMs = activeShift ? new Date(activeShift.openedAt).getTime() : 0;

  const paidOrders = allOrders.filter((o) => {
    if (o.paymentStatus !== 'paid' || o.status === 'cancelado') return false;
    if (activeShift) {
      if (o.shiftId === activeShift.id) return true;
      const paidTs = new Date(o.paidAt || o.createdAt).getTime();
      return !Number.isNaN(paidTs) && paidTs >= shiftStartMs;
    }
    return formatDateInTz(o.paidAt || o.createdAt, tz) === todayPrefix;
  });

  const pendingOrders = allOrders.filter(
    (o) => o.paymentStatus !== 'paid' && o.status !== 'cancelado',
  );

  const shiftExpenses = activeShift
    ? await db
        .select()
        .from(cashExpenses)
        .where(and(eq(cashExpenses.tenantId, tenantId), eq(cashExpenses.shiftId, activeShift.id)))
        .orderBy(desc(cashExpenses.createdAt))
        .all()
    : (
        await db
          .select()
          .from(cashExpenses)
          .where(eq(cashExpenses.tenantId, tenantId))
          .orderBy(desc(cashExpenses.createdAt))
          .all()
      ).filter((ex) => formatDateInTz(ex.createdAt, tz) === todayPrefix);

  const byMethod: Record<string, number> = {};
  const byCollector: Record<
    string,
    { count: number; total: number; cash: number; transfer: number; tips: number }
  > = {};

  let totalCollected = 0;
  let totalTips = 0;
  let totalDeliveryFees = 0;
  let netProductSales = 0;
  let cashInDrawer = 0;
  let cashWithDrivers = 0;
  let transferCollected = 0;

  const driverMap = new Map<
    string,
    {
      driverName: string;
      ordersCount: number;
      cashAmount: number;
      transferAmount: number;
      orderIds: string[];
    }
  >();

  for (const o of paidOrders) {
    const tip = o.tipAmount || 0;
    const fee = o.deliveryFee || 0;
    const net = Math.max(0, o.total - tip - fee);
    const isCash = isCashPaymentMethod(o.paymentMethod);

    totalCollected += o.total;
    totalTips += tip;
    totalDeliveryFees += fee;
    netProductSales += net;

    byMethod[o.paymentMethod] = (byMethod[o.paymentMethod] || 0) + o.total;

    const who = o.collectedByName || 'Sin asignar';
    if (!byCollector[who]) {
      byCollector[who] = { count: 0, total: 0, cash: 0, transfer: 0, tips: 0 };
    }
    byCollector[who].count += 1;
    byCollector[who].total += o.total;
    byCollector[who].tips += tip;
    if (isCash) byCollector[who].cash += o.total;
    else byCollector[who].transfer += o.total;

    if (isCash) {
      if (o.collectedByRole === 'driver' && !o.driverSettled) {
        cashWithDrivers += o.total;
        const dPrev = driverMap.get(who) || {
          driverName: who,
          ordersCount: 0,
          cashAmount: 0,
          transferAmount: 0,
          orderIds: [],
        };
        dPrev.ordersCount += 1;
        dPrev.cashAmount += o.total;
        dPrev.orderIds.push(o.id);
        driverMap.set(who, dPrev);
      } else {
        cashInDrawer += o.total;
      }
    } else {
      transferCollected += o.total;
      if (o.collectedByRole === 'driver' && !o.driverSettled) {
        const dPrev = driverMap.get(who) || {
          driverName: who,
          ordersCount: 0,
          cashAmount: 0,
          transferAmount: 0,
          orderIds: [],
        };
        dPrev.ordersCount += 1;
        dPrev.transferAmount += o.total;
        dPrev.orderIds.push(o.id);
        driverMap.set(who, dPrev);
      }
    }
  }

  let cashExpensesTotal = 0;
  let transferExpensesTotal = 0;
  for (const ex of shiftExpenses) {
    if (ex.paymentSource === 'transfer') transferExpensesTotal += ex.amount;
    else cashExpensesTotal += ex.amount;
  }

  const openingCash = activeShift?.openingCash || 0;
  const expectedCashInDrawer = openingCash + cashInDrawer - cashExpensesTotal;

  return {
    totalCollected,
    netProductSales,
    totalTips,
    totalDeliveryFees,
    paidCount: paidOrders.length,
    pendingAmount: pendingOrders.reduce((acc, o) => acc + o.total, 0),
    pendingCount: pendingOrders.length,
    openingCash,
    cashInDrawer,
    cashWithDrivers,
    transferCollected,
    cashExpensesTotal,
    transferExpensesTotal,
    totalExpenses: cashExpensesTotal + transferExpensesTotal,
    expectedCashInDrawer,
    byMethod,
    byCollector,
    driverSettlements: Array.from(driverMap.values()),
    expenses: shiftExpenses,
  };
}

adminRoutes.get(
  '/cashier/summary',
  requireRoles('cashier', 'manager', 'owner', 'superadmin'),
  async (c) => {
    const tenantId = getEffectiveTenantId(c);
    if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
    const db = getDb(c.env.DB);

    const tenant = await db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
    const tz = tenant?.timezone || 'America/Bogota';
    const activeShift =
      (await db
        .select()
        .from(cashShifts)
        .where(and(eq(cashShifts.tenantId, tenantId), eq(cashShifts.status, 'open')))
        .get()) || null;

    const metrics = await computeCashierMetrics(db, tenantId, tz, activeShift);
    return c.json({
      activeShift,
      ...metrics,
    });
  },
);

adminRoutes.get(
  '/cashier/shifts',
  requireRoles('cashier', 'manager', 'owner', 'superadmin'),
  async (c) => {
    const tenantId = getEffectiveTenantId(c);
    if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
    const db = getDb(c.env.DB);
    const shifts = await db
      .select()
      .from(cashShifts)
      .where(eq(cashShifts.tenantId, tenantId))
      .orderBy(desc(cashShifts.openedAt))
      .limit(20)
      .all();
    return c.json({ shifts });
  },
);

adminRoutes.post(
  '/cashier/shifts/open',
  requireRoles('cashier', 'manager', 'owner', 'superadmin'),
  async (c) => {
    const tenantId = getEffectiveTenantId(c);
    if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
    const body = await c.req.json().catch(() => null);
    const parsed = openShiftSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Datos de apertura inválidos' }, 400);

    const db = getDb(c.env.DB);
    const existing = await db
      .select()
      .from(cashShifts)
      .where(and(eq(cashShifts.tenantId, tenantId), eq(cashShifts.status, 'open')))
      .get();
    if (existing) return c.json({ error: 'Ya hay un turno de caja abierto' }, 400);

    const user = c.get('user');
    const id = crypto.randomUUID();
    await db.insert(cashShifts).values({
      id,
      tenantId,
      openedByUserId: user.sub,
      openedByName: user.name,
      openingCash: parsed.data.openingCash,
      openedAt: new Date().toISOString(),
      notes: parsed.data.notes.trim(),
      status: 'open',
    });

    return c.json({ ok: true, id }, 201);
  },
);

adminRoutes.post(
  '/cashier/shifts/close',
  requireRoles('cashier', 'manager', 'owner', 'superadmin'),
  async (c) => {
    const tenantId = getEffectiveTenantId(c);
    if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
    const body = await c.req.json().catch(() => null);
    const parsed = closeShiftSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Ingresa el efectivo contado para cerrar' }, 400);

    const db = getDb(c.env.DB);
    const activeShift = await db
      .select()
      .from(cashShifts)
      .where(and(eq(cashShifts.tenantId, tenantId), eq(cashShifts.status, 'open')))
      .get();
    if (!activeShift) return c.json({ error: 'No hay turno abierto para cerrar' }, 400);

    const tenant = await db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
    const tz = tenant?.timezone || 'America/Bogota';
    const metrics = await computeCashierMetrics(db, tenantId, tz, activeShift);

    const expectedCash = metrics.expectedCashInDrawer;
    const difference = parsed.data.countedCash - expectedCash;
    const now = new Date().toISOString();
    const user = c.get('user');

    await db
      .update(cashShifts)
      .set({
        closedByUserId: user.sub,
        closedByName: user.name,
        closedAt: now,
        expectedCash,
        countedCash: parsed.data.countedCash,
        difference,
        totalSales: metrics.totalCollected,
        totalCash: metrics.cashInDrawer,
        totalTransfer: metrics.transferCollected,
        totalTips: metrics.totalTips,
        totalDeliveryFees: metrics.totalDeliveryFees,
        totalExpenses: metrics.totalExpenses,
        notes: parsed.data.notes.trim() || activeShift.notes || '',
        status: 'closed',
      })
      .where(eq(cashShifts.id, activeShift.id));

    return c.json({
      ok: true,
      expectedCash,
      countedCash: parsed.data.countedCash,
      difference,
    });
  },
);

adminRoutes.post(
  '/cashier/expenses',
  requireRoles('cashier', 'manager', 'owner', 'superadmin'),
  async (c) => {
    const tenantId = getEffectiveTenantId(c);
    if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
    const body = await c.req.json().catch(() => null);
    const parsed = cashExpenseSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Datos de gasto inválidos' }, 400);

    const db = getDb(c.env.DB);
    const activeShift = await db
      .select({ id: cashShifts.id })
      .from(cashShifts)
      .where(and(eq(cashShifts.tenantId, tenantId), eq(cashShifts.status, 'open')))
      .get();

    const user = c.get('user');
    const id = crypto.randomUUID();
    await db.insert(cashExpenses).values({
      id,
      tenantId,
      shiftId: activeShift?.id || null,
      createdByName: user.name,
      category: parsed.data.category.trim(),
      description: parsed.data.description.trim(),
      amount: parsed.data.amount,
      paymentSource: parsed.data.paymentSource,
      createdAt: new Date().toISOString(),
    });

    return c.json({ ok: true, id }, 201);
  },
);

adminRoutes.delete(
  '/cashier/expenses/:id',
  requireRoles('cashier', 'manager', 'owner', 'superadmin'),
  async (c) => {
    const tenantId = getEffectiveTenantId(c);
    if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
    const id = c.req.param('id');
    if (!id) return c.json({ error: 'ID requerido' }, 400);

    const db = getDb(c.env.DB);
    await db
      .delete(cashExpenses)
      .where(and(eq(cashExpenses.id, id), eq(cashExpenses.tenantId, tenantId)));
    return c.json({ ok: true });
  },
);

adminRoutes.post(
  '/cashier/drivers/settle',
  requireRoles('cashier', 'manager', 'owner', 'superadmin'),
  async (c) => {
    const tenantId = getEffectiveTenantId(c);
    if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
    const body = await c.req.json().catch(() => null);
    const parsed = settleDriverSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'Pedidos requeridos para liquidar' }, 400);

    const db = getDb(c.env.DB);
    const openShift = await db
      .select({ id: cashShifts.id })
      .from(cashShifts)
      .where(and(eq(cashShifts.tenantId, tenantId), eq(cashShifts.status, 'open')))
      .get();
    const now = new Date().toISOString();

    await db
      .update(orders)
      .set({
        driverSettled: true,
        driverSettledAt: now,
        ...(openShift?.id ? { shiftId: openShift.id } : {}),
        updatedAt: now,
      })
      .where(and(eq(orders.tenantId, tenantId), inArray(orders.id, parsed.data.orderIds)));

    return c.json({ ok: true });
  },
);

// --- CONTEXTO BÁSICO PARA STAFF (SIN EXPONER SETTINGS COMPLETOS) ---
adminRoutes.get('/staff-context', async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const db = getDb(c.env.DB);
  const tenant = await db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
  if (!tenant) return c.json({ error: 'Negocio no encontrado' }, 404);
  return c.json({
    tenant: {
      id: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      tableCount: tenant.tableCount,
    },
  });
});

// --- ALERTAS DE MESA (LLAMAR MESERO / PEDIR CUENTA) ---
adminRoutes.get(
  '/table-alerts',
  requireRoles('waiter', 'cashier', 'manager', 'owner', 'superadmin'),
  async (c) => {
    const tenantId = getEffectiveTenantId(c);
    if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
    const db = getDb(c.env.DB);
    const alerts = await db
      .select()
      .from(tableAlerts)
      .where(and(eq(tableAlerts.tenantId, tenantId), eq(tableAlerts.status, 'pending')))
      .orderBy(desc(tableAlerts.createdAt))
      .all();
    return c.json({ alerts });
  },
);

adminRoutes.patch(
  '/table-alerts/:id/attend',
  requireRoles('waiter', 'cashier', 'manager', 'owner', 'superadmin'),
  async (c) => {
    const tenantId = getEffectiveTenantId(c);
    if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
    const id = c.req.param('id');
    if (!id) return c.json({ error: 'ID requerido' }, 400);
    const db = getDb(c.env.DB);
    await db
      .update(tableAlerts)
      .set({ status: 'attended', attendedAt: new Date().toISOString() })
      .where(and(eq(tableAlerts.id, id), eq(tableAlerts.tenantId, tenantId)));
    return c.json({ ok: true });
  },
);

// --- CATÁLOGO DE SOLO LECTURA PARA MESEROS ---
adminRoutes.get('/staff-catalog', async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const db = getDb(c.env.DB);

  const cats = await db
    .select()
    .from(categories)
    .where(and(eq(categories.tenantId, tenantId), eq(categories.isActive, true)))
    .orderBy(asc(categories.sortOrder), asc(categories.name))
    .all();

  const prods = await db
    .select()
    .from(products)
    .where(and(eq(products.tenantId, tenantId), eq(products.isAvailable, true)))
    .orderBy(asc(products.sortOrder), asc(products.name))
    .all();

  const prodIds = prods.map((p) => p.id);
  const variants = prodIds.length
    ? await db.select().from(productVariants).where(inArray(productVariants.productId, prodIds)).all()
    : [];
  const prodLinks = prodIds.length
    ? await db.select().from(productExtraGroups).where(inArray(productExtraGroups.productId, prodIds)).all()
    : [];

  const groups = await db
    .select()
    .from(extraGroups)
    .where(eq(extraGroups.tenantId, tenantId))
    .orderBy(asc(extraGroups.sortOrder))
    .all();
  const groupIds = groups.map((g) => g.id);
  const allExtras = groupIds.length
    ? await db.select().from(extras).where(inArray(extras.groupId, groupIds)).all()
    : [];

  const groupMap = new Map(
    groups.map((g) => [g.id, { ...g, extras: allExtras.filter((e) => e.groupId === g.id) }]),
  );

  return c.json({
    categories: cats,
    products: prods.map((p) => ({
      ...p,
      variants: variants.filter((v) => v.productId === p.id),
      extraGroups: prodLinks
        .filter((l) => l.productId === p.id)
        .map((l) => groupMap.get(l.groupId))
        .filter(Boolean),
    })),
  });
});

// --- CERRAR MESA (COBRAR TODOS LOS PEDIDOS ABIERTOS DE LA MESA Y LIBERARLA) ---
adminRoutes.post(
  '/tables/:tableNumber/close',
  requireRoles('waiter', 'cashier', 'manager', 'owner', 'superadmin'),
  async (c) => {
    const tenantId = getEffectiveTenantId(c);
    if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
    const tableNumber = c.req.param('tableNumber');
    if (!tableNumber) return c.json({ error: 'Mesa requerida' }, 400);

    const body = (await c.req.json().catch(() => null)) as { paymentMethod?: string } | null;
    const paymentMethod = body?.paymentMethod?.trim() || 'Efectivo';

    const db = getDb(c.env.DB);
    const openOrders = await db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, tenantId),
          eq(orders.deliveryType, 'table'),
          eq(orders.tableNumber, tableNumber),
        ),
      )
      .all();

    const toClose = openOrders.filter(
      (o) => o.status !== 'cancelado' && o.paymentStatus !== 'paid',
    );
    const now = new Date().toISOString();
    const user = c.get('user');

    const openShift = await db
      .select({ id: cashShifts.id })
      .from(cashShifts)
      .where(and(eq(cashShifts.tenantId, tenantId), eq(cashShifts.status, 'open')))
      .get();

    for (const o of toClose) {
      await db
        .update(orders)
        .set({
          paymentStatus: 'paid',
          paymentMethod,
          paidAmount: o.total,
          paidAt: now,
          collectedByName: user.name,
          collectedByRole: user.role,
          driverSettled: user.role !== 'driver',
          shiftId: openShift?.id || o.shiftId || null,
          deliveredByName: o.deliveredByName || user.name,
          status: 'entregado',
          updatedAt: now,
        })
        .where(eq(orders.id, o.id));
    }

    await db
      .update(tableAlerts)
      .set({ status: 'attended', attendedAt: now })
      .where(
        and(
          eq(tableAlerts.tenantId, tenantId),
          eq(tableAlerts.tableNumber, tableNumber),
          eq(tableAlerts.status, 'pending'),
        ),
      );

    return c.json({ ok: true, closedCount: toClose.length });
  },
);

// --- PERSONAL / ROLES ---
adminRoutes.get('/staff', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const db = getDb(c.env.DB);
  const list = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      isActive: users.isActive,
      staffAccessPass: users.staffAccessPass,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.tenantId, tenantId))
    .all();
  return c.json({
    staff: list.map((u) => ({
      ...u,
      staffAccessPass: ['owner', 'superadmin'].includes(u.role) ? null : (u.staffAccessPass || null),
    })),
  });
});

adminRoutes.post('/staff', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const body = await c.req.json().catch(() => null);
  const parsed = staffSchema.safeParse(body);
  if (!parsed.success || !parsed.data.password) {
    return c.json({ error: 'Nombre, correo, rol y contraseña (mín 6) son requeridos' }, 400);
  }

  const db = getDb(c.env.DB);
  const email = parsed.data.email.toLowerCase().trim();
  const exists = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).get();
  if (exists) return c.json({ error: 'Ya existe un usuario con ese correo' }, 400);

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(parsed.data.password);
  await db.insert(users).values({
    id,
    tenantId,
    name: parsed.data.name.trim(),
    email,
    passwordHash,
    staffAccessPass: parsed.data.password,
    role: parsed.data.role,
    isActive: parsed.data.isActive,
  });
  return c.json({ id }, 201);
});

adminRoutes.patch('/staff/:id', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const id = c.req.param('id');
  if (!id) return c.json({ error: 'ID requerido' }, 400);
  const body = await c.req.json().catch(() => null);
  const parsed = staffSchema.partial().safeParse(body);
  if (!parsed.success) return c.json({ error: 'Datos inválidos' }, 400);

  const db = getDb(c.env.DB);
  const targetUser = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(and(eq(users.id, id), eq(users.tenantId, tenantId)))
    .get();
  if (!targetUser) return c.json({ error: 'Usuario no encontrado' }, 404);
  if (targetUser.role === 'owner' && c.get('user').role !== 'owner' && c.get('user').role !== 'superadmin') {
    return c.json({ error: 'Solo el dueño o superadmin puede modificar al dueño' }, 403);
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name.trim();
  if (parsed.data.role !== undefined) updateData.role = parsed.data.role;
  if (parsed.data.isActive !== undefined) {
    updateData.isActive = parsed.data.isActive;
    if (!parsed.data.isActive) updateData.tokenVersion = sql`${users.tokenVersion} + 1`;
  }
  if (parsed.data.password) {
    updateData.passwordHash = await hashPassword(parsed.data.password);
    updateData.tokenVersion = sql`${users.tokenVersion} + 1`;
    if (!['owner', 'superadmin'].includes(targetUser.role)) {
      updateData.staffAccessPass = parsed.data.password;
    }
  }

  await db
    .update(users)
    .set(updateData)
    .where(and(eq(users.id, id), eq(users.tenantId, tenantId)));
  return c.json({ ok: true });
});

adminRoutes.delete('/staff/:id', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const id = c.req.param('id');
  if (!id) return c.json({ error: 'ID requerido' }, 400);
  const user = c.get('user');
  if (id === user.sub) return c.json({ error: 'No puedes eliminar tu propio usuario' }, 400);
  const db = getDb(c.env.DB);
  const targetUser = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(and(eq(users.id, id), eq(users.tenantId, tenantId)))
    .get();
  if (targetUser?.role === 'owner') {
    return c.json({ error: 'No se puede eliminar al dueño del negocio' }, 403);
  }
  await db.delete(users).where(and(eq(users.id, id), eq(users.tenantId, tenantId)));
  return c.json({ ok: true });
});

// --- CATÁLOGO ---
adminRoutes.get('/catalog', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const db = getDb(c.env.DB);

  const cats = await db
    .select()
    .from(categories)
    .where(eq(categories.tenantId, tenantId))
    .orderBy(asc(categories.sortOrder), asc(categories.name))
    .all();

  const prods = await db
    .select()
    .from(products)
    .where(eq(products.tenantId, tenantId))
    .orderBy(asc(products.sortOrder), asc(products.name))
    .all();

  const prodIds = prods.map((p) => p.id);
  const variants = prodIds.length
    ? await db.select().from(productVariants).where(inArray(productVariants.productId, prodIds)).all()
    : [];
  const prodLinks = prodIds.length
    ? await db.select().from(productExtraGroups).where(inArray(productExtraGroups.productId, prodIds)).all()
    : [];

  const groups = await db
    .select()
    .from(extraGroups)
    .where(eq(extraGroups.tenantId, tenantId))
    .orderBy(asc(extraGroups.sortOrder))
    .all();
  const groupIds = groups.map((g) => g.id);
  const allExtras = groupIds.length
    ? await db.select().from(extras).where(inArray(extras.groupId, groupIds)).all()
    : [];

  return c.json({
    categories: cats,
    products: prods.map((p) => {
      let media: Array<{ type: 'image' | 'video'; url: string; r2Key?: string }> = [];
      try {
        const parsed = JSON.parse(p.mediaJson || '[]');
        if (Array.isArray(parsed)) media = parsed;
      } catch { /* ignore */ }
      return {
        ...p,
        media,
        mediaEffect: (p.mediaEffect as 'orbital' | 'spin360' | 'none') || 'orbital',
        variants: variants.filter((v) => v.productId === p.id),
        extraGroupIds: prodLinks.filter((l) => l.productId === p.id).map((l) => l.groupId),
      };
    }),
    extraGroups: groups.map((g) => ({
      ...g,
      extras: allExtras.filter((e) => e.groupId === g.id),
    })),
  });
});

adminRoutes.post('/categories', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const body = await c.req.json().catch(() => null);
  const parsed = categorySchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Datos inválidos' }, 400);

  const db = getDb(c.env.DB);
  const id = crypto.randomUUID();
  const slug = parsed.data.slug ? slugify(parsed.data.slug) : `${slugify(parsed.data.name)}-${id.slice(0, 4)}`;

  await db.insert(categories).values({
    id,
    tenantId,
    name: parsed.data.name,
    slug,
    icon: parsed.data.icon,
    description: parsed.data.description,
    imageUrl: parsed.data.imageUrl,
    sortOrder: parsed.data.sortOrder,
    isActive: parsed.data.isActive,
  });

  return c.json({ id, slug }, 201);
});

adminRoutes.patch('/categories/:id', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const id = c.req.param('id');
  if (!id) return c.json({ error: 'ID requerido' }, 400);
  const body = await c.req.json().catch(() => null);
  const parsed = categorySchema.partial().safeParse(body);
  if (!parsed.success) return c.json({ error: 'Datos inválidos' }, 400);

  const db = getDb(c.env.DB);
  await db
    .update(categories)
    .set(parsed.data)
    .where(and(eq(categories.id, id), eq(categories.tenantId, tenantId)));

  return c.json({ ok: true });
});

adminRoutes.delete('/categories/:id', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const id = c.req.param('id');
  if (!id) return c.json({ error: 'ID requerido' }, 400);
  const db = getDb(c.env.DB);
  await db.delete(categories).where(and(eq(categories.id, id), eq(categories.tenantId, tenantId)));
  return c.json({ ok: true });
});

adminRoutes.post('/products', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const body = await c.req.json().catch(() => null);
  const parsed = productSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Datos inválidos', details: parsed.error.flatten() }, 400);

  const db = getDb(c.env.DB);
  const cat = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.id, parsed.data.categoryId), eq(categories.tenantId, tenantId)))
    .get();
  if (!cat) return c.json({ error: 'Categoría no pertenece a este negocio' }, 400);
  const id = crypto.randomUUID();
  const slug = parsed.data.slug ? slugify(parsed.data.slug) : `${slugify(parsed.data.name)}-${id.slice(0, 4)}`;

  const sanitizedMedia = (parsed.data.media || []).map((m) => ({
    type: m.type,
    url: m.url,
    ...(m.r2Key && m.r2Key.startsWith(`${tenantId}/`) ? { r2Key: m.r2Key } : {}),
  }));
  const primaryImage =
    parsed.data.imageUrl ||
    sanitizedMedia.find((m) => m.type === 'image')?.url ||
    '';

  await db.insert(products).values({
    id,
    tenantId,
    categoryId: parsed.data.categoryId,
    name: parsed.data.name,
    slug,
    description: parsed.data.description,
    basePrice: parsed.data.basePrice,
    compareAtPrice: parsed.data.compareAtPrice ?? null,
    imageUrl: primaryImage,
    r2Key:
      parsed.data.r2Key && parsed.data.r2Key.startsWith(`${tenantId}/`)
        ? parsed.data.r2Key
        : null,
    mediaJson: JSON.stringify(sanitizedMedia),
    mediaEffect: parsed.data.mediaEffect || 'orbital',
    isAvailable: parsed.data.isAvailable,
    isFeatured: parsed.data.isFeatured,
    sortOrder: parsed.data.sortOrder,
  });

  if (parsed.data.variants.length) {
    await db.insert(productVariants).values(
      parsed.data.variants.map((v, idx) => ({
        id: crypto.randomUUID(),
        productId: id,
        name: v.name,
        price: v.price,
        isDefault: v.isDefault,
        isAvailable: v.isAvailable,
        sortOrder: idx,
      })),
    );
  }

  if (parsed.data.extraGroupIds.length) {
    const validGroups = await db
      .select({ id: extraGroups.id })
      .from(extraGroups)
      .where(and(inArray(extraGroups.id, parsed.data.extraGroupIds), eq(extraGroups.tenantId, tenantId)))
      .all();
    const validIds = validGroups.map((g) => g.id);
    if (validIds.length) {
      await db.insert(productExtraGroups).values(
        validIds.map((gid, idx) => ({
          productId: id,
          groupId: gid,
          sortOrder: idx,
        })),
      );
    }
  }

  return c.json({ id, slug }, 201);
});

adminRoutes.patch('/products/:id', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const id = c.req.param('id');
  if (!id) return c.json({ error: 'ID requerido' }, 400);
  const body = await c.req.json().catch(() => null);
  const parsed = productSchema.partial().safeParse(body);
  if (!parsed.success) return c.json({ error: 'Datos inválidos' }, 400);

  const db = getDb(c.env.DB);
  const existing = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.tenantId, tenantId)))
    .get();
  if (!existing) return c.json({ error: 'Producto no encontrado' }, 404);

  const { variants, extraGroupIds, media, ...productFields } = parsed.data;
  if (productFields.categoryId) {
    const validCat = await db
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.id, productFields.categoryId), eq(categories.tenantId, tenantId)))
      .get();
    if (!validCat) return c.json({ error: 'Categoría no válida para este negocio' }, 400);
  }
  if (productFields.r2Key !== undefined && productFields.r2Key !== null && !productFields.r2Key.startsWith(`${tenantId}/`)) {
    delete productFields.r2Key;
  }
  const updateData: Record<string, unknown> = { ...productFields };
  if (media !== undefined) {
    const sanitizedMedia = media.map((m) => ({
      type: m.type,
      url: m.url,
      ...(m.r2Key && m.r2Key.startsWith(`${tenantId}/`) ? { r2Key: m.r2Key } : {}),
    }));
    updateData.mediaJson = JSON.stringify(sanitizedMedia);
    if (!updateData.imageUrl) {
      const firstImg = sanitizedMedia.find((m) => m.type === 'image')?.url;
      if (firstImg) updateData.imageUrl = firstImg;
    }
  }
  if (Object.keys(updateData).length) {
    await db
      .update(products)
      .set({ ...updateData, updatedAt: new Date().toISOString() })
      .where(eq(products.id, id));
  }

  if (variants !== undefined) {
    await db.delete(productVariants).where(eq(productVariants.productId, id));
    if (variants.length) {
      await db.insert(productVariants).values(
        variants.map((v, idx) => ({
          id: v.id || crypto.randomUUID(),
          productId: id,
          name: v.name,
          price: v.price,
          isDefault: v.isDefault,
          isAvailable: v.isAvailable,
          sortOrder: idx,
        })),
      );
    }
  }

  if (extraGroupIds !== undefined) {
    await db.delete(productExtraGroups).where(eq(productExtraGroups.productId, id));
    if (extraGroupIds.length) {
      const validGroups = await db
        .select({ id: extraGroups.id })
        .from(extraGroups)
        .where(and(inArray(extraGroups.id, extraGroupIds), eq(extraGroups.tenantId, tenantId)))
        .all();
      const validIds = validGroups.map((g) => g.id);
      if (validIds.length) {
        await db.insert(productExtraGroups).values(
          validIds.map((gid, idx) => ({
            productId: id,
            groupId: gid,
            sortOrder: idx,
          })),
        );
      }
    }
  }

  return c.json({ ok: true });
});

adminRoutes.delete('/products/:id', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const id = c.req.param('id');
  if (!id) return c.json({ error: 'ID requerido' }, 400);
  const db = getDb(c.env.DB);

  const existing = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.tenantId, tenantId)))
    .get();
  if (existing?.r2Key && existing.r2Key.startsWith(`${tenantId}/`)) {
    c.executionCtx.waitUntil(c.env.MEDIA.delete(existing.r2Key));
  }

  await db.delete(products).where(and(eq(products.id, id), eq(products.tenantId, tenantId)));
  return c.json({ ok: true });
});

// --- GRUPOS DE EXTRAS ---
adminRoutes.post('/extra-groups', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const body = await c.req.json().catch(() => null);
  const parsed = extraGroupSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Datos inválidos' }, 400);

  const db = getDb(c.env.DB);
  const id = crypto.randomUUID();
  await db.insert(extraGroups).values({
    id,
    tenantId,
    name: parsed.data.name,
    minSelect: parsed.data.minSelect,
    maxSelect: parsed.data.maxSelect ?? null,
    isRequired: parsed.data.isRequired,
  });

  if (parsed.data.extras.length) {
    await db.insert(extras).values(
      parsed.data.extras.map((ex, idx) => ({
        id: crypto.randomUUID(),
        groupId: id,
        name: ex.name,
        price: ex.price,
        isAvailable: ex.isAvailable,
        sortOrder: idx,
      })),
    );
  }

  return c.json({ id }, 201);
});

adminRoutes.patch('/extra-groups/:id', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const id = c.req.param('id');
  if (!id) return c.json({ error: 'ID requerido' }, 400);
  const body = await c.req.json().catch(() => null);
  const parsed = extraGroupSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Datos inválidos' }, 400);

  const db = getDb(c.env.DB);
  const existing = await db
    .select()
    .from(extraGroups)
    .where(and(eq(extraGroups.id, id), eq(extraGroups.tenantId, tenantId)))
    .get();
  if (!existing) return c.json({ error: 'Grupo no encontrado' }, 404);

  await db
    .update(extraGroups)
    .set({
      name: parsed.data.name,
      minSelect: parsed.data.minSelect,
      maxSelect: parsed.data.maxSelect ?? null,
      isRequired: parsed.data.isRequired,
    })
    .where(eq(extraGroups.id, id));

  await db.delete(extras).where(eq(extras.groupId, id));
  if (parsed.data.extras.length) {
    await db.insert(extras).values(
      parsed.data.extras.map((ex, idx) => ({
        id: ex.id || crypto.randomUUID(),
        groupId: id,
        name: ex.name,
        price: ex.price,
        isAvailable: ex.isAvailable,
        sortOrder: idx,
      })),
    );
  }

  return c.json({ ok: true });
});

adminRoutes.delete('/extra-groups/:id', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const id = c.req.param('id');
  if (!id) return c.json({ error: 'ID requerido' }, 400);
  const db = getDb(c.env.DB);
  await db.delete(extraGroups).where(and(eq(extraGroups.id, id), eq(extraGroups.tenantId, tenantId)));
  return c.json({ ok: true });
});

// --- CUPONES ---
adminRoutes.get('/coupons', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const db = getDb(c.env.DB);
  const list = await db.select().from(coupons).where(eq(coupons.tenantId, tenantId)).all();
  return c.json({ coupons: list });
});

adminRoutes.post('/coupons', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const body = await c.req.json().catch(() => null);
  const parsed = couponSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Datos inválidos' }, 400);

  const db = getDb(c.env.DB);
  const id = crypto.randomUUID();
  await db.insert(coupons).values({
    id,
    tenantId,
    code: parsed.data.code.trim().toUpperCase(),
    discountType: parsed.data.discountType,
    discountValue: parsed.data.discountValue,
    minOrderAmount: parsed.data.minOrderAmount,
    maxUses: parsed.data.maxUses ?? null,
    expiresAt: parsed.data.expiresAt ?? null,
    isActive: parsed.data.isActive,
  });

  return c.json({ id }, 201);
});

adminRoutes.delete('/coupons/:id', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const id = c.req.param('id');
  if (!id) return c.json({ error: 'ID requerido' }, 400);
  const db = getDb(c.env.DB);
  await db.delete(coupons).where(and(eq(coupons.id, id), eq(coupons.tenantId, tenantId)));
  return c.json({ ok: true });
});

// --- CONFIGURACIÓN DEL NEGOCIO ---
adminRoutes.get('/settings', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const db = getDb(c.env.DB);
  const tenant = await db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
  if (!tenant) return c.json({ error: 'Negocio no encontrado' }, 404);
  return c.json({ tenant });
});

adminRoutes.put('/settings', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const body = await c.req.json().catch(() => null);
  const parsed = tenantSettingsSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Datos inválidos' }, 400);

  const db = getDb(c.env.DB);
  const updatePayload: Record<string, unknown> = {
    ...parsed.data,
    updatedAt: new Date().toISOString(),
  };
  if (parsed.data.slug !== undefined) {
    const cleanSlug = parsed.data.slug.toLowerCase().trim();
    const conflict = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(and(eq(tenants.slug, cleanSlug), ne(tenants.id, tenantId)))
      .get();
    if (conflict) {
      return c.json({ error: `El enlace "/${cleanSlug}" ya está en uso por otro negocio` }, 400);
    }
    updatePayload.slug = cleanSlug;
  }

  await db
    .update(tenants)
    .set(updatePayload)
    .where(eq(tenants.id, tenantId));

  return c.json({ ok: true });
});

// --- SUBIDA DE IMÁGENES A R2 ---
adminRoutes.post('/upload', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);

  const formData = await c.req.formData().catch(() => null);
  const file = formData?.get('file');
  if (!file || !(file instanceof File)) {
    return c.json({ error: 'Archivo requerido (campo "file")' }, 400);
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'webp';
  const isVideo = ext === 'mp4' || ext === 'webm';
  const maxBytes = isVideo ? 15 * 1024 * 1024 : 5 * 1024 * 1024;
  if (file.size > maxBytes) {
    return c.json({ error: isVideo ? 'El video supera el límite de 15 MB' : 'La imagen supera el límite de 5 MB' }, 400);
  }

  const extMimeMap: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    avif: 'image/avif',
    gif: 'image/gif',
    mp4: 'video/mp4',
    webm: 'video/webm',
  };
  const safeExt = extMimeMap[ext] ? ext : 'webp';
  const key = `${tenantId}/${crypto.randomUUID()}.${safeExt}`;

  await c.env.MEDIA.put(key, file.stream(), {
    httpMetadata: {
      contentType: extMimeMap[safeExt],
      cacheControl: 'public, max-age=31536000, immutable',
    },
  });

  return c.json({ key, url: `/media/${key}` }, 201);
});

export async function resolveTargetSubscriptions(
  db: ReturnType<typeof getDb>,
  tenantId: string,
  target: string,
  subscriptionId?: string | null,
) {
  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.tenantId, tenantId), eq(pushSubscriptions.isActive, true)))
    .all();

  if (target === 'individual' && subscriptionId) {
    return subs.filter((s) => s.id === subscriptionId);
  }
  if (target === 'recent_customers') {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    return subs.filter((s) => s.role === 'customer' && s.createdAt >= sevenDaysAgo);
  }
  if (target === 'all') return subs;
  return subs.filter((s) => s.role === target);
}

function buildFallbackAiIdeas(topic: string, tone: string, businessName: string) {
  const t = topic.trim();
  if (tone === 'staff') {
    return [
      { title: `📢 Aviso importante • ${businessName}`, body: `${t} 🙏 Por favor revisar de inmediato.` },
      { title: '👨‍🍳 Atención equipo en turno', body: `Recordatorio rápido: ${t} ⚡` },
      { title: '🔔 Comunicado interno', body: `${t} ✅ Gracias por su apoyo.` },
    ];
  }
  if (tone === 'new') {
    return [
      { title: `✨ ¡Nuevo en ${businessName}! 😋`, body: `${t} 🔥 Pídelo hoy directo desde nuestro menú.` },
      { title: '🍽️ Recién salido para ti 🤤', body: `Ya probaste esto? ${t} 📲 Ordena en segundos.` },
      { title: `🌟 Novedad imperdible 😍`, body: `${t} 💥 Haz tu pedido ahora antes de que se agote.` },
    ];
  }
  if (tone === 'friendly') {
    return [
      { title: `👋 ¡Hola! Te extrañamos en ${businessName} 💛`, body: `${t} 😊 Pide fácil desde tu celular.` },
      { title: '🙌 ¿Antojo hoy? 😋', body: `${t} 🛵 Te lo llevamos o lo recoges sin hacer filas.` },
      { title: `💬 Un saludo de ${businessName} ✨`, body: `${t} ❤️ Mira el menú cuando quieras.` },
    ];
  }
  return [
    { title: `🔥 ¡Promo hoy en ${businessName}! 💥`, body: `${t} ⏰ ¡Aprovecha antes de que termine!` },
    { title: '🍔 ¡No te lo pierdas hoy! ⚡', body: `${t} 📲 Pide directo en línea y disfruta.` },
    { title: `🎁 Oferta especial para ti 😍`, body: `${t} 🚀 Entra al menú y haz tu pedido ya.` },
  ];
}

// --- NOTIFICACIONES PUSH MANUALES, INDIVIDUALES, PROGRAMADAS E IA ---
adminRoutes.get('/push/stats', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const db = getDb(c.env.DB);
  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.tenantId, tenantId), eq(pushSubscriptions.isActive, true)))
    .orderBy(desc(pushSubscriptions.createdAt))
    .all();

  const orderIds = subs.map((s) => s.orderId).filter((id): id is string => Boolean(id));
  const relatedOrders = orderIds.length
    ? await db
        .select({ id: orders.id, customerName: orders.customerName, orderNumber: orders.orderNumber })
        .from(orders)
        .where(inArray(orders.id, orderIds))
        .all()
    : [];
  const orderMap = new Map(relatedOrders.map((o) => [o.id, o]));

  const devices = subs.map((s) => {
    const ord = s.orderId ? orderMap.get(s.orderId) : null;
    const channel = s.endpoint.startsWith('fcm:') ? 'App Android' : 'Web/PWA';
    const label = ord
      ? `Cliente: ${ord.customerName} (${ord.orderNumber}) • ${channel}`
      : s.role === 'admin'
        ? `Personal / Admin • ${channel}`
        : `Cliente suscrito • ${channel}`;
    return {
      id: s.id,
      role: s.role,
      channel,
      label,
      createdAt: s.createdAt,
      lastUsedAt: s.lastUsedAt,
    };
  });

  return c.json({
    adminCount: subs.filter((s) => s.role === 'admin').length,
    customerCount: subs.filter((s) => s.role === 'customer').length,
    totalCount: subs.length,
    devices,
  });
});

adminRoutes.post('/push/ai-generate', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const body = await c.req.json().catch(() => null);
  const parsed = aiPushGenerateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Escribe una idea breve para generar los textos' }, 400);
  }

  const db = getDb(c.env.DB);
  const tenant = await db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
  const businessName = tenant?.name || 'Nuestro Restaurante';
  const fallback = buildFallbackAiIdeas(parsed.data.topic, parsed.data.tone, businessName);

  if (!c.env.AI) {
    return c.json({ suggestions: fallback, source: 'templates' });
  }

  try {
    const prompt = `Eres un experto en marketing gastronómico en Colombia para "${businessName}".
Genera exactamente 3 opciones de notificación push en español con emojis llamativos (máximo 55 caracteres el título y 120 caracteres el mensaje).
Tema: "${parsed.data.topic}"
Tono: "${parsed.data.tone}"
Responde ÚNICAMENTE con un JSON válido con este formato exacto sin texto adicional:
{"suggestions":[{"title":"...","body":"..."},{"title":"...","body":"..."},{"title":"...","body":"..."}]}`;

    const aiRes = (await c.env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
      messages: [
        { role: 'system', content: 'Responde solo JSON válido.' },
        { role: 'user', content: prompt },
      ],
      max_tokens: 400,
    })) as { response?: string };

    const rawText = String(aiRes?.response || '');
    const match = rawText.match(/\{[\s\S]*\}/);
    if (match) {
      const parsedJson = JSON.parse(match[0]) as {
        suggestions?: Array<{ title?: string; body?: string }>;
      };
      const clean = (parsedJson.suggestions || [])
        .filter((s) => s.title && s.body)
        .slice(0, 3)
        .map((s) => ({ title: String(s.title).trim(), body: String(s.body).trim() }));
      if (clean.length > 0) {
        return c.json({ suggestions: clean, source: 'ai' });
      }
    }
  } catch {
    // fallback cleanly
  }

  return c.json({ suggestions: fallback, source: 'templates' });
});

adminRoutes.post('/push/send', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const body = (await c.req.json().catch(() => null)) as {
    title?: string;
    body?: string;
    target?: 'admin' | 'customer' | 'all' | 'individual' | 'recent_customers';
    subscriptionId?: string;
    url?: string;
  } | null;

  if (!body?.title?.trim() || !body?.body?.trim()) {
    return c.json({ error: 'Título y mensaje son obligatorios' }, 400);
  }

  const db = getDb(c.env.DB);
  const tenant = await db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
  const target = body.target || 'all';
  const filtered = await resolveTargetSubscriptions(db, tenantId, target, body.subscriptionId);

  const res = await dispatchPushList(db, c.env, filtered, (sub) => ({
    title: body.title!.trim(),
    body: body.body!.trim(),
    url: body.url?.trim() || (sub.role === 'admin' ? '/admin/pedidos' : `/${tenant?.slug || 'demo'}`),
    tag: `manual-${Date.now()}`,
    icon: tenant?.logoUrl || '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    requireInteraction: true,
  }));

  return c.json({ ok: true, targeted: filtered.length, ...res });
});

adminRoutes.get('/push/scheduled', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const db = getDb(c.env.DB);
  const list = await db
    .select()
    .from(scheduledNotifications)
    .where(eq(scheduledNotifications.tenantId, tenantId))
    .orderBy(desc(scheduledNotifications.createdAt))
    .limit(30)
    .all();
  return c.json({ scheduled: list });
});

adminRoutes.post('/push/scheduled', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const body = await c.req.json().catch(() => null);
  const parsed = scheduledPushSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Datos de programación inválidos' }, 400);
  }

  const db = getDb(c.env.DB);
  const id = crypto.randomUUID();
  await db.insert(scheduledNotifications).values({
    id,
    tenantId,
    target: parsed.data.target,
    subscriptionId: parsed.data.subscriptionId || null,
    title: parsed.data.title.trim(),
    body: parsed.data.body.trim(),
    url: parsed.data.url.trim(),
    sendAt: parsed.data.sendAt,
    repeat: parsed.data.repeat,
    status: 'pending',
  });

  return c.json({ ok: true, id }, 201);
});

adminRoutes.delete('/push/scheduled/:id', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Tenant requerido' }, 400);
  const id = c.req.param('id');
  if (!id) return c.json({ error: 'ID requerido' }, 400);

  const db = getDb(c.env.DB);
  await db
    .update(scheduledNotifications)
    .set({ status: 'cancelled' })
    .where(and(eq(scheduledNotifications.id, id), eq(scheduledNotifications.tenantId, tenantId)));
  return c.json({ ok: true });
});

adminRoutes.get('/qr-card', async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Negocio no encontrado' }, 400);

  const db = getDb(c.env.DB);
  const tenant = await db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
  if (!tenant) return c.json({ error: 'Negocio no encontrado' }, 404);

  const saved = await db
    .select()
    .from(qrCardSettings)
    .where(eq(qrCardSettings.businessId, tenantId))
    .get();

  let customColors = {};
  let customContent = {};
  let layoutSettings = {};
  if (saved) {
    try {
      customColors = JSON.parse(saved.customColorsJson || '{}');
    } catch { /* ignore */ }
    try {
      customContent = JSON.parse(saved.customContentJson || '{}');
    } catch { /* ignore */ }
    try {
      layoutSettings = JSON.parse(saved.layoutSettingsJson || '{}');
    } catch { /* ignore */ }
  }

  return c.json({
    business: {
      id: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      logoUrl: tenant.logoUrl || '',
      bannerUrl: tenant.bannerUrl || '',
      themeColor: tenant.themeColor || '#F97316',
      customDomain: tenant.customDomain || null,
      tableCount: tenant.tableCount || 10,
    },
    settings: saved
      ? {
          templateId: saved.templateId,
          cardSize: saved.cardSize,
          customColors,
          customContent,
          layoutSettings,
          updatedAt: saved.updatedAt,
        }
      : null,
  });
});

adminRoutes.put('/qr-card', requireAdmin, async (c) => {
  const tenantId = getEffectiveTenantId(c);
  if (!tenantId) return c.json({ error: 'Negocio no encontrado' }, 400);

  const body = await c.req.json().catch(() => null);
  const parsed = qrCardSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Configuración de tarjeta inválida', details: parsed.error.flatten() }, 400);
  }

  const sanitize = (v?: string) => (v ? v.replace(/[<>]/g, '').trim() : '');
  const cleanContent = {
    ...parsed.data.customContent,
    title: sanitize(parsed.data.customContent.title) || undefined,
    instructions: sanitize(parsed.data.customContent.instructions) || undefined,
    tableLabel: sanitize(parsed.data.customContent.tableLabel) || undefined,
    footer: sanitize(parsed.data.customContent.footer) || undefined,
  };

  const db = getDb(c.env.DB);
  const now = new Date().toISOString();
  const existing = await db
    .select()
    .from(qrCardSettings)
    .where(eq(qrCardSettings.businessId, tenantId))
    .get();

  if (existing) {
    await db
      .update(qrCardSettings)
      .set({
        templateId: parsed.data.templateId,
        cardSize: parsed.data.cardSize,
        customColorsJson: JSON.stringify(parsed.data.customColors),
        customContentJson: JSON.stringify(cleanContent),
        layoutSettingsJson: JSON.stringify(parsed.data.layoutSettings),
        updatedAt: now,
      })
      .where(eq(qrCardSettings.businessId, tenantId));
  } else {
    await db.insert(qrCardSettings).values({
      businessId: tenantId,
      templateId: parsed.data.templateId,
      cardSize: parsed.data.cardSize,
      customColorsJson: JSON.stringify(parsed.data.customColors),
      customContentJson: JSON.stringify(cleanContent),
      layoutSettingsJson: JSON.stringify(parsed.data.layoutSettings),
      updatedAt: now,
    });
  }

  return c.json({ ok: true, updatedAt: now });
});
