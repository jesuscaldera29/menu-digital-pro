import {
  ChefHat,
  Check,
  Flame,
  LogOut,
  Mic,
  MicOff,
  RefreshCw,
  Settings,
  Volume2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BackButton } from '../../components/BackButton';
import { EpicLoader } from '../../components/EpicLoader';
import { PushAutoPrompt } from '../../components/PushAutoPrompt';
import { apiFetch, logoutStaffSession } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { playNewOrderAlert } from '../../lib/sounds';
import {
  DEFAULT_VOICE_CONFIG,
  parseKitchenVoiceCommand,
  speakText,
  type KitchenVoiceConfig,
  type ParsedVoiceCommand,
} from '../../lib/voiceKitchen';
import type { OrderDTO } from '../../types';

declare global {
  interface Window {
    AndroidVoice?: {
      isAvailable: () => boolean;
      startListening: () => void;
      stopListening: () => void;
    };
  }
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function getVoiceStorageKey(userKey: string): string {
  return `mdp_kitchen_voice_${userKey || 'default'}`;
}

function loadVoiceConfig(userKey: string): KitchenVoiceConfig {
  try {
    const raw = localStorage.getItem(getVoiceStorageKey(userKey));
    if (!raw) return { ...DEFAULT_VOICE_CONFIG };
    const parsed = JSON.parse(raw) as Partial<KitchenVoiceConfig>;
    return { ...DEFAULT_VOICE_CONFIG, ...parsed };
  } catch {
    return { ...DEFAULT_VOICE_CONFIG };
  }
}

export function KitchenPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const knownIds = useRef<Set<string> | null>(null);

  // Usuario actual para guardar comandos personalizados por cocinero
  const [userKey, setUserKey] = useState('default');
  const [userLabel, setUserLabel] = useState('Cocinero');

  // Configuración y estado de voz
  const [voiceConfig, setVoiceConfig] = useState<KitchenVoiceConfig>(() => loadVoiceConfig('default'));
  const [draftConfig, setDraftConfig] = useState<KitchenVoiceConfig>(() => loadVoiceConfig('default'));
  const [showVoiceModal, setShowVoiceModal] = useState(false);

  const [voiceActive, setVoiceActive] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);

  const voiceActiveRef = useRef(false);
  const ordersRef = useRef<OrderDTO[]>([]);
  const voiceConfigRef = useRef<KitchenVoiceConfig>(voiceConfig);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const lastCommandRef = useRef<{ sig: string; at: number }>({ sig: '', at: 0 });

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  useEffect(() => {
    voiceConfigRef.current = voiceConfig;
  }, [voiceConfig]);

  useEffect(() => {
    apiFetch<{ user?: { email?: string; name?: string } }>('/api/auth/me')
      .then((res) => {
        const key = res.user?.email || 'default';
        setUserKey(key);
        setUserLabel(res.user?.name || res.user?.email || 'Cocinero');
        const cfg = loadVoiceConfig(key);
        setVoiceConfig(cfg);
        setDraftConfig(cfg);
      })
      .catch(() => {});
  }, []);

  const load = useCallback(() => {
    apiFetch<{ orders: OrderDTO[] }>('/api/admin/orders')
      .then((res) => {
        setLoadError(null);
        const active = res.orders.filter((o) =>
          ['recibido', 'en_preparacion'].includes(o.status),
        );
        if (knownIds.current !== null) {
          const newOrders = active.filter((o) => !knownIds.current!.has(o.id));
          if (newOrders.length > 0) {
            playNewOrderAlert();
            if (voiceConfigRef.current.readNewOrders) {
              const first = newOrders[0];
              const origin =
                first.deliveryType === 'table'
                  ? `Mesa ${first.tableNumber || ''}`
                  : first.deliveryType === 'delivery'
                    ? 'Domicilio'
                    : 'Para recoger';
              const itemsText = first.items
                .slice(0, 4)
                .map((it) => `${it.quantity} ${it.productName}`)
                .join(', ');
              speakText(`Nueva comanda ${first.orderNumber}, ${origin}. ${itemsText}`);
            }
          }
        }
        knownIds.current = new Set(active.map((o) => o.id));
        setOrders(active);
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('401') ||
          msg.includes('403') ||
          msg.toLowerCase().includes('autenticado') ||
          msg.toLowerCase().includes('sesión') ||
          msg.toLowerCase().includes('token')
        ) {
          navigate('/login');
          return;
        }
        setLoadError('No se pudo actualizar la lista de comandas. Reintentando...');
      })
      .finally(() => setLoading(false));
  }, [navigate]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 8000);
    return () => clearInterval(timer);
  }, [load]);

  const setStatus = useCallback(
    async (id: string, status: OrderDTO['status']) => {
      setBusyId(id);
      try {
        await apiFetch(`/api/admin/orders/${id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        });
        load();
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'No se pudo cambiar el estado');
      } finally {
        setBusyId(null);
      }
    },
    [load],
  );

  const executeVoiceCommand = useCallback(
    async (cmd: ParsedVoiceCommand) => {
      const sig = JSON.stringify(cmd);
      const now = Date.now();
      if (lastCommandRef.current.sig === sig && now - lastCommandRef.current.at < 1800) {
        return;
      }
      lastCommandRef.current = { sig, at: now };

      if (cmd.action === 'refresh') {
        load();
        setVoiceFeedback('🔄 Comandas actualizadas por voz');
        if (voiceConfigRef.current.speakConfirmation) {
          speakText('Comandas actualizadas');
        }
        return;
      }

      const currentOrders = ordersRef.current;
      let target: OrderDTO | undefined;

      if (cmd.targetType === 'order' && cmd.targetValue) {
        const needle = cmd.targetValue.replace(/\D/g, '');
        target = currentOrders.find((o) => {
          const digits = o.orderNumber.replace(/\D/g, '');
          return digits === needle || digits.endsWith(needle);
        });
      } else if (cmd.targetType === 'table' && cmd.targetValue) {
        const tableNeedle = cmd.targetValue.toLowerCase();
        const tableOrders = currentOrders.filter(
          (o) =>
            o.deliveryType === 'table' &&
            (o.tableNumber || '').toLowerCase() === tableNeedle,
        );
        target =
          cmd.action === 'prepare'
            ? tableOrders.find((o) => o.status === 'recibido') || tableOrders[0]
            : tableOrders[0];
      } else if (cmd.targetType === 'next') {
        target =
          cmd.action === 'prepare'
            ? currentOrders.find((o) => o.status === 'recibido') || currentOrders[0]
            : currentOrders[0];
      }

      if (!target) {
        setVoiceFeedback('⚠️ No encontré ninguna comanda activa que coincida.');
        if (voiceConfigRef.current.speakConfirmation) {
          speakText('No encontré esa comanda');
        }
        return;
      }

      const nextStatus: OrderDTO['status'] =
        cmd.action === 'prepare' ? 'en_preparacion' : 'en_camino';

      if (cmd.action === 'prepare' && target.status === 'en_preparacion') {
        setVoiceFeedback(`ℹ️ ${target.orderNumber} ya está en preparación.`);
        return;
      }

      try {
        await setStatus(target.id, nextStatus);
        setHighlightedOrderId(target.id);
        setTimeout(() => setHighlightedOrderId(null), 2500);
        const label = nextStatus === 'en_camino' ? 'Listo' : 'En preparación';
        setVoiceFeedback(`✅ ${target.orderNumber} marcado como ${label}`);
        if (voiceConfigRef.current.speakConfirmation) {
          speakText(`${target.orderNumber} ${label}`);
        }
      } catch {
        setVoiceFeedback(`❌ Error al actualizar ${target.orderNumber}`);
      }
    },
    [load, setStatus],
  );

  const executeVoiceCommandRef = useRef(executeVoiceCommand);
  useEffect(() => {
    executeVoiceCommandRef.current = executeVoiceCommand;
  }, [executeVoiceCommand]);

  const stopVoice = useCallback(() => {
    voiceActiveRef.current = false;
    setVoiceActive(false);
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    try {
      window.AndroidVoice?.stopListening();
    } catch {
      // ignore
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
  }, []);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ type?: string; text?: string; code?: string; message?: string }>).detail;
      if (!detail || !voiceActiveRef.current) return;
      if (detail.type === 'partial' && detail.text) {
        setLiveTranscript(detail.text.trim());
      } else if (detail.type === 'result' && detail.text) {
        setLiveTranscript(detail.text.trim());
        const parsed = parseKitchenVoiceCommand(detail.text, voiceConfigRef.current);
        if (parsed) {
          void executeVoiceCommandRef.current(parsed);
        }
      } else if (detail.type === 'error') {
        setVoiceError(detail.message || 'No se pudo iniciar el micrófono.');
        stopVoice();
      }
    };
    window.addEventListener('android-voice', handler);
    return () => window.removeEventListener('android-voice', handler);
  }, [stopVoice]);

  const startRecognitionInstance = useCallback(() => {
    if (window.AndroidVoice) {
      window.AndroidVoice.startListening();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError(
        'Este navegador o dispositivo no soporta reconocimiento de voz (Web Speech API). Usa Chrome o Android WebView actualizado.',
      );
      stopVoice();
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = 'es-CO';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (ev) => {
        let latestText = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          const text = res[0]?.transcript || '';
          latestText = text;
          if (res.isFinal) {
            const parsed = parseKitchenVoiceCommand(text, voiceConfigRef.current);
            if (parsed) {
              void executeVoiceCommandRef.current(parsed);
            }
          }
        }
        if (latestText) {
          setLiveTranscript(latestText.trim());
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setVoiceError('Permiso de micrófono denegado. Habilítalo para usar comandos de voz.');
          stopVoice();
        } else if (ev.error === 'audio-capture') {
          setVoiceError('No se detectó micrófono disponible.');
          stopVoice();
        }
      };

      rec.onend = () => {
        if (voiceActiveRef.current) {
          restartTimerRef.current = window.setTimeout(() => {
            if (voiceActiveRef.current) {
              startRecognitionInstance();
            }
          }, 300);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setVoiceError('No se pudo iniciar el micrófono. Verifica los permisos.');
      stopVoice();
    }
  }, [stopVoice]);

  const toggleVoice = useCallback(() => {
    if (voiceActiveRef.current) {
      stopVoice();
      setVoiceFeedback('Micrófono pausado.');
      return;
    }
    setVoiceError(null);
    setVoiceFeedback(null);
    setLiveTranscript('');
    voiceActiveRef.current = true;
    setVoiceActive(true);
    startRecognitionInstance();
  }, [startRecognitionInstance, stopVoice]);

  useEffect(() => {
    return () => {
      voiceActiveRef.current = false;
      if (restartTimerRef.current !== null) {
        window.clearTimeout(restartTimerRef.current);
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  function openVoiceModal() {
    setDraftConfig({ ...voiceConfig });
    setShowVoiceModal(true);
  }

  function saveVoiceModal() {
    localStorage.setItem(getVoiceStorageKey(userKey), JSON.stringify(draftConfig));
    setVoiceConfig({ ...draftConfig });
    setShowVoiceModal(false);
    setVoiceFeedback('✅ Comandos de voz guardados para tu usuario.');
  }

  function resetVoiceModal() {
    setDraftConfig({ ...DEFAULT_VOICE_CONFIG });
  }

  async function logout() {
    stopVoice();
    await logoutStaffSession();
    navigate('/login');
  }

  const wakeHint = voiceConfig.wakeWord.trim() ? `"${voiceConfig.wakeWord.trim()} ` : '"';
  const firstReadyWord =
    voiceConfig.readyKeywords
      .split(',')
      .map((s) => s.trim())
      .find(Boolean) || 'listo';
  const firstPrepareWord =
    voiceConfig.prepareKeywords
      .split(',')
      .map((s) => s.trim())
      .find(Boolean) || 'empezar';

  return (
    <div className="min-h-screen bg-stone-900 p-4 text-white">
      <header className="mx-auto mb-4 flex max-w-6xl flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-800 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <BackButton fallbackTo="/admin/resumen" variant="dark" />
          <ChefHat className="h-7 w-7 text-orange-400" />
          <div>
            <h1 className="text-lg font-extrabold">Cocina (KDS en Vivo)</h1>
            <p className="text-xs text-stone-400">
              {orders.length} comandas pendientes • {userLabel}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleVoice}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
              voiceActive
                ? 'animate-pulse bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 hover:bg-emerald-500'
                : 'bg-orange-500 text-white hover:bg-orange-400'
            }`}
          >
            {voiceActive ? (
              <>
                <Mic className="h-3.5 w-3.5" /> Escuchando...
              </>
            ) : (
              <>
                <MicOff className="h-3.5 w-3.5" /> Activar Voz
              </>
            )}
          </button>
          <button
            type="button"
            onClick={openVoiceModal}
            className="inline-flex items-center gap-1 rounded-xl bg-stone-700 px-3 py-2 text-xs font-bold hover:bg-stone-600"
            title="Configurar comandos de voz"
          >
            <Settings className="h-3.5 w-3.5" /> Comandos Voz
          </button>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1 rounded-xl bg-stone-700 px-3 py-2 text-xs font-bold hover:bg-stone-600"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Actualizar
          </button>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1 rounded-xl bg-red-600/20 px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-600/30"
          >
            <LogOut className="h-3.5 w-3.5" /> Salir
          </button>
        </div>
      </header>

      {(voiceActive || voiceError || voiceFeedback || loadError) && (
        <div className="mx-auto mb-4 max-w-6xl space-y-2">
          {loadError && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-200">
              ⚠️ {loadError}
            </div>
          )}
          {voiceError && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-2.5 text-xs font-semibold text-red-200">
              🎙️ {voiceError}
            </div>
          )}
          {(voiceActive || voiceFeedback) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-700 bg-stone-800/90 px-4 py-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full ${
                    voiceActive ? 'animate-ping bg-emerald-400' : 'bg-stone-500'
                  }`}
                />
                <div>
                  <p className="font-bold text-stone-200">
                    {voiceFeedback ||
                      (voiceActive
                        ? 'Modo Manos Libres activo — habla cerca del micrófono'
                        : 'Modo Voz inactivo')}
                  </p>
                  {liveTranscript && (
                    <p className="mt-0.5 text-stone-400">
                      Escuchado: <span className="italic text-emerald-300">"{liveTranscript}"</span>
                    </p>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-stone-400">
                Ej: {wakeHint}
                {firstReadyWord} mesa 3" • {wakeHint}
                {firstPrepareWord} siguiente"
              </p>
            </div>
          )}
        </div>
      )}

      <main className="mx-auto max-w-6xl">
        <PushAutoPrompt />
        {loading ? (
          <EpicLoader
            variant="panel"
            dark
            title="Cargando comandas en cocina..."
            subtitle="Sincronizando pedidos en vivo"
          />
        ) : orders.length === 0 ? (
          <div className="rounded-3xl bg-stone-800 p-12 text-center text-stone-400">
            🍳 No hay comandas pendientes en cocina.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {orders.map((o) => (
              <div
                key={o.id}
                className={`flex flex-col justify-between rounded-2xl border-2 p-4 transition-all duration-300 ${
                  highlightedOrderId === o.id
                    ? 'scale-[1.02] border-emerald-400 bg-emerald-950/40 ring-2 ring-emerald-400/50'
                    : o.status === 'en_preparacion'
                      ? 'border-blue-500 bg-stone-800'
                      : 'border-amber-500 bg-stone-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xl font-black text-white">{o.orderNumber}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                        o.deliveryType === 'table'
                          ? 'bg-orange-500 text-white'
                          : 'bg-stone-700 text-stone-200'
                      }`}
                    >
                      {o.deliveryType === 'table'
                        ? `🍽️ Mesa ${o.tableNumber || '?'}`
                        : o.deliveryType === 'delivery'
                          ? '🛵 Domicilio'
                          : '🏪 Recoge'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-stone-400">
                    {o.customerName} • {formatDateTime(o.createdAt)}
                  </p>

                  <div className="mt-4 space-y-2 border-t border-stone-700 pt-3">
                    {o.items.map((it) => (
                      <div key={it.id} className="rounded-xl bg-stone-900/70 p-2.5">
                        <p className="text-sm font-extrabold text-white">
                          {it.quantity}x {it.productName}
                          {it.variantName ? ` (${it.variantName})` : ''}
                        </p>
                        {it.extras.length > 0 && (
                          <p className="mt-0.5 text-xs font-semibold text-orange-300">
                            + {it.extras.map((e) => e.name).join(', ')}
                          </p>
                        )}
                        {it.itemNotes && (
                          <p className="mt-0.5 text-xs italic text-amber-300">
                            Nota: {it.itemNotes}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                  {o.deliveryNotes && (
                    <p className="mt-2 rounded-lg bg-amber-500/15 p-2 text-xs text-amber-200">
                      📝 {o.deliveryNotes}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex gap-2 pt-2">
                  {o.status === 'recibido' && (
                    <button
                      type="button"
                      disabled={busyId === o.id}
                      onClick={() => setStatus(o.id, 'en_preparacion')}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-3 text-xs font-extrabold text-white hover:bg-blue-500 disabled:opacity-50"
                    >
                      <Flame className="h-4 w-4" /> Empezar
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === o.id}
                    onClick={() => setStatus(o.id, 'en_camino')}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3 text-xs font-extrabold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" /> Listo
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {showVoiceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-stone-700 bg-stone-900 p-6 text-white shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Volume2 className="h-5 w-5 text-orange-400" />
                <div>
                  <h2 className="text-base font-extrabold">Comandos de Voz Personalizados</h2>
                  <p className="text-xs text-stone-400">Perfil actual: {userLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowVoiceModal(false)}
                className="rounded-xl bg-stone-800 p-2 text-stone-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Palabra de activación (opcional)
                </label>
                <input
                  type="text"
                  value={draftConfig.wakeWord}
                  onChange={(e) => setDraftConfig({ ...draftConfig, wakeWord: e.target.value })}
                  placeholder="Ej: cocina (déjalo vacío para no exigir palabra clave)"
                  className="w-full rounded-xl border border-stone-700 bg-stone-800 px-3 py-2.5 text-sm text-white outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Palabras para pasar a "En preparación" (separadas por coma)
                </label>
                <input
                  type="text"
                  value={draftConfig.prepareKeywords}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, prepareKeywords: e.target.value })
                  }
                  placeholder="empezar, preparando, marcha, cocina"
                  className="w-full rounded-xl border border-stone-700 bg-stone-800 px-3 py-2.5 text-sm text-white outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Palabras para marcar como "Listo" (separadas por coma)
                </label>
                <input
                  type="text"
                  value={draftConfig.readyKeywords}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, readyKeywords: e.target.value })
                  }
                  placeholder="listo, sale, terminado, entregar, despacho"
                  className="w-full rounded-xl border border-stone-700 bg-stone-800 px-3 py-2.5 text-sm text-white outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Palabras para "Siguiente comanda" (separadas por coma)
                </label>
                <input
                  type="text"
                  value={draftConfig.nextKeywords}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, nextKeywords: e.target.value })
                  }
                  placeholder="siguiente, primero, próximo, actual"
                  className="w-full rounded-xl border border-stone-700 bg-stone-800 px-3 py-2.5 text-sm text-white outline-none focus:border-orange-500"
                />
              </div>

              <label className="flex items-center justify-between rounded-xl border border-stone-700 bg-stone-800/70 p-3">
                <span className="font-semibold text-stone-200">
                  Leer en voz alta los pedidos nuevos al llegar
                </span>
                <input
                  type="checkbox"
                  checked={draftConfig.readNewOrders}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, readNewOrders: e.target.checked })
                  }
                  className="h-4 w-4 accent-orange-500"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-stone-700 bg-stone-800/70 p-3">
                <span className="font-semibold text-stone-200">
                  Confirmar por voz cada cambio de estado
                </span>
                <input
                  type="checkbox"
                  checked={draftConfig.speakConfirmation}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, speakConfirmation: e.target.checked })
                  }
                  className="h-4 w-4 accent-orange-500"
                />
              </label>

              <div className="rounded-xl bg-stone-800 p-3 text-[11px] text-stone-300">
                <p className="mb-1 font-bold text-orange-300">Ejemplos según tu configuración:</p>
                <ul className="list-inside list-disc space-y-0.5 text-stone-400">
                  <li>
                    "{draftConfig.wakeWord ? `${draftConfig.wakeWord} ` : ''}
                    {draftConfig.readyKeywords.split(',')[0]?.trim() || 'listo'} mesa 2"
                  </li>
                  <li>
                    "{draftConfig.wakeWord ? `${draftConfig.wakeWord} ` : ''}
                    {draftConfig.prepareKeywords.split(',')[0]?.trim() || 'empezar'} pedido 1042"
                  </li>
                  <li>
                    "{draftConfig.wakeWord ? `${draftConfig.wakeWord} ` : ''}
                    {draftConfig.readyKeywords.split(',')[0]?.trim() || 'listo'}{' '}
                    {draftConfig.nextKeywords.split(',')[0]?.trim() || 'siguiente'}"
                  </li>
                  <li>
                    "{draftConfig.wakeWord ? `${draftConfig.wakeWord} ` : ''}actualizar"
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap justify-between gap-2">
              <button
                type="button"
                onClick={resetVoiceModal}
                className="rounded-xl bg-stone-800 px-3 py-2 text-xs font-bold text-stone-300 hover:bg-stone-700"
              >
                Restaurar predeterminados
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowVoiceModal(false)}
                  className="rounded-xl bg-stone-800 px-4 py-2 text-xs font-bold text-stone-300 hover:bg-stone-700"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={saveVoiceModal}
                  className="rounded-xl bg-orange-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-orange-400"
                >
                  Guardar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
