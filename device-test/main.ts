import * as M from '../src/model.ts'; import { evaluate } from '../src/evaluate.ts'; import { GROUNDS, LINES } from '../src/data.ts'; import { FT, wavelength } from '../src/units.ts'; import { BrowserSolver } from '../src/solver-browser.ts';
declare const WASM_B64: string, WORKER_SRC: string;
const $ = (id: string) => document.getElementById(id)!, G = GROUNDS.average, f = 14.1, l = wavelength(f), sec = (ms: number) => ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
const OCF_LEGS: [M.Leg, M.Leg] = [{ az: 0, droop: 30, bendAt: null, bend: null }, { az: 180, droop: 30, bendAt: null, bend: null }];
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
const set: { id: string; name: string; z: [number, number]; make: (d: number) => M.Model }[] = [
  { id: 'dipole', name: 'Dipole', z: Z0, make: density => M.dipole({ f, density, length: 0.475 * l, height: 10 }) },
  { id: 'vee', name: 'Inverted-V', z: Z1, make: density => M.invertedV({ f, density, length: 0.48 * l, apex: 40 * FT, angle: 120 }) },
  { id: 'doublet', name: 'Doublet', z: Z2, make: density => M.doublet({ f, density, length: 84 * FT, apex: 40 * FT, angle: 120 }) },
  { id: 'ocf', name: 'Off-center-fed', z: Z3, make: density => M.bentDipole({ f, density, length: 68 * FT, split: 0.2, apex: 40 * FT, legs: OCF_LEGS }) },
  { id: 'vertical', name: 'Vertical', z: Z4, make: density => M.elevatedVertical({ f, density, height: l / 4, radial: l / 4, base: 10 * FT }) },
];
const bytes = Uint8Array.from(atob(WASM_B64), c => c.charCodeAt(0)).buffer, url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
let report = '';
async function run() {
  const b = $('run') as HTMLButtonElement, status = $('status'), solver = new BrowserSolver(url, bytes); b.disabled = true; ($('copy') as HTMLButtonElement).hidden = true;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = '…'; }); document.querySelectorAll('[data-a]').forEach(e => e.classList.remove('done'));
  const put = (k: string, v: string) => { $(`v-${k}`).textContent = v; }; const lines: string[] = [];
  try {
    status.textContent = 'Starting the solver'; await solver.start(); put('load', sec(solver.compileMs));
    let match = true;
    for (const c of set) {
      status.textContent = `Solving: ${c.name}`; const ts: number[] = []; let z = { r: 0, x: 0 };
      for (let i = 0; i < 5; i++) { z = (await solver.solve(M.deck(c.make(M.NORMAL), { ground: G, freqs: { start: f }, pattern: M.UPPER }))).points[0].z; ts.push(solver.lastMs); }
      const d = Math.hypot(z.r - c.z[0], z.x - c.z[1]) / Math.hypot(...c.z); match &&= d < 0.001;
      $(`t-${c.id}`).textContent = sec(median(ts)); $(`a-${c.id}`).classList.add('done'); lines.push(`${c.name}: ${sec(median(ts))}, ${z.r} ${z.x}`);
    }
    put('match', match ? 'Yes' : 'No');
    status.textContent = 'Sweeping a band'; await solver.solve(M.deck(set[4].make(M.NORMAL), { ground: G, freqs: { start: 14, step: 0.0175, count: 21 } })); put('sweep', sec(solver.lastMs)); const sweep = solver.lastMs;
    const t = performance.now(); let n = 0; const solve = (d: string) => { n++; status.textContent = `Planning session: simulation ${n} of about 60`; return solver.solve(d); };
    const feed = [{ line: LINES.rg8x, feet: 60 }]; let ok = 0;
    for (const c of set) for (const g of ['average', 'veryPoor', 'veryGood', 'dry']) if ((await evaluate(c.make, f, GROUNDS[g], feed, solve)).status !== 'fail') ok++;
    const total = performance.now() - t; put('session', sec(total)); if (ok !== 20) put('match', 'No');
    status.textContent = match && ok === 20 ? 'Done. The answers match the reference.' : 'Done, but some answers did not match. Please send the results.';
    report = [`Wireplat device test 0.4.0`, `Session: ${sec(total)} for ${n} simulations, ${ok}/20 passed`, `Match: ${match}`, `Load: ${sec(solver.compileMs)}`, `Sweep: ${sec(sweep)}`, ...lines, `Screen: ${innerWidth}x${innerHeight}, cores ${navigator.hardwareConcurrency ?? '?'}`, navigator.userAgent].join('\n');
  } catch (e) { status.textContent = `Stopped: ${(e as Error).message}`; report = `Wireplat device test 0.4.0\nFailed: ${(e as Error).message}\n${lines.join('\n')}\n${navigator.userAgent}`; }
  b.disabled = false; b.textContent = 'Run again'; ($('copy') as HTMLButtonElement).hidden = false; ($('out') as HTMLElement).textContent = report; $('raw').hidden = false;
}
$('run').addEventListener('click', run);
$('copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(report); $('copy').textContent = 'Copied'; } catch { ($('raw') as HTMLDetailsElement).open = true; $('copy').textContent = 'Select the text below'; } setTimeout(() => { $('copy').textContent = 'Copy results'; }, 2500); });
