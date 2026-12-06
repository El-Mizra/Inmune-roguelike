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
    const tiles = shown.length + (shown.length < items.length ? 1 : 0);
    const rows = Math.ceil(tiles / cols);

    // El texto de la descripción cambia al tocar un icono: se mide el más largo
    // para reservarle sitio y que nunca quede debajo de los botones.
    const info = body(this, 0, 0, '', 20, COLORS.textDim, { wordWrap: { width: pw - 40 } });
    const texts = [items.length ? t('pauseTapIcon') : `${t('upgradesTaken')}: —`, ...items.map((it) => `${it.name}: ${it.info}`)];
    let infoH = 0;
    for (const s of texts) {
      info.setText(s);
      infoH = Math.max(infoH, info.height);
    }
    info.setText(texts[0]);

    // Medidas verticales desde el borde superior del panel
    const gridTop = 52;
    const infoTop = gridTop + rows * (slot + gap) + (rows ? 2 : 0);
    const btnTop = infoTop + infoH + 14;
    // botones: alto y centro relativo de cada uno; en pantallas bajas se juntan
    let btns = [[44, 22], [40, 74], [40, 122], [40, 182]];
    let ph = btnTop + 202 + 16;
    if (ph > H - 12) {
      btns = [[40, 20], [36, 64], [36, 106], [36, 154]];
      ph = btnTop + 172 + 12;
    }
    const px = W / 2 - pw / 2;
    const py = Math.max(6, Math.round(H / 2 - ph / 2));
    panel(this, px, py, pw, ph);
    title(this, W / 2, py + 28, t('paused'), 16, COLORS.gold);
    info.setPosition(px + 20, py + infoTop).setDepth(1);
    const gx = px + 20;
    const gy = py + gridTop;
    const g = this.add.graphics();
    // marco dorado sobre el icono elegido
    const sel = this.add.graphics().setDepth(1);
    const showInfo = (it, x, y) => {
      info.setText(`${it.name}: ${it.info}`);
      info.setColor(COLORS.text);
      sel.clear();
      sel.lineStyle(2, COLORS.accent, 1).strokeRect(x - 2, y - 2, slot + 4, slot + 4);
      sel.fillStyle(COLORS.accent, 0.18).fillRect(x + 1, y + 1, slot - 2, slot - 2);
    };
    shown.forEach((it, i) => {
      const x = gx + (i % cols) * (slot + gap);
      const y = gy + Math.floor(i / cols) * (slot + gap);
      drawPanel(g, x, y, slot, slot, { fill: 0x12060c, border: it.helper ? COLORS.green : COLORS.border });
      const img = this.add.image(x + slot / 2, y + slot / 2, it.tex, 0);
      img.setScale(Math.max(1, Math.floor(32 / Math.max(img.width, img.height))));
      if (it.n > 1) body(this, x + slot - 3, y + slot - 1, `x${it.n}`, 18, COLORS.gold).setOrigin(1, 1);
      this.add.zone(x, y, slot, slot).setOrigin(0).setInteractive({ useHandCursor: true }).on('pointerdown', () => showInfo(it, x, y));
    });
    if (shown.length < items.length) {
      const i = shown.length;
      const x = gx + (i % cols) * (slot + gap);
      const y = gy + Math.floor(i / cols) * (slot + gap);
      drawPanel(g, x, y, slot, slot, { fill: 0x12060c, border: COLORS.border });
      body(this, x + slot / 2, y + slot / 2, `+${items.length - shown.length}`, 22, COLORS.text).setOrigin(0.5);
    }

    const bx = W / 2;
    const by = py + btnTop;
    button(this, bx, by + btns[0][1], 280, btns[0][0], t('resume'), () => this.resume(), { size: 12 });
    button(this, bx, by + btns[1][1], 280, btns[1][0], t('codex'), () => {
      this.scene.sleep();
      this.scene.launch('Codex', { from: 'Pause' });
    }, { size: 10 });
    button(this, bx, by + btns[2][1], 280, btns[2][0], t('settings'), () => {
      this.scene.sleep();
      this.scene.launch('Settings', { from: 'Pause' });
    }, { size: 10 });
    button(this, bx, by + btns[3][1], 280, btns[3][0], t('quit'), () => {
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
