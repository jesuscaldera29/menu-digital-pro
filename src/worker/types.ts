export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  ASSETS: Fetcher;
  JWT_SECRET?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  SUPERADMIN_EMAIL?: string;
  SUPERADMIN_PASSWORD?: string;
  FCM_SERVICE_ACCOUNT_JSON?: string;
  TURNSTILE_SECRET_KEY?: string;
  AI?: {
    run: (model: string, input: unknown) => Promise<unknown>;
  };
}

export interface AuthPayload {
  sub: string;
  email: string;
  name: string;
  role: 'superadmin' | 'owner' | 'manager' | 'cashier' | 'cook' | 'waiter' | 'driver';
  tenantId: string | null;
  tokenVersion?: number;
  exp: number;
}

export interface TenantFeatures {
  whatsappOrders: boolean;
  liveTracking: boolean;
  tableQr: boolean;
  kds: boolean;
  waiter: boolean;
  driver: boolean;
  cashier: boolean;
  welcomeHub: boolean;
}

export interface WelcomeHubConfig {
  mode: 'always' | 'table_only';
  autoPromptPush?: boolean;
  subtitle: string;
  showMenuBtn: boolean;
  showCallWaiter: boolean;
  showRequestBill: boolean;
  showWifi: boolean;
  wifiName: string;
  wifiPassword: string;
  showGoogleReview: boolean;
  googleReviewUrl: string;
  showSocials: boolean;
  instagramUrl: string;
  tiktokUrl: string;
  facebookUrl: string;
  showWhatsapp: boolean;
  showLocation: boolean;
  mapsLocationUrl: string;
  showPromos: boolean;
}

export interface BusinessDayHours {
  open: string;
  close: string;
  closed: boolean;
}

export interface BusinessHoursConfig {
  isManuallyClosed: boolean;
  days: Record<'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun', BusinessDayHours>;
}

export interface PaymentMethodConfig {
  id: string;
  label: string;
  type: 'cash' | 'transfer' | 'card' | 'other';
  details: string;
  active: boolean;
}
