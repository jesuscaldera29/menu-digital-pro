# Guía de Despliegue — Menú Digital Pro (100% Cloudflare + Android)

## 1. Crear recursos en Cloudflare
```bash
npx wrangler login
npx wrangler d1 create menu-digital-pro-db
npx wrangler r2 bucket create menu-digital-pro-media
```
Copia el `database_id` generado y pégalo en `wrangler.toml`.

## 2. Generar y aplicar migraciones D1
```bash
npm run db:generate
npm run db:migrate:local   # Para pruebas locales
npm run db:migrate:remote  # Para producción
```

## 3. Generar llaves VAPID y configurar secretos
```bash
node scripts/generate-vapid.mjs
```
Luego guarda los secretos en Cloudflare:
```bash
npx wrangler secret put JWT_SECRET
npx wrangler secret put VAPID_PUBLIC_KEY
npx wrangler secret put VAPID_PRIVATE_KEY
npx wrangler secret put VAPID_SUBJECT
npx wrangler secret put SUPERADMIN_EMAIL
npx wrangler secret put SUPERADMIN_PASSWORD
```
*(Al iniciar sesión en `/login` con `SUPERADMIN_EMAIL` y `SUPERADMIN_PASSWORD`, tu cuenta Superadmin se crea automáticamente en D1).*

## 4. Desplegar a producción
```bash
npm run deploy
```

## 5. Dominios independientes por cada negocio
1. En `/superadmin`, asigna el dominio personalizado al negocio (ej. `pedir.mirestaurante.com`).
2. En Cloudflare Dashboard → **Workers & Pages → menu-digital-pro → Settings → Domains & Routes**, agrega ese dominio (o usa **Cloudflare for SaaS / Custom Hostnames** apuntando al Worker).
3. El Worker detecta automáticamente el header `Host` y carga el menú, logo, catálogo y WhatsApp de ese negocio.

## 6. App Nativa Android (Capacitor)
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android
npm run cap:sync
npm run cap:open
```
En Android Studio, genera el APK o AAB desde **Build → Build Bundle(s) / APK(s)**.
