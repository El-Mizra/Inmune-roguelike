import Phaser from 'phaser';
import { generateFloor, generateHub, TILE } from '../systems/dungeon.js';
import { autotile, drawFloorStains, drawNodeCapsule, VIS_SOLID_MAX, TILESETS, CAPSULE_TINT } from '../gfx/tiles.js';
import { DOOR_FRAME } from '../gfx/sprites.js';
import { BIG_DECOR } from '../gfx/decor.js';
import { makeHazardTexture } from '../gfx/fx.js';
import { makeNetTexture, ringBurst, makeSwipeTexture, makePixelRing } from '../gfx/skillfx.js';
import { HELPERS, MAX_HELPERS, HELPER_MAX_LV } from '../data/shop.js';
import { Player, buildStats } from '../entities/Player.js';
import { CELLS, CELL_ORDER, isUnlocked } from '../data/cells.js';
import { Enemy } from '../entities/Enemy.js';
import { MRSABoss, MelanomaBoss, GiardiaBoss, CDiffBoss, RabiesBoss, GlioblastomaBoss } from '../entities/Bosses.js';
import { ZONES, zoneOf, floorLabel, TOTAL_FLOORS, isBossFloor, bossFor, BOSS_IDS } from '../data/zones.js';
import { ENEMIES, FLOOR_POOLS, CODEX_PATHOGENS } from '../data/enemies.js';
import { UPGRADES, UPGRADE_IDS, RARITY_WEIGHT, SYNERGIES, upgradeFits, synergyCompletedBy } from '../data/upgrades.js';
import { Controls } from '../systems/controls.js';
import { Save, memoryTier } from '../systems/storage.js';
import { t, lang, N, L } from '../systems/i18n.js';
import { Sfx, Music } from '../systems/sfx.js';
import { sepsisMods, sepsisReward, SEPSIS, SEPSIS_MAX } from '../data/sepsis.js';
import { DEV } from '../systems/devmode.js';
import { Telemetry } from '../systems/telemetry.js';
import { DevHooks } from '../systems/devhooks.js';

// Mira del ratón en pixel art (cruz blanca con contorno oscuro, 13×13 a ×2)
let CURSOR = null;
function crosshairCursor() {
  if (CURSOR) return CURSOR;
  const s = 2;
  const n = 13;
  const c = document.createElement('canvas');
  c.width = c.height = n * s;
  const g = c.getContext('2d');
  const parts = [[6, 6, 1, 1], [6, 1, 1, 3], [6, 9, 1, 3], [1, 6, 3, 1], [9, 6, 3, 1]];
  g.fillStyle = '#12060c';
  for (const [x, y, w, h] of parts) g.fillRect((x - 1) * s, (y - 1) * s, (w + 2) * s, (h + 2) * s);
  g.fillStyle = '#ffffff';
  for (const [x, y, w, h] of parts) g.fillRect(x * s, y * s, w * s, h * s);
  CURSOR = `url(${c.toDataURL()}) ${6 * s + 1} ${6 * s + 1}, crosshair`;
  return CURSOR;
}

const BURST_COLORS = {
  saureus: 0xefc24a,
  spyogenes: 0x8c5fd0,
  paeruginosa: 0x4fc0ad,
  calbicans: 0xecdcb6,
  hsv1: 0xd0567c,
  infected: 0xc56b9c,
  biofilm: 0xa9b84e,
  tumornode: 0x77421f,
  mrsa: 0xefc24a,
  melanoma: 0x3a2016,
  salmonella: 0xe57a90,
  ecoli: 0xe59a6a,
  rotavirus: 0x5ab0a0,
  giardia: 0xa8cad8,
  giardiaboss: 0xa8cad8,
  cdiff: 0x8a6ac0,
  meningo: 0xe57a90,
  crypto: 0xecdcb6,
  toxo: 0x7ac8d8,
  naegleria: 0x9ac88a,
  rabiesv: 0xc89ab8,
  gliocell: 0xb48ad0,
  rabies: 0xc89ab8,
  glioblastoma: 0xb48ad0,
};

// microbios lo bastante pequeños para ser fagocitados
const ENGULFABLE = new Set(['saureus', 'spyogenes', 'paeruginosa', 'calbicans', 'hsv1']);

// Pasos del tutorial guiado. En la médula ósea: moverse → la médula y sus tiendas → portal.
// En el primer piso: atacar → habilidad → indicadores → salir de la sala.
// Los pasos `info` avanzan al tocar el cuadro (o con Enter); los demás, al hacer la acción.
const TUT_STEPS = [
  { id: 'move', device: true },
  { id: 'marrow', info: true },
  { id: 'portal' },
  { id: 'attack', device: true },
  { id: 'skill', device: true },
  { id: 'dodge', device: true },
  { id: 'hud', info: true },
  { id: 'rooms' },
];
const TUT_FLOOR_START = TUT_STEPS.findIndex((st) => st.id === 'attack');

export function newRun(cellId, tutorial = false) {
  const run = {
    cellId,
    floor: -1, // -1 = médula ósea (sala de inicio con tienda)
    upgrades: [],
    hp: null,
    atp: null,
    kills: {},
    elapsed: 0,
    // ?debug=1&seed=N fija la semilla de las partidas de prueba
    seed: DEV.on && DEV.seed != null ? DEV.seed : (Date.now() ^ (Math.random() * 1e9)) >>> 0,
    proteins: 15 * Save.metaLevel('startProt'),
    helpers: [],
    // tutorial guiado + consejos durante la partida (se elige al escoger célula)
    tutorial,
    tips: {},
    // dificultad Sepsis elegida en la médula ósea (0 = normal)
    sepsis: Math.min(Save.settings.sepsis || 0, Save.sepsisMax),
    // versión de la estructura de la partida (3 pisos por zona desde la v0.6)
    v: 2,
  };
  // mejora permanente "Célula preactivada": empieza con una molécula al azar
  if (Save.metaLevel('startUp')) {
    const type = CELLS[cellId].weapon.type;
    // solo mejoras comunes y que sirvan para esta célula
    const pool = UPGRADE_IDS.filter((id) => upgradeFits(id, cellId, type) && !UPGRADES[id].rarity);
    run.upgrades.push(pool[Math.floor(Math.random() * pool.length)]);
  }
  return run;
}

// partículas ambientales por zona: proteínas y citocinas (piel), moco y
// microbiota (intestino), chispas de los axones (cerebro), grasa y plaquetas (médula)
// color de la estela de cada proyectil propio
const TRAIL_TINT = { granule: 0xff9ad0, granzyme: 0x8ee0b0, perforin: 0xe070c0, antibody: 0xffe46b, mbp: 0xff8a4a };

const AMBIENT_TINT = {
  skin: [0xf4d8e0, 0xc7787f, 0xffd166],
  gut: [0xd8c8b0, 0xc98a6a, 0xa8c890],
  brain: [0x9fe8ff, 0xc0b8d8, 0xe4e0f0],
  marrow: [0xf0e6cc, 0xd8606e, 0xd8bc6a],
};

export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init(data) {
    this.run = data.run;
  }

  create() {
    this.gt = 0;
    this.freezeUntil = 0;
    if (this.physics.world.isPaused) this.physics.world.resume();
    this.lang = lang();
    this.floorIndex = this.run.floor;
    this.zone = zoneOf(this.floorIndex);
    this.zoneDef = ZONES[this.zone];
    this.bossFloor = isBossFloor(this.floorIndex);
    this.hazards = [];
    // la vida de los enemigos crece por piso, más despacio a partir de la zona 3
    // (las mejoras acumuladas ya compensan; si no, los pisos 3-x se vuelven lentos)
    const fl = Math.max(0, this.floorIndex);
    // dificultad Sepsis (0 = normal): reglas acumuladas de src/data/sepsis.js
    this.sepsis = sepsisMods(this.run.sepsis || 0);
    this.hpMult = (1 + Math.min(fl, 5) * 0.2 + Math.max(0, fl - 5) * 0.1) * this.sepsis.hp;
    this.isHub = this.floorIndex < 0;
    // partidas guardadas antes de existir la tienda
    this.run.proteins = this.run.proteins || 0;
    this.run.helpers = this.run.helpers || [];
    this.floor = this.isHub ? generateHub() : generateFloor(this.run.seed + this.floorIndex * 7919, this.floorIndex);
    this.currentRoom = this.floor.start;
    this.activeRoom = null;
    this.boss = null;
    this.ending = false;
    this.hostCells = [];
    this.nets = [];
    this.mouseFire = false;
    this.queueSkill = false;
    this.lastMove = new Phaser.Math.Vector2(1, 0);
    Controls.reset();
    // los valores por defecto se mezclan por si la partida guardada viene de una versión anterior
    this.cheats = this.run.cheats = Object.assign({ god: false, dmg: false, atp: false, speed: 1, move: 1 }, this.run.cheats || {});

    // --- mapa ---
    // el mapa visual sale del lógico con autotile (muros de dos alturas, bordes)
    this.tileStyle = this.isHub ? 'marrow' : this.zoneDef.id;
    const vis = autotile(this.floor.tiles);
    const map = this.make.tilemap({ data: vis, tileWidth: TILE, tileHeight: TILE });
    const ts = map.addTilesetImage('tiles', `tiles_${this.tileStyle}`, TILE, TILE, 1, 2);
    this.layer = map.createLayer(0, ts, 0, 0);
    this.layer.setCollisionBetween(0, VIS_SOLID_MAX);
    if (!this.isHub) this.decorateNodeCapsules(vis);
    // manchas grandes de tejido sobre el suelo (y el tejido azulado de los ganglios)
    const stains = drawFloorStains(this, 'floor_stains', this.floor, this.tileStyle, this.run.seed + this.floorIndex * 31, this.floor.rooms.filter((r) => r.type === 'shop'));
    this.add.image(stains.x, stains.y, stains.key).setOrigin(0).setDepth(0.2);
    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    // Con paso variable, Arcade ignora timeScale (lo usa el truco de velocidad):
    // se aplica aquí. El paso se limita para que nada atraviese muros tras un tirón.
    const world = this.physics.world;
    const worldUpdate = world.update;
    world.update = function (time, delta) {
      worldUpdate.call(this, time, Math.min(50, delta) / (this.timeScale || 1));
    };

    // --- grupos ---
    this.enemies = this.physics.add.group();
    this.playerBullets = this.physics.add.group({ classType: Phaser.Physics.Arcade.Image, defaultKey: 'granule', maxSize: 140 });
    this.enemyBullets = this.physics.add.group({ classType: Phaser.Physics.Arcade.Image, defaultKey: 'toxin', maxSize: 320 });
    this.doors = this.physics.add.staticGroup();
    this.pickups = this.physics.add.group();

    // --- jugador ---
    const s = this.floor.start;
    this.player = new Player(this, (s.cx + 0.5) * TILE, (s.cy + 0.5) * TILE, this.run);
    s.visited = true;
    s.cleared = true;
    // guardado al empezar el piso: si se sale, se retoma desde aquí
    // al empezar una partida nueva (médula ósea) se descarta la guardada anterior
    if (this.isHub) Save.clearRun();
    else Save.saveRun(this.run);
    // telemetría local (no hace nada si está apagada) y herramientas de ?debug=1
    Telemetry.floorStart(this.run);
    DevHooks.attach(this);
    // tutorial guiado: empieza en la médula ósea y sigue en el primer piso (se puede saltar)
    this.run.tips = this.run.tips || {};
    const guided = this.run.tutorial && !this.run.tutGuided && (this.isHub || this.floorIndex === 0);
    this.tut = guided ? { step: -1, first: this.isHub ? 0 : TUT_FLOOR_START } : null;
    for (const id of s.links) this.floor.rooms[id].known = true;

    // --- colisiones ---
    const killB = (b) => this.killBullet(b);
    this.physics.add.collider(this.player, this.layer);
    // la célula choca con las puertas como con un muro (baldosas sólidas, ver
    // setDoorTiles): con bloques sueltos se atoraba en las uniones y temblaba
    this.physics.add.collider(this.enemies, this.layer);
    this.physics.add.collider(this.enemies, this.doors);
    this.physics.add.collider(this.enemies, this.enemies);
    this.physics.add.collider(this.playerBullets, this.layer, killB);
    this.physics.add.collider(this.playerBullets, this.doors, killB);
    this.physics.add.collider(this.enemyBullets, this.layer, killB);
    this.physics.add.collider(this.enemyBullets, this.doors, killB);
    this.physics.add.overlap(this.playerBullets, this.enemies, this.onBulletHit, null, this);
    this.physics.add.overlap(this.player, this.enemyBullets, (p, b) => {
      if (!b.active) return;
      // al esquivar, los proyectiles atraviesan a la célula; rozar uno devuelve ATP
      if (p.dodging(this.gt)) {
        if (!p.perfectDodge) this.onPerfectDodge();
        return;
      }
      p.hurt(this.gt, b.damage || 1, b.src, `shot:${b.texture?.key || 'bullet'}`);
      this.killBullet(b);
    });
    this.physics.add.overlap(this.player, this.enemies, (p, e) => {
      if (e.active && e.def.contactDamage && !e.dummy) p.hurt(this.gt, e.def.contactDamage, e.id, 'contact');
    });
    this.physics.add.overlap(this.player, this.pickups, (_p, item) => this.collect(item));

    // --- cámara ---
    const cam = this.cameras.main;
    cam.setBackgroundColor(TILESETS[this.tileStyle].void);
    // zoom ENTERO (sin temblor). Por defecto, el mayor en que cabe una sala de
    // combate completa (21×15) con un margen, como en los roguelikes de celular:
    // así los pulgares quedan sobre el vacío de los lados y no tapan la acción.
    // En celular, por defecto se acerca un paso más ("cerca", la sala ya no cabe
    // de alto); Ajustes → Juego → Cámara cambia entre "cerca" y "sala".
    const fitZoom = () => {
      const W = this.scale.width;
      const H = this.scale.height;
      const room = Math.max(1, Math.floor(Math.min(H / (15 * TILE + 8), W / (21 * TILE + 16))));
      cam.setZoom(Save.settings.view === 'close' ? room + 1 : room);
      this.viewMode = Save.settings.view;
    };
    this.fitZoom = fitZoom;
    fitZoom();
    this.scale.on('resize', fitZoom);
    this.events.once('shutdown', () => this.scale.off('resize', fitZoom));
    // Movimiento fluido: con roundPixels, Phaser redondea la cámara a píxeles
    // ENTEROS del mundo (con zoom 4, saltos de 4 px de pantalla, desiguales de un
    // cuadro a otro: el juego parecía "trabarse"). Aquí la cámara sigue a la
    // célula sin redondear y solo se redondean los vértices a píxeles de pantalla,
    // así el pixel art se ve nítido y el desplazamiento es suave.
    cam.setRoundPixels(false);
    const preRender = cam.preRender;
    cam.preRender = function () {
      preRender.call(this);
      const int = Number.isInteger(this.zoomX) && Number.isInteger(this.zoomY);
      this.renderRoundPixels = int;
      if (int) {
        // desplazamiento en píxeles ENTEROS de pantalla: si quedaba a medio
        // píxel (cámara detenida en el borde de una sala alta), el redondeo de
        // los vértices abría una rendija negra entre dos filas de baldosas
        const m = this.matrix;
        this.scrollX = (m.e - Math.round(m.e - this.scrollX * this.zoomX)) / this.zoomX;
        this.scrollY = (m.f - Math.round(m.f - this.scrollY * this.zoomY)) / this.zoomY;
      }
    };
    cam.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    // seguimiento directo (sin suavizado); `updateCamera` encuadra la sala
    cam.startFollow(this.player, false, 1, 1);
    cam.fadeIn(400, 18, 6, 12);
    this.camRoom = undefined;
    this.camT = 1;
    this.events.on('postupdate', this.updateCamera, this);

    this.applySpeed();
    this.lockBossRoom();
    this.aimG = this.add.graphics().setDepth(20);
    this.shadowG = this.add.graphics().setDepth(2);
    // las sombras se dibujan después del paso de física: así no se quedan
    // un cuadro atrás de la célula cuando se mueve rápido
    this.events.on('postupdate', this.drawShadows, this);
    this.events.once('shutdown', () => {
      this.events.off('postupdate', this.drawShadows, this);
      this.events.off('postupdate', this.updateCamera, this);
    });
    this.drawWallShadows();
    this.allies = [];
    this.scatterDecor();
    this.vendors = [];
    this.nextLockHint = 0;
    this.helperObjs = [];
    for (const h of this.run.helpers) this.addHelper(h, true);
    if (this.isHub) this.setupHub();
    this.trail = this.add.particles(0, 0, 'pixel', {
      lifespan: 150,
      speed: 0,
      scale: { start: 1.6, end: 0.4 },
      alpha: { start: 0.55, end: 0 },
      blendMode: Phaser.BlendModes.ADD,
      emitting: false,
    }).setDepth(8.5);
    // partículas ambientales: proteínas y citocinas flotando en el líquido intersticial
    this.ambient = this.add.particles(0, 0, 'pixel', {
      x: { min: 0, max: map.widthInPixels },
      y: { min: 0, max: map.heightInPixels },
      lifespan: 6000,
      speedX: { min: -6, max: 6 },
      speedY: this.tileStyle === 'gut' ? { min: -9, max: -3 } : { min: -4, max: 4 },
      scale: { min: 0.4, max: 0.9 },
      alpha: this.tileStyle === 'brain' ? { values: [0, 0.7, 0, 0.5, 0] } : { values: [0, 0.4, 0.4, 0] },
      tint: AMBIENT_TINT[this.tileStyle] || AMBIENT_TINT.skin,
      blendMode: this.tileStyle === 'brain' ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL,
      frequency: 60,
      quantity: 1,
    }).setDepth(15);
    // en el intestino las motas suben como burbujas de moco; en el cerebro
    // parpadean como chispas de los axones

    // --- entrada (teclado y ratón) ---
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,ESC,J,K,E,P,T,ENTER,SHIFT,L');
    this.input.mouse?.disableContextMenu();
    this.input.on('pointerdown', (p) => {
      if (p.wasTouch) return;
      Sfx.unlock();
      if (p.rightButtonDown()) this.queueSkill = true;
      else this.mouseFire = true;
    });
    this.input.on('pointerup', (p) => {
      if (p.wasTouch) return;
      if (!p.leftButtonDown()) this.mouseFire = false;
    });
    // en PC, el puntero es una mira en pixel art (en los menús vuelve el normal)
    if (!Save.isTouch) {
      const aimCursor = () => this.input.setDefaultCursor(crosshairCursor());
      const plainCursor = () => this.input.setDefaultCursor('default');
      aimCursor();
      this.events.on('pause', plainCursor);
      this.events.on('resume', aimCursor);
      this.events.once('shutdown', () => {
        plainCursor();
        this.events.off('pause', plainCursor);
        this.events.off('resume', aimCursor);
      });
    }

    // pausa automática al perder el foco (útil en móvil)
    const onBlur = () => this.openPause();
    this.game.events.on('blur', onBlur);
    this.events.once('shutdown', () => this.game.events.off('blur', onBlur));

    Music.play(this.isHub ? 'hub' : `explore_${this.zoneDef.id}`);
    if (!this.scene.isActive('UI')) this.scene.launch('UI');
    else this.scene.get('UI').events.emit('floorchanged');
    this.time.delayedCall(250, () => {
      // tras cambiar de célula en una cápsula solo se anuncia la célula nueva
      if (this.isHub && this.swapped) this.events.emit('banner', L(this.player.cell.name), '', 1200);
      else if (this.isHub) this.events.emit('banner', t('marrow'), t('marrowSub'));
      else this.events.emit('banner', `${t('floor')} ${floorLabel(this.floorIndex)}`, L(this.zoneDef.name));
      if (this.tut) this.time.delayedCall(this.swapped ? 1400 : 2400, () => this.setTutStep(this.tut.first));
      else if (this.floorIndex === 0 && !this.run.tutorial) this.events.emit('hint', Save.isTouch ? t('controlsTouch') : t('controlsPc'));
    });
  }

  // ------------------------------------------------------------------
  // En el celular la cámara está más cerca y la sala no cabe: durante el
  // combate se desplaza con suavidad hacia el centro de la sala para que se
  // vea de dónde vienen los enemigos; al limpiarla vuelve a centrarse en la célula.
  // Cámara que encuadra la sala: en cada eje en que la sala cabe en pantalla,
  // la cámara se queda en su centro (se ve toda la sala y los pulgares quedan
  // sobre el vacío); si no cabe (jefe, zoom "Cerca"), sigue a la célula sin
  // asomarse más allá de los muros. En los pasillos la sigue directamente.
  // Se calcula después de la física (postupdate) para que no tiemble, y al
  // cambiar de sala la cámara se desliza en lugar de saltar.
  updateCamera(_time, delta) {
    const cam = this.cameras.main;
    const p = this.player;
    if (!p || !p.body) return;
    // Ajustes → Cámara cambiado desde la pausa: se aplica al volver
    if (this.viewMode !== Save.settings.view) this.fitZoom();
    const r = this.floor.roomAt(Math.floor(p.x / TILE), Math.floor(p.y / TILE), -1);
    if (r !== this.camRoom) {
      // la primera vez (al aparecer) no hay deslizamiento
      this.camFrom = this.camRoom === undefined ? null : { x: this.camX, y: this.camY };
      this.camRoom = r;
      this.camT = 0;
    }
    let tx = p.x;
    let ty = p.y;
    if (r) {
      const vw = cam.width / cam.zoom;
      const vh = cam.height / cam.zoom;
      const axis = (pos, lo, hi, view) => (hi - lo <= view ? (lo + hi) / 2 : Phaser.Math.Clamp(pos, lo + view / 2, hi - view / 2));
      tx = axis(p.x, r.x * TILE - 8, (r.x + r.w) * TILE + 8, vw);
      ty = axis(p.y, r.y * TILE - 8, (r.y + r.h) * TILE + 8, vh);
    }
    this.camT = Math.min(1, this.camT + Math.min(delta, 50) / 420);
    if (this.camFrom && this.camT < 1) {
      const e = 1 - Math.pow(1 - this.camT, 3);
      tx = this.camFrom.x + (tx - this.camFrom.x) * e;
      ty = this.camFrom.y + (ty - this.camFrom.y) * e;
    }
    this.camX = tx;
    this.camY = ty;
    cam.setFollowOffset(p.x - tx, p.y - ty);
  }

  // Congela la acción unos milisegundos para que un golpe fuerte "pese"
  // (recibir daño, derrotar a un jefe). Se mide en tiempo real.
  hitStop(ms) {
    this.freezeUntil = Math.max(this.freezeUntil || 0, performance.now() + ms);
  }

  update(_time, delta) {
    if (this.freezeUntil) {
      if (performance.now() < this.freezeUntil) {
        if (!this.physics.world.isPaused) this.physics.world.pause();
        return;
      }
      this.freezeUntil = 0;
      this.physics.world.resume();
    }
    const dt = Math.min(delta, 50) * this.cheats.speed;
    this.gt += dt;
    this.run.elapsed += dt;
    const p = this.player;

    if (Phaser.Input.Keyboard.JustDown(this.keys.ESC) || Phaser.Input.Keyboard.JustDown(this.keys.P) || Controls.pauseQueued) {
      Controls.pauseQueued = false;
      this.openPause();
      return;
    }
    if (Save.settings.debug && (Phaser.Input.Keyboard.JustDown(this.keys.T) || Controls.debugQueued)) {
      Controls.debugQueued = false;
      this.openOverlay('Debug');
      return;
    }

    if (!p.dead) this.handleInput(dt);
    p.tick(this.gt, dt);
    if (!p.dead) this.animateCell(p, p.cell.texture, p.aim.x);
    this.updateSynapse();
    this.updateAllies();

    for (const e of this.enemies.getChildren().slice()) if (e.active) e.tick(dt);

    for (const b of this.playerBullets.getChildren()) if (b.active && this.gt >= b.dieAt) this.killBullet(b, false);
    this.updateHoming(dt);
    this.updateTrails();
    for (const b of this.enemyBullets.getChildren()) if (b.active && this.gt >= b.dieAt) this.killBullet(b, false);

    this.updateAbMarks();
    this.updateSkillAura();
    this.updateNets();
    this.updatePools();
    this.updateHazards();
    this.updateVendors();
    if (this.isHub) {
      this.updatePods();
      this.updatePractice();
    }
    this.updateHelpers(dt);
    this.updatePickups(dt);
    this.updateRooms();
    this.updateTutorial();
    this.bossLockHint();
  }

  handleInput() {
    const p = this.player;
    const k = this.keys;
    let mx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0) + Controls.touchMoveX;
    let my = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0) + Controls.touchMoveY;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    const spd = p.stats.speed * this.cheats.move * (this.gt < (p.slowUntil || 0) ? 0.55 : 1) * p.rushMult(this.gt);
    p.setVelocity(mx * spd, my * spd);
    if (this.gt < p.dashUntil) p.setVelocity(p.dashVX, p.dashVY);
    if (len > 0.1) {
      this.lastMove.set(mx, my).normalize();
    }

    // --- apuntado ---
    const mode = Save.settings.aim;
    const touchFiring = Controls.touchFire;
    let dir = null;
    let wantFire = false;
    if (touchFiring) {
      wantFire = true;
      if (mode !== 'auto' && Controls.touchAimActive) dir = new Phaser.Math.Vector2(Controls.touchAimX, Controls.touchAimY);
    } else {
      // la tecla J ataca apuntando sola al enemigo más cercano (o hacia donde
      // miras): así se puede jugar solo con el teclado
      const kbFire = k.J.isDown && !this.mouseFire;
      wantFire = this.mouseFire || kbFire;
      const ptr = this.input.activePointer;
      if (mode !== 'auto' && !ptr.wasTouch && !kbFire) {
        const wp = ptr.positionToCamera(this.cameras.main);
        dir = new Phaser.Math.Vector2(wp.x - p.x, wp.y - p.y);
      }
    }
    let target = null;
    if (mode === 'auto' || !dir) {
      target = this.nearestTarget(p.targetRange);
      if (target) dir = new Phaser.Math.Vector2(target.x - p.x, target.y - p.y);
      else if (!dir) dir = this.lastMove.clone();
    } else if (mode === 'assist') {
      target = this.targetInCone(dir, 0.32, p.targetRange);
      if (target) dir = new Phaser.Math.Vector2(target.x - p.x, target.y - p.y);
    }
    // disparo automático (Ajustes → Disparo): la célula ataca sola cuando hay un
    // enemigo a tiro y a la vista. Mantener el botón (o el clic) sigue sirviendo
    // para apuntar a mano. Así el pulgar derecho (o la mano del ratón) queda
    // libre para esquivar y usar la habilidad.
    if (!wantFire && Save.settings.fire === 'auto') {
      const tg = target || this.nearestTarget(p.targetRange);
      if (tg && this.hasLOS(p.x, p.y, tg.x, tg.y)) {
        wantFire = true;
        target = tg;
        dir = new Phaser.Math.Vector2(tg.x - p.x, tg.y - p.y);
      }
    }
    if (dir.lengthSq() > 0) dir.normalize();
    else dir.set(1, 0);
    p.aim.copy(dir);
    this.drawAim(dir, target);

    if (wantFire && p.canFire(this.gt)) p.fire(this.gt, dir.x, dir.y);

    if (Phaser.Input.Keyboard.JustDown(k.SHIFT) || Phaser.Input.Keyboard.JustDown(k.L) || Controls.dodgeQueued) {
      Controls.dodgeQueued = false;
      // en la dirección en que te mueves (quieta: hacia donde te moviste por última vez)
      const dx = len > 0.1 ? mx / Math.max(len, 1e-3) : this.lastMove.x;
      const dy = len > 0.1 ? my / Math.max(len, 1e-3) : this.lastMove.y;
      const n = Math.hypot(dx, dy) || 1;
      if (p.dodge(this.gt, dx / n, dy / n)) this.onDodge();
      else if (this.gt >= p.dodgeReadyAt && this.gt >= p.dashUntil) this.floatText(p.x, p.y - 14, 'ATP', '#ffe46b');
    }

    if (Phaser.Input.Keyboard.JustDown(k.SPACE) || Phaser.Input.Keyboard.JustDown(k.K) || Phaser.Input.Keyboard.JustDown(k.E) || this.queueSkill || Controls.skillQueued) {
      this.queueSkill = false;
      Controls.skillQueued = false;
      if (!p.useSkill(this.gt)) this.floatText(p.x, p.y - 14, 'ATP', '#ffe46b');
    }
  }

  drawAim(dir, target) {
    const p = this.player;
    const g = this.aimG;
    g.clear();
    g.fillStyle(0xffffff, 0.8);
    g.fillRect(Math.round(p.x + dir.x * 13) - 1, Math.round(p.y + dir.y * 13) - 1, 2, 2);
    g.fillStyle(0xffffff, 0.4);
    g.fillRect(Math.round(p.x + dir.x * 18), Math.round(p.y + dir.y * 18), 1, 1);
    if (target) {
      const r = (target.radius || 6) + 4;
      // linfocito T: el reconocimiento del objetivo se ve en las esquinas (verde)
      const st = p.cell.weapon.focus && target === p.focusTarget ? p.focusStacks || 0 : 0;
      g.lineStyle(1, st ? 0x8ee0b0 : 0xffd166, 0.9);
      for (let i = 0; i < st; i++) {
        g.fillStyle(0x8ee0b0, 1);
        g.fillRect(Math.round(target.x) - r + 1 + i * 3, Math.round(target.y) + r + 2, 2, 2);
      }
      const x = Math.round(target.x);
      const y = Math.round(target.y);
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        g.lineBetween(x + sx * r, y + sy * r, x + sx * (r - 3), y + sy * r);
        g.lineBetween(x + sx * r, y + sy * r, x + sx * r, y + sy * (r - 3));
      }
    }
  }

  targetsInRange(range) {
    const p = this.player;
    const room = this.activeRoom;
    return this.enemies.getChildren().filter((e) => {
      if (!e.active || e.dying || (e.stealth && !this.player.cell.seesStealth)) return false;
      if (room && e.room !== room) return false;
      return Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) <= range;
    });
  }

  // ¿Hay línea de visión (sin muros ni pilares) entre dos puntos?
  hasLOS(x0, y0, x1, y1) {
    const d = Phaser.Math.Distance.Between(x0, y0, x1, y1);
    const steps = Math.ceil(d / 6);
    for (let i = 1; i < steps; i++) {
      const x = x0 + ((x1 - x0) * i) / steps;
      const y = y0 + ((y1 - y0) * i) / steps;
      if (!this.floor.isFloor(Math.floor(x / TILE), Math.floor(y / TILE))) return false;
    }
    return true;
  }

  nearestTarget(range) {
    const p = this.player;
    let best = null;
    let bd = Infinity;
    for (const e of this.targetsInRange(range)) {
      // prioriza enemigos reales sobre partes del jefe, y los que no están detrás de un muro
      const d =
        Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) +
        (e.countsForClear ? 0 : 40) +
        (this.hasLOS(p.x, p.y, e.x, e.y) ? 0 : 400);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  targetInCone(dir, maxAngle, range) {
    const p = this.player;
    const base = Math.atan2(dir.y, dir.x);
    let best = null;
    let bs = Infinity;
    for (const e of this.targetsInRange(range)) {
      const a = Math.atan2(e.y - p.y, e.x - p.x);
      const diff = Math.abs(Phaser.Math.Angle.Wrap(a - base));
      if (diff > maxAngle) continue;
      const score = diff * 200 + Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y);
      if (score < bs) {
        bs = score;
        best = e;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------
  // Proyectiles
  firePlayerBullet(x, y, ang, { speed, damage, pierce, life, texture = 'granule', opsonize = false, neutralize = null, homing = 0, focus = false, complement = 0, splash = 0, ab = 1 }) {
    const b = this.playerBullets.get(x, y, texture);
    if (!b) return;
    b.enableBody(true, x, y, true, true);
    b.setTexture(texture);
    b.setDepth(9);
    b.body.setCircle(2.5, b.width / 2 - 2.5, b.height / 2 - 2.5);
    b.setVelocity(Math.cos(ang) * speed, Math.sin(ang) * speed);
    b.damage = damage;
    b.pierce = pierce;
    b.dieAt = this.gt + life;
    b.hits = new Set();
    b.opsonize = opsonize;
    b.neutralize = neutralize;
    b.homing = homing;
    b.speed = speed;
    b.focus = focus;
    b.complement = complement;
    b.ab = ab;
    b.splash = splash;
    b.setRotation(texture === 'antibody' ? ang + Math.PI / 2 : 0);
    // los proyectiles propios brillan (mezcla aditiva); los enemigos no
    b.setBlendMode(Phaser.BlendModes.ADD);
    b.trailTint = TRAIL_TINT[texture] || 0xffffff;
    b.nextTrail = 0;
    // destello en la boca (uno por disparo, aunque salgan varios gránulos)
    if (this.lastMuzzle !== this.gt) {
      this.lastMuzzle = this.gt;
      const f = this.glowAt(x + Math.cos(ang) * 4, y + Math.sin(ang) * 4, b.trailTint, 10, 0.35, 0.9, false);
      this.tweens.add({ targets: f, alpha: 0, duration: 90, onComplete: () => f.destroy() });
    }
  }

  // Granzimas dirigidas (linfocito T): giran poco a poco hacia su objetivo,
  // de preferencia el que la célula está "reconociendo" (ver onBulletHit)
  updateHoming(dt) {
    const p = this.player;
    for (const b of this.playerBullets.getChildren()) {
      if (!b.active || !b.homing) continue;
      let tgt = p.focusTarget && p.focusTarget.active && !p.focusTarget.dying && !b.hits.has(p.focusTarget) ? p.focusTarget : null;
      if (tgt && Phaser.Math.Distance.Between(b.x, b.y, tgt.x, tgt.y) > 150) tgt = null;
      if (!tgt) {
        let bd = 90;
        for (const e of this.enemies.getChildren()) {
          if (!e.active || e.dying || b.hits.has(e) || (e.stealth && !p.cell.seesStealth)) continue;
          const d = Phaser.Math.Distance.Between(b.x, b.y, e.x, e.y);
          if (d < bd) {
            bd = d;
            tgt = e;
          }
        }
      }
      if (!tgt) continue;
      const v = b.body.velocity;
      const cur = Math.atan2(v.y, v.x);
      const want = Math.atan2(tgt.y - b.y, tgt.x - b.x);
      const diff = Phaser.Math.Angle.Wrap(want - cur);
      const step = Phaser.Math.Clamp(diff, -b.homing * (dt / 1000), b.homing * (dt / 1000));
      b.setVelocity(Math.cos(cur + step) * b.speed, Math.sin(cur + step) * b.speed);
    }
  }

  // estela de los proyectiles propios (un emisor compartido)
  updateTrails() {
    for (const b of this.playerBullets.getChildren()) {
      if (!b.active || this.gt < b.nextTrail) continue;
      b.nextTrail = this.gt + 28;
      this.trail.setParticleTint(b.trailTint);
      this.trail.emitParticleAt(b.x, b.y, 1);
    }
  }

  fireEnemyBullet(x, y, ang, texture, speed, damage = 1, src = null) {
    const b = this.enemyBullets.get(x, y, texture);
    if (!b) return;
    b.enableBody(true, x, y, true, true);
    b.setTexture(texture);
    b.setDepth(9);
    const r = Math.min(b.width, b.height) / 2 - 1;
    b.body.setCircle(r, b.width / 2 - r, b.height / 2 - r);
    speed *= this.sepsis.shot;
    b.setVelocity(Math.cos(ang) * speed, Math.sin(ang) * speed);
    b.damage = damage;
    b.src = src;
    b.dieAt = this.gt + 7000;
  }

  killBullet(b, puff = true) {
    if (!b.active) return;
    if (puff) this.puff(b.x, b.y, b.texture.key === 'granule' ? 0xffd0ea : 0xffffff);
    b.disableBody(true, true);
  }

  onBulletHit(b, e) {
    if (!b.active || !e.active || e.dying || b.hits.has(e)) return;
    b.hits.add(e);
    let dmg = b.damage * this.player.damageMultiplier(e.def, e.id);
    // la célula NK ignora el camuflaje por pérdida de MHC-I
    if (e.stealth && this.player.cell.seesStealth) dmg /= e.dmgTakenMult;
    // anticuerpos: neutralizan virus libres y marcan (opsonizan) al resto
    if (b.neutralize && b.neutralize.includes(e.id)) dmg = Math.max(dmg, e.hp + 1);
    if (b.opsonize && !e.def.boss) e.opsonize(4000);
    else if (b.opsonize) e.opsonize(1500);
    // reconocimiento del TCR: cada golpe seguido al mismo objetivo pega más fuerte
    const p = this.player;
    if (b.focus) {
      if (p.focusTarget === e) p.focusStacks = Math.min(p.stats.focusMax || 5, (p.focusStacks || 0) + 1);
      else {
        p.focusTarget = e;
        p.focusStacks = 0;
      }
      dmg *= 1 + 0.12 * p.focusStacks;
    }
    const willDie = e.hp - dmg <= 0;
    e.takeDamage(dmg, 'shot');
    // anticuerpos acumulados: al juntarse varios, el complemento perfora la membrana
    if (b.complement && !willDie && e.active && !e.dying) this.addComplement(e, b.complement, b.ab || 1);
    // gránulos que estallan (eosinófilo): daño en área alrededor del impacto
    if (b.splash) this.granuleBurst(b.x, b.y, b.splash, b.damage * 0.6, e);
    if (!willDie && p.stats.burn) e.ignite(dmg * p.stats.burn);
    // empuje leve en la dirección del disparo: el golpe "pesa"
    if (!willDie && e.active && !e.def.boss && e.body && e.body.enable && !e.body.immovable && !e.attached) {
      const v = b.body.velocity;
      const n = Math.hypot(v.x, v.y) || 1;
      e.setVelocity((v.x / n) * 55, (v.y / n) * 55);
      e.knockUntil = Math.max(e.knockUntil || 0, this.gt + 60);
    }
    if (b.pierce > 0) b.pierce -= 1;
    else this.killBullet(b);
  }

  // Vía clásica del complemento: C1q se une a los anticuerpos pegados al
  // microbio; al llegar a `need` marcas se forma el complejo de ataque a la
  // membrana (MAC), que abre un poro y hace mucho daño de golpe.
  addComplement(e, need, n = 1) {
    if (e.def.boss) need += 2;
    e.abStacks = (e.abStacks || 0) + n;
    e.abLast = this.gt;
    if (!e.abMarks) {
      e.abMarks = this.add.graphics().setDepth(12);
      // al destruirse el enemigo (muerte por un disparo normal) sale del grupo
      // y `updateAbMarks` ya no lo ve: sus marcas se quedaban pintadas en el suelo
      e.once('destroy', () => {
        e.abMarks?.destroy();
        e.abMarks = null;
      });
    }
    if (e.abStacks >= need) {
      e.abStacks = 0;
      const p = this.player;
      const dmg = p.stats.damage * 4 * (p.stats.macMult || 1) * p.damageMultiplier(e.def, e.id);
      this.macBurst(e.x, e.y);
      e.takeDamage(dmg, 'complement');
    }
    this.drawAbMarks(e, need);
  }

  drawAbMarks(e, need) {
    const g = e.abMarks;
    if (!g) return;
    g.clear();
    if (!e.active || e.dying || !e.abStacks) return;
    const r = (e.radius || 6) + 5;
    for (let i = 0; i < e.abStacks; i++) {
      const a = -Math.PI / 2 + (i / need) * Math.PI * 2;
      g.fillStyle(0x12060c, 1);
      g.fillRect(Math.round(e.x + Math.cos(a) * r) - 2, Math.round(e.y + Math.sin(a) * r) - 2, 4, 4);
      g.fillStyle(0xffe46b, 1);
      g.fillRect(Math.round(e.x + Math.cos(a) * r) - 1, Math.round(e.y + Math.sin(a) * r) - 1, 2, 2);
    }
  }

  updateAbMarks() {
    for (const e of this.enemies.getChildren()) {
      if (!e.abMarks) continue;
      if (!e.active || e.dying) {
        e.abMarks.destroy();
        e.abMarks = null;
        continue;
      }
      // las marcas se van si dejas de dispararle (el complemento se regula solo)
      if (e.abStacks && this.gt - (e.abLast || 0) > 5000) e.abStacks = 0;
      this.drawAbMarks(e, (this.player.cell.weapon.complement || 4) + (e.def.boss ? 2 : 0));
    }
  }

  macBurst(x, y) {
    ringBurst(this, x, y, 4, 20, 0xffe46b, 260, 12);
    this.burstFx(x, y, 0xffe46b, 8);
    this.floatText(x, y - 14, 'MAC', '#ffe46b', 700);
    Sfx.mac?.();
  }

  // Eosinófilo: el gránulo estalla y su proteína básica mayor daña alrededor
  granuleBurst(x, y, r, dmg, skip = null) {
    ringBurst(this, x, y, 3, Math.round(r), 0xff8a4a, 200, 9);
    const p = this.player;
    for (const e of this.enemies.getChildren().slice()) {
      if (!e.active || e.dying || e === skip) continue;
      if (Phaser.Math.Distance.Between(x, y, e.x, e.y) > r + e.radius) continue;
      e.takeDamage(dmg * p.damageMultiplier(e.def, e.id), 'splash');
    }
  }

  // ------------------------------------------------------------------
  // Macrófago: zarpazo con pseudópodos (fagocitosis)
  meleeSwing(x, y, ang, { reach, arc, damage, knockback = 0 }) {
    // media luna de pseudópodo en pixel art (16 direcciones, 3 cuadros de barrido)
    const dir16 = ((Math.round(ang / (Math.PI / 8)) % 16) + 16) % 16;
    const key = makeSwipeTexture(this, Math.round(reach), arc, dir16);
    const sw = this.add.image(Math.round(x), Math.round(y), key, 0).setDepth(11);
    if (this.player.buffed(this.gt)) sw.setTint(0xffc89a);
    this.time.delayedCall(35, () => sw.active && sw.setFrame(1));
    this.time.delayedCall(70, () => sw.active && sw.setFrame(2));
    this.tweens.add({ targets: sw, alpha: 0, delay: 90, duration: 110, onComplete: () => sw.destroy() });
    Sfx.swing();

    const inArc = (ox, oy, extra = 0) => {
      const d = Phaser.Math.Distance.Between(x, y, ox, oy);
      if (d > reach + extra) return false;
      if (d < 6) return true;
      return Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(oy - y, ox - x) - ang)) <= arc / 2;
    };
    // los proyectiles enemigos también se engullen
    for (const b of this.enemyBullets.getChildren()) if (b.active && inArc(b.x, b.y, 3)) this.killBullet(b);

    const p = this.player;
    for (const e of this.enemies.getChildren().slice()) {
      if (!e.active || e.dying || !inArc(e.x, e.y, e.radius)) continue;
      const dmg = damage * p.damageMultiplier(e.def, e.id);
      const engulfable = ENGULFABLE.has(e.id) && !e.isHypha;
      const willDie = e.hp - dmg <= 0;
      e.takeDamage(dmg, 'melee');
      if (!willDie && p.stats.burn) e.ignite(dmg * p.stats.burn);
      // el pseudópodo aparta al microbio: así no llega a tocar al macrófago
      if (knockback && !willDie && !e.def.boss && !e.body.immovable && !e.attached) {
        const ka = Math.atan2(e.y - y, e.x - x);
        e.setVelocity(Math.cos(ka) * knockback, Math.sin(ka) * knockback);
        e.knockUntil = this.gt + 170;
      }
      if (engulfable && willDie) {
        p.addAtp(3);
        // la membrana del fagosoma se recicla y vuelve a la superficie de la célula
        if (p.armor < p.stats.maxArmor) p.armor += 1;
        if (Math.random() < 0.35) this.floatText(e.x, e.y - 8, t('phagocytosed'), '#ecd0ad');
      }
    }
  }

  // Zonas peligrosas en el suelo (toxina Shiga, toxinas de C. difficile...).
  // Con `telegraph`, primero se muestra un aviso y luego empiezan a dañar.
  // slow: nube que no daña pero frena a la célula (cápsula de Cryptococcus)
  spawnHazard(x, y, r, duration, { telegraph = 0, color = 0x6a9a2a, slow = false, src = null } = {}) {
    // charco o niebla en pixel art (texturas en gris que se tiñen) y un anillo de aviso
    const R = Math.max(3, Math.round(r));
    const kind = slow ? 'fog' : 'puddle';
    const X = Math.round(x);
    const Y = Math.round(y);
    const img = this.add.image(X, Y, makeHazardTexture(this, `hz_${kind}_${R}`, kind, R), 0).setDepth(3).setTint(color).setAlpha(0);
    const ring = this.add.image(X, Y, makeHazardTexture(this, `hz_ring_${R}`, 'ring', R), 0).setDepth(3).setTint(color).setAlpha(telegraph ? 0.9 : 0);
    this.hazards.push({ x, y, r, start: this.gt, armAt: this.gt + telegraph, until: this.gt + telegraph + duration, img, ring, color, slow, src });
  }

  updateHazards() {
    const p = this.player;
    const gt = this.gt;
    for (const h of this.hazards) {
      if (gt >= h.until) {
        h.done = true;
        h.img.destroy();
        h.ring.destroy();
        continue;
      }
      const frame = Math.floor(gt / 320) % 2;
      if (gt < h.armAt) {
        // aviso: el anillo gira y el relleno se intensifica hasta que se activa
        const k = (gt - h.start) / Math.max(1, h.armAt - h.start);
        h.ring.setFrame(frame).setAlpha(0.6 + 0.35 * Math.sin(gt * 0.02));
        h.img.setAlpha(0.08 + 0.22 * k);
      } else {
        const fade = Math.min(1, (h.until - gt) / 500);
        const inside = !p.dead && Phaser.Math.Distance.Between(p.x, p.y, h.x, h.y) < h.r;
        h.ring.setAlpha(0);
        h.img.setFrame(frame);
        if (h.slow) {
          // niebla tramada que frena
          h.img.setAlpha(0.5 * fade);
          if (inside) p.slowUntil = gt + 150;
        } else {
          h.img.setAlpha(0.7 * fade);
          if (inside) p.hurt(gt, 1, h.src, 'hazard:puddle');
        }
      }
    }
    this.hazards = this.hazards.filter((h) => !h.done);
  }

  // Célula NK: embestida con sinapsis letal
  startSynapse(dx, dy) {
    const p = this.player;
    const speed = 380;
    p.dashKind = 'synapse';
    p.dashUntil = this.gt + p.stats.skillDuration;
    p.dashVX = dx * speed;
    p.dashVY = dy * speed;
    p.invulnUntil = Math.max(p.invulnUntil, this.gt + p.stats.skillDuration + 120);
    p.dashHits = new Set();
    p.nextGhost = 0;
    ringBurst(this, p.x, p.y, 3, 16, 0xc9a0ff, 200, 11);
    this.floatText(p.x, p.y - 14, this.lang === 'es' ? 'Granzimas' : 'Granzymes', '#c9a0ff');
  }

  updateSynapse() {
    const p = this.player;
    if (!(this.gt < p.dashUntil)) {
      if (p.squashed) {
        p.squashed = false;
        p.setScale(1);
      }
      return;
    }
    const dodge = p.dashKind === 'dodge';
    if (this.gt >= p.nextGhost) {
      p.nextGhost = this.gt + (dodge ? 30 : 35);
      const ghost = this.add
        .image(p.x, p.y, p.texture.key, p.frame.name)
        .setDepth(9)
        .setFlipX(p.flipX)
        .setAlpha(dodge ? 0.4 : 0.5)
        .setTint(dodge ? p.cell.podColor || 0xffffff : 0xb48cff);
      this.tweens.add({ targets: ghost, alpha: 0, duration: dodge ? 180 : 220, onComplete: () => ghost.destroy() });
    }
    if (dodge) {
      // se estira en la dirección del impulso
      const horiz = Math.abs(p.dashVX) >= Math.abs(p.dashVY);
      p.setScale(horiz ? 1.22 : 0.84, horiz ? 0.84 : 1.22);
      p.squashed = true;
      return;
    }
    const base = p.cell.skill.damage;
    for (const e of this.enemies.getChildren().slice()) {
      if (!e.active || e.dying || p.dashHits.has(e)) continue;
      if (Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) > e.radius + 11) continue;
      p.dashHits.add(e);
      let dmg = base * p.damageMultiplier(e.def, e.id);
      if (e.stealth) dmg /= e.dmgTakenMult;
      e.takeDamage(dmg, 'synapse');
      ringBurst(this, e.x, e.y, 2, Math.round((e.radius || 6) + 8), 0xc9a0ff, 220, 12);
      // citotoxicidad en serie: cada muerte recarga la habilidad
      if (p.stats.serialKill && (!e.active || e.dying || e.hp <= 0) && e.countsForClear !== false) {
        p.skillReadyAt = Math.max(this.gt, p.skillReadyAt - 2000);
        p.addAtp(8);
        this.floatText(p.x, p.y - 18, '+8 ATP', '#c9a0ff', 600);
      }
      this.burstFx(e.x, e.y, 0xc9a0ff, 6);
    }
  }

  // Esquiva: polvo en el suelo al arrancar
  onDodge() {
    const p = this.player;
    this.puff(p.x - p.dashVX * 0.02, p.y + 4 - p.dashVY * 0.02, 0xf4d8e0);
    if (this.tut) this.tut.dodged = true;
  }

  // Esquiva justa: un proyectil pasó a través de la célula mientras esquivaba
  onPerfectDodge() {
    const p = this.player;
    p.perfectDodge = true;
    Sfx.perfectDodge();
    const gain = Math.round(p.stats.dodgeCost * (0.6 + (p.stats.dodgeRefund || 0)));
    p.addAtp(gain);
    this.floatText(p.x, p.y - 16, `+${gain} ATP`, '#ffe46b', 700);
    const f = this.glowAt(p.x, p.y, 0xffe46b, 9, 0.6, 0.7, false);
    this.tweens.add({ targets: f, alpha: 0, scale: 1.1, duration: 260, onComplete: () => f.destroy() });
    if (p.stats.dodgeShock) this.dodgeShock(p.x, p.y);
  }

  // Arp2/3: la esquiva justa suelta una onda que aparta y daña
  dodgeShock(x, y) {
    const p = this.player;
    ringBurst(this, x, y, 5, 32, 0xf4d8e0, 300, 12);
    for (const e of this.enemies.getChildren().slice()) {
      if (!e.active || e.dying) continue;
      if (Phaser.Math.Distance.Between(x, y, e.x, e.y) > 32 + e.radius) continue;
      e.takeDamage(p.stats.damage * 1.5 * p.damageMultiplier(e.def, e.id), 'wave');
      if (e.active && !e.dying && !e.def.boss && e.body && !e.body.immovable && !e.attached) {
        const a = Math.atan2(e.y - y, e.x - x);
        e.setVelocity(Math.cos(a) * 200, Math.sin(a) * 200);
        e.knockUntil = this.gt + 220;
      }
    }
    // también disuelve los proyectiles enemigos cercanos
    for (const b of this.enemyBullets.getChildren()) if (b.active && Phaser.Math.Distance.Between(x, y, b.x, b.y) < 30) this.killBullet(b);
  }

  // Linfocito B: la célula plasmática suelta la ráfaga con un destello dorado
  volleyFx(x, y) {
    ringBurst(this, x, y, 4, 30, 0xffe46b, 300, 11);
    const f = this.glowAt(x, y, 0xffe46b, 11, 1.2, 0.9, false);
    this.tweens.add({ targets: f, alpha: 0, duration: 260, onComplete: () => f.destroy() });
  }

  // Aura de las habilidades que duran (activación M1): chispas naranjas
  updateSkillAura() {
    const p = this.player;
    if (p.dead || !p.buffed(this.gt) || this.gt < (this.nextAura || 0)) return;
    this.nextAura = this.gt + 90;
    const a = Math.random() * Math.PI * 2;
    const spark = this.add.image(Math.round(p.x + Math.cos(a) * 9), Math.round(p.y + Math.sin(a) * 7), 'pixel').setDepth(11).setTint(Math.random() < 0.5 ? 0xffb27a : 0xffe0b0).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: spark, y: spark.y - 8, alpha: 0, duration: 420, onComplete: () => spark.destroy() });
  }

  // Linfocito T CD8: expansión clonal (aliados temporales)
  spawnClones(n, duration) {
    const p = this.player;
    n += p.stats.extraClones || 0;
    // mitosis: la célula se "parte" (dos siluetas que se separan) y sale un anillo
    ringBurst(this, p.x, p.y, 4, 26, 0x93c7ad, 320, 11);
    for (const dx of [-1, 1]) {
      const ghost = this.add.image(p.x, p.y, p.texture.key, p.frame.name).setDepth(9).setAlpha(0.7).setTint(0xd8ffe8);
      this.tweens.add({ targets: ghost, x: p.x + dx * 12, alpha: 0, duration: 300, onComplete: () => ghost.destroy() });
    }
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random();
      const c = this.physics.add.sprite(p.x + Math.cos(a) * 10, p.y + Math.sin(a) * 10, 'tcell', 0).setDepth(9);
      c.play('tcell_idle');
      c.setTint(0xd8ffe8);
      c.body.setCircle(4, c.width / 2 - 4, c.height / 2 - 4);
      c.until = this.gt + duration;
      c.nextHit = 0;
      c.setScale(0);
      this.tweens.add({ targets: c, scale: 0.85, duration: 250, ease: 'Back.easeOut' });
      this.physics.add.collider(c, this.layer);
      this.allies.push(c);
    }
    this.floatText(p.x, p.y - 16, this.lang === 'es' ? 'Expansión clonal' : 'Clonal expansion', '#93c7ad');
  }

  updateAllies() {
    if (!this.allies.length) return;
    const p = this.player;
    for (const c of this.allies) {
      if (this.gt >= c.until || p.dead) {
        c.done = true;
        c.body.enable = false;
        this.tweens.add({ targets: c, alpha: 0, scale: 0, duration: 250, onComplete: () => c.destroy() });
        continue;
      }
      // busca el enemigo más cercano a él
      let best = null;
      let bd = 170;
      for (const e of this.enemies.getChildren()) {
        if (!e.active || e.dying || (this.activeRoom && e.room !== this.activeRoom)) continue;
        const d = Phaser.Math.Distance.Between(c.x, c.y, e.x, e.y);
        if (d < bd) {
          bd = d;
          best = e;
        }
      }
      if (best) {
        if (bd > best.radius + 5) this.physics.moveToObject(c, best, 105);
        else c.setVelocity(0, 0);
        if (bd <= best.radius + 7 && this.gt >= c.nextHit) {
          c.nextHit = this.gt + 420;
          best.takeDamage(2.5 * (p.stats.cloneDmg || 1) * p.damageMultiplier(best.def, best.id), 'ally');
        }
      } else if (Phaser.Math.Distance.Between(c.x, c.y, p.x, p.y) > 22) this.physics.moveToObject(c, p, 100);
      else c.setVelocity(0, 0);
      this.animateCell(c, 'tcell', best ? best.x - c.x : 0);
    }
    this.allies = this.allies.filter((c) => !c.done);
  }

  // Macrófago: onda de TNF-α al activarse (M1)
  cytokinePulse(x, y, radius) {
    ringBurst(this, x, y, 6, Math.round(radius), 0xffb27a, 380, 11);
    ringBurst(this, x, y, 3, Math.round(radius * 0.6), 0xffe0b0, 260, 11);
    const flash = this.glowAt(x, y, 0xff9a3c, 11, radius / 18, 0.9, false);
    this.tweens.add({ targets: flash, alpha: 0, duration: 320, onComplete: () => flash.destroy() });
    this.burstFx(x, y, 0xffb27a, 12);
    this.floatText(x, y - 18, 'TNF-α', '#ffb27a');
    this.cameras.main.shake(120, 0.004);
    for (const e of this.enemies.getChildren().slice()) {
      if (!e.active || e.dying) continue;
      const d = Phaser.Math.Distance.Between(x, y, e.x, e.y);
      if (d > radius + e.radius) continue;
      if (!e.def.boss && !e.body.immovable) {
        const a = Math.atan2(e.y - y, e.x - x);
        e.setVelocity(Math.cos(a) * 260, Math.sin(a) * 260);
        e.knockUntil = this.gt + 350;
      }
      e.takeDamage(2 * this.player.damageMultiplier(e.def, e.id), 'melee');
    }
  }

  // ------------------------------------------------------------------
  // Eosinófilo: bomba de ECP (proteína catiónica). Vuela en arco hasta el
  // objetivo, estalla y deja un charco corrosivo que daña a los microbios.
  throwEcp(x, y, ang, range, radius, duration, delay = 0) {
    const p = this.player;
    let tx = x + Math.cos(ang) * range;
    let ty = y + Math.sin(ang) * range;
    // con un objetivo cerca de la línea de tiro, cae encima de él
    const tgt = this.targetInCone(new Phaser.Math.Vector2(Math.cos(ang), Math.sin(ang)), 0.35, range + 40);
    if (tgt) {
      tx = tgt.x;
      ty = tgt.y;
    }
    // que no caiga dentro de un muro
    for (let k = 0; k < 8 && !this.floor.isFloor(Math.floor(tx / TILE), Math.floor(ty / TILE)); k++) {
      tx = x + (tx - x) * 0.8;
      ty = y + (ty - y) * 0.8;
    }
    const bomb = this.add.sprite(x, y, 'ecpbomb', 0).setDepth(13);
    const shadow = this.add.ellipse(x, y + 4, 8, 3, 0x000000, 0.3).setDepth(3);
    const dur = 420;
    const t0 = { k: 0 };
    this.time.delayedCall(delay, () => {
      this.tweens.add({
        targets: t0,
        k: 1,
        duration: dur,
        onUpdate: () => {
          const k = t0.k;
          const bx = x + (tx - x) * k;
          const by = y + (ty - y) * k;
          bomb.setPosition(Math.round(bx), Math.round(by - Math.sin(k * Math.PI) * 26));
          bomb.setFrame(Math.floor(k * 6) % 2);
          bomb.setScale(1 + Math.sin(k * Math.PI) * 0.35);
          shadow.setPosition(Math.round(bx), Math.round(by + 4));
        },
        onComplete: () => {
          bomb.destroy();
          shadow.destroy();
          if (this.ending) return;
          this.ecpBlast(tx, ty, radius, duration);
        },
      });
    });
    this.floatText(p.x, p.y - 16, 'ECP', '#ff9a50');
  }

  ecpBlast(x, y, radius, duration) {
    const p = this.player;
    this.cameras.main.shake(110, 0.004);
    this.burstFx(x, y, 0xff8a4a, 14);
    const R = Math.round(radius);
    ringBurst(this, x, y, 4, R + 4, 0xffb070, 300, 12);
    const flash = this.glowAt(x, y, 0xff8a4a, 12, radius / 14, 1, false);
    this.tweens.add({ targets: flash, alpha: 0, duration: 260, onComplete: () => flash.destroy() });
    Sfx.mac();
    for (const e of this.enemies.getChildren().slice()) {
      if (!e.active || e.dying) continue;
      if (Phaser.Math.Distance.Between(x, y, e.x, e.y) > radius + e.radius) continue;
      e.takeDamage(p.stats.damage * 4 * p.damageMultiplier(e.def, e.id), 'splash');
    }
    // charco corrosivo propio (no daña a la célula)
    const img = this.add.image(Math.round(x), Math.round(y), makeHazardTexture(this, `hz_puddle_${R}`, 'puddle', R), 0).setDepth(3).setTint(0xe0602a).setAlpha(0);
    this.tweens.add({ targets: img, alpha: 0.55, duration: 200 });
    this.pools = this.pools || [];
    this.pools.push({ x, y, r: radius, until: this.gt + duration, nextTick: this.gt + 300, img });
  }

  updatePools() {
    if (!this.pools || !this.pools.length) return;
    const p = this.player;
    for (const o of this.pools) {
      if (this.gt >= o.until) {
        o.done = true;
        this.tweens.add({ targets: o.img, alpha: 0, duration: 300, onComplete: () => o.img.destroy() });
        continue;
      }
      o.img.setFrame(Math.floor(this.gt / 320) % 2);
      if (this.gt < o.nextTick) continue;
      o.nextTick += 400;
      for (const e of this.enemies.getChildren().slice()) {
        if (!e.active || e.dying) continue;
        if (Phaser.Math.Distance.Between(o.x, o.y, e.x, e.y) > o.r + e.radius) continue;
        e.takeDamage(p.stats.damage * 0.7 * p.damageMultiplier(e.def, e.id), 'splash');
      }
    }
    this.pools = this.pools.filter((o) => !o.done);
  }

  // ------------------------------------------------------------------
  // NET: trampa extracelular de neutrófilo
  castNet(x, y, radius, duration) {
    // NETosis: el neutrófilo "estalla" y despliega su ADN como una red
    const R = Math.max(12, Math.round(radius));
    const img = this.add.image(Math.round(x), Math.round(y), makeNetTexture(this, R), 0).setDepth(7).setScale(0.2).setAlpha(0.2);
    this.tweens.add({ targets: img, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' });
    ringBurst(this, x, y, 6, R + 4, 0xdfe8ff, 320, 12);
    const flash = this.glowAt(x, y, 0xdfe8ff, 11, R / 16, 0.9, false);
    this.tweens.add({ targets: flash, alpha: 0, duration: 300, onComplete: () => flash.destroy() });
    // hebras de cromatina que salen disparadas
    this.burstFx(x, y, 0xff9ad0, 10);
    this.nets.push({ x, y, r: radius, until: this.gt + duration, nextTick: this.gt, img });
    this.floatText(x, y - radius * 0.6, 'NET', '#dfe8ff');
  }

  updateNets() {
    for (const n of this.nets) {
      if (this.gt >= n.until) {
        n.done = true;
        this.tweens.add({ targets: n.img, alpha: 0, scale: 0.92, duration: 300, onComplete: () => n.img.destroy() });
        continue;
      }
      // titila y, al final, parpadea para avisar que se deshace
      n.img.setFrame(Math.floor(this.gt / 260) % 2);
      if (n.until - this.gt < 700) n.img.setAlpha(Math.floor(this.gt / 90) % 2 ? 0.55 : 1);
      const tick = this.gt >= n.nextTick;
      if (tick) n.nextTick += 300;
      for (const e of this.enemies.getChildren()) {
        if (!e.active || e.dying) continue;
        if (Phaser.Math.Distance.Between(n.x, n.y, e.x, e.y) > n.r + e.radius) continue;
        const st = this.player.stats;
        if (!e.def.boss) {
          e.slowUntil = this.gt + 150;
          e.slowFactor = st.netHold ? 0.04 : 0.25;
        }
        if (tick) e.takeDamage(1.4 * (st.netDmg || 1) * this.player.damageMultiplier(e.def, e.id), 'net');
      }
    }
    this.nets = this.nets.filter((n) => !n.done);
  }

  // ------------------------------------------------------------------
  // Enemigos
  spawnEnemy(id, x, y, room, opts = {}) {
    let e;
    if (id === 'mrsa') e = new MRSABoss(this, x, y, room);
    else if (id === 'melanoma') e = new MelanomaBoss(this, x, y, room);
    else if (id === 'giardiaboss') e = new GiardiaBoss(this, x, y, room);
    else if (id === 'cdiff') e = new CDiffBoss(this, x, y, room);
    else if (id === 'rabies') e = new RabiesBoss(this, x, y, room);
    else if (id === 'glioblastoma') e = new GlioblastomaBoss(this, x, y, room);
    else e = new Enemy(this, x, y, id, room, opts);
    if (CODEX_PATHOGENS.includes(id) && !opts.noDiscover && Save.discover(id)) {
      this.events.emit('discover', id);
    }
    return e;
  }

  roomEnemyCount(room) {
    let n = 0;
    for (const e of this.enemies.getChildren()) if (e.active && !e.dying && e.room === room && e.countsForClear) n++;
    return n;
  }

  onEnemyKilled(e, silent) {
    this.burstFx(e.x, e.y, BURST_COLORS[e.id] || 0xffffff, e.def.boss ? 40 : 10);
    if (e.def.boss && !silent) {
      this.hitStop(200);
      this.cameras.main.shake(260, 0.008);
    }
    if (!silent) Sfx.kill();
    if (e === this.boss) {
      this.boss = null;
      if (!silent) Telemetry.bossEnd(e.id, this.run);
    }
    if (!silent && !this.ending) this.onKillEffects(e);
    if (silent || e.noReward) return;
    this.run.kills[e.id] = (this.run.kills[e.id] || 0) + 1;
    Telemetry.kill(e.id);
    if (this.run.kills[e.id] === 12) this.tip('memory');
    const r = Math.random();
    if (r < 0.07) this.dropPickup('glucose', e.x, e.y);
    else if (r < 0.095) this.dropPickup('heal', e.x, e.y);
    // proteínas: moneda de la tienda del ganglio linfático
    const n = e.def.boss ? Math.round(10 * this.sepsis.prot) : Math.random() < 0.55 * this.sepsis.prot ? 1 : 0;
    for (let i = 0; i < n; i++) this.dropPickup('protein', e.x + Phaser.Math.Between(-12, 12), e.y + Phaser.Math.Between(-12, 12));
  }

  // Efectos de las mejoras al eliminar a un enemigo
  onKillEffects(e) {
    const p = this.player;
    if (p.dead) return;
    const s = p.stats;
    if (s.killRush) p.rushUntil = this.gt + 2000 * (s.killRushDur || 1);
    if (s.pyro && !e.def.boss) {
      // onda inflamatoria (IL-1β): un pelín después, para que las cadenas se vean
      const x = e.x;
      const y = e.y;
      const dmg = s.damage * 0.8 * s.pyro;
      this.time.delayedCall(70, () => {
        if (this.ending) return;
        const k = s.pyroRadius || 1;
        ringBurst(this, x, y, 4, Math.round(22 * k), 0xff9a3c, 260, 12);
        for (const o of this.enemies.getChildren().slice()) {
          if (!o.active || o.dying || o === e) continue;
          if (Phaser.Math.Distance.Between(x, y, o.x, o.y) >= 22 * k + (o.radius || 4)) continue;
          const d = dmg * p.damageMultiplier(o.def, o.id);
          o.takeDamage(d, 'wave');
          // sinergia Piroptosis: la onda también quema
          if (s.pyroBurn && o.active && !o.dying) o.ignite(d * 0.6);
        }
      });
    }
  }

  telegraph(x, y, cb, room) {
    room.pending = (room.pending || 0) + 1;
    const s = this.add.sprite(x, y, 'spawn').play('spawn_blink').setDepth(3);
    this.time.delayedCall(750, () => {
      s.destroy();
      room.pending -= 1;
      if (!this.ending && room.active) cb();
    });
  }

  randomSpawnPoint(room, minDist = 70) {
    const p = this.player;
    for (let i = 0; i < 60; i++) {
      const tx = Phaser.Math.Between(room.x + 2, room.x + room.w - 3);
      const ty = Phaser.Math.Between(room.y + 2, room.y + room.h - 3);
      let ok = true;
      for (let oy = -1; oy <= 1 && ok; oy++) for (let ox = -1; ox <= 1 && ok; ox++) if (!this.floor.isFloor(tx + ox, ty + oy)) ok = false;
      if (!ok) continue;
      const x = (tx + 0.5) * TILE;
      const y = (ty + 0.5) * TILE;
      if (Phaser.Math.Distance.Between(x, y, p.x, p.y) < minDist && i < 50) continue;
      return { x, y };
    }
    return { x: (room.cx + 0.5) * TILE, y: (room.cy + 0.5) * TILE };
  }

  unstick(e) {
    const tx = Math.floor(e.x / TILE);
    const ty = Math.floor(e.y / TILE);
    const r = e.room;
    const inside = tx > r.x && tx < r.x + r.w - 1 && ty > r.y && ty < r.y + r.h - 1;
    if (inside && this.floor.isFloor(tx, ty)) return;
    // busca el tile de suelo libre más cercano dentro de la sala
    for (let rad = 0; rad < 6; rad++) {
      for (let oy = -rad; oy <= rad; oy++) {
        for (let ox = -rad; ox <= rad; ox++) {
          const x = Phaser.Math.Clamp(tx + ox, r.x + 1, r.x + r.w - 2);
          const y = Phaser.Math.Clamp(ty + oy, r.y + 1, r.y + r.h - 2);
          if (this.floor.isFloor(x, y)) {
            e.body.reset((x + 0.5) * TILE, (y + 0.5) * TILE);
            return;
          }
        }
      }
    }
  }

  clampToRoom(room, x, y) {
    const minX = (room.x + 2) * TILE;
    const maxX = (room.x + room.w - 2) * TILE;
    const minY = (room.y + 2) * TILE;
    const maxY = (room.y + room.h - 2) * TILE;
    return new Phaser.Math.Vector2(Phaser.Math.Clamp(x, minX, maxX), Phaser.Math.Clamp(y, minY, maxY));
  }

  pickSpecies() {
    const pool = FLOOR_POOLS[Math.min(this.floorIndex, FLOOR_POOLS.length - 1)];
    const total = pool.reduce((a, [, w]) => a + w, 0);
    let r = Math.random() * total;
    for (const [id, w] of pool) {
      r -= w;
      if (r <= 0) return id;
    }
    return pool[0][0];
  }

  spawnGroup(id, room) {
    const pt = this.randomSpawnPoint(room);
    const def = ENEMIES[id];
    if (id === 'saureus') {
      for (let i = 0; i < 2; i++) {
        const x = pt.x + (i ? 7 : -7);
        this.telegraph(x, pt.y, () => this.spawnEnemy(id, x, pt.y, room), room);
      }
    } else if (id === 'spyogenes') {
      // la cadena se extiende hacia el centro de la sala para no quedar dentro de un muro
      const dirX = pt.x < (room.cx + 0.5) * TILE ? 1 : -1;
      this.telegraph(pt.x, pt.y, () => {
        let prev = null;
        for (let i = 0; i < def.chain; i++) {
          prev = this.spawnEnemy(id, pt.x + dirX * i * 6, pt.y, room, { leader: prev });
        }
      }, room);
    } else if (id === 'ecoli' || id === 'meningo') {
      for (let i = 0; i < 2; i++) {
        const x = pt.x + (i ? 8 : -8);
        this.telegraph(x, pt.y, () => this.spawnEnemy(id, x, pt.y, room), room);
      }
    } else if (id === 'hsv1' || id === 'rotavirus' || id === 'toxo') {
      this.ensureHostCells(room, id === 'toxo' ? 3 : 4);
      for (let i = 0; i < def.group; i++) {
        const x = pt.x + (i - (def.group - 1) / 2) * 8;
        this.telegraph(x, pt.y, () => this.spawnEnemy(id, x, pt.y, room), room);
      }
    } else {
      this.telegraph(pt.x, pt.y, () => this.spawnEnemy(id, pt.x, pt.y, room), room);
    }
  }

  // ------------------------------------------------------------------
  // Células del huésped (queratinocitos sanos)
  ensureHostCells(room, n) {
    const alive = this.hostCells.filter((c) => c.active && !c.infected && c.room === room).length;
    for (let i = alive; i < n; i++) {
      const pt = this.randomSpawnPoint(room, 40);
      const c = this.add.image(pt.x, pt.y, this.zoneDef.host).setDepth(6);
      c.room = room;
      c.infected = false;
      c.shield = this.player.stats.cellShield;
      if (c.shield) c.setTint(0xb8d0ff);
      c.setScale(0);
      this.tweens.add({ targets: c, scale: 1, duration: 300 });
      this.hostCells.push(c);
      room.hadHostCells = true;
    }
  }

  nearestHostCell(virion) {
    let best = null;
    let bd = Infinity;
    for (const c of this.hostCells) {
      if (!c.active || c.infected || c.room !== virion.room) continue;
      const d = Phaser.Math.Distance.Between(c.x, c.y, virion.x, virion.y);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  infectHostCell(cell, virion) {
    if (!cell.active || cell.infected || virion.dying) return;
    if (cell.shield > 0) {
      cell.shield -= 1;
      if (!cell.shield) cell.clearTint();
      this.floatText(cell.x, cell.y - 10, 'IFN', '#b8d0ff');
      virion.die(true);
      return;
    }
    cell.infected = true;
    const { x, y, room } = cell;
    cell.destroy();
    virion.die(true);
    this.spawnEnemy('infected', x, y, room, { virus: virion.id });
  }

  // ------------------------------------------------------------------
  // Salas
  updateRooms() {
    const p = this.player;
    const tx = Math.floor(p.x / TILE);
    const ty = Math.floor(p.y / TILE);
    const room = this.floor.roomAt(tx, ty, 1);
    if (room && room !== this.currentRoom) this.enterRoom(room);
    if (room) this.currentRoom = room;
    const r = this.activeRoom;
    if (r && !r.betweenWaves && (r.pending || 0) === 0 && this.roomEnemyCount(r) === 0) {
      if (r.waveIndex < r.waves) {
        r.betweenWaves = true;
        this.time.delayedCall(600, () => {
          r.betweenWaves = false;
          if (r.active) this.spawnWave(r);
        });
      } else if (r.type !== 'boss' || r.bossSpawned) this.clearRoom(r);
    }
  }

  enterRoom(room) {
    room.visited = true;
    for (const id of room.links) this.floor.rooms[id].known = true;
    if (room.cleared || room.active) return;
    if (room.type === 'combat') this.startCombat(room);
    else if (room.type === 'boss' && !this.bossFloor) {
      // piso sin jefe: la última sala es la salida, con el portal al siguiente piso
      room.cleared = true;
      this.spawnPortal((room.cx + 0.5) * TILE, (room.cy + 0.5) * TILE);
      this.tip('exit');
    } else if (room.type === 'boss') this.startBoss(room);
    else if (room.type === 'shop' && !room.claimed) {
      // ganglio linfático: tienda con una célula dendrítica
      room.claimed = true;
      room.cleared = true;
      this.spawnVendor((room.cx + 0.5) * TILE, (room.cy - 1 + 0.5) * TILE, 'dendritic', 'node', t('shopNode'));
      this.nodeLymphocytes(room);
      this.checkBossUnlock();
      this.tip('shop');
    }
    else if (room.type === 'treasure' && !room.claimed) {
      room.claimed = true;
      room.cleared = true;
      this.spawnVesicle((room.cx + 0.5) * TILE, (room.cy + 0.5) * TILE);
      this.checkBossUnlock();
      this.tip('vesicle');
    } else room.cleared = true;
  }

  closeDoors(room) {
    // si la célula está encima de una puerta al cerrarse, se mete en la sala:
    // si no, la física la empujaba hacia fuera y hacia dentro cada cuadro (temblor)
    const p = this.player;
    const pr = (p.cell.bodyRadius || 5) + 1;
    for (const d of room.doors) {
      const cx = (d.x + 0.5) * TILE;
      const cy = (d.y + 0.5) * TILE;
      if (Math.abs(p.x - cx) >= TILE / 2 + pr || Math.abs(p.y - cy) >= TILE / 2 + pr) continue;
      const vertical = Math.abs(room.cy - d.y) > Math.abs(room.cx - d.x);
      if (vertical) p.body.reset(p.x, cy + Math.sign(room.cy - d.y) * (TILE / 2 + pr + 1));
      else p.body.reset(cx + Math.sign(room.cx - d.x) * (TILE / 2 + pr + 1), p.y);
    }
    this.setDoorTiles(room.doors, true);
    room.doorSprites = room.doors.map((d) => {
      const s = this.doors.create((d.x + 0.5) * TILE, (d.y + 0.5) * TILE, 'door', DOOR_FRAME[this.tileStyle] || 0);
      s.play(`door_${this.tileStyle}`);
      s.setDepth(4).setAlpha(0);
      this.tweens.add({ targets: s, alpha: 1, duration: 200 });
      return s;
    });
    Sfx.door();
  }

  // Marca las baldosas de las puertas como sólidas (o las libera) para la
  // colisión de la célula y sus aliados con el mapa.
  setDoorTiles(doors, solid) {
    for (const d of doors) {
      const tile = this.layer.getTileAt(d.x, d.y);
      if (tile) tile.setCollision(solid, solid, solid, solid);
    }
  }

  openDoors(room) {
    this.setDoorTiles(room.doors, false);
    for (const s of room.doorSprites || []) {
      s.body.enable = false;
      this.tweens.add({ targets: s, alpha: 0, duration: 250, onComplete: () => s.destroy() });
    }
    room.doorSprites = [];
    Sfx.door();
  }

  startCombat(room) {
    room.active = true;
    this.activeRoom = room;
    // dos oleadas por sala: combates intensos pero cortos
    room.waves = 2;
    room.waveIndex = 0;
    room.pending = 0;
    this.closeDoors(room);
    this.spawnWave(room);
  }

  spawnWave(room) {
    room.waveIndex += 1;
    // presupuesto de la oleada: crece con el piso, con un techo suave a partir de la zona 3
    const fl = this.floorIndex;
    let budget = 4 + Math.round(Math.min(fl, 5) * 1.5 + Math.max(0, fl - 5) * 0.6) + Math.min(room.depth, 3) + (room.waveIndex - 1) + this.sepsis.budget;
    // la sala pequeña trae un par de enemigos menos (si no, se llena demasiado)
    if (room.shape === 'small') budget -= 2;
    let guard = 0;
    while (budget > 0 && guard++ < 20) {
      const id = this.pickSpecies();
      const cost = ENEMIES[id].cost;
      if (cost > budget + 1) continue;
      budget -= cost;
      this.spawnGroup(id, room);
    }
  }

  startBoss(room) {
    room.active = true;
    this.activeRoom = room;
    room.waves = 1;
    room.waveIndex = 1;
    room.pending = 1;
    this.time.delayedCall(2200, () => this.tip('boss'));
    this.closeDoors(room);
    Sfx.boss();
    Music.play(`boss_${this.zoneDef.id}`);
    // forceBoss solo lo pone el panel de desarrollador (?debug=1)
    const id = this.run.forceBoss || bossFor(this.floorIndex, this.run.seed);
    this.events.emit('banner', t('bossIncoming'), N(ENEMIES[id]), 2800);
    this.cameras.main.shake(400, 0.004);
    const x = (room.cx + 0.5) * TILE;
    const y = (room.cy - 2 + 0.5) * TILE;
    const s = this.add.sprite(x, y, 'spawn').play('spawn_blink').setDepth(3).setScale(3);
    this.time.delayedCall(1500, () => {
      s.destroy();
      if (this.ending) return;
      this.boss = this.spawnEnemy(id, x, y, room);
      Telemetry.bossStart(id, this.run);
      room.bossSpawned = true;
      room.pending = 0;
    });
  }

  clearRoom(room) {
    room.active = false;
    room.cleared = true;
    this.activeRoom = null;
    this.openDoors(room);
    this.checkBossUnlock();
    Sfx.clear();
    const p = this.player;
    this.events.emit('toast', t('roomCleared'));
    this.dropPickup('glucose', p.x + 14, p.y - 6);
    if (Math.random() < 0.3) this.dropPickup('heal', p.x - 14, p.y - 6);
    if (room.hadHostCells) {
      const saved = this.hostCells.filter((c) => c.active && !c.infected && c.room === room).length;
      if (saved > 0) {
        this.floatText(p.x, p.y - 20, `${t('tissueSaved')} ×${saved}`, '#8ee0b0');
        this.dropPickup('heal', p.x, p.y + 14);
      }
    }
    // plaqueta: cura 1 cada 2 salas (nivel 2: cada sala; nivel 3: también 1 de membrana)
    if (this.hasHelper('platelet') && !this.player.dead) {
      const lv = this.helperLevel('platelet');
      this.run.plateletRooms = (this.run.plateletRooms || 0) + 1;
      if (lv >= 2 || this.run.plateletRooms % 2 === 0) {
        this.player.heal(1);
        this.floatText(p.x, p.y - 28, '+1', '#e8b8c8');
      }
      if (lv >= 3) this.player.armor = Math.min(this.player.stats.maxArmor, this.player.armor + 1);
    }
    if (room.type === 'boss') this.onBossRoomCleared(room);
  }

  onBossRoomCleared(room) {
    Music.play(`explore_${this.zoneDef.id}`);
    // celebración: zona superada (en el último piso, la victoria llega al salir)
    if (this.floorIndex < TOTAL_FLOORS - 1) {
      this.time.delayedCall(500, () => {
        if (this.ending) return;
        Sfx.victory();
        this.events.emit('banner', t('zoneCleared'), `${L(this.zoneDef.name).split(' · ')[0]}: ${t('zoneSafe')}`, 3000);
        const p = this.player;
        const cols = [0xffd166, 0x8ee0b0, 0xff8fb0, 0x9fc7ff];
        for (let i = 0; i < 4; i++) this.time.delayedCall(i * 140, () => this.burstFx(p.x + Phaser.Math.Between(-30, 30), p.y + Phaser.Math.Between(-24, 10), cols[i], 14));
      });
    }
    for (const h of this.hazards) h.until = 0;
    // limpia proyectiles enemigos
    for (const b of this.enemyBullets.getChildren()) if (b.active) this.killBullet(b, false);
    const x = (room.cx + 0.5) * TILE;
    const y = (room.cy + 0.5) * TILE;
    this.time.delayedCall(900, () => {
      this.spawnPortal(x, y);
      this.spawnVesicle(x, y + 40);
    });
  }

  // ------------------------------------------------------------------
  // Cápsula del ganglio linfático: el ganglio está envuelto en una cápsula de
  // tejido conectivo (colágeno) que atraviesan los vasos linfáticos aferentes.
  // Sus muros se tiñen de lavanda y el tinte se apaga poco a poco en los muros
  // vecinos, para que la separación se note sin un corte artificial.
  decorateNodeCapsules(vis) {
    const tint = CAPSULE_TINT[this.tileStyle] || CAPSULE_TINT.skin;
    const mix = (w) => {
      const ch = (sh) => Math.round(255 + (((tint >> sh) & 255) - 255) * w);
      return (ch(16) << 16) | (ch(8) << 8) | ch(0);
    };
    for (const r of this.floor.rooms.filter((rm) => rm.type === 'shop')) {
      const x0 = r.x;
      const x1 = r.x + r.w - 1;
      const y0 = r.y - 1;
      const y1 = r.y + r.h;
      for (let ty = y0 - 3; ty <= y1 + 3; ty++) {
        for (let tx = x0 - 3; tx <= x1 + 3; tx++) {
          const tile = this.layer.getTileAt(tx, ty);
          if (!tile || tile.index < 1 || tile.index > VIS_SOLID_MAX) continue;
          const d = Math.max(x0 - tx, 0, tx - x1, y0 - ty, 0, ty - y1);
          // borde irregular: cada baldosa se apaga a un ritmo un poco distinto
          const h = ((((tx * 73856093) ^ (ty * 19349663)) >>> 0) % 1000) / 1000;
          const w = d === 0 ? 1 : Phaser.Math.Clamp(1 - (d - 0.4 + h * 0.7) / 2.4, 0, 1);
          if (w > 0) tile.tint = mix(w);
        }
      }
      const cap = drawNodeCapsule(this, `node_capsule_${r.id}`, vis, r, this.run.seed + r.id * 13);
      this.add.image(cap.x, cap.y, cap.key).setOrigin(0).setDepth(0.15);
    }
  }

  // ------------------------------------------------------------------
  // Médula ósea, vendedores y acompañantes
  setupHub() {
    const r = this.floor.start;
    const cx = (r.cx + 0.5) * TILE;
    const cy = (r.cy + 0.5) * TILE;
    // al cambiar de célula en una cápsula se reinicia la sala y apareces delante de ella
    const swap = this.run.swapFrom;
    delete this.run.swapFrom;
    this.swapped = !!swap;
    if (swap) this.player.body.reset(swap.x, swap.y - 2.6 * TILE);
    else this.player.body.reset(cx, cy + 1.5 * TILE);
    // la médula se abre poco a poco: en la primera partida solo están el portal,
    // la diana y las cápsulas; las tiendas y la enciclopedia llegan al terminarla
    // (antes no hay citocinas que gastar ni microbios que consultar)
    if (Save.stats.runs > 0 || Save.citos > 0) {
      this.spawnVendor(cx - 6 * TILE, cy - TILE, 'stemcell', 'marrow', t('vendorStem'));
      this.spawnVendor(cx + 6 * TILE, cy - TILE, 'dendritic', 'vaccine', t('vendorVax'));
      // célula de memoria: guarda todo lo aprendido (abre la enciclopedia)
      this.spawnVendor(cx - 9 * TILE, cy - 4 * TILE, 'memcell', 'codex', t('codex'), { action: () => this.openCodex() });
    }
    // el termómetro (Sepsis) aparece tras la primera victoria: antes solo era un letrero más
    if (Save.sepsisMax > 0) this.setupThermo(cx + 9 * TILE, cy - 4 * TILE);
    this.setupPods(cx, cy + 5 * TILE);
    this.setupPractice(cx - 8 * TILE, cy + 2 * TILE);
    // el portal queda a la vista desde donde apareces; su letrero va debajo y aparece
    // cuando se ha ido el título de la sala, para no encimarse con él
    this.spawnPortal(cx, cy - 2 * TILE);
    const label = this.add
      .text(cx, cy - 2 * TILE + 20, t('enterInfection'), { fontFamily: '"VT323", monospace', fontSize: '12px', color: '#8ee0e0', stroke: '#1a0710', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(20)
      .setResolution(3)
      .setAlpha(0);
    this.tweens.add({ targets: label, alpha: 1, duration: 400, delay: swap ? 300 : 2900 });
  }

  // Termómetro de la fiebre: elige la dificultad Sepsis (se desbloquea al ganar)
  setupThermo(x, y) {
    const locked = Save.sepsisMax < 1;
    const v = this.spawnVendor(x, y, 'thermo', 'sepsis', locked ? t('sepsisLabelLocked') : this.sepsisLabel(), {
      r: 8,
      bodyY: 30,
      labelDy: 24,
      color: locked ? '#a08890' : '#ff8a9a',
      action: () => (locked ? this.events.emit('toast', t('sepsisIsLocked')) : this.openShop('sepsis')),
    });
    if (locked) v.setTint(0x8a7c84);
    this.thermo = v;
  }

  sepsisLabel() {
    const n = this.run.sepsis || 0;
    return n ? `${t('sepsis')} ${n}` : `${t('sepsis')}: ${t('sepsisNormal')}`;
  }

  // Se elige un nivel en el termómetro: cambia la partida que va a empezar
  setSepsis(n) {
    this.run.sepsis = n;
    this.sepsis = sepsisMods(n);
    const p = this.player;
    p.stats = buildStats(this.run.cellId, this.run.upgrades, n);
    p.hp = p.stats.maxHp;
    this.thermo?.label?.setText(this.sepsisLabel());
    // el HUD solo se redibuja cuando cambia algo: se fuerza para que muestre el nivel
    const ui = this.scene.get('UI');
    if (ui) ui.hudKey = null;
  }

  // Cápsulas (nichos de la médula) con las demás células: entrar en una te
  // convierte en esa célula antes de empezar la partida
  setupPods(cx, y) {
    const ids = CELL_ORDER.filter((id) => CELLS[id].playable);
    const gap = 36;
    const x0 = cx - ((ids.length - 1) * gap) / 2;
    const style = { fontFamily: '"VT323", monospace', fontSize: '12px', color: '#ffd166', stroke: '#1a0710', strokeThickness: 3 };
    this.podsLabel = this.add.text(cx, y - 32, t('podsLabel'), style).setOrigin(0.5).setDepth(20).setResolution(3);
    // nombre de la célula de la cápsula más cercana (y qué falta para desbloquearla)
    this.podName = this.add
      .text(0, 0, '', { ...style, color: '#fff0f6', align: 'center', wordWrap: { width: 190 } })
      .setOrigin(0.5, 1)
      .setDepth(20)
      .setResolution(3)
      .setVisible(false);
    this.pods = [];
    ids.forEach((id, i) => {
      const x = Math.round(x0 + i * gap);
      const c = CELLS[id];
      const you = id === this.run.cellId;
      const open = isUnlocked(id);
      if (you) this.glowAt(x, y - 4, 0xffd166, 5.9, 0.6, 0.5);
      this.add.image(x, y, 'pod').setDepth(6);
      if (!you) {
        const spr = this.add.sprite(x, y - 4, c.texture, 0).setDepth(6.1);
        if (open) spr.play(`${c.texture}_idle`);
        else spr.setTintFill(0x2a0e18).setAlpha(0.85);
      }
      this.add.sprite(x, y, 'pod_front', 0).setDepth(6.2).play({ key: 'pod_bubbles', startFrame: i % 4 });
      if (!open) this.add.image(x + 6, y + 5, 'lock_icon').setDepth(6.3);
      const z = this.add.zone(x, y + 10, 18, 14);
      this.physics.add.existing(z, true);
      const pod = { id, x, y, you, open, z, blocked: false };
      this.physics.add.overlap(this.player, z, () => {
        if (pod.blocked || this.ending) return;
        pod.blocked = true;
        // la cápsula propia y las bloqueadas solo muestran su letrero (updatePods)
        if (!you && !open) Sfx.ui();
        else if (!you) this.swapCell(id, x, y);
      });
      this.pods.push(pod);
    });
  }

  updatePods() {
    if (!this.pods) return;
    const p = this.player;
    let near = null;
    for (const pod of this.pods) {
      const d = Phaser.Math.Distance.Between(pod.x, pod.y + 6, p.x, p.y);
      if (pod.blocked && d > 34) pod.blocked = false;
      if (d < 40 && (!near || d < near.d)) near = { pod, d };
    }
    if (near) {
      const pod = near.pod;
      const c = CELLS[pod.id];
      this.podName.setText(pod.you ? t('podYou') : pod.open ? L(c.name) : `${L(c.name)} (${t('podLocked')})\n${L(c.unlock.text)}`);
      this.podName.setColor(pod.open ? '#fff0f6' : '#e0a0a8');
      // que no se salga de la sala por los lados
      const half = this.podName.width / 2;
      const r = this.floor.start;
      const x = Phaser.Math.Clamp(pod.x, (r.x + 1) * TILE + half, (r.x + r.w - 1) * TILE - half);
      this.podName.setPosition(x, pod.y - 20).setVisible(true);
    } else this.podName.setVisible(false);
    this.podsLabel.setVisible(!near);
  }

  swapCell(id, x, y) {
    if (this.ending) return;
    this.ending = true;
    const p = this.player;
    Sfx.synergy();
    this.burstFx(p.x, p.y, CELLS[id].podColor || 0xffd166, 18);
    ringBurst(this, x, y - 4, 4, 22, 0xffd166, 320, 12);
    // partida nueva con la otra célula; se conservan el tutorial, los consejos ya vistos y la dificultad
    const run = newRun(id, this.run.tutorial);
    run.tips = this.run.tips;
    run.tutGuided = this.run.tutGuided;
    run.sepsis = this.run.sepsis || 0;
    run.swapFrom = { x, y };
    this.cameras.main.fadeOut(220, 18, 6, 12);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.restart({ run }));
  }

  // Diana de práctica: una bacteria que no muere para probar el daño de cada
  // célula y sus mejoras (muestra el daño por segundo)
  setupPractice(x, y) {
    for (const [r, a] of [[15, 0.45], [10, 0.55], [5, 0.65]]) this.add.image(x, y + 1, makePixelRing(this, r)).setTint(0xd8606e).setAlpha(a).setDepth(0.9);
    const d = this.spawnEnemy('saureus', x, y, this.floor.start, { dummy: true, noReward: true, noDiscover: true });
    d.practice = true;
    d.homeX = x;
    d.homeY = y;
    this.dpsLog = [];
    this.nextDps = 0;
    const style = { fontFamily: '"VT323", monospace', fontSize: '12px', color: '#ffd166', stroke: '#1a0710', strokeThickness: 3 };
    this.add.text(x, y - 20, t('practice'), style).setOrigin(0.5).setDepth(20).setResolution(3);
    this.dpsText = this.add.text(x, y + 19, '', { ...style, color: '#8ee08e' }).setOrigin(0.5).setDepth(20).setResolution(3);
  }

  updatePractice() {
    if (!this.dpsText || this.gt < this.nextDps) return;
    this.nextDps = this.gt + 250;
    const win = 3000;
    this.dpsLog = this.dpsLog.filter(([at]) => this.gt - at < win);
    if (!this.dpsLog.length) {
      this.dpsText.setText('');
      return;
    }
    // ventana de 3 s (o desde el primer golpe, si fue hace menos); ×10 como los números de daño
    const span = Math.max(1000, Math.min(win, this.gt - this.dpsLog[0][0] + 250));
    const sum = this.dpsLog.reduce((a, [, d]) => a + d, 0);
    this.dpsText.setText(`${t('dps')}: ${Math.round((sum * 10 * 1000) / span)}`);
  }

  openCodex() {
    if (this.ending || !this.scene.isActive('Game')) return;
    this.mouseFire = false;
    Controls.reset();
    this.scene.pause();
    this.scene.launch('Codex', { from: 'Game' });
  }

  spawnVendor(x, y, texture, vendor, label, opts = {}) {
    const v = this.physics.add.sprite(x, y, texture, 0).setDepth(7);
    if (this.anims.exists(`${texture}_idle`)) v.play(`${texture}_idle`);
    const r = opts.r ?? 9;
    v.body.setCircle(r, v.width / 2 - r, (opts.bodyY ?? v.height / 2) - r);
    v.body.setImmovable(true);
    v.vendor = vendor;
    v.label = this.add
      .text(x, y - (opts.labelDy ?? 20), label, { fontFamily: '"VT323", monospace', fontSize: '12px', color: opts.color || '#ffd166', stroke: '#1a0710', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(20)
      .setResolution(3);
    this.physics.add.overlap(this.player, v, () => {
      if (v.blocked || this.ending) return;
      v.blocked = true; // no se reabre hasta que te alejes
      if (opts.action) opts.action(v);
      else this.openShop(vendor);
    });
    this.vendors = this.vendors || [];
    this.vendors.push(v);
    return v;
  }

  updateVendors() {
    for (const v of this.vendors || []) {
      if (v.blocked && Phaser.Math.Distance.Between(v.x, v.y, this.player.x, this.player.y) > 36) v.blocked = false;
    }
  }

  openShop(vendor) {
    if (this.ending || !this.scene.isActive('Game')) return;
    if (this.tut) this.tut.shopOpened = true;
    this.mouseFire = false;
    Controls.reset();
    this.scene.pause();
    this.scene.launch('Shop', { vendor });
  }

  // Compra en el ganglio linfático (el precio ya se descontó)
  shopBuy(item) {
    const p = this.player;
    if (item.helper) return this.addHelper(item.helper);
    if (item.id === 'platelets') p.heal(2);
    else if (item.id === 'glucose') p.atp = p.stats.maxAtp;
    else if (item.id === 'membrane') p.armor = p.stats.maxArmor;
    else if (item.id === 'molecule') {
      const pool = this.moleculePool();
      if (pool.length) {
        this.run.molBought = (this.run.molBought || 0) + 1;
        const id = Phaser.Utils.Array.GetRandom(pool);
        p.addUpgrade(id);
        Save.discover(`up_${id}`);
        this.events.emit('toast', `+ ${L(UPGRADES[id].name)}`);
      }
    }
  }

  // moléculas que el jugador aún no tiene y que sirven para su tipo de arma
  moleculePool() {
    const type = this.player.cell.weapon.type;
    return UPGRADE_IDS.filter((id) => !this.run.upgrades.includes(id) && upgradeFits(id, this.run.cellId, type));
  }

  hasHelper(id) {
    return this.run.helpers.includes(id);
  }

  helperLevel(id) {
    return (this.run.helperLv && this.run.helperLv[id]) || 1;
  }

  removeHelperObjs(id) {
    for (const o of this.helperObjs || []) if (o.helper === id) o.destroy();
    this.helperObjs = (this.helperObjs || []).filter((o) => o.helper !== id);
  }

  addHelper(id, fromSave = false) {
    const run = this.run;
    run.helperLv = run.helperLv || {};
    const p = this.player;
    if (!fromSave) {
      if (this.hasHelper(id)) {
        // repetido: sube de nivel
        const lv = this.helperLevel(id);
        if (lv >= HELPER_MAX_LV) return;
        run.helperLv[id] = lv + 1;
        this.floatText(p.x, p.y - 22, `${t('level')} ${lv + 1}`, '#8ee0b0');
        if (id === 'complement') {
          this.removeHelperObjs(id);
          this.addHelper(id, true);
        }
        return;
      }
      // huecos llenos: el nuevo reemplaza al más antiguo
      if (run.helpers.length >= MAX_HELPERS) {
        const old = run.helpers.shift();
        delete run.helperLv[old];
        this.removeHelperObjs(old);
      }
      run.helpers.push(id);
      run.helperLv[id] = 1;
    }
    this.helperObjs = this.helperObjs || [];
    if (id === 'complement') {
      // esferas orbitando: 2, más 1 por nivel
      const n = 1 + this.helperLevel(id);
      for (let i = 0; i < n; i++) {
        const o = this.add.image(p.x, p.y, 'h_orb').setDepth(11);
        o.helper = id;
        o.slot = i;
        o.count = n;
        this.helperObjs.push(o);
      }
      return;
    }
    const tex = HELPERS[id].texture;
    const o = this.add.sprite(p.x, p.y, tex, 0).setDepth(11).play(`${tex}_idle`);
    o.helper = id;
    o.next = this.gt + 1500;
    this.helperObjs.push(o);
  }

  updateHelpers(dt) {
    const objs = this.helperObjs || [];
    if (!objs.length) return;
    const p = this.player;
    const followers = objs.filter((o) => o.helper !== 'complement');
    followers.forEach((o, i) => {
      // siguen al jugador por detrás, uno a cada lado
      const a = Math.atan2(-p.aim.y, -p.aim.x) + (i ? 0.7 : -0.7);
      const tx = p.x + Math.cos(a) * 18;
      const ty = p.y + Math.sin(a) * 18 - 4;
      o.x += (tx - o.x) * Math.min(1, dt * 0.008);
      o.y += (ty - o.y) * Math.min(1, dt * 0.008);
    });
    const room = this.activeRoom;
    const targets = this.enemies.getChildren().filter((e) => e.active && !e.dying && (!room || e.room === room));
    for (const o of objs) {
      if (o.helper === 'complement') {
        const a = this.gt * 0.004 + (o.slot * Math.PI * 2) / (o.count || 2);
        o.x = p.x + Math.cos(a) * 22;
        o.y = p.y + Math.sin(a) * 22;
        for (const e of targets) {
          if (Phaser.Math.Distance.Between(o.x, o.y, e.x, e.y) > e.radius + 4) continue;
          if (this.gt < (e.orbHitAt || 0)) continue;
          e.orbHitAt = this.gt + 400;
          e.takeDamage(2 * p.damageMultiplier(e.def, e.id), 'ally');
        }
        for (const b of this.enemyBullets.getChildren()) {
          if (b.active && Phaser.Math.Distance.Between(o.x, o.y, b.x, b.y) < 6) this.killBullet(b);
        }
      } else if (o.helper === 'dendritic' && this.gt >= o.next && room) {
        o.next = this.gt + [3000, 2200, 1500][this.helperLevel('dendritic') - 1];
        let best = null;
        let bd = 160;
        for (const e of targets) {
          const d = Phaser.Math.Distance.Between(o.x, o.y, e.x, e.y);
          if (d < bd) {
            bd = d;
            best = e;
          }
        }
        if (best) {
          best.opsonize(3000);
          const g = this.add.graphics().setDepth(11);
          g.lineStyle(1, 0xe8c898, 0.9);
          g.lineBetween(o.x, o.y, best.x, best.y);
          this.tweens.add({ targets: g, alpha: 0, duration: 300, onComplete: () => g.destroy() });
        }
      } else if (o.helper === 'mast' && this.gt >= o.next && room) {
        const lv = this.helperLevel('mast');
        const reach = [80, 92, 104][lv - 1];
        const near = targets.filter((e) => Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) < reach);
        if (near.length) {
          o.next = this.gt + [6000, 4800, 3600][lv - 1];
          for (const e of near) {
            e.slowUntil = this.gt + 2000;
            e.slowFactor = 0.5;
          }
          ringBurst(this, p.x, p.y, 6, reach, 0xc48ad6, 450, 11);
          this.floatText(o.x, o.y - 10, this.lang === 'es' ? 'Histamina' : 'Histamine', '#e8b0ff');
        }
      }
    }
  }

  // Portal (vaso linfático) al siguiente piso
  spawnPortal(x, y) {
    const portal = this.physics.add.sprite(x, y, 'portal', 0).setDepth(3).play('portal_spin');
    portal.body.setCircle(8, 4, 4);
    portal.body.setImmovable(true);
    this.glowAt(x, y, 0x4aa3b8, 2.5, 1, 0.9);
    // en la médula ósea ya tiene su letrero fijo ("Entrar a la infección")
    if (!this.isHub) this.floatText(x, y - 22, t('portal'), '#8ee0e0', 4000);
    let used = false;
    this.physics.add.overlap(this.player, portal, () => {
      if (used || this.ending) return;
      // con el tutorial, el portal de la médula se abre al llegar a su paso
      // (antes, empujar el stick hacia arriba en el paso 1 te metía al piso)
      const tut = this.tut;
      if (this.isHub && tut && !tut.done && TUT_STEPS[tut.step]?.id !== 'portal') return;
      used = true;
      this.nextFloor();
    });
  }

  // La sala del jefe permanece sellada hasta que se limpian todas las demás.
  lockBossRoom() {
    const b = this.floor.boss;
    if (!b) return;
    b.locked = true;
    this.setDoorTiles(b.doors, true);
    b.doorSprites = b.doors.map((d) => this.doors.create((d.x + 0.5) * TILE, (d.y + 0.5) * TILE, 'door', DOOR_FRAME[this.tileStyle] || 0).setDepth(4).setTint(0x9a7ad8));
  }

  checkBossUnlock() {
    const b = this.floor.boss;
    if (!b || !b.locked) return;
    if (this.floor.rooms.some((r) => r !== b && !r.cleared)) return;
    b.locked = false;
    this.openDoors(b);
    this.events.emit('toast', t(this.bossFloor ? 'bossOpen' : 'exitOpen'));
    Sfx.boss();
  }

  // Aviso al acercarse a la puerta sellada del jefe
  bossLockHint() {
    const b = this.floor.boss;
    if (!b || !b.locked || this.gt < (this.nextLockHint || 0)) return;
    const p = this.player;
    for (const d of b.doors) {
      if (Phaser.Math.Distance.Between(p.x, p.y, (d.x + 0.5) * TILE, (d.y + 0.5) * TILE) < 40) {
        this.nextLockHint = this.gt + 3500;
        this.floatText(p.x, p.y - 16, t('bossLocked'), '#c9a0ff', 1800);
        this.tip('locked');
        return;
      }
    }
  }

  // Vesícula de citocinas: al tocarla se elige una mejora
  spawnVesicle(x, y) {
    const v = this.physics.add.sprite(x, y, 'vesicle', 0).setDepth(6).play('vesicle_float');
    v.body.setCircle(8, 2, 6);
    v.body.setImmovable(true);
    this.tweens.add({ targets: v, scale: { from: 0, to: 1 }, duration: 300, ease: 'Back.easeOut' });
    const glow = this.glowAt(x, y - 8, 0xff8fb0, 5, 1, 0.85);
    this.floatText(x, y - 24, t('pedestalHint'), '#ffd0ea', 2500);
    let taken = false;
    this.physics.add.overlap(this.player, v, () => {
      if (taken || this.ending) return;
      taken = true;
      this.tweens.killTweensOf(glow);
      glow.destroy();
      this.burstFx(v.x, v.y - 6, 0xff8fb0, 14);
      v.destroy();
      this.offerUpgrades();
    });
  }

  // ------------------------------------------------------------------
  // Objetos
  dropPickup(type, x, y) {
    const it = this.physics.add.sprite(x, y, type, 0).setDepth(6);
    it.play(`${type}_idle`);
    it.kind = type;
    it.body.setCircle(4, 0.5, 0.5);
    it.setScale(0);
    this.tweens.add({ targets: it, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.pickups.add(it);
  }

  updatePickups() {
    const p = this.player;
    for (const it of this.pickups.getChildren()) {
      if (!it.active) continue;
      const d = Phaser.Math.Distance.Between(it.x, it.y, p.x, p.y);
      if (d < 52) this.physics.moveToObject(it, p, 150);
      else it.setVelocity(0, 0);
    }
  }

  collect(it) {
    if (!it.active || it.collected) return;
    it.collected = true;
    const p = this.player;
    if (it.kind === 'protein') {
      this.run.proteins += 1;
      Sfx.pickup();
      it.destroy();
      return;
    }
    if (it.kind === 'glucose') {
      p.addAtp(35);
      this.floatText(p.x, p.y - 14, '+ATP', '#ffe46b');
    } else if (it.kind === 'heal') {
      if (p.hp >= p.stats.maxHp) {
        p.armor = p.stats.maxArmor;
        this.floatText(p.x, p.y - 14, `+${t('armor')}`, '#b8c6e8');
      } else {
        p.heal(1);
        this.floatText(p.x, p.y - 14, '+1', '#ff8fb0');
      }
    }
    Sfx.pickup();
    it.destroy();
  }

  // Sorteo de mejoras con rareza: comunes (6), raras (3) y épicas (1,4). La
  // épica propia de la célula pesa el doble y las que completan una sinergia,
  // un 60% más, para que los combos se descubran jugando.
  rollUpgrades(n) {
    const taken = this.run.upgrades;
    const cellId = this.run.cellId;
    const type = this.player.cell.weapon.type;
    const fits = (id) => upgradeFits(id, cellId, type);
    let pool = UPGRADE_IDS.filter((id) => !taken.includes(id) && fits(id));
    if (pool.length < n) pool = UPGRADE_IDS.filter(fits);
    const weight = (id) => {
      const u = UPGRADES[id];
      let w = RARITY_WEIGHT[u.rarity || 'common'];
      if (u.cell) w *= 2;
      if (synergyCompletedBy(id, taken)) w *= 1.6;
      return w;
    };
    const out = [];
    while (out.length < n && pool.length) {
      const total = pool.reduce((a, id) => a + weight(id), 0);
      let r = Math.random() * total;
      let pick = pool[pool.length - 1];
      for (const id of pool) {
        r -= weight(id);
        if (r <= 0) {
          pick = id;
          break;
        }
      }
      out.push(pick);
      pool = pool.filter((id) => id !== pick);
    }
    return out;
  }

  announceSynergy(sid) {
    if (this.ending) return;
    const syn = SYNERGIES[sid];
    this.events.emit('banner', `★ ${t('synergy')} ★`, `${L(syn.name)}: ${L(syn.effect)}`, 2600);
    Sfx.synergy();
    const p = this.player;
    this.burstFx(p.x, p.y, 0xffd166, 16);
    Save.discover(`syn_${sid}`);
  }

  offerUpgrades() {
    if (this.ending) return;
    const options = this.rollUpgrades(3);
    for (const id of options) Save.discover(`up_${id}`);
    this.mouseFire = false;
    this.scene.pause();
    this.scene.launch('Choice', {
      options,
      taken: this.run.upgrades.slice(),
      cellId: this.run.cellId,
      onPick: (id) => {
        this.player.addUpgrade(id);
        this.scene.resume('Game');
      },
    });
  }

  // ------------------------------------------------------------------
  // Tutorial guiado (ver TUT_STEPS)
  setTutStep(n) {
    const tut = this.tut;
    if (!tut || tut.done || this.ending) return;
    const step = TUT_STEPS[n];
    if (!step) {
      this.finishTutorial(false);
      return;
    }
    tut.step = n;
    let key = step.device ? `tut_${step.id}_${Save.isTouch ? 'touch' : 'pc'}` : `tut_${step.id}`;
    if (step.id === 'marrow' && !(Save.stats.runs > 0 || Save.citos > 0)) key = 'tut_marrow_first';
    let text = t(key);
    if (step.id === 'move') {
      tut.x = this.player.x;
      tut.y = this.player.y;
    }
    if (step.id === 'attack') {
      if (Save.settings.aim === 'auto') text += ` ${t('tut_autoAim')}`;
      const s = this.floor.start;
      tut.dummy = this.spawnEnemy('saureus', (s.cx + 3.5) * TILE, (s.cy + 0.5) * TILE, s, { dummy: true, noReward: true });
    }
    if (step.id === 'skill') tut.skillAt = this.player.skillReadyAt;
    if (step.id === 'dodge') tut.dodged = false;
    Sfx.ui();
    this.events.emit('tutorial', text, n, TUT_STEPS.length, !!step.info);
  }

  // los pasos informativos avanzan al tocar el cuadro del tutorial (o con Enter)
  advanceTutorial() {
    const tut = this.tut;
    if (!tut || tut.done || tut.step < 0 || !TUT_STEPS[tut.step].info) return;
    this.setTutStep(tut.step + 1);
  }

  updateTutorial() {
    const tut = this.tut;
    if (!tut || tut.done || tut.step < 0) return;
    const p = this.player;
    const id = TUT_STEPS[tut.step].id;
    if (TUT_STEPS[tut.step].info && Phaser.Input.Keyboard.JustDown(this.keys.ENTER)) this.advanceTutorial();
    else if (id === 'move' && Phaser.Math.Distance.Between(p.x, p.y, tut.x, tut.y) > 48) this.setTutStep(tut.step + 1);
    else if (id === 'marrow' && tut.shopOpened) this.setTutStep(tut.step + 1);
    else if (id === 'attack' && tut.dummy && !tut.dummy.active) this.setTutStep(tut.step + 1);
    else if (id === 'skill' && p.skillReadyAt !== tut.skillAt) this.setTutStep(tut.step + 1);
    else if (id === 'dodge' && tut.dodged) this.setTutStep(tut.step + 1);
    else if (id === 'rooms' && this.currentRoom !== this.floor.start) this.finishTutorial(false);
    // 'portal' termina al cruzar el portal: el tutorial sigue en el primer piso
  }

  finishTutorial(skipped) {
    const tut = this.tut;
    if (!tut || tut.done) return;
    tut.done = true;
    this.run.tutGuided = true;
    // "Saltar" apaga también los consejos del resto de la partida
    if (skipped) this.run.tutorial = false;
    Save.setTutorialDone();
    if (tut.dummy && tut.dummy.active) tut.dummy.die(true);
    this.events.emit('tutorialEnd', skipped);
    if (!skipped) this.events.emit('toast', t('tutDone'));
  }

  // Consejo de una sola vez por partida (solo con el tutorial activado)
  // Consejos de una vez. Los que dependen de un momento concreto (vesícula,
  // ganglio, portal, jefe...) salen siempre; los demás, como mucho uno cada
  // 25 s: si toca esperar no se marcan como vistos y saldrán la próxima vez.
  tip(id) {
    const run = this.run;
    if (!run.tutorial || this.isHub || this.ending || run.tips[id]) return;
    // solo 6 consejos (vesícula, ganglio, puerta sellada, portal, jefe y memoria):
    // lo demás ya lo explica el tutorial o se entiende jugando
    const urgent = ['vesicle', 'shop', 'exit', 'boss', 'locked'].includes(id);
    if (!urgent && this.gt - (this.lastTipAt ?? -1e9) < 25000) return;
    this.lastTipAt = this.gt;
    run.tips[id] = true;
    this.events.emit('tip', t(`tip_${id}`));
  }

  openPause() {
    this.openOverlay('Pause');
  }

  openOverlay(key) {
    if (this.ending || !this.scene.isActive('Game')) return;
    if (['Choice', 'Pause', 'Debug', 'Shop'].some((k) => this.scene.isActive(k))) return;
    this.mouseFire = false;
    Controls.reset();
    this.scene.pause();
    this.scene.launch(key);
  }

  // ------------------------------------------------------------------
  // Modo de pruebas
  applySpeed() {
    const s = this.cheats.speed;
    this.physics.world.timeScale = 1 / s;
    this.time.timeScale = s;
    this.tweens.timeScale = s;
  }

  debugHeal() {
    const p = this.player;
    p.hp = p.stats.maxHp;
    p.armor = p.stats.maxArmor;
    p.atp = p.stats.maxAtp;
  }

  debugKillRoom() {
    const r = this.activeRoom;
    for (const e of this.enemies.getChildren().slice()) {
      if (e.active && !e.dying && (!r || e.room === r)) e.die();
    }
    // salta las oleadas que falten
    if (r) r.waveIndex = r.waves;
  }

  debugGoBoss() {
    const r = this.activeRoom;
    if (r && r.type !== 'boss') {
      this.debugKillRoom();
      r.pending = 0;
      this.clearRoom(r);
    }
    const b = this.floor.boss;
    if (!b) return; // médula ósea: no hay jefe
    if (b.locked) {
      b.locked = false;
      this.openDoors(b);
    }
    this.player.body.reset((b.cx + 0.5) * TILE, (b.cy + 4.5) * TILE);
  }

  debugNextFloor() {
    if (this.ending) return;
    this.nextFloor();
  }

  // ------------------------------------------------------------------
  // Progresión
  nextFloor() {
    this.ending = true;
    this.run.floor += 1;
    this.run.hp = this.player.hp;
    this.run.atp = this.player.atp;
    if (this.run.floor >= TOTAL_FLOORS) {
      this.finishRun(true);
      return;
    }
    this.cameras.main.fadeOut(500, 18, 6, 12);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.restart({ run: this.run }));
  }

  onPlayerDeath() {
    if (this.ending) return;
    this.ending = true;
    const p = this.player;
    this.burstFx(p.x, p.y, 0xdcb4c8, 30);
    this.tweens.add({ targets: p, scale: 0, alpha: 0, duration: 600 });
    this.time.delayedCall(1400, () => this.finishRun(false));
  }

  finishRun(won) {
    Music.stop();
    if (this.isHub) {
      // salir desde la médula ósea no cuenta como partida
      this.cameras.main.fadeOut(300, 18, 6, 12);
      this.cameras.main.once('camerafadeoutcomplete', () => {
        this.scene.stop('UI');
        this.scene.start('Menu');
      });
      return;
    }
    Save.clearRun();
    const lockedBefore = CELL_ORDER.filter((id) => CELLS[id].playable && !isUnlocked(id));
    const summary = Object.entries(this.run.kills).map(([id, n]) => {
      const before = memoryTier(id);
      return { id, n, before };
    });
    Save.addKills(this.run.kills);
    for (const s of summary) s.after = memoryTier(s.id);
    const sepsis = this.run.sepsis || 0;
    const record = Save.endRun(won, won ? TOTAL_FLOORS : this.run.floor, this.run.elapsed, sepsis);
    const unlocked = lockedBefore.filter((id) => isUnlocked(id));
    // citocinas para la médula ósea: también se ganan al perder
    const totalKills = Object.values(this.run.kills).reduce((a, b) => a + b, 0);
    const bossKills = BOSS_IDS.reduce((a, id) => a + (this.run.kills[id] || 0), 0);
    const floorsDone = won ? TOTAL_FLOORS : Math.max(0, this.run.floor);
    // la dificultad Sepsis da +15% de citocinas por nivel
    const citos = Math.round((totalKills + 14 * floorsDone + 40 * bossKills) * (1 + sepsisReward(sepsis)));
    Save.addCitos(citos);
    Telemetry.endRun(this.run, { won, citos, killedBy: this.player.lastHitBy || null });
    const data = { won, time: this.run.elapsed, kills: summary, floor: this.run.floor, upgrades: this.run.upgrades.slice(), unlocked, citos, record, sepsis, cellId: this.run.cellId, killedBy: won ? null : this.player.lastHitBy || null };
    this.cameras.main.fadeOut(500, 18, 6, 12);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.stop('UI');
      this.scene.start('Result', data);
    });
  }

  // ------------------------------------------------------------------
  // Efectos
  // Decoración del tejido: se dibuja una sola vez, sin colisiones.
  scatterDecor() {
    const f = this.floor;
    const B = Phaser.Math.Between;
    // zonas: 6 marcos cada una (0-17); médula: 18-23; ganglio linfático: folículos, vénulas y fibras (24-26)
    const base = this.isHub ? 18 : this.zone * 6;
    const bigBase = BIG_DECOR[this.tileStyle] ?? 0;
    const small = (node) => (node ? 24 + B(0, 2) : base + B(0, 5));
    for (const r of f.rooms) {
      // el ganglio es otro tejido: su suelo azulado con folículos va en drawFloorStains
      const node = r.type === 'shop';
      // 1 o 2 estructuras grandes del órgano (folículo piloso, cripta, capilar...),
      // lejos del centro de la sala, donde aparecen la célula, el portal o la vesícula
      if (!node && r.w >= 12 && r.h >= 10) {
        const nBig = r.type === 'boss' || this.isHub ? 1 : B(1, 2);
        const spots = [];
        // en la médula ósea va en la esquina libre (las demás tienen cápsulas, diana y vendedores)
        if (this.isHub) {
          spots.push([r.cx + 8, r.cy + 2]);
          this.add.image((r.cx + 8.5) * TILE, (r.cy + 2.5) * TILE, 'decor_big', bigBase + B(0, 1)).setDepth(0.8).setFlipX(Math.random() < 0.5);
        }
        for (let tries = 0; spots.length < nBig && tries < 12; tries++) {
          const tx = B(r.x + 3, r.x + r.w - 4);
          const ty = B(r.y + 3, r.y + r.h - 4);
          if (Math.abs(tx - r.cx) < 4 && Math.abs(ty - r.cy) < 3) continue;
          if (spots.some(([x, y]) => Math.abs(x - tx) < 4 && Math.abs(y - ty) < 4)) continue;
          spots.push([tx, ty]);
          this.add
            .image((tx + 0.5) * TILE, (ty + 0.5) * TILE, 'decor_big', bigBase + B(0, 1))
            .setDepth(0.8)
            .setFlipX(Math.random() < 0.5);
        }
      }
      // grupos de 2 a 4 detalles pequeños, juntos y con desplazamientos sueltos
      const groups = Math.max(1, Math.floor((r.w * r.h) / (node ? 40 : 60)));
      for (let g = 0; g < groups; g++) {
        const gx = B(r.x + 2, r.x + r.w - 3);
        const gy = B(r.y + 2, r.y + r.h - 3);
        const main = small(node);
        const n = B(2, 4);
        for (let i = 0; i < n; i++) {
          const tx = gx + B(-1, 1);
          const ty = gy + B(-1, 1);
          if (!f.isFloor(tx, ty) || !f.isFloor(tx, ty - 1)) continue;
          const frame = Math.random() < 0.6 ? main : small(node);
          this.add
            .image(Math.round((tx + 0.5) * TILE + B(-5, 5)), Math.round((ty + 0.5) * TILE + B(-5, 5)), 'decor', frame)
            .setDepth(1)
            .setAlpha(0.9)
            // solo giros rectos y volteos: un ángulo cualquiera deforma los píxeles
            .setAngle(frame % 6 === 2 || frame % 6 === 3 ? Phaser.Math.RND.pick([0, 90]) : 0)
            .setFlipX(Math.random() < 0.5);
        }
      }
    }
  }

  // Un ganglio linfático es un órgano lleno de linfocitos que recorren a las
  // dendríticas buscando su antígeno: unos cuantos pasean por la sala (decorado).
  nodeLymphocytes(room) {
    const cx = (room.cx + 0.5) * TILE;
    const cy = (room.cy + 0.5) * TILE;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const d = 30 + (i % 3) * 14;
      let fr = i % 2;
      const l = this.add.sprite(cx + Math.cos(a) * d, cy - TILE + Math.sin(a) * d * 0.7, 'lympho', fr).setDepth(2).setAlpha(0.85);
      this.tweens.add({
        targets: l,
        x: l.x + Phaser.Math.Between(-18, 18),
        y: l.y + Phaser.Math.Between(-12, 12),
        duration: Phaser.Math.Between(1800, 3200),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
        onYoyo: () => l.setFrame((fr = 1 - fr)),
      });
    }
  }

  // Animación de una célula jugable: reposo o migración (lamelipodio delante).
  // Mira hacia donde se mueve; quieta, hacia donde apunta.
  animateCell(s, tex, faceX = 0) {
    const v = s.body.velocity;
    const moving = v.x * v.x + v.y * v.y > 100;
    s.play(`${tex}_${moving ? 'move' : 'idle'}`, true);
    const fx = moving && Math.abs(v.x) > 8 ? v.x : faceX;
    if (Math.abs(fx) > 0.05) s.setFlipX(fx < 0);
  }

  // Sombras bajo las células para que "floten" sobre el tejido. Se redondean a
  // píxeles enteros para que no tiemblen.
  drawShadows() {
    const g = this.shadowG;
    if (!g || !g.active) return;
    g.clear();
    g.fillStyle(0x000000, 0.28);
    const R = Math.round;
    const p = this.player;
    if (p && p.active && !p.dead && p.alpha > 0.5) {
      const r = p.cell.bodyRadius || 5;
      g.fillEllipse(R(p.x), R(p.y + r + 1), r * 2 + 1, 4);
    }
    // acompañantes: sombra verde de aliado (se distinguen de los microbios)
    for (const o of this.helperObjs || []) {
      if (!o.active || o.helper === 'complement') continue;
      g.fillStyle(0x6ad08a, 0.55);
      g.fillEllipse(R(o.x), R(o.y + 6), 11, 4);
      g.fillStyle(0x000000, 0.28);
    }
    for (const e of this.enemies.getChildren()) {
      if (!e.active || e.alpha < 0.5) continue;
      const w = Math.max(6, e.radius * 2.2);
      g.fillEllipse(R(e.x), R(e.y + e.radius + 1), w, Math.max(3, w * 0.3));
    }
    for (const c of this.allies) if (c.active) g.fillEllipse(R(c.x), R(c.y + 5), 9, 3);
  }

  // Sombra que proyectan los muros sobre el suelo (luz desde arriba a la
  // izquierda): franja oscura bajo la cara del muro y a su derecha.
  drawWallShadows() {
    const f = this.floor;
    const g = this.add.graphics().setDepth(0.5);
    const solid = (x, y) => !f.isFloor(x, y);
    for (let y = 0; y < f.tiles.length; y++) {
      for (let x = 0; x < f.tiles[y].length; x++) {
        if (!f.isFloor(x, y)) continue;
        const px = x * TILE;
        const py = y * TILE;
        if (solid(x, y - 1)) {
          g.fillStyle(0x000000, 0.26);
          g.fillRect(px, py, TILE, 2);
          g.fillStyle(0x000000, 0.13);
          g.fillRect(px, py + 2, TILE, 2);
        }
        if (solid(x - 1, y)) {
          g.fillStyle(0x000000, 0.18);
          g.fillRect(px, py + (solid(x, y - 1) ? 4 : 0), 2, TILE - (solid(x, y - 1) ? 4 : 0));
        }
      }
    }
  }

  // Halo de luz aditivo con un latido suave (portal, vesícula, destellos).
  glowAt(x, y, tint, depth, scale = 1, alpha = 0.8, pulse = true) {
    const g = this.add.image(Math.round(x), Math.round(y), 'glow').setTint(tint).setDepth(depth).setScale(scale).setAlpha(alpha);
    g.setBlendMode(Phaser.BlendModes.ADD);
    if (pulse) this.tweens.add({ targets: g, alpha: alpha * 0.45, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return g;
  }

  burstFx(x, y, color, count = 10) {
    // destello breve
    const flash = this.glowAt(x, y, color, 12, count > 16 ? 1 : 0.5, 1, false);
    this.tweens.add({ targets: flash, alpha: 0, duration: 220, onComplete: () => flash.destroy() });
    // anillo de lisis (la membrana se rompe)
    ringBurst(this, x, y, 3, Math.round(8 + count * 0.4), color, 260, 12, false);
    const em = this.add.particles(x, y, 'pixel', {
      speed: { min: 30, max: 110 },
      lifespan: { min: 250, max: 550 },
      scale: { start: 1, end: 0 },
      // fragmentos de membrana del color de la célula y algunos más claros
      tint: [color, color, 0xffffff],
      emitting: false,
    });
    em.setDepth(12);
    em.explode(count);
    this.time.delayedCall(700, () => em.destroy());
  }

  puff(x, y, color) {
    const em = this.add.particles(x, y, 'pixel', {
      speed: { min: 10, max: 40 },
      lifespan: 180,
      scale: { start: 0.8, end: 0 },
      tint: color,
      emitting: false,
    });
    em.setDepth(12);
    em.explode(3);
    this.time.delayedCall(250, () => em.destroy());
  }

  showDamage(x, y, dmg, burn = false) {
    // números enteros (×10) para que se lean de un vistazo; los golpes
    // fuertes salen más grandes y en amarillo
    const v = Math.max(1, Math.round(dmg * 10));
    const big = dmg >= 3;
    const txt = this.add
      .text(x + Phaser.Math.Between(-3, 3), y, `${v}`, {
        fontFamily: '"Press Start 2P", monospace',
        fontSize: big ? '10px' : '8px',
        color: burn ? '#8ee0ff' : big ? '#ffe46b' : '#ffffff',
        stroke: '#1a0710',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(30)
      .setResolution(2);
    this.tweens.add({ targets: txt, y: y - 12, alpha: 0, duration: 450, onComplete: () => txt.destroy() });
  }

  floatText(x, y, text, color = '#ffffff', duration = 900) {
    const txt = this.add
      .text(x, y, text, {
        fontFamily: '"VT323", monospace',
        fontSize: '12px',
        color,
        stroke: '#1a0710',
        strokeThickness: 3,
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(31)
      .setResolution(3);
    this.tweens.add({ targets: txt, y: y - 14, alpha: { from: 1, to: 0 }, ease: 'Quad.easeIn', duration, onComplete: () => txt.destroy() });
  }
}
