import Phaser from 'phaser';
import { Enemy } from './Enemy.js';
import { Sfx } from '../systems/sfx.js';
import { t } from '../systems/i18n.js';

// Punto libre de la sala, lejos de pilares, para jefes grandes.
function clearPoint(boss, margin = 4) {
  const r = boss.room;
  const f = boss.scene.floor;
  for (let i = 0; i < 40; i++) {
    const tx = Math.floor(r.x + margin + Math.random() * (r.w - margin * 2));
    const ty = Math.floor(r.y + margin + Math.random() * (r.h - margin * 2));
    let ok = true;
    for (let oy = -2; oy <= 2 && ok; oy++) for (let ox = -2; ox <= 2 && ok; ox++) if (!f.isFloor(tx + ox, ty + oy)) ok = false;
    if (ok) return new Phaser.Math.Vector2((tx + 0.5) * 16, (ty + 0.5) * 16);
  }
  return new Phaser.Math.Vector2((r.cx + 0.5) * 16, (r.cy + 0.5) * 16);
}

// Detecta si el jefe lleva un rato sin avanzar (atorado contra un pilar).
function isStuck(boss) {
  const gt = boss.gt;
  if (gt < (boss.nextStuckProbe || 0)) return false;
  boss.nextStuckProbe = gt + 800;
  const last = boss.lastProbe;
  boss.lastProbe = { x: boss.x, y: boss.y };
  return !!last && Phaser.Math.Distance.Between(last.x, last.y, boss.x, boss.y) < 6;
}

// ---------- MRSA: biopelícula, toxinas y leucocidina ----------
export class MRSABoss extends Enemy {
  constructor(scene, x, y, room) {
    super(scene, x, y, 'mrsa', room);
    this.body.setImmovable(true);
    this.shards = [];
    this.orbit = 0;
    this.nextAttack = this.gt + 1800;
    this.pattern = 0;
    this.nextShard = 0;
    this.pvl = null;
    for (let i = 0; i < 6; i++) this.addShard();
  }

  get enraged() {
    return this.hp < this.maxHp * 0.5;
  }

  addShard() {
    const s = new Enemy(this.scene, this.x, this.y, 'biofilm', this.room, { countsForClear: false, noReward: true });
    s.body.setImmovable(true);
    s.slot = Math.random() * Math.PI * 2;
    this.shards.push(s);
  }

  ai_mrsa(dt) {
    const p = this.scene.player;
    this.shards = this.shards.filter((s) => s.active);
    // mientras haya biopelícula, el daño recibido se reduce
    this.dmgTakenMult = this.shards.length ? 0.5 : 1;
    if (this.shards.length) this.setTint(0xd8f0b0);
    else this.clearTint();

    // órbita de la biopelícula
    this.orbit += (dt / 1000) * (this.enraged ? 1.6 : 1);
    this.shards.forEach((s, i) => {
      const a = this.orbit + (i / Math.max(1, this.shards.length)) * Math.PI * 2;
      s.body.reset(this.x + Math.cos(a) * 32, this.y + Math.sin(a) * 30);
    });
    if (this.shards.length < 6 && this.gt >= this.nextShard) {
      this.nextShard = this.gt + (this.enraged ? 4500 : 6000);
      if (this.shards.length > 0 || this.gt - (this.shieldBrokenAt || 0) > 9000) this.addShard();
    }
    if (!this.shards.length && !this.shieldBrokenAt) this.shieldBrokenAt = this.gt;
    if (this.shards.length) this.shieldBrokenAt = 0;

    // avance lento; si se atora en un pilar, rodea por otro punto un momento
    if (isStuck(this)) {
      this.detour = clearPoint(this);
      this.detourUntil = this.gt + 1500;
    }
    if (this.detour && this.gt < this.detourUntil) this.moveToward(this.detour.x, this.detour.y, this.speedNow());
    else this.moveToward(p.x, p.y, this.speedNow());

    // leucocidina PVL: círculo de aviso y luego daño
    if (this.pvl) {
      this.pvl.g.clear();
      const k = (this.gt - this.pvl.start) / 1000;
      this.pvl.g.lineStyle(2, 0xff3b3b, 0.8);
      this.pvl.g.strokeCircle(this.x, this.y, 60);
      this.pvl.g.fillStyle(0xff3b3b, 0.12 + k * 0.18);
      this.pvl.g.fillCircle(this.x, this.y, 60 * Math.min(1, k));
      if (k >= 1) {
        if (Phaser.Math.Distance.Between(this.x, this.y, p.x, p.y) < 60) p.hurt(this.gt, 1, this.id, 'leukocidin');
        this.scene.cameras.main.shake(100, 0.004);
        this.pvl.g.destroy();
        this.pvl = null;
      }
    }

    if (this.gt >= this.nextAttack) {
      const kind = ['burst', 'summon', 'burst', 'pvl'][this.pattern++ % 4];
      this.nextAttack = this.gt + (this.enraged ? 1700 : 2400);
      if (kind === 'burst') {
        const n = this.enraged ? 16 : 12;
        const off = Math.random();
        for (let i = 0; i < n; i++) this.shoot(off + (i / n) * Math.PI * 2, 'toxin', 70);
        if (this.enraged) {
          this.scene.time.delayedCall(320, () => {
            if (!this.active) return;
            for (let i = 0; i < n; i++) this.shoot(off + ((i + 0.5) / n) * Math.PI * 2, 'toxin', 70);
          });
        }
        Sfx.enemyShot();
      } else if (kind === 'summon') {
        for (let i = 0; i < 2; i++) {
          if (this.scene.roomEnemyCount(this.room) < 12) {
            const a = Math.random() * Math.PI * 2;
            this.scene.spawnEnemy('saureus', this.x + Math.cos(a) * 26, this.y + Math.sin(a) * 26, this.room, { gen: 1 });
          }
        }
        Sfx.split();
      } else if (!this.pvl) {
        this.pvl = { start: this.gt, g: this.scene.add.graphics().setDepth(5) };
        this.scene.floatText(this.x, this.y - 32, this.scene.lang === 'es' ? 'Leucocidina PVL' : 'PVL leukocidin', '#ff6b6b');
      }
    }
  }

  restoreTint() {
    if (this.shards.length) this.setTint(0xd8f0b0);
    else this.clearTint();
  }

  onDeath() {
    for (const s of this.shards) if (s.active) s.die(true);
    if (this.pvl) this.pvl.g.destroy();
  }
}

// ---------- Melanoma: evasión (MHC-I), metástasis y angiogénesis ----------
export class MelanomaBoss extends Enemy {
  constructor(scene, x, y, room) {
    super(scene, x, y, 'melanoma', room);
    this.body.setImmovable(true);
    this.nodes = [];
    this.nextAttack = this.gt + 1600;
    this.pattern = 0;
    this.spiral = null;
    this.nextStealth = this.gt + 9000;
    this.stealthUntil = 0;
    this.vessels = scene.add.graphics().setDepth(4);
    this.pickWaypoint();
  }

  get enraged() {
    return this.hp < this.maxHp * 0.5;
  }

  pickWaypoint() {
    this.waypoint = clearPoint(this);
  }

  ai_melanoma(dt) {
    this.nodes = this.nodes.filter((n) => n.active);
    // movimiento entre puntos
    if (Phaser.Math.Distance.Between(this.x, this.y, this.waypoint.x, this.waypoint.y) < 8 || isStuck(this)) this.pickWaypoint();
    this.moveToward(this.waypoint.x, this.waypoint.y, this.speedNow());

    // angiogénesis: los nódulos alimentan al tumor
    this.vessels.clear();
    for (const n of this.nodes) {
      this.vessels.lineStyle(2, 0x8a1a2a, 0.9);
      this.vessels.lineBetween(n.x, n.y, this.x, this.y);
      this.vessels.lineStyle(1, 0xd04050, 0.9);
      this.vessels.lineBetween(n.x, n.y, this.x, this.y);
    }
    if (this.nodes.length) this.hp = Math.min(this.maxHp, this.hp + (this.nodes.length * 1.2 * dt) / 1000);

    // evasión inmune: baja MHC-I → difícil de detectar
    if (this.gt >= this.nextStealth && !this.stealth) {
      this.stealth = true;
      this.stealthUntil = this.gt + 3500;
      this.dmgTakenMult = 0.5;
      this.setAlpha(0.35);
      this.scene.floatText(this.x, this.y - 34, t('camouflage'), '#c9a0ff');
    }
    if (this.stealth && this.gt >= this.stealthUntil) {
      this.stealth = false;
      this.dmgTakenMult = 1;
      this.setAlpha(1);
      this.nextStealth = this.gt + (this.enraged ? 10000 : 13000);
    }

    // espiral de disparos
    if (this.spiral) {
      if (this.gt >= this.spiral.next) {
        const arms = this.enraged ? 3 : 2;
        for (let i = 0; i < arms; i++) this.shoot(this.spiral.a + (i / arms) * Math.PI * 2, 'darkshot', 62);
        this.spiral.a += 0.32;
        this.spiral.next = this.gt + 120;
      }
      if (this.gt >= this.spiral.until) this.spiral = null;
    }

    if (this.gt >= this.nextAttack) {
      const kind = ['spiral', 'aimed', 'metastasis', 'spiral', 'aimed'][this.pattern++ % 5];
      this.nextAttack = this.gt + (this.enraged ? 2200 : 2900);
      if (kind === 'spiral') {
        this.spiral = { a: Math.random() * 6, next: this.gt, until: this.gt + 2000 };
      } else if (kind === 'aimed') {
        const a = this.angleToPlayer();
        for (const off of [-0.4, -0.2, 0, 0.2, 0.4]) this.shoot(a + off, 'darkshot', 95);
        Sfx.enemyShot();
      } else {
        this.metastasize(this.enraged ? 2 : 1);
      }
    }
  }

  metastasize(n) {
    for (let i = 0; i < n; i++) {
      if (this.nodes.length + i >= 3) break;
      const r = this.room;
      const T = 16;
      const tx = (r.x + 3 + Math.random() * (r.w - 6)) * T;
      const ty = (r.y + 3 + Math.random() * (r.h - 6)) * T;
      const seed = this.scene.add.image(this.x, this.y, 'seed').setDepth(9);
      this.scene.tweens.add({
        targets: seed,
        x: tx,
        y: ty,
        duration: 900,
        ease: 'Sine.easeInOut',
        onUpdate: (tw) => seed.setScale(1 + Math.sin(tw.progress * Math.PI) * 0.8),
        onComplete: () => {
          seed.destroy();
          if (!this.active) return;
          const node = this.scene.spawnEnemy('tumornode', tx, ty, this.room, { noReward: true });
          node.body.setImmovable(true);
          this.nodes.push(node);
        },
      });
    }
    this.scene.floatText(this.x, this.y - 34, this.scene.lang === 'es' ? 'Metástasis' : 'Metastasis', '#d08060');
  }

  onDeath() {
    for (const n of this.nodes) if (n.active) n.die(true);
    this.vessels.destroy();
  }
}


// ---------- Giardia gigante: embestida, adhesión con disparos y fisión ----------
export class GiardiaBoss extends Enemy {
  constructor(scene, x, y, room) {
    super(scene, x, y, 'giardiaboss', room);
    this.body.setImmovable(true);
    this.state = 'move';
    this.nextAttack = this.gt + 1600;
    this.pattern = 0;
    this.splits = [0.66, 0.33];
    this.tele = scene.add.graphics().setDepth(4);
  }

  get enraged() {
    return this.hp < this.maxHp * 0.5;
  }

  ai_giardiaboss() {
    const p = this.scene.player;
    this.tele.clear();
    // fisión binaria al perder vida
    if (this.splits.length && this.hp < this.maxHp * this.splits[0]) {
      this.splits.shift();
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        this.scene.spawnEnemy('giardia', this.x + Math.cos(a) * 26, this.y + Math.sin(a) * 26, this.room);
      }
      this.scene.floatText(this.x, this.y - 30, this.scene.lang === 'es' ? 'Fisión binaria' : 'Binary fission', '#a8cad8');
      Sfx.split();
    }

    if (this.state === 'prep') {
      this.setVelocity(0, 0);
      this.tele.lineStyle(3, 0xff6b6b, 0.5 + 0.4 * Math.sin(this.gt * 0.03));
      this.tele.lineBetween(this.x, this.y, this.dashTarget.x, this.dashTarget.y);
      if (this.gt >= this.stateUntil) {
        this.state = 'dash';
        this.stateUntil = this.gt + 750;
        this.moveToward(this.dashTarget.x, this.dashTarget.y, this.enraged ? 270 : 230);
      }
      return;
    }
    if (this.state === 'dash') {
      if (this.gt >= this.stateUntil || this.body.blocked.left || this.body.blocked.right || this.body.blocked.up || this.body.blocked.down) {
        this.state = 'move';
        this.setVelocity(0, 0);
        this.scene.cameras.main.shake(120, 0.004);
      }
      return;
    }
    if (this.state === 'attached') {
      this.setVelocity(0, 0);
      if (this.gt >= this.nextRing) {
        this.nextRing = this.gt + (this.enraged ? 380 : 480);
        const n = 10;
        this.ringOff = (this.ringOff || 0) + 0.25;
        for (let i = 0; i < n; i++) this.shoot(this.ringOff + (i / n) * Math.PI * 2, 'flagshot', 70);
        Sfx.enemyShot();
      }
      if (this.gt >= this.stateUntil) {
        this.state = 'move';
        this.attached = false;
        this.dmgTakenMult = 1;
        this.restoreTint();
      }
      return;
    }

    // movimiento en zigzag hacia el jugador; rodea los pilares si se atora
    if (isStuck(this)) {
      this.detour = clearPoint(this);
      this.detourUntil = this.gt + 1300;
    }
    if (this.detour && this.gt < this.detourUntil) this.moveToward(this.detour.x, this.detour.y, this.speedNow());
    else {
      const a = this.angleToPlayer() + Math.sin(this.gt * 0.004) * 0.8;
      const sp = this.speedNow();
      this.setVelocity(Math.cos(a) * sp, Math.sin(a) * sp);
    }

    if (this.gt >= this.nextAttack) {
      const kind = ['dash', 'attach', 'dash', 'attach'][this.pattern++ % 4];
      this.nextAttack = this.gt + (this.enraged ? 2300 : 3000);
      if (kind === 'dash') {
        this.state = 'prep';
        this.stateUntil = this.gt + 650;
        this.dashTarget = this.scene.clampToRoom(this.room, p.x, p.y);
      } else {
        // se pega con su disco adhesivo: casi no recibe daño y dispara en anillos
        this.state = 'attached';
        this.attached = true;
        this.dmgTakenMult = 0.35;
        this.restoreTint();
        this.stateUntil = this.gt + 2600;
        this.nextRing = this.gt + 300;
        this.scene.floatText(this.x, this.y - 30, this.scene.lang === 'es' ? 'Disco adhesivo' : 'Adhesive disc', '#9fb8ff');
      }
    }
  }

  onDeath() {
    this.tele.destroy();
  }
}

// ---------- C. difficile: toxinas, nubes y esporulación ----------
export class CDiffBoss extends Enemy {
  constructor(scene, x, y, room) {
    super(scene, x, y, 'cdiff', room);
    this.body.setImmovable(true);
    this.nextAttack = this.gt + 1800;
    this.pattern = 0;
    this.spore = false;
  }

  get enraged() {
    return this.hp < this.maxHp * 0.5;
  }

  setForm(spore) {
    this.spore = spore;
    this.setTexture(spore ? 'cdiff_spore' : 'cdiff', 0);
    if (spore) this.anims.stop();
    else this.play('cdiff_idle');
    const r = this.def.radius;
    this.body.setCircle(r, this.width / 2 - r, this.height / 2 - r);
    this.dmgTakenMult = spore ? 0 : 1;
  }

  ai_cdiff() {
    const p = this.scene.player;
    if (this.spore) {
      this.setVelocity(0, 0);
      if (this.gt >= this.sporeUntil) {
        this.setForm(false);
        this.scene.floatText(this.x, this.y - 30, this.scene.lang === 'es' ? 'Germina' : 'Germinates', '#c0a8f0');
      }
      return;
    }
    if (isStuck(this)) {
      this.detour = clearPoint(this);
      this.detourUntil = this.gt + 1300;
    }
    if (this.detour && this.gt < this.detourUntil) this.moveToward(this.detour.x, this.detour.y, this.speedNow());
    else this.moveToward(p.x, p.y, this.speedNow());

    if (this.gt >= this.nextAttack) {
      const kind = ['burst', 'clouds', 'burst', 'spore'][this.pattern++ % 4];
      this.nextAttack = this.gt + (this.enraged ? 2000 : 2700);
      if (kind === 'burst') {
        // toxinas A y B en anillo
        const n = this.enraged ? 18 : 14;
        const off = Math.random();
        for (let i = 0; i < n; i++) this.shoot(off + (i / n) * Math.PI * 2, 'toxinb', 72);
        Sfx.enemyShot();
      } else if (kind === 'clouds') {
        // nubes de toxina con aviso previo: una sobre el jugador y dos alrededor
        const spots = [[0, 0], [50, 20], [-45, -30]];
        for (const [dx, dy] of spots) {
          const pt = this.scene.clampToRoom(this.room, p.x + dx, p.y + dy);
          this.scene.spawnHazard(pt.x, pt.y, 26, 4200, { telegraph: 900, color: 0x8ac04a, src: this.id });
        }
        this.scene.floatText(this.x, this.y - 30, this.scene.lang === 'es' ? 'Toxinas A y B' : 'Toxins A and B', '#a8d85a');
      } else {
        // esporulación: invulnerable un rato, rodeada de pseudomembranas
        this.setForm(true);
        this.sporeUntil = this.gt + 3200;
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.4;
          const pt = this.scene.clampToRoom(this.room, this.x + Math.cos(a) * 55, this.y + Math.sin(a) * 55);
          this.scene.spawnHazard(pt.x, pt.y, 22, 3300, { telegraph: 600, color: 0xb0a070, src: this.id });
        }
        this.scene.floatText(this.x, this.y - 30, this.scene.lang === 'es' ? 'Esporulación' : 'Sporulation', '#e0d8b0');
      }
    }
  }
}

// Recorta la recta que pasa por (px, py) con dirección a al rectángulo de la sala
// (por dentro de los muros). Devuelve los dos extremos del segmento.
function clipToRoom(room, px, py, a) {
  const T = 16;
  const x0 = (room.x + 1.2) * T;
  const x1 = (room.x + room.w - 1.2) * T;
  const y0 = (room.y + 1.2) * T;
  const y1 = (room.y + room.h - 1.2) * T;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  let tMin = -1e9;
  let tMax = 1e9;
  for (const [p, d, lo, hi] of [[px, dx, x0, x1], [py, dy, y0, y1]]) {
    if (Math.abs(d) < 1e-6) continue;
    let ta = (lo - p) / d;
    let tb = (hi - p) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    tMin = Math.max(tMin, ta);
    tMax = Math.min(tMax, tb);
  }
  return { x1: px + dx * tMin, y1: py + dy * tMin, x2: px + dx * tMax, y2: py + dy * tMax };
}

// Distancia de un punto a un segmento.
function distToSegment(px, py, s) {
  const vx = s.x2 - s.x1;
  const vy = s.y2 - s.y1;
  const len2 = vx * vx + vy * vy || 1;
  const k = Phaser.Math.Clamp(((px - s.x1) * vx + (py - s.y1) * vy) / len2, 0, 1);
  return Math.hypot(px - (s.x1 + vx * k), py - (s.y1 + vy * k));
}

// ---------- Rabia: embestidas (agresividad), transporte axonal, saliva y viriones ----------
export class RabiesBoss extends Enemy {
  constructor(scene, x, y, room) {
    super(scene, x, y, 'rabies', room);
    this.body.setImmovable(true);
    this.state = 'move';
    this.nextAttack = this.gt + 1700;
    this.pattern = 0;
    this.lunges = 0;
    this.axons = [];
    this.tele = scene.add.graphics().setDepth(4);
    // las neuronas del cerebro: el virus las usa para multiplicarse
    scene.ensureHostCells(room, 4);
  }

  get enraged() {
    return this.hp < this.maxHp * 0.5;
  }

  ai_rabies() {
    const p = this.scene.player;
    const g = this.tele;
    g.clear();

    // axones: primero una línea tenue de aviso, luego se encienden y dañan
    for (const ax of this.axons) {
      if (this.gt < ax.armAt) {
        const pulse = 0.35 + 0.3 * Math.sin(this.gt * 0.025);
        g.lineStyle(2, 0xb070ff, pulse);
        g.lineBetween(ax.x1, ax.y1, ax.x2, ax.y2);
      } else if (this.gt < ax.until) {
        g.lineStyle(7, 0x8a40e0, 0.55);
        g.lineBetween(ax.x1, ax.y1, ax.x2, ax.y2);
        g.lineStyle(3, 0xf0d8ff, 0.95);
        g.lineBetween(ax.x1, ax.y1, ax.x2, ax.y2);
        if (!p.dead && distToSegment(p.x, p.y, ax) < 7) p.hurt(this.gt, 1, this.id, 'axon');
      } else ax.done = true;
    }
    this.axons = this.axons.filter((a) => !a.done);

    if (this.state === 'prep') {
      this.setVelocity(0, 0);
      this.rotation = Math.atan2(this.dashTarget.y - this.y, this.dashTarget.x - this.x);
      g.lineStyle(3, 0xff6b6b, 0.5 + 0.4 * Math.sin(this.gt * 0.03));
      g.lineBetween(this.x, this.y, this.dashTarget.x, this.dashTarget.y);
      if (this.gt >= this.stateUntil) {
        this.state = 'dash';
        this.stateUntil = this.gt + 420;
        this.moveToward(this.dashTarget.x, this.dashTarget.y, this.enraged ? 320 : 280);
      }
      return;
    }
    if (this.state === 'dash') {
      const b = this.body.blocked;
      if (this.gt >= this.stateUntil || b.left || b.right || b.up || b.down) {
        this.setVelocity(0, 0);
        this.scene.cameras.main.shake(90, 0.003);
        this.lunges -= 1;
        if (this.lunges > 0) {
          this.state = 'prep';
          this.stateUntil = this.gt + (this.enraged ? 330 : 420);
          this.dashTarget = this.scene.clampToRoom(this.room, p.x, p.y);
        } else this.state = 'move';
      }
      return;
    }

    // avance hacia la célula; rodea los pilares si se atora
    if (isStuck(this)) {
      this.detour = clearPoint(this);
      this.detourUntil = this.gt + 1300;
    }
    if (this.detour && this.gt < this.detourUntil) this.moveToward(this.detour.x, this.detour.y, this.speedNow());
    else {
      const a = this.angleToPlayer() + Math.sin(this.gt * 0.003) * 0.6;
      const sp = this.speedNow();
      this.setVelocity(Math.cos(a) * sp, Math.sin(a) * sp);
    }
    const v = this.body.velocity;
    if (v.lengthSq() > 4) this.rotation = Math.atan2(v.y, v.x);

    if (this.gt >= this.nextAttack) {
      const kind = ['lunge', 'axons', 'spit', 'virions', 'axons', 'lunge', 'spit'][this.pattern++ % 7];
      this.nextAttack = this.gt + (this.enraged ? 2100 : 2800);
      const es = this.scene.lang === 'es';
      if (kind === 'lunge') {
        // la rabia vuelve agresivo al anfitrión: embestidas seguidas
        this.lunges = this.enraged ? 4 : 3;
        this.state = 'prep';
        this.stateUntil = this.gt + 520;
        this.dashTarget = this.scene.clampToRoom(this.room, p.x, p.y);
        this.nextAttack += 1200;
      } else if (kind === 'axons') {
        const n = this.enraged ? 4 : 3;
        const base = Math.random() * Math.PI;
        for (let i = 0; i < n; i++) {
          const a = base + (i / n) * Math.PI + (Math.random() - 0.5) * 0.3;
          const ox = p.x + (Math.random() - 0.5) * 50;
          const oy = p.y + (Math.random() - 0.5) * 50;
          const seg = clipToRoom(this.room, ox, oy, a);
          const delay = i * 260;
          this.axons.push({ ...seg, armAt: this.gt + delay + (this.enraged ? 800 : 950), until: this.gt + delay + (this.enraged ? 1500 : 1650) });
        }
        this.scene.floatText(this.x, this.y - 26, es ? 'Transporte axonal' : 'Axonal transport', '#d0a8ff');
      } else if (kind === 'spit') {
        // se transmite por la saliva
        const a = this.angleToPlayer();
        const fan = (off) => {
          for (let i = -3; i <= 3; i++) this.shoot(a + off + i * 0.15, 'saliva', 92);
        };
        fan(0);
        if (this.enraged) this.scene.time.delayedCall(280, () => this.active && fan(0.075));
        Sfx.enemyShot();
      } else {
        this.scene.ensureHostCells(this.room, 4);
        for (let i = 0; i < 3; i++) {
          if (this.scene.roomEnemyCount(this.room) >= 10) break;
          const a = (i / 3) * Math.PI * 2 + Math.random();
          this.scene.spawnEnemy('rabiesv', this.x + Math.cos(a) * 22, this.y + Math.sin(a) * 22, this.room);
        }
        this.scene.floatText(this.x, this.y - 26, es ? 'Infecta neuronas' : 'Infects neurons', '#e0a0c0');
        Sfx.split();
      }
    }
  }

  onDeath() {
    this.tele.destroy();
  }
}

// ---------- Glioblastoma: infiltración, empalizada, TGF-β y células satélite ----------
export class GlioblastomaBoss extends Enemy {
  constructor(scene, x, y, room) {
    super(scene, x, y, 'glioblastoma', room);
    this.body.setImmovable(true);
    this.nextAttack = this.gt + 1800;
    this.pattern = 0;
    this.tgfb = null;
    this.waypoint = clearPoint(this);
  }

  get enraged() {
    return this.hp < this.maxHp * 0.5;
  }

  ai_glioblastoma() {
    const p = this.scene.player;
    const es = this.scene.lang === 'es';
    if (Phaser.Math.Distance.Between(this.x, this.y, this.waypoint.x, this.waypoint.y) < 8 || isStuck(this)) this.waypoint = clearPoint(this);
    this.moveToward(this.waypoint.x, this.waypoint.y, this.speedNow());

    if (this.enraged && !this.necrotic) {
      // crece tan rápido que su centro muere sin oxígeno; ataca más seguido
      this.necrotic = true;
      this.scene.floatText(this.x, this.y - 34, es ? 'Necrosis' : 'Necrosis', '#c8a0d8');
    }

    // TGF-β: anillo de aviso; si la célula sigue dentro al final, su daño baja un rato
    if (this.tgfb) {
      const R = 96;
      const k = (this.gt - this.tgfb.start) / 1100;
      const g = this.tgfb.g;
      g.clear();
      g.lineStyle(2, 0xb48cff, 0.85);
      g.strokeCircle(this.x, this.y, R);
      g.fillStyle(0xb48cff, 0.1 + k * 0.15);
      g.fillCircle(this.x, this.y, R * Math.min(1, k));
      if (k >= 1) {
        if (!p.dead && Phaser.Math.Distance.Between(this.x, this.y, p.x, p.y) < R) {
          p.suppress(this.gt, 4500);
          this.scene.floatText(p.x, p.y - 18, es ? 'TGF-β: daño reducido' : 'TGF-β: damage down', '#c8a8ff');
        }
        g.destroy();
        this.tgfb = null;
      }
    }

    if (this.gt >= this.nextAttack) {
      const kind = ['infiltrate', 'palisade', 'tgfb', 'infiltrate', 'satellites', 'palisade'][this.pattern++ % 6];
      this.nextAttack = this.gt + (this.enraged ? 2200 : 2900);
      if (kind === 'infiltrate') {
        // raíces de células tumorales que avanzan por el tejido
        const n = this.enraged ? 4 : 3;
        const base = this.angleToPlayer();
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.45;
          for (let step = 1; step <= 11; step++) {
            this.scene.time.delayedCall(step * 110, () => {
              if (!this.active || this.scene.ending) return;
              const d = 22 + step * 14;
              const pt = this.scene.clampToRoom(this.room, this.x + Math.cos(a) * d, this.y + Math.sin(a) * d);
              this.scene.spawnHazard(pt.x, pt.y, 9, 1300, { telegraph: 380, color: 0x9a5ac0, src: this.id });
            });
          }
        }
        this.scene.floatText(this.x, this.y - 34, es ? 'Infiltración' : 'Infiltration', '#c8a0d8');
      } else if (kind === 'palisade') {
        const rings = this.enraged ? 3 : 2;
        const n = 16;
        const off = Math.random();
        for (let r = 0; r < rings; r++) {
          this.scene.time.delayedCall(r * 320, () => {
            if (!this.active) return;
            for (let i = 0; i < n; i++) this.shoot(off + ((i + r * 0.5) / n) * Math.PI * 2, 'glioshot', 58 + r * 12);
            Sfx.enemyShot();
          });
        }
      } else if (kind === 'tgfb') {
        if (!this.tgfb) {
          this.tgfb = { start: this.gt, g: this.scene.add.graphics().setDepth(5) };
          this.scene.floatText(this.x, this.y - 34, 'TGF-β', '#c8a8ff');
        }
      } else {
        const n = this.enraged ? 3 : 2;
        for (let i = 0; i < n; i++) {
          if (this.scene.roomEnemyCount(this.room) >= 9) break;
          const a = Math.random() * Math.PI * 2;
          this.scene.spawnEnemy('gliocell', this.x + Math.cos(a) * 30, this.y + Math.sin(a) * 30, this.room);
        }
        Sfx.split();
      }
    }
  }

  onDeath() {
    if (this.tgfb) this.tgfb.g.destroy();
  }
}
