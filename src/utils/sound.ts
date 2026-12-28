// Web Audio API synthesizer for instant, offline-capable scan feedback sounds

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockAudio(): void {
  getAudioContext();
}

function playTone(
  freq: number,
  startTimeOffset: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.22
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + startTimeOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Crisp ascending two-note chime for verified boarding or return */
export function playSuccessSound(): void {
  playTone(880, 0, 0.11, 'sine', 0.2);
  playTone(1318.5, 0.09, 0.16, 'sine', 0.22);
}

/** Urgent double-beep alert for duplicate QR code scans */
export function playDuplicateSound(): void {
  playTone(740, 0, 0.12, 'triangle', 0.28);
  playTone(740, 0.17, 0.18, 'triangle', 0.28);
  playTone(587.33, 0.36, 0.2, 'sawtooth', 0.16);
}

/** Low descending buzz for unpaid or invalid QR codes */
export function playErrorSound(): void {
  playTone(260, 0, 0.16, 'sawtooth', 0.2);
  playTone(185, 0.16, 0.24, 'sawtooth', 0.22);
}
