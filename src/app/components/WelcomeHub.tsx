import {
  BellRing,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  MapPin,
  MessageCircle,
  Search,
  Star,
  UtensilsCrossed,
  Wifi,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import type { PublicTenant } from '../types';
import { CustomerPushPrompt } from './CustomerPushPrompt';

interface Props {
  tenant: PublicTenant;
  tableNumber?: string;
  onEnterMenu: () => void;
}

export function WelcomeHub({ tenant, tableNumber, onEnterMenu }: Props) {
  const cfg = tenant.welcomeConfig;
  const themeColor = tenant.themeColor || '#ea580c';
  const [alertFeedback, setAlertFeedback] = useState<string | null>(null);
  const [alertError, setAlertError] = useState<string | null>(null);
  const [sendingAlert, setSendingAlert] = useState(false);
  const [wifiCopied, setWifiCopied] = useState(false);
  const [showWifiBox, setShowWifiBox] = useState(false);
  const [showBillOptions, setShowBillOptions] = useState(false);

  const lastTracking = (() => {
    try {
      return localStorage.getItem(`mdp_last_tracking_${tenant.slug}`);
    } catch {
      return null;
    }
  })();

  async function sendTableAlert(type: 'call_waiter' | 'request_bill', paymentNote = '') {
    if (!tableNumber || sendingAlert) return;
    setSendingAlert(true);
    setAlertError(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/public/table-alerts', {
        method: 'POST',
        body: JSON.stringify({
          tenantSlug: tenant.slug,
          tableNumber,
          type,
          paymentNote,
        }),
      });
      setShowBillOptions(false);
      setAlertFeedback(res.message);
      setTimeout(() => setAlertFeedback(null), 4000);
    } catch (err) {
      setAlertError(err instanceof Error ? err.message : 'No pudimos enviar el aviso');
    } finally {
      setSendingAlert(false);
    }
  }

  function copyWifi() {
    if (!cfg?.wifiPassword) return;
    navigator.clipboard
      .writeText(cfg.wifiPassword)
      .then(() => {
        setWifiCopied(true);
        setTimeout(() => setWifiCopied(false), 2500);
      })
      .catch(() => {});
  }

  const cleanWa = tenant.whatsappNumber.replace(/[^\d]/g, '');
  const waHref = cleanWa
    ? `https://wa.me/${cleanWa.startsWith('57') ? cleanWa : `57${cleanWa}`}`
    : '';

  return (
    <div className="min-h-screen bg-stone-50 pb-12">
      {/* Banner superior */}
      <div
        className="h-44 w-full bg-cover bg-center sm:h-52"
        style={{
          backgroundColor: themeColor,
          backgroundImage: tenant.bannerUrl ? `url(${tenant.bannerUrl})` : undefined,
        }}
      >
        <div className="h-full w-full bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
      </div>

      <div className="mx-auto -mt-14 max-w-md px-4">
        <div className="rounded-3xl bg-white p-6 text-center shadow-lg ring-1 ring-stone-100">
          {tenant.logoUrl ? (
            <img
              src={tenant.logoUrl}
              alt={tenant.name}
              className="mx-auto -mt-14 h-24 w-24 rounded-3xl border-4 border-white bg-white object-cover shadow-md"
            />
          ) : (
            <div
              style={{ backgroundColor: themeColor }}
              className="mx-auto -mt-14 flex h-24 w-24 items-center justify-center rounded-3xl border-4 border-white text-2xl font-black text-white shadow-md"
            >
              {tenant.name.slice(0, 2).toUpperCase()}
            </div>
          )}

          <h1 className="mt-3 text-2xl font-extrabold text-stone-900">{tenant.name}</h1>
          <p className="mt-1 text-xs text-stone-500">
            {cfg?.subtitle || tenant.tagline || 'Elige una opción para comenzar'}
          </p>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold ${
                tenant.openStatus.isOpen
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  tenant.openStatus.isOpen ? 'bg-emerald-500' : 'bg-red-500'
                }`}
              />
              {tenant.openStatus.isOpen ? 'Abierto ahora' : 'Cerrado'}
            </span>
            {tableNumber && (
              <span
                style={{ backgroundColor: `${themeColor}18`, color: themeColor }}
                className="rounded-full px-3 py-1 font-extrabold"
              >
                🍽️ Mesa {tableNumber}
              </span>
            )}
          </div>

          {alertFeedback && (
            <div className="mt-4 rounded-2xl bg-emerald-50 p-3 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">
              ✅ {alertFeedback} — Nuestro equipo va en camino.
            </div>
          )}
          {alertError && (
            <div className="mt-4 rounded-2xl bg-red-50 p-3 text-xs font-bold text-red-700 ring-1 ring-red-200">
              {alertError}
            </div>
          )}

          {/* Accesos rápidos */}
          <div className="mt-5 space-y-2.5 text-left">
            {cfg?.showMenuBtn !== false && (
              <button
                type="button"
                onClick={onEnterMenu}
                style={{ backgroundColor: themeColor }}
                className="flex w-full items-center justify-center gap-2.5 rounded-2xl py-4 text-base font-extrabold text-white shadow-md transition active:scale-[0.98]"
              >
                <UtensilsCrossed className="h-5 w-5" /> Ver Menú Aquí
              </button>
            )}

            {Boolean(tableNumber) && (cfg?.showCallWaiter || cfg?.showRequestBill) && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2.5">
                  {cfg?.showCallWaiter && (
                    <button
                      type="button"
                      onClick={() => sendTableAlert('call_waiter')}
                      className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-stone-200 bg-stone-50 p-3.5 text-center text-xs font-bold text-stone-800 hover:bg-orange-50"
                    >
                      <BellRing className="h-5 w-5 text-orange-600" />
                      Llamar Mesero
                    </button>
                  )}
                  {cfg?.showRequestBill && (
                    <button
                      type="button"
                      onClick={() => setShowBillOptions((s) => !s)}
                      className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-stone-200 bg-stone-50 p-3.5 text-center text-xs font-bold text-stone-800 hover:bg-emerald-50"
                    >
                      <CreditCard className="h-5 w-5 text-emerald-600" />
                      Pedir la Cuenta
                    </button>
                  )}
                </div>

                {showBillOptions && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3">
                    <p className="mb-2 text-center text-[11px] font-bold text-emerald-900">
                      ¿Cómo deseas pagar en Mesa {tableNumber}?
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {['Efectivo', 'Nequi / Transf.', 'Datáfono'].map((method) => (
                        <button
                          key={method}
                          type="button"
                          onClick={() => sendTableAlert('request_bill', method)}
                          className="rounded-xl bg-white py-2 text-[11px] font-bold text-emerald-800 shadow-xs ring-1 ring-emerald-200 hover:bg-emerald-600 hover:text-white"
                        >
                          {method}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {cfg?.showWifi && (cfg.wifiName || cfg.wifiPassword) && (
              <div className="rounded-2xl border border-stone-200 bg-white p-3">
                <button
                  type="button"
                  onClick={() => setShowWifiBox((s) => !s)}
                  className="flex w-full items-center justify-between text-xs font-bold text-stone-800"
                >
                  <span className="flex items-center gap-2">
                    <Wifi className="h-4 w-4 text-blue-600" /> Conectar al WiFi del Local
                  </span>
                  <span className="text-stone-400">{showWifiBox ? '▲' : '▼'}</span>
                </button>
                {showWifiBox && (
                  <div className="mt-2.5 flex items-center justify-between rounded-xl bg-stone-50 p-2.5 text-xs">
                    <div>
                      <p className="text-stone-500">
                        Red: <b className="text-stone-900">{cfg.wifiName || tenant.name}</b>
                      </p>
                      <p className="text-stone-500">
                        Clave: <b className="font-mono text-stone-900">{cfg.wifiPassword}</b>
                      </p>
                    </div>
                    {cfg.wifiPassword && (
                      <button
                        type="button"
                        onClick={copyWifi}
                        className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-2.5 py-1.5 text-[11px] font-bold text-white"
                      >
                        {wifiCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {wifiCopied ? 'Copiada' : 'Copiar'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {cfg?.showGoogleReview && cfg.googleReviewUrl && (
              <a
                href={cfg.googleReviewUrl}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-between rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs font-bold text-amber-900"
              >
                <span className="flex items-center gap-2">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-500" /> Califícanos en Google Maps
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-amber-600" />
              </a>
            )}

            {cfg?.showWhatsapp && waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-bold text-emerald-900"
              >
                <span className="flex items-center gap-2">
                  <MessageCircle className="h-4 w-4 text-emerald-600" /> Escribir por WhatsApp
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-emerald-600" />
              </a>
            )}

            {cfg?.showLocation && cfg.mapsLocationUrl && (
              <a
                href={cfg.mapsLocationUrl}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-between rounded-2xl border border-stone-200 bg-white px-4 py-3 text-xs font-bold text-stone-800"
              >
                <span className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-red-500" /> Cómo llegar al local
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-stone-400" />
              </a>
            )}

            {lastTracking && (
              <Link
                to={`/pedido/${lastTracking}`}
                className="flex w-full items-center justify-between rounded-2xl border border-stone-200 bg-white px-4 py-3 text-xs font-bold text-stone-800"
              >
                <span className="flex items-center gap-2">
                  <Search className="h-4 w-4 text-orange-600" /> Ver mi último pedido
                </span>
                <span className="text-orange-600">Seguir →</span>
              </Link>
            )}

            {cfg?.showSocials && (cfg.instagramUrl || cfg.tiktokUrl || cfg.facebookUrl) && (
              <div className="pt-2 text-center">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-stone-400">
                  Síguenos en redes sociales
                </p>
                <div className="flex justify-center gap-2">
                  {cfg.instagramUrl && (
                    <a
                      href={cfg.instagramUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 px-3.5 py-2 text-xs font-bold text-white"
                    >
                      Instagram
                    </a>
                  )}
                  {cfg.tiktokUrl && (
                    <a
                      href={cfg.tiktokUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-bold text-white"
                    >
                      TikTok
                    </a>
                  )}
                  {cfg.facebookUrl && (
                    <a
                      href={cfg.facebookUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white"
                    >
                      Facebook
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <CustomerPushPrompt tenant={tenant} />
    </div>
  );
}
