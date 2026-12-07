// Zona 3, el sistema nervioso: patógenos, jefes, neuronas y decoración.
// Pixel art generado por código con el mismo pintor que el resto del juego,
// pero con más detalle: sombreado de 4 tonos, tramado, brillos especulares
// y halos translúcidos (cápsulas) que se ven sobre el tejido.
import { makeTexture, rng, mix } from './painter.js';

const OUT = '#1a0710';

// Tejido nervioso teñido con violeta de cresilo (tinción de Nissl):
// neuropilo violeta oscuro y muros de sustancia blanca (fibras con mielina).
export const BRAIN = {
  void: '#0e0814',
  floorA: '#2a1a3a',
  floorB: '#2f1e40',
  floorC: '#3a2650',
  fleck: '#4e3a6e',
  fleck2: '#1e1230',
  wallTop: '#b8a8d4',
  wallTop2: '#dcd2ee',
  wallFace: '#7a6a9e',
  wallFace2: '#5c4e80',
};

function wob(seed, amp = 0.08, freq = 5) {
  return (a) => 1 + Math.sin(a * freq + seed) * amp + Math.sin(a * (freq + 2) + seed * 2.3) * amp * 0.5;
}

// Halo translúcido (cápsula) solo en los píxeles vacíos alrededor de lo dibujado,
// para que no tape el contorno. El borde exterior lleva puntos más claros.
function capsule(p, cx, cy, rx, ry, fill, rim) {
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      if (p.get(x, y)) continue;
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const d = dx * dx + dy * dy;
      if (d > 1) continue;
      p.set(x, y, d > 0.72 && (x + y) % 2 === 0 ? rim : fill);
    }
  }
}

// ---------- Neisseria meningitidis: diplococo en "granos de café" con cápsula ----------
const GNEG = ['#6a1a30', '#a83a56', '#e0708c', '#ffd0dc'];
function drawMeningo(p, f) {
  const gap = f ? 0.4 : 0;
  for (const side of [-1, 1]) {
    const cx = 8 + side * (2.7 + gap);
    // cara plana hacia la pareja: forma de riñón
    const face = side < 0 ? 0 : Math.PI;
    p.blob(cx, 6, 3, GNEG, (a) => 1 - 0.28 * Math.max(0, Math.cos(a - face)) ** 3, 3.3);
  }
  p.set(8, 5, GNEG[0]);
  p.set(8, 7, GNEG[0]);
  p.outline(OUT);
  capsule(p, 8, 6, 7.8, 5.8, '#f0d0e040', '#ffe8f080');
}

// ---------- Cryptococcus neoformans: levadura con cápsula enorme (tinta china) ----------
const CRYPTO = ['#8a7450', '#bca47a', '#e2d0a6', '#fff6dc'];
function drawCrypto(p, f) {
  const R = rng(61);
  p.blob(8, 8.5, 3.8 + (f ? 0.15 : 0), CRYPTO);
  // gemación de base estrecha, típica de Cryptococcus
  p.blob(11.4, 5.2, 1.6, CRYPTO);
  // vacuolas y núcleo
  p.set(7, 9, '#8a7450');
  p.set(9, 7, '#f6ecd0');
  p.outline(OUT);
  capsule(p, 8.6, 8, 7.6 + (f ? 0.3 : 0), 7.4 + (f ? 0.3 : 0), '#e8f0ff38', '#f4f8ff90');
  // partículas sueltas de polisacárido en el borde
  for (let i = 0; i < 3; i++) {
    const a = R() * Math.PI * 2 + f;
    p.set(8.6 + Math.cos(a) * 7.6, 8 + Math.sin(a) * 7.4, '#f4f8ffb0');
  }
}

// ---------- Toxoplasma gondii: taquizoíto en media luna ----------
function drawToxo(p, f) {
  const bend = f ? 0.075 : 0.095;
  const cols = ['#2e5a7a', '#4a8ab0', '#7ac8e0', '#d0f4ff'];
  for (let x = 0; x < 14; x++) {
    const u = (x - 6.5) / 6.5;
    const half = 1.9 * Math.pow(Math.max(0, 1 - u * u), 0.6) + 0.35;
    const cy = 2.4 + bend * (x - 6.5) * (x - 6.5);
    for (let y = 0; y < 9; y++) {
      const d = (y + 0.5 - cy) / half;
      if (Math.abs(d) > 1) continue;
      // luz desde arriba: tono claro arriba, oscuro abajo
      p.set(x, y, d < -0.4 ? cols[2] : d > 0.45 ? cols[0] : cols[1]);
    }
  }
  // núcleo un poco detrás del centro y complejo apical (punta clara)
  p.set(5, 3, '#3a2a6a');
  p.set(6, 3, '#3a2a6a');
  p.set(12, Math.round(2.4 + bend * 30), cols[3]);
  p.set(8, 2, cols[3]);
  p.outline(OUT);
}

// ---------- Naegleria fowleri: ameba (0-1) y forma flagelada (2-3) ----------
const NAEG = ['#3e5a3a', '#6a8a5e', '#9ec08a', '#e0f4c8'];
function drawNaegleria(p, f) {
  const R = rng(71 + (f % 2));
  if (f < 2) {
    // ameba con seudópodos lobulados (lobopodios)
    p.blob(9, 9, 6.4, NAEG, wob(f * 1.7 + 0.4, 0.2, 3));
    p.blob(14.2 - f, 6 + f, 2.4, NAEG);
    // núcleo con un gran nucléolo central (cariosoma)
    p.disc(8, 9, 2.2, '#c8d8b8');
    p.disc(8, 9, 1.1, '#2a3a4a');
    // vacuola contráctil y "copas" de alimentación con restos rojizos
    p.disc(11.5, 11.5, 1.3, '#d8f0e0');
    p.set(5, 6, '#a83a3a');
    p.set(4, 11, '#a83a3a');
    p.set(12, 8, '#8a2a2a');
    p.outline(OUT);
  } else {
    // forma flagelada: pera pequeña con dos flagelos
    const w = f === 2 ? 1 : -1;
    p.blob(11, 9, 3.4, NAEG, null, 4.2);
    p.disc(11, 9.5, 1.1, '#2a3a4a');
    for (let i = 0; i < 7; i++) {
      const wv = Math.round(Math.sin(i * 0.9) * w);
      p.set(7.5 - i, 7.5 - i * 0.35 + wv, '#c8e0b0');
      p.set(7.5 - i, 10.5 + i * 0.35 - wv, '#c8e0b0');
    }
    p.outline(OUT);
  }
  void R;
}

// ---------- Virus de la rabia: virión en forma de bala (rabdovirus) ----------
// Se dibuja apuntando a la derecha; en el juego se rota hacia donde va.
function bulletVirus(p, f, cx, cy, len, rad, pal, spike, coil) {
  const back = Math.round(cx - len / 2);
  const front = cx + len / 2 - rad;
  const inBody = (x, y) => {
    const dy = y + 0.5 - cy;
    const dxF = x + 0.5 - front;
    if (x < back) return false;
    if (dxF > 0) return dxF * dxF + dy * dy <= rad * rad;
    return Math.abs(dy) <= rad;
  };
  // espículas de glicoproteína G: tallo corto con una perilla
  const off = f ? 1 : 0;
  if (rad >= 5) {
    for (let x = back + 1 + off; x <= front + rad; x += 3) {
      const h = x > front ? Math.sqrt(Math.max(0, rad * rad - (x - front) * (x - front))) : rad;
      if (h < 2) continue;
      p.set(x, cy - h - 1, pal[2]);
      p.set(x, cy - h - 2, spike);
      p.set(x, cy + h, pal[1]);
      p.set(x, cy + h + 1, spike);
    }
    for (const a of [-0.7, 0, 0.7]) {
      p.set(front + Math.cos(a) * (rad + 1), cy + Math.sin(a) * (rad + 1), pal[2]);
      p.set(front + Math.cos(a) * (rad + 2), cy + Math.sin(a) * (rad + 2), spike);
    }
  } else {
    for (let x = back + off; x <= front + rad; x += 2) {
      p.set(x, cy - rad - 1, spike);
      p.set(x, cy + rad, spike);
    }
  }
  // cuerpo cilíndrico: bandas de luz de arriba (claro) a abajo (oscuro)
  for (let y = Math.floor(cy - rad - 1); y <= cy + rad + 1; y++) {
    for (let x = back; x <= front + rad + 1; x++) {
      if (!inBody(x, y)) continue;
      const k = (y + 0.5 - cy) / rad;
      let c = pal[1];
      if (k < -0.6) c = pal[3];
      else if (k < -0.2) c = pal[2];
      else if (k > 0.55) c = pal[0];
      p.set(x, y, c);
    }
  }
  // nucleocápside helicoidal: bandas diagonales visibles a través de la envoltura
  if (coil) {
    for (let x0 = back + 3; x0 < front + rad; x0 += 4) {
      for (let j = -rad + 2; j <= rad - 2; j++) {
        const x = x0 + Math.round(j * 0.5) + off;
        if (!inBody(x, cy + j) || !inBody(x + 2, cy + j)) continue;
        const k = j / rad;
        p.set(x, cy + j, k < -0.2 ? coil[1] : coil[0]);
      }
    }
  }
  // base plana de la "bala"
  for (let y = Math.floor(cy - rad); y <= cy + rad; y++) if (inBody(back, y)) p.set(back, y, pal[0]);
}

function drawRabiesVirion(p, f) {
  bulletVirus(p, f, 5, 4, 8, 2.1, ['#6a3a5a', '#a8608a', '#d898b8', '#ffe0f0'], '#f0c0e0', null);
  p.outline(OUT);
}

function drawRabies(p, f) {
  bulletVirus(p, f, 26, 18, 42, 10, ['#3e1638', '#6e2c64', '#a04e92', '#d88ac8'], '#ffc8ec', ['#4a1a44', '#8a3e7c']);
  // brillo especular a lo largo del cilindro
  for (let x = 10; x < 36; x++) if (x % 5) p.set(x, 10, '#f4c8ea');
  p.outline(OUT);
}

// ---------- Glioblastoma: masa con necrosis central y empalizada de núcleos ----------
const GLIO = ['#3a1e4e', '#5e3478', '#8a5aa8', '#c8a0e0'];
const GLIO_DARK = ['#40205a', '#62358a', '#9060b8', '#c890e8'];
function drawGlioblastoma(p, f) {
  const R = rng(4242);
  const c = 28;
  // prolongaciones infiltrantes (por debajo de la masa)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3 + R() * 0.3;
    const len = 5 + R() * 4;
    let x = c + Math.cos(a) * 18;
    let y = c + Math.sin(a) * 18;
    for (let k = 0; k < 6 + len; k++) {
      const aa = a + Math.sin(k * 0.6 + i + f * 0.8) * 0.25;
      x += Math.cos(aa);
      y += Math.sin(aa);
      p.set(x, y, k > 3 + len ? GLIO[2] : GLIO[1]);
    }
  }
  // masa irregular y oscura (la luz cae arriba a la izquierda)
  p.blob(c, c, 21, GLIO_DARK, (a) => 1 + Math.sin(a * 5 + 0.6) * 0.09 + Math.sin(a * 9 + f * 0.6) * 0.04 + Math.cos(a * 3) * 0.06);
  // densidad celular: núcleos atípicos (morados) y citoplasma (rosado)
  for (let i = 0; i < 150; i++) {
    const a = R() * Math.PI * 2;
    const d = 9 + Math.sqrt(R()) * 11;
    const x = c + Math.cos(a) * d;
    const y = c + Math.sin(a) * d;
    if (!p.get(Math.floor(x), Math.floor(y))) continue;
    const roll = R();
    if (roll < 0.45) p.set(x, y, '#1e0c2a');
    else if (roll < 0.7) p.set(x, y, '#b07ac8');
    else if (roll < 0.8) p.set(x, y, '#d8a8e0');
  }
  // vasos sanguíneos nuevos en ovillo (proliferación "glomeruloide")
  for (const a of [0.5, 2.5, 4.4]) {
    const vx = c + Math.cos(a) * 15;
    const vy = c + Math.sin(a) * 15;
    p.disc(vx, vy, 2.4, '#5a1420');
    p.disc(vx - 0.6, vy - 0.4, 1.6, '#c03848');
    p.set(vx + 1, vy + 1, '#ff8a90');
    p.set(vx - 1, vy - 1, '#ff8a90');
  }
  // empalizada: anillo apretado de núcleos alrededor de la necrosis
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2 + (f ? 0.04 : 0);
    const r = 9.2 + (i % 2) * 0.9;
    p.set(c + Math.cos(a) * r, c + Math.sin(a) * r, '#140820');
  }
  // centro necrótico: tejido muerto rosado-grisáceo con restos de núcleos
  p.blob(c, c, 7.6 + (f ? 0.25 : 0), ['#3a2830', '#5e464e', '#806670', '#a08890'], wob(2, 0.06, 5));
  p.speckle('#2a1418', 10, R, ['#5e464e', '#806670']);
  p.speckle('#c09aa8', 6, R, ['#5e464e', '#806670']);
  // brillo húmedo en la parte alta de la masa
  for (const [x, y] of [[18, 13], [19, 12], [21, 11], [16, 15]]) p.set(x, y, '#e0b8ff');
  p.rim('#e0b8ff');
  p.outline('#0e0614');
}

function drawGlioCell(p, f) {
  // célula glial tumoral con prolongaciones
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + (f ? 0.25 : 0);
    p.line(6, 6, 6 + Math.cos(a) * 5.5, 6 + Math.sin(a) * 5.5, GLIO[2]);
  }
  p.blob(6, 6, 3.4, GLIO);
  p.disc(6.5, 6.5, 1.4, '#24102e');
  p.outline(OUT);
}

// ---------- Neurona (célula anfitriona) ----------
const NEURON = ['#8a6a96', '#b894c4', '#dcc0e6', '#f8ecff'];
function drawNeuron(p) {
  // dendritas (arriba la dendrita apical, abajo las basales) y axón
  p.line(8, 6, 8, 0, NEURON[1]);
  p.line(8, 2, 5, 0, NEURON[1]);
  p.line(8, 3, 11, 1, NEURON[1]);
  p.line(6, 11, 2, 14, NEURON[1]);
  p.line(10, 11, 14, 14, NEURON[1]);
  p.line(5, 9, 1, 8, NEURON[1]);
  p.line(9, 12, 9, 15, NEURON[0]);
  // soma piramidal
  p.blob(8, 8.6, 3.8, NEURON, (a) => 1 + (Math.sin(a) < 0 ? 0.25 * -Math.sin(a) : 0) * (Math.abs(Math.cos(a)) < 0.4 ? 1 : 0.4), 3.4);
  // núcleo claro con nucléolo y grumos de Nissl alrededor
  p.disc(8, 9, 1.7, '#f0e4f8');
  p.set(8, 9, '#3a2050');
  for (const [x, y] of [[5, 8], [11, 8], [6, 11], [10, 11], [7, 6]]) p.set(x, y, '#6a3a8a');
  p.outline(OUT);
}

function drawNeuronInfected(p, f) {
  const R = rng(99);
  const r = 6.6 + (f ? 0.4 : 0);
  // neurona hinchada con un quiste lleno de parásitos / cuerpos de Negri
  p.line(8.5, 3, 8.5, 0, '#a05a8a');
  p.line(3, 12, 1, 15, '#a05a8a');
  p.line(14, 12, 16, 15, '#a05a8a');
  p.blob(8.5, 8.5, r, ['#5a2050', '#8a3a7a', '#b8609e', '#e8a0d0'], wob(1.1, 0.08, 5));
  p.disc(8.5, 8.5, 3.6, '#f0d8ec');
  p.disc(8.5, 8.5, 2.9, '#c890c0');
  for (let y = 6; y <= 11; y++) for (let x = 6; x <= 11; x++) if ((x + y + f) % 2 === 0 && (x - 8.5) ** 2 + (y - 8.5) ** 2 < 7) p.set(x, y, '#6a2a6a');
  p.speckle('#ff9ad0', 4, R, ['#8a3a7a', '#b8609e']);
  p.outline(OUT);
}

function orb(pal, r, size) {
  return (p) => {
    p.blob(size / 2, size / 2, r, pal);
    p.outline(OUT);
  };
}

export function generateBrainTextures(scene) {
  makeTexture(scene, 'meningo', 16, 12, 2, drawMeningo);
  makeTexture(scene, 'crypto', 18, 17, 2, drawCrypto);
  makeTexture(scene, 'toxo', 15, 10, 2, drawToxo);
  makeTexture(scene, 'naegleria', 19, 19, 4, drawNaegleria);
  makeTexture(scene, 'rabiesv', 11, 8, 2, drawRabiesVirion);
  makeTexture(scene, 'rabies', 52, 36, 2, drawRabies);
  makeTexture(scene, 'glioblastoma', 56, 56, 2, drawGlioblastoma);
  makeTexture(scene, 'gliocell', 13, 13, 2, drawGlioCell);
  makeTexture(scene, 'neuron', 16, 16, 1, drawNeuron);
  makeTexture(scene, 'neuron_infected', 17, 17, 2, drawNeuronInfected);
  // vesículas de membrana con endotoxina (LOS): verde amarillento, para no confundirlas con los gránulos del neutrófilo
  makeTexture(scene, 'bleb', 6, 6, 1, orb(['#4a5a10', '#8a9a24', '#c8d860', '#f4ffc8'], 2.2, 6));
  makeTexture(scene, 'saliva', 6, 6, 1, orb(['#3a6a7a', '#7ab0c0', '#c8f0f8', '#ffffff'], 2.2, 6));
  makeTexture(scene, 'glioshot', 7, 7, 1, orb(['#3a1e4e', '#7a4aa0', '#c08ae0', '#f4e0ff'], 2.6, 7));
}

export function createBrainAnimations(anim) {
  anim('meningo_idle', 'meningo', [0, 1], 3);
  anim('crypto_idle', 'crypto', [0, 1], 2);
  anim('toxo_glide', 'toxo', [0, 1], 6);
  anim('naegleria_amoeba', 'naegleria', [0, 1], 3);
  anim('naegleria_flag', 'naegleria', [2, 3], 10);
  anim('rabiesv_idle', 'rabiesv', [0, 1], 6);
  anim('rabies_idle', 'rabies', [0, 1], 4);
  anim('glioblastoma_idle', 'glioblastoma', [0, 1], 2);
  anim('gliocell_idle', 'gliocell', [0, 1], 3);
  anim('neuron_infected_idle', 'neuron_infected', [0, 1], 4);
}

// Decoración del tejido nervioso (marcos 12-17 de `decor`), con tonos apagados
// para no confundirse con enemigos.
export function drawBrainDecor(p, f) {
  if (f === 12) {
    // neurona piramidal lejana
    p.line(8, 7, 8, 0, '#5a4a74');
    p.line(6, 10, 2, 14, '#5a4a74');
    p.line(10, 10, 14, 14, '#5a4a74');
    p.disc(8, 8.5, 2.6, '#6e5a8a');
    p.set(8, 9, '#3a2a50');
  } else if (f === 13) {
    // astrocito: estrella con pies terminales
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      p.line(8, 8, 8 + Math.cos(a) * 7, 8 + Math.sin(a) * 7, '#6a5a7e');
    }
    p.disc(8, 8, 2.2, '#7e6a96');
  } else if (f === 14) {
    // oligodendrocito enrollando mielina en dos axones
    p.rect(0, 4, 16, 1, '#4e4064');
    p.rect(0, 11, 16, 1, '#4e4064');
    p.rect(3, 3, 5, 3, '#8a7ea6');
    p.rect(9, 10, 5, 3, '#8a7ea6');
    p.disc(8, 8, 1.8, '#6a5a86');
    p.line(8, 8, 5, 5, '#6a5a86');
    p.line(8, 8, 11, 10, '#6a5a86');
  } else if (f === 15) {
    // capilar con barrera hematoencefálica (endotelio + pies de astrocito)
    p.disc(8, 8, 5.5, '#4a2a44');
    p.disc(8, 8, 4.2, '#6a2a3a');
    p.disc(8, 8, 2.6, '#3a1622');
    p.ellipse(8, 8, 1.4, 1, '#8a3040');
    for (const [x, y] of [[2, 4], [14, 5], [3, 13], [13, 12]]) p.set(x, y, '#7a6a90');
  } else if (f === 16) {
    // microglía en reposo: soma pequeño y prolongaciones finas muy ramificadas
    p.disc(8, 8, 1.6, '#7a6a5a');
    for (const [x, y] of [[2, 3], [14, 4], [3, 13], [13, 14], [8, 1]]) p.line(8, 8, x, y, '#5e5248');
    p.set(4, 5, '#5e5248');
    p.set(12, 11, '#5e5248');
  } else {
    // haz de axones con nodos de Ranvier
    for (const y of [5, 8, 11]) {
      p.rect(0, y, 16, 1, '#5a4e72');
      for (let x = (y % 4) + 1; x < 16; x += 6) p.set(x, y, '#2a1e3a');
    }
  }
}
