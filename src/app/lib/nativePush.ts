import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { playNewOrderAlert } from './sounds';

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export async function initNativePushIfAvailable(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;

  // Evita crash fatal de Firebase en Android cuando aún no se configura google-services.json
  if (import.meta.env.VITE_FCM_ENABLED !== 'true') {
    return false;
  }

  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt') {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== 'granted') return false;

    await PushNotifications.register();

    PushNotifications.addListener('pushNotificationReceived', () => {
      playNewOrderAlert();
    });

    PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      const url = (action.notification.data as { url?: string } | undefined)?.url;
      if (url && typeof window !== 'undefined') {
        window.location.href = url;
      }
    });

    return true;
  } catch {
    return false;
  }
}
