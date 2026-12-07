// Iconos pixel art de las mejoras (16×16). Se ven en las cartas de elección y
// en la pausa, para reconocer cada molécula de un vistazo.
import { makeTexture } from './painter.js';

const OUT = '#1a0710';
const PINK = ['#8a2a5a', '#c7508a', '#f08cc0', '#ffe0f0'];
const GOLD = ['#8a5a12', '#c99227', '#efc24a', '#fff0a0'];
const VIOLET = ['#3d1a5c', '#5a2a86', '#8a5ac0', '#c8a8f0'];
const RED = ['#6a1020', '#b02a3a', '#ff5c7c', '#ffd0d8'];
const GREEN = ['#1f5a44', '#3a9a74', '#8ee0b0', '#e6fff2'];
const BLUE = ['#1e3b5a', '#2e6a8a', '#5fb0d8', '#d0f0ff'];
const ORANGE = ['#7a3010', '#c85a1a', '#ff9a3c', '#ffe0b0'];
const CREAM = ['#8a7a50', '#c8b884', '#ece0b8', '#fffaf0'];

// línea de 2 px de grosor
function thick(p, x0, y0, x1, y1, c) {
  p.line(x0, y0, x1, y1, c);
  p.line(x0 + 1, y0, x1 + 1, y1, c);
}

const ICONS = {
  // quimiotaxis: flechas que empujan hacia delante (velocidad)
  il8(p) {
    for (const ox of [1, 6]) {
      thick(p, ox, 3, ox + 4, 8, GREEN[2]);
      thick(p, ox + 4, 8, ox, 13, GREEN[2]);
    }
    p.blob(13, 8, 2.4, GREEN);
  },
  // frasco de ácido hipocloroso (lejía de la célula)
  mpo(p) {
    p.rect(6, 1, 4, 2, CREAM[2]);
    p.rect(6, 3, 4, 4, '#cfe8d8');
    p.blob(8, 10.5, 5, GREEN);
    p.set(6, 9, GREEN[3]);
    p.set(10, 12, GREEN[3]);
  },
  // péptido que atraviesa una bacteria
  defensin(p) {
    p.blob(8, 8, 4, GOLD);
    thick(p, 1, 14, 12, 3, PINK[2]);
    p.line(12, 2, 14, 2, PINK[3]);
    p.line(14, 2, 14, 5, PINK[3]);
    p.set(13, 3, PINK[3]);
  },
  // tres gránulos en abanico
  degranulation(p) {
    p.blob(3, 12.5, 2.2, PINK);
    p.blob(8, 3, 2.4, PINK);
    p.blob(13, 7, 2.4, PINK);
    p.blob(4.5, 6, 2.4, PINK);
    p.line(4, 11, 7, 5, PINK[0]);
    p.line(5, 11, 12, 8, PINK[0]);
  },
  // Gram + (violeta) con la pared rota por la enzima
  lysozyme(p) {
    p.blob(8, 8, 6, VIOLET);
    p.line(4, 3, 7, 7, '#ffffff');
    p.line(7, 7, 6, 10, '#ffffff');
    p.line(6, 10, 9, 14, '#ffffff');
  },
  // bacteria marcada con etiquetas de complemento
  c3b(p) {
    p.blob(8, 8, 5.4, RED, null, 3.6);
    for (const [x, y] of [[2, 4], [13, 3], [14, 12], [3, 13], [8, 2], [8, 14]]) p.disc(x + 0.5, y + 0.5, 1.2, GOLD[2]);
  },
  // proteína que secuestra el hierro
  lactoferrin(p) {
    p.blob(8, 7, 3.2, ORANGE);
    p.line(2, 6, 3, 12, CREAM[1]);
    p.line(3, 12, 8, 14, CREAM[1]);
    p.line(8, 14, 13, 12, CREAM[1]);
    p.line(13, 12, 14, 6, CREAM[1]);
    p.line(2, 6, 3, 12, CREAM[2]);
  },
  // corazón con cruz: más integridad
  gcsf(p) {
    p.blob(5, 6, 3.4, RED);
    p.blob(11, 6, 3.4, RED);
    for (let y = 7; y < 15; y++) {
      const w = Math.max(0, 7 - (y - 7));
      p.rect(8 - w, y, w * 2, 1, RED[1]);
    }
    p.rect(7, 4, 2, 8, '#ffffff');
    p.rect(4, 7, 8, 2, '#ffffff');
  },
  // trímero de TNF con chispa (cadencia)
  tnf(p) {
    p.blob(5, 11, 3, ORANGE);
    p.blob(11, 11, 3, ORANGE);
    p.blob(8, 5.5, 3, ORANGE);
    p.set(8, 9, '#fff0a0');
    p.set(7, 9, '#fff0a0');
    p.set(8, 8, '#fff0a0');
  },
  // hélice que perfora membranas
  ll37(p) {
    for (let x = 0; x < 16; x++) {
      const y = 8 + Math.round(Math.sin(x * 0.9) * 3.5);
      p.rect(x, y, 1, 2, BLUE[2]);
      if (x % 2) p.set(x, y, BLUE[3]);
    }
  },
  // receptor en "Y" que reconoce al hongo
  dectin(p) {
    p.blob(8, 4, 3.4, CREAM);
    thick(p, 7, 9, 7, 15, '#5fd6e0');
    thick(p, 7, 9, 3, 6, '#5fd6e0');
    thick(p, 8, 9, 12, 6, '#5fd6e0');
  },
  // escudo antiviral
  ifn(p) {
    p.rect(3, 2, 10, 7, BLUE[1]);
    for (let y = 9; y < 15; y++) {
      const w = Math.max(0, 5 - (y - 9));
      p.rect(8 - w, y, w * 2, 1, BLUE[1]);
    }
    p.rect(4, 3, 8, 1, BLUE[3]);
    p.rect(7, 4, 2, 8, '#ffffff');
    p.rect(5, 6, 6, 2, '#ffffff');
  },
  // termómetro
  fever(p) {
    p.rect(7, 1, 3, 10, '#f4ecf0');
    p.rect(8, 4, 1, 8, RED[2]);
    p.blob(8.5, 12.5, 2.8, RED);
    for (const y of [3, 5, 7]) p.set(10, y, OUT);
  },
  // glucosa con rayo (más ATP)
  glycolysis(p) {
    const pts = [[8, 1], [14, 4], [14, 11], [8, 14], [2, 11], [2, 4]];
    for (let i = 0; i < 6; i++) p.line(pts[i][0], pts[i][1], pts[(i + 1) % 6][0], pts[(i + 1) % 6][1], GOLD[2]);
    p.line(9, 3, 6, 8, '#ffffff');
    p.line(6, 8, 10, 8, '#ffffff');
    p.line(10, 8, 7, 13, '#ffffff');
  },
  // estallido respiratorio: radicales de oxígeno
  nadph(p) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      p.line(8 + Math.cos(a) * 3, 8 + Math.sin(a) * 3, 8 + Math.cos(a) * 7, 8 + Math.sin(a) * 7, i % 2 ? VIOLET[2] : '#f08cff');
    }
    p.blob(8, 8, 3, VIOLET);
  },
  // gota de agua oxigenada con burbujas
  h2o2(p) {
    p.blob(8, 10, 4.6, BLUE);
    for (let y = 2; y < 7; y++) p.line(8 - (y - 2) * 0.6, y, 8 + (y - 2) * 0.6, y, BLUE[1]);
    p.set(8, 2, BLUE[2]);
    p.set(6, 8, BLUE[3]);
    p.set(6, 9, BLUE[3]);
    p.disc(12.5, 4, 1.2, '#e8f8ff');
    p.disc(3, 5, 0.8, '#e8f8ff');
  },
  // fragmento C5a con estela de velocidad
  c5a(p) {
    for (const [y, l] of [[5, 5], [8, 7], [11, 5]]) p.line(1, y, l, y, ORANGE[2]);
    p.blob(10.5, 8, 3.8, ORANGE);
    p.set(9, 6, ORANGE[3]);
  },
  // inflamasoma: anillo de 7 piezas con la caspasa en el centro
  nlrp3(p) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
      p.blob(8 + Math.cos(a) * 5, 8 + Math.sin(a) * 5, 1.6, RED);
    }
    p.blob(8, 8, 1.8, ORANGE);
  },
  // tormenta: remolino rojo con un rayo
  storm(p) {
    for (const [y, x0, x1] of [[3, 2, 14], [6, 4, 13], [9, 5, 11], [12, 7, 10]]) p.line(x0, y, x1, y, y % 2 ? RED[1] : RED[2]);
    p.line(9, 1, 6, 7, '#fff0a0');
    p.line(6, 7, 10, 7, '#fff0a0');
    p.line(10, 7, 7, 14, '#fff0a0');
  },
  // integrina LFA-1: dos patas que se agarran a la pared (con estela)
  lfa1(p) {
    for (const [y, l] of [[4, 4], [7, 6], [10, 4]]) p.line(0, y, l, y, PINK[1]);
    thick(p, 7, 3, 7, 11, GREEN[2]);
    thick(p, 11, 3, 11, 11, BLUE[2]);
    p.rect(6, 12, 7, 2, CREAM[1]);
    p.rect(5, 14, 9, 1, CREAM[0]);
    p.blob(7.5, 3, 1.6, GREEN);
    p.blob(11.5, 3, 1.6, BLUE);
  },
  // lamelipodio de actina ramificada (Arp2/3) con chispa
  arp23(p) {
    p.blob(6, 9, 4.6, PINK);
    for (const [x0, y0, x1, y1] of [[9, 9, 14, 4], [11, 7, 14, 9], [10, 11, 14, 13], [12, 5, 12, 2]]) p.line(x0, y0, x1, y1, CREAM[2]);
    p.set(14, 4, '#ffffff');
    p.set(14, 13, '#ffffff');
    p.disc(4.5, 7.5, 1, PINK[3]);
  },
  // red de ADN con histonas y elastasa (tijeras)
  elastase(p) {
    for (const [x0, y0, x1, y1] of [[1, 3, 14, 12], [2, 12, 13, 2], [1, 8, 15, 7], [7, 1, 9, 15]]) p.line(x0, y0, x1, y1, '#cfe0ff');
    for (const [x, y] of [[4, 5], [11, 4], [5, 11], [12, 11], [8, 8]]) p.blob(x, y, 1.6, VIOLET);
    p.set(8, 7, '#ffffff');
  },
  // óxido nítrico: molécula N=O con llamita
  inos(p) {
    p.blob(5, 9, 3.4, BLUE);
    p.blob(11, 9, 3.4, RED);
    p.rect(7, 8, 2, 2, '#ffffff');
    p.line(12, 5, 13, 1, ORANGE[2]);
    p.line(13, 5, 15, 2, ORANGE[3]);
    p.line(11, 5, 10, 2, ORANGE[2]);
  },
  // NK que salta de un blanco a otro
  serial(p) {
    p.blob(3.5, 12, 2.6, RED);
    p.blob(12.5, 12, 2.6, RED);
    p.blob(8, 4.5, 3.2, VIOLET);
    p.line(5, 9, 7, 7, '#e8d0ff');
    p.line(11, 9, 9, 7, '#e8d0ff');
    p.set(8, 4, VIOLET[3]);
  },
  // IL-2: tres linfocitos clonados
  il2(p) {
    p.blob(4, 11, 3, GREEN);
    p.blob(12, 11, 3, GREEN);
    p.blob(8, 4.5, 3.2, GREEN);
    p.set(3, 10, GREEN[3]);
    p.set(11, 10, GREEN[3]);
    p.set(7, 3, GREEN[3]);
    p.rect(7, 9, 2, 5, GOLD[2]);
    p.rect(6, 10, 4, 1, GOLD[2]);
  },
  // pentámero de IgM: estrella de 5 anticuerpos en "Y"
  igm(p) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const x = 8 + Math.cos(a) * 5;
      const y = 8 + Math.sin(a) * 5;
      p.line(8 + Math.cos(a) * 2, 8 + Math.sin(a) * 2, x, y, GOLD[2]);
      p.line(x, y, x + Math.cos(a - 0.7) * 2, y + Math.sin(a - 0.7) * 2, GOLD[3]);
      p.line(x, y, x + Math.cos(a + 0.7) * 2, y + Math.sin(a + 0.7) * 2, GOLD[3]);
    }
    p.blob(8, 8, 1.8, GOLD);
  },
  // IL-5: tres bombas de ECP en abanico
  il5(p) {
    p.blob(3.5, 10, 2.4, ORANGE);
    p.blob(8, 5, 2.8, ORANGE);
    p.blob(12.5, 10, 2.4, ORANGE);
    p.set(7, 4, ORANGE[3]);
    p.line(3, 14, 13, 14, RED[1]);
    p.set(8, 13, '#fff0a0');
  },
};

export function generateUpgradeIcons(scene) {
  for (const [id, draw] of Object.entries(ICONS)) {
    makeTexture(scene, `up_${id}`, 16, 16, 1, (p) => {
      draw(p);
      p.outline(OUT);
    });
  }
}

export const hasIcon = (id) => !!ICONS[id];
