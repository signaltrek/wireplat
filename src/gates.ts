import { type Model, segLen, minHeight } from './model.ts';
import type { Ground } from './data.ts';
import type { NecResult, Z } from './nec-output.ts';
import { wavelength, undb, db } from './units.ts';
export const LIMITS = {
  averageGain: [0.95, 1.05] as const, // lossless free-space copy
  gainDb: 0.1, impedance: 0.05, lossDb: 0.1, // change when segment count doubles
  floorWl: 0.03,                      // lowest wire over land, wavelengths
  floorSeaWl: 0.03,                   // same over seawater
  segMaxWl: 0.1, segMinWl: 1e-3, segToRadius: 8,
};
export type Check = { id: string; ok: boolean; detail: string };
/** Checks that need no simulation. A model that fails is never sent to the solver. */
export function geometryChecks(m: Model, f: number, ground: Ground | 'perfect' | null): Check[] {
  const wl = wavelength(f), s = m.wires.map(segLen), out: Check[] = [];
  const max = Math.max(...s) / wl, min = Math.min(...s) / wl, ratio = Math.min(...m.wires.map(w => segLen(w) / w.radius));
  out.push({ id: 'segment-length', ok: max <= LIMITS.segMaxWl && min >= LIMITS.segMinWl, detail: `segments ${min.toFixed(4)} to ${max.toFixed(4)} wavelengths` });
  out.push({ id: 'thin-wire', ok: ratio >= LIMITS.segToRadius, detail: `segment length is ${ratio.toFixed(0)} times the wire radius` });
  if (ground && ground !== 'perfect') {
    const h = minHeight(m) / wl, floor = ground.sea ? LIMITS.floorSeaWl : LIMITS.floorWl;
    out.push({ id: 'height-floor', ok: h >= floor, detail: `lowest wire at ${h.toFixed(3)} wavelengths, limit ${floor}` });
  }
  return out;
}
const dz = (a: Z, b: Z) => Math.hypot(a.r - b.r, a.x - b.x) / Math.hypot(b.r, b.x);
export const peak = (r: NecResult) => Math.max(...r.pattern.map(p => p.gain));
/** Near a full-wave feedpoint, impedance moves a lot with tiny changes in the feed region,
 *  in the model and in the real antenna. What must stay put is the loss of the user's own
 *  feedline, so a large impedance change passes as "sensitive" when that loss is steady. */
export function convergence(coarser: NecResult, finer: NecResult, loss?: (z: Z) => number): Check & { sensitive: boolean } {
  const zc = coarser.points[0].z, zf = finer.points[0].z, z = dz(zc, zf), g = Math.abs(peak(coarser) - peak(finer));
  const dl = loss ? Math.abs(loss(zc) - loss(zf)) : Infinity, zOk = z <= LIMITS.impedance, sensitive = !zOk && dl <= LIMITS.lossDb;
  return { id: 'convergence', ok: g <= LIMITS.gainDb && (zOk || sensitive), sensitive,
    detail: `impedance ${(z * 100).toFixed(1)}%, gain ${g.toFixed(2)} dB${loss ? `, feedline loss ${dl.toFixed(2)} dB` : ''}` };
}
export function averageGain(r: NecResult): Check {
  const a = r.averageGain, [lo, hi] = LIMITS.averageGain;
  return { id: 'average-gain', ok: a !== null && a >= lo && a <= hi, detail: a === null ? 'missing' : a.toFixed(3) };
}
/** DX measures over 5 to 25 degrees elevation: mean of linear gain over azimuth, and the best direction. */
export function lowAngle(r: NecResult, lo = 5, hi = 25) {
  const p = r.pattern.filter(q => q.elevation >= lo && q.elevation <= hi && q.phi < 360);
  if (!p.length) throw new RangeError('Pattern has no points in the low-angle window');
  return { average: db(p.reduce((s, q) => s + undb(q.gain), 0) / p.length), best: Math.max(...p.map(q => q.gain)) };
}
