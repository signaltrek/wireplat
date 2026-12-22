import type { Line } from './data.ts';
import type { Z } from './nec-output.ts';
import { C, FT, db } from './units.ts';
export type LineResult = { zIn: Z; lossDb: number; matchedLossDb: number; swrLoad: number; /** Highest RMS voltage anywhere on the line, with 1 W going into it. */ volts1W: number };
export const matchedLoss = (l: Line, f: number, feet: number) => ((l.k1 * Math.sqrt(f) + l.k2 * f) * feet) / 100;
export function swr(z: Z, z0 = 50): number {
  const g = Math.hypot(z.r - z0, z.x) / Math.hypot(z.r + z0, z.x);
  return g >= 1 ? Infinity : (1 + g) / (1 - g);
}
type Cx = { r: number; x: number };
const add = (a: Cx, b: Cx): Cx => ({ r: a.r + b.r, x: a.x + b.x }), mul = (a: Cx, b: Cx): Cx => ({ r: a.r * b.r - a.x * b.x, x: a.r * b.x + a.x * b.r });
const div = (a: Cx, b: Cx): Cx => { const d = b.r * b.r + b.x * b.x; return { r: (a.r * b.r + a.x * b.x) / d, x: (a.x * b.r - a.r * b.x) / d }; };
const root = (a: Cx): Cx => { const m = Math.hypot(a.r, a.x), r = Math.sqrt((m + a.r) / 2); return { r, x: Math.sign(a.x || 1) * Math.sqrt((m - a.r) / 2) }; };
/** Exact lossy-line solution for a mismatched load. Loss is power in over power delivered.
 *  Loss in the metal follows the current (k1) and loss in the insulation follows the voltage (k2), so where the
 *  standing wave falls matters. Assuming a purely resistive line impedance shares the two equally, and can be
 *  several dB wrong on a short line at very high SWR. */
export function feedline(load: Z, l: Line, f: number, feet: number): LineResult {
  if (load.r <= 0) throw new RangeError('Load resistance must be positive');
  const np = Math.LN10 / 20 / (100 * FT), w = 2 * Math.PI * f * 1e6, v = C * 1e6 * l.vf, m = feet * FT;
  const series = { r: 2 * l.k1 * Math.sqrt(f) * np * l.z0, x: (w * l.z0) / v }, shunt = { r: (2 * l.k2 * f * np) / l.z0, x: w / (l.z0 * v) };
  const g = root(mul(series, shunt)), zc = root(div(series, shunt)), a = g.r * m, b = g.x * m;
  const ch = { r: Math.cosh(a) * Math.cos(b), x: Math.sinh(a) * Math.sin(b) }, sh = { r: Math.sinh(a) * Math.cos(b), x: Math.cosh(a) * Math.sin(b) };
  const volts = add(mul(load, ch), mul(zc, sh)), amps = add(ch, div(mul(load, sh), zc)), zIn = div(volts, amps); // load current = 1 A
  // Walk the line for its highest voltage. Steps are under 1/100 of a wavelength, so a peak is missed by less than 0.1%.
  let peak = 0; const steps = Math.max(8, Math.ceil(b / 0.06)), watts = volts.r * amps.r + volts.x * amps.x;
  for (let n = 0; n <= steps; n++) { const p = (a * n) / steps, q = (b * n) / steps, c = { r: Math.cosh(p) * Math.cos(q), x: Math.sinh(p) * Math.sin(q) }, s = { r: Math.sinh(p) * Math.cos(q), x: Math.cosh(p) * Math.sin(q) }, u = add(mul(load, c), mul(zc, s)); peak = Math.max(peak, Math.hypot(u.r, u.x)); }
  return { zIn, volts1W: peak / Math.sqrt(watts), lossDb: db((volts.r * amps.r + volts.x * amps.x) / load.r), matchedLossDb: matchedLoss(l, f, feet), swrLoad: swr(load, l.z0) };
}
