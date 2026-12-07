import Phaser from 'phaser';
import { t } from '../systems/i18n.js';
import { Save } from '../systems/storage.js';
import { title, body, button, restartOnResize, COLORS } from '../systems/ui.js';

// Pantalla para colocar el joystick fijo donde resulte más cómodo.
// La posición se guarda como fracción de la pantalla (stickX, stickY).
export class StickPlaceScene extends Phaser.Scene {
  constructor() {
    super('StickPlace');
  }

  init(data) {
    this.from = data?.from || 'Menu';
  }

  create() {
    const W = this.scale.width;
    const H = this.scale.height;
    restartOnResize(this, { from: this.from });
    this.add.rectangle(0, 0, W, H, COLORS.bg, 1).setOrigin(0);
    const k = Save.settings.stickSize === 'large' ? 1.4 : 1;
    // mismas medidas y dibujos que en la partida (controles en pixel art ×3 o ×4)
    const sc = k > 1 ? 4 : 3;
    this.R = 17 * sc;
    const s = Save.settings;
    this.pos = s.stickX != null ? { x: s.stickX * W, y: s.stickY * H } : { x: 70 + this.R, y: H - 60 - this.R };
    this.clamp();

    title(this, W / 2, 30, t('stickPlaceTitle'), 14, COLORS.gold);
    body(this, W / 2, 50, t('stickPlaceHelp'), 22, COLORS.textDim).setOrigin(0.5, 0);

    // botones de ataque y habilidad de referencia (no se mueven)
    const ar = 18 * sc;
    const sr = 12 * sc;
    const dr = 10 * sc;
    const skx = W - 52 - ar * 2 - sr - 16;
    const sky = H - 28 - sr;
    this.add.image(W - 52 - ar, H - 52 - ar, 'ui_btn_attack', 0).setScale(sc).setAlpha(0.5);
    this.add.image(skx, sky, 'ui_btn_skill', 0).setScale(sc).setAlpha(0.5);
    this.add.image(skx + 4 * k, sky - sr - 16 - dr, 'ui_btn_dodge', 0).setScale(sc).setAlpha(0.5);
    this.g = this.add.graphics();
    this.stick = this.add.image(0, 0, 'ui_stick', 1).setScale(sc);
    this.knob = this.add.image(0, 0, 'ui_knob', 0).setScale(sc);
    this.draw();

    this.input.on('pointerdown', (p) => this.moveTo(p));
    this.input.on('pointermove', (p) => {
      if (p.isDown) this.moveTo(p);
    });

    button(this, W / 2 - 120, 108, 200, 40, t('save'), () => {
      Save.setSetting('stickMode', 'fixed');
      Save.setSetting('stickX', this.pos.x / W);
      Save.setSetting('stickY', this.pos.y / H);
      this.back();
    }, { size: 10 });
    button(this, W / 2 + 120, 108, 200, 40, t('resetPos'), () => {
      Save.setSetting('stickX', null);
      Save.setSetting('stickY', null);
      this.pos = { x: 70 + this.R, y: H - 60 - this.R };
      this.draw();
    }, { size: 9 });
  }

  clamp() {
    const W = this.scale.width;
    const H = this.scale.height;
    // en la mitad izquierda, sin tapar el HUD de arriba
    this.pos.x = Phaser.Math.Clamp(this.pos.x, this.R + 10, W * 0.45 - this.R * 0.3);
    this.pos.y = Phaser.Math.Clamp(this.pos.y, 150 + this.R, H - this.R - 10);
  }

  moveTo(p) {
    if (p.y < 135) return; // zona de los botones
    this.pos = { x: p.x, y: p.y };
    this.clamp();
    this.draw();
  }

  draw() {
    const g = this.g;
    g.clear();
    // marco dorado de "seleccionado" alrededor del joystick
    g.lineStyle(3, 0xffd166, 0.9);
    g.strokeRect(Math.round(this.pos.x - this.R - 6), Math.round(this.pos.y - this.R - 6), this.R * 2 + 12, this.R * 2 + 12);
    this.stick.setPosition(Math.round(this.pos.x), Math.round(this.pos.y));
    this.knob.setPosition(Math.round(this.pos.x), Math.round(this.pos.y));
  }

  back() {
    this.scene.start('Settings', { from: this.from });
  }
}
