import Phaser from 'phaser';
import { t } from '../systems/i18n.js';
import { title, body, button, panel, restartOnResize, fadeIn, floatingBackdrop, COLORS } from '../systems/ui.js';
import { AUTHOR, YEAR, VERSION } from '../data/about.js';

// Créditos: autoría, aviso de derechos y licencias de lo que usa el juego
export class CreditsScene extends Phaser.Scene {
  constructor() {
    super('Credits');
  }

  create() {
    const W = this.scale.width;
    const H = this.scale.height;
    restartOnResize(this, {});
    this.cameras.main.setBackgroundColor(COLORS.bg);
    fadeIn(this, 250);
    floatingBackdrop(this, 10);

    const pw = Math.min(W - 30, 640);
    const ph = Math.min(H - 20, 470);
    const px = W / 2 - pw / 2;
    const py = H / 2 - ph / 2;
    panel(this, px, py, pw, ph);
    title(this, W / 2, py + 30, t('credits'), 16, COLORS.gold);

    let y = py + 62;
    const line = (text, size, color, gap = 10) => {
      const o = body(this, W / 2, y, text, size, color, { align: 'center', wordWrap: { width: pw - 60 } }).setOrigin(0.5, 0);
      y += o.height + gap;
      return o;
    };
    line(t('creditsBy').replace('{n}', AUTHOR), 28, COLORS.gold, 18);
    line(t('creditsEngine'), 22, COLORS.text);
    line(t('creditsFonts'), 22, COLORS.text, 18);
    line(t('creditsEdu'), 21, COLORS.textDim, 18);
    line(`© ${YEAR} ${AUTHOR}. ${t('rights')}`, 22, COLORS.text, 4);
    line(VERSION, 20, COLORS.textDim);

    button(this, W / 2, py + ph - 34, 220, 42, t('back'), () => this.scene.start('Menu'), { size: 11 });
    this.input.keyboard?.once('keydown-ESC', () => this.scene.start('Menu'));
  }
}
