// Panel de desarrollador (solo con ?debug=1) y API para pruebas automáticas.
//
// Es una capa HTML encima del juego, separada de la interfaz normal: no cambia
// el aspecto ni el balance del juego. Se abre con el botón "DEV" o con F2.
// Todo lo que toca el progreso usa el perfil de pruebas (storage.js), nunca el real.
//
// window.__inmune expone la misma funcionalidad a Playwright (ver tests/).

import { DEV, seedRandom, isRandomSeeded } from './devmode.js';
import { Telemetry } from './telemetry.js';
import { DevHooks, DevView, NavLog } from './devhooks.js';
import { Save, SAVE_KEY, devPatch, devResetProfile, MEMORY_TIERS, exportCode, importCode } from './storage.js';
import { Controls } from './controls.js';
import { newRun } from '../scenes/GameScene.js';
import { CELLS, CELL_ORDER } from '../data/cells.js';
import { ENEMIES, CODEX_PATHOGENS } from '../data/enemies.js';
import { UPGRADES, UPGRADE_IDS } from '../data/upgrades.js';
import { MARROW_ITEMS } from '../data/shop.js';
import { ZONES, TOTAL_FLOORS, floorLabel, isBossFloor, zoneOf, BOSS_IDS } from '../data/zones.js';
import { VERSION } from '../data/about.js';

const OVERLAY_SCENES = ['UI', 'Pause', 'Settings', 'Codex', 'Choice', 'Shop', 'Debug', 'StickPlace', 'Result', 'Menu', 'CellSelect', 'Credits'];
const SPAWNABLE = CODEX_PATHOGENS.filter((id) => id !== 'infected');
const es = (o) => (o && typeof o === 'object' ? o.es ?? o.en : o);

// trucos elegidos en el panel: se aplican a la partida actual y a las siguientes
const cheatState = { god: false, dmg: false, atp: false, speed: 1, move: 1 };
let lastStart = null;

function gameScene(game) {
  const s = game.scene.getScene('Game');
  return s && s.sys.isActive() && s.player ? s : null;
}

function goToGame(game, run) {
  const sm = game.scene;
  Controls.reset?.();
  for (const k of OVERLAY_SCENES) if (sm.isActive(k) || sm.isPaused(k) || sm.isSleeping(k)) sm.stop(k);
  if (sm.isActive('Game') || sm.isPaused('Game')) sm.stop('Game');
  sm.start('Game', { run });
}

// ---------- API ----------
function makeApi(game) {
  const api = {
    version: VERSION,
    dev: DEV,
    saveKey: SAVE_KEY,
    telemetry: Telemetry,
    navLog: NavLog,
    view: DevView,
    get scene() {
      return gameScene(game);
    },

    // Empieza una partida de prueba. opts: { cell, floor (-1 = médula, 0..8), boss, sepsis (0-10), seed, deterministic, upgrades: [] }
    startRun(opts = {}) {
      const cell = CELLS[opts.cell]?.playable ? opts.cell : 'neutrophil';
      const seed = opts.seed != null && opts.seed !== '' ? Number(opts.seed) >>> 0 : DEV.seed ?? ((Date.now() ^ (Math.random() * 1e9)) >>> 0);
      seedRandom(opts.deterministic ? seed : null);
      const run = newRun(cell, false);
      run.seed = seed;
      run.floor = Math.max(-1, Math.min(TOTAL_FLOORS - 1, Number(opts.floor ?? 0) | 0));
      run.sepsis = Math.max(0, Math.min(10, Number(opts.sepsis ?? 0) | 0));
      if (opts.boss && BOSS_IDS.includes(opts.boss)) run.forceBoss = opts.boss;
      if (Array.isArray(opts.upgrades)) run.upgrades.push(...opts.upgrades.filter((u) => UPGRADES[u]));
      run.cheats = { ...cheatState };
      run.devDeterministic = !!opts.deterministic;
      lastStart = { ...opts, cell, seed };
      goToGame(game, run);
      return { cell, seed, floor: run.floor, sepsis: run.sepsis, boss: run.forceBoss || null };
    },
    // Vuelve a empezar el piso actual tal como empezó (misma semilla y estado).
    restartFloor() {
      const snap = DevHooks.snapshot;
      if (!snap) return false;
      const run = JSON.parse(JSON.stringify(snap));
      run.cheats = { ...cheatState };
      Telemetry.cheat('restart_floor');
      goToGame(game, run);
      return true;
    },
    // Repite el combate de la sala actual (o de la sala activa).
    repeatCombat() {
      const s = gameScene(game);
      if (!s) return false;
      const r = s.activeRoom || s.currentRoom;
      if (!r || r.type !== 'combat') return false;
      Telemetry.cheat('repeat_combat');
      if (r.active) {
        for (const e of s.enemies.getChildren().slice()) if (e.active && !e.dying && e.room === r) e.die(true);
        r.waveIndex = 0;
        r.pending = 0;
        r.betweenWaves = false;
        s.spawnWave(r);
      } else {
        r.cleared = false;
        s.startCombat(r);
      }
      return true;
    },
    // Genera enemigos alrededor de la célula, en la sala donde está.
    spawn(id, n = 1) {
      const s = gameScene(game);
      if (!s || !ENEMIES[id] || id === 'infected') return 0;
      const room = s.activeRoom || s.currentRoom;
      const p = s.player;
      Telemetry.cheat('spawn');
      for (let i = 0; i < n; i++) {
        const a = (i / Math.max(1, n)) * Math.PI * 2 + Math.random() * 0.5;
        const d = 48 + Math.random() * 24;
        const pt = s.clampToRoom(room, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
        s.spawnEnemy(id, pt.x, pt.y, room);
      }
      return n;
    },
    setCheat(key, value) {
      if (!(key in cheatState)) return;
      cheatState[key] = value;
      const s = gameScene(game);
      if (s) {
        s.cheats[key] = value;
        if (key === 'speed') s.applySpeed();
      }
      if (value && value !== 1) Telemetry.cheat(key === 'speed' || key === 'move' ? `${key}${value}` : key);
    },
    get cheats() {
      return { ...cheatState };
    },
    heal: () => gameScene(game)?.debugHeal(),
    killRoom: () => gameScene(game)?.debugKillRoom(),
    goBoss: () => gameScene(game)?.debugGoBoss(),
    nextFloor: () => gameScene(game)?.debugNextFloor(),
    addUpgrade(id) {
      const s = gameScene(game);
      if (!s || !UPGRADES[id]) return false;
      s.player.addUpgrade(id);
      Telemetry.cheat('add_upgrade');
      return true;
    },
    // Estado resumido (para el panel y las pruebas).
    status() {
      const s = gameScene(game);
      const active = game.scene.getScenes(true).map((x) => x.scene.key);
      if (!s) return { scenes: active };
      const p = s.player;
      const room = s.activeRoom || s.currentRoom;
      return {
        scenes: active,
        floor: s.floorIndex,
        floorLabel: s.floorIndex < 0 ? 'médula' : floorLabel(s.floorIndex),
        zone: s.floorIndex < 0 ? 'marrow' : ZONES[zoneOf(s.floorIndex)].id,
        room: room ? { id: room.id, type: room.type, active: !!room.active, cleared: !!room.cleared } : null,
        enemies: s.enemies.getChildren().filter((e) => e.active && !e.dying).length,
        boss: s.boss ? { id: s.boss.id, hp: Math.round(s.boss.hp) } : null,
        player: { cell: s.run.cellId, x: Math.round(p.x), y: Math.round(p.y), hp: p.hp, armor: p.armor, atp: Math.round(p.atp), dead: !!p.dead },
        seed: s.run.seed,
        sepsis: s.run.sepsis || 0,
        upgrades: s.run.upgrades.slice(),
        cheats: { ...s.cheats },
        deterministic: isRandomSeeded(),
        fps: Math.round(game.loop.actualFps),
        navIncidents: NavLog.items.length,
      };
    },
    // Perfil de pruebas
    profile: {
      setCitos: (n) => devPatch((d) => (d.citos = Math.max(0, n | 0))),
      setMeta: (id, lv) => devPatch((d) => {
        const it = MARROW_ITEMS.find((m) => m.id === id);
        if (!it) return;
        d.meta = d.meta || {};
        d.meta[id] = Math.max(0, Math.min(it.cost.length, lv | 0));
      }),
      // tier 0 = sin memoria; 1..3 = nivel de memoria. id = especie o 'all'
      setMemory: (id, tier) => devPatch((d) => {
        const ids = id === 'all' ? CODEX_PATHOGENS : [id];
        for (const k of ids) d.kills[k] = tier > 0 ? MEMORY_TIERS[Math.min(tier, MEMORY_TIERS.length) - 1].kills : 0;
      }),
      discoverAll: () => devPatch((d) => {
        for (const k of CODEX_PATHOGENS) d.codex[k] = true;
        for (const k of UPGRADE_IDS) d.codex[`up_${k}`] = true;
      }),
      setSepsisMax: (n) => devPatch((d) => (d.sepsisMax = Math.max(0, Math.min(10, n | 0)))),
      reset: () => devResetProfile(),
      exportCode,
      importCode,
      get data() {
        return { citos: Save.citos, meta: MARROW_ITEMS.map((m) => [m.id, Save.metaLevel(m.id)]), stats: Save.stats, sepsisMax: Save.sepsisMax };
      },
    },
  };
  return api;
}

// ---------- panel HTML ----------
const CSS = `
#inmune-dev-btn{position:fixed;left:50%;bottom:4px;transform:translateX(-50%);z-index:61;font:11px "Press Start 2P",monospace;padding:6px 10px;background:#12060ccc;color:#7de0a6;border:2px solid #7de0a6;cursor:pointer}
#inmune-dev{position:fixed;top:0;right:0;bottom:0;width:min(380px,100vw);z-index:60;overflow:auto;background:#12060cf0;color:#f4e9ee;border-left:3px solid #8a2a45;font:18px/1.15 VT323,monospace;padding:8px 10px 40px;box-sizing:border-box}
#inmune-dev h3{font:11px/1.6 "Press Start 2P",monospace;color:#ffd166;margin:12px 0 6px;border-bottom:1px solid #8a2a45}
#inmune-dev label{display:flex;align-items:center;gap:6px;margin:3px 0;flex-wrap:wrap}
#inmune-dev select,#inmune-dev input[type=number],#inmune-dev input[type=text]{font:16px VT323,monospace;background:#2a0f1c;color:#f4e9ee;border:1px solid #8a2a45;padding:2px 4px;max-width:100%}
#inmune-dev input[type=number]{width:70px}
#inmune-dev button{font:15px VT323,monospace;background:#3a1526;color:#f4e9ee;border:1px solid #b5476a;padding:4px 8px;margin:2px 2px 2px 0;cursor:pointer;min-height:28px}
#inmune-dev button.main{background:#ffd166;color:#12060c;border-color:#ffd166}
#inmune-dev .row{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
#inmune-dev .st{white-space:pre-wrap;color:#cdb8c2;font-size:16px;background:#2a0f1c;padding:4px 6px}
#inmune-dev .warn{color:#ff6b8a}
`;

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  for (const k of kids) if (k) e.append(k);
  return e;
}
const opt = (value, label, selected) => {
  const o = el('option', { value, text: label });
  if (selected) o.selected = true;
  return o;
};

function buildPanel(game, api) {
  const host = () => document.fullscreenElement || document.body;
  const style = el('style', { text: CSS });
  document.head.appendChild(style);

  const panel = el('div', { id: 'inmune-dev', role: 'dialog', 'aria-label': 'Panel de desarrollador' });
  panel.hidden = true;
  const btn = el('button', { id: 'inmune-dev-btn', type: 'button', text: DEV.on ? 'DEV' : 'TELEMETRÍA', title: 'Panel de desarrollador (F2)' });
  const toggle = (show = panel.hidden) => {
    panel.hidden = !show;
    if (show) refresh();
  };
  btn.addEventListener('click', () => toggle());

  // el teclado del juego se apaga mientras se escribe en el panel
  panel.addEventListener('focusin', () => {
    if (game.input.keyboard) game.input.keyboard.enabled = false;
  });
  panel.addEventListener('focusout', () => {
    if (game.input.keyboard) game.input.keyboard.enabled = true;
  });

  const status = el('div', { class: 'st', 'data-k': 'status' });

  // ----- Partida nueva -----
  const selCell = el('select', { 'data-k': 'cell' }, ...CELL_ORDER.filter((id) => CELLS[id].playable).map((id) => opt(id, es(CELLS[id].name))));
  const selFloor = el('select', { 'data-k': 'floor' }, opt(-1, 'Médula ósea'), ...Array.from({ length: TOTAL_FLOORS }, (_, i) => opt(i, `${floorLabel(i)} · ${es(ZONES[zoneOf(i)].name).split(' · ')[0]}${isBossFloor(i) ? ' (jefe)' : ''}`, i === 0)));
  const selBoss = el('select', { 'data-k': 'boss' }, opt('', 'Jefe: según semilla'), ...BOSS_IDS.map((id) => opt(id, es(ENEMIES[id].name))));
  const inSepsis = el('input', { type: 'number', min: 0, max: 10, value: 0, 'data-k': 'sepsis' });
  const inSeed = el('input', { type: 'text', placeholder: 'aleatoria', value: DEV.seed ?? '', 'data-k': 'seed', inputmode: 'numeric' });
  const chkDet = el('input', { type: 'checkbox', 'data-k': 'deterministic' });
  chkDet.checked = DEV.seed != null;
  // al elegir un jefe se salta a su piso si hace falta
  selBoss.addEventListener('change', () => {
    const id = selBoss.value;
    if (!id) return;
    const z = ZONES.findIndex((zz) => zz.bosses.includes(id));
    const bossFloor = z * 3 + 2;
    if (Number(selFloor.value) !== bossFloor) selFloor.value = String(bossFloor);
  });
  const start = () => {
    const r = api.startRun({ cell: selCell.value, floor: Number(selFloor.value), boss: selBoss.value || null, sepsis: Number(inSepsis.value), seed: inSeed.value.trim(), deterministic: chkDet.checked });
    inSeed.value = String(r.seed);
    toggle(false);
  };

  // ----- En partida -----
  const cheat = (key, label) => {
    const c = el('input', { type: 'checkbox', 'data-k': `cheat-${key}` });
    c.addEventListener('change', () => api.setCheat(key, c.checked));
    return el('label', {}, c, label);
  };
  const selSpeed = el('select', { 'data-k': 'speed' }, ...[1, 2, 4].map((v) => opt(v, `x${v}`)));
  selSpeed.addEventListener('change', () => api.setCheat('speed', Number(selSpeed.value)));
  const selSpawn = el('select', { 'data-k': 'spawn-id' }, ...SPAWNABLE.map((id) => opt(id, `${es(ENEMIES[id].name)}${ENEMIES[id].boss ? ' (jefe)' : ''}`)));
  const inSpawnN = el('input', { type: 'number', min: 1, max: 30, value: 3, 'data-k': 'spawn-n' });
  const selUp = el('select', { 'data-k': 'upgrade' }, ...UPGRADE_IDS.map((id) => opt(id, es(UPGRADES[id].name))));

  // ----- Visualización -----
  const view = (key, label) => {
    const c = el('input', { type: 'checkbox', 'data-k': `view-${key}` });
    c.checked = DevView[key];
    c.addEventListener('change', () => (DevView[key] = c.checked));
    return el('label', {}, c, label);
  };

  // ----- Perfil de pruebas -----
  const inCitos = el('input', { type: 'number', min: 0, value: Save.citos, 'data-k': 'citos' });
  const metaRows = MARROW_ITEMS.map((m) => {
    const s = el('select', { 'data-k': `meta-${m.id}` }, ...Array.from({ length: m.cost.length + 1 }, (_, i) => opt(i, `${i}/${m.cost.length}`, i === Save.metaLevel(m.id))));
    s.addEventListener('change', () => api.profile.setMeta(m.id, Number(s.value)));
    return el('label', {}, es(m.name), s);
  });
  const selMemId = el('select', { 'data-k': 'mem-id' }, opt('all', 'Todas las especies'), ...CODEX_PATHOGENS.map((id) => opt(id, es(ENEMIES[id].name))));
  const selMemTier = el('select', { 'data-k': 'mem-tier' }, ...[0, 1, 2, 3].map((v) => opt(v, v ? `Nivel ${v}` : 'Sin memoria')));

  // ----- Telemetría -----
  const chkTel = el('input', { type: 'checkbox', 'data-k': 'telemetry' });
  chkTel.checked = Telemetry.enabled;
  chkTel.addEventListener('change', () => {
    Telemetry.setEnabled(chkTel.checked);
    refresh();
  });
  const telInfo = el('div', { class: 'st', 'data-k': 'telemetry-info' });

  const B = (text, fn, cls) => el('button', { type: 'button', text, class: cls || '', on: { click: () => { fn(); refresh(); } } });

  const sections = [];
  if (DEV.on) {
    sections.push(
      el('h3', { text: `Modo desarrollador · ${VERSION}` }),
      el('div', { class: 'st warn', text: 'Perfil de pruebas separado: nada de aquí toca tu progreso real.' }),
      status,
      el('h3', { text: 'Partida de prueba' }),
      el('label', {}, 'Célula', selCell),
      el('label', {}, 'Piso', selFloor),
      el('label', {}, selBoss),
      el('label', {}, 'Sepsis (0-10)', inSepsis),
      el('label', {}, 'Semilla', inSeed),
      el('label', {}, chkDet, 'RNG determinista (mejoras, botín e IA con la semilla)'),
      el('div', { class: 'row' }, B('Empezar', start, 'main'), B('Reiniciar piso', () => api.restartFloor()), B('Repetir combate', () => api.repeatCombat())),
      el('h3', { text: 'Combate' }),
      el('div', { class: 'row' }, cheat('god', 'Invulnerable'), cheat('dmg', 'Daño x10'), cheat('atp', 'ATP infinito')),
      el('label', {}, 'Velocidad de simulación', selSpeed),
      el('div', { class: 'row' }, B('Curar', () => api.heal()), B('Eliminar sala', () => api.killRoom()), B('Ir al jefe', () => api.goBoss()), B('Siguiente piso', () => api.nextFloor())),
      el('label', {}, 'Generar', selSpawn, inSpawnN, B('Generar', () => api.spawn(selSpawn.value, Number(inSpawnN.value) || 1))),
      el('label', {}, 'Mejora', selUp, B('Añadir', () => api.addUpgrade(selUp.value))),
      el('h3', { text: 'Visualización' }),
      el('div', { class: 'row' }, view('hitboxes', 'Hitboxes y colisiones'), view('nav', 'Destinos y velocidad de la IA'), view('incidents', 'Marcar atascados')),
      el('h3', { text: 'Perfil de pruebas' }),
      el('label', {}, 'Citocinas', inCitos, B('Fijar', () => api.profile.setCitos(Number(inCitos.value)))),
      ...metaRows,
      el('label', {}, 'Memoria', selMemId, selMemTier, B('Aplicar', () => api.profile.setMemory(selMemId.value, Number(selMemTier.value)))),
      el('div', { class: 'row' }, B('Descubrir enciclopedia', () => api.profile.discoverAll()), B('Reiniciar perfil de pruebas', () => {
        api.profile.reset();
        inCitos.value = 0;
      })),
    );
  }
  sections.push(
    el('h3', { text: 'Telemetría local' }),
    el('label', {}, chkTel, 'Registrar partidas en este navegador (no se envía nada)'),
    telInfo,
    el('div', { class: 'row' }, B('Exportar JSON', () => Telemetry.download('json')), B('Exportar CSV', () => Telemetry.download('csv')), B('Borrar datos', () => Telemetry.clear())),
    el('div', { class: 'row' }, B('Cerrar', () => toggle(false), 'main')),
  );
  panel.append(...sections);

  function refresh() {
    if (panel.hidden) return;
    const st = api.status();
    const nav = NavLog.items.slice(-3).map((n) => `  ${n.type} ${n.species} @${n.tx},${n.ty} (${n.floorLabel})`).join('\n');
    status.textContent = st.floor === undefined
      ? `Escenas: ${st.scenes.join(', ')}`
      : `Piso ${st.floorLabel} · sala ${st.room?.type ?? '-'}${st.room?.active ? ' (combate)' : ''} · enemigos ${st.enemies}${st.boss ? ` · jefe ${st.boss.id} ${st.boss.hp}` : ''}\n` +
        `${st.player.cell} hp ${st.player.hp} mem ${st.player.armor} ATP ${st.player.atp} · Sepsis ${st.sepsis}\n` +
        `semilla ${st.seed}${st.deterministic ? ' (RNG fijo)' : ''} · ${st.fps} fps · incidentes ${st.navIncidents}${nav ? `\n${nav}` : ''}`;
    for (const k of Object.keys(cheatState)) {
      const c = panel.querySelector(`[data-k="cheat-${k}"]`);
      if (c) c.checked = !!cheatState[k];
    }
    selSpeed.value = String(cheatState.speed);
    chkTel.checked = Telemetry.enabled;
    const cur = Telemetry.current;
    telInfo.textContent = Telemetry.enabled
      ? `${Telemetry.runs.length} partidas guardadas${cur ? ` · en curso: ${cur.id} (${cur.floors.length} pisos, daño recibido ${cur.damageTaken.total})` : ''}`
      : 'Apagada.';
  }
  setInterval(refresh, 500);

  const mount = () => {
    const h = host();
    h.appendChild(btn);
    h.appendChild(panel);
  };
  mount();
  document.addEventListener('fullscreenchange', mount);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F2') {
      e.preventDefault();
      toggle();
    }
  });
  return { toggle, refresh };
}

export function installDevTools(game) {
  const api = makeApi(game);
  // la telemetría y la consulta de estado siempre están disponibles para quien
  // abra la consola; el resto de la API solo en ?debug=1
  window.__inmune = DEV.on ? api : { version: VERSION, dev: DEV, saveKey: SAVE_KEY, telemetry: Telemetry, navLog: NavLog, status: api.status };
  if (DEV.on || Telemetry.enabled) {
    const start = () => {
      api.panel = buildPanel(game, api);
    };
    if (document.body) start();
    else window.addEventListener('DOMContentLoaded', start);
  }
}

export { lastStart };
