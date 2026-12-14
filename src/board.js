// The forest map. Board units: 900 x 600 (top-down, y grows downward).
// The 3D world uses 1 world unit = 50 board units, centred on the board.
// Everything here is plain data so the TV, the phones and the tests agree on the map.

export const W = 900;
export const H = 600;
export const SC = 1 / 50;
export const wx = (x) => (x - W / 2) * SC;
export const wz = (y) => (y - H / 2) * SC;
const GAP = 31; // distance between stones

// Junctions and the trails between them. S1–S4 are the red start stones at the board's edges.
const J = {
  A: [150, 120], B: [450, 85], C: [765, 125], D: [105, 320], E: [330, 300], F: [590, 290], G: [800, 330],
  H: [165, 525], I: [450, 510], K: [745, 505], S1: [16, 335], S2: [885, 345], S3: [450, 590], S4: [470, 10],
};
// [from, to, bend] — bend curves the trail a little so it doesn't look ruled.
const EDGES = [
  ['A', 'B', -22], ['B', 'C', 18], ['B', 'E', 14], ['A', 'D', -16], ['A', 'E', 18], ['D', 'E', -14], ['E', 'F', 16],
  ['C', 'G', -18], ['F', 'G', -14], ['D', 'H', 14], ['E', 'I', -18], ['F', 'I', 16], ['G', 'K', -16], ['H', 'I', -14],
  ['I', 'K', 18], ['S1', 'D', 0], ['G', 'S2', 0], ['I', 'S3', 0], ['S4', 'B', 0],
];

// Hiding places. tall = height in world units (the lantern sits lower than the trees,
// so trees throw shadows across the whole board; rocks and stumps throw short ones).
export const HIDE_TYPES = {
  oak: { tall: 1.9 },
  pine: { tall: 2.5 },
  'pine-small': { tall: 1.4 },
  boulder: { tall: 0.55 },
  stump: { tall: 0.34 },
  mushrooms: { tall: 0.3 },
};
const HIDE_SPOTS = [
  [305, 168, 'oak', 40], [200, 245, 'stump', 24], [470, 212, 'boulder', 28], [630, 200, 'oak', 42], [270, 415, 'pine', 36],
  [458, 368, 'boulder', 26], [625, 405, 'pine-small', 26], [712, 425, 'mushrooms', 20], [45, 190, 'pine-small', 24], [860, 55, 'pine', 30],
];

export const stones = []; // { id, x, y, t: 'stone'|'moss'|'start', nb: [ids] }
export const trails = []; // [[x,y], [cx,cy], [x,y]] quadratic curves, for drawing the dirt path
const jid = {};
for (const k in J) {
  jid[k] = stones.length;
  stones.push({ id: stones.length, x: J[k][0], y: J[k][1], t: k[0] === 'S' ? 'start' : 'stone', nb: [] });
}
for (const [a, b, off] of EDGES) {
  const p = J[a], q = J[b];
  const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy);
  const c = [(p[0] + q[0]) / 2 - (dy / len) * off * 1.2, (p[1] + q[1]) / 2 + (dx / len) * off * 1.2];
  trails.push([p, c, q]);
  const pt = (t) => [(1 - t) ** 2 * p[0] + 2 * (1 - t) * t * c[0] + t * t * q[0], (1 - t) ** 2 * p[1] + 2 * (1 - t) * t * c[1] + t * t * q[1]];
  let arc = 0, prev = pt(0);
  const samp = [[0, 0]];
  for (let i = 1; i <= 200; i++) {
    const s = pt(i / 200);
    arc += Math.hypot(s[0] - prev[0], s[1] - prev[1]);
    samp.push([i / 200, arc]);
    prev = s;
  }
  const n = Math.max(1, Math.round(arc / GAP));
  let last = jid[a];
  for (let i = 1; i < n; i++) {
    const t = samp.find((s) => s[1] >= (arc * i) / n)[0];
    const [x, y] = pt(t);
    const id = stones.length;
    stones.push({ id, x, y, t: 'stone', nb: [last] });
    stones[last].nb.push(id);
    last = id;
  }
  stones[last].nb.push(jid[b]);
  stones[jid[b]].nb.push(last);
}
// Crossroads (3+ ways) are mossy: the lantern may change direction there.
for (const s of stones) if (s.nb.length >= 3) s.t = 'moss';
export const START_STONES = ['S1', 'S2', 'S3', 'S4'].map((k) => jid[k]);

// Nudge each hiding place into the open space between trails, and shrink it if it's tight.
export const hides = [];
{
  const clear = (x, y) =>
    Math.min(...stones.map((s) => Math.hypot(s.x - x, s.y - y)), ...hides.map((o) => Math.hypot(o.x - x, o.y - y) - o.r + 10));
  HIDE_SPOTS.forEach(([x0, y0, t, r0], i) => {
    let best = [x0, y0, clear(x0, y0)];
    for (let dx = -70; dx <= 70; dx += 7)
      for (let dy = -70; dy <= 70; dy += 7) {
        const x = x0 + dx, y = y0 + dy;
        if (x < 30 || x > W - 30 || y < 30 || y > H - 30) continue;
        const d = clear(x, y);
        if (d > best[2] + 4) best = [x, y, d];
      }
    hides.push({ id: i, x: best[0], y: best[1], t, r: Math.max(16, Math.min(r0, best[2] - 24)), tall: HIDE_TYPES[t].tall });
  });
}

// Where each child starts: tucked against a different hiding place, on the side away from
// the first start stone (the phones can move them anywhere dark before the game begins).
export function startSpots(n, from = stones[START_STONES[0]]) {
  return hides.slice(0, n).map((h) => {
    const a = Math.atan2(h.y - from.y, h.x - from.x);
    return [h.x + Math.cos(a) * (h.r + 12), h.y + Math.sin(a) * (h.r + 12)];
  });
}

export const COLORS = ['moss', 'ember', 'plum', 'river', 'amber', 'rose'];
export const COLOR_HEX = { moss: 0x3f8f5a, ember: 0xd0573a, plum: 0x7a4fa3, river: 0x2f7fb5, amber: 0xd89a2b, rose: 0xc9577f };
export const LANTERN_HEIGHT = 0.8; // world units above the board
export const CHILD_R = 11; // a child's footprint radius, board units

// How far the lantern reaches (board units). Most light stays in a small pool around it,
// but one or two thin stray rays leak much farther and can cut across a trail.
// The TV's lobby has a brightness slider (levels 1–10); level 4 is the default.
export const LIGHT_LEVELS = { min: 1, max: 10, start: 4 };
export function lightFor(level) {
  const l = Math.max(LIGHT_LEVELS.min, Math.min(LIGHT_LEVELS.max, Math.round(level) || LIGHT_LEVELS.start));
  const radius = 30 + 20 * l; // level 1: 50 (tiny) … level 4: 110 … level 10: 230 (very bright)
  return { level: l, radius, rayLength: radius * 3, rayHalfDeg: 4 };
}
export const LIGHT = lightFor(LIGHT_LEVELS.start);
// The stray rays' directions (radians, board x/y) for the lantern on a given stone.
// They change from stone to stone but are always the same for the same stone.
export function strayRays(stoneId) {
  let h = (Math.imul(stoneId + 1, 2654435761) >>> 0) || 1;
  const rnd = () => {
    h ^= h << 13; h >>>= 0;
    h ^= h >>> 17;
    h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  };
  rnd();
  const n = rnd() < 0.5 ? 1 : 2;
  return Array.from({ length: n }, () => rnd() * Math.PI * 2);
}

// Number the ways out of a stone clockwise from "up" (the far side of the board on the TV),
// so the TV's numbers and the Seeker's phone arrows always match.
export function ways(fromId, ids) {
  const f = stones[fromId];
  return ids
    .map((id) => {
      const s = stones[id];
      const deg = ((Math.atan2(s.x - f.x, -(s.y - f.y)) * 180) / Math.PI + 360) % 360;
      return { id, deg };
    })
    .sort((a, b) => a.deg - b.deg)
    .map((w, i) => ({ ...w, n: i + 1 }));
}
