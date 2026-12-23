/** The benchmark set: every MVP template across the bands and heights it may be used at. */
import * as M from '../src/model.ts';
import { GROUNDS, type Ground } from '../src/data.ts';
import { wavelength } from '../src/units.ts';
export type Case = { id: string; f: number; ground: Ground; make: (density: number) => M.Model };
export const BANDS = [3.6, 7.1, 10.12, 14.1, 18.1, 21.2, 24.9, 28.4];
export function cases(): Case[] {
  const out: Case[] = [], add = (id: string, f: number, g: string, make: Case['make']) => out.push({ id: `${id} ${f} MHz ${g}`, f, ground: GROUNDS[g], make });
  for (const f of BANDS) {
    const l = wavelength(f);
    for (const h of [0.035, 0.1, 0.25, 0.6]) add(`dipole at ${h} wl`, f, 'average', density => M.dipole({ f, density, length: 0.475 * l, height: h * l }));
    add('sloping dipole 45 deg', f, 'poor', density => M.dipole({ f, density, length: 0.475 * l, height: 0.25 * l, slope: 45 }));
    for (const angle of [90, 120, 150]) add(`inverted-V ${angle} deg`, f, 'average', density => M.invertedV({ f, density, length: 0.48 * l, apex: 0.3 * l, angle }));
    for (const ft of [44, 66, 84, 102, 130]) {
      const apex = Math.max(12.192, ft * 0.3048 / 2 * Math.cos(Math.PI / 3) + 0.05 * l);
      add(`doublet ${ft} ft`, f, 'average', density => M.doublet({ f, density, length: ft * 0.3048, apex, angle: 120 }));
    }
    for (const n of [2, 4, 8]) add(`vertical, ${n} radials at 0.05 wl`, f, 'average', density => M.elevatedVertical({ f, density, height: 0.24 * l, radial: 0.25 * l, base: 0.05 * l, radials: n }));
    add('vertical, 4 radials at 0.035 wl', f, 'veryPoor', density => M.elevatedVertical({ f, density, height: 0.24 * l, radial: 0.25 * l, base: 0.035 * l }));
    add('vertical, drooping radials', f, 'veryGood', density => M.elevatedVertical({ f, density, height: 0.24 * l, radial: 0.25 * l, base: 0.25 * l, droop: 40 }));
    for (const share of [0.15, 0.55]) add(`inverted-L, ${share * 100}% top wire`, f, 'average', density => M.elevatedVertical({ f, density, height: 0.245 * l, radial: 0.25 * l, base: 0.06 * l, radials: 2, top: { length: share * 0.245 * l, az: 30, droop: 20 } }));
    add('inverted-V over seawater', f, 'sea', density => M.invertedV({ f, density, length: 0.48 * l, apex: 0.3 * l, angle: 120 }));
  }
  // Wires as people really route them. Apex 0.3 wavelengths, legs a quarter wave unless noted.
  const leg = (az: number, droop: number, bendAt: number | null = null, bend: M.Leg['bend'] = null): M.Leg => ({ az, droop, bendAt, bend });
  for (const f of BANDS) {
    const l = wavelength(f), q = 0.24 * l, shapes: [string, [M.Leg, M.Leg], number][] = [
      ['uneven slopes', [leg(0, 15), leg(180, 55)], 0.48], ['corner, 90 deg in plan', [leg(0, 30), leg(90, 30)], 0.48], ['steep, 60 deg', [leg(0, 60), leg(180, 60)], 0.48],
      ['one end hung down', [leg(0, 30), leg(180, 30, 0.7 * q, 'down')], 0.48], ['both ends turned', [leg(0, 25, 0.65 * q, 90), leg(180, 25, 0.65 * q, 270)], 0.48], ['strung downhill, one end hanging', [leg(0, 20, 0.6 * q, 'down'), leg(180, -20)], 0.48], ['corner with bends', [leg(0, 20, 0.7 * q, 'down'), leg(120, 40, 0.7 * q, 30)], 0.48],
      ['long, bent', [leg(0, 15, 0.45 * l, 90), leg(150, 20, 0.45 * l, 'down')], 1.2]];
    for (const [nm, legs, wl] of shapes) add(`bent wire, ${nm}`, f, 'average', density => M.bentDipole({ f, density, length: wl * l, apex: 0.4 * l, legs }));
  }
  // Off-centre-fed dipoles on every band they might be asked to cover.
  for (const [base, bands] of [[3.7, [3.7, 7.12, 14.15, 18.118, 24.94, 28.4]], [7.12, [7.12, 14.15, 21.2, 28.4]], [14.15, [14.15, 28.4]]] as const) for (const [nm, split] of [['80/20', 0.2], ['one-third', 1 / 3]] as const) for (const f of bands) {
    const length = 0.49 * wavelength(base), apex = Math.max(12.2, 0.12 * wavelength(base));
    add(`off-centre-fed ${base} MHz wire, ${nm}`, f, 'average', density => M.bentDipole({ f, density, length, split, apex, legs: [leg(0, 30), leg(180, 15)] }));
    if (f !== base) add(`off-centre-fed ${base} MHz wire, ${nm}, bent`, f, 'veryGood', density => M.bentDipole({ f, density, length, split, apex, legs: [leg(0, 30), leg(150, 15, length * (1 - split) * 0.7, 60)] }));
  }
  // End-fed half waves with a short counterpoise: up and over a support, straight up a slope, and out from a high feed.
  const at = (az: number, d: number, z: number): M.Vec => [d * Math.sin((az * Math.PI) / 180), d * Math.cos((az * Math.PI) / 180), z];
  for (const [base, bands] of [[3.7, [3.7, 7.12, 14.15, 28.4]], [7.12, [7.12, 14.15, 21.2, 28.4]], [14.15, [14.15, 28.4]]] as const) for (const f of bands) {
    const l = wavelength(base), len = 0.485 * l, cp = 0.05 * l, low = Math.max(2.44, 0.035 * l), top = low + 0.2 * l, up = 0.25 * l, run = Math.sqrt(up * up - 0.04 * l * l), rest = len - up;
    add(`end-fed ${base} MHz wire, over a support`, f, 'average', density => M.pathModel({ f, density, name: 'end-fed', counter: 'radial', feedAt: cp, pts: [at(200, run + cp, low), at(180, run, low), [0, 0, top], at(20, rest * 0.94, top - rest * 0.342)] }));
    add(`end-fed ${base} MHz wire, one slope`, f, 'poor', density => M.pathModel({ f, density, name: 'end-fed', counter: 'radial', feedAt: cp, pts: [at(180, cp, low), [0, 0, low], at(0, len * 0.8, low + len * 0.6)] }));
    add(`end-fed ${base} MHz wire, high feed`, f, 'veryGood', density => M.pathModel({ f, density, name: 'end-fed', counter: 'radial', feedAt: cp, pts: [[0, 0, top - cp], [0, 0, top], at(90, len * 0.8, top), at(90, len * 0.8, top - len * 0.2)] }));
  }
  // Fan dipoles on each of their own bands and one more.
  for (const [nm, own, bands] of [['40 and 20 m', [7.12, 14.15], [7.12, 14.15, 28.4]], ['40, 20 and 10 m', [7.12, 14.15, 28.4], [7.12, 14.15, 21.2, 28.4]], ['20, 15 and 10 m', [14.15, 21.2, 28.4], [14.15, 21.2, 28.4]], ['80 and 40 m', [3.7, 7.12], [3.7, 7.12]]] as const) for (const f of bands) for (const turn of [0, 20])
    add(`fan dipole ${nm}${turn ? ', wires turned apart' : ''}`, f, 'average', density => M.fan({ f, density, apex: Math.max(12.2, 0.2 * wavelength(own[0])), gap: M.fanGap(own[0]) * 0.3048, dipoles: own.map((b, k) => ({ length: 0.48 * wavelength(b), legs: [leg(turn * k, 25 + 12 * k), leg(180 + turn * k, 25 + 12 * k)] as [M.Leg, M.Leg] })) }));
  // Full-wave loops at their own frequency and on harmonics.
  for (const [base, bands] of [[7.12, [7.12, 14.15, 21.2, 28.4]], [14.15, [14.15, 28.4]], [28.4, [28.4]]] as const) for (const f of bands) {
    const L = 1.025 * wavelength(base), low = Math.max(2.44, 0.05 * wavelength(base)), s = L / 3, h = s * Math.sin(Math.PI / 3), q = L / 4;
    for (const [nm, feedAt] of [['bottom', s * 1.5], ['side', L / 4]] as const) add(`delta loop ${base} MHz, ${nm} feed`, f, 'average', density => M.pathModel({ f, density, name: 'delta loop', closed: true, feedAt, pts: [[0, 0, low + h], [s / 2, 0, low], [-s / 2, 0, low]] }));
    for (const [nm, feedAt] of [['bottom', 2.5 * q], ['side', 1.5 * q]] as const) add(`square loop ${base} MHz, ${nm} feed`, f, 'veryGood', density => M.pathModel({ f, density, name: 'square loop', closed: true, feedAt, pts: [[-q / 2, 0, low + q], [q / 2, 0, low + q], [q / 2, 0, low], [-q / 2, 0, low]] }));
    add(`flat triangle loop ${base} MHz`, f, 'average', density => M.pathModel({ f, density, name: 'horizontal loop', closed: true, feedAt: 0, pts: [[0, 0, 12], [s, 0, 10], [s / 2, h, 8]] }));
    add(`flat four-sided loop ${base} MHz`, f, 'average', density => M.pathModel({ f, density, name: 'horizontal loop', closed: true, feedAt: 0, pts: [[0, 0, 12], [1.2 * q, 0, 10], [1.2 * q, 0.8 * q, 9], [0, 0.8 * q, 11]] }));
  }
  return out;
}
