import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { cases } from '../scripts/cases.ts'; import * as M from '../src/model.ts'; import { peak } from '../src/gates.ts'; import { solve } from '../src/solver-node.ts'; import { GROUNDS } from '../src/data.ts'; import { wavelength } from '../src/units.ts';
const load = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const reference = load('./reference.json'), exact = load('./exact-ground.json');
test('every template matches native nec2++ and the original Fortran', async () => {
  for (const c of cases()) {
    const r = await solve(M.deck(c.make(M.NORMAL), { ground: c.ground, freqs: { start: c.f }, pattern: M.UPPER })), z = r.points[0].z;
    for (const engine of ['nec2pp', 'fortran']) {
      const q = reference[c.id][engine], dz = Math.hypot(z.r - q.r, z.x - q.x) / Math.hypot(q.r, q.x);
      assert.ok(dz < 0.0015, // loops off resonance have very high impedance, where the last printed digits matter
         `${c.id} ${engine}: impedance differs ${(dz * 100).toFixed(2)}%`);
      assert.ok(Math.abs(peak(r) - q.peak) < 0.015, `${c.id} ${engine}: gain differs`);
    }
  }
});
test('real-ground model matches an exact integral that shares no code with NEC', async () => {
  for (const e of exact) {
    const wl = wavelength(e.f), L = 0.005 * wl, h = e.h * wl;
    const m: M.Model = { name: 'short', feed: { wire: 1, seg: 3 }, wires: [{ segs: 5, radius: 1e-5 * wl, role: 'driven', a: e.ori === 'h' ? [0, -L / 2, h] : [0, 0, h - L / 2], b: e.ori === 'h' ? [0, L / 2, h] : [0, 0, h + L / 2] }] };
    const R = async (g: any) => (await solve(M.deck(m, { ground: g, freqs: { start: e.f }, lossless: true }))).points[0].z.r;
    const ratio = (await R(GROUNDS[e.ground])) / (await R(null)), err = Math.abs(ratio / e.ratio - 1);
    assert.ok(err < 0.01, `${e.ground} ${e.ori} h=${e.h} f=${e.f}: ${(err * 100).toFixed(2)}%`);
  }
});
test('free-space half-wave dipole approaches the textbook value as the wire thins', async () => {
  // 73.1 + j42.5 ohms assumes an infinitely thin wire with sinusoidal current, so real wires sit slightly above it.
  const off: number[] = [];
  for (const radius of [1e-3, 1e-5, 1e-6]) {
    const m = M.dipole({ f: 14, length: 0.5 * wavelength(14), height: 0, radius });
    const r = await solve(M.deck(m, { ground: null, freqs: { start: 14 }, pattern: 'average', lossless: true })), z = r.points[0].z;
    off.push(Math.hypot(z.r - 73.1, z.x - 42.5)); assert.ok(Math.abs(peak(r) - 2.15) < 0.02);
  }
  assert.ok(off[0] > off[1] && off[1] > off[2] && off[2] < 3, off.join(' '));
});
