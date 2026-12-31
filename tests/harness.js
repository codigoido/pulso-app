// Corre el <script> real de index.html en Node con un DOM mínimo y un reloj simulado.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function fakeElement() {
  const classes = new Set();
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
  return {
    style: {}, dataset: {}, hidden: false, textContent: '', innerHTML: '', value: '', width: 300, height: 100,
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)), remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c),
    },
    addEventListener() {}, setAttribute() {}, appendChild() {}, remove() {}, click() {},
    getContext: () => ctx, getBoundingClientRect: () => ({ width: 300, height: 100 }), play: async () => {},
  };
}

function loadApp(file = path.join(__dirname, '..', 'index.html')) {
  const html = fs.readFileSync(file, 'utf8');
  let src = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const hook = 'window.__app = { state, els, processRgbSample, beginSession, scheduleNextCameraFrame, diagText, clockTest: typeof nextFrameTimestamp === "function" ? nextFrameTimestamp : null };\n';
  const end = src.lastIndexOf('})();');
  src = src.slice(0, end) + hook + src.slice(end);
  const byId = {};
  const document = {
    getElementById: (id) => (byId[id] = byId[id] || fakeElement()),
    querySelectorAll: () => [], addEventListener() {}, createElement: fakeElement, body: fakeElement(), hidden: false,
  };
  const window = { addEventListener() {}, devicePixelRatio: 1 };
  const store = {};
  const sandbox = {
    window, document, console, navigator: {}, performance: { now: () => 0 },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => delete store[k] },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    Float64Array, Math, Date, URL, Blob,
  };
  vm.runInNewContext(src, sandbox);
  return Object.assign(window.__app, { dsp: window.__pulsoDSP });
}

function rng(seed) {
  let s = seed >>> 0;
  const u = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { u, n: () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()) };
}

// Genera cuadros {t, r, g, b} de un dedo sobre la cámara. Luz → ganancia → recorte a 255 por píxel.
function simulate(o = {}) {
  const c = Object.assign({
    seed: 1, bpm: 70, seconds: 45, fps: 30, jitterMs: 2, r: 200, g: 40, b: 25,
    ampR: 0.012, ampG: 0.03, noise: 0.12, hrv: 0.03, beatSd: 0.012, notch: 0.36,
    // El verde no responde igual que el rojo: ni al movimiento (la sangre lo absorbe más) ni a la
    // exposición (curva de tono de la cámara).
    motionG: 1.5, expG: 1.15,
    drift: 0.004, spread: 14, exposure: () => 1, motion: () => 0, finger: () => true, dropout: () => false,
  }, o);
  const R = rng(c.seed);
  const beats = [];
  for (let t = -2; t < c.seconds + 2;) {
    beats.push(t);
    t += (60 / c.bpm) * (1 + c.hrv * Math.sin(2 * Math.PI * 0.24 * t) + c.beatSd * R.n());
  }
  const off = []; for (let i = 0; i < 25; i++) off.push(((i + 0.5) / 25 - 0.5) * 2);
  const px = (base, k) => { let s = 0; for (const f of off) s += Math.max(0, Math.min(255, base * k + f * c.spread * base / 200)); return s / off.length; };
  const frames = [];
  let bi = 0;
  for (let i = 0; i < c.seconds * c.fps; i++) {
    const t = i / c.fps + (R.u() - 0.5) * 2 * c.jitterMs / 1000;
    if (c.dropout(t)) continue;
    while (bi < beats.length - 2 && beats[bi + 1] <= t) bi++;
    let p = 0;
    for (const k of [bi - 1, bi]) if (k >= 0) {
      const ph = (t - beats[k]) / Math.pow(beats[k + 1] - beats[k], 0.5) ;
      p += Math.exp(-(((ph - 0.17) / 0.075) ** 2)) + c.notch * Math.exp(-(((ph - 0.42) / 0.095) ** 2));
    }
    const slow = c.drift * Math.sin(2 * Math.PI * 0.24 * t + 1);
    const e = c.exposure(t, R), m = c.motion(t, R);
    const n = () => c.noise * R.n();
    frames.push(c.finger(t)
      ? { t: t * 1000, r: px(c.r, e * (1 - c.ampR * p + slow + m)) + n(), g: px(c.g, Math.pow(e, c.expG) * (1 - c.ampG * p + slow + c.motionG * m)) + n(), b: px(c.b, e * (1 + m)) + n() }
      : { t: t * 1000, r: 120 + 3 * R.n(), g: 115 + 3 * R.n(), b: 108 + 3 * R.n() });
  }
  const real = beats.filter((b) => b > 0 && b < c.seconds);
  return { frames, trueBpm: (60 * (real.length - 1)) / (real[real.length - 1] - real[0]), cfg: c };
}

// Dedo real con señal sucia: micromovimientos y ruido lento en la misma banda que el pulso.
// Con level 1 la app 1.2 dibujaba la onda pero casi nunca daba lectura. pulse 0 = sin pulso.
function simulateDirty(seed, level = 1, pulse = 1) {
  const R = rng(seed * 7 + 3);
  let a = 0, b = 0, c = 0;
  const sim = simulate({
    seed, seconds: 34, bpm: 52 + R.u() * 50, ampR: 0.008 * pulse, ampG: 0.018 * pulse, noise: 0.25,
    hrv: 0.04, beatSd: 0.03, notch: 0.2 + 0.4 * R.u(),
    motion: (t, r) => { a = 0.9 * a + 0.0015 * level * r.n(); b = 0.995 * b + 0.0008 * level * r.n(); return a + b; },
  });
  for (const f of sim.frames) { c = 0.9 * c + 0.12 * level * R.n(); f.r += c; f.g += c * 0.5; }
  return sim;
}

// Lee el texto del botón "Copiar datos de la medición"
function parseDiag(text) {
  const line = (k) => (text.split('\n').find((l) => l.startsWith(k + ' ')) || '').slice(2).trim();
  let t = 0, v = [0, 0, 0];
  const frames = line('F').split(' ').filter(Boolean).map((cell) => {
    const d = cell.split(',').map((x) => parseInt(x, 36));
    t += d[0];
    v = v.map((x, i) => x + d[i + 1]);
    return { t, r: v[0] / 20, g: v[1] / 20, b: v[2] / 20 };
  });
  return { header: text.split('\n').slice(0, 3), evals: line('E').split(' '), frames };
}

// Pasa los cuadros por processRgbSample y registra qué vería la persona.
function runSession(sim, { file, durationSec = 30 } = {}) {
  const app = loadApp(file);
  app.state.durationSec = durationSec;
  app.beginSession('camera');
  const log = [];
  let endedAt = null;
  for (const f of sim.frames) {
    app.processRgbSample(f.t, f.r, f.g, f.b);
    if (!app.state.running) { endedAt = f.t; break; }
    log.push({ t: f.t, label: app.els.signalLabel.textContent, bpm: Number(app.els.bpmValue.textContent) || null, q: app.state.currentQuality, ch: app.state.activeChannel });
  }
  const after = log.filter((x) => x.t > 9000);
  const reading = (x) => /^(Buena señal|Señal moderada)$/.test(x.label) && x.bpm !== null;
  const good = after.filter(reading);
  let flips = 0;
  for (let i = 1; i < after.length; i++) if (reading(after[i]) !== reading(after[i - 1])) flips++;
  const wrong = after.filter((x) => x.bpm && !(sim.cfg && sim.cfg.ampR > 0 && Math.abs(x.bpm - sim.trueBpm) <= 5));
  const errs = after.filter((x) => x.bpm).map((x) => Math.abs(x.bpm - sim.trueBpm));
  const res = app.state.pendingResult;
  return {
    app, log, endedAt, flips, wrongPct: after.length ? (100 * wrong.length) / after.length : 0, goodPct: after.length ? Math.round((100 * good.length) / after.length) : 0,
    liveErr: errs.length ? Math.max(...errs) : null, finalBpm: res ? res.bpm : null, quality: res ? res.qualityScore : null,
    finalErr: res ? Math.abs(res.bpm - sim.trueBpm) : null, status: app.els.statusText.innerHTML,
  };
}
module.exports = { loadApp, simulate, simulateDirty, parseDiag, runSession, rng };
