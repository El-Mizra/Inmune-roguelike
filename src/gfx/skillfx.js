// Efectos de las habilidades en pixel art: la red de ADN de la NET y anillos
// que se expanden píxel a píxel (en vez de círculos suaves de Graphics).
// Las texturas se generan una vez por tamaño y se guardan en la caché.
import Phaser from 'phaser';
import { rng } from './painter.js';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((b) => b / 16);

function canvasOf(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const px = (x, y, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
  };
  // línea de Bresenham (sin antialiasing)
  const line = (x0, y0, x1, y1, col, under = null) => {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      if (under) px(x0, y0 + 1, under);
      px(x0, y0, col);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  };
  return { canvas, ctx, px, line };
}

// Red extracelular (NET): hebras de cromatina en abanico desde el centro,
// enlazadas por hebras transversales que cuelgan, con nucleosomas (histonas,
// rosa) en los cruces y destellos de enzimas. Dos cuadros: el segundo brilla
// en otras hebras para que la red "titile".
export function makeNetTexture(scene, R) {
  const key = `net_${R}`;
  if (scene.textures.exists(key)) return key;
  const size = R * 2 + 5;
  const c = size / 2;
  const { canvas, px, line } = canvasOf(size * 2, size);
  const rnd = rng(R * 97 + 13);
  const spokes = 11;
  const ang = [];
  for (let i = 0; i < spokes; i++) ang.push((i / spokes) * Math.PI * 2 + (rnd() - 0.5) * 0.35);
  // puntos de cada hebra radial a distintas distancias (con una leve curva)
  const rings = [0.3, 0.55, 0.78, 0.97];
  const pts = ang.map((a, i) => rings.map((k, j) => {
    const bend = Math.sin(i * 1.7 + j) * 0.12;
    const kk = k * (0.92 + rnd() * 0.12);
    return [c + Math.cos(a + bend) * R * kk, c + Math.sin(a + bend) * R * kk];
  }));
  for (let f = 0; f < 2; f++) {
    const ox = f * size;
    // velo tenue tramado dentro de la red (proteínas de los gránulos)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / R;
        if (d > 0.95) continue;
        const dens = 0.22 * (1 - d * 0.6);
        if (BAYER[(y & 3) * 4 + ((x + f) & 3)] < dens) px(ox + x, y, 'rgba(160,190,255,0.35)');
      }
    const glow = (i) => (i + f) % 3 === 0;
    // hebras radiales
    for (let i = 0; i < spokes; i++) {
      let [x0, y0] = [c, c];
      for (let j = 0; j < rings.length; j++) {
        const [x1, y1] = pts[i][j];
        line(ox + x0, y0, ox + x1, y1, glow(i) ? '#ffffff' : '#d4e2ff', 'rgba(40,50,110,0.55)');
        [x0, y0] = [x1, y1];
      }
    }
    // hebras transversales que unen las radiales (cuelgan un poco hacia afuera)
    for (let j = 1; j < rings.length; j++) {
      for (let i = 0; i < spokes; i++) {
        if ((i + j) % 4 === 3) continue; // huecos irregulares
        const [ax, ay] = pts[i][j];
        const [bx, by] = pts[(i + 1) % spokes][j];
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2;
        const sag = 0.18;
        const sx = mx + (mx - c) * sag;
        const sy = my + (my - c) * sag;
        const col = (i + j + f) % 5 === 0 ? '#ffffff' : '#b8ccf4';
        line(ox + ax, ay, ox + sx, sy, col);
        line(ox + sx, sy, ox + bx, by, col);
      }
    }
    // nucleosomas: cuentas rosadas de 2×2 en los cruces
    for (let i = 0; i < spokes; i++) {
      for (let j = 0; j < rings.length; j++) {
        if ((i * 3 + j) % 2) continue;
        const [x, y] = pts[i][j];
        const X = Math.round(ox + x) - 1;
        const Y = Math.round(y) - 1;
        px(X, Y + 2, 'rgba(30,10,40,0.6)');
        px(X + 1, Y + 2, 'rgba(30,10,40,0.6)');
        px(X, Y, '#ff9ad0');
        px(X + 1, Y, '#d0508f');
        px(X, Y + 1, '#d0508f');
        px(X + 1, Y + 1, '#9a2a66');
      }
    }
    // núcleo: el resto del neutrófilo que se deshizo (NETosis)
    for (const [dx, dy, col] of [[-1, -1, '#c8a8f0'], [0, -1, '#8a5ac0'], [-1, 0, '#8a5ac0'], [0, 0, '#5a2a86'], [1, 0, '#8a5ac0'], [0, 1, '#5a2a86']]) px(ox + Math.round(c) + dx, Math.round(c) + dy, col);
    // destellos de enzimas (elastasa, mieloperoxidasa)
    const sp = rng(R * 7 + f * 101);
    for (let k = 0; k < Math.max(4, Math.round(R / 6)); k++) {
      const a = sp() * Math.PI * 2;
      const d = (0.25 + sp() * 0.65) * R;
      px(ox + c + Math.cos(a) * d, c + Math.sin(a) * d, '#fff6c8');
    }
  }
  const tex = scene.textures.addCanvas(key, canvas);
  tex.add(0, 0, 0, 0, size, size);
  tex.add(1, 0, size, 0, size, size);
  return key;
}

// Anillo de 2 px (borde brillante y una estela tramada hacia dentro), blanco
// para teñirlo. Uno por radio, así la onda crece píxel a píxel sin escalar.
export function makePixelRing(scene, r) {
  const key = `pring_${r}`;
  if (scene.textures.exists(key)) return key;
  const size = r * 2 + 5;
  const c = size / 2;
  const { canvas, px } = canvasOf(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
      const e = r - d;
      if (e < -0.5 || e > 6) continue;
      if (e < 0.7) px(x, y, '#ffffff');
      else if (e < 1.7) px(x, y, '#e8e8e8');
      else if (BAYER[(y & 3) * 4 + (x & 3)] < 0.5 - e * 0.09) px(x, y, '#b8b8b8');
    }
  scene.textures.addCanvas(key, canvas);
  return key;
}

// Onda que se expande de r0 a r1 cambiando de textura (nítida en cada paso)
// y se desvanece al final. Devuelve el sprite por si se quiere ajustar.
export function ringBurst(scene, x, y, r0, r1, color, duration = 300, depth = 12, additive = true) {
  const steps = Math.max(3, Math.round((r1 - r0) / 3));
  const radii = [];
  for (let i = 0; i <= steps; i++) radii.push(Math.round(r0 + ((r1 - r0) * i) / steps));
  for (const r of radii) makePixelRing(scene, r);
  const img = scene.add.image(Math.round(x), Math.round(y), `pring_${radii[0]}`).setDepth(depth).setTint(color);
  if (additive) img.setBlendMode(Phaser.BlendModes.ADD);
  const st = { k: 0 };
  scene.tweens.add({
    targets: st,
    k: 1,
    duration,
    ease: 'Quad.easeOut',
    onUpdate: () => {
      const i = Math.min(radii.length - 1, Math.floor(st.k * radii.length));
      img.setTexture(`pring_${radii[i]}`);
      img.setAlpha(st.k < 0.6 ? 1 : 1 - (st.k - 0.6) / 0.4);
    },
    onComplete: () => img.destroy(),
  });
  return img;
}

// Zarpazo del macrófago: media luna de pseudópodo, dibujada ya girada en una
// de 16 direcciones (nítida, sin rotar el sprite). 3 cuadros: el barrido avanza.
export function makeSwipeTexture(scene, reach, arc, dir16) {
  const key = `swipe_${reach}_${Math.round(arc * 10)}_${dir16}`;
  if (scene.textures.exists(key)) return key;
  const size = reach * 2 + 7;
  const c = size / 2;
  const base = (dir16 / 16) * Math.PI * 2;
  const { canvas, px } = canvasOf(size * 3, size);
  for (let f = 0; f < 3; f++) {
    const ox = f * size;
    const sweep = [0.45, 0.8, 1][f];
    const a0 = -arc / 2;
    const a1 = -arc / 2 + arc * sweep;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - c;
        const dy = y + 0.5 - c;
        const d = Math.hypot(dx, dy);
        if (d > reach + 0.5 || d < reach * 0.45) continue;
        const a = Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - base);
        if (a < a0 || a > a1) continue;
        // más grueso en la punta del barrido; borde exterior brillante
        const along = (a - a0) / (a1 - a0 || 1);
        const inner = reach * (0.85 - 0.3 * along);
        if (d < inner) {
          if (BAYER[(y & 3) * 4 + (x & 3)] < 0.35 * along) px(ox + x, y, 'rgba(212,176,142,0.55)');
          continue;
        }
        const e = reach - d;
        px(ox + x, y, e < 1.2 ? '#fff0dc' : e < 2.6 ? '#ecd0ad' : '#c49a74');
      }
  }
  const tex = scene.textures.addCanvas(key, canvas);
  for (let f = 0; f < 3; f++) tex.add(f, 0, f * size, 0, size, size);
  return key;
}
