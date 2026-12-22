import { SCENARIOS } from '../src/scenarios.ts'; import { Planner, lineTip } from '../src/planner.ts'; import { solve } from '../src/solver-node.ts'; import { FT } from '../src/units.ts';
for (const s of SCENARIOS.filter(s => !process.argv[2] || process.argv[2].includes(s.id))) {
  const p = new Planner(solve), t = Date.now(), r = await p.run(s.input); console.log(`\n##### ${s.id.toUpperCase()} ${s.label}: ${r.simulations} sims, ${Date.now() - t} ms`);
  for (const a of r.picks) { console.log(`\n${a.c.name} @${a.c.at.name}${a.c.second ? '+' + a.c.second.name : ''} az${a.c.azimuth.toFixed(0)} ang${a.c.angle} apex${a.c.apex.toFixed(0)} len ${a.length.toFixed(1)} line ${a.c.lineFt} | ${a.titles.join(' / ')} | score ${a.score.total.toFixed(2)} ${Object.entries(a.score).slice(0, 5).map(([k, v]) => k[0] + (v as number).toFixed(2)).join(' ')}`);
    for (const b of a.bands) console.log(`   ${b.band.label} ${b.match} ${b.status ?? ''} Z=${b.z.r.toFixed(0)},${b.z.x.toFixed(0)} swr=${b.swr.toFixed(1)} loss=${b.lossDb.toFixed(1)} net=${b.net.toFixed(1)} low=${b.low.toFixed(1)} high=${b.high.toFixed(1)} best=${b.best.toFixed(1)}@${b.bestBearing} ${b.range?.map(x => x.toFixed(1)) ?? ''}`);
    console.log('   +', a.why.join(' '), '\n   -', a.tradeoffs.join(' ')); const tip = lineTip(a); if (tip) console.log('   tip', tip); }
  console.log('\nNOTICES', r.notices); console.log('OTHERS'); for (const o of r.others) console.log('  ', o.name, '|', o.reason);
}
