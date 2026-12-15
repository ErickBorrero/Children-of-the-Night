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
let ambience = null; // the music while a game is being played
let playing = false; // is a game on?
let fading = null;
const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
const fileFor = (name) => config.sounds?.[name] || null;

// Browsers only allow sound after a click or tap; the TV's Start button calls this.
export function unlockSound() {
  try {
    ac().resume();
  } catch {
    /* no audio */
  }
  if (playing) startAmbience();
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
  if (url) new Audio(url).play().catch(fallback);
  else fallback();
}

function startAmbience() {
  const url = fileFor('ambience');
  if (!url || muted) return;
  if (!ambience) {
    ambience = new Audio(url);
    ambience.loop = true;
  }
  clearInterval(fading);
  ambience.volume = Math.min(1, Math.max(0, config.musicVolume?.ambience ?? 0.5));
  ambience.play().catch(() => {});
}

// The TV says when a game is on: the music plays until someone wins, then fades out in about 2 seconds.
export function setPlaying(on) {
  if (on === playing) return;
  playing = on;
  if (on) {
    if (ambience) ambience.currentTime = 0;
    startAmbience();
  } else if (ambience) {
    const step = ambience.volume / 20;
    clearInterval(fading);
    fading = setInterval(() => {
      ambience.volume = Math.max(0, ambience.volume - step);
      if (ambience.volume > 0.001) return;
      clearInterval(fading);
      ambience.pause();
    }, 100);
  }
}

export const isMuted = () => muted;
export function setMuted(v) {
  muted = v;
  try {
    localStorage.setItem('cotn-muted', v ? '1' : '0');
  } catch {
    /* private mode */
  }
  if (muted) ambience?.pause();
  else if (playing) startAmbience();
}
