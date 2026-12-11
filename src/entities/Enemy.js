import Phaser from 'phaser';
import { ENEMIES } from '../data/enemies.js';
import { Sfx } from '../systems/sfx.js';
import { DIAGONAL_ANIMS } from '../gfx/sprites.js';
import { Telemetry } from '../systems/telemetry.js';

const ANIMS = {
  saureus: 'saureus_idle',
  paeruginosa: 'paeruginosa_swim',
  calbicans: 'calbicans_idle',
  hsv1: 'hsv1_idle',
  infected: 'kera_infected_idle',
  biofilm: 'biofilm_idle',
  tumornode: 'tumornode_idle',
  mrsa: 'mrsa_idle',
  melanoma: 'melanoma_idle',
  salmonella: 'salmonella_swim',
  ecoli: 'ecoli_idle',
  rotavirus: 'rotavirus_spin',
  giardia: 'giardia_swim',
  giardiaboss: 'giardiaboss_idle',
  cdiff: 'cdiff_idle',
  meningo: 'meningo_idle',
  crypto: 'crypto_idle',
  toxo: 'toxo_glide',
  naegleria: 'naegleria_amoeba',
  rabiesv: 'rabiesv_idle',
  gliocell: 'gliocell_idle',
  rabies: 'rabies_idle',
  glioblastoma: 'glioblastoma_idle',
};

// Enemigo genérico. El comportamiento específico de cada especie está en
// los métodos `ai_<id>`; los jefes heredan de esta clase (ver Bosses.js).
export class Enemy extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y, id, room, opts = {}) {
    const def = ENEMIES[id];
    super(scene, x, y, def.texture, 0);
    this.id = id;
    this.def = def;
    this.room = room;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    scene.enemies.add(this);
    // los jefes crecen con el poder de la célula (+4,5% por mejora, hasta +60%)
    // para que no se derritan al final de la partida
    const bossMult = Math.min(1.6, 1 + 0.045 * (scene.run?.upgrades?.length || 0));
    // dificultad Sepsis: la vida extra (scene.hpMult ya la incluye) y la de los jefes
    const sm = scene.sepsis;
    const hpMult = def.boss ? bossMult * (sm ? sm.hp * sm.bossHp : 1) : scene.hpMult;
    this.maxHp = Math.round(def.hp * hpMult * (opts.hpMult || 1));
    this.hp = this.maxHp;
    this.tags = def.tags;
    this.radius = def.radius;
    const w = this.width;
    const h = this.height;
    this.body.setCircle(def.radius, w / 2 - def.radius, h / 2 - def.radius);
    this.setDepth(8);
    if (ANIMS[id]) this.play(ANIMS[id]);
    this.bodyR = def.radius;
    // ¿apunta en 8 direcciones con cuadros diagonales? (ver `rotation`)
    this.octant = !!DIAGONAL_ANIMS[def.texture] && scene.textures.exists(`${def.texture}_d`);
    this.diag = false;
    this.slowUntil = 0;
    this.slowFactor = 1;
    this.phase = Math.random() * 1000;
    this.stealth = false;
    this.dmgTakenMult = 1;
    this.countsForClear = opts.countsForClear ?? true;
    this.noReward = !!opts.noReward;
    this.leader = opts.leader || null;
    const initFn = this[`init_${id}`];
    if (initFn) initFn.call(this, opts);
  }

  get gt() {
    return this.scene.gt;
  }

  speedNow() {
    const slow = this.gt < this.slowUntil ? this.slowFactor : 1;
    return this.def.speed * slow * this.scene.player.stats.enemySlow * (this.scene.sepsis?.speed || 1);
  }

  moveToward(tx, ty, speed) {
    // destino pedido: solo lo dibuja la vista de navegación de ?debug=1
    this.navX = tx;
    this.navY = ty;
    const a = Math.atan2(ty - this.y, tx - this.x);
    this.setVelocity(Math.cos(a) * speed, Math.sin(a) * speed);
    return a;
  }

  // Los enemigos alargados apuntan en 8 direcciones: girar 90° no deforma la
  // rejilla de píxeles, y para las diagonales se usan cuadros pre-girados 45°
  // (RotSprite, `<textura>_d`). `aim` guarda el ángulo pedido sin redondear.
  get rotation() {
    return this._rotation;
  }

  set rotation(v) {
    this.aim = v;
    if (!this.octant) {
      this._rotation = Phaser.Math.Angle.Wrap(v);
      return;
    }
    const o = ((Math.round(v / (Math.PI / 4)) % 8) + 8) % 8;
    const diag = o % 2 === 1;
    this._rotation = Phaser.Math.Angle.Wrap(Math.floor(o / 2) * (Math.PI / 2));
    if (diag !== this.diag) this.setDiagonal(diag);
  }

  setDiagonal(diag) {
    this.diag = diag;
    const cur = this.anims.currentAnim;
    if (cur) {
      const base = cur.key.replace(/_d$/, '');
      const key = diag ? `${base}_d` : base;
      const idx = this.anims.currentFrame ? this.anims.currentFrame.index - 1 : 0;
      if (this.scene.anims.exists(key)) this.play({ key, startFrame: idx });
    } else this.setTexture(diag ? `${this.def.texture}_d` : this.def.texture, this.frame.name);
    const r = this.bodyR;
    if (this.body) this.body.setCircle(r, this.width / 2 - r, this.height / 2 - r);
  }

  distTo(o) {
    return Phaser.Math.Distance.Between(this.x, this.y, o.x, o.y);
  }

  angleToPlayer() {
    const p = this.scene.player;
    return Math.atan2(p.y - this.y, p.x - this.x);
  }

  shoot(angle, texture, speed, damage = 1) {
    this.scene.fireEnemyBullet(this.x, this.y, angle, texture, speed, damage, this.id);
  }

  tick(dt) {
    this.updateBurn();
    if (!this.active) return;
    if (this.squashUntil && this.gt >= this.squashUntil) {
      this.squashUntil = 0;
      this.setScale(1);
    }
    const fn = this[`ai_${this.id}`];
    if (this.gt < (this.knockUntil || 0)) {
      // empujado (onda de TNF-α): deja que la inercia actúe antes de volver a su IA
      this.setVelocity(this.body.velocity.x * 0.9, this.body.velocity.y * 0.9);
    } else if (fn) fn.call(this, dt);
    this.slideAroundWalls();
    // red de seguridad: si acaba dentro de un muro, sácalo al suelo más cercano
    if (this.active && this.gt >= (this.nextStuckCheck || 0)) {
      this.nextStuckCheck = this.gt + 400;
      this.scene.unstick(this);
    }
  }

  // Si choca contra un muro o pilar mientras persigue, se desliza por un costado
  // (elige un lado al chocar y lo mantiene un momento) en lugar de quedarse pegado.
  slideAroundWalls() {
    const b = this.body;
    if (!b || !b.enable || b.immovable || !this.def.speed) return;
    const bl = b.blocked;
    const v = b.velocity;
    const hitV = (bl.up && v.y < -1) || (bl.down && v.y > 1);
    const hitH = (bl.left && v.x < -1) || (bl.right && v.x > 1);
    if (!hitV && !hitH) {
      if (this.gt > (this.slideUntil || 0)) this.slideDir = 0;
      return;
    }
    const sp = Math.max(Math.hypot(v.x, v.y), this.def.speed * 0.6);
    if (!this.slideDir) {
      const p = this.scene.player;
      this.slideDir = (hitV ? Math.sign(p.x - this.x) : Math.sign(p.y - this.y)) || (Math.random() < 0.5 ? -1 : 1);
    }
    this.slideUntil = this.gt + 500;
    if (hitV) this.setVelocity(this.slideDir * sp, 0);
    else this.setVelocity(0, this.slideDir * sp);
  }

  takeDamage(amount, source = 'shot') {
    if (!this.active || this.dying) return;
    let dmg = amount * this.dmgTakenMult;
    const opsonized = this.gt < (this.opsonizedUntil || 0);
    // cápsula de azúcares: protege hasta que anticuerpos o complemento la recubren
    if (this.def.capsule && !opsonized && !this.scene.player.stats.capsuleBreak) dmg *= this.def.capsule;
    // opsonizado por anticuerpos: más fácil de destruir
    if (opsonized) dmg *= 1.3;
    if (this.isHypha) dmg *= source === 'net' ? 3 : 0.5;
    if (!this.practice && !this.scene.isHub) Telemetry.dealt(this.id, dmg, Math.max(0, Math.min(dmg, this.hp)), source);
    this.hp -= dmg;
    const burn = source === 'burn';
    this.scene.showDamage(this.x, this.y - this.height / 2, dmg, burn);
    // diana de práctica de la médula ósea: anota el daño y nunca muere
    if (this.practice) {
      this.scene.dpsLog?.push([this.gt, dmg]);
      if (this.hp <= 0) this.hp = this.maxHp;
    }
    if (burn) {
      // la quemadura no destella ni suena (si no, sería un ruido constante)
      if (this.hp <= 0) this.die();
      return;
    }
    this.setTintFill(0xffffff);
    // se aplasta un instante al recibir el golpe (solo si no está escalado por otra cosa)
    if (!this.def.boss && this.scaleX === 1 && this.scaleY === 1 && this.hp > 0) {
      this.setScale(1.18, 0.84);
      this.squashUntil = this.gt + 70;
    }
    this.scene.time.delayedCall(50, () => {
      if (this.active) this.restoreTint();
    });
    Sfx.hit();
    if (this.hp <= 0) this.die();
  }

  // H₂O₂: reparte `amount` de daño en 3 golpes durante 1,5 s (se acumula)
  ignite(amount) {
    if (amount <= 0 || this.dying) return;
    const left = (this.burnTicks || 0) * (this.burnPer || 0);
    this.burnTicks = 3;
    this.burnPer = (left + amount) / 3;
    if (!this.nextBurn || this.nextBurn < this.gt) this.nextBurn = this.gt + 500;
  }

  updateBurn() {
    if (!this.burnTicks || this.gt < this.nextBurn) return;
    this.burnTicks -= 1;
    this.nextBurn = this.gt + 500;
    this.takeDamage(this.burnPer, 'burn');
  }

  restoreTint() {
    if (this.warnTint) this.setTint(this.warnTint);
    else if (this.attached) this.setTint(0x9fb8ff);
    else if (this.gt < (this.opsonizedUntil || 0)) this.setTint(0xfff0a0);
    else this.clearTint();
  }

  opsonize(ms) {
    const was = this.gt < (this.opsonizedUntil || 0);
    this.opsonizedUntil = this.gt + ms;
    if (!was) this.setTint(0xfff0a0);
    this.scene.time.delayedCall(ms + 20, () => {
      if (this.active && !this.dying && this.gt >= this.opsonizedUntil) this.restoreTint();
    });
  }

  die(silent = false) {
    if (this.dying) return;
    this.dying = true;
    this.onDeath?.();
    this.scene.onEnemyKilled(this, silent);
    this.destroy();
  }

  // ---------- Staphylococcus aureus: fisión binaria ----------
  init_saureus(opts) {
    // generación: cada fisión produce dos hijas de la generación siguiente.
    // Se limita para que la población no crezca sin fin dentro de una sala.
    this.gen = opts.gen || 0;
    // bacteria de práctica del tutorial: quieta, sin dividirse y sin dañar
    this.dummy = !!opts.dummy;
    this.scheduleFission();
  }
  scheduleFission() {
    const f = this.def.fission;
    this.nextFission = this.gt + (f.every + Math.random() * f.jitter) * this.scene.player.stats.fissionMult;
  }
  ai_saureus() {
    if (this.dummy) {
      this.setVelocity(0, 0);
      // la diana vuelve a su sitio aunque la empujen los golpes
      if (this.practice && (this.x !== this.homeX || this.y !== this.homeY)) this.body.reset(this.homeX, this.homeY);
      return;
    }
    const p = this.scene.player;
    const a = this.angleToPlayer() + Math.sin(this.gt * 0.002 + this.phase) * 0.8;
    const s = this.speedNow();
    this.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
    if (this.gen < this.def.fission.maxGen && this.gt >= this.nextFission) {
      this.scheduleFission();
      if (this.scene.roomEnemyCount(this.room) < 14 && this.distTo(p) > 20) {
        this.gen += 1;
        const ang = Math.random() * Math.PI * 2;
        const child = this.scene.spawnEnemy('saureus', this.x + Math.cos(ang) * 6, this.y + Math.sin(ang) * 6, this.room, { gen: this.gen });
        child.setScale(0.4);
        this.scene.tweens.add({ targets: child, scale: 1, duration: 300 });
        Sfx.split();
      }
    }
  }

  // ---------- Streptococcus pyogenes: cadenas ----------
  ai_spyogenes() {
    if (this.leader && !this.leader.active) this.leader = null;
    if (this.leader) {
      const d = this.distTo(this.leader);
      if (d > 7) this.moveToward(this.leader.x, this.leader.y, Math.min(this.def.speed * 1.8, d * 9));
      else this.setVelocity(0, 0);
      return;
    }
    const a = this.angleToPlayer() + Math.sin(this.gt * 0.004 + this.phase) * 0.9;
    const s = this.speedNow();
    this.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
  }

  // ---------- Pseudomonas aeruginosa: tirones + piocianina ----------
  init_paeruginosa() {
    this.state = 'idle';
    this.stateUntil = this.gt + 600 + Math.random() * 600;
    this.shotDone = false;
  }
  ai_paeruginosa() {
    const p = this.scene.player;
    if (this.state === 'idle') {
      this.setVelocity(this.body.velocity.x * 0.85, this.body.velocity.y * 0.85);
      this.rotation = this.angleToPlayer();
      if (!this.shotDone && this.stateUntil - this.gt < 450) {
        this.shotDone = true;
        const sh = this.def.shoot;
        this.shoot(this.angleToPlayer(), 'pyocyanin', sh.speed, sh.damage);
        if (this.scene.floorIndex > 0) {
          this.shoot(this.angleToPlayer() + 0.25, 'pyocyanin', sh.speed, sh.damage);
          this.shoot(this.angleToPlayer() - 0.25, 'pyocyanin', sh.speed, sh.damage);
        }
        Sfx.enemyShot();
      }
      if (this.gt >= this.stateUntil) {
        // elige un punto a media distancia del jugador
        const ang = Math.random() * Math.PI * 2;
        const dist = 70 + Math.random() * 60;
        this.target = this.scene.clampToRoom(this.room, p.x + Math.cos(ang) * dist, p.y + Math.sin(ang) * dist);
        this.state = 'dash';
        this.stateUntil = this.gt + 650;
      }
    } else {
      const a = this.moveToward(this.target.x, this.target.y, this.speedNow());
      this.rotation = a;
      if (this.gt >= this.stateUntil || Phaser.Math.Distance.Between(this.x, this.y, this.target.x, this.target.y) < 6) {
        this.state = 'idle';
        this.stateUntil = this.gt + this.def.shoot.every * (0.7 + Math.random() * 0.5);
        this.shotDone = false;
      }
    }
  }

  // ---------- Candida albicans: levadura → hifa ----------
  init_calbicans() {
    const h = this.def.hypha;
    this.hyphaAt = this.gt + h.after + Math.random() * h.jitter;
    this.isHypha = false;
  }
  ai_calbicans() {
    const h = this.def.hypha;
    if (!this.isHypha) {
      const a = this.angleToPlayer() + Math.sin(this.gt * 0.0015 + this.phase) * 1.2;
      const s = this.speedNow();
      this.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
      if (this.gt >= this.hyphaAt) this.becomeHypha();
      return;
    }
    this.setVelocity(0, 0);
    if (this.gt >= this.nextSpore) {
      this.nextSpore = this.gt + h.shootEvery;
      const a = this.angleToPlayer();
      for (const off of [-0.3, 0, 0.3]) this.shoot(a + off, 'spore', 60, h.damage);
      Sfx.enemyShot();
    }
  }
  becomeHypha() {
    const h = this.def.hypha;
    this.isHypha = true;
    this.setTexture('hypha', 0);
    this.play('hypha_idle');
    this.body.setCircle(9, this.width / 2 - 9, this.height / 2 - 9);
    this.body.setImmovable(true);
    this.maxHp = Math.round(h.hp * this.scene.hpMult);
    this.hp = this.maxHp;
    this.nextSpore = this.gt + 1200;
    this.scene.floatText(this.x, this.y - 16, this.scene.lang === 'es' ? '¡Hifas!' : 'Hyphae!', '#ecdcb6');
  }

  // ---------- HSV-1: infecta células sanas ----------
  ai_hsv1() {
    if (!this.hostTarget || !this.hostTarget.active || this.hostTarget.infected) {
      this.hostTarget = this.scene.nearestHostCell(this);
    }
    const s = this.speedNow();
    if (this.hostTarget) {
      this.moveToward(this.hostTarget.x, this.hostTarget.y, s);
      if (this.distTo(this.hostTarget) < 7) this.scene.infectHostCell(this.hostTarget, this);
    } else {
      const a = this.angleToPlayer() + Math.sin(this.gt * 0.006 + this.phase) * 0.6;
      this.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
    }
  }

  // ---------- Queratinocito infectado: estalla liberando viriones ----------
  init_infected(opts) {
    // virus que la infectó (herpes en la piel, rotavirus en el intestino)
    this.virus = opts.virus || 'hsv1';
    this.burstAt = this.gt + ENEMIES[this.virus].infect.burstAfter;
    this.body.setImmovable(true);
    const tex = this.scene.zoneDef.hostInfected;
    if (tex !== 'kera_infected') {
      this.setTexture(tex, 0);
      this.play(`${tex}_idle`);
    }
  }
  ai_infected() {
    this.setVelocity(0, 0);
    const left = this.burstAt - this.gt;
    if (left < 1200) this.setScale(1 + Math.sin(this.gt * 0.03) * 0.08);
    if (left <= 0) {
      const n = ENEMIES[this.virus].infect.virions;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        this.scene.spawnEnemy(this.virus, this.x + Math.cos(a) * 8, this.y + Math.sin(a) * 8, this.room);
      }
      this.scene.burstFx(this.x, this.y, 0xc56b9c);
      this.die(true);
    }
  }

  // ---------- Salmonella: se esconde dentro de las células ----------
  init_salmonella() {
    this.hideAt = this.gt + 2500 + Math.random() * 2000;
    this.hiddenUntil = 0;
  }
  ai_salmonella() {
    const p = this.scene.player;
    if (this.hiddenUntil) {
      this.setVelocity(0, 0);
      if (this.gt >= this.hiddenUntil) {
        // reaparece cerca del jugador
        const a = Math.random() * Math.PI * 2;
        const pt = this.scene.clampToRoom(this.room, p.x + Math.cos(a) * 70, p.y + Math.sin(a) * 70);
        this.body.enable = true;
        this.body.reset(pt.x, pt.y);
        this.setAlpha(1);
        this.stealth = false;
        this.hiddenUntil = 0;
        this.hideAt = this.gt + 3200 + Math.random() * 2000;
        this.scene.puff(this.x, this.y, 0xe57a90);
      }
      return;
    }
    const a = this.angleToPlayer() + Math.sin(this.gt * 0.005 + this.phase) * 0.6;
    const s = this.speedNow();
    this.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
    this.rotation = a;
    if (this.gt >= this.hideAt) {
      // invasión: entra en una célula y desaparece un momento
      this.hiddenUntil = this.gt + 1700;
      this.body.enable = false;
      this.setAlpha(0.2);
      this.stealth = true;
      this.scene.puff(this.x, this.y, 0xe57a90);
    }
  }

  // ---------- E. coli O157:H7: charcos de toxina Shiga ----------
  init_ecoli() {
    this.nextPuddle = this.gt + 1200 + Math.random() * 1500;
  }
  ai_ecoli() {
    const a = this.angleToPlayer() + Math.sin(this.gt * 0.003 + this.phase) * 1.0;
    const s = this.speedNow();
    this.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
    if (this.gt >= this.nextPuddle) {
      this.nextPuddle = this.gt + 2800;
      this.scene.spawnHazard(this.x, this.y, 16, 3500, { color: 0x6a9a2a, src: this.id });
    }
  }

  // ---------- Rotavirus: infecta enterocitos (misma lógica que el herpes) ----------
  ai_rotavirus(dt) {
    this.ai_hsv1(dt);
  }

  // ---------- Giardia: se adhiere con su disco (blindada) y luego se suelta ----------
  init_giardia() {
    this.attached = false;
    this.nextSwitch = this.gt + 1800 + Math.random() * 1500;
  }
  ai_giardia() {
    if (this.attached) {
      this.setVelocity(0, 0);
      if (this.gt >= this.nextSwitch) {
        this.attached = false;
        this.dmgTakenMult = 1;
        this.restoreTint();
        this.nextSwitch = this.gt + 2400 + Math.random() * 1500;
      }
      return;
    }
    const a = this.angleToPlayer() + Math.sin(this.gt * 0.008 + this.phase) * 0.9;
    const s = this.speedNow();
    this.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
    if (this.gt >= this.nextSwitch) {
      this.attached = true;
      this.dmgTakenMult = 0.35;
      this.restoreTint();
      this.nextSwitch = this.gt + 2200;
    }
  }

  // ---------- Neisseria meningitidis: cápsula y vesículas con endotoxina ----------
  init_meningo() {
    this.nextBleb = this.gt + 1200 + Math.random() * 1500;
  }
  ai_meningo() {
    const a = this.angleToPlayer() + Math.sin(this.gt * 0.004 + this.phase) * 0.8;
    const s = this.speedNow();
    this.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
    const b = this.def.blebs;
    if (this.gt >= this.nextBleb) {
      this.nextBleb = this.gt + b.every * (0.85 + Math.random() * 0.3);
      const off = Math.random() * Math.PI;
      for (let i = 0; i < b.n; i++) this.shoot(off + (i / b.n) * Math.PI * 2, 'bleb', b.speed);
      Sfx.enemyShot();
    }
  }

  // ---------- Cryptococcus neoformans: nubes de cápsula y célula titán ----------
  init_crypto() {
    this.nextCloud = this.gt + 1500 + Math.random() * 1500;
    this.titan = false;
  }
  ai_crypto() {
    const c = this.def.cloud;
    const a = this.angleToPlayer() + Math.sin(this.gt * 0.0018 + this.phase) * 1.1;
    const s = this.speedNow() * (this.titan ? 0.7 : 1);
    this.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
    if (this.gt >= this.nextCloud) {
      this.nextCloud = this.gt + c.every * (this.titan ? 0.7 : 1) * (0.85 + Math.random() * 0.3);
      // el azúcar de la cápsula (GXM) frena a las células inmunes: no hace daño, ralentiza
      this.scene.spawnHazard(this.x, this.y, c.r * (this.titan ? 1.4 : 1), c.dur, { telegraph: 300, color: 0xe8dcc0, slow: true });
    }
    const tt = this.def.titan;
    if (!this.titan && this.hp < this.maxHp * tt.at) {
      this.titan = true;
      this.dmgTakenMult = tt.armor;
      this.radius = this.def.radius * tt.scale;
      this.scene.tweens.add({ targets: this, scale: tt.scale, duration: 400, ease: 'Back.easeOut' });
      this.scene.floatText(this.x, this.y - 18, this.scene.lang === 'es' ? 'Célula titán' : 'Titan cell', '#ecdcb6');
    }
  }

  // ---------- Toxoplasma gondii: deslizamiento e invasión de neuronas ----------
  init_toxo() {
    this.state = 'rest';
    this.stateUntil = this.gt + 300 + Math.random() * 500;
  }
  ai_toxo() {
    // busca una neurona sana cercana para esconderse; si no, va a por la célula
    if (!this.hostTarget || !this.hostTarget.active || this.hostTarget.infected) {
      const h = this.scene.nearestHostCell(this);
      this.hostTarget = h && this.distTo(h) < 110 ? h : null;
    }
    const tgt = this.hostTarget || this.scene.player;
    if (this.state === 'rest') {
      this.setVelocity(this.body.velocity.x * 0.8, this.body.velocity.y * 0.8);
      this.rotation = Math.atan2(tgt.y - this.y, tgt.x - this.x);
      if (this.gt >= this.stateUntil) {
        this.state = 'glide';
        this.stateUntil = this.gt + 460;
        const a = (this.aim ?? this.rotation) + (this.hostTarget ? 0 : (Math.random() - 0.5) * 0.35);
        const s = this.speedNow();
        this.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
        this.rotation = a;
      }
      return;
    }
    if (this.hostTarget && this.distTo(this.hostTarget) < 8) {
      this.scene.infectHostCell(this.hostTarget, this);
      return;
    }
    if (this.gt >= this.stateUntil) {
      this.state = 'rest';
      this.stateUntil = this.gt + 550 + Math.random() * 400;
    }
  }

  // ---------- Naegleria fowleri: ameba que muerde o flagelada veloz ----------
  init_naegleria() {
    this.form = 'amoeba';
    this.nextSwitch = this.gt + 3500 + Math.random() * 2000;
    this.nextBite = this.gt + 1200;
    this.bite = null;
  }
  setNaegleriaForm(form) {
    this.form = form;
    this.play(form === 'flag' ? 'naegleria_flag' : 'naegleria_amoeba', true);
    // la forma flagelada no tiene cubierta gruesa: recibe más daño
    this.dmgTakenMult = form === 'flag' ? 1.5 : 1;
  }
  ai_naegleria() {
    const p = this.scene.player;
    if (this.form === 'flag') {
      const a = this.angleToPlayer() + Math.sin(this.gt * 0.012 + this.phase) * 1.1;
      const s = 115 * (this.speedNow() / this.def.speed);
      this.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
      if (this.gt >= this.nextSwitch) {
        this.setNaegleriaForm('amoeba');
        this.nextSwitch = this.gt + 4200 + Math.random() * 2000;
      }
      return;
    }
    if (this.bite) {
      if (this.bite.state === 'prep') {
        this.setVelocity(0, 0);
        if (this.gt >= this.bite.until) {
          this.bite = { state: 'lunge', until: this.gt + 260, a: this.bite.a };
          this.setVelocity(Math.cos(this.bite.a) * 230, Math.sin(this.bite.a) * 230);
          this.warnTint = 0;
          this.restoreTint();
        }
      } else if (this.gt >= this.bite.until) {
        this.bite = null;
        this.nextBite = this.gt + 1700;
      }
      return;
    }
    const a = this.angleToPlayer() + Math.sin(this.gt * 0.002 + this.phase) * 0.5;
    const s = this.speedNow();
    this.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
    if (this.distTo(p) < 46 && this.gt >= this.nextBite) {
      // copa de alimentación (amebostoma): aviso rojo y mordisco hacia delante
      this.bite = { state: 'prep', until: this.gt + 450, a: this.angleToPlayer() };
      this.warnTint = 0xff7070;
      this.restoreTint();
    } else if (this.gt >= this.nextSwitch) {
      this.setNaegleriaForm('flag');
      this.nextSwitch = this.gt + 2400;
    }
  }

  // ---------- Virión de la rabia (invocado por el jefe): infecta neuronas ----------
  ai_rabiesv(dt) {
    this.ai_hsv1(dt);
    // si acaba de infectar una neurona ya no existe
    if (this.active && this.body && this.body.velocity.lengthSq() > 1) this.rotation = Math.atan2(this.body.velocity.y, this.body.velocity.x);
  }

  // ---------- Célula de glioblastoma que se infiltra ----------
  ai_gliocell() {
    const a = this.angleToPlayer() + Math.sin(this.gt * 0.003 + this.phase) * 0.7;
    const s = this.speedNow();
    this.setVelocity(Math.cos(a) * s, Math.sin(a) * s);
  }

  // ---------- Partes de jefes (sin IA propia) ----------
  ai_biofilm() {}
  ai_tumornode() {
    this.setVelocity(0, 0);
  }
}
