import { makeTexture } from './painter.js';

// Objetos de la médula ósea (sala inicial):
// - pod / pod_front: nicho de cultivo donde esperan las otras células (el cuerpo
//   de cristal va detrás de la célula y los brillos y burbujas, delante)
// - memcell: célula de memoria con un libro (abre la enciclopedia)
// - thermo: termómetro de la fiebre (elige la dificultad Sepsis)

const OUT = '#1a0710';
const BONE = ['#7a6448', '#b29c74', '#dccaa0', '#fff2d0'];

// pedestal de hueso trabecular con una ranura que brilla
function pedestal(p, x0, x1, y0, y1) {
  for (let y = y0; y <= y1; y++) {
    const k = (y - y0) / Math.max(1, y1 - y0);
    const a = Math.round(x0 - k * 1.5);
    const b = Math.round(x1 + k * 1.5);
    for (let x = a; x <= b; x++) {
      let c = BONE[1];
      if (y === y0) c = BONE[3];
      else if (y === y0 + 1 || x === a) c = BONE[2];
      else if (x === b || y === y1) c = BONE[0];
      p.set(x, y, c);
    }
  }
  // poros del hueso esponjoso
  for (const [x, y] of [[x0 + 3, y0 + 4], [x1 - 4, y0 + 5], [x0 + 8, y1 - 1]]) p.set(x, y, BONE[0]);
}

export function generateHubProps(scene) {
  // --- nicho: parte de atrás (líquido y marco) ---
  makeTexture(scene, 'pod', 26, 34, 1, (p) => {
    const L = 3;
    const R = 22;
    // cúpula + cilindro de cristal
    for (let y = 2; y <= 26; y++) {
      for (let x = L; x <= R; x++) {
        const dx = (x + 0.5 - 13) / 10;
        const dy = (y + 0.5 - 11) / 9;
        if (y < 11 && dx * dx + dy * dy > 1) continue;
        // líquido (plasma de la médula) con un poco de gradiente
        const deep = y > 18 ? '#c0506878' : '#e0809060';
        p.set(x, y, y < 8 ? '#f4d8e030' : deep);
      }
    }
    // menisco del líquido
    for (let x = L + 1; x <= R - 1; x++) p.set(x, 8, '#ffd8e0b0');
    // borde de cristal
    for (let y = 2; y <= 26; y++) {
      for (let x = L - 1; x <= R + 1; x++) {
        const inG = (xx, yy) => {
          if (xx < L || xx > R || yy < 2 || yy > 26) return false;
          const dx = (xx + 0.5 - 13) / 10;
          const dy = (yy + 0.5 - 11) / 9;
          return !(yy < 11 && dx * dx + dy * dy > 1);
        };
        if (inG(x, y)) continue;
        if (inG(x + 1, y) || inG(x - 1, y) || inG(x, y + 1) || inG(x, y - 1)) p.set(x, y, '#9ec8d4');
      }
    }
    // tapa de hueso arriba
    p.rect(10, 0, 6, 2, BONE[2]);
    p.rect(11, 0, 4, 1, BONE[3]);
    p.set(9, 1, BONE[1]);
    p.set(16, 1, BONE[0]);
    pedestal(p, 2, 23, 27, 33);
    // ranura de luz del pedestal
    p.rect(8, 30, 10, 1, '#ff6b8a');
    p.rect(9, 30, 8, 1, '#ffb0c0');
    p.outline(OUT);
  });

  // --- nicho: brillos del cristal y burbujas (delante de la célula) ---
  makeTexture(scene, 'pod_front', 26, 34, 4, (p, f) => {
    // reflejo vertical a la izquierda y destellos de la cúpula
    for (let y = 9; y <= 23; y++) p.set(5, y, y % 5 === 0 ? '#ffffff60' : '#ffffffa0');
    p.set(6, 6, '#ffffffc0');
    p.set(7, 5, '#ffffffa0');
    p.set(8, 4, '#ffffff80');
    p.set(20, 20, '#ffffff50');
    p.set(20, 21, '#ffffff50');
    // burbujas que suben (cada una a su ritmo)
    const bubbles = [
      [9, 24, 0],
      [16, 22, 2],
      [12, 25, 1],
      [19, 24, 3],
    ];
    for (const [x, y0, ph] of bubbles) {
      const y = y0 - (((f + ph) % 4) * 4);
      if (y < 10) continue;
      p.set(x, y, '#fff0f6d0');
      if ((f + ph) % 2) p.set(x + 1, y - 1, '#fff0f680');
    }
  });

  // --- célula de memoria con su libro ---
  makeTexture(scene, 'memcell', 26, 24, 2, (p, f) => {
    const cy = 11 + (f ? -0.4 : 0);
    p.blob(11, cy, 8.2, ['#4a6a98', '#7a9cc8', '#b4cce8', '#eef6ff'], (a) => 1 + Math.sin(a * 4 + f) * 0.03);
    // núcleo grande (los linfocitos de memoria casi no tienen citoplasma)
    p.blob(10.2, cy + 0.4, 5.8, ['#1e2846', '#303f70', '#4a5e9c']);
    p.set(8, Math.round(cy - 2), '#6a84c8');
    p.set(9, Math.round(cy - 2), '#6a84c8');
    // gafas pequeñas: un sabio del sistema inmune
    p.set(8, Math.round(cy), '#ffe46b');
    p.set(11, Math.round(cy), '#ffe46b');
    p.set(9, Math.round(cy), '#c9a030');
    p.set(10, Math.round(cy), '#c9a030');
    // libro abierto
    const by = 14;
    p.rect(13, by + 1, 11, 7, '#7a2a30');
    p.rect(14, by, 4, 7, '#f4ecd0');
    p.rect(19, by, 4, 7, '#fff8e4');
    p.rect(18, by, 1, 7, '#8a5a2a');
    for (let i = 0; i < 3; i++) {
      p.rect(15, by + 2 + i * 2, 2, 1, '#b8a888');
      p.rect(20, by + 2 + i * 2, 2, 1, '#b8a888');
    }
    // una página que se levanta
    if (f) {
      p.rect(19, by - 1, 3, 1, '#fff8e4');
      p.set(22, by - 2, '#fff8e4');
    }
    p.outline(OUT);
    // destello de memoria
    if (f) {
      p.set(3, 2, '#ffe46b');
      p.set(2, 3, '#ffe46b80');
      p.set(4, 3, '#ffe46b80');
      p.set(3, 4, '#ffe46b80');
    }
  });

  // --- termómetro de la fiebre (dificultad Sepsis) ---
  makeTexture(scene, 'thermo', 16, 36, 2, (p, f) => {
    // tabla de hueso detrás
    for (let y = 1; y <= 30; y++) {
      for (let x = 2; x <= 13; x++) {
        if ((y === 1 || y === 30) && (x === 2 || x === 13)) continue;
        p.set(x, y, x === 2 || y === 1 ? BONE[2] : x === 13 || y === 30 ? BONE[0] : BONE[1]);
      }
    }
    pedestal(p, 3, 12, 31, 35);
    // marcas de la escala
    for (let y = 4; y <= 22; y += 3) p.rect(10, y, y % 6 === 4 ? 2 : 1, 1, BONE[0]);
    // tubo de cristal y bulbo
    p.rect(6, 3, 3, 21, '#e8eef4');
    p.set(6, 3, '#c8d4dc');
    p.set(8, 3, '#c8d4dc');
    p.disc(7.5, 26.5, 3.6, '#e8eef4');
    // mercurio rojo (sube y baja un poco)
    const top = f ? 9 : 11;
    p.rect(7, top, 1, 24 - top, '#e02848');
    p.disc(7.5, 26.5, 2.6, '#d02040');
    p.set(6, 25, '#ff7a90');
    p.set(7, 24, '#ff7a90');
    p.set(7, top, '#ff7a90');
    // brillo del cristal
    p.rect(6, 5, 1, 16, '#ffffff');
    p.outline(OUT);
  });

  // --- candado pequeño para las cápsulas bloqueadas ---
  makeTexture(scene, 'lock_icon', 7, 8, 1, (p) => {
    p.rect(1, 0, 5, 1, '#c9b47e');
    p.set(1, 1, '#c9b47e');
    p.set(5, 1, '#c9b47e');
    p.set(1, 2, '#c9b47e');
    p.set(5, 2, '#c9b47e');
    p.rect(0, 3, 7, 5, '#efc24a');
    p.rect(0, 3, 7, 1, '#fff0a0');
    p.rect(0, 7, 7, 1, '#8a5a12');
    p.set(3, 5, '#5a3a10');
    p.set(3, 6, '#5a3a10');
  });
}
