'use strict';
const step = (times, size) => (t) => times.reduce((k, x, i) => k * (t >= x ? 1 + (i % 2 ? -size : size) : 1), 1);
const ae = [9, 14.2, 19.7, 24.1, 29.5, 34];
const still = {
  limpia: {},
  'reposo 48 lpm': { bpm: 48 }, '48 lpm rebote fuerte': { bpm: 48, notch: 0.6 }, '110 lpm': { bpm: 110, ampR: 0.008 }, '150 lpm': { bpm: 150, ampR: 0.006 },
  'ritmo respiratorio marcado': { hrv: 0.09 },
  'señal débil': { ampR: 0.003, ampG: 0.006 },
  'exposición auto: saltos 3%': { exposure: step(ae, 0.03) }, 'exposición auto: saltos 8%': { exposure: step(ae, 0.08) },
  'exposición auto: rampas 8%': { exposure: (t) => ae.reduce((k, x, i) => k * (1 + (i % 2 ? -0.08 : 0.08) * Math.max(0, Math.min(1, (t - x) / 0.4))), 1) },
  'rojo al borde de saturar': { r: 247, spread: 6, g: 12, ampG: 0.006, noise: 0.15 },
  'rojo saturado': { r: 290, g: 70 },
  'dedo sobreexpuesto (verde alto)': { r: 262, g: 186, b: 120, exposure: (t) => 1 + 0.05 * Math.sin(t * 0.9) },
  '20-30 fps irregulares': { fps: 24, jitterMs: 12 },
  'cuelgue de 0,6 s': { dropout: (t) => t > 12 && t < 12.6 },
};
const bad = {
  'sin dedo': { finger: () => false },
  'dedo sin pulso (ruido)': { ampR: 0, ampG: 0, noise: 0.4 },
  'objeto rojo quieto': { ampR: 0, ampG: 0, noise: 0.05, drift: 0 },
  'movimiento constante': (() => { let v = 0; return { motion: (t, R) => (v = 0.93 * v + 0.02 * R.n()) }; }),
};
module.exports = { still, bad };
