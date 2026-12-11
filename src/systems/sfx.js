import { Save } from './storage.js';
import { DEV } from './devmode.js';

// Sonido sintetizado con WebAudio (sin archivos de audio).
// Dos canales: efectos y música, que se activan por separado en Ajustes.
let ctx = null;
let master = null;
let sfxBus = null;
let musicBus = null;
let noiseBuf = null;

const sfxOn = () => !DEV.mute && Save.settings.sfx !== false;
const musicOn = () => !DEV.mute && Save.settings.music !== false;

function ac() {
  if (!sfxOn() && !musicOn()) return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
      sfxBus = ctx.createGain();
      sfxBus.connect(master);
      musicBus = ctx.createGain();
      musicBus.gain.value = 0.9;
      musicBus.connect(master);
      // ruido blanco reutilizable (crearlo en cada golpe gastaba memoria)
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

// El navegador solo deja arrancar el audio dentro de un gesto que cuente como
// "activación" (soltar el dedo, clic o tecla); el toque inicial (pointerdown de un
// dedo) no cuenta en Chrome ni en Safari, así que se reanuda también aquí.
if (typeof document !== 'undefined') {
  const wake = () => {
    if (!document.hidden && (!ctx || ctx.state !== 'running')) ac();
  };
  for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) document.addEventListener(ev, wake, { capture: true, passive: true });
}

// En celular: al salir de la app, el audio se suspende (ahorra batería).
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend?.();
    else if (sfxOn() || musicOn()) ctx.resume?.();
  });
}

function tone({ freq = 440, to = null, dur = 0.1, type = 'square', vol = 0.5, delay = 0, at = null, bus = 'sfx', attack = 0 }) {
  if (bus === 'sfx' ? !sfxOn() : !musicOn()) return;
  const a = ac();
  if (!a) return;
  const t0 = at ?? a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
  if (attack > 0) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  } else g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g);
  g.connect(bus === 'sfx' ? sfxBus : musicBus);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise({ dur = 0.15, vol = 0.4, freq = 1200, at = null, bus = 'sfx', type = 'lowpass' }) {
  if (bus === 'sfx' ? !sfxOn() : !musicOn()) return;
  const a = ac();
  if (!a) return;
  const t0 = at ?? a.currentTime;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f);
  f.connect(g);
  g.connect(bus === 'sfx' ? sfxBus : musicBus);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + dur + 0.02);
}

let lastShot = 0;
export const Sfx = {
  unlock() {
    ac();
  },
  shoot() {
    const now = performance.now();
    if (now - lastShot < 60) return;
    lastShot = now;
    tone({ freq: 880, to: 520, dur: 0.05, type: 'square', vol: 0.12 });
  },
  hit() {
    tone({ freq: 300, to: 160, dur: 0.06, type: 'triangle', vol: 0.25 });
  },
  kill() {
    noise({ dur: 0.18, vol: 0.35, freq: 900 });
    tone({ freq: 220, to: 80, dur: 0.15, type: 'sine', vol: 0.3 });
  },
  hurt() {
    tone({ freq: 160, to: 60, dur: 0.25, type: 'sawtooth', vol: 0.3 });
    noise({ dur: 0.12, vol: 0.25, freq: 600 });
  },
  pickup() {
    tone({ freq: 660, dur: 0.06, type: 'square', vol: 0.18 });
    tone({ freq: 990, dur: 0.08, type: 'square', vol: 0.18, delay: 0.06 });
  },
  swing() {
    noise({ dur: 0.08, vol: 0.18, freq: 1600 });
    tone({ freq: 240, to: 140, dur: 0.07, type: 'triangle', vol: 0.15 });
  },
  // esquiva: un "fsst" corto y suave
  dodge() {
    noise({ dur: 0.12, vol: 0.16, freq: 3200 });
    tone({ freq: 520, to: 900, dur: 0.08, type: 'sine', vol: 0.08 });
  },
  // complejo de ataque a la membrana: un "pop" grave
  mac() {
    tone({ freq: 160, to: 60, dur: 0.16, type: 'square', vol: 0.18 });
    noise({ dur: 0.1, vol: 0.2, freq: 1200 });
  },
  perfectDodge() {
    tone({ freq: 990, to: 1480, dur: 0.1, type: 'triangle', vol: 0.14 });
  },
  skill() {
    tone({ freq: 200, to: 900, dur: 0.3, type: 'sawtooth', vol: 0.2 });
    noise({ dur: 0.3, vol: 0.2, freq: 2400 });
  },
  door() {
    tone({ freq: 110, to: 70, dur: 0.25, type: 'square', vol: 0.2 });
  },
  clear() {
    [523, 659, 784].forEach((f, i) => tone({ freq: f, dur: 0.12, type: 'triangle', vol: 0.25, delay: i * 0.08 }));
  },
  enemyShot() {
    tone({ freq: 420, to: 260, dur: 0.07, type: 'triangle', vol: 0.1 });
  },
  boss() {
    tone({ freq: 90, to: 60, dur: 0.8, type: 'sawtooth', vol: 0.3 });
    tone({ freq: 135, to: 90, dur: 0.8, type: 'square', vol: 0.15 });
  },
  // fanfarria corta al superar una zona
  victory() {
    [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: i === 3 ? 0.5 : 0.14, type: 'square', vol: 0.18, delay: i * 0.11 }));
    [392, 494, 587, 784].forEach((f, i) => tone({ freq: f, dur: i === 3 ? 0.5 : 0.14, type: 'triangle', vol: 0.2, delay: i * 0.11 }));
  },
  synergy() {
    [784, 988, 1175, 1568].forEach((f, i) => tone({ freq: f, dur: 0.1, type: 'triangle', vol: 0.16, delay: i * 0.06 }));
  },
  split() {
    tone({ freq: 500, to: 700, dur: 0.06, type: 'sine', vol: 0.12 });
  },
  ui() {
    tone({ freq: 740, dur: 0.04, type: 'square', vol: 0.12 });
  },
};

// ---------------------------------------------------------------
// Música de fondo generada en tiempo real.
// Cada pista tiene una progresión de acordes (un acorde por compás de 16
// pasos), un bajo, un arpegio, una melodía larga y percusión. Las notas se
// programan con el reloj de audio (más preciso que un temporizador) con un
// poco de antelación, así el ritmo no se tambalea aunque el juego vaya lento.
const _ = null;
const CH = { m: [0, 3, 7, 12], M: [0, 4, 7, 12], s: [0, 5, 7, 12] };
const TRACKS = {
  // Menú: tranquilo y un poco misterioso (La dórico)
  menu: {
    bpm: 76,
    root: 110,
    prog: [[0, 'm'], [5, 'M'], [0, 'm'], [-2, 'M']],
    bass: [0, _, _, _, _, _, _, _, 7, _, _, _, _, _, _, _],
    arp: [0, _, 2, _, 1, _, 3, _, 2, _, 1, _, 2, _, 3, _],
    lead: [
      12, _, _, _, 15, _, 14, _, 12, _, _, _, _, _, _, _,
      17, _, _, _, 19, _, 17, _, 14, _, _, _, _, _, _, _,
      15, _, _, _, 12, _, 10, _, 12, _, _, _, 15, _, _, _,
      14, _, _, _, 10, _, 7, _, 10, _, _, _, _, _, _, _,
    ],
    kick: [], hat: [], snare: [],
  },
  // Médula ósea: cálida y luminosa (Re mayor)
  hub: {
    bpm: 92,
    root: 73.4,
    prog: [[0, 'M'], [5, 'M'], [9, 'm'], [7, 'M']],
    bass: [0, _, _, _, 7, _, _, _, 0, _, _, _, 7, _, 12, _],
    arp: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 1],
    lead: [
      16, _, _, _, 14, _, 12, _, 14, _, _, _, _, _, _, _,
      17, _, _, _, 21, _, 19, _, 17, _, _, _, _, _, _, _,
      16, _, _, _, 21, _, 19, _, 16, _, 14, _, 12, _, _, _,
      14, _, _, _, 19, _, _, _, 18, _, _, _, _, _, _, _,
    ],
    kick: [], hat: [4, 12], snare: [],
  },
  // Zona 1, la piel: exploración en La menor
  explore_skin: {
    bpm: 88,
    root: 110,
    prog: [[0, 'm'], [-4, 'M'], [-2, 'M'], [0, 'm']],
    bass: [0, _, _, _, 0, _, 7, _, 0, _, _, _, 10, _, 7, _],
    arp: [0, _, 1, _, 2, _, 3, _, 2, _, 1, _, 2, _, 1, _],
    lead: [
      12, _, _, 15, _, 17, _, 15, 12, _, 10, _, 12, _, _, _,
      8, _, _, 12, _, 15, _, 12, 8, _, 7, _, 8, _, _, _,
      10, _, _, 14, _, 17, _, 14, 10, _, 12, _, 14, _, _, _,
      15, _, 14, _, 12, _, 10, _, 7, _, _, _, _, _, _, _,
    ],
    kick: [0, 8], hat: [4, 12], snare: [],
  },
  // Zona 2, el intestino: ritmo más movido, Mi frigio (con la 2.ª menor)
  explore_gut: {
    bpm: 100,
    root: 82.4,
    prog: [[0, 'm'], [1, 'M'], [0, 'm'], [-2, 'M']],
    bass: [0, _, 0, 7, _, 0, _, 10, 0, _, 0, 7, _, 12, _, 10],
    arp: [3, _, 2, _, 1, _, 2, _, 3, _, 2, _, 1, _, 0, _],
    lead: [
      12, _, _, _, 15, _, 13, 12, _, _, 10, _, 12, _, _, _,
      13, _, _, _, 17, _, 20, _, 17, _, 13, _, 12, _, _, _,
      19, _, 17, _, 15, _, 12, _, 15, _, 17, _, 19, _, _, _,
      14, _, _, _, 17, _, 21, _, 17, _, 14, _, 10, _, _, _,
    ],
    kick: [0, 6, 8], hat: [2, 6, 10, 14], snare: [4, 12],
  },
  // Jefes de la piel: Sol menor, rápido
  boss_skin: {
    bpm: 136,
    root: 98,
    prog: [[0, 'm'], [0, 'm'], [-4, 'M'], [-2, 'M']],
    bass: [0, _, 0, _, 12, _, 0, _, 0, _, 0, _, 10, _, 12, _],
    arp: [0, 2, 1, 3, 0, 2, 1, 3, 0, 2, 1, 3, 0, 2, 1, 3],
    lead: [
      12, 15, 17, 15, 12, _, 10, 12, 13, _, 12, 10, 7, _, 10, _,
      12, 15, 17, 19, 20, _, 19, 17, 15, _, 17, _, 19, _, _, _,
      8, 12, 15, 12, 8, _, 7, 8, 10, _, 8, 7, 3, _, 7, _,
      10, 14, 17, 14, 10, _, 12, 14, 15, _, 14, 12, 10, _, 14, _,
    ],
    kick: [0, 4, 8, 12], hat: [2, 6, 10, 14], snare: [4, 12],
  },
  // Jefes del intestino: Do# menor armónica, pesado y con tensión
  boss_gut: {
    bpm: 148,
    root: 69.3,
    prog: [[0, 'm'], [0, 'm'], [-4, 'M'], [-5, 'M']],
    bass: [0, _, 0, 0, 12, _, 0, _, 0, _, 0, 0, 10, _, 11, _],
    arp: [3, 2, 1, 0, 3, 2, 1, 0, 3, 2, 1, 0, 1, 2, 3, 2],
    lead: [
      12, _, 15, _, 19, _, 20, 19, 15, _, 12, _, 11, _, 12, _,
      15, _, 19, _, 24, _, 23, _, 20, _, 19, _, 15, _, _, _,
      8, _, 12, _, 15, _, 17, 15, 12, _, 8, _, 7, _, 8, _,
      7, _, 11, _, 14, _, 19, _, 17, _, 14, _, 11, _, _, _,
    ],
    kick: [0, 3, 8, 11], hat: [2, 6, 10, 14], snare: [4, 12],
  },
  // Zona 3, el sistema nervioso: Fa# lidio (la 4.ª aumentada suena extraña,
  // como señales eléctricas), arpegios rápidos y poco bajo
  explore_brain: {
    bpm: 84,
    root: 92.5,
    prog: [[0, 'M'], [2, 'M'], [0, 'M'], [-1, 'm']],
    bass: [0, _, _, _, _, _, 7, _, 0, _, _, _, _, _, 12, _],
    arp: [0, 2, 1, 3, 2, 1, 0, 2, 1, 3, 2, 1, 3, 2, 1, 0],
    lead: [
      18, _, _, _, 16, _, 14, _, 16, _, _, _, 11, _, _, _,
      18, _, _, _, 21, _, 23, _, 21, _, 18, _, 16, _, _, _,
      14, _, _, _, 16, _, 18, _, 23, _, _, _, 21, _, _, _,
      19, _, 18, _, 16, _, 14, _, 11, _, _, _, _, _, _, _,
    ],
    kick: [0], hat: [4, 10, 12], snare: [],
  },
  // Jefes del sistema nervioso: Si menor con tritono, muy rápido
  boss_brain: {
    bpm: 152,
    root: 61.7,
    prog: [[0, 'm'], [1, 'M'], [0, 'm'], [6, 'M']],
    bass: [0, 0, _, 0, 12, _, 0, _, 0, 0, _, 0, 13, _, 12, _],
    arp: [0, 3, 2, 1, 0, 3, 2, 1, 0, 3, 2, 1, 3, 2, 1, 0],
    lead: [
      12, _, 13, _, 12, _, 18, _, 17, _, 15, _, 13, _, 12, _,
      24, _, 23, _, 19, _, 18, _, 19, _, 15, _, 13, _, _, _,
      12, 15, 18, 15, 12, _, 13, _, 15, _, 18, _, 19, _, _, _,
      18, _, 17, _, 13, _, 12, _, 6, _, 7, _, 12, _, _, _,
    ],
    kick: [0, 3, 6, 8, 11, 14], hat: [2, 6, 10, 14], snare: [4, 12],
  },
};
// nombres antiguos
TRACKS.explore = TRACKS.explore_skin;
TRACKS.boss = TRACKS.boss_skin;

let musicTimer = null;
let musicMode = null;
let musicStep = 0;
let nextNote = 0;

function scheduleStep(tr, i, at) {
  const bar = Math.floor(i / 16) % tr.prog.length;
  const [cr, q] = tr.prog[bar];
  const chord = CH[q];
  const k = i % 16;
  const f = (semi) => tr.root * 2 ** (semi / 12);
  const spb = 60 / tr.bpm / 4;
  const b = tr.bass[k];
  if (b != null) tone({ freq: f(cr + b), dur: spb * 3.2, type: 'triangle', vol: 0.17, at, bus: 'music' });
  const a = tr.arp[k];
  if (a != null) tone({ freq: f(24 + cr + chord[a]), dur: spb * 1.6, type: 'sine', vol: 0.05, at, bus: 'music' });
  const n = tr.lead[i % tr.lead.length];
  if (n != null) {
    tone({ freq: f(12 + n), dur: spb * 2.2, type: 'square', vol: 0.03, at, bus: 'music', attack: 0.01 });
    // eco suave una corchea después
    tone({ freq: f(12 + n), dur: spb * 1.5, type: 'triangle', vol: 0.025, at: at + spb * 3, bus: 'music' });
  }
  if (tr.kick.includes(k)) tone({ freq: 120, to: 45, dur: 0.14, type: 'sine', vol: 0.32, at, bus: 'music' });
  if (tr.snare.includes(k)) noise({ dur: 0.1, vol: 0.12, freq: 1800, at, bus: 'music', type: 'bandpass' });
  if (tr.hat.includes(k)) noise({ dur: 0.035, vol: 0.05, freq: 7000, at, bus: 'music', type: 'highpass' });
}

export const Music = {
  play(kind) {
    if (musicMode === kind) return;
    this.stop();
    const tr = TRACKS[kind];
    if (!tr) return;
    musicMode = kind;
    musicStep = 0;
    nextNote = 0;
    const spb = 60 / tr.bpm / 4;
    musicTimer = setInterval(() => {
      if (!musicOn() || document.hidden) return;
      const a = ac();
      if (!a) return;
      // si el temporizador se retrasó (pestaña en segundo plano), se retoma sin ráfagas
      if (nextNote < a.currentTime - 0.2) nextNote = a.currentTime + 0.05;
      while (nextNote < a.currentTime + 0.15) {
        scheduleStep(tr, musicStep++, nextNote);
        nextNote += spb;
      }
    }, 40);
  },
  stop() {
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
    musicMode = null;
  },
  // al cambiar los ajustes: reanuda o calla la música actual
  refresh() {
    const m = musicMode;
    this.stop();
    if (m) this.play(m);
  },
};
