// Texturas de efectos en pixel art (en vez de círculos suaves de Graphics).
// Se dibujan en blanco y gris y se tiñen en el juego con setTint.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((b) => b / 16);

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// kind: 'puddle' (charco con borde ondulado y burbujas), 'fog' (niebla tramada)
// o 'ring' (aviso: anillo discontinuo de 1 px). Dos cuadros para animarlo.
export function makeHazardTexture(scene, key, kind, r) {
  if (scene.textures.exists(key)) return key;
  const size = r * 2 + 3;
  const c = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size * 2;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const px = (x, y, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, 1, 1);
  };
  for (let f = 0; f < 2; f++) {
    const ox = f * size;
    const R = rng(r * 31 + 7);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - c;
        const dy = y + 0.5 - c;
        const a = Math.atan2(dy, dx);
        const d = Math.sqrt(dx * dx + dy * dy) / r;
        const b = BAYER[(y & 3) * 4 + (x & 3)];
        if (kind === 'ring') {
          const dash = Math.floor(((a + Math.PI) * r) / 3 + f) % 2;
          if (Math.abs(d * r - r) < 0.75 && dash) px(ox + x, y, '#ffffff');
          continue;
        }
        const edge = 1 + Math.sin(a * 5 + f * 0.8) * 0.07 + Math.sin(a * 9 + 1.3) * 0.04;
        if (d > edge) continue;
        if (kind === 'fog') {
          // densidad que baja hacia el borde, en tramado
          const dens = (1 - d / edge) * 1.3;
          if (dens > b) px(ox + x, y, dens > 0.9 ? '#ffffff' : '#d8d8d8');
        } else {
          let col = d > edge - 1.5 / r ? '#ffffff' : d < 0.55 && b > 0.5 ? '#b0b0b0' : '#c8c8c8';
          if (d > edge - 2.5 / r && d <= edge - 1.5 / r) col = '#e0e0e0';
          px(ox + x, y, col);
        }
      }
    if (kind === 'puddle') {
      // burbujas que suben (cambian de sitio entre cuadros)
      for (let i = 0; i < Math.max(2, Math.floor(r / 4)); i++) {
        const a = R() * Math.PI * 2;
        const dd = R() * r * 0.6;
        const bx = Math.round(c + Math.cos(a) * dd + (f ? 1 : 0));
        const by = Math.round(c + Math.sin(a) * dd - (f ? 1 : 0));
        px(ox + bx, by, '#ffffff');
        px(ox + bx + 1, by, '#e8e8e8');
        px(ox + bx, by + 1, '#909090');
      }
    }
  }
  const tex = scene.textures.addCanvas(key, canvas);
  tex.add(0, 0, 0, 0, size, size);
  tex.add(1, 0, size, 0, size, size);
  return key;
}
