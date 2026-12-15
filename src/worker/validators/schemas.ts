import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

export const createOrderSchema = z.object({
  tenantSlug: z.string().optional(),
  customerName: z.string().min(1).max(100),
  customerPhone: z.string().max(30).optional().default(''),
  deliveryType: z.enum(['delivery', 'pickup', 'table']),
  tableNumber: z.string().max(20).optional(),
  deliveryAddress: z.string().max(300).optional().default(''),
  deliveryNotes: z.string().max(500).optional().default(''),
  paymentMethod: z.string().min(1).max(100),
  couponCode: z.string().max(40).optional(),
  tipAmount: z.number().int().min(0).max(500000).optional().default(0),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        variantId: z.string().optional(),
        extraIds: z.array(z.string()).optional().default([]),
        quantity: z.number().int().min(1).max(99),
        itemNotes: z.string().max(250).optional().default(''),
      }),
    )
    .min(1),
});

export const validateCouponSchema = z.object({
  tenantSlug: z.string().optional(),
  code: z.string().min(1).max(40),
  subtotal: z.number().int().min(0),
});

export const categorySchema = z.object({
  name: z.string().min(1).max(80),
  slug: z.string().min(1).max(80).optional(),
  icon: z.string().max(16).optional().default('🍽️'),
  description: z.string().max(300).optional().default(''),
  imageUrl: z.string().optional().default(''),
  sortOrder: z.number().int().optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const productSchema = z.object({
  categoryId: z.string().min(1),
  name: z.string().min(1).max(120),
  slug: z.string().min(1).max(120).optional(),
  description: z.string().max(600).optional().default(''),
  basePrice: z.number().int().min(0),
  compareAtPrice: z.number().int().min(0).nullable().optional(),
  imageUrl: z.string().optional().default(''),
  r2Key: z.string().nullable().optional(),
  media: z
    .array(
      z.object({
        type: z.enum(['image', 'video']),
        url: z
          .string()
          .min(1)
          .max(600)
          .refine(
            (v) => v.startsWith('/media/') || v.startsWith('https://') || v.startsWith('http://'),
            'URL de archivo inválida',
          ),
        r2Key: z.string().max(200).optional(),
      }),
    )
    .max(20)
    .optional()
    .default([]),
  mediaEffect: z.enum(['orbital', 'spin360', 'none']).optional().default('orbital'),
  isAvailable: z.boolean().optional().default(true),
  isFeatured: z.boolean().optional().default(false),
  sortOrder: z.number().int().optional().default(0),
  variants: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().min(1).max(60),
        price: z.number().int().min(0),
        isDefault: z.boolean().optional().default(false),
        isAvailable: z.boolean().optional().default(true),
      }),
    )
    .optional()
    .default([]),
  extraGroupIds: z.array(z.string()).optional().default([]),
});

export const extraGroupSchema = z.object({
  name: z.string().min(1).max(80),
  minSelect: z.number().int().min(0).optional().default(0),
  maxSelect: z.number().int().min(1).nullable().optional(),
  isRequired: z.boolean().optional().default(false),
  extras: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().min(1).max(80),
        price: z.number().int().min(0),
        isAvailable: z.boolean().optional().default(true),
      }),
    )
    .optional()
    .default([]),
});

export const couponSchema = z.object({
  code: z.string().min(2).max(40),
  discountType: z.enum(['percent', 'fixed']),
  discountValue: z.number().int().min(1),
  minOrderAmount: z.number().int().min(0).optional().default(0),
  maxUses: z.number().int().min(1).nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(['recibido', 'en_preparacion', 'en_camino', 'entregado', 'cancelado']),
});

export const RESERVED_SLUGS = [
  'login',
  'admin',
  'superadmin',
  'cocina',
  'mesero',
  'repartidor',
  'caja',
  'descargar',
  'app',
  'pedido',
  'api',
  'media',
  'icons',
  'assets',
  'm',
  'robots.txt',
  'sitemap.xml',
  'manifest.json',
  'sw.js',
];

const slugSchema = z
  .string()
  .min(2)
  .max(60)
  .regex(/^[a-z0-9-]+$/, 'Solo minúsculas, números y guiones')
  .refine((val) => !RESERVED_SLUGS.includes(val.toLowerCase()), 'Ese enlace está reservado por el sistema');

const safeAssetUrl = z
  .string()
  .max(500)
  .refine(
    (v) => v === '' || v.startsWith('/media/') || v.startsWith('https://') || v.startsWith('http://'),
    'URL de imagen inválida',
  );

export const tenantSettingsSchema = z.object({
  name: z.string().min(2).max(120),
  slug: slugSchema.optional(),
  tagline: z.string().max(200).optional().default(''),
  logoUrl: safeAssetUrl.optional().default(''),
  bannerUrl: safeAssetUrl.optional().default(''),
  whatsappNumber: z.string().max(30).optional().default(''),
  deliveryFee: z.number().int().min(0).optional().default(0),
  freeDeliveryFrom: z.number().int().min(0).nullable().optional(),
  minOrderAmount: z.number().int().min(0).optional().default(0),
  themeColor: z.string().max(20).optional().default('#ea580c'),
  tableCount: z.number().int().min(1).max(200).optional(),
  businessHoursJson: z.string().optional(),
  paymentMethodsJson: z.string().optional(),
  welcomeConfigJson: z.string().optional(),
});

export const superadminTenantSchema = z.object({
  name: z.string().min(2).max(120),
  slug: slugSchema,
  customDomain: z.string().max(150).nullable().optional(),
  whatsappNumber: z.string().max(30).optional().default(''),
  plan: z.enum(['free', 'pro', 'enterprise']).optional().default('pro'),
  isActive: z.boolean().optional().default(true),
  tableCount: z.number().int().min(1).max(200).optional().default(10),
  planExpiresAt: z.string().max(40).nullable().optional(),
  featuresJson: z.string().optional(),
  ownerName: z.string().min(2).max(80).optional(),
  ownerEmail: z.string().email().optional(),
  ownerPassword: z.string().min(6).optional(),
});

export const staffSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).optional(),
  role: z.enum(['manager', 'cashier', 'cook', 'waiter', 'driver']),
  isActive: z.boolean().optional().default(true),
});

export const payOrderSchema = z.object({
  paymentMethod: z.string().min(1).max(100),
  paidAmount: z.number().int().min(0),
  markDelivered: z.boolean().optional().default(false),
  tipAmount: z.number().int().min(0).optional(),
});

export const pushSubscribeSchema = z.object({
  tenantSlug: z.string().optional(),
  role: z.enum(['admin', 'customer']).default('customer'),
  orderId: z.string().optional(),
  subscription: z.object({
    endpoint: z.string().refine(
      (v) => v.startsWith('fcm:') ? v.length >= 15 : /^https?:\/\/.+/.test(v),
      'Endpoint de suscripción inválido',
    ),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }),
});

export const qrCardSettingsSchema = z.object({
  templateId: z.enum(['gastronomic', 'premium', 'modern']).default('gastronomic'),
  cardSize: z.enum(['standard', 'compact', 'square', 'large']).default('standard'),
  customColors: z
    .object({
      primaryColor: z.string().max(20).optional(),
      secondaryColor: z.string().max(20).optional(),
      backgroundColor: z.string().max(20).optional(),
      textColor: z.string().max(20).optional(),
      useBusinessColors: z.boolean().optional(),
    })
    .optional()
    .default({}),
  customContent: z
    .object({
      title: z.string().max(80).optional(),
      instructions: z.string().max(160).optional(),
      tableLabel: z.string().max(30).optional(),
      footer: z.string().max(80).optional(),
      showBusinessName: z.boolean().optional(),
      showBusinessLogo: z.boolean().optional(),
      showTableNumber: z.boolean().optional(),
      showCommercialImage: z.boolean().optional(),
      commercialImageUrl: safeAssetUrl.optional(),
      backgroundImageUrl: safeAssetUrl.optional(),
    })
    .optional()
    .default({}),
  layoutSettings: z
    .object({
      qrWidthPercent: z.number().int().min(45).max(80).optional(),
      fontFamily: z.enum(['Montserrat', 'Playfair Display', 'Inter']).optional(),
    })
    .optional()
    .default({}),
});

export const aiPushGenerateSchema = z.object({
  topic: z.string().min(2).max(220),
  tone: z.enum(['promo', 'new', 'friendly', 'staff']).optional().default('promo'),
});

export const scheduledPushSchema = z.object({
  title: z.string().min(1).max(100),
  body: z.string().min(1).max(260),
  target: z.enum(['all', 'admin', 'customer', 'individual', 'recent_customers']).default('all'),
  subscriptionId: z.string().optional(),
  url: z.string().max(240).optional().default(''),
  sendAt: z.string().min(10).max(40),
  repeat: z.enum(['once', 'daily', 'weekly']).optional().default('once'),
});

export const openShiftSchema = z.object({
  openingCash: z.number().int().min(0).default(0),
  notes: z.string().max(240).optional().default(''),
});

export const closeShiftSchema = z.object({
  countedCash: z.number().int().min(0),
  notes: z.string().max(300).optional().default(''),
});

export const cashExpenseSchema = z.object({
  category: z.string().min(1).max(50).default('General'),
  description: z.string().min(2).max(180),
  amount: z.number().int().min(1),
  paymentSource: z.enum(['cash', 'transfer']).default('cash'),
});

export const settleDriverSchema = z.object({
  orderIds: z.array(z.string().min(1)).min(1),
});
