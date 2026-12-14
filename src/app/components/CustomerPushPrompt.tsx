import { Bell, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { isIosDevice, isStandalonePwa } from '../lib/nativePush';
import type { PublicTenant } from '../types';

interface Props {
  tenant: PublicTenant;
}

export function CustomerPushPrompt({ tenant }: Props) {
  const push = usePushNotifications();
  const dismissKey = `mdp_push_dismissed_${tenant.slug}`;
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(dismissKey) === '1';
    } catch {
      return false;
    }
  });

  if (!tenant.welcomeConfig?.autoPromptPush) return null;
  if (dismissed || push.subscribed || push.permission === 'denied') return null;

  const iosNotInstalled = isIosDevice() && !isStandalonePwa();
  if (!push.supported && !iosNotInstalled) return null;

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(dismissKey, '1');
    } catch {
      // ignore
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-16 z-40 mx-auto max-w-md px-3 sm:bottom-20">
      <div className="relative rounded-2xl border border-orange-200 bg-white p-4 shadow-xl">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Cerrar"
          className="absolute top-2.5 right-2.5 rounded-full p-1 text-stone-400 hover:bg-stone-100"
        >
          <X className="h-4 w-4" />
        </button>

        {iosNotInstalled ? (
          <div className="flex items-start gap-3 pr-5 text-xs text-stone-700">
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" />
            <div>
              <p className="font-extrabold text-stone-900">Recibe avisos de tu pedido</p>
              <p className="mt-0.5">
                En iPhone: toca <b>Compartir</b> y elige <b>"Agregar a pantalla de inicio"</b> para
                activar notificaciones.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 pr-4">
            <div className="flex items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                <Bell className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-stone-900">
                  ¿Te avisamos cuando tu pedido esté listo?
                </p>
                <p className="text-xs text-stone-500">
                  Activa las alertas en tu navegador (sin instalar app) para recibir estado en vivo y
                  promos de {tenant.name}.
                </p>
              </div>
            </div>

            {push.error && <p className="text-xs font-medium text-red-600">{push.error}</p>}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={push.loading}
                onClick={() => push.subscribe({ role: 'customer', tenantSlug: tenant.slug })}
                style={{ backgroundColor: tenant.themeColor || '#ea580c' }}
                className="flex-1 rounded-xl py-2 text-xs font-bold text-white shadow-xs"
              >
                {push.loading ? 'Activando...' : '🔔 Sí, activar avisos'}
              </button>
              <button
                type="button"
                onClick={dismiss}
                className="rounded-xl bg-stone-100 px-3 py-2 text-xs font-semibold text-stone-600"
              >
                Ahora no
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
