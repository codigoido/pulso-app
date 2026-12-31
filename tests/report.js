'use strict';
const { simulate, runSession } = require('./harness');
const { still, bad } = require('./scenarios');
const file = process.argv[2];
const N = 6;
for (const [kind, set] of [['QUIETO', still], ['DEBE AVISAR', bad]]) {
  console.log(`\n${kind}`.padEnd(38), 'buena%  cambios  errVivoMax  finales  errFinalMax');
  for (const [name, def] of Object.entries(set)) {
    const rs = [];
    for (let s = 1; s <= N; s++) rs.push(runSession(simulate({ seed: s * 17, ...(typeof def === 'function' ? def() : def) }), { file }));
    const avg = (k) => (rs.reduce((a, r) => a + r[k], 0) / N).toFixed(1);
    const max = (k) => { const v = rs.map((r) => r[k]).filter((x) => x !== null); return v.length ? Math.max(...v).toFixed(1) : '-'; };
    console.log(name.padEnd(36), avg('goodPct').padStart(6), avg('flips').padStart(8), max('liveErr').padStart(10), `${rs.filter((r) => r.finalBpm).length}/${N}`.padStart(9), max('finalErr').padStart(11));
  }
}
