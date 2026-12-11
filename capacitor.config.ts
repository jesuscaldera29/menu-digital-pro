const config = {
  appId: 'com.menudigitalpro.app',
  appName: 'Menú Digital Pro',
  webDir: 'dist',
  server: {
    url: 'https://menu-digital-pro.jesuscaldera2000.workers.dev',
    androidScheme: 'https',
    cleartext: false,
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
