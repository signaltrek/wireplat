/** Bundles the planner into one HTML file. Run: npm i --no-save esbuild@0.28.2 && node web/build.ts */
import { build } from 'esbuild'; import { readFileSync, writeFileSync } from 'node:fs';
const at = (p: string) => new URL(p, import.meta.url).pathname, js = async (entry: string) => (await build({ entryPoints: [at(entry)], bundle: true, write: false, format: 'iife', target: 'safari16' })).outputFiles[0].text;
const worker = readFileSync(at('../engine/dist/nec2c.cjs'), 'utf8') + '\n' + await js('../src/solver-worker.ts');
const app = `const WASM_B64=${JSON.stringify(readFileSync(at('../engine/dist/nec2c.wasm')).toString('base64'))};\nglobalThis.WIREPLAT={root:document,worker:URL.createObjectURL(new Blob([${JSON.stringify(worker)}],{type:'text/javascript'})),wasm:Uint8Array.from(atob(WASM_B64),c=>c.charCodeAt(0)).buffer,canPrint:self===top,canSave:self===top,version:${JSON.stringify(JSON.parse(readFileSync(at('../package.json'), 'utf8')).version)}};\n${await js('./main.ts')}`.replace(/<\/script/gi, '<\\/script');
writeFileSync(at('./index.html'), readFileSync(at('./page.html'), 'utf8').replace('/*APP*/', () => app)); console.log('web/index.html');
