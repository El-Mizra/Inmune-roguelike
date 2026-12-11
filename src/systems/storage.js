// Persistencia local: ajustes, enciclopedia desbloqueada y memoria inmunológica.
// Todo acceso a localStorage va envuelto en try/catch (modo privado, webviews, etc.).

import { DEV } from './devmode.js';

// El modo de desarrollador (?debug=1) usa un perfil aparte: sus partidas no tocan
// el progreso, las estadísticas ni los desbloqueos del jugador.
const KEY = DEV.on ? 'inmune.save.debug.v1' : 'inmune.save.v1';
export const SAVE_KEY = KEY;

const isTouch =
  typeof window !== 'undefined' &&
  ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0);

function defaults() {
  return {
    settings: {
      lang: (typeof navigator !== 'undefined' && navigator.language || 'es').toLowerCase().startsWith('es') ? 'es' : 'en',
      // 'manual' | 'assist' | 'auto'
      aim: isTouch ? 'auto' : 'manual',
      music: true,
      sfx: true,
      // controles táctiles: 'float' (aparece donde tocas) | 'fixed'; tamaño 'normal' | 'large'
      stickMode: 'float',
      // nombres de patógenos: 'simple' (Racimo dorado) | 'science' (Staphylococcus aureus)
      names: 'simple',
      stickSize: 'normal',
      // cámara: 'close' (cerca, por defecto) | 'room' (cabe la sala completa)
      view: 'close',
      // disparo en táctil: 'hold' (mantener el botón, como Soul Knight) | 'auto' (ataca solo si hay un enemigo a la vista)
      fire: 'hold',
    },
    codex: {}, // id -> true cuando se ha descubierto
    citos: 0, // citocinas: moneda entre partidas (médula ósea)
    meta: {}, // niveles de mejoras permanentes compradas en la médula
    kills: {}, // id de especie -> muertes acumuladas entre partidas
    runs: 0,
    tutorialDone: false,
    // partida en curso guardada al empezar cada piso (como Soul Knight)
    savedRun: null,
    wins: 0,
    // récords: piso más lejano (TOTAL_FLOORS = partida ganada) y victoria más rápida
    best: { floor: -1, winTime: 0 },
    // dificultad Sepsis: nivel más alto desbloqueado (0 = solo normal)
    sepsisMax: 0,
  };
}

// Perfil de pruebas: todo desbloqueado, sin tutorial y con Sepsis 1-10 disponible.
function devDefaults() {
  const d = defaults();
  d.settings.debug = true;
  d.settings.devUnlocked = true;
  d.settings.tutorial = false;
  d.tutorialDone = true;
  d.sepsisMax = 10;
  if (DEV.mute) {
    d.settings.music = false;
    d.settings.sfx = false;
  }
  return d;
}

let data = load();

// ¿Se puede guardar de forma permanente? Al abrir el archivo desde un gestor de
// archivos en Android (content://) el navegador no conserva los datos.
const storageWorks = (() => {
  try {
    const k = 'inmune.test';
    localStorage.setItem(k, '1');
    const ok = localStorage.getItem(k) === '1';
    localStorage.removeItem(k);
    return ok;
  } catch {
    return false;
  }
})();
export const canPersist = storageWorks && typeof location !== 'undefined' && location.protocol !== 'content:';

function load() {
  const base = DEV.on ? devDefaults() : defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    // antes había un solo interruptor de sonido; ahora música y efectos van por separado
    if (parsed.settings && parsed.settings.sound === false && parsed.settings.music == null) {
      parsed.settings.music = false;
      parsed.settings.sfx = false;
    }
    if (parsed.settings) delete parsed.settings.sound;
    // v0.9.1 guardaba la cámara lejana como valor; ahora la de cerca es la de fábrica en celular
    if (parsed.settings) delete parsed.settings.camera;
    // la cámara lejana era la de fábrica en PC (v0.9.2) y se veía muy pequeña:
    // solo se conserva si el jugador la eligió a mano en Ajustes
    if (parsed.settings && !parsed.settings.viewSet) delete parsed.settings.view;
    // quien ya ganó antes de existir la dificultad Sepsis la tiene desbloqueada
    if (parsed.sepsisMax == null && (parsed.wins || 0) > 0) parsed.sepsisMax = 1;
    return {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings || {}) },
      codex: { ...(parsed.codex || {}) },
      kills: { ...(parsed.kills || {}) },
    };
  } catch {
    return base;
  }
}

// Ajustes directos del perfil de pruebas (panel de desarrollador). No hace nada
// fuera de ?debug=1, para que nunca toque el progreso real.
export function devPatch(fn) {
  if (!DEV.on) return false;
  fn(data);
  save();
  return true;
}
export function devResetProfile() {
  if (!DEV.on) return;
  data = devDefaults();
  save();
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* sin almacenamiento disponible: el juego sigue funcionando */
  }
}

// Pide al navegador que no borre estos datos cuando le falte espacio
// (sobre todo dentro de iframes como el de itch.io).
try {
  navigator.storage?.persist?.().catch(() => {});
} catch {
  /* sin API de almacenamiento persistente */
}

// Código de respaldo: todo el progreso (sin la partida a medias) en texto,
// para copiarlo a otro navegador, dispositivo o página (Netlify, itch.io).
const CODE_PREFIX = 'INMUNE1-';
function toB64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
function fromB64(b64) {
  const bin = atob(b64);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
function checksum(str) {
  let h = 7;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function exportCode() {
  const copy = { ...data, savedRun: null };
  const json = JSON.stringify(copy);
  return `${CODE_PREFIX}${checksum(json)}.${toB64(json)}`;
}

// Devuelve true si el código era válido y se cargó.
export function importCode(code) {
  try {
    const clean = String(code || '').replace(/\s+/g, '');
    if (!clean.startsWith(CODE_PREFIX)) return false;
    const [sum, b64] = clean.slice(CODE_PREFIX.length).split('.');
    const json = fromB64(b64);
    if (checksum(json) !== sum) return false;
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.runs !== 'number') return false;
    const base = defaults();
    data = {
      ...base,
      ...parsed,
      savedRun: null,
      settings: { ...base.settings, ...(parsed.settings || {}) },
      codex: { ...(parsed.codex || {}) },
      kills: { ...(parsed.kills || {}) },
    };
    save();
    return true;
  } catch {
    return false;
  }
}

export const Save = {
  get settings() {
    return data.settings;
  },
  get codex() {
    return data.codex;
  },
  get kills() {
    return data.kills;
  },
  get stats() {
    return { runs: data.runs, wins: data.wins };
  },
  setSetting(key, value) {
    data.settings[key] = value;
    save();
  },
  discover(id) {
    if (data.codex[id]) return false;
    data.codex[id] = true;
    save();
    return true;
  },
  isDiscovered(id) {
    return !!data.codex[id];
  },
  addKills(map) {
    for (const [id, n] of Object.entries(map)) {
      data.kills[id] = (data.kills[id] || 0) + n;
    }
    save();
  },
  // Borra enciclopedia, memoria, partidas y desbloqueos; conserva los ajustes.
  get citos() {
    return data.citos || 0;
  },
  addCitos(n) {
    data.citos = Math.max(0, (data.citos || 0) + n);
    save();
  },
  metaLevel(id) {
    return (data.meta || {})[id] || 0;
  },
  buyMeta(id) {
    data.meta = data.meta || {};
    data.meta[id] = (data.meta[id] || 0) + 1;
    save();
  },
  // vacuna: memoria inmunológica nivel 1 sin haber pasado la infección
  vaccinate(id) {
    data.kills[id] = Math.max(data.kills[id] || 0, MEMORY_TIERS[0].kills);
    save();
  },
  resetProgress() {
    const settings = data.settings;
    data = defaults();
    data.settings = settings;
    save();
  },
  saveRun(run) {
    data.savedRun = JSON.parse(JSON.stringify(run));
    save();
  },
  loadRun() {
    // las partidas guardadas con la estructura anterior (2 pisos por zona) no se retoman
    if (data.savedRun && data.savedRun.v !== 2) {
      data.savedRun = null;
      save();
    }
    return data.savedRun ? JSON.parse(JSON.stringify(data.savedRun)) : null;
  },
  clearRun() {
    data.savedRun = null;
    save();
  },
  get tutorialDone() {
    return !!data.tutorialDone;
  },
  setTutorialDone() {
    data.tutorialDone = true;
    save();
  },
  // ¿La próxima partida empieza con tutorial? Lo elige el jugador al escoger célula;
  // si nunca lo ha tocado, se activa solo hasta completar (u omitir) el primero.
  get wantsTutorial() {
    const s = data.settings.tutorial;
    return s == null ? !data.tutorialDone : !!s;
  },
  // progress: piso alcanzado (o el total si ganó). Devuelve si es un récord nuevo.
  endRun(won, progress = -1, time = 0, sepsis = 0) {
    data.runs += 1;
    if (won) data.wins += 1;
    // ganar en Sepsis N desbloquea el nivel N+1 (hasta 10)
    let sepsisUnlocked = 0;
    if (won && sepsis + 1 > (data.sepsisMax || 0) && sepsis < 10) {
      data.sepsisMax = sepsis + 1;
      sepsisUnlocked = data.sepsisMax;
    }
    const b = (data.best ||= { floor: -1, winTime: 0 });
    const newFloor = progress > b.floor;
    if (newFloor) b.floor = progress;
    const newTime = won && (!b.winTime || time < b.winTime);
    if (newTime) b.winTime = time;
    save();
    return { newFloor, newTime, sepsisUnlocked };
  },
  get sepsisMax() {
    return data.sepsisMax || 0;
  },
  get best() {
    return data.best || { floor: -1, winTime: 0 };
  },
  isTouch,
};

// Memoria inmunológica: cuantas más veces te enfrentas a una especie,
// más eficaz eres contra ella en partidas futuras.
export const MEMORY_TIERS = [
  { kills: 10, bonus: 0.1 },
  { kills: 30, bonus: 0.2 },
  { kills: 75, bonus: 0.3 },
];

export function memoryTier(speciesId) {
  const k = data.kills[speciesId] || 0;
  let tier = 0;
  MEMORY_TIERS.forEach((t, i) => {
    if (k >= t.kills) tier = i + 1;
  });
  return tier;
}

export function memoryBonus(speciesId) {
  const tier = memoryTier(speciesId);
  return tier ? MEMORY_TIERS[tier - 1].bonus : 0;
}
