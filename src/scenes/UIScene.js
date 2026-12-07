import Phaser from 'phaser';
import { Controls } from '../systems/controls.js';
import { Save } from '../systems/storage.js';
import { t, L, N } from '../systems/i18n.js';
import { ENEMIES } from '../data/enemies.js';
import { floorLabel, BOSS_IDS } from '../data/zones.js';
import { FONT_TITLE, FONT_BODY, COLORS, drawPanel } from '../systems/ui.js';
import { Sfx } from '../systems/sfx.js';
import { makePixelRing } from '../gfx/skillfx.js';
import { CD_FRAMES } from '../gfx/hud.js';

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
    // controles táctiles en pixel art (ver gfx/hud.js); el Graphics `tg` queda
    // para la recarga en puntos y la guía de apuntado
    const img = (key) => this.add.image(0, 0, key, 0).setVisible(false);
    this.ctl = {
      stick: img('ui_stick'),
      knob: img('ui_knob'),
      atk: img('ui_btn_attack'),
      atkIcon: img('sk_claw'),
      skill: img('ui_btn_skill'),
      skillIcon: img('sk_net'),
      skillCd: img('ui_cd_skill'),
      dodge: img('ui_btn_dodge'),
      dodgeIcon: img('sk_dodge'),
      dodgeCd: img('ui_cd_dodge'),
    };
    this.tg.setDepth(1);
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
    // barra de acciones con teclas (PC): ataque, habilidad y esquiva con su
    // icono, su recarga y la tecla en una tapita debajo
    const kimg = (key) => this.add.image(0, 0, key, 0).setScale(2).setVisible(false);
    this.kb = {
      atk: kimg('ui_btn_skill'),
      atkIcon: kimg('ui_cross'),
      skill: kimg('ui_btn_skill'),
      skillIcon: kimg('sk_net'),
      skillCd: kimg('ui_cd_skill'),
      dodge: kimg('ui_btn_skill'),
      dodgeIcon: kimg('sk_dodge'),
      dodgeCd: kimg('ui_cd_skill'),
    };
    this.kbG = this.add.graphics().setVisible(false);
    this.kbLabels = [0, 1, 2].map(() => this.add.text(0, 0, '', { fontFamily: FONT_BODY, fontSize: '18px', color: COLORS.text }).setOrigin(0.5).setVisible(false));
    this.bossName = this.add.text(0, 0, '', { fontFamily: FONT_BODY, fontSize: '22px', color: '#ffd0d0' }).setOrigin(0.5, 1);
    this.bannerTitle = this.add.text(0, 0, '', { fontFamily: FONT_TITLE, fontSize: '16px', color: COLORS.gold, align: 'center', stroke: '#12060c', strokeThickness: 6 }).setOrigin(0.5).setAlpha(0).setDepth(5);
    this.bannerSub = this.add.text(0, 0, '', { fontFamily: FONT_BODY, fontSize: '26px', color: COLORS.text, align: 'center', stroke: '#12060c', strokeThickness: 5 }).setOrigin(0.5, 0).setAlpha(0).setDepth(5);
    // franja oscura detrás del letrero: se lee aunque pase sobre una ficha o un jefe
    this.bannerBand = this.add.graphics().setAlpha(0).setDepth(4.9);
    this.toast = this.add.text(0, 0, '', { fontFamily: FONT_TITLE, fontSize: '12px', color: COLORS.green, align: 'center', lineSpacing: 6, stroke: '#12060c', strokeThickness: 4 }).setOrigin(0.5).setAlpha(0);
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
    this.kbKey = null;
    this.bossName.setPosition(W / 2, H - 46);
    this.bannerTitle.setPosition(W / 2, H * 0.24);
    this.bannerSub.setPosition(W / 2, H * 0.24 + 18);
    this.bannerSub.setWordWrapWidth(Math.min(W - 60, 760));
    this.toast.setPosition(W / 2, H * 0.36);
    this.toast.setWordWrapWidth(Math.min(W - 40, 720));
    this.hint.setPosition(W / 2, H - 70);
    this.disc.setPosition(14, 106);
    this.pauseZone.setPosition(W - 154 - 50, 10);
    this.debugZone.setPosition(W - 154 - 100, 10);
    // tamaño de los controles táctiles (Ajustes → Tamaño de controles)
    const k = Save.settings.stickSize === 'large' ? 1.4 : 1;
    this.stickSize = Save.settings.stickSize;
    this.stickPosKey = `${Save.settings.stickX},${Save.settings.stickY}`;
    // escala entera de los controles en pixel art: ×3 normal, ×4 grandes
    const sc = k > 1 ? 4 : 3;
    this.ctlScale = sc;
    this.stickR = 17 * sc;
    this.knobR = 8 * sc;
    // posición del joystick fijo: la elegida en Ajustes → Ajustar, o la de fábrica
    const sxs = Save.settings.stickX;
    this.stickHome =
      sxs != null
        ? {
            x: Phaser.Math.Clamp(sxs * W, this.stickR + 10, W * 0.45),
            y: Phaser.Math.Clamp(Save.settings.stickY * H, 150 + this.stickR, H - this.stickR - 10),
          }
        : { x: 70 + this.stickR, y: H - 60 - this.stickR };
    const ar = 19 * sc;
    const sr = 13 * sc;
    const dr = 10 * sc;
    this.btnAttack = { x: W - 52 - ar, y: H - 52 - ar, r: ar };
    this.btnSkill = { x: W - 52 - ar * 2 - sr - 16, y: H - 28 - sr, r: sr };
    this.btnDodge = { x: this.btnSkill.x + 4 * k, y: this.btnSkill.y - sr - 16 - dr, r: dr };
    if (this.ctl) {
      for (const o of Object.values(this.ctl)) o.setScale(sc);
      this.ctl.atkIcon.setScale(sc);
    }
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
    // habilidad y esquiva con un área de toque generosa; si un toque cae entre
    // dos botones, gana el más cercano (antes, un toque justo encima de la
    // esquiva disparaba)
    const dS = Phaser.Math.Distance.Between(p.x, p.y, this.btnSkill.x, this.btnSkill.y) - this.btnSkill.r;
    const dD = Phaser.Math.Distance.Between(p.x, p.y, this.btnDodge.x, this.btnDodge.y) - this.btnDodge.r;
    const dA = Phaser.Math.Distance.Between(p.x, p.y, this.btnAttack.x, this.btnAttack.y) - this.btnAttack.r;
    if (Math.min(dS, dD) < 18 && Math.min(dS, dD) < dA) {
      if (dS <= dD) {
        Controls.skillQueued = true;
        this.skillFlash = 150;
      } else {
        Controls.dodgeQueued = true;
        this.dodgeFlash = 150;
      }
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
    const sep = this.gs.run.sepsis ? `  ·  ${t('sepsis')} ${this.gs.run.sepsis}` : '';
    this.floorText.setText((this.gs.isHub ? t('marrow') : `${t('floor')} ${floorLabel(this.gs.floorIndex)}`) + sep);
    this.protIcon.setVisible(!this.gs.isHub);

    this.drawKeys();
  }

  // Barra de acciones del teclado: [mira] [habilidad] [esquiva] abajo a la
  // izquierda, con la recarga como cuña y la tecla debajo de cada una
  drawKeys() {
    const K = this.kb;
    const on = !this.touchEnabled && this.gameRunning();
    if (on !== this.kbOn) {
      this.kbOn = on;
      for (const o of Object.values(K)) o.setVisible(on);
      for (const l of this.kbLabels) l.setVisible(on);
      this.kbG.setVisible(on);
    }
    if (!on) return;
    const p = this.gs.player;
    const s = p.stats;
    const gt = this.gs.gt;
    const y = this.H - 64;
    const xs = [44, 110, 176];
    const pie = (img, x, frac) => {
      const f = Math.ceil(Phaser.Math.Clamp(frac, 0, 1) * CD_FRAMES);
      img.setPosition(x, y).setFrame(f).setVisible(f > 0);
    };
    // ataque: la mira (o el zarpazo cuerpo a cuerpo); se hunde al atacar
    const atkKey = p.cell.weapon.type === 'melee' ? 'sk_claw' : 'ui_cross';
    if (K.atkIcon.texture.key !== atkKey) K.atkIcon.setTexture(atkKey);
    const firing = this.gs.mouseFire || this.gs.keys?.J?.isDown;
    K.atk.setPosition(xs[0], y).setFrame(firing ? 1 : 0).setAlpha(firing ? 0.9 : 0.65);
    K.atkIcon.setPosition(xs[0], y).setAlpha(firing ? 1 : 0.75);
    // habilidad: sin ATP suficiente el aro se vuelve ámbar, como en el celular
    const cd = Math.max(0, p.skillReadyAt - gt);
    const ready = cd <= 0 && p.atp >= s.skillCost;
    K.skill.setPosition(xs[1], y).setAlpha(ready ? 0.85 : 0.6);
    if (cd <= 0 && !ready) K.skill.setTint(0xf0b93a);
    else K.skill.clearTint();
    const iconKey = `sk_${p.cell.skill.id}`;
    if (K.skillIcon.texture.key !== iconKey) K.skillIcon.setTexture(iconKey);
    K.skillIcon.setPosition(xs[1], y).setAlpha(ready ? 1 : 0.45);
    pie(K.skillCd, xs[1], cd / s.skillCooldown);
    // esquiva
    const dReady = p.dodgeReady(gt);
    const dodging = p.dashKind === 'dodge' && gt < p.dashUntil;
    K.dodge.setPosition(xs[2], y).setFrame(dodging ? 1 : 0).setAlpha(dReady ? 0.75 : 0.45);
    K.dodgeIcon.setPosition(xs[2], y).setAlpha(dReady ? 1 : 0.4);
    pie(K.dodgeCd, xs[2], Math.max(0, p.dodgeReadyAt - gt) / s.dodgeCooldown);
    // tapitas de las teclas (solo se redibujan al cambiar el idioma o el tamaño)
    const labels = [`${t('key_click')}/J`, t('key_space'), 'Shift'];
    const key = labels.join('|') + this.H;
    if (key === this.kbKey) return;
    this.kbKey = key;
    const g = this.kbG.clear();
    labels.forEach((txt, i) => {
      const l = this.kbLabels[i].setText(txt).setPosition(xs[i], y + 42);
      const w = Math.round(l.width + 12);
      const x0 = Math.round(xs[i] - w / 2);
      const y0 = Math.round(y + 31);
      g.fillStyle(0x12060c, 0.8).fillRect(x0, y0, w, 24);
      g.fillStyle(0x5a3446, 0.9).fillRect(x0 + 2, y0, w - 4, 2);
      g.fillStyle(0x000000, 0.5).fillRect(x0 + 2, y0 + 22, w - 4, 2);
    });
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
    const C = this.ctl;
    const on = this.touchEnabled && this.gameRunning();
    for (const o of Object.values(C)) o.setVisible(on);
    if (!on) return;
    const p = this.gs.player;
    const sc = this.ctlScale;
    // stick izquierdo: membrana y núcleo
    const m = this.touches.move;
    const R = this.stickR;
    const baseX = m ? m.bx : this.stickHome.x;
    const baseY = m ? m.by : this.stickHome.y;
    C.stick.setPosition(Math.round(baseX), Math.round(baseY)).setFrame(0).setAlpha(m ? 0.9 : 0.5);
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
    // la perilla se mueve en pasos de un "píxel" del control
    C.knob.setPosition(Math.round(kx / sc) * sc, Math.round(ky / sc) * sc).setAlpha(m ? 0.95 : 0.6);

    // botón / stick de ataque: una mira (o el zarpazo si la célula ataca cuerpo a cuerpo)
    const A = this.btnAttack;
    const s = this.touches.aim;
    C.atk.setPosition(A.x, A.y).setFrame(s ? 1 : 0).setAlpha(s ? 0.95 : 0.6);
    const atkKey = p.cell.weapon.type === 'melee' ? 'sk_claw' : 'ui_cross';
    if (C.atk.iconKey !== atkKey) {
      C.atk.iconKey = atkKey;
      C.atkIcon.setTexture(atkKey).setScale(sc);
    }
    C.atkIcon.setPosition(A.x, A.y).setAlpha(s ? 1 : 0.75);
    if (s && Controls.touchAimActive && Save.settings.aim !== 'auto') {
      // guía de apuntado: puntos cuadrados en la dirección del dedo
      for (let i = 1; i <= 4; i++) {
        g.fillStyle(0xffffff, 0.55 - i * 0.08);
        g.fillRect(Math.round(s.bx + Controls.touchAimX * i * 12) - sc, Math.round(s.by + Controls.touchAimY * i * 12) - sc, sc * 2, sc * 2);
      }
    }

    const gt = this.gs.gt;
    // recarga: cuña oscura sobre el botón (cuadro = fracción que falta)
    const pie = (img, B, frac) => {
      const f = Math.ceil(Phaser.Math.Clamp(frac, 0, 1) * CD_FRAMES);
      img.setPosition(B.x, B.y).setFrame(f).setVisible(f > 0);
    };

    // botón de esquiva; se apaga sin ATP
    const D = this.btnDodge;
    const dReady = p.dodgeReady(gt);
    this.dodgeFlash = Math.max(0, (this.dodgeFlash || 0) - dt);
    const dodging = p.dashKind === 'dodge' && gt < p.dashUntil;
    C.dodge.setPosition(D.x, D.y).setFrame(this.dodgeFlash || dodging ? 1 : 0).setAlpha(dReady ? 0.75 : 0.45);
    C.dodgeIcon.setPosition(D.x, D.y).setAlpha(dReady ? 1 : 0.4);
    pie(C.dodgeCd, D, Math.max(0, p.dodgeReadyAt - gt) / p.stats.dodgeCooldown);

    // botón de habilidad con su recarga
    const B = this.btnSkill;
    const cd = Math.max(0, p.skillReadyAt - gt);
    const ready = cd <= 0 && p.atp >= p.stats.skillCost;
    this.skillFlash = Math.max(0, (this.skillFlash || 0) - dt);
    // destello al volver a estar lista
    if (ready && !this.skillWasReady) {
      const ring = this.add.image(B.x, B.y, makePixelRing(this, 14), 0).setScale(sc).setTint(0x9fc7ff).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: ring, scale: sc * 1.3, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
    }
    this.skillWasReady = ready;
    // sin ATP suficiente, el aro se vuelve ámbar (el color de la barra de ATP)
    const noAtp = cd <= 0 && !ready;
    C.skill.setPosition(B.x, B.y).setFrame(this.skillFlash ? 1 : 0).setAlpha(ready ? 0.85 : 0.6);
    if (noAtp) C.skill.setTint(0xf0b93a);
    else C.skill.clearTint();
    const iconKey = `sk_${p.cell.skill.id}`;
    if (C.skillIcon.texture.key !== iconKey) C.skillIcon.setTexture(iconKey);
    C.skillIcon.setPosition(B.x, B.y).setAlpha(ready ? 1 : 0.45);
    pie(C.skillCd, B, cd / p.stats.skillCooldown);
  }

  // ---------------------------------------------------------------
  // Mensajes
  showBanner(title, sub = '', hold = 2200) {
    this.bannerTitle.setText(title);
    this.bannerSub.setText(sub);
    const W = this.scale.width;
    const top = this.bannerTitle.y - 18;
    const bottom = sub ? this.bannerSub.y + this.bannerSub.height + 8 : this.bannerTitle.y + 18;
    const bw = Math.min(W - 24, Math.max(this.bannerTitle.width, sub ? this.bannerSub.width : 0) + 64);
    const bx = Math.round(W / 2 - bw / 2);
    const g = this.bannerBand.clear();
    // franja con bordes en escalón (pixel art), sin esquinas redondas
    g.fillStyle(0x12060c, 0.72).fillRect(bx + 4, top, bw - 8, bottom - top);
    g.fillRect(bx, top + 4, 4, bottom - top - 8).fillRect(bx + bw - 4, top + 4, 4, bottom - top - 8);
    g.fillStyle(0xffd166, 0.5).fillRect(bx + 8, top, bw - 16, 2).fillRect(bx + 8, bottom - 2, bw - 16, 2);
    const targets = [this.bannerTitle, this.bannerSub, this.bannerBand];
    this.tweens.killTweensOf(targets);
    for (const o of targets) o.setAlpha(0);
    this.tweens.add({ targets, alpha: 1, duration: 300, hold, yoyo: true });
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
    // los avisos largos (requisitos de desbloqueo) se quedan más tiempo
    this.tweens.add({ targets: this.toast, alpha: 1, duration: 200, hold: Math.max(900, text.length * 45), yoyo: true });
  }

  showHint(text) {
    this.hint.setText(text);
    // en táctil, entre el joystick y los botones (sin encimarse con ellos)
    if (this.touchEnabled) {
      const left = this.stickHome.x + this.stickR + 16;
      const right = this.btnDodge.x - this.btnDodge.r - 16;
      this.hint.setWordWrapWidth(Math.max(260, right - left));
      this.hint.setPosition(Math.round((left + right) / 2), this.H - 24);
    } else {
      this.hint.setWordWrapWidth(this.W - 40);
      this.hint.setPosition(this.W / 2, this.H - 70);
    }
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
    // un solo cuadro de texto a la vez: la ficha espera a que acabe el tutorial
    if (this.tutPanel.visible && this.tutMode !== 'tip' && this.discoverQueue.length) {
      this.discBusy = true;
      this.time.delayedCall(600, () => this.nextDiscover());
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
