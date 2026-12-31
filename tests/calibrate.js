'use strict';
// Cuánto lee y cuánto se equivoca la app según lo sucia que esté la señal.
// Con un archivo como argumento, en cambio, repite una medición real copiada desde la app.
const fs = require('fs');
const { simulateDirty, parseDiag, runSession } = require('./harness');
if (process.argv[2]) {
  const d = parseDiag(fs.readFileSync(process.argv[2], 'utf8'));
  const r = runSession({ frames: d.frames, trueBpm: NaN }, { durationSec: Math.min(60, Math.floor(d.frames[d.frames.length - 1].t / 1000) - 1) });
  console.log(d.header.join('\n'), `\n${d.frames.length} cuadros, resultado: ${r.finalBpm}, leyendo ${r.goodPct}% del tiempo`);
} else {
  const N = 12;
  for (const [level, pulse] of [[0.5, 1], [1, 1], [1.5, 1], [2, 1], [1, 0], [3, 0]]) {
    const rs = Array.from({ length: N }, (_, i) => runSession(simulateDirty(i + 1, level, pulse)));
    const avg = (k) => (rs.reduce((a, r) => a + r[k], 0) / N).toFixed(0);
    const fin = rs.filter((r) => r.finalBpm);
    console.log(`ruido ${level} ${pulse ? 'con pulso' : 'SIN pulso'}: lee ${avg('goodPct')}%, equivocado ${avg('wrongPct')}%, resultados ${fin.length}/${N}, correctos ${pulse ? fin.filter((r) => r.finalErr <= 5).length : 0}`);
  }
}
