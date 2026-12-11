// Configuración Capacitor para App Nativa Android (comparte 100% del código React/Vite)
// Instalar cuando vayas a compilar APK:
//   npm install @capacitor/core @capacitor/cli @capacitor/android
//   npx cap add android && npm run cap:sync

const config = {
  appId: 'com.menudigitalpro.app',
  appName: 'Menú Digital Pro',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // Opcional: si quieres que la app Android cargue directo desde tu Worker en producción:
    // url: 'https://tu-worker.workers.dev',
  },
};

export default config;
