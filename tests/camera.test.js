'use strict';
// Cámaras que reaccionan mal a los controles: la medición tiene que terminar igual.
const test = require('node:test');
const assert = require('node:assert');
const { simulate, loadApp } = require('./harness');

function measure(kind) {
  const app = loadApp();
  const modes = ['continuous', 'manual'];
  const calls = [];
  let manual = false;
  app.beginSession('camera');
  app.state.torchActive = true;
  app.state.track = {
    getCapabilities: () => ({ torch: true, exposureMode: modes, whiteBalanceMode: modes, focusMode: modes }),
    applyConstraints: (c) => {
      const set = c.advanced[0];
      calls.push(set);
      if (kind === 'rechaza') return Promise.reject(new Error('no'));
      if (set.exposureMode) manual = set.exposureMode === 'manual';
      return kind === 'no responde' ? new Promise(() => {}) : Promise.resolve();
    },
  };
  const labels = {};
  for (const f of simulate({ seed: 4, seconds: 60 }).frames) {
    if (!app.state.running) break;
    if (manual && kind === 'deja de mandar cuadros') continue;
    const k = manual && kind === 'queda oscura' ? 0.1 : 1;
    app.processRgbSample(f.t, f.r * k, f.g * k, f.b * k);
    const l = app.els.signalLabel.textContent;
    labels[l] = (labels[l] || 0) + 1;
  }
  return { bpm: app.state.pendingResult && app.state.pendingResult.bpm, calls, labels };
}

for (const kind of ['normal', 'rechaza', 'no responde', 'queda oscura', 'deja de mandar cuadros']) {
  test(`cámara: ${kind}`, () => {
    const r = measure(kind);
    assert.ok(r.bpm >= 68 && r.bpm <= 72, `sin resultado; etiquetas: ${JSON.stringify(r.labels)}`);
    assert.ok(!r.calls.some((c) => c.exposureMode), 'no debe tocar la exposición durante la medición');
  });
}
