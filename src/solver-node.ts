import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { parseOutput, type NecResult, NecError } from './nec-output.ts';
const require = createRequire(import.meta.url), dist = new URL('../engine/dist/', import.meta.url);
const create = require(new URL('nec2c.cjs', dist).pathname);
const compiled = new WebAssembly.Module(readFileSync(new URL('nec2c.wasm', dist)));
/** Runs one deck in a fresh solver instance, so a crash cannot affect the next run. */
export async function solveText(input: string): Promise<string> {
  const m = await create({ print() {}, printErr() {}, instantiateWasm(im: WebAssembly.Imports, ok: Function) { const i = new WebAssembly.Instance(compiled, im); ok(i, compiled); return i.exports; } });
  m.FS.writeFile('/in.nec', input);
  try { m._nec_run(); } catch (e: any) { if (e?.name !== 'ExitStatus') throw new NecError(`Solver crashed: ${e?.message ?? e}`); }
  try { return m.FS.readFile('/out.txt', { encoding: 'utf8' }); } catch { throw new NecError('The solver wrote no output'); }
}
export const solve = async (input: string): Promise<NecResult> => parseOutput(await solveText(input));
