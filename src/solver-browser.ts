import type { NecResult } from './nec-output.ts';
/** Name of the error that means the solver never started, as opposed to one simulation failing. */
export const NO_SOLVER = 'SolverUnavailable';
/** The solver file, or a function that fetches it when it is first needed. */
export type Wasm = ArrayBuffer | (() => Promise<ArrayBuffer>);
/** Runs decks one at a time in a worker. A timeout kills the worker and starts a new one. */
export class BrowserSolver {
  private worker!: Worker; private id = 0; private queue: Promise<unknown> = Promise.resolve();
  private url: string; private wasm: Wasm; private timeoutMs: number;
  lastMs = 0; compileMs = 0;
  constructor(workerUrl: string, wasm: Wasm, timeoutMs = 30000) { this.url = workerUrl; this.wasm = wasm; this.timeoutMs = timeoutMs; }
  private send(msg: object): Promise<any> {
    return new Promise((ok, no) => {
      const id = ++this.id, w = this.worker, stop = (m: string) => { w.terminate(); this.worker = undefined as any; no(new Error(m)); };
      const timer = setTimeout(() => stop('The solver took too long and was stopped'), this.timeoutMs);
      w.onerror = () => { clearTimeout(timer); stop('The solver could not run in this browser'); };
      w.onmessage = e => { if (e.data.id !== id) return; clearTimeout(timer); e.data.error ? no(new Error(e.data.error)) : ok(e.data); };
      w.postMessage({ id, ...msg });
    });
  }
  /** Loads the solver. If that fails nothing can be simulated, so the error is marked for the planner to stop on. */
  async start() {
    if (this.worker) return;
    try { const wasm = typeof this.wasm === 'function' ? await this.wasm() : this.wasm; this.worker = new Worker(this.url); this.compileMs = (await this.send({ wasm })).ms; }
    catch (e) { this.worker?.terminate(); this.worker = undefined as any; const x = new Error((e as Error).message || 'The solver could not start'); x.name = NO_SOLVER; throw x; }
  }
  solve = (deck: string): Promise<NecResult> => {
    const job = this.queue.then(async () => { await this.start(); const r = await this.send({ deck }); this.lastMs = r.ms; return r.result; });
    this.queue = job.catch(() => {}); return job;
  };
}
/** Several workers, each with its own copy of the solver. A job goes to the one with the least waiting. */
export class SolverPool {
  private all: { s: BrowserSolver; busy: number }[];
  constructor(size: number, workerUrl: string, wasm: Wasm) { this.all = Array.from({ length: size }, () => ({ s: new BrowserSolver(workerUrl, wasm), busy: 0 })); }
  get lanes() { return this.all.length; }
  solve = async (deck: string): Promise<NecResult> => { const w = this.all.reduce((a, b) => (b.busy < a.busy ? b : a)); w.busy++; try { return await w.s.solve(deck); } finally { w.busy--; } };
}
/** One processor core is left for the page. Phones and old machines report few cores, or none. */
export const poolSize = (cores: number | undefined) => Math.min(4, Math.max(1, (cores ?? 2) - 1));
