/** Geometry only: which antennas fit this lot? Nothing here runs a simulation.
 *  Plan coordinates are feet from the south-west corner, x east and y north. */
import * as M from './model.ts'; import { band, type Band } from './bands.ts'; import { GROUNDS, LINES, type Ground } from './data.ts'; import { FT, wavelength } from './units.ts'; import { LIMITS } from './gates.ts'; import type { Section } from './evaluate.ts'; import { inPoly, edgeDist, type Corner, type Shaped } from './shape.ts';
export type Point = { name: string; x: number; y: number; h: number };
export type House = Shaped & { h: number };
/** Something on or beside the lot that wires must avoid. Trees use x, y, r and h; buildings x, y, w, d and h;
 *  areas x, y, w and d. Buildings and areas may have a shape; power lines run from x, y to x2, y2 and may lie outside the lot. */
export type Obstacle = { kind: 'tree' | 'building' | 'area' | 'power'; name: string; h: number; r: number; x2: number; y2: number } & Shaped;
/** An antenna that is already up: two straight legs from one feedpoint. az in degrees, end heights in feet. */
export type Mine = { length: number; split: number; x: number; y: number; h: number; az: [number, number]; end: [number, number]; line: string; lineFt: number; tail: number; coax: string };
export type Goal = 'dx' | 'regional' | 'general';
export type Weights = { coverage: number; performance: number; simplicity: number; purchases: number; visibility: number };
export type Input = {
  /** shape, if set, holds the lot's corners and fills w by d. */
  yard: { w: number; d: number; shape?: Corner[] }; house: House | null; obstacles: Obstacle[]; mine: Mine | null; points: Point[]; entry: { x: number; y: number }; heightLimit: number;
  bands: string[]; mainBand: string; goal: Goal; bearing: number | null; ground: string;
  line: string; lineFt: number | null; tail: number; /** Coax used after ladder line, and for coax-fed antennas when the line on hand is ladder. */ coax: string; watts: number; tuner: 'none' | 'internal' | 'wide'; balun: boolean; wireFt: number | null; canBuy: boolean; clearance: number; weights: Weights;
  /** Random wires: try the common lengths, use one length in feet, or leave them out; and what the current returns through. */
  random?: { length: 'any' | 'none' | number; back: 'any' | 'coax' | number }; /** Transformers on hand besides the 4:1, by ratio. */ own?: number[];
};
export type Kind = 'dipole' | 'sloper' | 'vee' | 'ocf' | 'doublet' | 'vertical' | 'endfed' | 'random' | 'fan' | 'matched' | 'loop';
export type P3 = { x: number; y: number; z: number };
export type Candidate = {
  id: string; kind: Kind; name: string; tuned: Band[]; at: Point; second?: Point; /** Supports beyond the first two. */ rest?: Point[]; azimuth: number;
  /** Angle between the legs in space, or the slope of a sloping dipole. */
  angle: number; legs?: [M.Leg, M.Leg]; // leg distances in feet
  /** First leg's share of the wire: 0.5 when centre-fed. */
  split: number; radials: number; base: number;
  /** Bearing of the sloping top wire when a vertical is too tall for its support (inverted-L). */
  topAz?: number;
  /** Shapes that are not two legs from a feedpoint: every corner of the wire, in yard feet, for a given length. */
  path?: Lay; /** Feet of counterpoise wire, or of coax doing that job, ahead of an end feed. */ back?: number; backIs?: 'wire' | 'coax';
  /** The shorter dipoles of a fan, longest first. The main legs belong to the longest. */
  fan?: { band: Band; length: number; legs: [M.Leg, M.Leg] }[];
  /** Upright delta, upright rectangle, or level loop. */
  loop?: 'delta' | 'square' | 'level';
  /** Feet, tip to tip, or the vertical's radiator height. */
  length: number; apex: number; feed: P3; lineFt: number; sections: Section[]; lineIds: string[]; needsWideTuner: boolean; buy: string[]; wireFt: number; supports: number; effort: number;
};
/** feedAt is feet along the wire from the first corner. */
/** Corners for a length of wire. rise scales the height of what holds it up, to see what a wrong height guess would do. */
export type Lay = (length: number, rise?: number) => Path;
export type Path = { pts: P3[]; closed: boolean; feedAt: number };
export type Rejection = { name: string; reason: string };
/** Shifting one support so that antennas which do not fit now would. */
export type Move = { support: string; x: number; y: number; feet: number; toward: string; unlocks: string[] };
export const groundOf = (i: Input): Ground => GROUNDS[i.ground] ?? GROUNDS.average;
const MARGIN = 2, DOUBLETS = [130, 102, 88, 66, 44, 33];
/** Feet a wire must clear the roof by. */
export const ROOF_GAP = 4;
/** Feet a wire must stay from a tree's branches, and from a power line beyond its own height. The second is the
 *  US licence-exam rule: a falling antenna may not come within 10 ft of the wires. */
export const TREE_GAP = 2, POWER_GAP = 10;
/** Off-centre feed positions worth trying, as the short side's share, and the balun they need. */
export const OCF = { splits: [0.2, 1 / 3], ratio: 4, bands: ['80', '40', '20'] };
/** Transformers at the feedpoint. Loss is an assumption for the high ratios, from published measurements; see docs/data-sources.md. */
export const TRANSFORMER: Partial<Record<Kind, { ratio: number; lossDb?: number; buy: string }>> = { ocf: { ratio: 4, buy: 'a 4:1 balun' }, endfed: { ratio: 49, lossDb: 1, buy: 'a 49:1 transformer' }, random: { ratio: 9, lossDb: 0.5, buy: 'a 9:1 unun' }, loop: { ratio: 2, buy: 'a 2:1 balun' } };
/** Common random wire lengths, feet: the VE3EED list. The counterpoises are the two best of 16 lengths simulated from 6.5 to 40 ft
 *  (docs/random-wires.md). The traditional 17 ft is close to a half wave on 10 m. */
export const RANDOM = [29, 35.5, 41, 58, 71, 84, 107, 119, 148], COUNTERPOISES = [13, 29];
/** Dipoles with a set length of ladder line between the wire and the coax. ladder is electrical feet. */
export const MATCHED = [{ name: 'G5RV', wire: [102], ladder: 34.76, lowest: 3.5 }, { name: 'ZS6BKW', wire: [90.3, 91.7, 93.2], ladder: 44.6, lowest: 7 }, { name: 'Half-size G5RV', wire: [51], ladder: 17.38, lowest: 7 }];
/** Rounds up, but not because of the last digit of a browser's arithmetic. See whole() in model.ts. */
const roundUp = (v: number) => Math.ceil(Number(v.toFixed(6)));
const rad = (d: number) => (d * Math.PI) / 180;
export const isLadder = (id: string) => id.startsWith('w55');
const inside = (i: Input, x: number, y: number) => x >= MARGIN && y >= MARGIN && x <= i.yard.w - MARGIN && y <= i.yard.d - MARGIN && (!i.yard.shape || (inPoly(i.yard.shape, x, y) && edgeDist(i.yard.shape, x, y) >= MARGIN));
/** On the lot, right up to its lines. */
export const onLot = (i: Input, x: number, y: number, slack = 0) => x >= -slack && y >= -slack && x <= i.yard.w + slack && y <= i.yard.d + slack && (!i.yard.shape || inPoly(i.yard.shape, x, y) || edgeDist(i.yard.shape, x, y) <= slack + 1e-6);
const toLine = (i: Input, q: { x: number; y: number }) => (i.yard.shape ? edgeDist(i.yard.shape, q.x, q.y) : Math.min(q.x, q.y, i.yard.w - q.x, i.yard.d - q.y));
type Box = Shaped & { h: number };
const within = (b: Box, x: number, y: number, pad = 1) => x > b.x - pad && y > b.y - pad && x < b.x + b.w + pad && y < b.y + b.d + pad && (!b.shape || inPoly(b.shape, x - b.x, y - b.y) || edgeDist(b.shape, x - b.x, y - b.y) < pad);
/** Is this spot on the house or another building? */
export const onRoof = (i: Input, x: number, y: number) => (!!i.house && within(i.house, x, y)) || i.obstacles.some(o => o.kind === 'building' && within(o, x, y));
/** Shortest distance on the plan from a point to a power line. */
export function lineDist(o: Obstacle, x: number, y: number) { const dx = o.x2 - o.x, dy = o.y2 - o.y, t = Math.min(1, Math.max(0, ((x - o.x) * dx + (y - o.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - o.x - t * dx, y - o.y - t * dy); }
/** The no-wire area a support stands in. */
export const penned = (i: Input, p: { x: number; y: number }) => i.obstacles.find(o => o.kind === 'area' && within(o, p.x, p.y));
/** The power line a support of this height could fall onto, or come within 10 ft of. */
export const fallsOn = (i: Input, p: { x: number; y: number }, h: number) => i.obstacles.find(o => o.kind === 'power' && lineDist(o, p.x, p.y) < h + POWER_GAP);
const halfWaveFt = (b: Band) => (0.97 * wavelength(b.f)) / 2 / FT;
export const heightAt = (i: Input, p: Point) => Math.min(p.h, i.heightLimit);
/** Lowest height allowed for any wire on this band: people walking under it, or the accuracy limit. */
export function floorFt(i: Input, b: Band) {
  const g = groundOf(i), acc = ((g.sea ? LIMITS.floorSeaWl : LIMITS.floorWl) * 1.04 * wavelength(b.f)) / FT;
  return { ft: Math.max(i.clearance, acc), why: acc > i.clearance ? 'the lowest height the model can be trusted at' : 'the clearance you asked for' };
}
const off = (a: number, b: number) => { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); };
const step = (p: { x: number; y: number }, az: number, d: number) => ({ x: p.x + d * Math.sin(rad(az)), y: p.y + d * Math.cos(rad(az)) });
const AZ = Array.from({ length: 24 }, (_, k) => k * 15), AZ5 = Array.from({ length: 72 }, (_, k) => k * 5);
/** Slope below level of an inverted-L's top wire, and the most of the radiator it may use. */
const TOP_DROOP = 20, TOP_SHARE = 0.6;

/** Close to a support standing on a roof, the roof is no higher than the support. */
const roofOk = (b: Box, q: P3, from: Point) => !within(b, q.x, q.y) || q.z >= b.h + ROOF_GAP || (within(b, from.x, from.y) && Math.hypot(q.x - from.x, q.y - from.y) < 8 && q.z >= Math.min(b.h, from.h - 2));
function obstacleOk(o: Obstacle, q: P3, from: Point) {
  if (o.kind === 'building') return roofOk(o, q, from); if (o.kind === 'area') return !within(o, q.x, q.y); // the 1 ft edge also catches a corner cut between two sampled points
  if (o.kind === 'power') return lineDist(o, q.x, q.y) >= q.z + POWER_GAP;
  const near = o.r + TREE_GAP; return Math.hypot(q.x - o.x, q.y - o.y) >= near || q.z >= o.h + TREE_GAP || Math.hypot(from.x - o.x, from.y - o.y) < near; // a support in the tree is excused from that tree
}
/** May wire pass through this point? */
function clear(i: Input, q: P3, low: number, from: Point) {
  if (q.z < low || !inside(i, q.x, q.y) || (i.house && !roofOk(i.house, q, from))) return false; for (const o of i.obstacles) if (!obstacleOk(o, q, from)) return false; return true;
}
const legAt = (l: M.Leg, s: number, top: P3): P3 => { const [x, y, z] = M.legPoint(l, s, [top.x, top.y, top.z]); return { x, y, z }; };
/** Every point along a leg must be clear: checked at the ends, then every 2 ft. */
function legOk(i: Input, l: M.Leg, len: number, top: P3, low: number, from: Point) {
  const knee = l.bendAt !== null && l.bend !== null && l.bendAt < len ? l.bendAt : len, k = legAt(l, knee, top); if (!clear(i, k, low, from)) return false;
  const e = knee < len ? legAt(l, len, top) : k; if (e !== k && !clear(i, e, low, from)) return false;
  const q = { x: 0, y: 0, z: 0 }, run = (a: P3, b: P3, d: number) => { for (let s = 2; s < d; s += 2) { const t = s / d; q.x = a.x + (b.x - a.x) * t; q.y = a.y + (b.y - a.y) * t; q.z = a.z + (b.z - a.z) * t; if (!clear(i, q, low, from)) return false; } return true; };
  return run(top, k, knee) && (e === k || run(k, e, len - knee));
}
type Shape = { droop: number; frac: number; bend: 'down' | number | null; cost: number };
/** Ways to run one leg, best first: a gentle slope, then steeper, then the end hung down or turned. */
const shapes = (droops: number[], fracs: number[], turns: number[]): Shape[] => droops.flatMap(droop => { const c = droop > 30 ? (droop - 30) / 10 : (30 - droop) / 14; return [{ droop, frac: 0, bend: null, cost: c }, ...fracs.flatMap(frac => (['down', ...turns] as const).map(bend => ({ droop, frac, bend, cost: c + 1.2 + frac * 7 + (bend === 'down' ? 0 : 0.6) })))]; }).sort((a, b) => a.cost - b.cost);
const SHAPES = shapes([30, 25, 20, 15, 35, 40, 45, 50, 55, 60], [0.15, 0.25, 0.35], [90, -90]);
/** Tried only when nothing above fits, so that "does not fit" is not a rounding accident. */
const MORE_SHAPES = shapes([12, 14, 16, 18, 20, 22, 25, 28, 30, 33, 36, 40, 45, 50, 55, 60], [0.1, 0.2, 0.3, 0.38, 0.45], [30, -30, 60, -60, 90, -90]);
export type VeeFit = { azimuth: number; angle: number; legs: [M.Leg, M.Leg] };
/** Best way to run one leg of len feet from a support in each direction that has room for it. */
function legOptions(i: Input, p: Point, top: P3, len: number, lowFt: number, thorough: boolean): { l: M.Leg; cost: number }[] {
  return (thorough ? AZ5 : AZ).flatMap(az => { const reach = new Map<number, number>(), far = (droop: number) => { let r = reach.get(droop); if (r === undefined) { const e = legAt({ az, droop, bendAt: null, bend: null }, 1, top), q = { x: 0, y: 0, z: 0 }; for (r = 0; r < len; r += 2) { q.x = top.x + (e.x - top.x) * (r + 2); q.y = top.y + (e.y - top.y) * (r + 2); q.z = top.z + (e.z - top.z) * (r + 2); if (!clear(i, q, lowFt, p)) break; } reach.set(droop, r += 2); } return r; };
    for (const s of thorough ? MORE_SHAPES : SHAPES) { if (len * (1 - s.frac) > far(s.droop)) continue; const l: M.Leg = { az, droop: s.droop, bendAt: s.bend === null ? null : len * (1 - s.frac), bend: s.bend === null ? null : s.bend === 'down' ? 'down' : (az + s.bend + 360) % 360 }; if (legOk(i, l, len, top, lowFt, p)) return [{ l, cost: s.cost }]; } return []; });
}
/** Best way to run two legs, of the given lengths in feet, from one support. Each finds its own direction and slope. */
export function fitVee(i: Input, p: Point, lens: [number, number], lowFt: number, apex = heightAt(i, p), thorough = false): VeeFit | null {
  const top = { x: p.x, y: p.y, z: apex }, same = lens[0] === lens[1], options = (len: number) => legOptions(i, p, top, len, lowFt, thorough);
  const [la, lb] = lens.map(x => x * 1.02), oa = options(la), ob = same ? oa : oa.length ? options(lb) : []; let best: VeeFit | null = null, bc = Infinity;
  for (let a = 0; a < oa.length; a++) for (let b = same ? a + 1 : 0; b < ob.length; b++) {
    const A = oa[a].l, B = ob[b].l, turn = Math.abs(A.az - B.az), plan = Math.min(turn, 360 - turn); if (plan < 90) continue;
    const da = rad(A.droop), dd = rad(B.droop), angle = (Math.acos(Math.cos(da) * Math.cos(dd) * Math.cos(rad(plan)) + Math.sin(da) * Math.sin(dd)) * 180) / Math.PI; if (angle < 59.9) continue;
    const ea = legAt(A, la, top), eb = legAt(B, lb, top), azimuth = (Math.round((Math.atan2(ea.x - eb.x, ea.y - eb.y) * 180) / Math.PI) + 360) % 180;
    const cost = oa[a].cost + ob[b].cost + (180 - plan) / 25 + (i.bearing === null ? 0 : off(azimuth, (i.bearing + 90) % 180) / 20) - 0.004 * Math.min(toLine(i, ea), toLine(i, eb));
    if (cost < bc - 1e-9) { bc = cost; best = { azimuth, angle: Math.round(angle), legs: [A, B] }; }
  }
  return best;
}
/** Every point of a run of straight wire must be clear. Near any one of its supports the roof rule is relaxed, as for legs. */
function runOk(i: Input, pts: P3[], low: number, from: Point[]) {
  const ok = (q: P3) => from.some(p => clear(i, q, low, p));
  for (let k = 0; k < pts.length; k++) { if (!ok(pts[k])) return false; const a = pts[k], b = pts[k + 1]; if (!b) break; const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); for (let s = 2; s < d; s += 2) if (!ok({ x: a.x + ((b.x - a.x) * s) / d, y: a.y + ((b.y - a.y) * s) / d, z: a.z + ((b.z - a.z) * s) / d })) return false; }
  return true;
}
/** Rope between two points may cross a roof, but not a tree, a no-wire area or a power line. */
const ropeOk = (i: Input, a: P3, b: P3, from: Point) => { const d = Math.hypot(b.x - a.x, b.y - a.y); for (let s = 0; s <= d; s += 2) { const t = d ? s / d : 0, q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }; if (!i.obstacles.every(o => obstacleOk(o, q, from))) return false; } return true; };
/** The slope that lets a leg reach the same end or knee from a different height, with the same length of wire. */
function relean(l: M.Leg, len: number, from: number, to: number): M.Leg { const d = l.bendAt !== null && l.bendAt < len ? l.bendAt : len, s = Math.sin(rad(l.droop)) + (to - from) / d; return { ...l, droop: (Math.asin(Math.max(-1, Math.min(1, s))) * 180) / Math.PI }; }
export type EndFit = { feed: P3; azimuth: number; path: Lay; back: number; tail: boolean };
/** An end-fed wire from a low feedpoint up to a support, and on past it if the wire is longer than that.
 *  back is the counterpoise in feet, or null when the coax does that job: it is then drawn straight to the station at feedpoint height. */
export function fitEnd(i: Input, p: Point, L: number, back: number | null, low: number, h = heightAt(i, p), thorough = false): EndFit | null {
  const top = { x: p.x, y: p.y, z: h }, len = L * 1.02, z = low + 0.05; let best: EndFit | null = null, bc = Infinity; if (h - z < 6) return null;
  for (const slope of thorough ? [25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75] : [40, 50, 30, 60, 70]) {
    const up = (h - z) / Math.sin(rad(slope)), run = up * Math.cos(rad(slope)), straight = len <= up; if (!straight && up > 0.85 * L) continue;
    let beyond: { l: M.Leg; cost: number }[] | null = null; // worked out only once some direction has room for the feed
    for (const az of thorough ? AZ5 : AZ) {
      const f = { ...step(p, az, run), z }, away = Math.hypot(f.x - i.entry.x, f.y - i.entry.y); if (back === null && away < 12) continue;
      let cost = away * 0.04 + Math.abs(slope - 45) / 20 + (i.bearing === null ? 0 : off(az, (i.bearing + 90) % 180) / 20); if (cost >= bc) continue;
      if (!legOk(i, { az, droop: slope, bendAt: null, bend: null }, up, top, low, p)) continue;
      let leg: M.Leg | null = null; if (!straight) { beyond ??= legOptions(i, p, top, len - up, low, thorough); if (!beyond.length) break; let lc = Infinity; for (const o of beyond) { const t = Math.abs(o.l.az - az), plan = Math.min(t, 360 - t), c = o.cost + (180 - plan) / 25; if (plan >= 90 && c < lc) { lc = c; leg = o.l; } } if (!leg) continue; cost += lc; if (cost >= bc) continue; }
      const toStation = (Math.atan2(i.entry.x - f.x, i.entry.y - f.y) * 180) / Math.PI, dir = back === null ? toStation : [0, 30, -30, 60, -60, 90, -90].map(a => az + a).find(a => legOk(i, { az: a, droop: 0, bendAt: null, bend: null }, back, f, low, p)); if (dir === undefined) continue;
      const n = back ?? away, end = { ...step(f, dir, n), z }, l = leg;
      bc = cost; best = { feed: f, azimuth: ((az % 180) + 180) % 180, back: n, tail: !straight, path: (x, rise = 1) => {
        const T = { ...top, z: h * rise }, slant = rise === 1 ? up : Math.hypot(run, T.z - z), on = (s: number): P3 => ({ x: f.x + ((T.x - f.x) * s) / slant, y: f.y + ((T.y - f.y) * s) / slant, z: z + ((T.z - z) * s) / slant }); if (x <= slant) return { closed: false, feedAt: n, pts: [end, f, on(x)] };
        const past = x - slant; if (!l) return { closed: false, feedAt: n, pts: [end, f, T, { ...T, z: T.z - past }] }; // a wire that only just reached the top has a little to spare on a lower one
        const k = rise === 1 ? l : relean(l, past, h, T.z); return { closed: false, feedAt: n, pts: [end, f, T, ...(k.bendAt !== null && k.bendAt < past - 0.5 ? [legAt(k, k.bendAt, T)] : []), legAt(k, past, T)] }; } };
    }
  }
  return best;
}
export type LoopFit = { azimuth: number; path: Lay; top: number; low: number };
/** Flattest upright loop worth hanging: its height as a share of the wire. An equal-sided triangle is 0.289. */
const FLAT = 0.2;
/** An upright triangle hung from its top corner, bottom side level. */
export function fitDelta(i: Input, p: Point, L: number, low: number, side: boolean, h = heightAt(i, p)): LoopFit | null {
  const at = (x: number, az: number, rise = 1): Path => { const H = h * rise, v = Math.min(H - low - 0.1, x * Math.sqrt(3) / 6), b = (x * x - 4 * v * v) / (2 * x), a = (x - b) / 2, z = H - v; return { closed: true, feedAt: side ? x / 4 : a + b / 2, pts: [{ x: p.x, y: p.y, z: H }, { ...step(p, az, b / 2), z }, { ...step(p, az, -b / 2), z }] }; };
  if (h - low - 0.1 < FLAT * L * 1.03) return null; const order = [...AZ, ...AZ5, ...Array.from({ length: 180 }, (_, k) => k)].filter(a => a < 180), want = i.bearing === null ? null : (i.bearing + 90) % 180; if (want !== null) order.sort((a, b) => off(a, want) - off(b, want));
  for (const az of order) { const t = at(L * 1.03, az).pts; if (runOk(i, [...t, t[0]], low, [p])) return { azimuth: az, path: (x, rise) => at(x, az, rise), top: h, low: at(L, az).pts[1].z }; }
  return null;
}
/** An upright rectangle between two supports, square if there is room. */
export function fitSquare(i: Input, a: Point, b: Point, L: number, low: number, side: boolean): LoopFit | null {
  const S = Math.hypot(a.x - b.x, a.y - b.y), z = Math.min(a.h, b.h), az = ((Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI + 360) % 360, max = L * 1.03; if (S < 8) return null;
  const v = Math.min(z - low - 0.1, max / 4), w = max / 2 - v; let W = w, V = v; if (w > S - 4) { W = S - 4; V = max / 2 - W; } if (V > z - low - 0.05 || V / W < 0.4 || V / W > 2.5) return null; const r = V / W;
  const at = (x: number, mid: number, rise = 1): Path => { const wd = x / 2 / (1 + r), ht = wd * r, q = (s: number, d: number): P3 => ({ ...step(a, az, mid + s), z: z * rise - d }), near = Math.hypot(a.x - i.entry.x, a.y - i.entry.y) < Math.hypot(b.x - i.entry.x, b.y - i.entry.y); const pts = [q(-wd / 2, 0), q(wd / 2, 0), q(wd / 2, ht), q(-wd / 2, ht)]; return { closed: true, feedAt: side ? (near ? 2 * wd + 1.5 * ht : wd + ht / 2) : 1.5 * wd + ht, pts }; };
  const mids: number[] = []; for (let m = W / 2 + 2; m <= S - W / 2 - 2 + 1e-9; m += 2) mids.push(m); mids.sort((x, y) => Math.abs(x - S / 2) - Math.abs(y - S / 2));
  for (const m of mids) { const t = at(max, m).pts; if (runOk(i, [...t, t[0]], low, [a, b]) && ropeOk(i, { ...a, z: a.h }, t[0], a) && ropeOk(i, { ...b, z: b.h }, t[1], b)) return { azimuth: az % 180, path: (x, rise) => at(x, m, rise), top: z, low: at(L, m).pts[2].z }; }
  return null;
}
/** A level loop pulled out toward three or four supports, with a corner facing each. */
export function fitLevel(i: Input, posts: Point[], L: number, low: number): LoopFit | null {
  const n = posts.length, cx = posts.reduce((t, p) => t + p.x, 0) / n, cy = posts.reduce((t, p) => t + p.y, 0) / n, cz = posts.reduce((t, p) => t + p.h, 0) / n, ring = [...posts].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  const first = ring.reduce((k, p, q) => (Math.hypot(p.x - i.entry.x, p.y - i.entry.y) < Math.hypot(ring[k].x - i.entry.x, ring[k].y - i.entry.y) ? q : k), 0), order = [...ring.slice(first), ...ring.slice(0, first)], per = order.reduce((t, p, k) => { const q = order[(k + 1) % n]; return t + Math.hypot(p.x - q.x, p.y - q.y, p.h - q.h); }, 0);
  const area = Math.abs(order.reduce((t, p, k) => { const q = order[(k + 1) % n]; return t + p.x * q.y - q.x * p.y; }, 0)) / 2; if (area / per ** 2 < 0.025) return null; const most = Math.min(...order.map(p => 1 - 2 / Math.hypot(p.x - cx, p.y - cy, p.h - cz))); if ((L * 1.03) / per > most) return null;
  const at = (x: number, rise = 1): Path => { const s = x / per; return { closed: true, feedAt: 0, pts: order.map(p => ({ x: cx + s * (p.x - cx), y: cy + s * (p.y - cy), z: rise * (cz + s * (p.h - cz)) })) }; }, t = at(L * 1.03).pts;
  if (!runOk(i, [...t, t[0]], low, order) || !order.every((p, k) => ropeOk(i, { x: p.x, y: p.y, z: p.h }, at(L).pts[k], p))) return null; const z = at(L).pts.map(q => q.z); return { azimuth: 0, path: at, top: Math.max(...z), low: Math.min(...z) };
}
/** The point s feet along a path. */
export function along(p: Path, s: number): P3 { const c = p.closed ? [...p.pts, p.pts[0]] : p.pts; let left = s; for (let k = 1; k < c.length; k++) { const a = c[k - 1], b = c[k], d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); if (left <= d || k === c.length - 1) { const t = d ? Math.min(1, left / d) : 0; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }; } left -= d; } return c[0]; }
const legPhrase = ([a, b]: [number, number]) => (a === b ? `${Math.round(a)} ft legs` : `${Math.round(a)} and ${Math.round(b)} ft legs`);
/** Names the obstacle that actually stops a wire, by lifting one limit at a time and trying again. */
function whyNot(i: Input, p: Point, legs: string, low: { ft: number; why: string }, fits: (j: Input, q: Point, h: number) => boolean) {
  const h = heightAt(i, p), tryIt = (j: Input, q = p, x = 0) => fits(j, q, h + x), far = 400, shift = <T extends { x: number; y: number }>(q: T): T => ({ ...q, x: q.x + far, y: q.y + far });
  let fix = ''; for (let to = roundUp(h + 1); to <= h + 21 && !fallsOn(i, p, to); to += 2) if (tryIt(i, p, to - h)) { fix = `. It would fit if ${p.name} were about ${to} ft high`; break; } // whole feet, so the height named is one that was tried
  for (const o of i.obstacles) if (tryIt({ ...i, obstacles: i.obstacles.filter(q => q !== o) })) return `${o.name} is in the way. From ${p.name}, no path for its ${legs} ${o.kind === 'tree' ? `stays ${TREE_GAP} ft clear of its branches` : o.kind === 'building' ? `clears its ${Math.round(o.h)} ft roof by ${ROOF_GAP} ft` : o.kind === 'area' ? 'stays out of it' : `stays its own height plus ${POWER_GAP} ft away from it`}${fix}`;
  if (i.house && tryIt({ ...i, house: null })) return `the house is in the way. From ${p.name}, no path for its ${legs} both stays inside the lot and clears the ${Math.round(i.house.h)} ft roof by ${ROOF_GAP} ft${fix}`;
  if (i.obstacles.length && tryIt({ ...i, house: null, obstacles: [] })) return `${[...(i.house ? ['the house'] : []), ...i.obstacles.map(o => o.name)].join(', ').replace(/, ([^,]*)$/, ' and $1')} leave no clear path from ${p.name} for its ${legs}${fix}`;
  if (tryIt({ ...i, yard: { w: i.yard.w + 2 * far, d: i.yard.d + 2 * far }, house: i.house && shift(i.house), obstacles: i.obstacles.map(o => ({ ...shift(o), x2: o.x2 + far, y2: o.y2 + far })) }, shift(p))) return `the lot is too small around ${p.name} for its ${legs}, which would cross a lot line${/legs/.test(legs) ? ' even with the ends bent' : ''}${fix}`;
  return `its ${legs} would come lower than ${low.ft.toFixed(0)} ft, ${low.why}${fix}`;
}

export function generate(i: Input): { candidates: Candidate[]; rejected: Rejection[]; moves: Move[] } {
  const out: Candidate[] = [], rejected: Rejection[] = [], retry: { name: string; fits: (p: Point) => boolean }[] = [], bands = i.bands.map(band).sort((a, b) => b.f - a.f), pts = i.points.filter(p => !fallsOn(i, p, p.h) && !penned(i, p)).map(p => ({ ...p, h: heightAt(i, p) })).sort((a, b) => b.h - a.h), none = !i.points.length ? 'no support is set' : i.points.every(p => fallsOn(i, p, p.h)) ? 'every support is close enough to a power line to fall onto it' : 'no support can be used, because of a power line or a no-wire area';
  const no = (name: string, reason: string) => { if (!rejected.some(r => r.name === name)) rejected.push({ name, reason: reason[0].toUpperCase() + reason.slice(1) + '.' }); };
  const main = band(i.mainBand), focus = [main, ...bands.filter(b => b !== main).reverse()];
  const add = (c: Omit<Candidate, 'id' | 'lineFt' | 'sections' | 'lineIds' | 'buy' | 'needsWideTuner' | 'effort'>) => {
    const f = c.feed, run = Math.hypot(f.x - i.entry.x, f.y - i.entry.y) + Math.max(0, f.z - 5), lineFt = roundUp((run * 1.1) / 5) * 5, d = c.kind === 'doublet' || (c.kind === 'loop' && isLadder(i.line)), buy: string[] = [], tf = d ? undefined : TRANSFORMER[c.kind];
    let lineIds: string[], sections: Section[], feet = lineFt;
    if (c.kind === 'matched') {
      const m = MATCHED.find(q => c.name.startsWith(q.name))!, lad = isLadder(i.line) ? i.line : 'w551', cx = isLadder(i.line) ? i.coax : i.line, drop = Math.round(m.ladder * LINES[lad].vf * 10) / 10, rest = Math.max(10, roundUp((run * 1.1 - drop) / 5) * 5); feet = drop + rest;
      lineIds = [lad, cx]; sections = [{ line: LINES[lad], feet: drop }, { line: LINES[cx], feet: rest }];
      if (!isLadder(i.line)) { buy.push(`${roundUp(drop)} ft of window line`); if (i.lineFt !== null && i.lineFt < rest) buy.push(`${rest - i.lineFt} ft more coax`); } else { if (i.lineFt !== null && i.lineFt < drop) buy.push(`${roundUp(drop - i.lineFt)} ft more window line`); if (i.tail < rest) buy.push(`${rest} ft of coax`); }
    } else if (d) {
      const lad = isLadder(i.line) ? i.line : 'w551', tail = isLadder(i.line) ? Math.min(i.tail, lineFt - 5) : 0;
      lineIds = tail ? [lad, i.coax] : [lad]; sections = [{ line: LINES[lad], feet: lineFt - tail }, ...(tail ? [{ line: LINES[i.coax], feet: tail }] : [])];
      if (!isLadder(i.line)) buy.push(`${lineFt} ft of window line`); else if (i.lineFt !== null && i.lineFt < lineFt - tail) buy.push(`${lineFt - tail - i.lineFt} ft more window line`);
      if (i.tuner !== 'wide') buy.push('a wide-range antenna tuner');
    } else {
      const cx = isLadder(i.line) ? i.coax : i.line; lineIds = [cx]; sections = [...(tf ? [{ ratio: tf.ratio, ...(tf.lossDb ? { lossDb: tf.lossDb } : {}) }] : []), { line: LINES[cx], feet: lineFt }];
      if (isLadder(i.line)) buy.push(`${lineFt} ft of coax`); else if (i.lineFt !== null && i.lineFt < lineFt) buy.push(`${lineFt - i.lineFt} ft more coax`);
    }
    if (tf && !(tf.ratio === 4 ? i.balun : i.own?.includes(tf.ratio))) buy.push(tf.buy);
    if (c.kind === 'random' && i.tuner === 'none') buy.push('an antenna tuner');
    if (i.wireFt !== null && i.wireFt < c.wireFt * 1.03) buy.push(`${roundUp(c.wireFt * 1.03 - i.wireFt)} ft more wire`);
    if (buy.length && !i.canBuy) { unbought.push({ kind: c.kind, name: c.name, buy }); return; }
    const ties = c.loop === 'level' ? 0 : c.loop ? 2 : c.path ? (c.second ? 1 : 2) + (c.backIs === 'wire' ? 1 : 0) : (c.kind === 'sloper' ? 1 : c.second || c.kind === 'vertical' ? 0 : 2) + 2 * (c.fan?.length ?? 0);
    out.push({ ...c, id: `${c.kind}-${c.tuned.map(b => b.id).join('.') || Math.round(c.length)}-${c.split.toFixed(2)}-${c.at.name}${c.second ? '-' + c.second.name : ''}-${Math.round(c.apex)}${c.loop ?? ''}`, lineFt: feet, sections, lineIds, buy, needsWideTuner: d, effort: c.supports + 0.5 * ties + 0.5 * c.radials + (d ? 1 : c.kind === 'matched' ? 0.5 : 0) + 0.5 * (c.legs?.filter(l => l.bend !== null).length ?? 0) });
  };
  const unbought: { kind: Kind; name: string; buy: string[] }[] = [];
  const top = (p: Point): P3 => ({ x: p.x, y: p.y, z: heightAt(i, p) });
  /** Adds to a fitted wire whatever else hangs from the same feedpoint, or refuses it. */
  type More = (legs: [M.Leg, M.Leg], feed: P3, low: number, near: [Point, Point]) => Partial<Candidate> | null;
  /** Hang a wire by its feedpoint from the best support. */
  const vee = (kind: Kind, name: string, tuned: Band[], L: number, lowBand: Band, split = 0.5, more: More = () => ({})): boolean => {
    const low = floorFt(i, lowBand), lens: [number, number] = [L * split, L * (1 - split)];
    for (const thorough of [false, true]) for (const p of pts) { const r = fitVee(i, p, lens, low.ft, p.h, thorough); const x = r && more(r.legs, top(p), low.ft, [p, p]); if (!r || !x) continue; add({ kind, name, tuned, at: p, azimuth: r.azimuth, angle: r.angle, legs: r.legs, split, radials: 0, base: 0, length: L, apex: p.h, feed: top(p), wireFt: L, supports: 1, ...x }); return true; }
    return false;
  };
  const pairs = pts.flatMap((a, k) => pts.slice(k + 1).map(b => [a, b] as const)).sort((p, q) => q[0].h + q[1].h - p[0].h - p[1].h);
  /** String a wire between two supports. It may sit anywhere along the line, and each end may hang down by a different amount. */
  const strung = (kind: Kind, name: string, tuned: Band[], len: number, lowBand: Band, split = 0.5, more: More = () => ({})): boolean => {
    const low = floorFt(i, lowBand), lens = [len * split, len * (1 - split)];
    for (const [a, b] of pairs) {
      const plan = Math.hypot(a.x - b.x, a.y - b.y); if (plan < 10) continue;
      // The rope between the supports must be clear too, not only the wire.
      if (i.obstacles.length) { let ok = true; for (let t = 2; ok && t < plan; t += 2) { const g = t / plan, q = { x: a.x + (b.x - a.x) * g, y: a.y + (b.y - a.y) * g, z: a.h + (b.h - a.h) * g }; ok = i.obstacles.every(o => obstacleOk(o, q, a) || obstacleOk(o, q, b)); } if (!ok) continue; }
      const S = Math.hypot(plan, a.h - b.h), az = ((Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI + 360) % 360, tilt = (Math.atan2(a.h - b.h, plan) * 180) / Math.PI, tries: { cost: number; mid: P3; legs: [M.Leg, M.Leg]; to: [Point, Point] }[] = [];
      for (const shortToB of split === 0.5 ? [true] : [true, false]) for (let t = 4; t <= S - 4; t++) {
        const g = t / S, mid = { x: a.x + (b.x - a.x) * g, y: a.y + (b.y - a.y) * g, z: a.h + (b.h - a.h) * g }, room = (toB: boolean) => (toB ? S - 2 - t : t - 2), toB = [shortToB, !shortToB], hang = lens.map((l, k) => Math.max(0, l * 1.02 - room(toB[k])));
        if (hang.some((h, k) => h > 0.6 * lens[k])) continue;
        const legs = lens.map((_, k): M.Leg => ({ az: toB[k] ? az : (az + 180) % 360, droop: toB[k] ? tilt : -tilt, bendAt: hang[k] > 0.5 ? room(toB[k]) : null, bend: hang[k] > 0.5 ? 'down' : null })) as [M.Leg, M.Leg];
        tries.push({ cost: hang[0] + hang[1] + 0.02 * Math.abs(t - S / 2) - 0.05 * mid.z, mid, legs, to: toB.map(q => (q ? b : a)) as [Point, Point] });
      }
      const ok = tries.sort((p, q) => p.cost - q.cost).find(q => q.legs.every((l, k) => legOk(i, l, lens[k] * (l.bend ? 1.02 : 1), q.mid, low.ft, q.to[k]))); const x = ok && more(ok.legs, ok.mid, low.ft, ok.to); if (!ok || !x) continue;
      add({ kind, name, tuned, at: a, second: b, azimuth: az, angle: 180, legs: ok.legs, split, radials: 0, base: 0, length: len, apex: ok.mid.z, feed: ok.mid, wireFt: len, supports: 2, ...x }); return true;
    }
    return false;
  };
  const reason = (name: string, L: number, lowBand: Band, split = 0.5) => { const low = floorFt(i, lowBand), lens: [number, number] = [L * split, L * (1 - split)]; retry.push({ name, fits: q => !!fitVee(i, q, lens, low.ft) }); if (!pts.length) return none; return whyNot(i, pts[0], legPhrase(lens), low, (j, q, h) => !!fitVee(j, q, lens, low.ft, h, true)); };
  for (const b of focus) {
    const L = halfWaveFt(b), hung = vee('vee', `${b.label} dipole, inverted-V`, [b], L, b); let fits = hung;
    if (!hung || b === main) {
      // One end up, one end down needs only one clear direction.
      const low = floorFt(i, b);
      search: for (const p of pts) for (const s of [45, 35, 55, 30, 60, 65, 70]) {
        const az = [...AZ, ...AZ5].find(a => legOk(i, { az: a, droop: s, bendAt: null, bend: null }, L * 1.02, top(p), low.ft, p)); if (az === undefined) continue;
        const q = step(p, az, (L / 2) * Math.cos(rad(s))), z = p.h - (L / 2) * Math.sin(rad(s)); add({ kind: 'sloper', name: `${b.label} dipole, sloping`, tuned: [b], at: p, azimuth: az, angle: s, split: 0.5, radials: 0, base: 0, length: L, apex: z, feed: { ...q, z }, wireFt: L, supports: 1 }); fits = true; break search; }
    }
    if (i.goal !== 'dx' && hung) { // Regional work favours a lower wire than DX does.
      const p = pts[0], apex = (0.2 * wavelength(b.f)) / FT, r = p && apex < 0.8 * p.h ? fitVee(i, p, [L / 2, L / 2], floorFt(i, b).ft, apex) : null;
      if (r) add({ kind: 'vee', name: `${b.label} dipole, low inverted-V`, tuned: [b], at: p, azimuth: r.azimuth, angle: r.angle, legs: r.legs, split: 0.5, radials: 0, base: 0, length: L, apex, feed: { ...top(p), z: apex }, wireFt: L, supports: 1 });
    }
    if (strung('dipole', `${b.label} dipole, between two supports`, [b], L, b)) fits = true;
    if (!fits) no(`${b.label} dipole`, reason(`${b.label} dipole`, L, b)); // one reason per antenna, and only when no shape of it fits
    const q = (0.25 * wavelength(b.f)) / FT, seg = wavelength(b.f) / M.NORMAL / FT, base = floorFt(i, b).ft, vn = `${b.label} vertical with raised radials`; let done = false, short = '';
    /** Raised radials around a support, with the top bent over when the support is too short for a straight wire. */
    const spokes = (p: Point) => {
      const h = heightAt(i, p), room = h - base - 0.5, bent = room < q, up = bent ? Math.min(room, q - seg) : q; if (up < (1 - TOP_SHARE) * q || onRoof(i, p.x, p.y)) return null;
      const ok = (n: number, az: number) => Array.from({ length: n }, (_, k) => az + (360 * k) / n).every(a => legOk(i, { az: a, droop: 0, bendAt: null, bend: null }, q, { x: p.x, y: p.y, z: base }, base - 0.01, p)), four = AZ5.slice(0, 18).find(a => ok(4, a)), two = AZ5.slice(0, 36).find(a => ok(2, a)); if (four === undefined && two === undefined) return null;
      const topAz = bent ? [...AZ, ...AZ5].find(a => legOk(i, { az: a, droop: TOP_DROOP, bendAt: null, bend: null }, (q - up) * 1.07 + 0.07 * up, { x: p.x, y: p.y, z: base + up }, floorFt(i, b).ft, p)) : undefined; if (bent && topAz === undefined) return null;
      return { n: four !== undefined ? 4 : 2, az: (four ?? two)!, up, topAz };
    };
    for (const p of pts) {
      const r = spokes(p); if (!r) continue;
      add({ kind: 'vertical', name: r.topAz === undefined ? vn : `${b.label} inverted-L with raised radials`, tuned: [b], at: p, azimuth: r.az, angle: 0, split: 0.5, radials: r.n, base, topAz: r.topAz, length: q, apex: base + r.up, feed: { x: p.x, y: p.y, z: base }, wireFt: q * (r.n + 1), supports: 1 }); done = true; break;
    }
    if (!done) {
      const p = pts[0]; if (p) { const need = base + 0.5 + (1 - TOP_SHARE) * q; short = p.h < need ? `even with its top bent over, it needs a support about ${roundUp(need)} ft high, and ${p.name} allows ${Math.round(p.h)} ft` : onRoof(i, p.x, p.y) ? `its radials would have to run through the building ${p.name} stands on` : `there is no straight, clear run for its ${Math.round(q)} ft radials ${base.toFixed(0)} ft up on opposite sides of ${p.name}. ${i.obstacles.length ? 'A lot line or something on the lot is' : i.house ? 'The house or a lot line is' : 'The lot lines are'} too close`; }
      no(vn, short || none); retry.push({ name: vn, fits: q => !!spokes(q) });
    }
  }
  // Off-centre-fed dipole: a half wave on its lowest band that also works on some harmonics.
  if (bands.length > 1) {
    const has = (id: string) => bands.some(b => b.id === id), base = OCF.bands.filter(id => has(id) || (id === '40' && ['20', '15', '10'].filter(has).length > 1)); let placed = 0;
    for (const id of base) for (const split of OCF.splits) {
      const b = band(id), L = (0.985 * wavelength(b.f)) / 2 / FT, nm = `${b.label} off-center-fed dipole, ${split === 0.2 ? '80/20' : 'one-third'} feed`; if (placed >= 2 * OCF.splits.length) break;
      if (vee('ocf', nm, [b], L, b, split) || strung('ocf', nm, [b], L, b, split)) placed++; else no(nm, reason(nm, L, b, split));
    }
  }
  const lowest = bands.at(-1)!, enough = DOUBLETS.filter(L => L >= (0.28 * wavelength(lowest.f)) / FT);
  // Every standard length that fits is tried; the ranking shows the best one.
  const missing = enough.filter(L => { const a = vee('doublet', `${L} ft doublet, inverted-V`, [], L, lowest), b = strung('doublet', `${L} ft doublet, between two supports`, [], L, lowest); return !a && !b; }).sort((a, b) => a - b);
  if (missing.length) { const nm = missing.length > 1 ? `Doublets of ${missing.slice(0, -1).join(', ')} and ${missing.at(-1)} ft` : `${missing[0]} ft doublet`, why = reason(nm, missing[0], lowest); no(nm, missing.length > 1 ? `at ${missing[0]} ft, ${why.replace(/^its/, 'the')}` : why); }
  if (!enough.length) no('Doublet', `none of the standard lengths suits ${lowest.label}`);
  // Fan dipole: the main band and one or two others. A dipole also works on its third harmonic, so 15 m is left out beside 40 m.
  if (bands.length > 1) {
    const set = [main]; for (const id of ['40', '20', '15', '10', '80', '17', '12', '30', '60']) { const b = bands.find(q => q.id === id); if (b && set.length < 3 && !set.includes(b) && set.every(q => { const n = Math.max(q.f, b.f) / Math.min(q.f, b.f); return n > 1.3 && Math.abs(n - 3) > 0.1; })) set.push(b); }
    for (const n of new Set([Math.min(2, set.length), set.length])) if (n > 1) {
      const own = set.slice(0, n).sort((a, b) => a.f - b.f), L = own.map(halfWaveFt), nm = `${own.map(b => b.id).join('/')} m fan dipole`;
      const more: More = (legs, feed, low, near) => {
        const fan: NonNullable<Candidate['fan']> = [];
        for (let k = 1; k < own.length; k++) {
          const f = { ...feed, z: feed.z - k * M.fanGap(own[0].f) }, hang = (turn: number, extra: number) => legs.map((l): M.Leg => ({ az: (l.az + turn + 360) % 360, droop: l.droop + extra * k, bendAt: null, bend: null })) as [M.Leg, M.Leg];
          let hit: [M.Leg, M.Leg] | null = null; for (const turn of [0, 15, -15, 30, -30]) for (const extra of [12, 9, 15, 20]) if (!hit) { const g = hang(turn, extra); if (g.every((l, q) => l.droop < 72 && legOk(i, l, (L[k] / 2) * 1.05, f, low, near[q]))) hit = g; } if (!hit) return null; fan.push({ band: own[k], length: L[k], legs: hit });
        }
        return { fan, wireFt: L.reduce((t, x) => t + x, 0) };
      };
      const a = vee('fan', `${nm}, inverted-V`, own, L[0], own[0], 0.5, more), b = strung('fan', `${nm}, between two supports`, own, L[0], own[0], 0.5, more); if (!a && !b) no(nm, pts.length ? `its longest wire is the ${own[0].label} dipole, and there is no clear place for that with the shorter ${n > 2 ? 'wires' : 'wire'} below it` : none);
    }
    for (const m of MATCHED) { if (lowest.f < m.lowest) continue; const L = m.wire[m.wire.length - 1], nm = `${m.name} dipole`, a = vee('matched', `${nm}, inverted-V`, [], L, lowest), b = strung('matched', `${nm}, between two supports`, [], L, lowest); if (!a && !b) no(nm, reason(nm, L, lowest)); }
  }
  /** End-fed wires: up from a low feedpoint and over a support, or straight out from the top of one support to another. */
  const endFed = (kind: 'endfed' | 'random', name: string, tuned: Band[], L: number, backFt: number | null, lowBand: Band): boolean => {
    const low = floorFt(i, lowBand).ft, extra = { kind, tuned, angle: 0, split: 0.5, radials: 0, base: 0, length: L, backIs: backFt === null ? ('coax' as const) : ('wire' as const) }; let done = false;
    search: for (const thorough of [false, true]) for (const p of pts) { const r = fitEnd(i, p, L, backFt, low, p.h, thorough); if (!r) continue; const top = Math.max(...r.path(L).pts.map(q => q.z)); add({ ...extra, name: `${name}, from the ground up`, at: p, azimuth: r.azimuth, path: r.path, back: r.back, apex: top, feed: r.feed, wireFt: L + (backFt ?? 0), supports: 1 }); done = true; break search; }
    if (backFt !== null) for (const [a, b] of pairs.flatMap(([a, b]) => [[a, b], [b, a]] as const)) {
      const S = Math.hypot(a.x - b.x, a.y - b.y, a.h - b.h), at = (x: number, rise = 1): Path => { const t = Math.min(1, Math.min(S - 2, x) / S), k = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: (a.h + (b.h - a.h) * t) * rise }, rest = x - (S - 2); return { closed: false, feedAt: backFt, pts: [{ x: a.x, y: a.y, z: a.h * rise - backFt }, { x: a.x, y: a.y, z: a.h * rise }, k, ...(rest > 0.5 ? [{ ...k, z: k.z - rest }] : [])] }; };
      if (S < 12 || L - S > 0.5 * L || !runOk(i, at(L * 1.02).pts, low, [a, b]) || !ropeOk(i, { x: a.x, y: a.y, z: a.h }, { x: b.x, y: b.y, z: b.h }, a)) continue;
      add({ ...extra, name: `${name}, between two supports`, at: a, second: b, azimuth: (((Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI) + 360) % 180, path: at, back: backFt, apex: Math.max(...at(L).pts.map(q => q.z)), feed: { x: a.x, y: a.y, z: a.h }, wireFt: L + backFt, supports: 2 }); done = true; break;
    }
    return done;
  };
  const endWhy = (name: string, L: number, backFt: number | null, lowBand: Band) => { const low = floorFt(i, lowBand), fits = (j: Input, q: Point, h: number, t = true) => !!fitEnd(j, q, L, backFt, low.ft, h, t); retry.push({ name, fits: q => fits(i, q, heightAt(i, q), false) }); return pts.length ? whyNot(i, pts[0], backFt === null ? 'wire' : 'wire and counterpoise', low, fits) : none; };
  for (const id of OCF.bands.filter(id => bands.some(b => b.id === id) || (id === '40' && bands.filter(b => ['20', '15', '10'].includes(b.id)).length > 1))) {
    const b = band(id), L = (0.985 * wavelength(b.f)) / 2 / FT, back = Math.round((0.05 * wavelength(b.f)) / FT), nm = `${b.label} end-fed half-wave`; if (!endFed('endfed', nm, [b], L, back, b)) no(nm, endWhy(nm, L, back, b));
  }
  // Random wires. At least a quarter wave on the lowest band, as every list of lengths advises.
  const want = i.random ?? { length: 'any', back: 'any' };
  if (want.length !== 'none') {
    const backs = want.back === 'coax' ? [null] : want.back === 'any' ? COUNTERPOISES : [want.back], quarter = (0.25 * wavelength(lowest.f)) / FT, tries = want.length === 'any' ? RANDOM.filter(L => L >= quarter * 0.98) : [want.length];
    const miss = tries.filter(L => !backs.filter(b => endFed('random', `${L} ft random wire, ${b === null ? 'coax only' : `${b} ft counterpoise`}`, [], L, b, lowest)).length); if (miss.length) { const nm = miss.length > 1 ? `Random wires of ${miss.slice(0, -1).join(', ')} and ${miss.at(-1)} ft` : `${miss[0]} ft random wire`, why = endWhy(nm, miss[0], backs[0], lowest); no(nm, miss.length > 1 ? `at ${miss[0]} ft, ${why.replace(/^its/, 'the')}` : why); }
  }
  // Full-wave loops. A side feed sends more power low, for distance; a bottom feed sends more of it up.
  const side = i.goal === 'dx', flat: Band[] = [];
  const loop = (b: Band, name: string, kind: NonNullable<Candidate['loop']>, L: number, r: LoopFit, posts: Point[]) => { const q = r.path(L); add({ kind: 'loop', loop: kind, name, tuned: [b], at: posts[0], ...(posts[1] ? { second: posts[1] } : {}), ...(posts[2] ? { rest: posts.slice(2) } : {}), azimuth: r.azimuth, angle: 0, split: 0.5, radials: 0, base: r.low, length: L, path: r.path, apex: r.top, feed: along(q, q.feedAt), wireFt: L, supports: posts.length }); };
  for (const b of focus) {
    const L = (1.025 * wavelength(b.f)) / FT, low = floorFt(i, b).ft; let fits = false;
    for (const p of pts) { const r = fitDelta(i, p, L, low, side); if (r) { loop(b, `${b.label} delta loop`, 'delta', L, r, [p]); fits = true; break; } }
    for (const [p, q] of pairs) { const r = fitSquare(i, p, q, L, low, side); if (r) { loop(b, `${b.label} upright square loop`, 'square', L, r, [p, q]); fits = true; break; } }
    if (!fits) flat.push(b);
  }
  if (flat.length) { const b = flat.reduce((p, q) => (q.f > p.f ? q : p)), L = (1.025 * wavelength(b.f)) / FT, low = floorFt(i, b), need = low.ft + 0.2 + FLAT * L * 1.03, nm = `Upright full-wave loop${flat.length > 1 ? 's' : ''} for ${flat.map(q => q.id).sort((p, q) => Number(q) - Number(p)).join(', ').replace(/, ([^,]*)$/, ' and $1')} m`; no(nm, !pts.length ? none : pts[0].h < need ? `${flat.length > 1 ? `even for ${b.label}, ` : ''}one needs a support about ${roundUp(need)} ft high, and ${pts[0].name} allows ${Math.round(pts[0].h)} ft` : `${flat.length > 1 ? `even for ${b.label}, ` : ''}${whyNot(i, pts[0], `triangle of ${Math.round(L)} ft of wire`, low, (j, q, h) => !!fitDelta(j, q, L, low.ft, side, h))}`); }
  if (pts.length < 3) { if (pts.length) no('Level full-wave loops', `they need three or four supports, and you have ${pts.length}`); }
  else {
    const sets: Point[][] = []; for (let m = 1; m < 1 << pts.length; m++) { const q = pts.filter((_, k) => m & (1 << k)); if (q.length === 3 || q.length === 4) sets.push(q); } let any = false; const levels = [...new Set([lowest, main])];
    for (const b of levels) { const L = (1.025 * wavelength(b.f)) / FT, low = floorFt(i, b).ft, best = sets.map(q => ({ q, r: fitLevel(i, q, L, low) })).filter(x => x.r).sort((x, y) => y.r!.low - x.r!.low || x.q.length - y.q.length)[0]; if (best) { loop(b, `${b.label} level loop`, 'level', L, best.r!, best.q); any = true; } }
    if (!any) no('Level full-wave loops', `the ropes between your supports leave no clear ring of ${levels.map(b => `${Math.round((1.025 * wavelength(b.f)) / FT)} ft`).join(' or ')} for ${levels.map(b => b.label).join(' or ')}`);
  }
  const GROUP: Partial<Record<Kind, string>> = { doublet: 'Doublets', random: 'Random wires', endfed: 'End-fed half-waves', matched: 'G5RV and ZS6BKW dipoles', loop: 'Full-wave loops', fan: 'Fan dipoles', vertical: 'Verticals', ocf: 'Off-center-fed dipoles' }, words = (b: string[]) => b.join(', ').replace(/, ([^,]*)$/, ' and $1');
  for (const kind of new Set(unbought.map(u => u.kind))) {
    const g = unbought.filter(u => u.kind === kind), same = g[0].buy.filter(b => g.every(u => u.buy.includes(b))), all = GROUP[kind] && g.length > 1 && !out.some(c => c.kind === kind);
    if (all && same.length) no(GROUP[kind]!, `all need ${words(same)}, but buying is switched off`); else for (const u of g) no(u.name, `it needs ${words(u.buy)}, but buying is switched off`);
  }
  const seen = new Set(out.map(c => c.name)), left = rejected.filter(r => !seen.has(r.name));
  return { candidates: out, rejected: left, moves: findMoves(i, retry.filter(r => left.some(q => q.name === r.name)).map(r => ({ ...r, name: r.name.startsWith('Doublets') ? `${missing[0]} ft doublet` : r.name.startsWith('Random wires') ? r.name.replace(/^Random wires of ([\d.]+).*/, '$1 ft random wire') : r.name }))) };
}
const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
/** Shortest shifts of one support, up to 40 ft, that let rejected antennas fit. */
function findMoves(i: Input, retry: { name: string; fits: (p: Point) => boolean }[]): Move[] {
  const tried: Move[] = [];
  for (const r of retry) search: for (let d = 2; d <= 40; d += 2) for (const p of i.points) for (let k = 0; k < 8; k++) {
    const q = step(p, k * 45, d), to = { ...p, h: heightAt(i, p), x: Math.round(q.x), y: Math.round(q.y) }; if (!inside(i, to.x, to.y) || (onRoof(i, to.x, to.y) && !onRoof(i, p.x, p.y)) || fallsOn(i, to, p.h) || i.obstacles.some(o => (o.kind === 'area' && within(o, to.x, to.y)) || (o.kind === 'tree' && Math.hypot(to.x - o.x, to.y - o.y) < 3))) continue;
    if (r.fits(to)) { if (!tried.some(m => m.support === p.name && m.x === to.x && m.y === to.y)) tried.push({ support: p.name, x: to.x, y: to.y, feet: d, toward: COMPASS[k], unlocks: retry.filter(o => o.fits(to)).map(o => o.name) }); break search; }
  }
  const out: Move[] = [], have = new Set<string>();
  for (const m of tried.sort((a, b) => b.unlocks.length / (b.feet + 8) - a.unlocks.length / (a.feet + 8))) if (out.length < 3 && m.unlocks.some(u => !have.has(u))) { out.push(m); m.unlocks.forEach(u => have.add(u)); }
  return out;
}

/** The antenna already up, as a candidate that is never fitted, tuned or ranked. */
export function mineCandidate(m: Mine): Candidate {
  const lens = [m.length * m.split, m.length * (1 - m.split)], legs = lens.map((l, k): M.Leg => ({ az: m.az[k], droop: (Math.asin(Math.max(-1, Math.min(1, (m.h - m.end[k]) / l))) * 180) / Math.PI, bendAt: null, bend: null })) as [M.Leg, M.Leg], ladder = isLadder(m.line), ocf = m.split !== 0.5;
  return { id: 'mine', kind: ocf ? 'ocf' : ladder ? 'doublet' : 'vee', name: `your ${Math.round(m.length)} ft ${ocf ? 'off-center-fed dipole' : ladder ? 'doublet' : 'dipole'}`, tuned: [], at: { name: 'Feedpoint', x: m.x, y: m.y, h: m.h }, azimuth: m.az[0], angle: 0, legs, split: m.split, radials: 0, base: 0, length: m.length, apex: m.h, feed: { x: m.x, y: m.y, z: m.h },
    lineFt: m.lineFt + (ladder ? m.tail : 0), sections: [...(ocf ? [{ ratio: OCF.ratio }] : []), { line: LINES[m.line], feet: m.lineFt }, ...(ladder && m.tail ? [{ line: LINES[m.coax], feet: m.tail }] : [])], lineIds: [m.line], needsWideTuner: false, buy: [], wireFt: m.length, supports: 1, effort: 0 };
}
/** Signs that the antenna was entered wrongly, or hangs somewhere it should not. */
export function mineIssues(i: Input): string[] {
  const m = i.mine; if (!m) return []; const c = mineCandidate(m), out = new Set<string>(), from = c.at;
  for (const k of [0, 1] as const) for (let s = 0; s <= legFeet(c, k); s += 1) {
    const q = alongLeg(c, k, s); if (!onLot(i, q.x, q.y)) out.add('It runs past the lot line.');
    if (i.house && within(i.house, q.x, q.y, 0) && q.z < i.house.h && !(within(i.house, m.x, m.y) && s < 8)) out.add('It passes through the house, so a height or direction is off.');
    for (const o of i.obstacles) if (!obstacleOk(o, q, from)) { if (o.kind === 'power') out.add(`It is close enough to ${o.name} to fall within ${POWER_GAP} ft of it. Treat that as urgent.`); else if (o.kind === 'building' && q.z < o.h) out.add(`It passes through ${o.name}, so a height or direction is off.`); }
  }
  return [...out];
}

const meters = (l: [M.Leg, M.Leg]) => l.map(q => ({ ...q, bendAt: q.bendAt === null ? null : q.bendAt * FT })) as [M.Leg, M.Leg];
/** The NEC model for one candidate at one frequency. length in feet. */
export function buildModel(c: Candidate, f: number, density: number, length = c.length): M.Model {
  const L = length * FT, apex = c.apex * FT;
  if (c.path) { const p = c.path(length); return M.pathModel({ f, density, name: c.name, closed: p.closed, feedAt: p.feedAt * FT, counter: c.backIs && (c.backIs === 'coax' ? 'coax' : 'radial'), pts: p.pts.map((q): M.Vec => [(q.x - c.feed.x) * FT, (q.y - c.feed.y) * FT, q.z * FT]) }); }
  if (c.fan) return { ...M.fan({ f, density, apex, gap: M.fanGap(c.tuned[0].f) * FT, dipoles: [{ length: L, legs: meters(c.legs!) }, ...c.fan.map(d => ({ length: d.length * FT, legs: meters(d.legs) }))] }), name: c.name };
  if (c.kind === 'vertical') return rotate(M.elevatedVertical({ f, density, height: L, radial: 0.25 * wavelength(c.tuned[0].f), base: c.base * FT, radials: c.radials, ...(c.topAz === undefined ? {} : { top: { length: L - (c.apex - c.base) * FT, az: c.topAz - c.azimuth, droop: TOP_DROOP } }) }), c.azimuth);
  if (c.legs) return { ...M.bentDipole({ f, density, length: L, split: c.split, apex, legs: meters(c.legs) }), name: c.name };
  return M.dipole({ f, density, azimuth: c.azimuth, length: L, height: apex, slope: c.angle });
}
/** The same antenna if what holds it up is really rise times as high. The wire keeps its length, and ends tied off low stay where they are. */
export function atHeight(c: Candidate, rise: number, length = c.length): Candidate {
  if (rise === 1) return c;
  if (c.path) { const lay = c.path, path: Lay = L => lay(L, rise), p = path(length); return { ...c, path, feed: along(p, p.feedAt), apex: Math.max(...p.pts.map(q => q.z)) }; }
  if (c.kind === 'vertical') return c.topAz === undefined ? c : { ...c, apex: Math.min(c.apex * rise, c.base + 0.98 * length) }; // a straight one stands below its support's top
  if (c.kind === 'sloper') { const s = Math.sin(rad(c.angle)), top = c.apex + (length / 2) * s, low = c.apex - (length / 2) * s, t = Math.min(1, (top * rise - low) / length), apex = low + (length / 2) * t; return { ...c, angle: (Math.asin(t) * 180) / Math.PI, apex, feed: { ...c.feed, z: apex } }; }
  const apex = c.apex * rise, lean = (l: M.Leg, len: number): M.Leg => (c.second ? { ...l, droop: (Math.asin(Math.sin(rad(l.droop)) * rise) * 180) / Math.PI } : relean(l, len, c.apex, apex)), legs = c.legs!.map((l, k) => lean(l, legFeet(c, k as 0 | 1, length))) as [M.Leg, M.Leg];
  // A fan's shorter wires are tied off to follow the longest.
  return { ...c, apex, feed: { ...c.feed, z: apex }, legs, ...(c.fan ? { fan: c.fan.map(d => ({ ...d, legs: d.legs.map((l, k) => ({ ...l, droop: Math.max(-80, Math.min(80, l.droop + legs[k].droop - c.legs![k].droop)) })) as [M.Leg, M.Leg] })) } : {}) };
}
/** Length of one leg in feet. */
export const legFeet = (c: Candidate, k: 0 | 1, length = c.length) => length * (k ? 1 - c.split : c.split);
/** Feet of wire past the mast top on an inverted-L. */
export const topFeet = (c: Candidate, length = c.length) => (c.topAz === undefined ? 0 : length - (c.apex - c.base));
/** Position s feet along a leg from the feedpoint, in yard coordinates. */
export const alongLeg = (c: Candidate, k: 0 | 1, s: number): P3 => legAt(c.legs![k], s, c.feed);
const rotate = (m: M.Model, az: number): M.Model => { const s = Math.sin(rad(az)), k = Math.cos(rad(az)), r = (v: M.Vec): M.Vec => [v[0] * k + v[1] * s, -v[0] * s + v[1] * k, v[2]]; return { ...m, wires: m.wires.map(w => ({ ...w, a: r(w.a), b: r(w.b) })) }; };
/** Wires in yard coordinates, in feet, for the drawings and tests. */
export function layout(c: Candidate, length = c.length) { const m = buildModel(c, (c.tuned[0] ?? band('40')).f, 200, length); return m.wires.map(w => ({ role: w.role, a: { x: c.feed.x + w.a[0] / FT, y: c.feed.y + w.a[1] / FT, z: w.a[2] / FT }, b: { x: c.feed.x + w.b[0] / FT, y: c.feed.y + w.b[1] / FT, z: w.b[2] / FT } })); }
