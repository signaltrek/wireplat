/** What the page is running in. Set up by whichever host loads it: web/build.ts for the single file, wp/host.ts for WordPress. */
import type { Wasm } from '../src/solver-browser.ts';
export type Env = { root: Document | ShadowRoot; worker: string; wasm: Wasm; canPrint: boolean; canSave: boolean; version: string };
export const env = (globalThis as unknown as { WIREPLAT: Env }).WIREPLAT;
