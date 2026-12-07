import { makeTexture } from './painter.js';

// Decoración grande del suelo (48×48, sin colisión): una o dos por sala.
// Colores apagados, cerca del tono del suelo, para no confundirse con enemigos.
// Cuadros: zona × 2 + variante (piel 0-1, intestino 2-3, cerebro 4-5, médula 6-7).
export const BIG_DECOR = { skin: 0, gut: 2, brain: 4, marrow: 6 };

function hairFollicle(p) {
  // folículo piloso con su glándula sebácea (piel)
  p.ellipse(22, 30, 7, 10, '#5e2e44');
  p.ellipse(22, 31, 5, 8, '#6e3a50');
  p.ellipse(22, 37, 4, 3, '#8a4a5e'); // bulbo con la papila
  p.disc(22, 38, 1.5, '#5e2e44');
  // tallo del pelo que sale en diagonal
  for (let i = 0; i < 30; i++) {
    const x = 22 + i * 0.55;
    const y = 34 - i;
    p.set(x, y, '#2e1620');
    p.set(x + 1, y, '#4a2a30');
  }
  // glándula sebácea: lobulillos claros, como un racimo
  for (const [x, y, r] of [[31, 28, 4], [35, 32, 3.5], [30, 35, 3.5], [36, 26, 3]]) {
    p.disc(x, y, r, '#7a4a50');
    p.disc(x - 0.5, y - 0.5, r - 1.2, '#94605e');
    p.set(x - 1, y - 1, '#a87470');
  }
  // músculo erector del pelo
  p.line(10, 16, 18, 30, '#56283a');
  p.line(11, 16, 19, 30, '#56283a');
}

function sweatGland(p) {
  // glándula sudorípara: túbulo enrollado y su conducto hacia la superficie
  const tube = (x, y) => {
    p.disc(x, y, 2.2, '#6e3a50');
    p.set(x, y, '#3e1a28');
  };
  for (let a = 0; a < Math.PI * 7; a += 0.12) {
    const r = 6 + Math.sin(a * 1.7) * 3;
    tube(24 + Math.cos(a) * r, 30 + Math.sin(a) * r * 0.7);
  }
  for (let y = 4; y < 22; y++) tube(24 + Math.sin(y * 0.5) * 2, y);
  // capilares que lo rodean
  for (const [x, y] of [[10, 34], [38, 22], [36, 40]]) {
    p.rect(x, y, 3, 2, '#7a3446');
    p.set(x + 1, y, '#9a4a5a');
  }
}

function crypt(p) {
  // cripta de Lieberkühn en corte transversal: roseta de células alrededor de la luz
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const cx = 24 + Math.cos(a) * 11;
    const cy = 24 + Math.sin(a) * 11;
    const goblet = i % 4 === 1;
    p.disc(cx, cy, 4.2, goblet ? '#6a4c3a' : '#4c2c1e');
    p.disc(cx - 0.6, cy - 0.6, 3, goblet ? '#7a5a46' : '#583424');
    // núcleo en la base de la célula (lejos de la luz)
    p.disc(24 + Math.cos(a) * 13.5, 24 + Math.sin(a) * 13.5, 1.2, '#2e1810');
  }
  p.disc(24, 24, 5, '#3a2016');
  p.disc(23, 23, 2.5, '#46281c');
  // bacterias del moco
  p.set(22, 25, '#5a7a5a');
  p.set(26, 22, '#6a8aa8');
}

function villus(p) {
  // vellosidad intestinal en corte longitudinal: dedo con capilar y vaso quilífero
  for (let y = 6; y < 44; y++) {
    const w = y < 12 ? 4 + (y - 6) * 0.9 : 9;
    for (let x = -w; x <= w; x++) p.set(24 + x, y, Math.abs(x) > w - 2 ? '#5a3626' : '#4c2c1e');
  }
  p.ellipse(24, 8, 6, 3, '#5a3626');
  // capilar en asa y quilífero central blanco
  for (let y = 12; y < 44; y++) {
    p.set(20, y, '#5e2a1e');
    p.set(28, y, '#5e2a1e');
    p.set(24, y, '#6a5444');
  }
  for (let x = 20; x <= 28; x++) p.set(x, 11, '#5e2a1e');
  // células caliciformes en el borde
  for (const y of [16, 26, 36]) {
    p.disc(16, y, 1.5, '#7a5a48');
    p.disc(32, y + 4, 1.5, '#7a5a48');
  }
}

function capillary(p) {
  // capilar del cerebro con los pies de un astrocito (barrera hematoencefálica)
  for (let x = 2; x < 46; x++) {
    const y = 34 + Math.round(Math.sin(x * 0.18) * 2);
    for (let k = -3; k <= 3; k++) p.set(x, y + k, Math.abs(k) === 3 ? '#4a3a5a' : '#3a2436');
    if (x % 9 === 3) {
      p.rect(x, y - 1, 3, 2, '#6a2a3a');
      p.set(x + 1, y - 1, '#8a3a4a');
    }
  }
  // astrocito: cuerpo estrellado con prolongaciones que abrazan el capilar
  p.disc(24, 16, 4, '#3a3e5c');
  p.disc(23, 15, 2.5, '#4a4e70');
  for (const [x, y] of [[12, 30], [20, 31], [30, 31], [38, 30], [10, 6], [40, 8], [24, 3]]) {
    p.line(24, 16, x, y, '#363a56');
    if (y > 25) p.rect(x - 2, y, 5, 1, '#4a4e70');
  }
}

function pyramidal(p) {
  // neurona piramidal de la corteza: soma triangular, dendrita apical y axón
  for (let y = 0; y < 10; y++) {
    const w = Math.floor(y * 0.7);
    for (let x = -w; x <= w; x++) p.set(24 + x, 22 + y, y > 7 ? '#2e3250' : '#363c58');
  }
  p.disc(24, 28, 1.6, '#4a5274');
  p.line(24, 22, 24, 2, '#343a56');
  p.line(24, 10, 18, 4, '#2e3250');
  p.line(24, 14, 31, 8, '#2e3250');
  p.line(18, 31, 8, 38, '#2e3250');
  p.line(30, 31, 40, 37, '#2e3250');
  // axón con vaina de mielina (segmentos claros) hacia abajo
  for (let y = 32; y < 47; y++) p.set(24, y, (y >> 2) % 2 ? '#4e5478' : '#2a2e48');
}

function adipocytes(p) {
  // adipocitos de la médula: grandes gotas de grasa con el núcleo aplastado al borde
  for (const [x, y, r] of [[16, 18, 8], [31, 16, 7], [24, 31, 8.5], [38, 30, 6], [10, 33, 6]]) {
    p.disc(x, y, r, '#8a3a40');
    p.disc(x, y, r - 1, '#a8705a');
    p.disc(x - 1, y - 1, r - 2.5, '#b88a64');
    p.rect(Math.round(x + r - 3), Math.round(y), 2, 1, '#4a1019');
  }
}

function megakaryocyte(p) {
  // megacariocito: célula gigante de núcleo lobulado que suelta plaquetas
  p.blob(24, 24, 11, ['#6a2a3a', '#7a3446', '#8a4050', '#9a4a5a']);
  for (const [x, y] of [[20, 22], [26, 20], [28, 27], [21, 28], [24, 24]]) p.disc(x, y, 3, '#4a1a3a');
  for (const [x, y] of [[38, 14], [41, 20], [37, 34], [11, 36], [9, 14]]) {
    p.rect(x, y, 2, 2, '#b07a8a');
    p.set(x, y, '#c89aa8');
  }
}

const DRAW = [hairFollicle, sweatGland, crypt, villus, capillary, pyramidal, adipocytes, megakaryocyte];

export function generateBigDecor(scene) {
  makeTexture(scene, 'decor_big', 48, 48, DRAW.length, (p, f) => DRAW[f](p));
}
