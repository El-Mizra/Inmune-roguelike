import Phaser from 'phaser';
import { t, L } from '../systems/i18n.js';
import { CELLS, CELL_ORDER, isUnlocked, unlockProgress } from '../data/cells.js';
import { title, body, button, panel, fadeIn, restartOnResize, floatingBackdrop, drawPanel, COLORS, FONT_TITLE } from '../systems/ui.js';
import { newRun } from './GameScene.js';
import { Save } from '../systems/storage.js';

export class CellSelectScene extends Phaser.Scene {
  constructor() {
    super('CellSelect');
  }

  init(data) {
    this.selected = data?.selected || 'neutrophil';
  }

  create() {
    const W = this.scale.width;
    const H = this.scale.height;
    this.cameras.main.setBackgroundColor(COLORS.bg);
    fadeIn(this);
    floatingBackdrop(this, 10);
    restartOnResize(this, { selected: this.selected });
    Save.discover('cell_neutrophil');

    title(this, W / 2, 34, t('chooseCell'), 16, COLORS.gold);

    const n = CELL_ORDER.length;
    const cw = Math.min(150, Math.floor((W - 40) / n) - 10);
    const ch = 150;
    const total = n * cw + (n - 1) * 10;
    const x0 = W / 2 - total / 2;
    const cy = 64;
    CELL_ORDER.forEach((id, i) => {
      const c = CELLS[id];
      const x = x0 + i * (cw + 10);
      const sel = id === this.selected;
      const g = this.add.graphics();
      drawPanel(g, x, cy, cw, ch, {
        fill: sel ? 0x5a2236 : COLORS.panel,
        border: sel ? COLORS.accent : isUnlocked(id) ? COLORS.border : COLORS.borderDim,
      });
      const spr = this.add.sprite(x + cw / 2, cy + 58, c.texture, 0).setScale(4);
      if (isUnlocked(id)) spr.play(`${c.texture}_idle`, true);
      else spr.setTint(0x3a2030);
      this.add
        .text(x + cw / 2, cy + 112, L(c.name), {
          fontFamily: '"VT323", monospace',
          fontSize: '22px',
          color: isUnlocked(id) ? COLORS.text : COLORS.textDim,
          align: 'center',
          wordWrap: { width: cw - 8 },
        })
        .setOrigin(0.5, 0);
      if (!isUnlocked(id)) {
        this.add.text(x + cw / 2, cy + 14, t(c.playable ? 'lockedCell' : 'locked'), { fontFamily: FONT_TITLE, fontSize: '10px', color: COLORS.textDim }).setOrigin(0.5);
        // barra de avance hacia el desbloqueo
        const pr = c.playable && unlockProgress(id);
        if (pr) {
          const bw = cw - 28;
          g.fillStyle(0x1a0710, 1).fillRect(x + 14, cy + ch - 12, bw, 5);
          g.fillStyle(COLORS.accent, 1).fillRect(x + 14, cy + ch - 12, Math.round((bw * pr[0]) / pr[1]), 5);
        }
      }
      const z = this.add.zone(x, cy, cw, ch).setOrigin(0).setInteractive({ useHandCursor: true });
      z.on('pointerup', () => {
        if (this.selected !== id) this.scene.restart({ selected: id });
      });
    });

    // ficha de la célula seleccionada
    const c = CELLS[this.selected];
    const py = cy + ch + 14;
    const ph = H - py - 74;
    const pw = Math.min(W - 40, 820);
    const px = W / 2 - pw / 2;
    panel(this, px, py, pw, ph, { alpha: 0.9 });
    const branch = c.branch === 'innate' ? t('innate') : t('adaptive');
    body(this, px + 16, py + 10, `${L(c.name)}  ·  ${branch}`, 26, COLORS.gold);
    const wrap = { wordWrap: { width: pw - 32 } };
    const locked = c.playable && !isUnlocked(this.selected);
    // requisito de desbloqueo abajo; se mide primero para que lo demás quepa encima
    let reqTop = py + ph - 10;
    if (locked) {
      const pr = unlockProgress(this.selected);
      const req = body(this, px + 16, 0, `${t('unlockReq')}: ${L(c.unlock.text)}${pr && pr[1] > 1 ? ` (${pr[0]}/${pr[1]})` : ''}`, 21, COLORS.gold, wrap);
      req.y = py + ph - 8 - req.height;
      reqTop = req.y - 4;
    }
    const bottom = reqTop;
    const facts = c.playable ? L(c.facts) : [];
    const fact = facts[Math.floor(Math.random() * facts.length)];
    // los textos se encogen hasta caber en la ficha (p. ej. linfocito B en móvil)
    for (const [big, small] of [[24, 22], [22, 20], [20, 18], [18, 16], [16, 15]]) {
      const made = [];
      let ty = py + 40;
      const add = (txt, size, color, gap) => {
        const o = body(this, px + 16, ty, txt, size, color, wrap);
        made.push(o);
        ty += o.height + gap;
        return o;
      };
      add(L(c.summary), big, COLORS.text, 8);
      if (c.playable) {
        add(`${t('weaponLabel')}: ${L(c.weapon.name)} — ${L(c.weapon.desc)}`, small, COLORS.pink, 4);
        add(`${t('skillLabel')}: ${L(c.skill.name)} — ${L(c.skill.desc)}`, small, COLORS.blue, 8);
      } else {
        add(t('locked'), small, COLORS.textDim, 0);
      }
      if (ty - 6 <= bottom || small === 15) {
        // el dato real solo si cabe entero
        if (c.playable && isUnlocked(this.selected)) {
          const f = body(this, px + 16, ty, `${t('realFact')}: ${fact}`, small, COLORS.textDim, wrap);
          if (ty + f.height > bottom) f.destroy();
        }
        break;
      }
      made.forEach((o) => o.destroy());
    }

    button(this, W / 2 - 230, H - 36, 200, 44, t('back'), () => this.scene.start('Menu'), { size: 11 });
    // empezar con tutorial (se recuerda la elección para las siguientes partidas)
    const tut = Save.wantsTutorial;
    button(
      this,
      W / 2,
      H - 36,
      210,
      44,
      t(tut ? 'tutOn' : 'tutOff'),
      () => {
        Save.setSetting('tutorial', !tut);
        this.scene.restart({ selected: this.selected });
      },
      { size: 10, selected: tut },
    );
    button(
      this,
      W / 2 + 230,
      H - 36,
      200,
      44,
      t('start'),
      () => {
        this.cameras.main.fadeOut(250, 18, 6, 12);
        this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Game', { run: newRun(this.selected, Save.wantsTutorial) }));
      },
      { size: 12, enabled: isUnlocked(this.selected) },
    );
  }
}
