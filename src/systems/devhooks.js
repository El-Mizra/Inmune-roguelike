// Herramientas que se enganchan a cada piso de la partida (GameScene.create llama a
// DevHooks.attach). Solo hacen algo con ?debug=1 o con la telemetría activada:
//   - detector de incidentes de navegación (enemigos atascados, dentro de un muro o
//     fuera de su sala), que alimenta la telemetría;
//   - con ?debug=1, capas de dibujo: hitboxes y colisiones, destinos y velocidad de
//     los enemigos, y marcas de los incidentes.
// No cambian la lógica del juego: solo leen el estado.

import Phaser from 'phaser';
import { DEV, seedRandom } from './devmode.js';
import { Telemetry } from './telemetry.js';
import { floorLabel } from '../data/zones.js';

const TILE = 16;
const SAMPLE_MS = 250; // cada cuánto se mira a los enemigos (tiempo de juego)
const WINDOW = 12; // muestras por ventana (3 s)
const STUCK_MIN_SPEED = 12; // px/s de velocidad pedida para considerar que "quiere" moverse
const STUCK_MAX_MOVE = 3; // px recorridos como máximo en la ventana para contar como atascado

export const DevView = {
  hitboxes: false,
  nav: false,
  incidents: true,
};

// Lista de incidentes recientes (para el panel y las pruebas automáticas).
export const NavLog = {
  items: [],
  push(it) {
    this.items.push(it);
    if (this.items.length > 300) this.items.shift();
  },
  clear() {
    this.items.length = 0;
  },
};

let activeScene = null;

export const DevHooks = {
  get scene() {
    return activeScene;
  },

  // copia del estado de la partida al empezar el piso (para "reiniciar piso")
  snapshot: null,

  attach(scene) {
    if (!DEV.on && !Telemetry.enabled) return;
    activeScene = scene;
    if (DEV.on) {
      if (!scene.isHub) DevHooks.snapshot = JSON.parse(JSON.stringify(scene.run));
      // RNG determinista: cada piso arranca el generador con semilla + piso
      if (scene.run.devDeterministic) seedRandom((scene.run.seed + (scene.run.floor + 2) * 7919) >>> 0);
    }
    const state = { acc: 0, marks: [] };
    const g = DEV.on ? scene.add.graphics().setDepth(9000) : null;
    let tileDebug = null;

    const onUpdate = (_t, delta) => {
      if (scene.isHub) return;
      const dt = Math.min(delta, 50) * (scene.cheats?.speed || 1);
      state.acc += dt;
      if (state.acc >= SAMPLE_MS) {
        state.acc = 0;
        watchNavigation(scene, state);
      }
      if (!g) return;
      // hitboxes de Arcade Physics y caras sólidas del mapa
      const world = scene.physics.world;
      if (DevView.hitboxes) {
        if (!world.debugGraphic) world.createDebugGraphic();
        world.drawDebug = true;
        world.debugGraphic.setDepth(8999).setVisible(true);
        if (!tileDebug) {
          tileDebug = scene.add.graphics().setDepth(8998).setAlpha(0.6);
          scene.layer.renderDebug(tileDebug, { tileColor: null, collidingTileColor: null, faceColor: new Phaser.Display.Color(255, 140, 0, 255) });
        }
        tileDebug.setVisible(true);
      } else if (world.debugGraphic) {
        world.drawDebug = false;
        world.debugGraphic.clear().setVisible(false);
        tileDebug?.setVisible(false);
      }
      drawOverlay(scene, g, state);
    };
    scene.events.on('postupdate', onUpdate);
    scene.events.once('shutdown', () => {
      scene.events.off('postupdate', onUpdate);
      if (activeScene === scene) activeScene = null;
    });
  },
};

function report(scene, e, type, detail = '') {
  const tx = Math.floor(e.x / TILE);
  const ty = Math.floor(e.y / TILE);
  const it = {
    type,
    species: e.id,
    floor: scene.floorIndex,
    floorLabel: floorLabel(scene.floorIndex),
    room: e.room?.id ?? null,
    roomType: e.room?.type ?? null,
    tx,
    ty,
    x: Math.round(e.x),
    y: Math.round(e.y),
    atMs: Math.round(scene.run?.elapsed || 0),
    detail,
  };
  NavLog.push(it);
  Telemetry.nav(it);
}

function watchNavigation(scene, state) {
  const f = scene.floor;
  for (const e of scene.enemies.getChildren()) {
    if (!e.active || e.dying || !e.body || !e.body.enable || e.practice || e.dummy) continue;
    const w = (e._navWatch = e._navWatch || { s: [], stuck: false, wallMs: 0, outMs: 0, wall: false, out: false });
    const v = Math.hypot(e.body.velocity.x, e.body.velocity.y);
    w.s.push({ x: e.x, y: e.y, v });
    if (w.s.length > WINDOW) w.s.shift();
    // atascado: pide moverse (velocidad) pero casi no avanza en 3 s
    // (si ya está encima de la célula ha llegado a su destino: no cuenta como atasco)
    const touching = scene.player && Math.hypot(scene.player.x - e.x, scene.player.y - e.y) < 18;
    if (w.s.length === WINDOW && !e.attached && !e.hiddenUntil && !touching) {
      const first = w.s[0];
      let maxD = 0;
      let vSum = 0;
      for (const p of w.s) {
        maxD = Math.max(maxD, Math.hypot(p.x - first.x, p.y - first.y));
        vSum += p.v;
      }
      const vAvg = vSum / w.s.length;
      if (!w.stuck && vAvg > STUCK_MIN_SPEED && maxD < STUCK_MAX_MOVE) {
        w.stuck = true;
        const b = e.body.blocked;
        report(scene, e, 'stuck', `v=${Math.round(vAvg)} blocked=${['up', 'down', 'left', 'right'].filter((k) => b[k]).join('+') || 'none'}`);
      } else if (w.stuck && maxD > 8) w.stuck = false;
    }
    // dentro de un muro: el centro del enemigo está sobre una baldosa que no es suelo
    const inWall = !f.isFloor(Math.floor(e.x / TILE), Math.floor(e.y / TILE));
    w.wallMs = inWall ? w.wallMs + SAMPLE_MS : 0;
    if (w.wallMs >= 750 && !w.wall) {
      w.wall = true;
      report(scene, e, 'in_wall');
    } else if (!inWall) w.wall = false;
    // fuera de su sala (con la sala en combate)
    const r = e.room;
    if (r && r.active && !e.def?.boss) {
      const tx = Math.floor(e.x / TILE);
      const ty = Math.floor(e.y / TILE);
      const outside = tx < r.x || tx > r.x + r.w - 1 || ty < r.y || ty > r.y + r.h - 1;
      w.outMs = outside ? w.outMs + SAMPLE_MS : 0;
      if (w.outMs >= 1000 && !w.out) {
        w.out = true;
        report(scene, e, 'out_of_room');
      } else if (!outside) w.out = false;
    }
  }
}

function drawOverlay(scene, g, state) {
  g.clear();
  const showNav = DevView.nav;
  const showInc = DevView.incidents;
  if (!showNav && !showInc) return;
  const p = scene.player;
  for (const e of scene.enemies.getChildren()) {
    if (!e.active || e.dying || !e.body) continue;
    if (showNav) {
      // velocidad (cian) y destino pedido por la IA (amarillo)
      const vx = e.body.velocity.x;
      const vy = e.body.velocity.y;
      g.lineStyle(1, 0x5ee0ff, 0.9);
      g.lineBetween(e.x, e.y, e.x + vx * 0.25, e.y + vy * 0.25);
      if (e.navX != null) {
        g.lineStyle(1, 0xffd166, 0.6);
        g.lineBetween(e.x, e.y, e.navX, e.navY);
        g.fillStyle(0xffd166, 0.9);
        g.fillRect(e.navX - 1, e.navY - 1, 3, 3);
      }
      // objetivo general: la célula del jugador (gris tenue)
      if (p && !p.dead) {
        g.lineStyle(1, 0xffffff, 0.08);
        g.lineBetween(e.x, e.y, p.x, p.y);
      }
    }
    const w = e._navWatch;
    if (showInc && w && (w.stuck || w.wall || w.out)) {
      g.lineStyle(2, w.wall ? 0xff00ff : w.out ? 0xff8a00 : 0xff3b3b, 1);
      g.strokeCircle(e.x, e.y, Math.max(8, (e.body.width || 10) / 2 + 4));
    }
  }
  // sala activa
  if (showNav && scene.activeRoom) {
    const r = scene.activeRoom;
    g.lineStyle(1, 0x7de0a6, 0.5);
    g.strokeRect(r.x * TILE, r.y * TILE, r.w * TILE, r.h * TILE);
  }
}
