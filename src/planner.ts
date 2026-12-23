/** Screens, tunes, checks and ranks candidates. Deterministic: same input, same answer. */
import * as M from './model.ts'; import * as G from './gates.ts'; import { evaluate, chain, isRun, type Solve } from './evaluate.ts'; import { band, type Band } from './bands.ts'; import { GROUNDS } from './data.ts'; import { swr } from './line.ts'; import { db, undb } from './units.ts'; import type { NecResult, Z, GainPoint } from './nec-output.ts';
import { generate, buildModel, atHeight, MATCHED, TRANSFORMER, groundOf, mineCandidate, fallsOn, penned, lineDist, POWER_GAP, type Candidate, type Input, type Rejection, type Weights, type Move } from './candidates.ts';
export type Match = 'direct' | 'tuner' | 'hard' | 'no';
export type BandResult = {
  band: Band; covered: boolean; match: Match; z: Z; zStation: Z; swr: number; lossDb: number; /** Loss in each length of line, antenna end first. */ parts: number[]; /** Highest RMS voltage on each, for 1 W. */ volts: number[];
  low: number; high: number; best: number; bestBearing: number; toward: number | null; peak: number; peakElevation: number;
  /** The gain measure used for ranking, after line loss, in dBi. */
  net: number; status?: 'pass' | 'sensitive' | 'fail'; checks?: G.Check[]; range?: [number, number]; sweep?: { f: number; swr: number }[]; pattern?: GainPoint[]; deck?: string;
};
export type Assessed = { c: Candidate; length: number; bands: BandResult[]; refined: boolean; failed?: string };
export type Score = { coverage: number; performance: number; simplicity: number; purchases: number; visibility: number; total: number };
export type Pick = Assessed & { score: Score; titles: string[]; why: string[]; tradeoffs: string[] };
export type Plan = { picks: Pick[]; /** The antenna already up, checked the same way but never ranked. */
  mine: Assessed | null; /** fits: it works here but ranked lower. */
  others: (Rejection & { fits: boolean })[]; notices: string[]; moves: Move[]; simulations: number; considered: number; /** One antenna followed by name from another plan, checked like a pick even if it is not one. */ kept: Assessed | null };
export const LIMITS = { directSwr: 2, internalSwr: 3, wideSwr: 10, hardSwr: 100, maxLossDb: 3, fullScaleDb: 8, picks: 6 };
export const CRITERIA: { id: keyof Weights; label: string; help: string }[] = [
  { id: 'coverage', label: 'Band coverage', help: 'Share of your bands it works on. Your main band counts double.' },
  { id: 'performance', label: 'Signal', help: 'Gain for your goal after line loss, compared with the best antenna on each band.' },
  { id: 'simplicity', label: 'Easy to put up', help: 'Fewer supports, tie-offs, radials and band changes by hand.' },
  { id: 'purchases', label: 'Little to buy', help: 'Uses the feedline, tuner and wire you already have.' },
  { id: 'visibility', label: 'Hard to see', help: 'Less wire in the air.' },
];
const bearing = (phi: number) => (450 - phi) % 360, gap = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
/** Mean of linear gain; weight by solid angle so the many points near the zenith do not dominate. */
const mean = (p: GainPoint[]) => { let s = 0, w = 0; for (const q of p) { const k = Math.cos((q.elevation * Math.PI) / 180); s += k * undb(q.gain); w += k; } return db(s / w); };
export function measures(r: NecResult, toBearing: number | null) {
  const all = r.pattern.filter(p => p.phi < 360), low = all.filter(p => p.elevation >= 5 && p.elevation <= 25), b = low.reduce((a, p) => (p.gain > a.gain ? p : a)), k = all.reduce((a, p) => (p.gain > a.gain ? p : a));
  return { low: mean(low), high: mean(all.filter(p => p.elevation >= 45 && p.elevation < 90)), best: b.gain, bestBearing: bearing(b.phi), peak: k.gain, peakElevation: k.elevation, toward: toBearing === null ? null : mean(low.filter(p => gap(bearing(p.phi), toBearing) <= 20)) };
}
const goalGain = (m: { low: number; high: number; toward: number | null }, i: Input) => { const dx = m.toward ?? m.low; return i.goal === 'dx' ? dx : i.goal === 'regional' ? m.high : (dx + m.high) / 2; };
export function matchOf(s: number, loss: number, tuner: Input['tuner'], z: Z): Match {
  if (loss > LIMITS.maxLossDb) return 'no'; if (s <= LIMITS.directSwr) return 'direct';
  if (tuner !== 'none' && s <= LIMITS.internalSwr) return 'tuner'; if (tuner !== 'wide') return 'no';
  return s <= LIMITS.wideSwr ? 'tuner' : s <= LIMITS.hardSwr && z.r >= 2 ? 'hard' : 'no';
}
function judge(c: Candidate, i: Input, b: Band, r: NecResult): BandResult {
  const z = r.points[0].z, m = measures(r, i.bearing), s = chain(z, b.f, c.sections), v = swr(s.zIn), match = matchOf(v, s.lossDb, c.needsWideTuner ? 'wide' : i.tuner, s.zIn);
  return { band: b, covered: match !== 'no', match, z, zStation: s.zIn, swr: v, lossDb: s.lossDb, parts: s.parts, volts: s.volts, ...m, net: goalGain(m, i) - s.lossDb };
}
/** A guess that could be wrong, by how much, and what that does. rise: height of every support; wire: length of every wire. */
export type Nudge = { id: string; about: 'height' | 'wire' | 'soil'; label: string; rise?: number; wire?: number; ground?: string };
export const CASES: Nudge[] = [
  { id: 'low', about: 'height', label: 'Supports 10% lower', rise: 0.9 }, { id: 'high', about: 'height', label: 'Supports 10% higher', rise: 1.1 },
  { id: 'short', about: 'wire', label: 'Wire 2% shorter', wire: 0.98 }, { id: 'long', about: 'wire', label: 'Wire 2% longer', wire: 1.02 },
  { id: 'poor', about: 'soil', label: 'Very poor soil', ground: 'veryPoor' }, { id: 'rich', about: 'soil', label: 'Very good soil', ground: 'veryGood' },
];
/** bands follows the picks and their bands in order. Null: too low to model in that case. */
export type Stress = { planned: string[]; cases: (Nudge & { order: string[]; bands: (BandResult | null)[][] })[] };
export type Progress = (p: { stage: string; done: number; total: number }) => void;
export class Cancelled extends Error {}
/** Nothing more can be simulated: stopped by the user, or the solver never loaded. A single failed simulation is not fatal. */
const fatal = (e: unknown) => e instanceof Cancelled || (e as Error)?.name === 'SolverUnavailable';
export class Planner {
  simulations = 0; private cache = new Map<string, NecResult>(); private assessed: Assessed[] = []; private rejected: Rejection[] = []; private moves: Move[] = []; private raw: Solve; private input!: Input; private stop = false; private mine: Assessed | null = null; private mineError = ''; private keep = ''; private weights!: Weights; /** Random wires that work on none of the bands. */ private dud: string[] = []; private lanes: number; private going = new Map<string, Promise<NecResult>>();
  /** lanes is how many simulations the solver can run at once. The answer does not depend on it. */
  constructor(solve: Solve, lanes = 1) { this.raw = solve; this.lanes = lanes; }
  cancel() { this.stop = true; }
  private solve: Solve = async deck => {
    if (this.stop) throw new Cancelled(); const hit = this.cache.get(deck); if (hit) return hit;
    const same = this.going.get(deck); if (same) return same; this.simulations++;
    const job = this.raw(deck).then(r => { if (this.cache.size > 600) this.cache.delete(this.cache.keys().next().value!); this.cache.set(deck, r); return r; }).finally(() => this.going.delete(deck)); this.going.set(deck, job); return job;
  };
  /** Runs jobs side by side and hands back their results in order. After an error no new job starts, and the ones under way are waited for. */
  private async each<T, R>(items: T[], job: (x: T, k: number) => Promise<R>): Promise<R[]> {
    const out: R[] = []; let next = 0, bad: { e: unknown } | null = null;
    await Promise.all(Array.from({ length: Math.min(this.lanes, items.length) }, async () => { while (next < items.length && !bad) { const k = next++; try { out[k] = await job(items[k], k); } catch (e) { bad ??= { e }; } } }));
    if (bad) throw (bad as { e: unknown }).e; return out;
  }
  private deck(c: Candidate, length: number, b: Band, density = M.NORMAL, pattern = true) { return M.deck(buildModel(c, b.f, density, length), { ground: groundOf(this.input), freqs: { start: b.f }, pattern: pattern ? M.UPPER : null }); }
  /** Finds the wire length: resonance for single-band antennas and fans, best overall match for those that work on harmonics. */
  private async tune(c: Candidate): Promise<{ c: Candidate; length: number }> {
    const as = (length: number) => ({ c, length });
    if (c.kind === 'ocf') return as(await this.tuneMatch(c, [0.985, 1, 1.015, 1.03])); if (c.kind === 'endfed') return as(await this.tuneMatch(c, [0.98, 0.99, 1, 1.012])); if (c.kind === 'fan') return this.tuneFan(c); if (c.kind === 'matched') return this.tuneMatched(c);
    const b = c.tuned[0]; if (!b || c.needsWideTuner) return as(c.length); return as(await this.resonate(c.length, async len => (await this.solve(this.deck(c, len, b, M.NORMAL, false))).points[0].z.x));
  }
  private async resonate(start: number, x: (len: number) => Promise<number>): Promise<number> {
    // Bounded secant search for zero reactance: at most six solves, never far from a half wave.
    const lo = start * 0.93, hi = start * 1.07; let a = start, q = a * 1.015, xa = await x(a), xq = await x(q);
    for (let n = 0; n < 4 && Math.abs(xq) > 1; n++) { const next = Math.min(hi, Math.max(lo, q - (xq * (q - a)) / (xq - xa || 1e-9))); if (Math.abs(next - q) < 1e-4) break; a = q; xa = xq; q = next; xq = await x(q); }
    return Math.abs(xq) < Math.abs(xa) ? q : a;
  }
  /** Four trial lengths; keeps the one with the lowest weighted SWR at the radio over the wanted bands. */
  private async tuneMatch(c: Candidate, factors: number[]): Promise<number> {
    const i = this.input; let best = c.length, cost = Infinity;
    for (const k of factors) { let sum = 0; for (const id of i.bands) { const b = band(id), z = (await this.solve(this.deck(c, c.length * k, b, M.NORMAL, false))).points[0].z; sum += weightOf(i, b) * Math.min(6, swr(chain(z, b.f, c.sections).zIn)); } if (sum < cost - 1e-6) { cost = sum; best = c.length * k; } }
    return best;
  }
  /** Each wire of a fan in turn, longest first, then all again because they affect each other a little. */
  private async tuneFan(c: Candidate): Promise<{ c: Candidate; length: number }> {
    let L = c.length, fan = c.fan!; const x = async (d: Candidate, len: number, b: Band) => (await this.solve(this.deck(d, len, b, M.NORMAL, false))).points[0].z.x;
    for (let round = 0; round < 2; round++) { L = await this.resonate(L, len => x({ ...c, fan }, len, c.tuned[0])); for (let k = 0; k < fan.length; k++) { const at = (len: number) => fan.map((d, q) => (q === k ? { ...d, length: len } : d)); fan = at(await this.resonate(fan[k].length, len => x({ ...c, fan: at(len) }, L, fan[k].band))); } }
    return { c: { ...c, fan }, length: L };
  }
  /** Published wire lengths, each with the ladder line a little shorter and longer. The line needs no simulation. */
  private async tuneMatched(c: Candidate): Promise<{ c: Candidate; length: number }> {
    const i = this.input, lad = c.sections[0]; if (!isRun(lad)) return { c, length: c.length }; let best = { c, length: c.length }, cost = Infinity;
    for (const length of MATCHED.find(m => c.name.startsWith(m.name))!.wire) {
      const zs: Z[] = []; for (const id of i.bands) zs.push((await this.solve(this.deck(c, length, band(id), M.NORMAL, false))).points[0].z);
      for (const k of [1, 0.98, 1.02, 0.96, 1.04]) { const feet = Math.round(lad.feet * k * 10) / 10, sections = [{ ...lad, feet }, ...c.sections.slice(1)], sum = i.bands.reduce((t, id, q) => t + weightOf(i, band(id)) * Math.min(6, swr(chain(zs[q], band(id).f, sections).zIn)), 0); if (sum < cost - 1e-6) { cost = sum; best = { c: { ...c, sections, lineFt: c.lineFt - lad.feet + feet }, length }; } }
    }
    return best;
  }
  async run(i: Input, progress: Progress = () => {}, keep = ''): Promise<Plan> {
    this.input = i; this.keep = keep; this.stop = false; this.simulations = 0; const g = generate(i); this.rejected = g.rejected; this.moves = g.moves; this.assessed = [];
    const bands = i.bands.map(band);
    let done = 0;
    const tried = await this.each(g.candidates, async (first): Promise<Assessed | Rejection> => {
      try {
        const { c, length } = await this.tune(first), rs: BandResult[] = [];
        for (const b of bands) if (G.geometryChecks(buildModel(c, b.f, M.NORMAL, length), b.f, groundOf(i)).every(k => k.ok)) rs.push(judge(c, i, b, await this.solve(this.deck(c, length, b))));
        return rs.some(r => r.covered) ? { c, length, bands: rs, refined: false } : { name: c.name, reason: noBand(rs, i, c) };
      } catch (e) { if (fatal(e)) throw e; return { name: first.name, reason: `The simulation failed: ${(e as Error).message}.` }; } finally { progress({ stage: `Tried ${first.name}`, done: ++done, total: g.candidates.length + 3 }); }
    });
    for (const t of tried) if ('c' in t) this.assessed.push(t); else this.rejected.push(t); this.dud = g.candidates.filter((c, k) => c.kind === 'random' && !('c' in tried[k])).map(c => c.name);
    this.mine = null; this.mineError = '';
    if (i.mine) {
      progress({ stage: 'Simulating the antenna you have', done: g.candidates.length, total: g.candidates.length + 3 });
      try { this.mine = await this.assessMine(i); } catch (e) { if (fatal(e)) throw e; this.mineError = (e as Error).message; }
    }
    return this.rank(i.weights, progress);
  }
  /** As it hangs: no tuning, same checks. Bands on which it is too low to model are left out of the result. */
  private async assessMine(i: Input): Promise<Assessed> {
    const c = mineCandidate(i.mine!), rs: BandResult[] = [];
    for (const b of i.bands.map(band)) if (G.geometryChecks(buildModel(c, b.f, M.NORMAL), b.f, groundOf(i)).every(k => k.ok)) rs.push(judge(c, i, b, await this.solve(this.deck(c, c.length, b))));
    const a: Assessed = { c, length: c.length, bands: rs, refined: false }; await this.refine(a); return a;
  }
  /** Full numerical checks, other ground types and an SWR sweep. Results replace the screening values. */
  private async refine(a: Assessed) {
    const { c, length } = a, i = this.input, checked = await this.each(a.bands, async (r): Promise<BandResult> => {
      if (!r.covered) return r;
      const b = r.band, make = (d: number) => buildModel(c, b.f, d, length), e = await evaluate(make, b.f, groundOf(i), c.sections, this.solve);
      if (this.stop) throw new Cancelled();
      if (e.status === 'fail') return { ...r, covered: false, match: 'no', status: 'fail', checks: e.checks };
      const v = judge(c, i, b, e.result!), nets = [v.net];
      for (const g of ['veryPoor', 'veryGood']) { const q = await this.solve(M.deck(make(M.NORMAL), { ground: GROUNDS[g], freqs: { start: b.f }, pattern: M.UPPER })); nets.push(judge(c, i, b, q).net); }
      const n = 11, sw = await this.solve(M.deck(make(M.NORMAL), { ground: groundOf(i), freqs: { start: b.lo, step: Number(((b.hi - b.lo) / (n - 1)).toFixed(6)), count: n } }));
      return { ...v, status: e.status, checks: e.checks, pattern: e.result!.pattern, range: [Math.min(...nets), Math.max(...nets)], sweep: sw.points.map(p => ({ f: p.f, swr: swr(chain(p.z, p.f, c.sections).zIn) })), deck: this.deck(c, length, b) };
    }), out = checked, failed = out.filter(r => r.status === 'fail').at(-1)?.checks?.filter(k => !k.ok).map(k => k.detail).join(', ') ?? '';
    a.bands = out; a.refined = true; if (!out.some(r => r.covered)) a.failed = `It did not pass the accuracy checks (${failed})`;
  }
  /** Re-ranks without repeating finished work, so weights can change freely. */
  async rank(w: Weights, progress: Progress = () => {}): Promise<Plan> {
    this.stop = false; this.weights = w; let top: (Assessed & { score: Score })[] = [];
    for (let round = 0; round < 6; round++) {
      top = choose(this.live(), this.input, w); const todo = top.filter(a => !a.refined); if (!todo.length) break;
      let n = 0; progress({ stage: `Checking the best ${todo.length > 1 ? todo.length : 'one'}`, done: 0, total: todo.length }); await this.each(todo, async t => { await this.refine(this.assessed.find(a => a.c === t.c)!); progress({ stage: `Checked ${t.c.name}`, done: ++n, total: todo.length }); });
    }
    const same = this.keep ? this.live().find(a => a.c.name === this.keep) : undefined; if (same && !same.refined) { progress({ stage: `Checking ${same.c.name}`, done: 0, total: 1 }); await this.refine(same); }
    const picks = explain(top.filter(t => t.refined), this.input), ids = new Set(picks.map(p => p.c));
    const duds = this.rejected.filter(r => this.dud.includes(r.name)), others = [...this.rejected.filter(r => !duds.includes(r)), ...(duds.length > 2 ? [{ name: `Random wires: ${duds.length} other combinations`, reason: `As hung here, none gives a match your radio can use on any of your bands. The closest: ${duds[0].name}. ${duds[0].reason}` }] : duds), ...this.assessed.filter(a => a.failed).map(a => ({ name: a.c.name, reason: a.failed! + '.' }))].map(o => ({ ...o, fits: false })), named = new Set([...picks.map(p => p.c.name)]);
    const ranked = score(this.live(), this.input, w), wires = ranked.filter(a => a.c.kind === 'random' && !ids.has(a.c));
    if (wires.length > 2) { const a = wires[0]; others.push({ name: `Random wires: ${wires.length} other combinations`, reason: `The best of them is the ${a.c.name}. ${lowerReason(a, picks, w, this.input)}`, fits: true }); for (const q of wires) named.add(q.c.name); }
    for (const a of ranked) if (!ids.has(a.c) && !named.has(a.c.name)) { named.add(a.c.name); others.push({ name: a.c.name, reason: lowerReason(a, picks, w, this.input), fits: true }); }
    return { picks, mine: this.mine, others: others.filter((o, k) => others.findIndex(q => q.name === o.name) === k), notices: [...notices(picks, this.input), ...this.mineNotices(picks)], moves: this.moves, simulations: this.simulations, considered: this.assessed.length + this.rejected.length, kept: same && !same.failed ? same : null };
  }
  private mineNotices(picks: Pick[]): string[] {
    if (this.mineError) return [`Your antenna could not be simulated: ${this.mineError}. Nothing was estimated in its place.`]; const a = this.mine; if (!a || !picks.length) return [];
    const m = band(this.input.mainBand), mine = on(a, m.id); if (!mine) return [`${cap(a.c.name)} ${a.bands.some(r => r.band.id === m.id) ? `does not work on ${m.label} as entered` : `hangs too low to model on ${m.label}`}, so there is no ${m.label} comparison.`];
    const best = picks.filter(p => on(p, m.id)).sort((p, q) => on(q, m.id)!.net - on(p, m.id)!.net)[0], d = best ? on(best, m.id)!.net - mine.net : -99;
    return [d < 1 ? `On ${m.label}, nothing listed here beats ${a.c.name} by even 1 dB. What you have is hard to improve on there.` : `On ${m.label}, the ${best.c.name} is ${d.toFixed(1)} dB stronger than ${a.c.name}.`];
  }
  /** Re-solves the listed antennas with each guess nudged, and sees whether the order holds. Nothing is re-tuned: this is what happens if the wire goes up as planned and the guess was wrong. */
  async stress(picks: Assessed[], progress: Progress = () => {}): Promise<Stress> {
    this.stop = false; const i = this.input, w = this.weights, all = this.live(), best = (l: Assessed[], id: string) => Math.max(...l.map(a => on(a, id)?.net ?? -99)), frame: Frame = { wire: Math.max(...all.map(a => a.c.wireFt), 1), above: new Map(i.bands.map(id => [id, best(all, id) - best(picks, id)])) };
    const jobs = CASES.flatMap(k => picks.flatMap((a, p) => a.bands.map((r, b) => ({ k, a, p, r, b })))), total = jobs.length; let done = 0;
    const nudged = await this.each(jobs, async ({ k, a, r }): Promise<BandResult | null> => {
      const c = atHeight(a.c, k.rise ?? 1, a.length), length = a.length * (k.wire ?? 1), long: Candidate = k.wire && c.fan ? { ...c, fan: c.fan.map(d => ({ ...d, length: d.length * k.wire! })) } : c, ground = k.ground ? GROUNDS[k.ground] : groundOf(i), model = buildModel(long, r.band.f, M.NORMAL, length);
      progress({ stage: `Trying: ${k.label.toLowerCase()}`, done: ++done, total }); if (r.status === 'fail') return r; if (!G.geometryChecks(model, r.band.f, groundOf(i)).every(q => q.ok)) return null;
      // The step from the planned model is added to the fully checked value, so a coarser mesh does not look like a change.
      const solve = (m: M.Model, g: typeof ground) => this.solve(M.deck(m, { ground: g, freqs: { start: r.band.f }, pattern: M.UPPER })), base = judge(a.c, i, r.band, await solve(buildModel(a.c, r.band.f, M.NORMAL, a.length), groundOf(i))), v = judge(long, i, r.band, await solve(model, ground)); return { ...v, net: r.net + v.net - base.net };
    });
    const at = (k: number, p: number) => { const start = jobs.findIndex(j => j.k === CASES[k] && j.p === p); return nudged.slice(start, start + picks[p].bands.length); };
    const order = (l: Assessed[]) => score(l, i, w, frame).map(a => a.c.name), planned = order(picks);
    return { planned, cases: CASES.map((k, n) => { const bands = picks.map((_, p) => at(n, p)), list = picks.map((a, p) => ({ ...a, bands: bands[p].filter(b => b !== null) })); return { ...k, order: order(list), bands }; }) };
  }
  private live() { return this.assessed.filter(a => !a.failed); }
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const weightOf = (i: Input, b: Band) => (b.id === i.mainBand ? 2 : 1);
/** What a smaller list is measured against, so its scores mean the same as in the full one. */
type Frame = { wire: number; /** dB by which the best signal on a band lies above the best in the smaller list. */ above: Map<string, number> };
export function score(list: Assessed[], i: Input, w: Weights, frame?: Frame): (Assessed & { score: Score })[] {
  const top = new Map<string, number>(); for (const a of list) for (const r of a.bands) if (r.covered) top.set(r.band.id, Math.max(top.get(r.band.id) ?? -99, r.net));
  if (frame) for (const [id, d] of frame.above) if (top.has(id)) top.set(id, top.get(id)! + d);
  const wire = frame?.wire ?? Math.max(...list.map(a => a.c.wireFt), 1), total = i.bands.reduce((s, id) => s + weightOf(i, band(id)), 0), sum = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  return list.map(a => {
    const on = a.bands.filter(r => r.covered), ws = on.reduce((s, r) => s + weightOf(i, r.band), 0);
    const s = { coverage: on.reduce((t, r) => t + weightOf(i, r.band) * (r.match === 'hard' ? 0.6 : 1), 0) / total, performance: on.reduce((t, r) => t + weightOf(i, r.band) * Math.max(0, 1 - (top.get(r.band.id)! - r.net) / LIMITS.fullScaleDb), 0) / (ws || 1),
      simplicity: Math.max(0, 1 - (a.c.effort - 1) / 4), purchases: Math.max(0, 1 - a.c.buy.length / 3), visibility: Math.max(0, 1 - (0.8 * a.c.wireFt) / wire) };
    return { ...a, score: { ...s, total: (Object.keys(s) as (keyof typeof s)[]).reduce((t, k) => t + w[k] * s[k], 0) / sum } };
  }).sort((a, b) => b.score.total - a.score.total || (a.c.id < b.c.id ? -1 : 1));
}
/** Antennas alike enough that only the best one is listed. */
const family = (a: Assessed) => ['doublet', 'ocf', 'endfed', 'random', 'fan', 'matched'].includes(a.c.kind) ? a.c.kind : a.c.loop === 'level' ? 'level loop' : (['vee', 'dipole', 'sloper'].includes(a.c.kind) ? 'half-wave' : a.c.kind) + a.c.tuned.map(b => b.id);
/** Best by score, but always keep the strongest signal on the main band and skip near-duplicates. */
function choose(list: Assessed[], i: Input, w: Weights) {
  const s = score(list, i, w), key = family, out: typeof s = [];
  const strong = s.filter(a => on(a, i.mainBand)).sort((a, b) => on(b, i.mainBand)!.net - on(a, i.mainBand)!.net)[0];
  // Each pick must cover the main band or at least half the bands; the rest only fill the list up to three.
  const fresh = (a: Assessed) => !out.some(o => key(o) === key(a)), useful = (a: Assessed) => on(a, i.mainBand) || covered(a).length * 2 >= i.bands.length;
  for (const a of s) { if (out.length === LIMITS.picks) break; if (useful(a) && fresh(a)) out.push(a); }
  for (const a of s) { if (out.length >= 3) break; if (fresh(a)) out.push(a); }
  // A random wire length the user asked for is always shown if it works at all.
  const asked = typeof i.random?.length === 'number' ? s.find(a => a.c.kind === 'random') : undefined; if (asked && !out.some(o => o.c.kind === 'random')) { if (out.length >= LIMITS.picks) out.pop(); out.push(asked); }
  if (strong && !out.includes(strong) && on(strong, i.mainBand)!.net > Math.max(...out.map(o => on(o, i.mainBand)?.net ?? -99)) + 0.5) { if (out.length === LIMITS.picks) out.pop(); out.push(strong); }
  return out;
}
/** Decibels better (or worse) than the antenna already up, for the chosen goal and after line loss. Null when either does not cover the band. */
export const versus = (a: Assessed, mine: Assessed | null, id: string) => { const x = on(a, id), y = mine && on(mine, id); return x && y ? x.net - y.net : null; };
const on = (a: Assessed, id: string) => a.bands.find(r => r.band.id === id && r.covered);
const list = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`);
/** Coax that would see more voltage than its rating at the power being run. One line per length of coax, for its worst band. */
export function voltWarnings(a: Assessed, watts: number): string[] {
  return a.c.sections.filter(isRun).flatMap((q, k) => {
    const worst = a.bands.filter(r => r.status !== 'fail').sort((x, y) => y.volts[k] - x.volts[k])[0]; if (!worst || !q.line.volts) return []; const v = worst.volts[k] * Math.sqrt(watts); if (v <= q.line.volts) return [];
    return [`Too much voltage for the coax: at ${Math.round(watts)} W, the ${q.line.label} would see about ${Number(v.toPrecision(2))} V RMS on ${worst.band.label}. ${q.line.voltsFor} is rated for about ${q.line.volts} V. Run ladder line instead, use coax with a higher rating, or keep to ${Math.floor((q.line.volts / worst.volts[k]) ** 2)} W there.`];
  });
}
/** Why a band does not count, in one clause. */
export function notCounted(r: BandResult, c?: Candidate) {
  if (r.status === 'fail') return 'the model failed its accuracy checks'; if (r.lossDb > LIMITS.maxLossDb) return `the feedline${c && TRANSFORMER[c.kind]?.lossDb ? ' and transformer' : ''} would lose ${r.lossDb.toFixed(1)} dB, more than half the power`;
  if (r.swr > LIMITS.wideSwr && r.swr <= LIMITS.hardSwr && r.zStation.r < 2) return `the tuner would see only ${r.zStation.r.toFixed(1)} ohms of resistance, too low to match without heavy loss. A different line length may fix that`;
  return `SWR at the tuner or radio would be ${r.swr > 99 ? 'over 99' : r.swr.toFixed(1)}:1, more than yours can match`;
}
function noBand(rs: BandResult[], i: Input, c: Candidate) {
  if (!rs.length) return 'It would sit too low for the model to be trusted.'; const r = rs.reduce((a, b) => (b.swr < a.swr ? b : a));
  const t = notCounted(r, c); return `On its best band, ${r.band.label}, ${t}.`;
}
const covered = (a: Assessed) => a.bands.filter(r => r.covered);
/** Why a working antenna is not in the list, against the listed one of the same type if there is one. */
function lowerReason(a: Assessed & { score: Score }, picks: Pick[], w: Weights, i: Input) {
  const best = picks.find(p => family(p) === family(a)) ?? picks[0]; if (!best) return 'It scored lower on your priorities.';
  const n = covered(a).length, m = covered(best).length, main = band(i.mainBand), x = on(a, main.id), y = on(best, main.id), than = `the ${best.c.name}`, hard = (q: Assessed) => covered(q).filter(r => r.match === 'hard').length;
  if (!x && y) return `It does not cover ${main.label}, your main band.`;
  if (n < m) return `It covers ${n} of your ${a.bands.length} bands; ${than} covers ${m}.`;
  const lag = (c: { id: keyof Weights }) => w[c.id] * (best.score[c.id] - a.score[c.id]), k = CRITERIA.filter(c => lag(c) > 0.05).sort((p, q) => lag(q) - lag(p))[0]?.id;
  if (k === 'coverage' && hard(a) > hard(best)) return `${hard(a) === n ? (n === 1 ? 'Its only band is' : n === 2 ? 'Both its bands are' : `All ${n} of its bands are`) : `${hard(a)} of its ${n} bands ${hard(a) === 1 ? 'is' : 'are'}`} hard to match, against ${hard(best) || 'none'} for ${than}.`;
  if (k === 'performance') { const worse = covered(a).map(r => ({ b: r.band, d: (on(best, r.band.id)?.net ?? -99) - r.net })).sort((p, q) => q.d - p.d)[0]; if (worse && worse.d >= 0.5) return `It is ${worse.d.toFixed(1)} dB weaker than ${than} on ${worse.b.label}.`; return 'Its signal lags the best choice on the bands it covers.'; }
  if (k === 'simplicity') return `It is more work to put up than ${than}.`;
  if (k === 'purchases') return `It needs more bought than ${than}: ${list(a.c.buy)}.`;
  if (k === 'visibility') return `It puts ${Math.round(a.c.wireFt)} ft of wire in the air, against ${Math.round(best.c.wireFt)} ft for ${than}.`;
  return `It is close to ${than}, which scored slightly higher.`;
}
const goalName = { dx: 'low-angle', regional: 'high-angle', general: 'all-round' } as const;
function explain(p: (Assessed & { score: Score })[], i: Input): Pick[] {
  const out: Pick[] = p.map(a => ({ ...a, titles: [], why: [], tradeoffs: [] })); if (!out.length) return out;
  out[0].titles.push('Best overall fit');
  const title = (t: string, val: (a: Pick) => number, margin: number) => { const s = [...out].sort((a, b) => val(b) - val(a)); if (s.length > 1 && val(s[0]) - val(s[1]) >= margin) s[0].titles.push(t); };
  const main = band(i.mainBand);
  title(`Strongest modeled ${goalName[i.goal]} signal on ${main.label}`, a => on(a, main.id)?.net ?? -99, 0.5);
  title('Covers the most bands', a => covered(a).length, 1); title('Simplest to put up', a => -a.c.effort, 0.5); title('Least to buy', a => -a.c.buy.length, 1); title('Least wire in the air', a => -a.c.wireFt, 5);
  for (const a of out) { if (covered(a).length > 1) a.titles.push('Changes bands from the radio'); if (!a.titles.length) a.titles.push(covered(a).length === 1 && covered(a)[0].match === 'direct' ? `Single band, nothing to adjust` : 'Another way to do it'); }
  const topOn = (id: string) => Math.max(...out.map(a => on(a, id)?.net ?? -99));
  for (const a of out) {
    const c = a.c, cov = covered(a), miss = a.bands.filter(r => !r.covered).map(r => r.band.label), m = on(a, main.id), hard = cov.filter(r => r.match === 'hard').map(r => r.band.label), tun = cov.filter(r => r.match === 'tuner').map(r => r.band.label);
    a.why.push(miss.length ? `Works on ${list(cov.map(r => r.band.label))}.` : cov.length > 1 ? `Works on ${cov.length === 2 ? 'both' : `all ${cov.length}`} of your bands.` : `Works on ${cov[0].band.label}.`);
    if (m) { const d = topOn(main.id) - m.net; if (out.length > 1) a.why.push(d < 0.5 ? `As strong as anything here on ${main.label} for ${goalName[i.goal]} work.` : `Within ${d.toFixed(1)} dB of the strongest choice on ${main.label}.`); }
    if (c.supports === 1) a.why.push(`Needs only one tall support, ${c.at.name}.`);
    if (!c.buy.length) a.why.push('Uses the feedline and tuner you already have.');
    if (miss.length) a.tradeoffs.push(`Does not cover ${list(miss)}.`);
    if (m && topOn(main.id) - m.net >= 2) a.tradeoffs.push(`${(topOn(main.id) - m.net).toFixed(1)} dB weaker than the best here on ${main.label}.`);
    if (c.buy.length) a.tradeoffs.push(`You would need ${list(c.buy)}.`);
    if (tun.length) a.tradeoffs.push(`Needs the tuner on ${list(tun)}.`);
    if (hard.length) a.tradeoffs.push(`Hard to match on ${list(hard)}: SWR at the tuner is above 10:1. Tuners differ, so check yours can reach it.`);
    if (c.legs && !c.second) {
      if (c.angle < 88) a.tradeoffs.push(`Its legs come down steeply, about ${c.angle}° apart, to fit. That costs some signal, and the numbers here include it.`);
      const turn = Math.abs(c.legs[0].az - c.legs[1].az), plan = Math.min(turn, 360 - turn); if (plan < 160) a.tradeoffs.push(`Its legs make a corner instead of a straight line, to fit your lot.`);
    }
    if (c.legs?.some(l => l.bend !== null)) a.tradeoffs.push('Its ends are bent to fit. The ends radiate least, so this usually costs little, but trimming takes more patience.');
    if (c.kind === 'endfed' || c.kind === 'random') {
      const v = Math.max(...cov.map(r => Math.hypot(r.z.r, r.z.x) * Math.sqrt(i.watts / r.z.r))), hot = Number(v.toPrecision(2));
      a.tradeoffs.push(c.backIs === 'coax' ? `With no counterpoise, the outside of your coax is part of the antenna. The model runs it straight to the station, ${Math.round(c.back!)} ft at ${Math.round(c.feed.z)} ft high. Any other route, or coax lying on the ground, changes the match and usually costs signal.` : `End-fed wires depend on what the current returns through. The model gives it a ${Math.round(c.back!)} ft counterpoise and assumes a good choke keeps it off the coax. Without that choke, expect different SWR.`);
      if (c.backIs === 'coax') a.tradeoffs.push('Current on the coax can bring noise and RF into the station. A choke where the coax reaches the station helps.');
      a.tradeoffs.push(`Up to about ${hot} V RMS where the wire meets the transformer at ${Math.round(i.watts)} W. Mount it out of reach. The ${TRANSFORMER[c.kind]!.ratio}:1 transformer is assumed to lose ${TRANSFORMER[c.kind]!.lossDb} dB into the load it is made for, and more on bands where the wire's impedance is higher.`);
    }
    if (c.kind === 'fan') a.tradeoffs.push('Its wires affect each other, so trimming one shifts the others. Expect a few rounds, longest wire first.');
    if (c.kind === 'matched') { const q = c.sections[0], drop = isRun(q) ? q.feet : 0, room = c.feed.z - i.clearance; a.tradeoffs.push(`The ladder line is part of the design: ${drop.toFixed(1)} ft, no more and no less.${drop > room ? ` It is longer than the ${Math.round(room)} ft it can hang, so the last ${Math.ceil(drop - room)} ft must run off to one side, clear of metal and the ground.` : ''}`); }
    if (c.loop === 'delta' || c.loop === 'square') a.why.push(i.goal === 'dx' ? 'Fed on its side, which sends more of the power low.' : 'Fed at the bottom, which sends more of the power up for closer stations.');
    if (c.loop && !c.needsWideTuner) a.tradeoffs.push('The 2:1 balun is modeled as perfect.');
    if (c.kind === 'ocf') a.tradeoffs.push('Off-center feed tends to put current on the coax. It needs a good choke, and the model assumes that choke works.');
    if (c.topAz !== undefined) a.tradeoffs.push(`${c.at.name} is too short for a straight ${Math.round(c.length)} ft vertical, so its top slopes away. The numbers here include that.`);
    if (c.kind === 'vertical') a.tradeoffs.push(`Its ${c.radials} radials stay in the air at ${c.base.toFixed(0)} ft, across the yard.`);
    const lossy = cov.filter(r => r.lossDb >= 1.5); if (lossy.length) a.tradeoffs.push(`${TRANSFORMER[c.kind]?.lossDb ? 'Feedline and transformer lose' : 'Feedline loses'} ${list(lossy.map(r => `${r.lossDb.toFixed(1)} dB on ${r.band.label}`))}.`);
    const wide = cov.filter(r => r.range && r.range[1] - r.range[0] >= 2.5); if (wide.length) a.tradeoffs.push(`Depends on your soil: up to ${Math.max(...wide.map(r => r.range![1] - r.range![0])).toFixed(1)} dB between very poor and very good ground.`);
    const narrow = cov.filter(r => r.match === 'direct' && r.sweep && r.sweep.some(s => s.swr > 3)); if (narrow.length) a.tradeoffs.push(`Does not cover all of ${list(narrow.map(r => r.band.label))} without retuning.`);
  }
  return out;
}
function notices(p: Pick[], i: Input): string[] {
  const out: string[] = [], m = band(i.mainBand), have = p.filter(a => on(a, m.id)?.range);
  const cut = i.points.filter(q => q.h > i.heightLimit); if (cut.length) out.push(`Your height limit is ${Math.round(i.heightLimit)} ft, so ${list(cut.map(q => q.name))} ${cut.length > 1 ? 'were' : 'was'} used at ${Math.round(i.heightLimit)} ft. Raise the limit to use the full height.`);
  for (const q of i.points) {
    const hit = fallsOn(i, q, q.h), far = (o: Input['obstacles'][number]) => Math.floor(lineDist(o, q.x, q.y));
    if (hit) { out.push(`${q.name} is ${far(hit)} ft from ${hit.name}. At ${Math.round(q.h)} ft tall it could fall within ${POWER_GAP} ft of it, so nothing here uses it.${far(hit) - POWER_GAP >= 8 ? ` A support there should be no taller than ${far(hit) - POWER_GAP} ft.` : ''}`); continue; }
    const pen = penned(i, q); if (pen) out.push(`${q.name} stands in ${pen.name}, where you said no wire may go, so nothing here uses it.`);
    const close = i.obstacles.find(o => o.kind === 'power' && lineDist(o, q.x, q.y) < 2 * q.h); if (close) out.push(`${q.name} is ${far(close)} ft from ${close.name}. The RSGB advises at least twice its height, ${Math.round(2 * q.h)} ft.`);
  }
  if (!p.length) return out;
  const miss = i.bands.filter(id => !p.some(a => on(a, id))).map(id => band(id).label); if (miss.length) out.push(`Nothing here covers ${list(miss)} in this yard.`);
  const lead = (f: (r: BandResult) => number) => have.reduce((a, b) => (f(on(b, m.id)!) > f(on(a, m.id)!) ? b : a));
  // Only call out a change of leader when both leads are at least half a decibel.
  const swap = (f: (r: BandResult) => number, g: (r: BandResult) => number) => { if (have.length < 2) return null; const a = lead(f), b = lead(g), A = on(a, m.id)!, B = on(b, m.id)!; return a !== b && f(A) - f(B) >= 0.5 && g(B) - g(A) >= 0.5 ? [a.c.name, b.c.name] : null; };
  const soil = swap(r => r.range![0], r => r.range![1]); if (soil) out.push(`On ${m.label}, soil decides the winner. Very poor ground favors the ${soil[0]}; very good ground favors the ${soil[1]}.`);
  const way = i.goal === 'dx' && i.bearing === null ? swap(r => r.low - r.lossDb, r => r.best - r.lossDb) : null; if (way) out.push(`On ${m.label}, the ${way[0]} is stronger averaged over all directions, but the ${way[1]} is stronger in its best direction.`);
  return out;
}
/** For a doublet, a different line length can be far easier to match. Pure line math, no simulation. */
export function lineTip(a: Assessed): { feet: number; worst: number; now: number } | null {
  if (!a.c.needsWideTuner) return null; const bs = covered(a), worst = (x: number) => Math.max(...bs.map(r => swr(chain(r.z, r.band.f, a.c.sections.map((s, k) => (k || !isRun(s) ? s : { ...s, feet: s.feet + x }))).zIn)));
  const now = worst(0); let best = { x: 0, w: now }; for (let x = 2; x <= 40; x += 2) { const w = worst(x); if (w < best.w * 0.9) best = { x, w }; }
  return now > LIMITS.wideSwr && best.w < now / 1.8 ? { feet: a.c.sections.filter(isRun)[0].feet + best.x, worst: best.w, now } : null;
}
