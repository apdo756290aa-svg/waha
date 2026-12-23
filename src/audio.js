let ctx = null;
let enabled = true;

export function initAudio() {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) { ctx = null; }
}

export function setAudio(on) { enabled = on; }
export function audioOn() { return enabled; }

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
  if (!ctx || !enabled) return;
  const t0 = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

export const sfx = {
  coin() { tone(1180, 0.09, 'triangle', 0.09); setTimeout(() => tone(1560, 0.1, 'triangle', 0.07), 55); },
  chest() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.1), i * 70));
  },
  jump() { tone(320, 0.16, 'sine', 0.06, 560); },
  land() { tone(150, 0.1, 'sine', 0.05, 90); },
  join() { tone(660, 0.12, 'sine', 0.07); setTimeout(() => tone(880, 0.14, 'sine', 0.06), 90); },
  tap() { tone(520, 0.06, 'square', 0.04); },
};
