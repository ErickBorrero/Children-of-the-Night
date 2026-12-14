// Small synthesized sounds (no audio files needed). Browsers only allow sound after
// someone clicks or taps the page once; the TV's "Start game" button takes care of that.
let ctx = null;
const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());

export function unlockSound() {
  try {
    ac().resume();
  } catch {
    /* no audio */
  }
}

function tone(freq, start, dur, type = 'sine', vol = 0.15) {
  const c = ac();
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime + start);
  g.gain.setValueAtTime(0, c.currentTime + start);
  g.gain.linearRampToValueAtTime(vol, c.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.05);
}

const SOUNDS = {
  step: () => tone(220, 0, 0.08, 'triangle', 0.06),
  roll: () => [0, 0.05, 0.1, 0.15].forEach((t, i) => tone(300 + i * 60, t, 0.05, 'square', 0.04)),
  freeze: () => [1568, 2093, 2637].forEach((f, i) => tone(f, i * 0.07, 0.6, 'sine', 0.08)),
  wake: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.3, 'triangle', 0.1)),
  fork: () => tone(660, 0, 0.15, 'sine', 0.08),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.5, 'triangle', 0.12)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.2, 0.6, 'sine', 0.12)),
};

export function play(name) {
  try {
    if (ctx?.state === 'running') SOUNDS[name]?.();
  } catch {
    /* no audio */
  }
}
