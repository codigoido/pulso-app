'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { simulate, simulateDirty, parseDiag, runSession, loadApp } = require('./harness');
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
      assert.ok(r.wrongPct <= 5, `número equivocado ${r.wrongPct}% del tiempo`);
      assert.equal(r.finalBpm, null);
    }
  });
}
test('movimiento a mitad de la medición: avisa y después se recupera', () => {
  let v = 0;
  const r = runSession(simulate({ seed: 5, motion: (t, R) => (v = t > 14 && t < 20 ? 0.93 * v + 0.03 * R.n() : 0) }), { durationSec: 40 });
  assert.ok(r.log.some((x) => x.t > 15000 && x.t < 21000 && x.label === 'Buscando pulso…'));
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
test('señal sucia: igual da un resultado correcto', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const r = runSession(simulateDirty(seed));
    assert.ok(r.finalErr !== null && r.finalErr <= 4, `semilla ${seed}: error ${r.finalErr}`);
    assert.ok(r.wrongPct <= 5, `semilla ${seed}: número equivocado ${r.wrongPct}%`);
  }
});
test('señal sucia sin pulso: no da resultado', () => {
  for (let seed = 1; seed <= 8; seed++) assert.equal(runSession(simulateDirty(seed, 1, 0)).finalBpm, null);
});
test('los datos copiados reproducen la medición', () => {
  const sim = simulateDirty(3);
  const r = runSession(sim);
  const text = r.app.diagText();
  assert.ok(text.length < 15000, `${text.length} caracteres`);
  const again = runSession({ frames: parseDiag(text).frames, trueBpm: sim.trueBpm });
  assert.ok(Math.abs(again.finalBpm - r.finalBpm) <= 1);
});
