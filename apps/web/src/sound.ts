let ctx: AudioContext | null = null;
let muted = localStorage.getItem('entrenos.muted') === '1';

export function isMuted(): boolean {
  return muted;
}

export function setMuted(next: boolean): void {
  muted = next;
  localStorage.setItem('entrenos.muted', next ? '1' : '0');
}

function audio(): AudioContext | null {
  if (muted) return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, duration: number, type: OscillatorType, gain: number, delay = 0): void {
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const vol = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  vol.gain.setValueAtTime(0.0001, start);
  vol.gain.exponentialRampToValueAtTime(gain, start + 0.015);
  vol.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(vol).connect(ac.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export const sfx = {
  click: () => tone(520, 0.06, 'triangle', 0.05),
  join: () => {
    tone(392, 0.1, 'sine', 0.06);
    tone(523, 0.12, 'sine', 0.06, 0.08);
    tone(659, 0.16, 'sine', 0.05, 0.16);
  },
  task: () => {
    tone(660, 0.09, 'triangle', 0.06);
    tone(880, 0.14, 'triangle', 0.05, 0.07);
  },
  error: () => tone(160, 0.16, 'sawtooth', 0.04),
  meeting: () => {
    tone(330, 0.18, 'square', 0.05);
    tone(262, 0.28, 'square', 0.05, 0.2);
  },
  vote: () => tone(440, 0.08, 'sine', 0.05),
  kill: () => {
    tone(120, 0.22, 'sawtooth', 0.08);
    tone(70, 0.34, 'sawtooth', 0.06, 0.05);
  },
  sabotage: () => {
    tone(180, 0.2, 'square', 0.06);
    tone(140, 0.3, 'square', 0.05, 0.18);
  },
  fixed: () => {
    tone(523, 0.1, 'sine', 0.05);
    tone(784, 0.18, 'sine', 0.05, 0.09);
  },
  eject: () => {
    tone(280, 0.15, 'sine', 0.05);
    tone(180, 0.3, 'sine', 0.04, 0.15);
  },
  win: () => {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.06, i * 0.11));
  },
  lose: () => {
    [392, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 'triangle', 0.055, i * 0.13));
  },
};
