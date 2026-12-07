import Phaser from 'phaser';
import { t, L, N, lang } from '../systems/i18n.js';
import { ENEMIES } from '../data/enemies.js';
import { floorLabel, TOTAL_FLOORS } from '../data/zones.js';
import { CELLS } from '../data/cells.js';
import { MEMORY_TIERS } from '../systems/storage.js';
import { title, body, button, panel, fadeIn, floatingBackdrop, restartOnResize, COLORS } from '../systems/ui.js';

function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class ResultScene extends Phaser.Scene {
  constructor() {
    super('Result');
  }

  init(data) {
    this.data_ = data;
  }

  create() {
    const d = this.data_;
    const W = this.scale.width;
    const H = this.scale.height;
    this.cameras.main.setBackgroundColor(COLORS.bg);
    fadeIn(this, 400);
    floatingBackdrop(this, 12);
    restartOnResize(this, d);

    title(this, W / 2, 44, d.won ? t('victory') : t('defeat'), 16, d.won ? COLORS.gold : COLORS.red);
    // quién te venció (el último patógeno que te dañó)
    const killer = d.killedBy && ENEMIES[d.killedBy];
    const sub = d.won ? t('victorySub') : killer ? `${t('killedBy')} ${N(killer)}. ${t('defeatSub')}` : t('defeatSub');
    body(this, W / 2, 66, sub, 24, COLORS.text).setOrigin(0.5, 0);

    const pw = Math.min(W - 30, 760);
    const px = W / 2 - pw / 2;
    const py = 104;
    const ph = H - py - 74;
    panel(this, px, py, pw, ph, { alpha: 0.9 });
    // récord personal: una etiqueta dorada sobre el borde del panel
    const rec = d.record || {};
    if (rec.newFloor || rec.newTime) {
      const tag = body(this, px + pw - 22, py, `★ ${rec.newTime && d.won ? t('newRecordTime') : t('newRecord')}`, 22, COLORS.gold).setOrigin(1, 0.5).setDepth(2);
      const tg = panel(this, tag.x - tag.width - 10, py - 14, tag.width + 20, 28, { border: COLORS.accent, alpha: 1 }).setDepth(1);
      this.tweens.add({ targets: [tag, tg], alpha: { from: 0.6, to: 1 }, duration: 600, yoyo: true, repeat: -1 });
    }
    // dificultad Sepsis de la partida: etiqueta roja sobre el borde izquierdo
    if (d.sepsis) {
      const tag = body(this, px + 32, py, `${t('sepsis')} ${d.sepsis}`, 22, COLORS.red).setOrigin(0, 0.5).setDepth(2);
      panel(this, tag.x - 10, py - 14, tag.width + 20, 28, { border: 0xd04050, alpha: 1 }).setDepth(1);
    }
    const total = d.kills.reduce((a, k) => a + k.n, 0);
    body(this, px + 20, py + 12, `${t('time')}: ${fmtTime(d.time)}    ${t('kills')}: ${total}    ${t('floor')}: ${floorLabel(Math.min(d.floor, TOTAL_FLOORS - 1))}    +${d.citos || 0} ${t('citos')}`, 22, COLORS.text);

    // la build de la partida: iconos de las mejoras (con ×2 si se repiten)
    let listTop = py + 50;
    const counts = new Map();
    for (const id of d.upgrades || []) if (this.textures.exists(`up_${id}`)) counts.set(id, (counts.get(id) || 0) + 1);
    if (counts.size) {
      let ix = px + 20;
      body(this, ix, py + 44, `${t('build')}:`, 22, COLORS.textDim);
      ix += 74;
      for (const [id, n] of counts) {
        if (ix > px + pw - 40) break;
        this.add.image(ix + 11, py + 56, `up_${id}`).setScale(22 / 16);
        if (n > 1) body(this, ix + 20, py + 52, `${n}`, 18, COLORS.gold);
        ix += n > 1 ? 34 : 27;
      }
      listTop += 30;
    }

    // eliminados por especie: tantas filas como quepan dejando sitio abajo
    // para la memoria y las células desbloqueadas (en PC la pantalla es más baja)
    const list = d.kills.filter((k) => ENEMIES[k.id] && !ENEMIES[k.id].hidden || k.id === 'infected').sort((a, b) => b.n - a.n);
    const colW = (pw - 40) / 2;
    const bottom = py + ph - 8;
    const unlocked = d.unlocked || [];
    const sepsisNew = rec.sepsisUnlocked || 0;
    const right = unlocked.length || sepsisNew;
    const gains = d.kills.filter((k) => k.after > k.before);
    const need = Math.max(28 + Math.min(Math.max(gains.length, 1), 4) * 30, (unlocked.length ? 30 + Math.min(unlocked.length, 4) * 28 : 0) + (sepsisNew ? 56 : 0));
    const killRows = Math.max(1, Math.min(Math.ceil(list.length / 2), counts.size ? 3 : 4, Math.floor((bottom - listTop - 10 - need) / 34)));
    list.slice(0, killRows * 2).forEach((k, i) => {
      const def = ENEMIES[k.id];
      const x = px + 20 + (i % 2) * colW;
      const y = listTop + Math.floor(i / 2) * 34;
      this.add.image(x + 12, y + 12, def.texture, 0).setScale(def.boss ? 0.6 : 2);
      body(this, x + 32, y, `${N(def)} ×${k.n}`, 22, COLORS.text);
    });

    // memoria inmunológica (columna izquierda) y células desbloqueadas (derecha)
    const top = listTop + Math.min(Math.ceil(list.length / 2), killRows) * 34 + 10;
    const memW = right ? colW - 10 : pw - 40;
    let y = top;
    body(this, px + 20, y, `${t('memoryGain')}:`, 22, COLORS.green);
    y += 28;
    if (!gains.length) body(this, px + 20, y, '—', 22, COLORS.textDim);
    // las que no quepan se resumen en "+N más"
    let shownGains = 0;
    for (const g of gains) {
      const bonus = Math.round(MEMORY_TIERS[g.after - 1].bonus * 100);
      const line = body(this, px + 20, y, `${N(ENEMIES[g.id])}: ${t('tier')} ${g.after} (+${bonus}%)`, 22, COLORS.green, { wordWrap: { width: memW } });
      if (y + line.height + (gains.length - shownGains > 1 ? 28 : 0) > bottom) {
        line.destroy();
        break;
      }
      y += line.height + 4;
      shownGains++;
    }
    if (shownGains < gains.length) {
      body(this, px + 20, y, t('moreN').replace('{n}', gains.length - shownGains), 20, COLORS.green);
      y += 26;
    }

    // células desbloqueadas: una columna; si no caben, dos más pequeñas, y si
    // aun así sobran, "+N más"
    let rightBottom = top;
    if (unlocked.length) {
      const ux = px + 20 + colW;
      let uy = top;
      body(this, ux, uy, t('newCell'), 22, COLORS.gold);
      uy += 30;
      const fitRows = Math.max(1, Math.floor((bottom - uy - (sepsisNew ? 56 : 0)) / 28));
      const cols = unlocked.length > fitRows ? 2 : 1;
      const cw = (colW - 10) / cols;
      const cap = fitRows * cols;
      const shown = unlocked.length > cap ? unlocked.slice(0, cap - 1) : unlocked;
      shown.forEach((id, i) => {
        const c = CELLS[id];
        const x = ux + (i % cols) * cw;
        const yy = uy + Math.floor(i / cols) * 28;
        const spr = this.add.sprite(x + 12, yy + 11, c.texture, 0).setScale(1.6);
        spr.play(`${c.texture}_idle`);
        const txt = body(this, x + 32, yy + (cols > 1 ? 2 : 0), L(c.name), cols > 1 ? 18 : 22, COLORS.gold);
        if (txt.width > cw - 36) txt.setScale((cw - 36) / txt.width);
        this.tweens.add({ targets: [spr, txt], alpha: { from: 0.5, to: 1 }, duration: 500, yoyo: true, repeat: -1 });
      });
      const extra = unlocked.length - shown.length;
      if (extra) body(this, ux + (shown.length % cols) * cw + 4, uy + Math.floor(shown.length / cols) * 28 + 2, t('moreN').replace('{n}', extra), 18, COLORS.gold);
      uy += Math.ceil((shown.length + (extra ? 1 : 0)) / cols) * 28;
      rightBottom = uy;
    }
    // ganar desbloquea el siguiente nivel de Sepsis (se elige en la médula ósea)
    if (sepsisNew) {
      const ux = px + 20 + colW;
      let uy = unlocked.length ? rightBottom + 8 : top;
      const head = body(this, ux, uy, `★ ${t('sepsisUnlocked').replace('{n}', sepsisNew)}`, 22, COLORS.red, { wordWrap: { width: colW - 10 } });
      uy += head.height + 2;
      const where = body(this, ux, uy, t('sepsisWhere'), 20, COLORS.textDim, { wordWrap: { width: colW - 10 } });
      rightBottom = uy + where.height;
    }

    // dato real del patógeno que te venció (si cabe)
    const facts = killer && killer.facts && L(killer.facts);
    if (facts && facts.length) {
      const fact = body(this, px + 20, 0, `${t('realFact')}: ${facts[Math.floor(Math.random() * facts.length)]}`, 21, COLORS.blue, { wordWrap: { width: pw - 40 } });
      const fy = Math.max(y + 8, py + ph - 12 - fact.height);
      if (fy + fact.height <= py + ph - 8 && !(right && fy < rightBottom)) fact.setY(fy);
      else fact.destroy();
    }


    const canShare = typeof navigator !== 'undefined' && (navigator.share || navigator.clipboard);
    const bw = canShare ? 210 : 240;
    const gap = canShare ? 226 : 150;
    button(this, W / 2 - gap, H - 36, bw, 44, t('toMenu'), () => this.scene.start('Menu'), { size: 10 });
    if (canShare) button(this, W / 2, H - 36, bw, 44, t('share'), () => this.share(d), { size: 10, color: COLORS.green });
    button(this, W / 2 + gap, H - 36, bw, 44, t('playAgain'), () => this.scene.start('CellSelect'), { size: 10 });
  }

  // Compartir el resultado (WhatsApp, historias...) o copiarlo si no se puede
  share(d) {
    const cell = (CELLS[d.cellId] ? L(CELLS[d.cellId].name) : '') + (d.sepsis ? ` (Sepsis ${d.sepsis})` : '');
    const fl = floorLabel(Math.min(d.floor, TOTAL_FLOORS - 1));
    const killer = d.killedBy && ENEMIES[d.killedBy];
    const es = lang() === 'es';
    const text = d.won
      ? es
        ? `¡Vencí la infección en Inmune como ${cell} en ${fmtTime(d.time)}! ¿Puedes hacerlo más rápido?`
        : `I beat the infection in Inmune as a ${cell} in ${fmtTime(d.time)}! Can you do it faster?`
      : es
        ? `Llegué al piso ${fl} de Inmune como ${cell}${killer ? `, pero me venció ${N(killer)}` : ''}. ¿Llegas más lejos?`
        : `I reached floor ${fl} in Inmune as a ${cell}${killer ? `, but ${N(killer)} got me` : ''}. Can you go further?`;
    const url = /^https?:/.test(location.protocol) ? location.href.split('#')[0] : '';
    const toast = (msg) => {
      const tx = body(this, this.scale.width / 2, this.scale.height - 72, msg, 22, COLORS.green).setOrigin(0.5);
      this.tweens.add({ targets: tx, alpha: 0, delay: 1600, duration: 400, onComplete: () => tx.destroy() });
    };
    if (navigator.share) {
      navigator.share({ title: 'Inmune', text, ...(url ? { url } : {}) }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(url ? `${text} ${url}` : text).then(() => toast(t('copied')), () => {});
    }
  }
}
