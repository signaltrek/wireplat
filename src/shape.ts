/** Plain polygons for lots, houses, sheds and no-wire areas. Feet, x east and y north. */
export type Corner = [number, number];
/** A box whose corners may be moved. shape is measured from x, y and always fills w by d; without it, a rectangle. */
export type Shaped = { x: number; y: number; w: number; d: number; shape?: Corner[] };
export const outline = (b: Shaped): Corner[] => (b.shape ? b.shape.map(([x, y]) => [b.x + x, b.y + y]) : [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.d], [b.x, b.y + b.d]]);
/** Is the point inside? shape as stored, x and y measured from the same corner. */
export function inPoly(s: Corner[], x: number, y: number) {
  let on = false; for (let a = 0, b = s.length - 1; a < s.length; b = a++) if (s[a][1] > y !== s[b][1] > y && x < ((s[b][0] - s[a][0]) * (y - s[a][1])) / (s[b][1] - s[a][1]) + s[a][0]) on = !on; return on;
}
/** Shortest distance from a point to the outline, on either side of it. */
export function edgeDist(s: Corner[], x: number, y: number) {
  let best = Infinity; for (let a = 0, b = s.length - 1; a < s.length; b = a++) { const dx = s[b][0] - s[a][0], dy = s[b][1] - s[a][1], t = Math.min(1, Math.max(0, ((x - s[a][0]) * dx + (y - s[a][1]) * dy) / (dx * dx + dy * dy || 1))), ex = x - s[a][0] - t * dx, ey = y - s[a][1] - t * dy, q = ex * ex + ey * ey; if (q < best) best = q; } return Math.sqrt(best);
}
export const area = (s: Corner[]) => Math.abs(s.reduce((t, [x, y], k) => { const [a, b] = s[(k + 1) % s.length]; return t + x * b - a * y; }, 0)) / 2;
/** Do any two sides cross or fold back on each other? */
export function tangled(s: Corner[]) {
  const side = (a: Corner, b: Corner, c: Corner) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])), n = s.length; if (n < 3 || area(s) < 1) return true;
  for (let a = 0; a < n; a++) for (let b = a + 2; b < n; b++) { if (a === 0 && b === n - 1) continue; const [p, q, r, t] = [s[a], s[(a + 1) % n], s[b], s[(b + 1) % n]]; if (side(p, q, r) !== side(p, q, t) && side(r, t, p) !== side(r, t, q)) return true; }
  return false;
}
/** Makes shape start at 0, 0 again and w, d match it, after corners have been moved. */
export function settle<T extends Shaped>(b: T): T {
  if (!b.shape) return b; const xs = b.shape.map(c => c[0]), ys = b.shape.map(c => c[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
  b.shape = b.shape.map(([x, y]) => [x - x0, y - y0]); b.x += x0; b.y += y0; b.w = Math.max(...xs) - x0; b.d = Math.max(...ys) - y0; return b;
}
/** Resize without losing the shape. */
export function resize(b: { w: number; d: number; shape?: Corner[] }, w: number, d: number) { if (b.shape && b.w > 0 && b.d > 0) b.shape = b.shape.map(([x, y]) => [(x * w) / b.w, (y * d) / b.d]); b.w = w; b.d = d; }
/** Parts of the line p + t*u that lie inside, as pairs of points. For grids and hatching. */
export function slices(s: Corner[], p: Corner, u: Corner): [Corner, Corner][] {
  const t: number[] = []; for (let a = 0, b = s.length - 1; a < s.length; b = a++) { const f = (c: Corner) => (c[0] - p[0]) * u[1] - (c[1] - p[1]) * u[0], fa = f(s[a]), fb = f(s[b]); if (fa > 0 === fb > 0) continue; const g = fa / (fa - fb), x = s[a][0] + g * (s[b][0] - s[a][0]), y = s[a][1] + g * (s[b][1] - s[a][1]); t.push((x - p[0]) * u[0] + (y - p[1]) * u[1]); }
  t.sort((a, b) => a - b); const at = (q: number): Corner => [p[0] + q * u[0], p[1] + q * u[1]], out: [Corner, Corner][] = []; for (let k = 0; k + 1 < t.length; k += 2) out.push([at(t[k]), at(t[k + 1])]); return out;
}
/** A roomy spot inside for a label. */
export function heart(s: Corner[]): Corner {
  const xs = s.map(c => c[0]), ys = s.map(c => c[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, d = Math.max(...ys) - y0; let best: Corner = [x0 + w / 2, y0 + d / 2], room = -1;
  for (let a = 1; a < 12; a++) for (let b = 1; b < 12; b++) { const x = x0 + (w * a) / 12, y = y0 + (d * b) / 12; if (!inPoly(s, x, y)) continue; const q = edgeDist(s, x, y) - 0.02 * Math.hypot(x - x0 - w / 2, y - y0 - d / 2); if (q > room + 1e-6) { room = q; best = [x, y]; } } return best;
}
