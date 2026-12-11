// Telemetría local y voluntaria. Nunca envía nada a ningún servidor: los datos
// se guardan en localStorage de este navegador y se exportan a mano en JSON o CSV.
//
// Se activa así:
//   - con ?debug=1 está activada por defecto (perfil de pruebas);
//   - en el juego normal está apagada salvo que se abra una vez con ?telemetry=1
//     (se recuerda; ?telemetry=0 la apaga).
// Mientras está apagada, todas las funciones de registro no hacen nada.

import { DEV } from './devmode.js';
import { VERSION } from '../data/about.js';
import { floorLabel } from '../data/zones.js';

const KEY = DEV.on ? 'inmune.telemetry.debug.v1' : 'inmune.telemetry.v1';
const FLAG = DEV.on ? 'inmune.telemetry.debug.on' : 'inmune.telemetry.on';
const MAX_RUNS = 200;
const MAX_NAV = 200; // incidentes de navegación guardados por partida

function readFlag() {
  try {
    if (DEV.telemetry != null) localStorage.setItem(FLAG, DEV.telemetry ? '1' : '0');
    const v = localStorage.getItem(FLAG);
    if (v == null) return DEV.on;
    return v === '1';
  } catch {
    return DEV.telemetry ?? DEV.on;
  }
}

function loadRuns() {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

let enabled = readFlag();
let runs = enabled ? loadRuns() : [];
let cur = null;
let saveTimer = null;

function persist() {
  if (!enabled) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(runs.slice(-MAX_RUNS)));
  } catch {
    /* sin espacio: la telemetría no debe romper el juego */
  }
}
function persistSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persist();
  }, 2000);
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => persist());
  document.addEventListener?.('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persist();
  });
}

const round = (n) => Math.round(n * 100) / 100;
const bump = (obj, k, n = 1) => {
  obj[k] = round((obj[k] || 0) + n);
};

function cheatsUsed(c = {}) {
  const out = [];
  if (c.god) out.push('god');
  if (c.dmg) out.push('dmg');
  if (c.atp) out.push('atp');
  if ((c.speed || 1) !== 1) out.push(`speed${c.speed}`);
  if ((c.move || 1) !== 1) out.push(`move${c.move}`);
  return out;
}

function newRecord(run) {
  return {
    id: `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`,
    version: VERSION,
    profile: DEV.on ? 'debug' : 'normal',
    startedAt: new Date().toISOString(),
    endedAt: null,
    cell: run.cellId,
    sepsis: run.sepsis || 0,
    seed: run.seed,
    startFloor: run.floor,
    forcedBoss: run.forceBoss || null,
    cheats: [],
    floors: [],
    kills: {},
    damageDealt: { total: 0, effective: 0, bySource: {}, byTarget: {} },
    damageTaken: { total: 0, hits: 0, armorAbsorbed: 0, bySource: {} },
    bosses: [],
    nav: [],
    navCount: {},
    result: null,
  };
}

export const Telemetry = {
  get enabled() {
    return enabled;
  },
  setEnabled(v) {
    enabled = !!v;
    try {
      localStorage.setItem(FLAG, enabled ? '1' : '0');
    } catch {
      /* sin almacenamiento */
    }
    if (enabled) runs = loadRuns();
  },
  get runs() {
    return runs;
  },
  get current() {
    return cur;
  },

  // Al empezar cada piso (no en la médula ósea). Crea el registro si hace falta.
  floorStart(run) {
    if (!enabled || run.floor < 0) return;
    if (!run.tid || !(cur = runs.find((r) => r.id === run.tid && !r.result))) {
      cur = newRecord(run);
      if (run.tid) cur.resumed = true;
      run.tid = cur.id;
      runs.push(cur);
      if (runs.length > MAX_RUNS) runs = runs.slice(-MAX_RUNS);
    }
    cur.floors.push({ floor: run.floor, label: floorLabel(run.floor), atMs: Math.round(run.elapsed), upgrades: run.upgrades.slice(), hp: run.hp, proteins: run.proteins || 0 });
    for (const c of cheatsUsed(run.cheats)) if (!cur.cheats.includes(c)) cur.cheats.push(c);
    persist();
  },

  // Daño que la célula (o sus aliados) hace a un enemigo. `effective` no cuenta el exceso.
  dealt(enemyId, dmg, effective, source = 'shot') {
    if (!cur || !enabled) return;
    const d = cur.damageDealt;
    d.total = round(d.total + dmg);
    d.effective = round(d.effective + effective);
    bump(d.bySource, source, dmg);
    bump(d.byTarget, enemyId, dmg);
  },

  // Daño recibido. src = especie, kind = tipo de ataque (shot:<proyectil>, contact, hazard:<tipo>...).
  taken(src, kind, hpLoss, armorLoss, elapsed) {
    if (!cur || !enabled) return;
    const t = cur.damageTaken;
    const key = `${src || 'unknown'}|${kind || 'unknown'}`;
    t.total += hpLoss + armorLoss;
    t.hits += 1;
    t.armorAbsorbed += armorLoss;
    const e = (t.bySource[key] = t.bySource[key] || { src: src || 'unknown', kind: kind || 'unknown', hits: 0, damage: 0 });
    e.hits += 1;
    e.damage += hpLoss + armorLoss;
    cur.lastHit = { src: src || 'unknown', kind: kind || 'unknown', atMs: Math.round(elapsed || 0) };
    persistSoon();
  },

  kill(enemyId) {
    if (!cur || !enabled) return;
    bump(cur.kills, enemyId);
  },

  bossStart(id, run) {
    if (!cur || !enabled) return;
    cur.bosses.push({ id, floor: run.floor, startMs: Math.round(run.elapsed), endMs: null, durationMs: null, outcome: 'in_progress' });
    persist();
  },
  bossEnd(id, run, outcome = 'defeated') {
    if (!cur || !enabled) return;
    const b = [...cur.bosses].reverse().find((x) => x.id === id && x.outcome === 'in_progress');
    if (!b) return;
    b.endMs = Math.round(run.elapsed);
    b.durationMs = b.endMs - b.startMs;
    b.outcome = outcome;
    persist();
  },

  // Incidentes de navegación: enemigos atascados, dentro de un muro o fuera de su sala.
  nav(incident) {
    if (!cur || !enabled) return;
    bump(cur.navCount, incident.type);
    if (cur.nav.length < MAX_NAV) cur.nav.push(incident);
    persistSoon();
  },

  cheat(name) {
    if (!cur || !enabled || cur.cheats.includes(name)) return;
    cur.cheats.push(name);
  },

  endRun(run, { won, citos, killedBy }) {
    if (!enabled) return;
    if (!cur || cur.id !== run.tid) return;
    for (const b of cur.bosses) {
      if (b.outcome === 'in_progress') {
        b.endMs = Math.round(run.elapsed);
        b.durationMs = b.endMs - b.startMs;
        b.outcome = won ? 'defeated' : 'player_died';
      }
    }
    for (const c of cheatsUsed(run.cheats)) if (!cur.cheats.includes(c)) cur.cheats.push(c);
    cur.endedAt = new Date().toISOString();
    cur.result = {
      won,
      floorReached: run.floor,
      floorLabel: floorLabel(Math.min(run.floor, 8)),
      durationMs: Math.round(run.elapsed),
      citos,
      killsTotal: Object.values(run.kills).reduce((a, b) => a + b, 0),
      upgrades: run.upgrades.slice(),
      helpers: (run.helpers || []).slice(),
      causeOfDeath: won ? null : { src: killedBy || cur.lastHit?.src || 'unknown', kind: cur.lastHit?.kind || 'unknown' },
    };
    cur.kills = { ...run.kills };
    persist();
    cur = null;
  },

  clear() {
    runs = [];
    cur = null;
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* nada */
    }
  },

  // ---------- exportación ----------
  toJSON() {
    return JSON.stringify({ exportedAt: new Date().toISOString(), version: VERSION, profile: DEV.on ? 'debug' : 'normal', runs }, null, 2);
  },

  // Varias tablas en un solo CSV, separadas por una línea "# tabla".
  toCSV() {
    const esc = (v) => {
      const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const table = (name, head, rows) => [`# ${name}`, head.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const R = runs;
    const runRows = R.map((r) => [
      r.id, r.version, r.profile, r.startedAt, r.endedAt, r.cell, r.sepsis, r.seed, r.startFloor,
      r.result ? (r.result.won ? 'win' : 'loss') : 'unfinished',
      r.result?.floorLabel ?? r.floors.at(-1)?.label ?? '', r.result?.durationMs ?? '', r.result?.citos ?? '',
      r.result?.killsTotal ?? Object.values(r.kills).reduce((a, b) => a + b, 0),
      r.damageDealt.total, r.damageDealt.effective, r.damageTaken.total, r.damageTaken.hits,
      r.result?.causeOfDeath ? `${r.result.causeOfDeath.src}|${r.result.causeOfDeath.kind}` : '',
      (r.result?.upgrades || r.floors.at(-1)?.upgrades || []).join(' '), r.cheats.join(' '),
      Object.entries(r.navCount || {}).map(([k, v]) => `${k}:${v}`).join(' '),
    ]);
    const parts = [
      table('runs', ['run_id', 'version', 'profile', 'started_at', 'ended_at', 'cell', 'sepsis', 'seed', 'start_floor', 'result', 'floor_reached', 'duration_ms', 'citos', 'kills', 'damage_dealt', 'damage_dealt_effective', 'damage_taken', 'hits_taken', 'cause_of_death', 'upgrades', 'cheats', 'nav_incidents'], runRows),
      table('kills', ['run_id', 'species', 'count'], R.flatMap((r) => Object.entries(r.kills).map(([k, v]) => [r.id, k, v]))),
      table('damage_taken', ['run_id', 'source', 'attack', 'hits', 'damage'], R.flatMap((r) => Object.values(r.damageTaken.bySource).map((e) => [r.id, e.src, e.kind, e.hits, e.damage]))),
      table('damage_dealt_by_source', ['run_id', 'source', 'damage'], R.flatMap((r) => Object.entries(r.damageDealt.bySource).map(([k, v]) => [r.id, k, v]))),
      table('damage_dealt_by_target', ['run_id', 'species', 'damage'], R.flatMap((r) => Object.entries(r.damageDealt.byTarget).map(([k, v]) => [r.id, k, v]))),
      table('bosses', ['run_id', 'boss', 'floor', 'start_ms', 'end_ms', 'duration_ms', 'outcome'], R.flatMap((r) => r.bosses.map((b) => [r.id, b.id, b.floor, b.startMs, b.endMs, b.durationMs, b.outcome]))),
      table('floors', ['run_id', 'floor', 'label', 'at_ms', 'hp', 'proteins', 'upgrades'], R.flatMap((r) => r.floors.map((f) => [r.id, f.floor, f.label, f.atMs, f.hp, f.proteins, f.upgrades.join(' ')]))),
      table('navigation', ['run_id', 'type', 'species', 'floor', 'room', 'room_type', 'tile_x', 'tile_y', 'at_ms', 'detail'], R.flatMap((r) => r.nav.map((n) => [r.id, n.type, n.species, n.floor, n.room, n.roomType, n.tx, n.ty, n.atMs, n.detail]))),
    ];
    return parts.join('\n\n') + '\n';
  },

  // Descarga un archivo (solo funciona en páginas normales, no dentro de iframes con permisos limitados).
  download(format = 'json') {
    const text = format === 'csv' ? this.toCSV() : this.toJSON();
    const blob = new Blob([text], { type: format === 'csv' ? 'text/csv' : 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `inmune-telemetria-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${format}`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
  },
};
