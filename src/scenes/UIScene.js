import Phaser from 'phaser';
import { Controls } from '../systems/controls.js';
import { Save } from '../systems/storage.js';
import { t, L, N } from '../systems/i18n.js';
import { ENEMIES } from '../data/enemies.js';
import { floorLabel, BOSS_IDS } from '../data/zones.js';
import { FONT_TITLE, FONT_BODY, COLORS, drawPanel } from '../systems/ui.js';
import { Sfx } from '../systems/sfx.js';

// HUD + controles táctiles. Corre en paralelo a la escena de juego.
// ficha de "nuevo patógeno": ancho del texto y lado del recuadro del icono
// (los jefes llevan un recuadro más grande para lucirse)
const DISC_TEXT = 292;
const DISC_ICON = 56;
const DISC_ICON_BOSS = 120;

export class UIScene extends Phaser.Scene {
  constructor() {
    super('UI');
  }

  create() {
    this.gs = this.scene.get('Game');
    this.input.addPointer(3);
    this.touchEnabled = Save.isTouch;
    this.touches = { move: null, aim: null };
    this.discoverQueue = [];

    this.vignette = this.add.image(0, 0, 'vignette').setOrigin(0).setDepth(-10).setAlpha(0.9);
    this.hud = this.add.graphics();
    this.mini = this.add.graphics();
    this.bossG = this.add.graphics();
    // flechas en el borde hacia los enemigos que quedan fuera de la cámara
    this.offG = this.add.graphics().setDepth(-1);
    this.tg = this.add.graphics();
    this.icons = [
      this.add.image(0, 0, 'icon_heart').setScale(2).setOrigin(0),
      this.add.image(0, 0, 'icon_armor').setScale(2).setOrigin(0),
      this.add.image(0, 0, 'icon_atp').setScale(2).setOrigin(0),
    ];
    // números del HUD con la fuente legible (la pixelada de 8 px era muy pequeña en celular)
    const num = { fontFamily: FONT_BODY, fontSize: '22px', color: COLORS.text };
    // valores numéricos sobre las barras (como "7/8"), fáciles de leer de un vistazo
    const barNum = { fontFamily: FONT_BODY, fontSize: '20px', color: '#ffffff', stroke: '#12060c', strokeThickness: 4 };
    this.hpText = this.add.text(0, 0, '', barNum).setOrigin(0.5);
    this.armorText = this.add.text(0, 0, '', barNum).setOrigin(0.5);
    this.atpText = this.add.text(0, 0, '', barNum).setOrigin(0.5);
    this.protIcon = this.add.image(18, 82, 'protein', 0).setScale(2).setOrigin(0, 0.5);
    this.protText = this.add.text(42, 71, '', { ...num, color: '#a8e08a' });
    this.floorText = this.add.text(0, 0, '', { ...num, color: COLORS.textDim, stroke: '#12060c', strokeThickness: 4 }).setOrigin(1, 0);
    this.skillText = this.add.text(0, 0, '', { fontFamily: FONT_BODY, fontSize: '24px', color: COLORS.text });
    this.bossName = this.add.text(0, 0, '', { fontFamily: FONT_BODY, fontSize: '22px', color: '#ffd0d0' }).setOrigin(0.5, 1);
    this.bannerTitle = this.add.text(0, 0, '', { fontFamily: FONT_TITLE, fontSize: '16px', color: COLORS.gold, align: 'center', stroke: '#12060c', strokeThickness: 6 }).setOrigin(0.5).setAlpha(0).setDepth(5);
    this.bannerSub = this.add.text(0, 0, '', { fontFamily: FONT_BODY, fontSize: '26px', color: COLORS.text, align: 'center', stroke: '#12060c', strokeThickness: 5 }).setOrigin(0.5).setAlpha(0).setDepth(5);
    this.toast = this.add.text(0, 0, '', { fontFamily: FONT_TITLE, fontSize: '12px', color: COLORS.green, stroke: '#12060c', strokeThickness: 4 }).setOrigin(0.5).setAlpha(0);
    this.hint = this.add.text(0, 0, '', { fontFamily: FONT_BODY, fontSize: '22px', color: COLORS.textDim, align: 'center', stroke: '#12060c', strokeThickness: 4 }).setOrigin(0.5, 1).setAlpha(0);

    // ficha de "nuevo patógeno"
    this.disc = this.add.container(0, 0).setAlpha(0);
    this.discG = this.add.graphics();
    this.discTitle = this.add.text(12, 8, '', { fontFamily: FONT_TITLE, fontSize: '10px', color: COLORS.gold });
    // el texto ocupa la columna izquierda; el icono va en su recuadro a la derecha
    this.discName = this.add.text(12, 24, '', { fontFamily: FONT_BODY, fontSize: '24px', color: COLORS.text, fontStyle: 'italic', wordWrap: { width: DISC_TEXT } });
    this.discBody = this.add.text(12, 50, '', { fontFamily: FONT_BODY, fontSize: '21px', color: COLORS.textDim, wordWrap: { width: DISC_TEXT } });
    this.discIcon = this.add.image(300, 30, 'saureus').setScale(3);
    this.disc.add([this.discG, this.discTitle, this.discName, this.discBody, this.discIcon]);

    // panel del tutorial y de los consejos
    //  'step': paso guiado (avanza al hacer la acción) · 'info': avanza al tocar el cuadro
    //  'tip':  consejo de una vez; se cierra solo o al tocarlo
    this.tutPanel = this.add.container(0, 0).setVisible(false);
    this.tutG = this.add.graphics();
    this.tutTitle = this.add.text(14, 10, '', { fontFamily: FONT_TITLE, fontSize: '10px', color: COLORS.gold });
    this.tutText = this.add.text(14, 28, '', { fontFamily: FONT_BODY, fontSize: '24px', color: COLORS.text, wordWrap: { width: 400 } });
    this.tutHint = this.add.text(14, 0, '', { fontFamily: FONT_BODY, fontSize: '21px', color: COLORS.gold, wordWrap: { width: 400 } });
    this.tutSkip = this.add.text(0, 8, '', { fontFamily: FONT_TITLE, fontSize: '10px', color: COLORS.textDim }).setOrigin(1, 0);
    this.tutPanel.add([this.tutG, this.tutTitle, this.tutText, this.tutHint, this.tutSkip]);
    this.tutMode = null;
    this.tipQueue = [];
    // el cuadro entero se puede tocar (continuar / cerrar); "Saltar" va encima
    this.tutZone = this.add.zone(0, 0, 10, 10).setOrigin(0).setInteractive({ useHandCursor: true });
    this.tutZone.on('pointerup', () => this.onTutTap());
    this.tutZone.disableInteractive();
    this.tutSkipZone = this.add.zone(0, 0, 90, 34).setOrigin(0).setInteractive({ useHandCursor: true });
    this.tutSkipZone.on('pointerdown', () => this.onTutSkip());
    this.tutSkipZone.disableInteractive();

    // botón de pausa
    this.pauseZone = this.add.zone(0, 0, 40, 40).setOrigin(0).setInteractive({ useHandCursor: true });
    // botón del modo de pruebas (solo si está activado en Ajustes)
    this.debugZone = this.add.zone(0, 0, 40, 40).setOrigin(0).setInteractive({ useHandCursor: true });
    this.debugZone.on('pointerdown', () => {
      Controls.debugQueued = true;
    });
    this.syncDebugZone();
    this.pauseZone.on('pointerdown', () => {
      Controls.pauseQueued = true;
    });

    this.layout();
    const onResize = () => this.layout();
    this.scale.on('resize', onResize);

    // eventos de la escena de juego
    const on = (ev, fn) => {
      this.gs.events.on(ev, fn, this);
      this.events.once('shutdown', () => this.gs.events.off(ev, fn, this));
    };
    on('banner', this.showBanner);
    on('hint', this.showHint);
    on('toast', this.showToast);
    on('tutorial', this.showTutorial);
    on('tip', this.showTip);
    on('tutorialEnd', (skipped) => {
      if (skipped) this.tipQueue = [];
      this.hideTutPanel();
    });
    // al cambiar de piso, lo que hubiera en el cuadro ya no aplica
    const onFloor = () => {
      this.tipQueue = [];
      if (this.tutMode) this.hideTutPanel();
    };
    this.events.on('floorchanged', onFloor);
    this.events.once('shutdown', () => this.events.off('floorchanged', onFloor));
    // Durante el combate solo sale un aviso de una línea; la ficha completa
    // espera a que se limpie la sala para no tapar la pelea.
    this.discMini = this.add.text(14, 106, '', { fontFamily: FONT_BODY, fontSize: '22px', color: COLORS.gold, stroke: '#12060c', strokeThickness: 4 }).setAlpha(0);
    on('discover', (id) => {
      this.discoverQueue.push(id);
      if (this.inCombat()) {
        this.discMini.setText(`★ ${t('newPathogenShort')} ${N(ENEMIES[id])}`);
        this.tweens.killTweensOf(this.discMini);
        this.discMini.setAlpha(0);
        this.tweens.add({ targets: this.discMini, alpha: 1, duration: 200, hold: 2600, yoyo: true });
      }
      if (!this.discBusy) this.nextDiscover();
    });
    this.events.once('shutdown', () => {
      this.scale.off('resize', onResize);
      Controls.reset();
    });

    // controles táctiles
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);
  }

  layout() {
    const W = this.scale.width;
    const H = this.scale.height;
    this.vignette.setDisplaySize(W, H);
    this.W = W;
    this.H = H;
    const x0 = 14;
    const y0 = 12;
    this.icons[0].setPosition(x0, y0);
    this.icons[1].setPosition(x0, y0 + 22);
    this.icons[2].setPosition(x0, y0 + 44);
    this.hpText.setPosition(36 + 92, 14 + 8);
    this.armorText.setPosition(36 + 92, 36 + 8);
    this.atpText.setPosition(36 + 92, 58 + 8);
    this.hudKey = null;
    this.miniKey = null;
    this.floorText.setPosition(W - 14, 114);
    this.skillText.setPosition(16, H - 44);
    this.bossName.setPosition(W / 2, H - 46);
    this.bannerTitle.setPosition(W / 2, H * 0.24);
    this.bannerSub.setPosition(W / 2, H * 0.24 + 32);
    this.toast.setPosition(W / 2, H * 0.36);
    this.hint.setPosition(W / 2, H - 70);
    this.disc.setPosition(14, 106);
    this.pauseZone.setPosition(W - 154 - 50, 10);
    this.debugZone.setPosition(W - 154 - 100, 10);
    // tamaño de los controles táctiles (Ajustes → Tamaño de controles)
    const k = Save.settings.stickSize === 'large' ? 1.4 : 1;
    this.stickSize = Save.settings.stickSize;
    this.stickPosKey = `${Save.settings.stickX},${Save.settings.stickY}`;
    this.stickR = 50 * k;
    this.knobR = 22 * k;
    // posición del joystick fijo: la elegida en Ajustes → Ajustar, o la de fábrica
    const sxs = Save.settings.stickX;
    this.stickHome =
      sxs != null
        ? {
            x: Phaser.Math.Clamp(sxs * W, this.stickR + 10, W * 0.45),
            y: Phaser.Math.Clamp(Save.settings.stickY * H, 150 + this.stickR, H - this.stickR - 10),
          }
        : { x: 70 + this.stickR, y: H - 60 - this.stickR };
    const ar = 52 * k;
    const sr = 34 * k;
    this.btnAttack = { x: W - 52 - ar, y: H - 52 - ar, r: ar };
    this.btnSkill = { x: W - 52 - ar * 2 - sr - 16, y: H - 28 - sr, r: sr };
    if (this.tutMode && this.tutArgs) this.renderTutPanel(...this.tutArgs, false);
  }

  // ---------------------------------------------------------------
  // Controles táctiles
  gameRunning() {
    return this.scene.isActive('Game');
  }

  onDown(p) {
    if (!p.wasTouch) return;
    this.touchEnabled = true;
    Sfx.unlock();
    if (!this.gameRunning()) return;
    const W = this.W;
    if (p.x > (Save.settings.debug ? this.debugZone.x : this.pauseZone.x) - 6 && p.y < 60) return;
    // los pasos del tutorial se tocan; los consejos dejan pasar el toque al
    // joystick (solo la × los cierra)
    const r = this.tutPanel.visible && this.tutMode !== 'tip' && this.tutRect;
    if (r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return;
    const sk = this.tutMode === 'tip' && this.tutRect;
    if (sk && p.x >= sk.x + sk.w - 44 && p.x <= sk.x + sk.w && p.y >= sk.y && p.y <= sk.y + 34) return;
    if (Phaser.Math.Distance.Between(p.x, p.y, this.btnSkill.x, this.btnSkill.y) < this.btnSkill.r + 10) {
      Controls.skillQueued = true;
      this.skillFlash = 150;
      return;
    }
    if (p.x < W * 0.45) {
      if (this.touches.move == null) {
        // fijo: el centro del joystick no se mueve; flotante: aparece donde tocas
        const fixed = Save.settings.stickMode === 'fixed';
        const bx = fixed ? this.stickHome.x : p.x;
        const by = fixed ? this.stickHome.y : p.y;
        this.touches.move = { id: p.id, bx, by, x: p.x, y: p.y };
        if (fixed) this.onMove(p);
      }
    } else if (this.touches.aim == null) {
      this.touches.aim = { id: p.id, bx: p.x, by: p.y, x: p.x, y: p.y };
      Controls.touchFire = true;
      Controls.touchAimActive = false;
    }
  }

  onMove(p) {
    const m = this.touches.move;
    if (m && m.id === p.id) {
      m.x = p.x;
      m.y = p.y;
      let dx = p.x - m.bx;
      let dy = p.y - m.by;
      const d = Math.hypot(dx, dy);
      const R = this.stickR;
      // en modo flotante, el stick "persigue" al dedo si se aleja demasiado
      if (Save.settings.stickMode !== 'fixed' && d > R * 1.4) {
        m.bx = p.x - (dx / d) * R * 1.4;
        m.by = p.y - (dy / d) * R * 1.4;
        dx = p.x - m.bx;
        dy = p.y - m.by;
      }
      const raw = Math.min(1, Math.hypot(dx, dy) / R);
      const a = Math.atan2(dy, dx);
      // zona muerta pequeña y velocidad máxima con el 60% del recorrido
      const k = raw < 0.1 ? 0 : Math.min(1, (raw - 0.1) / 0.5);
      Controls.touchMoveX = k ? Math.cos(a) * k : 0;
      Controls.touchMoveY = k ? Math.sin(a) * k : 0;
    }
    const s = this.touches.aim;
    if (s && s.id === p.id) {
      s.x = p.x;
      s.y = p.y;
      const dx = p.x - s.bx;
      const dy = p.y - s.by;
      const d = Math.hypot(dx, dy);
      if (d > 12) {
        Controls.touchAimActive = true;
        Controls.touchAimX = dx / d;
        Controls.touchAimY = dy / d;
      }
    }
  }

  onUp(p) {
    if (this.touches.move && this.touches.move.id === p.id) {
      this.touches.move = null;
      Controls.touchMoveX = 0;
      Controls.touchMoveY = 0;
    }
    if (this.touches.aim && this.touches.aim.id === p.id) {
      this.touches.aim = null;
      Controls.touchFire = false;
      Controls.touchAimActive = false;
    }
  }

  // ---------------------------------------------------------------
  syncDebugZone() {
    const on = !!Save.settings.debug;
    if (this.debugOn === on) return;
    this.debugOn = on;
    this.debugZone.setVisible(on);
    if (on) this.debugZone.setInteractive({ useHandCursor: true });
    else this.debugZone.disableInteractive();
  }

  update(_t, dt) {
    this.syncDebugZone();
    if (this.stickSize !== Save.settings.stickSize || this.stickPosKey !== `${Save.settings.stickX},${Save.settings.stickY}`) this.layout();
    const gs = this.gs;
    if (!gs || !gs.player) return;
    if (!this.gameRunning() && (this.touches.move || this.touches.aim)) {
      this.touches = { move: null, aim: null };
      Controls.reset();
    }
    if (this.tutMode === 'tip' && this.gameRunning()) {
      // si hay más consejos esperando, este dura menos para que no lleguen tarde
      this.tipLeft -= dt * (this.tipQueue.length ? 1.7 : 1);
      if (this.tipLeft <= 0) this.hideTutPanel();
    }
    this.drawHud();
    this.drawMinimap();
    this.drawBoss();
    this.drawOffscreen();
    this.drawTouch(dt);
  }

  drawHud() {
    const p = this.gs.player;
    const s = p.stats;
    const g = this.hud;
    // solo se redibuja cuando cambia algún valor (ahorra trabajo en celulares)
    const hp = Math.max(0, Math.ceil(p.hp));
    const atp = Math.floor(p.atp);
    const key = `${hp}/${s.maxHp}|${p.armor}/${s.maxArmor}|${atp}/${s.maxAtp}`;
    if (key !== this.hudKey) {
      this.hudKey = key;
      g.clear();
      drawPanel(g, 6, 6, 224, 92, { alpha: 0.75 });
      const x = 36;
      const w = 184;
      const bar = (y, v, max, fill, back) => {
        g.fillStyle(0x12060c, 1);
        g.fillRect(x - 2, y - 2, w + 4, 20);
        g.fillStyle(back, 1);
        g.fillRect(x, y, w, 16);
        const fw = max > 0 ? Math.round((w * Math.max(0, Math.min(v, max))) / max) : 0;
        if (fw > 0) {
          g.fillStyle(fill, 1);
          g.fillRect(x, y, fw, 16);
          g.fillStyle(0xffffff, 0.28);
          g.fillRect(x, y, fw, 3);
          g.fillStyle(0x000000, 0.22);
          g.fillRect(x, y + 13, fw, 3);
        }
        // marcas de cada punto (vida y membrana se cuentan en unidades)
        if (max > 1 && max <= 24) {
          g.fillStyle(0x12060c, 0.55);
          for (let i = 1; i < max; i++) g.fillRect(x + Math.round((w * i) / max) - 1, y, 2, 16);
        }
      };
      bar(14, hp, s.maxHp, 0xe0405c, 0x3a1220);
      bar(36, p.armor, s.maxArmor, 0x9aa8cc, 0x262a3a);
      bar(58, atp, s.maxAtp, 0xf0b93a, 0x3a2a10);
      this.hpText.setText(`${hp}/${s.maxHp}`);
      this.armorText.setText(`${p.armor}/${s.maxArmor}`);
      this.atpText.setText(`${atp}/${s.maxAtp}`);
    }
    // fila 4: proteínas (en la médula ósea, citocinas)
    this.protText.setText(this.gs.isHub ? `${t('citos')}: ${Save.citos}` : `${this.gs.run.proteins}`);
    // con proteínas para un acompañante, el número se pone dorado y late: ¡ve al ganglio!
    const rich = !this.gs.isHub && this.gs.run.proteins >= 35;
    if (rich !== this.protRich) {
      this.protRich = rich;
      this.protText.setColor(rich ? COLORS.gold : '#a8e08a');
    }
    this.protText.setAlpha(rich ? 0.7 + 0.3 * Math.sin(this.time.now * 0.006) : 1);
    this.floorText.setText(this.gs.isHub ? t('marrow') : `${t('floor')} ${floorLabel(this.gs.floorIndex)}`);
    this.protIcon.setVisible(!this.gs.isHub);

    // indicador de habilidad (teclado)
    const gt = this.gs.gt;
    const cd = Math.max(0, p.skillReadyAt - gt);
    const ready = cd <= 0 && p.atp >= s.skillCost;
    if (!this.touchEnabled) {
      this.skillText.setVisible(true);
      const key = t('spaceKey');
      this.skillText.setText(`${key} ${L(p.cell.skill.short)} ${ready ? '' : cd > 0 ? `· ${(cd / 1000).toFixed(1)}s` : `· ${s.skillCost} ATP`}`);
      this.skillText.setColor(ready ? COLORS.blue : COLORS.textDim);
    } else this.skillText.setVisible(false);
  }

  drawMinimap() {
    const f = this.gs.floor;
    const g = this.mini;
    // se redibuja solo cuando cambia algo del mapa
    const key = `${this.W}x${this.H}|${Save.settings.debug ? 1 : 0}|${f.rooms.indexOf(this.gs.currentRoom)}|${f.rooms.map((r) => (r.visited ? 2 : r.known ? 1 : 0)).join('')}`;
    if (key === this.miniKey) return;
    this.miniKey = key;
    g.clear();
    const cw = 22;
    const ch = 14;
    const gap = 6;
    const ox = this.W - 14 - 5 * (cw + gap) + gap;
    const oy = 12;
    drawPanel(g, ox - 8, oy - 6, 5 * (cw + gap) - gap + 16, 5 * (ch + gap) - gap + 12, { alpha: 0.6 });
    const pos = (r) => [ox + r.gx * (cw + gap), oy + r.gy * (ch + gap)];
    const shown = (r) => r.visited || r.known;
    // pasillos de 2 px desde las salas visitadas hacia todas sus vecinas
    g.fillStyle(0xb0606f, 1);
    for (const r of f.rooms) {
      if (!r.visited) continue;
      for (const id of r.links) {
        const o = f.rooms[id];
        const [ax, ay] = pos(r);
        const [bx, by] = pos(o);
        const x0 = Math.min(ax, bx) + cw / 2 - 1;
        const y0 = Math.min(ay, by) + ch / 2 - 1;
        g.fillRect(x0, y0, Math.abs(bx - ax) + 2, Math.abs(by - ay) + 2);
      }
    }
    // Salas con borde de 2 px: con escalas no enteras (pantallas 720p, por
    // ejemplo) las líneas de 1 px desaparecían en algunos lados.
    for (const r of f.rooms) {
      if (!shown(r)) continue;
      const [x, y] = pos(r);
      const cur = r === this.gs.currentRoom;
      g.fillStyle(r.visited ? 0xe0a0a3 : 0x9a4a5c, 1);
      g.fillRect(x, y, cw, ch);
      let fill = r.visited ? 0x6e2c3b : 0x3a1424;
      if (cur) fill = 0xc7787f;
      g.fillStyle(fill, 1);
      g.fillRect(x + 2, y + 2, cw - 4, ch - 4);
      if (r.type === 'boss') {
        // rojo: jefe · cian: salida (portal) en pisos sin jefe
        g.fillStyle(this.gs.bossFloor ? 0xff3b3b : 0x8ee0e0, 1);
        g.fillRect(x + cw / 2 - 3, y + ch / 2 - 3, 6, 6);
      } else if (r.type === 'treasure') {
        g.fillStyle(0xffd166, 1);
        g.fillRect(x + cw / 2 - 2, y + ch / 2 - 2, 4, 4);
      } else if (r.type === 'shop') {
        g.fillStyle(0x8ee0b0, 1);
        g.fillRect(x + cw / 2 - 2, y + ch / 2 - 2, 4, 4);
      }
      if (cur) {
        g.fillStyle(0xffffff, 1);
        g.fillRect(x + cw / 2 - 2, y + ch / 2 - 2, 4, 4);
      }
    }
    // botón de pausa (a la izquierda del minimapa)
    const px = this.pauseZone.x;
    const py = this.pauseZone.y;
    drawPanel(g, px, py, 40, 40, { alpha: 0.8 });
    g.fillStyle(0xf4d8e0, 1);
    g.fillRect(px + 13, py + 11, 5, 18);
    g.fillRect(px + 22, py + 11, 5, 18);
    if (Save.settings.debug) {
      // matraz de laboratorio
      const dx = this.debugZone.x;
      const dy = this.debugZone.y;
      drawPanel(g, dx, dy, 40, 40, { alpha: 0.8, border: 0x8ee0b0 });
      g.fillStyle(0x8ee0b0, 1);
      g.fillRect(dx + 17, dy + 9, 6, 9);
      g.fillTriangle(dx + 11, dy + 31, dx + 29, dy + 31, dx + 20, dy + 15);
      g.fillStyle(0x2a0f1c, 1);
      g.fillRect(dx + 15, dy + 7, 10, 3);
    }
  }

  // En el celular la cámara se acerca y parte de la sala queda fuera: una
  // flecha en el borde señala a cada enemigo que no se ve (la del jefe, más grande).
  drawOffscreen() {
    const g = this.offG;
    g.clear();
    const gs = this.gs;
    const room = gs.currentRoom;
    if (!room || !room.active || gs.player.dead) return;
    const cam = gs.cameras.main;
    const v = cam.worldView;
    const z = cam.zoom;
    const W = this.W;
    const H = this.H;
    const cx = W / 2;
    const cy = H / 2;
    const m = 18;
    const list = [];
    for (const e of gs.enemies.getChildren()) {
      if (!e.active || e.dying || e.room !== room || !e.visible || e.alpha < 0.5) continue;
      const sx = (e.x - v.x) * z;
      const sy = (e.y - v.y) * z;
      if (sx > -4 && sx < W + 4 && sy > -4 && sy < H + 4) continue;
      list.push({ e, sx, sy, d: (sx - cx) ** 2 + (sy - cy) ** 2 });
    }
    list.sort((a, b) => a.d - b.d);
    const pulse = 0.65 + 0.35 * Math.sin(this.time.now * 0.008);
    for (const { e, sx, sy } of list.slice(0, 10)) {
      const dx = sx - cx;
      const dy = sy - cy;
      // punto del borde (con margen) en la dirección del enemigo
      const k = Math.min((W / 2 - m) / Math.max(1e-3, Math.abs(dx)), (H / 2 - m) / Math.max(1e-3, Math.abs(dy)));
      const x = cx + dx * k;
      const y = cy + dy * k;
      const a = Math.atan2(dy, dx);
      const boss = e === gs.boss;
      const L = boss ? 16 : 10;
      const Wd = boss ? 10 : 6;
      const tip = [x + Math.cos(a) * L * 0.6, y + Math.sin(a) * L * 0.6];
      const b1 = [x + Math.cos(a + 2.5) * Wd, y + Math.sin(a + 2.5) * Wd];
      const b2 = [x + Math.cos(a - 2.5) * Wd, y + Math.sin(a - 2.5) * Wd];
      g.fillStyle(0x1a0710, 0.8).fillTriangle(tip[0] + 1, tip[1] + 2, b1[0] + 1, b1[1] + 2, b2[0] + 1, b2[1] + 2);
      g.fillStyle(boss ? 0xff6b6b : 0xffb0b8, (boss ? 1 : 0.85) * pulse).fillTriangle(tip[0], tip[1], b1[0], b1[1], b2[0], b2[1]);
    }
  }

  drawBoss() {
    const b = this.gs.boss;
    const g = this.bossG;
    g.clear();
    if (!b || !b.active) {
      this.bossName.setText('');
      return;
    }
    const w = Math.min(420, this.W - 360);
    const x = this.W / 2 - w / 2;
    const y = this.H - 40;
    g.fillStyle(0x12060c, 0.85);
    g.fillRect(x - 4, y - 4, w + 8, 20);
    g.fillStyle(0x4a1020, 1);
    g.fillRect(x, y, w, 12);
    g.fillStyle(b.dmgTakenMult < 1 ? 0xa9b84e : 0xff3b3b, 1);
    g.fillRect(x, y, Math.max(0, (w * b.hp) / b.maxHp), 12);
    g.fillStyle(0xffffff, 0.25);
    g.fillRect(x, y, Math.max(0, (w * b.hp) / b.maxHp), 2);
    this.bossName.setText(N(ENEMIES[b.id]));
  }

  drawTouch(dt) {
    const g = this.tg;
    g.clear();
    if (!this.touchEnabled || !this.gameRunning()) return;
    const p = this.gs.player;
    // stick izquierdo
    const m = this.touches.move;
    const R = this.stickR;
    const baseX = m ? m.bx : this.stickHome.x;
    const baseY = m ? m.by : this.stickHome.y;
    g.fillStyle(0xffffff, m ? 0.12 : 0.06);
    g.fillCircle(baseX, baseY, R);
    g.lineStyle(2, 0xffffff, m ? 0.3 : 0.15);
    g.strokeCircle(baseX, baseY, R);
    let kx = baseX;
    let ky = baseY;
    if (m) {
      const dx = m.x - m.bx;
      const dy = m.y - m.by;
      const d = Math.hypot(dx, dy);
      const k = Math.min(1, R / Math.max(1, d));
      kx = m.bx + dx * k;
      ky = m.by + dy * k;
    }
    g.fillStyle(0xf4d8e0, m ? 0.55 : 0.25);
    g.fillCircle(kx, ky, this.knobR);

    // botón / stick de ataque
    const A = this.btnAttack;
    const s = this.touches.aim;
    g.fillStyle(0xff8fb0, s ? 0.35 : 0.18);
    g.fillCircle(A.x, A.y, A.r);
    g.lineStyle(2, 0xff8fb0, 0.5);
    g.strokeCircle(A.x, A.y, A.r);
    g.fillStyle(0xffd0ea, 0.7);
    g.fillCircle(A.x, A.y, 8);
    if (s && Controls.touchAimActive && Save.settings.aim !== 'auto') {
      g.lineStyle(2, 0xffffff, 0.3);
      g.strokeCircle(s.bx, s.by, 40);
      g.fillStyle(0xffffff, 0.4);
      g.fillCircle(s.bx + Controls.touchAimX * 30, s.by + Controls.touchAimY * 30, 14);
    }

    // botón de habilidad con su recarga
    const B = this.btnSkill;
    const gt = this.gs.gt;
    const cd = Math.max(0, p.skillReadyAt - gt);
    const ready = cd <= 0 && p.atp >= p.stats.skillCost;
    this.skillFlash = Math.max(0, (this.skillFlash || 0) - dt);
    g.fillStyle(0x9fc7ff, ready ? 0.35 : 0.12);
    g.fillCircle(B.x, B.y, B.r + (this.skillFlash ? 3 : 0));
    g.lineStyle(2, 0x9fc7ff, ready ? 0.8 : 0.3);
    g.strokeCircle(B.x, B.y, B.r);
    if (cd > 0) {
      const frac = cd / p.stats.skillCooldown;
      g.lineStyle(4, 0xffffff, 0.5);
      g.beginPath();
      g.arc(B.x, B.y, B.r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - frac), false);
      g.strokePath();
    }
    if (p.cell.skill.id === 'volley') {
      // icono de ráfaga de anticuerpos (Y en estrella)
      g.lineStyle(2, 0xffe46b, ready ? 0.95 : 0.4);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.lineBetween(B.x + Math.cos(a) * 5, B.y + Math.sin(a) * 5, B.x + Math.cos(a) * 15, B.y + Math.sin(a) * 15);
      }
      g.strokeCircle(B.x, B.y, 4);
      return;
    }
    if (p.cell.skill.id === 'clonal') {
      // icono de expansión clonal: una célula dividiéndose en dos
      g.lineStyle(2, 0x93c7ad, ready ? 0.95 : 0.4);
      g.strokeCircle(B.x - 7, B.y, 7);
      g.strokeCircle(B.x + 7, B.y, 7);
      g.fillStyle(0x93c7ad, ready ? 0.9 : 0.3);
      g.fillCircle(B.x - 7, B.y, 3);
      g.fillCircle(B.x + 7, B.y, 3);
      return;
    }
    if (p.cell.skill.id === 'synapse') {
      // icono de embestida: flecha doble
      g.lineStyle(3, 0xc9a0ff, ready ? 0.95 : 0.4);
      for (const ox of [-6, 3]) {
        g.lineBetween(B.x + ox - 6, B.y - 9, B.x + ox + 3, B.y);
        g.lineBetween(B.x + ox + 3, B.y, B.x + ox - 6, B.y + 9);
      }
      return;
    }
    if (p.cell.skill.id === 'm1') {
      // icono de activación: estallido de citocinas
      g.lineStyle(2, 0xffb27a, ready ? 0.95 : 0.4);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.lineBetween(B.x + Math.cos(a) * 7, B.y + Math.sin(a) * 7, B.x + Math.cos(a) * 15, B.y + Math.sin(a) * 15);
      }
      g.strokeCircle(B.x, B.y, 5);
      return;
    }
    // icono de red (NET)
    g.lineStyle(2, 0xdfe8ff, ready ? 0.9 : 0.4);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      g.lineBetween(B.x - Math.cos(a) * 14, B.y - Math.sin(a) * 14, B.x + Math.cos(a) * 14, B.y + Math.sin(a) * 14);
    }
    g.strokeCircle(B.x, B.y, 8);
  }

  // ---------------------------------------------------------------
  // Mensajes
  showBanner(title, sub = '', hold = 2200) {
    this.bannerTitle.setText(title);
    this.bannerSub.setText(sub);
    this.tweens.killTweensOf([this.bannerTitle, this.bannerSub]);
    this.bannerTitle.setAlpha(0);
    this.bannerSub.setAlpha(0);
    this.tweens.add({ targets: [this.bannerTitle, this.bannerSub], alpha: 1, duration: 300, hold, yoyo: true });
    // la ficha de "nuevo en la enciclopedia" espera a que se vaya el letrero
    this.bannerUntil = this.time.now + hold + 600;
  }

  // Panel del tutorial: en la franja libre entre el joystick y los botones
  showTutorial(text, n, total, info) {
    // si había un consejo en pantalla, vuelve a la fila y sale al terminar el tutorial
    if (this.tutMode === 'tip') this.tipQueue = [{ text: this.tutArgs[1], at: this.time.now }];
    this.renderTutPanel(info ? 'info' : 'step', text, `${t('tutorial').toUpperCase()} ${n + 1}/${total}`, true);
  }

  // Consejo: si hay un paso guiado u otro consejo en pantalla, espera su turno
  // Solo espera uno (el más reciente) y se descarta si ya no aplica (más de 12 s en cola).
  showTip(text, queuedAt = this.time.now) {
    if (this.time.now - queuedAt > 12000) return;
    if (this.tutMode) {
      this.tipQueue = [{ text, at: queuedAt }];
      return;
    }
    // no se encima al letrero del piso o del jefe
    const wait = (this.bannerUntil || 0) - this.time.now;
    if (wait > 0) {
      this.tipQueue = [{ text, at: queuedAt }];
      this.time.delayedCall(wait + 150, () => {
        if (this.tutMode || !this.tipQueue.length) return;
        const q = this.tipQueue.shift();
        this.showTip(q.text, q.at);
      });
      return;
    }
    this.renderTutPanel('tip', text, t('tipTitle').toUpperCase(), true);
    // tiempo de lectura; solo corre mientras se juega (no detrás de tiendas o mejoras)
    this.tipLeft = Phaser.Math.Clamp(3000 + text.length * 50, 6000, 10000);
  }

  renderTutPanel(mode, text, heading, fade) {
    this.tutMode = mode;
    this.tutArgs = [mode, text, heading];
    const tip = mode === 'tip';
    // los consejos, arriba al centro (entre el HUD y el minimapa) para no tapar
    // la pelea; los pasos del tutorial, abajo entre el joystick y los botones
    const left = tip ? 236 : 230;
    const right = this.W - (tip ? 166 : 320);
    const w = Math.max(320, Math.min(tip ? 500 : 520, right - left));
    const cx = right - left >= 300 ? (left + right) / 2 : this.W / 2;
    this.tutText.setFontSize(tip ? 21 : 24);
    this.tutTitle.setText(heading);
    this.tutSkip.setText(mode === 'tip' ? '×' : `${t('skip')} ›`);
    this.tutSkip.x = w - 12;
    this.tutText.setWordWrapWidth(w - 28);
    this.tutText.setText(text);
    let h = 40 + this.tutText.height;
    if (mode === 'info') {
      this.tutHint.setWordWrapWidth(w - 28);
      this.tutHint.setText(t(Save.isTouch ? 'tutContinue_touch' : 'tutContinue_pc'));
      this.tutHint.y = h;
      h += this.tutHint.height + 8;
    } else this.tutHint.setText('');
    h += 4;
    this.tutG.clear();
    drawPanel(this.tutG, 0, 0, w, h, { alpha: 0.94, border: mode === 'tip' ? COLORS.green : COLORS.accent });
    this.tutTitle.setColor(mode === 'tip' ? COLORS.green : COLORS.gold);
    const x = Math.round(cx - w / 2);
    const y = tip ? (right - left >= 300 ? 8 : 116) : Math.round(Math.max(150, this.H - 150 - h / 2));
    this.tweens.killTweensOf(this.tutPanel);
    this.tutPanel.setPosition(x, y).setVisible(true);
    if (fade) {
      this.tutPanel.setAlpha(0);
      this.tweens.add({ targets: this.tutPanel, alpha: 1, duration: 250 });
    } else this.tutPanel.setAlpha(1);
    this.tutRect = { x, y, w, h };
    if (tip) this.tutZone.disableInteractive();
    else this.tutZone.setPosition(x, y).setSize(w, h).setInteractive({ useHandCursor: mode !== 'step' });
    this.tutSkipZone.setPosition(x + w - (tip ? 44 : 96), y).setSize(tip ? 44 : 90, 34).setInteractive({ useHandCursor: true });
  }

  hideTutPanel() {
    this.tutMode = null;
    this.tutArgs = null;
    this.tutPanel.setVisible(false);
    this.tutRect = null;
    this.tutZone.disableInteractive();
    this.tutSkipZone.disableInteractive();
    // ¿quedan consejos esperando?
    const next = this.tipQueue.shift();
    if (next) this.time.delayedCall(400, () => this.showTip(next.text, next.at));
  }

  onTutTap() {
    if (this.tutMode === 'info') this.gs.advanceTutorial();
    else if (this.tutMode === 'tip') this.hideTutPanel();
  }

  onTutSkip() {
    if (this.tutMode === 'tip') this.hideTutPanel();
    else if (this.tutMode) this.gs.finishTutorial(true);
  }

  showToast(text) {
    this.toast.setText(text);
    this.tweens.killTweensOf(this.toast);
    this.toast.setAlpha(0);
    this.tweens.add({ targets: this.toast, alpha: 1, duration: 200, hold: 900, yoyo: true });
  }

  showHint(text) {
    this.hint.setText(text);
    this.hint.setWordWrapWidth(this.W - 40);
    this.tweens.killTweensOf(this.hint);
    this.hint.setAlpha(0);
    this.tweens.add({ targets: this.hint, alpha: 1, duration: 400, hold: 7000, yoyo: true });
  }

  inCombat() {
    const r = this.gs && this.gs.currentRoom;
    return !!(r && r.active && !this.gs.ending);
  }

  nextDiscover() {
    // si hay un letrero (piso nuevo, jefe) en pantalla, la ficha sale después
    const wait = (this.bannerUntil || 0) - this.time.now;
    if (wait > 0 && this.discoverQueue.length) {
      this.discBusy = true;
      this.time.delayedCall(wait + 150, () => this.nextDiscover());
      return;
    }
    // en plena pelea, espera a que se limpie la sala (y un momento más, para
    // que salgan antes los letreros de sala limpia o zona superada)
    if (this.inCombat() && this.discoverQueue.length) {
      this.discBusy = true;
      this.discAfterCombat = true;
      this.time.delayedCall(400, () => this.nextDiscover());
      return;
    }
    if (this.discAfterCombat && this.discoverQueue.length) {
      this.discAfterCombat = false;
      this.time.delayedCall(1300, () => this.nextDiscover());
      return;
    }
    const id = this.discoverQueue.shift();
    if (!id) {
      this.discBusy = false;
      return;
    }
    this.discBusy = true;
    const def = ENEMIES[id];
    const boss = BOSS_IDS.includes(id);
    this.discTitle.setText((boss ? t('newBoss') : t('newPathogen')).toUpperCase());
    this.discTitle.setColor(boss ? COLORS.red : COLORS.gold);
    this.discName.setText(N(def));
    // con nombres sencillos, el consejo práctico para vencerlo (sin jerga);
    // con nombres científicos, la descripción de la enciclopedia
    this.discBody.setText(L(Save.settings.names !== 'science' && def.tip ? def.tip : def.summary));
    this.discBody.y = this.discName.y + this.discName.height + 2;
    // icono grande dentro de su recuadro, sin tapar el texto: x3 los patógenos
    // pequeños y x2 los jefes
    const box = boss ? DISC_ICON_BOSS : DISC_ICON;
    this.discIcon.setTexture(def.texture, 0);
    const m = Math.max(this.discIcon.width, this.discIcon.height);
    this.discIcon.setScale(m <= box ? Math.min(boss ? 2 : 3, Math.max(1, Math.floor(box / m))) : box / m);
    const w = 12 + DISC_TEXT + 8 + box + 12;
    // el icono va debajo de la línea del título (que llega a y = 20)
    const h = Math.max(this.discBody.y + this.discBody.height + 10, box + 30);
    this.discG.clear();
    drawPanel(this.discG, 0, 0, w, h, { alpha: 0.9, border: boss ? 0xff6b6b : COLORS.accent });
    this.discIcon.setPosition(w - 12 - box / 2, boss ? (22 + h - 8) / 2 : Math.min(h / 2, 12 + box / 2));
    // tiempo en pantalla según lo que hay que leer (unos 4-7 s); si hay más fichas
    // esperando, cada una dura un poco menos
    const chars = this.discName.text.length + this.discBody.text.length;
    let hold = Phaser.Math.Clamp(3400 + chars * 35, 4200, 7500);
    if (this.discoverQueue.length) hold *= 0.8;
    this.disc.setAlpha(0);
    this.disc.x = -40;
    this.tweens.add({
      targets: this.disc,
      alpha: 1,
      x: 14,
      duration: 300,
      hold,
      yoyo: true,
      onComplete: () => this.nextDiscover(),
    });
  }
}
