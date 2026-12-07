// Controles táctiles en pixel art: joystick (membrana con su "núcleo" como
// perilla) y botones redondos biselados, con iconos de cada habilidad. Se
// dibujan pequeños y la interfaz los muestra a escala entera (×3 o ×4) para
// que los píxeles se vean iguales que en el resto del juego.
import { makeTexture } from './painter.js';

const OUT = '#12060c';
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((b) => b / 16);

// Botón redondo: contorno oscuro, aro de color con bisel (luz arriba a la
// izquierda, sombra abajo) y relleno tramado translúcido. Cuadro 1: pulsado.
function roundButton(size, col) {
  return (p, f) => {
    const c = size / 2;
    const R = c - 0.6;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - c;
        const dy = y + 0.5 - c + (f ? 0.6 : 0);
        const d = Math.hypot(dx, dy);
        if (d > R) continue;
        const e = R - d;
        const lit = (-dx - dy) / (d || 1);
        if (e < 1) p.set(x, y, `${OUT}cc`);
        else if (e < 2.2) p.set(x, y, lit > 0.35 ? col.light : lit < -0.45 ? col.dark : col.mid);
        else if (e < 3) p.set(x, y, `${col.dark}aa`);
        else {
          // relleno tramado: más denso abajo (como un volumen)
          const dens = (f ? 0.5 : 0.32) + (dy / R) * 0.14;
          if (BAYER[(y & 3) * 4 + (x & 3)] < dens) p.set(x, y, `${col.fill}${f ? '88' : '5a'}`);
        }
      }
    // brillo en el borde superior
    p.set(Math.round(c - R * 0.45), Math.round(c - R * 0.62), col.shine);
    p.set(Math.round(c - R * 0.3), Math.round(c - R * 0.72), col.shine);
  };
}

const PALS = {
  stick: { light: '#fff0f6', mid: '#e8c0d0', dark: '#8a5a70', fill: '#f4d8e0', shine: '#ffffff' },
  attack: { light: '#ffd0e4', mid: '#ff8fb0', dark: '#8a2a50', fill: '#ff8fb0', shine: '#ffffff' },
  skill: { light: '#e0f0ff', mid: '#9fc7ff', dark: '#2e4a8a', fill: '#9fc7ff', shine: '#ffffff' },
  dodge: { light: '#ffffff', mid: '#f4d8e0', dark: '#7a5060', fill: '#f4d8e0', shine: '#ffffff' },
};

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

export function generateHudTextures(scene) {
  makeTexture(scene, 'ui_stick', 34, 34, 2, roundButton(34, PALS.stick));
  makeTexture(scene, 'ui_btn_attack', 36, 36, 2, roundButton(36, PALS.attack));
  makeTexture(scene, 'ui_btn_skill', 24, 24, 2, roundButton(24, PALS.skill));
  makeTexture(scene, 'ui_btn_dodge', 20, 20, 2, roundButton(20, PALS.dodge));
  // perilla: un núcleo rosado con brillo (como la célula que mueves)
  makeTexture(scene, 'ui_knob', 16, 16, 1, (p) => {
    p.blob(8, 8, 6.6, ['#a05a78', '#e0a0bc', '#f4d8e0', '#ffffff']);
    p.blob(8.5, 9, 2.2, ['#5a2a86', '#7b45ad', '#9b6bd0']);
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
