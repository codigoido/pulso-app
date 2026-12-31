'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { simulate, runSession, loadApp } = require('./harness');
const { still, bad } = require('./scenarios');
const opts = (d) => (typeof d === 'function' ? d() : d);

for (const [name, def] of Object.entries(still)) {
  test(`dedo quieto: ${name}`, () => {
    for (const seed of [101, 202, 303]) {
      const r = runSession(simulate({ seed, ...opts(def) }));
      assert.equal(r.flips, 0, 'el indicador no debe parpadear');
      assert.ok(r.goodPct >= 95, `buena señal ${r.goodPct}%`);
      assert.ok(r.finalErr !== null && r.finalErr <= 2, `error final ${r.finalErr}`);
    }
  });
}
for (const [name, def] of Object.entries(bad)) {
  test(`debe avisar: ${name}`, () => {
    for (const seed of [101, 202, 303]) {
      const r = runSession(simulate({ seed, ...opts(def) }));
      assert.ok(r.goodPct <= 5, `buena señal ${r.goodPct}%`);
      assert.equal(r.finalBpm, null);
    }
  });
}
test('movimiento a mitad de la medición: avisa y después se recupera', () => {
  let v = 0;
  const r = runSession(simulate({ seed: 5, motion: (t, R) => (v = t > 14 && t < 20 ? 0.93 * v + 0.03 * R.n() : 0) }), { durationSec: 40 });
  assert.ok(r.log.some((x) => x.t > 15000 && x.t < 21000 && x.label === 'Señal débil'));
  assert.equal(r.log[r.log.length - 1].label, 'Buena señal');
  assert.ok(r.finalErr <= 2);
});
test('al levantar el dedo avisa enseguida', () => {
  const r = runSession(simulate({ seed: 5, finger: (t) => t < 15 }));
  assert.match(r.log.find((x) => x.t > 15600).label, /^(Sin dedo|Apoyá el dedo)$/);
  assert.equal(r.finalBpm, null);
});
test('el reloj de cuadros no salta si la cámara se cuelga o mediaTime falla', () => {
  const app = loadApp();
  const next = (now, mt) => app.clockTest(now, mt);
  assert.equal(next(90000, 1.0), 1);
  assert.equal(Math.round(next(90033, 1.033)), 34);
  assert.equal(next(90040, 1.033), null);
  assert.equal(Math.round(next(90733, 1.733)), 734);
  assert.equal(Math.round(next(90766, 0.01)), 767);
});
