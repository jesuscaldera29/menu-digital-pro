import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

function hashPasswordNode(password) {
  const salt = randomBytes(16);
  const derived = pbkdf2Sync(password, salt, 100000, 32, 'sha256');
  return `pbkdf2:100000:${salt.toString('base64url')}:${derived.toString('base64url')}`;
}

const esc = (s) => String(s).replace(/'/g, "''");

const tenantId = 'demo-tenant-001';
const ownerHash = hashPasswordNode('Demo1234!');

const hoursJson = JSON.stringify({
  isManuallyClosed: false,
  days: {
    mon: { open: '07:00', close: '23:59', closed: false },
    tue: { open: '07:00', close: '23:59', closed: false },
    wed: { open: '07:00', close: '23:59', closed: false },
    thu: { open: '07:00', close: '23:59', closed: false },
    fri: { open: '07:00', close: '23:59', closed: false },
    sat: { open: '07:00', close: '23:59', closed: false },
    sun: { open: '07:00', close: '23:59', closed: false },
  },
});

const paymentsJson = JSON.stringify([
  { id: 'cash', label: 'Efectivo', type: 'cash', details: 'Pago contra entrega', active: true },
  {
    id: 'nequi',
    label: 'Nequi / Daviplata',
    type: 'transfer',
    details: 'Nequi: 300 123 4567 • Envía el comprobante por WhatsApp',
    active: true,
  },
  {
    id: 'bancolombia',
    label: 'Transferencia Bancolombia',
    type: 'transfer',
    details: 'Ahorros Bancolombia # 123-456789-00',
    active: true,
  },
]);

const welcomeJson = JSON.stringify({
  mode: 'table_only',
  subtitle: 'Elige una opción para comenzar',
  showMenuBtn: true,
  showCallWaiter: true,
  showRequestBill: true,
  showWifi: true,
  wifiName: 'BurgerGrill_WiFi',
  wifiPassword: 'Burger2026',
  showGoogleReview: true,
  googleReviewUrl: 'https://maps.google.com',
  showSocials: true,
  instagramUrl: 'https://instagram.com',
  tiktokUrl: 'https://tiktok.com',
  facebookUrl: '',
  showWhatsapp: true,
  showLocation: true,
  mapsLocationUrl: 'https://maps.google.com',
  showPromos: true,
});

const sql = `
-- Limpiar demo anterior si existe
DELETE FROM tenants WHERE id = '${tenantId}' OR slug = 'demo';

-- 1. Negocio Demo
INSERT INTO tenants (
  id, slug, custom_domain, name, tagline, logo_url, banner_url,
  whatsapp_number, currency, timezone, delivery_fee, free_delivery_from,
  min_order_amount, business_hours_json, payment_methods_json, welcome_config_json, theme_color, plan, is_active
) VALUES (
  '${tenantId}',
  'demo',
  NULL,
  'Burger & Grill Demo',
  'Hamburguesas artesanales, alitas y malteadas • Pedidos por WhatsApp',
  'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1550547660-d9450f859349?w=1200&auto=format&fit=crop',
  '573001234567',
  'COP',
  'America/Bogota',
  5000,
  60000,
  15000,
  '${esc(hoursJson)}',
  '${esc(paymentsJson)}',
  '${esc(welcomeJson)}',
  '#ea580c',
  'pro',
  1
);

-- 2. Usuario Dueño Demo (demo@menudigital.pro / Demo1234!)
INSERT OR REPLACE INTO users (id, tenant_id, email, password_hash, name, role, is_active)
VALUES (
  'demo-owner-001',
  '${tenantId}',
  'demo@menudigital.pro',
  '${ownerHash}',
  'Admin Demo',
  'owner',
  1
);

-- 3. Categorías
INSERT INTO categories (id, tenant_id, name, slug, icon, description, sort_order, is_active) VALUES
  ('cat-burgers', '${tenantId}', 'Hamburguesas', 'hamburguesas', '🍔', 'Carne 100% artesanal a la parrilla', 1, 1),
  ('cat-wings', '${tenantId}', 'Alitas & Costillas', 'alitas-costillas', '🍗', 'Bañadas en tu salsa favorita', 2, 1),
  ('cat-drinks', '${tenantId}', 'Bebidas & Malteadas', 'bebidas-malteadas', '🥤', 'Refrescantes y cremosas', 3, 1),
  ('cat-desserts', '${tenantId}', 'Postres', 'postres', '🍰', 'El toque dulce final', 4, 1);

-- 4. Grupos de Acompañantes / Extras con límite de selección
INSERT INTO extra_groups (id, tenant_id, name, min_select, max_select, is_required, sort_order) VALUES
  ('grp-salsa', '${tenantId}', 'Elige tu salsa', 1, 1, 1, 1),
  ('grp-sides', '${tenantId}', 'Acompañantes', 1, 2, 1, 2),
  ('grp-addons', '${tenantId}', 'Adicionales Premium', 0, 3, 0, 3);

-- Opciones de Salsa (Obligatorio, mín 1, máx 1)
INSERT INTO extras (id, group_id, name, price, is_available, sort_order) VALUES
  ('ex-salsa-1', 'grp-salsa', 'Salsa de la Casa', 0, 1, 1),
  ('ex-salsa-2', 'grp-salsa', 'BBQ Ahumada', 0, 1, 2),
  ('ex-salsa-3', 'grp-salsa', 'Miel Mostaza', 0, 1, 3),
  ('ex-salsa-4', 'grp-salsa', 'Chipotle Picante', 0, 1, 4);

-- Opciones de Acompañantes (Obligatorio, mín 1, máx 2)
INSERT INTO extras (id, group_id, name, price, is_available, sort_order) VALUES
  ('ex-side-1', 'grp-sides', 'Papas a la francesa', 0, 1, 1),
  ('ex-side-2', 'grp-sides', 'Aros de cebolla', 0, 1, 2),
  ('ex-side-3', 'grp-sides', 'Yuca frita crocante', 0, 1, 3),
  ('ex-side-4', 'grp-sides', 'Ensalada coleslaw', 0, 1, 4);

-- Adicionales Premium (Opcional, máx 3)
INSERT INTO extras (id, group_id, name, price, is_available, sort_order) VALUES
  ('ex-add-1', 'grp-addons', 'Tocineta crocante', 5000, 1, 1),
  ('ex-add-2', 'grp-addons', 'Doble queso cheddar', 4000, 1, 2),
  ('ex-add-3', 'grp-addons', 'Huevo frito', 3000, 1, 3),
  ('ex-add-4', 'grp-addons', 'Guacamole artesanal', 4500, 1, 4);

-- 5. Productos con Fotos Reales
INSERT INTO products (id, tenant_id, category_id, name, slug, description, base_price, compare_at_price, image_url, is_available, is_featured, sort_order) VALUES
  ('prod-1', '${tenantId}', 'cat-burgers', 'Clásica Artesanal', 'clasica-artesanal', 'Carne angus a la parrilla, queso cheddar fundido, lechuga fresca, tomate y pan brioche.', 22000, 26000, 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=800&auto=format&fit=crop', 1, 1, 1),
  ('prod-2', '${tenantId}', 'cat-burgers', 'BBQ Bacon Crunch', 'bbq-bacon-crunch', 'Carne artesanal, tocineta ahumada, aros de cebolla crocantes, queso cheddar y salsa BBQ.', 26000, NULL, 'https://images.unsplash.com/photo-1553979459-d2229ba7433b?w=800&auto=format&fit=crop', 1, 1, 2),
  ('prod-3', '${tenantId}', 'cat-burgers', 'Crispy Chicken Burger', 'crispy-chicken-burger', 'Pechuga de pollo apanada extra crocante, pepinillos, coleslaw y mayo de ajo.', 24000, NULL, 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=800&auto=format&fit=crop', 1, 0, 3),
  ('prod-4', '${tenantId}', 'cat-wings', 'Alitas a la Parrilla', 'alitas-parrilla', 'Crujientes alitas bañadas en la salsa que elijas con bastones de apio y zanahoria.', 22000, NULL, 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=800&auto=format&fit=crop', 1, 1, 4),
  ('prod-5', '${tenantId}', 'cat-wings', 'Costillas St. Louis BBQ', 'costillas-st-louis', 'Costillas de cerdo cocidas a fuego lento por 6 horas, glaseadas en BBQ artesanal.', 36000, 42000, 'https://images.unsplash.com/photo-1544025162-d76694265947?w=800&auto=format&fit=crop', 1, 1, 5),
  ('prod-6', '${tenantId}', 'cat-drinks', 'Malteada Artesanal', 'malteada-artesanal', 'Cremosa malteada batida con helado artesanal y crema chantilly.', 14000, NULL, 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=800&auto=format&fit=crop', 1, 0, 6),
  ('prod-7', '${tenantId}', 'cat-drinks', 'Limonada Cerezada', 'limonada-cerezada', 'Refrescante limonada natural frappé con cerezas maceradas.', 9000, NULL, 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=800&auto=format&fit=crop', 1, 0, 7),
  ('prod-8', '${tenantId}', 'cat-desserts', 'Brownie con Helado', 'brownie-con-helado', 'Brownie tibio de chocolate belga con bola de helado de vainilla y fudge.', 14000, NULL, 'https://images.unsplash.com/photo-1564355808539-22fda35bed7e?w=800&auto=format&fit=crop', 1, 0, 8);

-- 6. Variaciones / Tamaños
INSERT INTO product_variants (id, product_id, name, price, is_default, is_available, sort_order) VALUES
  ('var-1a', 'prod-1', 'Sencilla (150g)', 22000, 1, 1, 1),
  ('var-1b', 'prod-1', 'Doble Carne (300g)', 29000, 0, 1, 2),
  ('var-1c', 'prod-1', 'Triple Bestia (450g)', 35000, 0, 1, 3),
  ('var-2a', 'prod-2', 'Sencilla (150g)', 26000, 1, 1, 1),
  ('var-2b', 'prod-2', 'Doble Carne (300g)', 33000, 0, 1, 2),
  ('var-4a', 'prod-4', '6 Piezas', 22000, 1, 1, 1),
  ('var-4b', 'prod-4', '12 Piezas', 38000, 0, 1, 2),
  ('var-4c', 'prod-4', '24 Piezas (Combo)', 68000, 0, 1, 3),
  ('var-5a', 'prod-5', 'Media Porción (350g)', 36000, 1, 1, 1),
  ('var-5b', 'prod-5', 'Porción Completa (700g)', 58000, 0, 1, 2),
  ('var-6a', 'prod-6', 'Oreo Crunch', 14000, 1, 1, 1),
  ('var-6b', 'prod-6', 'Frutos Rojos', 15000, 0, 1, 2),
  ('var-6c', 'prod-6', 'Vainilla Clásica', 13000, 0, 1, 3);

-- 7. Asignar Grupos de Acompañantes/Salsas/Extras a los Platos
INSERT INTO product_extra_groups (product_id, group_id, sort_order) VALUES
  ('prod-1', 'grp-salsa', 1),
  ('prod-1', 'grp-sides', 2),
  ('prod-1', 'grp-addons', 3),
  ('prod-2', 'grp-salsa', 1),
  ('prod-2', 'grp-sides', 2),
  ('prod-2', 'grp-addons', 3),
  ('prod-3', 'grp-salsa', 1),
  ('prod-3', 'grp-sides', 2),
  ('prod-3', 'grp-addons', 3),
  ('prod-4', 'grp-salsa', 1),
  ('prod-4', 'grp-sides', 2),
  ('prod-5', 'grp-salsa', 1),
  ('prod-5', 'grp-sides', 2);

-- 8. Cupones de Prueba
INSERT INTO coupons (id, tenant_id, code, discount_type, discount_value, min_order_amount, is_active) VALUES
  ('cup-1', '${tenantId}', 'BIENVENIDO10', 'percent', 10, 20000, 1),
  ('cup-2', '${tenantId}', 'DEMO5000', 'fixed', 5000, 30000, 1);
`;

writeFileSync('drizzle/seed_demo.sql', sql.trim() + '\n');
console.log('Generated drizzle/seed_demo.sql successfully');
