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
function fakeTrack(calls) {
  const modes = ['continuous', 'manual'];
  return {
    getCapabilities: () => ({ torch: true, exposureMode: modes, whiteBalanceMode: modes, focusMode: modes }),
    applyConstraints: async (c) => { calls.push(c.advanced[0]); },
  };
}
function runLocked(jump) {
  const calls = [];
  const app = loadApp();
  app.beginSession('camera');
  app.state.track = fakeTrack(calls);
  app.state.torchActive = true;
  let last = null;
  for (const f of simulate({ seed: 9, seconds: 12, finger: (t) => t < 9 }).frames) {
    const k = calls.length === 1 && calls[0].exposureMode === 'manual' ? jump : 1;
    app.processRgbSample(f.t, f.r * k, f.g * k, f.b * k);
    if (f.t < 8900) last = app.state.lockPhase;
  }
  return { calls, last };
}
test('fija la luz con el dedo apoyado, sin apagar el flash, y la libera al sacarlo', () => {
  const { calls, last } = runLocked(1);
  assert.equal(last, 'locked');
  assert.deepEqual(calls.map((c) => c.exposureMode), ['manual', 'continuous']);
  assert.ok(calls.every((c) => c.torch === true));
});
test('si al fijar la luz la imagen se oscurece, vuelve al modo automático', () => {
  const { calls, last } = runLocked(0.5);
  assert.equal(last, 'unavailable');
  assert.deepEqual(calls.map((c) => c.exposureMode), ['manual', 'continuous']);
});
