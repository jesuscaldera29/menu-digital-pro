import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function usePushNotifications() {
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [subscribed, setSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const isSupported =
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window;
    setSupported(isSupported);

    if (isSupported) {
      setPermission(Notification.permission);
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setSubscribed(Boolean(sub)))
        .catch(() => {});
    }
  }, []);

  const subscribe = useCallback(
    async (opts: { role: 'admin' | 'customer'; tenantSlug?: string; orderId?: string }) => {
      if (!supported) {
        setError('Tu navegador no soporta notificaciones Push');
        return false;
      }
      setLoading(true);
      setError(null);

      try {
        const perm = await Notification.requestPermission();
        setPermission(perm);
        if (perm !== 'granted') {
          setError('Permiso de notificaciones denegado en el dispositivo');
          return false;
        }

        const { publicKey, configured } = await apiFetch<{
          publicKey: string;
          configured: boolean;
        }>('/api/push/vapid-public-key');

        if (!configured || !publicKey) {
          setError('Faltan llaves VAPID en el servidor Cloudflare');
          return false;
        }

        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          const appServerKey = urlBase64ToUint8Array(publicKey);
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: appServerKey.buffer as ArrayBuffer,
          });
        }

        const json = sub.toJSON();
        await apiFetch('/api/push/subscribe', {
          method: 'POST',
          body: JSON.stringify({
            tenantSlug: opts.tenantSlug,
            role: opts.role,
            orderId: opts.orderId,
            subscription: {
              endpoint: json.endpoint,
              keys: {
                p256dh: json.keys?.p256dh || '',
                auth: json.keys?.auth || '',
              },
            },
          }),
        });

        setSubscribed(true);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error activando notificaciones');
        return false;
      } finally {
        setLoading(false);
      }
    },
    [supported],
  );

  return useMemo(
    () => ({ supported, permission, subscribed, loading, error, subscribe }),
    [supported, permission, subscribed, loading, error, subscribe],
  );
}
