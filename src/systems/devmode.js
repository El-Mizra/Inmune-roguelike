// Parámetros de URL para pruebas y desarrollo. El juego normal no los usa:
//   ?debug=1            modo de desarrollador con perfil de guardado propio y panel de pruebas
//   ?renderer=canvas    fuerza el renderizador Canvas (sin aceleración gráfica); también 'webgl'
//   ?seed=12345         semilla fija para las partidas de prueba (solo con ?debug=1)
//   ?telemetry=1|0      activa o desactiva la telemetría local (se recuerda en este navegador)
//   ?mute=1             sin música ni efectos (útil en pruebas automáticas)
// Este módulo no importa nada del juego para que cualquier sistema pueda leerlo.

const params = (() => {
  try {
    return new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
  } catch {
    return new URLSearchParams('');
  }
})();

const OFF = ['0', 'false', 'no', 'off'];
const flag = (k) => params.has(k) && !OFF.includes((params.get(k) || '1').toLowerCase());

const seedParam = params.get('seed');

export const DEV = Object.freeze({
  on: flag('debug'),
  renderer: (params.get('renderer') || '').toLowerCase(),
  seed: seedParam != null && seedParam !== '' && Number.isFinite(Number(seedParam)) ? Number(seedParam) >>> 0 : null,
  // null = el parámetro no está en la URL
  telemetry: params.has('telemetry') ? flag('telemetry') : null,
  mute: flag('mute'),
});

// Generador pseudoaleatorio reproducible (mulberry32).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// En el modo de desarrollador se puede sustituir Math.random por un generador con
// semilla: así las mejoras, los botines y las decisiones de la IA se repiten igual.
// (El juego usa paso de tiempo variable, así que la repetición exacta no está
// garantizada si cambia la tasa de fotogramas.)
const nativeRandom = Math.random;
export function seedRandom(seed) {
  if (!DEV.on) return;
  Math.random = seed == null ? nativeRandom : mulberry32(seed);
}
export const isRandomSeeded = () => Math.random !== nativeRandom;
