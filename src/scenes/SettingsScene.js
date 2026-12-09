import Phaser from 'phaser';
import { Music } from '../systems/sfx.js';
import { t } from '../systems/i18n.js';
import { Save } from '../systems/storage.js';
import { openBackup } from '../systems/backup.js';
import { title, body, button, panel, restartOnResize, COLORS } from '../systems/ui.js';

// Ajustes. Desde el menú se abre como pantalla completa; desde la pausa,
// como capa encima del juego.
export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }

  init(data) {
    this.from = data?.from || 'Menu';
  }

  create() {
    const W = this.scale.width;
    const H = this.scale.height;
    restartOnResize(this, { from: this.from });
    if (this.from === 'Menu') this.cameras.main.setBackgroundColor(COLORS.bg);
    else this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive();

    const pw = Math.min(W - 30, 640);
    // en PC no hay joystick: en su lugar va la lista de teclas
    const touch = Save.isTouch;
    const ph = touch ? 520 : 500;
    const px = W / 2 - pw / 2;
    const py = H / 2 - ph / 2;
    panel(this, px, py, pw, ph);
    title(this, W / 2, py + 28, t('settings'), 16, COLORS.gold);

    const restart = () => this.scene.restart({ from: this.from });
    const row = (y, label, options, current, onPick) => {
      body(this, px + 24, y - 12, label, 24, COLORS.text);
      const bw = Math.min(150, (pw - 220) / options.length - 8);
      options.forEach(([value, text], i) => {
        button(this, px + 210 + bw / 2 + i * (bw + 8), y, bw, 36, text, () => {
          onPick(value);
          restart();
        }, { size: 10, selected: current === value });
      });
    };

    const s = Save.settings;
    row(py + 70, t('language'), [['es', 'Español'], ['en', 'English']], s.lang, (v) => Save.setSetting('lang', v));
    row(
      py + 115,
      t('aim'),
      [
        ['manual', t('aim_manual')],
        ['assist', t('aim_assist')],
        ['auto', t('aim_auto')],
      ],
      s.aim,
      (v) => Save.setSetting('aim', v),
    );
    body(this, px + 24, py + 140, t(`aimHelp_${s.aim}`), 22, COLORS.textDim, { wordWrap: { width: pw - 48 } });
    // música y efectos por separado: se puede jugar solo con efectos, solo con música o en silencio
    body(this, px + 24, py + 188 - 12, t('sound'), 24, COLORS.text);
    const tw = Math.min(200, (pw - 220) / 2 - 8);
    [['music', t('musicLbl')], ['sfx', t('sfxLbl')]].forEach(([key, label], i) => {
      const on = s[key] !== false;
      button(this, px + 210 + tw / 2 + i * (tw + 8), py + 188, tw, 36, `${label}: ${on ? t('on') : t('off')}`, () => {
        Save.setSetting(key, !on);
        Music.refresh();
        restart();
      }, { size: 10, selected: on });
    });

    row(py + 233, t('names'), [['simple', t('names_simple_label')], ['science', t('names_science_label')]], s.names, (v) => Save.setSetting('names', v));
    if (touch) {
      button(this, px + pw - 58, py + 278, 96, 36, t('stickAdjust'), () => {
        Save.setSetting('stickMode', 'fixed');
        this.scene.start('StickPlace', { from: this.from });
      }, { size: 8 });
      row(py + 278, t('stick'), [['float', t('stick_float')], ['fixed', t('stick_fixed')]], s.stickMode, (v) => Save.setSetting('stickMode', v));
      row(py + 323, t('stickSize'), [['normal', t('size_normal')], ['large', t('size_large')]], s.stickSize, (v) => Save.setSetting('stickSize', v));
    } else {
      body(this, px + 24, py + 323 - 12, t('keysLbl'), 24, COLORS.text);
      body(this, px + 210, py + 323 - 14, t('keysHelp'), 20, COLORS.textDim, { wordWrap: { width: pw - 234 } });
    }
    const yPlay = py + (touch ? 368 : 278);
    // el modo de pruebas está escondido (5 toques en la versión del menú) para
    // que nadie lo active por accidente; si ya estaba activado, sigue a la vista
    // cámara (sala entera o un paso más cerca) y disparo (automático o mantener):
    // dos interruptores en una fila, como el sonido
    body(this, px + 24, yPlay - 12, t('playLbl'), 24, COLORS.text);
    [
      ['view', ['close', 'room'], (v) => `${t('camera')}: ${t(`cam_${v}`)}`],
      ['fire', ['hold', 'auto'], (v) => `${t('fireLbl')}: ${t(`fire_${v}`)}`],
    ].forEach(([key, vals, label], i) => {
      const cur = vals.includes(s[key]) ? s[key] : vals[0];
      button(this, px + 210 + tw / 2 + i * (tw + 8), yPlay, tw, 36, label(cur), () => {
        Save.setSetting(key, vals[(vals.indexOf(cur) + 1) % vals.length]);
        if (key === 'view') Save.setSetting('viewSet', true);
        restart();
      }, { size: 9, selected: cur === vals[0] });
    });
    if (s.debug || s.devUnlocked) row(py + 413, t('debugMode'), [[true, t('on')], [false, t('off')]], !!s.debug, (v) => Save.setSetting('debug', v));

    const fromMenu = this.from === 'Menu';
    // desde el menú: Volver, Respaldo y Reiniciar progreso en una fila
    const bw3 = Math.min(190, (pw - 40) / 3);
    const gap3 = bw3 + 10;
    button(this, fromMenu ? W / 2 - gap3 : W / 2, py + ph - 36, fromMenu ? bw3 : 220, 42, t('back'), () => this.close(), { size: 11 });
    if (fromMenu) {
      button(this, W / 2, py + ph - 36, bw3, 42, t('backup'), () => openBackup(this, () => this.scene.restart({ from: this.from })), { size: 11 });
      // doble toque para confirmar: evita borrar el progreso por accidente
      let armed = false;
      const rb = button(this, W / 2 + gap3, py + ph - 36, bw3, 42, t('resetProgress'), () => {
        if (!armed) {
          armed = true;
          rb.setLabel(t('resetConfirm'));
          return;
        }
        Save.resetProgress();
        this.scene.restart({ from: this.from });
      }, { size: 9, color: COLORS.red });
    }
  }

  close() {
    if (this.from === 'Menu') {
      this.scene.start('Menu');
    } else {
      // reinicia la pausa para que tome el idioma nuevo
      this.scene.stop('Pause');
      this.scene.launch('Pause');
      this.scene.stop();
    }
  }
}
