declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
    ttq?: {
      load: (id: string) => void;
      page: () => void;
      track: (event: string, data?: Record<string, unknown>) => void;
    };
  }
}

let initializedMeta = '';
let initializedTiktok = '';

export function initAdPixels(metaPixelId?: string, tiktokPixelId?: string) {
  const cleanMeta = (metaPixelId || '').trim();
  const cleanTiktok = (tiktokPixelId || '').trim();

  if (cleanMeta && initializedMeta !== cleanMeta) {
    initializedMeta = cleanMeta;
    if (!window.fbq) {
      const fbqFn = function (...args: unknown[]) {
        const q = (fbqFn as unknown as { queue: unknown[] }).queue;
        q.push(args);
      } as unknown as {
        (...args: unknown[]): void;
        queue: unknown[];
        push: (...args: unknown[]) => void;
        loaded: boolean;
        version: string;
      };
      fbqFn.queue = [];
      fbqFn.push = fbqFn;
      fbqFn.loaded = true;
      fbqFn.version = '2.0';
      window.fbq = fbqFn;
      window._fbq = fbqFn;

      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(script);
    }
    window.fbq('init', cleanMeta);
    window.fbq('track', 'PageView');
  }

  if (cleanTiktok && initializedTiktok !== cleanTiktok) {
    initializedTiktok = cleanTiktok;
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${encodeURIComponent(cleanTiktok)}&lib=ttq`;
    script.onload = () => {
      window.ttq?.load(cleanTiktok);
      window.ttq?.page();
    };
    document.head.appendChild(script);
  }
}

export type AdPixelEvent = 'ViewContent' | 'Lead' | 'InitiateCheckout' | 'Purchase';

export function trackPixelEvent(event: AdPixelEvent, data?: Record<string, unknown>) {
  try {
    if (window.fbq) {
      window.fbq('track', event, data || {});
    }
  } catch {
    // ignore
  }
  try {
    if (window.ttq) {
      const ttEvent = event === 'Purchase' ? 'CompletePayment' : event;
      window.ttq.track(ttEvent, data || {});
    }
  } catch {
    // ignore
  }
}
