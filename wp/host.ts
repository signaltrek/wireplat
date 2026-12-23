/** Puts the planner inside its own shadow root on a WordPress page. The theme's styles stay out and ours stay in. */
import type { Env } from '../web/env.ts'; import { siteTheme } from './theme.ts';
declare const PAGE_CSS: string, PAGE_HTML: string, FILES: Record<string, string>, VERSION: string;
export const host = document.querySelector<HTMLElement>('.wireplat-app')!, base = host.dataset.base!;
/** Fetches a plugin file and says plainly what went wrong if the host will not serve it. A failure is not remembered, so trying again works. */
export function lazy(name: string): () => Promise<ArrayBuffer> { let got: Promise<ArrayBuffer> | null = null; return () => (got ??= fetch(base + FILES[name]).then(r => { if (!r.ok) throw new Error(`The solver file could not be loaded (${r.status})`); return r.arrayBuffer(); }).catch(e => { got = null; throw e; })); }
export function open(e: HTMLElement, css: string, html: string) { const root = e.attachShadow({ mode: 'open' }); siteTheme(e); root.innerHTML = `<style>${css}</style><div class="page">${html}</div>`; return root; }
/** On a page without a title of its own, the planner's name is the page heading. */
const html = document.querySelector('h1') ? PAGE_HTML : PAGE_HTML.replace('<h2 class="name">Wireplat</h2>', '<h1 class="name">Wireplat</h1>'), root = open(host, PAGE_CSS, html), wasm = lazy('nec2c.wasm');
(globalThis as unknown as { WIREPLAT: Env }).WIREPLAT = { root, worker: base + FILES['solver.js'], wasm, canPrint: true, canSave: true, version: VERSION };
