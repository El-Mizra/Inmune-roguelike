import { t } from './i18n.js';
import { exportCode, importCode } from './storage.js';

// Ventana de respaldo del progreso. Va en HTML encima del juego porque
// Phaser no tiene campos de texto y hace falta copiar y pegar el código.
export function openBackup(scene, onImported) {
  if (document.getElementById('inmune-backup')) return;
  scene.input.enabled = false;
  const wrap = document.createElement('div');
  wrap.id = 'inmune-backup';
  wrap.style.cssText =
    'position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;' +
    'background:rgba(0,0,0,.7);padding:12px;font-family:VT323,monospace;';
  const box = document.createElement('div');
  box.style.cssText =
    'width:min(600px,100%);max-height:100%;overflow:auto;background:#2a0f1c;color:#f4e9ee;' +
    'border:3px solid #8a2a45;box-shadow:inset 0 2px 0 #b5476a;padding:16px;font-size:20px;line-height:1.2;';
  const h = document.createElement('div');
  h.textContent = t('backupTitle');
  h.style.cssText = 'font-family:"Press Start 2P",monospace;font-size:13px;color:#ffd166;margin-bottom:10px;';
  const help = document.createElement('p');
  help.textContent = t('backupHelp');
  help.style.cssText = 'margin:0 0 10px;color:#cdb8c2;';
  const area = document.createElement('textarea');
  area.value = exportCode();
  area.rows = 4;
  area.spellcheck = false;
  area.setAttribute('aria-label', t('backupTitle'));
  area.style.cssText =
    'width:100%;box-sizing:border-box;font:16px/1.2 monospace;background:#12060c;color:#f4e9ee;' +
    'border:2px solid #8a2a45;padding:8px;resize:vertical;word-break:break-all;';
  const status = document.createElement('p');
  status.style.cssText = 'margin:8px 0;min-height:24px;color:#7de0a6;';
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;';
  const mk = (label, bg, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText =
      `flex:1 1 140px;min-height:44px;font:11px "Press Start 2P",monospace;cursor:pointer;` +
      `background:${bg};color:${bg === '#ffd166' ? '#12060c' : '#f4e9ee'};border:2px solid #8a2a45;`;
    b.addEventListener('click', fn);
    row.appendChild(b);
    return b;
  };
  const say = (msg, color = '#7de0a6') => {
    status.textContent = msg;
    status.style.color = color;
  };
  mk(t('backupCopy'), '#ffd166', async () => {
    area.value = exportCode();
    area.focus();
    area.select();
    let ok = false;
    try {
      await navigator.clipboard.writeText(area.value);
      ok = true;
    } catch {
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
    }
    say(ok ? t('backupCopied') : t('backupCopyManual'), ok ? '#7de0a6' : '#ffd166');
  });
  mk(t('backupLoad'), '#3a1526', () => {
    if (!area.value.trim() || area.value.trim() === exportCode()) {
      area.value = '';
      area.focus();
      say(t('backupPaste'), '#ffd166');
      return;
    }
    if (importCode(area.value)) {
      say(t('backupLoaded'));
      setTimeout(() => {
        close();
        onImported?.();
      }, 700);
    } else {
      say(t('backupBad'), '#ff6b8a');
    }
  });
  // si la pantalla completa empieza o termina con la ventana abierta, la ventana se muda
  const follow = () => (document.fullscreenElement || document.body).appendChild(wrap);
  document.addEventListener('fullscreenchange', follow);
  const close = () => {
    document.removeEventListener('fullscreenchange', follow);
    wrap.remove();
    scene.input.enabled = true;
  };
  mk(t('close'), '#3a1526', close);
  wrap.addEventListener('pointerdown', (e) => {
    if (e.target === wrap) close();
  });
  wrap.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
  });
  box.append(h, help, area, status, row);
  wrap.appendChild(box);
  // en pantalla completa solo se ve ese elemento: la ventana va dentro de él
  (document.fullscreenElement || document.body).appendChild(wrap);
}
