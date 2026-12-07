// Cuadros girados 45° con el método RotSprite: se amplía el sprite ×8 con
// Scale2x (tres veces), se gira y se reduce tomando el píxel central de cada
// bloque. Así los bordes diagonales quedan limpios, sin píxeles deformados.
// Con estos cuadros, un enemigo que apunta en 8 direcciones solo se gira en
// múltiplos de 90° (que no deforman la rejilla) y usa el cuadro diagonal para
// los ángulos intermedios (ver Enemy.rotation).

function scale2x(src, w, h) {
  const out = new Uint32Array(w * h * 4);
  const W = w * 2;
  const at = (x, y) => src[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const P = src[y * w + x];
      const A = at(x, y - 1);
      const B = at(x + 1, y);
      const C = at(x - 1, y);
      const D = at(x, y + 1);
      const o = y * 2 * W + x * 2;
      out[o] = C === A && C !== D && A !== B ? A : P;
      out[o + 1] = A === B && A !== C && B !== D ? B : P;
      out[o + W] = D === C && D !== B && C !== A ? C : P;
      out[o + W + 1] = B === D && B !== A && D !== C ? D : P;
    }
  return out;
}

// Gira un cuadro (ImageData w×h) 45° en sentido horario. Devuelve un ImageData S×S.
function rotate45(img) {
  const { width: w, height: h } = img;
  let px = new Uint32Array(img.data.buffer.slice(0));
  let sw = w;
  let sh = h;
  for (let i = 0; i < 3; i++) {
    px = scale2x(px, sw, sh);
    sw *= 2;
    sh *= 2;
  }
  const S = Math.ceil((w + h) / Math.SQRT2) + 2;
  const out = new ImageData(S, S);
  const o32 = new Uint32Array(out.data.buffer);
  const c = Math.SQRT1_2;
  for (let oy = 0; oy < S; oy++)
    for (let ox = 0; ox < S; ox++) {
      const dx = ox + 0.5 - S / 2;
      const dy = oy + 0.5 - S / 2;
      // giro inverso (-45°) hacia el sprite original
      const sx = (dx * c + dy * c + w / 2) * 8;
      const sy = (-dx * c + dy * c + h / 2) * 8;
      const ix = Math.floor(sx);
      const iy = Math.floor(sy);
      if (ix < 0 || iy < 0 || ix >= sw || iy >= sh) continue;
      o32[oy * S + ox] = px[iy * sw + ix];
    }
  return out;
}

// Crea la textura `${key}_d` con todos los cuadros de `key` girados 45°.
export function bakeDiagonal(scene, key) {
  const dk = `${key}_d`;
  if (scene.textures.exists(dk) || !scene.textures.exists(key)) return dk;
  const tex = scene.textures.get(key);
  const names = tex.getFrameNames().length ? tex.getFrameNames() : ['__BASE'];
  const src = tex.getSourceImage();
  const frames = names.map((n) => {
    const f = tex.get(n);
    const cv = document.createElement('canvas');
    cv.width = f.cutWidth;
    cv.height = f.cutHeight;
    const cx = cv.getContext('2d');
    cx.drawImage(src, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight);
    return { name: n, img: rotate45(cx.getImageData(0, 0, f.cutWidth, f.cutHeight)) };
  });
  const S = frames[0].img.width;
  const canvas = document.createElement('canvas');
  canvas.width = S * frames.length;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  frames.forEach((f, i) => ctx.putImageData(f.img, i * S, 0));
  const out = scene.textures.addCanvas(dk, canvas);
  frames.forEach((f, i) => out.add(f.name, 0, i * S, 0, S, S));
  return dk;
}
