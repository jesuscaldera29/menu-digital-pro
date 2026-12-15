import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { getDb } from '../db';
import {
  categories,
  coupons,
  extraGroups,
  extras,
  leads,
  orderItems,
  orders,
  productExtraGroups,
  products,
  productVariants,
  tableAlerts,
  tenants,
} from '../db/schema';
import { getStoreOpenStatus } from '../lib/hours';
import { extractToken, verifyToken } from '../lib/auth';
import { resolveTenant } from '../lib/tenant';
import type { Env, PaymentMethodConfig, TenantFeatures, WelcomeHubConfig } from '../types';

const DEFAULT_FEATURES: TenantFeatures = {
  whatsappOrders: true,
  liveTracking: true,
  tableQr: true,
  kds: true,
  waiter: true,
  driver: true,
  cashier: true,
  welcomeHub: true,
};

const DEFAULT_WELCOME_CONFIG: WelcomeHubConfig = {
  mode: 'table_only',
  autoPromptPush: true,
  subtitle: 'Elige una opción para comenzar',
  showMenuBtn: true,
  showCallWaiter: true,
  showRequestBill: true,
  showWifi: true,
  wifiName: '',
  wifiPassword: '',
  showGoogleReview: true,
  googleReviewUrl: '',
  showSocials: true,
  instagramUrl: '',
  tiktokUrl: '',
  facebookUrl: '',
  showWhatsapp: true,
  showLocation: true,
  mapsLocationUrl: '',
  showPromos: true,
};
import { createOrderSchema, validateCouponSchema } from '../validators/schemas';
import { notifyTenantAdmins } from './push';

export const publicRoutes = new Hono<{ Bindings: Env }>();

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

publicRoutes.get('/menu', async (c) => {
  const db = getDb(c.env.DB);
  const tenant = await resolveTenant(c, db);
  if (!tenant || !tenant.isActive) {
    return c.json({ error: 'Negocio no encontrado o inactivo' }, 404);
  }

  const openStatus = getStoreOpenStatus(tenant.businessHoursJson, tenant.timezone);
  const paymentMethods = safeParseJson<PaymentMethodConfig[]>(tenant.paymentMethodsJson, []).filter(
    (m) => m.active,
  );
  const features = {
    ...DEFAULT_FEATURES,
    ...safeParseJson<Partial<TenantFeatures>>(tenant.featuresJson, {}),
  };
  const welcomeConfig = {
    ...DEFAULT_WELCOME_CONFIG,
    ...safeParseJson<Partial<WelcomeHubConfig>>(tenant.welcomeConfigJson, {}),
  };

  const cats = await db
    .select()
    .from(categories)
    .where(and(eq(categories.tenantId, tenant.id), eq(categories.isActive, true)))
    .orderBy(asc(categories.sortOrder), asc(categories.name))
    .all();

  const prods = await db
    .select()
    .from(products)
    .where(eq(products.tenantId, tenant.id))
    .orderBy(asc(products.sortOrder), asc(products.name))
    .all();

  const prodIds = prods.map((p) => p.id);
  const variants = prodIds.length
    ? await db
        .select()
        .from(productVariants)
        .where(inArray(productVariants.productId, prodIds))
        .orderBy(asc(productVariants.sortOrder))
        .all()
    : [];

  const prodExtraLinks = prodIds.length
    ? await db
        .select()
        .from(productExtraGroups)
        .where(inArray(productExtraGroups.productId, prodIds))
        .orderBy(asc(productExtraGroups.sortOrder))
        .all()
    : [];

  const groups = await db
    .select()
    .from(extraGroups)
    .where(eq(extraGroups.tenantId, tenant.id))
    .orderBy(asc(extraGroups.sortOrder))
    .all();

  const groupIds = groups.map((g) => g.id);
  const allExtras = groupIds.length
    ? await db
        .select()
        .from(extras)
        .where(inArray(extras.groupId, groupIds))
        .orderBy(asc(extras.sortOrder))
        .all()
    : [];

  const extrasByGroup = new Map<string, typeof allExtras>();
  for (const ex of allExtras) {
    const list = extrasByGroup.get(ex.groupId) ?? [];
    list.push(ex);
    extrasByGroup.set(ex.groupId, list);
  }

  const groupMap = new Map(
    groups.map((g) => [
      g.id,
      {
        ...g,
        extras: extrasByGroup.get(g.id) ?? [],
      },
    ]),
  );

  const variantsByProduct = new Map<string, typeof variants>();
  for (const v of variants) {
    const list = variantsByProduct.get(v.productId) ?? [];
    list.push(v);
    variantsByProduct.set(v.productId, list);
  }

  const extraGroupsByProduct = new Map<string, Array<ReturnType<typeof groupMap.get>>>();
  for (const link of prodExtraLinks) {
    const grp = groupMap.get(link.groupId);
    if (!grp) continue;
    const list = extraGroupsByProduct.get(link.productId) ?? [];
    list.push(grp);
    extraGroupsByProduct.set(link.productId, list);
  }

  const enrichedProducts = prods.map((p) => {
    let media: Array<{ type: 'image' | 'video'; url: string; r2Key?: string }> = [];
    try {
      const parsed = JSON.parse(p.mediaJson || '[]');
      if (Array.isArray(parsed)) media = parsed;
    } catch { /* ignore */ }
    return {
      ...p,
      media,
      mediaEffect: (p.mediaEffect as 'orbital' | 'spin360' | 'none') || 'orbital',
      variants: variantsByProduct.get(p.id) ?? [],
      extraGroups: (extraGroupsByProduct.get(p.id) ?? []).filter(Boolean),
    };
  });

  return c.json({
    tenant: {
      id: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      tagline: tenant.tagline,
      logoUrl: tenant.logoUrl,
      bannerUrl: tenant.bannerUrl,
      whatsappNumber: tenant.whatsappNumber,
      currency: tenant.currency,
      timezone: tenant.timezone,
      deliveryFee: tenant.deliveryFee,
      freeDeliveryFrom: tenant.freeDeliveryFrom,
      minOrderAmount: tenant.minOrderAmount,
      themeColor: tenant.themeColor,
      tableCount: tenant.tableCount,
      features,
      welcomeConfig,
      paymentMethods,
      openStatus,
    },
    categories: cats,
    products: enrichedProducts,
  });
});

publicRoutes.post('/coupons/validate', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = validateCouponSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Datos inválidos' }, 400);
  }

  const db = getDb(c.env.DB);
  const tenant = await resolveTenant(c, db, parsed.data.tenantSlug);
  if (!tenant || !tenant.isActive) {
    return c.json({ error: 'Negocio no encontrado' }, 404);
  }

  const code = parsed.data.code.trim().toUpperCase();
  const coupon = await db
    .select()
    .from(coupons)
    .where(and(eq(coupons.tenantId, tenant.id), eq(coupons.code, code)))
    .get();

  if (!coupon || !coupon.isActive) {
    return c.json({ error: 'Cupón no válido o inactivo' }, 404);
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
    return c.json({ error: 'Este cupón ha expirado' }, 400);
  }
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    return c.json({ error: 'Este cupón alcanzó su límite de usos' }, 400);
  }
  if (parsed.data.subtotal < coupon.minOrderAmount) {
    return c.json(
      { error: `Pedido mínimo de $${coupon.minOrderAmount.toLocaleString('es-CO')} para este cupón` },
      400,
    );
  }

  const discountAmount =
    coupon.discountType === 'percent'
      ? Math.round((parsed.data.subtotal * coupon.discountValue) / 100)
      : Math.min(coupon.discountValue, parsed.data.subtotal);

  return c.json({
    valid: true,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    discountAmount,
  });
});

publicRoutes.post('/orders', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Revisa los datos del pedido', details: parsed.error.flatten() }, 400);
  }

  const db = getDb(c.env.DB);
  const tenant = await resolveTenant(c, db, parsed.data.tenantSlug);
  if (!tenant || !tenant.isActive) {
    return c.json({ error: 'Negocio no encontrado' }, 404);
  }

  const openStatus = getStoreOpenStatus(tenant.businessHoursJson, tenant.timezone);
  if (!openStatus.isOpen) {
    return c.json({ error: 'El negocio está cerrado en este momento' }, 400);
  }

  if (parsed.data.deliveryType === 'delivery' && !parsed.data.deliveryAddress.trim()) {
    return c.json({ error: 'La dirección de entrega es obligatoria para domicilio' }, 400);
  }

  const productIds = Array.from(new Set(parsed.data.items.map((i) => i.productId)));
  const dbProducts = await db
    .select()
    .from(products)
    .where(and(eq(products.tenantId, tenant.id), inArray(products.id, productIds)))
    .all();
  const productMap = new Map(dbProducts.map((p) => [p.id, p]));

  const variantIds = parsed.data.items
    .map((i) => i.variantId)
    .filter((v): v is string => Boolean(v));
  const dbVariants = variantIds.length
    ? await db.select().from(productVariants).where(inArray(productVariants.id, variantIds)).all()
    : [];
  const variantMap = new Map(dbVariants.map((v) => [v.id, v]));

  const allExtraIds = Array.from(new Set(parsed.data.items.flatMap((i) => i.extraIds)));
  const dbExtras = allExtraIds.length
    ? await db
        .select({
          id: extras.id,
          name: extras.name,
          price: extras.price,
          isAvailable: extras.isAvailable,
          groupId: extras.groupId,
          tenantId: extraGroups.tenantId,
        })
        .from(extras)
        .innerJoin(extraGroups, eq(extras.groupId, extraGroups.id))
        .where(and(inArray(extras.id, allExtraIds), eq(extraGroups.tenantId, tenant.id)))
        .all()
    : [];
  const extraMap = new Map(dbExtras.map((e) => [e.id, e]));

  const prodIds = dbProducts.map((p) => p.id);
  const linkedExtraGroups = prodIds.length
    ? await db
        .select()
        .from(productExtraGroups)
        .where(inArray(productExtraGroups.productId, prodIds))
        .all()
    : [];
  const allowedGroupsByProd = new Map<string, Set<string>>();
  for (const link of linkedExtraGroups) {
    if (!allowedGroupsByProd.has(link.productId)) {
      allowedGroupsByProd.set(link.productId, new Set());
    }
    allowedGroupsByProd.get(link.productId)!.add(link.groupId);
  }

  let subtotal = 0;
  const preparedItems: Array<{
    id: string;
    productId: string;
    productName: string;
    variantName: string | null;
    unitPrice: number;
    quantity: number;
    extrasJson: string;
    itemNotes: string;
    lineTotal: number;
  }> = [];

  for (const item of parsed.data.items) {
    const product = productMap.get(item.productId);
    if (!product || !product.isAvailable) {
      return c.json({ error: 'Uno de los productos ya no está disponible' }, 400);
    }

    let unitPrice = product.basePrice;
    let variantName: string | null = null;
    if (item.variantId) {
      const variant = variantMap.get(item.variantId);
      if (!variant || variant.productId !== product.id || !variant.isAvailable) {
        return c.json({ error: `Variante no disponible para ${product.name}` }, 400);
      }
      unitPrice = variant.price;
      variantName = variant.name;
    }

    const selectedExtras: Array<{ id: string; name: string; price: number }> = [];
    let extrasTotal = 0;
    const allowedGroups = allowedGroupsByProd.get(product.id);
    for (const exId of item.extraIds) {
      const ex = extraMap.get(exId);
      if (ex && ex.isAvailable && allowedGroups?.has(ex.groupId)) {
        selectedExtras.push({ id: ex.id, name: ex.name, price: ex.price });
        extrasTotal += ex.price;
      }
    }

    const lineUnit = unitPrice + extrasTotal;
    const lineTotal = lineUnit * item.quantity;
    subtotal += lineTotal;

    preparedItems.push({
      id: crypto.randomUUID(),
      productId: product.id,
      productName: product.name,
      variantName,
      unitPrice: lineUnit,
      quantity: item.quantity,
      extrasJson: JSON.stringify(selectedExtras),
      itemNotes: item.itemNotes,
      lineTotal,
    });
  }

  if (parsed.data.deliveryType !== 'table' && tenant.minOrderAmount > 0 && subtotal < tenant.minOrderAmount) {
    return c.json(
      { error: `El pedido mínimo es de $${tenant.minOrderAmount.toLocaleString('es-CO')} COP` },
      400,
    );
  }

  let discountAmount = 0;
  let appliedCouponCode: string | null = null;
  if (parsed.data.couponCode?.trim()) {
    const code = parsed.data.couponCode.trim().toUpperCase();
    const coupon = await db
      .select()
      .from(coupons)
      .where(and(eq(coupons.tenantId, tenant.id), eq(coupons.code, code)))
      .get();

    if (
      !coupon ||
      !coupon.isActive ||
      (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) ||
      (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) ||
      subtotal < coupon.minOrderAmount
    ) {
      return c.json(
        { error: 'El cupón es inválido, expiró o no cumple el monto mínimo.' },
        400,
      );
    }

    discountAmount =
      coupon.discountType === 'percent'
        ? Math.round((subtotal * coupon.discountValue) / 100)
        : Math.min(coupon.discountValue, subtotal);
    appliedCouponCode = coupon.code;
    await db
      .update(coupons)
      .set({ usedCount: sql`${coupons.usedCount} + 1` })
      .where(eq(coupons.id, coupon.id));
  }

  const deliveryFee =
    parsed.data.deliveryType === 'pickup' || parsed.data.deliveryType === 'table'
      ? 0
      : tenant.freeDeliveryFrom !== null &&
          tenant.freeDeliveryFrom > 0 &&
          subtotal >= tenant.freeDeliveryFrom
        ? 0
        : tenant.deliveryFee;

  const tipAmount = Math.max(0, parsed.data.tipAmount || 0);
  const total = Math.max(0, subtotal - discountAmount + deliveryFee + tipAmount);
  const orderId = crypto.randomUUID();
  const shortNum = Math.floor(1000 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9000));
  const orderNumber = `ORD-${shortNum}`;
  const trackingToken = crypto.randomUUID().replace(/-/g, '').slice(0, 24);

  const staffToken = extractToken(c);
  const staffUser = staffToken ? await verifyToken(staffToken, c.env) : null;

  await db.insert(orders).values({
    id: orderId,
    tenantId: tenant.id,
    orderNumber,
    trackingToken,
    customerName: parsed.data.customerName.trim(),
    customerPhone: parsed.data.customerPhone.trim(),
    deliveryType: parsed.data.deliveryType,
    tableNumber: parsed.data.tableNumber?.trim() || null,
    deliveryAddress: parsed.data.deliveryAddress.trim(),
    deliveryNotes: parsed.data.deliveryNotes.trim(),
    paymentMethod: parsed.data.paymentMethod,
    paymentStatus: 'pending',
    createdByName: staffUser?.name || null,
    subtotal,
    deliveryFee,
    discountAmount,
    tipAmount,
    couponCode: appliedCouponCode,
    total,
    status: 'recibido',
    whatsappSent: true,
  });

  await db.insert(orderItems).values(
    preparedItems.map((it) => ({
      ...it,
      orderId,
    })),
  );

  // Enviar notificación Push en segundo plano a los celulares del negocio
  const formattedTotal = `$${total.toLocaleString('es-CO')} COP`;
  c.executionCtx.waitUntil(
    notifyTenantAdmins(db, c.env, tenant.id, {
      title: `🔔 Nuevo Pedido ${orderNumber}`,
      body: `${parsed.data.customerName} • ${formattedTotal} (${parsed.data.deliveryType === 'delivery' ? 'Domicilio' : 'Recoge'})`,
      url: `/admin/pedidos?orderId=${orderId}`,
      tag: `order-${orderId}`,
      icon: tenant.logoUrl?.trim() || '/icons/icon-192.svg',
      badge: '/icons/icon-192.svg',
      orderId,
      orderNumber,
      requireInteraction: true,
    }),
  );

  return c.json(
    {
      order: {
        id: orderId,
        orderNumber,
        trackingToken,
        subtotal,
        deliveryFee,
        discountAmount,
        tipAmount,
        total,
        status: 'recibido',
      },
    },
    201,
  );
});

publicRoutes.get('/orders/:token', async (c) => {
  const token = c.req.param('token');
  const db = getDb(c.env.DB);

  const order = await db
    .select()
    .from(orders)
    .where(eq(orders.trackingToken, token))
    .get();

  if (!order) {
    return c.json({ error: 'Pedido no encontrado' }, 404);
  }

  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id))
    .all();

  const tenant = await db.select().from(tenants).where(eq(tenants.id, order.tenantId)).get();

  return c.json({
    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      trackingToken: order.trackingToken,
      customerName: order.customerName,
      customerPhone: order.customerPhone ? `***${order.customerPhone.slice(-4)}` : '',
      deliveryType: order.deliveryType,
      tableNumber: order.tableNumber,
      deliveryAddress: order.deliveryAddress,
      deliveryNotes: order.deliveryNotes,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee,
      discountAmount: order.discountAmount,
      tipAmount: order.tipAmount,
      couponCode: order.couponCode,
      total: order.total,
      status: order.status,
      createdAt: order.createdAt,
      items: items.map((i) => ({
        id: i.id,
        productName: i.productName,
        variantName: i.variantName,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        itemNotes: i.itemNotes,
        lineTotal: i.lineTotal,
        extras: safeParseJson<Array<{ id: string; name: string; price: number }>>(i.extrasJson, []),
      })),
    },
    tenant: tenant
      ? {
          id: tenant.id,
          slug: tenant.slug,
          name: tenant.name,
          logoUrl: tenant.logoUrl,
          whatsappNumber: tenant.whatsappNumber,
          themeColor: tenant.themeColor,
        }
      : null,
  });
});

publicRoutes.post('/orders/:token/cancel', async (c) => {
  const token = c.req.param('token');
  if (!token) return c.json({ error: 'Token requerido' }, 400);

  const db = getDb(c.env.DB);
  const order = await db
    .select()
    .from(orders)
    .where(eq(orders.trackingToken, token))
    .get();

  if (!order) return c.json({ error: 'Pedido no encontrado' }, 404);

  if (order.status !== 'recibido') {
    return c.json(
      {
        error:
          'Este pedido ya está en preparación o finalizado y no puede cancelarse.',
      },
      400,
    );
  }

  await db
    .update(orders)
    .set({ status: 'cancelado', updatedAt: new Date().toISOString() })
    .where(eq(orders.id, order.id));

  const tenant = await db.select().from(tenants).where(eq(tenants.id, order.tenantId)).get();
  c.executionCtx.waitUntil(
    notifyTenantAdmins(db, c.env, order.tenantId, {
      title: `❌ Pedido ${order.orderNumber} cancelado`,
      body: `${order.customerName} canceló su pedido antes de iniciar preparación.`,
      url: '/admin/pedidos',
      tag: `order-cancel-${order.id}`,
      icon: tenant?.logoUrl || '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
    }),
  );

  return c.json({ ok: true, status: 'cancelado' });
});

// Llamar al mesero o pedir la cuenta desde QR de mesa / Hub
publicRoutes.post('/table-alerts', async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    tenantSlug?: string;
    tableNumber?: string;
    type?: 'call_waiter' | 'request_bill';
    paymentNote?: string;
  } | null;

  const db = getDb(c.env.DB);
  const tenant = await resolveTenant(c, db, body?.tenantSlug);
  if (!tenant || !tenant.isActive) {
    return c.json({ error: 'Negocio no encontrado' }, 404);
  }

  const mesa = body?.tableNumber?.trim() || 'Sin número';
  const alertType = body?.type === 'request_bill' ? 'request_bill' : 'call_waiter';
  const isBill = alertType === 'request_bill';
  const title = isBill ? `💵 Mesa ${mesa} pide la cuenta` : `🔔 Mesa ${mesa} llama al mesero`;
  const msgBody = isBill
    ? `Cliente solicita la cuenta${body?.paymentNote ? ` (${body.paymentNote})` : ''}`
    : 'Un cliente en mesa solicita atención';

  const alertId = crypto.randomUUID();
  await db.insert(tableAlerts).values({
    id: alertId,
    tenantId: tenant.id,
    tableNumber: mesa,
    type: alertType,
    paymentNote: body?.paymentNote?.trim() || '',
    status: 'pending',
  });

  c.executionCtx.waitUntil(
    notifyTenantAdmins(db, c.env, tenant.id, {
      title,
      body: msgBody,
      url: '/mesero',
      tag: `table-alert-${mesa}-${Date.now()}`,
      icon: tenant.logoUrl || '/icons/icon-192.svg',
      badge: '/icons/icon-192.svg',
      requireInteraction: true,
    }),
  );

  return c.json({ ok: true, id: alertId, message: title });
});

publicRoutes.get('/platform', async (c) => {
  const rawHost = c.req.header('Host') || '';
  const hostname = rawHost.split(':')[0].toLowerCase().trim();
  let isCustomDomain = false;

  if (
    hostname &&
    hostname !== 'localhost' &&
    hostname !== '127.0.0.1' &&
    !hostname.endsWith('.workers.dev')
  ) {
    const db = getDb(c.env.DB);
    const byDomain = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.customDomain, hostname))
      .get();
    if (byDomain) isCustomDomain = true;
  }

  const defaultLanding = {
    heroBadge: 'Menú Digital Administrable • Gestión en tiempo real',
    heroTitle: 'Simplifica tu negocio. Mejora la experiencia de tus clientes.',
    heroSubtitle:
      'Organiza tus pedidos, mejora la atención de tus clientes y administra tu negocio desde una sola plataforma, estés donde estés.',
    heroCtaText: 'Explorar demostración',
    wompiUrl: '',
    airtmInfo: '',
    transferBankInfo: 'Nequi / Bancolombia / Davivienda',
    enableWompi: true,
    enableAirtm: true,
    enableTransfer: true,
    enableWhatsapp: true,
  };

  const defaults = {
    appName: 'Menú Digital Pro',
    logoUrl: null as string | null,
    apkUrl: null as string | null,
    apkVersion: '1.1.0',
    salesWhatsapp: '573000000000',
    metaPixelId: '',
    tiktokPixelId: '',
    paymentLinkUrl: '',
    monthlyPriceCop: 99000,
    landingConfig: defaultLanding,
    isCustomDomain,
  };
  try {
    const obj = await c.env.MEDIA.get('platform/branding.json');
    if (obj) {
      const parsed = (await obj.json()) as Partial<typeof defaults>;
      return c.json(
        {
          appName: parsed.appName?.trim() || defaults.appName,
          logoUrl: parsed.logoUrl || null,
          apkUrl: parsed.apkUrl || null,
          apkVersion: parsed.apkVersion?.trim() || defaults.apkVersion,
          salesWhatsapp: parsed.salesWhatsapp?.trim() || defaults.salesWhatsapp,
          metaPixelId: parsed.metaPixelId?.trim() || '',
          tiktokPixelId: parsed.tiktokPixelId?.trim() || '',
          paymentLinkUrl: parsed.paymentLinkUrl?.trim() || '',
          monthlyPriceCop: Number(parsed.monthlyPriceCop) || 99000,
          landingConfig: { ...defaultLanding, ...(parsed.landingConfig || {}) },
          isCustomDomain,
        },
        200,
        { 'Cache-Control': 'no-store' },
      );
    }
  } catch {
    // fallback to defaults
  }
  return c.json(defaults, 200, { 'Cache-Control': 'no-store' });
});

publicRoutes.post('/leads', async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    businessName?: string;
    contactName?: string;
    phone?: string;
    email?: string;
    city?: string;
    intent?: 'buy' | 'contact';
  } | null;

  if (!body?.businessName?.trim() || !body?.phone?.trim()) {
    return c.json({ error: 'Ingresa el nombre de tu negocio y tu WhatsApp' }, 400);
  }

  const db = getDb(c.env.DB);
  const id = crypto.randomUUID();
  await db.insert(leads).values({
    id,
    businessName: body.businessName.trim().slice(0, 120),
    contactName: (body.contactName || '').trim().slice(0, 100),
    phone: body.phone.trim().slice(0, 30),
    email: (body.email || '').trim().slice(0, 120),
    city: (body.city || '').trim().slice(0, 80),
    intent: body.intent === 'buy' ? 'buy' : 'contact',
    status: 'nuevo',
  });

  return c.json({ ok: true, id }, 201);
});
