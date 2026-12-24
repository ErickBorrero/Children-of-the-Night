// Sound engine. Every sound is synthesized with the Web Audio API, so no audio files are
// required. A file path in game/config.json -> "sounds" overrides a sound (see public/sounds/README.txt).
import config from '../game/config.json';

let ctx = null;
let muted = false;
try {
  muted = localStorage.getItem('cotn-muted') === '1';
} catch {
  /* private mode */
}
const tracks = {}; // looping music, by slot: 'menu' between games, 'ambience' while a game is being played
let current = null; // the slot whose music belongs on now (null until the TV first says)
const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
const fileFor = (name) => config.sounds?.[name] || null;

// Browsers only allow sound after a click or tap; the TV's Start button calls this.
export function unlockSound() {
  try {
    ac().resume();
  } catch {
    /* no audio */
  }
  for (const name of Object.keys(synth)) if (fileFor(name)) effect(fileFor(name));
  startMusic();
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

const synth = {
  start: () => [392, 523, 659].forEach((f, i) => tone(f, i * 0.12, 0.5, 'triangle', 0.08)),
  hidden: () => [659, 523].forEach((f, i) => tone(f, i * 0.15, 0.4, 'sine', 0.08)),
  step: () => tone(220, 0, 0.08, 'triangle', 0.06),
  roll: () => [0, 0.05, 0.1, 0.15].forEach((t, i) => tone(300 + i * 60, t, 0.05, 'square', 0.04)),
  freeze: () => [1568, 2093, 2637].forEach((f, i) => tone(f, i * 0.07, 0.6, 'sine', 0.08)),
  wake: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.3, 'triangle', 0.1)),
  fork: () => tone(660, 0, 0.15, 'sine', 0.08),
  childrenWin: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.5, 'triangle', 0.12)),
  seekerWin: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.2, 0.6, 'sine', 0.12)),
};

export function play(name) {
  if (muted) return;
  const url = fileFor(name);
  const fallback = () => {
    try {
      if (ctx?.state === 'running') synth[name]?.();
    } catch {
      /* no audio */
    }
  };
  if (!url) return fallback();
  const audio = effect(url);
  if (!url.includes('#t=')) audio.currentTime = 0;
  audio.play().catch(fallback);
}

// Whole-file effects are kept loaded so they play on time; '#t=' parts need a fresh player to stop at their end.
const effects = {};
function effect(url) {
  if (url.includes('#t=')) return new Audio(url);
  return (effects[url] ??= Object.assign(new Audio(url), { preload: 'auto' }));
}

function startMusic() {
  const url = current && fileFor(current);
  if (!url || muted) return;
  const t = (tracks[current] ??= { audio: Object.assign(new Audio(url), { loop: true }), fading: null });
  clearInterval(t.fading);
  t.audio.volume = Math.min(1, Math.max(0, config.musicVolume?.[current] ?? 0.5));
  t.audio.play().catch(() => {}); // blocked until the first click or tap; unlockSound tries again
}

// Fades a track out in about 2 seconds, then stops it.
function fadeOut(name) {
  const t = tracks[name];
  if (!t) return;
  const step = t.audio.volume / 20;
  clearInterval(t.fading);
  t.fading = setInterval(() => {
    t.audio.volume = Math.max(0, t.audio.volume - step);
    if (t.audio.volume > 0.001) return;
    clearInterval(t.fading);
    t.audio.pause();
  }, 100);
}

// The TV says when a game is on: 'ambience' plays until someone wins, and 'menu' plays the rest of the time.
export function setPlaying(on) {
  const next = on ? 'ambience' : 'menu';
  if (next === current) return;
  if (current) fadeOut(current);
  current = next;
  if (tracks[next]) tracks[next].audio.currentTime = 0;
  startMusic();
}

export const isMuted = () => muted;
export function setMuted(v) {
  muted = v;
  try {
    localStorage.setItem('cotn-muted', v ? '1' : '0');
  } catch {
    /* private mode */
  }
  if (muted) Object.values(tracks).forEach((t) => t.audio.pause());
  else startMusic();
}
