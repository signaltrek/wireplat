import { BANDS, band } from '../src/bands.ts'; import { GROUNDS, LINES } from '../src/data.ts'; import { SCENARIOS } from '../src/scenarios.ts'; import { Planner, CRITERIA, Cancelled, lineTip, versus, notCounted, voltWarnings, type Assessed, type Pick, type Plan } from '../src/planner.ts'; import { isLadder, floorFt, alongLeg, legFeet, topFeet, OCF, ROOF_GAP, TREE_GAP, mineIssues, onLot, type Input, type Move, type Obstacle } from '../src/candidates.ts'; import { BrowserSolver } from '../src/solver-browser.ts'; import { wavelength, FT } from '../src/units.ts'; import { isRun } from '../src/evaluate.ts'; import { heart, outline, resize, settle, tangled, type Shaped } from '../src/shape.ts'; import { yard, elevationView, sides, swrChart, elevation, len, esc, point, type Units, type YardView } from './draw.ts';
declare const WASM_B64: string, WORKER_SRC: string;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T, KEY = 'wireplat-1';
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
let input: Input = structuredClone(SCENARIOS[4].input), units: Units = { metric: false }, plan: Plan | null = null, chosen = 0, stale = false, busy = false, view: YardView;
try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s?.input?.points) { input = { ...input, house: null, balun: false, obstacles: [], mine: null, coax: 'rg8x', watts: 100, ...s.input }; if (input.mine) input.mine = { ...input.mine, coax: input.mine.coax ?? 'rg8x' }; units = s.units ?? units; } } catch { /* storage is optional */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ input, units })); } catch { /* storage is optional */ } };
const solver = new BrowserSolver(URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' })), Uint8Array.from(atob(WASM_B64), c => c.charCodeAt(0)).buffer), planner = new Planner(solver.solve);
const k = () => (units.metric ? 0.3048 : 1), show = (ft: number) => String(Math.round(ft * k() * 10) / 10), u = () => (units.metric ? 'm' : 'ft');

// --- form ---------------------------------------------------------------
// The plan is the editor. Tapping something selects it, and its numbers appear under the plan.
type Kind = Obstacle['kind'] | 'support' | 'house';
const KIND: Record<Kind, string> = { support: 'Support', tree: 'Tree', building: 'Shed', power: 'Power line', area: 'No-wire area', house: 'House' };
/** What is selected: lot, house, entry, mine, p0 for the first support, o0 for the first obstacle. */
let sel: string | null = null, corner: number | null = null, placing: Kind | null = null;
const past: string[] = []; let last = '', lastKey = '', lastTime = 0;
const num = (id: string, label: string, ft: number | null, hint = '') => `<label for="${id}">${label}<span class="num"><input id="${id}" type="number" inputmode="decimal" step="any" min="0" value="${ft === null ? '' : show(ft)}" ${hint ? `placeholder="${hint}"` : ''}><i>${u()}</i></span></label>`;
/** Like num(), for places that can be west or south of the lot. */
const spot = (id: string, label: string, ft: number) => num(id, label, ft).replace(' inputmode="decimal"', '').replace(' min="0"', '');
const deg = (id: string, label: string, v: number, unit = '°') => `<label for="${id}">${label}<span class="num"><input id="${id}" type="number" inputmode="numeric" step="1" value="${Math.round(v)}"><i>${unit}</i></span></label>`;
const name = (id: string, label: string, v: string, max: number) => `<label for="${id}">${label}<input id="${id}" value="${esc(v)}" maxlength="${max}"></label>`;
const lineOptions = (now: string, coaxOnly = false) => Object.values(LINES).filter(l => !l.id.endsWith('wet') && !(coaxOnly && isLadder(l.id))).map(l => `<option value="${l.id}" ${l.id === now ? 'selected' : ''}>${l.label}</option>`).join('');
const size = (b: { w: number; d: number }) => `${len(b.w, units).replace(/ \S+$/, '')} × ${len(b.d, units)}`;

/** The box behind the selection, when it has corners that can be moved. The lot always starts at 0, 0. */
function boxOf(id: string | null): Shaped | null {
  if (id === 'lot') return { x: 0, y: 0, ...input.yard }; if (id === 'house') return input.house; const o = id?.[0] === 'o' ? input.obstacles[+id.slice(1)] : null; return o && (o.kind === 'building' || o.kind === 'area') ? o : null;
}
/** Take a changed lot. If its west or south edge moved, everything on it is measured again from the new corner. */
function keepLot(b: Shaped) {
  settle(b); const { x, y } = b; input.yard = { w: b.w, d: b.d, ...(b.shape ? { shape: b.shape } : {}) }; if (!x && !y) return;
  const all: { x: number; y: number }[] = [...input.points, input.entry, ...input.obstacles, ...(input.house ? [input.house] : []), ...(input.mine ? [input.mine] : [])]; for (const q of all) { q.x -= x; q.y -= y; } for (const o of input.obstacles) { o.x2 -= x; o.y2 -= y; }
}
const items = (): [string, string, string][] => [
  ['lot', 'Lot', input.yard.shape ? `${input.yard.shape.length} corners, ${size(input.yard)} overall` : size(input.yard)], ...(input.house ? [['house', 'House', `${size(input.house)}, roof ${len(input.house.h, units)}`] as [string, string, string]] : []),
  ...input.points.map((p, k): [string, string, string] => [`p${k}`, p.name, `support, ${len(p.h, units)} high`]), ['entry', 'Station', 'where the feedline comes in'],
  ...input.obstacles.map((o, k): [string, string, string] => [`o${k}`, o.name, o.kind === 'tree' ? `tree, ${len(o.h, units)} high` : o.kind === 'building' ? `${size(o)}, roof ${len(o.h, units)}` : o.kind === 'area' ? `no wires, ${size(o)}` : 'power line']), ...(input.mine ? [['mine', 'Antenna you have', `${len(input.mine.length, units)}, up ${len(input.mine.h, units)}`] as [string, string, string]] : [])];
const mineTrouble = () => mineProblem() ?? mineIssues(input).map(convert).join(' ');
function drawList() { const bad = input.mine ? mineTrouble() : ''; $('things').innerHTML = items().map(([id, a, b]) => `<li><button type="button" data-select="${id}" aria-pressed="${sel === id}"><b>${esc(a)}</b><span>${esc(b)}</span></button>${id === 'mine' && bad ? `<p class="bad">${esc(bad)}</p>` : ''}</li>`).join(''); }

const shapeButtons = (b: Shaped, what: string) => b.shape ? `<p class="note">Drag a corner to move it. Drag a + to add one.</p><div class="adds plain">${corner !== null && b.shape.length > 3 ? '<button type="button" class="quiet" data-do="cut">Remove this corner</button>' : ''}<button type="button" class="quiet" data-do="square">Make it a rectangle</button></div>` : `<div class="adds plain"><button type="button" class="quiet" data-do="free">${what} is not a rectangle</button></div>`;
function drawEdit() {
  const box = $('edit'), n = sel ? +sel.slice(1) : 0, b = boxOf(sel); let title = '', body = '', gone = '';
  if (sel === 'lot') { title = 'Lot'; body = `<div class="row">${num('w', 'East to west', input.yard.w)}${num('d', 'North to south', input.yard.d)}</div>${shapeButtons(b!, 'My lot')}`; }
  else if (sel === 'house' && input.house) { const h = input.house; title = 'House'; gone = 'Remove'; body = `<div class="row">${num('hh', 'Roof peak', h.h)}${num('hw', 'East to west', h.w)}${num('hd', 'North to south', h.d)}${num('hx', 'From west side', h.x)}${num('hy', 'From south side', h.y)}</div>${shapeButtons(b!, 'My house')}`; }
  else if (sel === 'entry') { title = 'Station'; body = `<p class="note">Put it where the feedline enters the building.</p><div class="row">${num('ex', 'From west side', input.entry.x)}${num('ey', 'From south side', input.entry.y)}</div>`; }
  else if (sel === 'mine' && input.mine) { title = 'Antenna you have'; gone = 'Remove'; body = mineFields(input.mine); }
  else if (sel?.[0] === 'p') { const p = input.points[n]; title = p.name; gone = input.points.length > 1 ? 'Remove' : ''; body = `<div class="row">${name(`pn${n}`, 'Name', p.name, 16)}${num(`ph${n}`, 'Usable height', p.h)}${num(`px${n}`, 'From west side', p.x)}${num(`py${n}`, 'From south side', p.y)}</div>`; }
  else if (sel?.[0] === 'o') { const o = input.obstacles[n]; title = o.name; gone = 'Remove'; body = `<div class="row">${name(`on${n}`, 'Name', o.name, 20)}${o.kind === 'tree' ? num(`oh${n}`, 'Height', o.h) + num(`or${n}`, 'Branch width', o.r * 2) + spot(`ox${n}`, 'From west side', o.x) + spot(`oy${n}`, 'From south side', o.y)
    : o.kind === 'power' ? spot(`ox${n}`, 'End 1, from west', o.x) + spot(`oy${n}`, 'End 1, from south', o.y) + spot(`oX${n}`, 'End 2, from west', o.x2) + spot(`oY${n}`, 'End 2, from south', o.y2)
    : (o.kind === 'building' ? num(`oh${n}`, 'Roof peak', o.h) : '') + num(`ow${n}`, 'East to west', o.w) + num(`od${n}`, 'North to south', o.d) + spot(`ox${n}`, 'From west side', o.x) + spot(`oy${n}`, 'From south side', o.y)}</div>${b ? shapeButtons(b, 'It') : ''}`; }
  else sel = null;
  box.innerHTML = sel ? `<div class="head"><h2>${esc(title)}</h2>${gone ? `<button type="button" class="quiet" data-do="remove" aria-label="Remove ${esc(title)}">${gone}</button>` : ''}<button type="button" class="quiet" data-do="done">Done</button></div>${body}` : '';
  box.hidden = !sel;
}
const ASK: Record<Kind, string> = { support: 'Tap where the mast or tie point is.', tree: 'Tap where the trunk is.', building: 'Drag across the plan to draw it, or tap to place one.', area: 'Drag across the plan to mark it, or tap to place one.', house: 'Drag across the plan to draw the house, or tap to place one.', power: 'Drag along the power line, from one end to the other.' };
function drawTools() {
  const can: Kind[] = [...(input.points.length < 3 ? ['support' as Kind] : []), ...(input.house ? [] : ['house' as Kind]), ...(input.obstacles.length < 12 ? (['tree', 'building', 'power', 'area'] as Kind[]) : [])];
  $('tools').innerHTML = placing ? `<p role="status"><b>${ASK[placing]}</b></p><button type="button" class="quiet" data-do="stop">Cancel</button>` : `${can.map(q => `<button type="button" class="quiet" data-add="${q}">${q === 'building' ? 'Shed or garage' : KIND[q]}</button>`).join('')}<button type="button" class="quiet undo" data-do="undo" ${past.length ? '' : 'disabled'}>Undo</button>`;
  $('hint').hidden = !!placing; plot.classList.toggle('placing', !!placing);
}
function mineFields(m: NonNullable<Input['mine']>) {
  const feeds: [number, string][] = [[0.5, 'In the middle'], [0.2, 'Off center, 80/20, with a 4:1 balun'], [1 / 3, 'Off center, one-third, with a 4:1 balun']], names = m.split === 0.5 ? ['One end', 'Other end'] : ['Short end', 'Long end'];
  return `<p class="note">For a wire with two legs. Drag its ends on the plan, or type the numbers. Directions are compass degrees: 0 is north, 90 is east.</p><div class="row">${num('ml', 'Wire, tip to tip', m.length)}${num('mh', 'Feedpoint height', m.h)}${num('mx', 'Feedpoint, from west', m.x)}${num('my', 'Feedpoint, from south', m.y)}</div><div class="stackf"><label for="ms">Where it is fed<select id="ms">${feeds.map(([v, t]) => `<option value="${v}" ${Math.abs(v - m.split) < 0.01 ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label for="mq">Its feedline<select id="mq">${lineOptions(m.line)}</select></label></div>
  <div class="row">${num('mf', 'Feedline length', m.lineFt)}${isLadder(m.line) ? num('mt', 'Coax after it', m.tail) : ''}</div>${isLadder(m.line) && m.tail > 0 ? `<div class="stackf"><label for="mc">That coax<select id="mc">${lineOptions(m.coax, true)}</select></label></div>` : ''}<div class="row two">${([0, 1] as const).map(k => deg(`ma${k}`, `${names[k]}, direction`, m.az[k]) + num(`me${k}`, `${names[k]}, height`, m.end[k])).join('')}</div><p id="mine-issues" class="bad"></p><p class="note">It is modeled as 14 AWG copper in straight lines. Verticals and end-fed wires cannot be compared yet.</p>`;
}
function drawGear() {
  ($('hasmine') as HTMLInputElement).checked = !!input.mine;
  $('f-bands').innerHTML = BANDS.map(b => `<label class="chip"><input type="checkbox" id="b${b.id}" ${input.bands.includes(b.id) ? 'checked' : ''}><span>${b.label}</span></label>`).join('');
  $('main').innerHTML = input.bands.map(b => `<option value="${b}" ${b === input.mainBand ? 'selected' : ''}>${band(b).label}</option>`).join('');
  $('toward').innerHTML = '<option value="">All directions</option>' + COMPASS.map((c, n) => `<option value="${n * 45}" ${input.bearing === n * 45 ? 'selected' : ''}>${c}</option>`).join('');
  ($(`g-${input.goal}`) as HTMLInputElement).checked = true;
  $('line').innerHTML = lineOptions(input.line); const lad = isLadder(input.line); $('f-coax').hidden = !lad; $('coax').innerHTML = lineOptions(input.coax, true);
  $('f-line').innerHTML = num('lineft', 'How much of it', input.lineFt, 'Plenty') + (lad ? num('tail', 'Coax after it', input.tail) : '') + num('wire', 'Antenna wire on hand', input.wireFt, 'Will buy') + deg('watts', 'Power you run', input.watts, 'W');
  ($('tuner') as HTMLSelectElement).value = input.tuner; ($('buy') as HTMLInputElement).checked = input.canBuy; ($('balun') as HTMLInputElement).checked = input.balun;
  $('ground').innerHTML = '<option value="unsure">Not sure</option>' + Object.values(GROUNDS).map(g => `<option value="${g.id}" ${g.id === input.ground ? 'selected' : ''}>${g.label}</option>`).join('');
  $('f-clear').innerHTML = num('limit', 'Highest allowed', input.heightLimit) + num('clear', 'Lowest wire', input.clearance); ($('metric') as HTMLInputElement).checked = units.metric;
}
let frame: YardView | undefined, lotNow: Shaped | undefined;
function drawYard() { view = yard(input, units, undefined, true, { sel, corner, frame, lot: lotNow }); plot.innerHTML = view.svg; const e = document.getElementById('mine-issues'); if (e) e.textContent = mineTrouble(); }
const drawPlanner = () => { drawEdit(); drawTools(); drawList(); drawYard(); };
function drawForm() { drawGear(); drawPlanner(); }
function select(id: string | null) { if (id !== sel) corner = null; sel = id; placing = null; drawPlanner(); }

/** A reason the existing antenna cannot be drawn, or null. */
function mineProblem(): string | null {
  const m = input.mine; if (!m) return null; if (!(m.length >= 10 && m.length <= 600)) return 'Your antenna: check the wire length.'; if (!(m.h >= 5 && m.h <= 200)) return 'Your antenna: check the feedpoint height.'; if (!onLot(input, m.x, m.y)) return 'Your antenna: its feedpoint is outside the lot.'; if (!(m.lineFt >= 1 && m.lineFt <= 1000)) return 'Your antenna: enter its feedline length.';
  for (const k of [0, 1] as const) { const leg = m.length * (k ? 1 - m.split : m.split); if (!(m.end[k] >= 0 && m.end[k] <= 200) || Math.abs(m.h - m.end[k]) > leg * 0.98) return `Your antenna: a ${len(leg, units)} leg cannot reach from ${len(m.h, units)} to ${len(m.end[k], units)} up.`; }
  const t = Math.abs(m.az[0] - m.az[1]) % 360; return Math.min(t, 360 - t) < 30 ? 'Your antenna: the two legs run in almost the same direction. Drag one end around.' : null;
}
const raw = (id: string) => { const e = $<HTMLInputElement>(id); return !e || e.value.trim() === '' ? null : Number(e.value); }, val = (id: string) => { const q = raw(id); return q === null ? null : q / k(); };
/** Reads one field without redrawing the fields, so typing is never interrupted. */
function read(id: string) {
  const v = (x: string, old: number) => { const q = val(x); return q === null || !Number.isFinite(q) ? old : q; }, s = (x: string) => $<HTMLSelectElement>(x).value, on = (x: string) => $<HTMLInputElement>(x).checked;
  if (id === 'w' || id === 'd') { const w = id === 'w' ? v(id, input.yard.w) : input.yard.w, d = id === 'd' ? v(id, input.yard.d) : input.yard.d; if (w > 0 && d > 0) resize(input.yard, w, d); }
  if (id === 'limit') input.heightLimit = v('limit', input.heightLimit); if (id === 'clear') input.clearance = v('clear', input.clearance); if (id === 'ex') input.entry.x = v(id, input.entry.x); if (id === 'ey') input.entry.y = v(id, input.entry.y);
  const hm = id.match(/^h([wdhxy])$/); if (hm && input.house) { const h = input.house, q = v(id, h[hm[1] as 'w']); if (hm[1] === 'w') { if (q > 0) resize(h, q, h.d); } else if (hm[1] === 'd') { if (q > 0) resize(h, h.w, q); } else h[hm[1] as 'h'] = q; }
  const m = id.match(/^p([nhxy])(\d)$/); if (m) { const p = input.points[+m[2]]; if (m[1] === 'n') p.name = $<HTMLInputElement>(id).value.trim() || `Support ${+m[2] + 1}`; else p[m[1] as 'h' | 'x' | 'y'] = v(id, p[m[1] as 'h']); }
  const om = id.match(/^o([nhrwdxyXY])(\d+)$/); if (om) { const o = input.obstacles[+om[2]], f = om[1]; if (f === 'n') o.name = $<HTMLInputElement>(id).value.trim() || KIND[o.kind]; else if (f === 'r') o.r = v(id, o.r * 2) / 2; else if (f === 'w') { const q = v(id, o.w); if (q > 0) resize(o, q, o.d); } else if (f === 'd') { const q = v(id, o.d); if (q > 0) resize(o, o.w, q); } else { const key = (f === 'X' ? 'x2' : f === 'Y' ? 'y2' : f) as 'x'; o[key] = v(id, o[key]); } }
  if (id === 'hasmine') { const p = [...input.points].sort((a, b) => b.h - a.h)[0]; input.mine = on('hasmine') ? { length: 66, split: 0.5, x: p.x, y: p.y, h: Math.min(p.h, 60), az: [0, 180], end: [Math.max(8, p.h - 16), Math.max(8, p.h - 16)], line: input.line, lineFt: input.lineFt ?? 60, tail: isLadder(input.line) ? input.tail : 0, coax: input.coax } : null; select(input.mine ? 'mine' : null); if (input.mine) $('map').scrollIntoView({ block: 'start' }); return; }
  const me = input.mine; if (me) { const mk = id.match(/^m([ae])([01])$/); if (mk) { const q = +mk[2] as 0 | 1; if (mk[1] === 'e') me.end[q] = v(id, me.end[q]); else { const g = Number($<HTMLInputElement>(id).value); if (Number.isFinite(g)) me.az[q] = ((g % 360) + 360) % 360; } }
    if (id === 'ml') me.length = v(id, me.length); if (id === 'mh') me.h = v(id, me.h); if (id === 'mx') me.x = v(id, me.x); if (id === 'my') me.y = v(id, me.y); if (id === 'mf') me.lineFt = v(id, me.lineFt); if (id === 'mt') { me.tail = val(id) ?? 0; } if (id === 'ms') { me.split = Number(s('ms')); return drawPlanner(); } if (id === 'mq') { me.line = s('mq'); return drawPlanner(); } if (id === 'mc') me.coax = s('mc'); }
  if (id === 'lineft') input.lineFt = val('lineft'); if (id === 'tail') input.tail = val('tail') ?? 0; if (id === 'wire') input.wireFt = val('wire'); if (id === 'watts') input.watts = raw('watts') ?? 0; if (id === 'coax') input.coax = s('coax');
  if (/^b\d+$/.test(id)) { const b = id.slice(1); input.bands = BANDS.map(q => q.id).filter(q => q === b ? on(id) : input.bands.includes(q)); if (!input.bands.includes(input.mainBand)) input.mainBand = input.bands.includes('20') ? '20' : input.bands[0] ?? ''; drawGear(); document.getElementById(id)?.focus(); return; }
  if (id === 'main') input.mainBand = s('main'); if (id === 'toward') input.bearing = s('toward') === '' ? null : Number(s('toward')); if (id === 'tuner') input.tuner = s('tuner') as Input['tuner']; if (id === 'ground') input.ground = s('ground'); if (id === 'buy') input.canBuy = on('buy'); if (id === 'balun') input.balun = on('balun');
  if (id.startsWith('g-')) input.goal = id.slice(2) as Input['goal']; if (id === 'line') { input.line = s('line'); drawGear(); $('line').focus(); return; } if (id === 'metric') { units.metric = on('metric'); drawForm(); if (plan) drawPlan(); return; }
  drawList(); drawYard();
}
function problems(): string[] {
  const o: string[] = [], bad = (v: number, lo: number, hi: number) => !(v >= lo && v <= hi);
  if (bad(input.yard.w, 10, 1000) || bad(input.yard.d, 10, 1000)) o.push(`Lot sides must be between ${len(10, units)} and ${len(1000, units)}.`); if (input.yard.shape && tangled(input.yard.shape)) o.push('The lot lines cross each other. Drag the corners apart.');
  if (bad(input.heightLimit, 5, 200)) o.push(`The highest point allowed must be between ${len(5, units)} and ${len(200, units)}.`); if (bad(input.clearance, 0, 50)) o.push('Check the lowest wire height.'); if (bad(input.watts, 1, 5000)) o.push('Power must be between 1 and 5000 W.');
  if (!input.bands.length) o.push('Pick at least one band.');
  for (const p of input.points) { if (bad(p.h, 5, 200)) o.push(`${p.name}: height must be between ${len(5, units)} and ${len(200, units)}.`); if (!onLot(input, p.x, p.y)) o.push(`${p.name} is outside the lot.`); }
  const h = input.house; if (h) { if (bad(h.w, 5, 1000) || bad(h.d, 5, 1000) || bad(h.h, 5, 100)) o.push('Check the house size and roof height.'); else if (h.shape && tangled(h.shape)) o.push('The house walls cross each other. Drag the corners apart.'); else if (outline(h).some(([x, y]) => !onLot(input, x, y, 0.6))) o.push('Part of the house is outside the lot.'); }
  for (const q of input.obstacles) { if (q.kind === 'tree' && (bad(q.h, 3, 250) || bad(q.r, 0.5, 60))) o.push(`${q.name}: check the height and width.`); if (q.kind === 'building' || q.kind === 'area') { if (bad(q.w, 2, 1000) || bad(q.d, 2, 1000)) o.push(`${q.name}: check the size.`); else if (q.shape && tangled(q.shape)) o.push(`${q.name}: its sides cross each other. Drag the corners apart.`); } if (q.kind === 'building' && bad(q.h, 3, 100)) o.push(`${q.name}: check the roof height.`); if (q.kind === 'power' && Math.hypot(q.x2 - q.x, q.y2 - q.y) < 2) o.push(`${q.name}: drag its two ends apart.`); }
  const mp = mineProblem(); if (mp) o.push(mp);
  if (new Set(input.points.map(p => p.name)).size < input.points.length) o.push('Give each support its own name.');
  if (!onLot(input, input.entry.x, input.entry.y)) o.push('The station is outside the lot. Drag it back in.');
  return o;
}
/** Saves, marks old results as out of date, and remembers the step before for Undo. Typing in one field counts as one step. */
function changed(key = '') {
  const now = JSON.stringify(input); if (now === last) return; const same = key && key === lastKey && Date.now() - lastTime < 4000; if (last && !same) { past.push(last); if (past.length > 80) past.shift(); }
  last = now; lastKey = key; lastTime = Date.now(); save(); if (plan && !busy) { stale = true; $('stale').hidden = false; } drawTools();
}
const form = $('form'), isPick = (t: HTMLInputElement) => t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT';
form.addEventListener('input', e => { const t = e.target as HTMLInputElement; if (t.id && !isPick(t)) { read(t.id); changed(t.id); } });
form.addEventListener('change', e => { const t = e.target as HTMLInputElement; if (!t.id) return; if (isPick(t)) { read(t.id); if (t.id === 'metric') save(); else changed(); } else if (t.id === 'mt') drawEdit(); });
form.addEventListener('submit', e => { e.preventDefault(); run(); });
const wholeName = (base: string, taken: string[]) => { let n = 1, q = base; while (taken.includes(q)) q = `${base} ${++n}`; return q; };
/** Adds something at a place on the plan and selects it. */
function put(kind: Kind, x: number, y: number) {
  if (kind === 'support') { input.points.push({ name: wholeName('Support', input.points.map(p => p.name)), x, y, h: Math.min(25, input.heightLimit) }); return `p${input.points.length - 1}`; }
  if (kind === 'house') { const w = Math.min(45, Math.round(input.yard.w * 0.6)), d = Math.min(30, Math.round(input.yard.d * 0.3)); input.house = { x: Math.max(0, Math.min(input.yard.w - w, Math.round(x - w / 2))), y: Math.max(0, Math.min(input.yard.d - d, Math.round(y - d / 2))), w, d, h: 20 }; return 'house'; }
  const o: Obstacle = { kind, name: wholeName(KIND[kind], input.obstacles.map(q => q.name)), x, y, w: 0, d: 0, h: 0, r: 0, x2: 0, y2: 0 };
  if (kind === 'tree') Object.assign(o, { h: 30, r: 8 }); else if (kind === 'power') Object.assign(o, { x: 0, y, x2: input.yard.w, y2: y }); else Object.assign(o, { x: Math.max(0, x - 6), y: Math.max(0, y - 5), w: 12, d: 10, h: kind === 'building' ? 10 : 0 }); input.obstacles.push(o); return `o${input.obstacles.length - 1}`;
}
form.addEventListener('click', e => {
  const t = (e.target as Element).closest<HTMLElement>('button'); if (!t) return; const { add, select: pick, do: act } = t.dataset;
  if (pick) { select(pick === sel ? null : pick); if (sel && innerWidth < 700) $('map').scrollIntoView({ block: 'start' }); return; }
  if (add) { if (e.detail === 0) { const [x, y] = heart(outline({ x: 0, y: 0, ...input.yard })); select(put(add as Kind, Math.round(x), Math.round(y))); changed(); $('edit').querySelector('input')?.select(); } else { sel = null; corner = null; placing = add as Kind; drawPlanner(); } return; } // from the keyboard there is no pointer to place it with
  if (!act) return;
  if (act === 'stop') { placing = null; return drawPlanner(); } if (act === 'done') return select(null);
  if (act === 'undo') { const q = past.pop(); if (!q) return; input = JSON.parse(q); last = q; lastKey = ''; sel = corner = null; save(); if (plan) { stale = true; $('stale').hidden = false; } return drawForm(); }
  const b = boxOf(sel); if (act === 'remove' && sel) { if (sel === 'house') input.house = null; else if (sel === 'mine') input.mine = null; else if (sel[0] === 'p') input.points.splice(+sel.slice(1), 1); else input.obstacles.splice(+sel.slice(1), 1); sel = null; ($('hasmine') as HTMLInputElement).checked = !!input.mine; }
  else if (b && act === 'free') b.shape = [[0, 0], [b.w, 0], [b.w, b.d], [0, b.d]]; else if (b && act === 'square') { delete b.shape; corner = null; } else if (b?.shape && act === 'cut' && corner !== null) { b.shape.splice(corner, 1); settle(b); corner = null; }
  if (b && sel === 'lot') keepLot(b); drawPlanner(); changed();
});
addEventListener('keydown', e => { if (e.key === 'Escape' && placing) { placing = null; drawPlanner(); } });

// --- drawing on the plan ------------------------------------------------
type Grab = { id: string; dx: number; dy: number; x0: number; y0: number; moved: boolean; fresh?: Kind };
let drag: Grab | null = null; const plot = $('yard');
const at = (e: PointerEvent) => { const r = plot.firstElementChild!.getBoundingClientRect(), q = 480 / r.width; return { x: ((e.clientX - r.left) * q - view.ox) / view.scale, y: (view.oy - (e.clientY - r.top) * q) / view.scale }; };
/** Whole feet, or quarter meters. */
const snap = (v: number) => (units.metric ? (Math.round(v * 0.3048 * 4) / 4) / 0.3048 : Math.round(v)), hold = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Moves one corner. A rectangle stays a rectangle; a free corner lines up with its neighbors when it is close. */
function moveCorner(b: Shaped, n: number, x: number, y: number) {
  if (!b.shape) { const o = outline(b)[(n + 2) % 4], west = n === 0 || n === 3, south = n < 2, X = west ? Math.min(x, o[0] - 2) : Math.max(x, o[0] + 2), Y = south ? Math.min(y, o[1] - 2) : Math.max(y, o[1] + 2); b.x = Math.min(X, o[0]); b.y = Math.min(Y, o[1]); b.w = Math.abs(X - o[0]); b.d = Math.abs(Y - o[1]); return; }
  const near = 7 / view.scale, s = outline(b); for (const m of [s[(n + 1) % s.length], s[(n + s.length - 1) % s.length]]) { if (Math.abs(m[0] - x) < near) x = m[0]; if (Math.abs(m[1] - y) < near) y = m[1]; } b.shape[n] = [x - b.x, y - b.y];
}
plot.addEventListener('pointerdown', e => {
  if (e.button) return; const q = at(e), x = snap(q.x), y = snap(q.y);
  if (placing) { drag = { id: '', dx: 0, dy: 0, x0: x, y0: y, moved: false, fresh: placing }; plot.setPointerCapture?.(e.pointerId); e.preventDefault(); return; }
  const g = (e.target as Element).closest('[data-drag]'), id = g?.getAttribute('data-drag'); if (!id) { const s = (e.target as Element).closest('[data-sel]')?.getAttribute('data-sel') ?? null; if (s !== sel) select(s); return; }
  let from = { x: q.x, y: q.y }; const cm = id.match(/^([cn])(\d+)$/); drag = { id, dx: 0, dy: 0, x0: x, y0: y, moved: false };
  if (cm) { const b = boxOf(sel)!; lotNow = sel === 'lot' ? b : undefined; frame = view; corner = +cm[2]; if (cm[1] === 'n') { b.shape!.splice(++corner, 0, [q.x - b.x, q.y - b.y]); drag.id = `c${corner}`; } drawPlanner(); }
  else { const s = /^m/.test(id) ? 'mine' : id.replace(/[ab]$/, ''); if (s !== sel) select(s); if (id === 'house') from = input.house!; else if (/^o\d+$/.test(id)) from = input.obstacles[+id.slice(1)]; drag.dx = q.x - from.x; drag.dy = q.y - from.y; }
  plot.setPointerCapture?.(e.pointerId); e.preventDefault();
});
plot.addEventListener('pointermove', e => {
  if (!drag) return; const q = at(e), W = input.yard.w, D = input.yard.d, out = 26 / view.scale, X = snap(q.x), Y = snap(q.y); if (Math.hypot(q.x - drag.x0, q.y - drag.y0) * view.scale > 4) drag.moved = true; if (!drag.moved) return; const id = drag.id;
  if (drag.fresh) { // drawing something new, corner to corner or end to end
    const f = drag.fresh; if (f === 'tree' || f === 'support') return; if (!sel) { select(put(f, drag.x0, drag.y0)); placing = f; }
    if (f === 'power') Object.assign(input.obstacles[+sel!.slice(1)], { x: drag.x0, y: drag.y0, x2: X, y2: Y }); else Object.assign(boxOf(sel)!, { x: Math.min(drag.x0, X), y: Math.min(drag.y0, Y), w: Math.max(2, Math.abs(X - drag.x0)), d: Math.max(2, Math.abs(Y - drag.y0)) }); drawPlanner(); return;
  }
  if (id[0] === 'c') { const b = lotNow ?? boxOf(sel)!, px = (v: number, o: number, end: number) => hold(v, (12 - o) / view.scale, (end - o) / view.scale); moveCorner(b, +id.slice(1), px(X, view.ox, 468), hold(Y, (view.oy - view.height + 40) / view.scale, (view.oy - 12) / view.scale)); if (!lotNow) settle(b); }
  else if (id === 'house') { const h = input.house!; h.x = hold(snap(q.x - drag.dx), 0, Math.max(0, W - h.w)); h.y = hold(snap(q.y - drag.dy), 0, Math.max(0, D - h.d)); }
  else if (/^o\d+[ab]$/.test(id)) { const o = input.obstacles[parseInt(id.slice(1))], a = hold(X, -out, W + out), b = hold(Y, -out, D + out); if (id.endsWith('a')) { o.x = a; o.y = b; } else { o.x2 = a; o.y2 = b; } }
  else if (id[0] === 'o') { const o = input.obstacles[+id.slice(1)], tree = o.kind === 'tree'; o.x = hold(snap(q.x - drag.dx), 0, Math.max(0, tree ? W : W - o.w)); o.y = hold(snap(q.y - drag.dy), 0, Math.max(0, tree ? D : D - o.d)); }
  else if (/^m[01]$/.test(id)) { const m = input.mine!; m.az[+id[1] as 0 | 1] = (Math.round((Math.atan2(q.x - m.x, q.y - m.y) * 180) / Math.PI) + 360) % 360; }
  else { const p = id === 'entry' ? input.entry : id === 'm' ? input.mine! : input.points[+id.slice(1)], m = input.mine, x = hold(X, 0, W), y = hold(Y, 0, D); if (m && id[0] === 'p' && Math.hypot(m.x - p.x, m.y - p.y) < 1) { m.x = x; m.y = y; } p.x = x; p.y = y; } // an antenna hung from a support moves with it
  drawPlanner();
});
function drop(cancel: boolean) {
  if (!drag) return; const f = drag.fresh; if (lotNow) keepLot(lotNow); frame = lotNow = undefined;
  if (f) { placing = null; if (!cancel && !drag.moved) select(put(f, hold(drag.x0, 0, input.yard.w), hold(drag.y0, 0, input.yard.d))); }
  drag = null; drawPlanner(); changed();
}
plot.addEventListener('pointerup', () => drop(false)); plot.addEventListener('pointercancel', () => drop(true));

// --- run ----------------------------------------------------------------
const setBusy = (on: boolean) => { busy = on; $<HTMLButtonElement>('go').disabled = on; $('progress').hidden = !on; document.querySelectorAll<HTMLInputElement>('#weights input').forEach(e => { e.disabled = on; }); };
const progress = (p: { stage: string; done: number; total: number }) => { $('stage').textContent = p.stage; $<HTMLProgressElement>('bar').value = p.done / p.total; };
async function guarded(job: () => Promise<Plan>) {
  setBusy(true); $('errors').innerHTML = ''; try { plan = await job(); chosen = 0; stale = false; $('stale').hidden = true; drawPlan(); return true; } catch (e) { if (!(e instanceof Cancelled)) $('errors').innerHTML = `<p>The planner stopped: ${esc((e as Error).message)}. Nothing was estimated in its place.</p>`; return false; } finally { setBusy(false); }
}
async function run() {
  const bad = problems(); if (bad.length) { $('errors').innerHTML = bad.map(b => `<p>${esc(b)}</p>`).join(''); return; }
  if (await guarded(() => planner.run(structuredClone(input), progress))) $('results').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}
$('cancel').addEventListener('click', () => planner.cancel());
$('weights').addEventListener('change', e => { const t = e.target as HTMLInputElement, id = t.dataset.w as keyof Input['weights']; if (!id) return; input.weights[id] = Number(t.value); save(); if (stale) return; guarded(() => planner.rank({ ...input.weights }, progress)); });

// --- results ------------------------------------------------------------
const db = (v: number) => (Number(v.toFixed(1)) < 0 ? '−' : '') + Math.abs(v).toFixed(1), cov = (a: Pick) => a.bands.filter(b => b.covered), sw = (s: number) => s > 99 ? 'over 99:1' : `${s.toFixed(1)}:1`;
const GOAL = { dx: 'low-angle', regional: 'high-angle', general: 'all-round' };
const signed = (v: number) => (Math.abs(v) < 0.05 ? 'Same' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} dB`);
function drawPlan() {
  const p = plan!, mine = p.mine; $('results').hidden = false; const m = band(input.mainBand || '20');
  $('summary').textContent = p.picks.length ? `${p.picks.length} antennas fit and pass every check. ${p.simulations} simulations run on this device.` : 'No antenna Wireplat can model fits this lot.';
  $('notices').innerHTML = p.notices.map(q => `<p>${esc(convert(q))}</p>`).join('') + (p.picks.length ? '' : `<p>The reasons are below.${input.obstacles.some(o => o.kind === 'power') ? '' : ' More height, a second support or a higher band usually helps most.'}</p>`);
  $('table').hidden = $('detail').hidden = $('weights').hidden = !p.picks.length;
  $('table').innerHTML = `<table><thead><tr><th>Antenna</th><th>Your bands</th><th>${m.label} ${GOAL[input.goal]} gain</th>${mine ? '<th>Against yours</th>' : ''}<th>Highest point</th><th>Wire in the air</th><th>To buy</th></tr></thead><tbody>${p.picks.map((a, q) => { const r = a.bands.find(b => b.band.id === m.id && b.covered); return `<tr ${q === chosen ? 'aria-selected="true"' : ''} data-pick="${q}"><td><button type="button" data-pick="${q}">${esc(convert(a.c.name))}</button><small>${esc(a.titles[0])}</small></td><td data-l="Your bands">${cov(a).length} of ${a.bands.length || input.bands.length}</td><td data-l="${m.label} gain">${r ? `${db(r.net)} dBi` : 'Not covered'}</td>${mine ? `<td data-l="Against yours">${against(a, mine, m.id)}</td>` : ''}<td data-l="Highest point">${len(a.c.apex, units)}</td><td data-l="Wire in the air">${len(a.c.wireFt, units)}</td><td data-l="To buy">${a.c.buy.length ? esc(a.c.buy.map(convert).join(', ')) : 'Nothing major'}</td></tr>`; }).join('')}</tbody></table>`;
  $('mine').hidden = !mine; if (mine) $('mine').innerHTML = `<summary>How ${esc(convert(mine.c.name))} does now</summary><div class="pair"><figure>${yard(input, units, { c: mine.c, length: mine.length }).svg}<figcaption>As you entered it.</figcaption></figure><div class="views">${sides(mine.c, mine.length).map(q => `<figure>${elevationView(input, mine.c, mine.length, units, q)}<figcaption>Seen from the ${q}</figcaption></figure>`).join('')}</div></div>${warn(voltWarnings(mine, input.watts))}${bandTable(mine, null)}<p class="note">Check this against what you know. If the real SWR or signal is very different, a length, height or direction is probably off, or something the model leaves out matters at your place.</p>`;
  $('weights').innerHTML = `<summary>Change what matters most</summary><div class="weights">${CRITERIA.map(c => `<label for="w-${c.id}"><b>${c.label}</b><small>${c.help}</small><input type="range" id="w-${c.id}" data-w="${c.id}" min="0" max="3" step="1" value="${input.weights[c.id]}"><span class="ends"><i>Ignore</i><i>Matters most</i></span></label>`).join('')}</div><h4>How they were scored</h4><p>Each criterion runs from 0 to 1. The ranking is their weighted average. It sorts these antennas for your yard and nothing more.</p><div class="scroll"><table class="scores"><thead><tr><th>Antenna</th>${CRITERIA.map(c => `<th>${c.label}</th>`).join('')}<th>Average</th></tr></thead><tbody>${p.picks.map(a => `<tr><td>${esc(convert(a.c.name))}</td>${CRITERIA.map(c => `<td>${a.score[c.id].toFixed(2)}</td>`).join('')}<td><b>${a.score.total.toFixed(2)}</b></td></tr>`).join('')}</tbody></table></div>`;
  $('moves').innerHTML = p.moves.length ? `<h3>What moving a support would open up</h3>${p.moves.map((m: Move, q: number) => `<div class="move"><p>Move <b>${esc(m.support)}</b> about ${len(m.feet, units)} ${m.toward} to make room for: ${esc(convert(m.unlocks.join('; ')))}.</p><button type="button" class="quiet" data-move="${q}">Try it</button></div>`).join('')}` : '';
  const group = (title: string, l: typeof p.others) => (l.length ? `<h3>${title}</h3><dl>${l.map(o => `<div><dt>${esc(convert(o.name))}</dt><dd>${esc(convert(o.reason))}</dd></div>`).join('')}</dl>` : ''), low = p.others.filter(o => o.fits), out = p.others.filter(o => !o.fits);
  $('others').innerHTML = `<summary>${low.length ? `${low.length} more would work here` : 'Other antennas'}${out.length ? `${low.length ? ', and' : ':'} ${out.length} would not` : ''}</summary>${group('Would work, but ranked lower', low)}${group('Would not work here', out)}`;
  if (p.picks.length) drawDetail();
}
/** Difference from the antenna already up, in words when there is no number. */
const against = (a: Assessed, mine: Assessed, id: string) => { const d = versus(a, mine, id), has = (x: Assessed) => x.bands.some(r => r.band.id === id && r.covered); return d !== null ? signed(d) : has(a) ? 'Yours has no result' : has(mine) ? 'Only yours covers it' : 'Neither'; };
/** Where the loss is, when the feedline is more than one kind of line. */
const lossWhere = (a: Assessed, parts: number[]) => { const q = a.c.sections.filter(isRun); return q.length < 2 ? '' : ` (${q.map((x, n) => `${parts[n].toFixed(1)} dB in the ${len(x.feet, units)} of ${n ? 'coax' : 'ladder line'}`).join(', ')})`; };
function bandTable(a: Assessed, mine: Assessed | null) {
  const rows = input.bands.map(id => { const r = a.bands.find(q => q.band.id === id), label = band(id).label, vs = mine ? `<td data-l="Against yours">${against(a, mine, id)}</td>` : '';
    if (!r) return `<tr class="off"><td><b>${label}</b></td><td colspan="${mine ? 7 : 6}">No result: part of it hangs too low for the model to be trusted.</td></tr>`;
    return r.covered ? `<tr><td><b>${label}</b></td>${vs}<td data-l="Low angles, all round">${db(r.low)} dBi</td><td data-l="Best direction">${db(r.best)} dBi ${point(r.bestBearing)}</td><td data-l="High angles">${db(r.high)} dBi</td><td data-l="Line loss">${r.lossDb.toFixed(1)} dB</td><td data-l="SWR at the radio">${sw(r.swr)}${r.match === 'tuner' ? ', use tuner' : r.match === 'hard' ? ', hard to match' : ''}</td><td data-l="If the soil differs">${r.range ? `${db(r.range[0])} to ${db(r.range[1])}` : ''}</td></tr>` : `<tr class="off"><td><b>${label}</b></td><td colspan="${mine ? 7 : 6}">Not counted: ${notCounted(r)}${r.lossDb > 3 ? lossWhere(a, r.parts) : ''}</td></tr>`; }).join('');
  return `<table class="stack"><thead><tr><th>Band</th>${mine ? '<th>Against yours</th>' : ''}<th>Low angles, all round</th><th>Best low-angle direction</th><th>High angles</th><th>Line loss</th><th>SWR at the radio</th><th>If the soil differs</th></tr></thead><tbody>${rows}</tbody></table>`;
}
const warn = (l: string[]) => l.map(q => `<p class="bad">${esc(convert(q))}</p>`).join('');
/** Planner text is written in feet; show it in the chosen unit. */
const convert = (s: string) => units.metric ? s.replace(/(\d+(?:\.\d+)?) ft\b/g, (_, v) => `${(Number(v) * 0.3048).toFixed(1)} m`) : s;
$('moves').addEventListener('click', e => { const m = plan?.moves[Number((e.target as HTMLElement).dataset.move ?? -1)], p = m && input.points.find(q => q.name === m.support); if (!m || !p || busy) return; p.x = m.x; p.y = m.y; drawForm(); changed(); run(); });
$('table').addEventListener('click', e => { const t = (e.target as Element).closest('[data-pick]'); if (!t) return; chosen = Number(t.getAttribute('data-pick')); drawPlan(); if (innerWidth < 720) $('detail').scrollIntoView({ block: 'start' }); });

export type Step = string;
function build(a: Pick): { materials: string[]; steps: string[] } {
  const c = a.c, L = a.length, U = units, f = (x: number) => len(x, U, true), s = (x: number) => len(x, U), cut = 1.03, mats: string[] = [], st: string[] = [], coaxLine = c.sections.filter(isRun).map(q => `${s(q.feet)} of ${q.line.label}`).join(', then ');
  const ft = floorFt(input, c.tuned[0] ?? band(input.bands.reduce((p, q) => (band(q).f < band(p).f ? q : p))));
  mats.push(`${s(Math.ceil(c.wireFt * cut))} of 14 AWG copper wire. Other gauges or insulated wire will need re-trimming.`, `Feedline: ${coaxLine}.`);
  if (c.kind === 'doublet') mats.push('A 1:1 current balun rated for high mismatch, at the tuner', 'A wide-range tuner'); else if (c.kind === 'ocf') mats.push(`A ${OCF.ratio}:1 current balun at the feedpoint, 200 ohms to 50 ohms`, 'A good 1:1 choke in the coax just below the balun'); else mats.push('A 1:1 current choke at the feedpoint');
  if (c.kind === 'vertical') { mats.push(`Insulators for the top wire and ${c.radials} radial ends`, 'Rope for the top and each radial end'); } else mats.push('A center insulator with strain relief, and 2 end insulators', 'UV-resistant rope for the center and ends');
  if (c.kind === 'vertical') st.push(c.topAz === undefined ? `Hang the vertical wire from ${esc(c.at.name)}: modeled length ${f(L)}. Cut it at ${f(L * cut)} so you can trim.` : `The radiator is one wire, ${f(L)} long as modeled. Cut it at ${f(L * cut)} so you can trim. Run it ${f(L - topFeet(c, L))} straight up to ${s(c.apex)} at ${esc(c.at.name)}, then slope the last ${f(topFeet(c, L))} down toward ${point(c.topAz)}, about 20° below level. Tie off that end and trim there.`, `Put the feedpoint ${s(c.base)} up. Run ${c.radials} radials level from it, each ${f((0.25 * wavelength(c.tuned[0].f)) / FT)}, spaced evenly.`, 'Keep the wire a few feet from the support. A metal mast alongside it changes the antenna, and this model does not include one.');
  else if (c.kind === 'ocf') st.push(`Modeled length is ${f(L)} from tip to tip, with the feedpoint off center: ${f(legFeet(c, 0, L))} on the short side and ${f(legFeet(c, 1, L))} on the long side.`, `Cut both sides about 3% long. Trim them in the same proportion, so for every inch off the short side take ${((1 - c.split) / c.split).toFixed(0)} off the long side.`);
  else st.push(`Modeled length is ${f(L)} from tip to tip, ${f(L / 2)} a side.${c.tuned.length ? ` Cut it at ${f(L * cut)} and trim both sides equally.` : ' The exact length is not critical, because the tuner does the matching.'}`);
  if (c.legs && !c.second) {
    st.push(`Raise the feedpoint to ${s(c.apex)} at ${esc(c.at.name)}.`);
    ([0, 1] as const).forEach(q => { const l = c.legs![q], half = legFeet(c, q, L), bent = l.bendAt !== null && l.bendAt < half, tip = alongLeg(c, q, half), knee = bent ? alongLeg(c, q, l.bendAt!) : tip;
      st.push(`${c.kind === 'ocf' ? (q ? 'Long leg' : 'Short leg') : q ? 'Second leg' : 'First leg'}, toward ${point(l.az)}: slope it down about ${l.droop.toFixed(0)}° ${bent ? `for ${s(l.bendAt!)}, to a tie point ${s(knee.z)} up. ${l.bend === 'down' ? `Let the last ${s(half - l.bendAt!)} hang straight down, ending ${s(tip.z)} up` : `Then turn the last ${s(half - l.bendAt!)} level toward ${point(l.bend as number)}`}` : `so the end sits ${s(tip.z)} up. Tie it to something at that height, or higher and further out`}.`); });
  }
  else if (c.kind === 'sloper') st.push(`Fix one end at ${s(c.at.h)} at ${esc(c.at.name)} and slope it down toward ${point(c.azimuth)}, about ${c.angle}° below level.`); else if (c.second) st.push(`String it between ${esc(c.at.name)} and ${esc(c.second.name)}, with the feedpoint ${s(Math.hypot(c.feed.x - c.at.x, c.feed.y - c.at.y))} from ${esc(c.at.name)}${c.kind === 'ocf' ? ` and the short side toward ${esc(toward(c, 0))}` : ''}.${([0, 1] as const).map(q => { const l = c.legs![q], h = l.bendAt === null ? 0 : legFeet(c, q, L) - l.bendAt; return h > 0.5 ? ` Let the last ${s(h)} hang straight down near ${esc(toward(c, q))}.` : ''; }).join('')} A real wire sags, so pull it as tight as is safe.`);
  st.push(`Bring the feedline away from the antenna at a right angle as far as you can, then to the station. Allow ${s(c.lineFt)}.`);
  st.push(c.kind === 'doublet' ? 'Measure at the tuner on each band and compare with the table. Changing the line length moves these numbers a lot.' : `Measure with an analyzer at the feedpoint or through the coax. ${c.kind === 'ocf' ? `Set ${c.tuned[0].label} first, then check the other bands. An off-center-fed dipole is a compromise, so aim for the best overall match, not a perfect dip on one band.` : `Aim for the lowest SWR near ${c.tuned[0]?.f} MHz.`} If the dips fall too low in frequency, the wire is long: trim a little at a time.`);
  if (input.house || input.obstacles.some(o => o.kind === 'building')) st.push(`Where wire crosses a building, keep it at least ${s(ROOF_GAP)} above the roof peak.`);
  if (input.obstacles.some(o => o.kind === 'tree')) st.push(`Keep wire at least ${s(TREE_GAP)} from branches, and leave slack if anything it is tied to sways.`);
  if (ft.why.startsWith('the lowest')) st.push(`Do not go below ${s(ft.ft)} anywhere. The predictions stop being reliable there.`);
  return { materials: mats, steps: st };
}
/** Which of two supports a leg runs to. */
const toward = (c: Pick['c'], k: 0 | 1) => (Math.cos(((c.legs![k].az - c.azimuth) * Math.PI) / 180) > 0 ? c.second! : c.at).name;
const runs = (c: Pick['c']) => c.legs && !c.second ? `The legs run ${point(c.legs[0].az)} and ${point(c.legs[1].az)}.` : c.kind === 'vertical' ? `${c.radials} radials spread from the base.${c.topAz === undefined ? '' : ` The top wire runs ${point(c.topAz)}.`}` : `The wire runs ${point(c.azimuth)} to ${point(c.azimuth + 180)}.`;
const LIMITS_TEXT = ['Trees, the house, gutters, fences and metal masts are not in the simulation. They can shift tuning and pattern.', 'Wireplat only avoids what you drew on the plan. Check every path yourself, and look up for wires first.', 'Real wire sags and insulation lowers resonance, so expect to trim.', 'Balun, choke and tuner losses are not included, and the coax is assumed to carry no stray current.', 'Gain describes the antenna. It does not promise contacts.'];
function drawDetail() {
  const a = plan!.picks[chosen], c = a.c, b = build(a), on = cov(a), tip = lineTip(a), pick = { c, length: a.length };
  $('detail').innerHTML = `<h3>${esc(convert(c.name))}</h3><p class="titles">${a.titles.map(esc).join(' · ')}</p>
  <div class="pair"><figure>${yard(input, units, pick).svg}<figcaption>Plan view, with the feedline dashed. ${runs(c)}${input.mine ? ' The dotted wire is the one you have.' : ''}</figcaption></figure><div class="views">${sides(c, a.length).map(q => `<figure>${elevationView(input, c, a.length, units, q)}<figcaption>Seen from the ${q}</figcaption></figure>`).join('')}</div></div>
  <div class="pair text"><section><h4>Why it is here</h4><ul>${a.why.map(q => `<li>${esc(convert(q))}</li>`).join('')}</ul></section><section><h4>What you give up</h4><ul>${a.tradeoffs.map(q => `<li>${esc(convert(q))}</li>`).join('') || '<li>Nothing notable for these goals.</li>'}</ul></section></div>
  ${warn(voltWarnings(a, input.watts))}${tip ? `<p class="tip">A different line length is easier to match: about ${len(tip.feet, units)} of ladder line brings the worst SWR at the tuner from ${sw(tip.now)} to about ${sw(tip.worst)}. Hang the extra in the clear, never coiled. Confirm it by measuring.</p>` : ''}
  <h4>What to expect on each band</h4>${bandTable(a, plan!.mine)}
  <p class="note">Low angles are 5° to 25° above the horizon, for distance. High angles are 45° and up, for regional contacts. Gains are before line loss. ${plan!.mine ? `Against yours compares ${GOAL[input.goal]} gain after line loss. ` : ''}The last column is ${GOAL[input.goal]} gain after line loss, from very poor to very good soil.</p>
  <div class="pair text"><section><h4>Build and tune</h4><ol>${b.steps.map(q => `<li>${q}</li>`).join('')}</ol></section><section><h4>Materials</h4><ul>${b.materials.map(q => `<li>${esc(q)}</li>`).join('')}</ul></section></div>
  <h4>Before you raise it</h4><ul><li><b>Stay clear of power lines.</b> A falling antenna must never come within 10 ft of one. Keep the antenna and its supports at least twice their height away, as the <a href="https://rsgb.org/main/get-started-in-amateur-radio/antennas/antenna-safety/">RSGB advises</a>.</li><li>Check RF exposure for your power with the <a href="https://www.arrl.org/rf-exposure-calculator">ARRL calculator</a>. Wireplat does not do this for you.</li><li>Wireplat does not check whether a tree, mast or roof can carry the load.</li></ul>
  <h4>What the model leaves out</h4><ul>${LIMITS_TEXT.map(q => `<li>${q}</li>`).join('')}</ul>
  <details><summary>Technical details</summary>${on.map(r => `<section class="tech"><h4>${r.band.label} at ${r.band.f} MHz</h4><div class="pair"><figure>${swrChart(r)}<figcaption>SWR at the radio, ${r.band.label}</figcaption></figure><figure>${elevation(r)}<figcaption>Elevation pattern in the strongest direction, 10 dB per ring</figcaption></figure></div><p>Feedpoint ${r.z.r.toFixed(0)} ${r.z.x < 0 ? '−' : '+'} j${Math.abs(r.z.x).toFixed(0)} Ω${r.status === 'sensitive' ? ' (approximate: this feedpoint is sensitive to small changes)' : ''}. ${r.checks!.filter(q => ['average-gain', 'convergence'].includes(q.id)).map(q => `${q.id === 'convergence' ? 'Convergence' : 'Average gain'}: ${esc(q.detail)}`).join('. ')}.</p><details><summary>NEC-2 input</summary><pre>${esc(r.deck!)}</pre></details></section>`).join('')}<p>Impedance and antenna gain come from NEC-2. Line loss, SWR at the radio and the ranking are calculated by Wireplat from those results.</p></details>
  <p class="actions"><button type="button" id="copy">Copy this plan as text</button>${self === top ? '<button type="button" id="print" class="quiet">Print</button>' : ''}</p>`;
  $('copy').addEventListener('click', async () => { const t = asText(a, b); try { await navigator.clipboard.writeText(t); $('copy').textContent = 'Copied'; } catch { const p = document.createElement('pre'); p.textContent = t; $('copy').replaceWith(p); } });
  document.getElementById('print')?.addEventListener('click', () => print());
}
const plain = (s: string) => { const d = document.createElement('div'); d.innerHTML = s; return d.textContent ?? ''; };
function asText(a: Pick, b: ReturnType<typeof build>) {
  return [`WIREPLAT PLAN: ${convert(a.c.name)}`, a.titles.join(', '), '', `Lot ${len(input.yard.w, units)} x ${len(input.yard.d, units)}. ${runs(a.c)} Highest point ${len(a.c.apex, units)}.`, '', 'WHY', ...a.why.map(convert), '', 'TRADE-OFFS', ...voltWarnings(a, input.watts).map(convert), ...a.tradeoffs.map(convert), '', 'BANDS', ...cov(a).map(r => `${r.band.label}: ${plan!.mine && versus(a, plan!.mine, r.band.id) !== null ? `${against(a, plan!.mine, r.band.id)} against what you have, ` : ''}low angles ${db(r.low)} dBi, best ${db(r.best)} dBi ${point(r.bestBearing)}, high angles ${db(r.high)} dBi, line loss ${r.lossDb.toFixed(1)} dB, SWR ${sw(r.swr)}`), '', 'BUILD AND TUNE', ...b.steps.map((s, n) => `${n + 1}. ${plain(s)}`), '', 'MATERIALS', ...b.materials.map(s => `- ${s}`), '', 'SAFETY', '- Keep antenna and supports at least twice their height from power lines.', '- Check RF exposure for your power: https://www.arrl.org/rf-exposure-calculator', '- Structural strength was not checked.', '', 'NOT MODELED', ...LIMITS_TEXT.map(s => `- ${s}`)].join('\n');
}
$('example').innerHTML = '<option value="">Load an example</option>' + SCENARIOS.map(s => `<option value="${s.id}">${s.label}</option>`).join('');
$('example').addEventListener('change', e => { const s = SCENARIOS.find(q => q.id === (e.target as HTMLSelectElement).value); if (!s) return; input = structuredClone(s.input); sel = corner = placing = null; drawForm(); changed(); (e.target as HTMLSelectElement).value = ''; });
last = JSON.stringify(input); drawForm();
