export interface ExtraOption {
  id: string;
  groupId: string;
  name: string;
  price: number;
  isAvailable: boolean;
}

export interface ExtraGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number | null;
  isRequired: boolean;
  extras: ExtraOption[];
}

export interface ProductVariant {
  id: string;
  productId: string;
  name: string;
  price: number;
  isDefault: boolean;
  isAvailable: boolean;
}

export interface Product {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  description: string;
  basePrice: number;
  compareAtPrice: number | null;
  imageUrl: string;
  r2Key?: string | null;
  isAvailable: boolean;
  isFeatured: boolean;
  sortOrder: number;
  variants: ProductVariant[];
  extraGroups: ExtraGroup[];
  extraGroupIds?: string[];
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export interface PaymentMethod {
  id: string;
  label: string;
  type: 'cash' | 'transfer' | 'card' | 'other';
  details: string;
  active: boolean;
}

export interface StoreOpenStatus {
  isOpen: boolean;
  reason: 'open' | 'manual_closed' | 'day_closed' | 'outside_hours';
  todayOpen?: string;
  todayClose?: string;
}

export interface PublicTenant {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  logoUrl: string;
  bannerUrl: string;
  whatsappNumber: string;
  currency: string;
  timezone: string;
  deliveryFee: number;
  freeDeliveryFrom: number | null;
  minOrderAmount: number;
  themeColor: string;
  paymentMethods: PaymentMethod[];
  openStatus: StoreOpenStatus;
}

export interface CartItem {
  cartKey: string;
  product: Product;
  variant: ProductVariant | null;
  extras: ExtraOption[];
  quantity: number;
  itemNotes: string;
  unitPrice: number;
}

export interface OrderItemDTO {
  id: string;
  productName: string;
  variantName: string | null;
  unitPrice: number;
  quantity: number;
  extras: Array<{ id: string; name: string; price: number }>;
  itemNotes: string;
  lineTotal: number;
}

export interface OrderDTO {
  id: string;
  orderNumber: string;
  trackingToken: string;
  customerName: string;
  customerPhone: string;
  deliveryType: 'delivery' | 'pickup';
  deliveryAddress: string;
  deliveryNotes: string;
  paymentMethod: string;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  couponCode: string | null;
  total: number;
  status: 'recibido' | 'en_preparacion' | 'en_camino' | 'entregado' | 'cancelado';
  createdAt: string;
  items: OrderItemDTO[];
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'superadmin' | 'owner' | 'manager';
  tenantId: string | null;
}
