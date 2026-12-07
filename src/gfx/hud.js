// Controles táctiles en pixel art, sobrios y planos: joystick, botones con aro
// claro y relleno oscuro translúcido, iconos de cada habilidad y la recarga como
// una cuña que se abre. Se dibujan pequeños y la interfaz los muestra a escala
// entera (×3 o ×4) para que los píxeles se vean iguales que en el resto del juego.
import { makeTexture } from './painter.js';

const OUT = '#12060c';

// Botón plano y sobrio (no compite con el juego): borde oscuro fino, aro claro
// de 2 px y relleno oscuro translúcido. Se lee igual sobre la piel, el
// intestino o el cerebro. Cuadro 1: pulsado (aro blanco y relleno más claro).
function flatButton(size) {
  return (p, f) => {
    const c = size / 2;
    const R = c - 0.5;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
        if (d > R) continue;
        const e = R - d;
        if (e < 1) p.set(x, y, `${OUT}99`);
        else if (e < 2.6) p.set(x, y, f ? '#ffffff' : '#dcd8e8');
        else if (e < 3.4) p.set(x, y, `${OUT}88`);
        else p.set(x, y, f ? '#ffffff38' : `${OUT}5c`);
      }
  };
}

// Recarga en pixel art: una cuña oscura que se va abriendo en el sentido del
// reloj desde arriba (cuadro i = fracción i/N que falta). Mismo tamaño que el botón.
const CD_FRAMES = 24;
function cooldownPie(size) {
  return (p, f) => {
    const c = size / 2;
    const R = c - 2.6;
    const frac = f / CD_FRAMES;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - c;
        const dy = y + 0.5 - c;
        if (Math.hypot(dx, dy) > R) continue;
        // ángulo desde arriba, en el sentido del reloj, de 0 a 1
        const a = (Math.atan2(dx, -dy) / (Math.PI * 2) + 1) % 1;
        if (a >= 1 - frac) p.set(x, y, `${OUT}b0`);
      }
  };
}

// iconos de 13×13 para el centro de los botones
const SKILL_ICONS = {
  // red de ADN con nucleosomas
  net(p) {
    for (const [x0, y0, x1, y1] of [[1, 6, 11, 6], [6, 1, 6, 11], [2, 2, 10, 10], [10, 2, 2, 10]]) p.line(x0, y0, x1, y1, '#dfe8ff');
    for (const [x, y] of [[3, 4], [9, 4], [3, 8], [9, 8], [6, 6]]) {
      p.set(x, y, '#ff9ad0');
      p.set(x + 1, y, '#d0508f');
    }
  },
  // estallido de citocinas (TNF-α)
  m1(p) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      p.line(6 + Math.cos(a) * 3, 6 + Math.sin(a) * 3, 6 + Math.cos(a) * 6, 6 + Math.sin(a) * 6, i % 2 ? '#ffb27a' : '#ffe0b0');
    }
    p.blob(6, 6, 2.2, ['#8a3a10', '#c85a1a', '#ff9a3c', '#ffe0b0']);
  },
  // embestida: doble flecha violeta
  synapse(p) {
    for (const ox of [0, 5]) {
      p.line(ox + 1, 2, ox + 5, 6, '#c9a0ff');
      p.line(ox + 5, 6, ox + 1, 10, '#c9a0ff');
      p.line(ox + 2, 2, ox + 6, 6, '#e8d0ff');
      p.line(ox + 6, 6, ox + 2, 10, '#e8d0ff');
    }
  },
  // célula que se divide en dos
  clonal(p) {
    p.blob(3.5, 6, 3, ['#3a7a5a', '#6aa087', '#93c7ad', '#e6fff2']);
    p.blob(9.5, 6, 3, ['#3a7a5a', '#6aa087', '#93c7ad', '#e6fff2']);
    p.set(6, 6, '#e6fff2');
    p.set(6, 5, '#93c7ad');
  },
  // estrella de anticuerpos
  volley(p) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const x = 6 + Math.cos(a) * 5;
      const y = 6 + Math.sin(a) * 5;
      p.line(6 + Math.cos(a) * 2, 6 + Math.sin(a) * 2, x, y, '#ffe46b');
      p.set(x + Math.cos(a - 1.2), y + Math.sin(a - 1.2), '#fff6c8');
      p.set(x + Math.cos(a + 1.2), y + Math.sin(a + 1.2), '#fff6c8');
    }
    p.set(6, 6, '#ffffff');
  },
  // bomba de ECP con su arco
  ecp(p) {
    p.line(0, 11, 3, 6, '#ffb070');
    p.line(3, 6, 5, 4, '#ffb070');
    p.blob(8, 5, 3.4, ['#7a200c', '#c8481a', '#ff8a4a', '#ffe0b0']);
    p.set(7, 4, '#ffffff');
  },
  // esquiva: dos chevrones con estela
  dodge(p) {
    for (const ox of [1, 6]) {
      p.line(ox, 2, ox + 4, 6, '#ffffff');
      p.line(ox + 4, 6, ox, 10, '#ffffff');
    }
    p.set(0, 6, '#f4d8e0');
  },
  // zarpazo (macrófago)
  claw(p) {
    for (const ox of [0, 3, 6]) p.line(ox + 2, 11, ox + 5, 1, ox === 3 ? '#fff0dc' : '#ecd0ad');
  },
};

export { CD_FRAMES };

export function generateHudTextures(scene) {
  makeTexture(scene, 'ui_stick', 34, 34, 2, flatButton(34));
  makeTexture(scene, 'ui_btn_attack', 38, 38, 2, flatButton(38));
  makeTexture(scene, 'ui_btn_skill', 26, 26, 2, flatButton(26));
  makeTexture(scene, 'ui_btn_dodge', 20, 20, 2, flatButton(20));
  makeTexture(scene, 'ui_cd_skill', 26, 26, CD_FRAMES + 1, cooldownPie(26));
  makeTexture(scene, 'ui_cd_dodge', 20, 20, CD_FRAMES + 1, cooldownPie(20));
  // perilla: un disco claro con volumen suave
  makeTexture(scene, 'ui_knob', 16, 16, 1, (p) => {
    p.blob(8, 8, 6.6, ['#8a869a', '#b8b4c8', '#dcd8e8', '#ffffff']);
    p.outline(OUT);
  });
  // mira del botón de ataque (células que disparan)
  makeTexture(scene, 'ui_cross', 15, 15, 1, (p) => {
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      p.set(Math.round(7 + Math.cos(a) * 4.6), Math.round(7 + Math.sin(a) * 4.6), '#ffffff');
    }
    for (const [x, y] of [[7, 0], [7, 1], [7, 13], [7, 14], [0, 7], [1, 7], [13, 7], [14, 7]]) p.set(x, y, '#ffffff');
    p.set(7, 7, '#ffffff');
    p.outline(OUT);
  });
  for (const [id, draw] of Object.entries(SKILL_ICONS)) {
    makeTexture(scene, `sk_${id}`, 13, 13, 1, (p) => {
      draw(p);
      p.outline(OUT);
    });
  }
}

// Logo del título en pixel art: letras de 5×7 con relleno dorado en bandas,
// brillo arriba, contorno oscuro y una extrusión rojiza de 2 px (relieve).
const GLYPHS = {
  I: ['111', '010', '010', '010', '010', '010', '111'],
  N: ['10001', '11001', '11001', '10101', '10011', '10011', '10001'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  E: ['1111', '1000', '1000', '1110', '1000', '1000', '1111'],
};

export function makeLogo(scene, text) {
  const key = `logo_${text}`;
  if (scene.textures.exists(key)) return key;
  const letters = [...text].filter((ch) => GLYPHS[ch]);
  const gap = 1;
  const w = letters.reduce((a, ch) => a + GLYPHS[ch][0].length, 0) + gap * (letters.length - 1);
  const depth = 2;
  const W = w + 4;
  const H = 7 + depth + 4;
  // bandas del dorado: claro arriba y más oscuro abajo
  const band = ['#fff6c8', '#ffe27a', '#ffd166', '#ffd166', '#f0b440', '#e09a30', '#c87a20'];
  makeTexture(scene, key, W, H, 1, (p) => {
    const on = [];
    let x0 = 2;
    for (const ch of letters) {
      const g = GLYPHS[ch];
      for (let y = 0; y < 7; y++) for (let x = 0; x < g[y].length; x++) if (g[y][x] === '1') on.push([x0 + x, 2 + y]);
      x0 += g[0].length + gap;
    }
    // extrusión hacia abajo
    for (let d = depth; d >= 1; d--) for (const [x, y] of on) p.set(x, y + d, d === depth ? '#5a1426' : '#8a2a3a');
    for (const [x, y] of on) p.set(x, y, band[y - 2]);
    // brillo en los bordes superiores de cada trazo
    for (const [x, y] of on) if (!on.some(([a, b]) => a === x && b === y - 1)) p.set(x, y, y === 2 ? '#ffffff' : '#fff0b0');
    p.outline(OUT);
  });
  return key;
}
