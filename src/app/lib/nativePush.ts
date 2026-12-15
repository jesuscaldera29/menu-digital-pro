import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { getStoredToken } from './api';
import { playNewOrderAlert } from './sounds';

let fcmListenersAttached = false;

declare global {
  interface Window {
    AndroidPermissions?: {
      requestAll: () => void;
      hasNotifications: () => boolean;
      openNotificationSettings: () => void;
    };
  }
}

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

export function areNativeNotificationsEnabled(): boolean {
  if (!Capacitor.isNativePlatform()) return true;
  try {
    return window.AndroidPermissions ? window.AndroidPermissions.hasNotifications() : true;
  } catch {
    return true;
  }
}

export function openNativeNotificationSettings() {
  try {
    window.AndroidPermissions?.openNotificationSettings();
  } catch {
    // ignore
  }
}

export async function initNativePushIfAvailable(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;

  try {
    // Solicita permisos nativos de Android (Notificaciones + Micrófono) solo después del login
    window.AndroidPermissions?.requestAll();

    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt') {
      perm = await PushNotifications.requestPermissions();
    }

    // Solo registrar token FCM si google-services.json está configurado (evita crash nativo)
    if (import.meta.env.VITE_FCM_ENABLED !== 'true') {
      return true;
    }

    if (perm.receive !== 'granted') return false;

    if (!fcmListenersAttached) {
      fcmListenersAttached = true;

      PushNotifications.addListener('registration', async (token) => {
        try {
          const endpoint = `fcm:${token.value}`;
          localStorage.setItem('mdp_fcm_endpoint', endpoint);
          const authToken = getStoredToken();
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (authToken) headers.Authorization = `Bearer ${authToken}`;
          await fetch('/api/push/subscribe', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              role: authToken ? 'admin' : 'customer',
              subscription: {
                endpoint,
                keys: { p256dh: 'fcm', auth: 'fcm' },
              },
            }),
          });
        } catch {
          // ignore network errors during background registration
        }
      });

      PushNotifications.addListener('pushNotificationReceived', () => {
        playNewOrderAlert();
      });

      PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
        const url = (action.notification.data as { url?: string } | undefined)?.url;
        if (url && typeof window !== 'undefined') {
          window.location.href = url;
        }
      });
    }

    await PushNotifications.register();

    return true;
  } catch {
    return false;
  }
}
