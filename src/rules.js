// The game rules, kept apart from the screen so they can be tested on their own.
// The TV owns the one true game; phones only send requests.
//
// Phases:
//   lobby — waiting for phones
//   hide  — the children's team places the children in the dark (nobody can freeze yet)
//   seek  — the Seeker may pick a direction (on a moss or start stone), then rolls; the lantern walks
//   move  — the children's team moves through the shadows, then taps "Done"
//   over  — someone won
import { stones, hides, startSpots, COLORS, START_STONES, CHILD_R, strayRays, lightFor, LIGHT_LEVELS } from './board.js';
import { lightGrid } from './world.js';
import { childLit, cellLit } from './grid.js';

export const MIN_CHILDREN = 3;
export const MAX_CHILDREN = 6;
const WAKE_DIST = 36; // a free child this close to a frozen one wakes it
const GATHER_PAD = 18; // "under the same hiding place": within its radius plus this

export function createGame(blockers) {
  const g = {
    phase: 'lobby',
    count: 4,
    lightLevel: LIGHT_LEVELS.start, // lobby brightness slider
    picks: {}, // phone device -> the child (index) it picked during setup
    owners: [], // per child: { dev, spare } — the phone that controls it (spare = handed out, not picked)
    kids: [],
    at: START_STONES[0], // the lantern's stone
    prev: null, // the stone it came from (which way it's heading)
    pick: null, // the way the Seeker chose before rolling
    fork: null, // stones to choose between mid-move
    roll: null, // { value, left, bonus }
    walking: false,
    winner: null,
    message: 'Waiting for players…',
    grid: null,
    turn: 0,
  };
  const relight = () => {
    const s = stones[g.at];
    g.grid = lightGrid(blockers, s.x, s.y, strayRays(g.at), lightFor(g.lightLevel));
  };
  relight();

  const api = {
    g,
    // Ways the lantern could go next if it keeps heading forward.
    forward() {
      const o = stones[g.at].nb.filter((n) => n !== g.prev);
      return o.length ? o : [g.prev]; // dead end: turn around
    },
    // Ways the Seeker may pick before rolling (only on a moss or start stone).
    choices() {
      if (g.phase !== 'seek') return null;
      if (g.fork) return g.fork;
      if (g.walking) return null;
      const s = stones[g.at];
      return s.t === 'moss' || s.t === 'start' ? s.nb : null;
    },
    // A children's phone picks its child (in the lobby or while hiding; locked after that).
    pick(dev, i, devs = []) {
      if ((g.phase !== 'lobby' && g.phase !== 'hide' && g.phase !== 'over') || !dev) return false;
      if (!Number.isInteger(i) || i < 0 || i >= MAX_CHILDREN) return false;
      if (Object.entries(g.picks).some(([d, k]) => k === i && d !== dev)) return false; // taken
      g.picks[dev] = i;
      if (g.phase === 'hide') api.assign(devs);
      return true;
    },
    // Work out who controls each child: its picker, or else (more children than phones) a spare
    // handed to the phone with the fewest children. devs = the children's phones connected now.
    assign(devs = []) {
      g.owners = g.kids.map((_, i) => {
        const d = Object.keys(g.picks).find((k) => g.picks[k] === i);
        return d ? { dev: d, spare: false } : null;
      });
      const live = [...new Set(devs.filter(Boolean))];
      if (!live.length) return;
      g.owners.forEach((o, i) => {
        if (o) return;
        const load = (d) => g.owners.filter((x) => x?.dev === d).length;
        const dev = [...live].sort((a, b) => load(a) - load(b))[0];
        g.owners[i] = { dev, spare: true };
      });
    },
    // Can this phone move this child? (A child nobody controls can be moved by any children's phone.)
    controls: (dev, i) => !g.owners[i] || g.owners[i].dev === dev,
    newGame(count = g.count, devs = []) {
      g.count = Math.max(MIN_CHILDREN, Math.min(MAX_CHILDREN, count | 0));
      g.at = START_STONES[Math.floor(Math.random() * START_STONES.length)];
      g.prev = null;
      g.pick = g.fork = g.roll = g.winner = null;
      g.walking = false;
      g.turn = 0;
      relight();
      // start each child at a hiding place, then nudge it into the dark if it isn't already
      g.kids = startSpots(g.count, stones[g.at]).map(([x, y], i) => ({ c: COLORS[i], x, y, frozen: false }));
      g.kids.forEach((k, i) => {
        if (!childLit(g.grid, k.x, k.y)) return;
        for (const h of [hides[i], ...hides])
          for (let d = 8; d <= 48; d += 8)
            for (let a = 0; a < 24; a++) {
              const ang = (a / 24) * Math.PI * 2;
              const x = h.x + Math.cos(ang) * (h.r + d), y = h.y + Math.sin(ang) * (h.r + d);
              if (!childLit(g.grid, x, y) && !g.kids.some((o) => o !== k && Math.hypot(o.x - x, o.y - y) < 20)) return Object.assign(k, { x, y });
            }
      });
      for (const d in g.picks) if (g.picks[d] >= g.count) delete g.picks[d];
      g.phase = 'hide';
      api.assign(devs);
      g.message = 'Children: hide in the shadows, then tap “We’re hidden.”';
    },
    // Brightness slider (only between games).
    setLight(level) {
      if (g.phase !== 'lobby' && g.phase !== 'over') return false;
      g.lightLevel = lightFor(level).level;
      relight();
      return true;
    },
    // Set the lantern's direction before rolling.
    choose(id) {
      const opts = api.choices();
      if (!opts || !opts.includes(id)) return false;
      if (g.fork) {
        g.fork = null;
        api._go(id);
      } else g.pick = g.pick === id ? null : id;
      return true;
    },
    doneHiding() {
      if (g.phase === 'hide') {
        g.phase = 'seek';
        g.turn = 1;
        g.message = 'Seeker: roll the die.';
      } else if (g.phase === 'move') {
        g.phase = 'seek';
        g.turn++;
        g.message = 'Seeker: roll the die.';
      } else return false;
      return true;
    },
    // Start a roll. The TV then calls step() on a timer until it returns 'done'.
    roll(value = 1 + Math.floor(Math.random() * 6)) {
      if (g.phase !== 'seek' || g.walking) return false;
      g.roll = { value, left: value, bonus: g.roll?.bonusFrom === g.turn ? 'used' : null };
      g.walking = true;
      g.message = `Rolled ${value}.`;
      return true;
    },
    _go(id) {
      g.prev = g.at;
      g.at = id;
      relight();
      g.roll.left--;
      const caught = api.freezeLit();
      if (caught) g.message = `${caught} caught in the light!`;
    },
    // One stone forward. Returns 'moved', 'fork' (waiting for the Seeker), 'again' (rolled a 1) or 'done'.
    step() {
      if (!g.walking) return 'done';
      if (g.fork) return 'fork';
      if (g.roll.left > 0) {
        let opts = g.pick != null ? [g.pick] : api.forward();
        g.pick = null;
        if (opts.length > 1) {
          g.fork = opts;
          g.message = 'A fork in the path. Seeker, pick the way.';
          return 'fork';
        }
        api._go(opts[0]);
        if (api.checkWin()) return 'done';
        if (g.roll.left > 0) return 'moved';
      }
      // move finished
      if (g.roll.value === 1 && g.roll.bonus !== 'used') {
        g.roll.bonusFrom = g.turn;
        g.walking = false;
        g.message = 'Rolled a 1, so the lantern rolls again.';
        return 'again';
      }
      g.walking = false;
      g.roll = null;
      if (api.checkWin()) return 'done';
      g.phase = 'move';
      g.message = 'Children: move through the shadows, then tap “Done.”';
      return 'done';
    },
    freezeLit() {
      let n = 0;
      for (const k of g.kids)
        if (!k.frozen && childLit(g.grid, k.x, k.y)) {
          k.frozen = true;
          n++;
        }
      return n;
    },
    // A child is dragged along a path of board points. During hide, a path into the light
    // stops at the last dark spot. During move, touching the light freezes the child there.
    moveKid(i, path) {
      const k = g.kids[i];
      if (!k || k.frozen || !Array.isArray(path) || !path.length) return null;
      if (g.phase !== 'hide' && g.phase !== 'move') return null;
      const pts = [[k.x, k.y], ...path.filter((p) => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1])).slice(0, 1500)];
      let result = 'moved';
      outer: for (let s = 1; s < pts.length; s++) {
        const [ax, ay] = pts[s - 1], [bx, by] = pts[s];
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
        for (let t = 1; t <= n; t++) {
          const x = Math.max(8, Math.min(892, ax + ((bx - ax) * t) / n)), y = Math.max(8, Math.min(592, ay + ((by - ay) * t) / n));
          if (childLit(g.grid, x, y)) {
            if (g.phase === 'hide') {
              result = 'blocked';
              break outer;
            }
            Object.assign(k, { x, y, frozen: true });
            result = 'frozen';
            break outer;
          }
          k.x = x;
          k.y = y;
        }
      }
      if (result === 'moved') {
        const sleeper = g.kids.find((o) => o.frozen && Math.hypot(o.x - k.x, o.y - k.y) < WAKE_DIST && !childLit(g.grid, o.x, o.y));
        if (sleeper && g.phase === 'move') {
          sleeper.frozen = false;
          result = 'woke';
        }
      }
      g.message =
        result === 'frozen' ? `The ${k.c} child stepped into the light!` :
        result === 'woke' ? 'A frozen child woke up!' :
        result === 'blocked' ? 'Stay in the dark while hiding.' : g.message;
      api.checkWin();
      return result;
    },
    checkWin() {
      const k = g.kids;
      if (!k.length || g.phase === 'over') return g.phase === 'over';
      if (k.every((c) => c.frozen)) {
        g.phase = 'over';
        g.walking = false;
        g.fork = null;
        g.winner = 'seeker';
        g.message = 'The lantern found every child. The Seeker wins!';
        return true;
      }
      if (g.phase === 'move' && k.every((c) => !c.frozen) && hides.some((h) => k.every((c) => Math.hypot(c.x - h.x, c.y - h.y) < h.r + GATHER_PAD))) {
        g.phase = 'over';
        g.winner = 'children';
        g.message = 'All the children met under one hiding place. The children win!';
        return true;
      }
      return false;
    },
    lit: (x, y) => cellLit(g.grid, x, y),
  };
  return api;
}

export { CHILD_R };
