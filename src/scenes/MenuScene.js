import Phaser from 'phaser';
import { t } from '../systems/i18n.js';
import { Save, canPersist } from '../systems/storage.js';
import { floorLabel, TOTAL_FLOORS } from '../data/zones.js';
import { Sfx, Music } from '../systems/sfx.js';
import { title, body, button, floatingBackdrop, fadeIn, restartOnResize, COLORS } from '../systems/ui.js';
import { makeLogo } from '../gfx/hud.js';
import { AUTHOR, YEAR, VERSION } from '../data/about.js';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    const W = this.scale.width;
    const H = this.scale.height;
    this.cameras.main.setBackgroundColor(COLORS.bg);
    fadeIn(this);
    floatingBackdrop(this, 22);
    restartOnResize(this);
    Music.play('menu');

    const top = H * 0.17;
    // logo en pixel art a escala entera (más grande en pantallas altas)
    const ls = H >= 600 ? 7 : 6;
    const logo = this.add.image(Math.round(W / 2), Math.round(top), makeLogo(this, t('title')), 0).setScale(ls);
    // un brillo recorre el logo de vez en cuando
    if (this.game.renderer.type === Phaser.WEBGL) {
      const shine = this.add.rectangle(0, top, 12, logo.displayHeight, 0xffffff, 0.4).setBlendMode(Phaser.BlendModes.ADD);
      shine.setMask(logo.createBitmapMask());
      shine.x = W / 2 - logo.displayWidth;
      this.tweens.add({ targets: shine, x: W / 2 + logo.displayWidth, duration: 900, delay: 1200, repeat: -1, repeatDelay: 3800, ease: 'Sine.easeInOut' });
    }
    this.tweens.add({ targets: logo, y: logo.y - 3, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // subtítulo del juego (lo distingue de otros "Inmune"/"Immune")
    title(this, W / 2, top + logo.displayHeight / 2 + 14, t('titleSub'), 12, COLORS.gold);
    body(this, W / 2, top + logo.displayHeight / 2 + 42, t('subtitle'), 28, COLORS.text, { stroke: '#12060c', strokeThickness: 4 }).setOrigin(0.5);

    // neutrófilo persiguiendo a un estafilococo
    const hero = this.add.sprite(W / 2 - 30, H * 0.45, 'neutrophil', 0).setScale(5).play('neutrophil_idle');
    const prey = this.add.sprite(W / 2 + 60, H * 0.45, 'saureus', 0).setScale(4).play('saureus_idle');
    this.tweens.add({ targets: hero, y: hero.y - 6, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: prey, y: prey.y + 5, x: prey.x + 8, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // el neutrófilo dispara gránulos al estafilococo de vez en cuando
    this.time.addEvent({
      delay: 1400,
      loop: true,
      callback: () => {
        for (let i = 0; i < 3; i++) {
          const g = this.add.image(hero.x + 24, hero.y + 2, 'granule').setScale(4).setBlendMode(Phaser.BlendModes.ADD);
          this.tweens.add({
            targets: g,
            x: prey.x - 10,
            y: prey.y + Phaser.Math.Between(-6, 6),
            duration: 260,
            delay: i * 110,
            onComplete: () => {
              g.destroy();
              prey.setTintFill(0xffffff);
              this.time.delayedCall(50, () => prey.clearTint());
            },
          });
        }
      },
    });

    const by = H * 0.62;
    // si hay una partida guardada, se puede retomar desde el inicio de su piso
    const saved = Save.loadRun();
    let yb = by;
    if (saved) {
      button(this, W / 2, yb, 280, 44, `${t('continueRun')} · ${t('floor')} ${floorLabel(saved.floor)}`, () => this.go('Game', { run: saved }), { size: 10, selected: true });
      yb += 50;
    }
    button(this, W / 2, yb, 280, saved ? 40 : 46, saved ? t('newRun') : t('play'), () => this.go('CellSelect'), { size: saved ? 11 : 14 });
    button(this, W / 2, yb + (saved ? 48 : 56), 280, 40, t('codex'), () => this.go('Codex', { from: 'Menu' }), { size: 11 });
    button(this, W / 2, yb + (saved ? 96 : 104), 280, 40, t('settings'), () => this.go('Settings', { from: 'Menu' }), { size: 11 });

    // idioma rápido
    const langBtn = (x, code, label) =>
      button(this, x, 30, 54, 32, label, () => {
        Save.setSetting('lang', code);
        this.scene.restart();
      }, { size: 10, selected: Save.settings.lang === code });
    langBtn(W - 96, 'es', 'ES');
    langBtn(W - 38, 'en', 'EN');
    // créditos: arriba a la izquierda, frente a los botones de idioma
    button(this, 74, 30, 124, 32, t('credits'), () => this.go('Credits'), { size: 9 });

    if (!canPersist) {
      body(this, W / 2, H - 58, t('noSaveWarning'), 20, COLORS.gold, { align: 'center', wordWrap: { width: W - 60 } }).setOrigin(0.5, 1);
    }
    const st = Save.stats;
    const best = Save.best.floor;
    const rec = best < 0 ? '' : `  ·  ${t('record')}: ${best >= TOTAL_FLOORS ? '★' : floorLabel(best)}`;
    body(this, 14, H - 30, `${t('stats')}: ${st.runs}  ·  ${t('wins')}: ${st.wins}  ·  ${t('citos')}: ${Save.citos}${rec}`, 22, COLORS.textDim);
    // autoría: aviso de derechos encima de la versión
    body(this, W - 14, H - 52, `© ${YEAR} ${AUTHOR}`, 20, COLORS.textDim).setOrigin(1, 0);
    const ver = body(this, W - 14, H - 30, VERSION, 22, COLORS.textDim).setOrigin(1, 0);
    // 5 toques en la versión muestran el modo de pruebas en Ajustes
    let taps = 0;
    ver.setInteractive().on('pointerup', () => {
      if (++taps < 5 || Save.settings.devUnlocked) return;
      Save.setSetting('devUnlocked', true);
      ver.setText(t('devUnlocked')).setColor(COLORS.green);
    });

    this.input.once('pointerdown', () => Sfx.unlock());
  }

  go(key, data) {
    this.cameras.main.fadeOut(180, 18, 6, 12);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(key, data));
  }
}
