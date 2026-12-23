/** Runs every numerical gate over the benchmark set and writes docs/scan.json. */
import { writeFileSync } from 'node:fs';
import { cases } from './cases.ts'; import { evaluate } from '../src/evaluate.ts'; import { solve } from '../src/solver-node.ts'; import { LINES } from '../src/data.ts';
const rows = [];
for (const c of cases()) {
  const feed = /doublet|long, bent/.test(c.id) ? [{ line: LINES.w551, feet: 50 }, { line: LINES.rg8x, feet: 10 }] : [...(/off-centre/.test(c.id) ? [{ ratio: 4 }] : /end-fed/.test(c.id) ? [{ ratio: 49 }] : /loop/.test(c.id) ? [{ ratio: 2 }] : []), { line: LINES.rg8x, feet: 60 }];
  const r = await evaluate(c.make, c.f, c.ground, feed, solve);
  rows.push({ id: c.id, status: r.status, checks: r.checks.filter(x => ['average-gain', 'convergence'].includes(x.id) || !x.ok).map(x => `${x.id}: ${x.detail}`) });
}
writeFileSync('docs/scan.json', JSON.stringify(rows, null, 1) + '\n');
for (const s of ['pass', 'sensitive', 'fail']) console.log(s, rows.filter(r => r.status === s).length);
for (const r of rows.filter(r => r.status === 'fail')) console.log(r.id, r.checks);
