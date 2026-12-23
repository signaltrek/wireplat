import * as M from './model.ts';
import * as G from './gates.ts';
import type { Ground, Line } from './data.ts';
import type { NecResult, Z } from './nec-output.ts';
import { feedline } from './line.ts';
/** A length of line, or a transformer (balun or unun) that divides impedance by ratio. lossDb, if any, is its assumed loss into the load it is made for. */
export type LineRun = { line: Line; feet: number };
export type Section = LineRun | { ratio: number; lossDb?: number };
export const isRun = (s: Section): s is LineRun => 'line' in s;
export type Solve = (deck: string) => Promise<NecResult>;
export type Evaluation = { status: 'pass' | 'sensitive' | 'fail'; checks: G.Check[]; z?: Z; peak?: number; average?: number; best?: number; lossDb?: number; zAtStation?: Z; net?: number; result?: NecResult };
/** Core loss follows the voltage, so it acts as a resistor across the winding. The resistor is sized to lose the stated
 *  amount into a 50-ohm load. A higher load impedance then loses more, and a lower one less. */
export function lossy(z: Z, lossDb: number) { const g = (10 ** (lossDb / 10) - 1) / 50, m = z.r * z.r + z.x * z.x, G = z.r / m + g, B = -z.x / m, d = G * G + B * B; return { zIn: { r: G / d, x: -B / d }, lossDb: 10 * Math.log10(G / (z.r / m)) }; }
/** Antenna end first. parts is the loss in each length of line, in order; volts the highest RMS voltage on each, with 1 W leaving the radio end. */
export function chain(z: Z, f: number, sections: Section[]) {
  let lossDb = 0, zIn = z; const parts: number[] = [], raw: number[] = [];
  for (const s of sections) { if (!isRun(s)) { zIn = { r: zIn.r / s.ratio, x: zIn.x / s.ratio }; if (s.lossDb) { const t = lossy(zIn, s.lossDb); lossDb += t.lossDb; zIn = t.zIn; } continue; } const r = feedline(zIn, s.line, f, s.feet); lossDb += r.lossDb; parts.push(r.lossDb); raw.push(r.volts1W); zIn = r.zIn; }
  // Each line gets what is left after the lines between it and the radio.
  const volts = raw.map((v, k) => v * 10 ** (-parts.slice(k + 1).reduce((t, x) => t + x, 0) / 20));
  return { lossDb, zIn, parts, volts };
}
/** Full check of one antenna on one frequency. Values are returned only when every gate passes. */
export async function evaluate(make: (density: number) => M.Model, f: number, ground: Ground, sections: Section[], solve: Solve): Promise<Evaluation> {
  const checks: G.Check[] = [];
  const fail = (): Evaluation => ({ status: 'fail', checks });
  const run = (d: number) => solve(M.deck(make(d), { ground, freqs: { start: f }, pattern: M.UPPER }));
  const loss = (z: Z) => chain(z, f, sections).lossDb;
  for (const d of [M.NORMAL, M.FINE]) checks.push(...G.geometryChecks(make(d), f, ground));
  if (checks.some(c => !c.ok)) return fail();
  try {
    const ag = G.averageGain(await solve(M.deck(make(M.NORMAL), { ground: null, freqs: { start: f }, pattern: 'average', lossless: true })));
    checks.push(ag); if (!ag.ok) return fail();
    let a = await run(M.NORMAL), b = await run(M.FINE), c = G.convergence(a, b, loss);
    if (!c.ok) { a = b; b = await run(2 * M.FINE); c = G.convergence(a, b, loss); }
    checks.push(c); if (!c.ok) return fail();
    const z = b.points[0].z, low = G.lowAngle(b), sys = chain(z, f, sections);
    return { status: c.sensitive ? 'sensitive' : 'pass', checks, z, peak: G.peak(b), ...low, lossDb: sys.lossDb, zAtStation: sys.zIn, net: low.average - sys.lossDb, result: b };
  } catch (e) { checks.push({ id: 'solver', ok: false, detail: (e as Error).message }); return fail(); }
}
