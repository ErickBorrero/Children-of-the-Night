// Finding a way through the dark: which hiding places a child can reach without touching
// any light, and the path to get there. Used by the "tap a tree" move on the children's phones.
import { hides } from './board.js';
import { GW, GH, CELL, childLit } from './grid.js';

const cellOf = (x, y) => [Math.min(GW - 1, Math.max(0, Math.floor(x / CELL))), Math.min(GH - 1, Math.max(0, Math.floor(y / CELL)))];
const centre = (i, j) => [(i + 0.5) * CELL, (j + 0.5) * CELL];
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // straight steps only, so a path never cuts a lit corner
const NEAR = 16; // how close to a hiding place counts as "under" it

// Returns Map(hideId -> [[x, y], ...]) for every hiding place this child can reach in the dark.
// others: the other children's positions, so two children don't land on the same spot.
export function reachableHides(grid, kid, others = []) {
  const dark = (i, j) => !childLit(grid, ...centre(i, j));
  const [si, sj] = cellOf(kid.x, kid.y);
  const from = new Int32Array(GW * GH).fill(-2);
  const queue = [sj * GW + si];
  from[queue[0]] = -1;
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q], i = k % GW, j = (k / GW) | 0;
    for (const [di, dj] of STEPS) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue;
      const nk = nj * GW + ni;
      if (from[nk] !== -2 || !dark(ni, nj)) continue;
      from[nk] = k;
      queue.push(nk);
    }
  }
  const result = new Map();
  for (const h of hides) {
    // the reachable spot nearest the hiding place's middle that nobody else is standing on
    let best = null, bd = Infinity;
    const [i0, j0] = cellOf(h.x - h.r - NEAR, h.y - h.r - NEAR), [i1, j1] = cellOf(h.x + h.r + NEAR, h.y + h.r + NEAR);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * GW + i;
        if (from[k] === -2) continue;
        const [x, y] = centre(i, j);
        const d = Math.hypot(x - h.x, y - h.y);
        if (d > h.r + NEAR || d >= bd) continue;
        if (others.some((o) => Math.hypot(o.x - x, o.y - y) < 16)) continue;
        bd = d;
        best = k;
      }
    if (best == null) continue;
    // walk back to the start, keeping only the corners of the path
    const cells = [];
    for (let k = best; k !== -1; k = from[k]) cells.push(k);
    cells.reverse();
    const pts = [];
    for (let n = 0; n < cells.length; n++) {
      const a = cells[n - 1], b = cells[n], c = cells[n + 1];
      const straight = a != null && c != null && b - a === c - b;
      if (!straight) pts.push(centre(b % GW, (b / GW) | 0));
    }
    if (pts.length && Math.hypot(pts[0][0] - kid.x, pts[0][1] - kid.y) < 1) pts.shift();
    result.set(h.id, pts.length ? pts : [[kid.x, kid.y]]);
  }
  return result;
}
