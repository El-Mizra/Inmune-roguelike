// Red de seguridad para que el juego nunca se quede congelado.
//
// En Phaser, si un fotograma lanza un error, el bucle deja de pedir el
// siguiente fotograma y la pantalla se queda congelada para siempre. Aquí se
// envuelve el paso del juego en try/catch: el error se registra y el juego
// sigue. Si los errores se repiten sin parar, o el móvil pierde el contexto
// gráfico (WebGL), se muestra un aviso con opciones en vez de una pantalla negra.

import Phaser from 'phaser';

const LOG_KEY = 'inmune.errors';
const TXT = {
  es: {
    title: 'Algo salió mal',
    body: 'El juego encontró un error. Tu partida se guardó al empezar el piso. Si quieres ayudar, haz una captura de esta pantalla.',
    gl: 'El teléfono liberó la memoria gráfica del juego. Recarga para seguir; tu partida se guardó al empezar el piso.',
    cont: 'Seguir jugando',
    menu: 'Volver al menú',
    reload: 'Recargar',
  },
  en: {
    title: 'Something went wrong',
    body: 'The game hit an error. Your run was saved at the start of the floor. To help, take a screenshot of this screen.',
    gl: 'Your phone released the game’s graphics memory. Reload to keep playing; your run was saved at the start of the floor.',
    cont: 'Keep playing',
    menu: 'Back to menu',
    reload: 'Reload',
  },
};

function lang() {
  try {
    const s = JSON.parse(localStorage.getItem('inmune.save.v1') || '{}');
    return s.settings?.lang === 'en' ? 'en' : 'es';
  } catch {
    return 'es';
  }
}

// Guarda los últimos errores (para poder diagnosticarlos después).
export function logError(err, where = '') {
  try {
    const list = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
    list.unshift({ t: new Date().toISOString(), where, msg: String(err?.message || err), stack: String(err?.stack || '').split('\n').slice(0, 6).join('\n') });
    localStorage.setItem(LOG_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {
    /* sin almacenamiento */
  }
}

export function lastErrors() {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
  } catch {
    return [];
  }
}

let overlay = null;
function showOverlay(kind, err, game) {
  if (overlay) return;
  const T = TXT[lang()];
  overlay = document.createElement('div');
  overlay.id = 'inmune-guard';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(18,6,12,.92);font-family:"VT323",monospace;color:#f4d8e0;padding:16px;box-sizing:border-box';
  const box = document.createElement('div');
  box.style.cssText = 'max-width:560px;width:100%;border:2px solid #c7787f;background:#2a0f1c;padding:18px;box-sizing:border-box';
  const h = document.createElement('div');
  h.textContent = T.title;
  h.style.cssText = 'font-family:"Press Start 2P",monospace;font-size:14px;color:#ffd166;margin-bottom:12px';
  const p = document.createElement('div');
  p.textContent = kind === 'gl' ? T.gl : T.body;
  p.style.cssText = 'font-size:22px;line-height:1.15;margin-bottom:10px';
  box.append(h, p);
  if (err) {
    const pre = document.createElement('div');
    pre.textContent = String(err.message || err).slice(0, 220);
    pre.style.cssText = 'font-size:18px;color:#c79aa8;margin-bottom:12px;word-break:break-word';
    box.append(pre);
  }
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap';
  const btn = (label, fn) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'flex:1;min-width:140px;font-family:"VT323",monospace;font-size:22px;padding:10px;background:#3a1424;color:#f4d8e0;border:2px solid #c7787f';
    b.onclick = fn;
    row.append(b);
  };
  const close = () => {
    overlay.remove();
    overlay = null;
  };
  if (kind !== 'gl') {
    btn(T.cont, close);
    btn(T.menu, () => {
      close();
      try {
        for (const s of game.scene.getScenes(true)) game.scene.stop(s.scene.key);
        game.scene.start('Menu');
      } catch {
        location.reload();
      }
    });
  }
  btn(T.reload, () => location.reload());
  box.append(row);
  overlay.append(box);
  (document.fullscreenElement || document.body).append(overlay);
}

// Debe llamarse ANTES de crear el juego: Phaser enlaza `step` al arrancar el bucle.
export function installGuard() {
  const step = Phaser.Game.prototype.step;
  let recent = [];
  Phaser.Game.prototype.step = function guardedStep(time, delta) {
    try {
      step.call(this, time, delta);
    } catch (err) {
      console.error(err);
      const now = performance.now();
      recent = recent.filter((t) => now - t < 3000);
      recent.push(now);
      // el primer error de cada racha se guarda; si se repite muchas veces seguidas, se avisa
      if (recent.length === 1) logError(err, activeScenes(this));
      if (recent.length >= 20) showOverlay('error', err, this);
    }
  };
  window.addEventListener('error', (e) => logError(e.error || e.message, 'window'));
  window.addEventListener('unhandledrejection', (e) => logError(e.reason, 'promise'));
}

function activeScenes(game) {
  try {
    return game.scene.getScenes(true).map((s) => s.scene.key).join(',');
  } catch {
    return '';
  }
}

// Avisos de pérdida del contexto gráfico (típico en móviles con poca memoria
// o al volver a la pestaña después de mucho tiempo).
export function watchContext(game) {
  const canvas = game.canvas;
  if (!canvas) return;
  let timer = null;
  canvas.addEventListener('webglcontextlost', () => {
    logError('webglcontextlost', activeScenes(game));
    clearTimeout(timer);
    // Phaser intenta recuperarlo solo; si no lo logra pronto, se ofrece recargar
    timer = setTimeout(() => showOverlay('gl', null, game), 2500);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(timer);
    if (overlay) {
      overlay.remove();
      overlay = null;
    }
  });
}
