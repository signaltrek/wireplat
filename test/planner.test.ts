import test from 'node:test'; import assert from 'node:assert/strict';
import { SCENARIOS } from '../src/scenarios.ts'; import { Planner, Cancelled, matchOf, measures } from '../src/planner.ts'; import { versus, voltWarnings } from '../src/planner.ts'; import { area, edgeDist, heart, inPoly, outline, resize, settle, tangled, type Corner } from '../src/shape.ts'; import { generate, layout, mineCandidate, mineIssues, lineDist, ROOF_GAP, type Input, type Obstacle, type Mine } from '../src/candidates.ts'; import { solve as fresh } from '../src/solver-node.ts'; import * as M from '../src/model.ts'; import { GROUNDS } from '../src/data.ts'; import { elevationView, sides, yard } from '../web/draw.ts'; import { BANDS } from '../src/bands.ts'; import { chain, lossy } from '../src/evaluate.ts'; import { swr } from '../src/line.ts'; import { RANDOM, along, atHeight, alongLeg, legFeet } from '../src/candidates.ts'; import { changes, compare, spread, verdict } from '../src/compare.ts'; import type { Plan } from '../src/planner.ts'; import { RANDOM_TABLE } from '../src/random-table.ts';
/** The solver gives the same output for the same input (core tests), so repeated runs may share results. */
const done = new Map<string, ReturnType<typeof fresh>>(), solve: typeof fresh = d => { let r = done.get(d); if (!r) { r = fresh(d); done.set(d, r); if (done.size > 3000) done.delete(done.keys().next().value!); } return r; };
const sc = (id: string) => structuredClone(SCENARIOS.find(s => s.id === id)!.input);
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, r = (a: number, b: number) => a + (b - a) * rnd();
test('300 random lots: every candidate stays on the lot, off the roof, under the limit and above the clearance', () => {
  let n = 0, bent = 0, over = 0, moves = 0; const kinds = new Set<string>();
  for (let t = 0; t < 300; t++) {
    const w = r(20, 200), d = r(20, 200), bands = BANDS.map(b => b.id).filter(() => rnd() < 0.4); if (!bands.length) bands.push('20');
    const hw = r(8, w * 0.6), hd = r(8, d * 0.6), house = rnd() < 0.6 ? { x: r(0, w - hw), y: r(0, d - hd), w: hw, d: hd, h: r(12, 28) } : null;
    const i: Input = { ...sc('b'), yard: { w, d }, house, points: Array.from({ length: 1 + Math.floor(rnd() * 4) }, (_, k) => ({ name: `P${k}`, x: r(3, w - 3), y: r(3, d - 3), h: r(10, 70) })), heightLimit: r(15, 60), bands, mainBand: bands[0], bearing: rnd() < 0.5 ? null : r(0, 359), clearance: r(5, 10), canBuy: rnd() < 0.7, wireFt: rnd() < 0.5 ? null : r(20, 200), line: rnd() < 0.5 ? 'rg8x' : 'w551', lineFt: r(20, 150), random: { length: 'any', back: rnd() < 0.7 ? 'any' : 'coax' }, ground: ['average', 'sea', 'unsure'][Math.floor(rnd() * 3)] };
    const g = generate(i); assert.ok(g.candidates.length + g.rejected.length > 0);
    for (const c of g.candidates) { n++; kinds.add(c.kind); if (c.legs?.some(l => l.bend !== null)) bent++; let crosses = false;
      for (const x of layout(c).filter(x => x.role !== 'coax')) for (let q = 0; q <= 1; q += 0.05) { const e = { x: x.a.x + q * (x.b.x - x.a.x), y: x.a.y + q * (x.b.y - x.a.y), z: x.a.z + q * (x.b.z - x.a.z) };
        assert.ok(e.x > 0 && e.y > 0 && e.x < w && e.y < d, `${c.name} leaves the lot`); assert.ok(e.z <= i.heightLimit + 0.01, `${c.name} too high`); assert.ok(e.z >= i.clearance - 0.3, `${c.name} too low: ${e.z} < ${i.clearance}`);
        if (house && e.x > house.x && e.y > house.y && e.x < house.x + house.w && e.y < house.y + house.d) { crosses = true; const near = [c.at, c.second, ...(c.rest ?? [])].filter(p => p && Math.hypot(p.x - e.x, p.y - e.y) < 9).map(p => p!.h - 2); assert.ok(e.z >= (near.length ? Math.min(house.h, ...near) - 0.3 : house.h + ROOF_GAP - 0.5), `${c.name} hits the roof: ${e.z} vs ${house.h}`); } }
      if (crosses) over++; if (!i.canBuy) { assert.equal(c.buy.length, 0); if (i.wireFt !== null) assert.ok(c.wireFt <= i.wireFt); } }
    for (const x of g.rejected) assert.match(x.reason, /^[A-Z].*\.$/);
    for (const m of g.moves) { moves++; const p = i.points.find(q => q.name === m.support)!; assert.ok(m.unlocks.length); assert.ok(Math.abs(Math.hypot(p.x - m.x, p.y - m.y) - m.feet) < 1.5);
      const j = { ...i, canBuy: true, points: i.points.map(q => (q === p ? { ...q, x: m.x, y: m.y } : q)) }, names = generate(j).candidates.map(c => c.name); assert.ok(m.unlocks.some(u => names.some(q => q.startsWith(u.replace(/vertical .*/, '')))), `moving did not help: ${m.unlocks}`); }
  }
  assert.ok(n > 500 && bent > 30 && over > 30 && moves > 30, `${n} ${bent} ${over} ${moves}`); assert.deepEqual([...kinds].sort(), ['dipole', 'doublet', 'endfed', 'fan', 'loop', 'matched', 'ocf', 'random', 'sloper', 'vee', 'vertical']);
});
test('irregular lots and L-shaped houses: every wire stays inside the lines and off the roof', () => {
  // Rules written separately from the planner: cross every wire with every side.
  const cut = (a: Corner, b: Corner, c: Corner, d: Corner) => { const o = (p: Corner, q: Corner, r: Corner) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
  const odd = (s: Corner[], x: number, y: number) => { let n = 0; for (let k = 0; k < s.length; k++) if (cut([x, y], [x + 5000, y + 13.7], s[k], s[(k + 1) % s.length])) n++; return n % 2 === 1; };
  let seen = 0, over = 0, tried = 0;
  for (let t = 0; t < 160; t++) {
    const w = r(80, 200), d = r(90, 220), lot: Corner[] = t % 2 ? [[0, r(0, d * 0.25)], [w, 0], [w * r(0.75, 1), d], [w * r(0, 0.25), d * r(0.8, 1)]] : [[0, 0], [w, 0], [w, d * r(0.4, 0.6)], [w * r(0.4, 0.6), 0], [0, d]]; if (t % 2 === 0) { lot[3][1] = lot[2][1]; lot.splice(4, 0, [lot[3][0], d]); }
    const b = settle({ x: 0, y: 0, w, d, shape: lot }), hw = r(25, 45), hd = r(25, 40), house = { x: r(5, w * 0.4), y: r(5, d * 0.4), w: hw, d: hd, h: r(14, 26), shape: [[0, 0], [hw, 0], [hw, hd * 0.5], [hw * 0.5, hd * 0.5], [hw * 0.5, hd], [0, hd]] as Corner[] };
    const pt = (name: string) => { for (;;) { const x = r(3, b.w - 3), y = r(3, b.d - 3); if (odd(b.shape!, x, y) && edgeDist(b.shape!, x, y) > 3) return { name, x, y, h: r(24, 50) }; } };
    const i: Input = { ...sc('e'), yard: { w: b.w, d: b.d, shape: b.shape }, house, points: [pt('A'), pt('B')], heightLimit: 60, bands: ['40', '20'], mainBand: '20' }, g = generate(i), roof = outline(house); tried += g.candidates.length + g.rejected.length;
    for (const c of g.candidates) for (const q of layout(c)) { seen++; const A: Corner = [q.a.x, q.a.y], B: Corner = [q.b.x, q.b.y];
      b.shape!.forEach((s, k) => assert.ok(!cut(A, B, s, b.shape![(k + 1) % b.shape!.length]), `${c.name} crosses a lot line`)); assert.ok(odd(b.shape!, ...B), `${c.name} ends outside the lot`);
      for (let f = 0.02; f < 1; f += 0.04) { const x = A[0] + f * (B[0] - A[0]), y = A[1] + f * (B[1] - A[1]), z = q.a.z + f * (q.b.z - q.a.z); if (!odd(roof, x, y)) continue; over++; const near = [c.at, c.second].filter(p => p && Math.hypot(p.x - x, p.y - y) < 9).map(p => p!.h - 2); assert.ok(z >= (near.length ? Math.min(house.h, ...near) - 0.3 : house.h + ROOF_GAP - 0.5), `${c.name} hits the roof`); } }
    for (const m of g.moves) assert.ok(odd(b.shape!, m.x, m.y), 'a suggested move stays on the lot');
  }
  assert.ok(seen > 1500 && over > 300, `${seen} ${over} ${tried}`);
});
test('a rectangle drawn as four corners gives the same answer as a plain rectangle', () => {
  const i = sc('e'), h = i.house!, box = (w: number, d: number): Corner[] => [[0, 0], [w, 0], [w, d], [0, d]], j: Input = { ...i, yard: { ...i.yard, shape: box(i.yard.w, i.yard.d) }, house: { ...h, shape: box(h.w, h.d) } };
  assert.deepEqual(generate(j).candidates.map(c => [c.name, c.legs]), generate(i).candidates.map(c => [c.name, c.legs])); assert.deepEqual(generate(j).rejected, generate(i).rejected);
});
test('shape helpers: area, crossed lines, settling and scaling', () => {
  const ell: Corner[] = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]]; assert.equal(area(ell), 64); assert.ok(!tangled(ell)); assert.ok(tangled([[0, 0], [10, 10], [10, 0], [0, 10]]));
  const b = settle({ x: 5, y: 5, w: 10, d: 10, shape: [[-2, 1], [10, 0], [10, 10], [0, 12]] as Corner[] }); assert.deepEqual([b.x, b.y, b.w, b.d, b.shape![0]], [3, 5, 12, 12, [0, 1]]); assert.deepEqual(outline(b)[1], [15, 5]);
  resize(b, 24, 6); assert.deepEqual(b.shape![1], [24, 0]); assert.equal(b.shape![3][1], 6); assert.ok(inPoly(ell, ...heart(ell)));
});
test('coax after ladder line can be chosen, and too much voltage on it is pointed out', async () => {
  const run = async (coax: string, watts: number, tail = 10) => { const i: Input = { ...sc('e'), tail, coax, watts, mine: { length: 44, split: 0.5, x: 25, y: 80, h: 40, az: [190, 40], end: [27, 14], line: 'w551', lineFt: 50, tail, coax } }; return (await new Planner(solve).run(i)).mine!; };
  const a = await run('rg8x', 100), w = voltWarnings(a, 100); assert.equal(w.length, 1); assert.match(w[0], /RG-8X would see about \d+ V RMS on \d+ m\. Belden 9258 is rated for about 300 V/);
  const cap = Number(w[0].match(/keep to (\d+) W/)![1]); assert.equal(voltWarnings(a, cap).length, 0); assert.equal(voltWarnings(a, cap + 1).length, 1); assert.equal(voltWarnings(await run('rg213', 100), 100).length, 0); assert.equal(voltWarnings(await run('rg8x', 1500, 0), 1500).length, 0, 'no coax, no coax warning');
});
const thing = (o: Partial<Obstacle> & Pick<Obstacle, 'kind' | 'x' | 'y'>): Obstacle => ({ name: o.kind, w: 0, d: 0, h: 0, r: 0, x2: 0, y2: 0, ...o });
test('200 crowded lots: no wire or support breaks the rule for a tree, building, no-wire area or power line', () => {
  let n = 0, blocked = 0, lines = 0;
  for (let t = 0; t < 200; t++) {
    const w = r(60, 160), d = r(70, 180), obstacles: Obstacle[] = [thing({ kind: 'tree', x: r(5, w - 5), y: r(5, d - 5), r: r(3, 14), h: r(12, 70) }), thing({ kind: 'building', x: r(0, w - 20), y: r(0, d - 20), w: r(8, 20), d: r(8, 20), h: r(8, 16) }), thing({ kind: 'area', x: r(0, w - 25), y: r(0, d - 25), w: r(6, 25), d: r(6, 25) })];
    if (rnd() < 0.7) { const y = rnd() < 0.5 ? r(-30, 5) : d + r(-5, 30); obstacles.push(thing({ kind: 'power', x: -10, y, x2: w + 10, y2: y + r(-8, 8) })); }
    const i: Input = { ...sc('e'), yard: { w, d }, house: null, obstacles, points: [{ name: 'A', x: r(4, w - 4), y: r(4, d - 4), h: r(20, 50) }, { name: 'B', x: r(4, w - 4), y: r(4, d - 4), h: r(15, 45) }], heightLimit: 60, bands: ['40', '20'], mainBand: '20' }, g = generate(i);
    for (const c of g.candidates) { n++; const ups = [c.at, c.second, ...(c.rest ?? [])].filter(p => p !== undefined);
      for (const o of obstacles) if (o.kind === 'power') for (const p of ups) { lines++; assert.ok(lineDist(o, p.x, p.y) >= p.h + 10 - 1e-6, `${p.name} could fall on the line`); }
      for (const x of layout(c)) for (let q = 0; q <= 1; q += 0.04) { const e = { x: x.a.x + q * (x.b.x - x.a.x), y: x.a.y + q * (x.b.y - x.a.y), z: x.a.z + q * (x.b.z - x.a.z) };
        for (const o of obstacles) {
          const near = ups.filter(p => Math.hypot(p.x - e.x, p.y - e.y) < 9).map(p => p.h - 2), inBox = e.x > o.x + 0.3 && e.y > o.y + 0.3 && e.x < o.x + o.w - 0.3 && e.y < o.y + o.d - 0.3;
          if (o.kind === 'tree' && !ups.some(p => Math.hypot(p.x - o.x, p.y - o.y) < o.r + 2.1)) assert.ok(Math.hypot(e.x - o.x, e.y - o.y) > o.r + 1 || e.z > o.h + 1, `${c.name} hits the tree`);
          if (o.kind === 'building' && inBox) assert.ok(e.z >= (near.length ? Math.min(o.h, ...near) - 0.3 : o.h + ROOF_GAP - 0.5), `${c.name} hits the building`);
          if (o.kind === 'area' && inBox) assert.fail(`${c.name} crosses the no-wire area`);
          if (o.kind === 'power') assert.ok(lineDist(o, e.x, e.y) >= e.z + 9.5, `${c.name} is too close to the power line`); } } }
    blocked += g.rejected.length;
  }
  assert.ok(n > 500 && blocked > 100 && lines > 200, `${n} ${blocked} ${lines}`);
});
test('a power line within falling distance rules a support out, whatever the height limit, and says why', async () => {
  const i: Input = { ...sc('b'), heightLimit: 25, obstacles: [thing({ kind: 'power', name: 'Service drop', x: 0, y: 0, x2: 90, y2: 0 })] }; // mast 45 ft away, 40 ft tall
  const g = generate(i); assert.equal(g.candidates.length, 0); assert.ok(g.rejected.every(x => /power line/.test(x.reason))); assert.ok(g.moves.length && g.moves.every(m => m.y >= 50), 'moves lead away from the line');
  const out = await new Planner(solve).run(i); assert.match(out.notices.join(' '), /Mast is 45 ft from Service drop\. At 40 ft tall it could fall within 10 ft of it.*no taller than 35 ft/);
  i.obstacles[0].y = i.obstacles[0].y2 = -20; const far = await new Planner(solve).run(i); assert.ok(far.picks.length); assert.match(far.notices.join(' '), /RSGB advises at least twice its height, 80 ft/);
});
test('the obstacle named in a reason really is the one in the way', () => {
  let n = 0; for (let t = 0; t < 120; t++) { const w = r(55, 80), d = r(60, 90), i: Input = { ...sc('b'), yard: { w, d }, obstacles: [thing({ kind: 'tree', name: 'Oak', x: r(10, w - 10), y: r(10, d - 10), r: r(6, 12), h: 60 }), thing({ kind: 'area', name: 'Pool', x: r(5, w - 25), y: r(5, d - 25), w: 20, d: 20 })], points: [{ name: 'Mast', x: r(5, w - 5), y: r(5, d - 5), h: 36 }], bands: ['80', '40', '20'], mainBand: '40' };
    for (const x of generate(i).rejected) { const who = x.reason.match(/^(Oak|Pool) is in the way/)?.[1]; if (!who || !x.name.endsWith(' dipole')) continue; n++; assert.ok(generate({ ...i, obstacles: i.obstacles.filter(o => o.name !== who) }).candidates.some(c => c.name.startsWith(x.name)), `${x.name}: ${x.reason}`); } }
  assert.ok(n > 5, String(n));
});
test('an existing antenna identical to a suggestion compares as exactly equal', async () => {
  const i = sc('e'), a = (await new Planner(solve).run(i)).picks.find(p => p.c.kind === 'doublet')!, c = a.c, tip = (k: 0 | 1) => c.apex - (a.length / 2) * Math.sin((c.legs![k].droop * Math.PI) / 180);
  assert.ok(c.legs!.every(l => l.bend === null)); i.mine = { length: a.length, split: 0.5, x: c.at.x, y: c.at.y, h: c.apex, az: [c.legs![0].az, c.legs![1].az], end: [tip(0), tip(1)], line: 'w551', lineFt: c.lineFt, tail: 0, coax: 'rg8x' };
  const out = await new Planner(solve).run(i), same = out.picks.find(p => p.c.id === c.id)!; for (const id of i.bands) assert.ok(Math.abs(versus(same, out.mine, id)!) < 0.02, `${id}: ${versus(same, out.mine, id)}`);
  assert.ok(out.notices.some(n => /your 102 ft doublet/i.test(n)));
});
test('an existing antenna is checked, never ranked, and never guessed at', async () => {
  const i = sc('f'), before = await new Planner(solve).run({ ...i, mine: null }), out = await new Planner(solve).run(i); assert.deepEqual(out.picks.map(p => [p.c.id, p.score.total]), before.picks.map(p => [p.c.id, p.score.total])); assert.equal(before.mine, null);
  for (const b of out.mine!.bands.filter(b => b.covered)) assert.ok(b.status === 'pass' || b.status === 'sensitive');
  const low = await new Planner(solve).run({ ...i, bands: ['80', '20'], mainBand: '80', mine: { ...i.mine!, end: [5, 5] } }); assert.ok(!low.mine!.bands.some(b => b.band.id === '80')); assert.match(low.notices.join(' '), /hangs too low to model on 80 m/);
});
test('an existing antenna entered through the house or past the lot is pointed out', () => {
  const i = sc('f'), m = i.mine as Mine; assert.deepEqual(mineIssues(i), []); assert.match(mineIssues({ ...i, mine: { ...m, end: [12, 14] } }).join(), /through the house/); assert.match(mineIssues({ ...i, mine: { ...m, x: 70, az: [190, 90] } }).join(), /past the lot line/);
  const total = layout(mineCandidate(m)).reduce((t, x) => t + Math.hypot(x.b.x - x.a.x, x.b.y - x.a.y, x.b.z - x.a.z), 0); assert.ok(Math.abs(total - 88) < 0.1);
});
test('left-out reasons: one per antenna, only when no shape of it fits, and the named fix works', () => {
  let eave = 0, fixes = 0, ell = 0;
  for (let t = 0; t < 150; t++) {
    const w = r(55, 110), d = r(80, 150), hw = r(30, Math.min(55, w - 12)), hd = r(25, 40), house = { x: r(4, w - hw - 4), y: r(20, d - hd - 25), w: hw, d: hd, h: r(14, 26) };
    const points = [{ name: 'Mast', x: r(5, w - 5), y: r(house.y + hd + 1, d - 4), h: r(22, 40) }, { name: 'Eave', x: house.x + hw / 2, y: house.y + hd, h: house.h - 4 }], i: Input = { ...sc('e'), yard: { w, d }, house, points, bands: ['80', '40', '20'], mainBand: '40', heightLimit: 60 }, g = generate(i), have = g.candidates.map(c => c.name);
    eave += g.candidates.filter(c => c.second?.name === 'Eave').length; ell += have.filter(n => n.includes('inverted-L')).length;
    for (const x of g.rejected) { assert.ok(!have.some(n => n.startsWith(x.name.split(' dipole')[0] + ' dipole') && x.name.endsWith(' dipole')), `${x.name} is left out but fits`);
      const fix = x.reason.match(/would fit if Mast were about (\d+) ft/); if (fix && x.name.endsWith(' dipole')) { fixes++; assert.ok(generate({ ...i, points: [{ ...points[0], h: Number(fix[1]) }] }).candidates.some(c => c.name.startsWith(x.name)), x.reason); } } }
  assert.ok(eave > 20 && fixes > 5 && ell > 20, `${eave} ${fixes} ${ell}`);
});
test('a wire strung between two supports may slide along and hang unevenly', () => {
  const i: Input = { ...sc('b'), yard: { w: 90, d: 60 }, points: [{ name: 'Mast', x: 10, y: 30, h: 40 }, { name: 'Shed', x: 60, y: 30, h: 14 }], bands: ['40'], mainBand: '40' }, c = generate(i).candidates.find(c => c.name === '40 m dipole, between two supports')!;
  assert.ok(c); const total = layout(c).reduce((t, x) => t + Math.hypot(x.b.x - x.a.x, x.b.y - x.a.y, x.b.z - x.a.z), 0); assert.ok(Math.abs(total - c.length) < 0.2); assert.ok(Math.min(...layout(c).flatMap(x => [x.a.z, x.b.z])) >= 8);
});
test('a height limit below a support is pointed out', async () => { const i = sc('b'); i.heightLimit = 25; const out = await new Planner(solve).run(i); assert.ok(out.notices.some(n => /height limit is 25 ft/.test(n))); });
test('a narrow lot still takes long wires, by sloping, turning and bending them', () => {
  const i: Input = { ...sc('b'), yard: { w: 60, d: 50 }, points: [{ name: 'Mast', x: 20, y: 36, h: 40 }], entry: { x: 20, y: 46 }, bands: ['40', '20', '15', '10'] }, names = generate(i).candidates.map(c => c.name).join();
  for (const want of [/40 m dipole, inverted-V/, /40 m off-center-fed/, /102 ft doublet/]) assert.match(names, want);
});
test('straight, equal legs give exactly the validated inverted-V', () => {
  const s = (az: number): M.Leg => ({ az, droop: 30, bendAt: null, bend: null }), a = M.invertedV({ f: 14.1, length: 10.2, apex: 12, angle: 120, azimuth: 30 }), b = M.bentDipole({ f: 14.1, length: 10.2, apex: 12, legs: [s(30), s(210)] });
  a.wires.forEach((w, k) => { assert.equal(w.segs, b.wires[k].segs); [...w.a, ...w.b].forEach((v, q) => assert.ok(Math.abs(v - [...b.wires[k].a, ...b.wires[k].b][q]) < 1e-9)); });
});
test('compass directions: an east-west wire is strongest to the north or south', async () => {
  const x = await solve(M.deck(M.dipole({ f: 14.15, length: 10.1, height: 11, azimuth: 90 }), { ground: GROUNDS.average, freqs: { start: 14.15 }, pattern: M.UPPER })), m = measures(x, 0), e = measures(x, 90);
  assert.ok([0, 180].includes(m.bestBearing)); assert.ok(m.toward! > e.toward! + 5);
});
test('side views match the plan: same positions, true heights', () => {
  const g = generate(sc('e')); for (const c of g.candidates) for (const from of ['south', 'east'] as const) { const svg = elevationView(sc('e'), c, c.length, { metric: false }, from); assert.ok(!/NaN|undefined|Infinity/.test(svg), c.name); assert.equal((svg.match(/House /g) ?? []).length, 1); }
  for (const c of [...generate(sc('f')).candidates, mineCandidate(sc('f').mine!)]) for (const from of ['south', 'east'] as const) { const svg = elevationView(sc('f'), c, c.length, { metric: false }, from); assert.ok(!/NaN|undefined|Infinity|width="-/.test(svg), c.name); }
  assert.ok(!/NaN|undefined|Infinity/.test(yard(sc('f'), { metric: true }, undefined, true).svg)); for (const sel of ['lot', 'house', 'o0', 'o1', 'p0', null]) assert.ok(!/NaN|undefined|Infinity/.test(yard(sc('g'), { metric: false }, undefined, true, { sel, corner: 1 }).svg), String(sel));
  const ns = g.candidates.find(c => c.name === '20 m dipole, inverted-V')!; assert.deepEqual(sides(ns, ns.length), ['east'], 'a north-south wire is drawn from the east');
});
test('a tuner is never assumed to match everything', () => {
  const z = { r: 50, x: 0 }; assert.equal(matchOf(1.5, 1, 'none', z), 'direct'); assert.equal(matchOf(2.5, 1, 'none', z), 'no'); assert.equal(matchOf(2.5, 1, 'internal', z), 'tuner'); assert.equal(matchOf(5, 1, 'internal', z), 'no');
  assert.equal(matchOf(30, 1, 'wide', z), 'hard'); assert.equal(matchOf(500, 1, 'wide', z), 'no'); assert.equal(matchOf(1.2, 6, 'wide', z), 'no', 'low SWR does not excuse a lossy line');
});
for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) test(`scenario ${id.toUpperCase()} gives checked, distinct, useful choices`, async () => {
  const i = sc(id), p = new Planner(solve), out = await p.run(i); assert.ok(out.picks.length >= 3 && out.picks.length <= 6, String(out.picks.length));
  assert.equal(new Set(out.picks.map(a => a.c.name)).size, out.picks.length); assert.ok(out.others.length > 0);
  assert.ok(!JSON.stringify(out).toLowerCase().includes('linked')); for (const a of out.picks) { assert.ok(a.titles.length && a.why.length); for (const b of a.bands.filter(b => b.covered)) { assert.ok(['pass', 'sensitive'].includes(b.status!)); assert.ok(b.lossDb <= 3 && Number.isFinite(b.net)); } }
  const names = out.picks.map(a => a.c.kind);
  if (id === 'a') { assert.ok(out.picks.some(p => p.bands.filter(b => b.covered).length === 4)); assert.ok(out.others.some(o => /vertical/.test(o.name))); }
  if (id === 'b') assert.ok(names.includes('doublet'), 'uses the ladder line and tuner');
  if (id === 'c') for (const a of out.picks) { assert.equal(a.c.buy.length, 0); assert.ok(a.c.wireFt <= 75); }
  if (id === 'd') { assert.ok(names.includes('vertical') && (names.includes('vee') || names.includes('ocf'))); assert.ok(out.notices.length, 'explains vertical versus wire'); }
  const again = await new Planner(solve).run(i); assert.deepEqual(again.picks.map(a => [a.c.id, a.score.total]), out.picks.map(a => [a.c.id, a.score.total]));
});
test('changing weights re-ranks without starting over', async () => {
  const i = sc('a'), p = new Planner(solve), a = await p.run(i), n = p.simulations, b = await p.rank({ coverage: 0, performance: 0, simplicity: 0, purchases: 0, visibility: 3 });
  assert.ok(b.picks[0].c.wireFt < a.picks[0].c.wireFt); assert.ok(p.simulations - n < n);
});
test('an impossible yard gets reasons, not a forced answer', async () => {
  const i = { ...sc('a'), yard: { w: 14, d: 14 }, points: [{ name: 'Post', x: 7, y: 7, h: 10 }], entry: { x: 2, y: 2 }, bands: ['80', '40'], mainBand: '80' }, out = await new Planner(solve).run(i);
  assert.equal(out.picks.length, 0); assert.ok(out.others.length >= 3);
});
test('cancel stops the work', async () => { const p = new Planner(async d => { p.cancel(); return solve(d); }); await assert.rejects(p.run(sc('b')), Cancelled); });
test('a solver that never loads stops the planner with its reason, instead of "nothing fits"', async () => { let n = 0; await assert.rejects(new Planner(async () => { n++; const e = new Error('The solver file could not be loaded (403)'); e.name = 'SolverUnavailable'; throw e; }, 3).run(sc('b')), /could not be loaded \(403\)/); assert.ok(n <= 3, 'it does not keep trying'); });
test('failed simulations are reported, never ranked', async () => { const out = await new Planner(async () => { throw new Error('boom'); }).run(sc('b')); assert.equal(out.picks.length, 0); assert.ok(out.others.some(o => /failed: boom/.test(o.reason))); });

const span = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
test('new shapes use exactly the wire they say, join up, and are fed where they say', () => {
  const four: Input = { ...sc('b'), yard: { w: 150, d: 150 }, points: [[20, 20, 40], [130, 22, 38], [128, 130, 44], [22, 126, 36]].map(([x, y, h], k) => ({ name: `P${k}`, x, y, h })), bands: ['80', '40', '20', '10'], mainBand: '40' }; const kinds = new Set<string>();
  for (const i of [four, sc('a'), sc('d'), sc('g'), { ...sc('g'), goal: 'dx' as const }, { ...sc('g'), random: { length: 'any' as const, back: 'coax' as const } }]) for (const c of generate(i).candidates) for (const L of [c.length, c.length * 0.98, c.length * 1.015]) {
    if (!c.path && !c.fan) continue; kinds.add(c.loop ?? c.kind); const w = layout(c, L), total = w.filter(x => x.role !== 'coax').reduce((t, x) => t + span(x.a, x.b), 0);
    if (c.path) { const p = c.path(L); assert.ok(Math.abs(total - (L + (c.backIs === 'wire' ? c.back! : 0))) < Math.max(0.4, 0.004 * L), `${c.name}: ${total} for ${L}`); const f = along(p, p.feedAt), m = w[0]; assert.ok(span(f, { x: (m.a.x + m.b.x) / 2, y: (m.a.y + m.b.y) / 2, z: (m.a.z + m.b.z) / 2 }) < 1.2, `${c.name} feed`);
      const ends = w.flatMap(x => [x.a, x.b]), loose = ends.filter(e => ends.filter(q => span(e, q) < 0.01).length === 1).length; assert.equal(loose, p.closed ? 0 : 2, `${c.name} has ${loose} loose ends`); }
    else assert.ok(Math.abs(total - L - c.fan!.reduce((t, d) => t + d.length, 0)) < 0.4, c.name);
  }
  assert.deepEqual([...kinds].sort(), ['delta', 'endfed', 'fan', 'level', 'random', 'square']);
});
test('running simulations side by side gives exactly the same plan', async () => {
  const slow = async (d: string) => { await new Promise(r => setTimeout(r, d.length % 7)); return solve(d); }, strip = (p: Awaited<ReturnType<Planner['run']>>) => JSON.stringify([p.picks.map(a => [a.c.name, a.length, a.score, a.why, a.tradeoffs, a.bands.map(b => [b.band.id, b.net, b.swr])]), p.others, p.notices, p.moves, p.simulations]);
  assert.equal(strip(await new Planner(slow, 4).run(sc('b'))), strip(await new Planner(solve).run(sc('b'))));
});
test('every wanted band gets its own dipole, not only the first three', () => { const names = generate({ ...sc('b'), yard: { w: 200, d: 200 }, points: [{ name: 'Mast', x: 100, y: 100, h: 50 }], entry: { x: 90, y: 90 }, bands: BANDS.map(b => b.id), mainBand: '20' }).candidates.map(c => c.name); for (const b of BANDS) assert.ok(names.includes(`${b.label} dipole, inverted-V`), b.label); });
test('random wires: one length, coax only, or none, as asked', async () => {
  const at = (random: Input['random']) => generate({ ...sc('b'), random }).candidates.filter(c => c.kind === 'random'); assert.equal(at({ length: 'none', back: 'any' }).length, 0);
  assert.deepEqual(new Set(at({ length: 58, back: 'any' }).map(c => c.length)), new Set([58])); assert.deepEqual(new Set(at({ length: 58, back: 'any' }).map(c => c.back)), new Set([13, 29]));
  for (const c of at({ length: 'any', back: 'coax' })) { assert.equal(c.backIs, 'coax'); const end = c.path!(c.length).pts[0]; assert.ok(Math.hypot(end.x - 25, end.y - 20) < 0.01, 'the coax runs to the station'); }
  const p = await new Planner(solve).run({ ...sc('b'), random: { length: 84, back: 'coax' } }), shown = p.picks.find(a => a.c.kind === 'random'), left = p.others.find(o => o.name.startsWith('84 ft random wire')); assert.ok(shown || left, 'a length that was asked for is always answered');
  assert.ok(!at({ length: 'any', back: 'any' }).some(c => c.length < 34), 'nothing under a quarter wave on 40 m');
});
test('transformer loss: as stated into its rated load, more into a higher impedance, less into a lower one', () => {
  const at = (r: number) => lossy({ r, x: 0 }, 1).lossDb; assert.ok(Math.abs(at(50) - 1) < 1e-9); assert.ok(at(200) > 2 && at(12) < 0.4);
  const c = chain({ r: 7350, x: 0 }, 7.1, [{ ratio: 49, lossDb: 1 }]); assert.ok(swr(c.zIn) < 3 && Math.abs(c.lossDb - at(150)) < 1e-9); assert.equal(chain({ r: 100, x: 0 }, 7.1, [{ ratio: 2 }]).lossDb, 0);
});
test('feedpoints in parallel: impedance is one volt over the total current', async () => {
  const leg = (az: number): M.Leg => ({ az, droop: 20, bendAt: null, bend: null }), far = M.fan({ f: 14.15, apex: 12, gap: 0, dipoles: [{ length: 10, legs: [leg(0), leg(180)] }] }), one = (await solve(M.deck(far, { ground: null, freqs: { start: 14.15 } }))).points[0].z;
  const apart: M.Model = { ...far, wires: [...far.wires, ...far.wires.map(w => ({ ...w, a: [w.a[0] + 3000, w.a[1], w.a[2]] as M.Vec, b: [w.b[0] + 3000, w.b[1], w.b[2]] as M.Vec }))], also: [{ wire: far.wires.length + 1, seg: 1 }] }, two = (await solve(M.deck(apart, { ground: null, freqs: { start: 14.15 } }))).points[0].z;
  assert.ok(Math.hypot(two.r - one.r / 2, two.x - one.x / 2) < 0.02 * Math.hypot(one.r, one.x), `${two.r} ${two.x} against half of ${one.r} ${one.x}`);
});
test('the random wire table has a row per length and never fills a gap with a number', () => { for (const t of Object.values(RANDOM_TABLE)) { assert.equal(t.length, RANDOM.length); t.forEach((r, k) => { assert.equal(r.length, BANDS.length); BANDS.forEach((b, q) => assert.equal(r[q] === null, RANDOM[k] < (0.98 * 0.25 * 983.571) / b.f, `${RANDOM[k]} ft ${b.label}`)); }); } });
const wireOf = (c: Parameters<typeof layout>[0], L: number) => layout(c, L).filter(x => x.role !== 'coax').reduce((t, x) => t + span(x.a, x.b), 0), tops = (c: Parameters<typeof layout>[0], L: number) => layout(c, L).flatMap(x => [x.a.z, x.b.z]);
test('a wrong height guess moves the top, never the length of wire, and leaves low ends where they are tied', () => {
  const kinds = new Set<string>(), four: Input = { ...sc('b'), yard: { w: 150, d: 150 }, points: [[20, 20, 40], [130, 22, 38], [128, 130, 44], [22, 126, 36]].map(([x, y, h], k) => ({ name: `P${k}`, x, y, h })), bands: ['40', '20'], mainBand: '40' };
  for (const i of [four, sc('a'), sc('d'), sc('e'), sc('g')]) for (const c of generate(i).candidates) {
    kinds.add(c.loop ?? c.kind); assert.equal(atHeight(c, 1), c); const L = c.length, was = wireOf(c, L);
    for (const rise of [0.9, 1.1]) { const q = atHeight(c, rise), now = wireOf(q, L); assert.ok(!tops(q, L).some(Number.isNaN), c.name); assert.ok(Math.abs(now - was) < 0.012 * was, `${c.name} ${rise}: wire ${was} became ${now}`);
      const a = Math.max(...tops(c, L)), b = Math.max(...tops(q, L)), straight = c.kind === 'vertical' && c.topAz === undefined; if (!straight) assert.ok(rise < 1 ? b < a : b > a, `${c.name} ${rise}: top ${a} became ${b}`); if (c.legs && !c.second && !c.fan) for (const k of [0, 1] as const) { const l = c.legs[k], z = (x: typeof c) => alongLeg(x, k, legFeet(c, k, L)).z; if (Math.abs(q.legs![k].droop) < 89) assert.ok(Math.abs(z(q) - z(c)) < 0.05, `${c.name}: end ${z(c)} became ${z(q)} (${l.droop})`); } }
  }
  assert.ok(kinds.size >= 12, [...kinds].join());
});
test('the guess test: soil cases equal the plan\'s own soil range, and it is the same every time', async () => {
  const i = sc('b'), P = new Planner(solve), p = await P.run(i), s = await P.stress(p.picks), again = await P.stress(p.picks), wide = new Planner(solve, 4); assert.deepEqual(again, s); await wide.run(i); assert.deepEqual((await wide.stress((await wide.rank(i.weights)).picks)).cases.map(c => c.order), s.cases.map(c => c.order));
  assert.deepEqual(s.planned, [...p.picks].sort((a, b) => b.score.total - a.score.total || (a.c.id < b.c.id ? -1 : 1)).map(a => a.c.name), 'with nothing nudged, the order is the plan\'s');
  p.picks.forEach((a, k) => a.bands.forEach((r, b) => { if (!r.range) return; const net = (id: string) => s.cases.find(c => c.id === id)!.bands[k][b]!.net; assert.ok(Math.abs(Math.min(net('poor'), net('rich'), r.net) - r.range[0]) < 0.12 && Math.abs(Math.max(net('poor'), net('rich'), r.net) - r.range[1]) < 0.12, `${a.c.name} ${r.band.label}`); }));
  const rows = spread(s, p.picks[0], 0); assert.equal(rows.length, p.picks[0].bands.filter(b => b.covered).length); for (const r of rows) assert.ok(r.low <= r.planned && r.high >= r.planned && r.swrLow <= r.swr && r.swrHigh >= r.swr); const v = verdict(s); assert.equal(v.holds, s.cases.every(c => c.order[0] === s.planned[0]));
});
test('comparing plans: identical plans differ by nothing, and a change is named and measured', async () => {
  const i = sc('b'), P = new Planner(solve), p = await P.run(i), same = compare({ input: i, plan: p }, { input: structuredClone(i), plan: p }, p.picks[0]); assert.deepEqual(same.changes, []); assert.ok(same.best.every(r => r.diff === 0) && same.same!.rows.every(r => r.diff === 0)); assert.deepEqual([same.opened, same.closed], [[], []]);
  const j = structuredClone(i); j.points[0].h = 24; j.coax = 'lmr400'; const q = await new Planner(solve).run(j, undefined, p.picks[0].c.name), c = compare({ input: i, plan: p }, { input: j, plan: q }, p.picks[0]); assert.deepEqual(c.changes, ['Mast 24 ft high instead of 40 ft', 'LMR-400 for the coax instead of RG-8X']);
  for (const r of c.best) { const top = (x: Plan) => Math.max(...x.picks.flatMap(a => a.bands.filter(b => b.covered && b.band.id === r.band.id).map(b => b.net))); assert.ok(Math.abs(r.diff! - (top(q) - top(p))) < 1e-9); } assert.ok(c.best.find(r => r.band.id === '40')!.diff! < -1, 'a much lower mast hurts 40 m'); assert.match(c.words, /weaker/); assert.ok(c.same!.gone || c.same!.rows.length);
  assert.match(compare({ input: i, plan: p }, { input: { ...i, goal: 'regional' }, plan: p }).words, /cannot be compared/); assert.deepEqual(changes(i, { ...i, points: [{ ...i.points[0], x: 57 }, { name: 'Oak', x: 5, y: 5, h: 30 }] }), ['Mast moved 12 ft east', 'Oak added, 30 ft high']);
});
