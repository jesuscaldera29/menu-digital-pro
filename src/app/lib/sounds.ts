let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockAudio() {
  const ctx = getCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

function tone(
  freq: number,
  delaySec: number,
  duration: number,
  vol = 0.25,
  type: OscillatorType = 'triangle',
) {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    const start = ctx.currentTime + delaySec;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration);
  } catch {
    // ignore
  }
}

export function playAddSound() {
  tone(880, 0, 0.09, 0.12, 'sine');
}

export function playNewOrderAlert() {
  // Timbre tipo campana de restaurante fuerte, claro y con vibración
  tone(783.99, 0, 0.22, 0.45, 'triangle'); // G5
  tone(1046.5, 0.14, 0.25, 0.5, 'triangle'); // C6
  tone(1318.51, 0.28, 0.45, 0.55, 'triangle'); // E6
  tone(1567.98, 0.42, 0.55, 0.45, 'sine'); // G6

  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([300, 120, 300, 120, 400]);
    } catch {
      // ignore
    }
  }
}
