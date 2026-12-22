/** Rebuilds test/reference.json from two independent native solvers.
 *  NEC2PP = nec2++ binary; NECF and SOMNEC = the original Fortran programs, built with
 *  gfortran -O0 -fno-automatic -finit-local-zero -std=legacy (higher optimization breaks them). */
import { execFileSync } from 'node:child_process'; import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
import { cases } from './cases.ts'; import * as M from '../src/model.ts';
const { NEC2PP, NECF, SOMNEC } = process.env; if (!NEC2PP || !NECF || !SOMNEC) throw new Error('Set NEC2PP, NECF and SOMNEC');
const dir = mkdtempSync(join(tmpdir(), 'nec-')), opt = { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'] as any };
function read(file: string) {
  const t = readFileSync(join(dir, file), 'latin1'), row = t.split('ANTENNA INPUT PARAMETERS')[1].split('\n').map(l => l.match(/[-+]?\d+\.\d+E[-+]\d+/g)).find(v => v && v.length >= 6)!;
  let peak = -999; for (const l of t.split('RADIATION PATTERNS')[1].split('\n')) { const v = l.replace(/-999\.99/g, ' -999.99').match(/[-+]?\d+\.\d+/g); if (v && v.length >= 8) peak = Math.max(peak, Number(v[4])); }
  return { r: Number(row[4]), x: Number(row[5]), peak };
}
const out: Record<string, any> = {};
for (const c of cases()) {
  writeFileSync(join(dir, 'a.nec'), M.deck(c.make(M.NORMAL), { ground: c.ground, freqs: { start: c.f }, pattern: M.UPPER }));
  for (const f of ['p.out', 'f.out']) rmSync(join(dir, f), { force: true });
  execFileSync(NEC2PP, ['-i', 'a.nec', '-o', 'p.out'], opt);
  execFileSync(SOMNEC, [], { ...opt, input: `${c.ground.eps},${c.ground.sigma},${c.f},0\n` });
  execFileSync(NECF, ['a.nec', 'f.out'], opt);
  out[c.id] = { nec2pp: read('p.out'), fortran: read('f.out') };
}
writeFileSync('test/reference.json', JSON.stringify(out, null, 0).replace(/\},"/g, '},\n"') + '\n'); rmSync(dir, { recursive: true });
console.log(Object.keys(out).length, 'reference cases');
