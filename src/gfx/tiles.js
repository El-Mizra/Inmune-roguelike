import { rng, hexToRgb } from './painter.js';

// Escenarios: baldosas con autotile, suelo sin cuadrícula y manchas de tejido.
//
// El mapa lógico (dungeon.js) solo distingue vacío (0), muro (1), cara de muro
// (2) y suelo (3+). Aquí se traduce a un mapa VISUAL:
//  - Los muros miden dos baldosas: la cara (abajo) y la parte superior (arriba),
//    que ocupa el vacío de encima de la cara.
//  - La parte superior elige su baldosa según sus vecinos (autotile): borde con
//    luz arriba y a la izquierda, sombra abajo y a la derecha, labio sobre la cara.
//  - Bajo los muros que dan al vacío se ve su cara exterior, más oscura.
//  - Todas las baldosas de suelo comparten el color base y solo cambian en los
//    detalles; las manchas grandes van en una capa aparte (drawFloorStains).

// Paletas por zona (tinciones de histología: H&E en piel e intestino, Nissl en
// el cerebro; hueso y médula roja en la médula ósea).
export const TILESETS = {
  skin: {
    void: '#12060c', edge: '#1a0710',
    floor: '#4a2232', stainL: '#56293c', stainD: '#3e1a28', mote: '#6e3a50', mote2: '#36162a', fiber: '#5e2e44',
    top: '#d89aa0', top2: '#f0c0c0', topD: '#b87882', topT: '#c88890',
    face: '#9a4a5a', faceL: '#b8606e', faceD: '#7a3446', faceX: '#c87c88', shadow: '#3a1220',
  },
  gut: {
    void: '#12060c', edge: '#1a0710',
    floor: '#3a2016', stainL: '#46281c', stainD: '#2e1810', mote: '#5a3626', mote2: '#26120c', fiber: '#4c2c1e',
    top: '#c98a6a', top2: '#f0b898', topD: '#a86c50', topT: '#b87a5c',
    face: '#8a4a3a', faceL: '#a8604a', faceD: '#6a3428', faceX: '#4a2018', shadow: '#2a120a',
    micro: ['#5a7a5a', '#6a8aa8'],
  },
  brain: {
    void: '#0e0814', edge: '#0a0610',
    floor: '#1e2032', stainL: '#262a40', stainD: '#181a28', mote: '#363c58', mote2: '#121420', fiber: '#2a2e48',
    top: '#c0b8d8', top2: '#e4e0f0', topD: '#9a92b8', topT: '#aca4c8',
    face: '#7a7498', faceL: '#948eb2', faceD: '#5c5678', faceX: '#b0a8cc', shadow: '#141224',
  },
  marrow: {
    void: '#12060c', edge: '#1a0710',
    floor: '#5c1622', stainL: '#6e1c2a', stainD: '#4a1019', mote: '#8a2c3c', mote2: '#3a0c14', fiber: '#682030',
    top: '#d8c8a8', top2: '#f0e6cc', topD: '#b0a080', topT: '#c4b494',
    face: '#a8987a', faceL: '#c0b090', faceD: '#86765c', faceX: '#6a5a44', shadow: '#2a2014',
    fat: '#d8bc6a',
  },
};

// Ganglio linfático (sala de tienda): tejido linfoide azulado con folículos
export const NODE_PAL = { floor: '#222a48', stainD: '#1a2038', follicle: '#2e3c6e', follicleL: '#3c4e88', dot: '#8aa0d8', sinus: '#34437c', capsule: '#8a7a68' };

// Cápsula del ganglio: los muros de su sala se tiñen (tinte de la baldosa, que
// conserva su relieve) y se funden poco a poco con los de la zona.
export const CAPSULE_TINT = { skin: 0xc0bcf4, gut: 0xc8c0f0, brain: 0xf4c8e4, marrow: 0xc8c4f0 };

// Índices del mapa visual
const TOP0 = 1; // 24 combinaciones (N, E, O, estado del sur) × 2 variantes
const FACE0 = TOP0 + 48; // extremos abiertos (O, E) × 3 variantes
const OUTER0 = FACE0 + 12; // cara exterior: extremos × 2 variantes
const FLOOR0 = OUTER0 + 8; // 8 variantes de suelo
const COUNT = FLOOR0 + 8;
export const VIS_SOLID_MAX = FLOOR0 - 1;

const topIndex = (n, e, w, s, v) => TOP0 + ((((n * 2 + e) * 2 + w) * 3 + s) * 2 + v);
const faceIndex = (wo, eo, v) => FACE0 + ((wo * 2 + eo) * 3 + v);
const outerIndex = (wo, eo, v) => OUTER0 + ((wo * 2 + eo) * 2 + v);

// ---------------------------------------------------------------------------
// Dibujo de la hoja de baldosas
export function drawTileset(scene, key, style) {
  const P = TILESETS[style];
  const T = 16;
  const canvas = document.createElement('canvas');
  canvas.width = T * COUNT;
  canvas.height = T;
  const ctx = canvas.getContext('2d');
  let ox = 0;
  const px = (c, x, y, w = 1, h = 1) => {
    ctx.fillStyle = c;
    ctx.fillRect(ox + x, y, w, h);
  };
  const at = (i) => (ox = i * T);

  // 0: vacío, con un leve grano para que no sea un negro plano
  at(0);
  px(P.void, 0, 0, T, T);

  // --- parte superior del muro ---
  for (let n = 0; n < 2; n++)
    for (let e = 0; e < 2; e++)
      for (let w = 0; w < 2; w++)
        for (let s = 0; s < 3; s++)
          for (let v = 0; v < 2; v++) {
            at(topIndex(n, e, w, s, v));
            drawTop(px, P, style, n, e, w, s, v);
          }
  // --- cara del muro y cara exterior ---
  for (let wo = 0; wo < 2; wo++)
    for (let eo = 0; eo < 2; eo++) {
      for (let v = 0; v < 3; v++) {
        at(faceIndex(wo, eo, v));
        drawFace(px, P, style, wo, eo, v, false);
      }
      for (let v = 0; v < 2; v++) {
        at(outerIndex(wo, eo, v));
        drawFace(px, P, style, wo, eo, v, true);
      }
    }
  // --- suelo ---
  for (let v = 0; v < 8; v++) {
    at(FLOOR0 + v);
    drawFloor(px, P, style, v);
  }

  // Extrusión de 1 px alrededor de cada baldosa (margen 1, separación 2): evita
  // las líneas finas entre baldosas al escalar a tamaños no enteros.
  const E = T + 2;
  const ext = document.createElement('canvas');
  ext.width = E * COUNT;
  ext.height = E;
  const x2 = ext.getContext('2d');
  x2.imageSmoothingEnabled = false;
  for (let i = 0; i < COUNT; i++) {
    const o = i * E;
    x2.drawImage(canvas, i * T, 0, T, T, o + 1, 1, T, T);
    x2.drawImage(canvas, i * T, 0, T, 1, o + 1, 0, T, 1);
    x2.drawImage(canvas, i * T, T - 1, T, 1, o + 1, T + 1, T, 1);
    x2.drawImage(ext, o + 1, 0, 1, E, o, 0, 1, E);
    x2.drawImage(ext, o + T, 0, 1, E, o + T + 1, 0, 1, E);
  }
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, ext);
}

// Parte superior: textura del órgano + bordes según los vecinos.
// s: 0 sigue el muro, 1 debajo hay una cara (labio de luz), 2 borde abierto
function drawTop(px, P, style, n, e, w, s, v) {
  const R = rng(1000 + v * 97 + style.length * 13);
  px(P.top, 0, 0, 16, 16);
  if (style === 'skin') {
    // dermis densa: haces de colágeno ondulados y suaves, sin rayas regulares
    for (let i = 0; i < 2; i++) {
      let x = 2 + Math.floor(R() * 5);
      let y = 4 + i * 6 + Math.floor(R() * 2);
      const len = 5 + Math.floor(R() * 4);
      for (let k = 0; k < len && x < 14; k++, x++) {
        if (k % 4 === 3) y += R() < 0.5 ? -1 : 1;
        px(P.topT, x, Math.max(2, Math.min(13, y)));
      }
    }
    px(P.top2, 3 + Math.floor(R() * 10), 3 + Math.floor(R() * 10));
  } else if (style === 'gut') {
    // capa muscular vista desde arriba: haces redondeados y suaves
    for (let i = 0; i < 2; i++) {
      const cx = 3 + Math.floor(R() * 8);
      const cy = 3 + i * 6 + Math.floor(R() * 3);
      px(P.topT, cx, cy, 4, 2);
      px(P.topT, cx + 1, cy - 1, 2, 1);
      px(P.top2, cx + 1, cy - 1, 1, 1);
    }
  } else if (style === 'brain') {
    // sustancia blanca: fibras mielinizadas onduladas
    for (let i = 0; i < 3; i++) {
      const y0 = 3 + i * 4 + Math.floor(R() * 2);
      const ph = Math.floor(R() * 8);
      for (let x = 1; x < 15; x++) if ((x + ph) % 9 !== 0) px(i === 1 ? P.top2 : P.topD, x, y0 + (((x + ph) >> 2) % 2));
    }
  } else {
    // hueso trabecular: láminas en arco y osteocitos en sus lagunas
    for (let i = 0; i < 2; i++) {
      const y0 = 4 + i * 6 + Math.floor(R() * 2);
      for (let x = 2; x < 14; x++) px(P.topD, x, y0 + (x < 5 || x > 10 ? 1 : 0));
    }
    for (let i = 0; i < 3; i++) px(P.faceX, 2 + Math.floor(R() * 11), 2 + Math.floor(R() * 12), 2, 1);
  }
  // bordes: luz arriba e izquierda, sombra abajo y derecha
  if (!n) {
    px(P.edge, 0, 0, 16, 1);
    px(P.top2, 0, 1, 16, 1);
  }
  if (!w) {
    px(P.edge, 0, 0, 1, 16);
    px(P.top2, 1, n ? 0 : 1, 1, n ? 16 : 15);
  }
  if (!e) {
    px(P.topD, 14, n ? 0 : 1, 1, 16);
    px(P.edge, 15, 0, 1, 16);
  }
  if (s === 1) {
    // labio que recibe la luz justo antes de la cara
    px(P.top2, w ? 0 : 1, 15, 16 - (w ? 0 : 1) - (e ? 0 : 1), 1);
  } else if (s === 2) {
    px(P.topD, w ? 0 : 1, 14, 16 - (w ? 0 : 1) - (e ? 0 : 1), 1);
    px(P.edge, 0, 15, 16, 1);
  }
  // esquinas exteriores redondeadas
  if (!n && !w) px(P.edge, 1, 1);
  if (!n && !e) px(P.edge, 14, 1);
  if (s === 2 && !w) px(P.edge, 1, 14);
  if (s === 2 && !e) px(P.edge, 14, 14);
}

// Cara del muro con la textura del órgano. outer: la cara exterior (bajo un
// muro que da al vacío), más oscura y que se funde con la oscuridad.
function drawFace(px, P, style, wo, eo, v, outer) {
  const R = rng(5000 + v * 131 + style.length * 7);
  px(P.face, 0, 0, 16, 16);
  if (style === 'skin') {
    // epidermis estratificada: hileras de queratinocitos, más planos y claros arriba
    px(P.faceX, 0, 1, 16, 2);
    let y = 3;
    let row = 0;
    while (y < 13) {
      const h = row === 0 ? 3 : 4;
      let x = -Math.floor(R() * 6);
      while (x < 16) {
        const cw = 6 + Math.floor(R() * 3);
        px(P.faceL, Math.max(0, x + 1), y, Math.max(0, Math.min(cw - 2, 15 - x)), 1);
        px(P.faceD, x + cw - 1, y + 1, 1, h - 1);
        // núcleo del queratinocito
        if (R() < 0.6 && x + 3 >= 0 && x + 3 < 15) px(P.faceD, x + 3, y + 2, 2, 1);
        x += cw;
      }
      y += h;
      row++;
    }
  } else if (style === 'gut') {
    // bocas de las criptas de Lieberkühn
    px(P.faceL, 0, 1, 16, 1);
    const xs = v === 0 ? [2, 9] : v === 1 ? [5, 12] : [1, 7, 12];
    xs.forEach((x, i) => {
      const y = 4 + ((i + v) % 2) * 3;
      px(P.faceX, x, y, 3, 5);
      px(P.faceX, x + 1, y - 1, 1, 7);
      px(P.faceL, x, y - 1, 1, 1);
      px(P.faceL, x - 1, y, 1, 4);
      px(P.faceD, x + 3, y + 1, 1, 4);
    });
  } else if (style === 'brain') {
    // corteza en capas con somas neuronales
    for (let y = 2; y < 13; y += 4) {
      const ph = Math.floor(R() * 6);
      for (let x = 0; x < 16; x++) px(P.faceL, x, y + (((x + ph) >> 2) % 2));
    }
    for (let i = 0; i < 4; i++) {
      const x = 1 + Math.floor(R() * 13);
      const y = 4 + Math.floor(R() * 7);
      px(P.faceD, x, y, 2, 2);
      px(P.faceX, x, y, 1, 1);
    }
  } else {
    // hueso compacto: laminillas horizontales con lagunas de osteocitos
    for (let y = 2; y < 13; y += 4) px(P.faceL, 0, y, 16, 1);
    for (let i = 0; i < 4; i++) px(P.faceX, 1 + Math.floor(R() * 13), 3 + Math.floor(R() * 9), 2, 1);
  }
  // borde superior y sombra de contacto con el suelo
  px(P.faceD, 0, 0, 16, 1);
  px(P.shadow, 0, 14, 16, 2);
  px(P.faceD, 0, 13, 16, 1);
  if (wo) {
    px(P.edge, 0, 0, 1, 16);
    px(P.faceL, 1, 1, 1, 12);
  }
  if (eo) {
    px(P.faceD, 14, 0, 1, 14);
    px(P.edge, 15, 0, 1, 16);
  }
  if (outer) {
    // se oscurece y se funde con el vacío con un tramado
    px(`${P.void}66`, 0, 0, 16, 16);
    for (let y = 9; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const d = (y - 9) / 7;
        if (((x + y) % 2 === 0 && d > 0.25) || d > 0.75) px(P.void, x, y);
      }
  }
}

// Suelo: misma base en las 8 variantes; solo cambian los detalles
function drawFloor(px, P, style, v) {
  const R = rng(9000 + v * 53 + style.length);
  px(P.floor, 0, 0, 16, 16);
  const mote = (c) => px(c, Math.floor(R() * 16), Math.floor(R() * 16));
  const motes = [3, 4, 2, 2, 3, 5, 1, 2][v];
  for (let i = 0; i < motes; i++) mote(R() < 0.55 ? P.mote : P.mote2);
  if (v === 1 || v === 4) {
    // fibra corta de matriz extracelular
    const x = 2 + Math.floor(R() * 9);
    const y = 2 + Math.floor(R() * 12);
    px(P.fiber, x, y, 3 + (v === 4 ? 1 : 0), 1);
    px(P.fiber, x + 3, y + 1, 2, 1);
  }
  if (v === 3) {
    // grumo con brillo
    const x = 3 + Math.floor(R() * 9);
    const y = 3 + Math.floor(R() * 9);
    px(P.mote2, x, y + 1, 2, 2);
    px(P.mote, x, y, 2, 1);
  }
  if (v === 6) {
    // poro pequeño
    const x = 4 + Math.floor(R() * 7);
    const y = 4 + Math.floor(R() * 7);
    px(P.mote2, x, y, 3, 3);
    px(P.fiber, x + 1, y + 1, 1, 1);
  }
  if (v === 7) {
    if (style === 'gut' && P.micro) {
      // bacterias de la microbiota normal
      px(P.micro[0], 4, 7, 3, 1);
      px(P.micro[1], 10, 11, 2, 1);
    } else if (style === 'marrow' && P.fat) {
      // gotitas de grasa de los adipocitos de la médula
      px(P.fat, 5, 6, 2, 2);
      px(P.fat, 9, 10, 1, 1);
    } else if (style === 'brain') {
      px(P.mote, 6, 6, 2, 2);
      px(P.mote, 8, 5, 1, 1);
    } else {
      px(P.fiber, 4, 8, 6, 1);
      px(P.mote, 6, 8, 2, 1);
    }
  }
}

// ---------------------------------------------------------------------------
// Autotile: del mapa lógico al visual
const FLOOR_WEIGHTS = [0.24, 0.16, 0.18, 0.08, 0.1, 0.12, 0.05, 0.07];

export function autotile(tiles) {
  const H = tiles.length;
  const W = tiles[0].length;
  const L = (x, y) => (y < 0 || y >= H || x < 0 || x >= W ? 0 : tiles[y][x]);
  // vacío que pasa a ser la parte superior de un muro: encima de una cara, o
  // encima de una esquina cuyo vecino es cara (así la columna lateral sube igual)
  const promoted = (x, y) => L(x, y) === 0 && (L(x, y + 1) === 2 || (L(x, y + 1) === 1 && (L(x - 1, y + 1) === 2 || L(x + 1, y + 1) === 2)));
  const top = (x, y) => L(x, y) === 1 || promoted(x, y);
  const outer = (x, y) => L(x, y) === 0 && !promoted(x, y) && top(x, y - 1);
  const faceish = (x, y) => L(x, y) === 2 || outer(x, y);
  const hash = (x, y) => {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const vis = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      const v = L(x, y);
      const r = hash(x, y);
      if (v >= 3) {
        let acc = 0;
        let k = 0;
        while (k < 7 && r > (acc += FLOOR_WEIGHTS[k])) k++;
        row.push(FLOOR0 + k);
      } else if (v === 2) {
        row.push(faceIndex(faceish(x - 1, y) ? 0 : 1, faceish(x + 1, y) ? 0 : 1, Math.floor(r * 3)));
      } else if (top(x, y)) {
        const s = top(x, y + 1) ? 0 : faceish(x, y + 1) ? 1 : 2;
        row.push(topIndex(top(x, y - 1) ? 1 : 0, top(x + 1, y) ? 1 : 0, top(x - 1, y) ? 1 : 0, s, r < 0.5 ? 0 : 1));
      } else if (outer(x, y)) {
        row.push(outerIndex(faceish(x - 1, y) ? 0 : 1, faceish(x + 1, y) ? 0 : 1, r < 0.5 ? 0 : 1));
      } else row.push(0);
    }
    vis.push(row);
  }
  return vis;
}

// ---------------------------------------------------------------------------
// Manchas grandes del suelo (ruido de valor en 2 octavas, cuantizado a 3 tonos
// con tramado Bayer 4×4). Rompen la repetición de las baldosas. Las salas de
// ganglio linfático llevan su propio tejido azulado con folículos.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((b) => b / 16 - 0.5);

export function drawFloorStains(scene, key, floor, style, seed, nodeRooms = []) {
  const P = TILESETS[style];
  const T = 16;
  const tw = floor.tiles[0].length;
  const th = floor.tiles.length;
  // solo el rectángulo que contiene suelo (la textura entera ocuparía mucha memoria)
  let bx0 = tw;
  let by0 = th;
  let bx1 = 0;
  let by1 = 0;
  for (let ty = 0; ty < th; ty++)
    for (let tx = 0; tx < tw; tx++)
      if (floor.isFloor(tx, ty)) {
        bx0 = Math.min(bx0, tx);
        by0 = Math.min(by0, ty);
        bx1 = Math.max(bx1, tx);
        by1 = Math.max(by1, ty);
      }
  const OX = bx0 * T;
  const OY = by0 * T;
  const W = (bx1 - bx0 + 1) * T;
  const H = (by1 - by0 + 1) * T;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const hash = (x, y, s) => {
    let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const noise = (x, y, cell, s) => {
    const gx = Math.floor(x / cell);
    const gy = Math.floor(y / cell);
    let fx = x / cell - gx;
    let fy = y / cell - gy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const a = hash(gx, gy, s);
    const b = hash(gx + 1, gy, s);
    const c = hash(gx, gy + 1, s);
    const e = hash(gx + 1, gy + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + e) * fx * fy;
  };
  const L = hexToRgb(P.stainL);
  const D = hexToRgb(P.stainD);
  const nodeRect = nodeRooms.map((r) => [(r.x + 1) * T, (r.y + 1) * T, (r.x + r.w - 1) * T, (r.y + r.h - 1) * T, r]);
  const NB = hexToRgb(NODE_PAL.floor);
  const NS = hexToRgb(NODE_PAL.stainD);
  const NF = hexToRgb(NODE_PAL.follicle);
  const NFL = hexToRgb(NODE_PAL.follicleL);
  const ND = hexToRgb(NODE_PAL.dot);
  const NSIN = hexToRgb(NODE_PAL.sinus);
  // folículos de cada ganglio: círculos claros (centros germinales)
  const follicles = nodeRect.map(([x0, y0, x1, y1]) => {
    const R = rng(seed + x0 * 7 + y0);
    const list = [];
    const n = 3 + Math.floor(R() * 2);
    for (let i = 0; i < n; i++) list.push([x0 + 14 + R() * (x1 - x0 - 28), y0 + 14 + R() * (y1 - y0 - 28), 10 + R() * 8]);
    return list;
  });
  const put = (i, c, a) => {
    d[i] = c[0];
    d[i + 1] = c[1];
    d[i + 2] = c[2];
    d[i + 3] = a;
  };
  for (let ty = by0; ty <= by1; ty++) {
    for (let tx = bx0; tx <= bx1; tx++) {
      if (!floor.isFloor(tx, ty)) continue;
      for (let y = ty * T; y < ty * T + T; y++) {
        for (let x = tx * T; x < tx * T + T; x++) {
          const i = ((y - OY) * W + (x - OX)) * 4;
          const b = BAYER[(y & 3) * 4 + (x & 3)];
          // ¿dentro de un ganglio?
          let ni = -1;
          for (let k = 0; k < nodeRect.length; k++) {
            const r = nodeRect[k];
            if (x >= r[0] && x < r[2] && y >= r[1] && y < r[3]) ni = k;
          }
          if (ni >= 0) {
            let best = 9;
            for (const [fx, fy, fr] of follicles[ni]) best = Math.min(best, Math.hypot(x - fx, y - fy) / fr);
            const nv = noise(x, y, 24, seed + 5) + b * 0.2;
            // seno subcapsular: franja clara pegada a la cápsula, por donde entra la linfa
            const r = nodeRect[ni];
            const edge = Math.min(x - r[0], r[2] - 1 - x, y - r[1], r[3] - 1 - y);
            const wob = noise(x, y, 9, seed + 7) * 2.2;
            if (edge + b * 1.6 < 2 + wob) {
              put(i, hash(x, y >> 1, seed + 3) < 0.05 ? ND : NSIN, 255);
              continue;
            }
            if (best + b * 0.25 < 0.7) put(i, NFL, 255);
            else if (best + b * 0.25 < 1) put(i, NF, 255);
            else if (hash(x >> 1, y, seed) < 0.006) put(i, ND, 255);
            else put(i, nv < 0.38 ? NS : NB, 255);
            continue;
          }
          // junto a la entrada de un ganglio, el tejido azulado se mezcla con el de
          // la zona con un tramado (sin corte recto en la puerta)
          let near = 99;
          for (const r of nodeRect) near = Math.min(near, Math.max(r[0] - x, 0, x - (r[2] - 1), r[1] - y, 0, y - (r[3] - 1)));
          if (near < 28) {
            const f = 1 - near / 28 + (noise(x, y, 10, seed + 9) - 0.5) * 0.5;
            if (f + b > 0.62) {
              put(i, noise(x, y, 24, seed + 5) < 0.4 ? NS : NB, 255);
              continue;
            }
          }
          const v = noise(x, y, 56, seed) * 0.65 + noise(x, y, 22, seed + 1) * 0.35 + b * 0.14;
          if (v < 0.36) put(i, D, 200);
          else if (v > 0.64) put(i, L, 200);
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, canvas);
  return { key, x: OX, y: OY };
}



// Detalles sobre los muros de un ganglio: fibras de colágeno onduladas en la
// parte superior de la cápsula y vasos linfáticos aferentes que la atraviesan
// (con válvulas en "V" que apuntan hacia dentro: la linfa entra al ganglio).
// `vis` es el mapa visual de autotile(). Devuelve dónde colocar la imagen.
export function drawNodeCapsule(scene, key, vis, room, seed) {
  const T = 16;
  const x0 = room.x - 1;
  const y0 = room.y - 2;
  const x1 = room.x + room.w;
  const y1 = room.y + room.h + 1;
  const W = (x1 - x0 + 1) * T;
  const H = (y1 - y0 + 1) * T;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const R = rng(seed);
  const at = (tx, ty) => (vis[ty] && vis[ty][tx]) || 0;
  const isTop = (i) => i >= TOP0 && i < FACE0;
  const px = (x, y, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, 1, 1);
  };
  // la cápsula es el contorno de la sala (con la fila de encima, parte superior del muro norte)
  const onCapsule = (tx, ty) => tx >= room.x && tx <= room.x + room.w - 1 && ty >= room.y - 1 && ty <= room.y + room.h - 1;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!onCapsule(tx, ty) || !isTop(at(tx, ty))) continue;
      const ox = (tx - x0) * T;
      const oy = (ty - y0) * T;
      const side = tx === room.x || tx === room.x + room.w - 1;
      // dos fibras onduladas por baldosa, paralelas a la pared
      for (const off of [4, 10]) {
        for (let k = 0; k < T; k++) {
          const w = Math.round(Math.sin((k + (side ? ty : tx) * T) * 0.45 + off) * 1.1);
          const a = side ? ox + off + w : ox + k;
          const b = side ? oy + k : oy + off + w;
          if ((k + off) % 7 === 0) continue; // fibras cortadas, no líneas perfectas
          px(a, b, 'rgba(240,236,255,0.42)');
          px(side ? a + 1 : a, side ? b : b + 1, 'rgba(70,56,110,0.28)');
        }
      }
      // núcleos alargados de fibroblastos, sueltos
      if (R() < 0.35) {
        const fx = ox + 3 + Math.floor(R() * 9);
        const fy = oy + 3 + Math.floor(R() * 9);
        ctx.fillStyle = 'rgba(90,70,140,0.6)';
        if (side) ctx.fillRect(fx, fy, 1, 3);
        else ctx.fillRect(fx, fy, 3, 1);
      }
    }
  }
  // vasos linfáticos aferentes: atraviesan la parte superior del muro norte o sur
  const spots = [];
  for (const ty of [room.y - 1, room.y + room.h - 1]) {
    for (let tx = room.x + 2; tx <= room.x + room.w - 3; tx++) {
      // lejos de las puertas: las tres baldosas deben ser muro
      if (isTop(at(tx - 1, ty)) && isTop(at(tx, ty)) && isTop(at(tx + 1, ty))) spots.push([tx, ty]);
    }
  }
  const n = Math.min(spots.length, 2 + Math.floor(R() * 2));
  for (let k = 0; k < n; k++) {
    const [tx, ty] = spots.splice(Math.floor(R() * spots.length), 1)[0];
    const cx = (tx - x0) * T + 6 + Math.floor(R() * 4);
    const top = (ty - y0) * T;
    const north = ty === room.y - 1;
    // tubo translúcido de 4 px que cruza la baldosa de arriba abajo
    ctx.fillStyle = 'rgba(40,90,120,0.75)';
    ctx.fillRect(cx - 2, top, 1, T);
    ctx.fillRect(cx + 3, top, 1, T);
    ctx.fillStyle = 'rgba(150,215,235,0.6)';
    ctx.fillRect(cx - 1, top, 4, T);
    ctx.fillStyle = 'rgba(230,250,255,0.7)';
    ctx.fillRect(cx - 1, top, 1, T);
    // válvulas: la punta de la "V" señala hacia la sala
    for (let v = 3; v < T - 2; v += 5) {
      const y = top + v;
      const dir = north ? 1 : -1;
      ctx.fillStyle = 'rgba(240,252,255,0.9)';
      ctx.fillRect(cx - 1, y, 1, 1);
      ctx.fillRect(cx + 2, y, 1, 1);
      ctx.fillRect(cx, y + dir, 2, 1);
    }
  }
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, canvas);
  return { key, x: x0 * T, y: y0 * T };
}

// Fondo de los menús: tejido de la dermis oscurecido que se repite sin costuras
// (ruido periódico con tramado Bayer y motas sueltas).
export function drawMenuTissue(scene, key = 'menu_tissue') {
  const S = 96;
  const cell = 24;
  const n = S / cell;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const R = rng(777);
  const grid = [];
  for (let i = 0; i < n * n; i++) grid.push(R());
  const g = (x, y) => grid[((y + n) % n) * n + ((x + n) % n)];
  const noise = (x, y) => {
    const gx = Math.floor(x / cell);
    const gy = Math.floor(y / cell);
    let fx = x / cell - gx;
    let fy = y / cell - gy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const a = g(gx, gy);
    const b = g(gx + 1, gy);
    const c = g(gx, gy + 1);
    const d = g(gx + 1, gy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const base = '#24101c';
  const dark = '#1e0c17';
  const light = '#2c1422';
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const v = noise(x, y) + BAYER[(y & 3) * 4 + (x & 3)] * 0.16;
      ctx.fillStyle = v < 0.38 ? dark : v > 0.62 ? light : base;
      ctx.fillRect(x, y, 1, 1);
    }
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = R() < 0.5 ? '#38182c' : '#160a10';
    ctx.fillRect(Math.floor(R() * S), Math.floor(R() * S), 1, 1);
  }
  // fibras de colágeno sueltas
  for (let i = 0; i < 6; i++) {
    let x = Math.floor(R() * S);
    let y = Math.floor(R() * S);
    ctx.fillStyle = '#331828';
    for (let k = 0; k < 7; k++, x++) {
      if (k % 3 === 2) y += R() < 0.5 ? -1 : 1;
      ctx.fillRect((x + S) % S, (y + S) % S, 1, 1);
    }
  }
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, canvas);
}
