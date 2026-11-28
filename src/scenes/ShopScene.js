import Phaser from 'phaser';
import { t, L, N } from '../systems/i18n.js';
import { Save, memoryTier } from '../systems/storage.js';
import { MARROW_ITEMS, NODE_ITEMS, HELPERS, MAX_HELPERS, vaccineCost } from '../data/shop.js';
import { ENEMIES, CODEX_PATHOGENS } from '../data/enemies.js';
import { title, body, button, panel, drawPanel, restartOnResize, COLORS, FONT_BODY } from '../systems/ui.js';
import { Controls } from '../systems/controls.js';
import { Sfx } from '../systems/sfx.js';

// Tienda genérica:
//  - 'marrow'  célula madre de la médula ósea: mejoras permanentes (citocinas)
//  - 'vaccine' célula dendrítica de la médula: vacunas (citocinas)
//  - 'node'    ganglio linfático dentro de la partida: consumibles y acompañantes (proteínas)
export class ShopScene extends Phaser.Scene {
  constructor() {
    super('Shop');
  }

  init(data) {
    this.vendor = data.vendor;
    this.page = data.page || 0;
    this.selected = null;
  }

  items() {
    const gs = this.scene.get('Game');
    if (this.vendor === 'marrow') {
      return MARROW_ITEMS.map((it) => {
        const lvl = Save.metaLevel(it.id);
        const maxed = lvl >= it.cost.length;
        return {
          key: it.id,
          name: L(it.name),
          level: `${t('level')} ${lvl}/${it.cost.length}`,
          desc: L(it.desc),
          fact: L(it.fact),
          price: maxed ? null : it.cost[lvl],
          blocked: maxed ? t('maxed') : null,
          buy: () => Save.buyMeta(it.id),
        };
      });
    }
    if (this.vendor === 'vaccine') {
      return CODEX_PATHOGENS.filter((id) => id !== 'infected' && Save.isDiscovered(id) && memoryTier(id) === 0).map((id) => {
        const def = ENEMIES[id];
        return {
          key: id,
          icon: def.texture,
          name: N(def),
          desc: t('vaccineDesc'),
          price: vaccineCost(def),
          buy: () => Save.vaccinate(id),
        };
      });
    }
    // ganglio linfático
    const run = gs.run;
    return NODE_ITEMS.map((it) => {
      const h = it.helper && HELPERS[it.helper];
      let blocked = null;
      const p = gs.player;
      if (h && run.helpers.includes(it.helper)) blocked = t('owned');
      else if (h && run.helpers.length >= MAX_HELPERS) blocked = t('helpersFull');
      else if (it.id === 'platelets' && p.hp >= p.stats.maxHp) blocked = t('alreadyFull');
      else if (it.id === 'glucose' && p.atp >= p.stats.maxAtp - 0.5) blocked = t('alreadyFull');
      else if (it.id === 'membrane' && p.armor >= p.stats.maxArmor) blocked = t('alreadyFull');
      else if (it.id === 'molecule' && !gs.moleculePool().length) blocked = t('noneLeft');
      return {
        key: it.id,
        icon: h ? h.texture : null,
        name: L(h ? h.name : it.name),
        desc: L(h ? h.desc : it.desc),
        fact: h ? L(h.fact) : '',
        price: it.cost,
        blocked,
        buy: () => gs.shopBuy(it),
      };
    });
  }

  money() {
    return this.vendor === 'node' ? this.scene.get('Game').run.proteins : Save.citos;
  }

  spend(n) {
    if (this.vendor === 'node') this.scene.get('Game').run.proteins -= n;
    else Save.addCitos(-n);
  }

  create() {
    const W = this.scale.width;
    const H = this.scale.height;
    restartOnResize(this, { vendor: this.vendor, page: this.page });
    this.add.rectangle(0, 0, W, H, 0x000000, 0.75).setOrigin(0).setInteractive();
    const pw = Math.min(W - 20, 960);
    const ph = H - 16;
    const px = W / 2 - pw / 2;
    const py = 8;
    panel(this, px, py, pw, ph);
    const titles = { marrow: t('shopMarrow'), vaccine: t('shopVaccine'), node: t('shopNode') };
    title(this, W / 2, py + 22, titles[this.vendor], 12, COLORS.gold);
    const cur = this.vendor === 'node' ? t('proteins') : t('citos');
    body(this, W / 2, py + 34, `${cur}: ${this.money()}`, 24, COLORS.green).setOrigin(0.5, 0);
    // las vacunas comparten el mismo dato educativo: se muestra una sola vez
    const sub = this.vendor === 'vaccine' ? body(this, W / 2, py + 58, t('vaccineFact'), 20, COLORS.textDim).setOrigin(0.5, 0) : null;
    this.hint = body(this, W / 2, py + ph - 66, '', 20, COLORS.gold).setOrigin(0.5, 0);

    const items = this.items();
    const cols = 3;
    const cw = (pw - 40 - (cols - 1) * 10) / cols;
    const ch = this.vendor === 'vaccine' ? 112 : 132;
    const top = py + (sub ? 88 : 66);
    const rows = Math.max(1, Math.floor((ph - (top - py) - 56) / (ch + 10)));
    const perPage = rows * cols;
    const pages = Math.max(1, Math.ceil(items.length / perPage));
    this.page = Math.min(this.page, pages - 1);
    if (!items.length) {
      body(this, W / 2, top + 40, t('noVaccines'), 22, COLORS.textDim, { align: 'center', wordWrap: { width: pw - 80 } }).setOrigin(0.5, 0);
    }
    this.redraws = [];
    items.slice(this.page * perPage, (this.page + 1) * perPage).forEach((it, i) => {
      const x = px + 20 + (i % cols) * (cw + 10);
      const y = top + Math.floor(i / cols) * (ch + 10);
      const afford = it.price != null && this.money() >= it.price && !it.blocked;
      const g = this.add.graphics();
      const draw = () => {
        g.clear();
        const sel = this.selected === it.key;
        drawPanel(g, x, y, cw, ch, { fill: sel ? 0x5a2236 : COLORS.panelLight, border: sel ? COLORS.accent : afford ? COLORS.border : COLORS.borderDim });
      };
      draw();
      this.redraws.push(draw);
      let tx = x + 12;
      if (it.icon) {
        this.add.image(x + 22, y + 22, it.icon, 0).setScale(it.icon.length > 10 || ENEMIES[it.key]?.boss ? 0.7 : 2);
        tx = x + 42;
      }
      // precio arriba a la derecha; el nombre ocupa el resto de la fila
      const price = body(this, x + cw - 10, y + 6, it.price == null ? '' : `${it.price}`, 26, afford ? COLORS.green : COLORS.red).setOrigin(1, 0);
      const name = body(this, tx, y + 8, it.name, 23, COLORS.gold, { wordWrap: { width: x + cw - tx - price.width - 18 } });
      let yy = Math.max(name.y + name.height, it.icon ? y + 34 : 0) + 2;
      if (it.level) yy += body(this, x + 12, yy, it.level, 20, COLORS.green).height + 2;
      if (it.blocked) yy += body(this, x + 12, yy, it.blocked, 20, COLORS.red).height + 2;
      const desc = body(this, x + 12, yy, it.desc, 21, COLORS.text, { wordWrap: { width: cw - 24 } });
      // el dato real va debajo de la descripción y se recorta al espacio que quede
      const fy = desc.y + desc.height + 4;
      const room = y + ch - 6 - fy;
      if (it.fact && room >= 18) body(this, x + 12, fy, it.fact, 17, COLORS.textDim, { wordWrap: { width: cw - 24 }, fixedHeight: Math.floor(room / 18) * 18 });
      const z = this.add.zone(x, y, cw, ch).setOrigin(0).setInteractive({ useHandCursor: true });
      z.on('pointerup', (p) => this.tryBuy(it, afford, p));
    });

    if (pages > 1) {
      body(this, W / 2, py + ph - 40, `${this.page + 1}/${pages}`, 20, COLORS.textDim).setOrigin(0.5, 0);
      button(this, W / 2 - 120, py + ph - 28, 150, 34, t('prev'), () => this.scene.restart({ vendor: this.vendor, page: (this.page + pages - 1) % pages }), { size: 9 });
      button(this, W / 2 + 120, py + ph - 28, 150, 34, t('next'), () => this.scene.restart({ vendor: this.vendor, page: (this.page + 1) % pages }), { size: 8 });
    }
    button(this, px + pw - 100, py + ph - 28, 160, 36, t('close'), () => this.close(), { size: 10 });
    this.readyAt = this.game.loop.time + 400;
  }

  tryBuy(it, afford, pointer) {
    if (this.game.loop.time < this.readyAt) return;
    if (!afford) {
      this.hint.setText(it.blocked || t('notEnough'));
      Sfx.hurt();
      return;
    }
    // en pantallas táctiles: primer toque marca, segundo compra
    if (Save.isTouch || pointer?.wasTouch) {
      if (this.selected !== it.key) {
        this.selected = it.key;
        this.selectedAt = this.game.loop.time;
        this.redraws.forEach((d) => d());
        this.hint.setText(t('tapToBuy'));
        Sfx.ui();
        return;
      }
      if (this.game.loop.time - this.selectedAt < 300) return;
    }
    this.spend(it.price);
    it.buy();
    Sfx.pickup();
    this.scene.restart({ vendor: this.vendor, page: this.page });
  }

  close() {
    Controls.reset();
    this.scene.stop();
    this.scene.resume('Game');
  }
}
