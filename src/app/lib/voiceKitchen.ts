export interface KitchenVoiceConfig {
  wakeWord: string; // Opcional (ej. "cocina"), vacío = directo
  prepareKeywords: string; // separadas por coma
  readyKeywords: string; // separadas por coma
  nextKeywords: string; // separadas por coma
  readNewOrders: boolean;
  speakConfirmation: boolean;
}

export const DEFAULT_VOICE_CONFIG: KitchenVoiceConfig = {
  wakeWord: '',
  prepareKeywords: 'preparar, empezar, cocinando, en preparación',
  readyKeywords: 'listo, lista, terminar, terminado, sale, despachar',
  nextKeywords: 'siguiente, primero, primera, próximo',
  readNewOrders: true,
  speakConfirmation: true,
};

const WORD_NUMBERS: Record<string, string> = {
  cero: '0',
  uno: '1',
  una: '1',
  dos: '2',
  tres: '3',
  cuatro: '4',
  cinco: '5',
  seis: '6',
  siete: '7',
  ocho: '8',
  nueve: '9',
  diez: '10',
  once: '11',
  doce: '12',
  trece: '13',
  catorce: '14',
  quince: '15',
  dieciseis: '16',
  diecisiete: '17',
  dieciocho: '18',
  diecinueve: '19',
  veinte: '20',
};

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function splitKeywords(csv: string): string[] {
  return csv
    .split(',')
    .map((k) => normalizeText(k))
    .filter(Boolean);
}

function extractNumberToken(text: string): string | null {
  const digitMatch = text.match(/\b(\d{1,5})\b/);
  if (digitMatch) return digitMatch[1];

  const words = text.split(/\s+/);
  for (const w of words) {
    if (WORD_NUMBERS[w]) return WORD_NUMBERS[w];
  }
  return null;
}

export type ParsedVoiceCommand =
  | { action: 'prepare' | 'ready'; targetType: 'table' | 'order' | 'next'; targetValue?: string }
  | { action: 'refresh' };

export function parseKitchenVoiceCommand(
  rawTranscript: string,
  cfg: KitchenVoiceConfig,
): ParsedVoiceCommand | null {
  let text = normalizeText(rawTranscript);
  if (!text) return null;

  const wake = normalizeText(cfg.wakeWord);
  if (wake) {
    if (!text.includes(wake)) return null;
    text = text.replace(wake, '').trim();
  }

  if (text.includes('actualizar') || text.includes('recargar')) {
    return { action: 'refresh' };
  }

  const readyWords = splitKeywords(cfg.readyKeywords);
  const prepareWords = splitKeywords(cfg.prepareKeywords);
  const nextWords = splitKeywords(cfg.nextKeywords);

  const isReady = readyWords.some((k) => text.includes(k));
  const isPrepare = prepareWords.some((k) => text.includes(k));
  if (!isReady && !isPrepare) return null;

  const action: 'prepare' | 'ready' = isReady ? 'ready' : 'prepare';

  if (nextWords.some((k) => text.includes(k))) {
    return { action, targetType: 'next' };
  }

  const num = extractNumberToken(text);
  if (!num) return null;

  if (text.includes('mesa')) {
    return { action, targetType: 'table', targetValue: num };
  }

  return { action, targetType: 'order', targetValue: num };
}

export function speakText(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'es-CO';
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore
  }
}
