import Phaser from 'phaser';
import { t, L } from '../systems/i18n.js';
import { UPGRADES, SYNERGIES, synergyCompletedBy } from '../data/upgrades.js';
import { CELLS } from '../data/cells.js';
import { title, body, drawPanel, restartOnResize, COLORS } from '../systems/ui.js';
import { Controls } from '../systems/controls.js';
import { Sfx } from '../systems/sfx.js';
import { Save } from '../systems/storage.js';

// colores de cada rareza (borde de la carta y texto de la etiqueta)
const RARITY = {
  common: { border: 0, text: '#c8b8c0', label: '' },
  rare: { border: 0x5fb0d8, text: '#8fd0f0', label: 'rarity_rare' },
  epic: { border: 0xb07ae0, text: '#d0a8ff', label: 'rarity_epic' },
};

// Elección de mejora (1 de 3). Cada carta explica la molécula real.
export class ChoiceScene extends Phaser.Scene {
  constructor() {
    super('Choice');
  }

  init(data) {
    this.options = data.options;
    this.onPick = data.onPick;
    this.data0 = data;
    this.taken = data.taken || [];
  }

  create() {
    const W = this.scale.width;
    const H = this.scale.height;
    this.picked = false;
    restartOnResize(this, this.data0);
    this.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
    title(this, W / 2, 46, t('chooseUpgrade'), 16, COLORS.gold);
    body(this, W / 2, 70, t('upgradeHint'), 22, COLORS.textDim).setOrigin(0.5, 0);

    const n = this.options.length;
    const cw = Math.min(280, Math.floor((W - 40) / n) - 14);
    const maxH = H - 130;
    const total = n * cw + (n - 1) * 14;
    const x0 = W / 2 - total / 2;
    const y0 = 110;
    // primero se crean los textos y luego todas las cartas toman la altura de la
    // más alta; si alguna no cabe en la pantalla, se rehace con letra más chica
    const build = (k) => this.options.map((id, i) => {
      const u = UPGRADES[id];
      const c = this.add.container(x0 + i * (cw + 14), y0);
      const g = this.add.graphics();
      // icono de la molécula; después, lo primero que se lee es qué hace
      const slot = this.add.graphics();
      const iy = Math.round(42 * Math.min(1, k + 0.1));
      drawPanel(slot, cw / 2 - 30, iy - 30, 60, 60, { fill: 0x12060c, border: COLORS.border });
      const icon = this.add.image(cw / 2, iy, `up_${id}`).setScale(3);
      const rar = RARITY[u.rarity || 'common'];
      const fs = (n) => Math.max(15, Math.round(n * k));
      // etiqueta de rareza en la esquina
      const tag = body(this, 10, 6, rar.label ? t(rar.label) : '', 18, rar.text).setOrigin(0, 0);
      const eff = body(this, cw / 2, iy + 40, L(u.effect), fs(28), COLORS.gold, { align: 'center', wordWrap: { width: cw - 20 } }).setOrigin(0.5, 0);
      const name = body(this, cw / 2, eff.y + eff.height + 8, L(u.name), fs(22), COLORS.green, { align: 'center', wordWrap: { width: cw - 20 } }).setOrigin(0.5, 0);
      const items = [g, slot, icon, tag, eff, name];
      let y = name.y + name.height + 10;
      if (u.cell) {
        const own = body(this, cw / 2, y - 4, `${t('ownUpgrade')}: ${L(CELLS[u.cell].name)}`, fs(20), rar.text, { align: 'center', wordWrap: { width: cw - 20 } }).setOrigin(0.5, 0);
        items.push(own);
        y = own.y + own.height + 8;
      }
      // si con esta mejora se completa una sinergia, se avisa en la carta
      const sid = synergyCompletedBy(id, this.taken);
      if (sid) {
        const sy = body(this, cw / 2, y, `★ ${t('synergy')}: ${L(SYNERGIES[sid].name)}`, fs(22), '#ffd166', { align: 'center', wordWrap: { width: cw - 20 } }).setOrigin(0.5, 0);
        items.push(sy);
        y = sy.y + sy.height + 8;
      }
      const fact = body(this, 14, y, L(u.fact), fs(22), COLORS.text, { wordWrap: { width: cw - 28 } });
      items.push(fact);
      c.add(items);
      return { id, i, c, g, rar, syn: !!sid, h: fact.y + fact.height + 16 };
    });
    let cards;
    for (const k of [1, 0.9, 0.8, 0.72, 0.66]) {
      cards = build(k);
      if (Math.max(...cards.map((q) => q.h)) <= maxH || k === 0.66) break;
      cards.forEach((q) => q.c.destroy(true));
    }
    const ch = Math.min(maxH, Math.max(...cards.map((k) => k.h)));
    // en pantallas táctiles: primer toque marca la carta, segundo toque confirma
    this.selected = null;
    this.readyAt = this.game.loop.time + 550;
    this.redraws = [];
    this.cardsSyn = cards.map((k) => k.syn);
    this.hint = body(this, W / 2, y0 + ch + 14, '', 22, COLORS.gold).setOrigin(0.5, 0);
    for (const { id, i, c, g, rar, syn } of cards) {
      const draw = (hover) => {
        g.clear();
        const sel = this.selected === id;
        drawPanel(g, 0, 0, cw, ch, {
          fill: sel ? 0x5a2236 : hover ? 0x3d1829 : COLORS.panel,
          border: sel || hover ? COLORS.accent : rar.border || COLORS.border,
        });
        // franja de rareza arriba y destello si completa una sinergia
        if (rar.border) {
          g.fillStyle(rar.border, 0.35);
          g.fillRect(4, 4, cw - 8, 3);
        }
        if (syn) {
          g.lineStyle(2, 0xffd166, 0.5 + 0.3 * Math.sin(this.time.now * 0.006));
          g.strokeRect(-3, -3, cw + 6, ch + 6);
        }
      };
      draw(false);
      this.redraws.push(draw);
      const z = this.add.zone(0, 0, cw, ch).setOrigin(0).setInteractive({ useHandCursor: true });
      c.add(z);
      z.on('pointerover', () => {
        this.hovered = i;
        draw(true);
      });
      z.on('pointerout', () => {
        if (this.hovered === i) this.hovered = null;
        draw(false);
      });
      z.on('pointerup', (p) => this.pick(id, p));
      c.setAlpha(0);
      c.y = y0 + 20;
      this.tweens.add({ targets: c, alpha: 1, y: y0, duration: 250, delay: i * 90 });
    }
  }

  update() {
    // el borde dorado de las cartas con sinergia late
    if (this.redraws && this.cardsSyn) this.redraws.forEach((d, i) => this.cardsSyn[i] && d(this.hovered === i));
  }

  pick(id, pointer) {
    if (this.picked || this.game.loop.time < this.readyAt) return;
    // en pantallas táctiles: primer toque marca, segundo toque (un instante después) confirma.
    // El "clic" que el celular simula justo tras el toque no cuenta como segundo toque.
    if (Save.isTouch || pointer?.wasTouch) {
      if (this.selected !== id) {
        this.selected = id;
        this.selectedAt = this.game.loop.time;
        this.redraws.forEach((d) => d(false));
        this.hint.setText(t('tapAgain'));
        Sfx.ui();
        return;
      }
      if (this.game.loop.time - this.selectedAt < 300) return;
    }
    this.picked = true;
    Sfx.pickup();
    Controls.reset();
    this.onPick(id);
    this.scene.stop();
  }
}
