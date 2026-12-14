// The light grid shared by the TV (which works it out) and the phones (which draw it).
// No 3D code here, so phones don't have to download the 3D engine.
import { W, H, CHILD_R } from './board.js';

// The board is split into small cells; a cell is lit if a ray from the lantern reaches it
// (at a child's height) without hitting a tree, rock or stump. Phones draw this same grid.
export const CELL = 7.5;
export const GW = Math.ceil(W / CELL);
export const GH = Math.ceil(H / CELL);
export const cellLit = (grid, x, y) => {
  const i = Math.floor(x / CELL), j = Math.floor(y / CELL);
  if (i < 0 || j < 0 || i >= GW || j >= GH) return false;
  return grid[j * GW + i] === 1;
};
// "If any part of a child is touched by the light": its middle and four edges.
const PARTS = [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]];
export const childLit = (grid, x, y) => PARTS.some(([a, b]) => cellLit(grid, x + a * CHILD_R, y + b * CHILD_R));

// Grid <-> short text, for sending to phones.
export function packGrid(grid) {
  const bytes = new Uint8Array(Math.ceil(grid.length / 8));
  grid.forEach((v, k) => v && (bytes[k >> 3] |= 1 << (k & 7)));
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
}
export function unpackGrid(text) {
  const s = atob(text);
  const grid = new Uint8Array(GW * GH);
  for (let k = 0; k < grid.length; k++) grid[k] = (s.charCodeAt(k >> 3) >> (k & 7)) & 1;
  return grid;
}

