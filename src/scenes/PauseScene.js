import Phaser from 'phaser';
import { t, L } from '../systems/i18n.js';
import { UPGRADES } from '../data/upgrades.js';
import { HELPERS } from '../data/shop.js';
import { title, body, button, panel, drawPanel, restartOnResize, COLORS } from '../systems/ui.js';
import { Controls } from '../systems/controls.js';

export class PauseScene extends Phaser.Scene {
  constructor() {
    super('Pause');
  }

  create() {
    const W = this.scale.width;
    const H = this.scale.height;
    restartOnResize(this);
    this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive();
    const pw = Math.min(W - 30, 480);
    const ph = 400;
    const px = W / 2 - pw / 2;
    const py = H / 2 - ph / 2;
    panel(this, px, py, pw, ph);
    title(this, W / 2, py + 28, t('paused'), 16, COLORS.gold);

    const gs = this.scene.get('Game');
    // Cuadrícula de iconos (mejoras y acompañantes), como un inventario: al
    // tocar uno se lee su nombre y su efecto debajo.
    const counts = new Map();
    for (const id of gs.run.upgrades) counts.set(id, (counts.get(id) || 0) + 1);
    const items = [...counts].map(([id, n]) => ({ tex: `up_${id}`, n, name: L(UPGRADES[id].name), info: L(UPGRADES[id].effect) }));
    for (const id of gs.run.helpers || []) {
      const h = HELPERS[id];
      if (h) items.push({ tex: h.texture, n: 1, name: L(h.name), info: L(h.desc || h.effect || h.name), helper: true });
    }
    const slot = 40;
    const gap = 6;
    const cols = Math.max(1, Math.floor((pw - 40 + gap) / (slot + gap)));
    const maxItems = cols * 2;
    const shown = items.length > maxItems ? items.slice(0, maxItems - 1) : items;
    const gx = px + 20;
    const gy = py + 52;
    const g = this.add.graphics();
    const info = body(this, px + 20, gy + 2 * (slot + gap) + 2, '', 20, COLORS.textDim, { wordWrap: { width: pw - 40 } });
    const showInfo = (it) => {
      info.setText(`${it.name}: ${it.info}`);
      info.setColor(COLORS.text);
    };
    info.setText(items.length ? t('pauseTapIcon') : `${t('upgradesTaken')}: —`);
    shown.forEach((it, i) => {
      const x = gx + (i % cols) * (slot + gap);
      const y = gy + Math.floor(i / cols) * (slot + gap);
      drawPanel(g, x, y, slot, slot, { fill: 0x12060c, border: it.helper ? COLORS.green : COLORS.border });
      const img = this.add.image(x + slot / 2, y + slot / 2, it.tex, 0);
      img.setScale(Math.max(1, Math.floor(32 / Math.max(img.width, img.height))));
      if (it.n > 1) body(this, x + slot - 3, y + slot - 1, `x${it.n}`, 18, COLORS.gold).setOrigin(1, 1);
      this.add.zone(x, y, slot, slot).setOrigin(0).setInteractive({ useHandCursor: true }).on('pointerdown', () => showInfo(it));
    });
    if (shown.length < items.length) {
      const i = shown.length;
      const x = gx + (i % cols) * (slot + gap);
      const y = gy + Math.floor(i / cols) * (slot + gap);
      drawPanel(g, x, y, slot, slot, { fill: 0x12060c, border: COLORS.border });
      body(this, x + slot / 2, y + slot / 2, `+${items.length - shown.length}`, 22, COLORS.text).setOrigin(0.5);
    }

    const bx = W / 2;
    const by = py + 196;
    button(this, bx, by, 280, 44, t('resume'), () => this.resume(), { size: 12 });
    button(this, bx, by + 52, 280, 40, t('codex'), () => {
      this.scene.sleep();
      this.scene.launch('Codex', { from: 'Pause' });
    }, { size: 10 });
    button(this, bx, by + 100, 280, 40, t('settings'), () => {
      this.scene.sleep();
      this.scene.launch('Settings', { from: 'Pause' });
    }, { size: 10 });
    button(this, bx, by + 160, 280, 40, t('quit'), () => {
      this.scene.stop();
      this.scene.resume('Game');
      gs.ending = true;
      gs.finishRun(false);
    }, { size: 10, color: COLORS.red });

    this.input.keyboard.on('keydown-ESC', () => this.resume());
  }

  resume() {
    Controls.reset();
    this.scene.stop();
    this.scene.resume('Game');
  }
}
