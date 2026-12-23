/** Puts two finished plans side by side. No simulation here: every number was already checked in its own plan. */
import { band, type Band } from './bands.ts'; import { GROUNDS, LINES } from './data.ts'; import type { Input } from './candidates.ts'; import type { Assessed, Plan, Stress } from './planner.ts';
export type Best = { name: string; net: number; swr: number };
export type Row = { band: Band; was: Best | null; now: Best | null; /** dB, for the chosen goal and after line loss. Null when either plan has nothing on the band, or the goal differs. */ diff: number | null };
export type Comparison = { changes: string[]; best: Row[]; same: { name: string; rows: Row[]; gone: string } | null; opened: string[]; closed: string[]; first: [string, string]; words: string; comparable: boolean };
/** Smallest difference worth mentioning as one: about what an ear can tell. */
export const AUDIBLE = 1;
const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'], ft = (v: number) => `${Number(v.toFixed(1))} ft`, list = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`);
const TUNER = { none: 'no tuner', internal: 'a built-in tuner', wide: 'a wide-range tuner' }, GOAL = { dx: 'long distance', regional: 'regional', general: 'a bit of both' };
/** What differs between two descriptions of a station, in plain words. */
export function changes(a: Input, b: Input): string[] {
  const o: string[] = [], same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  for (const p of b.points) { const q = a.points.find(x => x.name === p.name); if (!q) { o.push(`${p.name} added, ${ft(p.h)} high`); continue; } if (Math.abs(p.h - q.h) > 0.01) o.push(`${p.name} ${ft(p.h)} high instead of ${ft(q.h)}`); const d = Math.hypot(p.x - q.x, p.y - q.y); if (d > 0.5) o.push(`${p.name} moved ${Math.round(d)} ft ${COMPASS[(Math.round((Math.atan2(p.x - q.x, p.y - q.y) * 180) / Math.PI / 45) + 8) % 8]}`); }
  for (const q of a.points) if (!b.points.some(p => p.name === q.name)) o.push(`${q.name} removed`);
  if (a.line !== b.line) o.push(`${LINES[b.line].label} instead of ${LINES[a.line].label}`); else if (a.lineFt !== b.lineFt || a.tail !== b.tail) o.push('a different amount of feedline');
  if (a.coax !== b.coax && b.coax !== b.line) o.push(`${LINES[b.coax].label} for the coax instead of ${LINES[a.coax].label}`);
  if (a.tuner !== b.tuner) o.push(`${TUNER[b.tuner]} instead of ${TUNER[a.tuner]}`); if (a.balun !== b.balun || !same([...(a.own ?? [])].sort(), [...(b.own ?? [])].sort())) o.push('different baluns on hand');
  if (!same([a.bands, a.mainBand], [b.bands, b.mainBand])) o.push('different bands'); if (a.goal !== b.goal) o.push(`aimed at ${GOAL[b.goal]} instead of ${GOAL[a.goal]}`); if (a.bearing !== b.bearing) o.push('a different direction to favor');
  if (a.ground !== b.ground) o.push(`soil: ${(GROUNDS[b.ground]?.label ?? 'not sure').toLowerCase()}`); if (a.heightLimit !== b.heightLimit && !b.points.some(p => p.h === b.heightLimit && a.points.some(q => q.name === p.name && q.h !== p.h))) o.push(`a height limit of ${ft(b.heightLimit)} instead of ${ft(a.heightLimit)}`); if (a.clearance !== b.clearance) o.push(`the lowest wire at ${ft(b.clearance)} instead of ${ft(a.clearance)}`);
  if (!same(a.random ?? null, b.random ?? null)) o.push('a different random wire choice'); if (a.wireFt !== b.wireFt) o.push('a different amount of wire on hand'); if (a.canBuy !== b.canBuy) o.push(b.canBuy ? 'buying parts allowed' : 'no buying'); if (a.watts !== b.watts) o.push(`${b.watts} W instead of ${a.watts} W`);
  if (!same([a.yard, a.house, a.obstacles, a.entry], [b.yard, b.house, b.obstacles, b.entry])) o.push('changes to the lot'); return o;
}
const on = (a: Assessed | null | undefined, id: string): Best | null => { const r = a?.bands.find(q => q.band.id === id && q.covered); return r ? { name: a!.c.name, net: r.net, swr: r.swr } : null; };
const lead = (p: Plan, id: string) => p.picks.map(a => on(a, id)).reduce<Best | null>((a, b) => (b && (!a || b.net > a.net) ? b : a), null);
/** Every antenna that works. Random wires count as one, because plans list most of them together. */
const fits = (p: Plan) => [...new Set([...p.picks.map(a => a.c.name), ...p.others.filter(o => o.fits).map(o => o.name)].map(n => (/random wire/i.test(n) ? 'random wires' : n)))];
/** follow is an antenna from the first plan to look for in the second by name. */
export function compare(a: { input: Input; plan: Plan }, b: { input: Input; plan: Plan }, follow?: Assessed): Comparison {
  const comparable = a.input.goal === b.input.goal && a.input.bearing === b.input.bearing, ids = [...new Set([...a.input.bands, ...b.input.bands])].map(band).sort((p, q) => p.f - q.f), row = (x: Band, was: Best | null, now: Best | null): Row => ({ band: x, was, now, diff: comparable && was && now ? now.net - was.net : null });
  const best = ids.map(x => row(x, lead(a.plan, x.id), lead(b.plan, x.id))), was = fits(a.plan), now = fits(b.plan), then = follow && (b.plan.picks.find(p => p.c.name === follow.c.name) ?? b.plan.kept);
  const same = follow ? { name: follow.c.name, rows: then ? ids.map(x => row(x, on(follow, x.id), on(then, x.id))) : [], gone: then ? '' : b.plan.others.find(o => o.name === follow.c.name || follow.c.name.startsWith(o.name))?.reason ?? 'It does not come up in the changed plan.' } : null;
  return { changes: changes(a.input, b.input), best, same, opened: now.filter(n => !was.includes(n)), closed: was.filter(n => !now.includes(n)), first: [a.plan.picks[0]?.c.name ?? '', b.plan.picks[0]?.c.name ?? ''], words: words(best, b.input, comparable), comparable };
}
function words(rows: Row[], i: Input, comparable: boolean): string {
  if (!comparable) return 'The two plans aim at different things, so their gains cannot be compared. Which antennas they choose still can.';
  const say = (r: Row) => `${Math.abs(r.diff!).toFixed(1)} dB ${r.diff! > 0 ? 'stronger' : 'weaker'}`, big = (r: Row) => Math.abs(r.diff!) >= AUDIBLE, main = rows.find(r => r.band.id === i.mainBand), o: string[] = [];
  if (main && main.diff !== null) o.push(big(main) ? `On ${main.band.label}, your main band, the best signal gets ${say(main)}.` : `On ${main.band.label}, your main band, the best signal changes by ${Math.abs(main.diff).toFixed(1)} dB, which is too little to hear.`);
  const rest = rows.filter(r => r !== main && r.diff !== null && big(r)).sort((p, q) => Math.abs(q.diff!) - Math.abs(p.diff!)); if (rest.length) o.push(`${list(rest.map(r => `${r.band.label} gets ${say(r)}`))}.`); else if (rows.some(r => r !== main && r.diff !== null)) o.push('No other band changes by as much as 1 dB.');
  const gain = rows.filter(r => !r.was && r.now).map(r => r.band.label), lose = rows.filter(r => r.was && !r.now).map(r => r.band.label); if (gain.length) o.push(`${list(gain)} ${gain.length > 1 ? 'become' : 'becomes'} usable.`); if (lose.length) o.push(`${list(lose)} would no longer be covered.`); return o.join(' ');
}
export type Spread = { band: Band; planned: number; swr: number; low: number; high: number; swrLow: number; swrHigh: number; /** What moves it most, if anything does by half a decibel. */ about: 'height' | 'wire' | 'soil' | null; /** Cases in which the band stops counting. */ fails: string[]; /** Cases too low to model. */ unknown: string[] };
/** One antenna's part of the guess test, band by band. */
export function spread(s: Stress, a: Assessed, pick: number): Spread[] {
  return a.bands.flatMap((r, b) => {
    if (!r.covered) return []; const all = s.cases.map(c => ({ c, v: c.bands[pick][b] })), got = all.filter(q => q.v !== null), nets = [r.net, ...got.map(q => q.v!.net)], swrs = [r.swr, ...got.map(q => q.v!.swr)], most = got.reduce<{ d: number; about: Spread['about'] }>((m, q) => { const d = Math.abs(q.v!.net - r.net); return d > m.d ? { d, about: q.c.about } : m; }, { d: 0, about: null });
    return [{ band: r.band, planned: r.net, swr: r.swr, low: Math.min(...nets), high: Math.max(...nets), swrLow: Math.min(...swrs), swrHigh: Math.max(...swrs), about: most.d >= 0.5 ? most.about : null, fails: got.filter(q => !q.v!.covered).map(q => q.c.label), unknown: all.filter(q => q.v === null).map(q => q.c.label) }];
  });
}
/** Whether the first choice survives the guesses. */
export function verdict(s: Stress): { first: string; holds: boolean; rivals: { name: string; when: string[] }[] } {
  const first = s.planned[0], rivals: { name: string; when: string[] }[] = []; for (const c of s.cases) if (c.order[0] !== first) { const r = rivals.find(x => x.name === c.order[0]); if (r) r.when.push(c.label); else rivals.push({ name: c.order[0], when: [c.label] }); } return { first, holds: !rivals.length, rivals };
}
