import Phaser from 'phaser';
import { CELLS } from '../data/cells.js';
import { UPGRADES, SYNERGIES, activeSynergies } from '../data/upgrades.js';
import { memoryBonus, Save } from '../systems/storage.js';
import { sepsisMods } from '../data/sepsis.js';
import { Sfx } from '../systems/sfx.js';
import { Telemetry } from '../systems/telemetry.js';

// Construye las estadísticas del jugador a partir de la célula base y las
// mejoras recogidas durante la partida.
export const MOVE_PACE = 1.18;

export function buildStats(cellId, upgradeIds, sepsis = 0) {
  const cell = CELLS[cellId];
  const s = {
    ...cell.stats,
    pierce: 0,
    multishot: 0,
    bonus: { bacteria: 0, gramPos: 0, gramNeg: 0, fungus: 0, virus: 0, biofilm: 0, cancer: 0, infected: 0, protozoan: 0 },
    fissionMult: 1,
    enemySlow: 1,
    burn: 0, // fracción del daño que se aplica después como quemadura (H₂O₂)
    killRush: 0, // impulso al eliminar (C5a)
    pyro: 0, // onda al eliminar (inflamasoma)
    cellShield: 0,
    atpRegen: 4,
    // esquiva (migración ameboide): gasta ATP y deja atravesar proyectiles
    dodgeCost: 15,
    dodgeCooldown: 480,
    skillCost: cell.skill.cost,
    skillCooldown: cell.skill.cooldown,
    skillRadius: cell.skill.radius,
    skillDuration: cell.skill.duration,
  };
  for (const [tag, v] of Object.entries(cell.bonus || {})) s.bonus[tag] += v;
  // ritmo de movimiento general (v0.7): las células se sentían lentas frente a
  // otros roguelikes de acción; todas se mueven un 18% más rápido sin cambiar
  // sus diferencias (el macrófago sigue siendo el más lento y la NK la más ágil)
  s.speed *= MOVE_PACE;
  // mejoras permanentes compradas en la médula ósea
  s.maxHp += Save.metaLevel('hp');
  s.maxAtp += 15 * Save.metaLevel('atp');
  s.atpRegen *= 1 + 0.1 * Save.metaLevel('atp');
  s.maxArmor += Save.metaLevel('armor');
  for (const id of upgradeIds) UPGRADES[id].apply(s, null);
  for (const sid of activeSynergies(upgradeIds)) SYNERGIES[sid].apply(s);
  // dificultad Sepsis: hipotensión (menos integridad) e inmunoparálisis (recarga lenta)
  if (sepsis) {
    const sm = sepsisMods(sepsis);
    s.maxHp = Math.max(1, s.maxHp + sm.maxHp);
    s.skillCooldown *= sm.skillCd;
  }
  return s;
}

export class Player extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y, run) {
    super(scene, x, y, CELLS[run.cellId].texture, 0);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.run = run;
    this.cell = CELLS[run.cellId];
    this.stats = buildStats(run.cellId, run.upgrades, run.sepsis || 0);
    this.hp = Math.min(run.hp ?? this.stats.maxHp, this.stats.maxHp);
    this.armor = this.stats.maxArmor;
    this.atp = run.atp ?? this.stats.maxAtp;
    const r = this.cell.bodyRadius || 5;
    this.body.setCircle(r, this.width / 2 - r, this.height / 2 - r + 0.5);
    this.setDepth(10);
    this.play(`${this.cell.texture}_idle`);
    this.buffUntil = 0;
    this.dashUntil = 0;
    this.nextFire = 0;
    this.skillReadyAt = 0;
    this.dodgeReadyAt = 0;
    this.dodgeUntil = 0;
    this.dodges = 0;
    this.invulnUntil = 0;
    this.lastHurt = -99999;
    this.nextArmorTick = 0;
    this.aim = new Phaser.Math.Vector2(1, 0);
    this.dead = false;
  }

  addUpgrade(id) {
    const before = activeSynergies(this.run.upgrades);
    this.run.upgrades.push(id);
    // ¿se completó una sinergia? se anuncia en grande
    for (const sid of activeSynergies(this.run.upgrades)) {
      if (before.includes(sid)) continue;
      this.scene.time.delayedCall(350, () => this.scene.announceSynergy?.(sid));
    }
    const prevMax = this.stats.maxHp;
    this.stats = buildStats(this.run.cellId, this.run.upgrades, this.run.sepsis || 0);
    if (this.stats.maxHp > prevMax) this.heal(this.stats.maxHp - prevMax);
    this.hp = Math.min(this.hp, this.stats.maxHp);
  }

  heal(n) {
    this.hp = Math.min(this.stats.maxHp, this.hp + n);
  }

  addAtp(n) {
    this.atp = Math.min(this.stats.maxAtp, this.atp + n);
  }

  // Multiplicador de daño contra una especie concreta.
  damageMultiplier(def, speciesId) {
    let m = 1;
    for (const tag of def.tags) if (this.stats.bonus[tag]) m += this.stats.bonus[tag];
    m += memoryBonus(speciesId);
    if (this.scene.cheats?.dmg) m *= 10;
    // TGF-β del glioblastoma: frena a la célula inmune un rato
    if (this.scene.gt < (this.suppressUntil || 0)) m *= 0.6;
    // inmunidad adaptativa: el linfocito T mejora contra lo que ya ha eliminado en esta partida
    if (this.cell.adaptive) m += Math.min(0.4, (this.run.kills[speciesId] || 0) * 0.02);
    return m;
  }

  tick(gt, dt) {
    if (this.dead) return;
    // regeneración de membrana (como el escudo de Soul Knight)
    if (this.armor < this.stats.maxArmor && gt - this.lastHurt > 3500 && gt >= this.nextArmorTick) {
      this.armor += 1;
      this.nextArmorTick = gt + 1100;
    }
    this.addAtp((this.stats.atpRegen * dt) / 1000);
    if (this.scene.cheats?.atp) this.atp = this.stats.maxAtp;
    this.setAlpha(gt < this.invulnUntil ? (Math.floor(gt / 80) % 2 ? 0.4 : 1) : 1);
    const tint = this.wantedTint(gt);
    if (tint !== this.lastTint) {
      this.lastTint = tint;
      if (tint) this.setTint(tint);
      else this.clearTint();
    }
  }

  // Tinte según el estado: potenciada (naranja), frenada por TGF-β (lila) o normal.
  wantedTint(gt) {
    if (this.buffed(gt)) return 0xffb27a;
    if (gt < (this.suppressUntil || 0)) return 0xb8a0e0;
    return 0;
  }

  suppress(gt, ms) {
    this.suppressUntil = Math.max(this.suppressUntil || 0, gt + ms);
  }

  buffed(gt) {
    return gt < this.buffUntil;
  }

  // alcance con el que el apuntado automático busca objetivos
  get targetRange() {
    return (this.stats.targetRange || this.stats.range) * 1.15;
  }

  // C5a: tras eliminar a un microbio, la célula se acelera un momento
  rushMult(gt) {
    return gt < (this.rushUntil || 0) ? 1 + this.stats.killRush : 1;
  }

  canFire(gt) {
    return gt >= this.nextFire;
  }

  fire(gt, dirX, dirY) {
    const buff = this.buffed(gt);
    this.nextFire = gt + 1000 / (this.stats.fireRate * (buff ? 1.4 : 1) * this.rushMult(gt));
    const scene = this.scene;
    const base = Math.atan2(dirY, dirX);
    if (this.cell.weapon.type === 'melee') {
      const w = this.cell.weapon;
      scene.meleeSwing(this.x, this.y, base, { reach: w.reach, arc: w.arc, knockback: w.knockback || 0, damage: this.stats.damage * (buff ? 1.5 : 1) });
      return;
    }
    const w = this.cell.weapon;
    const ang = base + Phaser.Math.FloatBetween(-this.stats.spread, this.stats.spread);
    const ox = Math.cos(base) * 7;
    const oy = Math.sin(base) * 7;
    const shot = (a, dmgMult, extra = {}) =>
      scene.firePlayerBullet(this.x + ox, this.y + oy, a, {
        texture: w.texture || 'granule',
        opsonize: !!w.opsonize,
        neutralize: w.neutralize,
        speed: this.stats.bulletSpeed * (extra.speedMult || 1),
        damage: this.stats.damage * dmgMult,
        pierce: this.stats.pierce,
        life: (this.stats.range / this.stats.bulletSpeed) * 1000 * (extra.lifeMult || 1),
        homing: w.homing || 0,
        focus: !!w.focus,
        complement: w.complement || 0,
        splash: w.splash ? w.splash * (this.stats.splashMult || 1) : 0,
      });
    // abanico de perdigones (célula NK): mucho daño de cerca, poco alcance
    const pellets = (w.pellets || 1) + (w.pellets ? this.stats.multishot : 0);
    if (w.pellets) {
      for (let k = 0; k < pellets; k++) {
        const off = (k - (pellets - 1) / 2) * w.pelletSpread;
        shot(ang + off + Phaser.Math.FloatBetween(-0.04, 0.04), 1, { speedMult: Phaser.Math.FloatBetween(0.9, 1.1), lifeMult: Phaser.Math.FloatBetween(0.85, 1.05) });
      }
      Sfx.shoot();
      return;
    }
    shot(ang, 1);
    // disparos extra en abanico (mejora "Degranulación masiva"), con algo menos de daño
    for (let k = 1; k <= this.stats.multishot; k++) {
      const off = 0.2 * Math.ceil(k / 2) * (k % 2 ? 1 : -1);
      shot(ang + off, 0.7);
    }
    Sfx.shoot();
  }

  skillReady(gt) {
    return gt >= this.skillReadyAt && this.atp >= this.stats.skillCost;
  }

  useSkill(gt) {
    if (!this.skillReady(gt)) return false;
    this.atp -= this.stats.skillCost;
    this.skillReadyAt = gt + this.stats.skillCooldown;
    if (this.cell.skill.id === 'volley') {
      // IgM pentamérica: más anticuerpos y cada uno cuenta doble para el complemento
      const n = this.cell.skill.count + (this.stats.igm ? 8 : 0);
      const off = Math.random();
      this.scene.volleyFx?.(this.x, this.y);
      for (let i = 0; i < n; i++) {
        this.scene.firePlayerBullet(this.x, this.y, off + (i / n) * Math.PI * 2, {
          texture: 'antibody',
          speed: this.stats.bulletSpeed * 0.8,
          damage: this.stats.damage * 1.5,
          pierce: this.stats.pierce + 2,
          life: 900,
          opsonize: true,
          neutralize: this.cell.weapon.neutralize,
          complement: this.cell.weapon.complement || 0,
          ab: this.stats.igm ? 2 : 1,
        });
      }
    } else if (this.cell.skill.id === 'ecp') {
      // bomba de ECP: cae donde apuntas (o sobre el objetivo) y estalla
      const n = this.stats.ecpBombs || 1;
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * 0.45;
        const a = Math.atan2(this.aim.y, this.aim.x) + off;
        this.scene.throwEcp(this.x, this.y, a, this.cell.skill.range, this.stats.skillRadius, this.stats.skillDuration, i * 90);
      }
    } else if (this.cell.skill.id === 'clonal') {
      this.scene.spawnClones(this.cell.skill.clones, this.stats.skillDuration);
    } else if (this.cell.skill.id === 'synapse') {
      this.scene.startSynapse(this.aim.x, this.aim.y);
    } else if (this.cell.skill.id === 'm1') {
      this.buffUntil = gt + this.stats.skillDuration;
      this.armor = Math.min(this.stats.maxArmor, this.armor + 1);
      this.scene.cytokinePulse(this.x, this.y, this.stats.skillRadius);
    } else {
      this.scene.castNet(this.x, this.y, this.stats.skillRadius, this.stats.skillDuration);
    }
    Sfx.skill();
    return true;
  }

  // Esquiva: un impulso corto en la dirección del movimiento. Mientras dura,
  // la célula es intocable y los proyectiles la atraviesan (ver GameScene).
  dodgeReady(gt) {
    return gt >= this.dodgeReadyAt && this.atp >= this.stats.dodgeCost;
  }

  dodging(gt) {
    return gt < this.dodgeUntil;
  }

  dodge(gt, dx, dy) {
    if (!this.dodgeReady(gt) || gt < this.dashUntil) return false;
    this.atp -= this.stats.dodgeCost;
    this.dodgeReadyAt = gt + this.stats.dodgeCooldown;
    const dur = 170;
    const speed = 330 * (this.stats.dodgeSpeed || 1);
    this.dashKind = 'dodge';
    this.dashUntil = gt + dur;
    this.dodgeUntil = gt + dur + 70;
    this.dashVX = dx * speed;
    this.dashVY = dy * speed;
    this.perfectDodge = false;
    this.dodges += 1;
    this.nextGhost = 0;
    Sfx.dodge?.();
    return true;
  }

  // src: especie que causó el daño (para decir en el resultado quién te venció)
  // kind: tipo de ataque, solo para la telemetría local (shot:<proyectil>, contact, hazard:...)
  hurt(gt, amount, src = null, kind = 'special') {
    if (this.scene.cheats?.god) return false;
    if (this.dead || gt < this.invulnUntil || this.dodging(gt)) return false;
    this.lastHurt = gt;
    if (src) this.lastHitBy = src;
    this.invulnUntil = gt + 900;
    let left = amount;
    if (this.armor > 0) {
      const a = Math.min(this.armor, left);
      this.armor -= a;
      left -= a;
    }
    this.hp -= left;
    Telemetry.taken(src, kind, Math.min(left, left + this.hp), amount - left, this.scene.run?.elapsed);
    Sfx.hurt();
    // vibración háptica en celular
    try {
      navigator.vibrate?.(this.hp <= 0 ? 250 : 60);
    } catch {
      /* sin vibración */
    }
    this.scene.cameras.main.shake(120, 0.006);
    this.scene.hitStop?.(this.hp <= 0 ? 160 : 70);
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => {
      if (!this.active) return;
      const tint = this.wantedTint(this.scene.gt);
      if (tint) this.setTint(tint);
      else this.clearTint();
    });
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.setVelocity(0, 0);
      this.scene.onPlayerDeath();
    }
    return true;
  }
}
