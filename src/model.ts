import { C, awgRadius } from './units.ts';
import type { Ground } from './data.ts';
export type Vec = [number, number, number];
/** One straight wire. Coordinates in metres: x east, y north, z up. */
export type Wire = { a: Vec; b: Vec; segs: number; radius: number; role: 'driven' | 'radial' };
export type Model = { name: string; wires: Wire[]; feed: { wire: number; seg: number } };
export type Pattern = { th0: number; dth: number; nth: number; ph0: number; dph: number; nph: number };
export const UPPER: Pattern = { th0: 0, dth: 5, nth: 18, ph0: 0, dph: 5, nph: 73 };
export const COPPER = 5.8e7;
export const segLen = (w: Wire) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1], w.b[2] - w.a[2]) / w.segs;
export const minHeight = (m: Model) => Math.min(...m.wires.flatMap(w => [w.a[2], w.b[2]]));
export const maxHeight = (m: Model) => Math.max(...m.wires.flatMap(w => [w.a[2], w.b[2]]));

/** Segments per wavelength. Both must be tried before a result is trusted (gates.ts). */
export const COARSE = 20, NORMAL = 40, FINE = 80;
const R14 = awgRadius(14);
const count = (len: number, f: number, perWl: number, min: number) => Math.max(min, Math.round((len / (C / f)) * perWl));
const dir = (azDeg: number): [number, number] => [Math.sin((azDeg * Math.PI) / 180), Math.cos((azDeg * Math.PI) / 180)];
type Common = { f: number; density?: number; radius?: number };

/** Legs get at least 0.4*density segments: long segments near the ground cost accuracy. */
/** Centre-fed legs falling from an apex. angle = angle between legs, 180 = flat.
 *  The one-segment feed is as long as the leg segments: a shorter one overstates gain. */
export function invertedV(p: Common & { length: number; apex: number; angle: number; azimuth?: number }): Model {
  const { f, length, apex, angle, azimuth = 0, density = NORMAL, radius = R14 } = p;
  const n = count(length / 2, f, density, Math.round(density * 0.4)), feed = length / (2 * n + 1), leg = (length - feed) / 2;
  const half = (angle * Math.PI) / 360, [ex, ey] = dir(azimuth);
  const at = (s: number, z: number): Vec => [ex * s, ey * s, z];
  const inner = feed / 2, outer = inner + leg * Math.sin(half), zEnd = apex - leg * Math.cos(half);
  return { name: angle === 180 ? 'dipole' : 'inverted-V', feed: { wire: 1, seg: 1 }, wires: [
    { a: at(-inner, apex), b: at(inner, apex), segs: 1, radius, role: 'driven' },
    { a: at(inner, apex), b: at(outer, zEnd), segs: n, radius, role: 'driven' },
    { a: at(-inner, apex), b: at(-outer, zEnd), segs: n, radius, role: 'driven' }] };
}
/** Straight dipole; slope tilts it, height is the height of its centre. */
export function dipole(p: Common & { length: number; height: number; slope?: number; azimuth?: number }): Model {
  const { f, length, height, slope = 0, azimuth = 0, density = NORMAL, radius = R14 } = p;
  const segs = count(length, f, density, 11) | 1, t = (slope * Math.PI) / 180, [ex, ey] = dir(azimuth);
  const h = (length / 2) * Math.cos(t), v = (length / 2) * Math.sin(t);
  return { name: slope ? 'sloping dipole' : 'dipole', feed: { wire: 1, seg: (segs + 1) / 2 },
    wires: [{ a: [-ex * h, -ey * h, height + v], b: [ex * h, ey * h, height - v], segs, radius, role: 'driven' }] };
}
/** A doublet is the same wire, cut for the available space and not for resonance. */
export const doublet = (p: Parameters<typeof invertedV>[0]): Model => ({ ...invertedV(p), name: 'doublet' });
/** Quarter-wave style vertical over raised radials; base is the feedpoint height.
 *  height is all the radiator wire. With top, its last part leaves the mast as a sloping wire: an inverted-L. */
export function elevatedVertical(p: Common & { height: number; radial: number; base: number; radials?: number; droop?: number; top?: { length: number; az: number; droop: number } }): Model {
  const { f, height, radial, base, radials = 4, droop = 0, top, density = NORMAL, radius = R14 } = p;
  const up = height - (top?.length ?? 0), d = (droop * Math.PI) / 180, seg = C / f / density, n = Math.max(top ? 5 : 9, Math.round(up / seg)), m = Math.max(5, Math.round(radial / (up / n)));
  const wires: Wire[] = [{ a: [0, 0, base], b: [0, 0, base + up], segs: n, radius, role: 'driven' }];
  if (top) { const u = legDir(top.az, top.droop); wires.push({ a: [0, 0, base + up], b: [u[0] * top.length, u[1] * top.length, base + up + u[2] * top.length], segs: Math.max(1, Math.round(top.length / (up / n))), radius, role: 'driven' }); }
  for (let i = 0; i < radials; i++) {
    const [ex, ey] = dir((360 * i) / radials);
    wires.push({ a: [0, 0, base], b: [ex * radial * Math.cos(d), ey * radial * Math.cos(d), base - radial * Math.sin(d)], segs: m, radius, role: 'radial' });
  }
  return { name: top ? 'inverted-L' : 'elevated vertical', feed: { wire: 1, seg: 1 }, wires };
}
/** One side of a wire. Angles in degrees, distances along the wire from the feedpoint in metres.
 *  droop is the slope below level. After bendAt the wire hangs straight down or turns level to a new bearing. */
export type Leg = { az: number; droop: number; bendAt: number | null; bend: 'down' | number | null };
const legDir = (az: number, droop: number): Vec => { const [ex, ey] = dir(az), k = Math.cos((droop * Math.PI) / 180); return [ex * k, ey * k, -Math.sin((droop * Math.PI) / 180)]; };
/** Point on a leg, s metres from the feedpoint along the wire. */
export function legPoint(l: Leg, s: number, start: Vec, inner = 0): Vec {
  const u = legDir(l.az, l.droop), t = l.bendAt === null || l.bend === null ? s : Math.min(s, l.bendAt), v: Vec = l.bend === 'down' ? [0, 0, -1] : legDir((l.bend as number) ?? 0, 0), r = s - t;
  return [0, 1, 2].map(k => start[k] + u[k] * (t - inner) + v[k] * r) as Vec;
}
/** Horizontal-ish wire with one feedpoint and two legs that may differ in length, direction and slope,
 *  and may bend. split is the first leg's share of the length: 0.5 is centre-fed, 1/3 a typical
 *  off-centre-fed dipole. With equal, opposite, straight legs this is exactly invertedV(). */
export function bentDipole(p: Common & { length: number; apex: number; legs: [Leg, Leg]; split?: number }): Model {
  const { f, length: L, apex, legs, split = 0.5, density = NORMAL, radius = R14 } = p, cnt = count(L / 2, f, density, Math.round(density * 0.4)), seg = L / (2 * cnt + 1), inner = seg / 2;
  const [a, b] = legs.map(l => dir(l.az)), d = [a[0] - b[0], a[1] - b[1]], m = Math.hypot(d[0], d[1]) || 1, at = (s: number): Vec => [(d[0] / m) * s, (d[1] / m) * s, apex];
  const wires: Wire[] = [{ a: at(-inner), b: at(inner), segs: 1, radius, role: 'driven' }];
  legs.forEach((l, k) => {
    const start = at(k ? -inner : inner), end = L * (k ? 1 - split : split), cuts = l.bendAt !== null && l.bendAt > inner + seg / 2 && l.bendAt < end - seg / 2 ? [inner, l.bendAt, end] : [inner, end];
    for (let q = 1; q < cuts.length; q++) wires.push({ a: legPoint(l, cuts[q - 1], start, inner), b: legPoint(l, cuts[q], start, inner), segs: Math.max(1, Math.round((cuts[q] - cuts[q - 1]) / seg)), radius, role: 'driven' });
  });
  return { name: split === 0.5 ? 'bent dipole' : 'off-centre-fed dipole', feed: { wire: 1, seg: 1 }, wires };
}

const n = (v: number) => (Object.is(v, -0) ? 0 : v).toFixed(5);
/** NEC-2 input deck. ground: null = free space, 'perfect', or real earth (Sommerfeld, GN 2). */
export function deck(m: Model, o: { ground: Ground | 'perfect' | null; freqs: { start: number; step?: number; count?: number }; pattern?: Pattern | 'average' | null; lossless?: boolean }): string {
  const L = [`CM Wireplat ${m.name}`, 'CE'];
  m.wires.forEach((w, i) => L.push(`GW ${i + 1} ${w.segs} ${w.a.map(n).join(' ')} ${w.b.map(n).join(' ')} ${w.radius.toFixed(7)}`));
  L.push(`GE ${o.ground ? -1 : 0}`);
  if (o.ground === 'perfect') L.push('GN 1');
  else if (o.ground) L.push(`GN 2 0 0 0 ${o.ground.eps} ${o.ground.sigma}`);
  if (!o.lossless) L.push(`LD 5 0 0 0 ${COPPER}`);
  L.push(`EX 0 ${m.feed.wire} ${m.feed.seg} 0 1 0`);
  L.push(`FR 0 ${o.freqs.count ?? 1} 0 0 ${o.freqs.start} ${o.freqs.step ?? 0}`);
  if (o.pattern === 'average') L.push('RP 0 37 73 1001 0 0 5 5');
  else if (o.pattern) { const p = o.pattern; L.push(`RP 0 ${p.nth} ${p.nph} 1000 ${p.th0} ${p.ph0} ${p.dth} ${p.dph}`); }
  else L.push('XQ');
  return L.concat('EN', '').join('\n');
}
