/** Browser worker: one deck in, one result or error out. createNec2c comes from engine/dist/nec2c.cjs. */
import { parseOutput } from './nec-output.ts';
declare const createNec2c: any; const scope = self as any; let compiled: WebAssembly.Module;
scope.onmessage = async (e: MessageEvent) => {
  const { id, wasm, deck } = e.data;
  try {
    if (wasm) { const t = performance.now(); compiled = await WebAssembly.compile(wasm); return scope.postMessage({ id, ms: performance.now() - t }); }
    const t = performance.now();
    const m = await createNec2c({ print() {}, printErr() {}, instantiateWasm(im: any, ok: Function) { WebAssembly.instantiate(compiled, im).then(i => ok(i, compiled)); return {}; } });
    m.FS.writeFile('/in.nec', deck);
    try { m._nec_run(); } catch (x: any) { if (x?.name !== 'ExitStatus') throw x; }
    const result = parseOutput(m.FS.readFile('/out.txt', { encoding: 'utf8' }));
    scope.postMessage({ id, ms: performance.now() - t, result });
  } catch (x: any) { scope.postMessage({ id, error: String(x?.message ?? x) }); }
};
