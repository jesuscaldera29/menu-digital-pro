export type TemplateId = 'gastronomic' | 'premium' | 'modern';
export type CardSizeId = 'standard' | 'compact' | 'square' | 'large';
export type FontFamilyId = 'Montserrat' | 'Playfair Display' | 'Inter';

export interface CardSizeSpec {
  id: CardSizeId;
  label: string;
  widthCm: number;
  heightCm: number;
  widthPx: number;
  heightPx: number;
}

export const CARD_SIZES: Record<CardSizeId, CardSizeSpec> = {
  standard: {
    id: 'standard',
    label: 'Estándar (10×15 cm)',
    widthCm: 10,
    heightCm: 15,
    widthPx: 1181,
    heightPx: 1772,
  },
  compact: {
    id: 'compact',
    label: 'Compacta (9×13 cm)',
    widthCm: 9,
    heightCm: 13,
    widthPx: 1063,
    heightPx: 1535,
  },
  square: {
    id: 'square',
    label: 'Cuadrada (10×10 cm)',
    widthCm: 10,
    heightCm: 10,
    widthPx: 1181,
    heightPx: 1181,
  },
  large: {
    id: 'large',
    label: 'Grande (15×21 cm)',
    widthCm: 15,
    heightCm: 21,
    widthPx: 1772,
    heightPx: 2480,
  },
};

export interface QrTemplateSpec {
  id: TemplateId;
  name: string;
  description: string;
  backgroundType: 'gradient' | 'solid';
  background: string;
  accent: string;
  secondary: string;
  textColor: string;
  fontFamily: FontFamilyId;
  fontWeight: number;
  qrWidthPercent: number;
  qrPosition: 'center_left' | 'center';
  tableStyle: 'vertical_badge' | 'horizontal_badge' | 'rounded_badge';
  imageEnabled: boolean;
  decorations: 'organic_curves' | 'elegant_border' | 'minimal_curves';
  inkSaving?: boolean;
}

export const QR_TEMPLATES: Record<TemplateId, QrTemplateSpec> = {
  gastronomic: {
    id: 'gastronomic',
    name: 'Gastronómica',
    description: 'Diseño cálido y dinámico',
    backgroundType: 'gradient',
    background: '#492714',
    accent: '#F97316',
    secondary: '#171717',
    textColor: '#FFFFFF',
    fontFamily: 'Montserrat',
    fontWeight: 700,
    qrWidthPercent: 62,
    qrPosition: 'center_left',
    tableStyle: 'vertical_badge',
    imageEnabled: true,
    decorations: 'organic_curves',
  },
  premium: {
    id: 'premium',
    name: 'Premium',
    description: 'Diseño elegante y exclusivo',
    backgroundType: 'solid',
    background: '#081A2C',
    accent: '#D4AF37',
    secondary: '#112240',
    textColor: '#FFFFFF',
    fontFamily: 'Playfair Display',
    fontWeight: 600,
    qrWidthPercent: 64,
    qrPosition: 'center',
    tableStyle: 'horizontal_badge',
    imageEnabled: false,
    decorations: 'elegant_border',
  },
  modern: {
    id: 'modern',
    name: 'Moderna',
    description: 'Diseño limpio y universal',
    backgroundType: 'solid',
    background: '#FFFFFF',
    accent: '#F97316',
    secondary: '#171717',
    textColor: '#171717',
    fontFamily: 'Inter',
    fontWeight: 700,
    qrWidthPercent: 66,
    qrPosition: 'center',
    tableStyle: 'rounded_badge',
    imageEnabled: false,
    decorations: 'minimal_curves',
    inkSaving: true,
  },
};

export interface QrBusinessData {
  id: string;
  slug: string;
  name: string;
  logoUrl: string;
  bannerUrl: string;
  themeColor: string;
  customDomain: string | null;
  tableCount: number;
}

export interface QrCardEditorState {
  templateId: TemplateId;
  cardSize: CardSizeId;
  useBusinessColors: boolean;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  textColor: string;
  fontFamily: FontFamilyId;
  qrWidthPercent: number;
  title: string;
  instructions: string;
  tableLabel: string;
  footer: string;
  showBusinessName: boolean;
  showBusinessLogo: boolean;
  showTableNumber: boolean;
  showCommercialImage: boolean;
  commercialImageUrl: string;
  backgroundImageUrl: string;
}

export const DEFAULT_CARD_CONTENT = {
  title: '¡Escanea y disfruta!',
  instructions: 'Escanea, explora nuestro menú y realiza tu pedido.',
  tableLabel: 'Mesa',
  footer: 'Powered by Menú Digital Pro',
};

export function createInitialEditorState(
  business: QrBusinessData,
  templateId: TemplateId = 'gastronomic',
): QrCardEditorState {
  const tpl = QR_TEMPLATES[templateId];
  return {
    templateId,
    cardSize: 'standard',
    useBusinessColors: true,
    primaryColor: business.themeColor || tpl.accent || '#F97316',
    secondaryColor: tpl.secondary || '#171717',
    backgroundColor: tpl.background,
    textColor: tpl.textColor,
    fontFamily: tpl.fontFamily,
    qrWidthPercent: tpl.qrWidthPercent,
    title: DEFAULT_CARD_CONTENT.title,
    instructions: DEFAULT_CARD_CONTENT.instructions,
    tableLabel: DEFAULT_CARD_CONTENT.tableLabel,
    footer: DEFAULT_CARD_CONTENT.footer,
    showBusinessName: true,
    showBusinessLogo: true,
    showTableNumber: true,
    showCommercialImage: tpl.imageEnabled && Boolean(business.bannerUrl),
    commercialImageUrl: business.bannerUrl || '',
    backgroundImageUrl: '',
  };
}

export function buildMenuTargetUrl(business: QrBusinessData, tableNumber?: string | null): string {
  const base = business.customDomain
    ? `https://${business.customDomain}`
    : `${typeof window !== 'undefined' ? window.location.origin : 'https://menu-digital-pro.jesuscaldera2000.workers.dev'}/${business.slug}`;
  if (tableNumber && tableNumber.trim()) {
    return `${base}?mesa=${encodeURIComponent(tableNumber.trim())}`;
  }
  return base;
}
