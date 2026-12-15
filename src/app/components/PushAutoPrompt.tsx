import { Capacitor } from '@capacitor/core';
import { Bell, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { usePushNotifications } from '../hooks/usePushNotifications';
import {
  areNativeNotificationsEnabled,
  initNativePushIfAvailable,
  isIosDevice,
  isStandalonePwa,
  openNativeNotificationSettings,
} from '../lib/nativePush';

interface Props {
  tenantSlug?: string;
}

export function PushAutoPrompt({ tenantSlug }: Props) {
  const push = usePushNotifications();
  const attempted = useRef(false);
  const isNative = Capacitor.isNativePlatform();
  const [nativeNotifOk, setNativeNotifOk] = useState(() => areNativeNotificationsEnabled());

  useEffect(() => {
    if (attempted.current) return;

    initNativePushIfAvailable().then((handledNative) => {
      if (handledNative) {
        attempted.current = true;
        setTimeout(() => setNativeNotifOk(areNativeNotificationsEnabled()), 1200);
        return;
      }
      if (!push.supported) return;
      attempted.current = true;
      if (push.permission === 'default' || (push.permission === 'granted' && !push.subscribed)) {
        push.subscribe({ role: 'admin', tenantSlug }).catch(() => {});
      }
    });
  }, [push, tenantSlug]);

  if (isNative) {
    if (nativeNotifOk) return null;
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-orange-50 p-3.5 text-xs text-orange-900 ring-1 ring-orange-200">
        <div className="flex items-center gap-2.5">
          <Bell className="h-5 w-5 shrink-0 text-orange-600" />
          <div>
            <p className="font-extrabold">Activa las alertas en la App</p>
            <p className="text-orange-700">
              Permite notificaciones y micrófono para recibir alertas de pedidos al instante.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              initNativePushIfAvailable().then(() =>
                setTimeout(() => setNativeNotifOk(areNativeNotificationsEnabled()), 1200),
              );
            }}
            className="rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-extrabold text-white"
          >
            Activar alertas
          </button>
          <button
            type="button"
            onClick={openNativeNotificationSettings}
            className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-orange-700 ring-1 ring-orange-200"
          >
            Ajustes
          </button>
        </div>
      </div>
    );
  }

  const iosNotInstalled = isIosDevice() && !isStandalonePwa();

  if (iosNotInstalled) {
    return (
      <div className="mb-4 flex items-center gap-3 rounded-2xl bg-blue-50 p-3.5 text-xs text-blue-900 ring-1 ring-blue-200">
        <Smartphone className="h-5 w-5 shrink-0 text-blue-600" />
        <p>
          <b>En iPhone/iPad:</b> para recibir notificaciones con la app cerrada, toca{' '}
          <b>Compartir</b> y elige <b>"Agregar a pantalla de inicio"</b>.
        </p>
      </div>
    );
  }

  if (!push.supported || push.subscribed) return null;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-orange-50 p-3.5 text-xs text-orange-900 ring-1 ring-orange-200">
      <div className="flex items-center gap-2.5">
        <Bell className="h-5 w-5 shrink-0 text-orange-600" />
        <div>
          <p className="font-extrabold">Activa las alertas en este celular</p>
          <p className="text-orange-700">
            Recibe avisos de nuevos pedidos en primer plano, segundo plano o con la app cerrada.
          </p>
        </div>
      </div>
      <button
        type="button"
        disabled={push.loading}
        onClick={() => push.subscribe({ role: 'admin', tenantSlug })}
        className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-extrabold text-white"
      >
        {push.loading ? 'Activando...' : 'Permitir notificaciones'}
      </button>
    </div>
  );
}
