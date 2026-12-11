import { t } from './i18n.js';

// Navegación de menús con teclado: flechas (o WASD) mueven un marco dorado
// entre los elementos que se pueden tocar de la escena de arriba; Enter o
// Espacio los eligen; Esc vuelve (si la escena no tiene ya su propio Esc).
// Funciona con cualquier botón o carta sin tocar cada escena: usa la lista
// de objetos interactivos de Phaser y les envía los mismos eventos que el ratón.

const SKIP = new Set(['Game', 'UI', 'Boot']);
const DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};
const BACK = () => [t('back'), t('close')];

const fakePointer = (x, y) => ({ x, y, worldX: x, worldY: y, wasTouch: false, event: {}, getDistance: () => 0, leftButtonDown: () => false, rightButtonDown: () => false, noButtonDown: () => true });

function topScene(game) {
  const list = game.scene.getScenes(true);
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i];
    if (!s.sys.isActive()) continue;
    if (SKIP.has(s.scene.key)) return null; // en partida, el teclado es del juego
    return s;
  }
  return null;
}

function visible(o) {
  for (let p = o; p; p = p.parentContainer) if (!p.visible || p.alpha === 0) return false;
  return true;
}

function items(scene) {
  const W = scene.scale.width;
  const H = scene.scale.height;
  const out = [];
  for (const o of scene.input._list || []) {
    if (!o.input || !o.input.enabled || !o.active || !visible(o)) continue;
    const b = o.getBounds?.();
    if (!b || b.width < 4 || b.height < 4) continue;
    if (b.width > W * 0.9 && b.height > H * 0.9) continue; // fondos que bloquean
    out.push({ o, x: b.centerX, y: b.centerY, b });
  }
  return out;
}

function drawFocus(scene, it) {
  let g = scene.__kbG;
  if (!g || !g.scene) {
    g = scene.__kbG = scene.add.graphics().setDepth(1000);
  }
  g.clear();
  if (!it) return;
  const { x, y, width: w, height: h } = it.b;
  const x0 = Math.round(x) - 4;
  const y0 = Math.round(y) - 4;
  const x1 = Math.round(x + w) + 4;
  const y1 = Math.round(y + h) + 4;
  const L = 8;
  g.fillStyle(0xffd166, 1);
  // cuatro esquinas en pixel art
  for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
    g.fillRect(sx > 0 ? cx : cx - L, sy > 0 ? cy : cy - 2, L, 2);
    g.fillRect(sx > 0 ? cx : cx - 2, sy > 0 ? cy : cy - L, 2, L);
  }
  scene.children.bringToTop(g);
}

function setFocus(scene, it) {
  const prev = scene.__kbFocus;
  if (prev && prev !== it?.o && prev.scene) prev.emit('pointerout', fakePointer(0, 0));
  scene.__kbFocus = it ? it.o : null;
  if (it) it.o.emit('pointerover', fakePointer(it.x, it.y), it.x, it.y, { stopPropagation() {} });
  drawFocus(scene, it);
}

function move(scene, dx, dy) {
  const list = items(scene);
  if (!list.length) return;
  const cur = list.find((i) => i.o === scene.__kbFocus);
  if (!cur) {
    // primera vez: lo más cercano al centro de la pantalla (p. ej. "Jugar")
    const cx = scene.scale.width / 2;
    const cy = scene.scale.height / 2;
    list.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
    setFocus(scene, list[0]);
    return;
  }
  let best = null;
  let bs = Infinity;
  for (const i of list) {
    if (i === cur) continue;
    const vx = i.x - cur.x;
    const vy = i.y - cur.y;
    const along = vx * dx + vy * dy;
    if (along <= 4) continue;
    const across = Math.abs(vx * dy - vy * dx);
    const s = along + across * 2.5;
    if (s < bs) {
      bs = s;
      best = i;
    }
  }
  if (best) setFocus(scene, best);
}

function press(it) {
  const p = fakePointer(it.x, it.y);
  const ev = { stopPropagation() {} };
  it.o.emit('pointerdown', p, it.x, it.y, ev);
  it.o.emit('pointerup', p, it.x, it.y, ev);
}

export function installKeyboardNav(game) {
  window.addEventListener('keydown', (e) => {
    // escribiendo en un campo de texto (respaldo): el teclado es del campo
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.target?.closest?.('#inmune-dev')) return;
    const scene = topScene(game);
    if (!scene) return;
    const d = DIRS[e.code];
    if (d) {
      e.preventDefault();
      move(scene, d[0], d[1]);
      return;
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      const list = items(scene);
      const cur = list.find((i) => i.o === scene.__kbFocus);
      e.preventDefault();
      if (cur) press(cur);
      else move(scene, 0, 0);
      return;
    }
    if (e.code === 'Escape' || e.code === 'Backspace') {
      // solo si la escena no maneja Esc por su cuenta
      if (e.code === 'Escape' && scene.input.keyboard?.listenerCount('keydown-ESC')) return;
      const labels = BACK();
      const it = items(scene).find((i) => labels.includes(i.o.parentContainer?.label?.text));
      if (it) press(it);
    }
  });
  // si el ratón se mueve, el marco se quita (se ve el resaltado normal)
  window.addEventListener('mousemove', () => {
    const scene = topScene(game);
    if (scene?.__kbG?.scene) scene.__kbG.clear();
    if (scene) scene.__kbFocus = null;
  }, { passive: true });
}
