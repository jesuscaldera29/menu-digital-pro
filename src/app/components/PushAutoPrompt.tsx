import { Bell, Smartphone } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { initNativePushIfAvailable, isIosDevice, isStandalonePwa } from '../lib/nativePush';

interface Props {
  tenantSlug?: string;
}

export function PushAutoPrompt({ tenantSlug }: Props) {
  const push = usePushNotifications();
  const attempted = useRef(false);

  useEffect(() => {
    if (attempted.current) return;
    attempted.current = true;

    initNativePushIfAvailable().then((isNative) => {
      if (!isNative && push.supported && push.permission === 'default') {
        push.subscribe({ role: 'admin', tenantSlug }).catch(() => {});
      } else if (!isNative && push.supported && push.permission === 'granted' && !push.subscribed) {
        push.subscribe({ role: 'admin', tenantSlug }).catch(() => {});
      }
    });
  }, [push, tenantSlug]);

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
        className="rounded-xl bg-orange-600 px-4 py-2 font-bold text-white shadow-xs hover:bg-orange-700"
      >
        {push.loading ? 'Activando...' : 'Permitir notificaciones'}
      </button>
    </div>
  );
}
