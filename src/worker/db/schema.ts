import {
  sqliteTable,
  text,
  integer,
  primaryKey,
  uniqueIndex,
  index,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const tenants = sqliteTable(
  'tenants',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    customDomain: text('custom_domain').unique(),
    name: text('name').notNull(),
    tagline: text('tagline').default(''),
    logoUrl: text('logo_url').default(''),
    bannerUrl: text('banner_url').default(''),
    whatsappNumber: text('whatsapp_number').notNull().default(''),
    currency: text('currency').notNull().default('COP'),
    timezone: text('timezone').notNull().default('America/Bogota'),
    deliveryFee: integer('delivery_fee').notNull().default(0),
    freeDeliveryFrom: integer('free_delivery_from'),
    minOrderAmount: integer('min_order_amount').notNull().default(0),
    businessHoursJson: text('business_hours_json')
      .notNull()
      .default(
        JSON.stringify({
          isManuallyClosed: false,
          days: {
            mon: { open: '08:00', close: '22:00', closed: false },
            tue: { open: '08:00', close: '22:00', closed: false },
            wed: { open: '08:00', close: '22:00', closed: false },
            thu: { open: '08:00', close: '22:00', closed: false },
            fri: { open: '08:00', close: '23:00', closed: false },
            sat: { open: '09:00', close: '23:00', closed: false },
            sun: { open: '09:00', close: '21:00', closed: false },
          },
        }),
      ),
    paymentMethodsJson: text('payment_methods_json')
      .notNull()
      .default(
        JSON.stringify([
          { id: 'cash', label: 'Efectivo', type: 'cash', details: 'Pago al recibir', active: true },
          {
            id: 'transfer',
            label: 'Transferencia / Nequi / Daviplata',
            type: 'transfer',
            details: 'Solicitar datos bancarios por WhatsApp',
            active: true,
          },
        ]),
      ),
    themeColor: text('theme_color').notNull().default('#ea580c'),
    tableCount: integer('table_count').notNull().default(10),
    featuresJson: text('features_json')
      .notNull()
      .default(
        JSON.stringify({
          whatsappOrders: true,
          liveTracking: true,
          tableQr: true,
          kds: true,
          waiter: true,
          driver: true,
          cashier: true,
          welcomeHub: true,
        }),
      ),
    welcomeConfigJson: text('welcome_config_json')
      .notNull()
      .default(
        JSON.stringify({
          mode: 'table_only',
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
        }),
      ),
    plan: text('plan').notNull().default('pro'),
    planExpiresAt: text('plan_expires_at'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text('updated_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [index('idx_tenants_custom_domain').on(table.customDomain)],
);

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    staffAccessPass: text('staff_access_pass'),
    name: text('name').notNull(),
    role: text('role').notNull().default('owner'), // 'superadmin' | 'owner' | 'manager'
    tokenVersion: integer('token_version').notNull().default(1),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [index('idx_users_tenant').on(table.tenantId)],
);

export const categories = sqliteTable(
  'categories',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    icon: text('icon').default('🍽️'),
    description: text('description').default(''),
    imageUrl: text('image_url').default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    uniqueIndex('uq_categories_tenant_slug').on(table.tenantId, table.slug),
    index('idx_categories_tenant_sort').on(table.tenantId, table.sortOrder),
  ],
);

export const products = sqliteTable(
  'products',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    icon: text('icon').default('🍽️'),
    description: text('description').default(''),
    basePrice: integer('base_price').notNull(), // COP entero
    compareAtPrice: integer('compare_at_price'),
    imageUrl: text('image_url').default(''),
    r2Key: text('r2_key'),
    mediaJson: text('media_json').notNull().default('[]'),
    mediaEffect: text('media_effect').notNull().default('orbital'),
    isAvailable: integer('is_available', { mode: 'boolean' }).notNull().default(true),
    isFeatured: integer('is_featured', { mode: 'boolean' }).notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text('updated_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    uniqueIndex('uq_products_tenant_slug').on(table.tenantId, table.slug),
    index('idx_products_tenant_cat').on(table.tenantId, table.categoryId),
  ],
);

export const productVariants = sqliteTable(
  'product_variants',
  {
    id: text('id').primaryKey(),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    price: integer('price').notNull(),
    isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
    isAvailable: integer('is_available', { mode: 'boolean' }).notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [index('idx_variants_product').on(table.productId)],
);

export const extraGroups = sqliteTable(
  'extra_groups',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    minSelect: integer('min_select').notNull().default(0),
    maxSelect: integer('max_select'),
    isRequired: integer('is_required', { mode: 'boolean' }).notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [index('idx_extra_groups_tenant').on(table.tenantId)],
);

export const extras = sqliteTable(
  'extras',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => extraGroups.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    price: integer('price').notNull().default(0),
    isAvailable: integer('is_available', { mode: 'boolean' }).notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [index('idx_extras_group').on(table.groupId)],
);

export const productExtraGroups = sqliteTable(
  'product_extra_groups',
  {
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    groupId: text('group_id')
      .notNull()
      .references(() => extraGroups.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.productId, table.groupId] })],
);

export const coupons = sqliteTable(
  'coupons',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    discountType: text('discount_type').notNull().default('percent'), // 'percent' | 'fixed'
    discountValue: integer('discount_value').notNull(),
    minOrderAmount: integer('min_order_amount').notNull().default(0),
    maxUses: integer('max_uses'),
    usedCount: integer('used_count').notNull().default(0),
    expiresAt: text('expires_at'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [uniqueIndex('uq_coupons_tenant_code').on(table.tenantId, table.code)],
);

export const orders = sqliteTable(
  'orders',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    orderNumber: text('order_number').notNull(),
    trackingToken: text('tracking_token').notNull().unique(),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    deliveryType: text('delivery_type').notNull().default('delivery'), // 'delivery' | 'pickup' | 'table'
    tableNumber: text('table_number'),
    deliveryAddress: text('delivery_address').default(''),
    deliveryNotes: text('delivery_notes').default(''),
    paymentMethod: text('payment_method').notNull(),
    paymentStatus: text('payment_status').notNull().default('pending'), // 'pending' | 'paid'
    paidAmount: integer('paid_amount'),
    paidAt: text('paid_at'),
    createdByName: text('created_by_name'),
    deliveredByName: text('delivered_by_name'),
    collectedByName: text('collected_by_name'),
    collectedByRole: text('collected_by_role'),
    driverSettled: integer('driver_settled', { mode: 'boolean' }).notNull().default(false),
    driverSettledAt: text('driver_settled_at'),
    shiftId: text('shift_id'),
    subtotal: integer('subtotal').notNull(),
    deliveryFee: integer('delivery_fee').notNull().default(0),
    discountAmount: integer('discount_amount').notNull().default(0),
    tipAmount: integer('tip_amount').notNull().default(0),
    couponCode: text('coupon_code'),
    total: integer('total').notNull(),
    status: text('status').notNull().default('recibido'), // 'recibido' | 'en_preparacion' | 'en_camino' | 'entregado' | 'cancelado'
    whatsappSent: integer('whatsapp_sent', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text('updated_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index('idx_orders_tenant_created').on(table.tenantId, table.createdAt),
    index('idx_orders_tenant_status').on(table.tenantId, table.status),
  ],
);

export const orderItems = sqliteTable(
  'order_items',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: text('product_id'),
    productName: text('product_name').notNull(),
    variantName: text('variant_name'),
    unitPrice: integer('unit_price').notNull(),
    quantity: integer('quantity').notNull(),
    extrasJson: text('extras_json').notNull().default('[]'),
    itemNotes: text('item_notes').default(''),
    lineTotal: integer('line_total').notNull(),
  },
  (table) => [index('idx_order_items_order').on(table.orderId)],
);

export const pushSubscriptions = sqliteTable(
  'push_subscriptions',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('admin'), // 'admin' | 'customer'
    orderId: text('order_id'),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: text('user_agent').default(''),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    lastUsedAt: text('last_used_at'),
  },
  (table) => [
    index('idx_push_tenant_role').on(table.tenantId, table.role),
    index('idx_push_order').on(table.orderId),
  ],
);

export const tableAlerts = sqliteTable(
  'table_alerts',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    tableNumber: text('table_number').notNull(),
    type: text('type').notNull().default('call_waiter'), // 'call_waiter' | 'request_bill'
    paymentNote: text('payment_note').default(''),
    status: text('status').notNull().default('pending'), // 'pending' | 'attended'
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    attendedAt: text('attended_at'),
  },
  (table) => [index('idx_table_alerts_tenant_status').on(table.tenantId, table.status)],
);


export const prospects = sqliteTable(
  'prospects',
  {
    id: text('id').primaryKey(),
    businessName: text('business_name').notNull(),
    category: text('category').notNull().default('Comidas rápidas'),
    city: text('city').notNull().default('Montería'),
    address: text('address').default(''),
    phone: text('phone').default(''),
    whatsappStatus: text('whatsapp_status').notNull().default('no_visible'),
    email: text('email').default(''),
    website: text('website').default(''),
    instagramUrl: text('instagram_url').default(''),
    facebookUrl: text('facebook_url').default(''),
    contactUrl: text('contact_url').default(''),
    sourceUrl: text('source_url').notNull().default(''),
    menuUrl: text('menu_url').default(''),
    opportunity: text('opportunity').default(''),
    status: text('status').notNull().default('nuevo'),
    draftSubject: text('draft_subject').default(''),
    draftBody: text('draft_body').default(''),
    approvedAt: text('approved_at'),
    contactedAt: text('contacted_at'),
    doNotContact: integer('do_not_contact', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
    updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
  },
  (table) => [
    index('idx_prospects_city_status').on(table.city, table.status),
    index('idx_prospects_business').on(table.businessName),
    index('idx_prospects_created').on(table.createdAt),
  ],
);

export const prospectActivities = sqliteTable(
  'prospect_activities',
  {
    id: text('id').primaryKey(),
    prospectId: text('prospect_id').notNull().references(() => prospects.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    channel: text('channel').default(''),
    note: text('note').default(''),
    message: text('message').default(''),
    createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  },
  (table) => [index('idx_prospect_activities_prospect').on(table.prospectId, table.createdAt)],
);

export const leads = sqliteTable(
  'leads',
  {
    id: text('id').primaryKey(),
    businessName: text('business_name').notNull(),
    contactName: text('contact_name').default(''),
    phone: text('phone').notNull(),
    email: text('email').default(''),
    city: text('city').default(''),
    intent: text('intent').notNull().default('contact'),
    status: text('status').notNull().default('nuevo'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [index('idx_leads_created').on(table.createdAt)],
);

export const qrCardSettings = sqliteTable('qr_card_settings', {
  businessId: text('business_id')
    .primaryKey()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  templateId: text('template_id').notNull().default('gastronomic'),
  customColorsJson: text('custom_colors_json').notNull().default('{}'),
  customContentJson: text('custom_content_json').notNull().default('{}'),
  layoutSettingsJson: text('layout_settings_json').notNull().default('{}'),
  cardSize: text('card_size').notNull().default('standard'),
  updatedAt: text('updated_at')
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const scheduledNotifications = sqliteTable(
  'scheduled_notifications',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    target: text('target').notNull().default('all'),
    subscriptionId: text('subscription_id'),
    title: text('title').notNull(),
    body: text('body').notNull(),
    url: text('url').default(''),
    sendAt: text('send_at').notNull(),
    repeat: text('repeat').notNull().default('once'), // 'once' | 'daily' | 'weekly'
    status: text('status').notNull().default('pending'), // 'pending' | 'sent' | 'cancelled' | 'failed'
    sentCount: integer('sent_count').notNull().default(0),
    lastError: text('last_error').default(''),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    sentAt: text('sent_at'),
  },
  (table) => [index('idx_sched_notif_status_time').on(table.status, table.sendAt)],
);

export const cashShifts = sqliteTable(
  'cash_shifts',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    openedByUserId: text('opened_by_user_id').notNull(),
    openedByName: text('opened_by_name').notNull(),
    openingCash: integer('opening_cash').notNull().default(0),
    openedAt: text('opened_at')
      .notNull()
      .default(sql`(datetime('now'))`),
    closedByUserId: text('closed_by_user_id'),
    closedByName: text('closed_by_name'),
    closedAt: text('closed_at'),
    expectedCash: integer('expected_cash').notNull().default(0),
    countedCash: integer('counted_cash'),
    difference: integer('difference'),
    totalSales: integer('total_sales').notNull().default(0),
    totalCash: integer('total_cash').notNull().default(0),
    totalTransfer: integer('total_transfer').notNull().default(0),
    totalTips: integer('total_tips').notNull().default(0),
    totalDeliveryFees: integer('total_delivery_fees').notNull().default(0),
    totalExpenses: integer('total_expenses').notNull().default(0),
    notes: text('notes').default(''),
    status: text('status').notNull().default('open'), // 'open' | 'closed'
  },
  (table) => [index('idx_cash_shifts_tenant_status').on(table.tenantId, table.status)],
);

export const cashExpenses = sqliteTable(
  'cash_expenses',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shiftId: text('shift_id'),
    createdByName: text('created_by_name').notNull(),
    category: text('category').notNull().default('General'),
    description: text('description').notNull(),
    amount: integer('amount').notNull(),
    paymentSource: text('payment_source').notNull().default('cash'), // 'cash' | 'transfer'
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [index('idx_cash_expenses_tenant').on(table.tenantId, table.createdAt)],
);
