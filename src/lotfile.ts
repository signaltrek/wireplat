/** Lots as files, and the check every saved lot passes on its way in. A file may be old, damaged, edited by hand or not ours at all. */
import { BANDS } from './bands.ts'; import { GROUNDS, LINES } from './data.ts'; import { isLadder, RANDOM, COUNTERPOISES, type Input } from './candidates.ts'; import { settle, type Corner } from './shape.ts';
export const FORMAT = 1, MAX_BYTES = 200_000;
export type Lot = { input: Input; metric: boolean };
/** The message is written for the person who opened the file. */
export class NotALot extends Error {}
type Bag = Record<string, unknown>;
const WEIGHTS: Input['weights'] = { coverage: 2, performance: 3, simplicity: 1, purchases: 1, visibility: 1 };
const no = (what: string): never => { throw new NotALot(`This file is damaged or was changed: ${what}. Your lot was left as it was.`); };
const bag = (v: unknown, what: string): Bag => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Bag) : no(`${what} is missing`)), list = (v: unknown, what: string, max: number): unknown[] => (!Array.isArray(v) ? no(`${what} are missing`) : v.length > max ? no(`it has more than ${max} ${what}`) : v);
/** Any ordinary number passes, even one the form will complain about: that is the form's job. */
const num = (v: unknown, what: string, lo = -5000, hi = 5000): number => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : no(`${what} is not a sensible number`));
const maybe = (v: unknown, what: string) => (v === null || v === undefined ? null : num(v, what, 0)), text = (v: unknown, what: string, max: number) => { if (typeof v !== 'string') return no(`${what} is missing`); const s = v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, max); return s || no(`${what} is empty`); };
const one = <T>(v: unknown, of: readonly T[], what: string): T => (of.includes(v as T) ? (v as T) : no(`${what} is not one Wireplat knows`)), yes = (v: unknown, or: boolean) => (typeof v === 'boolean' ? v : or);
/** Sizes come from the corners when there are corners, so the two can never disagree. */
function box(q: Bag, what: string, x = num(q.x, `the place of ${what}`), y = num(q.y, `the place of ${what}`)) {
  const b: { x: number; y: number; w: number; d: number; shape?: Corner[] } = { x, y, w: num(q.w, `the size of ${what}`, 0.1), d: num(q.d, `the size of ${what}`, 0.1) }; if (q.shape === undefined || q.shape === null) return b;
  const s = list(q.shape, `corners for ${what}`, 60).map(c => { const p = list(c, `corners for ${what}`, 2); return [num(p[0], `a corner of ${what}`), num(p[1], `a corner of ${what}`)] as Corner; }); if (s.length < 3) no(`${what} has fewer than 3 corners`); b.shape = s; settle(b); if (!(b.w > 0.1 && b.d > 0.1)) no(`${what} has no width`); return b;
}
/** Builds a new lot from the parts it knows. Anything else in the file is dropped. */
export function clean(raw: unknown): Input {
  const q = bag(raw, 'the lot'), y = box(bag(q.yard, 'the lot size'), 'the lot', 0, 0), at = bag(q.entry, 'the station'), coaxes = Object.keys(LINES).filter(l => !isLadder(l)), coax = one(q.coax ?? 'rg8x', coaxes, 'the coax');
  const points = list(q.points, 'supports', 4).map((v, k) => { const p = bag(v, `support ${k + 1}`), name = text(p.name, `the name of support ${k + 1}`, 16); return { name, x: num(p.x, `the place of ${name}`), y: num(p.y, `the place of ${name}`), h: num(p.h, `the height of ${name}`) }; }); if (!points.length) no('it has no support');
  const obstacles = list(q.obstacles ?? [], 'trees, sheds and lines', 12).map(v => { const o = bag(v, 'something on the lot'), kind = one(o.kind, ['tree', 'building', 'power', 'area'] as const, 'something on the lot'), name = text(o.name, `the name of a ${kind === 'power' ? 'power line' : kind}`, 20), flat = kind === 'building' || kind === 'area', n = (f: string) => num(o[f] ?? 0, `a number for ${name}`);
    return { kind, name, h: n('h'), r: n('r'), x2: n('x2'), y2: n('y2'), ...(flat ? box(o, name) : { x: n('x'), y: n('y'), w: 0, d: 0 }) }; });
  const h = q.house ? bag(q.house, 'the house') : null, m = q.mine ? bag(q.mine, 'your antenna') : null, two = (v: unknown, what: string): [number, number] => { const l = list(v, what, 2); return [num(l[0], what), num(l[1], what)]; }, lines = Object.keys(LINES);
  const known = BANDS.map(b => b.id), picked = list(q.bands, 'bands', 40), bands = known.filter(b => picked.includes(b)), main = bands.includes(q.mainBand as string) ? (q.mainBand as string) : bands[0] ?? '', w = (q.weights ?? {}) as Bag, r = q.random ? bag(q.random, 'the random wire choice') : null;
  return {
    yard: { w: y.w, d: y.d, ...(y.shape ? { shape: y.shape } : {}) }, house: h ? { ...box(h, 'the house'), h: num(h.h, 'the roof height') } : null, obstacles, points, entry: { x: num(at.x, 'the place of the station'), y: num(at.y, 'the place of the station') },
    mine: m ? { length: num(m.length, 'the length of your antenna'), split: num(m.split, 'the feedpoint of your antenna', 0.05, 0.95), x: num(m.x, 'the place of your antenna'), y: num(m.y, 'the place of your antenna'), h: num(m.h, 'the height of your antenna'), az: two(m.az, 'directions for your antenna'), end: two(m.end, 'end heights for your antenna'), line: one(m.line, lines, 'the feedline of your antenna'), lineFt: num(m.lineFt, 'the feedline of your antenna'), tail: num(m.tail ?? 0, 'the feedline of your antenna'), coax: one(m.coax ?? 'rg8x', coaxes, 'the coax of your antenna') } : null,
    heightLimit: num(q.heightLimit, 'the height limit'), clearance: num(q.clearance, 'the lowest wire height'), bands, mainBand: main, goal: one(q.goal, ['dx', 'regional', 'general'] as const, 'the goal'), bearing: q.bearing === null || q.bearing === undefined ? null : one(q.bearing, [0, 45, 90, 135, 180, 225, 270, 315], 'the favored direction'), ground: one(q.ground, ['unsure', ...Object.keys(GROUNDS)], 'the soil'),
    line: one(q.line, lines, 'the feedline'), lineFt: maybe(q.lineFt, 'the feedline length'), tail: num(q.tail ?? 0, 'the coax length', 0), coax, watts: num(q.watts ?? 100, 'the power', 0, 100_000), tuner: one(q.tuner, ['none', 'internal', 'wide'] as const, 'the tuner'), balun: yes(q.balun, false), wireFt: maybe(q.wireFt, 'the wire on hand'), canBuy: yes(q.canBuy, true),
    weights: Object.fromEntries(Object.entries(WEIGHTS).map(([k, v]) => [k, w[k] === undefined ? v : num(w[k], 'what matters most', 0, 3)])) as Input['weights'],
    ...(r ? { random: { length: one(r.length, ['any', 'none', ...RANDOM], 'the random wire length'), back: one(r.back, ['any', 'coax', ...COUNTERPOISES], 'the counterpoise') } } : {}), ...(Array.isArray(q.own) ? { own: [2, 9, 49].filter(n => (q.own as unknown[]).includes(n)) } : {}),
  };
}
export const write = (l: Lot, version: string) => `${JSON.stringify({ wireplat: FORMAT, madeWith: version, about: 'A lot saved by Wireplat, https://w5kv.com. Lengths are in feet.', metric: l.metric, lot: l.input }, null, 1)}\n`;
export function read(s: string): Lot {
  let q: Bag; try { q = JSON.parse(s.replace(/^\uFEFF/, '')); } catch { throw new NotALot('That is not a Wireplat lot file. Your lot was left as it was.'); }
  if (!q || typeof q !== 'object' || typeof q.wireplat !== 'number') throw new NotALot('That is not a Wireplat lot file. Your lot was left as it was.'); if (q.wireplat > FORMAT) throw new NotALot('That file was saved by a newer Wireplat than this one. Your lot was left as it was.'); return { input: clean(q.lot), metric: q.metric === true };
}
/** Local date, so a file saved in the evening is not dated tomorrow. */
export const fileName = (d = new Date()) => `wireplat-lot-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
