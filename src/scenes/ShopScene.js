import Phaser from 'phaser';
import { t, L, N } from '../systems/i18n.js';
import { Save, memoryTier } from '../systems/storage.js';
import { MARROW_ITEMS, NODE_ITEMS, HELPERS, MAX_HELPERS, HELPER_MAX_LV, helperCost, vaccineCost, moleculeCost } from '../data/shop.js';
import { ENEMIES, CODEX_PATHOGENS } from '../data/enemies.js';
import { title, body, button, panel, drawPanel, restartOnResize, COLORS, FONT_BODY } from '../systems/ui.js';
import { Controls } from '../systems/controls.js';
import { Sfx } from '../systems/sfx.js';
import { SEPSIS, SEPSIS_MAX, sepsisReward } from '../data/sepsis.js';

// Tienda genérica:
//  - 'marrow'  célula madre de la médula ósea: mejoras permanentes (citocinas)
//  - 'vaccine' célula dendrítica de la médula: vacunas (citocinas)
//  - 'node'    ganglio linfático dentro de la partida: consumibles y acompañantes (proteínas)
//  - 'sepsis'  termómetro de la médula: elegir el nivel de dificultad (gratis)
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
    if (this.vendor === 'sepsis') {
      const max = Save.sepsisMax;
      const cur = Math.min(Save.settings.sepsis || 0, max);
      const list = [];
      for (let n = 0; n <= max; n++) {
        const lv = SEPSIS[n];
        list.push({
          key: `s${n}`,
          free: true,
          chosen: n === cur,
          tag: n === cur ? `✓ ${t('sepsisChosen')}` : '',
          name: n ? `${t('sepsis')} ${n} · ${L(lv.name)}` : t('sepsisNormal'),
          level: n ? t('sepsisReward').replace('{n}', Math.round(sepsisReward(n) * 100)) : null,
          desc: n ? `${L(lv.desc)}${n > 1 ? ` ${t('sepsisAndPrev')}` : ''}` : t('sepsisNormalDesc'),
          fact: n ? L(lv.fact) : '',
          buy: () => {
            Save.setSetting('sepsis', n);
            gs.setSepsis(n);
          },
        });
      }
      // el siguiente nivel, bloqueado: se ve qué hace falta para abrirlo
      if (max < SEPSIS_MAX) {
        const lv = SEPSIS[max + 1];
        list.push({ key: 'next', free: true, name: `${t('sepsis')} ${max + 1} · ${L(lv.name)}`, blocked: t('sepsisMaxLbl'), desc: L(lv.desc) });
      }
      return list;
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
      // acompañantes: uno repetido sube de nivel; con los huecos llenos, reemplaza al más antiguo
      const owned = h && run.helpers.includes(it.helper);
      const lv = owned ? gs.helperLevel(it.helper) : 0;
      let level = null;
      if (owned) level = lv >= HELPER_MAX_LV ? `${t('level')} ${lv}/${HELPER_MAX_LV}` : `${t('level')} ${lv} → ${lv + 1}`;
      else if (h && run.helpers.length >= MAX_HELPERS) level = `${t('replaces')} ${L(HELPERS[run.helpers[0]].name)}`;
      if (owned && lv >= HELPER_MAX_LV) blocked = t('maxed');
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
        level,
        price: it.id === 'molecule' ? moleculeCost(run.molBought || 0) : h ? helperCost(it.cost, lv) : it.cost,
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
    // el ganglio tiene 8 artículos: en pantallas anchas usa 4 columnas para que quepan en una página
    const cols = this.vendor === 'node' && W >= 1000 ? 4 : 3;
    const pw = Math.min(W - 20, cols === 4 ? 1240 : 960);
    const ph = H - 16;
    const px = W / 2 - pw / 2;
    const py = 8;
    panel(this, px, py, pw, ph);
    const titles = { marrow: t('shopMarrow'), vaccine: t('shopVaccine'), node: t('shopNode'), sepsis: t('shopSepsis') };
    const sepsis = this.vendor === 'sepsis';
    title(this, W / 2, py + 22, titles[this.vendor], 12, sepsis ? COLORS.red : COLORS.gold);
    const cur = this.vendor === 'node' ? t('proteins') : t('citos');
    if (!sepsis) body(this, W / 2, py + 34, `${cur}: ${this.money()}`, 24, COLORS.green).setOrigin(0.5, 0);
    // las vacunas (y el termómetro) comparten un mismo dato educativo: se muestra una sola vez
    const subText = this.vendor === 'vaccine' ? t('vaccineFact') : sepsis ? t('sepsisFact') : null;
    const sub = subText ? body(this, W / 2, sepsis ? py + 38 : py + 58, subText, 20, COLORS.textDim, { align: 'center', wordWrap: { width: pw - 60 } }).setOrigin(0.5, 0) : null;
    this.hint = body(this, W / 2, py + ph - 66, '', 20, COLORS.gold).setOrigin(0.5, 0);

    const items = this.items();
    const cw = (pw - 40 - (cols - 1) * 10) / cols;
    const top = sub ? Math.round(sub.y + sub.height + 10) : py + 66;
    const avail = ph - (top - py) - 56;
    // primero se arma cada carta en (0,0) para medirla, así el dato real se lee completo, sin recortes
    const cards = items.map((it) => {
      const c = this.add.container(0, 0);
      const g = this.add.graphics();
      c.add(g);
      let tx = 12;
      if (it.icon) {
        c.add(this.add.image(22, 22, it.icon, 0).setScale(it.icon.length > 10 || ENEMIES[it.key]?.boss ? 0.7 : 2));
        tx = 42;
      }
      const afford = it.free ? !it.blocked : it.price != null && this.money() >= it.price && !it.blocked;
      // precio arriba a la derecha; el nombre ocupa el resto de la fila
      const priceStr = it.free ? it.tag || '' : it.price == null ? '' : `${it.price}`;
      const price = body(this, cw - 10, it.free ? 9 : 6, priceStr, it.free ? 21 : 26, it.free ? COLORS.green : afford ? COLORS.green : COLORS.red).setOrigin(1, 0);
      const name = body(this, tx, 8, it.name, 23, COLORS.gold, { wordWrap: { width: cw - tx - price.width - 18 } });
      c.add([price, name]);
      let yy = Math.max(name.y + name.height, it.icon ? 34 : 0) + 2;
      const line = (str, size, color) => {
        const o = body(this, 12, yy, str, size, color, { wordWrap: { width: cw - 24 } });
        c.add(o);
        yy += o.height + 2;
        return o;
      };
      if (it.level) line(it.level, 20, COLORS.green);
      if (it.blocked) line(it.blocked, 20, COLORS.red);
      line(it.desc, 21, COLORS.text);
      let fact = null;
      if (it.fact) {
        yy += 4;
        fact = line(it.fact, 19, COLORS.textDim);
      }
      return { it, c, g, afford, fact, h: yy + 8 };
    });
    // cada fila toma la altura de su carta más alta; las filas llenan la página mientras quepan
    const base = this.vendor === 'vaccine' ? 112 : 100;
    const rowsAll = [];
    for (let i = 0; i < cards.length; i += cols) {
      const row = cards.slice(i, i + cols);
      rowsAll.push({ cards: row, h: Math.min(avail - 10, Math.max(base, ...row.map((k) => k.h))) });
    }
    const pageRows = [];
    let pageCur = [];
    let used = 0;
    for (const r of rowsAll) {
      if (pageCur.length && used + r.h > avail) {
        pageRows.push(pageCur);
        pageCur = [];
        used = 0;
      }
      pageCur.push(r);
      used += r.h + 10;
    }
    if (pageCur.length) pageRows.push(pageCur);
    const pages = Math.max(1, pageRows.length);
    this.page = Math.min(this.page, pages - 1);
    if (!items.length) {
      body(this, W / 2, top + 40, t('noVaccines'), 22, COLORS.textDim, { align: 'center', wordWrap: { width: pw - 80 } }).setOrigin(0.5, 0);
    }
    this.redraws = [];
    pageRows.forEach((rowsOfPage, pi) => {
      let y = top;
      for (const r of rowsOfPage) {
        r.cards.forEach((k, ci) => {
          if (pi !== this.page) k.c.destroy(true);
          else this.placeCard(k, px + 20 + ci * (cw + 10), y, cw, r.h);
        });
        y += r.h + 10;
      }
    });

    if (pages > 1) {
      body(this, W / 2, py + ph - 40, `${this.page + 1}/${pages}`, 20, COLORS.textDim).setOrigin(0.5, 0);
      button(this, W / 2 - 120, py + ph - 28, 150, 34, t('prev'), () => this.scene.restart({ vendor: this.vendor, page: (this.page + pages - 1) % pages }), { size: 9 });
      button(this, W / 2 + 120, py + ph - 28, 150, 34, t('next'), () => this.scene.restart({ vendor: this.vendor, page: (this.page + 1) % pages }), { size: 8 });
    }
    button(this, px + pw - 100, py + ph - 28, 160, 36, t('close'), () => this.close(), { size: 10 });
    this.readyAt = this.game.loop.time + 400;
  }

  // coloca una carta ya medida en su sitio, con su fondo y su zona táctil
  placeCard(k, x, y, cw, ch) {
    const { it, c, g, afford, fact } = k;
    c.setPosition(x, y);
    // red de seguridad en pantallas muy bajas: el dato se recorta al espacio que quede
    if (fact && fact.y + fact.height > ch - 6) {
      const room = ch - 6 - fact.y;
      if (room >= 20) fact.setFixedSize(0, Math.floor(room / 20) * 20);
      else fact.setVisible(false);
    }
    const draw = () => {
      g.clear();
      const sel = this.selected === it.key || it.chosen;
      drawPanel(g, 0, 0, cw, ch, { fill: sel ? 0x5a2236 : COLORS.panelLight, border: sel ? COLORS.accent : afford ? COLORS.border : COLORS.borderDim });
    };
    draw();
    this.redraws.push(draw);
    const z = this.add.zone(0, 0, cw, ch).setOrigin(0).setInteractive({ useHandCursor: true });
    c.add(z);
    z.on('pointerup', (p) => this.tryBuy(it, afford, p));
  }

  tryBuy(it, afford, pointer) {
    if (this.game.loop.time < this.readyAt) return;
    if (!afford) {
      this.hint.setText(it.blocked || t('notEnough'));
      Sfx.hurt();
      return;
    }
    // en pantallas táctiles: primer toque marca, segundo compra (elegir dificultad es gratis: un toque)
    if (!it.free && (Save.isTouch || pointer?.wasTouch)) {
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
    if (!it.free) this.spend(it.price);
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
